import { useId, useState, type FormEvent } from "react";
import { useTranslation } from "react-i18next";
import { LINK_COLORS, LINK_ICONS, LINK_TAGS, type LinkFields, type UsefulLink } from "../../types/UsefulLink";
import { validateLink, type FieldErrors } from "../../utils/usefulLinks";
import { LinkCard } from "./LinkCard";
import { linkColors, linkIcons, linkStyle } from "./linkAppearance";
import { LinkDialog } from "./LinkDialog";

export function LinkEditor({ initial, onClose, onSave }: { initial?: UsefulLink; onClose: () => void; onSave: (link: UsefulLink) => Promise<void> }) {
  const { t } = useTranslation();
  const fieldId = useId();
  const [draft, setDraft] = useState<UsefulLink>(() => initial ?? { id: crypto.randomUUID(), url: "", name: "", description: "", color: "lime", icon: "link", tag: null, createdAt: new Date().toISOString(), updatedAt: new Date().toISOString() });
  const [errors, setErrors] = useState<FieldErrors>({});
  const [failure, setFailure] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const change = <K extends keyof LinkFields>(key: K, value: LinkFields[K]) => { setDraft((previous) => ({ ...previous, [key]: value })); setErrors((previous) => ({ ...previous, [key]: undefined })); };
  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (busy) return;
    const result = validateLink(draft);
    setErrors(result.errors);
    if (Object.keys(result.errors).length) {
      event.currentTarget.querySelector<HTMLElement>(`[name="${Object.keys(result.errors)[0]}"]`)?.focus();
      return;
    }
    setBusy(true); setFailure(null);
    try { await onSave({ ...draft, ...result.fields, updatedAt: new Date().toISOString() }); onClose(); }
    catch (error) { setFailure(error instanceof Error && ["limit", "missing", "offline", "storage"].includes(error.message) ? error.message : "sync"); }
    finally { setBusy(false); }
  };
  return <LinkDialog title={t(initial ? "usefulLinks.edit" : "usefulLinks.add")} onClose={onClose} busy={busy} wide>
    <form onSubmit={(event) => void submit(event)} noValidate>
      <div className="useful-link-editor-layout"><div className="useful-link-fields">
        {(["url", "name", "description"] as const).map((field) => <div className="useful-link-field" key={field}>
          <label htmlFor={`${fieldId}-${field}`}>{t(`usefulLinks.fields.${field}`)}</label>
          {field === "description" ? <textarea id={`${fieldId}-${field}`} name={field} rows={3} required maxLength={240} value={draft[field]} disabled={busy} onChange={(event) => change(field, event.target.value)} aria-invalid={Boolean(errors[field])} aria-describedby={errors[field] ? `${fieldId}-${field}-error` : undefined} /> : <input id={`${fieldId}-${field}`} name={field} type={field === "url" ? "url" : "text"} required maxLength={field === "name" ? 80 : 2048} value={draft[field]} placeholder={field === "url" ? "https://example.com" : undefined} autoCapitalize={field === "url" ? "none" : undefined} spellCheck={field !== "url"} disabled={busy} onChange={(event) => change(field, event.target.value)} aria-invalid={Boolean(errors[field])} aria-describedby={errors[field] ? `${fieldId}-${field}-error` : undefined} />}
          {errors[field] && <small className="useful-link-field-error" id={`${fieldId}-${field}-error`}>{t(`usefulLinks.errors.${errors[field]}`)}</small>}
        </div>)}
        <div className="useful-link-field"><label htmlFor={`${fieldId}-tag`}>{t("usefulLinks.fields.tag")}</label><select id={`${fieldId}-tag`} value={draft.tag ?? ""} disabled={busy} onChange={(event) => change("tag", event.target.value as LinkFields["tag"] || null)}><option value="">{t("usefulLinks.noTag")}</option>{LINK_TAGS.map((tag) => <option key={tag} value={tag}>{t(`usefulLinks.tags.${tag}`)}</option>)}</select></div>
        <fieldset className="useful-link-picker" disabled={busy}><legend>{t("usefulLinks.fields.color")}</legend><div className="useful-link-color-options">{LINK_COLORS.map((color) => <label key={color} className="useful-link-color-choice" style={linkStyle(color)} title={t(`usefulLinks.colors.${color}`)}><input type="radio" name={`${fieldId}-color`} value={color} checked={draft.color === color} onChange={() => change("color", color)} aria-label={t(`usefulLinks.colors.${color}`)} /><span style={{ backgroundColor: linkColors[color] }} /></label>)}</div></fieldset>
        <fieldset className="useful-link-picker" disabled={busy}><legend>{t("usefulLinks.fields.icon")}</legend><div className="useful-link-icon-options">{LINK_ICONS.map((icon) => { const Icon = linkIcons[icon]; return <label className="useful-link-icon-choice" key={icon} title={t(`usefulLinks.icons.${icon}`)}><input type="radio" name={`${fieldId}-icon`} value={icon} checked={draft.icon === icon} onChange={() => change("icon", icon)} aria-label={t(`usefulLinks.icons.${icon}`)} /><span><Icon size={20} /></span></label>; })}</div></fieldset>
      </div><aside className="useful-link-preview"><span className="useful-link-eyebrow">{t("usefulLinks.preview")}</span><LinkCard link={draft} preview /></aside></div>
      {failure && <p className="useful-link-error" role="alert">{t(`usefulLinks.errors.${failure}`)}</p>}
      <footer className="useful-link-dialog-footer"><button className="btn-secondary" type="button" disabled={busy} onClick={onClose}>{t("usefulLinks.cancel")}</button><button className="btn-primary" type="submit" disabled={busy}>{t(busy ? "usefulLinks.saving" : failure ? "usefulLinks.retrySave" : "usefulLinks.save")}</button></footer>
    </form>
  </LinkDialog>;
}
