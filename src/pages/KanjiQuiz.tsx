import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { QuizCard } from "../components/QuizCard";
import { QuizWorkspace } from "../components/quiz/QuizWorkspace";
import { QuizResults, QuizStatePanel } from "../components/quiz/QuizSurfaces";
import { useQuizSession } from "../components/quiz/useQuizSession";
import { kanjiLevels } from "../data/kanjiManifest";
import type { KanjiChar } from "../data/kanjiTypes";
import { generateKanjiQuizDeck } from "../utils/kanjiQuestionGenerator";
import { saveQuizHistory } from "../utils/statsManager";
import { recordCompletedSession, recordItemResults } from "../utils/progressRepository";
import { type QuizQuestion } from "../types/QuizTypes";
import { useSettings } from "../contexts/SettingsContext";

interface QuizState { selectedChars: string[]; }

export const KanjiQuiz = () => {
  const { t } = useTranslation(["translation", "kanji_meanings"]);
  const location = useLocation();
  const navigate = useNavigate();
  const state = location.state as QuizState | null;
  const { settings } = useSettings();
  const selectedChars = useMemo(() => state?.selectedChars ?? [], [state?.selectedChars]);
  const pendingStatsRef = useRef<Array<{ char: string; isCorrect: boolean }>>([]);
  const [initialSession] = useState(() => {
    const startedAt = Date.now();
    return { startedAt, id: `kanji-${startedAt}-${Math.random().toString(36).slice(2)}` };
  });
  const sessionStartedAtRef = useRef(initialSession.startedAt);
  const sessionIdRef = useRef(initialSession.id);
  const [pool, setPool] = useState<KanjiChar[]>([]);
  const [loadState, setLoadState] = useState<"loading" | "ready" | "error">("loading");
  const [deck, setDeck] = useState<QuizQuestion[]>([]);
  const [userAnswer, setUserAnswer] = useState<string | string[]>("");

  const selectedSet = useMemo(() => new Set(selectedChars), [selectedChars]);
  const neededLevels = useMemo(() => kanjiLevels.filter((descriptor) => descriptor.characters.some((character) => selectedSet.has(character))), [selectedSet]);
  const translateKanji = useCallback((kanji: KanjiChar) => t(`kanji_meanings:${kanji.char}`, { defaultValue: kanji.meaning }), [t]);
  const total = Math.min(settings.questionsPerQuiz, pool.length, 60);

  useEffect(() => {
    if (!state?.selectedChars?.length) {
      navigate("/kanji", { replace: true });
      return;
    }
    let active = true;
    setLoadState("loading");
    Promise.all(neededLevels.map((descriptor) => descriptor.load()))
      .then((levels) => {
        if (!active) return;
        const loaded = levels.flat().filter((kanji) => selectedSet.has(kanji.char));
        setPool(loaded);
        const first = generateKanjiQuizDeck(loaded, 1, translateKanji, settings.enabledQuestionTypes)[0];
        setDeck(first ? [first] : []);
        setLoadState(loaded.length > 0 ? "ready" : "error");
      })
      .catch(() => { if (active) setLoadState("error"); });
    return () => { active = false; };
  }, [navigate, neededLevels, selectedSet, settings.enabledQuestionTypes, state?.selectedChars?.length, translateKanji]);

  const buildQuestion = useCallback((previous: QuizQuestion[]) => {
    const used = new Set(previous.map((question) => question.prompt));
    let fallback: QuizQuestion | undefined;
    for (let attempt = 0; attempt < 30; attempt += 1) {
      const question = generateKanjiQuizDeck(pool, 1, translateKanji, settings.enabledQuestionTypes)[0];
      if (!question) continue;
      fallback ??= question;
      if (!used.has(question.prompt)) return question;
    }
    return fallback ?? null;
  }, [pool, settings.enabledQuestionTypes, translateKanji]);

  const finishSession = useCallback(({ score, attempts }: { score: number; attempts: number }) => {
    saveQuizHistory(score, attempts - score);
    recordItemResults("kanji", pendingStatsRef.current.map(({ char, isCorrect }) => ({ itemId: char, correct: isCorrect })));
    pendingStatsRef.current = [];
    recordCompletedSession({ id: sessionIdRef.current, domain: "kanji", mode: "mixed", source: "/kanji", startedAt: sessionStartedAtRef.current, total: attempts, correct: score });
  }, []);
  const session = useQuizSession({ total, onFinished: finishSession });
  const currentQuestion = deck[session.questionIndex] ?? null;

  const nextQuestion = useCallback(() => {
    if (session.feedback === null) return;
    if (session.questionIndex + 1 < total) {
      const next = buildQuestion(deck);
      if (next) setDeck((current) => [...current, next]);
      setUserAnswer("");
    }
    session.advance();
  }, [buildQuestion, deck, session, total]);

  const handleSubmit = useCallback((submission?: string | string[]) => {
    if (session.feedback !== null) { nextQuestion(); return; }
    if (!currentQuestion) return;
    const answer = submission !== undefined ? submission : userAnswer;
    const correct = answer === currentQuestion.correctAnswer;
    pendingStatsRef.current.push(...currentQuestion.targets.map((char) => ({ char, isCorrect: correct })));
    if (submission !== undefined) setUserAnswer(submission);
    session.submitAnswer(correct);
  }, [currentQuestion, nextQuestion, session, userAnswer]);

  const handleOverride = useCallback(() => {
    if (session.feedback !== false || !currentQuestion) return;
    pendingStatsRef.current.push(...currentQuestion.targets.map((char) => ({ char, isCorrect: true })));
    session.overrideAnswer();
  }, [currentQuestion, session]);

  if (!state?.selectedChars?.length) return null;

  const workspace = {
    title: t("kanji.title"),
    backTo: "/kanji",
    backLabel: t("quiz.quit"),
    total,
    questionIndex: session.questionIndex,
    score: session.score,
    attempts: session.attempts,
    details: <>
      <strong>{t("quiz.selectedPool")} · {selectedChars.length} {t("quiz.characters")}</strong>
      <div className="quiz-detail-list">{neededLevels.map(({ level }) => <span key={level}>{level}</span>)}</div>
    </>,
  };

  if (loadState === "error") {
    return (
      <QuizWorkspace {...workspace} phase="empty" backLabel={t("common.back")}>
        <QuizStatePanel title={t("kanji.loadError")}>
          <button type="button" className="btn-primary" onClick={() => window.location.reload()}>{t("common.retry")}</button>
        </QuizStatePanel>
      </QuizWorkspace>
    );
  }

  if (session.phase === "results") {
    return (
      <QuizWorkspace {...workspace} phase="results" backLabel={t("common.back")}>
        <QuizResults title={t("quiz.results.title")} score={session.score} total={session.attempts}>
          <button type="button" className="btn-primary" onClick={() => navigate("/kanji")}>{t("kanji.backToKanji")}</button>
          <button type="button" className="btn-secondary" onClick={() => navigate("/stats")}>{t("quiz.results.viewStats")}</button>
        </QuizResults>
      </QuizWorkspace>
    );
  }

  if (loadState === "loading" || !currentQuestion) {
    return (
      <QuizWorkspace {...workspace} phase="loading">
        <QuizStatePanel title={t("kanji.loading")} loading />
      </QuizWorkspace>
    );
  }

  return (
    <QuizCard
      workspace={{ ...workspace, phase: "playing" }}
      question={currentQuestion}
      userAnswer={userAnswer}
      isCorrect={session.feedback}
      onAnswer={setUserAnswer}
      onSubmit={handleSubmit}
      onOverride={handleOverride}
      promptLabel={currentQuestion.type === "single-choice-romaji" ? t("vocabulary.quiz.chooseMeaning") : undefined}
      longChoices
    />
  );
};
