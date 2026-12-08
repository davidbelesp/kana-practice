import {
  useRef,
  useImperativeHandle,
  forwardRef,
  useState,
  useCallback,
  useEffect,
} from "react";
import { useTranslation } from "react-i18next";
import {
  ReactSketchCanvas,
  type ReactSketchCanvasRef,
} from "react-sketch-canvas";
import handwriting from "../utils/handwriting";
import "./KanaCanvas.css";

interface KanaCanvasProps {
  targetChar: string;
  onVerify: (accuracy: number) => void;
  isRevealed: boolean;
  isInputLocked?: boolean;
  variant?: "quiz" | "free";
  showFeedback?: boolean;
  autoRecognize?: boolean;
  onRecognized?: (results: string[]) => void;
  onRecognitionStateChange?: (state: "idle" | "recognizing" | "ready" | "error") => void;
  onCleared?: () => void;
}

interface SketchPoint {
  x: number;
  y: number;
}

interface SketchPath {
  paths: SketchPoint[];
}

export interface KanaCanvasRef {
  check: () => Promise<"graded" | "empty" | "unavailable">;
  recognize: () => Promise<string[]>;
  clear: () => void;
  getPaths: () => Promise<SketchPath[]>;
}

export const KanaCanvas = forwardRef<KanaCanvasRef, KanaCanvasProps>(
  ({
    targetChar,
    onVerify,
    isRevealed,
    isInputLocked = false,
    variant = "quiz",
    showFeedback = true,
    autoRecognize = true,
    onRecognized,
    onRecognitionStateChange,
    onCleared,
  }, ref) => {
    const { t } = useTranslation();
    const sketchRef = useRef<ReactSketchCanvasRef>(null);
    const [lastScore, setLastScore] = useState<number | null>(null);
    const [isPassing, setIsPassing] = useState(false);
    const [isProcessing, setIsProcessing] = useState(false);
    const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
    const targetCharRef = useRef(targetChar);
    const strokeVersionRef = useRef(0);
    const recognizedStrokeVersionRef = useRef(0);
    const requestVersionRef = useRef(0);

    useEffect(() => () => {
      if (timerRef.current) clearTimeout(timerRef.current);
      requestVersionRef.current += 1;
    }, []);

    useEffect(() => {
      targetCharRef.current = targetChar;
    }, [targetChar]);

    const runRecognition = useCallback(async (): Promise<string[] | null | undefined> => {
      if (!sketchRef.current) return null;
      const requestVersion = ++requestVersionRef.current;
      const strokeVersion = strokeVersionRef.current;
      setIsProcessing(true);
      onRecognitionStateChange?.("recognizing");

      const paths = await sketchRef.current.exportPaths().catch(() => null);
      if (requestVersion !== requestVersionRef.current) return null;
      const finish = (state: "ready" | "error") => {
        setIsProcessing(false);
        onRecognitionStateChange?.(state);
      };
      if (paths === null) {
        finish("error");
        return null;
      }
      if (paths.length === 0) {
        finish("ready");
        return undefined;
      }

      const trace = paths.map((p: SketchPath) => {
        const strokeX: number[] = [];
        const strokeY: number[] = [];
        const strokeT: number[] = [];
        p.paths.forEach((point: SketchPoint) => {
          strokeX.push(point.x);
          strokeY.push(point.y);
          strokeT.push(0);
        });
        return [strokeX, strokeY, strokeT];
      });

      return new Promise<string[] | null>((resolve) => {
        handwriting.recognize(
          trace,
          {
            language: "ja",
            numOfReturn: 10,
          },
          (results: string[]) => {
            if (requestVersion !== requestVersionRef.current) {
              resolve(null);
              return;
            }
            if (strokeVersion !== strokeVersionRef.current) { finish("ready"); resolve(null); return; }
            onRecognized?.(results);
            finish("ready");
            resolve(results);
          },
          (err: Error) => {
            if (requestVersion !== requestVersionRef.current) {
              resolve(null);
              return;
            }
            if (strokeVersion !== strokeVersionRef.current) { finish("ready"); resolve(null); return; }
            console.error("OCR Error:", err.message);
            finish("error");
            resolve(null);
          },
        );
      });
    }, [onRecognized, onRecognitionStateChange]);

    const handleClear = useCallback(() => {
      sketchRef.current?.clearCanvas();
      strokeVersionRef.current += 1;
      recognizedStrokeVersionRef.current = strokeVersionRef.current;
      if (timerRef.current) clearTimeout(timerRef.current);
      setLastScore(null);
      setIsPassing(false);
      onRecognized?.([]);
      onRecognitionStateChange?.("ready");
      onCleared?.();
    }, [onCleared, onRecognized, onRecognitionStateChange]);

    useImperativeHandle(ref, () => ({
      check: async () => {
        if (timerRef.current) clearTimeout(timerRef.current);
        const results = await runRecognition();
        if (results === null) return "unavailable";
        if (!results) return "empty";
        const score = results.includes(targetCharRef.current) ? 100 : 0;
        if (showFeedback) {
          setLastScore(score);
          setIsPassing(score >= 70);
        }
        onVerify(score);
        return "graded";
      },
      recognize: async () => (await runRecognition()) ?? [],
      clear: handleClear,
      getPaths: async () => {
        const paths = await sketchRef.current?.exportPaths();
        return paths || [];
      },
    }), [handleClear, onVerify, runRecognition, showFeedback]);

    const handleStroke = useCallback(() => {
      strokeVersionRef.current += 1;
      const strokeVersion = strokeVersionRef.current;
      if (!autoRecognize) return;
      if (timerRef.current) clearTimeout(timerRef.current);
      timerRef.current = setTimeout(async () => {
        if (recognizedStrokeVersionRef.current === strokeVersion) return;
        recognizedStrokeVersionRef.current = strokeVersion;
        const results = await runRecognition();
        if (!showFeedback || !results) return;
        const score = results.includes(targetCharRef.current) ? 100 : 0;
        setLastScore(score);
        setIsPassing(score >= 70);
      }, 1000);
    }, [autoRecognize, runRecognition, showFeedback]);

    const handleClearClick = useCallback(() => {
      handleClear();
    }, [handleClear]);

    return (
      <div className={`kana-canvas-container canvas-variant-${variant}`}>
        <div className="canvas-wrapper">
          {isRevealed && <div className="ghost-overlay" lang="ja">{targetChar}</div>}

          {showFeedback && isPassing && !isRevealed && (
            <div className="passing-indicator" aria-live="polite">✓</div>
          )}

          {showFeedback && isProcessing && !isPassing && !isRevealed && (
            <div className="processing-indicator" aria-live="polite">
              <div className="spinner"></div>
            </div>
          )}

          <ReactSketchCanvas
            ref={sketchRef}
            style={{
              border: "none",
              background: "transparent",
            }}
            width="100%"
            height="100%"
            readOnly={isRevealed || isInputLocked}
            touchAction={isRevealed || isInputLocked ? "pan-y" : "none"}
            strokeWidth={10}
            strokeColor="var(--canvas-ink)"
            canvasColor="transparent"
            onChange={handleStroke}
          />
        </div>

        <small className="canvas-recognition-note">{t("canvas.recognitionPrivacy")}</small>
        <div className="canvas-controls">
          <button
            className="btn-secondary btn-sm"
            onClick={handleClearClick}
            disabled={isRevealed || isInputLocked}
            aria-label={t("common.clear")}
          >
            {t("common.clear")}
          </button>

          {showFeedback && <div className="status-badges" role="status" aria-live="polite">
            {lastScore !== null && (
              <div
                className="score-badge"
                style={{
                  background: lastScore > 70 ? "var(--accent-primary)" : "gray",
                }}
              >
                {lastScore > 70 ? t("quiz.actions.verified") : t("quiz.actions.unsure")}
              </div>
            )}
          </div>}
        </div>
      </div>
    );
  },
);

KanaCanvas.displayName = "KanaCanvas";
