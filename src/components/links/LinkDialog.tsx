import { useId, type ReactNode } from "react";
import { X } from "lucide-react";
import { useTranslation } from "react-i18next";
import { ModalDialog } from "../ui/ModalDialog";

export function LinkDialog({ title, children, onClose, busy = false, wide = false }: { title: string; children: ReactNode; onClose: () => void; busy?: boolean; wide?: boolean }) {
  const { t } = useTranslation();
  const titleId = useId();
  return <ModalDialog className={`useful-link-dialog${wide ? " useful-link-dialog-wide" : ""}`} labelledBy={titleId}
    initialFocus="input:not([disabled]), textarea:not([disabled])" fallbackFocusId="user-links-heading" busy={busy} onClose={onClose}>
    <header className="useful-link-dialog-header"><h2 id={titleId}>{title}</h2><button className="btn-icon" type="button" disabled={busy} onClick={onClose} aria-label={t("common.close")}><X size={20} /></button></header>
    {children}
  </ModalDialog>;
}
