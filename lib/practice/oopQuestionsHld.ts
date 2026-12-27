import type { Question } from './questions';

export const oopHldQuestions: Question[] = [
  {
    id: 'oop-029',
    number: 29,
    title: 'Design a URL Shortener',
    slug: 'design-url-shortener',
    type: 'design',
    category: 'oop',
    topic: 'High-Level Design',
    subtopic: 'High-Level Design',
    difficulty: 'Medium',
    description: `Architect a highly available **URL Shortener** (like TinyURL) supporting 100M daily reads: Base62 key generation, collision handling, HTTP 301 vs 302 redirects, read caching, and click analytics.`,
    examples: [{ output: 'id=125 -> code=cb', explanation: 'Monotonic counter + Base62 encoding produces compact collision-free slugs.' }],
    hints: [
      { level: 1, text: 'Compute 62^7 ≈ 3.5 trillion combinations for 7-character Base62 slugs.' },
      { level: 2, text: '301 Moved Permanently caches in browsers (reduces server load); 302 Found routes through servers to count every click.' },
    ],
    approach:
      'Estimate read:write ratio (~100:1). Use pre-allocated ID ranges (Key Generation Service or sharded sequences) converted via Base62 instead of hash-and-retry, fronted by Redis read-through cache and horizontal stateless redirect workers.',
    solution:
      'Combine pre-allocated counter blocks (or Snowflake-style IDs) with Base62 encoding for zero-collision writes. Serve hot redirects from Redis in sub-5ms and stream click events asynchronously via Kafka to analytics storage.',
    explanation: 'Understanding Base62 math, redirect status codes, and read-heavy caching demonstrates solid HLD fundamentals.',
    keyPoints: [
      '62^7 = 3.52T unique short codes fits decades of volume in 7 ASCII chars.',
      'Use HTTP 302 when click analytics accuracy matters; HTTP 301 for edge cacheability.',
      'Decouple analytics writes asynchronously so redirect latency stays under 10ms.',
    ],
    followUps: [
      'Why prefer pre-allocated ID counter blocks over MD5 hashing + collision checks?',
      'How do you expire links automatically and reclaim unused custom aliases?',
    ],
    expectedComplexity: 'O(L) Base62 encoding (L <= 11); O(1) cached redirect lookup',
    codeSamples: {
      java: `class Base62 {
    private static final String ALPHABET = "0123456789abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ";
    static String encode(long num) {
        if (num == 0) return "0";
        StringBuilder sb = new StringBuilder();
        while (num > 0) {
            sb.append(ALPHABET.charAt((int) (num % 62)));
            num /= 62;
        }
        return sb.reverse().toString();
    }
}

public class Main {
    public static void main(String[] args) {
        System.out.println("id=125 -> " + Base62.encode(125));
    }
}`,
      python: `ALPHABET = "0123456789abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ"

def encode_base62(num: int) -> str:
    if num == 0:
        return "0"
    out = []
    while num > 0:
        out.append(ALPHABET[num % 62])
        num //= 62
    return "".join(reversed(out))

if __name__ == "__main__":
    print("id=125 ->", encode_base62(125))`,
      cpp: `#include <iostream>
#include <string>
#include <algorithm>

std::string encodeBase62(long long num) {
    const std::string alpha = "0123456789abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ";
    if (num == 0) return "0";
    std::string res;
    while (num > 0) {
        res.push_back(alpha[num % 62]);
        num /= 62;
    }
    std::reverse(res.begin(), res.end());
    return res;
}

int main() {
    std::cout << "id=125 -> " << encodeBase62(125) << "\\n";
    return 0;
}`,
    },
    testCases: [],
    companies: ['Commonly asked topic'],
    frequencyLevel: 'very-high',
    frequencyNote: 'Standard HLD entry question covering hashing, caching, and capacity estimation.',
    tags: ['HLD', 'Base62', 'Caching', 'Scalability'],
    roleRelevance: ['Backend Developer', 'SDE', 'Full Stack Developer'],
    points: 150,
  },
  {
    id: 'oop-030',
    number: 30,
    title: 'Design a Rate Limiter (Token Bucket & Sliding Window)',
    slug: 'design-rate-limiter',
    type: 'design',
    category: 'oop',
    topic: 'High-Level Design',
    subtopic: 'High-Level Design',
    difficulty: 'Medium',
    description: `Compare **Token Bucket**, **Leaky Bucket**, **Fixed Window Counter**, and **Sliding Window Log** rate limiters, and implement a thread-safe Token Bucket + distributed Redis Lua design.`,
    examples: [{ output: 'Req1=true Req2=true Req3=false (rate limited)', explanation: 'Token bucket allows controlled bursts up to capacity while bounding average rate.' }],
    hints: [
      { level: 1, text: 'Fixed Window suffers from 2x boundary burst spikes at window edges.' },
      { level: 2, text: 'In distributed API gateways, use atomic Redis Lua scripts so read-refill-decrement cannot race.' },
    ],
    approach:
      'Compare memory footprint vs burst tolerance across algorithms. Implement lazy Token Bucket refill (`tokens += elapsed * rate`) and explain how a Redis Lua script keeps check-and-decrement atomic across gateway instances.',
    solution:
      'Token Bucket balances O(1) memory per key with burst tolerance. Distributed deployments store `(tokens, lastRefillTs)` in Redis executed atomically via Lua script, returning HTTP 429 + `Retry-After`.',
    explanation: 'Rate limiters shield downstream databases from traffic spikes, scrapers, and noisy neighbors.',
    keyPoints: [
      'Token Bucket: O(1) state, permits controlled bursts.',
      'Sliding Window Counter approximates accuracy with two counters and minimal RAM.',
      'Return HTTP 429 Too Many Requests with Retry-After and X-RateLimit-Remaining headers.',
    ],
    followUps: [
      'Should the rate limiter fail-open or fail-closed if Redis goes briefly unreachable?',
      'How do you rate-limit per user vs per API key across multi-region clusters?',
    ],
    expectedComplexity: 'O(1) time and O(1) memory per client key',
    codeSamples: {
      java: `class TokenBucket {
    private final double capacity;
    private final double refillPerSec;
    private double tokens;
    private long lastTsSec;

    TokenBucket(double capacity, double refillPerSec, long nowSec) {
        this.capacity = capacity;
        this.refillPerSec = refillPerSec;
        this.tokens = capacity;
        this.lastTsSec = nowSec;
    }

    synchronized boolean allow(long nowSec) {
        double elapsed = Math.max(0, nowSec - lastTsSec);
        tokens = Math.min(capacity, tokens + elapsed * refillPerSec);
        lastTsSec = nowSec;
        if (tokens >= 1.0) {
            tokens -= 1.0;
            return true;
        }
        return false;
    }
}

public class Main {
    public static void main(String[] args) {
        TokenBucket tb = new TokenBucket(2, 1, 100);
        System.out.println(tb.allow(100) + " " + tb.allow(100) + " " + tb.allow(100) + " " + tb.allow(101));
    }
}`,
      python: `class TokenBucket:
    def __init__(self, capacity: float, refill_per_sec: float, now_sec: float) -> None:
        self.capacity = capacity
        self.rate = refill_per_sec
        self.tokens = capacity
        self.last_ts = now_sec

    def allow(self, now_sec: float) -> bool:
        elapsed = max(0.0, now_sec - self.last_ts)
        self.tokens = min(self.capacity, self.tokens + elapsed * self.rate)
        self.last_ts = now_sec
        if self.tokens >= 1.0:
            self.tokens -= 1.0
            return True
        return False

if __name__ == "__main__":
    tb = TokenBucket(2, 1, 100)
    print(tb.allow(100), tb.allow(100), tb.allow(100), tb.allow(101))`,
      cpp: `#include <iostream>
#include <algorithm>

class TokenBucket {
    double cap, rate, tokens;
    long long lastSec;
public:
    TokenBucket(double c, double r, long long now) : cap(c), rate(r), tokens(c), lastSec(now) {}
    bool allow(long long now) {
        tokens = std::min(cap, tokens + std::max(0LL, now - lastSec) * rate);
        lastSec = now;
        if (tokens >= 1.0) { tokens -= 1.0; return true; }
        return false;
    }
};

int main() {
    TokenBucket tb(2, 1, 100);
    std::cout << tb.allow(100) << " " << tb.allow(100) << " " << tb.allow(100) << " " << tb.allow(101) << "\\n";
    return 0;
}`,
    },
    testCases: [],
    companies: ['Commonly asked topic'],
    frequencyLevel: 'very-high',
    frequencyNote: 'Core infrastructure component asked in API & backend design interviews.',
    tags: ['HLD', 'Rate Limiter', 'Token Bucket', 'Redis'],
    roleRelevance: ['Backend Developer', 'SDE', 'DevOps Engineer'],
    points: 160,
  },
  {
    id: 'oop-031',
    number: 31,
    title: 'Load Balancing Algorithms',
    slug: 'load-balancing-algorithms',
    type: 'design',
    category: 'oop',
    topic: 'High-Level Design',
    subtopic: 'High-Level Design',
    difficulty: 'Medium',
    description: `Explain **Round Robin**, **Weighted Round Robin**, **Least Connections**, and **IP Hash** load balancing alongside **Layer-4 vs Layer-7** trade-offs and active health checks.`,
    examples: [{ output: 'Selected nodes: s1, s2, s1 (Weighted 2:1)', explanation: 'Smooth weighted round robin distributes traffic proportionally without clumping.' }],
    hints: [
      { level: 1, text: 'Layer-4 inspects TCP/IP packets cleanly at high throughput; Layer-7 understands HTTP paths/headers/cookies.' },
      { level: 2, text: 'When request processing times vary widely (e.g., AI inference vs cached GET), Least Connections beats plain Round Robin.' },
    ],
    approach:
      'Map algorithm selection to workload characteristics (homogeneous vs heterogeneous capacity, uniform vs variable latency, sticky cache locality) and combine with active/passive circuit-breaker health checks.',
    solution:
      'Use Weighted Round Robin for mixed hardware sizes, Least Connections for long-lived or uneven requests, and Power-of-Two-Choices (`P2C`) at high scale to avoid O(N) scanning and herd effects.',
    explanation: 'Load balancers provide horizontal scaling, zero-downtime rolling deploys, and automatic unhealthy-node isolation.',
    keyPoints: [
      'L4 passes raw TCP connections rapidly; L7 supports TLS termination, URL routing, and header inspection.',
      'Smooth Weighted Round Robin avoids sending 5 consecutive hits to a heavy node.',
      'Always drain connections gracefully during Kubernetes/autoscaling scale-down.',
    ],
    followUps: [
      'What is Power of Two Choices (P2C) and why do Envoy/NGINX use it?',
      'How do you achieve high availability for the Load Balancer itself (DNS / Anycast / Active-Passive VIP)?',
    ],
    expectedComplexity: 'O(1) Round Robin; O(1) P2C vs O(N) Least Connections',
    codeSamples: {
      java: `import java.util.*;

class WeightedNode {
    final String name;
    final int weight;
    int currentWeight = 0;
    WeightedNode(String name, int weight) { this.name = name; this.weight = weight; }
}

class SmoothWeightedBalancer {
    private final List<WeightedNode> nodes;
    SmoothWeightedBalancer(List<WeightedNode> nodes) { this.nodes = nodes; }
    String nextNode() {
        int total = 0;
        WeightedNode best = null;
        for (WeightedNode n : nodes) {
            n.currentWeight += n.weight;
            total += n.weight;
            if (best == null || n.currentWeight > best.currentWeight) best = n;
        }
        best.currentWeight -= total;
        return best.name;
    }
}

public class Main {
    public static void main(String[] args) {
        SmoothWeightedBalancer lb = new SmoothWeightedBalancer(
            List.of(new WeightedNode("s1", 2), new WeightedNode("s2", 1))
        );
        System.out.println(lb.nextNode() + "," + lb.nextNode() + "," + lb.nextNode());
    }
}`,
      python: `class WeightedNode:
    def __init__(self, name: str, weight: int) -> None:
        self.name = name
        self.weight = weight
        self.cur = 0

def next_node(nodes: list[WeightedNode]) -> str:
    total = 0
    best = nodes[0]
    for n in nodes:
        n.cur += n.weight
        total += n.weight
        if n.cur > best.cur:
            best = n
    best.cur -= total
    return best.name

if __name__ == "__main__":
    nodes = [WeightedNode("s1", 2), WeightedNode("s2", 1)]
    print([next_node(nodes) for _ in range(3)])`,
      cpp: `#include <iostream>
#include <vector>
#include <string>

struct Node { std::string name; int weight, cur = 0; };

std::string nextNode(std::vector<Node>& nodes) {
    int total = 0;
    Node* best = &nodes[0];
    for (auto& n : nodes) {
        n.cur += n.weight;
        total += n.weight;
        if (n.cur > best->cur) best = &n;
    }
    best->cur -= total;
    return best->name;
}

int main() {
    std::vector<Node> nodes{{"s1", 2}, {"s2", 1}};
    std::cout << nextNode(nodes) << "," << nextNode(nodes) << "," << nextNode(nodes) << "\\n";
    return 0;
}`,
    },
    testCases: [],
    companies: ['Commonly asked topic'],
    frequencyLevel: 'very-high',
    frequencyNote: 'Essential networking & distributed systems topic.',
    tags: ['HLD', 'Load Balancing', 'Networking', 'High Availability'],
    roleRelevance: ['Backend Developer', 'DevOps Engineer', 'SDE'],
    points: 140,
  },
  {
    id: 'oop-032',
    number: 32,
    title: 'Caching Strategies (Cache-Aside, Write-Through, Write-Behind)',
    slug: 'caching-strategies',
    type: 'design',
    category: 'oop',
    topic: 'High-Level Design',
    subtopic: 'High-Level Design',
    difficulty: 'Medium',
    description: `Compare **Cache-Aside (Lazy Loading)**, **Read-Through**, **Write-Through**, and **Write-Behind (Write-Back)** caching, along with mitigations for **Cache Stampede**, **Penetration**, and **Avalanche**.`,
    examples: [{ output: 'miss->DB(42) | hit->cache(42)', explanation: 'Cache-Aside populates Redis only on demand and sets a bounded TTL.' }],
    hints: [
      { level: 1, text: 'Write-Behind buffers DB writes in cache for extreme throughput but risks data loss on node crash.' },
      { level: 2, text: 'Prevent stampedes with singleflight/request coalescing and jittered TTLs.' },
    ],
    approach:
      'Match pattern to consistency vs write latency requirements, then layer production defenses: Bloom filter for missing keys (penetration), singleflight lock for hot expired keys (stampede), and randomized TTL jitter (avalanche).',
    solution:
      'Cache-Aside is the flexible default (read cache -> fallback DB -> populate with TTL; invalidate on write). Write-Through keeps cache strongly aligned at write-latency cost. Write-Behind batches DB flushes asynchronously when eventual durability is acceptable.',
    explanation: 'Caching mistakes cause stale reads or cascading DB outages under stampedes; knowing failure mitigations separates production readiness from theory.',
    keyPoints: [
      'Cache-Aside resiliently degrades to DB if cache crashes.',
      'Add +/- 10-20% TTL jitter to stop synchronized expiry avalanches.',
      'Use singleflight mutexes or probabilistic early refresh for hot key stampedes.',
    ],
    followUps: [
      'Why is deleting the cache key on DB update generally safer than writing the new value blindly?',
      'How does a Bloom filter prevent cache penetration attacks?',
    ],
    expectedComplexity: 'O(1) cache hit/miss dispatch',
    codeSamples: {
      java: `import java.util.*;

class CacheAsideStore {
    private final Map<String, String> cache = new HashMap<>();
    private final Map<String, String> db = Map.of("user:1", "Kiran");

    String getUser(String id) {
        if (cache.containsKey(id)) return "CACHE:" + cache.get(id);
        String val = db.get(id);
        if (val != null) cache.put(id, val);
        return "DB:" + val;
    }
    void updateInvalidate(String id) { cache.remove(id); }
}

public class Main {
    public static void main(String[] args) {
        CacheAsideStore s = new CacheAsideStore();
        System.out.println(s.getUser("user:1") + " -> " + s.getUser("user:1"));
    }
}`,
      python: `class CacheAsideStore:
    def __init__(self) -> None:
        self.cache: dict[str, str] = {}
        self.db = {"user:1": "Kiran"}

    def get_user(self, uid: str) -> str:
        if uid in self.cache:
            return f"CACHE:{self.cache[uid]}"
        val = self.db.get(uid)
        if val is not None:
            self.cache[uid] = val
        return f"DB:{val}"

if __name__ == "__main__":
    s = CacheAsideStore()
    print(s.get_user("user:1"), "->", s.get_user("user:1"))`,
      cpp: `#include <iostream>
#include <unordered_map>
#include <string>

int main() {
    std::unordered_map<std::string, std::string> db{{"u1", "Kiran"}}, cache;
    auto get = [&](const std::string& id) -> std::string {
        if (cache.count(id)) return "CACHE:" + cache[id];
        cache[id] = db[id];
        return "DB:" + cache[id];
    };
    std::cout << get("u1") << " -> " << get("u1") << "\\n";
    return 0;
}`,
    },
    testCases: [],
    companies: ['Commonly asked topic'],
    frequencyLevel: 'very-high',
    frequencyNote: 'Frequently tested in backend scalability and Redis interviews.',
    tags: ['HLD', 'Caching', 'Redis', 'Resilience'],
    roleRelevance: ['Backend Developer', 'SDE', 'Full Stack Developer'],
    points: 150,
  },
  {
    id: 'oop-033',
    number: 33,
    title: 'Database Sharding & SQL vs NoSQL Trade-offs',
    slug: 'database-sharding-sql-nosql',
    type: 'design',
    category: 'oop',
    topic: 'High-Level Design',
    subtopic: 'High-Level Design',
    difficulty: 'Hard',
    description: `Explain horizontal **sharding strategies** (Range, Hash, Directory), picking an effective **shard key**, cross-shard join headaches, celebrity/hotspot mitigation, and when to choose **SQL vs NoSQL**.`,
    examples: [{ output: 'Shard(order_99) = shard-2', explanation: 'Uniform hash routing spreads write throughput evenly across shards.' }],
    hints: [
      { level: 1, text: 'Range sharding eases range queries cleanly but creates hot spots on monotonically increasing timestamps/IDs.' },
      { level: 2, text: 'Ask first: do you need multi-row ACID joins/transactions or massive horizontal write partitioning?' },
    ],
    approach:
      'Start with read replicas & vertical scaling before sharding. Compare Hash vs Range vs Directory sharding, evaluate high-cardinality shard keys, and contrast relational ACID guarantees against wide-column/document horizontal scale.',
    solution:
      'Choose SQL for strict ACID multi-entity invariants and ad-hoc joins; choose NoSQL (key-value/wide-column/document) for high write throughput, shard-local access patterns, or flexible schemas. Avoid hot shards by hashing high-cardinality keys (`user_id` or salted composite keys).',
    explanation: 'Sharding adds operational complexity (cross-shard transactions, resharding), so understanding when and how to partition prevents premature complexity.',
    keyPoints: [
      'A good shard key has high cardinality, even distribution, and aligns with query filters.',
      'Cross-shard joins become slow application scatter-gather operations.',
      'Salting (`key#rand(0..K)`) splits celebrity hot-keys across multiple partitions.',
    ],
    followUps: [
      'What is the difference between Read Replicas (vertical read scaling) and Sharding (horizontal write/data scaling)?',
      'How do secondary global indexes work across sharded tables?',
    ],
    expectedComplexity: 'O(1) shard routing for single-shard point queries',
    codeSamples: {
      java: `class ShardRouter {
    private final int shardCount;
    ShardRouter(int shardCount) { this.shardCount = shardCount; }
    int shardFor(String tenantId) {
        return Math.floorMod(tenantId.hashCode(), shardCount);
    }
}

public class Main {
    public static void main(String[] args) {
        ShardRouter router = new ShardRouter(4);
        System.out.println("tenant-42 -> shard-" + router.shardFor("tenant-42"));
    }
}`,
      python: `import zlib

def shard_for(tenant_id: str, shard_count: int) -> int:
    return zlib.crc32(tenant_id.encode()) % shard_count

if __name__ == "__main__":
    print("tenant-42 -> shard-", shard_for("tenant-42", 4), sep="")`,
      cpp: `#include <iostream>
#include <string>
#include <functional>

int main() {
    std::string tenant = "tenant-42";
    size_t shard = std::hash<std::string>{}(tenant) % 4;
    std::cout << tenant << " -> shard-" << shard << "\\n";
    return 0;
}`,
    },
    testCases: [],
    companies: ['Commonly asked topic'],
    frequencyLevel: 'very-high',
    frequencyNote: 'Crucial storage architecture question in HLD interviews.',
    tags: ['HLD', 'Sharding', 'Databases', 'SQL', 'NoSQL'],
    roleRelevance: ['Backend Developer', 'SDE', 'Data Engineer'],
    points: 170,
  },
  {
    id: 'oop-034',
    number: 34,
    title: 'Consistent Hashing (Virtual Nodes)',
    slug: 'consistent-hashing',
    type: 'coding',
    category: 'oop',
    topic: 'High-Level Design',
    subtopic: 'High-Level Design',
    difficulty: 'Hard',
    description: `Why does \`hash(key) % N\` fail when nodes scale up/down? Implement a **Consistent Hashing Ring** with **Virtual Nodes (vnodes)** so adding or removing a node moves only ~1/N keys.`,
    examples: [{ output: 'key_abc -> node-B (uniformly balanced across vnodes)', explanation: 'Adding node-D steals keys proportionally without global cache invalidation.' }],
    hints: [
      { level: 1, text: 'Hash both server IDs and keys onto a circular 32-bit ring `[0, 2^32 - 1]`, walking clockwise via ceilingEntry / lower_bound.' },
      { level: 2, text: 'Assign V virtual nodes per physical server so load variance stays low even with few servers.' },
    ],
    approach:
      'Store virtual node positions (`serverId#v0..vK`) inside a sorted TreeMap / BST keyed by hash value. Lookup finds `ceilingEntry(hash(key))` wrapping around to `firstEntry()` when past the maximum node.',
    solution:
      'Consistent hashing limits key movement upon node churn to O(K/N) instead of near 100%, while virtual nodes smooth distribution and support weighted hardware capacities.',
    explanation: 'Powers distributed caches, Dynamo-style storage clusters, and stateful connection routing.',
    keyPoints: [
      'Naive modulo rehashing invalidates nearly every key when N changes.',
      'TreeMap / sorted array + binary search routes keys in O(log(N * V)).',
      '100-200 virtual nodes per host eliminates skewed ring arcs.',
    ],
    followUps: [
      'How do weighted physical servers work inside a virtual-node ring?',
      'What happens to replication factor R (e.g., Cassandra N=3)? Walk clockwise to distinct physical nodes!',
    ],
    expectedComplexity: 'O(log(N * V)) routing; O(V * log(N * V)) node add/remove',
    codeSamples: {
      java: `import java.util.*;

class ConsistentHashRing {
    private final TreeMap<Integer, String> ring = new TreeMap<>();
    private final int vnodes;
    ConsistentHashRing(int vnodes) { this.vnodes = vnodes; }

    private int hash(String key) {
        int h = key.hashCode();
        return h ^ (h >>> 16);
    }

    void addNode(String node) {
        for (int i = 0; i < vnodes; i++) {
            ring.put(hash(node + "#" + i), node);
        }
    }

    String getNode(String key) {
        if (ring.isEmpty()) return null;
        Map.Entry<Integer, String> entry = ring.ceilingEntry(hash(key));
        return (entry != null ? entry : ring.firstEntry()).getValue();
    }
}

public class Main {
    public static void main(String[] args) {
        ConsistentHashRing r = new ConsistentHashRing(50);
        r.addNode("node-A"); r.addNode("node-B"); r.addNode("node-C");
        System.out.println("session_9 -> " + r.getNode("session_9"));
    }
}`,
      python: `import bisect, zlib

class ConsistentHashRing:
    def __init__(self, vnodes: int = 50) -> None:
        self.vnodes = vnodes
        self.keys: list[int] = []
        self.nodes: dict[int, str] = {}

    def _hash(self, s: str) -> int:
        return zlib.crc32(s.encode())

    def add_node(self, node: str) -> None:
        for i in range(self.vnodes):
            h = self._hash(f"{node}#{i}")
            if h not in self.nodes:
                bisect.insort(self.keys, h)
                self.nodes[h] = node

    def get_node(self, key: str) -> str:
        idx = bisect.bisect_left(self.keys, self._hash(key))
        if idx == len(self.keys):
            idx = 0
        return self.nodes[self.keys[idx]]

if __name__ == "__main__":
    ring = ConsistentHashRing(50)
    for n in ("node-A", "node-B", "node-C"):
        ring.add_node(n)
    print("session_9 ->", ring.get_node("session_9"))`,
      cpp: `#include <iostream>
#include <map>
#include <string>
#include <functional>

class HashRing {
    std::map<size_t, std::string> ring;
public:
    void addNode(const std::string& node, int vnodes = 50) {
        for (int i = 0; i < vnodes; ++i) {
            ring[std::hash<std::string>{}(node + "#" + std::to_string(i))] = node;
        }
    }
    std::string getNode(const std::string& key) {
        size_t h = std::hash<std::string>{}(key);
        auto it = ring.lower_bound(h);
        if (it == ring.end()) it = ring.begin();
        return it->second;
    }
};

int main() {
    HashRing r;
    r.addNode("node-A"); r.addNode("node-B");
    std::cout << "session_9 -> " << r.getNode("session_9") << "\\n";
    return 0;
}`,
    },
    testCases: [],
    companies: ['Commonly asked topic'],
    frequencyLevel: 'very-high',
    frequencyNote: 'Signature distributed systems & HLD algorithm problem.',
    tags: ['HLD', 'Consistent Hashing', 'Distributed Systems'],
    roleRelevance: ['Backend Developer', 'SDE', 'Systems Engineer'],
    points: 180,
  },
  {
    id: 'oop-035',
    number: 35,
    title: 'Design a Notification Service (Multi-Channel & Retries)',
    slug: 'design-notification-service',
    type: 'design',
    category: 'oop',
    topic: 'High-Level Design',
    subtopic: 'High-Level Design',
    difficulty: 'Medium',
    description: `Architect a scalable **Notification Platform** handling Email, SMS, and Push channels: user preference opt-outs, priority queues (OTP vs marketing), idempotency keys, exponential backoff retries, and Dead-Letter Queues.`,
    examples: [{ output: 'Dispatched OTP via SMS (attempt=1) | Skipped marketing (opted-out)', explanation: 'Priority lanes stop promotional blasts from delaying critical OTP delivery.' }],
    hints: [
      { level: 1, text: 'Never share a single queue for 2FA OTPs and 10M marketing emails — use separate priority topics!' },
      { level: 2, text: 'Use idempotency keys so retries after network timeouts do not spam users twice.' },
    ],
    approach:
      'Ingest events via Notification API -> validate preferences & rate caps -> route by priority/channel to Kafka topics -> channel workers send with exponential backoff + jitter -> route exhausted failures to a DLQ.',
    solution:
      'Separate ingestion, preference evaluation, prioritized channel queues, and idempotent vendor workers so spikes in marketing blasts never starve OTP delivery and transient provider outages recover gracefully.',
    explanation: 'Combines async messaging, multi-tenant rate control, and reliability primitives.',
    keyPoints: [
      'Separate high-priority (OTP/alerts) and bulk (promotional) queues.',
      'Idempotency key (`notification_id`) prevents duplicate delivery during retries.',
      'Dead-Letter Queue isolates poison payloads after max retry budget.',
    ],
    followUps: [
      'How do you respect per-user quiet hours cleanly across time zones?',
      'How do you handle a primary SMS vendor outage automatically?',
    ],
    expectedComplexity: 'O(1) queue enqueue and idempotency lookup',
    codeSamples: {
      java: `import java.util.*;

class NotificationDispatcher {
    private final Set<String> sentKeys = new HashSet<>();
    String sendWithIdempotency(String idempotencyKey, String channel, String msg) {
        if (!sentKeys.add(idempotencyKey)) return "SKIPPED_DUPLICATE";
        return "DISPATCHED[" + channel + "]:" + msg;
    }
}

public class Main {
    public static void main(String[] args) {
        NotificationDispatcher nd = new NotificationDispatcher();
        System.out.println(nd.sendWithIdempotency("otp-91", "SMS", "Code 4829"));
        System.out.println(nd.sendWithIdempotency("otp-91", "SMS", "Code 4829"));
    }
}`,
      python: `class NotificationDispatcher:
    def __init__(self) -> None:
        self.sent_keys: set[str] = set()

    def send_once(self, key: str, channel: str, msg: str) -> str:
        if key in self.sent_keys:
            return "SKIPPED_DUPLICATE"
        self.sent_keys.add(key)
        return f"DISPATCHED[{channel}]:{msg}"

if __name__ == "__main__":
    nd = NotificationDispatcher()
    print(nd.send_once("otp-91", "SMS", "Code 4829"))
    print(nd.send_once("otp-91", "SMS", "Code 4829"))`,
      cpp: `#include <iostream>
#include <unordered_set>
#include <string>

int main() {
    std::unordered_set<std::string> seen;
    auto send = [&](const std::string& key, const std::string& msg) {
        if (!seen.insert(key).second) return std::string("SKIPPED_DUPLICATE");
        return "DISPATCHED:" + msg;
    };
    std::cout << send("otp-91", "4829") << "\\n" << send("otp-91", "4829") << "\\n";
    return 0;
}`,
    },
    testCases: [],
    companies: ['Commonly asked topic'],
    frequencyLevel: 'high',
    frequencyNote: 'Asked to test async queues, idempotency, and retry design.',
    tags: ['HLD', 'Queues', 'Idempotency', 'Reliability'],
    roleRelevance: ['Backend Developer', 'SDE', 'Full Stack Developer'],
    points: 150,
  },
  {
    id: 'oop-036',
    number: 36,
    title: 'Design a News Feed / Social Timeline (Fan-out Hybrid)',
    slug: 'design-news-feed',
    type: 'design',
    category: 'oop',
    topic: 'High-Level Design',
    subtopic: 'High-Level Design',
    difficulty: 'Hard',
    description: `Design a social **News Feed** contrasting **Fan-out on Write (Push)** vs **Fan-out on Read (Pull)**, explaining why production timelines use a **Hybrid** model for normal users vs high-follower celebrities.`,
    examples: [{ output: 'Feed for u1 merged: [celebrity-post-9, friend-post-5]', explanation: 'Precomputed friend timeline merges on read with followed celebrity posts.' }],
    hints: [
      { level: 1, text: 'Push takes O(F) write work — disastrous for a celebrity with 20M followers!' },
      { level: 2, text: 'Hybrid merges precomputed push-cache entries with on-read pulls for celebrities the user follows.' },
    ],
    approach:
      'Use Push (fan-out-on-write into Redis sorted sets capped at top N post IDs) for ordinary authors so reads finish in O(1), and Pull-on-read + k-way merge for authors exceeding a follower threshold (e.g., >10K followers).',
    solution:
      'Hybrid Fan-out keeps feed reads under 50ms without triggering write amplification storms on celebrity posts. Store only post IDs + cursor scores in Redis feed caches and hydrate post bodies separately.',
    explanation: 'Balancing read vs write amplification with hybrid push/pull is a classic system-scale pattern.',
    keyPoints: [
      'Push optimizes reads (O(1) fetch) at the cost of write amplification.',
      'Pull eliminates massive fan-out spikes at the cost of heavier read merges.',
      'Paginate feeds with cursor pagination (timestamp/Snowflake ID) rather than SQL OFFSET.',
    ],
    followUps: [
      'Why does cursor-based pagination beat OFFSET/LIMIT on live feeds?',
      'How do you hydrate likes/comments/privacy checks without causing N+1 queries?',
    ],
    expectedComplexity: 'O(1) push-feed read + O(C log K) merge for C followed celebrities',
    codeSamples: {
      java: `import java.util.*;

class HybridFeed {
    private final Map<String, List<Integer>> precomputedFeed = new HashMap<>();
    private final Map<String, List<Integer>> celebrityPosts = new HashMap<>();

    void addPushPost(String follower, int postId) {
        precomputedFeed.computeIfAbsent(follower, k -> new ArrayList<>()).add(postId);
    }
    void addCelebrityPost(String celeb, int postId) {
        celebrityPosts.computeIfAbsent(celeb, k -> new ArrayList<>()).add(postId);
    }
    List<Integer> readFeed(String user, List<String> followedCelebs) {
        List<Integer> merged = new ArrayList<>(precomputedFeed.getOrDefault(user, List.of()));
        for (String c : followedCelebs) {
            merged.addAll(celebrityPosts.getOrDefault(c, List.of()));
        }
        merged.sort(Collections.reverseOrder());
        return merged;
    }
}

public class Main {
    public static void main(String[] args) {
        HybridFeed hf = new HybridFeed();
        hf.addPushPost("u1", 5);
        hf.addCelebrityPost("celebA", 9);
        System.out.println("Feed=" + hf.readFeed("u1", List.of("celebA")));
    }
}`,
      python: `def merge_feed(pushed: list[int], celeb_posts: list[list[int]]) -> list[int]:
    merged = list(pushed)
    for posts in celeb_posts:
        merged.extend(posts)
    return sorted(merged, reverse=True)

if __name__ == "__main__":
    print("Feed=", merge_feed([5, 2], [[9, 4]]))`,
      cpp: `#include <iostream>
#include <vector>
#include <algorithm>

int main() {
    std::vector<int> feed{5, 2, 9, 4};
    std::sort(feed.rbegin(), feed.rend());
    for (int id : feed) std::cout << id << " ";
    std::cout << "\\n";
    return 0;
}`,
    },
    testCases: [],
    companies: ['Commonly asked topic'],
    frequencyLevel: 'very-high',
    frequencyNote: 'Tests push vs pull trade-offs, Redis feeds, and cursor pagination.',
    tags: ['HLD', 'Fan-out', 'Feeds', 'Caching'],
    roleRelevance: ['Backend Developer', 'SDE', 'Full Stack Developer'],
    points: 180,
  },
];
