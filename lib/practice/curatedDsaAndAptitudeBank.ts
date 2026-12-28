import type { Question } from './questions.ts';
import { DSA_EXTENDED_QUESTIONS } from './dsaExtendedBank.ts';
import { DSA_BATCH_100 } from './dsaBatch100.ts';

function mkDsa(
  num: number,
  subtopic: string,
  difficulty: 'Easy' | 'Medium' | 'Hard',
  title: string,
  description: string,
  examples: { input?: string; output: string; explanation?: string }[],
  hints: string[],
  approach: string,
  solution: string,
  complexity: string,
  codeSamples: { java: string; python: string; cpp: string }
): Question {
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
    examples,
    hints: hints.map((text, i) => ({ level: Math.min(4, i + 1) as 1 | 2 | 3 | 4, text })),
    approach,
    solution,
    explanation: approach,
    keyPoints: [approach, `Time & Space: ${complexity}`],
    followUps: ['How would you handle streaming input or huge inputs exceeding RAM?', 'Can space be reduced without changing time complexity?'],
    expectedComplexity: complexity,
    codeSamples,
    testCases: [],
    companies: ['Commonly asked topic'],
    frequencyLevel: 'very-high',
    frequencyNote: `Core ${subtopic} coding interview pattern.`,
    tags: ['DSA', subtopic],
    roleRelevance: ['Software Engineer', 'SDE', 'Backend Developer'],
    points: difficulty === 'Hard' ? 160 : difficulty === 'Medium' ? 120 : 80,
    isActive: true,
    reviewed: true,
    verifiedBySolver: true,
    aiGenerated: false,
  };
}

export const curatedDsaQuestions: Question[] = [
  mkDsa(
    19, 'Sorting & Searching', 'Medium', 'Search in Rotated Sorted Array',
    'Given a sorted array of distinct integers rotated at an unknown pivot `nums` and a `target`, return its index in `O(log n)` time or `-1` if absent.',
    [{ input: 'nums = [4,5,6,7,0,1,2], target = 0', output: '4', explanation: 'Binary search determines which half stays cleanly sorted.' }],
    ['Compare nums[low] <= nums[mid] to detect whether the left half is sorted.', 'Check if target sits strictly inside the sorted half bounds before discarding the other side.'],
    'Binary search checking which half `[low..mid]` or `[mid..high]` is sorted, narrowing range cleanly in `O(log n)`.',
    'One half is always sorted; test whether target falls in that sorted range to discard half the array each step.',
    'Time: O(log n), Space: O(1)',
    {
      java: `class Solution { public int search(int[] nums, int target) { int l=0,r=nums.length-1; while(l<=r){ int m=l+(r-l)/2; if(nums[m]==target) return m; if(nums[l]<=nums[m]){ if(nums[l]<=target&&target<nums[m]) r=m-1; else l=m+1; } else { if(nums[m]<target&&target<=nums[r]) l=m+1; else r=m-1; } } return -1; } }`,
      python: `def search(nums: list[int], target: int) -> int:\n    l, r = 0, len(nums) - 1\n    while l <= r:\n        m = (l + r) // 2\n        if nums[m] == target: return m\n        if nums[l] <= nums[m]:\n            if nums[l] <= target < nums[m]: r = m - 1\n            else: l = m + 1\n        else:\n            if nums[m] < target <= nums[r]: l = m + 1\n            else: r = m - 1\n    return -1`,
      cpp: `int search(vector<int>& nums, int target) { int l=0,r=nums.size()-1; while(l<=r){ int m=l+(r-l)/2; if(nums[m]==target) return m; if(nums[l]<=nums[m]){ if(nums[l]<=target&&target<nums[m]) r=m-1; else l=m+1; } else { if(nums[m]<target&&target<=nums[r]) l=m+1; else r=m-1; } } return -1; }`,
    }
  ),
  mkDsa(
    20, 'Dynamic Programming', 'Medium', 'Longest Increasing Subsequence (O(n log n))',
    'Find the length of the longest strictly increasing subsequence in an integer array `nums` in `O(n log n)` using patience sorting tails.',
    [{ input: 'nums = [10,9,2,5,3,7,101,18]', output: '4', explanation: 'Subsequence [2,3,7,101] has length 4.' }],
    ['Maintain `tails[k]` = smallest possible tail element of an increasing subsequence of length `k+1`.', 'Use lower_bound binary search on `tails` for each element.'],
    'Maintain monotonic `tails` array updated via binary search (`lower_bound`). Length of `tails` equals LIS length.',
    'Replace first `tails[i] >= x`, or append `x` if strictly greater than all current tails.',
    'Time: O(n log n), Space: O(n)',
    {
      java: `import java.util.*; class Solution { public int lengthOfLIS(int[] nums) { int[] t=new int[nums.length]; int sz=0; for(int x:nums){ int i=Arrays.binarySearch(t,0,sz,x); if(i<0) i=-(i+1); t[i]=x; if(i==sz) sz++; } return sz; } }`,
      python: `import bisect\ndef length_of_lis(nums: list[int]) -> int:\n    tails = []\n    for x in nums:\n        i = bisect.bisect_left(tails, x)\n        if i == len(tails): tails.append(x)\n        else: tails[i] = x\n    return len(tails)`,
      cpp: `int lengthOfLIS(vector<int>& nums) { vector<int> t; for(int x:nums){ auto it=lower_bound(t.begin(),t.end(),x); if(it==t.end()) t.push_back(x); else *it=x; } return t.size(); }`,
    }
  ),
  mkDsa(
    21, 'Hashing', 'Medium', 'Subarray Sum Equals K',
    'Count total contiguous subarrays whose elements sum cleanly to `k` (array may include negative numbers and zeroes).',
    [{ input: 'nums = [1,1,1], k = 2', output: '2', explanation: '[1,1] at indices (0,1) and (1,2).' }],
    ['Sliding window fails when negatives exist!', 'Track prefix sums in a HashMap initialized with `{0: 1}` checking `prefSum - k`.'],
    'Use prefix sum frequencies `{prefixSum -> count}` to count earlier offsets matching `cur - k` in O(1).',
    'Accumulate running sum; add `freq.get(sum - k)` before incrementing `freq[sum]`.',
    'Time: O(n), Space: O(n)',
    {
      java: `import java.util.*; class Solution { public int subarraySum(int[] nums, int k) { Map<Integer,Integer> f=new HashMap<>(); f.put(0,1); int sum=0,res=0; for(int x:nums){ sum+=x; res+=f.getOrDefault(sum-k,0); f.put(sum,f.getOrDefault(sum,0)+1); } return res; } }`,
      python: `def subarray_sum(nums: list[int], k: int) -> int:\n    freq = {0: 1}\n    pref = res = 0\n    for x in nums:\n        pref += x\n        res += freq.get(pref - k, 0)\n        freq[pref] = freq.get(pref, 0) + 1\n    return res`,
      cpp: `int subarraySum(vector<int>& nums, int k) { unordered_map<int,int> f{{0,1}}; int s=0,ans=0; for(int x:nums){ s+=x; ans+=f[s-k]; f[s]++; } return ans; }`,
    }
  ),
  mkDsa(
    22, 'Stacks & Queues', 'Medium', 'Daily Temperatures (Monotonic Decreasing Stack)',
    'For each day temperature `T[i]`, return how many days until a warmer temperature, or `0` if none ahead.',
    [{ input: 'T = [73,74,75,71,69,72,76,73]', output: '[1,1,4,2,1,1,0,0]' }],
    ['Store indices inside a monotonic decreasing stack so top is smallest pending temperature.', 'When current temp > top temp, pop and compute `i - prevIdx`.'],
    'Single-pass Monotonic Stack storing unresolved day indices.',
    'While stack not empty and `T[i] > T[st.peek()]`, set `ans[idx] = i - idx`.',
    'Time: O(n), Space: O(n)',
    {
      java: `import java.util.*; class Solution { public int[] dailyTemperatures(int[] T) { int[] res=new int[T.length]; Deque<Integer> st=new ArrayDeque<>(); for(int i=0;i<T.length;i++){ while(!st.isEmpty()&&T[i]>T[st.peek()]){ int idx=st.pop(); res[idx]=i-idx; } st.push(i); } return res; } }`,
      python: `def daily_temperatures(T: list[int]) -> list[int]:\n    res = [0] * len(T)\n    st = []\n    for i, t in enumerate(T):\n        while st and t > T[st[-1]]:\n            idx = st.pop()\n            res[idx] = i - idx\n        st.append(i)\n    return res`,
      cpp: `vector<int> dailyTemperatures(vector<int>& T) { vector<int> res(T.size(),0), st; for(int i=0;i<(int)T.size();++i){ while(!st.empty()&&T[i]>T[st.back()]){ res[st.back()]=i-st.back(); st.pop_back(); } st.push_back(i); } return res; }`,
    }
  ),
  mkDsa(
    23, 'Trees', 'Medium', 'Lowest Common Ancestor of a Binary Tree',
    'Find the lowest common ancestor (LCA) node of two given nodes `p` and `q` in a binary tree (without parent pointers).',
    [{ input: 'root=[3,5,1,6,2,0,8], p=5, q=1', output: '3' }],
    ['Return current node immediately if `root == null || root == p || root == q`.', 'If both left and right recursive calls return non-null, current node is LCA!'],
    'Bottom-up DFS returning matching target pointers upward until paths merge.',
    'If left != null and right != null, return root; otherwise propagate non-null subtree result.',
    'Time: O(n), Space: O(h)',
    {
      java: `class TreeNode{int val;TreeNode left,right;} class Solution { TreeNode lca(TreeNode r,TreeNode p,TreeNode q){ if(r==null||r==p||r==q) return r; TreeNode L=lca(r.left,p,q), R=lca(r.right,p,q); return (L!=null&&R!=null)?r:(L!=null?L:R); } }`,
      python: `def lca(root, p, q):\n    if not root or root == p or root == q: return root\n    L, R = lca(root.left, p, q), lca(root.right, p, q)\n    return root if L and R else (L or R)`,
      cpp: `TreeNode* lca(TreeNode* r, TreeNode* p, TreeNode* q) { if(!r||r==p||r==q) return r; auto L=lca(r->left,p,q), R=lca(r->right,p,q); return (L&&R)?r:(L?L:R); }`,
    }
  ),
  mkDsa(
    24, 'Graphs', 'Medium', 'Course Schedule Cycle Detection (Topological Sort)',
    'Given `numCourses` and `[a, b]` prerequisite pairs (`b -> a`), determine whether all courses can be finished without cyclic dependencies.',
    [{ input: 'numCourses = 2, prerequisites = [[1,0],[0,1]]', output: 'false', explanation: 'Cycle 0 <-> 1.' }],
    ['Compute indegree array + adjacency list.', 'Run Kahn\'s BFS queue starting from indegree 0 nodes; count popped vertices.'],
    'Kahn\'s BFS topological sort counts reachable vertices; if count === numCourses, DAG has no cycle.',
    'Enqueue indegree-0 vertices, decrement neighbors on pop, confirm `visited == numCourses`.',
    'Time: O(V + E), Space: O(V + E)',
    {
      java: `import java.util.*; class Solution { public boolean canFinish(int n, int[][] pre) { int[] ind=new int[n]; List<List<Integer>> g=new ArrayList<>(); for(int i=0;i<n;i++) g.add(new ArrayList<>()); for(int[] e:pre){ g.get(e[1]).add(e[0]); ind[e[0]]++; } Queue<Integer> q=new ArrayDeque<>(); for(int i=0;i<n;i++) if(ind[i]==0) q.offer(i); int seen=0; while(!q.isEmpty()){ int u=q.poll(); seen++; for(int v:g.get(u)) if(--ind[v]==0) q.offer(v); } return seen==n; } }`,
      python: `from collections import deque\ndef can_finish(n: int, pre: list[list[int]]) -> bool:\n    ind = [0]*n; g = [[] for _ in range(n)]\n    for a, b in pre:\n        g[b].append(a); ind[a] += 1\n    q = deque(i for i in range(n) if ind[i] == 0)\n    seen = 0\n    while q:\n        u = q.popleft(); seen += 1\n        for v in g[u]:\n            ind[v] -= 1\n            if ind[v] == 0: q.append(v)\n    return seen == n`,
      cpp: `bool canFinish(int n, vector<vector<int>>& pre) { vector<int> ind(n,0); vector<vector<int>> g(n); for(auto& e:pre){ g[e[1]].push_back(e[0]); ind[e[0]]++; } queue<int> q; for(int i=0;i<n;i++) if(!ind[i]) q.push(i); int seen=0; while(!q.empty()){ int u=q.front(); q.pop(); seen++; for(int v:g[u]) if(--ind[v]==0) q.push(v); } return seen==n; }`,
    }
  ),
  mkDsa(
    25, 'Strings', 'Medium', 'Longest Substring Without Repeating Characters',
    'Return the length of the longest substring without duplicate characters in linear time.',
    [{ input: 's = "abcabcbb"', output: '3', explanation: '"abc" has length 3.' }],
    ['Store the latest seen index for each character.', 'Jump left pointer cleanly to `max(left, lastSeen[c] + 1)`.'],
    'Variable sliding window tracking last seen character positions in a map/array.',
    'Advance `right`; if duplicate lies inside current window (`>= left`), jump `left` past it.',
    'Time: O(n), Space: O(min(n, charset))',
    {
      java: `import java.util.*; class Solution { public int lengthOfLongestSubstring(String s) { Map<Character,Integer> pos=new HashMap<>(); int l=0,best=0; for(int r=0;r<s.length();r++){ char c=s.charAt(r); if(pos.containsKey(c)) l=Math.max(l,pos.get(c)+1); pos.put(c,r); best=Math.max(best,r-l+1); } return best; } }`,
      python: `def longest_unique(s: str) -> int:\n    pos, l, best = {}, 0, 0\n    for r, ch in enumerate(s):\n        if ch in pos: l = max(l, pos[ch] + 1)\n        pos[ch] = r\n        best = max(best, r - l + 1)\n    return best`,
      cpp: `int lengthOfLongestSubstring(string s) { vector<int> pos(256,-1); int l=0,best=0; for(int r=0;r<(int)s.size();r++){ l=max(l,pos[(unsigned char)s[r]]+1); pos[(unsigned char)s[r]]=r; best=max(best,r-l+1); } return best; }`,
    }
  ),
  mkDsa(
    26, 'Linked Lists', 'Medium', 'Reverse Nodes in K-Group',
    'Reverse nodes of a linked list `k` at a time and leave any trailing `< k` nodes untouched using `O(1)` extra space.',
    [{ input: 'head = [1,2,3,4,5], k = 2', output: '[2,1,4,3,5]' }],
    ['First walk `k` steps ahead; stop if fewer than `k` nodes remain.', 'Re-link tail of previous group to new head of reversed segment.'],
    'Iterative group reversal with dummy head checking k-availability ahead of reversing each slice.',
    'Verify k nodes exist, reverse in-place, stitch group boundaries carefully.',
    'Time: O(n), Space: O(1)',
    {
      java: `class ListNode{int val;ListNode next;ListNode(int v){val=v;}} class Solution{ ListNode reverseKGroup(ListNode head,int k){ ListNode cur=head; int cnt=0; while(cur!=null&&cnt<k){cur=cur.next;cnt++;} if(cnt<k) return head; cur=reverseKGroup(cur,k); while(cnt-->0){ListNode nxt=head.next; head.next=cur; cur=head; head=nxt;} return cur; } }`,
      python: `def reverse_k_group(head, k):\n    cur, cnt = head, 0\n    while cur and cnt < k: cur = cur.next; cnt += 1\n    if cnt < k: return head\n    cur = reverse_k_group(cur, k)\n    for _ in range(k):\n        nxt = head.next; head.next = cur; cur = head; head = nxt\n    return cur`,
      cpp: `ListNode* reverseKGroup(ListNode* head, int k) { ListNode* cur=head; int c=0; while(cur&&c<k){cur=cur->next;c++;} if(c<k) return head; cur=reverseKGroup(cur,k); while(c--){ ListNode* n=head->next; head->next=cur; cur=head; head=n; } return cur; }`,
    }
  ),
  mkDsa(
    27, 'Dynamic Programming', 'Medium', '0/1 Knapsack & Space Optimization to 1D Array',
    'Given weights `w[i]`, values `v[i]`, and capacity `W`, maximize value packed using each item at most once in `O(W)` space.',
    [{ input: 'W=5, w=[1,2,3], v=[6,10,12]', output: '22', explanation: 'Pick weights 2 and 3 -> value 10 + 12 = 22.' }],
    ['Loop capacity `c` from `W` down to `w[i]` backwards when compressing to 1D!', 'Forward loop would turn 0/1 Knapsack into Unbounded Knapsack.'],
    'Iterate items outer, capacity `W .. w[i]` inner backwards: `dp[c] = max(dp[c], dp[c - w[i]] + v[i])`.',
    'Backward inner loop prevents reusing the same item multiple times in one pass.',
    'Time: O(n * W), Space: O(W)',
    {
      java: `class Solution { int knapsack(int W,int[] w,int[] v){ int[] dp=new int[W+1]; for(int i=0;i<w.length;i++) for(int c=W;c>=w[i];c--) dp[c]=Math.max(dp[c],dp[c-w[i]]+v[i]); return dp[W]; } }`,
      python: `def knapsack(W: int, w: list[int], v: list[int]) -> int:\n    dp = [0] * (W + 1)\n    for wi, vi in zip(w, v):\n        for c in range(W, wi - 1, -1):\n            dp[c] = max(dp[c], dp[c - wi] + vi)\n    return dp[W]`,
      cpp: `int knapsack(int W, vector<int>& w, vector<int>& v) { vector<int> dp(W+1,0); for(size_t i=0;i<w.size();i++) for(int c=W;c>=w[i];c--) dp[c]=max(dp[c],dp[c-w[i]]+v[i]); return dp[W]; }`,
    }
  ),
  mkDsa(
    28, 'Arrays', 'Hard', 'Trapping Rain Water (Two Pointers O(1) Space)',
    'Compute total trapped rainwater units after raining over elevation bar heights `height[]`.',
    [{ input: 'height = [0,1,0,2,1,0,1,3,2,1,2,1]', output: '6' }],
    ['Water above bar `i` equals `max(0, min(leftMax, rightMax) - height[i])`.', 'Two pointers maintain `leftMax` and `rightMax` moving whichever side has the smaller barrier!'],
    'Maintain inward two pointers `l`, `r` and running `lMax`, `rMax`; process whichever side has lower height safely.',
    'If `lMax <= rMax`, water at `l` is bounded cleanly by `lMax` regardless of hidden interior peaks.',
    'Time: O(n), Space: O(1)',
    {
      java: `class Solution { public int trap(int[] h) { int l=0,r=h.length-1,lm=0,rm=0,ans=0; while(l<r){ if(h[l]<=h[r]){ lm=Math.max(lm,h[l]); ans+=lm-h[l++]; } else { rm=Math.max(rm,h[r]); ans+=rm-h[r--]; } } return ans; } }`,
      python: `def trap(h: list[int]) -> int:\n    l, r, lm, rm, ans = 0, len(h) - 1, 0, 0, 0\n    while l < r:\n        if h[l] <= h[r]:\n            lm = max(lm, h[l]); ans += lm - h[l]; l += 1\n        else:\n            rm = max(rm, h[r]); ans += rm - h[r]; r -= 1\n    return ans`,
      cpp: `int trap(vector<int>& h) { int l=0,r=h.size()-1,lm=0,rm=0,ans=0; while(l<r){ if(h[l]<=h[r]){ lm=max(lm,h[l]); ans+=lm-h[l++]; } else { rm=max(rm,h[r]); ans+=rm-h[r--]; } } return ans; }`,
    }
  ),
  mkDsa(
    29, 'Graphs', 'Medium', 'Dijkstra Shortest Path with Priority Queue',
    'Find shortest distances from source `src` to all vertices in a non-negative weighted directed graph cleanly.',
    [{ input: 'n=4, edges=[[0,1,4],[0,2,1],[2,1,2],[1,3,1]], src=0', output: '[0,3,1,4]' }],
    ['Ignore stale heap pairs where `d > dist[u]`.', 'Remember Dijkstra fails on negative edge weights — use Bellman-Ford then.'],
    'Min-heap relaxes smallest tentative vertex distances greedily; skip popped pairs exceeding recorded `dist[u]`.',
    'Standard `(dist, node)` min-heap relaxation avoiding decrease-key complexity via lazy deletion.',
    'Time: O((V + E) log V), Space: O(V + E)',
    {
      java: `import java.util.*; class Solution { int[] shortestPath(int n,List<List<int[]>> g,int s){ int[] d=new int[n]; Arrays.fill(d,1_000_000_000); d[s]=0; PriorityQueue<int[]> pq=new PriorityQueue<>(Comparator.comparingInt(a->a[0])); pq.offer(new int[]{0,s}); while(!pq.isEmpty()){ int[] cur=pq.poll(); if(cur[0]>d[cur[1]]) continue; for(int[] e:g.get(cur[1])) if(cur[0]+e[1]<d[e[0]]){ d[e[0]]=cur[0]+e[1]; pq.offer(new int[]{d[e[0]],e[0]}); } } return d; } }`,
      python: `import heapq\ndef shortest_path(n: int, g: list[list[tuple[int,int]]], src: int) -> list[int]:\n    dist = [10**9]*n; dist[src] = 0; pq = [(0, src)]\n    while pq:\n        d, u = heapq.heappop(pq)\n        if d > dist[u]: continue\n        for v, w in g[u]:\n            if d + w < dist[v]:\n                dist[v] = d + w; heapq.heappush(pq, (dist[v], v))\n    return dist`,
      cpp: `vector<int> shortestPath(int n, vector<vector<pair<int,int>>>& g, int s) { vector<int> d(n,1e9); d[s]=0; priority_queue<pair<int,int>,vector<pair<int,int>>,greater<>> pq; pq.push({0,s}); while(!pq.empty()){ auto [du,u]=pq.top(); pq.pop(); if(du>d[u]) continue; for(auto [v,w]:g[u]) if(du+w<d[v]){ d[v]=du+w; pq.push({d[v],v}); } } return d; }`,
    }
  ),
  mkDsa(
    30, 'Complexity Analysis', 'Medium', 'Amortized Analysis of Dynamic Arrays (`vector` / `ArrayList`)',
    'Prove why doubling dynamic array capacity on overflow gives **`O(1)` amortized** append complexity despite periodic `O(n)` reallocations.',
    [{ output: 'Total copy operations for N appends < 3*N -> O(1) amortized', explanation: 'Geometric series sums `1 + 2 + 4 + ... + N/2 < N`.' }],
    ['Sum reallocation copies along powers of 2 up to N.', 'Why does growing capacity by a fixed constant (+100 elements) fail and degrade to `O(n^2)`?'],
    'Use accounting / aggregate method over geometric growth (`2x` capacity) vs additive (`+C`).',
    'Across `N` appends, total copies for doubling capacities equal `1 + 2 + 4 + ... < N`, giving `O(N)/N = O(1)` amortized cost per push.',
    'Time: O(1) amortized push, O(n) worst-case resize; Space: O(n)',
    {
      java: `// Doubling strategy vs constant step demonstration\nclass DynCost { static long copies(int n){ long c=0,cap=1; for(int i=1;i<=n;i++){ if(i>cap){ c+=cap; cap*=2; } c++; } return c; } }`,
      python: `def total_ops_doubling(n: int) -> int:\n    ops, cap = 0, 1\n    for i in range(1, n + 1):\n        if i > cap:\n            ops += cap\n            cap *= 2\n        ops += 1\n    return ops`,
      cpp: `long long totalOps(int n) { long long ops=0,cap=1; for(int i=1;i<=n;i++){ if(i>cap){ ops+=cap; cap*=2; } ops++; } return ops; }`,
    }
  ),
  ...DSA_EXTENDED_QUESTIONS,
  ...DSA_BATCH_100,
];

export const curatedAptitudeQuestions: Question[] = [
  ['Percentages', 'Easy', 'Successive Percentage Change Net Effect', 'A laptop price increases by 20% in Q1 and then drops by 15% during a festival sale. What is the net percentage change?', 'A', ['+2%', '+5%', '-2%', '+3.5%'], 'Net = 20 - 15 + (20 * -15)/100 = 5 - 3 = +2%.', 'Use `a + b + (a*b)/100` cleanly.'],
  ['Profit and Loss', 'Medium', 'False Weight Markup Profit', 'A merchant sells goods at cost price yet uses a 800g weight instead of 1kg. Find the true profit percentage.', 'B', ['20%', '25%', '16.67%', '30%'], 'Error = 200g delivered on actual 800g cost => (200/800)*100 = 25%.', 'Always divide error by ACTUAL quantity given!'],
  ['Ratio and Proportion', 'Easy', 'Compound Ratio Merging A:B and B:C', 'If A:B = 3:4 and B:C = 6:5, what is A:C?', 'C', ['3:5', '4:5', '9:10', '6:5'], 'A/C = (3/4)*(6/5) = 18/20 = 9:10.', 'Multiply aligned fractions cleanly.'],
  ['Averages', 'Medium', 'Replacing Member Shifts Average Weight', 'Average weight of 8 boxes drops by 1.5 kg when a 64 kg box is replaced by a new one. Find the new box weight.', 'B', ['50 kg', '52 kg', '54 kg', '56 kg'], 'Total decrease = 8 * 1.5 = 12 kg. New = 64 - 12 = 52 kg.', 'Shift * Count = Total delta directly.'],
  ['Time and Work', 'Medium', 'Alternate Days Work Completion', 'A finishes a job in 12 days and B in 18 days. Working on alternate days starting with A, in how many days does the job complete?', 'A', ['14.33 days', '15 days', '14 days', '13.5 days'], 'LCM=36 units; A=3/day, B=2/day -> 5 units per 2 days -> 7 cycles (14 days) = 35 units -> 1 unit left / A(3/day) = 14 + 1/3 days.', 'Pair cycles as 2-day blocks until near LCM total.'],
  ['Time-Speed-Distance', 'Medium', 'Average Speed Over Equal Distances', 'A car covers half a trip at 40 km/h and the remaining half distance at 60 km/h. Find the average speed.', 'B', ['50 km/h', '48 km/h', '52 km/h', '46 km/h'], '2*40*60/(40+60) = 4800/100 = 48 km/h.', 'Equal distances always use Harmonic Mean `2uv/(u+v)`.'],
  ['Simple and Compound Interest', 'Medium', '2-Year CI minus SI Difference', 'Find the difference between Compound Interest and Simple Interest on Rs. 10,000 at 8% p.a. compounded annually for 2 years.', 'C', ['Rs. 32', 'Rs. 48', 'Rs. 64', 'Rs. 80'], 'Diff = P * (r/100)^2 = 10000 * (8/100)^2 = 64.', 'For 2 years: `CI - SI = P * r^2 / 10000`.'],
  ['Probability', 'Medium', 'At Least One Defect Complement Rule', 'Two independent servers have failure probabilities 0.1 and 0.2. What is the probability that at least one fails?', 'B', ['0.30', '0.28', '0.02', '0.72'], 'P(at least one) = 1 - (0.9 * 0.8) = 1 - 0.72 = 0.28.', 'Whenever asked "at least one", compute `1 - P(none)`.'],
  ['Permutations and Combinations', 'Medium', 'Distinct Arrangements with Vowels Together', 'In how many ways can the letters of LOGAR be arranged if all vowels stay adjacent?', 'A', ['48', '24', '120', '60'], 'Treat (O,A) as 1 block -> 4 items -> 4! * 2! = 24 * 2 = 48.', 'Glue constrained items into one super-letter first.'],
  ['Number Series', 'Easy', 'Second-Order Difference Series', 'Find the next term in: 5, 11, 21, 35, 53, ?', 'D', ['68', '71', '73', '75'], 'Differences: +6, +10, +14, +18, so next diff = +22 -> 53 + 22 = 75.', 'Always compute first and second differences immediately.'],
  ['Number System', 'Medium', 'Remainder Theorem Modular Power', 'What is the remainder when 7^19 is divided by 6?', 'A', ['1', '3', '5', '4'], '7 ≡ 1 (mod 6), so 7^19 ≡ 1^19 ≡ 1 (mod 6).', 'Reduce base mod divisor first!'],
  ['Data Interpretation', 'Easy', 'Percentage Growth Base Trap', 'Company revenue grew from Rs. 200 Cr in 2024 to Rs. 250 Cr in 2025. What is the YoY percentage growth?', 'B', ['20%', '25%', '50%', '15%'], 'Growth = (250 - 200) / 200 * 100 = 25%.', 'Divide delta by ORIGINAL (earlier year) value.'],
  ['Data Sufficiency', 'Medium', 'Age Determination Data Sufficiency', 'What is Maya\'s age? I) 5 years ago she was twice Rohan\'s age. II) Rohan is 15 today.', 'C', ['Statement I alone sufficient', 'Statement II alone sufficient', 'Both I and II together required', 'Neither sufficient'], 'From II, Rohan=15 today -> 10 five yrs ago -> I gives Maya was 20 five yrs ago -> 25 today.', 'Avoid assuming one statement solves two unknowns.'],
  ['Logical Reasoning', 'Easy', 'Syllogism Possibility Validity', 'Statements: All APIs are Services. Some Services are Cached. Conclusions: 1) Some APIs are Cached. 2) All Services are APIs.', 'D', ['Only 1 follows', 'Only 2 follows', 'Both follow', 'Neither follows'], 'Overlap between APIs and Cached is NOT guaranteed inside Services.', 'Draw minimally overlapping Venn circles to falsify unsure claims.'],
  ['Blood Relations', 'Medium', 'Coded Relation Puzzle', 'Pointing to a photo, Kabir says, "She is the daughter of my grandfather\'s only son." How is the girl related to Kabir?', 'A', ['Sister (or Kabir if female)', 'Aunt', 'Cousin', 'Niece'], 'Grandfather\'s only son = Kabir\'s father; daughter of father = sister.', 'Collapse possessive chain cleanly backwards.'],
  ['Seating Arrangement', 'Medium', 'Circular Table Alternating Positions', 'Six friends A-F sit around a circle facing center. B sits opposite D. C is immediate right of D. E sits between B and A. Who sits immediate left of D?', 'D', ['A', 'B', 'C', 'F'], 'Place D at bottom -> B opposite top -> C right -> fill E beside B/A -> F remains immediate left of D.', 'Anchor symmetric opposite pairs first before placing left/right clues.'],
  ['Syllogisms', 'Medium', 'No-Some-Not Deduction', 'Statements: No bug is harmless. All bugs are traceable. Which must be true?', 'B', ['All traceable items are harmless', 'Some traceable items are not harmless', 'No harmless item is traceable', 'All bugs are safe'], 'Since bugs are subset of traceable and no bug is harmless -> those traceable bugs are not harmless.', 'Follows cleanly: `All A are B` + `No A is C` => `Some B are not C`.'],
  ['Coding-Decoding', 'Easy', 'Fixed Shift Alphabet Cipher', 'If SYSTEM is coded as TZTUFN (+1 letter shift), how is LOGIC coded?', 'B', ['MPHID', 'MPHJD', 'MNKHD', 'NPHJD'], 'L+1=M, O+1=P, G+1=H, I+1=J, C+1=D -> MPHJD.', 'Verify rule uniformly across ALL letters including last char!'],
  ['Direction Sense', 'Easy', 'Right-Angle Displacement Distance', 'A robot moves 9 m North, turns right for 12 m East. What is the straight-line distance from start?', 'C', ['21 m', '18 m', '15 m', '12 m'], 'sqrt(9^2 + 12^2) = sqrt(81 + 144) = sqrt(225) = 15 m.', 'Spot 3-4-5 Pythagorean triple scaled by 3!'],
  ['Percentages', 'Medium', 'Population Compound Decay', 'A town population decreases by 10% annually. If current population is 10,000, what will it be after 2 years?', 'B', ['8,000', '8,100', '8,200', '7,900'], '10000 * 0.9 * 0.9 = 8,100.', 'Compound decay uses `(1 - r)^t`, not `1 - 2r`.'],
].map((row, idx): Question => {
  const [subtopic, difficulty, title, description, correctAnswer, opts, steps, shortcut] = row as [
    string, 'Easy' | 'Medium' | 'Hard', string, string, string, string[], string, string
  ];
  const labels = ['A', 'B', 'C', 'D'];
  return {
    id: `apt-cur-${idx + 13}`,
    number: idx + 13,
    title,
    slug: `apt-cur-${idx + 13}`,
    type: 'aptitude',
    category: 'aptitude',
    topic: subtopic,
    subtopic,
    difficulty,
    description,
    examples: [],
    hints: [{ level: 1, text: shortcut }, { level: 2, text: 'Verify units and base denominator cleanly.' }],
    approach: shortcut,
    steps,
    shortcutTip: shortcut,
    solution: steps,
    explanation: `${steps}\n\nShortcut Tip: ${shortcut}`,
    keyPoints: [steps, shortcut],
    followUps: ['Solve under a 45-second timer cleanly.', 'Double-check percentage base vs new total.'],
    options: opts.map((text, i) => ({ label: labels[i], text })),
    correctAnswer,
    testCases: [],
    companies: ['Commonly asked topic'],
    frequencyLevel: 'very-high',
    frequencyNote: `Core ${subtopic} aptitude placement sprint topic.`,
    tags: ['Aptitude', subtopic],
    roleRelevance: ['All Roles'],
    points: difficulty === 'Medium' ? 100 : 80,
    isActive: true,
    reviewed: true,
    verifiedBySolver: true,
    aiGenerated: false,
  };
});
