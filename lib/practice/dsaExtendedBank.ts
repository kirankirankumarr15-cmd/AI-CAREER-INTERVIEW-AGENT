import type { Question } from './questions.ts';

type DsaSeed = [
  number,
  string,
  'Easy' | 'Medium' | 'Hard',
  string,
  string,
  string,
  string,
  string,
  string
];

function buildDsaQuestion([
  num,
  subtopic,
  difficulty,
  title,
  description,
  hint,
  approach,
  solution,
  complexity,
]: DsaSeed): Question {
  return {
    id: `dsa-cur-${num}`,
    number: num,
    title,
    slug: `dsa-cur-${num}`,
    type: 'coding',
    category: 'dsa',
    topic: subtopic,
    subtopic,
    difficulty,
    description,
    examples: [{ output: solution, explanation: approach }],
    hints: [{ level: 1, text: hint }],
    approach,
    solution,
    explanation: approach,
    expectedComplexity: complexity,
    testCases: [],
    companies: [],
    frequencyLevel: 'high',
    frequencyNote: 'Commonly asked in technical rounds',
    roleRelevance: ['SDE', 'Backend'],
    points: 10,
    keyPoints: [approach, complexity],
    followUps: [`How would you optimize ${title} for streaming or large inputs?`],
    codeSamples: {
      java: `// ${title} (${subtopic})\nclass Solution {\n  public static void main(String[] args) {\n    // ${approach}\n  }\n}`,
      python: `# ${title} (${subtopic})\ndef solve():\n    # ${approach}\n    pass`,
      cpp: `// ${title} (${subtopic})\nint main() {\n  // ${approach}\n  return 0;\n}`,
    },
    tags: [subtopic.toLowerCase().replace(/[^a-z0-9]+/g, '-'), difficulty.toLowerCase()],
  };
}

const SEEDS: DsaSeed[] = [
  // Arrays (31-40)
  [31, 'Arrays', 'Easy', 'Two Sum', 'Find two indices in an integer array whose values sum to target.', 'Use a hash map from value to index.', 'Single-pass hash map lookup for complement.', 'Return [map.get(target - x), i].', 'Time: O(n), Space: O(n)'],
  [32, 'Arrays', 'Easy', 'Best Time to Buy and Sell Stock', 'Maximize profit from one buy and one sell.', 'Track the minimum price seen so far.', 'Update minPrice and maxProfit in one scan.', 'maxProfit = max(maxProfit, price - minPrice).', 'Time: O(n), Space: O(1)'],
  [33, 'Arrays', 'Easy', 'Contains Duplicate', 'Return true if any value appears at least twice.', 'Use a HashSet.', 'Insert elements and return true on collision.', 'seen.has(x) -> true.', 'Time: O(n), Space: O(n)'],
  [34, 'Arrays', 'Medium', 'Product of Array Except Self', 'Return an array where output[i] is the product of all elements except nums[i] without division.', 'Compute prefix and suffix products.', 'Two passes: left-to-right prefix, right-to-left suffix.', 'Multiply prefix[i] * suffix[i].', 'Time: O(n), Space: O(1) extra'],
  [35, 'Arrays', 'Medium', 'Maximum Subarray (Kadane)', 'Find the contiguous subarray with the largest sum.', 'Reset current sum when it drops below 0.', 'Kadane algorithm: cur = max(x, cur + x).', 'Track global max across all indices.', 'Time: O(n), Space: O(1)'],
  [36, 'Arrays', 'Medium', 'Maximum Product Subarray', 'Find the contiguous subarray with the largest product.', 'Track both max and min products due to negatives.', 'Swap curMax and curMin when encountering a negative number.', 'Return global max product.', 'Time: O(n), Space: O(1)'],
  [37, 'Arrays', 'Medium', 'Merge Intervals', 'Merge all overlapping intervals.', 'Sort intervals by start time.', 'Compare current start with last merged end.', 'Extend end or push new interval.', 'Time: O(n log n), Space: O(n)'],
  [38, 'Arrays', 'Medium', '3Sum', 'Find all unique triplets that sum to zero.', 'Sort and use two pointers.', 'Fix i, then run left/right pointers skipping duplicates.', 'Collect triplets where sum == 0.', 'Time: O(n^2), Space: O(1) extra'],
  [39, 'Arrays', 'Medium', 'Container With Most Water', 'Find two lines that together with the x-axis form a container with the most water.', 'Start pointers at both ends.', 'Move the pointer with the smaller height inward.', 'Track max area = min(h[l], h[r]) * (r - l).', 'Time: O(n), Space: O(1)'],
  [40, 'Arrays', 'Medium', 'Rotate Array by K Steps', 'Rotate an array to the right by k steps in-place.', 'Reverse three segments.', 'Reverse whole array, then first k, then remaining n-k.', 'In-place triple reversal.', 'Time: O(n), Space: O(1)'],

  // Strings (41-49)
  [41, 'Strings', 'Easy', 'Valid Anagram', 'Determine if two strings are anagrams of each other.', 'Count character frequencies.', 'Use a 26-length frequency array.', 'All counts must return to zero.', 'Time: O(n), Space: O(1)'],
  [42, 'Strings', 'Easy', 'Valid Palindrome', 'Check if a string is a palindrome considering only alphanumeric characters.', 'Use two pointers from both ends.', 'Skip non-alphanumeric chars and compare lowercased.', 'Return false on mismatch.', 'Time: O(n), Space: O(1)'],
  [43, 'Strings', 'Medium', 'Group Anagrams', 'Group strings that are anagrams together.', 'Use sorted string or char-count key.', 'Map canonical key to list of strings.', 'Return map values.', 'Time: O(n * k log k), Space: O(nk)'],
  [44, 'Strings', 'Medium', 'Longest Palindromic Substring', 'Find the longest palindromic substring in s.', 'Expand around each center.', 'Check both odd and even length centers.', 'Track longest [start, end].', 'Time: O(n^2), Space: O(1)'],
  [45, 'Strings', 'Medium', 'Palindromic Substrings Count', 'Count how many substrings in s are palindromes.', 'Expand around every center.', 'Increment count for each valid expansion.', 'Sum odd and even center expansions.', 'Time: O(n^2), Space: O(1)'],
  [46, 'Strings', 'Medium', 'Longest Repeating Character Replacement', 'Find longest substring with same letter after at most k replacements.', 'Use sliding window with maxFreq.', 'Shrink window when (len - maxFreq) > k.', 'Track max window length.', 'Time: O(n), Space: O(1)'],
  [47, 'Strings', 'Hard', 'Minimum Window Substring', 'Find the smallest substring of s containing all characters of t.', 'Use two pointers with required character counts.', 'Expand right until valid, then shrink left.', 'Record minimum valid window.', 'Time: O(n), Space: O(1)'],
  [48, 'Strings', 'Medium', 'Encode and Decode Strings', 'Design an algorithm to encode a list of strings to a single string and decode it back.', 'Prefix each string with its length and a delimiter.', 'Format as `<len>#<str>` so any character is safe.', 'Parse length before `#` on decode.', 'Time: O(n), Space: O(n)'],
  [49, 'Strings', 'Medium', 'String to Integer (atoi)', 'Implement 32-bit signed integer parsing with whitespace and overflow clamping.', 'Handle leading spaces, sign, digits, and bounds.', 'Clamp to [-2^31, 2^31 - 1] before multiplying by 10.', 'Return clamped integer.', 'Time: O(n), Space: O(1)'],

  // Linked Lists (50-57)
  [50, 'Linked Lists', 'Easy', 'Reverse Linked List', 'Reverse a singly linked list iteratively and recursively.', 'Maintain prev, curr, and next pointers.', 'Rewire curr.next = prev in a loop.', 'Return prev as new head.', 'Time: O(n), Space: O(1)'],
  [51, 'Linked Lists', 'Easy', 'Linked List Cycle Detection', 'Determine if a linked list has a cycle.', 'Use Floyd slow and fast pointers.', 'Advance slow by 1 and fast by 2.', 'If they meet, a cycle exists.', 'Time: O(n), Space: O(1)'],
  [52, 'Linked Lists', 'Easy', 'Merge Two Sorted Lists', 'Merge two sorted linked lists into one sorted list.', 'Use a dummy head node.', 'Attach the smaller current node at each step.', 'Append remaining tail.', 'Time: O(n + m), Space: O(1)'],
  [53, 'Linked Lists', 'Medium', 'Remove Nth Node From End', 'Remove the nth node from the end of the list in one pass.', 'Use two pointers separated by n steps.', 'Move fast n+1 steps, then advance both until fast is null.', 'Skip slow.next.', 'Time: O(n), Space: O(1)'],
  [54, 'Linked Lists', 'Medium', 'Reorder List', 'Reorder L0 -> Ln -> L1 -> Ln-1 ... in-place.', 'Find middle, reverse second half, merge.', 'Split at mid, reverse second half, interleave.', 'In-place pointer rewiring.', 'Time: O(n), Space: O(1)'],
  [55, 'Linked Lists', 'Medium', 'Add Two Numbers', 'Add two numbers represented by reversed linked lists.', 'Simulate digit-by-digit addition with carry.', 'Use dummy head and loop while l1 || l2 || carry.', 'Create node with sum % 10.', 'Time: O(max(n, m)), Space: O(max(n, m))'],
  [56, 'Linked Lists', 'Medium', 'Copy List with Random Pointer', 'Deep copy a linked list where each node has a random pointer.', 'Interleave cloned nodes or use a HashMap.', 'Map original node -> cloned node, then wire next & random.', 'Return map.get(head).', 'Time: O(n), Space: O(n)'],
  [57, 'Linked Lists', 'Hard', 'Merge K Sorted Lists', 'Merge k sorted linked lists into one sorted list.', 'Use a min-heap of size k.', 'Pop smallest node, push its next.', 'Build merged list.', 'Time: O(N log k), Space: O(k)'],

  // Stacks & Queues (58-65)
  [58, 'Stacks & Queues', 'Easy', 'Valid Parentheses', 'Check if brackets (), {}, [] are validly matched and nested.', 'Push opening brackets onto a stack.', 'On closing bracket, pop and verify match.', 'Stack must be empty at the end.', 'Time: O(n), Space: O(n)'],
  [59, 'Stacks & Queues', 'Medium', 'Min Stack', 'Design a stack supporting push, pop, top, and getMin in O(1).', 'Store (val, currentMin) pairs.', 'Each node remembers the minimum up to that depth.', 'getMin returns top.min.', 'Time: O(1), Space: O(n)'],
  [60, 'Stacks & Queues', 'Medium', 'Evaluate Reverse Polish Notation', 'Evaluate an arithmetic expression in postfix notation.', 'Use a value stack.', 'Pop two operands on operator, push result.', 'Return final stack top.', 'Time: O(n), Space: O(n)'],
  [61, 'Stacks & Queues', 'Medium', 'Implement Queue using Stacks', 'Implement FIFO queue using two LIFO stacks.', 'Use input and output stacks.', 'Transfer from inStack to outStack only when outStack is empty.', 'Amortized O(1) per operation.', 'Time: O(1) amortized, Space: O(n)'],
  [62, 'Stacks & Queues', 'Hard', 'Largest Rectangle in Histogram', 'Find the area of the largest rectangle in a histogram.', 'Use a monotonic increasing stack of indices.', 'Pop when current bar is shorter and compute width.', 'Track max area.', 'Time: O(n), Space: O(n)'],
  [63, 'Stacks & Queues', 'Hard', 'Sliding Window Maximum', 'Return the maximum in each sliding window of size k.', 'Use a monotonic decreasing deque of indices.', 'Pop front if out of window; pop back if smaller than current.', 'Front of deque is window max.', 'Time: O(n), Space: O(k)'],
  [64, 'Stacks & Queues', 'Medium', 'Car Fleet', 'Count how many car fleets arrive at the target.', 'Sort cars by position descending.', 'Compute arrival time; merge if behind car arrives <= ahead.', 'Count distinct fleet arrival times.', 'Time: O(n log n), Space: O(n)'],
  [65, 'Stacks & Queues', 'Medium', 'Asteroid Collision', 'Simulate asteroid collisions moving left/right.', 'Use a stack for surviving asteroids.', 'Resolve collisions when stack top > 0 and current < 0.', 'Return remaining stack.', 'Time: O(n), Space: O(n)'],

  // Trees (66-75)
  [66, 'Trees', 'Easy', 'Invert Binary Tree', 'Mirror a binary tree.', 'Swap left and right children recursively.', 'DFS or BFS swapping children at each node.', 'Return root.', 'Time: O(n), Space: O(h)'],
  [67, 'Trees', 'Easy', 'Maximum Depth of Binary Tree', 'Find the height of a binary tree.', '1 + max(depth(left), depth(right)).', 'Recursive DFS or level-order BFS.', 'Base case null -> 0.', 'Time: O(n), Space: O(h)'],
  [68, 'Trees', 'Easy', 'Diameter of Binary Tree', 'Find the longest path between any two nodes.', 'Compute leftHeight + rightHeight at each node.', 'Track global max diameter during height DFS.', 'Return max diameter.', 'Time: O(n), Space: O(h)'],
  [69, 'Trees', 'Easy', 'Balanced Binary Tree', 'Check if every node subtrees differ in height by at most 1.', 'Return -1 bottom-up when unbalanced.', 'Avoid O(n^2) by computing height and balance together.', 'Return height != -1.', 'Time: O(n), Space: O(h)'],
  [70, 'Trees', 'Medium', 'Binary Tree Level Order Traversal', 'Return node values level by level.', 'Use a BFS queue.', 'Process queue.length nodes per level.', 'Append level array to result.', 'Time: O(n), Space: O(n)'],
  [71, 'Trees', 'Medium', 'Validate Binary Search Tree', 'Verify that a binary tree is a valid BST.', 'Pass (min, max) bounds down recursion.', 'Each node must satisfy min < val < max.', 'Recurse left and right with updated bounds.', 'Time: O(n), Space: O(h)'],
  [72, 'Trees', 'Medium', 'Kth Smallest Element in a BST', 'Find the kth smallest element in a BST.', 'Inorder traversal yields sorted order.', 'Iterative stack inorder stopping at k.', 'Return kth popped value.', 'Time: O(h + k), Space: O(h)'],
  [73, 'Trees', 'Medium', 'Construct Binary Tree from Preorder and Inorder', 'Rebuild a binary tree from preorder and inorder arrays.', 'First preorder element is root.', 'Split inorder around root index using a HashMap.', 'Recurse left and right subtrees.', 'Time: O(n), Space: O(n)'],
  [74, 'Trees', 'Hard', 'Binary Tree Maximum Path Sum', 'Find the maximum path sum between any two nodes.', 'At each node, compute max gain = val + max(0, left, right).', 'Update global max with val + max(0,left) + max(0,right).', 'Return global max.', 'Time: O(n), Space: O(h)'],
  [75, 'Trees', 'Hard', 'Serialize and Deserialize Binary Tree', 'Convert a binary tree to a string and back.', 'Use preorder DFS with null markers.', 'Split by delimiter and consume tokens recursively.', 'Reconstruct exact tree.', 'Time: O(n), Space: O(n)'],

  // Graphs (76-85)
  [76, 'Graphs', 'Medium', 'Number of Islands', 'Count connected components of 1s in a 2D grid.', 'Run DFS/BFS from each unvisited 1.', 'Mark visited cells as 0 in-place.', 'Increment island count per traversal.', 'Time: O(R*C), Space: O(R*C)'],
  [77, 'Graphs', 'Medium', 'Clone Graph', 'Deep copy an undirected connected graph.', 'Map original node -> cloned node.', 'DFS/BFS creating clones and wiring neighbors.', 'Return clone of start node.', 'Time: O(V + E), Space: O(V)'],
  [78, 'Graphs', 'Medium', 'Pacific Atlantic Water Flow', 'Find cells that can flow to both Pacific and Atlantic oceans.', 'Start BFS/DFS from ocean borders inward.', 'Traverse to neighbors with height >= current.', 'Return intersection of both reachable sets.', 'Time: O(R*C), Space: O(R*C)'],
  [79, 'Graphs', 'Medium', 'Rotting Oranges', 'Find minimum minutes until all oranges rot.', 'Multi-source BFS from all initially rotten oranges.', 'Track fresh count and increment minutes per BFS level.', 'Return -1 if fresh > 0.', 'Time: O(R*C), Space: O(R*C)'],
  [80, 'Graphs', 'Medium', 'Number of Connected Components', 'Count connected components in an undirected graph.', 'Use Union-Find (Disjoint Set Union).', 'Union each edge; decrement component count on merge.', 'Return remaining components.', 'Time: O(V + E * alpha(V)), Space: O(V)'],
  [81, 'Graphs', 'Medium', 'Redundant Connection', 'Find an edge that can be removed so the graph becomes a tree.', 'Use Union-Find.', 'The first edge whose endpoints already share a root is redundant.', 'Return that edge.', 'Time: O(V * alpha(V)), Space: O(V)'],
  [82, 'Graphs', 'Hard', 'Word Ladder', 'Find shortest transformation sequence from beginWord to endWord.', 'Use BFS over wildcard patterns.', 'Replace one char at a time and check dictionary.', 'Return BFS level when endWord is reached.', 'Time: O(N * L^2), Space: O(N * L)'],
  [83, 'Graphs', 'Medium', 'Network Delay Time', 'Find time for all nodes to receive a signal from k.', 'Run Dijkstra from source k.', 'Use a min-heap of (time, node).', 'Return max distance or -1 if unreachable.', 'Time: O(E log V), Space: O(V + E)'],
  [84, 'Graphs', 'Medium', 'Cheapest Flights Within K Stops', 'Find cheapest price from src to dst with at most k stops.', 'Run Bellman-Ford for k + 1 iterations.', 'Relax edges using a copy of distances per step.', 'Return dist[dst] or -1.', 'Time: O(k * E), Space: O(V)'],
  [85, 'Graphs', 'Hard', 'Alien Dictionary', 'Derive character order from a sorted alien word list.', 'Build directed graph from adjacent word mismatches.', 'Run Kahn topological sort; detect cycles.', 'Return topological order.', 'Time: O(C), Space: O(1)'],

  // Dynamic Programming (86-95)
  [86, 'Dynamic Programming', 'Easy', 'Climbing Stairs', 'Count distinct ways to climb n stairs taking 1 or 2 steps.', 'Fibonacci recurrence dp[i] = dp[i-1] + dp[i-2].', 'Use two variables for O(1) space.', 'Return dp[n].', 'Time: O(n), Space: O(1)'],
  [87, 'Dynamic Programming', 'Medium', 'House Robber', 'Maximize sum of non-adjacent elements.', 'dp[i] = max(dp[i-1], dp[i-2] + nums[i]).', 'Track rob1 and rob2 in O(1) space.', 'Return rob2.', 'Time: O(n), Space: O(1)'],
  [88, 'Dynamic Programming', 'Medium', 'Coin Change', 'Find fewest coins needed to make amount.', 'Bottom-up 1D DP over amount 0..amount.', 'dp[a] = min(dp[a], 1 + dp[a - coin]).', 'Return dp[amount] or -1.', 'Time: O(amount * n), Space: O(amount)'],
  [89, 'Dynamic Programming', 'Medium', 'Word Break', 'Check if s can be segmented into dictionary words.', 'dp[i] = true if s[0..i) is segmentable.', 'Check all j < i where dp[j] && dict.has(s[j..i]).', 'Return dp[n].', 'Time: O(n^2), Space: O(n)'],
  [90, 'Dynamic Programming', 'Medium', 'Unique Paths', 'Count paths from top-left to bottom-right in an m x n grid.', 'dp[j] += dp[j-1] in 1D row.', 'Each cell is sum of top and left.', 'Return dp[n-1].', 'Time: O(m*n), Space: O(n)'],
  [91, 'Dynamic Programming', 'Medium', 'Longest Common Subsequence', 'Find length of LCS between two strings.', '2D DP table (or 1D rolling array).', 'If s1[i]==s2[j] -> 1+dp[i-1][j-1], else max(up, left).', 'Return dp[m][n].', 'Time: O(m*n), Space: O(min(m,n))'],
  [92, 'Dynamic Programming', 'Medium', 'Partition Equal Subset Sum', 'Check if array can be partitioned into two equal-sum subsets.', '0/1 knapsack for target = totalSum / 2.', '1D boolean DP iterating target backward.', 'Return dp[target].', 'Time: O(n * sum), Space: O(sum)'],
  [93, 'Dynamic Programming', 'Medium', 'Decode Ways', 'Count ways to decode a digit string into A-Z.', 'dp[i] depends on 1-digit and 2-digit valid codes.', 'Handle leading zeros carefully.', 'Return dp[n].', 'Time: O(n), Space: O(1)'],
  [94, 'Dynamic Programming', 'Hard', 'Edit Distance', 'Find minimum insert/delete/replace operations to convert word1 to word2.', '2D DP comparing prefixes.', 'If chars match -> dp[i-1][j-1], else 1 + min(ins, del, rep).', 'Return dp[m][n].', 'Time: O(m*n), Space: O(n)'],
  [95, 'Dynamic Programming', 'Hard', 'Burst Balloons', 'Maximize coins by bursting balloons in optimal order.', 'Interval DP thinking of the LAST balloon burst in [l, r].', 'dp[l][r] = max(dp[l][k-1] + nums[l-1]*nums[k]*nums[r+1] + dp[k+1][r]).', 'Return dp[1][n].', 'Time: O(n^3), Space: O(n^2)'],

  // Greedy (96-102)
  [96, 'Greedy', 'Medium', 'Jump Game', 'Determine if you can reach the last index.', 'Track the farthest reachable index.', 'If i > maxReach return false; update maxReach = max(maxReach, i + nums[i]).', 'Return true.', 'Time: O(n), Space: O(1)'],
  [97, 'Greedy', 'Medium', 'Jump Game II', 'Find minimum jumps to reach the last index.', 'BFS-like greedy window [l, r].', 'Each jump expands r to farthest reachable from [l, r].', 'Count jumps.', 'Time: O(n), Space: O(1)'],
  [98, 'Greedy', 'Medium', 'Gas Station', 'Find starting gas station index to complete the circuit.', 'If totalGas < totalCost, return -1.', 'Reset start = i + 1 whenever tank < 0.', 'Return start.', 'Time: O(n), Space: O(1)'],
  [99, 'Greedy', 'Medium', 'Hand of Straights', 'Check if cards can be rearranged into groups of size W.', 'Use a frequency map and min-heap/sorted keys.', 'Greedily form consecutive groups from smallest card.', 'Return false if any needed card is missing.', 'Time: O(n log n), Space: O(n)'],
  [100, 'Greedy', 'Medium', 'Non-overlapping Intervals', 'Find minimum intervals to remove to make the rest non-overlapping.', 'Sort by end time.', 'Keep interval with earliest end; count overlaps.', 'Return removed count.', 'Time: O(n log n), Space: O(1)'],
  [101, 'Greedy', 'Medium', 'Partition Labels', 'Partition string so each letter appears in at most one part.', 'Record last index of each character.', 'Extend current partition end to max(end, last[c]); cut when i == end.', 'Return partition lengths.', 'Time: O(n), Space: O(1)'],
  [102, 'Greedy', 'Medium', 'Task Scheduler', 'Find minimum intervals to finish all tasks with cooldown n.', 'Count max frequency task.', 'Formula: max(tasks.length, (maxFreq - 1) * (n + 1) + countOfMax).', 'Return interval count.', 'Time: O(n), Space: O(1)'],

  // Backtracking (103-109)
  [103, 'Backtracking', 'Medium', 'Subsets', 'Return all possible subsets (power set).', 'Include or exclude each element.', 'DFS backtracking pushing/popping nums[i].', 'Collect copy at every node.', 'Time: O(n * 2^n), Space: O(n)'],
  [104, 'Backtracking', 'Medium', 'Combination Sum', 'Find all unique combinations summing to target (reuse allowed).', 'DFS with start index to avoid permutations.', 'Recurse with i (reuse) and i + 1 (skip).', 'Prune when sum > target.', 'Time: O(2^target), Space: O(target)'],
  [105, 'Backtracking', 'Medium', 'Permutations', 'Return all permutations of distinct integers.', 'Track used[] boolean array.', 'Pick any unused element at each depth.', 'Collect when path.length == n.', 'Time: O(n * n!), Space: O(n)'],
  [106, 'Backtracking', 'Medium', 'Word Search', 'Check if a word exists in a 2D character grid.', 'DFS from matching first-letter cells.', 'Mark cell visited temporarily, restore on backtrack.', 'Return true if idx == word.length.', 'Time: O(R*C*4^L), Space: O(L)'],
  [107, 'Backtracking', 'Medium', 'Palindrome Partitioning', 'Partition s such that every substring is a palindrome.', 'Backtrack from start index.', 'If s[start..end] is palindrome, recurse on end + 1.', 'Collect valid partitions.', 'Time: O(n * 2^n), Space: O(n)'],
  [108, 'Backtracking', 'Medium', 'Letter Combinations of a Phone Number', 'Return all letter combinations for a digit string.', 'Map digits 2-9 to letters.', 'Backtrack one digit per depth.', 'Collect combinations.', 'Time: O(4^n), Space: O(n)'],
  [109, 'Backtracking', 'Hard', 'N-Queens', 'Place n queens on an n x n chessboard so no two attack each other.', 'Track cols, posDiag (r+c), negDiag (r-c) sets.', 'Place one queen per row.', 'Collect valid board configurations.', 'Time: O(n!), Space: O(n)'],

  // Bit Manipulation (110-115)
  [110, 'Bit Manipulation', 'Easy', 'Single Number', 'Find the element that appears once while all others appear twice.', 'XOR all elements.', 'a ^ a = 0 and a ^ 0 = a.', 'Return cumulative XOR.', 'Time: O(n), Space: O(1)'],
  [111, 'Bit Manipulation', 'Easy', 'Number of 1 Bits', 'Count the number of set bits (Hamming weight).', 'Use n & (n - 1) trick.', 'Each n &= (n - 1) clears the lowest set bit.', 'Count iterations until n == 0.', 'Time: O(1), Space: O(1)'],
  [112, 'Bit Manipulation', 'Easy', 'Counting Bits', 'Return array of 1-bit counts for 0..n.', 'dp[i] = dp[i >> 1] + (i & 1).', 'Reuse previously computed bit counts.', 'Return dp array.', 'Time: O(n), Space: O(n)'],
  [113, 'Bit Manipulation', 'Easy', 'Reverse Bits', 'Reverse bits of a given 32-bit unsigned integer.', 'Shift result left and OR with (n & 1).', 'Loop 32 times.', 'Return unsigned 32-bit result.', 'Time: O(1), Space: O(1)'],
  [114, 'Bit Manipulation', 'Easy', 'Missing Number', 'Find the missing number in [0..n].', 'XOR all indices 0..n and all array values.', 'Pairs cancel out leaving the missing number.', 'Return XOR result.', 'Time: O(n), Space: O(1)'],
  [115, 'Bit Manipulation', 'Medium', 'Sum of Two Integers Without + or -', 'Calculate a + b without using + or - operators.', 'Use XOR for sum without carry, AND<<1 for carry.', 'Loop while carry != 0: a, b = a ^ b, (a & b) << 1.', 'Return a.', 'Time: O(1), Space: O(1)'],
];

export const DSA_EXTENDED_QUESTIONS: Question[] = SEEDS.map(buildDsaQuestion);
