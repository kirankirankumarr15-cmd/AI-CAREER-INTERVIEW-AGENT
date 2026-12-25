export type Difficulty = 'easy' | 'medium' | 'hard';

export interface BankQuestion {
  id: string;
  topic: string;
  subtopic: string;
  difficulty: Difficulty;
  question: string;
  key_points: string[];
  red_flags: string[];
  follow_ups: string[];
  resources: string[];
}

export const INTERVIEW_RESOURCES: Record<string, string[]> = {
  DSA: ['https://neetcode.io', 'https://leetcode.com', 'https://takeuforward.org'],
  'DBMS & SQL': ['https://sqlbolt.com', 'https://www.geeksforgeeks.org'],
  'OPERATING SYSTEMS': ['https://pages.cs.wisc.edu/~remzi/OSTEP/'],
  'COMPUTER NETWORKS': ['https://www.cloudflare.com/learning/'],
  'OOP & SYSTEM DESIGN': ['https://refactoring.guru/design-patterns'],
  'SYSTEM DESIGN BASICS': ['https://github.com/donnemartin/system-design-primer'],
  'FRONTEND & WEB': ['https://developer.mozilla.org', 'https://javascript.info', 'https://react.dev'],
  'BACKEND & APIS': ['https://developer.mozilla.org/en-US/docs/Web/HTTP'],
  'APTITUDE & REASONING': ['https://www.indiabix.com'],
  GENERAL: ['https://www.interviewbit.com', 'https://roadmap.sh'],
};

export const QUESTION_BANK: BankQuestion[] = [
  {
    id: 'dsa-stack-queue',
    topic: 'DSA',
    subtopic: 'Linear Data Structures',
    difficulty: 'easy',
    question: 'What is the difference between a stack and a queue, and where is each used?',
    key_points: ['LIFO', 'FIFO', 'undo', 'call stack', 'bracket matching', 'BFS', 'scheduling'],
    red_flags: ['stack is fifo', 'fifo in stack', 'queue is lifo'],
    follow_ups: [
      'How would you implement a queue using two stacks?',
      'What happens to time complexity if you resize an array-backed stack?',
    ],
    resources: INTERVIEW_RESOURCES.DSA,
  },
  {
    id: 'dsa-array-linked-list',
    topic: 'DSA',
    subtopic: 'Linear Data Structures',
    difficulty: 'easy',
    question: 'Compare an array and a linked list in terms of memory and time complexity.',
    key_points: ['O(1) index', 'O(n) search', 'O(1) insert at head', 'cache locality', 'memory overhead'],
    red_flags: ['linked list has O(1) random access'],
    follow_ups: ['Why do arrays often outperform linked lists in practice due to CPU cache?'],
    resources: INTERVIEW_RESOURCES.DSA,
  },
  {
    id: 'dsa-binary-search',
    topic: 'DSA',
    subtopic: 'Searching',
    difficulty: 'easy',
    question: 'What are the preconditions and time complexity of binary search?',
    key_points: ['sorted', 'O(log n)', 'mid overflow', 'random access'],
    red_flags: ['works on unsorted array', 'O(n)'],
    follow_ups: ['How do you prevent integer overflow when computing mid?'],
    resources: INTERVIEW_RESOURCES.DSA,
  },
  {
    id: 'dsa-hashmap',
    topic: 'DSA',
    subtopic: 'Hashing',
    difficulty: 'medium',
    question: 'How does a HashMap work internally, including collision handling?',
    key_points: ['hash function', 'collisions', 'chaining', 'open addressing', 'load factor', 'resize', 'O(1) average', 'O(n) worst'],
    red_flags: ['no collisions possible', 'always O(1) worst case'],
    follow_ups: ['What happens when the load factor exceeds the threshold?'],
    resources: INTERVIEW_RESOURCES.DSA,
  },
  {
    id: 'dsa-cycle-ll',
    topic: 'DSA',
    subtopic: 'Linked List',
    difficulty: 'medium',
    question: 'How do you detect a cycle in a linked list in O(1) extra space?',
    key_points: ['Floyd', 'slow and fast pointers', 'O(n) time', 'O(1) space'],
    red_flags: ['hash set is O(1) space'],
    follow_ups: ['How do you find the exact starting node of the cycle?'],
    resources: INTERVIEW_RESOURCES.DSA,
  },
  {
    id: 'dsa-bfs-dfs',
    topic: 'DSA',
    subtopic: 'Graphs',
    difficulty: 'medium',
    question: 'Compare BFS and DFS, and explain when you would choose each.',
    key_points: ['queue', 'stack', 'recursion', 'shortest path in unweighted', 'space complexity'],
    red_flags: ['DFS guarantees shortest path in unweighted graph'],
    follow_ups: ['When can DFS use significantly less memory than BFS?'],
    resources: INTERVIEW_RESOURCES.DSA,
  },
  {
    id: 'dbms-acid',
    topic: 'DBMS & SQL',
    subtopic: 'Transactions',
    difficulty: 'easy',
    question: 'Explain ACID properties in databases with a real-world example.',
    key_points: ['atomicity', 'consistency', 'isolation', 'durability'],
    red_flags: ['atomicity means fast'],
    follow_ups: ['How does write-ahead logging help guarantee durability?'],
    resources: INTERVIEW_RESOURCES['DBMS & SQL'],
  },
  {
    id: 'dbms-index',
    topic: 'DBMS & SQL',
    subtopic: 'Indexing',
    difficulty: 'medium',
    question: 'What is a database index and what are its trade-offs?',
    key_points: ['B+ tree', 'faster reads', 'slower writes', 'extra storage'],
    red_flags: ['indexes speed up inserts'],
    follow_ups: ['When would a full table scan be faster than using an index?'],
    resources: INTERVIEW_RESOURCES['DBMS & SQL'],
  },
  {
    id: 'os-process-thread',
    topic: 'OPERATING SYSTEMS',
    subtopic: 'Concurrency',
    difficulty: 'easy',
    question: 'What is the difference between a process and a thread?',
    key_points: ['memory sharing', 'context switch', 'address space', 'communication'],
    red_flags: ['threads have separate virtual address spaces'],
    follow_ups: ['Why is a thread context switch cheaper than a process context switch?'],
    resources: INTERVIEW_RESOURCES['OPERATING SYSTEMS'],
  },
  {
    id: 'os-deadlock',
    topic: 'OPERATING SYSTEMS',
    subtopic: 'Deadlock',
    difficulty: 'medium',
    question: 'What are the four Coffman conditions for deadlock, and how can you prevent it?',
    key_points: ['mutual exclusion', 'hold and wait', 'no preemption', 'circular wait'],
    red_flags: [],
    follow_ups: ['Which condition is most commonly broken in practice using lock ordering?'],
    resources: INTERVIEW_RESOURCES['OPERATING SYSTEMS'],
  },
  {
    id: 'cn-tcp-udp',
    topic: 'COMPUTER NETWORKS',
    subtopic: 'Transport Layer',
    difficulty: 'easy',
    question: 'Compare TCP and UDP and give use cases for each.',
    key_points: ['handshake', 'reliability', 'ordering', 'streaming', 'gaming', 'DNS'],
    red_flags: ['UDP guarantees packet delivery'],
    follow_ups: ['How does TCP handle packet loss and congestion?'],
    resources: INTERVIEW_RESOURCES['COMPUTER NETWORKS'],
  },
  {
    id: 'oop-pillars',
    topic: 'OOP & SYSTEM DESIGN',
    subtopic: 'OOP',
    difficulty: 'easy',
    question: 'Explain the four pillars of OOP with a practical example.',
    key_points: ['encapsulation', 'abstraction', 'inheritance', 'polymorphism'],
    red_flags: [],
    follow_ups: ['When should you prefer composition over inheritance?'],
    resources: INTERVIEW_RESOURCES['OOP & SYSTEM DESIGN'],
  },
  {
    id: 'sd-url-shortener',
    topic: 'SYSTEM DESIGN BASICS',
    subtopic: 'Architecture',
    difficulty: 'hard',
    question: 'How would you design a URL shortener like bit.ly?',
    key_points: ['ID generation', 'base62', 'database', 'redirect', 'caching', 'scale'],
    red_flags: [],
    follow_ups: ['How do you handle read-heavy traffic and cache invalidation?'],
    resources: INTERVIEW_RESOURCES['SYSTEM DESIGN BASICS'],
  },
  {
    id: 'hr-conflict',
    topic: 'HR & BEHAVIOURAL',
    subtopic: 'Teamwork',
    difficulty: 'medium',
    question: 'Tell me about a time you handled a disagreement or conflict in a team.',
    key_points: ['situation', 'task', 'action', 'result'],
    red_flags: [],
    follow_ups: ['What did you personally do, and what was the result?'],
    resources: INTERVIEW_RESOURCES.GENERAL,
  },
];

export function normalizeQuestionText(text: string): string {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function textSimilarity(a: string, b: string): number {
  const tokensA = new Set(normalizeQuestionText(a).split(' ').filter(Boolean));
  const tokensB = new Set(normalizeQuestionText(b).split(' ').filter(Boolean));
  if (tokensA.size === 0 || tokensB.size === 0) return 0;
  let intersection = 0;
  for (const t of tokensA) {
    if (tokensB.has(t)) intersection += 1;
  }
  return intersection / Math.sqrt(tokensA.size * tokensB.size);
}

export function pickNextQuestion(params: {
  topic?: string;
  difficulty?: Difficulty;
  askedIds: string[];
  askedNormalizedTexts: string[];
}): BankQuestion | null {
  const askedSet = new Set(params.askedIds);
  const candidates = QUESTION_BANK.filter((q) => {
    if (askedSet.has(q.id)) return false;
    const norm = normalizeQuestionText(q.question);
    if (params.askedNormalizedTexts.some((prev) => prev === norm || textSimilarity(prev, norm) > 0.85)) {
      return false;
    }
    return true;
  });

  if (candidates.length === 0) return null;

  if (params.topic) {
    const topicMatches = candidates.filter(
      (q) => q.topic.toLowerCase() === params.topic!.toLowerCase()
    );
    if (topicMatches.length > 0) {
      const diffMatch = topicMatches.find((q) => q.difficulty === params.difficulty);
      return diffMatch || topicMatches[0];
    }
  }

  const diffMatch = candidates.find((q) => q.difficulty === params.difficulty);
  return diffMatch || candidates[0];
}

export type InterviewBankQuestion = BankQuestion & {
  track?: string;
  answerGuide?: string;
  role: string;
  companyTag: string;
  interviewType: string;
  category: string;
  questionText: string;
  expectedConcepts: string[];
  evaluationCriteria: string[];
  modelAnswer: string;
  adaptiveHarder: string;
  adaptiveEasier: string;
};

export const INTERVIEW_QUESTION_BANK: InterviewBankQuestion[] = QUESTION_BANK.map((q) => ({
  ...q,
  track: q.topic,
  answerGuide: q.key_points.join(', '),
  role: 'Software Developer (SDE)',
  companyTag: 'General',
  interviewType: q.topic === 'HR & BEHAVIOURAL' ? 'behavioral' : 'technical',
  category: q.topic,
  questionText: q.question,
  expectedConcepts: q.key_points,
  evaluationCriteria: q.key_points,
  modelAnswer: q.key_points.join('; '),
  adaptiveHarder: q.follow_ups[0] || q.question,
  adaptiveEasier: q.question,
}));

export function getQuestionsForTrack(
  track: string,
  _company?: string,
  _interviewType?: string,
  _difficulty?: string
): InterviewBankQuestion[] {
  const t = (track || '').trim().toLowerCase();
  const matches = INTERVIEW_QUESTION_BANK.filter(
    (q) => q.topic.toLowerCase().includes(t) || t.includes(q.topic.toLowerCase())
  );
  return matches.length > 0 ? matches : INTERVIEW_QUESTION_BANK;
}
