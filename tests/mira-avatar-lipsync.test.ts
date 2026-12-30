import { describe, expect, it } from 'vitest';
import {
  buildScaledVisemeTimeline,
  getVisemeAtCharIndex,
  getVisemeKinematics,
  normalizeTextForSpeech,
  sampleTimelineViseme,
} from '@/lib/avatar/VisemeMapper';
import { LipSyncEngine } from '@/lib/avatar/LipSyncEngine';
import { buildQuestionKey, computeInterviewProgress } from '@/lib/interview/progress';
import type { AudioSynchronizer, RealtimeAudioSample } from '@/lib/avatar/AudioSynchronizer';

function makeMockSync(sample: Partial<RealtimeAudioSample>): AudioSynchronizer {
  return {
    sample: () => ({
      playbackMs: 120,
      durationMs: 2500,
      vocalEnergy: 0.8,
      fricativeEnergy: 0.1,
      boundaryCharIndex: null,
      boundaryUpdatedAtMs: null,
      syncMode: 'audio-clock+analyser',
      isPlaying: true,
      isPaused: false,
      ...sample,
    }),
  } as unknown as AudioSynchronizer;
}

describe('Mira Avatar Viseme & Lip-Sync Engine', () => {
  it('normalizes markdown and code formatting cleanly before TTS', () => {
    const clean = normalizeTextForSpeech(
      '**Explain** the difference between `SQL` and `NoSQL` for **REST API** design.'
    );
    expect(clean).not.toContain('**');
    expect(clean).not.toContain('`');
    expect(clean.toLowerCase()).toContain('sequel');
  });

  it('produces distinct viseme timelines for different interview questions and scales to duration', () => {
    const questions = [
      'Please introduce yourself.',
      'Explain the difference between SQL and NoSQL.',
      'What is the time complexity of binary search?',
      'Tell me about a machine learning project.',
      'How would you build a scalable web application?',
      'Explain authentication and authorization.',
    ];

    const timelines = questions.map((q) => buildScaledVisemeTimeline(q, 3000));
    timelines.forEach((t) => {
      expect(t.cues.length).toBeGreaterThan(5);
      expect(t.totalDurationMs).toBe(3000);
    });

    const seqs = timelines.map((t) => t.cues.map((c) => c.viseme).join(''));
    expect(new Set(seqs).size).toBe(questions.length);

    // Bilabial M/B/P closes lips; open vowel A opens jaw; rounded O/U rounds lips
    expect(getVisemeKinematics('A', 0.9).jawOpen).toBeLessThan(0);
    expect(getVisemeKinematics('D', 0.9).jawOpen).toBeGreaterThan(0.6);
    expect(getVisemeKinematics('F', 0.9).lipRound).toBeGreaterThan(0.7);

    expect(getVisemeAtCharIndex('machine learning', 0, 0)).toBe('A'); // 'm'
    expect(sampleTimelineViseme(timelines[0].cues, 999999)).toBe('X');
  });

  it('tracks live audio energy and closes mouth immediately on silence or pause', () => {
    const engine = new LipSyncEngine();
    engine.setSpeechText('Please explain authentication.');

    const speakingSync = makeMockSync({
      syncMode: 'audio-clock+analyser',
      playbackMs: 180,
      vocalEnergy: 0.9,
      isPlaying: true,
      isPaused: false,
    });

    let pose = engine.step(
      {
        nowPerfMs: 100,
        isSpeaking: true,
        isListening: false,
        isThinking: false,
        isPaused: false,
        expression: 'neutral',
      },
      speakingSync
    );
    // Step a couple frames so smoother converges toward open vowel
    for (let t = 130; t <= 400; t += 30) {
      pose = engine.step(
        {
          nowPerfMs: t,
          isSpeaking: true,
          isListening: false,
          isThinking: false,
          isPaused: false,
          expression: 'neutral',
        },
        makeMockSync({ playbackMs: t, vocalEnergy: 0.95 })
      );
    }
    expect(pose.syncMode).toBe('audio-clock+analyser');
    expect(pose.target.jawOpen).toBeGreaterThan(-0.1);

    // Now simulate audio silence / end of speech -> mouth must move cleanly toward closed
    for (let t = 430; t <= 900; t += 30) {
      pose = engine.step(
        {
          nowPerfMs: t,
          isSpeaking: false,
          isListening: true,
          isThinking: false,
          isPaused: false,
          expression: 'attentive',
        },
        makeMockSync({ isPlaying: false, vocalEnergy: 0 })
      );
    }
    expect(pose.target.jawOpen).toBeLessThan(-0.2);
  });

  it('tracks interview answered progress honestly without counting skips or unanswered displays', () => {
    const k1 = buildQuestionKey('sess-1', 0, 'q1');
    const k2 = buildQuestionKey('sess-1', 1, 'q2');

    // Initial state: 0% before first submission
    expect(computeInterviewProgress(8, {}).answeredPercent).toBe(0);

    // Skipping Q1 must keep answeredPercent at 0%
    const afterSkip = computeInterviewProgress(8, {
      [k1]: { questionKey: k1, questionIndex: 0, status: 'skipped' },
    });
    expect(afterSkip.answeredCount).toBe(0);
    expect(afterSkip.skippedCount).toBe(1);
    expect(afterSkip.answeredPercent).toBe(0);

    // Answering Q2 increments to 1/8 = 12.5%
    const afterOneAnswer = computeInterviewProgress(8, {
      [k1]: { questionKey: k1, questionIndex: 0, status: 'skipped' },
      [k2]: { questionKey: k2, questionIndex: 1, status: 'answered' },
    });
    expect(afterOneAnswer.answeredCount).toBe(1);
    expect(afterOneAnswer.answeredPercent).toBe(12.5);
  });
});
