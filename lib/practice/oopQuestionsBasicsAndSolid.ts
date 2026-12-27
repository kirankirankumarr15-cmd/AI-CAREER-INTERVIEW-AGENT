import type { Question } from './questions';

export const oopBasicsAndSolidQuestions: Question[] = [
  {
    id: 'oop-001',
    number: 1,
    title: 'SOLID Principles Explained',
    slug: 'solid-principles',
    type: 'conceptual',
    category: 'oop',
    topic: 'SOLID',
    subtopic: 'SOLID',
    difficulty: 'Medium',
    description: `Explain the **5 SOLID principles** of object-oriented design.\n\nFor each principle:\n- State its core rule cleanly\n- Identify a common anti-pattern that violates it\n- Provide a refactored object-oriented solution`,
    examples: [
      {
        output: 'Notification sent via Email: Order confirmed',
        explanation: 'OrderProcessor delegates to NotificationSender abstraction (DIP + OCP + SRP).',
      },
    ],
    hints: [
      { level: 1, text: 'S=Single Responsibility, O=Open/Closed, L=Liskov Substitution, I=Interface Segregation, D=Dependency Inversion.' },
      { level: 2, text: 'Look for classes handling persistence, business logic, and I/O together to spot SRP & DIP issues.' },
      { level: 3, text: 'Replace growing if/else type checks with polymorphic interfaces for OCP and LSP.' },
    ],
    approach:
      'Treat SOLID as five lenses for managing change: keep each unit cohesive (SRP), extend via abstractions instead of editing tested branches (OCP), preserve parent behavioral contracts in subtypes (LSP), keep interfaces client-focused (ISP), and inject abstractions into high-level policy modules (DIP).',
    solution: `S — Single Responsibility Principle: Separate business orchestration from transport/persistence.\nO — Open/Closed Principle: Introduce a stable interface so new variants implement it rather than editing central conditionals.\nL — Liskov Substitution Principle: Every implementation must honor preconditions, postconditions, and invariants.\nI — Interface Segregation Principle: Prefer small role interfaces over bloated kitchen-sink contracts.\nD — Dependency Inversion Principle: High-level modules depend on interfaces injected via constructor.`,
    explanation:
      'SOLID principles localize change impact so adding new capabilities rarely breaks existing modules and enables fast unit testing with lightweight doubles.',
    keyPoints: [
      'SRP limits reasons to change per module to a single actor/responsibility.',
      'OCP relies on stable abstractions and polymorphism instead of modifying switches.',
      'LSP guarantees behavioral substitutability without surprise exceptions.',
      'ISP shields callers from unused methods and unnecessary recompilation.',
      'DIP decouples business policy from low-level database or HTTP drivers.',
    ],
    followUps: [
      'When can strict adherence to SRP/ISP over-fragment a small codebase?',
      'How do OCP and DIP work together when introducing a Strategy pattern?',
    ],
    expectedComplexity: 'Conceptual Design — Zero runtime overhead for interfaces; O(1) dispatch',
    codeSamples: {
      java: `interface MessageChannel {
    void send(String message);
}

class EmailChannel implements MessageChannel {
    public void send(String message) {
        System.out.println("Email sent: " + message);
    }
}

class OrderNotifier {
    private final MessageChannel channel;
    OrderNotifier(MessageChannel channel) {
        this.channel = channel;
    }
    void notifyCustomer(String orderId) {
        channel.send("Order " + orderId + " confirmed");
    }
}

public class Main {
    public static void main(String[] args) {
        OrderNotifier notifier = new OrderNotifier(new EmailChannel());
        notifier.notifyCustomer("ORD-42");
    }
}`,
      python: `from abc import ABC, abstractmethod

class MessageChannel(ABC):
    @abstractmethod
    def send(self, message: str) -> None: ...

class EmailChannel(MessageChannel):
    def send(self, message: str) -> None:
        print(f"Email sent: {message}")

class OrderNotifier:
    def __init__(self, channel: MessageChannel) -> None:
        self._channel = channel

    def notify_customer(self, order_id: str) -> None:
        self._channel.send(f"Order {order_id} confirmed")

if __name__ == "__main__":
    OrderNotifier(EmailChannel()).notify_customer("ORD-42")`,
      cpp: `#include <iostream>
#include <memory>
#include <string>

struct MessageChannel {
    virtual void send(const std::string& message) = 0;
    virtual ~MessageChannel() = default;
};

struct EmailChannel : MessageChannel {
    void send(const std::string& message) override {
        std::cout << "Email sent: " << message << "\\n";
    }
};

class OrderNotifier {
    std::shared_ptr<MessageChannel> channel;
public:
    explicit OrderNotifier(std::shared_ptr<MessageChannel> ch) : channel(std::move(ch)) {}
    void notifyCustomer(const std::string& orderId) {
        channel->send("Order " + orderId + " confirmed");
    }
};

int main() {
    OrderNotifier notifier(std::make_shared<EmailChannel>());
    notifier.notifyCustomer("ORD-42");
    return 0;
}`,
    },
    starterCode: {
      java: `interface MessageChannel {\n    void send(String message);\n}\n\npublic class Main {\n    public static void main(String[] args) {\n        // Refactor OrderNotifier using SOLID\n    }\n}`,
      python: `class OrderNotifier:\n    pass`,
      cpp: `#include <iostream>\nint main() { return 0; }`,
    },
    testCases: [],
    companies: ['Commonly asked topic'],
    frequencyLevel: 'very-high',
    frequencyNote: 'Core object-oriented architecture question asked across SWE and SDE-1 interviews.',
    tags: ['SOLID', 'OOP', 'Clean Architecture'],
    roleRelevance: ['Backend Developer', 'Software Engineer', 'Full Stack Developer', 'SDE'],
    points: 150,
  },
  {
    id: 'oop-002',
    number: 2,
    title: 'Four Pillars of OOP with Real Examples',
    slug: 'four-pillars-of-oop',
    type: 'conceptual',
    category: 'oop',
    topic: 'OOP Basics',
    subtopic: 'OOP Basics',
    difficulty: 'Easy',
    description: `Explain **Encapsulation**, **Abstraction**, **Inheritance**, and **Polymorphism** using a cohesive real-world domain model such as a banking or payment system.`,
    examples: [
      { output: 'Balance: 850.0 | Paid via UPI', explanation: 'Private balance enforces invariants; PaymentMethod dispatches dynamically.' },
    ],
    hints: [
      { level: 1, text: 'Separate Encapsulation (hiding state + invariant guards) from Abstraction (exposing essential behavior).' },
      { level: 2, text: 'Show how a base Account or PaymentMethod enables polymorphic invocation.' },
    ],
    approach:
      'Model a BankAccount class keeping balance private behind deposit/withdraw checks (Encapsulation), an abstract PaymentProcessor exposing only pay(amount) (Abstraction), specialized CreditCard/UPI subclasses sharing audit logging (Inheritance), and a checkout loop calling pay() on the parent type (Polymorphism).',
    solution:
      '1. Encapsulation bundles data and validation methods so callers cannot corrupt balance.\n2. Abstraction hides gateway handshake protocols behind pay(amount).\n3. Inheritance reuses shared transaction ID generation.\n4. Polymorphism lets checkout process any subtype identically.',
    explanation: 'The four pillars work together to enforce data invariants, suppress accidental complexity, reuse safe contracts, and enable pluggable extensions.',
    keyPoints: [
      'Encapsulation protects object invariants via private fields and validated mutators.',
      'Abstraction defines what an object does while hiding internal implementation details.',
      'Inheritance expresses strict is-a reuse and should stay shallow.',
      'Polymorphism enables one interface to drive multiple concrete behaviors at runtime.',
    ],
    followUps: [
      'How do Encapsulation and Abstraction differ conceptually?',
      'When does Inheritance become harmful compared to Composition?',
    ],
    expectedComplexity: 'Conceptual — O(1) method dispatch via vtable',
    codeSamples: {
      java: `abstract class PaymentMethod {
    abstract void pay(double amount);
}

class UpiPayment extends PaymentMethod {
    void pay(double amount) {
        System.out.println("Paid " + amount + " via UPI");
    }
}

class BankAccount {
    private double balance;
    BankAccount(double initial) { this.balance = initial; }
    void withdraw(double amount) {
        if (amount > 0 && amount <= balance) {
            balance -= amount;
        }
    }
    double getBalance() { return balance; }
}

public class Main {
    public static void main(String[] args) {
        BankAccount acc = new BankAccount(1000);
        acc.withdraw(150);
        PaymentMethod pm = new UpiPayment();
        pm.pay(150);
        System.out.println("Remaining: " + acc.getBalance());
    }
}`,
      python: `from abc import ABC, abstractmethod

class PaymentMethod(ABC):
    @abstractmethod
    def pay(self, amount: float) -> None: ...

class UpiPayment(PaymentMethod):
    def pay(self, amount: float) -> None:
        print(f"Paid {amount} via UPI")

class BankAccount:
    def __init__(self, initial: float) -> None:
        self.__balance = initial

    def withdraw(self, amount: float) -> None:
        if 0 < amount <= self.__balance:
            self.__balance -= amount

    def get_balance(self) -> float:
        return self.__balance

if __name__ == "__main__":
    acc = BankAccount(1000)
    acc.withdraw(150)
    UpiPayment().pay(150)
    print("Remaining:", acc.get_balance())`,
      cpp: `#include <iostream>

struct PaymentMethod {
    virtual void pay(double amount) = 0;
    virtual ~PaymentMethod() = default;
};

struct UpiPayment : PaymentMethod {
    void pay(double amount) override {
        std::cout << "Paid " << amount << " via UPI\\n";
    }
};

class BankAccount {
    double balance;
public:
    explicit BankAccount(double initial) : balance(initial) {}
    void withdraw(double amount) {
        if (amount > 0 && amount <= balance) balance -= amount;
    }
    double getBalance() const { return balance; }
};

int main() {
    BankAccount acc(1000);
    acc.withdraw(150);
    UpiPayment upi;
    PaymentMethod& pm = upi;
    pm.pay(150);
    std::cout << "Remaining: " << acc.getBalance() << "\\n";
    return 0;
}`,
    },
    testCases: [],
    companies: ['Commonly asked topic'],
    frequencyLevel: 'very-high',
    frequencyNote: 'Standard screening topic for fresher and entry-level engineering interviews.',
    tags: ['OOP', 'Encapsulation', 'Abstraction', 'Polymorphism', 'Inheritance'],
    roleRelevance: ['Software Engineer', 'Backend Developer', 'Full Stack Developer'],
    points: 100,
  },
  {
    id: 'oop-003',
    number: 3,
    title: 'Method Overloading vs Method Overriding',
    slug: 'overloading-vs-overriding',
    type: 'conceptual',
    category: 'oop',
    topic: 'OOP Basics',
    subtopic: 'OOP Basics',
    difficulty: 'Easy',
    description: `Compare **method overloading** and **method overriding** across binding time, parameter signatures, return types, static/private methods, and exception contracts.`,
    examples: [{ output: 'Log(int): 5 | Subclass custom message', explanation: 'Overloading resolves at compile time; overriding resolves dynamically via runtime instance type.' }],
    hints: [
      { level: 1, text: 'Overloading differs by parameter list in the same scope; overriding replaces an inherited signature.' },
      { level: 2, text: 'Can static or private methods be overridden? Explain method hiding instead.' },
    ],
    approach:
      'Contrast static resolution using declared reference + argument types (overloading) against dynamic vtable lookup using the actual heap object type (overriding). Explicitly note method hiding for static methods.',
    solution:
      'Overloading uses identical method names with distinct parameter lists (compile-time polymorphism). Overriding preserves the exact parameter list in a subclass to customize behavior at runtime (dynamic dispatch). Static methods cannot be overridden — redefining them hides the parent method.',
    explanation: 'Understanding static vs dynamic resolution prevents subtle bugs when passing subclass instances typed as parent references.',
    keyPoints: [
      'Overloading requires different parameter count, types, or order — return type alone cannot overload.',
      'Overriding supports covariant return types and cannot narrow access visibility.',
      'Private, static, and final methods cannot be overridden dynamically.',
    ],
    followUps: [
      'What are covariant return types in Java or C++?',
      'What happens when overloading meets autoboxing and varargs?',
    ],
    expectedComplexity: 'Overloading: compile time; Overriding: O(1) runtime vtable dispatch',
    codeSamples: {
      java: `class Logger {
    void log(String msg) { System.out.println("Base: " + msg); }
    void log(int code) { System.out.println("Code: " + code); }
}

class JsonLogger extends Logger {
    @Override
    void log(String msg) { System.out.println("{\\"msg\\":\\"" + msg + "\\"}"); }
}

public class Main {
    public static void main(String[] args) {
        Logger l = new JsonLogger();
        l.log(200);
        l.log("started");
    }
}`,
      python: `class Logger:
    def log(self, value) -> None:
        if isinstance(value, int):
            print(f"Code: {value}")
        else:
            print(f"Base: {value}")

class JsonLogger(Logger):
    def log(self, value) -> None:
        if isinstance(value, int):
            super().log(value)
        else:
            print(f'{{"msg":"{value}"}}')

if __name__ == "__main__":
    logger: Logger = JsonLogger()
    logger.log(200)
    logger.log("started")`,
      cpp: `#include <iostream>
#include <string>

struct Logger {
    virtual void log(const std::string& msg) { std::cout << "Base: " << msg << "\\n"; }
    void log(int code) { std::cout << "Code: " << code << "\\n"; }
    virtual ~Logger() = default;
};

struct JsonLogger : Logger {
    void log(const std::string& msg) override {
        std::cout << "{\\"msg\\":\\"" << msg << "\\"}\\n";
    }
};

int main() {
    JsonLogger jl;
    Logger& ref = jl;
    ref.log(200);
    ref.log(std::string("started"));
    return 0;
}`,
    },
    testCases: [],
    companies: ['Commonly asked topic'],
    frequencyLevel: 'high',
    frequencyNote: 'Frequently tested with tricky overload-vs-override snippets.',
    tags: ['OOP', 'Polymorphism', 'Overloading', 'Overriding'],
    roleRelevance: ['Software Engineer', 'Java Developer', 'Backend Developer'],
    points: 100,
  },
  {
    id: 'oop-004',
    number: 4,
    title: 'Abstract Class vs Interface',
    slug: 'abstract-class-vs-interface',
    type: 'conceptual',
    category: 'oop',
    topic: 'OOP Basics',
    subtopic: 'OOP Basics',
    difficulty: 'Easy',
    description: `When should you model a contract using an **abstract class** versus an **interface**? Compare state, constructors, multiple inheritance, default methods, and evolutionary compatibility.`,
    examples: [{ output: 'Streaming job completed in 2ms', explanation: 'Runnable interface defines capability; AbstractJob holds shared timing state.' }],
    hints: [
      { level: 1, text: 'Focus on shared mutable state & template lifecycle vs pure capability contracts.' },
      { level: 2, text: 'Remember a class implements many interfaces but extends one abstract base in single-inheritance languages.' },
    ],
    approach:
      'Use interfaces for behavioral capabilities shared across unrelated hierarchies (Comparable, Retryable). Use abstract classes when closely related subtypes share fields, constructors, or Template Method lifecycle hooks.',
    solution:
      'Abstract classes can hold instance fields, constructors, and protected helpers, but restrict single-inheritance chains. Interfaces define capability contracts implementable by unrelated classes and support multiple inheritance of type without diamond state ambiguity.',
    explanation: 'Choosing interfaces at boundaries preserves flexibility while abstract classes eliminate duplicated boilerplate inside related subclasses.',
    keyPoints: [
      'Interfaces represent can-do capabilities; abstract classes represent is-a partial implementations.',
      'Abstract classes may define constructors and non-final instance state.',
      'Prefer interfaces at module boundaries so test doubles stay lightweight.',
    ],
    followUps: [
      'How do Java default methods affect the diamond problem?',
      'In C++, how does a pure abstract class differ from a Java interface?',
    ],
    expectedComplexity: 'Conceptual Architecture Trade-off',
    codeSamples: {
      java: `interface Exportable {
    String export();
}

abstract class BaseReport implements Exportable {
    protected final String title;
    BaseReport(String title) { this.title = title; }
    String header() { return "== " + title + " == "; }
}

class CsvReport extends BaseReport {
    CsvReport(String title) { super(title); }
    public String export() { return header() + "row1,row2"; }
}

public class Main {
    public static void main(String[] args) {
        Exportable r = new CsvReport("Q4 Metrics");
        System.out.println(r.export());
    }
}`,
      python: `from abc import ABC, abstractmethod

class Exportable(ABC):
    @abstractmethod
    def export(self) -> str: ...

class BaseReport(Exportable):
    def __init__(self, title: str) -> None:
        self._title = title

    def header(self) -> str:
        return f"== {self._title} == "

class CsvReport(BaseReport):
    def export(self) -> str:
        return self.header() + "row1,row2"

if __name__ == "__main__":
    print(CsvReport("Q4 Metrics").export())`,
      cpp: `#include <iostream>
#include <string>

struct Exportable {
    virtual std::string exportData() = 0;
    virtual ~Exportable() = default;
};

class BaseReport : public Exportable {
protected:
    std::string title;
public:
    explicit BaseReport(std::string t) : title(std::move(t)) {}
    std::string header() const { return "== " + title + " == "; }
};

struct CsvReport : BaseReport {
    explicit CsvReport(std::string t) : BaseReport(std::move(t)) {}
    std::string exportData() override { return header() + "row1,row2"; }
};

int main() {
    CsvReport report("Q4 Metrics");
    std::cout << report.exportData() << "\\n";
    return 0;
}`,
    },
    testCases: [],
    companies: ['Commonly asked topic'],
    frequencyLevel: 'very-high',
    frequencyNote: 'Core design question asked in both OOP and LLD rounds.',
    tags: ['OOP', 'Interface', 'Abstract Class', 'Design'],
    roleRelevance: ['Software Engineer', 'Backend Developer'],
    points: 100,
  },
  {
    id: 'oop-005',
    number: 5,
    title: 'Composition vs Inheritance',
    slug: 'composition-vs-inheritance',
    type: 'conceptual',
    category: 'oop',
    topic: 'OOP Basics',
    subtopic: 'OOP Basics',
    difficulty: 'Medium',
    description: `Explain the principle **"Favor object composition over class inheritance"** using the fragile base class problem and runtime flexibility.`,
    examples: [{ output: 'Compressed(Encrypted(payload))', explanation: 'Collaborating components compose cleanly without exploding class permutations.' }],
    hints: [
      { level: 1, text: 'Count subclasses if you combine 3 logging formats x 3 compression modes via inheritance vs composition.' },
      { level: 2, text: 'Inheritance binds behavior statically at compile time; composition wires collaborators at runtime.' },
    ],
    approach:
      'Contrast tight white-box coupling in subclassing (where changing a superclass method breaks overridden invariants) with black-box composition using injected interfaces.',
    solution:
      'Inheritance creates tight compile-time coupling (is-a) and leads to combinatorial subclass explosions when combining orthogonal features. Composition models has-a delegation via interfaces, enabling runtime swapping, isolated unit testing, and linear class growth.',
    explanation: 'Using composition keeps class hierarchies shallow and prevents parent changes from cascading destructively into subclasses.',
    keyPoints: [
      'Avoids fragile base class side effects across super.method() overrides.',
      'Prevents combinatorial subclass explosion (N*M becomes N+M).',
      'Allows swapping behaviors dynamically after construction.',
    ],
    followUps: [
      'Give an example where inheritance is still the cleaner choice.',
      'How does Java standard library java.util.Stack violate composition-over-inheritance?',
    ],
    expectedComplexity: 'Conceptual — O(1) delegation overhead',
    codeSamples: {
      java: `interface Compression {
    String apply(String data);
}

class GzipCompression implements Compression {
    public String apply(String data) { return "gzip(" + data + ")"; }
}

class FileExporter {
    private final Compression compression;
    FileExporter(Compression compression) { this.compression = compression; }
    String save(String content) { return compression.apply(content); }
}

public class Main {
    public static void main(String[] args) {
        FileExporter exporter = new FileExporter(new GzipCompression());
        System.out.println(exporter.save("report.csv"));
    }
}`,
      python: `class GzipCompression:
    def apply(self, data: str) -> str:
        return f"gzip({data})"

class FileExporter:
    def __init__(self, compression) -> None:
        self._compression = compression

    def save(self, content: str) -> str:
        return self._compression.apply(content)

if __name__ == "__main__":
    print(FileExporter(GzipCompression()).save("report.csv"))`,
      cpp: `#include <iostream>
#include <memory>
#include <string>

struct Compression {
    virtual std::string apply(const std::string& data) = 0;
    virtual ~Compression() = default;
};

struct GzipCompression : Compression {
    std::string apply(const std::string& data) override { return "gzip(" + data + ")"; }
};

class FileExporter {
    std::shared_ptr<Compression> comp;
public:
    explicit FileExporter(std::shared_ptr<Compression> c) : comp(std::move(c)) {}
    std::string save(const std::string& content) { return comp->apply(content); }
};

int main() {
    FileExporter exporter(std::make_shared<GzipCompression>());
    std::cout << exporter.save("report.csv") << "\\n";
    return 0;
}`,
    },
    testCases: [],
    companies: ['Commonly asked topic'],
    frequencyLevel: 'very-high',
    frequencyNote: 'Asked directly before Design Patterns & LLD exercises.',
    tags: ['OOP', 'Composition', 'Inheritance', 'Architecture'],
    roleRelevance: ['Software Engineer', 'Backend Developer', 'SDE'],
    points: 120,
  },
  {
    id: 'oop-006',
    number: 6,
    title: 'Compile-Time vs Runtime Polymorphism',
    slug: 'compile-time-vs-runtime-polymorphism',
    type: 'conceptual',
    category: 'oop',
    topic: 'OOP Basics',
    subtopic: 'OOP Basics',
    difficulty: 'Easy',
    description: `Explain how the compiler and runtime resolve **static (compile-time)** vs **dynamic (runtime)** polymorphism, including vtables, generics/templates, and performance implications.`,
    examples: [{ output: 'Static sum: 5 | Dynamic draw: Circle', explanation: 'Static bind happens before execution; dynamic bind checks runtime object header / vptr.' }],
    hints: [
      { level: 1, text: 'Connect static dispatch to method overloading and C++ templates; dynamic dispatch to virtual methods.' },
      { level: 2, text: 'Mention how virtual method tables (vtables) resolve overridden methods in O(1).' },
    ],
    approach:
      'Trace compilation vs runtime memory layout: static bindings allow compiler inlining and zero indirect jump, whereas runtime polymorphism stores a class pointer (vptr) pointing to a vtable slot per virtual method.',
    solution:
      'Compile-time polymorphism (overloading, templates, operator overloading) resolves targets statically with zero indirection and enables aggressive inlining. Runtime polymorphism (virtual methods/interfaces) dispatches via an object class pointer or vtable lookup based on the true runtime instance.',
    explanation: 'Distinguishing static and dynamic binding clarifies both OOP extensibility and low-level CPU/JVM inline optimization.',
    keyPoints: [
      'Overloading is decided strictly using declared reference types, not heap object types.',
      'Dynamic dispatch inspects the concrete runtime type via vtable/itable.',
      'Modern JIT compilers can devirtualize monomorphic call sites.',
    ],
    followUps: [
      'Why are constructors never virtual in C++ or overridden in Java?',
      'What happens if a constructor invokes an overridden virtual method?',
    ],
    expectedComplexity: 'Compile-time: O(1) direct/inlined; Runtime: O(1) vtable indirection',
    codeSamples: {
      java: `class Calculator {
    int add(int a, int b) { return a + b; }
    double add(double a, double b) { return a + b; }
}

class Shape {
    String name() { return "Shape"; }
}
class Circle extends Shape {
    @Override String name() { return "Circle"; }
}

public class Main {
    public static void main(String[] args) {
        Calculator calc = new Calculator();
        Shape s = new Circle();
        System.out.println(calc.add(2, 3) + " | " + s.name());
    }
}`,
      python: `class Shape:
    def name(self) -> str:
        return "Shape"

class Circle(Shape):
    def name(self) -> str:
        return "Circle"

if __name__ == "__main__":
    s: Shape = Circle()
    print(s.name())`,
      cpp: `#include <iostream>
struct Shape {
    virtual const char* name() { return "Shape"; }
    virtual ~Shape() = default;
};
struct Circle : Shape {
    const char* name() override { return "Circle"; }
};
int add(int a, int b) { return a + b; }
int main() {
    Circle c;
    Shape& s = c;
    std::cout << add(2, 3) << " | " << s.name() << "\\n";
    return 0;
}`,
    },
    testCases: [],
    companies: ['Commonly asked topic'],
    frequencyLevel: 'high',
    frequencyNote: 'Asked to assess language internals understanding.',
    tags: ['OOP', 'Polymorphism', 'vtable', 'Dispatch'],
    roleRelevance: ['Software Engineer', 'Backend Developer', 'Systems Engineer'],
    points: 100,
  },
  {
    id: 'oop-007',
    number: 7,
    title: 'Shallow Copy vs Deep Copy',
    slug: 'shallow-vs-deep-copy',
    type: 'conceptual',
    category: 'oop',
    topic: 'OOP Basics',
    subtopic: 'OOP Basics',
    difficulty: 'Easy',
    description: `Differentiate **shallow copy** and **deep copy**, show how aliasing bugs happen when mutable nested objects are shared, and demonstrate safe deep copying (including cycle awareness).`,
    examples: [{ output: 'Original: [Java] | Deep Copy: [Java, Go]', explanation: 'Mutating the deep copy does not mutate the source list.' }],
    hints: [
      { level: 1, text: 'Shallow copy copies primitive values and reference addresses — nested objects stay shared.' },
      { level: 2, text: 'How can copy constructors or immutable value objects prevent aliasing bugs?' },
    ],
    approach:
      'Trace stack vs heap references: a shallow copy duplicates top-level references, while a deep copy recursively clones mutable sub-objects (or tracks a visited map when cyclic graphs exist).',
    solution:
      'Shallow copy copies only top-level fields and pointers, causing both copies to mutate the same nested objects. Deep copy duplicates the entire reachable object graph (using copy constructors or visited-map tracking to break cycles) so mutations stay isolated.',
    explanation: 'Understanding aliasing bugs prevents hard-to-trace state corruption in concurrent and cached domain entities.',
    keyPoints: [
      'Shallow copy shares heap references for nested mutable fields.',
      'Deep copy recursively clones mutable sub-objects and needs a visited cache if cycles exist.',
      'Immutable objects eliminate the need for defensive deep copies.',
    ],
    followUps: [
      'Why does C++ follow the Rule of Three / Rule of Five for raw pointers?',
      'When is a shallow copy actually desirable (e.g., copy-on-write or flyweight)?',
    ],
    expectedComplexity: 'Shallow: O(1) top-level fields; Deep: O(N) reachable object graph nodes',
    codeSamples: {
      java: `import java.util.*;

class Profile {
    List<String> skills;
    Profile(List<String> skills) { this.skills = new ArrayList<>(skills); }
    Profile deepCopy() { return new Profile(new ArrayList<>(this.skills)); }
}

public class Main {
    public static void main(String[] args) {
        Profile p1 = new Profile(Arrays.asList("Java"));
        Profile shallow = p1;
        Profile deep = p1.deepCopy();
        deep.skills.add("Go");
        System.out.println("p1=" + p1.skills + " deep=" + deep.skills + " sameRef=" + (shallow == p1));
    }
}`,
      python: `import copy

class Profile:
    def __init__(self, skills: list[str]) -> None:
        self.skills = list(skills)

if __name__ == "__main__":
    p1 = Profile(["Java"])
    shallow = copy.copy(p1)
    deep = copy.deepcopy(p1)
    deep.skills.append("Go")
    print("p1=", p1.skills, "deep=", deep.skills, "shared_list=", shallow.skills is p1.skills)`,
      cpp: `#include <iostream>
#include <vector>
#include <string>

struct Profile {
    std::vector<std::string> skills;
};

int main() {
    Profile p1{{"Java"}};
    Profile deep = p1; // std::vector copy constructor performs deep copy
    deep.skills.push_back("Go");
    std::cout << "p1 size=" << p1.skills.size() << " deep size=" << deep.skills.size() << "\\n";
    return 0;
}`,
    },
    testCases: [],
    companies: ['Commonly asked topic'],
    frequencyLevel: 'high',
    frequencyNote: 'Common coding & OOP bug-spotting interview topic.',
    tags: ['OOP', 'Memory', 'Cloning', 'Immutability'],
    roleRelevance: ['Software Engineer', 'Backend Developer', 'Systems Engineer'],
    points: 100,
  },
  {
    id: 'oop-008',
    number: 8,
    title: 'Access Modifiers and Encapsulation',
    slug: 'access-modifiers-encapsulation',
    type: 'conceptual',
    category: 'oop',
    topic: 'OOP Basics',
    subtopic: 'OOP Basics',
    difficulty: 'Easy',
    description: `Explain how access visibility (**private**, **protected**, **package-private/internal**, **public**) enforces encapsulation invariants and why blind getters/setters can still violate encapsulation.`,
    examples: [{ output: 'Temperature clamped to valid operating range', explanation: 'Private state can only transition via validated domain methods.' }],
    hints: [
      { level: 1, text: 'Access modifiers define compile-time visibility scopes across class, package, subclass, and world.' },
      { level: 2, text: 'Think about Tell-Don\'t-Ask: exposing mutable Lists via getters leaks internal state!' },
    ],
    approach:
      'Map each visibility tier to its encapsulation boundary and highlight subtle leaks (returning mutable collections directly, overusing protected in fragile hierarchies).',
    solution:
      'Use private for all internal state invariants, package-private/internal for module internals, protected sparingly for explicit subclass extension points, and public strictly for stable APIs. Expose defensive/unmodifiable views for internal collections.',
    explanation: 'Real encapsulation guards domain behavior rather than merely wrapping every private field in a public getter and setter.',
    keyPoints: [
      'Always start fields as private and widen visibility only when justified.',
      'Returning an internal mutable list reference breaks encapsulation.',
      'Package/module visibility limits coupling across module boundaries.',
    ],
    followUps: [
      'What does "anemic domain model" mean when every field has a getter and setter?',
      'How does Python communicate private vs protected intent without strict enforcement?',
    ],
    expectedComplexity: 'Compile-time visibility check — Zero runtime cost',
    codeSamples: {
      java: `import java.util.*;

class Wallet {
    private int cents;
    private final List<String> ledger = new ArrayList<>();

    void credit(int amount) {
        if (amount <= 0) throw new IllegalArgumentException("Positive amount required");
        cents += amount;
        ledger.add("+" + amount);
    }

    public int balance() { return cents; }
    public List<String> history() { return Collections.unmodifiableList(ledger); }
}

public class Main {
    public static void main(String[] args) {
        Wallet w = new Wallet();
        w.credit(500);
        System.out.println("Balance=" + w.balance() + " Ledger=" + w.history());
    }
}`,
      python: `class Wallet:
    def __init__(self) -> None:
        self.__cents = 0
        self.__ledger: list[str] = []

    def credit(self, amount: int) -> None:
        if amount <= 0:
            raise ValueError("Positive amount required")
        self.__cents += amount
        self.__ledger.append(f"+{amount}")

    def balance(self) -> int:
        return self.__cents

    def history(self) -> tuple[str, ...]:
        return tuple(self.__ledger)

if __name__ == "__main__":
    w = Wallet()
    w.credit(500)
    print(w.balance(), w.history())`,
      cpp: `#include <iostream>
#include <vector>
#include <string>

class Wallet {
    int cents = 0;
    std::vector<std::string> ledger;
public:
    void credit(int amount) {
        if (amount > 0) {
            cents += amount;
            ledger.push_back("+" + std::to_string(amount));
        }
    }
    int balance() const { return cents; }
    const std::vector<std::string>& history() const { return ledger; }
};

int main() {
    Wallet w;
    w.credit(500);
    std::cout << "Balance=" << w.balance() << " Entries=" << w.history().size() << "\\n";
    return 0;
}`,
    },
    testCases: [],
    companies: ['Commonly asked topic'],
    frequencyLevel: 'high',
    frequencyNote: 'Asked to test clean API design and defensive coding.',
    tags: ['OOP', 'Encapsulation', 'Access Control'],
    roleRelevance: ['Software Engineer', 'Backend Developer'],
    points: 100,
  },
  {
    id: 'oop-009',
    number: 9,
    title: 'Static vs Instance Members',
    slug: 'static-vs-instance-members',
    type: 'conceptual',
    category: 'oop',
    topic: 'OOP Basics',
    subtopic: 'OOP Basics',
    difficulty: 'Easy',
    description: `Explain the lifecycle, memory allocation, concurrency risks, and testability impact of **static (class-level)** members versus **instance (object-level)** members.`,
    examples: [{ output: 'Active instances: 2 | IDs: 1, 2', explanation: 'Static counter is shared across all instances; instance ID belongs to each object.' }],
    hints: [
      { level: 1, text: 'Static members belong to the class template and initialize once; instance members live per object.' },
      { level: 2, text: 'Think about thread safety and mocking when mutable static state exists.' },
    ],
    approach:
      'Explain class-level storage vs per-instance heap allocation, why static methods cannot access `this`, and why mutable static globals hurt multi-threaded safety and unit-test isolation.',
    solution:
      'Static fields are shared once per classloader/process and suit stateless helpers or constants. Instance fields live per heap object and preserve isolated state. Overusing mutable static state introduces race conditions and makes unit testing brittle.',
    explanation: 'Knowing when state belongs to the class versus an object prevents shared-state bugs under concurrent requests.',
    keyPoints: [
      'Static methods have no `this` reference and cannot access non-static instance fields.',
      'Mutable static state requires synchronization and creates hidden coupling.',
      'Prefer dependency-injected instances over static service locators for testability.',
    ],
    followUps: [
      'Why cannot static methods participate in runtime polymorphism?',
      'What happens when static initialization blocks run in Java?',
    ],
    expectedComplexity: 'Static: O(1) class memory; Instance: O(K) per heap instance',
    codeSamples: {
      java: `class Connection {
    private static int nextId = 0;
    private final int id;

    Connection() {
        this.id = ++nextId;
    }

    static int totalCreated() { return nextId; }
    int getId() { return id; }
}

public class Main {
    public static void main(String[] args) {
        Connection c1 = new Connection();
        Connection c2 = new Connection();
        System.out.println("c1=" + c1.getId() + " c2=" + c2.getId() + " total=" + Connection.totalCreated());
    }
}`,
      python: `class Connection:
    _next_id = 0

    def __init__(self) -> None:
        Connection._next_id += 1
        self.id = Connection._next_id

    @classmethod
    def total_created(cls) -> int:
        return cls._next_id

if __name__ == "__main__":
    c1, c2 = Connection(), Connection()
    print(c1.id, c2.id, Connection.total_created())`,
      cpp: `#include <iostream>

class Connection {
    inline static int nextId = 0;
    int id;
public:
    Connection() : id(++nextId) {}
    static int totalCreated() { return nextId; }
    int getId() const { return id; }
};

int main() {
    Connection c1, c2;
    std::cout << c1.getId() << " " << c2.getId() << " total=" << Connection::totalCreated() << "\\n";
    return 0;
}`,
    },
    testCases: [],
    companies: ['Commonly asked topic'],
    frequencyLevel: 'medium',
    frequencyNote: 'Common warm-up question on memory model and OOP basics.',
    tags: ['OOP', 'Static', 'Memory Model'],
    roleRelevance: ['Software Engineer', 'Java Developer', 'Backend Developer'],
    points: 90,
  },
  {
    id: 'oop-010',
    number: 10,
    title: 'Refactor a God Class (SRP)',
    slug: 'refactor-god-class-srp',
    type: 'design',
    category: 'oop',
    topic: 'SOLID',
    subtopic: 'SOLID',
    difficulty: 'Medium',
    description: `Given an **InvoiceManager** God class that calculates line-item totals, formats PDF strings, saves to SQL, and emails customers, refactor it using the **Single Responsibility Principle (SRP)**.`,
    examples: [{ output: 'Invoice INV-7 saved and emailed ($120.0)', explanation: 'Each responsibility is isolated into a cohesive collaborator.' }],
    hints: [
      { level: 1, text: 'List the distinct stakeholders: accounting rules, persistence schema, and delivery channel.' },
      { level: 2, text: 'Use a lightweight coordinator/facade that composes cohesive classes.' },
    ],
    approach:
      'Identify each distinct axis of change (Tax/Total calculation, Persistence, Delivery) and extract focused classes while keeping a clean InvoiceWorkflow orchestrator.',
    solution:
      'Split InvoiceManager into InvoiceCalculator (pricing/tax), InvoiceRepository (persistence), and InvoiceMailer (delivery), coordinated by InvoiceWorkflow.',
    explanation: 'Separating pure business calculation from I/O makes pricing rules trivially unit-testable without mocking a database or SMTP server.',
    keyPoints: [
      'Pure domain calculation moves into side-effect-free classes.',
      'Each class owns one coherent axis of change.',
      'Thin application service coordinates collaborators cleanly.',
    ],
    followUps: [
      'How do you decide when two methods belong in the same class vs separate classes?',
      'What metrics in code review reveal a creeping God class?',
    ],
    expectedComplexity: 'O(N) line items calculation; O(1) collaborator coordination',
    codeSamples: {
      java: `class PriceCalculator {
    double totalWithTax(double subtotal, double taxRate) {
        return subtotal * (1.0 + taxRate);
    }
}
class InvoiceRepository {
    void save(String id, double total) { System.out.println("DB saved " + id + " $" + total); }
}
class InvoiceMailer {
    void send(String id, String recipient) { System.out.println("Emailed " + id + " to " + recipient); }
}
class InvoiceWorkflow {
    private final PriceCalculator calc = new PriceCalculator();
    private final InvoiceRepository repo = new InvoiceRepository();
    private final InvoiceMailer mailer = new InvoiceMailer();
    void process(String id, double subtotal, String email) {
        double total = calc.totalWithTax(subtotal, 0.20);
        repo.save(id, total);
        mailer.send(id, email);
    }
}
public class Main {
    public static void main(String[] args) {
        new InvoiceWorkflow().process("INV-7", 100.0, "buyer@example.com");
    }
}`,
      python: `class PriceCalculator:
    def total_with_tax(self, subtotal: float, tax_rate: float) -> float:
        return subtotal * (1.0 + tax_rate)

class InvoiceRepository:
    def save(self, inv_id: str, total: float) -> None:
        print(f"DB saved {inv_id} \${total}")

class InvoiceMailer:
    def send(self, inv_id: str, recipient: str) -> None:
        print(f"Emailed {inv_id} to {recipient}")

class InvoiceWorkflow:
    def process(self, inv_id: str, subtotal: float, email: str) -> None:
        total = PriceCalculator().total_with_tax(subtotal, 0.20)
        InvoiceRepository().save(inv_id, total)
        InvoiceMailer().send(inv_id, email)

if __name__ == "__main__":
    InvoiceWorkflow().process("INV-7", 100.0, "buyer@example.com")`,
      cpp: `#include <iostream>
#include <string>

struct PriceCalculator {
    double totalWithTax(double sub, double rate) { return sub * (1.0 + rate); }
};
struct InvoiceRepository {
    void save(const std::string& id, double total) { std::cout << "DB saved " << id << " $" << total << "\\n"; }
};
struct InvoiceMailer {
    void send(const std::string& id, const std::string& to) { std::cout << "Emailed " << id << " to " << to << "\\n"; }
};

int main() {
    PriceCalculator calc;
    InvoiceRepository repo;
    InvoiceMailer mailer;
    double total = calc.totalWithTax(100.0, 0.20);
    repo.save("INV-7", total);
    mailer.send("INV-7", "buyer@example.com");
    return 0;
}`,
    },
    testCases: [],
    companies: ['Commonly asked topic'],
    frequencyLevel: 'high',
    frequencyNote: 'Hands-on refactoring prompt in LLD & clean-code interviews.',
    tags: ['SOLID', 'SRP', 'Refactoring'],
    roleRelevance: ['Backend Developer', 'Software Engineer', 'Full Stack Developer'],
    points: 130,
  },
  {
    id: 'oop-011',
    number: 11,
    title: 'Add New Payment Method Without Editing Existing Code (OCP)',
    slug: 'extensible-payment-ocp',
    type: 'design',
    category: 'oop',
    topic: 'SOLID',
    subtopic: 'SOLID',
    difficulty: 'Medium',
    description: `Design an extensible **CheckoutProcessor** so adding Apple Pay, Wallet Credit, or Crypto requires **zero modifications** to the existing checkout logic (**Open/Closed Principle**).`,
    examples: [{ output: 'Charging 250.0 via Wallet | Charging 250.0 via Card', explanation: 'Checkout accepts any PaymentGateway implementation.' }],
    hints: [
      { level: 1, text: 'Eliminate switch(methodType) inside CheckoutProcessor by introducing an interface.' },
      { level: 2, text: 'Combine with a registry/Map or Factory if choosing implementations dynamically by key.' },
    ],
    approach:
      'Invert control: define a PaymentGateway contract with charge(amount), have CheckoutProcessor depend solely on PaymentGateway, and register new providers without touching tested checkout code.',
    solution:
      'Model each payment rail as an independent class implementing PaymentGateway. CheckoutProcessor validates cart invariants and invokes gateway.charge(amount), keeping existing code closed for modification while open for new rails.',
    explanation: 'OCP drastically reduces regression risk whenever new payment integrations or discount rules ship to production.',
    keyPoints: [
      'Avoid central if/else or switch dispatchers inside core domain services.',
      'Depend on polymorphic abstractions so new providers plug in cleanly.',
      'Keep gateway contract cohesive (charge/refund) with uniform result semantics.',
    ],
    followUps: [
      'How do you map a string API parameter like "WALLET" to a gateway without violating OCP?',
      'What happens when two payment providers need completely different fraud metadata?',
    ],
    expectedComplexity: 'O(1) gateway map lookup and polymorphic dispatch',
    codeSamples: {
      java: `import java.util.*;

interface PaymentGateway {
    void charge(double amount);
}

class CardGateway implements PaymentGateway {
    public void charge(double amount) { System.out.println("Charged $" + amount + " via Card"); }
}

class WalletGateway implements PaymentGateway {
    public void charge(double amount) { System.out.println("Charged $" + amount + " via Wallet"); }
}

class CheckoutProcessor {
    private final Map<String, PaymentGateway> gateways = new HashMap<>();
    void register(String key, PaymentGateway gw) { gateways.put(key, gw); }
    void checkout(String key, double amount) {
        PaymentGateway gw = gateways.get(key);
        if (gw == null) throw new IllegalArgumentException("Unsupported rail");
        gw.charge(amount);
    }
}

public class Main {
    public static void main(String[] args) {
        CheckoutProcessor cp = new CheckoutProcessor();
        cp.register("card", new CardGateway());
        cp.register("wallet", new WalletGateway());
        cp.checkout("wallet", 250.0);
    }
}`,
      python: `from typing import Protocol

class PaymentGateway(Protocol):
    def charge(self, amount: float) -> None: ...

class CardGateway:
    def charge(self, amount: float) -> None:
        print(f"Charged \${amount} via Card")

class WalletGateway:
    def charge(self, amount: float) -> None:
        print(f"Charged \${amount} via Wallet")

class CheckoutProcessor:
    def __init__(self) -> None:
        self._gateways: dict[str, PaymentGateway] = {}

    def register(self, key: str, gw: PaymentGateway) -> None:
        self._gateways[key] = gw

    def checkout(self, key: str, amount: float) -> None:
        self._gateways[key].charge(amount)

if __name__ == "__main__":
    cp = CheckoutProcessor()
    cp.register("wallet", WalletGateway())
    cp.checkout("wallet", 250.0)`,
      cpp: `#include <iostream>
#include <unordered_map>
#include <memory>
#include <string>

struct PaymentGateway {
    virtual void charge(double amount) = 0;
    virtual ~PaymentGateway() = default;
};

struct WalletGateway : PaymentGateway {
    void charge(double amount) override { std::cout << "Charged $" << amount << " via Wallet\\n"; }
};

int main() {
    std::unordered_map<std::string, std::shared_ptr<PaymentGateway>> gateways;
    gateways["wallet"] = std::make_shared<WalletGateway>();
    gateways["wallet"]->charge(250.0);
    return 0;
}`,
    },
    testCases: [],
    companies: ['Commonly asked topic'],
    frequencyLevel: 'very-high',
    frequencyNote: 'Classic extensibility design problem in backend interviews.',
    tags: ['SOLID', 'OCP', 'Strategy', 'Payments'],
    roleRelevance: ['Backend Developer', 'Software Engineer'],
    points: 130,
  },
  {
    id: 'oop-012',
    number: 12,
    title: 'The Rectangle/Square Problem (LSP)',
    slug: 'rectangle-square-lsp',
    type: 'conceptual',
    category: 'oop',
    topic: 'SOLID',
    subtopic: 'SOLID',
    difficulty: 'Medium',
    description: `Why does having mutable **Square extend Rectangle** violate the **Liskov Substitution Principle (LSP)** even though mathematically every square is a rectangle? Show how to fix the hierarchy.`,
    examples: [{ output: 'Rectangle area: 50 | Square area: 25', explanation: 'Separate immutable or independent Shape implementations preserve invariants.' }],
    hints: [
      { level: 1, text: 'Test what a caller expects after executing r.setWidth(5); r.setHeight(10); assert(r.area() == 50).' },
      { level: 2, text: 'Behavior (mutability of width and height independently), not mathematics alone, defines LSP subtyping.' },
    ],
    approach:
      'Demonstrate the broken postcondition in mutable setters, then fix it either via immutable value types or via a shared Shape interface with independent Rectangle and Square classes.',
    solution:
      'Mutable Rectangle guarantees width and height vary independently. Square couples both dimensions, breaking callers written against Rectangle. Fix by sharing a Shape { area() } contract without subclassing mutable Rectangle from Square (or by making shapes immutable).',
    explanation: 'LSP teaches that inheritance must obey behavioral substitutability, not just real-world taxonomy labels.',
    keyPoints: [
      'A subtype cannot strengthen preconditions or weaken postconditions of its base type.',
      'Mutable setters introduce side-effect expectations that subclasses can violate.',
      'Extracting a shared Shape interface restores clean polymorphism.',
    ],
    followUps: [
      'Give another real-world LSP violation besides Rectangle/Square (e.g., ReadOnlyList or Penguin/Bird).',
      'Does immutability fix the Rectangle/Square subtype relationship? Why?',
    ],
    expectedComplexity: 'O(1) area computation',
    codeSamples: {
      java: `interface Shape {
    int area();
}

final class Rectangle implements Shape {
    private final int width, height;
    Rectangle(int width, int height) { this.width = width; this.height = height; }
    public int area() { return width * height; }
}

final class Square implements Shape {
    private final int side;
    Square(int side) { this.side = side; }
    public int area() { return side * side; }
}

public class Main {
    public static void main(String[] args) {
        Shape r = new Rectangle(5, 10);
        Shape s = new Square(5);
        System.out.println("Rect=" + r.area() + " Square=" + s.area());
    }
}`,
      python: `from typing import Protocol

class Shape(Protocol):
    def area(self) -> int: ...

class Rectangle:
    def __init__(self, width: int, height: int) -> None:
        self.width = width
        self.height = height

    def area(self) -> int:
        return self.width * self.height

class Square:
    def __init__(self, side: int) -> None:
        self.side = side

    def area(self) -> int:
        return self.side * self.side

if __name__ == "__main__":
    print(Rectangle(5, 10).area(), Square(5).area())`,
      cpp: `#include <iostream>

struct Shape {
    virtual int area() const = 0;
    virtual ~Shape() = default;
};

struct Rectangle : Shape {
    int w, h;
    Rectangle(int w, int h) : w(w), h(h) {}
    int area() const override { return w * h; }
};

struct Square : Shape {
    int side;
    explicit Square(int s) : side(s) {}
    int area() const override { return side * side; }
};

int main() {
    Rectangle r(5, 10);
    Square s(5);
    std::cout << "Rect=" << r.area() << " Square=" << s.area() << "\\n";
    return 0;
}`,
    },
    testCases: [],
    companies: ['Commonly asked topic'],
    frequencyLevel: 'very-high',
    frequencyNote: 'Most widely recognized example used to probe LSP depth.',
    tags: ['SOLID', 'LSP', 'OOP', 'Invariants'],
    roleRelevance: ['Software Engineer', 'Backend Developer'],
    points: 130,
  },
  {
    id: 'oop-013',
    number: 13,
    title: 'Split a Fat Interface (ISP)',
    slug: 'split-fat-interface-isp',
    type: 'design',
    category: 'oop',
    topic: 'SOLID',
    subtopic: 'SOLID',
    difficulty: 'Easy',
    description: `Given a monolithic **SmartMachine** interface containing \`print()\`, \`scan()\`, and \`fax()\`, explain why an economical BasicPrinter breaks under it and refactor using the **Interface Segregation Principle (ISP)**.`,
    examples: [{ output: 'Printing doc1 | Scanning doc2', explanation: 'BasicPrinter implements only Printable; AllInOnePrinter composes Printable and Scannable.' }],
    hints: [
      { level: 1, text: 'Throwing UnsupportedOperationException in stub methods is a reliable ISP smell.' },
      { level: 2, text: 'Split into focused single-capability interfaces that multifunction devices can compose.' },
    ],
    approach:
      'Decompose the monolithic contract into Printable, Scannable, and Faxable role interfaces so clients and devices declare only the exact capabilities they support.',
    solution:
      'Replace SmartMachine with small interfaces (Printable, Scannable, Faxable). BasicPrinter implements only Printable, eliminating dummy stubs while AllInOneDevice implements all three.',
    explanation: 'ISP guarantees compile-time safety: you cannot pass a print-only device to a workflow requiring scanning.',
    keyPoints: [
      'Clients must never depend on methods they do not invoke.',
      'Stub exceptions (NotImplemented / UnsupportedOperation) indicate bloated contracts.',
      'Small role interfaces make mocking trivial.',
    ],
    followUps: [
      'How fine-grained is too fine-grained for role interfaces?',
      'How do ISP and SRP complement each other at interface vs class level?',
    ],
    expectedComplexity: 'Compile-time type safety with zero stub overhead',
    codeSamples: {
      java: `interface Printable { void print(String doc); }
interface Scannable { void scan(String doc); }

class BasicPrinter implements Printable {
    public void print(String doc) { System.out.println("Printing " + doc); }
}

class MultiFunctionPrinter implements Printable, Scannable {
    public void print(String doc) { System.out.println("MFP printing " + doc); }
    public void scan(String doc) { System.out.println("MFP scanning " + doc); }
}

public class Main {
    public static void main(String[] args) {
        new BasicPrinter().print("resume.pdf");
        new MultiFunctionPrinter().scan("contract.pdf");
    }
}`,
      python: `from typing import Protocol

class Printable(Protocol):
    def print_doc(self, doc: str) -> None: ...

class Scannable(Protocol):
    def scan_doc(self, doc: str) -> None: ...

class BasicPrinter:
    def print_doc(self, doc: str) -> None:
        print(f"Printing {doc}")

class MultiFunctionPrinter:
    def print_doc(self, doc: str) -> None:
        print(f"MFP printing {doc}")

    def scan_doc(self, doc: str) -> None:
        print(f"MFP scanning {doc}")

if __name__ == "__main__":
    BasicPrinter().print_doc("resume.pdf")
    MultiFunctionPrinter().scan_doc("contract.pdf")`,
      cpp: `#include <iostream>
#include <string>

struct Printable {
    virtual void print(const std::string& doc) = 0;
    virtual ~Printable() = default;
};
struct Scannable {
    virtual void scan(const std::string& doc) = 0;
    virtual ~Scannable() = default;
};
struct BasicPrinter : Printable {
    void print(const std::string& doc) override { std::cout << "Printing " << doc << "\\n"; }
};
struct MultiFunctionPrinter : Printable, Scannable {
    void print(const std::string& doc) override { std::cout << "MFP printing " << doc << "\\n"; }
    void scan(const std::string& doc) override { std::cout << "MFP scanning " << doc << "\\n"; }
};
int main() {
    BasicPrinter bp; bp.print("resume.pdf");
    MultiFunctionPrinter mfp; mfp.scan("contract.pdf");
    return 0;
}`,
    },
    testCases: [],
    companies: ['Commonly asked topic'],
    frequencyLevel: 'medium',
    frequencyNote: 'Standard SOLID evaluation question.',
    tags: ['SOLID', 'ISP', 'Interfaces'],
    roleRelevance: ['Software Engineer', 'Backend Developer'],
    points: 110,
  },
  {
    id: 'oop-014',
    number: 14,
    title: 'Dependency Injection and Inversion (DIP)',
    slug: 'dependency-injection-dip',
    type: 'design',
    category: 'oop',
    topic: 'SOLID',
    subtopic: 'SOLID',
    difficulty: 'Medium',
    description: `Explain the difference between **Dependency Inversion Principle (DIP)**, **Inversion of Control (IoC)**, and **Dependency Injection (DI)**, and refactor a service that instantiates \`new PostgresRepo()\` internally.`,
    examples: [{ output: 'Fetched user from InMemoryUserRepo', explanation: 'Service receives UserRepository abstraction via constructor.' }],
    hints: [
      { level: 1, text: 'DIP is the architectural rule (depend on abstractions); DI is the wiring technique (pass dependencies in).' },
      { level: 2, text: 'Constructor injection guarantees required collaborators are immutable and non-null.' },
    ],
    approach:
      'Define the UserRepository interface in the domain/service package (inverting ownership!), accept it in UserService constructor, and pass concrete Postgres or InMemory implementations from the composition root.',
    solution:
      'DIP states high-level policy and low-level details both depend on an abstraction owned by the policy layer. DI supplies those abstractions externally (preferring constructor injection) so production swaps drivers and tests inject fast in-memory fakes.',
    explanation: 'Constructor-injected DIP separates business rules from infrastructure and unlocks fast, deterministic testing.',
    keyPoints: [
      'High-level modules define the interface contract; low-level drivers implement it.',
      'Constructor injection beats field injection for explicitness and immutability.',
      'Avoid `new ConcreteDB()` calls inside business logic.',
    ],
    followUps: [
      'When would you pick a DI container vs manual pure-DI constructor wiring?',
      'What are circular dependencies and how do you eliminate them?',
    ],
    expectedComplexity: 'O(1) reference wiring at composition root',
    codeSamples: {
      java: `import java.util.*;

interface UserRepository {
    String findNameById(String id);
}

class InMemoryUserRepo implements UserRepository {
    private final Map<String, String> data = Map.of("u1", "Asha");
    public String findNameById(String id) { return data.getOrDefault(id, "Unknown"); }
}

class GreetingService {
    private final UserRepository repo;
    GreetingService(UserRepository repo) { this.repo = repo; }
    String greet(String userId) { return "Welcome, " + repo.findNameById(userId); }
}

public class Main {
    public static void main(String[] args) {
        GreetingService service = new GreetingService(new InMemoryUserRepo());
        System.out.println(service.greet("u1"));
    }
}`,
      python: `from typing import Protocol

class UserRepository(Protocol):
    def find_name_by_id(self, user_id: str) -> str: ...

class InMemoryUserRepo:
    def __init__(self) -> None:
        self._data = {"u1": "Asha"}

    def find_name_by_id(self, user_id: str) -> str:
        return self._data.get(user_id, "Unknown")

class GreetingService:
    def __init__(self, repo: UserRepository) -> None:
        self._repo = repo

    def greet(self, user_id: str) -> str:
        return f"Welcome, {self._repo.find_name_by_id(user_id)}"

if __name__ == "__main__":
    print(GreetingService(InMemoryUserRepo()).greet("u1"))`,
      cpp: `#include <iostream>
#include <memory>
#include <string>
#include <unordered_map>

struct UserRepository {
    virtual std::string findNameById(const std::string& id) = 0;
    virtual ~UserRepository() = default;
};

struct InMemoryUserRepo : UserRepository {
    std::unordered_map<std::string, std::string> data{{"u1", "Asha"}};
    std::string findNameById(const std::string& id) override {
        return data.count(id) ? data[id] : "Unknown";
    }
};

class GreetingService {
    std::shared_ptr<UserRepository> repo;
public:
    explicit GreetingService(std::shared_ptr<UserRepository> r) : repo(std::move(r)) {}
    std::string greet(const std::string& id) { return "Welcome, " + repo->findNameById(id); }
};

int main() {
    GreetingService svc(std::make_shared<InMemoryUserRepo>());
    std::cout << svc.greet("u1") << "\\n";
    return 0;
}`,
    },
    testCases: [],
    companies: ['Commonly asked topic'],
    frequencyLevel: 'very-high',
    frequencyNote: 'Essential for backend architecture and testing discussions.',
    tags: ['SOLID', 'DIP', 'Dependency Injection', 'Testing'],
    roleRelevance: ['Backend Developer', 'Software Engineer', 'Full Stack Developer'],
    points: 130,
  },
];
