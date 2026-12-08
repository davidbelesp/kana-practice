import { useMemo } from "react";
import { useTranslation } from "react-i18next";
import type { KanaChar } from "../data/hiragana";
import type { KanaStat } from "../utils/statsManager";
import { HiraganaCard } from "./HiraganaCard";
import { getKanaProgressScore, isKanaMastered } from "../utils/kanaMastery";
import "./HiraganaTable.css";

interface HiraganaTableProps {
  data: KanaChar[];
  selectedChars: string[];
  onToggleChar: (char: string) => void;
  onToggleGroup: (chars: string[], shouldSelect: boolean) => void;
  stats: Record<string, KanaStat>;
  masteryThreshold: number;
}

const chunkArray = (arr: KanaChar[], size: number): KanaChar[][] => {
  const chunks: KanaChar[][] = [];
  for (let i = 0; i < arr.length; i += size) {
    chunks.push(arr.slice(i, i + size));
  }
  return chunks;
};

export const HiraganaTable = ({
  data,
  selectedChars,
  onToggleChar,
  onToggleGroup,
  stats,
  masteryThreshold,
}: HiraganaTableProps) => {
  const { t } = useTranslation();

  const gojuon = useMemo(() => data.filter((k) => k.type === "gojuon"), [data]);
  const dakuon = useMemo(() => data.filter((k) => k.type === "dakuon"), [data]);
  const handakuon = useMemo(() => data.filter((k) => k.type === "handakuon"), [data]);

  const selectedSet = useMemo(() => new Set(selectedChars), [selectedChars]);

  const renderGrid = (items: KanaChar[], title?: string) => {
    if (items.length === 0) return null;

    // Chunk items into rows of 5
    const rows = chunkArray(items, 5);

    return (
      <div className="kana-section">
        {title && <h2 className="section-title">{title}</h2>}
        <div className="hiragana-rows">
          {rows.map((row, rowIndex) => {
            // Determine row selection state
            const charsInRow = row.filter((k) => !k.isEmpty).map((k) => k.char);
            const allSelected =
              charsInRow.length > 0 &&
              charsInRow.every((c) => selectedSet.has(c));
            const someSelected = charsInRow.some((c) =>
              selectedSet.has(c),
            );

            return (
              <div className="kana-row" key={rowIndex}>
                <div className="row-selector">
                  <input
                    type="checkbox"
                    aria-label={t("practice.selectRow", { readings: row.filter((kana) => !kana.isEmpty).map((kana) => kana.romaji).join(", ") })}
                    checked={allSelected}
                    ref={(input) => {
                      if (input) {
                        input.indeterminate = someSelected && !allSelected;
                      }
                    }}
                    onChange={(e) => {
                      onToggleGroup(charsInRow, e.target.checked);
                    }}
                    className="row-checkbox"
                  />
                </div>
                <div className="row-cards">
                  {row.map((kana, idx) => (
                    <HiraganaCard
                      key={`${kana.char}-${rowIndex}-${idx}`}
                      kana={kana}
                      isSelected={selectedSet.has(kana.char)}
                      onToggle={onToggleChar}
                      streak={stats[kana.char]?.streak || 0}
                      masteryThreshold={masteryThreshold}
                      isMastered={isKanaMastered(getKanaProgressScore(stats[kana.char]?.streak ?? 0), masteryThreshold)}
                    />
                  ))}
                </div>
              </div>
            );
          })}
        </div>
      </div>
    );
  };

  return (
    <div className="hiragana-table-container">
      {renderGrid(gojuon)}
      {renderGrid(dakuon, t("practice.dakuon"))}
      {renderGrid(handakuon, t("practice.handakuon"))}
    </div>
  );
};
