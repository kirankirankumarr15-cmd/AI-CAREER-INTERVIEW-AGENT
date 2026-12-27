export type ResourceType = 'article' | 'docs' | 'repo' | 'video' | 'course' | 'official';

export interface VerifiedResource {
  id: string;
  category: string;
  subtopic: string;
  title: string;
  url: string;
  type: ResourceType;
  isFree: boolean;
  lastCheckedAt: string;
  isActive: boolean;
}

export interface StudyPlanDay {
  day: number;
  title: string;
  focus: string;
  subtopics: string[];
  questionIds: string[];
  resourceIds: string[];
  goal: string;
}

export interface StudyPlanRecord {
  id: string;
  category: string;
  title: string;
  description: string;
  days: StudyPlanDay[];
}

export const VERIFIED_OOP_RESOURCES: VerifiedResource[] = [
  {
    id: 'res-oop-gfg-pillars',
    category: 'oop',
    subtopic: 'OOP Basics',
    title: 'GeeksforGeeks — Object Oriented Programming (OOPs) Concepts in Java',
    url: 'https://www.geeksforgeeks.org/object-oriented-programming-oops-concept-in-java/',
    type: 'article',
    isFree: true,
    lastCheckedAt: '2026-12-27T00:00:00.000Z',
    isActive: true,
  },
  {
    id: 'res-oop-gfg-solid',
    category: 'oop',
    subtopic: 'SOLID',
    title: 'GeeksforGeeks — SOLID Principle in Programming with Real Examples',
    url: 'https://www.geeksforgeeks.org/solid-principle-in-programming-understand-with-real-life-examples/',
    type: 'article',
    isFree: true,
    lastCheckedAt: '2026-12-27T00:00:00.000Z',
    isActive: true,
  },
  {
    id: 'res-dp-overview',
    category: 'oop',
    subtopic: 'Design Patterns',
    title: 'Refactoring.Guru — Design Patterns Catalog',
    url: 'https://refactoring.guru/design-patterns',
    type: 'docs',
    isFree: true,
    lastCheckedAt: '2026-12-27T00:00:00.000Z',
    isActive: true,
  },
  {
    id: 'res-dp-singleton',
    category: 'oop',
    subtopic: 'Design Patterns',
    title: 'Refactoring.Guru — Singleton Pattern',
    url: 'https://refactoring.guru/design-patterns/singleton',
    type: 'docs',
    isFree: true,
    lastCheckedAt: '2026-12-27T00:00:00.000Z',
    isActive: true,
  },
  {
    id: 'res-dp-factory',
    category: 'oop',
    subtopic: 'Design Patterns',
    title: 'Refactoring.Guru — Factory Method Pattern',
    url: 'https://refactoring.guru/design-patterns/factory-method',
    type: 'docs',
    isFree: true,
    lastCheckedAt: '2026-12-27T00:00:00.000Z',
    isActive: true,
  },
  {
    id: 'res-dp-abstract-factory',
    category: 'oop',
    subtopic: 'Design Patterns',
    title: 'Refactoring.Guru — Abstract Factory Pattern',
    url: 'https://refactoring.guru/design-patterns/abstract-factory',
    type: 'docs',
    isFree: true,
    lastCheckedAt: '2026-12-27T00:00:00.000Z',
    isActive: true,
  },
  {
    id: 'res-dp-observer',
    category: 'oop',
    subtopic: 'Design Patterns',
    title: 'Refactoring.Guru — Observer Pattern',
    url: 'https://refactoring.guru/design-patterns/observer',
    type: 'docs',
    isFree: true,
    lastCheckedAt: '2026-12-27T00:00:00.000Z',
    isActive: true,
  },
  {
    id: 'res-dp-strategy',
    category: 'oop',
    subtopic: 'Design Patterns',
    title: 'Refactoring.Guru — Strategy Pattern',
    url: 'https://refactoring.guru/design-patterns/strategy',
    type: 'docs',
    isFree: true,
    lastCheckedAt: '2026-12-27T00:00:00.000Z',
    isActive: true,
  },
  {
    id: 'res-dp-builder',
    category: 'oop',
    subtopic: 'Design Patterns',
    title: 'Refactoring.Guru — Builder Pattern',
    url: 'https://refactoring.guru/design-patterns/builder',
    type: 'docs',
    isFree: true,
    lastCheckedAt: '2026-12-27T00:00:00.000Z',
    isActive: true,
  },
  {
    id: 'res-dp-decorator',
    category: 'oop',
    subtopic: 'Design Patterns',
    title: 'Refactoring.Guru — Decorator Pattern',
    url: 'https://refactoring.guru/design-patterns/decorator',
    type: 'docs',
    isFree: true,
    lastCheckedAt: '2026-12-27T00:00:00.000Z',
    isActive: true,
  },
  {
    id: 'res-dp-adapter',
    category: 'oop',
    subtopic: 'Design Patterns',
    title: 'Refactoring.Guru — Adapter Pattern',
    url: 'https://refactoring.guru/design-patterns/adapter',
    type: 'docs',
    isFree: true,
    lastCheckedAt: '2026-12-27T00:00:00.000Z',
    isActive: true,
  },
  {
    id: 'res-dp-facade',
    category: 'oop',
    subtopic: 'Design Patterns',
    title: 'Refactoring.Guru — Facade Pattern',
    url: 'https://refactoring.guru/design-patterns/facade',
    type: 'docs',
    isFree: true,
    lastCheckedAt: '2026-12-27T00:00:00.000Z',
    isActive: true,
  },
  {
    id: 'res-sd-gfg',
    category: 'oop',
    subtopic: 'High-Level Design',
    title: 'GeeksforGeeks — System Design Tutorial',
    url: 'https://www.geeksforgeeks.org/system-design-tutorial/',
    type: 'article',
    isFree: true,
    lastCheckedAt: '2026-12-27T00:00:00.000Z',
    isActive: true,
  },
  {
    id: 'res-sd-roadmap',
    category: 'oop',
    subtopic: 'High-Level Design',
    title: 'roadmap.sh — System Design Interactive Roadmap',
    url: 'https://roadmap.sh/system-design',
    type: 'docs',
    isFree: true,
    lastCheckedAt: '2026-12-27T00:00:00.000Z',
    isActive: true,
  },
  {
    id: 'res-sd-tih',
    category: 'oop',
    subtopic: 'High-Level Design',
    title: 'Tech Interview Handbook — System Design Guide',
    url: 'https://www.techinterviewhandbook.org/system-design/',
    type: 'article',
    isFree: true,
    lastCheckedAt: '2026-12-27T00:00:00.000Z',
    isActive: true,
  },
];

const RESOURCE_BY_ID = new Map(VERIFIED_OOP_RESOURCES.map((r) => [r.id, r]));

export function getResourcesByIds(ids: string[]): VerifiedResource[] {
  return ids
    .map((id) => RESOURCE_BY_ID.get(id))
    .filter((item): item is VerifiedResource => Boolean(item && item.isActive));
}

export function getResourcesForSubtopic(subtopic: string): VerifiedResource[] {
  const norm = subtopic.toLowerCase();
  if (norm.includes('oop basic')) {
    return getResourcesByIds(['res-oop-gfg-pillars', 'res-dp-overview']);
  }
  if (norm.includes('solid')) {
    return getResourcesByIds(['res-oop-gfg-solid', 'res-dp-overview', 'res-oop-gfg-pillars']);
  }
  if (norm.includes('design pattern')) {
    return getResourcesByIds(['res-dp-overview', 'res-dp-strategy', 'res-dp-factory', 'res-dp-observer']);
  }
  if (norm.includes('low-level')) {
    return getResourcesByIds(['res-dp-overview', 'res-oop-gfg-solid', 'res-dp-strategy']);
  }
  return getResourcesByIds(['res-sd-roadmap', 'res-sd-tih', 'res-sd-gfg']);
}

export const OOP_STUDY_PLAN_14_DAYS: StudyPlanRecord = {
  id: 'plan-oop-14-day',
  category: 'oop',
  title: '14-Day OOP & System Design Mastery Plan',
  description:
    'Structured two-week progression from core OOP mechanics and SOLID refactoring through GoF patterns, machine coding (LLD), and scalable distributed systems (HLD).',
  days: [
    {
      day: 1,
      title: 'Day 1: Core OOP Foundations',
      focus: 'OOP Basics',
      subtopics: ['OOP Basics'],
      questionIds: ['oop-002', 'oop-003', 'oop-004', 'oop-005'],
      resourceIds: ['res-oop-gfg-pillars', 'res-dp-overview'],
      goal: 'Master the four pillars, polymorphism bindings, abstract contracts vs interfaces, and composition over inheritance.',
    },
    {
      day: 2,
      title: 'Day 2: Object Lifecycle & Memory Semantics',
      focus: 'OOP Basics',
      subtopics: ['OOP Basics'],
      questionIds: ['oop-006', 'oop-007', 'oop-008', 'oop-009'],
      resourceIds: ['res-oop-gfg-pillars', 'res-oop-gfg-solid'],
      goal: 'Contrast compile-time vs runtime dispatch, deep vs shallow copy, visibility boundaries, and class vs instance state.',
    },
    {
      day: 3,
      title: 'Day 3: SOLID Foundations (SRP, OCP, LSP)',
      focus: 'SOLID',
      subtopics: ['SOLID'],
      questionIds: ['oop-001', 'oop-010', 'oop-011'],
      resourceIds: ['res-oop-gfg-solid', 'res-dp-strategy'],
      goal: 'Decompose monolithic services using SRP and eliminate fragile conditional branches using OCP.',
    },
    {
      day: 4,
      title: 'Day 4: Behavioral Subtyping & Loose Coupling (LSP, ISP, DIP)',
      focus: 'SOLID',
      subtopics: ['SOLID'],
      questionIds: ['oop-012', 'oop-013', 'oop-014'],
      resourceIds: ['res-oop-gfg-solid', 'res-dp-adapter'],
      goal: 'Prevent LSP hierarchy traps, split fat interfaces, and wire constructor dependency injection cleanly.',
    },
    {
      day: 5,
      title: 'Day 5: Creational Design Patterns',
      focus: 'Design Patterns',
      subtopics: ['Design Patterns'],
      questionIds: ['oop-015', 'oop-016', 'oop-019'],
      resourceIds: ['res-dp-singleton', 'res-dp-factory', 'res-dp-abstract-factory', 'res-dp-builder'],
      goal: 'Implement thread-safe Singleton, contrast Factory vs Abstract Factory, and build fluent Builders.',
    },
    {
      day: 6,
      title: 'Day 6: Behavioral Design Patterns',
      focus: 'Design Patterns',
      subtopics: ['Design Patterns'],
      questionIds: ['oop-017', 'oop-018'],
      resourceIds: ['res-dp-observer', 'res-dp-strategy'],
      goal: 'Decouple event producers via Observer and swap runtime algorithms dynamically with Strategy.',
    },
    {
      day: 7,
      title: 'Day 7: Structural Design Patterns',
      focus: 'Design Patterns',
      subtopics: ['Design Patterns'],
      questionIds: ['oop-020', 'oop-021'],
      resourceIds: ['res-dp-decorator', 'res-dp-adapter', 'res-dp-facade'],
      goal: 'Layer runtime behavior cleanly via Decorator and wrap incompatible subsystems with Adapter and Facade.',
    },
    {
      day: 8,
      title: 'Day 8: Low-Level Design I — Core Entity Modeling',
      focus: 'Low-Level Design',
      subtopics: ['Low-Level Design'],
      questionIds: ['oop-022', 'oop-023', 'oop-024'],
      resourceIds: ['res-dp-strategy', 'res-oop-gfg-solid'],
      goal: 'Model Parking Lot fee strategies, ATM Chain-of-Responsibility cash dispensing, and Library borrowing invariants.',
    },
    {
      day: 9,
      title: 'Day 9: Low-Level Design II — Stateful Engines & Caching',
      focus: 'Low-Level Design',
      subtopics: ['Low-Level Design'],
      questionIds: ['oop-025', 'oop-026'],
      resourceIds: ['res-dp-overview', 'res-oop-gfg-pillars'],
      goal: 'Build an O(1) win-check Tic-Tac-Toe engine and an O(1) HashMap + Doubly Linked List LRU Cache.',
    },
    {
      day: 10,
      title: 'Day 10: Low-Level Design III — Scheduling & Concurrency',
      focus: 'Low-Level Design',
      subtopics: ['Low-Level Design'],
      questionIds: ['oop-027', 'oop-028'],
      resourceIds: ['res-dp-observer', 'res-dp-strategy'],
      goal: 'Design SCAN/LOOK Elevator dispatching and optimistic seat-locking in a Movie Ticket Booking system.',
    },
    {
      day: 11,
      title: 'Day 11: High-Level Design I — Traffic, Links & Rate Limiting',
      focus: 'High-Level Design',
      subtopics: ['High-Level Design'],
      questionIds: ['oop-029', 'oop-030', 'oop-031'],
      resourceIds: ['res-sd-roadmap', 'res-sd-tih', 'res-sd-gfg'],
      goal: 'Architect a Base62 URL shortener, distributed Token Bucket rate limiter, and Layer-4/7 load balancers.',
    },
    {
      day: 12,
      title: 'Day 12: High-Level Design II — Caching, Scaling & Sharding',
      focus: 'High-Level Design',
      subtopics: ['High-Level Design'],
      questionIds: ['oop-032', 'oop-033', 'oop-034'],
      resourceIds: ['res-sd-gfg', 'res-sd-roadmap'],
      goal: 'Master write-through vs cache-aside, SQL vs NoSQL horizontal sharding, and Consistent Hashing rings.',
    },
    {
      day: 13,
      title: 'Day 13: High-Level Design III — Async Feeds & Real-Time Delivery',
      focus: 'High-Level Design',
      subtopics: ['High-Level Design'],
      questionIds: ['oop-035', 'oop-036'],
      resourceIds: ['res-sd-tih', 'res-sd-roadmap', 'res-sd-gfg'],
      goal: 'Design Kafka-backed Notification pipelines and hybrid push/pull Social Feed fanout systems.',
    },
    {
      day: 14,
      title: 'Day 14: Mixed Placement Mock Quiz & Weak-Area Review',
      focus: 'Mixed Mock & Review',
      subtopics: ['OOP Basics', 'SOLID', 'Design Patterns', 'Low-Level Design', 'High-Level Design'],
      questionIds: ['oop-001', 'oop-015', 'oop-026', 'oop-028', 'oop-030', 'oop-034'],
      resourceIds: ['res-oop-gfg-solid', 'res-dp-overview', 'res-sd-tih'],
      goal: 'Synthesize OOP design, concurrency-safe LLD, and distributed HLD trade-offs under timed interview conditions.',
    },
  ],
};
