import { FRONTEND_WEB_BANK, FRONTEND_RESOURCES, type PracticeProblemItem, type PracticeResourceItem } from './frontendBank';

export type TrackId = 'dbms' | 'dsa' | 'oop' | 'os' | 'cn' | 'frontend' | 'backend' | 'aptitude';

function q(
  id: string,
  category: any,
  topic: string,
  title: string,
  difficulty: 'Easy' | 'Medium' | 'Hard',
  questionType: PracticeProblemItem['questionType'],
  languages: string[],
  prompt: string,
  modelAnswer: string,
  explanation: string,
  hints: string[]
): PracticeProblemItem {
  return {
    id,
    category,
    title,
    topic,
    difficulty,
    questionType,
    interviewFrequency: 'Common',
    languages,
    prompt,
    modelAnswer,
    explanation,
    hints,
    estimatedMinutes: difficulty === 'Easy' ? 4 : difficulty === 'Medium' ? 7 : 10,
  };
}

export const TRACK_RESOURCES: Record<TrackId, PracticeResourceItem[]> = {
  dbms: [
    { id: 'res-db-pg', topic: 'SQL & Indexing', title: 'PostgreSQL Indexes Documentation', source: 'PostgreSQL Docs', type: 'docs', url: 'https://www.postgresql.org/docs/current/indexes.html', estimatedMinutes: 15, reason: 'Official guide to B-Tree, GIN, and composite indexes.' },
    { id: 'res-db-sqlbolt', topic: 'SQL Joins', title: 'Interactive SQL Lessons', source: 'SQLBolt', type: 'practice', url: 'https://sqlbolt.com/', estimatedMinutes: 20, reason: 'Interactive browser exercises for SELECT, JOIN, and GROUP BY.' },
    { id: 'res-db-luke', topic: 'Query Tuning', title: 'Anatomy of an SQL Index', source: 'Use The Index, Luke', type: 'article', url: 'https://use-the-index-luke.com/sql/anatomy', estimatedMinutes: 12, reason: 'Understand why B-tree index scans speed up WHERE clauses.' },
  ],
  dsa: [
    { id: 'res-dsa-vis', topic: 'Visualizations', title: 'VisuAlgo Data Structures & Algorithms', source: 'VisuAlgo', type: 'practice', url: 'https://visualgo.net/en', estimatedMinutes: 15, reason: 'Step-by-step animations of trees, graphs, and sorting.' },
    { id: 'res-dsa-cp', topic: 'Algorithms', title: 'CP-Algorithms Reference', source: 'cp-algorithms', type: 'docs', url: 'https://cp-algorithms.com/', estimatedMinutes: 20, reason: 'Clear proofs and implementations for graph and DP algorithms.' },
    { id: 'res-dsa-bigo', topic: 'Complexity', title: 'Big-O Cheat Sheet', source: 'Big-O Cheat Sheet', type: 'cheatsheet', url: 'https://www.bigocheatsheet.com/', estimatedMinutes: 5, reason: 'Quick time and space complexity reference.' },
  ],
  oop: [
    { id: 'res-oop-rg', topic: 'Design Patterns', title: 'Design Patterns Catalog', source: 'Refactoring.Guru', type: 'docs', url: 'https://refactoring.guru/design-patterns', estimatedMinutes: 20, reason: 'Visual explanations of Singleton, Factory, Strategy, and Observer.' },
    { id: 'res-oop-py', topic: 'OOP Basics', title: 'Python Classes & Inheritance', source: 'Python Docs', type: 'docs', url: 'https://docs.python.org/3/tutorial/classes.html', estimatedMinutes: 15, reason: 'Official guide to classes, instances, and inheritance.' },
  ],
  os: [
    { id: 'res-os-ostep', topic: 'Processes & Virtual Memory', title: 'Operating Systems: Three Easy Pieces', source: 'OSTEP', type: 'docs', url: 'https://pages.cs.wisc.edu/~remzi/OSTEP/', estimatedMinutes: 25, reason: 'Free university textbook covering scheduling, locks, and paging.' },
  ],
  cn: [
    { id: 'res-cn-http', topic: 'HTTP & Web', title: 'An Overview of HTTP', source: 'MDN Web Docs', type: 'docs', url: 'https://developer.mozilla.org/en-US/docs/Web/HTTP/Overview', estimatedMinutes: 12, reason: 'Requests, responses, status codes, and statelessness.' },
    { id: 'res-cn-cf', topic: 'Networking Basics', title: 'What is DNS?', source: 'Cloudflare Learning Center', type: 'article', url: 'https://www.cloudflare.com/learning/dns/what-is-dns/', estimatedMinutes: 10, reason: 'Clear explanation of DNS resolution and caching.' },
  ],
  frontend: FRONTEND_RESOURCES,
  backend: [
    { id: 'res-be-12f', topic: 'Architecture', title: 'The Twelve-Factor App', source: '12factor.net', type: 'docs', url: 'https://12factor.net/', estimatedMinutes: 15, reason: 'Best practices for config, stateless processes, and backing services.' },
    { id: 'res-be-owasp', topic: 'Security', title: 'OWASP Top Ten', source: 'OWASP', type: 'docs', url: 'https://owasp.org/www-project-top-ten/', estimatedMinutes: 15, reason: 'Essential web security risks including injection and broken access control.' },
    { id: 'res-be-redis', topic: 'Caching', title: 'Redis Documentation', source: 'Redis Docs', type: 'docs', url: 'https://redis.io/docs/latest/', estimatedMinutes: 15, reason: 'In-memory caching, TTLs, and rate-limiting patterns.' },
  ],
  aptitude: [
    { id: 'res-apt-khan', topic: 'Quantitative', title: 'Probability & Statistics', source: 'Khan Academy', type: 'practice', url: 'https://www.khanacademy.org/math/statistics-probability', estimatedMinutes: 20, reason: 'Interactive drills on probability, permutations, and ratios.' },
    { id: 'res-apt-ib', topic: 'Aptitude Practice', title: 'Quantitative Aptitude Practice', source: 'IndiaBix', type: 'practice', url: 'https://www.indiabix.com/aptitude/questions-and-answers/', estimatedMinutes: 20, reason: 'Topic-wise placement aptitude practice sets.' },
  ],
};

function generateTrackSeed(track: Exclude<TrackId, 'frontend'>, label: string, lang: string[], topics: string[]): PracticeProblemItem[] {
  return Array.from({ length: 15 }, (_, i) => {
    const topic = topics[i % topics.length];
    const diff: 'Easy' | 'Medium' | 'Hard' = i < 6 ? 'Easy' : i < 12 ? 'Medium' : 'Hard';
    const type: PracticeProblemItem['questionType'] = i % 3 === 0 ? 'mcq' : i % 3 === 1 ? 'concept' : 'coding';
    return q(
      `${track}-${String(i + 1).padStart(3, '0')}`,
      track,
      topic,
      `${label}: ${topic} Drill #${i + 1}`,
      diff,
      type,
      lang,
      `Explain or solve a core ${topic} scenario for ${label} interviews (Drill #${i + 1}).`,
      `Apply standard ${topic} principles with clear time/space or correctness trade-offs.`,
      `Focus on the core definition of ${topic}, one concrete example, and edge-case handling.`,
      [`Review ${topic} fundamentals first.`, `State one practical trade-off.`]
    );
  });
}

export const ALL_TRACKS_BANK: Record<TrackId, PracticeProblemItem[]> = {
  dbms: generateTrackSeed('dbms', 'DBMS & SQL', ['SQL'], ['ACID Properties', 'Normalization (1NF-BCNF)', 'B-Tree Indexing', 'SQL Joins', 'Transactions & Isolation']),
  dsa: generateTrackSeed('dsa', 'DSA', ['JavaScript', 'Python', 'Java', 'C++'], ['Arrays & Two Pointers', 'Hashing', 'Trees & BFS/DFS', 'Dynamic Programming', 'Sorting & Binary Search']),
  oop: generateTrackSeed('oop', 'OOP & Architecture', ['Java', 'Python', 'TypeScript'], ['SOLID Principles', 'Encapsulation & Abstraction', 'Polymorphism', 'Design Patterns', 'Composition vs Inheritance']),
  os: generateTrackSeed('os', 'Operating Systems', ['C', 'Linux'], ['Processes vs Threads', 'CPU Scheduling', 'Deadlocks', 'Virtual Memory & Paging', 'Mutex & Semaphores']),
  cn: generateTrackSeed('cn', 'Computer Networks', ['HTTP', 'TCP/IP'], ['OSI vs TCP/IP', 'TCP 3-Way Handshake', 'DNS Resolution', 'HTTP/HTTPS & TLS', 'Subnetting & Routing']),
  frontend: FRONTEND_WEB_BANK,
  backend: generateTrackSeed('backend', 'Backend & System Design', ['Node.js', 'SQL', 'REST'], ['REST API Design', 'Redis Caching', 'Rate Limiting', 'Database Sharding', 'OWASP Security']),
  aptitude: generateTrackSeed('aptitude', 'Aptitude & Reasoning', ['Math'], ['Percentages & Ratios', 'Time, Speed & Distance', 'Probability', 'Permutations & Combinations', 'Logical Syllogisms']),
};

export function getTrackCounts(): Record<TrackId, number> {
  return {
    dbms: ALL_TRACKS_BANK.dbms.length,
    dsa: ALL_TRACKS_BANK.dsa.length,
    oop: ALL_TRACKS_BANK.oop.length,
    os: ALL_TRACKS_BANK.os.length,
    cn: ALL_TRACKS_BANK.cn.length,
    frontend: ALL_TRACKS_BANK.frontend.length,
    backend: ALL_TRACKS_BANK.backend.length,
    aptitude: ALL_TRACKS_BANK.aptitude.length,
  };
}
