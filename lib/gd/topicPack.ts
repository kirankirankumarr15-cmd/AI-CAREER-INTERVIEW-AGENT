import { z } from 'zod';

export type GDCategory =
  | 'Technology/AI'
  | 'Business'
  | 'Social issues'
  | 'Current affairs'
  | 'Abstract'
  | 'Case study';

export interface GDTopicPack {
  topicKey: string;
  category: GDCategory;
  topic: string;
  definition: string;
  subThemes: string[];
  argsFor: string[];
  argsAgainst: string[];
  balancedView: string;
  indiaAngles: string[];
  realWorldExamples: string[];
  probingQuestions: string[];
}

export const GD_TOPIC_BANK: GDTopicPack[] = [
  {
    topicKey: 'ai-tech-recruitment',
    category: 'Technology/AI',
    topic: 'Artificial Intelligence in Tech Recruitment: Efficient Scaling vs. Human Fairness',
    definition: 'Using automated resume screening, coding bots, and AI interview scoring to evaluate job applicants at scale.',
    subThemes: ['Resume parsing bias', 'High-volume campus hiring', 'Explainability', 'Candidate experience', 'Skill-first evaluation'],
    argsFor: [
      'Reduces screening bottlenecks when thousands of freshers apply for a single role.',
      'Standardizes baseline technical checks across Tier-1, Tier-2, and Tier-3 colleges.',
    ],
    argsAgainst: [
      'Keyword-heavy filters can penalize strong candidates with non-traditional project formats.',
      'Automated scoring lacks empathy for career gaps or unconventional learning paths.',
    ],
    balancedView: 'Use AI for initial logistics and structured skill checks, while keeping humans in the loop for final shortlisting.',
    indiaAngles: [
      'Mass campus drives across Indian engineering colleges require fast, fair triage.',
      'Regional language accents in voice-AI tools must be calibrated carefully.',
    ],
    realWorldExamples: ['ATS keyword filtering in campus placements', 'Automated coding sandboxes for first-round triage'],
    probingQuestions: [
      'How would you audit an AI hiring tool to ensure it does not penalize Tier-3 college graduates?',
      'Should candidates have the right to know why an automated system rejected their resume?',
      'Can you give an example where a human interviewer catches potential that an ATS misses?',
    ],
  },
  {
    topicKey: 'remote-vs-office',
    category: 'Business',
    topic: 'Remote Work vs. Office Collaboration: The Optimal Model for Entry-Level Engineers',
    definition: 'Comparing fully remote, hybrid, and in-office work models for fresh graduates starting their software careers.',
    subThemes: ['Mentorship & onboarding', 'Deep-work productivity', 'Commute & cost', 'Team culture', 'Cross-functional communication'],
    argsFor: [
      'Remote work saves commute time and lets engineers focus deeply on coding tasks.',
      'Async documentation builds strong written communication habits early.',
    ],
    argsAgainst: [
      'Freshers miss out on osmotic learning, quick whiteboarding, and informal mentorship.',
      'Remote isolation can slow down debugging and team bonding.',
    ],
    balancedView: 'A structured hybrid model (2-3 office days) gives freshers mentorship while preserving focused deep work.',
    indiaAngles: [
      'Metro traffic in Bengaluru, Hyderabad, and Pune makes daily commuting costly for freshers.',
      'Hybrid work lets talent from smaller towns access top tech teams.',
    ],
    realWorldExamples: ['Hybrid 3-day office policies at major Indian IT & product firms'],
    probingQuestions: [
      'If you are stuck on a bug for two hours remotely, how do you unblock yourself without over-messaging?',
      'Does remote work hurt freshers more than senior engineers? Why?',
    ],
  },
  {
    topicKey: 'green-computing-ai',
    category: 'Current affairs',
    topic: 'Green Computing: Balancing Generative AI Scale with Environmental Sustainability',
    definition: 'Managing the rising electricity, water, and carbon footprint of large-scale AI training and inference.',
    subThemes: ['Data center energy', 'Water cooling', 'Small vs large models', 'Renewable grids', 'Regulation'],
    argsFor: [
      'AI accelerates clean-energy discovery, smart-grid optimization, and climate modeling.',
      'Smaller, quantized models can deliver strong results with significantly lower compute.',
    ],
    argsAgainst: [
      'Unchecked model scaling drives growing power and freshwater consumption in data centers.',
      'Environmental costs are often externalized onto local communities.',
    ],
    balancedView: 'Prioritize efficiency-first AI (distilled models, renewable-powered data centers) alongside transparent reporting.',
    indiaAngles: [
      'India is expanding data centers rapidly while balancing power and water stress in summer.',
      'Solar-powered compute parks offer a sustainable path for Indian AI startups.',
    ],
    realWorldExamples: ['Quantized on-device models replacing giant cloud calls for routine tasks'],
    probingQuestions: [
      'When should an engineering team choose a smaller, cheaper model over the largest frontier model?',
      'Who should pay for the environmental cost of training massive AI models?',
    ],
  },
  {
    topicKey: 'digital-public-infra',
    category: 'Social issues',
    topic: 'Digital Public Infrastructure: Inclusion vs. Privacy Risks',
    definition: 'Evaluating nationwide digital rails like UPI and digital identity for financial inclusion and data protection.',
    subThemes: ['Financial inclusion', 'Data minimization', 'Consent & DPDP Act', 'Cybersecurity', 'Rural access'],
    argsFor: [
      'Lowers transaction costs and brings millions of small merchants into the formal economy.',
      'Open interoperable protocols prevent single-vendor monopolies.',
    ],
    argsAgainst: [
      'Centralized data trails require strict cybersecurity and consent safeguards.',
      'Digital-only workflows can exclude elderly or low-connectivity citizens.',
    ],
    balancedView: 'Pair open digital infrastructure with strict privacy-by-design and offline-friendly fallbacks.',
    indiaAngles: ['UPI adoption across street vendors', 'DPDP Act 2023 consent compliance'],
    realWorldExamples: ['Instant UPI payments in rural markets'],
    probingQuestions: [
      'How do we balance frictionless digital payments with strong fraud protection?',
      'What happens when a citizen does not have a smartphone or reliable internet?',
    ],
  },
  {
    topicKey: 'speed-vs-perfection',
    category: 'Abstract',
    topic: 'Ship Fast vs. Build Perfect: What Matters More in Early-Stage Engineering?',
    definition: 'Debating rapid iteration and user feedback against upfront architectural perfection.',
    subThemes: ['Technical debt', 'Time to market', 'User feedback', 'Reliability', 'Maintainability'],
    argsFor: [
      'Shipping early validates whether users actually want the feature.',
      'Real-world usage reveals edge cases faster than theoretical planning.',
    ],
    argsAgainst: [
      'Cutting corners on security or data integrity creates costly outages later.',
      'Unchecked technical debt slows down every future release.',
    ],
    balancedView: 'Ship small, reversible increments quickly while keeping security, auth, and data models solid.',
    indiaAngles: ['Indian SaaS startups competing globally on speed and reliability'],
    realWorldExamples: ['MVP launches followed by iterative hardening'],
    probingQuestions: [
      'Which parts of a system should NEVER be rushed, even in an MVP?',
      'Can you share a project where shipping fast helped or hurt you?',
    ],
  },
  {
    topicKey: 'edtech-retention-case',
    category: 'Case study',
    topic: 'Case Study: A Campus Placement App Has High Signups but Low Daily Practice — How Do You Fix It?',
    definition: 'Diagnosing user drop-off after registration and designing high-retention practice loops.',
    subThemes: ['Onboarding friction', 'Personalization', 'Feedback loops', 'Peer accountability', 'Measurable progress'],
    argsFor: [
      'Personalized 15-minute daily goals and instant feedback keep students engaged.',
      'Connecting practice directly to target job roles shows clear ROI.',
    ],
    argsAgainst: [
      'Push notifications alone cause fatigue if the underlying content feels generic.',
      'Gamification without real skill gain leads to shallow engagement.',
    ],
    balancedView: 'Combine low-friction onboarding, role-specific diagnostics, and visible readiness progress.',
    indiaAngles: ['Final-year engineering students juggling semesters and placement prep'],
    realWorldExamples: ['Cohort readiness dashboards paired with daily 10-minute drills'],
    probingQuestions: [
      'What is the very first metric you would inspect to find where students drop off?',
      'How would you motivate a student who failed their first mock interview?',
    ],
  },
];

export const CoachEvaluationSchema = z.object({
  scores: z.object({
    contentRelevance: z.number().min(0).max(10),
    structureClarity: z.number().min(0).max(10),
    listening: z.number().min(0).max(10),
    initiative: z.number().min(0).max(10),
    articulation: z.number().min(0).max(10),
    courtesy: z.number().min(0).max(10),
  }),
  whatWorked: z.string().min(3).max(220),
  improveNext: z.string().min(3).max(220),
  betterSample: z.string().min(3).max(300),
  flags: z.object({
    offTopic: z.boolean().default(false),
    copiedText: z.boolean().default(false),
    repeatedPoint: z.boolean().default(false),
    interrupted: z.boolean().default(false),
    monologue: z.boolean().default(false),
    oneSided: z.boolean().default(false),
  }),
});

export type CoachEvaluation = z.infer<typeof CoachEvaluationSchema>;

export function buildTopicPackForCustomTopic(topic: string, category: GDCategory = 'Technology/AI'): GDTopicPack {
  return {
    topicKey: topic.toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 60) || 'custom-topic',
    category,
    topic,
    definition: `Structured group discussion examining "${topic}" from practical, ethical, and industry perspectives.`,
    subThemes: ['Core problem', 'Stakeholder impact', 'Implementation feasibility', 'India context', 'Long-term trade-offs'],
    argsFor: [
      `Supports measurable progress and practical adoption around ${topic}.`,
      'Creates scalable opportunities when backed by clear execution.',
    ],
    argsAgainst: [
      `Raises valid concerns around cost, fairness, or unintended consequences in ${topic}.`,
      'Requires safeguards before broad rollout.',
    ],
    balancedView: `A balanced approach to "${topic}" combines practical innovation with clear guardrails and accountability.`,
    indiaAngles: ['Impact on Indian graduates, startups, and enterprises', 'Cost and accessibility across Tier-1 and Tier-2 cities'],
    realWorldExamples: ['Current industry adoption and campus placement scenarios'],
    probingQuestions: [
      `What is the strongest real-world example you have seen related to "${topic}"?`,
      'Which stakeholder benefits most, and who could be left behind?',
      'If you had to implement a practical solution in 6 months, what would your first step be?',
    ],
  };
}

export function detectCopiedOrInvalidContribution(
  humanText: string,
  moderatorText: string
): { isEmpty: boolean; isCopied: boolean } {
  const cleanHuman = humanText.trim().toLowerCase();
  if (cleanHuman.length < 6) return { isEmpty: true, isCopied: false };
  const cleanMod = moderatorText.trim().toLowerCase();
  if (cleanMod && cleanHuman.length > 25 && cleanMod.includes(cleanHuman.slice(0, 40))) {
    return { isEmpty: false, isCopied: true };
  }
  return { isEmpty: false, isCopied: false };
}
