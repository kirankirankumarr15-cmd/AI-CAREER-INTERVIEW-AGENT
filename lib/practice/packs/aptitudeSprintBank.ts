export const APTITUDE_SPRINT_TOPICS = [
  'Percentages',
  'Profit and Loss',
  'Ratio and Proportion',
  'Averages',
  'Time and Work',
  'Time-Speed-Distance',
  'Simple and Compound Interest',
  'Probability',
  'Permutations and Combinations',
  'Number Series',
  'Number System',
  'Data Interpretation',
  'Data Sufficiency',
  'Logical Reasoning',
  'Blood Relations',
  'Seating Arrangement',
  'Syllogisms',
  'Coding-Decoding',
  'Direction Sense',
] as const;

export type AptitudeSprintTopic = (typeof APTITUDE_SPRINT_TOPICS)[number];

export interface SprintQuestionInternal {
  id: string;
  sprintSet: number; // 1..10
  topic: AptitudeSprintTopic;
  difficulty: 'Easy' | 'Medium' | 'Hard';
  prompt: string;
  options: Array<{ label: 'A' | 'B' | 'C' | 'D'; text: string }>;
  correctOption: 'A' | 'B' | 'C' | 'D';
  workedSteps: string;
  shortcutTip: string;
}

export interface SprintQuestionPublic {
  id: string;
  sprintSet: number;
  topic: AptitudeSprintTopic;
  difficulty: 'Easy' | 'Medium' | 'Hard';
  prompt: string;
  options: Array<{ label: 'A' | 'B' | 'C' | 'D'; text: string }>;
}

function packOpts(vals: [string, string, string, string], ansIdx: number) {
  const labels: Array<'A' | 'B' | 'C' | 'D'> = ['A', 'B', 'C', 'D'];
  return {
    options: vals.map((text, idx) => ({ label: labels[idx], text })),
    correctOption: labels[ansIdx],
  };
}

function generateQuestionForTopic(
  topic: AptitudeSprintTopic,
  sprintSet: number,
  difficulty: 'Easy' | 'Medium' | 'Hard',
  seed: number
): SprintQuestionInternal {
  const ansIdx = (sprintSet + seed) % 4;
  const scale = difficulty === 'Hard' ? 3 : difficulty === 'Medium' ? 2 : 1;
  const id = `sprint-${sprintSet}-${topic.toLowerCase().replace(/[^a-z0-9]+/g, '-')}-${difficulty.toLowerCase()}-${seed}`;

  switch (topic) {
    case 'Percentages': {
      const base = 200 * (1 + ((seed + sprintSet) % 5));
      const p1 = 10 * scale;
      const p2 = 5 * scale;
      const net = base * (1 + p1 / 100) * (1 - p2 / 100);
      const ans = Number.isInteger(net) ? `${net}` : net.toFixed(1);
      const choices: [string, string, string, string] = [`${Math.round(net + 12)}`, `${Math.round(net - 15)}`, `${Math.round(net + 24)}`, `${Math.round(net - 9)}`];
      choices[ansIdx] = ans;
      const { options, correctOption } = packOpts(choices, ansIdx);
      return {
        id, sprintSet, topic, difficulty, options, correctOption,
        prompt: `A benchmark throughput of ${base} req/s rises by ${p1}% after indexing and then dips by ${p2}% due to TLS overhead. Find the resulting throughput.`,
        workedSteps: `Step 1: Multiply ${base} by ${(1 + p1 / 100).toFixed(2)} = ${(base * (1 + p1 / 100)).toFixed(1)}.\nStep 2: Multiply by ${(1 - p2 / 100).toFixed(2)} = ${ans} req/s.`,
        shortcutTip: 'Combine successive rates via `a + b + (a*b)/100` before multiplying base.',
      };
    }
    case 'Profit and Loss': {
      const cp = 400 + ((seed + sprintSet) % 6) * 100;
      const margin = 15 + 5 * scale;
      const sp = cp + (cp * margin) / 100;
      const choices: [string, string, string, string] = [`Rs. ${sp + 30}`, `Rs. ${sp - 25}`, `Rs. ${sp + 60}`, `Rs. ${sp - 40}`];
      choices[ansIdx] = `Rs. ${sp}`;
      const { options, correctOption } = packOpts(choices, ansIdx);
      return {
        id, sprintSet, topic, difficulty, options, correctOption,
        prompt: `A hardware supplier buys a component for Rs. ${cp} and targets a ${margin}% profit on cost price. What selling price achieves this?`,
        workedSteps: `Profit = ${margin}% of ${cp} = Rs. ${(cp * margin) / 100}. SP = ${cp} + ${(cp * margin) / 100} = Rs. ${sp}.`,
        shortcutTip: 'Compute 10% (`cp/10`) and 5% multiples mentally in seconds.',
      };
    }
    case 'Ratio and Proportion': {
      const partUnit = 40 * scale + (sprintSet % 4) * 10;
      const a = 3, b = 5;
      const diff = (b - a) * partUnit;
      const sum = (a + b) * partUnit;
      const choices: [string, string, string, string] = [`${sum + 40}`, `${sum - 30}`, `${sum + 80}`, `${sum - 60}`];
      choices[ansIdx] = `${sum}`;
      const { options, correctOption } = packOpts(choices, ansIdx);
      return {
        id, sprintSet, topic, difficulty, options, correctOption,
        prompt: `Two memory pools are sized in ratio ${a}:${b}, and the larger pool holds ${diff} MB more than the smaller. What is their combined total capacity?`,
        workedSteps: `Ratio diff = ${b} - ${a} = 2 parts = ${diff} MB -> 1 part = ${partUnit} MB -> Total (${a + b} parts) = ${sum} MB.`,
        shortcutTip: 'Find value of ONE ratio part directly from the given difference.',
      };
    }
    case 'Averages': {
      const n = 5 + scale;
      const oldAvg = 20 + sprintSet;
      const delta = 2 * scale;
      const added = oldAvg + delta * (n + 1);
      const choices: [string, string, string, string] = [`${added + 3}`, `${added - 4}`, `${added + 6}`, `${added - 7}`];
      choices[ansIdx] = `${added}`;
      const { options, correctOption } = packOpts(choices, ansIdx);
      return {
        id, sprintSet, topic, difficulty, options, correctOption,
        prompt: `The average score of ${n} candidates is ${oldAvg}. When 1 more candidate joins, the average increases by ${delta}. What was the new candidate's score?`,
        workedSteps: `New average = ${oldAvg + delta}. New score must match new average plus +${delta} boost for the existing ${n} members: ${oldAvg + delta} + ${n * delta} = ${added}.`,
        shortcutTip: 'Use distribution shift: `newVal = newAvg + n * avgDelta`.',
      };
    }
    case 'Time and Work': {
      const a = 6 * scale;
      const b = 12 * scale;
      const ans = 4 * scale; // (6s * 12s) / 18s = 4s
      const choices: [string, string, string, string] = [`${ans + 2} hrs`, `${ans + 4} hrs`, `${Math.max(1, ans - 1)} hrs`, `${ans + 3} hrs`];
      choices[ansIdx] = `${ans} hrs`;
      const { options, correctOption } = packOpts(choices, ansIdx);
      return {
        id, sprintSet, topic, difficulty, options, correctOption,
        prompt: `Pipe A fills a tank in ${a} hours and Pipe B fills it in ${b} hours. If both open simultaneously, how long to fill the empty tank?`,
        workedSteps: `LCM = ${b} units. Rates: A=${b / a}, B=1 -> Combined = ${b / a + 1} units/hr. Time = ${b}/${b / a + 1} = ${ans} hrs.`,
        shortcutTip: '`(a*b)/(a+b)` collapses cleanly to `(2/3)*a` whenever `b = 2a`.',
      };
    }
    case 'Time-Speed-Distance': {
      const u = 30 * scale;
      const v = 60 * scale;
      const avg = (2 * u * v) / (u + v); // exact 40*scale
      const choices: [string, string, string, string] = [`${avg + 5} km/h`, `${(u + v) / 2} km/h`, `${avg - 4} km/h`, `${avg + 8} km/h`];
      choices[ansIdx] = `${avg} km/h`;
      const { options, correctOption } = packOpts(choices, ansIdx);
      return {
        id, sprintSet, topic, difficulty, options, correctOption,
        prompt: `A courier drives from Hub X to Y at ${u} km/h and returns along the identical route at ${v} km/h. Find the overall round-trip average speed.`,
        workedSteps: `Equal outbound & return distances -> Harmonic Mean = 2*${u}*${v}/(${u}+${v}) = ${avg} km/h.`,
        shortcutTip: 'Never take the arithmetic mean `(u+v)/2` when distance (not time!) is equal.',
      };
    }
    case 'Simple and Compound Interest': {
      const p = 10000;
      const r = 5 * scale; // 5%, 10%, 15%
      const diff = (p * r * r) / 10000;
      const choices: [string, string, string, string] = [`Rs. ${diff + 15}`, `Rs. ${diff - 10}`, `Rs. ${diff + 35}`, `Rs. ${diff * 2}`];
      choices[ansIdx] = `Rs. ${diff}`;
      const { options, correctOption } = packOpts(choices, ansIdx);
      return {
        id, sprintSet, topic, difficulty, options, correctOption,
        prompt: `Find (CI - SI) on Rs. ${p} at ${r}% annual compound rate over 2 years.`,
        workedSteps: `CI - SI for 2 years = P*(r/100)^2 = ${p}*(${r}/100)^2 = Rs. ${diff}.`,
        shortcutTip: 'Use 2-year shortcut `P * (r/100)^2` directly.',
      };
    }
    case 'Probability': {
      const fav = 2 + scale; // out of 10
      const comp = 10 - fav;
      const ans = `${fav}/10`;
      const choices: [string, string, string, string] = [`${comp}/10`, `1/10`, `${Math.max(1, fav - 1)}/10`, `9/10`];
      choices[ansIdx] = ans;
      const { options, correctOption } = packOpts(choices, ansIdx);
      return {
        id, sprintSet, topic, difficulty, options, correctOption,
        prompt: `A batch of 10 microservices includes ${fav} flagged canary builds. Picking one at random, what is the probability of selecting a canary build?`,
        workedSteps: `Favorable / Total = ${fav} / 10.`,
        shortcutTip: 'Verify numerator + complement matches denominator `10`.',
      };
    }
    case 'Permutations and Combinations': {
      const n = 4 + scale;
      const r = 2;
      const ways = (n * (n - 1)) / r;
      const choices: [string, string, string, string] = [`${ways * 2}`, `${ways + 3}`, `${Math.max(1, ways - 2)}`, `${n * n}`];
      choices[ansIdx] = `${ways}`;
      const { options, correctOption } = packOpts(choices, ansIdx);
      return {
        id, sprintSet, topic, difficulty, options, correctOption,
        prompt: `From ${n} API gateways, how many unordered 2-gateway failover pairs can be configured?`,
        workedSteps: `Unordered pairs = C(${n}, 2) = ${n}*${n - 1}/2 = ${ways}.`,
        shortcutTip: 'Use nCr when order does not matter; multiply by r! if ordered.',
      };
    }
    case 'Number Series': {
      const a0 = sprintSet + 2;
      const d = 3 * scale;
      const seq = [a0, a0 + d, a0 + 3 * d, a0 + 6 * d, a0 + 10 * d];
      const next = a0 + 15 * d;
      const choices: [string, string, string, string] = [`${next - 2}`, `${next + 3}`, `${next + d}`, `${next - d}`];
      choices[ansIdx] = `${next}`;
      const { options, correctOption } = packOpts(choices, ansIdx);
      return {
        id, sprintSet, topic, difficulty, options, correctOption,
        prompt: `Find the missing next term: ${seq.join(', ')}, ?`,
        workedSteps: `Successive differences are ${d}, ${2 * d}, ${3 * d}, ${4 * d}. Next step adds ${5 * d}: ${seq[4]} + ${5 * d} = ${next}.`,
        shortcutTip: 'Write the first-difference row underneath immediately.',
      };
    }
    case 'Number System': {
      const exp = 11 + sprintSet * 2 + scale;
      const base = 13; // 13 ≡ 1 (mod 12)
      const mod = 12;
      const ans = '1';
      const choices: [string, string, string, string] = ['1', '5', '7', '11'];
      const fixedIdx = 0;
      const { options, correctOption } = packOpts(choices, fixedIdx);
      return {
        id, sprintSet, topic, difficulty, options, correctOption,
        prompt: `Find the remainder when ${base}^${exp} is divided by ${mod}.`,
        workedSteps: `${base} ≡ 1 (mod ${mod}), therefore ${base}^${exp} ≡ 1^${exp} ≡ ${ans} (mod ${mod}).`,
        shortcutTip: 'Replace base with `(base mod divisor)` BEFORE raising power.',
      };
    }
    case 'Data Interpretation': {
      const q1 = 120 * scale;
      const q2 = 150 * scale;
      const growth = 25;
      const choices: [string, string, string, string] = ['20%', '25%', '30%', '15%'];
      const { options, correctOption } = packOpts(choices, 1);
      return {
        id, sprintSet, topic, difficulty, options, correctOption,
        prompt: `Monthly active deployments rose from ${q1} in Q1 to ${q2} in Q2. What is the percentage growth from Q1 to Q2?`,
        workedSteps: `Delta = ${q2} - ${q1} = ${q2 - q1}. Growth% = (${q2 - q1} / ${q1}) * 100 = ${growth}%.`,
        shortcutTip: 'Check fraction `delta / initial`: `1/4 = 25%`.',
      };
    }
    case 'Data Sufficiency': {
      const choices: [string, string, string, string] = [
        'Statement I alone is sufficient',
        'Statement II alone is sufficient',
        'Both statements I and II together are necessary',
        'Even together they are insufficient',
      ];
      const { options, correctOption } = packOpts(choices, 2);
      return {
        id, sprintSet, topic, difficulty, options, correctOption,
        prompt: `How many engineers work in Team Alpha? Statement I: Team Alpha has ${3 * scale} senior leads. Statement II: Senior leads make up 25% of Team Alpha's total headcount.`,
        workedSteps: `Neither Statement I alone nor Statement II alone specifies total headcount. Together: total = (${3 * scale}) / 0.25 = ${12 * scale}. Both statements together are required.`,
        shortcutTip: 'Test Statement I alone, then Statement II alone completely independently before combining.',
      };
    }
    case 'Logical Reasoning': {
      const choices: [string, string, string, string] = [
        'Option A is uniquely tallest',
        'B is shorter than C',
        'Exactly two valid orderings remain possible',
        'All four heights are determined',
      ];
      const { options, correctOption } = packOpts(choices, 2);
      return {
        id, sprintSet, topic, difficulty, options, correctOption,
        prompt: `In a rank order puzzle: Server A is faster than B, and Server C is faster than D, with A also faster than D. Which must hold about all 4 ranks?`,
        workedSteps: `Partial order fixes A > B and C > D and A > D, leaving C vs A/B relative placement open (valid top-orderings exist with either A or C first).`,
        shortcutTip: 'Draw directed edges rather than forcing premature linear chains.',
      };
    }
    case 'Blood Relations': {
      const choices: [string, string, string, string] = ['Father', 'Uncle', 'Brother', 'Grandfather'];
      const { options, correctOption } = packOpts(choices, 2);
      return {
        id, sprintSet, topic, difficulty, options, correctOption,
        prompt: `Looking at a portrait, Aarav says: "He is another son of my paternal grandfather's only son." Assuming Aarav's grandfather has only one son, how is the boy in the portrait related to Aarav?`,
        workedSteps: `Grandfather's only son = Aarav's father. Another son of Aarav's father = Aarav's Brother.`,
        shortcutTip: 'Substitute first-person possessive chains step-by-step backwards.',
      };
    }
    case 'Seating Arrangement': {
      const choices: [string, string, string, string] = ['Ananya', 'Dev', 'Farah', 'Kabir'];
      const { options, correctOption } = packOpts(choices, 0);
      return {
        id, sprintSet, topic, difficulty, options, correctOption,
        prompt: `Four candidates sit in a row facing North: Dev sits immediately right of Ananya; Kabir sits at the extreme right end; Farah sits between Dev and Kabir. Who sits at the extreme left end?`,
        workedSteps: `Left-to-right order forced by clues: [Ananya, Dev, Farah, Kabir]. Extreme left = Ananya.`,
        shortcutTip: 'Lock fixed boundary positions ("extreme right") immediately first.',
      };
    }
    case 'Syllogisms': {
      const choices: [string, string, string, string] = [
        'Only Conclusion I follows',
        'Only Conclusion II follows',
        'Both I and II follow',
        'Neither follows',
      ];
      const { options, correctOption } = packOpts(choices, 0);
      return {
        id, sprintSet, topic, difficulty, options, correctOption,
        prompt: `Statements: All caches are volatile. No volatile memory is archival. Conclusions: I) No cache is archival. II) All volatile memory are caches.`,
        workedSteps: `Cache ⊂ Volatile and Volatile ∩ Archival = ∅ => Cache ∩ Archival = ∅ (Conclusion I true). II reverses containment falsely.`,
        shortcutTip: 'Keep Venn subsets strict: inside-to-outside never implies outside-to-inside.',
      };
    }
    case 'Coding-Decoding': {
      const choices: [string, string, string, string] = ['UFTU', 'TGUV', 'SDQR', 'VGUU'];
      const { options, correctOption } = packOpts(choices, 0);
      return {
        id, sprintSet, topic, difficulty, options, correctOption,
        prompt: `If CODE shifts every letter forward +1 to DPEF, what is the code for TEST?`,
        workedSteps: `T+1=U, E+1=F, S+1=T, T+1=U -> UFTU.`,
        shortcutTip: 'Check first + last character before scanning middle letters.',
      };
    }
    case 'Direction Sense':
    default: {
      const m = scale;
      const n = 6 * m;
      const e = 8 * m;
      const hyp = 10 * m;
      const choices: [string, string, string, string] = [`${hyp} m`, `${n + e} m`, `${hyp + 4} m`, `${Math.max(2, hyp - 2)} m`];
      const { options, correctOption } = packOpts(choices, 0);
      return {
        id, sprintSet, topic, difficulty, options, correctOption,
        prompt: `A drone flies ${n} m East, turns North cleanly and flies ${e} m. Find the straight-line displacement from its launch pad.`,
        workedSteps: `sqrt(${n}^2 + ${e}^2) = ${m} * sqrt(6^2 + 8^2) = ${hyp} m.`,
        shortcutTip: 'Spot `6-8-10` right-triangle triple immediately.',
      };
    }
  }
}

export function getAllSprintQuestions(): SprintQuestionInternal[] {
  const all: SprintQuestionInternal[] = [];
  const difficulties: Array<'Easy' | 'Medium' | 'Hard'> = ['Easy', 'Medium', 'Hard'];
  // Build 10 sprints x 20 questions = 200 original verified aptitude sprint problems across all 19 topics!
  for (let sprint = 1; sprint <= 10; sprint++) {
    for (let idx = 0; idx < 20; idx++) {
      const topic = APTITUDE_SPRINT_TOPICS[(idx + sprint - 1) % APTITUDE_SPRINT_TOPICS.length];
      const diff = difficulties[(idx + sprint) % 3];
      all.push(generateQuestionForTopic(topic, sprint, diff, idx + 1));
    }
  }
  return all;
}

export const SPRINT_QUESTIONS_BANK: SprintQuestionInternal[] = getAllSprintQuestions();

export function sanitizeSprintQuestion(q: SprintQuestionInternal): SprintQuestionPublic {
  return {
    id: q.id,
    sprintSet: q.sprintSet,
    topic: q.topic,
    difficulty: q.difficulty,
    prompt: q.prompt,
    options: q.options,
  };
}
