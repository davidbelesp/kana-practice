import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { allKanaData } from "../data/kana";
import { QuizCard } from "../components/QuizCard";
import { QuizWorkspace } from "../components/quiz/QuizWorkspace";
import { QuizResults, QuizStatePanel } from "../components/quiz/QuizSurfaces";
import { useQuizSession } from "../components/quiz/useQuizSession";
import { generateQuizDeck } from "../utils/questionGenerator";
import { saveStatResultsBatch, saveQuizHistory } from "../utils/statsManager";
import { recordCompletedSession, recordItemResults } from "../utils/progressRepository";
import { type QuizQuestion } from "../types/QuizTypes";
import { useSettings } from "../contexts/SettingsContext";

interface QuizState {
  selectedChars: string[];
  from?: string;
}

export const Quiz = () => {
  const { t } = useTranslation();
  const location = useLocation();
  const navigate = useNavigate();
  const state = location.state as QuizState | null;
  const { settings } = useSettings();
  const pendingStatsRef = useRef<Array<{ char: string; isCorrect: boolean }>>([]);
  const [initialSession] = useState(() => {
    const startedAt = Date.now();
    return { startedAt, id: `kana-${startedAt}-${Math.random().toString(36).slice(2)}` };
  });
  const sessionStartedAtRef = useRef(initialSession.startedAt);
  const sessionIdRef = useRef(initialSession.id);

  useEffect(() => {
    if (!state?.selectedChars?.length) navigate("/", { replace: true });
  }, [navigate, state?.selectedChars?.length]);

  const selectedChars = useMemo(() => state?.selectedChars ?? [], [state?.selectedChars]);
  const selectedCharsSet = useMemo(() => new Set(selectedChars), [selectedChars]);
  const pool = useMemo(() => allKanaData.filter((kana) => selectedCharsSet.has(kana.char)), [selectedCharsSet]);
  const total = Math.min(settings.questionsPerQuiz, pool.length * 3);

  const buildQuestion = useCallback((previous: QuizQuestion[]) => {
    const usedPrompts = new Set(previous.map((question) => question.prompt));
    let fallback: QuizQuestion | undefined;
    for (let attempt = 0; attempt < 30; attempt += 1) {
      const question = generateQuizDeck(pool, 1, settings.enabledQuestionTypes)[0];
      if (!question) continue;
      fallback ??= question;
      if (!usedPrompts.has(question.prompt)) return question;
    }
    return fallback ?? null;
  }, [pool, settings.enabledQuestionTypes]);

  const [deck, setDeck] = useState<QuizQuestion[]>(() => {
    const first = generateQuizDeck(pool, 1, settings.enabledQuestionTypes)[0];
    return first ? [first] : [];
  });
  const [userAnswer, setUserAnswer] = useState<string | string[]>("");

  const finishSession = useCallback(({ score, attempts }: { score: number; attempts: number }) => {
    const results = pendingStatsRef.current;
    if (results.length > 0) {
      saveStatResultsBatch(results);
      pendingStatsRef.current = [];
    }
    if (!attempts) return;
    saveQuizHistory(score, attempts - score);
    recordItemResults("kana", results.map(({ char, isCorrect }) => ({ itemId: char, correct: isCorrect })));
    recordCompletedSession({ id: sessionIdRef.current, domain: "kana", mode: "mixed", source: state?.from ?? "/practice", startedAt: sessionStartedAtRef.current, total: attempts, correct: score });
  }, [state?.from]);

  const session = useQuizSession({ total, onFinished: finishSession });
  const currentQuestion = deck[session.questionIndex] ?? null;

  const nextQuestion = useCallback((skip = false) => {
    if (session.phase !== (skip ? "answering" : "feedback")) return;
    if (session.questionIndex + 1 < total) {
      const next = buildQuestion(deck);
      if (next) setDeck((current) => [...current, next]);
      setUserAnswer(next?.type === "sequence-order" ? [] : "");
    }
    session.advance(skip ? "skip" : "answered");
  }, [buildQuestion, deck, session, total]);

  const handleSubmit = useCallback((submission?: string | string[]) => {
    if (session.feedback !== null) {
      nextQuestion();
      return;
    }
    if (!currentQuestion) return;
    const answerToCheck = submission !== undefined ? submission : userAnswer;
    let correct = false;
    if (currentQuestion.type === "sequence-order") {
      const expected = currentQuestion.correctAnswer as string[];
      const actual = answerToCheck as string[];
      correct = expected.length === actual.length && expected.every((value, index) => value === actual[index]);
    } else {
      correct = answerToCheck === currentQuestion.correctAnswer;
    }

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
    title: t("quiz.title"),
    backTo: state.from ?? "/practice",
    backLabel: t("quiz.quit"),
    total,
    questionIndex: session.questionIndex,
    score: session.score,
    attempts: session.attempts,
    details: <>
      <strong>{t("quiz.selectedPool")} · {selectedChars.length} {t("quiz.characters")}</strong>
      <div className="quiz-detail-list">
        {selectedChars.slice(0, 12).map((character) => <span lang="ja" key={character}>{character}</span>)}
        {selectedChars.length > 12 && <span>+{selectedChars.length - 12}</span>}
      </div>
    </>,
  };

  if (session.phase === "results") {
    return (
      <QuizWorkspace {...workspace} phase="results" backLabel={t("common.back")}>
        <QuizResults title={t("quiz.results.title")} score={session.score} total={session.attempts}>
          <button type="button" className="btn-primary" onClick={() => navigate(workspace.backTo)}>{t("common.back")}</button>
          <button type="button" className="btn-secondary" onClick={() => navigate("/stats")}>{t("quiz.results.viewStats")}</button>
        </QuizResults>
      </QuizWorkspace>
    );
  }

  if (!currentQuestion) {
    return (
      <QuizWorkspace {...workspace} phase="loading">
        <QuizStatePanel title={t("common.loading")} loading />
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
      onSkip={() => nextQuestion(true)}
    />
  );
};
