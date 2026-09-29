import type { CSSProperties } from "react";
import { BookOpen, Globe, GraduationCap, Headphones, Languages, Layers, Lightbulb, Link, NotebookPen, Pencil, Play, Target } from "lucide-react";
import type { LinkFields } from "../../types/UsefulLink";

export const linkIcons = { link: Link, globe: Globe, bookOpen: BookOpen, languages: Languages, graduationCap: GraduationCap, pencil: Pencil, notebookPen: NotebookPen, layers: Layers, headphones: Headphones, play: Play, target: Target, lightbulb: Lightbulb };
export const linkColors = {
    lime: "#d7f36b",
    orange: "#f2a35d",
    blue: "#83baff",
    teal: "#73d8c2",
    pink: "#f3a6cd",
    purple: "#baa4f5",
    red: "#f37272",
    neutral: "#bbc2bb"
};
export const linkStyle = (color: LinkFields["color"]) => ({ "--link-color": linkColors[color] }) as CSSProperties;
