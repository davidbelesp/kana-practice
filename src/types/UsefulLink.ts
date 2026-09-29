export const LINK_LIMIT = 15;
export const LINK_TAGS = ["grammar", "vocabulary", "kanji", "kana", "practice", "tutorial", "test", "other"] as const;
export const LINK_COLORS = ["lime", "orange", "blue", "teal", "pink", "purple", "red", "neutral"] as const;
export const LINK_ICONS = ["link", "globe", "bookOpen", "languages", "graduationCap", "pencil", "notebookPen", "layers", "headphones", "play", "target", "lightbulb"] as const;

export interface LinkFields {
  url: string;
  name: string;
  description: string;
  color: typeof LINK_COLORS[number];
  icon: typeof LINK_ICONS[number];
  tag: typeof LINK_TAGS[number] | null;
}

export interface UsefulLink extends LinkFields {
  id: string;
  createdAt: string;
  updatedAt: string;
}

export interface SponsoredLink extends Omit<LinkFields, "name" | "description"> {
  id: string;
  name: { en: string; es: string };
  description: { en: string; es: string };
}
