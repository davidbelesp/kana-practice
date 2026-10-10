import { useState, type CSSProperties, type ReactNode } from "react";
import { useSettings } from "../../contexts/SettingsContext";

const JAPANESE_FONTS = [
  '"Noto Sans JP", sans-serif',
  '"Noto Serif JP", serif',
  '"Klee One", cursive',
];

// Mounted once per question so answering or revealing a hint keeps the font stable.
export const QuizFontScope = ({ children }: { children: ReactNode }) => {
  const { settings } = useSettings();
  const [font] = useState(() => JAPANESE_FONTS[Math.floor(Math.random() * JAPANESE_FONTS.length)]);

  return (
    <main
      className={`quiz-workspace-main${settings.randomFont ? " quiz-random-font" : ""}`}
      style={settings.randomFont ? { "--quiz-japanese-font": font } as CSSProperties : undefined}
      aria-live="polite"
    >
      {children}
    </main>
  );
};
