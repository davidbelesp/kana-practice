import type { ComponentPropsWithoutRef, ReactNode } from "react";
import { Check, X } from "lucide-react";
import { useTranslation } from "react-i18next";

type QuizOptionProps = ComponentPropsWithoutRef<"button"> & {
  correct: boolean;
  incorrect: boolean;
  lang?: string;
};

export const QuizOption = ({ correct, incorrect, children, lang, ...buttonProps }: QuizOptionProps) => (
  <button type="button" className={`quiz-option quiz-choice${correct ? " is-correct" : incorrect ? " is-incorrect" : ""}`} {...buttonProps}>
    <span lang={lang}>{children}</span>
    <span className="quiz-choice-mark" aria-hidden="true">
      {correct ? <Check size={17} /> : incorrect ? <X size={17} /> : null}
    </span>
  </button>
);

export const QuizFeedback = ({ correct, children }: { correct: boolean | null; children: ReactNode }) => (
  <div className="quiz-feedback" data-open={correct !== null ? "" : undefined}>
    <div className="quiz-feedback-reveal" role="status">
      {correct !== null && (
        <div className={`quiz-feedback-message ${correct ? "is-correct" : "is-incorrect"}`}>
          {correct ? <Check size={18} aria-hidden="true" /> : <X size={18} aria-hidden="true" />}
          <div>{children}</div>
        </div>
      )}
    </div>
  </div>
);

export const QuizStatePanel = ({ title, loading = false, children }: { title: string; loading?: boolean; children?: ReactNode }) => (
  <section className="quiz-state-panel">
    {loading && <span className="quiz-spinner" aria-hidden="true" />}
    <h2 tabIndex={-1} data-quiz-heading role={loading ? "status" : undefined}>{title}</h2>
    {children}
  </section>
);

export const QuizResults = ({
  title, score, total, children,
}: { title: string; score: number; total: number; children: ReactNode }) => {
  const { t } = useTranslation();
  return (
    <QuizStatePanel title={title}>
      <div className="quiz-result-score">{score}<span> / {total}</span></div>
      <p>{t("quiz.results.accuracy")}: {total ? Math.round((score / total) * 100) : 0}%</p>
      <div className="quiz-result-actions">{children}</div>
    </QuizStatePanel>
  );
};
