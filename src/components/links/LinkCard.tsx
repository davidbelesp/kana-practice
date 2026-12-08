import { useId } from "react";
import { ExternalLink, Pencil, Trash2 } from "lucide-react";
import { useTranslation } from "react-i18next";
import type { LinkFields } from "../../types/UsefulLink";

import { linkIcons, linkStyle } from "./linkAppearance";

export function LinkCard({ link, preview = false, onEdit, onDelete }: { link: LinkFields; preview?: boolean; onEdit?: () => void; onDelete?: () => void }) {
  const { t } = useTranslation();
  const titleId = useId();
  const hintId = useId();
  const Icon = linkIcons[link.icon];
  const content = <>
    <div className="useful-link-card-top"><span className="useful-link-icon"><Icon size={23} strokeWidth={1.7} aria-hidden="true" /></span>{!preview && <ExternalLink size={15} aria-hidden="true" />}</div>
    <h3 id={titleId}>{link.name || t("usefulLinks.previewName")}</h3>
    <p>{link.description || t("usefulLinks.previewDescription")}</p>
    <div className="useful-link-card-bottom">{link.tag && <span className="useful-link-tag">{t(`usefulLinks.tags.${link.tag}`)}</span>}</div>
  </>;
  return <article className={`useful-link-card${preview ? " useful-link-card-preview" : ""}`} style={linkStyle(link.color)}>
    {preview ? <div className="useful-link-card-content">{content}</div> : <a className="useful-link-card-content" href={link.url} target="_blank" rel="noopener noreferrer" aria-labelledby={titleId} aria-describedby={hintId}>{content}<span id={hintId} className="studio-sr-only">{t("common.opensNewTab")}</span></a>}
    {(onEdit || onDelete) && <div className="useful-link-card-actions">
      {onEdit && <button className="btn-icon" type="button" onClick={onEdit} aria-label={t("usefulLinks.editLink", { name: link.name })}><Pencil size={15} /></button>}
      {onDelete && <button className="btn-icon" type="button" onClick={onDelete} aria-label={t("usefulLinks.deleteLink", { name: link.name })}><Trash2 size={15} /></button>}
    </div>}
  </article>;
}
