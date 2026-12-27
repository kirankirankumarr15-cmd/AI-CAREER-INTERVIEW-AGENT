export type PackQuestionType = 'mcq' | 'short' | 'coding';

export interface VisibleTestCase {
  input: string;
  expectedOutput: string;
  explanation?: string;
}

export interface HiddenTestCase {
  input: string;
  expectedOutput: string;
}

export interface PackQuestionInternal {
  id: string;
  sectionId: string;
  setLabel: 'A' | 'B' | 'C' | 'IT';
  topic: string;
  subtopic: string;
  difficulty: 'Easy' | 'Medium' | 'Hard';
  type: PackQuestionType;
  prompt: string;
  options?: Array<{ label: 'A' | 'B' | 'C' | 'D'; text: string }>;
  correctOption?: 'A' | 'B' | 'C' | 'D';
  workedSolution: string;
  shortcutTip?: string;
  marks: number;
  // Coding-only fields (starterCode safe for client; hiddenTestCases stay server-side)
  starterCode?: {
    c: string;
    cpp: string;
    java: string;
    python: string;
  };
  constraints?: string;
  timeLimitSec?: number;
  memoryLimitMb?: number;
  visibleTestCases?: VisibleTestCase[];
  hiddenTestCases?: HiddenTestCase[];
}

export interface PackQuestionPublic {
  id: string;
  sectionId: string;
  topic: string;
  subtopic: string;
  difficulty: 'Easy' | 'Medium' | 'Hard';
  type: PackQuestionType;
  prompt: string;
  options?: Array<{ label: 'A' | 'B' | 'C' | 'D'; text: string }>;
  marks: number;
  starterCode?: {
    c: string;
    cpp: string;
    java: string;
    python: string;
  };
  constraints?: string;
  timeLimitSec?: number;
  memoryLimitMb?: number;
  visibleTestCases?: VisibleTestCase[];
}

function makeMcqOptions(
  values: [string, string, string, string],
  correctIdx: number
): {
  options: Array<{ label: 'A' | 'B' | 'C' | 'D'; text: string }>;
  correctOption: 'A' | 'B' | 'C' | 'D';
} {
  const labels: Array<'A' | 'B' | 'C' | 'D'> = ['A', 'B', 'C', 'D'];
  return {
    options: values.map((text, idx) => ({ label: labels[idx], text })),
    correctOption: labels[correctIdx],
  };
}

function buildNumericalQuestions(setLabel: 'A' | 'B' | 'C' | 'IT', count: number, sectionId: string): PackQuestionInternal[] {
  const seedOffset = setLabel === 'A' ? 0 : setLabel === 'B' ? 1 : setLabel === 'C' ? 2 : 3;
  const items: PackQuestionInternal[] = [];

  for (let i = 0; i < count; i++) {
    const family = i % 5;
    const step = i + 1 + seedOffset * 3;
    const id = `tcs-${setLabel}-num-${i + 1}`;
    const correctIdx = (i + seedOffset) % 4;

    if (family === 0) {
      // Percentages / successive discount or markup
      const base = 100 * (2 + (step % 7));
      const inc = 10 + (step % 4) * 5;
      const dec = 10;
      const finalVal = Math.round(base * (1 + inc / 100) * (1 - dec / 100));
      const d = [finalVal - 15, finalVal + 12, finalVal - 8, finalVal + 20];
      const choices: [string, string, string, string] = [
        `Rs. ${d[0]}`,
        `Rs. ${d[1]}`,
        `Rs. ${d[2]}`,
        `Rs. ${d[3]}`,
      ];
      choices[correctIdx] = `Rs. ${finalVal}`;
      const { options, correctOption } = makeMcqOptions(choices, correctIdx);
      items.push({
        id,
        sectionId,
        setLabel,
        topic: 'Numerical Ability',
        subtopic: 'Percentages',
        difficulty: 'Easy',
        type: 'mcq',
        marks: 1,
        prompt: `An electronics item listed at Rs. ${base} increases in price by ${inc}% and then receives a flat ${dec}% clearance discount. What is the final selling price?`,
        options,
        correctOption,
        workedSolution: `Step 1: After +${inc}% markup -> ${base} * ${(1 + inc / 100).toFixed(2)} = Rs. ${Math.round(base * (1 + inc / 100))}.\nStep 2: Apply -${dec}% discount -> * 0.90 = Rs. ${finalVal}.`,
        shortcutTip: 'Multiply base directly by both decimal multipliers instead of rounding mid-way.',
      });
    } else if (family === 1) {
      // Time & Work pair rate
      const a = 6 * (1 + (step % 3)); // 6, 12, 18
      const b = a * 2; // 12, 24, 36 => exact integer days together = (a*b)/(a+b) = (2*a^2)/(3a) = 2a/3 (divisible by 3!)
      const together = (2 * a) / 3;
      const d = [together + 1, together + 2, Math.max(1, together - 1), together + 3];
      const choices: [string, string, string, string] = [`${d[0]} days`, `${d[1]} days`, `${d[2]} days`, `${d[3]} days`];
      choices[correctIdx] = `${together} days`;
      const { options, correctOption } = makeMcqOptions(choices, correctIdx);
      items.push({
        id,
        sectionId,
        setLabel,
        topic: 'Numerical Ability',
        subtopic: 'Time and Work',
        difficulty: 'Medium',
        type: 'mcq',
        marks: 1,
        prompt: `Engineer P completes a deployment module alone in ${a} days, and Engineer Q completes the same module in ${b} days. Working together daily, how many days will they take to finish?`,
        options,
        correctOption,
        workedSolution: `Combined 1-day rate = 1/${a} + 1/${b} = 3/${b} = 1/${together}. Total days = ${together}.`,
        shortcutTip: 'When one worker is 2x slower (`a` and `2a`), joint time is always `(2/3) * a`.',
      });
    } else if (family === 2) {
      // Speed, Distance & Time
      const speedKmH = 36 + (step % 4) * 18; // 36, 54, 72, 90 km/h => m/s = 10, 15, 20, 25
      const speedMs = (speedKmH * 5) / 18;
      const secs = 12 + (step % 5) * 4;
      const dist = speedMs * secs;
      const d = [dist + 30, dist - 20, dist + 60, dist - 40];
      const choices: [string, string, string, string] = [`${d[0]} m`, `${d[1]} m`, `${d[2]} m`, `${d[3]} m`];
      choices[correctIdx] = `${dist} m`;
      const { options, correctOption } = makeMcqOptions(choices, correctIdx);
      items.push({
        id,
        sectionId,
        setLabel,
        topic: 'Numerical Ability',
        subtopic: 'Time-Speed-Distance',
        difficulty: 'Easy',
        type: 'mcq',
        marks: 1,
        prompt: `A shuttle train travels steadily at ${speedKmH} km/h. What distance (in meters) does it cover in ${secs} seconds?`,
        options,
        correctOption,
        workedSolution: `Convert speed: ${speedKmH} * (5/18) = ${speedMs} m/s. Distance = ${speedMs} * ${secs} = ${dist} m.`,
        shortcutTip: 'Multiply km/h by 5/18 immediately whenever time is given in seconds.',
      });
    } else if (family === 3) {
      // Simple Interest exact integer
      const p = 2000 * (1 + (step % 5));
      const r = 5 + (step % 4) * 2;
      const t = 2 + (step % 3);
      const si = (p * r * t) / 100;
      const d = [si + 120, si - 100, si + 240, si - 200];
      const choices: [string, string, string, string] = [`Rs. ${d[0]}`, `Rs. ${d[1]}`, `Rs. ${d[2]}`, `Rs. ${d[3]}`];
      choices[correctIdx] = `Rs. ${si}`;
      const { options, correctOption } = makeMcqOptions(choices, correctIdx);
      items.push({
        id,
        sectionId,
        setLabel,
        topic: 'Numerical Ability',
        subtopic: 'Simple and Compound Interest',
        difficulty: 'Easy',
        type: 'mcq',
        marks: 1,
        prompt: `Calculate the Simple Interest earned on Rs. ${p} invested at ${r}% per annum for ${t} years.`,
        options,
        correctOption,
        workedSolution: `SI = (P * R * T) / 100 = (${p} * ${r} * ${t}) / 100 = Rs. ${si}.`,
        shortcutTip: 'Compute `(R * T)%` of Principal in one mental step.',
      });
    } else {
      // Ratio & Sharing
      const ratioA = 2 + (step % 3);
      const ratioB = ratioA + 3;
      const unit = 150 + (step % 4) * 50;
      const totalAmt = (ratioA + ratioB) * unit;
      const shareB = ratioB * unit;
      const d = [shareB - 100, shareB + 150, shareB - 200, shareB + 250];
      const choices: [string, string, string, string] = [`Rs. ${d[0]}`, `Rs. ${d[1]}`, `Rs. ${d[2]}`, `Rs. ${d[3]}`];
      choices[correctIdx] = `Rs. ${shareB}`;
      const { options, correctOption } = makeMcqOptions(choices, correctIdx);
      items.push({
        id,
        sectionId,
        setLabel,
        topic: 'Numerical Ability',
        subtopic: 'Ratio and Proportion',
        difficulty: 'Medium',
        type: 'mcq',
        marks: 1,
        prompt: `A bonus pool of Rs. ${totalAmt} is divided between two analysts in the ratio ${ratioA}:${ratioB}. How much does the larger share receive?`,
        options,
        correctOption,
        workedSolution: `Total ratio parts = ${ratioA} + ${ratioB} = ${ratioA + ratioB}. 1 part = ${totalAmt}/${ratioA + ratioB} = ${unit}. Larger share (${ratioB} parts) = Rs. ${shareB}.`,
        shortcutTip: 'Divide total cleanly by sum of ratio terms first.',
      });
    }
  }
  return items;
}

const VERBAL_BANK: Array<{ subtopic: string; prompt: string; opts: [string, string, string, string]; ans: 'A' | 'B' | 'C' | 'D'; exp: string }> = [
  { subtopic: 'Grammar', prompt: 'Choose the grammatically correct sentence:', opts: ['Neither the lead engineer nor the interns was late.', 'Neither the lead engineer nor the interns were late.', 'Neither the lead engineer or the interns were late.', 'Neither the lead engineer nor the interns are been late.'], ans: 'B', exp: 'With "neither...nor", the verb agrees with the closer subject ("interns" -> plural "were").' },
  { subtopic: 'Vocabulary', prompt: 'Select the closest synonym of PRAGMATIC:', opts: ['Practical and realistic', 'Overly idealistic', 'Carelessly hasty', 'Stubbornly secretive'], ans: 'A', exp: 'Pragmatic means dealing with things sensibly and realistically.' },
  { subtopic: 'Grammar', prompt: 'Identify the correctly punctuated clause:', opts: ['The service failed, however, the failover node recovered.', 'The service failed; however, the failover node recovered.', 'The service failed however; the failover node recovered.', 'The service failed: however the failover node recovered.'], ans: 'B', exp: 'Use a semicolon before conjunctive adverbs ("however") joining two independent clauses.' },
  { subtopic: 'Sentence Completion', prompt: 'Because the API lacked rate limiting, a sudden traffic spike _____ the primary database.', opts: ['alleviated', 'overwhelmed', 'corroborated', 'placated'], ans: 'B', exp: '"Overwhelmed" matches the cause-effect impact of an unthrottled spike.' },
  { subtopic: 'Vocabulary', prompt: 'Select the antonym of TRANSIENT:', opts: ['Brief', 'Permanent', 'Fleeting', 'Momentary'], ans: 'B', exp: 'Transient means temporary or short-lived; Permanent is its direct opposite.' },
  { subtopic: 'Error Spotting', prompt: 'Pick the sentence with NO subject-verb or preposition error:', opts: ['She insisted to review the pull request.', 'She insisted on reviewing the pull request.', 'She insisted for reviewing the pull request.', 'She insisted reviewing on the pull request.'], ans: 'B', exp: 'Correct idiomatic usage is "insist on + gerund".' },
  { subtopic: 'Grammar', prompt: 'Choose the proper conditional form: "If the team _____ automated tests earlier, the regression would have been caught."', opts: ['ran', 'had run', 'has run', 'would run'], ans: 'B', exp: 'Third conditional requires Past Perfect ("had run") in the if-clause.' },
  { subtopic: 'Vocabulary', prompt: 'Choose the word meaning "concise and forcefully expressive":', opts: ['Verbose', 'Terse', 'Ambiguous', 'Redundant'], ans: 'B', exp: '"Terse" (or succinct) indicates brief, clear phrasing without filler.' },
  { subtopic: 'Sentence Completion', prompt: 'Consistent logging enabled engineers to isolate the root cause with remarkable _____.', opts: ['precision', 'hesitation', 'obscurity', 'indifference'], ans: 'A', exp: '"Precision" denotes exact accuracy in root-cause identification.' },
  { subtopic: 'Grammar', prompt: 'Which sentence places the modifier correctly without ambiguity?', opts: ['Walking into the server room, the blinking rack caught Priya\'s eye.', 'Walking into the server room, Priya noticed the blinking rack.', 'The blinking rack, walking into the server room, caught Priya\'s eye.', 'Having blinked into the server room, Priya noticed the rack.'], ans: 'B', exp: 'The subject immediately following the participial phrase must perform the walking ("Priya").' },
];

function buildVerbalQuestions(setLabel: 'A' | 'B' | 'C' | 'IT', count: number, sectionId: string): PackQuestionInternal[] {
  const offset = setLabel === 'A' ? 0 : setLabel === 'B' ? 3 : setLabel === 'C' ? 5 : 7;
  const items: PackQuestionInternal[] = [];
  for (let i = 0; i < count; i++) {
    const base = VERBAL_BANK[(i + offset) % VERBAL_BANK.length];
    const variantSuffix = i >= VERBAL_BANK.length ? ` (Variant ${Math.floor(i / VERBAL_BANK.length) + 1})` : '';
    const labels: Array<'A' | 'B' | 'C' | 'D'> = ['A', 'B', 'C', 'D'];
    items.push({
      id: `tcs-${setLabel}-verb-${i + 1}`,
      sectionId,
      setLabel,
      topic: 'Verbal Ability',
      subtopic: base.subtopic,
      difficulty: i % 3 === 2 ? 'Medium' : 'Easy',
      type: 'mcq',
      marks: 1,
      prompt: `${base.prompt}${variantSuffix}`,
      options: base.opts.map((text, idx) => ({ label: labels[idx], text })),
      correctOption: base.ans,
      workedSolution: base.exp,
      shortcutTip: 'Check subject-verb agreement and modifier attachment before picking an option.',
    });
  }
  return items;
}

function buildReasoningQuestions(setLabel: 'A' | 'B' | 'C' | 'IT', count: number, sectionId: string): PackQuestionInternal[] {
  const offset = setLabel === 'A' ? 1 : setLabel === 'B' ? 2 : setLabel === 'C' ? 3 : 4;
  const items: PackQuestionInternal[] = [];
  for (let i = 0; i < count; i++) {
    const fam = i % 4;
    const k = i + offset + 1;
    const correctIdx = (i + offset) % 4;
    if (fam === 0) {
      // Quadratic/arithmetic difference number series
      const start = k * 2;
      const d1 = 3, d2 = 5, d3 = 7, d4 = 9, d5 = 11;
      const t1 = start;
      const t2 = t1 + d1;
      const t3 = t2 + d2;
      const t4 = t3 + d3;
      const t5 = t4 + d4;
      const next = t5 + d5;
      const c: [string, string, string, string] = [`${next - 2}`, `${next + 2}`, `${next - 4}`, `${next + 4}`];
      c[correctIdx] = `${next}`;
      const { options, correctOption } = makeMcqOptions(c, correctIdx);
      items.push({
        id: `tcs-${setLabel}-reas-${i + 1}`,
        sectionId,
        setLabel,
        topic: 'Reasoning Ability',
        subtopic: 'Number Series',
        difficulty: 'Easy',
        type: 'mcq',
        marks: 1,
        prompt: `Find the next number in the pattern: ${t1}, ${t2}, ${t3}, ${t4}, ${t5}, ?`,
        options,
        correctOption,
        workedSolution: `Successive differences increase by +2 (+3, +5, +7, +9), so next difference = +11 -> ${t5} + 11 = ${next}.`,
        shortcutTip: 'Subtract consecutive terms immediately to expose arithmetic patterns.',
      });
    } else if (fam === 1) {
      // Direction sense right-triangle distance
      const mult = 1 + (k % 4);
      const north = 3 * mult;
      const east = 4 * mult;
      const dist = 5 * mult;
      const c: [string, string, string, string] = [`${north + east} m`, `${dist + 2} m`, `${Math.max(2, dist - 3)} m`, `${dist + 5} m`];
      c[correctIdx] = `${dist} m`;
      const { options, correctOption } = makeMcqOptions(c, correctIdx);
      items.push({
        id: `tcs-${setLabel}-reas-${i + 1}`,
        sectionId,
        setLabel,
        topic: 'Reasoning Ability',
        subtopic: 'Direction Sense',
        difficulty: 'Easy',
        type: 'mcq',
        marks: 1,
        prompt: `An autonomous bot drives ${north} m North, turns right cleanly, and drives ${east} m East. What is its shortest Euclidean distance back to the origin?`,
        options,
        correctOption,
        workedSolution: `By Pythagoras: sqrt(${north}^2 + ${east}^2) = 5 * ${mult} = ${dist} m.`,
        shortcutTip: 'Recognize 3-4-5 right triangle multiples instantly.',
      });
    } else if (fam === 2) {
      // Letter shift cipher
      const shift = 1 + (k % 3);
      const word = 'DATA';
      const encoded = word
        .split('')
        .map((ch) => String.fromCharCode(ch.charCodeAt(0) + shift))
        .join('');
      const target = 'NODE';
      const ansWord = target
        .split('')
        .map((ch) => String.fromCharCode(ch.charCodeAt(0) + shift))
        .join('');
      const c: [string, string, string, string] = ['OPCF', 'PQEJ', 'MNCD', 'QRGH'];
      c[correctIdx] = ansWord;
      const { options, correctOption } = makeMcqOptions(c, correctIdx);
      items.push({
        id: `tcs-${setLabel}-reas-${i + 1}`,
        sectionId,
        setLabel,
        topic: 'Reasoning Ability',
        subtopic: 'Coding-Decoding',
        difficulty: 'Medium',
        type: 'mcq',
        marks: 1,
        prompt: `In a substitution cipher, "${word}" maps to "${encoded}". Following the exact same rule, how is "${target}" encoded?`,
        options,
        correctOption,
        workedSolution: `Each letter shifts forward by +${shift} alphabet position(s): ${target} -> ${ansWord}.`,
        shortcutTip: 'Check shift on first AND last character to reject traps quickly.',
      });
    } else {
      // Syllogism
      const choices: [string, string, string, string] = [
        'Only Conclusion I follows',
        'Only Conclusion II follows',
        'Both Conclusions follow',
        'Neither Conclusion follows',
      ];
      const { options, correctOption } = makeMcqOptions(choices, 0);
      items.push({
        id: `tcs-${setLabel}-reas-${i + 1}`,
        sectionId,
        setLabel,
        topic: 'Reasoning Ability',
        subtopic: 'Syllogisms',
        difficulty: 'Medium',
        type: 'mcq',
        marks: 1,
        prompt: `Statements: All nodes are servers. No server is offline. Conclusions: I) No node is offline. II) All servers are nodes.`,
        options,
        correctOption,
        workedSolution: `Since every node is inside servers and servers are disjoint from offline, No node is offline (I true). Converse "All servers are nodes" is not guaranteed (II false).`,
        shortcutTip: '"All A are B" never implies "All B are A".',
      });
    }
  }
  return items;
}

function buildAdvancedQuantQuestions(setLabel: 'A' | 'B' | 'C' | 'IT', count: number, sectionId: string): PackQuestionInternal[] {
  const offset = setLabel === 'A' ? 0 : setLabel === 'B' ? 1 : 2;
  const items: PackQuestionInternal[] = [];
  for (let i = 0; i < count; i++) {
    const step = i + 1 + offset * 2;
    const correctIdx = (i + offset) % 4;
    if (i % 3 === 0) {
      // CI - SI 2 years
      const p = 10000 * (1 + (step % 4));
      const r = 6 + (step % 3) * 2; // 6%, 8%, 10%
      const diff = (p * r * r) / 10000;
      const c: [string, string, string, string] = [`Rs. ${diff + 40}`, `Rs. ${diff - 20}`, `Rs. ${diff + 80}`, `Rs. ${diff + 120}`];
      c[correctIdx] = `Rs. ${diff}`;
      const { options, correctOption } = makeMcqOptions(c, correctIdx);
      items.push({
        id: `tcs-${setLabel}-advq-${i + 1}`,
        sectionId,
        setLabel,
        topic: 'Advanced Quantitative',
        subtopic: 'Simple and Compound Interest',
        difficulty: 'Hard',
        type: 'mcq',
        marks: 2,
        prompt: `Compute (CI - SI) at ${r}% annual compound interest over 2 years on a principal of Rs. ${p}.`,
        options,
        correctOption,
        workedSolution: `For 2 years, CI - SI = P * (r/100)^2 = ${p} * (${r}/100)^2 = Rs. ${diff}.`,
        shortcutTip: 'Memorize 2-year diff formula `P * (r/100)^2`.',
      });
    } else if (i % 3 === 1) {
      // Probability independent events
      const p1 = 1 + (step % 3); // numerator over 10 -> 0.1, 0.2, 0.3
      const p2 = 2; // 0.2
      const miss = ((10 - p1) * (10 - p2)) / 100;
      const ans = Math.round((1 - miss) * 100) / 100;
      const c: [string, string, string, string] = ['0.12', '0.50', '0.64', '0.24'];
      c[correctIdx] = ans.toFixed(2);
      const { options, correctOption } = makeMcqOptions(c, correctIdx);
      items.push({
        id: `tcs-${setLabel}-advq-${i + 1}`,
        sectionId,
        setLabel,
        topic: 'Advanced Quantitative',
        subtopic: 'Probability',
        difficulty: 'Medium',
        type: 'mcq',
        marks: 2,
        prompt: `Two independent cache nodes have failure probabilities ${(p1 / 10).toFixed(1)} and 0.2 in a peak hour. What is the probability that at least one node fails?`,
        options,
        correctOption,
        workedSolution: `P(at least one) = 1 - P(both healthy) = 1 - (${(1 - p1 / 10).toFixed(1)} * 0.8) = ${ans.toFixed(2)}.`,
        shortcutTip: 'Always solve "at least one" using `1 - P(none)`.',
      });
    } else {
      // Permutations nCr committee
      const n = 5 + (step % 3); // 5, 6, 7
      const ans = (n * (n - 1)) / 2;
      const c: [string, string, string, string] = [`${ans + 3}`, `${ans - 2}`, `${ans * 2}`, `${ans + 5}`];
      c[correctIdx] = `${ans}`;
      const { options, correctOption } = makeMcqOptions(c, correctIdx);
      items.push({
        id: `tcs-${setLabel}-advq-${i + 1}`,
        sectionId,
        setLabel,
        topic: 'Advanced Quantitative',
        subtopic: 'Permutations and Combinations',
        difficulty: 'Medium',
        type: 'mcq',
        marks: 2,
        prompt: `From ${n} engineers, how many distinct 2-person on-call pairs can be selected?`,
        options,
        correctOption,
        workedSolution: `C(${n}, 2) = ${n} * ${n - 1} / 2 = ${ans}.`,
        shortcutTip: 'Handshakes / pairs count = `n*(n-1)/2`.',
      });
    }
  }
  return items;
}

const TCS_CODING_PROBLEMS: Record<'A' | 'B' | 'C' | 'IT', [PackQuestionInternal, PackQuestionInternal]> = {
  A: [
    {
      id: 'tcs-A-code-1',
      sectionId: 'part-b-coding',
      setLabel: 'A',
      topic: 'Advanced Coding',
      subtopic: 'Arrays',
      difficulty: 'Medium',
      type: 'coding',
      marks: 25,
      prompt: `**Subarray Sum Divisible Check / Equilibrium Count (Original TCS-Style Problem)**\n\nGiven an array \`nums\` of \`N\` integers, return the count of equilibrium indices \`i\` where the sum of elements strictly left of \`i\` equals the sum strictly right of \`i\`.`,
      constraints: '1 <= N <= 10^5, -10^4 <= nums[i] <= 10^4',
      timeLimitSec: 2,
      memoryLimitMb: 256,
      workedSolution: 'Compute totalSum first. Maintain running leftSum; at index i, rightSum = totalSum - leftSum - nums[i]. If leftSum == rightSum increment count, then leftSum += nums[i].',
      visibleTestCases: [
        { input: 'nums = [1, 7, 3, 6, 5, 6]', expectedOutput: '1 (index 3)' },
        { input: 'nums = [1, 2, 3]', expectedOutput: '0' },
      ],
      hiddenTestCases: [
        { input: 'nums = [0, 0, 0]', expectedOutput: '3' },
        { input: 'nums = [2, 1, -1]', expectedOutput: '1' },
      ],
      starterCode: {
        c: `#include <stdio.h>\nint countEquilibrium(const int* a, int n) {\n    // Write O(n) prefix solution\n    return 0;\n}`,
        cpp: `#include <vector>\nusing namespace std;\nint countEquilibrium(const vector<int>& nums) {\n    return 0;\n}`,
        java: `class Solution {\n    public int countEquilibrium(int[] nums) {\n        return 0;\n    }\n}`,
        python: `def count_equilibrium(nums: list[int]) -> int:\n    pass`,
      },
    },
    {
      id: 'tcs-A-code-2',
      sectionId: 'part-b-coding',
      setLabel: 'A',
      topic: 'Advanced Coding',
      subtopic: 'Hashing & Strings',
      difficulty: 'Hard',
      type: 'coding',
      marks: 25,
      prompt: `**Minimum Window Substring Length with Unique Characters**\n\nGiven an ASCII log string \`s\`, find the length of the smallest contiguous substring containing every distinct character present anywhere in \`s\`.`,
      constraints: '1 <= |s| <= 10^5',
      timeLimitSec: 2,
      memoryLimitMb: 256,
      workedSolution: 'Count distinct unique characters U across s. Expand sliding window right until window distinct count == U, then shrink left greedily updating minLen.',
      visibleTestCases: [
        { input: 's = "aabcbcdbca"', expectedOutput: '4 ("dbca")' },
        { input: 's = "aaab"', expectedOutput: '2 ("ab")' },
      ],
      hiddenTestCases: [
        { input: 's = "abcda"', expectedOutput: '4' },
        { input: 's = "zzzz"', expectedOutput: '1' },
      ],
      starterCode: {
        c: `#include <stdio.h>\nint minDistinctWindow(const char* s) { return 0; }`,
        cpp: `#include <string>\nusing namespace std;\nint minDistinctWindow(const string& s) { return 0; }`,
        java: `class Solution {\n    public int minDistinctWindow(String s) {\n        return 0;\n    }\n}`,
        python: `def min_distinct_window(s: str) -> int:\n    pass`,
      },
    },
  ],
  B: [
    {
      id: 'tcs-B-code-1',
      sectionId: 'part-b-coding',
      setLabel: 'B',
      topic: 'Advanced Coding',
      subtopic: 'Arrays',
      difficulty: 'Medium',
      type: 'coding',
      marks: 25,
      prompt: `**Zeroes-End In-Place Partitioning While Preserving Order**\n\nGiven packet batch sizes \`nums[]\`, move all \`0\` values to the end of the array in-place while maintaining the relative order of non-zero batches.`,
      constraints: '1 <= N <= 10^5',
      timeLimitSec: 2,
      memoryLimitMb: 256,
      workedSolution: 'Use two pointers `writeIdx = 0`; copy non-zeros forward then fill remaining slots with `0`. O(n) time, O(1) space.',
      visibleTestCases: [{ input: 'nums = [0, 1, 0, 3, 12]', expectedOutput: '[1, 3, 12, 0, 0]' }],
      hiddenTestCases: [{ input: 'nums = [0, 0, 5]', expectedOutput: '[5, 0, 0]' }],
      starterCode: {
        c: `void packNonZero(int* nums, int n) {}`,
        cpp: `#include <vector>\nusing namespace std;\nvoid packNonZero(vector<int>& nums) {}`,
        java: `class Solution { public void packNonZero(int[] nums) {} }`,
        python: `def pack_non_zero(nums: list[int]) -> list[int]:\n    pass`,
      },
    },
    {
      id: 'tcs-B-code-2',
      sectionId: 'part-b-coding',
      setLabel: 'B',
      topic: 'Advanced Coding',
      subtopic: 'Strings',
      difficulty: 'Hard',
      type: 'coding',
      marks: 25,
      prompt: `**Balanced Brackets With Minimum Removals**\n\nGiven a command string containing \`(\`, \`)\`, \`[\`, \`]\`, \`{\`, \`}\` and lowercase letters, return the minimum number of bracket characters to delete so the string becomes validly balanced.`,
      constraints: '1 <= |s| <= 10^5',
      timeLimitSec: 2,
      memoryLimitMb: 256,
      workedSolution: 'Maintain stack of unmatched opening bracket positions; every unmatched closing bracket adds 1 to deletion count cleanly alongside remaining unclosed stack entries.',
      visibleTestCases: [{ input: 's = "a(b)c))"', expectedOutput: '1' }],
      hiddenTestCases: [{ input: 's = ")("', expectedOutput: '2' }],
      starterCode: {
        c: `int minBracketRemovals(const char* s) { return 0; }`,
        cpp: `#include <string>\nusing namespace std;\nint minBracketRemovals(const string& s) { return 0; }`,
        java: `class Solution { public int minBracketRemovals(String s) { return 0; } }`,
        python: `def min_bracket_removals(s: str) -> int:\n    pass`,
      },
    },
  ],
  C: [
    {
      id: 'tcs-C-code-1',
      sectionId: 'part-b-coding',
      setLabel: 'C',
      topic: 'Advanced Coding',
      subtopic: 'Arrays & Prefix',
      difficulty: 'Medium',
      type: 'coding',
      marks: 25,
      prompt: `**Product of Array Except Self Without Division**\n\nGiven an array \`nums\`, construct \`ans[]\` where \`ans[i]\` equals the product of all elements except \`nums[i]\` in \`O(n)\` time without using division.`,
      constraints: '2 <= N <= 10^5',
      timeLimitSec: 2,
      memoryLimitMb: 256,
      workedSolution: 'First pass computes left prefix products into `ans[i]`; second reverse pass accumulates right suffix product multiplying into `ans[i]`.',
      visibleTestCases: [{ input: 'nums = [1, 2, 3, 4]', expectedOutput: '[24, 12, 8, 6]' }],
      hiddenTestCases: [{ input: 'nums = [-1, 1, 0, -3, 3]', expectedOutput: '[0, 0, 9, 0, 0]' }],
      starterCode: {
        c: `void productExceptSelf(const int* nums, int n, int* out) {}`,
        cpp: `#include <vector>\nusing namespace std;\nvector<int> productExceptSelf(const vector<int>& nums) { return {}; }`,
        java: `class Solution { public int[] productExceptSelf(int[] nums) { return new int[0]; } }`,
        python: `def product_except_self(nums: list[int]) -> list[int]:\n    pass`,
      },
    },
    {
      id: 'tcs-C-code-2',
      sectionId: 'part-b-coding',
      setLabel: 'C',
      topic: 'Advanced Coding',
      subtopic: 'Sliding Window',
      difficulty: 'Hard',
      type: 'coding',
      marks: 25,
      prompt: `**Max Sum Circular Subarray**\n\nGiven a circular integer buffer \`nums\`, return the maximum possible sum of a non-empty contiguous subarray (wrapping allowed at most once).`,
      constraints: '1 <= N <= 10^5',
      timeLimitSec: 2,
      memoryLimitMb: 256,
      workedSolution: 'Max circular sum is `max(normalKadaneMax, totalSum - normalKadaneMin)`, falling back to `normalKadaneMax` when all integers are negative (`normalKadaneMax < 0`).',
      visibleTestCases: [{ input: 'nums = [5, -3, 5]', expectedOutput: '10' }],
      hiddenTestCases: [{ input: 'nums = [-3, -2, -3]', expectedOutput: '-2' }],
      starterCode: {
        c: `int maxCircularSubarray(const int* a, int n) { return 0; }`,
        cpp: `#include <vector>\nusing namespace std;\nint maxCircularSubarray(const vector<int>& nums) { return 0; }`,
        java: `class Solution { public int maxCircularSubarray(int[] nums) { return 0; } }`,
        python: `def max_circular_subarray(nums: list[int]) -> int:\n    pass`,
      },
    },
  ],
  IT: [
    {
      id: 'tcs-IT-code-1',
      sectionId: 'it-coding',
      setLabel: 'IT',
      topic: 'Coding Assessment',
      subtopic: 'Hashing',
      difficulty: 'Easy',
      type: 'coding',
      marks: 20,
      prompt: `**First Non-Repeating Character Index**\n\nReturn the 0-based index of the first character in string \`s\` appearing exactly once, or \`-1\` if every character repeats.`,
      constraints: '1 <= |s| <= 10^5',
      timeLimitSec: 2,
      memoryLimitMb: 256,
      workedSolution: 'Count character frequencies in a 26-slot array on pass 1; scan \`s\` on pass 2 returning first index with count == 1.',
      visibleTestCases: [{ input: 's = "careerpilot"', expectedOutput: '0 (\'c\')' }],
      hiddenTestCases: [{ input: 's = "aabbcc"', expectedOutput: '-1' }],
      starterCode: {
        c: `int firstUniqueChar(const char* s) { return -1; }`,
        cpp: `#include <string>\nusing namespace std;\nint firstUniqueChar(const string& s) { return -1; }`,
        java: `class Solution { public int firstUniqueChar(String s) { return -1; } }`,
        python: `def first_unique_char(s: str) -> int:\n    pass`,
      },
    },
    {
      id: 'tcs-IT-code-2',
      sectionId: 'it-coding',
      setLabel: 'IT',
      topic: 'Coding Assessment',
      subtopic: 'Arrays',
      difficulty: 'Medium',
      type: 'coding',
      marks: 20,
      prompt: `**Merge Overlapping Intervals**\n\nGiven an array of intervals \`[start, end]\`, merge all overlapping intervals and return the compressed sorted list.`,
      constraints: '1 <= N <= 10^5',
      timeLimitSec: 2,
      memoryLimitMb: 256,
      workedSolution: 'Sort intervals by start time, then linearly extend last merged end whenever `next.start <= last.end`.',
      visibleTestCases: [{ input: '[[1,3],[2,6],[8,10]]', expectedOutput: '[[1,6],[8,10]]' }],
      hiddenTestCases: [{ input: '[[1,4],[4,5]]', expectedOutput: '[[1,5]]' }],
      starterCode: {
        c: `// Write mergeIntervals`,
        cpp: `#include <vector>\nusing namespace std;\nvector<vector<int>> mergeIntervals(vector<vector<int>>& intervals) { return {}; }`,
        java: `class Solution { public int[][] merge(int[][] intervals) { return new int[0][0]; } }`,
        python: `def merge_intervals(intervals: list[list[int]]) -> list[list[int]]:\n    pass`,
      },
    },
  ],
};

const GENERIC_IT_CS_MCQS: Array<{ subtopic: string; prompt: string; opts: [string, string, string, string]; ans: 'A' | 'B' | 'C' | 'D'; exp: string }> = [
  { subtopic: 'DSA', prompt: 'What is the worst-case time complexity of searching a balanced AVL tree with N nodes?', opts: ['O(1)', 'O(log N)', 'O(N)', 'O(N log N)'], ans: 'B', exp: 'AVL keeps height bounded at O(log N) via rotations.' },
  { subtopic: 'DSA', prompt: 'Which data structure naturally powers Breadth-First Search (BFS)?', opts: ['Stack', 'Queue', 'Min-Heap', 'Disjoint Set'], ans: 'B', exp: 'BFS explores level by level using a FIFO Queue.' },
  { subtopic: 'DSA', prompt: 'What is the space complexity of recursive Merge Sort on an array of size N?', opts: ['O(1)', 'O(log N)', 'O(N)', 'O(N^2)'], ans: 'C', exp: 'Merging requires O(N) auxiliary buffer space.' },
  { subtopic: 'DSA', prompt: 'Which sorting algorithm achieves O(N) worst-case when elements are drawn from a small bounded integer range [0..K]?', opts: ['Quick Sort', 'Counting Sort', 'Heap Sort', 'Merge Sort'], ans: 'B', exp: 'Counting Sort runs in O(N + K) non-comparatively.' },
  { subtopic: 'DBMS', prompt: 'Which ACID property guarantees that committed changes survive power failures?', opts: ['Atomicity', 'Consistency', 'Isolation', 'Durability'], ans: 'D', exp: 'Durability ensures WAL/disk persistence outlives crashes.' },
  { subtopic: 'DBMS', prompt: 'Which SQL clause filters groups AFTER `GROUP BY` aggregation?', opts: ['WHERE', 'HAVING', 'DISTINCT', 'ORDER BY'], ans: 'B', exp: '`HAVING` filters grouped aggregate results.' },
  { subtopic: 'DBMS', prompt: 'In database indexing, why do B+ Trees suit range queries better than Hash Indexes?', opts: ['Zero pointers stored', 'Sorted leaf pages linked sequentially', 'Smaller key hashes', 'No root node'], ans: 'B', exp: 'B+ Tree leaves stay sorted and doubly-linked for fast range scans.' },
  { subtopic: 'DBMS', prompt: 'What anomaly happens when Transaction A reads a row modified by uncommitted Transaction B that later rolls back?', opts: ['Phantom Read', 'Dirty Read', 'Lost Update', 'Write Skew'], ans: 'B', exp: 'Reading uncommitted changes that get rolled back is a Dirty Read.' },
  { subtopic: 'OS', prompt: 'Which CPU scheduling metric benefits most from Shortest Job First (SJF) non-preemptively?', opts: ['Throughput', 'Average Waiting Time', 'Zero starvation', 'Fixed time slice'], ans: 'B', exp: 'SJF provably minimizes average waiting time for a fixed ready batch.' },
  { subtopic: 'OS', prompt: 'Which component speeds up virtual-to-physical page translations by caching recent PTEs?', opts: ['ALU', 'TLB', 'DMA', 'Interrupt Controller'], ans: 'B', exp: 'Translation Lookaside Buffer caches recent page table translations in hardware.' },
  { subtopic: 'OS', prompt: 'Which condition is broken when every thread locks Mutex A before Mutex B in global numerical order?', opts: ['Mutual Exclusion', 'Hold and Wait', 'Circular Wait', 'No Preemption'], ans: 'C', exp: 'Total lock ordering forms a DAG, making Circular Wait impossible.' },
  { subtopic: 'OS', prompt: 'What state describes a terminated child process waiting for its parent to call `wait()`?', opts: ['Orphan', 'Zombie', 'Blocked', 'Daemon'], ans: 'B', exp: 'A Zombie retains its PID slot holding exit status until reaped.' },
  { subtopic: 'CN', prompt: 'Which OSI layer handles MAC addressing and Switch forwarding?', opts: ['Physical Layer', 'Data Link Layer (Layer 2)', 'Network Layer (Layer 3)', 'Transport Layer'], ans: 'B', exp: 'Ethernet frames and MAC tables operate at Layer 2.' },
  { subtopic: 'CN', prompt: 'Why does HTTPS encrypt bulk application data with AES/ChaCha20 instead of pure RSA?', opts: ['RSA only encrypts small payloads slowly; symmetric AEAD is orders of magnitude faster', 'RSA has no keys', 'Browsers ban symmetric crypto', 'AES needs no key exchange'], ans: 'A', exp: 'TLS uses asymmetric ECDHE/RSA for key exchange + auth, then symmetric AEAD for bulk bytes.' },
  { subtopic: 'CN', prompt: 'Which DNS record maps a domain name cleanly to an IPv6 address?', opts: ['A', 'CNAME', 'AAAA', 'TXT'], ans: 'C', exp: 'AAAA holds 128-bit IPv6 addresses; A holds 32-bit IPv4.' },
  { subtopic: 'CN', prompt: 'Which protocol operates reliably via 3-way handshake, sequence numbers, and ACKs?', opts: ['UDP', 'TCP', 'ICMP', 'ARP'], ans: 'B', exp: 'TCP guarantees ordered, reliable delivery.' },
  { subtopic: 'OOP', prompt: 'Which SOLID principle forbids forcing a printer driver to implement `scan()` if it only prints?', opts: ['SRP', 'OCP', 'LSP', 'ISP'], ans: 'D', exp: 'Interface Segregation Principle splits fat interfaces into small role contracts.' },
  { subtopic: 'OOP', prompt: 'Which GoF pattern wraps an incompatible third-party interface into a contract expected by clients?', opts: ['Adapter', 'Singleton', 'Builder', 'Observer'], ans: 'A', exp: 'Adapter translates one interface cleanly into another.' },
  { subtopic: 'OOP', prompt: 'Which polymorphism mechanism resolves overridden methods dynamically via vtables?', opts: ['Compile-time Overloading', 'Runtime Dynamic Dispatch', 'C++ Macros', 'Static Methods'], ans: 'B', exp: 'Runtime polymorphism resolves virtual/overridden methods by concrete heap instance.' },
  { subtopic: 'OOP', prompt: 'Which pattern isolates step-by-step configuration of complex immutable objects cleanly?', opts: ['Flyweight', 'Builder', 'Memento', 'Mediator'], ans: 'B', exp: 'Builder solves telescoping constructors cleanly.' },
];

export function getQuestionsForBlueprintSet(mode: string, setLabel: 'A' | 'B' | 'C' | 'IT' = 'A'): PackQuestionInternal[] {
  if (mode === 'generic_it' || setLabel === 'IT') {
    const labels: Array<'A' | 'B' | 'C' | 'D'> = ['A', 'B', 'C', 'D'];
    const csQuestions: PackQuestionInternal[] = GENERIC_IT_CS_MCQS.map((q, idx) => ({
      id: `tcs-IT-cs-${idx + 1}`,
      sectionId: 'it-core-cs',
      setLabel: 'IT',
      topic: 'Core CS',
      subtopic: q.subtopic,
      difficulty: 'Medium',
      type: 'mcq',
      marks: 1,
      prompt: q.prompt,
      options: q.opts.map((text, i) => ({ label: labels[i], text })),
      correctOption: q.ans,
      workedSolution: q.exp,
      shortcutTip: 'Eliminate options contradicting fundamental invariants first.',
    }));
    return [
      ...buildNumericalQuestions('IT', 15, 'it-aptitude'),
      ...buildVerbalQuestions('IT', 15, 'it-verbal'),
      ...buildReasoningQuestions('IT', 15, 'it-reasoning'),
      ...csQuestions,
      ...TCS_CODING_PROBLEMS.IT,
    ];
  }

  return [
    ...buildNumericalQuestions(setLabel, 20, 'part-a-numerical'),
    ...buildVerbalQuestions(setLabel, 25, 'part-a-verbal'),
    ...buildReasoningQuestions(setLabel, 20, 'part-a-reasoning'),
    ...buildAdvancedQuantQuestions(setLabel, 15, 'part-b-adv-quant'),
    ...TCS_CODING_PROBLEMS[setLabel],
  ];
}

export function sanitizePackQuestion(q: PackQuestionInternal): PackQuestionPublic {
  return {
    id: q.id,
    sectionId: q.sectionId,
    topic: q.topic,
    subtopic: q.subtopic,
    difficulty: q.difficulty,
    type: q.type,
    prompt: q.prompt,
    options: q.options,
    marks: q.marks,
    starterCode: q.starterCode,
    constraints: q.constraints,
    timeLimitSec: q.timeLimitSec,
    memoryLimitMb: q.memoryLimitMb,
    visibleTestCases: q.visibleTestCases,
  };
}
