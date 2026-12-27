import type { Question } from './questions.ts';
import { oopBasicsAndSolidQuestions } from './oopQuestionsBasicsAndSolid.ts';
import { oopPatternsAndLldQuestions } from './oopQuestionsPatternsAndLld.ts';
import { oopHldQuestions } from './oopQuestionsHld.ts';
import { getResourcesForSubtopic } from './oopResourcesAndPlan.ts';

export const oopSystemDesignQuestions: Question[] = [
  ...oopBasicsAndSolidQuestions,
  ...oopPatternsAndLldQuestions,
  ...oopHldQuestions,
].map((q) => ({
  ...q,
  category: 'oop',
  companies: ['Commonly asked topic'],
  isActive: true,
  reviewed: true,
  aiGenerated: false,
  resources: q.resources && q.resources.length > 0 ? q.resources : getResourcesForSubtopic(q.subtopic),
}));
