export type GDTopicCategory =
  | 'Technology & AI'
  | 'Workplace & Careers'
  | 'Education'
  | 'Society & India'
  | 'Abstract';

export type GDTopicDifficulty = 'easy' | 'medium' | 'hard';

export interface GDTopicRecord {
  id: string;
  title: string;
  category: GDTopicCategory;
  difficulty: GDTopicDifficulty;
  stance_a_label: string; // Rohan
  stance_b_label: string; // Sneha
  key_angles: string[];
  sample_facts: string[];
  ai_generated?: boolean;
  is_active: boolean;
}

const RAW_TOPICS: Array<{
  title: string;
  category: GDTopicCategory;
  difficulty: GDTopicDifficulty;
  stanceA: string;
  stanceB: string;
}> = [
  // Workplace & Careers
  {
    title: 'Remote Work vs Office Collaboration: The Optimal Model for Entry-Level Engineers',
    category: 'Workplace & Careers',
    difficulty: 'easy',
    stanceA: 'Favors remote & async focus',
    stanceB: 'Favors in-person mentorship & onboarding',
  },
  {
    title: 'Four-Day Workweek vs Traditional Five-Day Schedule in Tech',
    category: 'Workplace & Careers',
    difficulty: 'medium',
    stanceA: 'Supports 4-day workweek for higher focus',
    stanceB: 'Supports 5-day week for sprint predictability',
  },
  {
    title: 'Startup Culture vs MNC Stability for Fresh Graduates',
    category: 'Workplace & Careers',
    difficulty: 'easy',
    stanceA: 'Favors fast-paced startup ownership',
    stanceB: 'Favors structured MNC training & stability',
  },
  {
    title: 'Specialist Depth vs Generalist Versatility in Early Software Careers',
    category: 'Workplace & Careers',
    difficulty: 'medium',
    stanceA: 'Favors deep specialization',
    stanceB: 'Favors T-shaped generalist adaptability',
  },
  {
    title: 'Moonlighting in IT: Freedom of Side Projects vs Employer Conflict of Interest',
    category: 'Workplace & Careers',
    difficulty: 'hard',
    stanceA: 'Supports off-hours independent projects',
    stanceB: 'Supports strict single-employer exclusivity',
  },
  {
    title: 'Performance-Linked Pay vs Fixed Compensation for Campus Hires',
    category: 'Workplace & Careers',
    difficulty: 'medium',
    stanceA: 'Favors performance-linked upside',
    stanceB: 'Favors predictable fixed base salary',
  },
  {
    title: 'Technical Certifications vs Hands-On Open Source Portfolios',
    category: 'Workplace & Careers',
    difficulty: 'easy',
    stanceA: 'Favors open source & shipped projects',
    stanceB: 'Favors standardized verified certifications',
  },
  // Technology & AI
  {
    title: 'Artificial Intelligence in Tech Recruitment: Efficient Scaling vs Human Fairness',
    category: 'Technology & AI',
    difficulty: 'medium',
    stanceA: 'Pro-AI screening for scale & consistency',
    stanceB: 'Cautionary: human context & algorithmic bias',
  },
  {
    title: 'AI Coding Assistants: Accelerating Junior Developers vs Eroding Fundamentals',
    category: 'Technology & AI',
    difficulty: 'easy',
    stanceA: 'Accelerates productivity & learning',
    stanceB: 'Risks shallow debugging fundamentals',
  },
  {
    title: 'Open Source AI Models vs Closed Frontier APIs for Enterprise Safety',
    category: 'Technology & AI',
    difficulty: 'hard',
    stanceA: 'Favors transparent open-weight models',
    stanceB: 'Favors audited closed enterprise APIs',
  },
  {
    title: 'Mandatory AI Regulation Now vs Letting Innovation Lead First',
    category: 'Technology & AI',
    difficulty: 'hard',
    stanceA: 'Supports proactive AI safety regulation',
    stanceB: 'Warns over-regulation slows innovation',
  },
  {
    title: 'Data Privacy Rights vs Hyper-Personalized Digital Services',
    category: 'Technology & AI',
    difficulty: 'medium',
    stanceA: 'Strict privacy-by-default data minimization',
    stanceB: 'Opt-in personalization for richer UX',
  },
  {
    title: 'Autonomous Vehicles: Ready for Urban Deployment vs Infrastructure & Liability Gaps',
    category: 'Technology & AI',
    difficulty: 'medium',
    stanceA: 'Supports phased autonomous deployment',
    stanceB: 'Emphasizes edge-case & liability gaps',
  },
  {
    title: 'Green Computing: Should Carbon Caps Limit Massive LLM Training Runs?',
    category: 'Technology & AI',
    difficulty: 'hard',
    stanceA: 'AI efficiency breakthroughs offset compute',
    stanceB: 'Enforce strict compute water & carbon caps',
  },
  // Education
  {
    title: 'Skill-Based Hiring vs CGPA Cutoffs in Campus Placements',
    category: 'Education',
    difficulty: 'easy',
    stanceA: 'Favors project & skill assessments over CGPA',
    stanceB: 'Defends CGPA as a consistent effort signal',
  },
  {
    title: 'Higher Studies (MS/MTech) vs Immediate Industry Experience After B.Tech',
    category: 'Education',
    difficulty: 'easy',
    stanceA: 'Immediate industry experience compounds faster',
    stanceB: 'Higher studies deepen research & long-term ceiling',
  },
  {
    title: 'AI Tutors in Classrooms vs Traditional Faculty-Led Learning',
    category: 'Education',
    difficulty: 'medium',
    stanceA: 'Personalized AI tutors close learning gaps',
    stanceB: 'Human mentorship & peer dialogue stay irreplaceable',
  },
  {
    title: 'Online Micro-Degrees vs Traditional 4-Year Engineering Curriculum',
    category: 'Education',
    difficulty: 'medium',
    stanceA: 'Agile micro-credentials match industry pace',
    stanceB: '4-year degrees build foundational rigor',
  },
  {
    title: 'Mandatory Campus Coding Internships vs Academic Capstone Research',
    category: 'Education',
    difficulty: 'easy',
    stanceA: 'Industry internships ensure day-one readiness',
    stanceB: 'Capstone research builds first-principles thinking',
  },
  {
    title: 'Open-Book Concept Exams vs Closed-Book Memory Testing in Engineering',
    category: 'Education',
    difficulty: 'medium',
    stanceA: 'Open-book tests mirror real engineering work',
    stanceB: 'Closed-book ensures rapid core recall',
  },
  // Society & India
  {
    title: 'India’s Digital Public Infrastructure (UPI/ONDC): Inclusion vs Privacy Risks',
    category: 'Society & India',
    difficulty: 'medium',
    stanceA: 'Celebrates scale, low cost & financial inclusion',
    stanceB: 'Highlights privacy safeguards & digital divide',
  },
  {
    title: 'Tier-2 & Tier-3 Tech Hubs vs Hyper-Concentration in Metro Cities',
    category: 'Society & India',
    difficulty: 'easy',
    stanceA: 'Expanding Tier-2 hubs distributes growth & cuts cost',
    stanceB: 'Metros retain denser talent & VC networks',
  },
  {
    title: 'EV Transition in India: Rapid Subsidies vs Grid & Charging Readiness',
    category: 'Society & India',
    difficulty: 'medium',
    stanceA: 'Accelerate EV subsidies for clean air & scale',
    stanceB: 'Prioritize renewable grid & charging buildout first',
  },
  {
    title: 'Semiconductor Manufacturing in India: Strategic Priority vs Capital Risk',
    category: 'Society & India',
    difficulty: 'hard',
    stanceA: 'Crucial for supply-chain sovereignty',
    stanceB: 'Requires cautious pacing given high capex cycles',
  },
  {
    title: 'Social Media Verification & Age Limits vs Digital Free Expression',
    category: 'Society & India',
    difficulty: 'medium',
    stanceA: 'Stronger age checks protect youth & curb misinformation',
    stanceB: 'Privacy & free expression risks of mandatory IDs',
  },
  {
    title: 'Brain Drain vs Brain Gain: Indian Engineers Building Global vs Domestic Tech',
    category: 'Society & India',
    difficulty: 'medium',
    stanceA: 'Global experience & remittances strengthen India',
    stanceB: 'Retaining top R&D talent domestically is essential',
  },
  // Abstract
  {
    title: 'Ship Fast vs Build Perfect: What Matters More in Early-Stage Engineering?',
    category: 'Abstract',
    difficulty: 'medium',
    stanceA: 'Fast iteration validates real user needs',
    stanceB: 'Clean architecture prevents costly rewrites',
  },
  {
    title: 'Is Failure a Better Teacher Than Success for Young Professionals?',
    category: 'Abstract',
    difficulty: 'easy',
    stanceA: 'Failure builds resilience & diagnostic rigor',
    stanceB: 'Consistent wins build momentum & pattern mastery',
  },
  {
    title: 'Zero vs One: Disruptive Innovation vs Incremental Optimization',
    category: 'Abstract',
    difficulty: 'hard',
    stanceA: 'Breakthrough 0-to-1 ideas create new markets',
    stanceB: 'Disciplined 1-to-N compounding wins long term',
  },
  {
    title: 'Ethical Responsibility in Technology: Engineer Ownership vs Leadership Accountability',
    category: 'Abstract',
    difficulty: 'hard',
    stanceA: 'Every engineer owns ethical code choices',
    stanceB: 'Leadership sets systemic incentives & governance',
  },
  {
    title: 'Data-Driven Intuition vs Gut Instinct in High-Uncertainty Decisions',
    category: 'Abstract',
    difficulty: 'medium',
    stanceA: 'Metrics & experiments reduce cognitive bias',
    stanceB: 'Domain intuition acts fast when data is incomplete',
  },
  {
    title: 'Loyalty to Craft vs Loyalty to Company in Modern Careers',
    category: 'Abstract',
    difficulty: 'medium',
    stanceA: 'Prioritize lifelong mastery of engineering craft',
    stanceB: 'Deep organizational context enables higher impact',
  },
];

export const GD_TOPICS_CATALOG: GDTopicRecord[] = RAW_TOPICS.map((t, idx) => ({
  id: `gd-topic-${idx + 1}`,
  title: t.title,
  category: t.category,
  difficulty: t.difficulty,
  stance_a_label: t.stanceA,
  stance_b_label: t.stanceB,
  key_angles: [
    'Impact on fresher & campus engineering productivity',
    'Long-term scalability, cost, and measurable metrics',
    'Fairness, ethics, and governance safeguards',
    'Practical real-world trade-offs in Indian & global teams',
  ],
  sample_facts: [
    'Industry surveys consistently link structured feedback loops to 20-30% faster onboarding.',
    'Indian engineering campuses graduate over 1.5 million students annually competing for placement roles.',
    'Balanced hybrid pilots outperform all-or-nothing mandates in retention and velocity studies.',
  ],
  ai_generated: false,
  is_active: true,
}));

export function pickRandomTopic(
  topics: GDTopicRecord[],
  recentTitles: string[]
): GDTopicRecord | null {
  const active = topics.filter((t) => t.is_active);
  if (active.length === 0) return null;
  const recentSet = new Set(recentTitles.map((r) => r.trim().toLowerCase()));
  const fresh = active.filter((t) => !recentSet.has(t.title.trim().toLowerCase()));
  const pool = fresh.length > 0 ? fresh : active;
  return pool[Math.floor(Math.random() * pool.length)];
}
