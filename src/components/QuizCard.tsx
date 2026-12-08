import { lazy, Suspense, useId, useRef, useState, useEffect, useCallback, memo } from "react";
import { ArrowRight, Eye, EyeOff, Volume2 } from "lucide-react";
import { useTranslation } from "react-i18next";
import type { QuizQuestion } from "../types/QuizTypes";
import type { KanaCanvasRef } from "./KanaCanvas";
import { speakJapanese } from "../utils/speechUtils";
import { japaneseTextLanguage } from "../utils/japaneseText";
import { useNotification } from "../contexts/NotificationContext";
import { QuizWorkspace, type QuizWorkspaceSession } from "./quiz/QuizWorkspace";
import { QuizFeedback, QuizOption } from "./quiz/QuizSurfaces";
import "./QuizCard.css";

const LazyKanaCanvas = lazy(() => import("./KanaCanvas").then((module) => ({ default: module.KanaCanvas })));

const PROMPT_KEYS = {
  "single-choice-romaji": "quiz.prompts.romaji",
  "single-choice-kana": "quiz.prompts.kana",
  "sequence-order": "quiz.prompts.sequence",
  "pair-match": "quiz.prompts.pair",
  "drawing-kana": "quiz.prompts.drawing",
  "listening-choice": "quiz.prompts.listening",
} as const;

interface QuizCardProps {
  workspace: QuizWorkspaceSession;
  question: QuizQuestion;
  userAnswer: string | string[];
  isCorrect: boolean | null;
  onAnswer: (value: string | string[]) => void;
  onSubmit: (value?: string | string[]) => void;
  onOverride?: () => void;
  onSkip?: () => void;
  longChoices?: boolean;
  promptLabel?: string;
}

export const QuizCard = memo(({
  workspace, question, userAnswer, isCorrect, onAnswer, onSubmit, onOverride, onSkip, longChoices = false, promptLabel,
}: QuizCardProps) => {
  const { t } = useTranslation();
  const { showNotification } = useNotification();
  const promptId = useId();
  const hintId = useId();
  const promptTextId = useId();
  const isSequence = question.type === "sequence-order";
  const isDrawing = question.type === "drawing-kana";
  const isListening = question.type === "listening-choice";
  const isSubmitted = isCorrect !== null;
  const isLast = workspace.questionIndex === (workspace.total ?? 0) - 1;
  const sequence = Array.isArray(userAnswer) ? userAnswer : [];
  const slotCount = Array.isArray(question.correctAnswer) ? question.correctAnswer.length : 0;
  const correctAnswer = Array.isArray(question.correctAnswer) ? question.correctAnswer.join("") : question.correctAnswer;
  const [canvasReady, setCanvasReady] = useState(false);
  const [checking, setChecking] = useState(false);
  const advanceRef = useRef<HTMLButtonElement>(null);
  const poolRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<KanaCanvasRef | null>(null);
  const [hintQuestion, setHintQuestion] = useState<QuizQuestion | null>(null);
  const showHint = hintQuestion === question;
  const setCanvas = useCallback((canvas: KanaCanvasRef | null) => {
    canvasRef.current = canvas;
    setCanvasReady(Boolean(canvas));
  }, []);

  const handleDrawingVerify = useCallback((accuracy: number) => {
    if (canvasRef.current) onSubmit(accuracy >= 70 ? correctAnswer : "FAILED_DRAW");
  }, [correctAnswer, onSubmit]);

  useEffect(() => {
    if (question.type === "listening-choice") speakJapanese(question.prompt);
  }, [question]);

  const playAudio = () => {
    const notifyUnavailable = () => showNotification(t("quiz.actions.audioUnavailable"), "info");
    if (!speakJapanese(question.prompt, { onError: notifyUnavailable })) notifyUnavailable();
  };

  const handleCheck = async () => {
    if (!isDrawing) {
      onSubmit();
      return;
    }
    const canvas = canvasRef.current;
    if (!canvas || checking) return;
    setChecking(true);
    try {
      const result = await canvas.check();
      if (canvasRef.current !== canvas) return;
      if (result === "unavailable") showNotification(t("canvas.liveError"), "error");
      if (result === "empty") showNotification(t("canvas.emptyDrawing"), "info");
    } finally {
      if (canvasRef.current) setChecking(false);
    }
  };

  const actions = isSubmitted ? (
    <>
      {isCorrect === false && isDrawing && onOverride && (
        <button type="button" className="btn-secondary" onClick={() => {
          onOverride();
          advanceRef.current?.focus({ preventScroll: true });
        }}>{t("quiz.actions.override")}</button>
      )}
      <button type="button" className="btn-primary" ref={advanceRef} data-quiz-advance onClick={() => onSubmit()}>
        {t(isLast ? "quiz.actions.finish" : "quiz.actions.next")}<ArrowRight size={17} aria-hidden="true" />
      </button>
    </>
  ) : !isDrawing && !isSequence ? (
    <button type="button" className="btn-primary" disabled>
      {t(isLast ? "quiz.actions.finish" : "quiz.actions.next")}<ArrowRight size={17} aria-hidden="true" />
    </button>
  ) : (
    <>
      {isDrawing && onSkip && <button className="btn-secondary" type="button" disabled={checking} onClick={onSkip}>{t("quiz.actions.skipDrawing")}</button>}
      <button type="button" className="btn-primary" onClick={handleCheck}
        disabled={isSequence ? sequence.length !== slotCount : !canvasReady || checking}>
        {t(checking ? "quiz.actions.checking" : "quiz.actions.check")}
      </button>
    </>
  );

  return (
    <QuizWorkspace {...workspace} actions={actions} advanceReady={isSubmitted}>
      <article className="quiz-question" aria-labelledby={promptId}>
        <div className="quiz-prompt">
          <h2 id={promptId} aria-describedby={isListening ? undefined : promptTextId} tabIndex={-1} data-quiz-heading>{promptLabel ?? t(PROMPT_KEYS[question.type])}</h2>
          {isListening ? (
            <>
              <div className="quiz-listening-controls">
                <button type="button" className="btn-secondary" onClick={playAudio}>
                  <Volume2 size={18} aria-hidden="true" />{t("quiz.actions.playAudio")}
                </button>
                <button type="button" className="btn-secondary" aria-expanded={showHint} aria-controls={hintId}
                  onClick={() => setHintQuestion(showHint ? null : question)}
                >
                  {showHint ? <EyeOff size={17} aria-hidden="true" /> : <Eye size={17} aria-hidden="true" />}
                  {t(showHint ? "quiz.actions.hideHint" : "quiz.actions.showHint")}
                </button>
              </div>
              <p id={hintId} hidden={!showHint} className="quiz-prompt-reading" lang={japaneseTextLanguage(question.hint || question.prompt)}>
                {question.hint || question.prompt}
              </p>
            </>
          ) : (
            <p id={promptTextId} className={`quiz-prompt-text${question.prompt.length <= 6 ? " is-glyph" : ""}`} lang={japaneseTextLanguage(question.prompt)}>
              {question.prompt}
            </p>
          )}
        </div>

        {isSequence ? (
          <div className="quiz-sequence">
            <div className="quiz-sequence-slots" role="group" aria-label={t("quiz.sequenceAnswer")}>
              {Array.from({ length: slotCount }, (_, index) => {
                const char = sequence[index];
                return char ? (
                  <button type="button" className="quiz-sequence-slot is-filled" key={index} disabled={isSubmitted}
                    aria-label={t("quiz.removeSequenceCharacter", { char, position: index + 1 })}
                    onClick={(event) => {
                      onAnswer(sequence.filter((_, position) => position !== index));
                      if (event.detail === 0) poolRef.current?.querySelector("button")?.focus();
                    }}
                  >
                    <span lang="ja">{char}</span>
                  </button>
                ) : <span className="quiz-sequence-slot" key={index} aria-hidden="true" />;
              })}
            </div>
            <div className="quiz-sequence-pool" ref={poolRef} role="group" aria-label={t("quiz.sequencePool")}>
              {question.options.map((char, index) => (
                <button type="button" className="quiz-option" key={index} lang="ja"
                  disabled={isSubmitted} aria-disabled={sequence.length >= slotCount}
                  onClick={() => { if (sequence.length < slotCount) onAnswer([...sequence, char]); }}
                >
                  {char}
                </button>
              ))}
            </div>
          </div>
        ) : isDrawing ? (
          <Suspense fallback={<p role="status">{t("quiz.actions.loadingDrawing")}</p>}>
            <LazyKanaCanvas ref={setCanvas} targetChar={correctAnswer} isRevealed={isSubmitted} isInputLocked={checking}
              onVerify={handleDrawingVerify}
            />
          </Suspense>
        ) : (
          <div className={`quiz-options${longChoices || isListening ? "" : " quiz-options-compact"}`} role="group" aria-labelledby={promptId}>
            {question.options.map((option, index) => (
              <QuizOption key={index} disabled={isSubmitted} lang={japaneseTextLanguage(option)}
                correct={isSubmitted && option === correctAnswer}
                incorrect={isCorrect === false && option === userAnswer}
                onClick={() => onSubmit(option)}
              >
                {option}
              </QuizOption>
            ))}
          </div>
        )}

        <QuizFeedback correct={isCorrect}>
          {isCorrect
            ? <strong>{t("quiz.feedback.correct")}</strong>
            : <strong>{t("quiz.feedback.incorrect")} <span lang={japaneseTextLanguage(correctAnswer)}>{correctAnswer}</span></strong>}
        </QuizFeedback>
      </article>
    </QuizWorkspace>
  );
});

QuizCard.displayName = "QuizCard";
