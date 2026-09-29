import type { GrammarCompletion, ProgressSnapshot } from "../types/Progress";
import type { GrammarTrackDescriptor } from "../data/grammarCatalog";

export const GRAMMAR_COMPLETION_PERCENT = 80;

export const grammarCompletionKey = (trackId: string, lessonId: string, partId: string) => `${trackId}:${lessonId}:${partId}`;

export const isGrammarPassingScore = (correct: number, total: number) => total > 0 && (correct / total) * 100 >= GRAMMAR_COMPLETION_PERCENT;

export const isGrammarPartCompleted = (snapshot: ProgressSnapshot, trackId: string, lessonId: string, partId: string) => Boolean(snapshot.grammarCompletions[grammarCompletionKey(trackId, lessonId, partId)]);

export const getGrammarCompletedExerciseCount = (snapshot: ProgressSnapshot, tracks: readonly GrammarTrackDescriptor[]) =>
  tracks.reduce((total, track) => total + track.lessons.reduce((lessonTotal, lesson) =>
    lessonTotal + lesson.parts.reduce((partTotal, part) =>
      partTotal + (isGrammarPartCompleted(snapshot, track.id, lesson.id, part.id) ? part.exerciseCount : 0), 0), 0), 0);

export const grammarCompletionEntry = (trackId: string, lessonId: string, partId: string, completedAt = Date.now()): GrammarCompletion => ({ trackId, lessonId, partId, completedAt });
