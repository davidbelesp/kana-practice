import assert from "node:assert/strict";
import test from "node:test";
import { mergeProgressItems, mergeProgressSnapshots } from "../src/utils/progressSync.ts";

const item = (overrides = {}) => ({
  domain: "kana",
  itemId: "あ",
  correct: 8,
  incorrect: 2,
  streak: 50,
  masteryScore: 80,
  lastTrainedAt: 100,
  masteredAt: undefined,
  mastered: false,
  ...overrides,
});

const snapshot = (items = {}, sessions = {}, grammarCompletions = {}) => ({ version: 1, updatedAt: 1, items, sessions, grammarCompletions });

test("merges every kana field using highest-progress semantics", () => {
  const merged = mergeProgressItems(
    item({ correct: 20, incorrect: 1, streak: 100, masteryScore: 96, lastTrainedAt: 200, mastered: true, masteredAt: 210 }),
    item({ correct: 8, incorrect: 4, streak: 45, masteryScore: 72, lastTrainedAt: 300 }),
  );

  assert.deepEqual(merged, item({ correct: 20, incorrect: 4, streak: 100, masteryScore: 100, lastTrainedAt: 300, mastered: true, masteredAt: 210 }));
});

test("preserves phone-only and PC-only kana and is safe to round-trip", () => {
  const phone = snapshot({
    "kana:あ": item({ correct: 20, incorrect: 1, streak: 100, masteryScore: 100, mastered: true }),
    "kana:し": item({ itemId: "し", correct: 4, masteryScore: 55 }),
  });
  const pc = snapshot({
    "kana:あ": item({ correct: 8, incorrect: 3, streak: 40, masteryScore: 70 }),
    "kana:か": item({ itemId: "か", correct: 9, masteryScore: 65 }),
  });

  const firstSync = mergeProgressSnapshots(pc, Object.values(phone.items), []);
  const roundTrip = mergeProgressSnapshots(phone, Object.values(firstSync.items), []);

  assert.equal(firstSync.items["kana:あ"].mastered, true);
  assert.equal(firstSync.items["kana:あ"].correct, 20);
  assert.equal(firstSync.items["kana:あ"].streak, 100);
  assert.ok(firstSync.items["kana:し"]);
  assert.ok(firstSync.items["kana:か"]);
  assert.deepEqual(roundTrip.items, firstSync.items);
});

test("merges divergent session stats without replacing higher local values", () => {
  const local = snapshot({}, {
    session: { id: "session", domain: "kana", mode: "mixed", startedAt: 10, completedAt: 20, total: 10, correct: 7, incorrect: 3, accuracy: 70 },
  });
  const remote = { ...local.sessions.session, total: 8, correct: 6, incorrect: 2, accuracy: 75 };
  const merged = mergeProgressSnapshots(local, [], [remote]);

  assert.deepEqual(merged.sessions.session, { ...local.sessions.session, source: undefined, accuracy: 75 });
});

test("unions completed grammar parts and keeps the latest completion record", () => {
  const local = snapshot({}, {}, {
    "foundations:reading-japanese:hiragana": { trackId: "foundations", lessonId: "reading-japanese", partId: "hiragana", completedAt: 100 },
  });
  const remote = [
    { trackId: "foundations", lessonId: "reading-japanese", partId: "hiragana", completedAt: 200 },
    { trackId: "foundations", lessonId: "everyday-essentials", partId: "numbers", completedAt: 150 },
  ];

  const merged = mergeProgressSnapshots(local, [], [], remote);
  assert.equal(merged.grammarCompletions["foundations:reading-japanese:hiragana"].completedAt, 200);
  assert.ok(merged.grammarCompletions["foundations:everyday-essentials:numbers"]);
  assert.deepEqual(mergeProgressSnapshots(merged, [], [], remote).grammarCompletions, merged.grammarCompletions);
});
