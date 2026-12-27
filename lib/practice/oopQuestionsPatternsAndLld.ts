import type { Question } from './questions';

export const oopPatternsAndLldQuestions: Question[] = [
  {
    id: 'oop-015',
    number: 15,
    title: 'Thread-Safe Singleton Pattern',
    slug: 'thread-safe-singleton',
    type: 'coding',
    category: 'oop',
    topic: 'Design Patterns',
    subtopic: 'Design Patterns',
    difficulty: 'Medium',
    description: `Implement a **thread-safe lazy Singleton** in Java/C++/Python. Explain double-checked locking, why \`volatile\` is mandatory, and when an enum or dependency-injected singleton is preferable.`,
    examples: [{ output: 'sameInstance=true | env=prod', explanation: 'Multiple threads calling getInstance() receive the exact same object identity.' }],
    hints: [
      { level: 1, text: 'Without volatile, instruction reordering can publish a partially constructed reference.' },
      { level: 2, text: 'Initialization-on-demand holder idiom leverages JVM classloading guarantees cleanly without synchronized overhead.' },
    ],
    approach:
      'Use either Initialization-on-demand Holder (lazy, thread-safe via class initialization lock) or Double-Checked Locking with a `volatile` instance field in Java / Meyers Singleton (`static` local) in C++11+.',
    solution:
      'Private constructor blocks direct instantiation. Holder class or `volatile` double-checked locking guarantees lazy initialization with single creation under contention. Prefer DI-managed singletons in application code to preserve mockability.',
    explanation: 'Understanding memory visibility and instruction reordering shows concurrency mastery beyond naive static fields.',
    keyPoints: [
      '`volatile` prevents instruction reordering across check-lock-allocate.',
      'Bill Pugh Holder idiom delegates synchronization to class initialization.',
      'Reflection and serialization attacks can break naive Singletons unless enum or readResolve is used.',
    ],
    followUps: [
      'Why does Java serialization break a double-checked Singleton?',
      'Why are global Singletons often considered an anti-pattern in unit testing?',
    ],
    expectedComplexity: 'O(1) time after initialization; O(1) space',
    codeSamples: {
      java: `class ConfigRegistry {
    private static volatile ConfigRegistry instance;
    private final String env = "prod";

    private ConfigRegistry() {}

    public static ConfigRegistry getInstance() {
        ConfigRegistry local = instance;
        if (local == null) {
            synchronized (ConfigRegistry.class) {
                local = instance;
                if (local == null) {
                    local = new ConfigRegistry();
                    instance = local;
                }
            }
        }
        return local;
    }

    public String getEnv() { return env; }
}

public class Main {
    public static void main(String[] args) {
        ConfigRegistry a = ConfigRegistry.getInstance();
        ConfigRegistry b = ConfigRegistry.getInstance();
        System.out.println("same=" + (a == b) + " env=" + a.getEnv());
    }
}`,
      python: `import threading

class ConfigRegistry:
    _instance = None
    _lock = threading.Lock()

    def __new__(cls):
        if cls._instance is None:
            with cls._lock:
                if cls._instance is None:
                    cls._instance = super().__new__(cls)
                    cls._instance.env = "prod"
        return cls._instance

if __name__ == "__main__":
    a = ConfigRegistry()
    b = ConfigRegistry()
    print("same=", a is b, "env=", a.env)`,
      cpp: `#include <iostream>
#include <string>

class ConfigRegistry {
    std::string env = "prod";
    ConfigRegistry() = default;
public:
    ConfigRegistry(const ConfigRegistry&) = delete;
    ConfigRegistry& operator=(const ConfigRegistry&) = delete;
    static ConfigRegistry& getInstance() {
        static ConfigRegistry instance; // Thread-safe since C++11
        return instance;
    }
    const std::string& getEnv() const { return env; }
};

int main() {
    auto& a = ConfigRegistry::getInstance();
    auto& b = ConfigRegistry::getInstance();
    std::cout << "same=" << (&a == &b) << " env=" << a.getEnv() << "\\n";
    return 0;
}`,
    },
    testCases: [],
    companies: ['Commonly asked topic'],
    frequencyLevel: 'very-high',
    frequencyNote: 'Standard concurrency + creational pattern benchmark.',
    tags: ['Design Patterns', 'Singleton', 'Concurrency'],
    roleRelevance: ['Backend Developer', 'Software Engineer', 'Systems Engineer'],
    points: 130,
  },
  {
    id: 'oop-016',
    number: 16,
    title: 'Factory Method vs Abstract Factory',
    slug: 'factory-vs-abstract-factory',
    type: 'design',
    category: 'oop',
    topic: 'Design Patterns',
    subtopic: 'Design Patterns',
    difficulty: 'Medium',
    description: `Contrast **Factory Method** and **Abstract Factory** patterns, and implement a cross-platform UI or Cloud Infrastructure kit guaranteeing consistent product families.`,
    examples: [{ output: 'AWS Queue + AWS Bucket provisioned cleanly', explanation: 'Abstract Factory enforces matching families of collaborators.' }],
    hints: [
      { level: 1, text: 'Factory Method creates ONE product via subclassing or creator method; Abstract Factory creates FAMILIES of related products.' },
      { level: 2, text: 'Abstract Factory stops callers from accidentally mixing an AWS Queue with a GCP Storage bucket.' },
    ],
    approach:
      'Model a CloudFactory interface exposing createQueue() and createStorage(), with AwsFactory and LocalFactory implementations creating cohesive families.',
    solution:
      'Factory Method defers single-object creation to subclasses/methods. Abstract Factory encapsulates an entire family of related factories behind a single interface so mismatched product combinations become impossible at compile time.',
    explanation: 'Separating object construction from consumption obeys OCP and keeps environment swaps clean.',
    keyPoints: [
      'Factory Method relies on inheritance/override to vary one product.',
      'Abstract Factory uses object composition to vary a family of coordinated products.',
      'Adding a new product to Abstract Factory requires updating the factory interface (classic ISP/OCP trade-off).',
    ],
    followUps: [
      'How does Simple Factory differ from the GoF Factory Method pattern?',
      'Which pattern pairs naturally with Abstract Factory to choose the concrete factory at startup?',
    ],
    expectedComplexity: 'O(1) factory dispatch per object creation',
    codeSamples: {
      java: `interface QueueClient { void publish(String msg); }
interface BlobClient { void put(String key); }

interface CloudFactory {
    QueueClient queue();
    BlobClient blob();
}

class AwsFactory implements CloudFactory {
    public QueueClient queue() { return msg -> System.out.println("SQS:" + msg); }
    public BlobClient blob() { return key -> System.out.println("S3:" + key); }
}

public class Main {
    public static void main(String[] args) {
        CloudFactory factory = new AwsFactory();
        factory.queue().publish("job-1");
        factory.blob().put("resume.pdf");
    }
}`,
      python: `from abc import ABC, abstractmethod

class CloudFactory(ABC):
    @abstractmethod
    def publish(self, msg: str) -> None: ...
    @abstractmethod
    def put_blob(self, key: str) -> None: ...

class AwsFactory(CloudFactory):
    def publish(self, msg: str) -> None: print(f"SQS:{msg}")
    def put_blob(self, key: str) -> None: print(f"S3:{key}")

if __name__ == "__main__":
    f = AwsFactory()
    f.publish("job-1")
    f.put_blob("resume.pdf")`,
      cpp: `#include <iostream>
#include <string>

struct QueueClient {
    virtual void publish(const std::string& msg) = 0;
    virtual ~QueueClient() = default;
};
struct SqsClient : QueueClient {
    void publish(const std::string& msg) override { std::cout << "SQS:" << msg << "\\n"; }
};
struct CloudFactory {
    virtual QueueClient* createQueue() = 0;
    virtual ~CloudFactory() = default;
};
struct AwsFactory : CloudFactory {
    QueueClient* createQueue() override { return new SqsClient(); }
};
int main() {
    AwsFactory f;
    QueueClient* q = f.createQueue();
    q->publish("job-1");
    delete q;
    return 0;
}`,
    },
    testCases: [],
    companies: ['Commonly asked topic'],
    frequencyLevel: 'very-high',
    frequencyNote: 'Asked to compare creational abstractions in backend design.',
    tags: ['Design Patterns', 'Factory', 'Abstract Factory'],
    roleRelevance: ['Backend Developer', 'Software Engineer'],
    points: 130,
  },
  {
    id: 'oop-017',
    number: 17,
    title: 'Observer Pattern (Event Pub/Sub)',
    slug: 'observer-pattern',
    type: 'coding',
    category: 'oop',
    topic: 'Design Patterns',
    subtopic: 'Design Patterns',
    difficulty: 'Medium',
    description: `Implement the **Observer Pattern** for a live Stock Ticker or Order Event bus supporting subscribe, unsubscribe, and safe broadcast notification without memory leaks.`,
    examples: [{ output: 'AlertApp notified: AAPL=195.5 | Dashboard updated: AAPL=195.5', explanation: 'Multiple observers react automatically on subject state update.' }],
    hints: [
      { level: 1, text: 'Iterate over a defensive snapshot when notifying in case a listener unsubscribes mid-callback.' },
      { level: 2, text: 'Discuss weak references / explicit unsubscribe to avoid lapsed-listener memory leaks.' },
    ],
    approach:
      'Maintain a collection of Observer callbacks on the Subject, broadcast state transitions over a snapshot copy for re-entrancy safety, and provide explicit unsubscribe.',
    solution:
      'Subject exposes attach(observer), detach(observer), and notify(event). Observers stay completely decoupled from Subject internals and can be added or removed dynamically.',
    explanation: 'Observer underpins reactive UIs, webhook dispatchers, and in-process domain events.',
    keyPoints: [
      'Decouples event producer from N independent consumers (SRP + OCP).',
      'Copy listener list before notifying or use CopyOnWriteArrayList to prevent ConcurrentModificationException.',
      'Forgetting unsubscribe causes lapsed-listener memory leaks.',
    ],
    followUps: [
      'How does in-process Observer differ from an async message broker like Kafka?',
      'Push model vs Pull model in Observer notifications — which scales better?',
    ],
    expectedComplexity: 'Attach/Detach: O(1); Notify: O(K) subscribers',
    codeSamples: {
      java: `import java.util.*;

interface StockListener { void onPrice(String symbol, double price); }

class StockTicker {
    private final List<StockListener> listeners = new ArrayList<>();
    void subscribe(StockListener l) { listeners.add(l); }
    void unsubscribe(StockListener l) { listeners.remove(l); }
    void publish(String symbol, double price) {
        for (StockListener l : new ArrayList<>(listeners)) {
            l.onPrice(symbol, price);
        }
    }
}

public class Main {
    public static void main(String[] args) {
        StockTicker ticker = new StockTicker();
        ticker.subscribe((s, p) -> System.out.println("Alert:" + s + "=" + p));
        ticker.subscribe((s, p) -> System.out.println("Chart:" + s + "=" + p));
        ticker.publish("INFY", 1520.5);
    }
}`,
      python: `class StockTicker:
    def __init__(self) -> None:
        self._listeners = []

    def subscribe(self, fn) -> None:
        self._listeners.append(fn)

    def publish(self, symbol: str, price: float) -> None:
        for fn in list(self._listeners):
            fn(symbol, price)

if __name__ == "__main__":
    ticker = StockTicker()
    ticker.subscribe(lambda s, p: print(f"Alert:{s}={p}"))
    ticker.publish("INFY", 1520.5)`,
      cpp: `#include <iostream>
#include <vector>
#include <functional>
#include <string>

class StockTicker {
    std::vector<std::function<void(const std::string&, double)>> listeners;
public:
    void subscribe(std::function<void(const std::string&, double)> fn) {
        listeners.push_back(std::move(fn));
    }
    void publish(const std::string& sym, double price) {
        for (const auto& fn : listeners) fn(sym, price);
    }
};

int main() {
    StockTicker t;
    t.subscribe([](const std::string& s, double p) { std::cout << "Alert:" << s << "=" << p << "\\n"; });
    t.publish("INFY", 1520.5);
    return 0;
}`,
    },
    testCases: [],
    companies: ['Commonly asked topic'],
    frequencyLevel: 'very-high',
    frequencyNote: 'Core behavioral pattern used in UI and event-driven systems.',
    tags: ['Design Patterns', 'Observer', 'Events'],
    roleRelevance: ['Backend Developer', 'Frontend Developer', 'Software Engineer'],
    points: 130,
  },
  {
    id: 'oop-018',
    number: 18,
    title: 'Strategy Pattern (Runtime Algorithm Swap)',
    slug: 'strategy-pattern',
    type: 'coding',
    category: 'oop',
    topic: 'Design Patterns',
    subtopic: 'Design Patterns',
    difficulty: 'Easy',
    description: `Implement a **RoutePlanner** or **PricingEngine** using the **Strategy Pattern** so sorting, discount calculation, or routing rules swap cleanly at runtime.`,
    examples: [{ output: 'Original: 1000 | Festive 20%: 800 | Flat 150: 850', explanation: 'PricingContext delegates calculation to injected DiscountStrategy.' }],
    hints: [
      { level: 1, text: 'Encapsulate each interchangeable algorithm behind one functional interface.' },
      { level: 2, text: 'Keep Strategy stateless where possible so instances can be shared safely across requests.' },
    ],
    approach:
      'Extract DiscountStrategy interface (`apply(amount)`), inject or swap it in OrderCart at runtime, and eliminate nested pricing conditionals.',
    solution:
      'Strategy encapsulates interchangeable policies behind a shared contract and composes them inside Context, directly applying OCP and composition over inheritance.',
    explanation: 'Strategy is the go-to pattern for pricing, fee tiers, eviction policies, and load-balancing selection.',
    keyPoints: [
      'Swaps algorithms cleanly at runtime without subclassing Context.',
      'Pairs with lambdas/functions when strategies only need one method.',
      'Stateless strategies are naturally thread-safe and reusable.',
    ],
    followUps: [
      'How does Strategy differ structurally from State pattern?',
      'When would you pick a Map<Key, Strategy> over Dependency Injection?',
    ],
    expectedComplexity: 'O(1) strategy invocation overhead',
    codeSamples: {
      java: `interface DiscountStrategy { double apply(double amount); }

class Cart {
    private DiscountStrategy strategy;
    Cart(DiscountStrategy s) { this.strategy = s; }
    void setStrategy(DiscountStrategy s) { this.strategy = s; }
    double checkout(double amount) { return strategy.apply(amount); }
}

public class Main {
    public static void main(String[] args) {
        Cart cart = new Cart(a -> a * 0.8);
        System.out.println("Festive=" + cart.checkout(1000));
        cart.setStrategy(a -> Math.max(0, a - 150));
        System.out.println("Flat=" + cart.checkout(1000));
    }
}`,
      python: `class Cart:
    def __init__(self, strategy) -> None:
        self.strategy = strategy

    def checkout(self, amount: float) -> float:
        return self.strategy(amount)

if __name__ == "__main__":
    cart = Cart(lambda a: a * 0.8)
    print("Festive=", cart.checkout(1000))
    cart.strategy = lambda a: max(0.0, a - 150)
    print("Flat=", cart.checkout(1000))`,
      cpp: `#include <iostream>
#include <functional>
#include <algorithm>

class Cart {
    std::function<double(double)> strategy;
public:
    explicit Cart(std::function<double(double)> s) : strategy(std::move(s)) {}
    void setStrategy(std::function<double(double)> s) { strategy = std::move(s); }
    double checkout(double amount) { return strategy(amount); }
};

int main() {
    Cart c([](double a) { return a * 0.8; });
    std::cout << c.checkout(1000) << "\\n";
    c.setStrategy([](double a) { return std::max(0.0, a - 150); });
    std::cout << c.checkout(1000) << "\\n";
    return 0;
}`,
    },
    testCases: [],
    companies: ['Commonly asked topic'],
    frequencyLevel: 'very-high',
    frequencyNote: 'Most frequently applied behavioral pattern in machine coding rounds.',
    tags: ['Design Patterns', 'Strategy', 'SOLID'],
    roleRelevance: ['Backend Developer', 'Software Engineer'],
    points: 120,
  },
  {
    id: 'oop-019',
    number: 19,
    title: 'Builder Pattern (Immutable Complex Objects)',
    slug: 'builder-pattern',
    type: 'coding',
    category: 'oop',
    topic: 'Design Patterns',
    subtopic: 'Design Patterns',
    difficulty: 'Easy',
    description: `Solve the **telescoping constructor** problem using the **Builder Pattern** to produce validated, immutable \`HttpRequest\` objects with required URL/method and optional headers/timeout.`,
    examples: [{ output: 'GET https://api.example.com timeout=5000ms', explanation: 'Builder validates fields inside build() before returning an immutable HttpRequest.' }],
    hints: [
      { level: 1, text: 'Required fields belong in the Builder constructor; optional fields have fluent chained setters.' },
      { level: 2, text: 'Validate invariants and defensively copy mutable collections inside build().' },
    ],
    approach:
      'Construct an immutable HttpRequest with a static nested Builder class enforcing mandatory arguments upfront and cross-field validation inside `build()`.',
    solution:
      'Builder isolates step-by-step configuration from final immutable state. Returning `this` from fluent methods gives readable call sites without dozens of overloaded constructors.',
    explanation: 'Using Builder yields self-documenting object assembly and guarantees partially configured instances never escape.',
    keyPoints: [
      'Eliminates unreadable telescoping constructor argument lists.',
      'Centralizes invariant validation inside build() before construction completes.',
      'Defensively copies collections so callers cannot mutate built immutable objects.',
    ],
    followUps: [
      'How do Python dataclasses with keyword-only arguments replace or complement Builders?',
      'What is a Step Builder and when do you need compile-time ordering?',
    ],
    expectedComplexity: 'O(H) for H optional headers copied on build',
    codeSamples: {
      java: `final class HttpReq {
    final String url;
    final String method;
    final int timeoutMs;

    private HttpReq(Builder b) {
        this.url = b.url;
        this.method = b.method;
        this.timeoutMs = b.timeoutMs;
    }

    static class Builder {
        private final String url;
        private String method = "GET";
        private int timeoutMs = 3000;
        Builder(String url) { this.url = url; }
        Builder method(String m) { this.method = m; return this; }
        Builder timeout(int ms) { this.timeoutMs = ms; return this; }
        HttpReq build() {
            if (timeoutMs <= 0) throw new IllegalStateException("Invalid timeout");
            return new HttpReq(this);
        }
    }
}

public class Main {
    public static void main(String[] args) {
        HttpReq req = new HttpReq.Builder("https://example.com").method("POST").timeout(5000).build();
        System.out.println(req.method + " " + req.url + " (" + req.timeoutMs + "ms)");
    }
}`,
      python: `from dataclasses import dataclass

@dataclass(frozen=True)
class HttpReq:
    url: str
    method: str = "GET"
    timeout_ms: int = 3000

    def __post_init__(self) -> None:
        if self.timeout_ms <= 0:
            raise ValueError("Invalid timeout")

if __name__ == "__main__":
    req = HttpReq(url="https://example.com", method="POST", timeout_ms=5000)
    print(req)`,
      cpp: `#include <iostream>
#include <string>

struct HttpReq {
    std::string url, method;
    int timeoutMs;
    class Builder {
        std::string url_, method_ = "GET";
        int timeout_ = 3000;
    public:
        explicit Builder(std::string u) : url_(std::move(u)) {}
        Builder& method(std::string m) { method_ = std::move(m); return *this; }
        Builder& timeout(int ms) { timeout_ = ms; return *this; }
        HttpReq build() { return HttpReq{url_, method_, timeout_}; }
    };
};

int main() {
    auto req = HttpReq::Builder("https://example.com").method("POST").timeout(5000).build();
    std::cout << req.method << " " << req.url << " (" << req.timeoutMs << "ms)\\n";
    return 0;
}`,
    },
    testCases: [],
    companies: ['Commonly asked topic'],
    frequencyLevel: 'high',
    frequencyNote: 'Frequently asked alongside immutability and clean constructors.',
    tags: ['Design Patterns', 'Builder', 'Immutability'],
    roleRelevance: ['Software Engineer', 'Backend Developer', 'Java Developer'],
    points: 110,
  },
  {
    id: 'oop-020',
    number: 20,
    title: 'Decorator Pattern (Dynamic Wrapper Composition)',
    slug: 'decorator-pattern',
    type: 'coding',
    category: 'oop',
    topic: 'Design Patterns',
    subtopic: 'Design Patterns',
    difficulty: 'Medium',
    description: `Implement a composable **DataStream** using the **Decorator Pattern** supporting layered encryption and metrics/logging wrappers around a base writer without subclass proliferation.`,
    examples: [{ output: 'Metrics[Encrypted(payload)] written', explanation: 'Wrappers implement the same DataStream contract as the wrapped target.' }],
    hints: [
      { level: 1, text: 'Both the concrete core and every decorator implement the exact same Component interface.' },
      { level: 2, text: 'Middleware chains in Express/HTTP clients are practical applications of Decorator.' },
    ],
    approach:
      'Create a DataStream interface, a RawStream core, and wrapper decorators holding a DataStream reference that transform input or measure latency before/after delegating.',
    solution:
      'Decorator preserves the exact interface while stacking orthogonal responsibilities dynamically at runtime (`new TimingStream(new EncryptedStream(new MemoryStream()))`).',
    explanation: 'Avoids rigid inheritance hierarchies by dynamically stacking behavioral layers around any stream or handler.',
    keyPoints: [
      'Decorator conforms to the wrapped component interface (transparent to callers).',
      'Order of wrapping matters (compress before encrypting, not after!).',
      'Unlike Adapter (changes interface) or Proxy (controls access), Decorator enhances behavior.',
    ],
    followUps: [
      'Why should compression precede encryption when stacking stream decorators?',
      'Contrast Decorator vs Proxy vs Adapter in one sentence each.',
    ],
    expectedComplexity: 'O(L) traversal across L stacked decorators',
    codeSamples: {
      java: `interface StreamWriter { String write(String data); }

class PlainWriter implements StreamWriter {
    public String write(String data) { return data; }
}

class EncryptedWriter implements StreamWriter {
    private final StreamWriter inner;
    EncryptedWriter(StreamWriter inner) { this.inner = inner; }
    public String write(String data) { return "ENC(" + inner.write(data) + ")"; }
}

class LoggedWriter implements StreamWriter {
    private final StreamWriter inner;
    LoggedWriter(StreamWriter inner) { this.inner = inner; }
    public String write(String data) { return "LOG[" + inner.write(data) + "]"; }
}

public class Main {
    public static void main(String[] args) {
        StreamWriter writer = new LoggedWriter(new EncryptedWriter(new PlainWriter()));
        System.out.println(writer.write("token-123"));
    }
}`,
      python: `class PlainWriter:
    def write(self, data: str) -> str:
        return data

class EncryptedWriter:
    def __init__(self, inner) -> None:
        self._inner = inner

    def write(self, data: str) -> str:
        return f"ENC({self._inner.write(data)})"

class LoggedWriter:
    def __init__(self, inner) -> None:
        self._inner = inner

    def write(self, data: str) -> str:
        return f"LOG[{self._inner.write(data)}]"

if __name__ == "__main__":
    w = LoggedWriter(EncryptedWriter(PlainWriter()))
    print(w.write("token-123"))`,
      cpp: `#include <iostream>
#include <memory>
#include <string>

struct StreamWriter {
    virtual std::string write(const std::string& data) = 0;
    virtual ~StreamWriter() = default;
};
struct PlainWriter : StreamWriter {
    std::string write(const std::string& data) override { return data; }
};
struct EncryptedWriter : StreamWriter {
    std::shared_ptr<StreamWriter> inner;
    explicit EncryptedWriter(std::shared_ptr<StreamWriter> w) : inner(std::move(w)) {}
    std::string write(const std::string& data) override { return "ENC(" + inner->write(data) + ")"; }
};
int main() {
    auto w = std::make_shared<EncryptedWriter>(std::make_shared<PlainWriter>());
    std::cout << w->write("token-123") << "\\n";
    return 0;
}`,
    },
    testCases: [],
    companies: ['Commonly asked topic'],
    frequencyLevel: 'high',
    frequencyNote: 'Asked to compare structural patterns and middleware chains.',
    tags: ['Design Patterns', 'Decorator', 'Structural'],
    roleRelevance: ['Backend Developer', 'Software Engineer'],
    points: 120,
  },
  {
    id: 'oop-021',
    number: 21,
    title: 'Adapter and Facade Patterns',
    slug: 'adapter-and-facade',
    type: 'design',
    category: 'oop',
    topic: 'Design Patterns',
    subtopic: 'Design Patterns',
    difficulty: 'Easy',
    description: `Compare **Adapter** and **Facade**: show how Adapter bridges incompatible legacy third-party interfaces, while Facade provides a unified simple entry point over multiple complex subsystems.`,
    examples: [{ output: 'LegacyPay charged 500 cents ($5.0)', explanation: 'Adapter converts dollars to legacy cents; Facade orchestrates Auth + Inventory + Payment.' }],
    hints: [
      { level: 1, text: 'Adapter translates one incompatible interface into an expected interface.' },
      { level: 2, text: 'Facade simplifies a multi-step subsystem workflow without changing underlying contracts.' },
    ],
    approach:
      'Wrap an incompatible LegacyCentsGateway with a DollarsPaymentAdapter, and place an OrderPlacementFacade above Inventory, Payment, and Notification services.',
    solution:
      'Adapter focuses on interface compatibility (1:1 translation). Facade focuses on workflow ergonomics (many subsystems simplified behind a single high-level API without forbidding direct subsystem access).',
    explanation: 'Using Adapter + Facade keeps external vendor quirks isolated from core domain logic.',
    keyPoints: [
      'Adapter translates incompatible types/units/signatures cleanly.',
      'Facade hides multi-service orchestration complexity behind one coarse API.',
      'Both protect core modules from vendor SDK changes.',
    ],
    followUps: [
      'How do Adapter and Facade protect microservices migrations (Strangler Fig pattern)?',
      'What is the difference between an Object Adapter and a Class Adapter?',
    ],
    expectedComplexity: 'O(1) wrapper translation',
    codeSamples: {
      java: `interface ModernPay { void payDollars(double dollars); }

class LegacyCentsSdk {
    void chargeCents(int cents) { System.out.println("Legacy charged " + cents + " cents"); }
}

class LegacyPayAdapter implements ModernPay {
    private final LegacyCentsSdk sdk;
    LegacyPayAdapter(LegacyCentsSdk sdk) { this.sdk = sdk; }
    public void payDollars(double dollars) { sdk.chargeCents((int) Math.round(dollars * 100)); }
}

class CheckoutFacade {
    private final ModernPay pay;
    CheckoutFacade(ModernPay pay) { this.pay = pay; }
    void placeOrder(String item, double dollars) {
        System.out.println("Reserved " + item);
        pay.payDollars(dollars);
    }
}

public class Main {
    public static void main(String[] args) {
        new CheckoutFacade(new LegacyPayAdapter(new LegacyCentsSdk())).placeOrder("Book", 12.5);
    }
}`,
      python: `class LegacyCentsSdk:
    def charge_cents(self, cents: int) -> None:
        print(f"Legacy charged {cents} cents")

class LegacyPayAdapter:
    def __init__(self, sdk: LegacyCentsSdk) -> None:
        self._sdk = sdk

    def pay_dollars(self, dollars: float) -> None:
        self._sdk.charge_cents(round(dollars * 100))

class CheckoutFacade:
    def __init__(self, pay: LegacyPayAdapter) -> None:
        self._pay = pay

    def place_order(self, item: str, dollars: float) -> None:
        print(f"Reserved {item}")
        self._pay.pay_dollars(dollars)

if __name__ == "__main__":
    CheckoutFacade(LegacyPayAdapter(LegacyCentsSdk())).place_order("Book", 12.5)`,
      cpp: `#include <iostream>
#include <cmath>
#include <string>

struct LegacyCentsSdk {
    void chargeCents(int cents) { std::cout << "Legacy charged " << cents << " cents\\n"; }
};
struct LegacyPayAdapter {
    LegacyCentsSdk& sdk;
    explicit LegacyPayAdapter(LegacyCentsSdk& s) : sdk(s) {}
    void payDollars(double dollars) { sdk.chargeCents(static_cast<int>(std::llround(dollars * 100))); }
};
int main() {
    LegacyCentsSdk sdk;
    LegacyPayAdapter adapter(sdk);
    adapter.payDollars(12.5);
    return 0;
}`,
    },
    testCases: [],
    companies: ['Commonly asked topic'],
    frequencyLevel: 'high',
    frequencyNote: 'Asked to check structural pattern clarity.',
    tags: ['Design Patterns', 'Adapter', 'Facade'],
    roleRelevance: ['Backend Developer', 'Software Engineer'],
    points: 110,
  },
  {
    id: 'oop-022',
    number: 22,
    title: 'Design a Parking Lot System',
    slug: 'design-parking-lot',
    type: 'design',
    category: 'oop',
    topic: 'Low-Level Design',
    subtopic: 'Low-Level Design',
    difficulty: 'Medium',
    description: `Design an object-oriented **Multi-Floor Parking Lot** supporting vehicle sizes (Bike, Car, Truck), slot allocation near entry gates, concurrency-safe ticketing, and pluggable hourly fee calculation.`,
    examples: [{ output: 'Parked CAR-1 in slot S1 | Exit Fee=$10.0', explanation: 'Slot assignment and FeeStrategy are cleanly decoupled.' }],
    hints: [
      { level: 1, text: 'Entities: ParkingLot, Floor, ParkingSlot(size, free), Vehicle, Ticket, PricingStrategy.' },
      { level: 2, text: 'Use synchronized/lock or atomic slot reservation to prevent double-parking at two entry gates.' },
    ],
    approach:
      'Model ParkingSlot with VehicleSize compatibility rules, an AllocationStrategy (e.g., nearest free slot), active Tickets keyed by ID, and a PricingStrategy for checkout.',
    solution:
      'Maintain per-floor/per-size available slot queues/sets for O(log N) nearest allocation, issue immutable Tickets storing entry timestamp and slot reference, atomically mark slots occupied/freed, and calculate fees via Strategy.',
    explanation: 'Separating slot matching and fee policies keeps the ParkingLot coordinator clean and extensible.',
    keyPoints: [
      'Concurrency guard prevents two entry gates assigning the same slot.',
      'Strategy pattern handles hourly, weekend, or EV charging fee tiers.',
      'O(1)/O(log N) lookup via min-heap/TreeSet per slot type beats full scanning.',
    ],
    followUps: [
      'How would you support EV spots or valet parking extensions without rewriting ParkingLot?',
      'How do you assign nearest slots when multiple entry gates operate concurrently?',
    ],
    expectedComplexity: 'O(log S) or O(1) slot allocation; O(1) exit checkout',
    codeSamples: {
      java: `import java.util.*;

enum SpotSize { SMALL, MEDIUM, LARGE }

class Spot {
    final String id;
    final SpotSize size;
    boolean occupied = false;
    Spot(String id, SpotSize size) { this.id = id; this.size = size; }
}

class Ticket {
    final String plate;
    final Spot spot;
    final long entryHour;
    Ticket(String plate, Spot spot, long entryHour) {
        this.plate = plate; this.spot = spot; this.entryHour = entryHour;
    }
}

class ParkingLot {
    private final List<Spot> spots;
    ParkingLot(List<Spot> spots) { this.spots = spots; }
    synchronized Ticket park(String plate, SpotSize needed, long hour) {
        for (Spot s : spots) {
            if (!s.occupied && s.size.ordinal() >= needed.ordinal()) {
                s.occupied = true;
                return new Ticket(plate, s, hour);
            }
        }
        throw new IllegalStateException("Parking full");
    }
    synchronized double exit(Ticket t, long exitHour) {
        t.spot.occupied = false;
        long hours = Math.max(1, exitHour - t.entryHour);
        return hours * 5.0;
    }
}

public class Main {
    public static void main(String[] args) {
        ParkingLot lot = new ParkingLot(List.of(new Spot("S1", SpotSize.MEDIUM)));
        Ticket t = lot.park("KA01-1234", SpotSize.MEDIUM, 10);
        System.out.println("Parked " + t.spot.id + " Fee=$" + lot.exit(t, 12));
    }
}`,
      python: `from enum import IntEnum

class SpotSize(IntEnum):
    SMALL = 1
    MEDIUM = 2
    LARGE = 3

class Spot:
    def __init__(self, spot_id: str, size: SpotSize) -> None:
        self.id = spot_id
        self.size = size
        self.occupied = False

class ParkingLot:
    def __init__(self, spots: list[Spot]) -> None:
        self.spots = spots

    def park(self, size: SpotSize) -> Spot:
        for s in self.spots:
            if not s.occupied and s.size >= size:
                s.occupied = True
                return s
        raise RuntimeError("Parking full")

    def leave(self, spot: Spot, hours: int) -> float:
        spot.occupied = False
        return max(1, hours) * 5.0

if __name__ == "__main__":
    lot = ParkingLot([Spot("S1", SpotSize.MEDIUM)])
    spot = lot.park(SpotSize.MEDIUM)
    print("Parked", spot.id, "Fee=", lot.leave(spot, 2))`,
      cpp: `#include <iostream>
#include <vector>
#include <string>

enum class Size { SMALL, MEDIUM, LARGE };
struct Spot { std::string id; Size size; bool occupied = false; };

int main() {
    std::vector<Spot> spots{{"S1", Size::MEDIUM, false}};
    spots[0].occupied = true;
    int fee = 2 * 5;
    spots[0].occupied = false;
    std::cout << "Parked " << spots[0].id << " Fee=$" << fee << "\\n";
    return 0;
}`,
    },
    testCases: [],
    companies: ['Commonly asked topic'],
    frequencyLevel: 'very-high',
    frequencyNote: 'Most classic Low-Level Design (LLD) machine coding problem.',
    tags: ['LLD', 'Concurrency', 'Strategy', 'OOP'],
    roleRelevance: ['SDE', 'Backend Developer', 'Software Engineer'],
    points: 150,
  },
  {
    id: 'oop-023',
    number: 23,
    title: 'Design an ATM Machine (State & Chain of Responsibility)',
    slug: 'design-atm-machine',
    type: 'design',
    category: 'oop',
    topic: 'Low-Level Design',
    subtopic: 'Low-Level Design',
    difficulty: 'Medium',
    description: `Design an **ATM System** combining the **State Pattern** (Idle, CardInserted, Authenticated) with **Chain of Responsibility** to dispense denominations (2000, 500, 100) atomically.`,
    examples: [{ output: 'Dispensed: 500x1 100x2 | State: Idle', explanation: 'Checks full availability before mutating cassette inventory.' }],
    hints: [
      { level: 1, text: 'Use State pattern so calling withdraw() while Idle fails cleanly without scattered boolean flags.' },
      { level: 2, text: 'Use two-phase validation or backtrack/clone counts before committing note withdrawal.' },
    ],
    approach:
      'Use State objects (`IdleState`, `AuthenticatedState`) to govern valid transitions and chain CashDispenser handlers from largest to smallest denomination with pre-validation before mutating cassette balances.',
    solution:
      'Chain of Responsibility cleanly splits note calculation across denominations. Validating full dispensability before updating cassette inventory prevents partial cash jams or corrupt balances.',
    explanation: 'Combining State and Chain of Responsibility isolates transition rules and hardware denomination logic.',
    keyPoints: [
      'State pattern eliminates fragile status flag conditionals.',
      'Validate total feasibility before decrementing cassette note counts.',
      'Log every transaction idempotently for crash recovery.',
    ],
    followUps: [
      'What happens if cash is dispensed physically but DB commit fails? How do ATM networks handle reconciliation?',
      'Greedy dispensing fails when notes run low (e.g., dispenses 600 using one 500 vs three 200s); how would you fix it?',
    ],
    expectedComplexity: 'O(D) where D is number of currency denominations',
    codeSamples: {
      java: `abstract class Dispenser {
    protected Dispenser next;
    void setNext(Dispenser next) { this.next = next; }
    abstract boolean canDispense(int amount, int[] counts, int idx);
}

class NoteDispenser extends Dispenser {
    private final int denom;
    NoteDispenser(int denom) { this.denom = denom; }
    boolean canDispense(int amount, int[] counts, int idx) {
        int take = Math.min(amount / denom, counts[idx]);
        int rem = amount - take * denom;
        if (rem == 0) { counts[idx] -= take; return true; }
        if (next != null && next.canDispense(rem, counts, idx + 1)) {
            counts[idx] -= take;
            return true;
        }
        return false;
    }
}

public class Main {
    public static void main(String[] args) {
        NoteDispenser d500 = new NoteDispenser(500);
        NoteDispenser d100 = new NoteDispenser(100);
        d500.setNext(d100);
        int[] stock = {2, 5}; // two 500s, five 100s
        System.out.println("Dispensed 700=" + d500.canDispense(700, stock, 0) + " left100=" + stock[1]);
    }
}`,
      python: `def dispense(amount: int, denoms: list[int], stock: dict[int, int]) -> dict[int, int] | None:
    plan: dict[int, int] = {}
    rem = amount
    for d in denoms:
        take = min(rem // d, stock.get(d, 0))
        if take > 0:
            plan[d] = take
            rem -= take * d
    if rem != 0:
        return None
    for d, cnt in plan.items():
        stock[d] -= cnt
    return plan

if __name__ == "__main__":
    stock = {500: 2, 100: 5}
    print(dispense(700, [500, 100], stock), "left:", stock)`,
      cpp: `#include <iostream>

int main() {
    int n500 = 2, n100 = 5, amt = 700;
    int take500 = std::min(amt / 500, n500);
    amt -= take500 * 500;
    int take100 = std::min(amt / 100, n100);
    amt -= take100 * 100;
    std::cout << "500x" << take500 << " 100x" << take100 << " rem=" << amt << "\\n";
    return 0;
}`,
    },
    testCases: [],
    companies: ['Commonly asked topic'],
    frequencyLevel: 'high',
    frequencyNote: 'Tests State + Chain of Responsibility + atomic transaction checks.',
    tags: ['LLD', 'State Pattern', 'Chain of Responsibility'],
    roleRelevance: ['Backend Developer', 'Software Engineer'],
    points: 150,
  },
  {
    id: 'oop-024',
    number: 24,
    title: 'Design a Library Management System',
    slug: 'design-library-management',
    type: 'design',
    category: 'oop',
    topic: 'Low-Level Design',
    subtopic: 'Low-Level Design',
    difficulty: 'Medium',
    description: `Model a **Library Management System** separating **Book (metadata)** from **BookItem (physical barcode copy)**, supporting search indexes, borrow quotas, reservations, and overdue fine calculation.`,
    examples: [{ output: 'Borrowed B1-COPY-1 | Returned fine=$2.0', explanation: 'Multiple physical BookItems point to one logical Book catalog entry.' }],
    hints: [
      { level: 1, text: 'Always distinguish logical Book (ISBN, Title) from physical BookItem (barcode, shelf, LoanStatus).' },
      { level: 2, text: 'Track active Loans and Reservation queues per Book/BookItem cleanly.' },
    ],
    approach:
      'Maintain Book catalog vs BookItem copies, Member borrow quota enforcement, Loan records with due dates, and inverted index lookup by title/author/ISBN.',
    solution:
      'Separating Book and BookItem allows clean inventory counts per title while tracking independent copy damage, rack location, and checkout history.',
    explanation: 'Entity normalization between logical metadata and physical copies avoids data duplication across LLD schemas.',
    keyPoints: [
      'Logical Book (ISBN) vs Physical BookItem (barcode) distinction is essential.',
      'Index maps give O(1) lookup by title, author, and subject.',
      'Enforce max active loans per Member atomically on checkout.',
    ],
    followUps: [
      'How do you notify the next member in the reservation FIFO queue upon return?',
      'How would you translate these classes into PostgreSQL tables with foreign keys?',
    ],
    expectedComplexity: 'O(1) barcode checkout and return; O(1) indexed search',
    codeSamples: {
      java: `import java.util.*;

class BookItem {
    final String barcode;
    final String title;
    boolean loaned = false;
    BookItem(String barcode, String title) { this.barcode = barcode; this.title = title; }
}

class Library {
    private final Map<String, BookItem> items = new HashMap<>();
    void addCopy(BookItem item) { items.put(item.barcode, item); }
    boolean checkout(String barcode) {
        BookItem item = items.get(barcode);
        if (item == null || item.loaned) return false;
        item.loaned = true;
        return true;
    }
    int returnBook(String barcode, int daysLate) {
        BookItem item = items.get(barcode);
        if (item != null) item.loaned = false;
        return Math.max(0, daysLate) * 2;
    }
}

public class Main {
    public static void main(String[] args) {
        Library lib = new Library();
        lib.addCopy(new BookItem("C1", "Clean Architecture"));
        System.out.println("Checkout=" + lib.checkout("C1") + " Fine=$" + lib.returnBook("C1", 3));
    }
}`,
      python: `class Library:
    def __init__(self) -> None:
        self.copies: dict[str, dict] = {}

    def add_copy(self, barcode: str, title: str) -> None:
        self.copies[barcode] = {"title": title, "loaned": False}

    def checkout(self, barcode: str) -> bool:
        item = self.copies.get(barcode)
        if not item or item["loaned"]:
            return False
        item["loaned"] = True
        return True

    def return_book(self, barcode: str, days_late: int) -> int:
        if barcode in self.copies:
            self.copies[barcode]["loaned"] = False
        return max(0, days_late) * 2

if __name__ == "__main__":
    lib = Library()
    lib.add_copy("C1", "Clean Architecture")
    print(lib.checkout("C1"), lib.return_book("C1", 3))`,
      cpp: `#include <iostream>
#include <unordered_map>
#include <string>

int main() {
    std::unordered_map<std::string, bool> loaned{{"C1", false}};
    loaned["C1"] = true;
    int fine = 3 * 2;
    loaned["C1"] = false;
    std::cout << "Checkout=1 Fine=$" << fine << "\\n";
    return 0;
}`,
    },
    testCases: [],
    companies: ['Commonly asked topic'],
    frequencyLevel: 'high',
    frequencyNote: 'Tests clean relational + OOP entity modeling.',
    tags: ['LLD', 'Domain Modeling', 'OOP'],
    roleRelevance: ['Backend Developer', 'Software Engineer'],
    points: 140,
  },
  {
    id: 'oop-025',
    number: 25,
    title: 'Design Tic-Tac-Toe (O(1) Win Detection)',
    slug: 'design-tic-tac-toe',
    type: 'coding',
    category: 'oop',
    topic: 'Low-Level Design',
    subtopic: 'Low-Level Design',
    difficulty: 'Medium',
    description: `Design an **N x N Tic-Tac-Toe** game engine supporting multiple players and validating moves with **O(1) time per move** win detection.`,
    examples: [{ output: 'Player 1 wins on move 5', explanation: 'Tracking per-row, per-col, diagonal, and anti-diagonal sums eliminates board scans.' }],
    hints: [
      { level: 1, text: 'Assign +1 for Player 1 and -1 for Player 2.' },
      { level: 2, text: 'A player wins if |rows[r]| == n, |cols[c]| == n, |diag| == n, or |antiDiag| == n.' },
    ],
    approach:
      'Represent moves as +1 / -1 deltas updating `rows[r]`, `cols[c]`, `diag`, and `antiDiag` counters in O(1) while validating cell emptiness on `board[r][c]`.',
    solution:
      'Maintain signed cumulative sums per row, column, and both diagonals. Updating and checking win state takes constant O(1) operations regardless of board size N.',
    explanation: 'Using signed line counters demonstrates clean separation of Board state invariants and fast game resolution.',
    keyPoints: [
      'Time per move: O(1); Space: O(N^2) for occupied board state or O(N) sums.',
      'Validate bounds, turn order, occupied cells, and post-game locked state.',
      'Track total move count to detect draws in O(1).',
    ],
    followUps: [
      'How would you generalize O(1) move tracking to 3D Tic-Tac-Toe?',
      'How would you add Undo functionality using Command or Memento?',
    ],
    expectedComplexity: 'O(1) time per move; O(N^2) space (board) or O(N) counters',
    codeSamples: {
      java: `class TicTacToe {
    private final int n;
    private final int[] rows, cols;
    private final int[][] grid;
    private int diag = 0, antiDiag = 0;

    TicTacToe(int n) {
        this.n = n;
        this.rows = new int[n];
        this.cols = new int[n];
        this.grid = new int[n][n];
    }

    int move(int r, int c, int player) {
        if (grid[r][c] != 0) throw new IllegalStateException("Cell occupied");
        grid[r][c] = player;
        int val = player == 1 ? 1 : -1;
        rows[r] += val;
        cols[c] += val;
        if (r == c) diag += val;
        if (r + c == n - 1) antiDiag += val;
        if (Math.abs(rows[r]) == n || Math.abs(cols[c]) == n ||
            Math.abs(diag) == n || Math.abs(antiDiag) == n) return player;
        return 0;
    }
}

public class Main {
    public static void main(String[] args) {
        TicTacToe game = new TicTacToe(3);
        game.move(0, 0, 1);
        game.move(1, 0, 2);
        game.move(0, 1, 1);
        game.move(1, 1, 2);
        System.out.println("Winner=" + game.move(0, 2, 1));
    }
}`,
      python: `class TicTacToe:
    def __init__(self, n: int) -> None:
        self.n = n
        self.rows = [0] * n
        self.cols = [0] * n
        self.diag = 0
        self.anti = 0

    def move(self, r: int, c: int, player: int) -> int:
        val = 1 if player == 1 else -1
        self.rows[r] += val
        self.cols[c] += val
        if r == c:
            self.diag += val
        if r + c == self.n - 1:
            self.anti += val
        if any(abs(x) == self.n for x in (self.rows[r], self.cols[c], self.diag, self.anti)):
            return player
        return 0

if __name__ == "__main__":
    g = TicTacToe(3)
    g.move(0, 0, 1); g.move(0, 1, 1)
    print("Winner=", g.move(0, 2, 1))`,
      cpp: `#include <iostream>
#include <vector>
#include <cmath>

class TicTacToe {
    int n, diag = 0, anti = 0;
    std::vector<int> rows, cols;
public:
    explicit TicTacToe(int n) : n(n), rows(n, 0), cols(n, 0) {}
    int move(int r, int c, int player) {
        int val = player == 1 ? 1 : -1;
        rows[r] += val; cols[c] += val;
        if (r == c) diag += val;
        if (r + c == n - 1) anti += val;
        if (std::abs(rows[r]) == n || std::abs(cols[c]) == n ||
            std::abs(diag) == n || std::abs(anti) == n) return player;
        return 0;
    }
};

int main() {
    TicTacToe g(3);
    g.move(0, 0, 1); g.move(0, 1, 1);
    std::cout << "Winner=" << g.move(0, 2, 1) << "\\n";
    return 0;
}`,
    },
    testCases: [],
    companies: ['Commonly asked topic'],
    frequencyLevel: 'very-high',
    frequencyNote: 'Favorite machine coding prompt testing O(1) invariant design.',
    tags: ['LLD', 'Matrix', 'O(1) Optimization'],
    roleRelevance: ['SDE', 'Software Engineer'],
    points: 140,
  },
  {
    id: 'oop-026',
    number: 26,
    title: 'Design an LRU Cache',
    slug: 'design-lru-cache',
    type: 'coding',
    category: 'oop',
    topic: 'Low-Level Design',
    subtopic: 'Low-Level Design',
    difficulty: 'Medium',
    description: `Design and implement a **Least Recently Used (LRU) Cache** with **O(1)** \`get(key)\` and \`put(key, value)\` operations using a HashMap + Doubly Linked List with dummy head/tail sentinels.`,
    examples: [{ output: 'get(1)=10 | get(2)=-1 (evicted)', explanation: 'Accessing key 1 refreshes recency before key 2 gets evicted at capacity=2.' }],
    hints: [
      { level: 1, text: 'HashMap gives O(1) node lookup; Doubly Linked List gives O(1) move-to-front and tail eviction.' },
      { level: 2, text: 'Dummy head and tail sentinel nodes eliminate null edge cases during insert/remove.' },
    ],
    approach:
      'Store key -> Node in an unordered map. Maintain nodes ordered by recency between dummy `head` (most recent) and dummy `tail` (least recent). Every get/put moves the touched node right after `head`, evicting `tail.prev` when capacity overflows.',
    solution:
      'HashMap + sentinel Doubly Linked List ensures strict O(1) worst-case complexity for get, put, and eviction without edge-case branches.',
    explanation: 'Sentinel nodes simplify pointer manipulation and keep concurrency locking localized.',
    keyPoints: [
      'Always remove from HashMap AND unlink from Doubly Linked List on eviction.',
      'Sentinels eliminate null checks on head/tail boundaries.',
      'Wrap with ReadWriteLock or sharded buckets if making thread-safe.',
    ],
    followUps: [
      'How would you evolve this into an O(1) LFU (Least Frequently Used) Cache?',
      'How do you reduce lock contention in a multi-threaded LRU cache (lock striping)?',
    ],
    expectedComplexity: 'O(1) time for get & put; O(capacity) space',
    codeSamples: {
      java: `import java.util.*;

class LRUCache {
    static class Node {
        int key, val;
        Node prev, next;
        Node(int k, int v) { key = k; val = v; }
    }
    private final int cap;
    private final Map<Integer, Node> map = new HashMap<>();
    private final Node head = new Node(0, 0), tail = new Node(0, 0);

    LRUCache(int capacity) {
        this.cap = capacity;
        head.next = tail; tail.prev = head;
    }

    private void remove(Node n) {
        n.prev.next = n.next;
        n.next.prev = n.prev;
    }
    private void insertFront(Node n) {
        n.next = head.next; n.prev = head;
        head.next.prev = n; head.next = n;
    }

    int get(int key) {
        Node n = map.get(key);
        if (n == null) return -1;
        remove(n); insertFront(n);
        return n.val;
    }

    void put(int key, int val) {
        if (map.containsKey(key)) remove(map.get(key));
        Node n = new Node(key, val);
        map.put(key, n); insertFront(n);
        if (map.size() > cap) {
            Node lru = tail.prev;
            remove(lru); map.remove(lru.key);
        }
    }
}

public class Main {
    public static void main(String[] args) {
        LRUCache cache = new LRUCache(2);
        cache.put(1, 10); cache.put(2, 20);
        cache.get(1);
        cache.put(3, 30);
        System.out.println("get(1)=" + cache.get(1) + " get(2)=" + cache.get(2));
    }
}`,
      python: `from collections import OrderedDict

class LRUCache:
    def __init__(self, capacity: int) -> None:
        self.cap = capacity
        self.data: OrderedDict[int, int] = OrderedDict()

    def get(self, key: int) -> int:
        if key not in self.data:
            return -1
        self.data.move_to_end(key)
        return self.data[key]

    def put(self, key: int, val: int) -> None:
        if key in self.data:
            self.data.move_to_end(key)
        self.data[key] = val
        if len(self.data) > self.cap:
            self.data.popitem(last=False)

if __name__ == "__main__":
    c = LRUCache(2)
    c.put(1, 10); c.put(2, 20); c.get(1); c.put(3, 30)
    print(c.get(1), c.get(2))`,
      cpp: `#include <iostream>
#include <list>
#include <unordered_map>

class LRUCache {
    int cap;
    std::list<std::pair<int, int>> dq;
    std::unordered_map<int, decltype(dq)::iterator> mp;
public:
    explicit LRUCache(int c) : cap(c) {}
    int get(int k) {
        if (!mp.count(k)) return -1;
        dq.splice(dq.begin(), dq, mp[k]);
        return mp[k]->second;
    }
    void put(int k, int v) {
        if (mp.count(k)) { dq.erase(mp[k]); }
        dq.push_front({k, v});
        mp[k] = dq.begin();
        if (static_cast<int>(mp.size()) > cap) {
            mp.erase(dq.back().first);
            dq.pop_back();
        }
    }
};

int main() {
    LRUCache c(2);
    c.put(1, 10); c.put(2, 20); c.get(1); c.put(3, 30);
    std::cout << "get(1)=" << c.get(1) << " get(2)=" << c.get(2) << "\\n";
    return 0;
}`,
    },
    testCases: [],
    companies: ['Commonly asked topic'],
    frequencyLevel: 'very-high',
    frequencyNote: 'One of the highest-frequency coding + LLD questions across all tiers.',
    tags: ['LLD', 'Cache', 'HashMap', 'Doubly Linked List'],
    roleRelevance: ['SDE', 'Backend Developer', 'Software Engineer'],
    points: 150,
  },
  {
    id: 'oop-027',
    number: 27,
    title: 'Design an Elevator System (SCAN / LOOK Scheduling)',
    slug: 'design-elevator-system',
    type: 'design',
    category: 'oop',
    topic: 'Low-Level Design',
    subtopic: 'Low-Level Design',
    difficulty: 'Hard',
    description: `Design a multi-car **Elevator Control System** with external/internal requests, car states (UP, DOWN, IDLE), capacity constraints, and a **SCAN / LOOK** dispatcher that minimizes wait times.`,
    examples: [{ output: 'Dispatched Elevator-1 to floor 5 (same-direction pass)', explanation: 'LOOK picks up intermediate same-direction calls without reversing.' }],
    hints: [
      { level: 1, text: 'Separate DispatchStrategy (which elevator handles an external button press) from single-car LOOK movement.' },
      { level: 2, text: 'Use a min-heap for upward stops and max-heap for downward stops per elevator car.' },
    ],
    approach:
      'Represent each ElevatorCar with currentFloor, Direction, upStops (min-heap), and downStops (max-heap). Dispatcher scores active elevators giving priority to cars moving toward the floor in the requested direction.',
    solution:
      'Two priority heaps per car model LOOK scheduling cleanly: complete all requests in the current travel direction before switching heaps. Dispatcher selects the closest eligible car.',
    explanation: 'Priority queues avoid sorting stop lists repeatedly and prevent starvation across busy floors.',
    keyPoints: [
      'LOOK reverses as soon as no more requests remain ahead (avoids wasted travel to top/bottom floor like naive SCAN).',
      'Pending opposite-direction requests queue cleanly until sweep turnaround.',
      'Dispatcher uses Strategy pattern so Shortest-Seek or Zone-based policies swap easily.',
    ],
    followUps: [
      'How do you guarantee a high floor isn\'t starved under continuous low-floor traffic?',
      'How would you model VIP/Maintenance override states cleanly?',
    ],
    expectedComplexity: 'O(E) car dispatch selection; O(log F) stop insertion per elevator',
    codeSamples: {
      java: `import java.util.*;

enum Dir { UP, DOWN, IDLE }

class ElevatorCar {
    final int id;
    int floor = 0;
    Dir dir = Dir.IDLE;
    final PriorityQueue<Integer> upStops = new PriorityQueue<>();
    final PriorityQueue<Integer> downStops = new PriorityQueue<>(Collections.reverseOrder());

    ElevatorCar(int id) { this.id = id; }

    void request(int target) {
        if (target >= floor) upStops.offer(target);
        else downStops.offer(target);
        if (dir == Dir.IDLE) dir = target >= floor ? Dir.UP : Dir.DOWN;
    }

    void step() {
        if (dir == Dir.UP && !upStops.isEmpty()) {
            floor = upStops.poll();
            if (upStops.isEmpty()) dir = downStops.isEmpty() ? Dir.IDLE : Dir.DOWN;
        } else if (dir == Dir.DOWN && !downStops.isEmpty()) {
            floor = downStops.poll();
            if (downStops.isEmpty()) dir = upStops.isEmpty() ? Dir.IDLE : Dir.UP;
        }
    }
}

public class Main {
    public static void main(String[] args) {
        ElevatorCar car = new ElevatorCar(1);
        car.request(5); car.request(3);
        car.step();
        System.out.println("Car arrived at floor " + car.floor + " dir=" + car.dir);
    }
}`,
      python: `import heapq

class ElevatorCar:
    def __init__(self, car_id: int) -> None:
        self.id = car_id
        self.floor = 0
        self.up_stops: list[int] = []

    def request(self, target: int) -> None:
        heapq.heappush(self.up_stops, target)

    def step(self) -> int:
        if self.up_stops:
            self.floor = heapq.heappop(self.up_stops)
        return self.floor

if __name__ == "__main__":
    car = ElevatorCar(1)
    car.request(5); car.request(3)
    print("Arrived floor:", car.step())`,
      cpp: `#include <iostream>
#include <queue>
#include <vector>

int main() {
    std::priority_queue<int, std::vector<int>, std::greater<int>> upStops;
    upStops.push(5); upStops.push(3);
    int arrived = upStops.top(); upStops.pop();
    std::cout << "Car arrived at floor " << arrived << "\\n";
    return 0;
}`,
    },
    testCases: [],
    companies: ['Commonly asked topic'],
    frequencyLevel: 'very-high',
    frequencyNote: 'Tests concurrency, state transitions, and scheduling tradeoffs.',
    tags: ['LLD', 'Scheduling', 'PriorityQueue', 'State Machine'],
    roleRelevance: ['Backend Developer', 'SDE', 'Systems Engineer'],
    points: 180,
  },
  {
    id: 'oop-028',
    number: 28,
    title: 'Design a Movie Ticket Booking System (with Seat Locking)',
    slug: 'design-movie-ticket-booking',
    type: 'design',
    category: 'oop',
    topic: 'Low-Level Design',
    subtopic: 'Low-Level Design',
    difficulty: 'Hard',
    description: `Design an online **Movie Ticket Booking** system preventing double-booking when two users select the same seat concurrently, using temporary **TTL seat locks** during payment checkout.`,
    examples: [{ output: 'User1 locked A1=true | User2 locked A1=false | Confirmed booking', explanation: 'Temporary HOLD expires automatically if payment does not finish.' }],
    hints: [
      { level: 1, text: 'Seat states: AVAILABLE -> HELD (expiresAt) -> BOOKED.' },
      { level: 2, text: 'Compare in-memory synchronized/versioned seat locks vs distributed Redis/DB optimistic locking (`version`).' },
    ],
    approach:
      'Represent each ShowSeat with status + `lockOwner` + `lockExpiresAt` (seconds/epoch). Acquire lock atomically only if status is AVAILABLE or lock has expired; confirm permanently only if caller still holds a valid non-expired lock.',
    solution:
      'Use temporary TTL-based optimistic/pessimistic locks so seats aren\'t stranded when shoppers abandon payment carts. Transition atomically from HELD to BOOKED on verified payment webhook.',
    explanation: 'Preventing double-booking under flash sale spikes is the central challenge of ticketing LLD/HLD.',
    keyPoints: [
      'Model ShowSeat separately from static physical ScreenSeat (same seat exists across multiple showtimes).',
      'Always compare `lockOwner` + `now < lockExpiresAt` on confirmation.',
      'Reap or lazily expire stale holds without needing heavy cron sweeps.',
    ],
    followUps: [
      'How would you scale seat locking across multiple backend pods using Redis or PostgreSQL?',
      'What happens if a user\'s payment succeeds 1 second AFTER their lock expired?',
    ],
    expectedComplexity: 'O(K) atomic lock acquisition for K selected seats',
    codeSamples: {
      java: `import java.util.*;

enum SeatStatus { AVAILABLE, HELD, BOOKED }

class ShowSeat {
    final String seatId;
    SeatStatus status = SeatStatus.AVAILABLE;
    String holder;
    long expiresAtMs;
    ShowSeat(String id) { this.seatId = id; }
}

class BookingManager {
    synchronized boolean holdSeat(ShowSeat seat, String user, long nowMs, long ttlMs) {
        if (seat.status == SeatStatus.BOOKED) return false;
        if (seat.status == SeatStatus.HELD && nowMs < seat.expiresAtMs && !user.equals(seat.holder)) {
            return false;
        }
        seat.status = SeatStatus.HELD;
        seat.holder = user;
        seat.expiresAtMs = nowMs + ttlMs;
        return true;
    }
    synchronized boolean confirmSeat(ShowSeat seat, String user, long nowMs) {
        if (seat.status == SeatStatus.HELD && user.equals(seat.holder) && nowMs <= seat.expiresAtMs) {
            seat.status = SeatStatus.BOOKED;
            return true;
        }
        return false;
    }
}

public class Main {
    public static void main(String[] args) {
        ShowSeat a1 = new ShowSeat("A1");
        BookingManager mgr = new BookingManager();
        boolean u1 = mgr.holdSeat(a1, "user1", 1000, 30000);
        boolean u2 = mgr.holdSeat(a1, "user2", 2000, 30000);
        boolean ok = mgr.confirmSeat(a1, "user1", 5000);
        System.out.println("u1=" + u1 + " u2=" + u2 + " confirmed=" + ok);
    }
}`,
      python: `class ShowSeat:
    def __init__(self, seat_id: str) -> None:
        self.seat_id = seat_id
        self.status = "AVAILABLE"
        self.holder = None
        self.expires_at = 0

    def hold(self, user: str, now: int, ttl: int) -> bool:
        if self.status == "BOOKED":
            return False
        if self.status == "HELD" and now < self.expires_at and self.holder != user:
            return False
        self.status, self.holder, self.expires_at = "HELD", user, now + ttl
        return True

    def confirm(self, user: str, now: int) -> bool:
        if self.status == "HELD" and self.holder == user and now <= self.expires_at:
            self.status = "BOOKED"
            return True
        return False

if __name__ == "__main__":
    seat = ShowSeat("A1")
    print(seat.hold("u1", 10, 60), seat.hold("u2", 20, 60), seat.confirm("u1", 25))`,
      cpp: `#include <iostream>
#include <string>

struct ShowSeat {
    std::string status = "AVAILABLE", holder;
    long long expiresAt = 0;
    bool hold(const std::string& user, long long now, long long ttl) {
        if (status == "BOOKED") return false;
        if (status == "HELD" && now < expiresAt && holder != user) return false;
        status = "HELD"; holder = user; expiresAt = now + ttl;
        return true;
    }
};

int main() {
    ShowSeat a1;
    std::cout << "u1=" << a1.hold("u1", 10, 60) << " u2=" << a1.hold("u2", 20, 60) << "\\n";
    return 0;
}`,
    },
    testCases: [],
    companies: ['Commonly asked topic'],
    frequencyLevel: 'very-high',
    frequencyNote: 'Signature LLD concurrency question evaluating TTL holds and locking.',
    tags: ['LLD', 'Concurrency', 'Locking', 'Ticketing'],
    roleRelevance: ['Backend Developer', 'SDE', 'Full Stack Developer'],
    points: 180,
  },
];
