import { useEffect, useState, type CSSProperties, type ReactNode } from "react";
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

  useEffect(() => {
    if (!settings.randomFont || document.getElementById("quiz-font-variants")) return;
    const link = document.createElement("link");
    link.id = "quiz-font-variants";
    link.rel = "stylesheet";
    link.href = "https://fonts.googleapis.com/css2?family=Klee+One:wght@400;600&family=Noto+Sans+JP:wght@400;700&family=Noto+Serif+JP:wght@400;700&display=swap";
    document.head.append(link);
  }, [settings.randomFont]);

  return (
    <div
      className={settings.randomFont ? "quiz-font-scope quiz-random-font" : "quiz-font-scope"}
      style={settings.randomFont ? { "--quiz-japanese-font": font } as CSSProperties : undefined}
    >
      {children}
    </div>
  );
};
