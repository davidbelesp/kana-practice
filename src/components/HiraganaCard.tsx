import React from "react";
import { useTranslation } from "react-i18next";
import classNames from "classnames";
import type { KanaChar } from "../data/hiragana";
import { getKanaProgressPercent } from "../utils/kanaMastery";
import "./HiraganaCard.css";

interface HiraganaCardProps {
  kana: KanaChar;
  isSelected: boolean;
  onToggle: (char: string) => void;
  streak?: number;
  masteryThreshold: number;
  isMastered?: boolean;
}

export const HiraganaCard = React.memo(({
  kana,
  isSelected,
  onToggle,
  streak,
  masteryThreshold,
  isMastered,
}: HiraganaCardProps) => {
  const { t } = useTranslation();
  if (kana.isEmpty) {
    return <div className="hiragana-card empty" />;
  }

  return (
    <button
      className={classNames("hiragana-card", {
        "is-selected": isSelected,
        "is-mastered": isMastered,
      })}
      onClick={() => onToggle(kana.char)}
      aria-label={t("practice.selectKana", { glyph: kana.char, reading: kana.romaji })}
      aria-pressed={isSelected}
    >
      <div className="kana-char" lang="ja">{kana.char}</div>
      <div className="kana-romaji">{kana.romaji}</div>
      {streak !== undefined && streak > 0 && (
        <div className="card-progress-track" aria-hidden="true">
          <div
            className="card-progress-fill"
            style={{ width: `${getKanaProgressPercent(streak, masteryThreshold)}%` }}
          />
        </div>
      )}
    </button>
  );
});
