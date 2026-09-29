import type { GrammarLessonDescriptor } from "./grammarCatalog";

export const conversationsDescriptor: GrammarLessonDescriptor = {
  id: "everyday-conversations",
  track: "foundations",
  kind: "numbered",
  lessonNumber: 5,
  title: { en: "Everyday Conversations", es: "Conversaciones cotidianas" },
  summary: {
    en: "Point out things and places, ask whose something is, and add, deny, or share information in everyday Japanese.",
    es: "Señala cosas y lugares, pregunta de quién es algo y añade, niega o comparte información en japonés cotidiano.",
  },
  exerciseCount: 84,
  parts: [
    { id: "pointing-things", title: { en: "This and that · これ", es: "Esto y eso · これ・それ・あれ・どれ" }, description: { en: "Point to a thing or ask which one.", es: "Señala una cosa o pregunta cuál." }, exerciseCount: 12 },
    { id: "pointing-nouns", title: { en: "This and that + noun · この", es: "Este y ese + sustantivo · この・その・あの・どの" }, description: { en: "Point out a particular book, bag, or person.", es: "Señala un libro, una mochila o una persona en concreto." }, exerciseCount: 12 },
    { id: "pointing-places", title: { en: "Here and there · ここ", es: "Aquí y allí · ここ・そこ・あそこ・どこ" }, description: { en: "Identify a place and ask where it is.", es: "Identifica un lugar y pregunta dónde está." }, exerciseCount: 12 },
    { id: "whose", title: { en: "Whose? · だれの", es: "¿De quién? · だれの" }, description: { en: "Combine who with the possession marker.", es: "Combina quién con la partícula de posesión." }, exerciseCount: 12 },
    { id: "also-too", title: { en: "Also and too · も", es: "También · も" }, description: { en: "Add another thing or person to the same statement.", es: "Añade otra cosa o persona a la misma afirmación." }, exerciseCount: 12 },
    { id: "negative-statements", title: { en: "Negative statements · じゃない", es: "Frases negativas · です・じゃない" }, description: { en: "Say what something is and what it is not.", es: "Di qué es algo y qué no es." }, exerciseCount: 12 },
    { id: "ne-yo", title: { en: "Sharing information · ね・よ", es: "Compartir información · ね・よ" }, description: { en: "Seek agreement or tell someone something useful.", es: "Busca acuerdo o comunica algo útil." }, exerciseCount: 12 },
  ],
};
