import type { Difficulty } from './questionBank';

export interface RoleBlueprint {
  role: string;
  weights: Record<string, number>;
}

export const ROLE_BLUEPRINTS: Record<string, Record<string, number>> = {
  'Software Developer': {
    DSA: 35,
    'OOP & SYSTEM DESIGN': 15,
    'DBMS & SQL': 15,
    'OPERATING SYSTEMS': 10,
    'COMPUTER NETWORKS': 10,
    'SYSTEM DESIGN BASICS': 10,
    'Language fundamentals': 5,
  },
  Frontend: {
    'JS/TS': 25,
    React: 20,
    'HTML/CSS': 15,
    'Web performance': 10,
    'Browser/HTTP': 10,
    DSA: 10,
    APIs: 10,
  },
  Backend: {
    'APIs/REST': 20,
    'DBMS & SQL': 20,
    DSA: 20,
    'Auth/security': 10,
    'SYSTEM DESIGN BASICS': 15,
    'OPERATING SYSTEMS': 10,
    Language: 5,
  },
  'Full-stack': {
    'JS/TS': 20,
    React: 15,
    'APIs/REST': 20,
    'DBMS & SQL': 20,
    DSA: 15,
    'Auth/security': 10,
  },
  'Data Analyst': {
    SQL: 30,
    Statistics: 20,
    'Excel/BI': 15,
    'Python/Pandas': 20,
    'Case/analytics reasoning': 15,
  },
  'ML/AI': {
    Python: 15,
    'ML fundamentals': 30,
    'Statistics/maths': 15,
    'Deep learning': 15,
    'Data handling': 10,
    'Project deep-dive': 15,
  },
  'DevOps/Cloud': {
    'Linux/OS': 20,
    Networking: 15,
    'CI/CD': 15,
    'Docker/Kubernetes': 20,
    'Cloud basics': 15,
    Scripting: 15,
  },
  'QA/Testing': {
    'Testing fundamentals': 25,
    Automation: 20,
    SQL: 10,
    'SDLC/STLC': 15,
    'Bug analysis': 15,
    'Programming basics': 15,
  },
  'Embedded Systems': {
    C: 25,
    'Microcontrollers/ARM': 25,
    RTOS: 10,
    'Interfaces (UART/SPI/I2C)': 15,
    'Digital electronics': 10,
    Debugging: 15,
  },
};

const SERVICE_COMPANIES = [
  'tcs',
  'infosys',
  'wipro',
  'persistent',
  'cognizant',
  'accenture',
  'hcltech',
  'ltimindtree',
  'tech mahindra',
];

export type CompanyMode = 'service' | 'product' | 'generic';

export function resolveCompanyMode(company?: string | null): CompanyMode {
  if (!company || !company.trim()) return 'generic';
  const lower = company.trim().toLowerCase();
  if (SERVICE_COMPANIES.some((c) => lower.includes(c))) return 'service';
  return 'product';
}

export function getRoleBlueprint(role?: string | null): Record<string, number> {
  if (!role) return ROLE_BLUEPRINTS['Software Developer'];
  const r = role.trim().toLowerCase();
  const match = Object.keys(ROLE_BLUEPRINTS).find(
    (k) => k.toLowerCase() === r || r.includes(k.toLowerCase())
  );
  return match ? ROLE_BLUEPRINTS[match] : ROLE_BLUEPRINTS['Software Developer'];
}

export interface CandidateBrief {
  name: string;
  role: string;
  company: string | null;
  level: 'fresher';
  skills: string[];
  projects: Array<{ title: string; stack: string[]; summary?: string }>;
  strong_topics: string[];
  weak_topics: string[];
  mastered_topics?: string[]; // >= 90%
  untested_resume_claims: string[];
  chosen_topic?: string | null;
  interview_history_summary: string;
}

export interface PlannedSlot {
  slot: number;
  type: 'warmup' | 'resume' | 'technical' | 'behavioural' | 'closing';
  topic: string;
  subtopic: string;
  difficulty: Difficulty;
  source: 'bank' | 'resume' | 'rag';
  reason: string;
}

export function buildInterviewPlan(brief: CandidateBrief): PlannedSlot[] {
  const mode = resolveCompanyMode(brief.company);
  const blueprint = getRoleBlueprint(brief.role);
  const mastered = new Set((brief.mastered_topics || []).map((t) => t.toLowerCase()));
  const baseDiff: Difficulty = mode === 'product' ? 'hard' : 'medium';

  const plan: PlannedSlot[] = [
    {
      slot: 1,
      type: 'warmup',
      topic: 'Introduction',
      subtopic: 'Self-Introduction',
      difficulty: 'easy',
      source: 'bank',
      reason: 'Standard warm-up opener',
    },
  ];

  // 1-2 resume slots using ONLY real resume items
  if (brief.projects.length > 0) {
    const proj = brief.projects[0];
    plan.push({
      slot: 2,
      type: 'resume',
      topic: proj.title,
      subtopic: proj.stack[0] || 'Project Architecture',
      difficulty: baseDiff,
      source: 'resume',
      reason: `Verify real resume project: ${proj.title}`,
    });
  } else if (brief.skills.length > 0) {
    plan.push({
      slot: 2,
      type: 'resume',
      topic: brief.skills[0],
      subtopic: 'Resume Skill Verification',
      difficulty: baseDiff,
      source: 'resume',
      reason: `Verify listed resume skill: ${brief.skills[0]}`,
    });
  }

  // 3-4 technical slots weighted 50% weak_topics, 30% core role, 20% strong at higher difficulty
  const techTopics: Array<{ topic: string; diff: Difficulty; reason: string }> = [];

  if (brief.chosen_topic) {
    for (let i = 0; i < 4; i++) {
      techTopics.push({
        topic: brief.chosen_topic,
        diff: baseDiff,
        reason: `Candidate selected topic: ${brief.chosen_topic}`,
      });
    }
  } else {
    const weakPool = brief.weak_topics.filter((t) => !mastered.has(t.toLowerCase()));
    const corePool = Object.keys(blueprint).filter((t) => !mastered.has(t.toLowerCase()));
    const strongPool = brief.strong_topics;

    // 2 slots from weak_topics (50%)
    for (let i = 0; i < 2; i++) {
      const t = weakPool[i % Math.max(1, weakPool.length)] || corePool[i % corePool.length] || 'DSA';
      techTopics.push({ topic: t, diff: 'medium', reason: 'Weak topic reinforcement (50% weight)' });
    }
    // 1 slot from core blueprint (30%)
    const coreT = corePool.find((t) => !techTopics.some((x) => x.topic === t)) || corePool[0] || 'DSA';
    techTopics.push({ topic: coreT, diff: baseDiff, reason: 'Core role blueprint topic (30% weight)' });

    // 1 slot from strong topic at higher difficulty (20%)
    const strongT = strongPool[0] || corePool[1] || coreT;
    techTopics.push({
      topic: strongT,
      diff: 'hard',
      reason: 'Strong topic stretch at higher difficulty (20% weight)',
    });
  }

  for (const t of techTopics) {
    if (plan.length >= 6) break;
    plan.push({
      slot: plan.length + 1,
      type: 'technical',
      topic: t.topic,
      subtopic: t.topic,
      difficulty: t.diff,
      source: 'bank',
      reason: t.reason,
    });
  }

  // Behavioural STAR slot
  plan.push({
    slot: plan.length + 1,
    type: 'behavioural',
    topic: 'HR & BEHAVIOURAL',
    subtopic: mode === 'service' ? 'Relocation, Teamwork & Company Fit' : 'Ownership & Conflict (STAR)',
    difficulty: 'medium',
    source: 'bank',
    reason: 'STAR behavioural assessment',
  });

  // Closing slot
  plan.push({
    slot: plan.length + 1,
    type: 'closing',
    topic: 'Closing',
    subtopic: 'Candidate Questions',
    difficulty: 'easy',
    source: 'bank',
    reason: 'Standard interview closing',
  });

  return plan;
}
