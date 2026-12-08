import { useCallback, useEffect, useId, useLayoutEffect, useMemo, useRef, useState } from "react";
import { ArrowRight, Headphones, Keyboard, Languages, ListChecks, RotateCw, SkipForward, Volume2 } from "lucide-react";
import { useTranslation } from "react-i18next";
import { numberToJapanese, checkNumberAnswer, checkNumericAnswer } from "../utils/numberToJapanese";
import { digitGroup, saveNumberResult } from "../utils/statsManager";
import { getLearningOwner } from "../utils/learningStorage";
import { recordCompletedSession, recordItemResults } from "../utils/progressRepository";
import { useSettings } from "../contexts/SettingsContext";
import { useNotification } from "../contexts/NotificationContext";
import { AppShell } from "../components/ui/AppShell";
import { QuizWorkspace } from "../components/quiz/QuizWorkspace";
import { QuizFeedback, QuizOption } from "../components/quiz/QuizSurfaces";
import { speakJapanese } from "../utils/speechUtils";
import "./Numbers.css";

type QuestionMode = "typing" | "text-to-number" | "multiple-choice" | "listening" | "mixed";
type RoundMode = Exclude<QuestionMode, "mixed">;
type Status = "correct" | "incorrect" | null;

function randomInRange(min: number, max: number) { return Math.floor(Math.random() * (max - min + 1)) + min; }

function generateDistractors(correct: number, min: number, max: number): number[] {
  const distractors = new Set<number>();
  const range = Math.max(10, max - min);
  const strategies: Array<() => number> = [
    () => correct + (Math.random() < 0.5 ? 1 : -1) * Math.pow(10, Math.max(0, Math.floor(Math.log10(Math.max(1, correct))))),
    () => correct + (Math.floor(Math.random() * 9) + 1) * Math.pow(10, Math.max(0, Math.floor(Math.log10(Math.max(1, correct))) - 1)),
    () => correct + (Math.floor(Math.random() * Math.max(10, range / 10)) + 1) * (Math.random() < 0.5 ? 1 : -1),
    () => Math.random() < 0.5 ? correct * 2 : Math.max(1, Math.floor(correct / 2)),
  ];
  for (let attempt = 0; distractors.size < 3 && attempt < 80; attempt++) {
    const candidate = Math.round(strategies[Math.floor(Math.random() * strategies.length)]());
    if (candidate !== correct && candidate >= Math.max(1, min) && candidate <= max) distractors.add(candidate);
  }
  let offset = 1;
  while (distractors.size < 3) { const candidate = correct + offset++; if (candidate !== correct && candidate >= 1 && !distractors.has(candidate)) distractors.add(candidate); }
  return Array.from(distractors);
}

function shuffle<T>(arr: T[]): T[] {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [copy[i], copy[j]] = [copy[j], copy[i]]; }
  return copy;
}

export const Numbers = () => {
  const { t, i18n } = useTranslation();
  const { settings } = useSettings();
  const { showNotification } = useNotification();
  const { numbersMin, numbersMax } = settings;
  const [questionMode, setQuestionMode] = useState<QuestionMode | null>(null);
  const [roundMode, setRoundMode] = useState<RoundMode>("typing");
  const [number, setNumber] = useState(() => randomInRange(numbersMin, numbersMax));
  const [input, setInput] = useState("");
  const [status, setStatus] = useState<Status>(null);
  const [score, setScore] = useState(0);
  const [attempts, setAttempts] = useState(0);
  const [roundIndex, setRoundIndex] = useState(0);
  const [showReading, setShowReading] = useState(false);
  const [choices, setChoices] = useState<number[]>([]);
  const [selectedChoice, setSelectedChoice] = useState<number | null>(null);
  const promptId = useId();
  const promptTextId = useId();
  const formId = useId();
  const inputId = useId();
  const [initialSession] = useState(() => {
    const startedAt = Date.now();
    return { startedAt, id: `numbers-${startedAt}-${Math.random().toString(36).slice(2)}` };
  });
  const sessionStartedAtRef = useRef(initialSession.startedAt);
  const sessionIdRef = useRef(initialSession.id);
  const learningOwnerRef = useRef(getLearningOwner());
  const latestSessionRef = useRef({ mode: questionMode, attempts, score });
  const finalizedSessionRef = useRef<string | null>(null);
  useLayoutEffect(() => {
    latestSessionRef.current = { mode: questionMode, attempts, score };
  }, [questionMode, attempts, score]);
  const japanese = useMemo(() => numberToJapanese(number), [number]);

  const buildChoices = useCallback((n: number) => shuffle([n, ...generateDistractors(n, numbersMin, numbersMax)]), [numbersMin, numbersMax]);

  const resolveRoundMode = useCallback((mode: QuestionMode): RoundMode => {
    if (mode !== "mixed") return mode;
    const modes: RoundMode[] = ["typing", "text-to-number", "multiple-choice", "listening"];
    return modes[Math.floor(Math.random() * modes.length)];
  }, []);

  const startRound = useCallback((mode: QuestionMode, first = false) => {
    setRoundIndex((value) => first ? 0 : value + 1);
    const resolved = resolveRoundMode(mode);
    const next = randomInRange(numbersMin, numbersMax);
    setRoundMode(resolved);
    setShowReading(false);
    setNumber(next);
    setInput("");
    setSelectedChoice(null);
    setStatus(null);
    setChoices(resolved === "multiple-choice" || resolved === "listening" ? buildChoices(next) : []);
  }, [buildChoices, numbersMax, numbersMin, resolveRoundMode]);

  const finishAnswer = useCallback((correct: boolean) => {
    setAttempts((value) => value + 1);
    if (correct) setScore((value) => value + 1);
    setStatus(correct ? "correct" : "incorrect");
    saveNumberResult(number, correct);
    recordItemResults("numbers", [{ itemId: `range-${digitGroup(number)}`, correct }]);
  }, [number]);

  const finalizeSession = useCallback(() => {
    if (!questionMode || attempts === 0 || finalizedSessionRef.current === sessionIdRef.current) return;
    recordCompletedSession({ id: sessionIdRef.current, domain: "numbers", mode: questionMode, source: "/numbers", startedAt: sessionStartedAtRef.current, total: attempts, correct: score });
    finalizedSessionRef.current = sessionIdRef.current;
  }, [attempts, questionMode, score]);

  useEffect(() => () => {
    const latest = latestSessionRef.current;
    if (getLearningOwner() !== learningOwnerRef.current) return;
    if (!latest.mode || latest.attempts === 0 || finalizedSessionRef.current === sessionIdRef.current) return;
    recordCompletedSession({ id: sessionIdRef.current, domain: "numbers", mode: latest.mode, source: "/numbers", startedAt: sessionStartedAtRef.current, total: latest.attempts, correct: latest.score });
    finalizedSessionRef.current = sessionIdRef.current;
  }, []);

  const handleSubmit = useCallback(() => {
    if (status !== null || !input.trim()) return;
    finishAnswer(roundMode === "text-to-number" ? checkNumericAnswer(number, input) : checkNumberAnswer(number, input));
  }, [finishAnswer, input, number, roundMode, status]);

  const handleChoiceSelect = useCallback((choice: number) => {
    if (status !== null) return;
    setSelectedChoice(choice);
    finishAnswer(choice === number);
  }, [finishAnswer, number, status]);

  const readAloud = useCallback(() => {
    const notifyUnavailable = () => showNotification(t("numbers.audioUnavailable"), "info");
    if (!speakJapanese(japanese.hiragana, { onError: notifyUnavailable })) notifyUnavailable();
  }, [japanese.hiragana, showNotification, t]);

  const modeOptions: Array<{ id: QuestionMode; label: string; descKey: string; Icon: typeof Keyboard }> = [
    { id: "mixed", label: t("numbers.modeMixed"), descKey: "numbers.modeMixedDesc", Icon: RotateCw },
    { id: "typing", label: t("numbers.modeTyping"), descKey: "numbers.modeTypingDesc", Icon: Keyboard },
    { id: "text-to-number", label: t("numbers.modeTextToNumber"), descKey: "numbers.modeTextToNumberDesc", Icon: Languages },
    { id: "multiple-choice", label: t("numbers.modeChoice"), descKey: "numbers.modeChoiceDesc", Icon: ListChecks },
    { id: "listening", label: t("numbers.modeListening"), descKey: "numbers.modeListeningDesc", Icon: Headphones },
  ];

  const activeMode = modeOptions.find(({ id }) => id === questionMode);
  const chooseMode = useCallback((mode: QuestionMode) => {
    finalizeSession();
    setScore(0);
    setAttempts(0);
    setStatus(null);
    setInput("");
    setSelectedChoice(null);
    setQuestionMode(mode);
    startRound(mode, true);
    sessionStartedAtRef.current = Date.now();
    sessionIdRef.current = `numbers-${Date.now()}-${Math.random().toString(36).slice(2)}`;
    finalizedSessionRef.current = null;
  }, [finalizeSession, startRound]);

  if (!questionMode) {
    return (
      <AppShell title={t("numbers.title")}>
        <div className="numbers-home container">
          <header className="numbers-home-header">
            <div>
              <h1>{t("numbers.homeTitle")}</h1>
              <p>{t("numbers.homeSubtitle")}</p>
            </div>
            <div className="numbers-home-range glass-panel">
              <span>{t("numbers.rangeLabel")}</span>
              <strong>{numbersMin.toLocaleString(i18n.language)}–{numbersMax.toLocaleString(i18n.language)}</strong>
              <small>{t("numbers.rangeHint")}</small>
            </div>
          </header>

          <section className="numbers-mode-grid" aria-label={t("numbers.chooseMode")}>
            {modeOptions.map(({ id, label, descKey, Icon }) => (
              <button key={id} className={`numbers-mode-card ${id === "mixed" ? "featured" : ""}`} onClick={() => chooseMode(id)}>
                <span className="numbers-mode-card-icon"><Icon size={22} /></span>
                <span className="numbers-mode-card-copy"><strong>{label}</strong><small>{t(descKey)}</small></span>
                <ArrowRight size={17} className="numbers-mode-card-arrow" />
              </button>
            ))}
          </section>
          <p className="numbers-home-note">{t("numbers.homeNote")}</p>
        </div>
      </AppShell>
    );
  }

  const isTyping = roundMode === "typing" || roundMode === "text-to-number";
  const isListening = roundMode === "listening";
  const prompt = t(isListening ? "numbers.promptListening" : roundMode === "typing" ? "numbers.prompt" : "numbers.promptChoice");
  const readingVisible = !isListening || showReading || status !== null;
  const isCorrect = status === null ? null : status === "correct";
  const displayNumber = number.toLocaleString(i18n.language);
  const range = t("numbers.range", { min: numbersMin.toLocaleString(i18n.language), max: numbersMax.toLocaleString(i18n.language) });

  const actions = status !== null ? (
    <button className="btn-primary" type="button" data-quiz-advance onClick={() => startRound(questionMode)}>
      {t("numbers.next")}<ArrowRight size={17} aria-hidden="true" />
    </button>
  ) : isTyping ? (
    <>
      <button className="btn-secondary" type="button" onClick={() => startRound(questionMode)}>
        <SkipForward size={16} aria-hidden="true" />{t("numbers.skip")}
      </button>
      <button className="btn-primary" type="submit" form={formId} disabled={!input.trim()}>
        {t("quiz.actions.check")}
      </button>
    </>
  ) : (
    <button className="btn-primary" type="button" disabled>
      {t("numbers.next")}<ArrowRight size={17} aria-hidden="true" />
    </button>
  );

  return (
    <QuizWorkspace title={t("numbers.title")} phase="playing" questionIndex={roundIndex}
      score={score} attempts={attempts} backTo="/" backLabel={t("common.back")}
      actions={actions} advanceReady={status !== null} fitKeyboard={isTyping && status === null}
      details={<p>{t("numbers.activeMode")}: {activeMode?.label} · {range}</p>}
    >
      <article className="quiz-question" aria-labelledby={promptId}>
        <div className="numbers-question-meta">
          <span>{activeMode?.label}</span>
          <button type="button" className="numbers-change-mode" onClick={() => { finalizeSession(); setQuestionMode(null); }}>
            {t("numbers.changeMode")}
          </button>
        </div>

        <div className="quiz-prompt">
          <h2 id={promptId} aria-describedby={readingVisible ? promptTextId : undefined} tabIndex={-1} data-quiz-heading>{prompt}</h2>
          {roundMode === "typing" ? (
            <p id={promptTextId} className="quiz-prompt-text is-glyph">{displayNumber}</p>
          ) : readingVisible && (
            <>
              <p id={promptTextId} className="quiz-prompt-text" lang="ja">{japanese.hiragana}</p>
              {!isTyping && <p className="quiz-prompt-reading">{japanese.romaji}</p>}
            </>
          )}
          {isListening && (
            <div className="numbers-listening-actions">
              <button type="button" className="btn-secondary" onClick={readAloud}><Volume2 size={17} aria-hidden="true" />{t("numbers.playAudio")}</button>
              {!readingVisible && <button type="button" className="btn-secondary" onClick={() => setShowReading(true)}>{t("numbers.showReading")}</button>}
            </div>
          )}
        </div>

        {isTyping ? (
          <form id={formId} onSubmit={(event) => { event.preventDefault(); handleSubmit(); }}>
            <label htmlFor={inputId} className="quiz-sr-only">{t("numbers.answer")}</label>
            <input id={inputId} className="numbers-input" data-quiz-keyboard type="text"
              inputMode={roundMode === "text-to-number" ? "numeric" : "text"} enterKeyHint="done"
              value={input} onChange={(event) => setInput(event.target.value)} disabled={status !== null}
              placeholder={t(roundMode === "text-to-number" ? "numbers.numberPlaceholder" : "numbers.placeholder")}
              autoComplete="off" autoCapitalize="none" spellCheck={false}
            />
          </form>
        ) : (
          <div className="quiz-options quiz-options-compact" role="group" aria-labelledby={promptId}>
            {choices.map((choice) => (
              <QuizOption key={choice} disabled={status !== null} onClick={() => handleChoiceSelect(choice)}
                correct={status !== null && choice === number} incorrect={status === "incorrect" && choice === selectedChoice}
              >
                {choice.toLocaleString(i18n.language)}
              </QuizOption>
            ))}
          </div>
        )}

        <QuizFeedback correct={isCorrect}>
          {isCorrect ? <strong>{t("quiz.feedback.correct")}</strong> : (
            <>
              <strong>{t("quiz.feedback.incorrect")}{roundMode === "text-to-number" ? displayNumber : japanese.romaji}</strong>
              {roundMode !== "text-to-number" && <span lang="ja">{japanese.hiragana}</span>}
            </>
          )}
        </QuizFeedback>
      </article>
    </QuizWorkspace>
  );
};
