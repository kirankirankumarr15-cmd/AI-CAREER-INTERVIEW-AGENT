export const CORE_KNOWLEDGE_CATEGORIES = [
  'Programming Fundamentals',
  'C Programming',
  'C++',
  'Java',
  'Python',
  'JavaScript',
  'Data Structures',
  'Algorithms',
  'Arrays',
  'Strings',
  'Linked Lists',
  'Stacks',
  'Queues',
  'Trees',
  'Graphs',
  'Searching and Sorting',
  'Recursion',
  'Dynamic Programming',
  'OOP',
  'DBMS',
  'SQL',
  'Operating Systems',
  'Computer Networks',
  'Software Engineering',
  'Web Development',
  'HTML and CSS',
  'React',
  'Next.js',
  'Node.js',
  'REST APIs',
  'Full Stack Development',
  'Cloud Computing',
  'Cybersecurity',
  'Artificial Intelligence',
  'Machine Learning',
  'Generative AI',
  'RAG and LLMs',
  'System Design',
  'Aptitude',
  'Logical Reasoning',
  'Verbal Ability',
  'HR Interviews',
  'Behavioural Interviews',
  'Group Discussions',
  'Resume-Based Interviews',
  'Project-Based Interviews',
  'Company-Specific Preparation',
] as const;

export const ENGINEERING_BRANCH_CATEGORIES = [
  'ECE (Electronics & Communication)',
  'EEE (Electrical & Electronics)',
  'Mechanical Engineering',
  'Civil Engineering',
  'General',
] as const;

export const ALL_KNOWLEDGE_CATEGORIES = [
  ...CORE_KNOWLEDGE_CATEGORIES,
  ...ENGINEERING_BRANCH_CATEGORIES,
] as const;

const CATEGORY_KEYWORDS: Array<{ category: string; keywords: string[] }> = [
  { category: 'RAG and LLMs', keywords: ['rag', 'retrieval augmented', 'vector database', 'pgvector', 'embedding', 'llm', 'langchain'] },
  { category: 'Generative AI', keywords: ['generative ai', 'genai', 'gemini', 'gpt', 'diffusion', 'prompt engineering', 'transformer'] },
  { category: 'Machine Learning', keywords: ['machine learning', 'regression', 'classification', 'random forest', 'gradient descent', 'overfitting'] },
  { category: 'Artificial Intelligence', keywords: ['artificial intelligence', 'search algorithm', 'heuristic', 'neural network', 'nlp'] },
  { category: 'Next.js', keywords: ['next.js', 'nextjs', 'app router', 'server component', 'ssr', 'getserversideprops'] },
  { category: 'React', keywords: ['react', 'usestate', 'useeffect', 'jsx', 'virtual dom', 'hooks', 'redux'] },
  { category: 'Node.js', keywords: ['node.js', 'nodejs', 'event loop', 'express', 'npm', 'stream', 'libuv'] },
  { category: 'REST APIs', keywords: ['rest api', 'http method', 'status code', 'idempotent', 'openapi', 'swagger', 'endpoint'] },
  { category: 'HTML and CSS', keywords: ['html', 'css', 'flexbox', 'grid', 'semantic tag', 'specificity', 'dom'] },
  { category: 'Full Stack Development', keywords: ['full stack', 'full-stack', 'frontend and backend', 'authentication', 'jwt'] },
  { category: 'Web Development', keywords: ['web development', 'browser', 'cors', 'cookies', 'session', 'http'] },
  { category: 'SQL', keywords: ['sql', 'select ', 'join', 'group by', 'having', 'subquery', 'postgresql', 'mysql'] },
  { category: 'DBMS', keywords: ['dbms', 'normalization', 'acid', 'transaction', 'b-tree', 'indexing', 'deadlock', 'er diagram'] },
  { category: 'Operating Systems', keywords: ['operating system', 'process', 'thread', 'semaphore', 'mutex', 'paging', 'virtual memory', 'scheduling'] },
  { category: 'Computer Networks', keywords: ['tcp', 'udp', 'osi model', 'http', 'dns', 'ip address', 'subnet', 'tls', 'routing'] },
  { category: 'System Design', keywords: ['system design', 'load balancer', 'caching', 'sharding', 'microservices', 'kafka', 'scalability', 'cap theorem'] },
  { category: 'Cloud Computing', keywords: ['cloud', 'aws', 'azure', 'gcp', 'docker', 'kubernetes', 'serverless', 'iaas', 'paas'] },
  { category: 'Cybersecurity', keywords: ['cybersecurity', 'xss', 'sql injection', 'csrf', 'encryption', 'oauth', 'tls', 'owasp'] },
  { category: 'Dynamic Programming', keywords: ['dynamic programming', 'memoization', 'tabulation', 'knapsack', 'dp'] },
  { category: 'Graphs', keywords: ['graph', 'bfs', 'dfs', 'dijkstra', 'topological sort', 'spanning tree'] },
  { category: 'Trees', keywords: ['binary tree', 'bst', 'avl', 'trie', 'heap', 'inorder', 'preorder'] },
  { category: 'Linked Lists', keywords: ['linked list', 'doubly linked', 'cycle detection', 'floyd'] },
  { category: 'Stacks', keywords: ['stack', 'lifo', 'monotonic stack', 'postfix'] },
  { category: 'Queues', keywords: ['queue', 'fifo', 'priority queue', 'deque', 'circular queue'] },
  { category: 'Searching and Sorting', keywords: ['binary search', 'quicksort', 'mergesort', 'heapsort', 'sorting'] },
  { category: 'Recursion', keywords: ['recursion', 'base case', 'backtracking', 'tail recursion'] },
  { category: 'Arrays', keywords: ['array', 'two pointer', 'sliding window', 'prefix sum', 'subarray'] },
  { category: 'Strings', keywords: ['string', 'palindrome', 'anagram', 'kmp', 'substring'] },
  { category: 'Data Structures', keywords: ['data structure', 'hash map', 'hash table', 'complexity', 'big o'] },
  { category: 'Algorithms', keywords: ['algorithm', 'greedy', 'divide and conquer', 'time complexity', 'space complexity'] },
  { category: 'OOP', keywords: ['object-oriented', 'oop', 'encapsulation', 'polymorphism', 'inheritance', 'abstraction', 'solid'] },
  { category: 'Python', keywords: ['python', 'decorator', 'generator', 'gil', 'list comprehension', 'django', 'flask'] },
  { category: 'Java', keywords: ['java', 'jvm', 'spring boot', 'garbage collection', 'hashmap', 'multithreading'] },
  { category: 'C++', keywords: ['c++', 'stl', 'vector', 'smart pointer', 'raii', 'virtual function'] },
  { category: 'C Programming', keywords: ['c programming', 'malloc', 'calloc', 'pointer', 'struct', 'preprocessor'] },
  { category: 'JavaScript', keywords: ['javascript', 'closure', 'promise', 'async/await', 'hoisting', 'prototype', 'typescript'] },
  { category: 'Programming Fundamentals', keywords: ['programming', 'variable', 'loop', 'function', 'compiler', 'interpreter'] },
  { category: 'Software Engineering', keywords: ['sdlc', 'agile', 'scrum', 'unit test', 'ci/cd', 'git', 'design pattern'] },
  { category: 'Behavioural Interviews', keywords: ['star method', 'behavioural', 'behavioral', 'conflict', 'leadership', 'teamwork'] },
  { category: 'HR Interviews', keywords: ['hr interview', 'tell me about yourself', 'strengths and weaknesses', 'salary', 'why should we hire'] },
  { category: 'Group Discussions', keywords: ['group discussion', 'gd topic', 'moderator', 'consensus'] },
  { category: 'Aptitude', keywords: ['aptitude', 'percentage', 'probability', 'permutation', 'time and work', 'profit and loss'] },
  { category: 'Logical Reasoning', keywords: ['logical reasoning', 'syllogism', 'blood relation', 'seating arrangement', 'puzzle'] },
  { category: 'Verbal Ability', keywords: ['verbal ability', 'reading comprehension', 'synonym', 'antonym', 'grammar'] },
  { category: 'Resume-Based Interviews', keywords: ['resume', 'cv', 'internship', 'achievement'] },
  { category: 'Project-Based Interviews', keywords: ['project architecture', 'capstone', 'trade-off', 'deployment'] },
  { category: 'Company-Specific Preparation', keywords: ['infosys', 'tcs', 'wipro', 'accenture', 'cognizant', 'capgemini', 'ibm', 'microsoft', 'google', 'amazon', 'oracle', 'deloitte', 'hcltech', 'tech mahindra', 'ltimindtree'] },
  { category: 'ECE (Electronics & Communication)', keywords: ['verilog', 'vlsi', 'microcontroller', 'embedded', 'signal processing', 'modulation', 'cmos'] },
  { category: 'EEE (Electrical & Electronics)', keywords: ['transformer', 'induction motor', 'power electronics', 'kirchhoff', 'plc', 'inverter'] },
  { category: 'Mechanical Engineering', keywords: ['thermodynamics', 'cad', 'fea', 'fluid mechanics', 'manufacturing', 'heat transfer'] },
  { category: 'Civil Engineering', keywords: ['structural', 'concrete', 'autocad', 'surveying', 'geotechnical', 'beam'] },
];

export function categorizeContent(title: string, content: string, hintCategory?: string): string {
  if (hintCategory && ALL_KNOWLEDGE_CATEGORIES.includes(hintCategory as any)) {
    return hintCategory;
  }
  const haystack = `${title}\n${content.slice(0, 4000)}`.toLowerCase();
  let bestCategory = hintCategory || 'General';
  let bestScore = 0;

  for (const entry of CATEGORY_KEYWORDS) {
    let score = 0;
    for (const kw of entry.keywords) {
      if (haystack.includes(kw)) score += 1;
    }
    if (score > bestScore) {
      bestScore = score;
      bestCategory = entry.category;
    }
  }
  return bestCategory;
}
