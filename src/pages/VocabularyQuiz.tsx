import { useEffect, useId, useMemo, useRef, useState } from "react";
import { ArrowRight, RotateCcw } from "lucide-react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { QuizWorkspace } from "../components/quiz/QuizWorkspace";
import { useSettings } from "../contexts/SettingsContext";
import { saveQuizHistory } from "../utils/statsManager";
import { recordCompletedSession, recordItemResults } from "../utils/progressRepository";
import { generateVocabularyQuizDeck } from "../utils/vocabularyQuiz";
import { resolveVocabularyEntriesById } from "../services/vocabularySearchClient";
import type { VocabularyItem } from "../types/Vocabulary";
import type { VocabularyQuizState } from "../types/VocabularyQuiz";
import { QuizFeedback, QuizOption, QuizResults, QuizStatePanel } from "../components/quiz/QuizSurfaces";

export const VocabularyQuiz = () => {
  const { t, i18n } = useTranslation();
  const { settings } = useSettings();
  const location = useLocation();
  const navigate = useNavigate();
  const state = location.state as VocabularyQuizState | null;
  const returnTo = state?.search ? `/vocabulary?${new URLSearchParams(state.search).toString()}` : "/vocabulary";
  const [entries, setEntries] = useState<VocabularyItem[]>([]);
  const [dictionaryState, setDictionaryState] = useState<"loading" | "ready" | "error">("loading");
  const [questionIndex, setQuestionIndex] = useState(0);
  const [selectedAnswer, setSelectedAnswer] = useState<string | null>(null);
  const [score, setScore] = useState(0);
  const [finished, setFinished] = useState(false);
  const [deckSeed, setDeckSeed] = useState(0);
  const historySavedRef = useRef(false);
  const [initialSession] = useState(() => {
    const startedAt = Date.now();
    return { startedAt, id: `vocabulary-${startedAt}-${Math.random().toString(36).slice(2)}` };
  });
  const sessionStartedAtRef = useRef(initialSession.startedAt);
  const answerResultsRef = useRef<Array<{ itemId: string; correct: boolean }>>([]);
  const sessionIdRef = useRef(initialSession.id);

  const promptId = useId();
  const promptTextId = useId();
  const currentLanguage = i18n.language.split("-")[0];
  const entryIds = useMemo(() => state?.entryIds ?? [], [state?.entryIds]);

  useEffect(() => {
    if (!state?.entryIds?.length || state.from !== "/vocabulary") {
      navigate("/vocabulary", { replace: true });
      return;
    }

    let isCurrent = true;
    resolveVocabularyEntriesById(state.entryIds)
      .then(({ entries }) => {
        if (!isCurrent) return;
        setEntries(entries);
        setDictionaryState("ready");
      })
      .catch(() => {
        if (isCurrent) setDictionaryState("error");
      });

    return () => { isCurrent = false; };
  }, [navigate, state]);

  const selectedEntries = useMemo(() => {
    const selected = new Set(entryIds);
    return entries.filter((entry) => entry.id && selected.has(entry.id));
  }, [entries, entryIds]);

  const deck = useMemo(
    () => generateVocabularyQuizDeck(selectedEntries, settings.questionsPerQuiz, currentLanguage),
    [currentLanguage, deckSeed, selectedEntries, settings.questionsPerQuiz],
  );

  const currentQuestion = deck[questionIndex];
  const isCorrect = selectedAnswer !== null && currentQuestion ? selectedAnswer === currentQuestion.correctAnswer : null;

  const finish = () => {
    if (!historySavedRef.current) {
      saveQuizHistory(score, Math.max(deck.length - score, 0));
      recordItemResults("vocabulary", answerResultsRef.current);
      recordCompletedSession({ id: sessionIdRef.current, domain: "vocabulary", mode: "multiple-choice", source: "/vocabulary", startedAt: sessionStartedAtRef.current, total: deck.length, correct: score });
      historySavedRef.current = true;
    }
    setFinished(true);
  };

  const handleAnswer = (answer: string) => {
    if (selectedAnswer !== null || !currentQuestion) return;
    setSelectedAnswer(answer);
    answerResultsRef.current.push({ itemId: currentQuestion.entryId, correct: answer === currentQuestion.correctAnswer });
    if (answer === currentQuestion.correctAnswer) setScore((value) => value + 1);
  };

  const handleNext = () => {
    if (questionIndex >= deck.length - 1) {
      finish();
      return;
    }
    setQuestionIndex((value) => value + 1);
    setSelectedAnswer(null);
  };

  const restart = () => {
    historySavedRef.current = false;
    answerResultsRef.current = [];
    sessionStartedAtRef.current = Date.now();
    sessionIdRef.current = `vocabulary-${sessionStartedAtRef.current}-${Math.random().toString(36).slice(2)}`;
    setDeckSeed((value) => value + 1);
    setQuestionIndex(0);
    setSelectedAnswer(null);
    setScore(0);
    setFinished(false);
  };

  const workspace = {
    title: t("vocabulary.quiz.title"),
    backTo: returnTo,
    backLabel: t("vocabulary.quiz.quit"),
    total: deck.length,
    questionIndex,
    score,
    attempts: questionIndex + (selectedAnswer === null ? 0 : 1),
    details: <p>{t("vocabulary.quiz.sourceLabel")} · {entryIds.length} {t("vocabulary.entries")}</p>,
  };

  if (!state?.entryIds?.length) return null;

  if (dictionaryState === "loading") {
    return (
      <QuizWorkspace {...workspace} phase="loading" backLabel={t("common.back")}>
        <QuizStatePanel title={t("vocabulary.loading")} loading />
      </QuizWorkspace>
    );
  }

  if (dictionaryState === "error" || !currentQuestion) {
    return (
      <QuizWorkspace {...workspace} phase="empty" backLabel={t("common.back")}>
        <QuizStatePanel title={t("vocabulary.quiz.notEnoughTitle")}>
          <p>{t("vocabulary.quiz.notEnoughHint")}</p>
          <Link className="btn-primary" to={returnTo}>{t("vocabulary.quiz.backToVocabulary")}</Link>
        </QuizStatePanel>
      </QuizWorkspace>
    );
  }

  if (finished) {
    return (
      <QuizWorkspace {...workspace} phase="results" backLabel={t("common.back")}>
        <QuizResults title={t("vocabulary.quiz.resultsTitle")} score={score} total={deck.length}>
          <button type="button" className="btn-primary" onClick={restart}><RotateCcw size={16} aria-hidden="true" />{t("vocabulary.quiz.retry")}</button>
          <Link className="btn-secondary" to={returnTo}>{t("vocabulary.quiz.backToVocabulary")}</Link>
        </QuizResults>
      </QuizWorkspace>
    );
  }

  const isAnswered = selectedAnswer !== null;
  const actions = (
    <button type="button" className="btn-primary" data-quiz-advance onClick={handleNext} disabled={!isAnswered}>
      {t(questionIndex === deck.length - 1 ? "vocabulary.quiz.finish" : "vocabulary.quiz.next")}
      <ArrowRight size={17} aria-hidden="true" />
    </button>
  );

  return (
    <QuizWorkspace {...workspace} phase="playing" actions={actions} advanceReady={isAnswered}>
      <article className="quiz-question" aria-labelledby={promptId}>
        <div className="quiz-prompt">
          <h2 id={promptId} aria-describedby={promptTextId} tabIndex={-1} data-quiz-heading>{t("vocabulary.quiz.chooseMeaning")}</h2>
          <p id={promptTextId} className="quiz-prompt-text" lang="ja">{currentQuestion.japanese}</p>
          <p className="quiz-prompt-reading">
            <span lang="ja">{currentQuestion.hiragana}</span>
            {currentQuestion.romaji && <> / {currentQuestion.romaji}</>}
          </p>
        </div>
        <div className="quiz-options" role="group" aria-labelledby={promptId}>
          {currentQuestion.options.map((option) => (
            <QuizOption key={option} disabled={isAnswered}
              correct={isAnswered && option === currentQuestion.correctAnswer}
              incorrect={isCorrect === false && selectedAnswer === option}
              onClick={() => handleAnswer(option)}
            >
              {option}
            </QuizOption>
          ))}
        </div>
        <QuizFeedback correct={isCorrect}>
          <strong>{t(isCorrect ? "vocabulary.quiz.correct" : "vocabulary.quiz.incorrect")}</strong>
          <span>{isCorrect ? t("vocabulary.quiz.correctHint") : t("vocabulary.quiz.correctAnswer", { answer: currentQuestion.correctAnswer })}</span>
        </QuizFeedback>
      </article>
    </QuizWorkspace>
  );
};
