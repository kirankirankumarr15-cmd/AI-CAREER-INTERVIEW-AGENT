// ONE place to map this engine to YOUR existing Supabase schema.
// Edit table/column names to match what you already have. No new tables are created.
export const DB = {
  sessions: "interview_sessions",
  questions: "interview_questions",
  answers: "interview_answers",
  s: { userId: "user_id", type: "interview_type", role: "role", difficulty: "difficulty", feedbackMode: "feedback_mode", status: "status" },
  q: { text: "question_text", topic: "topic", sessionId: "session_id", referenceNotes: "reference_notes" }, // referenceNotes is optional
  a: { sessionId: "session_id", questionId: "question_id", userId: "user_id", text: "answer_text" },
  immediateValue: "immediate", // feedback_mode value that allows showing feedback during the interview
  completedValue: "completed", // status value for a finished interview
} as const;
