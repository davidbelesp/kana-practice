import { Children, cloneElement, isValidElement, use, useCallback, useEffect, useMemo, useRef, useState, type ComponentPropsWithoutRef, type ComponentType, type ReactElement, type ReactNode } from "react";
import { ArrowUpRight, Check, CheckCircle2 as LucideCheckCircle2, ChevronRight, Clock3 } from "lucide-react";
import { Pause, Play } from "lucide-react";
import ReactMarkdown from "react-markdown";
import rehypeRaw from "rehype-raw";
import rehypeSanitize, { defaultSchema } from "rehype-sanitize";
import remarkGfm from "remark-gfm";
import { useNavigate, useSearchParams } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { AppShell } from "../components/ui/AppShell";
import { PrefetchLink } from "../components/ui/PrefetchLink";
import type { GrammarLesson, GrammarLocale } from "../data/grammar";
import { getGrammarTrackDescriptor, loadGrammarLesson } from "../data/grammarCatalog";
import { hiraganaData } from "../data/hiragana";
import { katakanaData } from "../data/katakana";
import { getGreetingAudioUrl, greetingsAudioFiles } from "../data/grammarAudio";
import { prefetchRoute } from "../utils/routeRegistry";
import { isGrammarPartCompleted } from "../utils/grammarCompletion";
import { useProgressSnapshot } from "../utils/progressRepository";
import "./Grammar.css";

const CheckCircle2 = LucideCheckCircle2 as unknown as ComponentType<Record<string, unknown>>;

const grammarSchema = { ...defaultSchema, tagNames: [...(defaultSchema.tagNames ?? []), "small"], attributes: { ...defaultSchema.attributes, div: [["className", /^grammar-example$/]], span: [["className", /^grammar-(topic|particle|about|verb|key|focus)$/]] } };
const localeFor = (language: string): GrammarLocale => language.toLowerCase().startsWith("es") ? "es" : "en";
const localized = <T extends { en: string; es: string }>(value: T, locale: GrammarLocale) => value[locale];
const lessonLabel = (kind: "introduction" | "numbered", lessonNumber: number | undefined, t: ReturnType<typeof useTranslation>["t"]) => kind === "introduction" ? t("grammar.introduction") : t("grammar.lesson", { number: lessonNumber });

export const GrammarLessonRoute = ({ trackId, lessonId }: { trackId: string; lessonId: string }) => {
  const { i18n } = useTranslation();
  const lesson = use(loadGrammarLesson(trackId, lessonId));
  if (!lesson) return <GrammarNotFound />;
  return <GrammarLessonPage lesson={lesson} locale={localeFor(i18n.language)} />;
};

const GrammarLessonPage = ({ lesson, locale }: { lesson: GrammarLesson; locale: GrammarLocale }) => {
  const { t } = useTranslation();
  const progress = useProgressSnapshot();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const firstPart = lesson.parts[0];
  const requestedPartId = searchParams.get("part");
  const activePart = lesson.parts.find((part) => part.id === requestedPartId) ?? firstPart;
  const [selectedSetsByPart, setSelectedSetsByPart] = useState<Record<string, string[]>>(() => Object.fromEntries(lesson.parts.map((part) => [part.id, part.exerciseSets[0]?.id ? [part.exerciseSets[0].id] : []])));
  const selectedSets = selectedSetsByPart[activePart.id] ?? [];
  const selectedQuestionCount = useMemo(() => activePart.exercises.filter((exercise) => selectedSets.includes(exercise.setId)).length, [activePart.exercises, selectedSets]);

  useEffect(() => {
    if (requestedPartId !== activePart.id) { const nextParams = new URLSearchParams(searchParams); nextParams.set("part", activePart.id); setSearchParams(nextParams, { replace: true }); }
  }, [activePart.id, requestedPartId, searchParams, setSearchParams]);

  const toggleSet = (setId: string) => setSelectedSetsByPart((current) => { const currentSets = current[activePart.id] ?? []; const nextSets = currentSets.includes(setId) ? currentSets.filter((id) => id !== setId) : [...currentSets, setId]; return { ...current, [activePart.id]: nextSets }; });
  const startExercises = () => {
    if (!selectedSets.length) return;
    const query = new URLSearchParams({ part: activePart.id, sets: selectedSets.join(",") });
    const path = `/grammar/${lesson.track}/${lesson.id}/practice?${query.toString()}`;
    void prefetchRoute(path);
    navigate(path);
  };

  const track = getGrammarTrackDescriptor(lesson.track);
  const exerciseCount = lesson.parts.reduce((total, part) => total + part.exercises.length, 0);
  const practicePath = `/grammar/${lesson.track}/${lesson.id}/practice`;
  const warmPractice = () => { if (selectedSets.length) void prefetchRoute(practicePath); };
  const isGreetingsPart = lesson.id === "everyday-essentials" && activePart.id === "greetings";
  return <AppShell title={localized(lesson.title, locale)} backTo="/grammar" backLabel={t("grammar.backToGrammar")}><div className="grammar-lesson-page"><header className="grammar-lesson-hero"><div><span className="eyebrow"><span className="eyebrow-line" />{track ? localized(track.title, locale) : ""} · {lessonLabel(lesson.kind, lesson.lessonNumber, t)}</span><h1>{localized(lesson.title, locale)}</h1><p>{localized(lesson.summary, locale)}</p></div><div className="grammar-lesson-meta"><Clock3 size={16} /><span>{t("grammar.exerciseCount", { count: exerciseCount })}</span></div></header><div className="grammar-lesson-layout"><main className="grammar-lesson-main"><article className="grammar-markdown glass-panel" aria-label={localized(activePart.title, locale)}><div className="grammar-part-banner"><span>{t("grammar.partLabel", { number: lesson.parts.indexOf(activePart) + 1 })}</span><small>{localized(activePart.description, locale)}</small></div><ReactMarkdown remarkPlugins={[remarkGfm]} rehypePlugins={[rehypeRaw, [rehypeSanitize, grammarSchema]]} components={isGreetingsPart ? { table: GrammarGreetingsTable } : undefined}>{activePart.content[locale]}</ReactMarkdown></article>{activePart.reference && <GrammarKanaReference script={activePart.reference} />}{activePart.relatedPractice && <PrefetchLink className="grammar-related-practice glass-panel" to={activePart.relatedPractice.to}><span><strong>{localized(activePart.relatedPractice.label, locale)}</strong><small>{localized(activePart.relatedPractice.description, locale)}</small></span><ArrowUpRight size={20} aria-hidden="true" /></PrefetchLink>}<aside className="grammar-exercise-panel glass-panel" aria-labelledby="grammar-exercise-heading"><div className="grammar-panel-kicker">{t("grammar.practiceKicker")}</div><h2 id="grammar-exercise-heading">{t("grammar.chooseSets")}</h2><p>{t("grammar.chooseSetsDescription")}</p><div className="grammar-set-list">{activePart.exerciseSets.map((set) => { const checked = selectedSets.includes(set.id); const count = activePart.exercises.filter((exercise) => exercise.setId === set.id).length; return <label className={`grammar-set-option ${checked ? "is-selected" : ""}`} key={set.id}><input type="checkbox" checked={checked} onChange={() => toggleSet(set.id)} /><span className="grammar-set-check">{checked && <Check size={14} />}</span><span className="grammar-set-copy"><strong>{localized(set.label, locale)}</strong><small>{localized(set.description, locale)}</small></span><em>{count}</em></label>; })}</div><div className="grammar-start-row"><span>{t("grammar.selectedQuestions", { count: selectedQuestionCount })}</span><button className="btn-primary" type="button" onClick={startExercises} onPointerEnter={warmPractice} onPointerDown={warmPractice} onFocus={warmPractice} disabled={!selectedSets.length}>{t("grammar.startExercises")}<ChevronRight size={16} /></button></div></aside></main><aside className="grammar-parts-panel glass-panel" aria-labelledby="grammar-parts-heading"><div className="grammar-panel-kicker">{t("grammar.partsKicker")}</div><h2 id="grammar-parts-heading">{t("grammar.partsIndex")}</h2><nav className="grammar-parts-list" aria-label={t("grammar.partsIndex")}>{lesson.parts.map((part, index) => { const completed = isGrammarPartCompleted(progress, lesson.track, lesson.id, part.id); return <button className={`grammar-part-row ${part.id === activePart.id ? "is-active" : ""} ${completed ? "is-completed" : ""}`} type="button" key={part.id} onClick={() => { const nextParams = new URLSearchParams(searchParams); nextParams.set("part", part.id); setSearchParams(nextParams, { replace: true }); }} aria-current={part.id === activePart.id ? "page" : undefined}><span className="grammar-part-number">{String(index + 1).padStart(2, "0")}</span><span className="grammar-part-copy"><strong>{localized(part.title, locale)}{completed && <CheckCircle2 className="grammar-completion-icon" size={15} aria-label={t("grammar.completed")} title={t("grammar.completed")} />}</strong><small>{localized(part.description, locale)}</small></span><em>{t("grammar.partQuestions", { count: part.exercises.length })}</em></button>; })}</nav></aside></div></div></AppShell>;
};

type TableChildProps = { children?: ReactNode };
type TableChildElement = ReactElement<TableChildProps>;

const isTableChildElement = (node: ReactNode): node is TableChildElement => isValidElement<TableChildProps>(node);

const audioFileExists = async (audioUrl: string): Promise<boolean> => {
  try {
    const response = await fetch(audioUrl, { method: "HEAD", cache: "no-store" });
    if (response.ok || response.status !== 405) return response.ok;
    const fallbackResponse = await fetch(audioUrl, { headers: { Range: "bytes=0-0" }, cache: "no-store" });
    return fallbackResponse.ok;
  } catch {
    return false;
  }
};

const tableText = (node: ReactNode): string => {
  if (typeof node === "string" || typeof node === "number") return String(node);
  if (Array.isArray(node)) return node.map(tableText).join("");
  if (isTableChildElement(node)) return tableText(node.props.children);
  return "";
};

const GrammarGreetingAudioButton = ({ expression, activeExpression, isPlaying, onPlay }: { expression: string; activeExpression: string | null; isPlaying: boolean; onPlay: (expression: string) => void }) => {
  const { t } = useTranslation();
  const isActive = expression === activeExpression;
  return <button className={`grammar-audio-button ${isActive && isPlaying ? "is-playing" : ""}`} type="button" onClick={() => onPlay(expression)} aria-pressed={isActive && isPlaying} aria-label={t(isActive && isPlaying ? "grammar.pauseAudio" : "grammar.playAudio", { expression })} title={t(isActive && isPlaying ? "grammar.pauseAudio" : "grammar.playAudio", { expression })}>{isActive && isPlaying ? <Pause size={15} aria-hidden="true" /> : <Play size={15} fill="currentColor" aria-hidden="true" />}</button>;
};

const GrammarGreetingsTable = ({ children, ...props }: ComponentPropsWithoutRef<"table">) => {
  const { t } = useTranslation();
  const audioRef = useRef<HTMLAudioElement>(null);
  const requestIdRef = useRef(0);
  const requestRef = useRef<{ id: number; expression: string } | null>(null);
  const [audioAvailability, setAudioAvailability] = useState<Record<string, boolean>>({});
  const [activeExpression, setActiveExpression] = useState<string | null>(null);
  const [isPlaying, setIsPlaying] = useState(false);

  useEffect(() => {
    let cancelled = false;
    const checkAudioFiles = async () => {
      const results = await Promise.all(Object.keys(greetingsAudioFiles).map(async (expression) => {
        const audioUrl = getGreetingAudioUrl(expression);
        return [expression, audioUrl ? await audioFileExists(audioUrl) : false] as const;
      }));
      if (!cancelled) setAudioAvailability(Object.fromEntries(results));
    };
    void checkAudioFiles();
    return () => { cancelled = true; };
  }, []);

  const markUnavailable = useCallback((requestId: number, expression: string) => {
    const request = requestRef.current;
    if (!request || request.id !== requestId) return;
    setAudioAvailability((current) => ({ ...current, [expression]: false }));
    audioRef.current?.pause();
    if (audioRef.current) {
      audioRef.current.removeAttribute("src");
      audioRef.current.load();
    }
    requestRef.current = null;
    setActiveExpression(null);
    setIsPlaying(false);
  }, []);

  const handlePlay = useCallback((expression: string) => {
    const audio = audioRef.current;
    const audioUrl = getGreetingAudioUrl(expression);
    if (!audio || !audioUrl || audioAvailability[expression] !== true) return;

    if (activeExpression === expression && requestRef.current) {
      if (isPlaying) {
        audio.pause();
        setIsPlaying(false);
      } else {
        const request = requestRef.current;
        const playRequest = audio.play();
        if (playRequest) void playRequest.catch(() => markUnavailable(request.id, request.expression));
        setIsPlaying(true);
      }
      return;
    }

    audio.pause();
    const request = { id: requestIdRef.current + 1, expression };
    requestIdRef.current = request.id;
    requestRef.current = request;
    setActiveExpression(expression);
    setIsPlaying(true);
    audio.src = audioUrl;
    audio.load();
    const playRequest = audio.play();
    if (playRequest) void playRequest.catch(() => markUnavailable(request.id, request.expression));
  }, [activeExpression, audioAvailability, isPlaying, markUnavailable]);

  useEffect(() => () => {
    audioRef.current?.pause();
    requestRef.current = null;
  }, []);

  const enhancedChildren = Children.map(children, (section) => {
    if (!isTableChildElement(section) || (section.type !== "thead" && section.type !== "tbody")) return section;
    const isHeader = section.type === "thead";
    const rows = Children.map(section.props.children, (row) => {
      if (!isTableChildElement(row)) return row;
      const cells = Children.toArray(row.props.children);
      const expression = isHeader ? "" : tableText(cells[0]);
      const audioCell = isHeader
        ? <th className="grammar-audio-cell" scope="col" key="grammar-audio-heading">{t("grammar.audioColumn")}</th>
        : <td className="grammar-audio-cell" key={`grammar-audio-${expression}`}>{expression && audioAvailability[expression] === true && <GrammarGreetingAudioButton expression={expression} activeExpression={activeExpression} isPlaying={isPlaying} onPlay={handlePlay} />}</td>;
      return cloneElement(row, undefined, [...cells, audioCell]);
    });
    return cloneElement(section, undefined, rows);
  });

  return <><table {...props}>{enhancedChildren}</table><audio ref={audioRef} className="grammar-audio-element" preload="none" aria-hidden="true" onEnded={() => { requestRef.current = null; setActiveExpression(null); setIsPlaying(false); }} onError={() => { const request = requestRef.current; if (request) markUnavailable(request.id, request.expression); }} /></>;
};

const GrammarKanaReference = ({ script }: { script: "hiragana" | "katakana" }) => {
  const { t } = useTranslation();
  const kana = script === "hiragana" ? hiraganaData : katakanaData;
  const rows = Array.from({ length: Math.ceil(kana.length / 5) }, (_, index) => kana.slice(index * 5, index * 5 + 5));
  const scriptName = script === "hiragana" ? "Hiragana" : "Katakana";
  return <section className="grammar-kana-reference glass-panel" aria-labelledby={`${script}-reference-heading`}><div className="grammar-panel-kicker">{t("grammar.referenceKicker")}</div><h2 id={`${script}-reference-heading`}>{t("grammar.kanaReference", { script: scriptName })}</h2><div className="grammar-kana-table-wrap"><table><caption className="sr-only">{t("grammar.kanaReferenceDescription", { script: scriptName })}</caption><thead><tr><th scope="col">#</th>{[1, 2, 3, 4, 5].map((position) => <th scope="col" key={position}>{t("grammar.kanaColumn", { position })}</th>)}</tr></thead><tbody>{rows.map((row, rowIndex) => <tr key={rowIndex}><th scope="row">{rowIndex + 1}</th>{row.map((item, columnIndex) => <td className={item.isEmpty ? "is-empty" : undefined} key={`${rowIndex}-${columnIndex}`} aria-hidden={item.isEmpty || undefined} aria-label={item.isEmpty ? undefined : `${item.char}, ${item.romaji}`}>{item.isEmpty ? null : <><span lang="ja">{item.char}</span><small>{item.romaji}</small></>}</td>)}</tr>)}</tbody></table></div></section>;
};

const GrammarNotFound = () => { const { t } = useTranslation(); return <AppShell title={t("grammar.title")} backTo="/grammar" backLabel={t("grammar.backToGrammar")}><div className="grammar-empty-state glass-panel"><span className="grammar-empty-mark">?</span><h1>{t("grammar.notFoundTitle")}</h1><p>{t("grammar.notFoundDescription")}</p><PrefetchLink className="btn-primary" to="/grammar">{t("grammar.backToGrammar")}</PrefetchLink></div></AppShell>; };
