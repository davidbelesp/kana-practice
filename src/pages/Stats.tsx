import { lazy, Suspense, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { allKanaData } from "../data/kana";
import { kanjiLevels } from "../data/kanjiManifest";
import { getGrammarCatalogExerciseCount, grammarTrackDescriptors } from "../data/grammarCatalog";
import { getGrammarCompletedExerciseCount } from "../utils/grammarCompletion";
import { AppShell } from "../components/ui/AppShell";
import { getTrainingRecommendations, useProgressSnapshot } from "../utils/progressRepository";
import { getKanaMasteryState, getKanaProgressScore, isKanaMastered } from "../utils/kanaMastery";
import { useSettings } from "../contexts/SettingsContext";
import type { LearningDomain, ProgressItem } from "../types/Progress";
import "./Stats.css";

const NUMBER_GROUPS = ["1", "2", "3", "4", "5", "6", "7"];
const dayLabel = (timestamp: number, locale: string) => new Date(timestamp).toLocaleDateString(locale, { month: "numeric", day: "numeric" });
const StatsActivityChart = lazy(() => import("../components/stats/StatsActivityChart").then((module) => ({ default: module.StatsActivityChart })));
const domainLabelKey = (domain: LearningDomain) => `stats.domains.${domain}`;

const groupSessionsByDay = (sessions: Array<{ completedAt: number; correct: number; incorrect: number }>) => {
  const grouped = new Map<number, { timestamp: number; correct: number; wrong: number }>();
  sessions.forEach((session) => {
    const date = new Date(session.completedAt);
    const day = new Date(date.getFullYear(), date.getMonth(), date.getDate()).getTime();
    const current = grouped.get(day) ?? { timestamp: day, correct: 0, wrong: 0 };
    current.correct += session.correct;
    current.wrong += session.incorrect;
    grouped.set(day, current);
  });
  return [...grouped.values()].sort((a, b) => a.timestamp - b.timestamp).slice(-14);
};

const itemsFor = (items: ProgressItem[], domain: LearningDomain) => items.filter((item) => item.domain === domain);

export const Stats = () => {
  const { t, i18n } = useTranslation();
  const { settings } = useSettings();
  const snapshot = useProgressSnapshot();
  const recommendations = useMemo(() => getTrainingRecommendations(undefined, snapshot), [snapshot]);
  const [openedAt] = useState(() => Date.now());
  const items = useMemo(() => Object.values(snapshot.items), [snapshot.items]);
  const sessions = useMemo(() => Object.values(snapshot.sessions), [snapshot.sessions]);
  const totals = useMemo(() => sessions.reduce((result, session) => ({ correct: result.correct + session.correct, incorrect: result.incorrect + session.incorrect }), { correct: 0, incorrect: 0 }), [sessions]);
  const attempts = totals.correct + totals.incorrect;
  const accuracy = attempts ? Math.round((totals.correct / attempts) * 100) : 0;
  const bestStreak = items.reduce((best, item) => Math.max(best, item.streak), 0);
  const activeStreak = useMemo(() => {
    const latest = Math.max(...items.map((item) => item.lastTrainedAt ?? 0), 0);
    return latest && openedAt - latest < 48 * 60 * 60 * 1000 ? Math.max(...items.filter((item) => item.lastTrainedAt === latest).map((item) => item.streak), 0) : 0;
  }, [items, openedAt]);
  const activity = useMemo(() => groupSessionsByDay(sessions), [sessions]);
  const kanaItems = itemsFor(items, "kana");
  const kanjiItems = itemsFor(items, "kanji");
  const vocabularyItems = itemsFor(items, "vocabulary");
  const numberItems = itemsFor(items, "numbers");
  const grammarItems = itemsFor(items, "grammar");
  const grammarTotal = getGrammarCatalogExerciseCount();
  const grammarMastered = getGrammarCompletedExerciseCount(snapshot, grammarTrackDescriptors);
  const hasProgress = attempts > 0 || items.length > 0 || grammarMastered > 0;
  const hiragana = allKanaData.filter((item) => item.char.charCodeAt(0) < 0x30a0);
  const katakana = allKanaData.filter((item) => item.char.charCodeAt(0) >= 0x30a0);
  const kanaMap = new Map(kanaItems.map((item) => [item.itemId, item]));

  const renderHeatmap = (label: string, characters: typeof allKanaData) => (
    <div className="progress-heatmap-group">
      <div className="progress-subheading"><span>{label}</span><span className="progress-count">{characters.filter((item) => getKanaProgressScore(kanaMap.get(item.char)?.streak ?? 0) > 0).length}/{characters.length}</span></div>
      <div className="kana-heatmap" aria-label={label}>{characters.map((item) => { const score = getKanaProgressScore(kanaMap.get(item.char)?.streak ?? 0); const masteryState = getKanaMasteryState(score, settings.masteryThreshold); return <Link key={item.char} to={`/practice?char=${encodeURIComponent(item.char)}`} className={`heatmap-tile ${masteryState === "mastered" ? "is-mastered" : masteryState}`} title={`${item.char} · ${score}%`}><span lang="ja">{item.char}</span><small>{item.romaji}</small></Link>; })}</div>
    </div>
  );

  if (!hasProgress) return <AppShell title={t("stats.title")}><div className="progress-container">
    <header className="progress-hero"><div><h1>{t("stats.title")}</h1><p>{t("stats.subtitle")}</p></div></header>
    <section className="progress-empty glass-panel"><div><h2>{t("stats.noProgress")}</h2><p>{t("stats.noProgressDescription")}</p></div><Link className="btn-primary" to="/practice">{t("stats.startPractice")}</Link></section>
  </div></AppShell>;

  return (
    <AppShell title={t("stats.title")}>
      <div className="progress-container">
        <header className="progress-hero"><div><h1>{t("stats.title")}</h1><p>{t("stats.subtitle")}</p></div><Link className="btn-primary" to={recommendations[0]?.actionPath ?? "/practice"}>{t("stats.startPractice")}</Link></header>
        <section className="progress-kpis" aria-label={t("stats.title")}><article className="progress-kpi accent-kpi"><span>{t("stats.overallAccuracy")}</span><strong>{accuracy}%</strong><small>{attempts} {t("stats.answered")}</small></article><article className="progress-kpi"><span>{t("stats.questionsAnswered")}</span><strong>{attempts}</strong><small>{totals.correct} {t("stats.chart.correct").toLowerCase()}</small></article><article className="progress-kpi"><span>{t("stats.quizzesFinished")}</span><strong>{sessions.length}</strong><small>{sessions.length === 1 ? t("stats.session") : t("stats.sessions")}</small></article><article className="progress-kpi"><span>{t("stats.currentStreak")}</span><strong>{activeStreak}</strong><small>{t("stats.bestStreak")}: {bestStreak}</small></article></section>
        <section className="progress-recommendation-grid"><article className="progress-panel next-session-panel glass-panel"><div className="panel-heading"><div><span className="eyebrow">{t("stats.recommendation")}</span><h2>{t("stats.nextSession")}</h2></div><span className="recommendation-spark">✦</span></div>{recommendations[0] && <div className="next-session-content"><span className="recommendation-domain">{t(domainLabelKey(recommendations[0].domain))}</span><p>{t(recommendations[0].descriptionKey)}</p><Link className="btn-primary" to={recommendations[0].actionPath}>{t("stats.openRecommendation")}</Link></div>}</article><div className="recommendation-secondary">{recommendations.slice(1).map((recommendation) => <Link className="recommendation-row glass-panel" key={recommendation.domain} to={recommendation.actionPath}><span><strong>{t(recommendation.titleKey)}</strong><small>{t(recommendation.descriptionKey)}</small></span><span>→</span></Link>)}</div></section>
        <div className="progress-layout">
          <section className="progress-panel progress-chart-panel glass-panel"><div className="panel-heading"><div><span className="eyebrow">{t("stats.activityWindow")}</span><h2>{t("stats.recentActivity")}</h2></div></div><div className="progress-chart">{activity.length ? <Suspense fallback={<div className="progress-chart-skeleton" role="status" aria-label={t("loading.chart")}><span /></div>}><StatsActivityChart activity={activity} /></Suspense> : <p className="panel-placeholder">{t("stats.noHistory")}</p>}</div></section>
          <section className="progress-panel glass-panel domain-overview-panel"><div className="panel-heading"><div><span className="eyebrow">{t("stats.learningMap")}</span><h2>{t("stats.domainProgress")}</h2></div></div><div className="domain-progress-list">{(["kana", "kanji", "vocabulary", "numbers", "grammar"] as LearningDomain[]).map((domain) => { const domainItems = itemsFor(items, domain); const mastered = domain === "grammar" ? grammarMastered : domain === "kana" ? domainItems.filter((item) => isKanaMastered(getKanaProgressScore(item.streak), settings.masteryThreshold)).length : domainItems.filter((item) => item.masteryScore >= 85).length; const total = domain === "grammar" ? grammarTotal : domainItems.length; const domainSessions = sessions.filter((session) => session.domain === domain).length; return <Link to={domain === "kana" ? "/practice" : `/${domain}`} className="domain-progress-row" key={domain}><span className={`domain-dot domain-${domain}`} /><span><strong>{t(domainLabelKey(domain))}</strong><small>{mastered}/{total} {t("stats.masteredShort")} · {domainSessions} {t("stats.sessions")}</small></span><b>{total ? Math.round((mastered / total) * 100) : 0}%</b></Link>; })}</div></section>
          <section className="progress-panel glass-panel progress-wide-panel"><div className="panel-heading"><div><span className="eyebrow">{t("stats.characterMap")}</span><h2>{t("stats.kanaMastery")}</h2></div></div>{renderHeatmap(t("stats.hiragana"), hiragana)}{renderHeatmap(t("stats.katakana"), katakana)}</section>
          <section className="progress-panel glass-panel"><div className="panel-heading"><div><span className="eyebrow">{t("stats.jlptPath")}</span><h2>{t("stats.kanjiMastery")}</h2></div><Link className="btn-text" to="/kanji">{t("stats.openDomain")} →</Link></div><div className="level-progress-list">{kanjiLevels.map((level) => { const levelSet = new Set(level.characters); const mastered = kanjiItems.filter((item) => levelSet.has(item.itemId) && item.masteryScore >= 85).length; return <div className="level-progress-row" key={level.level}><span>{level.level}</span><div className="progress-track"><i style={{ width: `${level.count ? (mastered / level.count) * 100 : 0}%` }} /></div><strong>{mastered}/{level.count}</strong></div>; })}</div></section>
          <section className="progress-panel glass-panel"><div className="panel-heading"><div><span className="eyebrow">{t("stats.vocabularyHub")}</span><h2>{t("stats.vocabularyProgress")}</h2></div><Link className="btn-text" to="/vocabulary">{t("stats.openDomain")} →</Link></div><div className="domain-stat-large"><strong>{vocabularyItems.length}</strong><span>{t("stats.entriesPracticed")}</span></div>{vocabularyItems.length === 0 && <p className="panel-muted">{t("stats.vocabularyNoData")}</p>}</section>
          <section className="progress-panel glass-panel progress-wide-panel"><div className="panel-heading"><div><span className="eyebrow">{t("stats.numberLab")}</span><h2>{t("stats.numbersProgress")}</h2></div><Link className="btn-text" to="/numbers">{t("stats.openDomain")} →</Link></div>{numberItems.length ? <div className="number-progress-list">{NUMBER_GROUPS.map((group) => { const item = numberItems.find((entry) => entry.itemId === `range-${group}`); if (!item) return null; const total = item.correct + item.incorrect; return <div className="number-progress-row" key={group}><span>{t("stats.digitGroup", { group })}</span><div className="progress-track"><i style={{ width: `${item.masteryScore}%` }} /></div><strong>{item.masteryScore}%</strong><small>{total}</small></div>; })}</div> : <div className="panel-placeholder">{t("stats.numbersNoData")}</div>}</section>
          <section className="progress-panel glass-panel"><div className="panel-heading"><div><span className="eyebrow">{t("stats.grammarPath")}</span><h2>{t("stats.grammarProgress")}</h2></div><Link className="btn-text" to="/grammar">{t("stats.openDomain")} →</Link></div><div className="domain-stat-large"><strong>{grammarMastered}/{grammarTotal}</strong><span>{t("stats.grammarExercisesMastered")}</span></div><p className="panel-muted">{grammarItems.length ? t("stats.grammarExercisesPracticed", { count: grammarItems.length }) : t("stats.grammarNoData")}</p></section>
          <section className="progress-panel glass-panel progress-wide-panel"><div className="panel-heading"><div><span className="eyebrow">{t("stats.recentLog")}</span><h2>{t("stats.recentSessions")}</h2></div></div>{sessions.length ? <div className="session-list">{[...sessions].sort((a, b) => b.completedAt - a.completedAt).slice(0, 8).map((session) => <div className="session-row" key={session.id}><span>{t(domainLabelKey(session.domain))}</span><small>{session.mode}</small><strong>{session.correct}/{session.total}</strong><small>{session.accuracy}%</small><time>{dayLabel(session.completedAt, i18n.language)}</time></div>)}</div> : <div className="panel-placeholder">{t("stats.noHistory")}</div>}</section>
        </div>
      </div>
    </AppShell>
  );
};
