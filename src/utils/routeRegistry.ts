import { matchPath } from "react-router-dom";
import type { ComponentType } from "react";
import { loadGrammarLesson } from "../data/grammarCatalog";

export type RouteSkeletonVariant = "standard" | "library" | "lesson" | "workspace" | "dashboard" | "canvas" | "form";

export interface RouteDefinition {
  page: RoutePageKey | "index" | "practice";
  path: string;
  descriptionKey?: string;
  indexable?: boolean;
  titleKey: string;
  skeleton: RouteSkeletonVariant;
  backTo?: string;
  preloadData?: (pathname: string) => Promise<unknown>;
}

type PageModule = { default: ComponentType };
const rawPageLoaders = {
  settings: () => import("../pages/Settings").then(({ Settings }) => ({ default: Settings })),
  quiz: () => import("../pages/Quiz").then(({ Quiz }) => ({ default: Quiz })),
  stats: () => import("../pages/Stats").then(({ Stats }) => ({ default: Stats })),
  canvas: () => import("../pages/FreeCanvas").then(({ FreeCanvas }) => ({ default: FreeCanvas })),
  kanji: () => import("../pages/KanjiPage").then(({ KanjiPage }) => ({ default: KanjiPage })),
  kanjiQuiz: () => import("../pages/KanjiQuiz").then(({ KanjiQuiz }) => ({ default: KanjiQuiz })),
  vocabulary: () => import("../pages/Vocabulary").then(({ Vocabulary }) => ({ default: Vocabulary })),
  vocabularyQuiz: () => import("../pages/VocabularyQuiz").then(({ VocabularyQuiz }) => ({ default: VocabularyQuiz })),
  numbers: () => import("../pages/Numbers").then(({ Numbers }) => ({ default: Numbers })),
  grammar: () => import("../pages/Grammar").then(({ Grammar }) => ({ default: Grammar })),
  grammarQuiz: () => import("../pages/GrammarQuiz").then(({ GrammarQuiz }) => ({ default: GrammarQuiz })),
  login: () => import("../pages/Login").then(({ Login }) => ({ default: Login })),
  createAccount: () => import("../pages/CreateAccount").then(({ CreateAccount }) => ({ default: CreateAccount })),
  usefulLinks: () => import("../pages/UsefulLinks").then(({ UsefulLinks }) => ({ default: UsefulLinks })),
} satisfies Record<string, () => Promise<PageModule>>;

export type RoutePageKey = keyof typeof rawPageLoaders;

const pagePromises = new Map<RoutePageKey, Promise<PageModule>>();
const dataPromises = new Map<string, Promise<unknown>>();

const warmGrammarLesson = async (path: string) => {
  const [, , trackId, lessonId] = path.split("/");
  await loadGrammarLesson(trackId, lessonId);
};

export const loadRoutePage = (page: RoutePageKey) => {
  const cached = pagePromises.get(page);
  if (cached) return cached;
  const promise = rawPageLoaders[page]();
  pagePromises.set(page, promise);
  return promise;
};

export const routes: RouteDefinition[] = [
  { page: "index", path: "/", titleKey: "seo.homeTitle", descriptionKey: "index.studio.heroDescription", indexable: true, skeleton: "dashboard" },
  { page: "practice", path: "/practice", titleKey: "home.title", descriptionKey: "home.description", indexable: true, skeleton: "library" },
  { page: "settings", path: "/settings", titleKey: "common.settings", skeleton: "standard" },
  { page: "usefulLinks", path: "/useful-links", titleKey: "usefulLinks.title", skeleton: "dashboard" },
  { page: "grammarQuiz", path: "/grammar/:trackId/:lessonId/practice", titleKey: "grammar.title", skeleton: "workspace", backTo: "/grammar", preloadData: warmGrammarLesson },
  { page: "grammar", path: "/grammar/:trackId/:lessonId", indexable: true, titleKey: "grammar.title", skeleton: "lesson", preloadData: (path) => Promise.all([warmGrammarLesson(path), import("../pages/GrammarLessonRoute")]) },
  { page: "grammar", path: "/grammar", descriptionKey: "grammar.subtitle", indexable: true, titleKey: "grammar.title", skeleton: "lesson" },
  { page: "vocabularyQuiz", path: "/vocabulary-quiz", titleKey: "vocabulary.quiz.title", skeleton: "workspace", backTo: "/vocabulary", preloadData: () => import("../services/vocabularySearchClient").then(({ prefetchVocabularySearch }) => prefetchVocabularySearch()) },
  { page: "kanjiQuiz", path: "/kanji-quiz", titleKey: "kanji.title", skeleton: "workspace", backTo: "/kanji", preloadData: () => Promise.all([import("../utils/kanjiQuestionGenerator"), import("../data/kanji-levels/n5")]) },
  { page: "quiz", path: "/quiz", titleKey: "quiz.title", skeleton: "workspace", backTo: "/practice", preloadData: () => import("../utils/questionGenerator") },
  { page: "vocabulary", path: "/vocabulary", descriptionKey: "vocabulary.subtitle", indexable: true, titleKey: "vocabulary.title", skeleton: "library", preloadData: () => import("../services/vocabularySearchClient").then(({ prefetchVocabularySearch }) => prefetchVocabularySearch()) },
  { page: "kanji", path: "/kanji", descriptionKey: "kanji.browseDescription", indexable: true, titleKey: "kanji.title", skeleton: "library", preloadData: () => import("../data/kanji-levels/n5") },
  { page: "numbers", path: "/numbers", descriptionKey: "numbers.subtitle", indexable: true, titleKey: "numbers.title", skeleton: "workspace" },
  { page: "stats", path: "/stats", titleKey: "stats.title", skeleton: "dashboard" },
  { page: "canvas", path: "/canvas", descriptionKey: "seo.canvasDescription", indexable: true, titleKey: "canvas.title", skeleton: "canvas" },
  { page: "login", path: "/login", titleKey: "auth.loginTitle", skeleton: "form" },
  { page: "createAccount", path: "/create-account", titleKey: "auth.createTitle", skeleton: "form" },
];

const normalizePath = (path: string) => {
  try {
    const pathname = path.startsWith("http") ? new URL(path).pathname : path.split(/[?#]/, 1)[0];
    return pathname.length > 1 ? pathname.replace(/\/$/, "") : pathname;
  } catch {
    return path.split(/[?#]/, 1)[0];
  }
};

export const getRouteDefinition = (path: string) => {
  const pathname = normalizePath(path);
  return routes.find((definition) => matchPath(definition.path, pathname));
};

export const prefetchRoute = (path: string, includeData = true) => {
  const definition = getRouteDefinition(path);
  if (!definition || definition.page === "index" || definition.page === "practice") return Promise.resolve();
  const pagePromise = loadRoutePage(definition.page).catch(() => undefined);
  if (!includeData || !definition.preloadData) return pagePromise.then(() => undefined);

  const dataKey = normalizePath(path);
  let dataPromise = dataPromises.get(dataKey);
  if (!dataPromise) {
    dataPromise = definition.preloadData(dataKey).catch(() => undefined);
    dataPromises.set(dataKey, dataPromise);
  }
  return Promise.all([pagePromise, dataPromise]).then(() => undefined);
};

export const clearRouteLoad = (path: string) => {
  const definition = getRouteDefinition(path);
  if (!definition || definition.page === "index" || definition.page === "practice") return;
  pagePromises.delete(definition.page);
  dataPromises.delete(normalizePath(path));
};
