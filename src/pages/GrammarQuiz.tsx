import { use, useId, useMemo, useRef, useState } from "react";
import { ArrowRight, Eye, EyeOff, RotateCcw } from "lucide-react";
import { Link, Navigate, useLocation, useParams, useSearchParams } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { QuizWorkspace } from "../components/quiz/QuizWorkspace";
import { QuizFeedback, QuizOption, QuizResults, QuizStatePanel } from "../components/quiz/QuizSurfaces";
import type { GrammarExercise, GrammarExerciseSetId, GrammarLesson, GrammarLessonPart, GrammarLocale } from "../data/grammar";
import { recordCompletedSession, recordGrammarPartCompletion, recordItemResults } from "../utils/progressRepository";
import { getGrammarTrackDescriptor, getLegacyGrammarRedirect, loadGrammarLesson, type GrammarTrackDescriptor } from "../data/grammarCatalog";
import { isGrammarPassingScore } from "../utils/grammarCompletion";
import { japaneseTextLanguage } from "../utils/japaneseText";
import "./GrammarQuiz.css";

const localeFor = (language: string): GrammarLocale => language.toLowerCase().startsWith("es") ? "es" : "en";

const shuffle = <T,>(values: readonly T[]): T[] => {
  const shuffled = [...values];
  for (let index = shuffled.length - 1; index > 0; index -= 1) {
    const swapIndex = Math.floor(Math.random() * (index + 1));
    [shuffled[index], shuffled[swapIndex]] = [shuffled[swapIndex], shuffled[index]];
  }
  return shuffled;
};

const buildDeck = (pool: readonly GrammarExercise[]): GrammarExercise[] =>
  shuffle(pool).map((question) => ({ ...question, options: shuffle(question.options) }));

export const GrammarQuiz = () => {
  const location = useLocation();
  const { trackId = "", lessonId = "" } = useParams();
  const legacyRedirect = trackId === "genki" ? getLegacyGrammarRedirect(lessonId, location.search, true) : undefined;
  if (legacyRedirect) return <Navigate to={legacyRedirect} replace />;
  return <GrammarQuizRoute trackId={trackId} lessonId={lessonId} />;
};

function GrammarQuizRoute({ trackId, lessonId }: { trackId: string; lessonId: string }) {
  const [searchParams] = useSearchParams();
  const lesson = use(loadGrammarLesson(trackId, lessonId));
  const track = getGrammarTrackDescriptor(trackId);
  const requestedPartId = searchParams.get("part");
  const activePart = lesson?.parts.find((part) => part.id === requestedPartId) ?? lesson?.parts[0];
  const requestedSets = searchParams.get("sets") ?? "";
  if (!lesson || !track || !activePart) return <Navigate to="/grammar" replace />;
  return <GrammarQuizRound key={lesson.id + ":" + activePart.id + ":" + requestedSets} lesson={lesson} track={track} activePart={activePart} requestedSets={requestedSets} />;
}

function GrammarQuizRound({ lesson, track, activePart, requestedSets }: { lesson: GrammarLesson; track: GrammarTrackDescriptor; activePart: GrammarLessonPart; requestedSets: string }) {
  const { t, i18n } = useTranslation();
  const locale = localeFor(i18n.language);
  const selectedSetIds = useMemo(() => {
    const validIds = new Set<GrammarExerciseSetId>(activePart?.exerciseSets.map((set) => set.id));
    const normalized = requestedSets.split(",").flatMap((id) => id === "wa-desu" ? ["wa", "desu"] : [id]);
    const requested = normalized.filter((id): id is GrammarExerciseSetId => validIds.has(id as GrammarExerciseSetId));
    const uniqueRequested = [...new Set(requested)];
    return uniqueRequested.length ? uniqueRequested : (activePart?.exerciseSets.map((set) => set.id) ?? []);
  }, [activePart, requestedSets]);
  const pool = useMemo(() => activePart?.exercises.filter((item) => selectedSetIds.includes(item.setId)) ?? [], [activePart, selectedSetIds]);
  const [deck, setDeck] = useState<GrammarExercise[]>(() => buildDeck(pool));
  const [questionIndex, setQuestionIndex] = useState(0);
  const [selectedAnswer, setSelectedAnswer] = useState<string | null>(null);
  const [revealedTranslationId, setRevealedTranslationId] = useState<string | null>(null);
  const [score, setScore] = useState(0);
  const [finished, setFinished] = useState(false);
  const answerResultsRef = useRef<Array<{ itemId: string; correct: boolean }>>([]);
  const [initialSession] = useState(() => {
    const startedAt = Date.now();
    return { startedAt, id: `grammar-${startedAt}-${Math.random().toString(36).slice(2)}` };
  });
  const sessionIdRef = useRef(initialSession.id);
  const sessionStartedAtRef = useRef(initialSession.startedAt);
  const promptId = useId();
  const promptTextId = useId();
  const currentQuestion = deck[questionIndex];
  const isAnswered = selectedAnswer !== null;
  const isCorrect = currentQuestion && selectedAnswer ? selectedAnswer === currentQuestion.answer : null;
  const questionInstruction = currentQuestion?.instruction?.[locale] ?? t("grammar.chooseParticle");
  const isTranslationVisible = revealedTranslationId === currentQuestion?.id;
  const translationId = currentQuestion
    ? `grammar-question-translation-${currentQuestion.id.replace(/[^a-zA-Z0-9_-]/g, "-")}`
    : "grammar-question-translation";

  const finish = () => {
    recordItemResults("grammar", answerResultsRef.current);
    recordCompletedSession({ id: sessionIdRef.current, domain: "grammar", mode: "multiple-choice", source: `/grammar/${track.id}/${lesson.id}?part=${activePart.id}`, startedAt: sessionStartedAtRef.current, total: deck.length, correct: score });
    if (isGrammarPassingScore(score, deck.length)) recordGrammarPartCompletion(track.id, lesson.id, activePart.id);
    setFinished(true);
  };

  const handleAnswer = (answer: string) => {
    if (isAnswered || !currentQuestion) return;
    const correct = answer === currentQuestion.answer;
    setSelectedAnswer(answer);
    answerResultsRef.current.push({ itemId: currentQuestion.id, correct });
    if (correct) setScore((value) => value + 1);
  };

  const handleNext = () => {
    if (!currentQuestion) return;
    if (questionIndex >= deck.length - 1) {
      finish();
      return;
    }
    setQuestionIndex((value) => value + 1);
    setSelectedAnswer(null);
    setRevealedTranslationId(null);
  };

  const restart = () => {
    answerResultsRef.current = [];
    sessionIdRef.current = `grammar-${Date.now()}-${Math.random().toString(36).slice(2)}`;
    sessionStartedAtRef.current = Date.now();
    setDeck(buildDeck(pool));
    setQuestionIndex(0);
    setSelectedAnswer(null);
    setRevealedTranslationId(null);
    setScore(0);
    setFinished(false);
  };

  const lessonPath = `/grammar/${track.id}/${lesson.id}?part=${encodeURIComponent(activePart.id)}`;
  const selectedSetLabels = activePart.exerciseSets.filter((set) => selectedSetIds.includes(set.id)).map((set) => set.label[locale]);

  const workspace = {
    title: lesson.title[locale],
    backTo: lessonPath,
    backLabel: t("grammar.quitQuiz"),
    total: deck.length,
    questionIndex,
    score,
    attempts: questionIndex + (isAnswered ? 1 : 0),
    details: <>
      <p>{track.title[locale]} · {activePart.title[locale]}</p>
      <strong>{t("grammar.selectedSets")}</strong>
      <div className="quiz-detail-list">{selectedSetLabels.map((label) => <span key={label}>{label}</span>)}</div>
    </>,
  };

  if (!deck.length || !currentQuestion) {
    return (
      <QuizWorkspace {...workspace} phase="empty" backLabel={t("grammar.backToLesson")}>
        <QuizStatePanel title={t("grammar.noExercises")}>
          <Link className="btn-primary" to={lessonPath}>{t("grammar.backToLesson")}</Link>
        </QuizStatePanel>
      </QuizWorkspace>
    );
  }

  if (finished) {
    return (
      <QuizWorkspace {...workspace} phase="results" backLabel={t("grammar.backToLesson")}>
        <QuizResults title={t("grammar.resultsTitle")} score={score} total={deck.length}>
          <button className="btn-primary" type="button" onClick={restart}><RotateCcw size={16} aria-hidden="true" />{t("grammar.tryAgain")}</button>
          <Link className="btn-secondary" to={lessonPath}>{t("grammar.backToLesson")}<ArrowRight size={16} aria-hidden="true" /></Link>
        </QuizResults>
      </QuizWorkspace>
    );
  }

  const actions = (
    <button className="btn-primary" type="button" data-quiz-advance onClick={handleNext} disabled={!isAnswered}>
      {t(questionIndex === deck.length - 1 ? "grammar.finish" : "grammar.next")}<ArrowRight size={17} aria-hidden="true" />
    </button>
  );

  return (
    <QuizWorkspace {...workspace} phase="playing" actions={actions} advanceReady={isAnswered}>
      <article className="quiz-question" aria-labelledby={promptId}>
        <div className="quiz-prompt">
          <div className="grammar-quiz-instruction">
            <h2 id={promptId} aria-describedby={promptTextId} tabIndex={-1} data-quiz-heading>{questionInstruction}</h2>
            <span>{t(`grammar.difficulty.${currentQuestion.difficulty}`)}</span>
          </div>
          <p id={promptTextId} className="quiz-prompt-text" lang={japaneseTextLanguage(currentQuestion.sentence)}>
            {currentQuestion.promptKind === "choice" ? currentQuestion.sentence : currentQuestion.sentence.split("___").map((part, index, parts) => (
              <span key={index}>{part}{index < parts.length - 1 && <strong className="grammar-blank">?</strong>}</span>
            ))}
          </p>
          <button type="button" className="btn-secondary"
            onClick={() => setRevealedTranslationId(isTranslationVisible ? null : currentQuestion.id)}
            aria-expanded={isTranslationVisible} aria-controls={translationId}
          >
            {isTranslationVisible ? <EyeOff size={16} aria-hidden="true" /> : <Eye size={16} aria-hidden="true" />}
            {t(isTranslationVisible ? "quiz.actions.hideHint" : "quiz.actions.showHint")}
          </button>
          <p id={translationId} className="quiz-prompt-reading" hidden={!isTranslationVisible}>{currentQuestion.translation[locale]}</p>
        </div>
        <div className="quiz-options" role="group" aria-labelledby={promptId}>
          {currentQuestion.options.map((option) => (
            <QuizOption key={option} disabled={isAnswered} lang={japaneseTextLanguage(option)}
              correct={isAnswered && option === currentQuestion.answer}
              incorrect={isCorrect === false && selectedAnswer === option}
              onClick={() => handleAnswer(option)}
            >
              {option}
            </QuizOption>
          ))}
        </div>
        <QuizFeedback correct={isCorrect}>
          <strong>{t(isCorrect ? "grammar.correct" : "grammar.incorrect")}</strong>
          <span>{currentQuestion.explanation[locale]}</span>
          {isCorrect === false && <em>{t("grammar.correctAnswer", { answer: currentQuestion.answer })}</em>}
        </QuizFeedback>
      </article>
    </QuizWorkspace>
  );
};
