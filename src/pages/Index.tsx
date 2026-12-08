import React, { useMemo } from "react";
import { useTranslation } from "react-i18next";
import { ArrowUpRight, BarChart3, BookMarked, BookOpen, Brush, ChevronRight, Layers, Sparkles, Target, Trophy } from "lucide-react";
import { hiraganaData, katakanaData } from "../data/kana";
import { totalKanjiCount } from "../data/kanjiManifest";
import { getAggregates, type KanaStat } from "../utils/statsManager";
import { getTrainingRecommendations, useProgressSnapshot } from "../utils/progressRepository";
import { getKanaProgressScore, isKanaMastered } from "../utils/kanaMastery";
import { useSettings } from "../contexts/SettingsContext";
import type { ProgressItem } from "../types/Progress";
import { AppShell } from "../components/ui/AppShell";
import { PrefetchLink } from "../components/ui/PrefetchLink";
import "./Index.css";

const sessions = [
  { to: "/practice", titleKey: "index.cards.practice", descKey: "index.cards.practiceDesc", Icon: BookOpen, tone: "lime", glyph: "あ" },
  { to: "/kanji", titleKey: "index.cards.kanji", descKey: "index.cards.kanjiDesc", Icon: Layers, tone: "orange", glyph: "学" },
  { to: "/vocabulary", titleKey: "index.cards.vocabulary", descKey: "index.cards.vocabularyDesc", Icon: BookMarked, tone: "blue", glyph: "言" },
  { to: "/canvas", titleKey: "index.cards.canvas", descKey: "index.cards.canvasDesc", Icon: Brush, tone: "pink", glyph: "書" },
  { to: "/grammar", titleKey: "index.cards.grammar", descKey: "index.cards.grammarDesc", Icon: Sparkles, tone: "violet", glyph: "文" },
] as const;

type ProgressSegmentState = "mastered" | "started" | "left";

const getSegmentState = (item?: ProgressItem): ProgressSegmentState => {
  if (!item || item.correct + item.incorrect === 0) return "left";
  return item.masteryScore >= 85 ? "mastered" : "started";
};

function progressBands(segments: ProgressSegmentState[]) {
  const bands: { state: ProgressSegmentState; length: number }[] = [];
  for (const state of segments) {
    const last = bands.at(-1);
    if (last?.state === state) last.length += 1;
    else bands.push({ state, length: 1 });
  }
  return bands;
}

const kanaCatalog = (data: typeof hiraganaData) => data.filter((item) => !item.isEmpty).map((item) => item.char);

export const Index: React.FC = () => {
  const { t } = useTranslation();
  const { settings } = useSettings();
  const aggregates = useMemo(() => getAggregates(), []);
  const progressSnapshot = useProgressSnapshot();
  const recommendations = useMemo(() => getTrainingRecommendations(undefined, progressSnapshot), [progressSnapshot]);
  const mastered = useMemo<KanaStat[]>(() => Object.values(progressSnapshot.items)
    .filter((item) => item.domain === "kana" && isKanaMastered(getKanaProgressScore(item.streak), settings.masteryThreshold))
    .map((item) => ({ char: item.itemId, correct: item.correct, incorrect: item.incorrect, streak: item.streak, masteryScore: item.masteryScore, lastPlayed: item.lastTrainedAt })), [progressSnapshot.items, settings.masteryThreshold]);
  const totalAnswered = aggregates.totalCorrect + aggregates.totalWrong;
  const unifiedTotals = useMemo(() => Object.values(progressSnapshot.sessions).reduce((total, session) => ({ correct: total.correct + session.correct, incorrect: total.incorrect + session.incorrect }), { correct: 0, incorrect: 0 }), [progressSnapshot.sessions]);
  const trackedAnswered = unifiedTotals.correct + unifiedTotals.incorrect || totalAnswered;
  const trackedAccuracy = unifiedTotals.correct + unifiedTotals.incorrect ? Math.round((unifiedTotals.correct / trackedAnswered) * 100) : aggregates.globalAccuracy;
  const trackedSessions = Object.keys(progressSnapshot.sessions).length || aggregates.totalQuizzes;
  const weeklyGoal = Math.min(100, Math.round((trackedSessions / 7) * 100));
  const progressRows = useMemo(() => {
    const items = Object.values(progressSnapshot.items);
    const progressMap = new Map(items.map((item) => [`${item.domain}:${item.itemId}`, item]));
    const buildKanaRow = (label: string, ids: string[]) => {
      const segments = ids.map((id) => {
        const item = progressMap.get(`kana:${id}`);
        if (!item || item.correct + item.incorrect === 0) return "left" as const;
        return isKanaMastered(getKanaProgressScore(item.streak), settings.masteryThreshold) ? "mastered" as const : "started" as const;
      });
      return { label, segments };
    };
    const kanjiItems = items.filter((item) => item.domain === "kanji");
    const kanjiSegments: ProgressSegmentState[] = [
      ...kanjiItems.map(getSegmentState),
      ...Array<ProgressSegmentState>(Math.max(0, totalKanjiCount - kanjiItems.length)).fill("left"),
    ].slice(0, totalKanjiCount);
    return [
      buildKanaRow("Hiragana", kanaCatalog(hiraganaData)),
      buildKanaRow("Katakana", kanaCatalog(katakanaData)),
      { label: "Kanji", segments: kanjiSegments },
    ];
  }, [progressSnapshot.items, settings.masteryThreshold]);

  return (
    <AppShell title={t("index.studio.overview")} className="index-container app-dashboard">
      <div className="dashboard-content">
        <section className="dashboard-hero">
          <div className="hero-copy">
            <div className="eyebrow"><span className="eyebrow-line" /> {t("index.studio.eyebrow")}</div>
            <h1>{t("index.studio.headingFirst")}{" "}<br /><em>{t("index.studio.headingAccent")}</em> {t("index.studio.headingLast")}</h1>
            <p>{t("index.studio.heroDescription")}</p>
            <div className="hero-actions"><PrefetchLink to="/practice" className="hero-cta">{t("index.cards.practice")} <ArrowUpRight size={17} /></PrefetchLink><PrefetchLink to="/stats" className="hero-secondary">{t("common.stats")} <ChevronRight size={16} /></PrefetchLink></div>
          </div>
          <div className="hero-visual" aria-hidden="true"><div className="hero-orbit orbit-one" /><div className="hero-orbit orbit-two" /><span className="hero-kana hero-kana-main">あ</span><span className="hero-kana hero-kana-small kana-a">か</span><span className="hero-kana hero-kana-small kana-b">学</span><span className="hero-kana hero-kana-small kana-c">の</span><div className="hero-stamp">毎日<br /><span>まいにち</span></div></div>
        </section>

        <section className="metric-row" aria-label={t("index.studio.summary")}>
          <div className="metric-card metric-highlight"><div className="metric-icon"><Target size={17} /></div><div><span className="metric-label">{t("index.studio.accuracy")}</span><strong>{trackedAccuracy}%</strong></div><span className="metric-trend">{trackedAnswered ? t("index.studio.answers", { count: trackedAnswered }) : t("index.studio.start")}</span></div>
          <div className="metric-card"><div className="metric-icon"><Trophy size={17} /></div><div><span className="metric-label">{t("index.studio.mastered")}</span><strong>{mastered.length}</strong></div><span className="metric-trend">kana</span></div>
          <div className="metric-card"><div className="metric-icon"><BarChart3 size={17} /></div><div><span className="metric-label">{t("index.studio.sessions")}</span><strong>{trackedSessions}</strong></div><span className="metric-trend">{t("index.studio.allTime")}</span></div>
          <div className="goal-card"><div className="goal-top"><span className="metric-label">{t("index.studio.weekly")}</span><strong>{weeklyGoal}%</strong></div><div className="goal-track"><span style={{ width: `${weeklyGoal}%` }} /></div><span className="goal-caption">{trackedSessions ? t("index.studio.momentum") : t("index.studio.firstSession")}</span></div>
        </section>

        <section className="session-section">
          <div className="section-heading"><div><h2>{t("index.studio.explore")}</h2></div></div>
          <div className="session-grid">{sessions.map(({ to, titleKey, descKey, Icon, tone, glyph }) => <PrefetchLink key={to} to={to} className={`session-card tone-${tone}`}><div className="session-card-top"><Icon size={18} strokeWidth={1.7} /></div><div className="session-glyph" lang="ja" aria-hidden="true">{glyph}</div><div className="session-card-bottom"><div><h3>{t(titleKey)}</h3><p>{t(descKey)}</p></div><span className="round-arrow"><ArrowUpRight size={17} /></span></div></PrefetchLink>)}</div>
        </section>

        <section className="bottom-grid">
          <PrefetchLink to="/stats" className="progress-panel"><div className="panel-heading"><div><h2>{t("index.studio.progress")}</h2></div><ArrowUpRight size={18} /></div><div className="progress-bars">{progressRows.map(({ label, segments }) => { const masteredCount = segments.filter((state) => state === "mastered").length; return <div className="progress-item" key={label}><div><span>{label}</span><strong>{masteredCount}/{segments.length}</strong></div><div className={`progress-track progress-track-segmented ${segments.length > 200 ? "is-dense" : ""}`} role="img" aria-label={t("index.studio.mastery", { label, mastered: masteredCount, total: segments.length })}>{(segments.length > 200 ? progressBands(segments) : segments.map((state) => ({ state, length: 1 }))).map(({ state, length }, index) => <span className={`progress-segment is-${state}`} key={index} style={{ flexGrow: length }} aria-hidden="true" />)}</div></div>; })}</div></PrefetchLink>
          <PrefetchLink to="/numbers" className="number-panel"><div className="number-panel-copy"><h2>{t("index.studio.numbers")}<br /><em>{t("index.studio.numbersAccent")}</em></h2><span className="text-link">{t("index.studio.tryNumbers")} <ChevronRight size={15} /></span></div><div className="number-decoration" aria-hidden="true"><span>一</span><span>二</span><span>三</span></div></PrefetchLink>
        </section>
        {recommendations[0] && <PrefetchLink to={recommendations[0].actionPath} className="dashboard-recommendation"><div><h2>{t(recommendations[0].titleKey)}</h2><p>{t(recommendations[0].descriptionKey)}</p></div><span className="dashboard-recommendation-arrow">↗</span></PrefetchLink>}
      </div>
    </AppShell>
  );
};
