import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { conversationExercises } from "../src/data/grammarConversationsExercises.ts";
import { conversationsDescriptor } from "../src/data/grammarConversationsMetadata.ts";
import { grammarCompletionEntry, grammarCompletionKey, isGrammarPartCompleted, isGrammarPassingScore } from "../src/utils/grammarCompletion.ts";

const partIds = ["pointing-things", "pointing-nouns", "pointing-places", "whose", "also-too", "negative-statements", "ne-yo"];

test("conversation bank has seven complete, localized, unambiguous-format sets", () => {
  assert.deepEqual(conversationsDescriptor.parts.map(({ id }) => id), partIds);
  assert.equal(conversationExercises.length, 84);
  assert.equal(new Set(conversationExercises.map(({ id }) => id)).size, 84);
  assert.equal(conversationsDescriptor.exerciseCount, conversationExercises.length);
  for (const part of conversationsDescriptor.parts) {
    const questions = conversationExercises.filter(({ setId }) => setId === part.id);
    assert.equal(questions.length, part.exerciseCount);
    assert.equal(questions.length, 12);
    for (const difficulty of ["introductory", "intermediate", "challenge"]) {
      assert.equal(questions.filter((question) => question.difficulty === difficulty).length, 4);
    }
    assert.deepEqual(new Set(questions.map(({ promptKind }) => promptKind)), new Set(["fill-blank", "choice"]));
    for (const question of questions) {
      assert.match(question.id, new RegExp(`^foundations:everyday-conversations:${part.id}:exercise-\\d{2}$`));
      assert.equal(question.options.length, new Set(question.options).size);
      assert.equal(question.options.filter((option) => option === question.answer).length, 1);
      assert.ok(question.options.length >= 3);
      assert.doesNotMatch(question.sentence, /<[^>]+>/);
      assert.equal((question.sentence.match(/___/g) ?? []).length, question.promptKind === "fill-blank" ? 1 : 0);
      for (const field of ["instruction", "translation", "explanation"]) {
        for (const locale of ["en", "es"]) assert.ok(question[field][locale].trim(), `${question.id} ${field}.${locale}`);
      }
    }
  }
});

test("all localized readings have translated colored examples and teaching sections", async () => {
  for (const id of partIds) {
    const contents = await Promise.all(["en", "es"].map((locale) => readFile(new URL(`../src/content/grammar/foundations/conversations-${id}.${locale}.md`, import.meta.url), "utf8")));
    const examplesByLocale = [];
    for (const [index, content] of contents.entries()) {
      assert.match(content, index === 0 ? /## Patterns/ : /## Patrones/);
      assert.match(content, index === 0 ? /## Common mistakes/ : /## Errores frecuentes/);
      assert.match(content, /class="grammar-focus"/);
      assert.match(content, /class="grammar-particle"/);
      assert.match(content, /class="grammar-verb"/);
      assert.doesNotMatch(content, /\[\[|\{\{|<<|undefined/);
      const examples = [...content.matchAll(/<div class="grammar-example">([\s\S]*?)<br><small>([^<]+)<\/small><\/div>/g)];
      assert.ok(examples.length >= 4, `${id} needs at least four translated examples`);
      examplesByLocale.push(examples.map((match) => match[1]));
    }
    assert.deepEqual(examplesByLocale[0], examplesByLocale[1], `${id}: Japanese examples should match across languages`);
  }
});

test("new lesson is registered consistently in the actual catalog and raw-markdown lesson loader", async () => {
  const { createServer } = await import("vite");
  const server = await createServer({ configFile: false, cacheDir: "node_modules/.vite-grammar-tests", server: { middlewareMode: true }, appType: "custom" });
  try {
    const catalog = await server.ssrLoadModule("/src/data/grammarCatalog.ts");
    const descriptor = catalog.getGrammarLessonDescriptor("foundations", "everyday-conversations");
    const lesson = await catalog.loadGrammarLesson("foundations", "everyday-conversations");
    assert.ok(lesson);
    assert.equal(lesson.lessonNumber, 5);
    assert.equal(catalog.getGrammarTrackDescriptor("foundations").lessons.at(-1).id, lesson.id);
    assert.deepEqual(lesson.parts.map(({ id }) => id), partIds);
    assert.equal(lesson.parts.reduce((count, part) => count + part.exercises.length, 0), descriptor.exerciseCount);
    for (const part of lesson.parts) {
      assert.deepEqual(part.exerciseSets.map(({ id }) => id), [part.id]);
      assert.equal(part.exercises.length, 12);
      for (const locale of ["en", "es"]) assert.ok(part.content[locale].startsWith("# "));
    }
    const grammar = await server.ssrLoadModule("/src/data/grammar.ts");
    assert.equal(catalog.getGrammarCatalogExerciseCount(), grammar.getGrammarCatalogExerciseCount());
    assert.equal(catalog.getGrammarCatalogExerciseCount(), 240);
    assert.equal(grammar.getGrammarTrack("foundations").lessons.at(-1).id, lesson.id);
  } finally {
    await server.close();
  }
});

test("a 12-question part passes at 10 answers, and persisted completion remains distinct by part", () => {
  assert.equal(isGrammarPassingScore(10, 12), true);
  assert.equal(isGrammarPassingScore(9, 12), false);
  const entry = grammarCompletionEntry("foundations", "everyday-conversations", "whose", 12345);
  const snapshot = JSON.parse(JSON.stringify({ grammarCompletions: { [grammarCompletionKey(entry.trackId, entry.lessonId, entry.partId)]: entry } }));
  assert.equal(isGrammarPartCompleted(snapshot, "foundations", "everyday-conversations", "whose"), true);
  assert.equal(isGrammarPartCompleted(snapshot, "foundations", "everyday-conversations", "also-too"), false);
  assert.equal(isGrammarPartCompleted(snapshot, "foundations", "first-sentences", "whose"), false);
});
