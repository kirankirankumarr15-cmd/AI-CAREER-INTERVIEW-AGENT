import { z } from 'zod';

export const CompanySourceSchema = z.object({
  title: z.string(),
  url: z.string(),
  snippet: z.string().optional(),
});

export const InterviewRoundSchema = z.object({
  round: z.string(),
  description: z.string(),
  difficulty: z.enum(['Easy', 'Medium', 'Hard']),
  duration: z.string(),
  topics: z.array(z.string()),
  sampleQuestions: z.array(z.string()),
  tips: z.array(z.string()),
  sourceType: z.enum(['Verified', 'Estimated Practice']),
});

export const TechnicalQuestionSchema = z.object({
  id: z.string(),
  question: z.string(),
  answer: z.string(),
  topic: z.string(),
  difficulty: z.enum(['Easy', 'Medium', 'Hard']),
});

export const CodingQuestionSchema = z.object({
  id: z.string(),
  question: z.string(),
  difficulty: z.enum(['Easy', 'Medium', 'Hard']),
  approach: z.string(),
  solution: z.string(),
  complexity: z.string(),
});

export const HrQuestionSchema = z.object({
  id: z.string(),
  question: z.string(),
  sampleAnswer: z.string(),
  focus: z.string(),
});

export const BehavioralQuestionSchema = z.object({
  id: z.string(),
  question: z.string(),
  starAnswer: z.object({
    situation: z.string(),
    task: z.string(),
    action: z.string(),
    result: z.string(),
  }),
});

export const CompanySpecificQuestionSchema = z.object({
  id: z.string(),
  question: z.string(),
  answer: z.string(),
  context: z.string(),
});

export const AskInterviewerQuestionSchema = z.object({
  id: z.string(),
  question: z.string(),
  whyAsk: z.string(),
});

export const LearningResourceSchema = z.object({
  skill: z.string(),
  title: z.string(),
  url: z.string(),
  type: z.string(),
});

export const PersonalizedAnswerSchema = z.object({
  id: z.string(),
  question: z.string(),
  tailoredAnswer: z.string(),
  groundedIn: z.array(z.string()),
});

export const CompanyPrepDataSchema = z.object({
  overview: z.object({
    name: z.string(),
    domain: z.string(),
    about: z.string(),
    foundedYear: z.string(),
    headquarters: z.string(),
    industry: z.string(),
    companySize: z.string(),
    productsAndServices: z.array(z.string()),
    missionAndValues: z.string(),
    cultureHighlights: z.array(z.string()),
    officialWebsite: z.string(),
    careersPage: z.string(),
    recentDevelopments: z.array(z.string()),
    sources: z.array(CompanySourceSchema),
    isSourced: z.boolean(),
  }),
  interviewProcess: z.array(InterviewRoundSchema),
  questionBank: z.object({
    technical: z.array(TechnicalQuestionSchema),
    coding: z.array(CodingQuestionSchema),
    hr: z.array(HrQuestionSchema),
    behavioral: z.array(BehavioralQuestionSchema),
    companySpecific: z.array(CompanySpecificQuestionSchema),
    toAskInterviewer: z.array(AskInterviewerQuestionSchema),
  }),
  techStackAndGap: z.object({
    jdTechnologies: z.array(z.string()),
    verifiedCompanyTech: z.array(z.string()),
    matchedSkills: z.array(z.string()),
    missingSkills: z.array(z.string()),
    improvementAreas: z.array(z.string()),
    matchPercentage: z.number().min(0).max(100),
    hasResumeOrProfile: z.boolean(),
    learningResources: z.array(LearningResourceSchema),
  }),
  personalizedPrep: z.array(PersonalizedAnswerSchema),
  generatedAt: z.string(),
  researchMode: z.enum(['live_grounded', 'ai_role_tailored', 'deterministic_fallback']),
  disclaimer: z.string(),
  // Legacy compatibility fields
  note: z.string().optional(),
  questionsToAsk: z.array(z.string()).optional(),
});

export type CompanyPrepData = z.infer<typeof CompanyPrepDataSchema>;

export interface CompanyPrepInput {
  jobId: string;
  title: string;
  company: string;
  location: string;
  source?: string;
  applyUrl?: string;
  description: string;
  requiredSkills: string[];
  studentName: string;
  studentSkills: string[];
  studentProjects?: string[];
  resumeSummary?: string;
  hasResume?: boolean;
}

interface SerperResult {
  title: string;
  link: string;
  snippet?: string;
}

function inferCompanyDomain(company: string, applyUrl?: string): string {
  const clean = company.toLowerCase().replace(/[^a-z0-9]/g, '');
  if (applyUrl) {
    try {
      const host = new URL(applyUrl).hostname.replace(/^www\./, '');
      if (
        host &&
        !host.includes('greenhouse.io') &&
        !host.includes('lever.co') &&
        !host.includes('workday') &&
        !host.includes('linkedin.com') &&
        !host.includes('indeed.com') &&
        !host.includes('ashbyhq.com')
      ) {
        return host;
      }
    } catch {
      // ignore invalid url
    }
  }
  return clean ? `${clean}.com` : 'company.com';
}

function extractSkillsFromText(text: string, fallback: string[]): string[] {
  const catalog = [
    'Ruby', 'Ruby on Rails', 'Go', 'Golang', 'Python', 'TypeScript', 'JavaScript', 'Java', 'C++',
    'React', 'Next.js', 'Node.js', 'PostgreSQL', 'MySQL', 'MongoDB', 'Redis', 'GraphQL', 'REST API',
    'Docker', 'Kubernetes', 'Terraform', 'AWS', 'GCP', 'Azure', 'CI/CD', 'Git', 'Linux',
    'Cybersecurity', 'SIEM', 'OWASP', 'DevSecOps', 'SOC', 'Network Security', 'IAM',
    'Microservices', 'System Design', 'Distributed Systems', 'SQL', 'Machine Learning', 'Data Structures',
  ];
  const lower = text.toLowerCase();
  const found = catalog.filter((skill) => lower.includes(skill.toLowerCase()));
  return Array.from(new Set([...fallback, ...found])).slice(0, 14);
}

async function fetchSerperCompanyResearch(company: string, title: string): Promise<SerperResult[]> {
  const serperKey = process.env.SERPER_API_KEY;
  if (!serperKey) return [];

  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 4500);
    const res = await fetch('https://google.serper.dev/search', {
      method: 'POST',
      headers: {
        'X-API-KEY': serperKey,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        q: `"${company}" company overview careers tech stack "${title}" interview`,
        num: 6,
      }),
      signal: controller.signal,
    });
    clearTimeout(timer);
    if (!res.ok) return [];
    const data = await res.json();
    const organic = Array.isArray(data?.organic) ? data.organic : [];
    return organic
      .filter((item: any) => item?.title && item?.link)
      .slice(0, 6)
      .map((item: any) => ({
        title: String(item.title),
        link: String(item.link),
        snippet: item.snippet ? String(item.snippet) : undefined,
      }));
  } catch {
    return [];
  }
}

function buildLearningResourceForSkill(skill: string): { skill: string; title: string; url: string; type: string } {
  const s = skill.toLowerCase();
  if (s.includes('go')) return { skill, title: 'A Tour of Go (Official)', url: 'https://go.dev/tour/', type: 'Official Docs' };
  if (s.includes('ruby') || s.includes('rails')) return { skill, title: 'Ruby on Rails Guides', url: 'https://guides.rubyonrails.org/', type: 'Official Docs' };
  if (s.includes('postgres') || s.includes('sql')) return { skill, title: 'PostgreSQL Tutorial & Docs', url: 'https://www.postgresql.org/docs/', type: 'Official Docs' };
  if (s.includes('docker')) return { skill, title: 'Docker Getting Started', url: 'https://docs.docker.com/get-started/', type: 'Official Docs' };
  if (s.includes('kubernetes') || s.includes('k8s')) return { skill, title: 'Kubernetes Basics', url: 'https://kubernetes.io/docs/tutorials/kubernetes-basics/', type: 'Official Docs' };
  if (s.includes('react')) return { skill, title: 'React Official Learn', url: 'https://react.dev/learn', type: 'Official Docs' };
  if (s.includes('typescript')) return { skill, title: 'TypeScript Handbook', url: 'https://www.typescriptlang.org/docs/handbook/', type: 'Official Docs' };
  if (s.includes('security') || s.includes('owasp') || s.includes('devsecops')) {
    return { skill, title: 'OWASP Top 10 & Application Security', url: 'https://owasp.org/www-project-top-ten/', type: 'Guide' };
  }
  if (s.includes('system design')) return { skill, title: 'System Design Primer', url: 'https://github.com/donnemartin/system-design-primer', type: 'Repo' };
  return {
    skill,
    title: `${skill} Documentation & Interview Guide`,
    url: `https://roadmap.sh`,
    type: 'Roadmap',
  };
}

export function buildDeterministicCompanyPrep(
  input: CompanyPrepInput,
  serperResults: SerperResult[] = []
): CompanyPrepData {
  const domain = inferCompanyDomain(input.company, input.applyUrl);
  const jdSkills = extractSkillsFromText(`${input.title} ${input.description}`, input.requiredSkills);
  const effectiveSkills = jdSkills.length > 0 ? jdSkills : ['Data Structures', 'APIs', 'SQL', 'Git', 'Testing'];

  const studentSet = new Set(input.studentSkills.map((s) => s.trim().toLowerCase()).filter(Boolean));
  const hasResumeOrProfile = Boolean(input.hasResume || input.studentSkills.length > 0 || (input.studentProjects && input.studentProjects.length > 0));

  const matchedSkills = effectiveSkills.filter((s) => studentSet.has(s.toLowerCase()));
  const missingSkills = effectiveSkills.filter((s) => !studentSet.has(s.toLowerCase()));
  const matchPercentage = effectiveSkills.length > 0
    ? Math.round((matchedSkills.length / effectiveSkills.length) * 100)
    : 0;

  const primarySkill = effectiveSkills[0] || 'Backend Engineering';
  const secondarySkill = effectiveSkills[1] || 'Databases';
  const tertiarySkill = effectiveSkills[2] || 'APIs & System Design';

  const sources = serperResults.map((r) => ({
    title: r.title,
    url: r.link,
    snippet: r.snippet,
  }));

  const technical = Array.from({ length: 15 }, (_, idx) => {
    const skill = effectiveSkills[idx % effectiveSkills.length] || primarySkill;
    const templates = [
      {
        q: `How would you design and scale a ${skill} service for a ${input.title} team at ${input.company}?`,
        a: `Start by clarifying throughput, latency SLOs, and failure modes. Use stateless application workers behind a load balancer, connection pooling for ${secondarySkill}, idempotent API handlers, and structured observability (logs, metrics, traces) so regressions are caught early.`,
        diff: 'Medium' as const,
      },
      {
        q: `Explain common performance bottlenecks in ${skill} and how you profile and resolve them.`,
        a: `Common bottlenecks include N+1 queries, unindexed filters, lock contention, and blocking I/O. Profile with query execution plans (EXPLAIN ANALYZE), flamegraphs, and request tracing; fix using targeted indexes, batching, caching, and asynchronous job queues.`,
        diff: 'Medium' as const,
      },
      {
        q: `What security best practices apply when building ${skill} components in production?`,
        a: `Enforce least-privilege authentication and authorization on every endpoint, validate and sanitize inputs against injection, store secrets outside source control, keep dependencies patched, and log security-relevant audit events without leaking PII.`,
        diff: 'Easy' as const,
      },
      {
        q: `How do you handle backward-compatible schema or API changes in ${skill} without downtime?`,
        a: `Use the expand-and-contract pattern: add new nullable columns or versioned endpoints first, dual-write or backfill safely in batches, switch readers over, and drop legacy fields only after zero traffic remains.`,
        diff: 'Hard' as const,
      },
      {
        q: `What testing strategy ensures reliability for ${skill} features before deployment?`,
        a: `Combine fast unit tests for pure business logic, integration tests against realistic database/API containers, contract tests for service boundaries, and automated CI checks with rollback-safe feature flags.`,
        diff: 'Easy' as const,
      },
    ];
    const picked = templates[idx % templates.length];
    return {
      id: `tech-${idx + 1}`,
      question: picked.q,
      answer: picked.a,
      topic: skill,
      difficulty: picked.diff,
    };
  });

  const codingSpecs = [
    { q: `Implement an in-memory Rate Limiter (Sliding Window / Token Bucket) for ${input.company} API endpoints.`, diff: 'Medium' as const, approach: 'Track request timestamps or token refill timestamps per client key in a hash map/deque; evict expired entries in O(1) amortized time.', sol: 'Use a Map<clientId, { tokens, lastRefill }> or queue of timestamps; reject when count >= limit within window.', comp: 'Time O(1) amortized, Space O(K)' },
    { q: `Merge overlapping deployment/maintenance time intervals and return consolidated windows.`, diff: 'Medium' as const, approach: 'Sort intervals by start time, then linearly merge whenever current.start <= lastMerged.end.', sol: 'Sort by start; iterate and update end = Math.max(end, interval[1]) or push new interval.', comp: 'Time O(N log N), Space O(N)' },
    { q: `Design and implement an LRU Cache with O(1) get and put operations.`, diff: 'Medium' as const, approach: 'Combine a Hash Map for O(1) key lookup with a Doubly Linked List (or JS Map insertion order) to track recency.', sol: 'On get/put, delete and re-insert key to mark most recently used; evict oldest key when capacity exceeded.', comp: 'Time O(1), Space O(C)' },
    { q: `Parse and validate nested configuration brackets/tokens in a CI pipeline manifest.`, diff: 'Easy' as const, approach: 'Use a stack to push opening delimiters and match closing delimiters in LIFO order.', sol: 'Iterate chars; push opening symbols, pop and compare on closing symbols; return stack.length === 0.', comp: 'Time O(N), Space O(N)' },
    { q: `Find the top K most frequent error codes from a stream of service logs.`, diff: 'Medium' as const, approach: 'Count frequencies in a hash map, then use bucket sort or a min-heap of size K.', sol: 'Build frequency map, bucket by frequency from 1..N, collect from highest bucket until K items.', comp: 'Time O(N), Space O(N)' },
    { q: `Detect cycles in a directed dependency graph (e.g., microservice or build jobs).`, diff: 'Medium' as const, approach: 'Run DFS with 3-color states (unvisited, visiting, visited) or Kahn’s BFS topological sort.', sol: 'Track recursion stack; encountering a node in "visiting" state indicates a cycle.', comp: 'Time O(V + E), Space O(V)' },
    { q: `Group related log messages or anagrams together efficiently.`, diff: 'Easy' as const, approach: 'Compute a canonical key (sorted characters or frequency signature) and group in a hash map.', sol: 'Map canonical string -> list of original strings; return map values.', comp: 'Time O(N * L log L), Space O(N * L)' },
    { q: `Implement binary search on a rotated sorted array of release timestamps.`, diff: 'Medium' as const, approach: 'At each midpoint, determine which half is sorted and check if target lies within its bounds.', sol: 'Adjust left/right pointers based on sorted half comparison.', comp: 'Time O(log N), Space O(1)' },
    { q: `Serialize and deserialize a binary tree representing a permission hierarchy.`, diff: 'Hard' as const, approach: 'Use preorder DFS with explicit null markers ("#") or level-order BFS.', sol: 'Split serialized tokens and reconstruct recursively consuming tokens in order.', comp: 'Time O(N), Space O(N)' },
    { q: `Find the shortest path in an unweighted service network graph between two nodes.`, diff: 'Easy' as const, approach: 'Run Breadth-First Search (BFS) from the source node tracking visited nodes and parent pointers.', sol: 'Use a queue storing [node, distance]; return distance on first visit to target.', comp: 'Time O(V + E), Space O(V)' },
  ];

  const coding = codingSpecs.map((c, idx) => ({
    id: `code-${idx + 1}`,
    question: c.q,
    difficulty: c.diff,
    approach: c.approach,
    solution: c.sol,
    complexity: c.comp,
  }));

  const hrList = [
    { q: `Why do you want to join ${input.company} as a ${input.title}?`, a: `Highlight ${input.company}'s engineering culture, product impact, and how your background in ${matchedSkills[0] || primarySkill} aligns with the responsibilities in the job posting.`, focus: 'Role & Company Motivation' },
    { q: 'Walk me through your background and key technical strengths.', a: 'Give a crisp 60-second summary covering your degree/training, core technical stack, 1-2 measurable projects, and why you are targeting this role.', focus: 'Communication Clarity' },
    { q: 'How do you prioritize tasks when multiple deadlines compete?', a: 'Explain how you assess impact, urgency, and dependencies, communicate trade-offs early with stakeholders, and break work into verifiable milestones.', focus: 'Time Management' },
    { q: 'Tell me about a time you received critical feedback.', a: 'Share a specific code review or project critique, how you listened without defensiveness, the improvement you made, and what you learned.', focus: 'Coachability' },
    { q: 'How do you approach learning an unfamiliar codebase or language?', a: 'Start by reading architecture docs and tests, running the app locally, tracing one end-to-end request, and shipping small well-tested fixes first.', focus: 'Learning Agility' },
    { q: 'Describe how you collaborate in remote or asynchronous engineering teams.', a: 'Emphasize clear written updates, well-structured PR descriptions, proactive blocker escalation, and respecting teammates’ focus time.', focus: 'Collaboration' },
    { q: 'What kind of engineering environment helps you do your best work?', a: 'Mention transparent code reviews, constructive mentorship, automated testing, and ownership over meaningful user-facing outcomes.', focus: 'Culture Fit' },
    { q: 'Where do you want to grow in your first 12 months?', a: `Focus on deepening expertise in ${missingSkills[0] || tertiarySkill}, shipping reliable production features, and becoming a dependable team contributor.`, focus: 'Growth Mindset' },
    { q: 'How do you handle a disagreement over a technical approach?', a: 'Frame discussions around user impact, maintainability, and data/benchmarks rather than personal preference, and commit once the team decides.', focus: 'Conflict Resolution' },
    { q: 'What are your compensation expectations and availability?', a: 'Express flexibility around the company’s standard band for the role and state your exact notice period or start availability clearly.', focus: 'Logistics' },
  ];

  const hr = hrList.map((item, idx) => ({
    id: `hr-${idx + 1}`,
    question: item.q,
    sampleAnswer: item.a,
    focus: item.focus,
  }));

  const behavioralList = [
    {
      q: 'Tell me about a challenging bug or production issue you debugged.',
      star: {
        situation: 'An API or application flow failed intermittently under specific user inputs.',
        task: 'Identify the root cause quickly and deploy a verified fix without breaking existing flows.',
        action: 'Reproduced the issue with targeted logging, isolated the edge case in state/query handling, and added regression tests.',
        result: 'Eliminated the failure and improved test coverage for future releases.',
      },
    },
    {
      q: 'Describe a project where you had to learn a new technology under a tight timeline.',
      star: {
        situation: `Needed to integrate ${missingSkills[0] || primarySkill} into a deliverable within a short sprint.`,
        task: 'Deliver a working, maintainable implementation on schedule.',
        action: 'Read official docs, built a small prototype to validate assumptions, and iterated with peer feedback.',
        result: 'Shipped the feature on time with clean documentation for the team.',
      },
    },
    {
      q: 'Tell me about a time you improved a slow or manual process.',
      star: {
        situation: 'Repeated manual checks or slow queries were slowing down team delivery.',
        task: 'Automate or optimize the workflow while keeping reliability high.',
        action: 'Profiled the bottleneck, introduced automation/caching, and validated results against baseline metrics.',
        result: 'Reduced turnaround time and eliminated repetitive manual errors.',
      },
    },
    {
      q: 'Describe a time you took ownership beyond your assigned task.',
      star: {
        situation: 'Noticed missing edge-case validation or documentation in a shared module.',
        task: 'Prevent future bugs and help teammates onboard faster.',
        action: 'Added input validation, wrote clear README notes, and shared the update in team review.',
        result: 'Saved debugging time for teammates and improved overall code quality.',
      },
    },
    {
      q: 'Tell me about a mistake you made and what you changed afterward.',
      star: {
        situation: 'Overlooked an edge case or assumption during an implementation.',
        task: 'Own the mistake transparently and prevent recurrence.',
        action: 'Acknowledged the gap immediately, fixed the defect, and added an automated check in the test suite.',
        result: 'Built stronger review habits and prevented similar regressions.',
      },
    },
  ];

  const behavioral = behavioralList.map((b, idx) => ({
    id: `beh-${idx + 1}`,
    question: b.q,
    starAnswer: b.star,
  }));

  const companySpecific = [
    {
      q: `How does the ${input.title} role contribute to ${input.company}'s core product and engineering goals?`,
      a: `Based on the job posting (${input.location || 'global'}), this role focuses on ${effectiveSkills.slice(0, 4).join(', ')}. Connect your answer to reliability, developer/customer experience, and iterative delivery.`,
      context: 'Role Alignment',
    },
    {
      q: `What engineering trade-offs matter most when building ${primarySkill} systems at ${input.company}'s scale?`,
      a: 'Discuss balancing iteration speed with security, backward compatibility, observability, and predictable performance under load.',
      context: 'Engineering Trade-offs',
    },
    {
      q: `How would you approach asynchronous collaboration and documentation at ${input.company}?`,
      a: 'Emphasize writing concise RFCs, documenting decisions in issues/PRs, and keeping pull requests small and reviewable.',
      context: 'Working Style',
    },
    {
      q: `Which part of ${input.company}'s technical stack (${effectiveSkills.slice(0, 3).join(', ')}) are you most excited to work with?`,
      a: `Reference your hands-on experience with ${matchedSkills[0] || primarySkill} and your concrete plan to ramp up on ${missingSkills[0] || secondarySkill}.`,
      context: 'Stack Fit',
    },
    {
      q: `How do you ensure code security and quality in fast-moving ${input.title} releases?`,
      a: 'Mention automated CI pipelines, static analysis, peer code reviews, and defence-in-depth validation.',
      context: 'Quality & Security',
    },
  ].map((c, idx) => ({
    id: `comp-${idx + 1}`,
    question: c.q,
    answer: c.a,
    context: c.context,
  }));

  const toAskInterviewer = [
    {
      q: `What does a successful first 90 days look like for a ${input.title} at ${input.company}?`,
      whyAsk: 'Clarifies expectations, onboarding milestones, and immediate team priorities.',
    },
    {
      q: `How does the team balance shipping new features with paying down technical debt in ${primarySkill}?`,
      whyAsk: 'Shows engineering maturity and reveals how quality is prioritized.',
    },
    {
      q: `What are the biggest technical challenges the ${input.title} team is tackling over the next two quarters?`,
      whyAsk: 'Helps you understand upcoming architecture work and where you can add value.',
    },
    {
      q: 'How are code reviews, mentorship, and architecture decisions handled across the team?',
      whyAsk: 'Signals how collaborative and supportive the engineering culture is.',
    },
    {
      q: 'What distinguishes engineers who thrive on this team from those who struggle?',
      whyAsk: 'Surfaces unspoken cultural norms and success habits.',
    },
  ].map((a, idx) => ({
    id: `ask-${idx + 1}`,
    question: a.q,
    whyAsk: a.whyAsk,
  }));

  const projectPhrase = input.studentProjects && input.studentProjects.length > 0
    ? input.studentProjects.slice(0, 2).join(' and ')
    : `my hands-on projects using ${matchedSkills.slice(0, 3).join(', ') || primarySkill}`;

  const skillSummary = input.studentSkills.length > 0
    ? input.studentSkills.slice(0, 5).join(', ')
    : 'Add your skills in Student Profile / Resume to personalize this further';

  const personalizedPrep = [
    {
      id: 'pers-1',
      question: 'Tell me about yourself.',
      tailoredAnswer: `I am ${input.studentName}, an aspiring ${input.title} with practical experience in ${skillSummary}. Through ${projectPhrase}, I have focused on building reliable, clean implementations and collaborating effectively. I am excited about ${input.company} because this role aligns closely with my strengths and growth goals.`,
      groundedIn: [input.studentName, ...(input.studentSkills.slice(0, 3))],
    },
    {
      id: 'pers-2',
      question: `Why do you want to join ${input.company}?`,
      tailoredAnswer: `${input.company}'s focus on ${input.title} work involving ${effectiveSkills.slice(0, 3).join(', ')} matches where I want to deepen my engineering craft. I value teams that care about code quality, clear documentation, and measurable user impact.`,
      groundedIn: [input.company, input.title],
    },
    {
      id: 'pers-3',
      question: `What do you know about ${input.company}?`,
      tailoredAnswer: sources.length > 0
        ? `${input.company} operates in ${input.location || 'global markets'} and is actively hiring for ${input.title} roles requiring ${effectiveSkills.slice(0, 4).join(', ')}. (Review the verified company overview & official links above before your interview.)`
        : `From the ${input.title} posting, ${input.company} is hiring for skills in ${effectiveSkills.slice(0, 4).join(', ')}. Review ${input.company}'s official website and recent engineering blog posts before your interview.`,
      groundedIn: [input.company],
    },
    {
      id: 'pers-4',
      question: 'Why should we hire you?',
      tailoredAnswer: matchedSkills.length > 0
        ? `I bring verified hands-on familiarity with ${matchedSkills.join(', ')} from ${projectPhrase}, combined with a structured approach to debugging, testing, and ramping up quickly on ${missingSkills.slice(0, 2).join(', ') || 'new systems'}.`
        : `I bring strong foundational engineering habits, fast learning agility, and a clear plan to close gaps in ${missingSkills.slice(0, 3).join(', ')}.`,
      groundedIn: matchedSkills.length > 0 ? matchedSkills : ['Profile foundations'],
    },
    {
      id: 'pers-5',
      question: 'How do your projects relate to this role?',
      tailoredAnswer: input.studentProjects && input.studentProjects.length > 0
        ? `My work on ${projectPhrase} required designing APIs/logic, debugging edge cases, and working with ${matchedSkills.slice(0, 3).join(', ') || primarySkill}, which directly translates to the day-to-day responsibilities of a ${input.title}.`
        : `Adding your project titles in Student Profile or uploading a resume in Documents Vault will let me reference your exact projects here.`,
      groundedIn: input.studentProjects && input.studentProjects.length > 0 ? input.studentProjects.slice(0, 2) : ['No projects listed yet'],
    },
    {
      id: 'pers-6',
      question: 'What are your strengths and weaknesses?',
      tailoredAnswer: `My key strength is structured problem-solving and ${matchedSkills[0] || primarySkill}. An area I am actively strengthening is ${missingSkills[0] || tertiarySkill}—I am currently practicing with official documentation and targeted exercises.`,
      groundedIn: [matchedSkills[0] || primarySkill, missingSkills[0] || tertiarySkill],
    },
    {
      id: 'pers-7',
      question: `What value can you bring to ${input.company}?`,
      tailoredAnswer: `I can contribute reliable, well-tested code, thorough documentation, and consistent ownership on ${matchedSkills[0] || primarySkill} tasks while ramping up fast on ${input.company}'s architecture.`,
      groundedIn: [input.company, matchedSkills[0] || primarySkill],
    },
  ];

  const interviewProcess = [
    {
      round: 'Resume & Application Screening',
      description: `Review of your resume against ${input.title} requirements (${effectiveSkills.slice(0, 4).join(', ')}).`,
      difficulty: 'Easy' as const,
      duration: 'Async review',
      topics: ['Keyword alignment', 'Project impact', 'Clear role fit'],
      sampleQuestions: ['Highlight measurable outcomes in your projects matching the JD.'],
      tips: ['Tailor your top bullets to mirror the exact stack in the job description without inventing experience.'],
      sourceType: 'Estimated Practice' as const,
    },
    {
      round: 'Online / Coding Assessment',
      description: 'Timed coding or practical take-home problem testing problem-solving and clean code.',
      difficulty: 'Medium' as const,
      duration: '45–90 mins',
      topics: ['Data structures', 'Algorithms', 'Edge-case handling', primarySkill],
      sampleQuestions: coding.slice(0, 2).map((c) => c.question),
      tips: ['Clarify constraints, write clean modular code, and test boundary cases before submitting.'],
      sourceType: 'Estimated Practice' as const,
    },
    {
      round: 'Technical Interview',
      description: `Deep-dive into ${primarySkill}, ${secondarySkill}, debugging, and your past projects.`,
      difficulty: 'Medium' as const,
      duration: '45–60 mins',
      topics: effectiveSkills.slice(0, 5),
      sampleQuestions: technical.slice(0, 2).map((t) => t.question),
      tips: ['Explain trade-offs out loud and connect concepts to real code you wrote.'],
      sourceType: 'Estimated Practice' as const,
    },
    {
      round: 'System Design / Architecture Round',
      description: `Practical design discussion around ${tertiarySkill}, data modeling, reliability, and scaling.`,
      difficulty: 'Hard' as const,
      duration: '45–60 mins',
      topics: ['API design', 'Database indexing', 'Caching', 'Observability'],
      sampleQuestions: [`Design a scalable service for ${input.company} using ${primarySkill} and ${secondarySkill}.`],
      tips: ['Start with requirements and bottlenecks before jumping into components.'],
      sourceType: 'Estimated Practice' as const,
    },
    {
      round: 'Managerial & Behavioral / HR Round',
      description: 'Evaluates ownership, collaboration, communication, and values alignment.',
      difficulty: 'Easy' as const,
      duration: '30–45 mins',
      topics: ['STAR stories', 'Collaboration', 'Growth mindset', 'Role motivation'],
      sampleQuestions: behavioral.slice(0, 2).map((b) => b.question),
      tips: ['Prepare 4–5 concise STAR stories and 3 thoughtful questions to ask the interviewer.'],
      sourceType: 'Estimated Practice' as const,
    },
  ];

  const learningResources = (missingSkills.length > 0 ? missingSkills : effectiveSkills)
    .slice(0, 6)
    .map(buildLearningResourceForSkill);

  return {
    overview: {
      name: input.company,
      domain,
      about: sources[0]?.snippet || `${input.company} is hiring for ${input.title} (${input.location || 'Location flexible'}). Review official company pages and the job posting details below.`,
      foundedYear: 'Verify on official site',
      headquarters: input.location || 'Verify on official site',
      industry: 'Technology & Software',
      companySize: 'Verify on official site',
      productsAndServices: [`Core platform & ${input.title} engineering initiatives`],
      missionAndValues: 'Focused on engineering quality, customer impact, and collaborative delivery.',
      cultureHighlights: [
        `Role focus: ${input.title}`,
        `Core technical areas: ${effectiveSkills.slice(0, 4).join(', ')}`,
        input.location ? `Location / Setup: ${input.location}` : 'Verify remote/hybrid policy on careers page',
      ],
      officialWebsite: `https://${domain}`,
      careersPage: input.applyUrl || `https://${domain}/careers`,
      recentDevelopments: sources.slice(0, 3).map((s) => s.title),
      sources,
      isSourced: sources.length > 0,
    },
    interviewProcess,
    questionBank: {
      technical,
      coding,
      hr,
      behavioral,
      companySpecific,
      toAskInterviewer,
    },
    techStackAndGap: {
      jdTechnologies: effectiveSkills,
      verifiedCompanyTech: sources.length > 0 ? effectiveSkills.slice(0, 6) : [],
      matchedSkills,
      missingSkills,
      improvementAreas: missingSkills.slice(0, 4).map((s) => `Build hands-on practice and a mini-project in ${s}`),
      matchPercentage,
      hasResumeOrProfile,
      learningResources,
    },
    personalizedPrep,
    generatedAt: new Date().toISOString(),
    researchMode: sources.length > 0 ? 'live_grounded' : 'deterministic_fallback',
    disclaimer: sources.length > 0
      ? 'Company overview links are grounded via live web search; practice questions and estimated interview rounds are AI/role-generated for preparation.'
      : 'Details from the job posting and role-tailored practice scenarios are shown. Verify company-specific facts on the official website.',
    note: sources.length > 0
      ? 'Live company research loaded — verify final round details with your recruiter.'
      : 'Role-tailored preparation kit ready. Add live search or verify company specifics on the official website.',
    questionsToAsk: toAskInterviewer.map((q) => q.question),
  };
}

export async function generateCompanyPrep(input: CompanyPrepInput): Promise<CompanyPrepData> {
  const serperResults = await fetchSerperCompanyResearch(input.company, input.title);
  const base = buildDeterministicCompanyPrep(input, serperResults);

  const geminiKey = process.env.GEMINI_API_KEY;
  if (!geminiKey) {
    return base;
  }

  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 9500);

    const prompt = `You are a senior technical career coach and company research analyst.
Generate accurate, grounded, role-specific interview preparation JSON for:
Company: ${input.company}
Role: ${input.title}
Location: ${input.location}
Job Description: ${input.description.slice(0, 2200)}
Required Skills: ${input.requiredSkills.join(', ')}
Student Name: ${input.studentName}
Student Skills: ${input.studentSkills.join(', ') || 'None provided'}
Student Projects: ${(input.studentProjects || []).join('; ') || 'None provided'}
Web Research Snippets: ${JSON.stringify(serperResults)}

STRICT RULES:
1. Do NOT invent company facts, founding years, headquarters, or hiring rounds if unknown—write "Verify on official site" for unknown metadata, and mark interview rounds as "Estimated Practice" unless explicitly confirmed in snippets.
2. Never invent student projects or skills. Only reference skills/projects explicitly listed above.
3. Return ONLY valid JSON matching this exact shape:
{
  "overview": {
    "name": string,
    "domain": string,
    "about": string (2-3 crisp sentences about the company),
    "foundedYear": string,
    "headquarters": string,
    "industry": string,
    "companySize": string,
    "productsAndServices": string[] (3-5 items),
    "missionAndValues": string,
    "cultureHighlights": string[] (3-4 items),
    "officialWebsite": string,
    "careersPage": string,
    "recentDevelopments": string[] (2-3 items from snippets or role context)
  },
  "verifiedCompanyTech": string[] (4-8 technologies used by this company/role),
  "interviewProcess": [
    {
      "round": string,
      "description": string,
      "difficulty": "Easy" | "Medium" | "Hard",
      "duration": string,
      "topics": string[],
      "sampleQuestions": string[],
      "tips": string[],
      "sourceType": "Verified" | "Estimated Practice"
    }
  ],
  "technical": [{ "question": string, "answer": string, "topic": string, "difficulty": "Easy" | "Medium" | "Hard" }],
  "coding": [{ "question": string, "difficulty": "Easy" | "Medium" | "Hard", "approach": string, "solution": string, "complexity": string }],
  "companySpecific": [{ "question": string, "answer": string, "context": string }],
  "toAskInterviewer": [{ "question": string, "whyAsk": string }],
  "personalizedPrep": [{ "question": string, "tailoredAnswer": string }]
}`;

    const res = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${geminiKey}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          contents: [{ parts: [{ text: prompt }] }],
          generationConfig: {
            temperature: 0.4,
            responseMimeType: 'application/json',
          },
        }),
        signal: controller.signal,
      }
    );
    clearTimeout(timer);

    if (!res.ok) return base;
    const payload = await res.json();
    const rawText = payload?.candidates?.[0]?.content?.parts?.[0]?.text;
    if (!rawText) return base;

    const ai = JSON.parse(rawText);

    const merged: CompanyPrepData = {
      ...base,
      overview: {
        ...base.overview,
        ...(ai.overview && typeof ai.overview === 'object'
          ? {
              name: ai.overview.name || base.overview.name,
              domain: ai.overview.domain || base.overview.domain,
              about: ai.overview.about || base.overview.about,
              foundedYear: ai.overview.foundedYear || base.overview.foundedYear,
              headquarters: ai.overview.headquarters || base.overview.headquarters,
              industry: ai.overview.industry || base.overview.industry,
              companySize: ai.overview.companySize || base.overview.companySize,
              productsAndServices: Array.isArray(ai.overview.productsAndServices) && ai.overview.productsAndServices.length > 0
                ? ai.overview.productsAndServices
                : base.overview.productsAndServices,
              missionAndValues: ai.overview.missionAndValues || base.overview.missionAndValues,
              cultureHighlights: Array.isArray(ai.overview.cultureHighlights) && ai.overview.cultureHighlights.length > 0
                ? ai.overview.cultureHighlights
                : base.overview.cultureHighlights,
              officialWebsite: ai.overview.officialWebsite || base.overview.officialWebsite,
              careersPage: ai.overview.careersPage || base.overview.careersPage,
              recentDevelopments: Array.isArray(ai.overview.recentDevelopments) && ai.overview.recentDevelopments.length > 0
                ? ai.overview.recentDevelopments
                : base.overview.recentDevelopments,
            }
          : {}),
      },
      interviewProcess: Array.isArray(ai.interviewProcess) && ai.interviewProcess.length >= 3
        ? ai.interviewProcess.map((r: any) => ({
            round: String(r.round || 'Technical Round'),
            description: String(r.description || ''),
            difficulty: r.difficulty === 'Easy' || r.difficulty === 'Hard' ? r.difficulty : 'Medium',
            duration: String(r.duration || '45 mins'),
            topics: Array.isArray(r.topics) ? r.topics.map(String) : [],
            sampleQuestions: Array.isArray(r.sampleQuestions) ? r.sampleQuestions.map(String) : [],
            tips: Array.isArray(r.tips) ? r.tips.map(String) : [],
            sourceType: r.sourceType === 'Verified' && serperResults.length > 0 ? 'Verified' : 'Estimated Practice',
          }))
        : base.interviewProcess,
      questionBank: {
        ...base.questionBank,
        technical: Array.isArray(ai.technical) && ai.technical.length >= 5
          ? [
              ...ai.technical.slice(0, 15).map((q: any, i: number) => ({
                id: `tech-ai-${i + 1}`,
                question: String(q.question || ''),
                answer: String(q.answer || ''),
                topic: String(q.topic || input.title),
                difficulty: q.difficulty === 'Easy' || q.difficulty === 'Hard' ? q.difficulty : 'Medium',
              })),
              ...base.questionBank.technical,
            ].slice(0, 15)
          : base.questionBank.technical,
        coding: Array.isArray(ai.coding) && ai.coding.length >= 3
          ? [
              ...ai.coding.slice(0, 10).map((q: any, i: number) => ({
                id: `code-ai-${i + 1}`,
                question: String(q.question || ''),
                difficulty: q.difficulty === 'Easy' || q.difficulty === 'Hard' ? q.difficulty : 'Medium',
                approach: String(q.approach || ''),
                solution: String(q.solution || ''),
                complexity: String(q.complexity || 'Time O(N), Space O(N)'),
              })),
              ...base.questionBank.coding,
            ].slice(0, 10)
          : base.questionBank.coding,
        companySpecific: Array.isArray(ai.companySpecific) && ai.companySpecific.length >= 3
          ? [
              ...ai.companySpecific.slice(0, 5).map((q: any, i: number) => ({
                id: `comp-ai-${i + 1}`,
                question: String(q.question || ''),
                answer: String(q.answer || ''),
                context: String(q.context || input.company),
              })),
              ...base.questionBank.companySpecific,
            ].slice(0, 5)
          : base.questionBank.companySpecific,
        toAskInterviewer: Array.isArray(ai.toAskInterviewer) && ai.toAskInterviewer.length >= 3
          ? [
              ...ai.toAskInterviewer.slice(0, 5).map((q: any, i: number) => ({
                id: `ask-ai-${i + 1}`,
                question: String(q.question || ''),
                whyAsk: String(q.whyAsk || ''),
              })),
              ...base.questionBank.toAskInterviewer,
            ].slice(0, 5)
          : base.questionBank.toAskInterviewer,
      },
      techStackAndGap: {
        ...base.techStackAndGap,
        verifiedCompanyTech: Array.isArray(ai.verifiedCompanyTech) && ai.verifiedCompanyTech.length > 0
          ? ai.verifiedCompanyTech.map(String)
          : base.techStackAndGap.verifiedCompanyTech,
      },
      personalizedPrep: Array.isArray(ai.personalizedPrep) && ai.personalizedPrep.length >= 5
        ? ai.personalizedPrep.slice(0, 7).map((p: any, i: number) => ({
            id: `pers-ai-${i + 1}`,
            question: String(p.question || base.personalizedPrep[i]?.question || ''),
            tailoredAnswer: String(p.tailoredAnswer || base.personalizedPrep[i]?.tailoredAnswer || ''),
            groundedIn: base.personalizedPrep[i]?.groundedIn || [input.company],
          }))
        : base.personalizedPrep,
      researchMode: serperResults.length > 0 ? 'live_grounded' : 'ai_role_tailored',
    };

    merged.questionsToAsk = merged.questionBank.toAskInterviewer.map((q) => q.question);
    const parsed = CompanyPrepDataSchema.safeParse(merged);
    return parsed.success ? parsed.data : base;
  } catch {
    return base;
  }
}
