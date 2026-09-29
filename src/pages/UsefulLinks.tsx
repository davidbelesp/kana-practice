import { useEffect, useState } from "react";
import { Cloud, Download, Link as LinkIcon, Plus, RefreshCw } from "lucide-react";
import { useTranslation } from "react-i18next";
import { AppShell } from "../components/ui/AppShell";
import { LinkCard } from "../components/links/LinkCard";
import { LinkDialog } from "../components/links/LinkDialog";
import { LinkEditor } from "../components/links/LinkEditor";
import { useAccount } from "../contexts/AccountContext";
import { sponsoredLinks } from "../data/sponsoredLinks";
import { usefulLinksRepository, useUsefulLinks } from "../services/usefulLinksService";
import { LINK_LIMIT, type UsefulLink } from "../types/UsefulLink";
import "./UsefulLinks.css";

function ImportLinks({ userId, onClose }: { userId: string; onClose: () => void }) {
  const { t } = useTranslation();
  const account = useUsefulLinks(userId);
  const guest = useUsefulLinks(null);
  const [selected, setSelected] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const available = LINK_LIMIT - account.links.length;
  const existing = new Set(account.links.map((link) => link.id));
  const additional = selected.filter((id) => !existing.has(id)).length;
  const submit = async () => {
    if (!selected.length || busy || additional > available) return;
    setBusy(true); setFailed(false);
    try { await usefulLinksRepository.importGuest(userId, selected); onClose(); }
    catch { setFailed(true); }
    finally { setBusy(false); }
  };
  return <LinkDialog title={t("usefulLinks.import")} onClose={onClose} busy={busy}>
    <p className="useful-link-dialog-description">{t("usefulLinks.importDescription", { count: available })}</p>
    <div className="useful-link-import-list">{guest.links.map((link) => <label key={link.id}><input type="checkbox" checked={selected.includes(link.id)} disabled={busy || (!selected.includes(link.id) && !existing.has(link.id) && additional >= available)} onChange={(event) => setSelected((previous) => event.target.checked ? [...previous, link.id] : previous.filter((id) => id !== link.id))} /><span><strong>{link.name}</strong><small>{link.url}</small></span></label>)}</div>
    {failed && <p className="useful-link-error" role="alert">{t(`usefulLinks.errors.${account.error ?? "sync"}`)}</p>}
    <footer className="useful-link-dialog-footer"><button type="button" className="btn-secondary" disabled={busy} onClick={onClose}>{t("usefulLinks.cancel")}</button><button type="button" className="btn-primary" disabled={busy || !selected.length || additional > available} onClick={() => void submit()}>{t(busy ? "usefulLinks.saving" : "usefulLinks.importSelected", { count: selected.length })}</button></footer>
  </LinkDialog>;
}

function DeleteLink({ userId, link, onClose }: { userId: string | null; link: UsefulLink; onClose: () => void }) {
  const { t } = useTranslation();
  const snapshot = useUsefulLinks(userId);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const remove = async () => {
    if (busy) return;
    setBusy(true); setFailed(false);
    try { await usefulLinksRepository.change(userId, "delete", link); onClose(); }
    catch { setFailed(true); }
    finally { setBusy(false); }
  };
  return <LinkDialog title={t("usefulLinks.deleteTitle")} onClose={onClose} busy={busy}>
    <p className="useful-link-dialog-description">{t("usefulLinks.deleteConfirm", { name: link.name })}</p>
    {failed && <p className="useful-link-error" role="alert">{t(`usefulLinks.errors.${snapshot.error ?? "sync"}`)}</p>}
    <footer className="useful-link-dialog-footer"><button className="btn-secondary" disabled={busy} onClick={onClose}>{t("usefulLinks.cancel")}</button><button className="btn-primary useful-link-delete" disabled={busy} onClick={() => void remove()}>{t(busy ? "usefulLinks.saving" : "usefulLinks.delete")}</button></footer>
  </LinkDialog>;
}

function LinksContent({ userId, ready }: { userId: string | null; ready: boolean }) {
  const { t, i18n } = useTranslation();
  const snapshot = useUsefulLinks(userId);
  const guest = useUsefulLinks(null);
  const [editor, setEditor] = useState<UsefulLink | "new" | null>(null);
  const [deleting, setDeleting] = useState<UsefulLink | null>(null);
  const [importing, setImporting] = useState(false);
  const locale = i18n.resolvedLanguage?.startsWith("es") ? "es" : "en";
  useEffect(() => {
    if (userId) void usefulLinksRepository.refresh(userId).catch(() => undefined);
  }, [userId]);
  const links = ready ? snapshot.links : [];
  return <div className="useful-links-page">
    <header className="useful-links-hero"><span className="useful-link-eyebrow"><LinkIcon size={14} aria-hidden="true" />{t("usefulLinks.eyebrow")}</span><h1>{t("usefulLinks.title")}</h1><p>{t("usefulLinks.subtitle")}</p></header>
    <section className="useful-links-section" aria-labelledby="user-links-heading">
      <header className="useful-links-section-header"><div><h2 id="user-links-heading" tabIndex={-1}>{t("usefulLinks.userLinks")}<span className="useful-links-count">{links.length} / {LINK_LIMIT}</span></h2><p>{t(userId ? "usefulLinks.accountHint" : "usefulLinks.guestHint")}</p></div><div className="useful-links-section-actions">
        {userId && guest.links.length > 0 && <button className="btn-secondary" onClick={() => setImporting(true)}><Download size={15} />{t("usefulLinks.import")}</button>}
        {userId && <button className="btn-icon" aria-label={t("usefulLinks.refresh")} title={t("usefulLinks.refresh")} disabled={snapshot.busy} onClick={() => void usefulLinksRepository.refresh(userId).catch(() => undefined)}><RefreshCw size={17} /></button>}
      </div></header>
      {userId && <p className="useful-links-sync" role="status"><Cloud size={14} aria-hidden="true" />{t(snapshot.busy ? "usefulLinks.syncing" : snapshot.error ? "usefulLinks.syncProblem" : "usefulLinks.cloudSaved")}</p>}
      {snapshot.error && <div className="useful-link-error" role="alert">{t(`usefulLinks.errors.${snapshot.error}`)}{userId && <button className="btn-text" disabled={snapshot.busy} onClick={() => void usefulLinksRepository.refresh(userId).catch(() => undefined)}>{t("usefulLinks.retry")}</button>}</div>}
      {!ready ? <p role="status">{t("common.loading")}</p> : <div className="useful-links-grid">
        {links.map((link) => <LinkCard key={link.id} link={link} onEdit={() => setEditor(link)} onDelete={() => setDeleting(link)} />)}
        {links.length < LINK_LIMIT && <button className="useful-link-add" onClick={() => setEditor("new")}><span><Plus size={26} strokeWidth={1.5} /></span><strong>{t("usefulLinks.add")}</strong><small>{t("usefulLinks.addHint")}</small></button>}
      </div>}
      {links.length >= LINK_LIMIT && <p className="useful-links-limit">{t("usefulLinks.limitReached")}</p>}
    </section>
    <section className="useful-links-section useful-links-sponsored" aria-labelledby="sponsored-links-heading"><header className="useful-links-section-header"><div><h2 id="sponsored-links-heading">{t("usefulLinks.sponsoredLinks")}</h2><p>{t("usefulLinks.sponsoredHint")}</p></div></header>
      {sponsoredLinks.length ? <div className="useful-links-grid">{sponsoredLinks.map((link) => <LinkCard key={link.id} link={{ ...link, name: link.name[locale], description: link.description[locale] }} />)}</div> : <div className="useful-links-sponsored-empty"><LinkIcon size={20} aria-hidden="true" /><p>{t("usefulLinks.sponsoredEmpty")}</p></div>}
    </section>
    {editor && <LinkEditor initial={editor === "new" ? undefined : editor} onClose={() => setEditor(null)} onSave={(link) => usefulLinksRepository.change(userId, editor === "new" ? "create" : "update", link)} />}
    {deleting && <DeleteLink userId={userId} link={deleting} onClose={() => setDeleting(null)} />}
    {importing && userId && <ImportLinks userId={userId} onClose={() => setImporting(false)} />}
  </div>;
}

export function UsefulLinks() {
  const { t } = useTranslation();
  const { user, authReady } = useAccount();
  return <AppShell title={t("usefulLinks.title")}><LinksContent key={user?.id ?? "guest"} userId={user?.id ?? null} ready={authReady} /></AppShell>;
}
