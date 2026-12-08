import { useTranslation } from "react-i18next";
import "./Notification.css";
import { Check, X, Info } from "lucide-react";

interface NotificationProps {
  message: string;
  type: "success" | "error" | "info";
  isVisible: boolean;
  onClose: () => void;
}

export const Notification = ({
  message,
  type,
  isVisible,
  onClose,
}: NotificationProps) => {
  const { t } = useTranslation();
  if (!message) return null;

  const icons = {
    success: <Check size={20} aria-hidden="true" />,
    error: <X size={20} aria-hidden="true" />,
    info: <Info size={20} aria-hidden="true" />,
  };

  return (
    <div
      className={`notification-toast ${type} ${isVisible ? "visible" : ""}`}
      role="status"
      aria-hidden={!isVisible}
    >
      <div className="notification-icon">{icons[type]}</div>
      <span className="notification-message">{message}</span>
      <button
        className="notification-close"
        onClick={onClose}
        tabIndex={isVisible ? 0 : -1}
        aria-label={t("common.close")}
      >
        ×
      </button>
    </div>
  );
};
