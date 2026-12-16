import { create } from 'zustand';
import { InterviewType, InterviewDifficulty, InterviewMode, InterviewQuestionItem, AnswerEvaluation } from '@/types';
import { syncInterviewChunkToVectorDB } from '@/lib/rag/sync';
import { useProfileStore } from '@/store/useProfileStore';

interface InterviewState {
  isActive: boolean;
  targetRole: string;
  interviewType: InterviewType;
  difficulty: InterviewDifficulty;
  mode: InterviewMode;
  companyName: string;
  experienceLevel?: 'Fresh Graduate' | 'Junior (1-2 yrs)' | 'Mid-Level (3+ yrs)';
  technicalSubject?: string;
  durationMinutes?: number;
  difficultyPolicy?: 'FIXED' | 'ADAPTIVE' | 'CHALLENGE';
  language?: 'English' | 'Kannada' | 'Hindi';
  answerMode?: 'voice' | 'text';
  useResume?: boolean;
  jobDescription?: string;
  questionCount?: 5 | 8 | 10;
  storeAudio?: boolean;
  consentGiven?: boolean;
  currentQuestionIndex: number;
  questions: InterviewQuestionItem[];
  isAiSpeaking: boolean;
  isListening: boolean;
  isProcessing: boolean;
  transcript: string;
  interviewScore?: {
    overall: number;
    technical: number;
    communication: number;
    confidence: number;
    problemSolving: number;
    project: number;
    hr: number;
    strongAreas: string[];
    weakAreas: string[];
    recommendations: string[];
  };

  startInterview: (config: {
    targetRole: string;
    interviewType: InterviewType;
    difficulty: InterviewDifficulty;
    mode: InterviewMode;
    companyName?: string;
    experienceLevel?: 'Fresh Graduate' | 'Junior (1-2 yrs)' | 'Mid-Level (3+ yrs)';
    technicalSubject?: string;
    durationMinutes?: number;
    difficultyPolicy?: 'FIXED' | 'ADAPTIVE' | 'CHALLENGE';
    language?: 'English' | 'Kannada' | 'Hindi';
    answerMode?: 'voice' | 'text';
    useResume?: boolean;
    jobDescription?: string;
    questionCount?: 5 | 8 | 10;
    storeAudio?: boolean;
    consentGiven?: boolean;
  }) => void;
  setQuestions: (questions: InterviewQuestionItem[]) => void;
  nextQuestion: () => void;
  setTranscript: (text: string) => void;
  setAiSpeaking: (speaking: boolean) => void;
  setListening: (listening: boolean) => void;
  setProcessing: (processing: boolean) => void;
  submitAnswer: (questionId: string, answerText: string, evaluation: AnswerEvaluation) => void;
  completeInterview: (finalScore: InterviewState['interviewScore']) => void;
  resetInterview: () => void;
}

export const useInterviewStore = create<InterviewState>((set, get) => ({
  isActive: false,
  targetRole: 'Full Stack Developer',
  interviewType: 'Technical',
  difficulty: 'Intermediate',
  mode: 'Professional',
  companyName: '',
  currentQuestionIndex: 0,
  questions: [],
  isAiSpeaking: false,
  isListening: false,
  isProcessing: false,
  transcript: '',

  startInterview: (config) =>
    set({
      isActive: true,
      targetRole: config.targetRole,
      interviewType: config.interviewType,
      difficulty: config.difficulty,
      mode: config.mode,
      companyName: config.companyName || '',
      experienceLevel: config.experienceLevel || 'Fresh Graduate',
      technicalSubject: config.technicalSubject,
      durationMinutes: config.durationMinutes || 15,
      difficultyPolicy: config.difficultyPolicy || 'ADAPTIVE',
      language: config.language || 'English',
      answerMode: config.answerMode || 'voice',
      useResume: config.useResume ?? true,
      jobDescription: config.jobDescription || '',
      questionCount: config.questionCount || 8,
      storeAudio: config.storeAudio ?? false,
      consentGiven: config.consentGiven ?? false,
      currentQuestionIndex: 0,
      questions: [],
      transcript: '',
      interviewScore: undefined,
    }),

  setQuestions: (questions) => set({ questions }),

  nextQuestion: () =>
    set((state) => ({
      currentQuestionIndex: Math.min(state.currentQuestionIndex + 1, state.questions.length - 1),
      transcript: '',
    })),

  setTranscript: (transcript) => set({ transcript }),
  setAiSpeaking: (isAiSpeaking) => set({ isAiSpeaking }),
  setListening: (isListening) => set({ isListening }),
  setProcessing: (isProcessing) => set({ isProcessing }),

  submitAnswer: (questionId, studentAnswer, evaluation) =>
    set((state) => ({
      questions: state.questions.map((q) =>
        q.id === questionId ? { ...q, studentAnswer, evaluation } : q
      ),
    })),

  completeInterview: (interviewScore) => {
    set({
      isActive: false,
      interviewScore,
    });
    try {
      const profile = useProfileStore.getState().profile;
      if (profile?.id && interviewScore) {
        syncInterviewChunkToVectorDB(profile.id, `interview-${Date.now()}`, {
          targetRole: get().targetRole,
          interviewType: get().interviewType,
          difficulty: get().difficulty,
          mode: get().mode,
          overallScore: interviewScore.overall,
          technicalScore: interviewScore.technical,
          communicationScore: interviewScore.communication,
          confidenceScore: interviewScore.confidence,
          strongAreas: interviewScore.strongAreas,
          weakAreas: interviewScore.weakAreas,
          recommendations: interviewScore.recommendations,
        }).catch(() => {});
      }
    } catch {}
  },

  resetInterview: () =>
    set({
      isActive: false,
      currentQuestionIndex: 0,
      questions: [],
      transcript: '',
      interviewScore: undefined,
      isAiSpeaking: false,
      isListening: false,
      isProcessing: false,
    }),
}));
