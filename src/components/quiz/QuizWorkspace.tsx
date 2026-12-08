import { useEffect, useLayoutEffect, useRef, type ReactNode } from "react";
import { ArrowLeft, ChevronDown } from "lucide-react";
import { useTranslation } from "react-i18next";
import { PrefetchLink } from "../ui/PrefetchLink";
import { QuizFontScope } from "./QuizFontScope";
import "./QuizWorkspace.css";

export interface QuizWorkspaceSession {
  title: string;
  backTo: string;
  backLabel: string;
  phase: "playing" | "loading" | "empty" | "results";
  questionIndex?: number;
  total?: number;
  score?: number;
  attempts?: number;
  details?: ReactNode;
}

interface QuizWorkspaceProps extends QuizWorkspaceSession {
  children: ReactNode;
  actions?: ReactNode;
  advanceReady?: boolean;
  fitKeyboard?: boolean;
}

export const QuizWorkspace = ({
  title, backTo, backLabel, phase, questionIndex = 0, total, score = 0, attempts = 0,
  details, children, actions, advanceReady = false, fitKeyboard = false,
}: QuizWorkspaceProps) => {
  const { t } = useTranslation();
  const workspaceRef = useRef<HTMLDivElement>(null);
  const scrollRef = useRef<HTMLDivElement>(null);
  const actionsRef = useRef<HTMLDivElement>(null);
  const accuracy = attempts ? Math.round((score / attempts) * 100) : 0;
  const showFiniteProgress = Boolean(total && (phase === "playing" || phase === "results"));

  useLayoutEffect(() => {
    const scroller = scrollRef.current;
    if (!scroller || phase === "loading") return;

    scroller.scrollTop = 0;
    if (getComputedStyle(scroller).overflowY === "visible") {
      window.scrollTo({ top: 0, behavior: "instant" });
    }
    scroller.querySelector<HTMLElement>("[data-quiz-heading]")?.focus({ preventScroll: true });
  }, [phase, questionIndex]);

  useLayoutEffect(() => {
    if (!advanceReady) return;
    const button = actionsRef.current?.querySelector<HTMLButtonElement>("[data-quiz-advance]");
    button?.focus({ preventScroll: true });
    if (button && button.getBoundingClientRect().bottom > window.innerHeight && scrollRef.current && getComputedStyle(scrollRef.current).overflowY === "visible") {
      button.scrollIntoView({ block: "nearest", behavior: "instant" });
    }
  }, [advanceReady]);

  useEffect(() => {
    const workspace = workspaceRef.current;
    const viewport = window.visualViewport;
    if (!fitKeyboard || !workspace || !viewport) return;

    const updateHeight = () => {
      const field = document.activeElement;
      const keyboardOpen = field instanceof HTMLInputElement && field.hasAttribute("data-quiz-keyboard")
        && workspace.contains(field) && viewport.scale === 1 && window.innerHeight - viewport.height > 100;
      if (keyboardOpen) {
        workspace.style.setProperty("--quiz-keyboard-height", `${Math.floor(viewport.height)}px`);
        const scroller = scrollRef.current;
        if (scroller && field.getBoundingClientRect().bottom > scroller.getBoundingClientRect().bottom) {
          field.scrollIntoView({ block: "nearest", behavior: "instant" });
        }
      } else {
        workspace.style.removeProperty("--quiz-keyboard-height");
      }
    };
    const resetHeight = () => workspace.style.removeProperty("--quiz-keyboard-height");

    viewport.addEventListener("resize", updateHeight);
    workspace.addEventListener("focusin", updateHeight);
    workspace.addEventListener("focusout", resetHeight);
    return () => {
      viewport.removeEventListener("resize", updateHeight);
      workspace.removeEventListener("focusin", updateHeight);
      workspace.removeEventListener("focusout", resetHeight);
      resetHeight();
    };
  }, [fitKeyboard]);

  return (
    <div ref={workspaceRef} className="quiz-workspace">
      <a className="studio-skip-link" href="#quiz-main">{t("common.skipToMain")}</a>
      <header className="quiz-workspace-header">
        <div className="quiz-toolbar">
          <PrefetchLink to={backTo} className="quiz-exit" aria-label={backLabel} title={backLabel}>
            <ArrowLeft size={20} aria-hidden="true" />
          </PrefetchLink>
          <h1>{title}</h1>
          {showFiniteProgress && total ? (
            <span className="quiz-counter">
              <span className="quiz-sr-only">{t(phase === "results" ? "quiz.completedQuestions" : "quiz.questionProgress", { current: Math.min(questionIndex + 1, total), total })}</span>
              <span aria-hidden="true">{Math.min(questionIndex + 1, total)} <span>/ {total}</span></span>
            </span>
          ) : phase === "playing" && (
            <div className="quiz-counter quiz-counter-open">
              <span>{t("quiz.round", { count: questionIndex + 1 })}</span>
              <span>{t("quiz.scoreCount", { count: score })}</span>
            </div>
          )}
        </div>
        {showFiniteProgress && total && (
          <progress className="quiz-progress" value={Math.min(attempts, total)} max={total} aria-label={t("quiz.sessionProgress")} />
        )}
      </header>

      <main id="quiz-main" className="quiz-workspace-main" tabIndex={-1}>
        <div className="quiz-scroll" ref={scrollRef} tabIndex={0} role="region" aria-label={t("quiz.content")}>
          <div className={`quiz-content${phase === "playing" ? "" : " quiz-content-state"}`}>
            {phase === "playing" ? <QuizFontScope key={questionIndex}>{children}</QuizFontScope> : children}
            {phase === "playing" && (
              <details className="quiz-details">
                <summary>{t("quiz.details")}<ChevronDown size={16} aria-hidden="true" /></summary>
                <div className="quiz-details-content">
                  <dl>
                    <div><dt>{t("quiz.results.score")}</dt><dd>{score}</dd></div>
                    <div><dt>{t("quiz.attempts")}</dt><dd>{attempts}</dd></div>
                    <div><dt>{t("quiz.results.accuracy")}</dt><dd>{accuracy}%</dd></div>
                  </dl>
                  {details}
                </div>
              </details>
            )}
          </div>
        </div>
        {actions != null && <div className="quiz-action-bar" ref={actionsRef}><div className="quiz-action-inner">{actions}</div></div>}
      </main>
    </div>
  );
};
