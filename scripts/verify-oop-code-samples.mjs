import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';

const execFileAsync = promisify(execFile);

async function verifyQuestion(q, tmpRoot) {
  const qDir = path.join(tmpRoot, q.id);
  fs.mkdirSync(qDir, { recursive: true });
  let javaOk = false;
  let cppOk = false;
  const errors = [];

  if (q.codeSamples?.java) {
    const javaFile = path.join(qDir, 'Main.java');
    fs.writeFileSync(javaFile, q.codeSamples.java, 'utf8');
    try {
      await execFileAsync('javac', [javaFile], { timeout: 15000, windowsHide: true });
      await execFileAsync('java', ['-cp', qDir, 'Main'], { timeout: 8000, windowsHide: true });
      javaOk = true;
    } catch (err) {
      errors.push({ id: q.id, lang: 'java', error: err.stderr ? err.stderr.toString() : String(err) });
    }
  } else {
    errors.push({ id: q.id, lang: 'java', error: 'Missing Java sample' });
  }

  if (q.codeSamples?.cpp) {
    const cppFile = path.join(qDir, 'main.cpp');
    const exeFile = path.join(qDir, process.platform === 'win32' ? 'main.exe' : 'main.out');
    fs.writeFileSync(cppFile, q.codeSamples.cpp, 'utf8');
    try {
      await execFileAsync('g++', ['-std=c++17', cppFile, '-o', exeFile], { timeout: 15000, windowsHide: true });
      await execFileAsync(exeFile, [], { timeout: 8000, windowsHide: true });
      cppOk = true;
    } catch (err) {
      errors.push({ id: q.id, lang: 'cpp', error: err.stderr ? err.stderr.toString() : String(err) });
    }
  }

  console.log(`Checked ${q.id}: java=${javaOk} cpp=${cppOk}`);

  return {
    javaOk,
    cppOk,
    pythonOk: Boolean(q.codeSamples?.python && q.codeSamples.python.trim().length > 0),
    errors,
  };
}

async function main() {
  const { oopSystemDesignQuestions } = await import('../lib/practice/oopSystemDesignBank.ts');
  const startArg = process.argv[2] !== undefined ? Number(process.argv[2]) : 0;
  const endArg = process.argv[3] !== undefined ? Number(process.argv[3]) : oopSystemDesignQuestions.length;
  const targetQuestions = oopSystemDesignQuestions.slice(startArg, endArg);
  const tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'prism-oop-verify-'));

  let javaPassed = 0;
  let cppPassed = 0;
  let pythonPresent = 0;
  const failures = [];

  const batchSize = 6;
  for (let i = 0; i < targetQuestions.length; i += batchSize) {
    const chunk = targetQuestions.slice(i, i + batchSize);
    const results = await Promise.all(chunk.map((q) => verifyQuestion(q, tmpRoot)));
    for (const res of results) {
      if (res.javaOk) javaPassed++;
      if (res.cppOk) cppPassed++;
      if (res.pythonOk) pythonPresent++;
      failures.push(...res.errors);
    }
  }

  fs.rmSync(tmpRoot, { recursive: true, force: true });

  console.log(`Checked slice [${startArg}, ${endArg}) -> ${targetQuestions.length} questions`);
  console.log(`Java compiled & ran: ${javaPassed}/${targetQuestions.length}`);
  console.log(`C++ compiled & ran:  ${cppPassed}/${targetQuestions.length}`);
  console.log(`Python snippets present: ${pythonPresent}/${targetQuestions.length}`);

  if (failures.length > 0) {
    console.error('\nFAILURES:');
    for (const f of failures) {
      console.error(`- [${f.id}][${f.lang}]: ${f.error}`);
    }
    process.exitCode = 1;
  }
}

main();
