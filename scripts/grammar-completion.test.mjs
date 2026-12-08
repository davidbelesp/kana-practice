import assert from "node:assert/strict";
import test from "node:test";
import { grammarCompletionKey, isGrammarPassingScore } from "../src/utils/grammarCompletion.ts";

test("marks grammar practice as complete at exactly 80 percent", () => {
  assert.equal(isGrammarPassingScore(8, 10), true);
  assert.equal(isGrammarPassingScore(79, 100), false);
  assert.equal(isGrammarPassingScore(4, 5), true);
  assert.equal(isGrammarPassingScore(0, 0), false);
});

test("keeps grammar completion keys distinct by track, lesson, and part", () => {
  assert.equal(grammarCompletionKey("foundations", "lesson-1", "part-1"), "foundations:lesson-1:part-1");
  assert.notEqual(grammarCompletionKey("foundations", "lesson-1", "part-1"), grammarCompletionKey("connected", "lesson-1", "part-1"));
  assert.notEqual(grammarCompletionKey("foundations", "lesson-1", "part-1"), grammarCompletionKey("foundations", "lesson-1", "part-2"));
});
