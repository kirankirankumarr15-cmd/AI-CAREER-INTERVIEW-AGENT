export interface CoreCsQuestion {
  id: string;
  moduleId: 'dsa' | 'dbms' | 'os' | 'cn';
  subtopic: string;
  difficulty: 'Easy' | 'Medium' | 'Hard';
  type: 'mcq' | 'short' | 'coding';
  prompt: string;
  options?: Array<{ label: 'A' | 'B' | 'C' | 'D'; text: string }>;
  correctOption?: 'A' | 'B' | 'C' | 'D';
  expectedKeywords?: string[];
  workedSolution: string;
  starterCode?: { c: string; cpp: string; java: string; python: string };
  visibleTestCases?: Array<{ input: string; expectedOutput: string }>;
  hiddenTestCases?: Array<{ input: string; expectedOutput: string }>;
}

export interface CoreCsModuleMeta {
  id: 'dsa' | 'dbms' | 'os' | 'cn';
  title: string;
  description: string;
  subtopics: string[];
  cheatSheet: Array<{ heading: string; bullets: string[] }>;
  flashcards: Array<{ front: string; back: string }>;
}

export const CORE_CS_MODULES: CoreCsModuleMeta[] = [
  {
    id: 'dsa',
    title: 'Data Structures & Algorithms',
    description: 'Arrays, Strings, Linked Lists, Stacks/Queues, Trees, Graphs, Sorting/Searching, Hashing, DP Basics & Complexity.',
    subtopics: ['Arrays', 'Strings', 'Linked Lists', 'Stacks & Queues', 'Trees', 'Graphs', 'Sorting & Searching', 'Hashing', 'DP Basics', 'Complexity'],
    cheatSheet: [
      { heading: 'Time Complexities at a Glance', bullets: ['HashMap get/put: O(1) avg, O(n) worst', 'Balanced BST / Heap push/pop: O(log n)', 'Merge Sort: O(n log n) guaranteed, O(n) space', 'Quick Sort: O(n log n) avg, O(n^2) worst, O(log n) stack'] },
      { heading: 'Pattern Triggers', bullets: ['Sorted input / monotonic answer -> Binary Search', 'Contiguous subarray constraint -> Sliding Window / Prefix Sum', 'Dependency order -> Kahn\'s Topological BFS'] },
    ],
    flashcards: [
      { front: 'When does Sliding Window fail on subarrays summing to K?', back: 'When negative integers exist in the array — use Prefix Sum + HashMap instead.' },
      { front: 'Space complexity of iterative BFS vs DFS on balanced trees?', back: 'BFS O(W) = O(N/2) leaf level; DFS O(H) = O(log N) recursion stack.' },
      { front: 'Why heapify runs in O(N) instead of O(N log N)?', back: 'Most nodes sit near bottom leaves doing O(1) sift-down work.' },
    ],
  },
  {
    id: 'dbms',
    title: 'Database Management Systems',
    description: 'ER Model, Normalization, SQL Queries, Joins, Transactions & ACID, Indexing, Concurrency Control.',
    subtopics: ['ER Model', 'Normalization', 'SQL Queries', 'Joins', 'Transactions & ACID', 'Indexing', 'Concurrency'],
    cheatSheet: [
      { heading: 'Normalization Quick Rules', bullets: ['1NF: atomic values', '2NF: no partial dependency on part of composite key', '3NF: no transitive dependency on non-prime attributes', 'BCNF: every non-trivial LHS determinant is a superkey'] },
      { heading: 'SQL Pipeline Order', bullets: ['FROM/JOIN -> WHERE -> GROUP BY -> HAVING -> SELECT -> DISTINCT -> ORDER BY -> LIMIT'] },
    ],
    flashcards: [
      { front: 'Why can `NOT IN (subquery)` silently return 0 rows?', back: 'If subquery returns even ONE `NULL`, equality checks yield UNKNOWN for every row. Prefer `NOT EXISTS`.' },
      { front: 'What does MVCC stand for and avoid?', back: 'Multi-Version Concurrency Control — readers never block writers and writers never block readers.' },
      { front: 'Order of columns in a composite B-Tree index?', back: 'Equality columns first (`=`), then sort/range columns (`ORDER BY`, `BETWEEN`, `>`).' },
    ],
  },
  {
    id: 'os',
    title: 'Operating Systems',
    description: 'Processes & Threads, Scheduling, Synchronization, Deadlocks, Memory Management, Paging, File Systems.',
    subtopics: ['Processes & Threads', 'Scheduling', 'Synchronization', 'Deadlocks', 'Memory Management', 'Paging', 'File Systems'],
    cheatSheet: [
      { heading: 'Coffman 4 Conditions for Deadlock', bullets: ['Mutual Exclusion + Hold & Wait + No Preemption + Circular Wait (break Circular Wait via global lock ordering).'] },
      { heading: 'Virtual Memory Formula', bullets: ['Effective Access Time = hitRatio * (TLB + RAM) + (1 - hitRatio) * (TLB + walk * RAM + RAM).'] },
    ],
    flashcards: [
      { front: 'Zombie vs Orphan process?', back: 'Zombie finished execution awaiting parent `wait()`; Orphan keeps running after parent died and is adopted by PID 1.' },
      { front: 'Why wrap Condition Variable wait in `while (!cond)`?', back: 'Protects against spurious wakeups and stolen conditions between notify and mutex re-acquire.' },
      { front: 'Which page replacement ignores Belady\'s Anomaly?', back: 'Stack algorithms like LRU and Optimal satisfy inclusion and never exhibit Belady\'s Anomaly.' },
    ],
  },
  {
    id: 'cn',
    title: 'Computer Networks',
    description: 'OSI/TCP-IP, IP & Subnetting, TCP vs UDP, DNS, HTTP & HTTPS, Routing, Security Basics.',
    subtopics: ['OSI/TCP-IP', 'IP & Subnetting', 'TCP vs UDP', 'DNS', 'HTTP & HTTPS', 'Routing', 'Security Basics'],
    cheatSheet: [
      { heading: 'Subnetting Powers', bullets: ['Usable hosts = 2^(32 - prefix) - 2', '/24 = 254, /25 = 126, /26 = 62, /27 = 30, /28 = 14, /30 = 2'] },
      { heading: 'Port & Layer Map', bullets: ['L2: Switch/ARP/MAC | L3: Router/IP/ICMP | L4: TCP/UDP | DNS=53, HTTP=80, HTTPS=443'] },
    ],
    flashcards: [
      { front: 'What stays unchanged across router hops vs changes at every hop?', back: 'L3 Src/Dst IP stays end-to-end (absent NAT); L2 Src/Dst MAC rewrites at every hop.' },
      { front: 'Flow Control vs Congestion Control?', back: 'Flow control protects receiver buffer (`rwnd`); Congestion control protects network links (`cwnd`).' },
      { front: 'What prevents XSS cookies theft vs CSRF?', back: '`HttpOnly` blocks JS cookie theft (XSS); `SameSite=Lax` + CSRF tokens block cross-origin requests (CSRF).' },
    ],
  },
];

const RAW_QUESTIONS: Array<[CoreCsQuestion['moduleId'], string, CoreCsQuestion['difficulty'], CoreCsQuestion['type'], string, [string, string, string, string] | null, 'A' | 'B' | 'C' | 'D' | null, string[], string]> = [
  // DSA (12 items: 8 MCQ + 2 Short + 2 Coding)
  ['dsa', 'Arrays', 'Easy', 'mcq', 'Using Kadane\'s algorithm, what is the maximum contiguous subarray sum for `[-2, 1, -3, 4, -1, 2, 1, -5, 4]`?', ['5', '6', '7', '4'], 'B', [], 'Subarray `[4, -1, 2, 1]` sums to `6`.'],
  ['dsa', 'Strings', 'Easy', 'mcq', 'What is the time complexity of checking if two strings of length N are anagrams using a fixed 26-letter frequency array?', ['O(N log N)', 'O(N)', 'O(N^2)', 'O(26 * N)'], 'B', [], 'Single frequency tally pass runs in O(N) time and O(1) alphabet space.'],
  ['dsa', 'Linked Lists', 'Medium', 'mcq', 'Floyd\'s Tortoise and Hare cycle detector uses two pointers moving at speeds 1x and 2x. What is its extra space complexity?', ['O(N)', 'O(log N)', 'O(1)', 'O(N^2)'], 'C', [], 'Only two pointer references are stored regardless of list size -> O(1) space.'],
  ['dsa', 'Stacks & Queues', 'Easy', 'mcq', 'How many stacks are needed at minimum to implement an amortized O(1) FIFO queue?', ['1 stack', '2 stacks', '3 stacks', '4 stacks'], 'B', [], 'An input stack + output stack yields amortized O(1) push and pop.'],
  ['dsa', 'Trees', 'Medium', 'mcq', 'Which traversal of a Binary Search Tree yields node values in non-decreasing sorted order?', ['Preorder', 'Inorder', 'Postorder', 'Level Order'], 'B', [], 'Left -> Root -> Right visits BST keys strictly sorted.'],
  ['dsa', 'Graphs', 'Medium', 'mcq', 'When detecting negative-weight shortest paths and negative cycles, which algorithm should replace Dijkstra?', ['Prim\'s', 'Bellman-Ford', 'Kahn\'s BFS', 'Kruskal\'s'], 'B', [], 'Bellman-Ford relaxes all E edges V-1 times cleanly handling negative weights.'],
  ['dsa', 'Sorting & Searching', 'Medium', 'mcq', 'Why is Merge Sort often preferred over Quick Sort when sorting a singly linked list?', ['Random indexing O(1)', 'O(1) pointer merge without contiguous random access', 'Zero comparisons', 'Lower stack depth always'], 'B', [], 'Linked lists lack O(1) random indexing; Merge Sort splits sequentially and merges cleanly by pointer relinking.'],
  ['dsa', 'Hashing', 'Medium', 'mcq', 'What is the primary cause of O(N) worst-case lookup degradation in a hash table?', ['Bad prime modulo / poor hash distribution causing collisions on one bucket', 'Small values', 'Dynamic array doubling', 'Recursive stack'], 'A', [], 'Colliding keys into one chain degrade single lookups to O(N).'],
  ['dsa', 'DP Basics', 'Medium', 'short', 'In 2–3 sentences, distinguish Memoization (top-down) from Tabulation (bottom-up) in Dynamic Programming.', null, null, ['recursion', 'cache', 'iterative', 'table'], 'Memoization starts from the main target recursively caching subresults on demand; Tabulation iteratively builds the DP table from base cases upward avoiding recursion stack limits.'],
  ['dsa', 'Complexity', 'Easy', 'short', 'Briefly explain why resolving `T(n) = 2T(n/2) + O(n)` yields `O(n log n)` via Master Theorem or recursion tree.', null, null, ['log n', 'levels', 'linear'], 'Each of the `log2(n)` recursion levels performs `O(n)` total merge work across subproblems, multiplying to `O(n log n)`.'],
  ['dsa', 'Arrays', 'Medium', 'coding', 'Return `[i, j]` indices of two distinct elements in `nums[]` summing cleanly to `target` in `O(n)` time.', null, null, [], 'Store seen `{val -> index}` in a HashMap; check `target - num` before inserting current index.'],
  ['dsa', 'DP Basics', 'Easy', 'coding', 'Climbing Stairs: Given `n` steps where each move climbs 1 or 2 steps, compute distinct ways cleanly in `O(1)` space.', null, null, [], 'Track previous two Fibonacci counts `a, b = 1, 1` iterating `n - 1` steps cleanly.'],

  // DBMS (10 items: 8 MCQ + 2 Short + 1 SQL)
  ['dbms', 'ER Model', 'Easy', 'mcq', 'Which ER concept describes an entity lacking a full standalone primary key without its parent owner entity?', ['Strong Entity', 'Associative Entity', 'Weak Entity', 'Abstract Entity'], 'C', [], 'A Weak Entity relies on an identifying parent FK + partial discriminator key.'],
  ['dbms', 'Normalization', 'Medium', 'mcq', 'Eliminating partial dependencies on a composite primary key brings a relation to which normal form?', ['1NF', '2NF', '3NF', 'BCNF'], 'B', [], '2NF removes non-prime dependencies on proper subsets of any candidate key.'],
  ['dbms', 'SQL Queries', 'Medium', 'mcq', 'Which window clause evaluates ranks cleanly WITHOUT skipping numbers after ties (`1, 1, 2`)?', ['ROW_NUMBER()', 'RANK()', 'DENSE_RANK()', 'NTILE()'], 'C', [], '`DENSE_RANK()` produces contiguous rank tiers even across ties.'],
  ['dbms', 'Joins', 'Easy', 'mcq', 'A `LEFT OUTER JOIN` returns all rows from the left table paired with matching right rows, filling unmatched right columns with:', ['Empty string', '0', 'NULL', 'Row omitted'], 'C', [], 'SQL pads unmatched outer join attributes with NULL.'],
  ['dbms', 'Transactions & ACID', 'Medium', 'mcq', 'Which ACID guarantee ensures concurrent transactions leave the database equivalent to some serial execution?', ['Atomicity', 'Consistency', 'Isolation', 'Durability'], 'C', [], 'Isolation prevents concurrent transactions from corrupting intermediate state.'],
  ['dbms', 'Indexing', 'Hard', 'mcq', 'Given composite B+ Tree index `(user_id, status, created_at)`, which filter utilizes the index most effectively?', ['WHERE status = \'OPEN\'', 'WHERE created_at > \'2026-01-01\'', 'WHERE user_id = 12 AND status = \'OPEN\'', 'WHERE LOWER(user_id) = \'12\''], 'C', [], 'Leading leftmost prefix columns `user_id` + `status` seek directly via index tree.'],
  ['dbms', 'Concurrency', 'Medium', 'mcq', 'Under Optimistic Concurrency Control, how does an update detect concurrent conflicting writes without holding row locks?', ['Table lock', 'Check and increment row `version` column in `WHERE` clause', 'Truncate log', 'Disable autocommit'], 'B', [], 'Compare-and-swap via `WHERE id = ? AND version = ?` detects concurrent modifications safely.'],
  ['dbms', 'Transactions & ACID', 'Hard', 'mcq', 'Why do PostgreSQL/InnoDB write changes to the Write-Ahead Log (WAL) BEFORE flushing dirty data pages?', ['WAL consumes less CPU', 'Sequential WAL fsync guarantees durability cleanly on crash without random page writes', 'WAL replaces indexes', 'Disables transactions'], 'B', [], 'WAL ensures committed transactions survive crashes via sequential redo replay.'],
  ['dbms', 'SQL Queries', 'Medium', 'short', 'In 2–3 sentences, explain why `NOT IN (SELECT ...)` returns 0 rows if the inner query emits even a single `NULL` value.', null, null, ['unknown', 'null', 'not exists'], 'SQL uses three-valued logic (`x != NULL` yields `UNKNOWN`), causing `AND`-chained `NOT IN` checks to become `UNKNOWN`; `NOT EXISTS` handles NULLs safely via boolean correlation.'],
  ['dbms', 'SQL Queries', 'Medium', 'coding', 'Write a SQL query listing departments with > 3 employees earning >= 50000 (`employees(id, dept_id, salary)`).', null, null, [], 'Filter `WHERE salary >= 50000`, `GROUP BY dept_id`, then `HAVING COUNT(*) > 3`.'],

  // OS (10 items: 8 MCQ + 2 Short + 1 Coding simulation)
  ['os', 'Processes & Threads', 'Easy', 'mcq', 'Which resource is private to EACH thread inside a multi-threaded process rather than shared?', ['Global variables', 'Heap memory', 'Call Stack & CPU Registers', 'Open file descriptors'], 'C', [], 'Each thread maintains its own execution stack and register state (`PC`, `SP`).'],
  ['os', 'Scheduling', 'Medium', 'mcq', 'Which scheduling anomaly describes short CPU tasks stuck queueing behind one long CPU-heavy process in FCFS?', ['Belady\'s Anomaly', 'Convoy Effect', 'Priority Inversion', 'Thrashing'], 'B', [], 'Short I/O processes wait behind one CPU monopolizer in FCFS.'],
  ['os', 'Synchronization', 'Medium', 'mcq', 'Why must a thread re-test `while (!ready)` after returning from a Condition Variable `wait()`?', ['Compiler bug', 'Spurious wakeups or another thread consuming the condition before re-lock', 'Mutex skips lock', 'CPU skips instruction'], 'B', [], 'Signal/broadcast wakes waiters without guaranteeing condition stays true upon mutex acquisition.'],
  ['os', 'Deadlocks', 'Medium', 'mcq', 'Acquiring shared locks strictly in ascending numeric order breaks which Coffman condition?', ['Mutual Exclusion', 'Hold and Wait', 'No Preemption', 'Circular Wait'], 'D', [], 'Total order turns wait dependencies into an acyclic DAG.'],
  ['os', 'Memory Management', 'Medium', 'mcq', 'What hardware cache stores recent virtual-to-physical frame translations so memory accesses avoid full page-table walks?', ['ALU', 'TLB (Translation Lookaside Buffer)', 'DMA Controller', 'MMU Swap'], 'B', [], 'TLB caches recent page table entries cleanly.'],
  ['os', 'Paging', 'Medium', 'mcq', 'Which page replacement policy CAN suffer MORE page faults when physical RAM frames increase (Belady\'s Anomaly)?', ['Optimal', 'LRU', 'FIFO', 'MRU Stack'], 'C', [], 'FIFO violates the stack inclusion property and can exhibit Belady\'s Anomaly.'],
  ['os', 'File Systems', 'Easy', 'mcq', 'In Unix file systems, which structure stores permissions, timestamps, size, and disk block pointers (excluding filename)?', ['Directory Entry', 'Inode', 'Superblock', 'Swap Header'], 'B', [], 'Filenames map to inode numbers inside directory entries; inodes hold file metadata & blocks.'],
  ['os', 'Processes & Threads', 'Hard', 'mcq', 'How does Copy-on-Write (`fork()`) allow child process creation in milliseconds on multi-GB server heaps?', ['Disables virtual memory', 'Shares parent physical frames read-only until either process writes a page', 'Copies whole heap async', 'Skips page tables'], 'B', [], 'CoW clones only mutated 4KB pages lazily upon write protection faults.'],
  ['os', 'Memory Management', 'Medium', 'short', 'Briefly define **Thrashing** and name one kernel mitigation strategy.', null, null, ['working set', 'page fault', 'swap'], 'Thrashing happens when total active working sets exceed RAM, causing continuous paging I/O and near-zero useful CPU work; mitigate by Working-Set admission control or suspending processes.'],
  ['os', 'Concurrency', 'Hard', 'coding', 'Design a thread-safe bounded blocking counter / semaphore `acquire()` / `release()` guard in your chosen language.', null, null, [], 'Guard counter under mutex + `while (permits == 0) wait()` condition variable loop, notifying waiters on `release()`.'],

  // CN (10 items: 8 MCQ + 2 Short + 1 Coding)
  ['cn', 'OSI/TCP-IP', 'Easy', 'mcq', 'Which OSI Layer formats packets with logical IP addresses and handles cross-subnet routing decisions?', ['Data Link (L2)', 'Network Layer (L3)', 'Transport (L4)', 'Session (L5)'], 'B', [], 'Network Layer (L3) routes IP datagrams between subnets.'],
  ['cn', 'IP & Subnetting', 'Medium', 'mcq', 'How many usable host IPv4 addresses exist in a `/27` CIDR subnet?', ['14', '30', '32', '62'], 'B', [], '32 - 27 = 5 host bits -> 2^5 - 2 = 30 usable addresses.'],
  ['cn', 'TCP vs UDP', 'Medium', 'mcq', 'TCP limits unacknowledged bytes in flight to `min(cwnd, rwnd)`. What does `rwnd` protect?', ['Core router queues', 'Receiver application buffer overflow (Flow Control)', 'DNS root servers', 'MAC switch tables'], 'B', [], '`rwnd` advertises available receiver buffer space cleanly (Flow Control).'],
  ['cn', 'DNS', 'Easy', 'mcq', 'Lowering a DNS record\'s `TTL` before shifting traffic to a new IP helps reduce:', ['TLS cipher strength', 'Stale recursive resolver cache duration during cutover', 'TCP port count', 'MTU fragmentation'], 'B', [], 'Shorter TTL bounds how long recursive DNS resolvers cache old IPs.'],
  ['cn', 'HTTP & HTTPS', 'Medium', 'mcq', 'What key advantage does HTTP/3 (QUIC over UDP) eliminate compared to HTTP/2 over a single TCP socket?', ['DNS lookups', 'TCP Head-of-Line (HoL) blocking across independent streams on packet loss', 'HTTP methods', 'TLS encryption'], 'B', [], 'In QUIC, packet loss stalls only the affected stream rather than blocking all multiplexed streams.'],
  ['cn', 'Routing', 'Hard', 'mcq', 'Which protocol handles inter-Autonomous-System policy routing across global Internet ISPs over TCP 179?', ['OSPF', 'ARP', 'BGP', 'RIP'], 'C', [], 'Border Gateway Protocol (BGP) manages inter-AS path-vector routing.'],
  ['cn', 'Security Basics', 'Medium', 'mcq', 'Which TLS property guarantees past captured traffic cannot be decrypted even if the server\'s private key later leaks?', ['HSTS', 'Perfect Forward Secrecy (ECDHE ephemeral keys)', 'Self-signed certs', 'Basic Auth'], 'B', [], 'Ephemeral session key exchange derives unique per-connection keys discarded after the session.'],
  ['cn', 'Security Basics', 'Medium', 'mcq', 'Which HTTP cookie attribute prevents client JavaScript (`document.cookie`) from reading session tokens during XSS?', ['Secure', 'HttpOnly', 'Domain', 'Max-Age'], 'B', [], '`HttpOnly` restricts cookies strictly to HTTP headers, hiding them from JS access.'],
  ['cn', 'Transport Layer', 'Medium', 'short', 'In 2–3 sentences, explain why active TCP closures linger in `TIME_WAIT` for `2 * MSL`.', null, null, ['ack', 'delayed', 'tuple'], '`TIME_WAIT` ensures delayed packets from the closed 4-tuple drain off the network safely and allows retransmitting the final `ACK` if the peer missed it and resent `FIN`.'],
  ['cn', 'IP & Subnetting', 'Medium', 'coding', 'Write a small utility function converting a CIDR prefix `p` (`1..30`) to usable host count `(2^(32-p)) - 2`.', null, null, [], 'Validate `1 <= p <= 30` and compute `(1 << (32 - p)) - 2` using 64-bit unsigned integer arithmetic safely.'],
];

export const CORE_CS_QUESTIONS: CoreCsQuestion[] = RAW_QUESTIONS.map((item, idx) => {
  const [moduleId, subtopic, difficulty, type, prompt, opts, correctOption, keywords, workedSolution] = item;
  const labels: Array<'A' | 'B' | 'C' | 'D'> = ['A', 'B', 'C', 'D'];
  return {
    id: `corecs-${moduleId}-${idx + 1}`,
    moduleId,
    subtopic,
    difficulty,
    type,
    prompt,
    options: opts ? opts.map((text, i) => ({ label: labels[i], text })) : undefined,
    correctOption: correctOption || undefined,
    expectedKeywords: keywords.length ? keywords : undefined,
    workedSolution,
    ...(type === 'coding'
      ? {
          visibleTestCases: [{ input: 'Sample case 1', expectedOutput: 'Valid expected result' }],
          hiddenTestCases: [{ input: 'Edge case 1', expectedOutput: 'Expected edge output' }],
          starterCode: {
            c: `// ${subtopic} solution\n#include <stdio.h>\nint solve() { return 0; }`,
            cpp: `// ${subtopic} solution\n#include <iostream>\nint solve() { return 0; }`,
            java: `// ${subtopic} solution\nclass Solution { public int solve() { return 0; } }`,
            python: `# ${subtopic} solution\ndef solve():\n    pass`,
          },
        }
      : {}),
  };
});

export function getCoreCsDiagnosticQuestions(): CoreCsQuestion[] {
  // 20-question balanced diagnostic: 5 per module
  const dsa = CORE_CS_QUESTIONS.filter((q) => q.moduleId === 'dsa').slice(0, 5);
  const dbms = CORE_CS_QUESTIONS.filter((q) => q.moduleId === 'dbms').slice(0, 5);
  const os = CORE_CS_QUESTIONS.filter((q) => q.moduleId === 'os').slice(0, 5);
  const cn = CORE_CS_QUESTIONS.filter((q) => q.moduleId === 'cn').slice(0, 5);
  return [...dsa, ...dbms, ...os, ...cn];
}

export function getCoreCsModuleQuestions(moduleId: 'dsa' | 'dbms' | 'os' | 'cn'): CoreCsQuestion[] {
  return CORE_CS_QUESTIONS.filter((q) => q.moduleId === moduleId);
}
