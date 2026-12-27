import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { generatePracticeBatch, verifyPracticeQuestion } from '../lib/practice/seedPracticeCore.ts';

function loadEnvLocal() {
  const envPath = path.resolve(process.cwd(), '.env.local');
  if (!fs.existsSync(envPath)) return;
  const content = fs.readFileSync(envPath, 'utf8');
  for (const line of content.split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;
    const eqIdx = trimmed.indexOf('=');
    if (eqIdx === -1) continue;
    const key = trimmed.slice(0, eqIdx).trim();
    let val = trimmed.slice(eqIdx + 1).trim();
    if ((val.startsWith('"') && val.endsWith('"')) || (val.startsWith("'") && val.endsWith("'"))) {
      val = val.slice(1, -1);
    }
    if (!process.env[key]) {
      process.env[key] = val;
    }
  }
}

function parseCliArgs() {
  const args = process.argv.slice(2);
  let category = 'oop';
  let count = 5;
  for (let i = 0; i < args.length; i++) {
    if (args[i] === '--category' && args[i + 1]) {
      category = args[i + 1].trim().toLowerCase();
      i++;
    } else if (args[i] === '--count' && args[i + 1]) {
      count = Math.max(1, Math.min(25, Number(args[i + 1]) || 5));
      i++;
    }
  }
  return { category, count };
}

function titleSimilarity(a: string, b: string): number {
  const tokA = new Set(a.toLowerCase().replace(/[^a-z0-9\s]/g, ' ').split(/\s+/).filter((w) => w.length > 2));
  const tokB = new Set(b.toLowerCase().replace(/[^a-z0-9\s]/g, ' ').split(/\s+/).filter((w) => w.length > 2));
  if (tokA.size === 0 || tokB.size === 0) return 0;
  let same = 0;
  for (const t of tokA) if (tokB.has(t)) same++;
  return same / Math.max(tokA.size, tokB.size);
}

async function main() {
  loadEnvLocal();
  const { category, count } = parseCliArgs();
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) {
    console.error('GEMINI_API_KEY is not configured in environment or .env.local.');
    process.exit(1);
  }

  const dbPath = path.resolve(process.cwd(), 'data', 'careerpilot.db');
  fs.mkdirSync(path.dirname(dbPath), { recursive: true });
  const db = new DatabaseSync(dbPath);
  db.exec(`
    CREATE TABLE IF NOT EXISTS practice_arena_questions (
      id TEXT PRIMARY KEY,
      number INTEGER NOT NULL DEFAULT 1,
      category TEXT NOT NULL,
      topic TEXT NOT NULL,
      subtopic TEXT NOT NULL,
      title TEXT NOT NULL,
      slug TEXT NOT NULL,
      type TEXT NOT NULL DEFAULT 'conceptual',
      difficulty TEXT NOT NULL DEFAULT 'Medium',
      frequency_level TEXT NOT NULL DEFAULT 'medium',
      frequency_note TEXT NOT NULL DEFAULT '',
      description TEXT NOT NULL,
      examples_json TEXT NOT NULL DEFAULT '[]',
      constraints_json TEXT NOT NULL DEFAULT '[]',
      hints_json TEXT NOT NULL DEFAULT '[]',
      approach TEXT NOT NULL DEFAULT '',
      solution TEXT NOT NULL DEFAULT '',
      explanation TEXT NOT NULL DEFAULT '',
      key_points_json TEXT NOT NULL DEFAULT '[]',
      follow_ups_json TEXT NOT NULL DEFAULT '[]',
      expected_complexity TEXT NOT NULL DEFAULT '',
      code_samples_json TEXT NOT NULL DEFAULT '{}',
      starter_code_json TEXT NOT NULL DEFAULT '{}',
      resources_json TEXT NOT NULL DEFAULT '[]',
      tags_json TEXT NOT NULL DEFAULT '[]',
      role_relevance_json TEXT NOT NULL DEFAULT '[]',
      companies_json TEXT NOT NULL DEFAULT '["Commonly asked topic"]',
      points INTEGER NOT NULL DEFAULT 100,
      options_json TEXT NOT NULL DEFAULT '[]',
      correct_answer TEXT NOT NULL DEFAULT '',
      is_active INTEGER NOT NULL DEFAULT 1,
      ai_generated INTEGER NOT NULL DEFAULT 0,
      reviewed INTEGER NOT NULL DEFAULT 1,
      created_at TEXT DEFAULT CURRENT_TIMESTAMP
    );
  `);

  const existingRows = db
    .prepare('SELECT title FROM practice_arena_questions WHERE category = ?')
    .all(category) as Array<{ title: string }>;
  const existingTitles = existingRows.map((r) => r.title);

  console.log(`Generating ${count} questions for "${category}" via Gemini...`);
  const generated = await generatePracticeBatch({
    category,
    count,
    existingTitles,
    apiKey,
    modelName: process.env.GEMINI_MODEL || 'gemini-3.5-flash-lite',
  });

  const maxRow = db
    .prepare('SELECT COALESCE(MAX(number), 0) as maxNum FROM practice_arena_questions WHERE category = ?')
    .get(category) as { maxNum: number };
  let nextNum = Number(maxRow?.maxNum || 0) + 1;

  const insertStmt = db.prepare(`
    INSERT INTO practice_arena_questions (
      id, number, category, topic, subtopic, title, slug, type, difficulty,
      frequency_level, frequency_note, description, hints_json, approach, solution,
      explanation, key_points_json, follow_ups_json, expected_complexity,
      code_samples_json, tags_json, companies_json, points, is_active, ai_generated, reviewed, verified_by_solver
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, 1, 0, ?)
  `);

  let inserted = 0;
  let skipped = 0;
  for (const item of generated) {
    const isDup = existingTitles.some((t) => titleSimilarity(t, item.title) >= 0.75);
    if (isDup) {
      skipped++;
      console.log(`Skipped duplicate: ${item.title}`);
      continue;
    }

    const id = `${category}-ai-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    const slug = `${category}-${item.title.toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 50)}`;
    const hintsJson = JSON.stringify(item.hints.map((text, idx) => ({ level: Math.min(4, idx + 1), text })));
    const pts = item.difficulty === 'Hard' ? 160 : item.difficulty === 'Medium' ? 120 : 90;

    const verification = await verifyPracticeQuestion({
      item,
      category,
      apiKey,
      modelName: process.env.GEMINI_MODEL || 'gemini-3.5-flash-lite',
    });

    insertStmt.run(
      id,
      nextNum++,
      category,
      item.subtopic,
      item.subtopic,
      item.title,
      slug,
      item.type,
      item.difficulty,
      item.frequencyLevel,
      'AI-generated question awaiting admin review.',
      item.description,
      hintsJson,
      item.approach,
      item.solution,
      item.explanation,
      JSON.stringify(item.keyPoints),
      JSON.stringify(item.followUps),
      item.expectedComplexity,
      JSON.stringify(item.codeSamples || {}),
      JSON.stringify(item.tags || []),
      JSON.stringify(['Commonly asked topic']),
      pts,
      verification.verifiedBySolver ? 1 : 0
    );

    existingTitles.push(item.title);
    inserted++;
    console.log(`Queued (ai_generated=true, reviewed=false, verified_by_solver=${verification.verifiedBySolver}): ${item.title}`);
  }

  console.log(`\nDone. Inserted ${inserted}, skipped ${skipped} duplicates. Review at /admin/practice.`);
}

main().catch((err) => {
  console.error(err instanceof Error ? err.message : String(err));
  process.exit(1);
});
