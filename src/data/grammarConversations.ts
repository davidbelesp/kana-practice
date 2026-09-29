import thingsEn from "../content/grammar/foundations/conversations-pointing-things.en.md?raw";
import thingsEs from "../content/grammar/foundations/conversations-pointing-things.es.md?raw";
import nounsEn from "../content/grammar/foundations/conversations-pointing-nouns.en.md?raw";
import nounsEs from "../content/grammar/foundations/conversations-pointing-nouns.es.md?raw";
import placesEn from "../content/grammar/foundations/conversations-pointing-places.en.md?raw";
import placesEs from "../content/grammar/foundations/conversations-pointing-places.es.md?raw";
import whoseEn from "../content/grammar/foundations/conversations-whose.en.md?raw";
import whoseEs from "../content/grammar/foundations/conversations-whose.es.md?raw";
import alsoEn from "../content/grammar/foundations/conversations-also-too.en.md?raw";
import alsoEs from "../content/grammar/foundations/conversations-also-too.es.md?raw";
import negativesEn from "../content/grammar/foundations/conversations-negative-statements.en.md?raw";
import negativesEs from "../content/grammar/foundations/conversations-negative-statements.es.md?raw";
import endingsEn from "../content/grammar/foundations/conversations-ne-yo.en.md?raw";
import endingsEs from "../content/grammar/foundations/conversations-ne-yo.es.md?raw";
import type { GrammarLesson, LocalizedText } from "./grammar";
import { conversationsDescriptor } from "./grammarConversationsMetadata";
import { conversationExercises } from "./grammarConversationsExercises";

const contentByPart: Record<string, LocalizedText> = {
  "pointing-things": { en: thingsEn, es: thingsEs },
  "pointing-nouns": { en: nounsEn, es: nounsEs },
  "pointing-places": { en: placesEn, es: placesEs },
  whose: { en: whoseEn, es: whoseEs },
  "also-too": { en: alsoEn, es: alsoEs },
  "negative-statements": { en: negativesEn, es: negativesEs },
  "ne-yo": { en: endingsEn, es: endingsEs },
};

export const foundationsConversationsLesson: GrammarLesson = {
  id: conversationsDescriptor.id,
  track: conversationsDescriptor.track,
  kind: conversationsDescriptor.kind,
  lessonNumber: conversationsDescriptor.lessonNumber,
  title: conversationsDescriptor.title,
  summary: conversationsDescriptor.summary,
  parts: conversationsDescriptor.parts.map((part) => {
    const exercises = conversationExercises.filter((exercise) => exercise.setId === part.id);
    return {
      id: part.id,
      title: part.title,
      description: part.description,
      content: contentByPart[part.id],
      exerciseSets: [{ id: exercises[0].setId, label: part.title, description: part.description }],
      exercises,
    };
  }),
};
