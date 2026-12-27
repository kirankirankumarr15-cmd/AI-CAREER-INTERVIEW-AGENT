export interface BlueprintSectionConfig {
  id: string;
  name: string;
  part?: string;
  minutes: number;
  topicMix: string[];
  count: number;
  type: 'mcq' | 'coding' | 'mixed';
  marksPerQuestion: number;
}

export interface TestBlueprint {
  id: string;
  slug: string;
  packSlug: 'tcs-nqt' | 'core-cs' | 'aptitude-sprint';
  title: string;
  mode: string;
  description: string;
  totalMinutes: number;
  negativeMarking: number;
  officialNotice?: string;
  officialUrl?: string;
  sections: BlueprintSectionConfig[];
  isActive: boolean;
}

export const DEFAULT_BLUEPRINTS: TestBlueprint[] = [
  {
    id: 'bp-tcs-nqt',
    slug: 'tcs-nqt-pattern',
    packSlug: 'tcs-nqt',
    title: 'TCS NQT Full Mock Test (Pattern-Based)',
    mode: 'tcs_nqt',
    description:
      'Part A Foundation (75 min) + Part B Advanced Quantitative & Coding (115 min). Zero negative marking.',
    totalMinutes: 190,
    negativeMarking: 0,
    officialNotice: 'Pattern may change; check the official TCS page.',
    officialUrl: 'https://nextstep.tcs.com',
    isActive: true,
    sections: [
      {
        id: 'part-a-numerical',
        name: 'Numerical Ability',
        part: 'Part A Foundation',
        minutes: 25,
        topicMix: ['Percentages', 'Time & Work', 'Time-Speed-Distance', 'Ratio & Proportion', 'Number System', 'Profit & Loss'],
        count: 20,
        type: 'mcq',
        marksPerQuestion: 1,
      },
      {
        id: 'part-a-verbal',
        name: 'Verbal Ability',
        part: 'Part A Foundation',
        minutes: 25,
        topicMix: ['Grammar', 'Sentence Completion', 'Reading & Coherence', 'Vocabulary'],
        count: 25,
        type: 'mcq',
        marksPerQuestion: 1,
      },
      {
        id: 'part-a-reasoning',
        name: 'Reasoning Ability',
        part: 'Part A Foundation',
        minutes: 25,
        topicMix: ['Series', 'Syllogisms', 'Blood Relations', 'Seating', 'Coding-Decoding'],
        count: 20,
        type: 'mcq',
        marksPerQuestion: 1,
      },
      {
        id: 'part-b-adv-quant',
        name: 'Advanced Quantitative & Reasoning',
        part: 'Part B Advanced',
        minutes: 25,
        topicMix: ['Probability', 'Permutations & Combinations', 'Data Sufficiency', 'Advanced Logic'],
        count: 15,
        type: 'mcq',
        marksPerQuestion: 2,
      },
      {
        id: 'part-b-coding',
        name: 'Advanced Coding (2 Problems)',
        part: 'Part B Advanced',
        minutes: 90,
        topicMix: ['Arrays', 'Strings', 'Hashing', 'Sliding Window'],
        count: 2,
        type: 'coding',
        marksPerQuestion: 25,
      },
    ],
  },
  {
    id: 'bp-generic-it',
    slug: 'generic-it-services',
    packSlug: 'tcs-nqt',
    title: 'Generic IT Services Placement Mock Test',
    mode: 'generic_it',
    description:
      'Configurable mass-recruiter placement assessment: Aptitude, Verbal, Reasoning, 20 Core CS MCQs (DSA, DBMS, OS, CN, OOP), and 2 Coding Problems.',
    totalMinutes: 120,
    negativeMarking: 0,
    isActive: true,
    sections: [
      {
        id: 'it-aptitude',
        name: 'Quantitative Aptitude',
        part: 'Aptitude',
        minutes: 20,
        topicMix: ['Percentages', 'Time & Work', 'Averages', 'Interest'],
        count: 15,
        type: 'mcq',
        marksPerQuestion: 1,
      },
      {
        id: 'it-verbal',
        name: 'Verbal Ability',
        part: 'Verbal',
        minutes: 15,
        topicMix: ['Grammar', 'Vocabulary', 'Correction'],
        count: 15,
        type: 'mcq',
        marksPerQuestion: 1,
      },
      {
        id: 'it-reasoning',
        name: 'Logical Reasoning',
        part: 'Reasoning',
        minutes: 20,
        topicMix: ['Series', 'Syllogisms', 'Direction Sense'],
        count: 15,
        type: 'mcq',
        marksPerQuestion: 1,
      },
      {
        id: 'it-core-cs',
        name: 'Core CS MCQs (DSA, DBMS, OS, CN, OOP)',
        part: 'Technical CS',
        minutes: 20,
        topicMix: ['DSA', 'DBMS', 'OS', 'CN', 'OOP'],
        count: 20,
        type: 'mcq',
        marksPerQuestion: 1,
      },
      {
        id: 'it-coding',
        name: 'Coding Assessment (2 Problems)',
        part: 'Coding',
        minutes: 45,
        topicMix: ['Arrays', 'Strings', 'Hashing'],
        count: 2,
        type: 'coding',
        marksPerQuestion: 20,
      },
    ],
  },
  {
    id: 'bp-core-cs-module',
    slug: 'core-cs-module-test',
    packSlug: 'core-cs',
    title: 'Core CS Timed 40-Question Module Test',
    mode: 'core_cs_40',
    description: '40-question timed Core CS evaluation covering DSA, DBMS, Operating Systems, and Computer Networks.',
    totalMinutes: 40,
    negativeMarking: 0,
    isActive: true,
    sections: [
      {
        id: 'core-cs-40',
        name: 'Core CS Comprehensive Assessment',
        minutes: 40,
        topicMix: ['DSA', 'DBMS', 'OS', 'CN'],
        count: 40,
        type: 'mcq',
        marksPerQuestion: 1,
      },
    ],
  },
];
