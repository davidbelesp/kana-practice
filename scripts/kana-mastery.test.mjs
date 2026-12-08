import assert from "node:assert/strict";
import test from "node:test";
import { getKanaMasteryState, getKanaProgressPercent, getKanaProgressScore, isKanaMastered, normalizeKanaMasteryThreshold } from "../src/utils/kanaMastery.ts";

test("uses the visible card streak as the kana progress score", () => {
  assert.equal(getKanaProgressScore(0), 0);
  assert.equal(getKanaProgressScore(49), 49);
  assert.equal(getKanaProgressScore(84), 84);
  assert.equal(getKanaProgressScore(140), 100);
  assert.equal(isKanaMastered(getKanaProgressScore(10), 50), false);
  assert.equal(isKanaMastered(getKanaProgressScore(50), 50), true);
  assert.equal(getKanaProgressPercent(42, 50), 84);
  assert.equal(getKanaProgressPercent(50, 50), 100);
  assert.equal(getKanaProgressPercent(60, 50), 100);
});

test("normalizes kana mastery thresholds to the score range", () => {
  assert.equal(normalizeKanaMasteryThreshold(0), 10);
  assert.equal(normalizeKanaMasteryThreshold(50), 50);
  assert.equal(normalizeKanaMasteryThreshold(200), 100);
});

test("splits scores into four levels and mastery at threshold 100", () => {
  assert.equal(getKanaMasteryState(0, 100), "level-0");
  assert.equal(getKanaMasteryState(25, 100), "level-1");
  assert.equal(getKanaMasteryState(26, 100), "level-2");
  assert.equal(getKanaMasteryState(50, 100), "level-2");
  assert.equal(getKanaMasteryState(51, 100), "level-3");
  assert.equal(getKanaMasteryState(75, 100), "level-3");
  assert.equal(getKanaMasteryState(76, 100), "level-4");
  assert.equal(getKanaMasteryState(99, 100), "level-4");
  assert.equal(getKanaMasteryState(100, 100), "mastered");
  assert.equal(getKanaMasteryState(120, 100), "mastered");
});

test("uses a threshold of 50 for mastered and quartile levels", () => {
  assert.equal(getKanaMasteryState(12, 50), "level-1");
  assert.equal(getKanaMasteryState(13, 50), "level-2");
  assert.equal(getKanaMasteryState(25, 50), "level-2");
  assert.equal(getKanaMasteryState(26, 50), "level-3");
  assert.equal(getKanaMasteryState(37, 50), "level-3");
  assert.equal(getKanaMasteryState(38, 50), "level-4");
  assert.equal(getKanaMasteryState(49, 50), "level-4");
  assert.equal(getKanaMasteryState(50, 50), "mastered");
  assert.equal(isKanaMastered(50, 50), true);
  assert.equal(isKanaMastered(49, 50), false);
});
