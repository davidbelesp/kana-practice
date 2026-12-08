import assert from "node:assert/strict";
import test from "node:test";
import { getGrammarCompletedExerciseCount, grammarCompletionEntry, grammarCompletionKey } from "../src/utils/grammarCompletion.ts";

const emptySnapshot = () => ({ version: 1, updatedAt: 0, items: {}, sessions: {}, grammarCompletions: {} });
const complete = (snapshot, trackId, lessonId, partId, completedAt = 1) => {
  snapshot.grammarCompletions[grammarCompletionKey(trackId, lessonId, partId)] = grammarCompletionEntry(trackId, lessonId, partId, completedAt);
};

test("statistics count existing and newly completed parts using the current grammar catalog", async () => {
  const { createServer } = await import("vite");
  const server = await createServer({ configFile: false, cacheDir: "node_modules/.vite-grammar-progress-tests", server: { middlewareMode: true, hmr: false }, appType: "custom" });
  try {
    const { grammarTrackDescriptors: tracks, getGrammarCatalogExerciseCount } = await server.ssrLoadModule("/src/data/grammarCatalog.ts");
    const snapshot = emptySnapshot();
    assert.equal(getGrammarCompletedExerciseCount(snapshot, tracks), 0);

    // High individual mastery alone must not disagree with the grammar page's completion marks.
    snapshot.items.example = { domain: "grammar", itemId: "example", correct: 20, incorrect: 0, streak: 20, masteryScore: 100 };
    assert.equal(getGrammarCompletedExerciseCount(snapshot, tracks), 0);

    let expected = 0;
    for (const track of tracks) {
      for (const lesson of track.lessons) {
        for (const part of lesson.parts) {
          complete(snapshot, track.id, lesson.id, part.id);
          expected += part.exerciseCount;
          assert.equal(getGrammarCompletedExerciseCount(snapshot, tracks), expected);
          // Replaying a completed part cannot increase the count twice.
          complete(snapshot, track.id, lesson.id, part.id, 2);
          assert.equal(getGrammarCompletedExerciseCount(snapshot, tracks), expected);
        }
      }
    }
    assert.equal(expected, getGrammarCatalogExerciseCount());
    // Persisted/cloud-synced completion marks work even without exercise score history.
    const restored = JSON.parse(JSON.stringify(snapshot));
    restored.items = {};
    assert.equal(getGrammarCompletedExerciseCount(restored, tracks), expected);
    complete(restored, "removed-track", "removed-lesson", "removed-part");
    assert.equal(getGrammarCompletedExerciseCount(restored, tracks), expected);
    assert.equal(getGrammarCompletedExerciseCount(emptySnapshot(), tracks), 0);
  } finally {
    await server.close();
  }
});
