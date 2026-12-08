import { foundationsFirstSentences } from "./grammarFirstSentences";
import { foundationsEverydayLesson, foundationsReadingLesson, foundationsSoundLesson } from "./grammarFoundations";
import { foundationsConversationsLesson } from "./grammarConversations";

export type GrammarTrackId = "foundations" | "connected";
export type GrammarExerciseSetId =
  | "wa" | "ka" | "no" | "ga" | "desu" | "mixed"
  | "pointing-things" | "pointing-nouns" | "pointing-places" | "whose" | "also-too" | "negative-statements" | "ne-yo"
  | "intro-scripts"
  | "intro-hiragana-basic" | "intro-hiragana-marks"
  | "intro-double-consonants" | "intro-long-vowels" | "intro-pronunciation"
  | "intro-katakana-basic" | "intro-katakana-extended"
  | "intro-kanji-readings" | "intro-kanji-formation"
  | "intro-greetings-phrases" | "intro-greetings-situations"
  | "intro-numbers-reading" | "intro-numbers-value";
export type GrammarExerciseDifficulty = "introductory" | "intermediate" | "challenge";
export type GrammarExercisePromptKind = "fill-blank" | "choice";
export type GrammarLocale = "en" | "es";

export interface LocalizedText {
  en: string;
  es: string;
}

export interface GrammarExercise {
  id: string;
  setId: GrammarExerciseSetId;
  difficulty: GrammarExerciseDifficulty;
  promptKind?: GrammarExercisePromptKind;
  instruction?: LocalizedText;
  sentence: string;
  options: string[];
  answer: string;
  translation: LocalizedText;
  explanation: LocalizedText;
}

export interface GrammarExerciseSet {
  id: GrammarExerciseSetId;
  label: LocalizedText;
  description: LocalizedText;
}

export interface GrammarLessonPart {
  id: string;
  title: LocalizedText;
  description: LocalizedText;
  content: Record<GrammarLocale, string>;
  exerciseSets: GrammarExerciseSet[];
  exercises: GrammarExercise[];
  reference?: "hiragana" | "katakana";
  relatedPractice?: { to: string; label: LocalizedText; description: LocalizedText };
}

export interface GrammarLesson {
  id: string;
  track: GrammarTrackId;
  kind: "introduction" | "numbered";
  lessonNumber?: number;
  title: LocalizedText;
  summary: LocalizedText;
  parts: GrammarLessonPart[];
}

export interface GrammarTrack {
  id: GrammarTrackId;
  title: LocalizedText;
  description: LocalizedText;
  compatibilityNote?: LocalizedText;
  lessons: GrammarLesson[];
}

export { firstSentenceExercises, foundationsFirstSentences } from "./grammarFirstSentences";

export const grammarTracks: GrammarTrack[] = [
  {
    id: "foundations",
    title: { en: "Japanese Foundations", es: "Fundamentos de japonés" },
    description: { en: "An independent route through reading, sound, everyday language, and sentence building.", es: "Una ruta independiente por la lectura, el sonido, el lenguaje cotidiano y la construcción de frases." },
    compatibilityNote: {
      en: "Independent study material designed to complement common beginner Japanese curricula, including Genki I. Not affiliated with or endorsed by any textbook author or publisher.",
      es: "Material de estudio independiente diseñado para complementar programas habituales de japonés inicial, incluido Genki I. No está afiliado ni respaldado por autores o editoriales de libros de texto.",
    },
    lessons: [foundationsReadingLesson, foundationsSoundLesson, foundationsEverydayLesson, foundationsFirstSentences, foundationsConversationsLesson],
  },
  {
    id: "connected",
    title: { en: "Connected Japanese", es: "Japonés conectado" },
    description: { en: "A future path toward connected reading, nuanced expression, and longer conversations.", es: "Una futura ruta hacia la lectura conectada, la expresión matizada y conversaciones más largas." },
    lessons: [],
  },
];

export const getGrammarTrack = (trackId: string) => grammarTracks.find((track) => track.id === trackId);

export const getGrammarLesson = (trackId: string, lessonId: string) =>
  getGrammarTrack(trackId)?.lessons.find((lesson) => lesson.id === lessonId);

export const getGrammarLessonExerciseCount = (lesson: GrammarLesson) =>
  lesson.parts.reduce((total, part) => total + part.exercises.length, 0);

export const getGrammarCatalogExerciseCount = () =>
  grammarTracks.reduce((trackTotal, track) => trackTotal + track.lessons.reduce(
    (lessonTotal, lesson) => lessonTotal + getGrammarLessonExerciseCount(lesson),
    0,
  ), 0);
