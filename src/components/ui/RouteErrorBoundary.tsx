import { Component, type ErrorInfo, type ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { useLocation } from "react-router-dom";
import { AppShell } from "./AppShell";
import { clearRouteLoad, getRouteDefinition } from "../../utils/routeRegistry";
import "./RouteSkeleton.css";

interface BoundaryProps { children: ReactNode; path: string; title: string; retryLabel: string; reloadLabel: string; heading: string; description: string; }

class Boundary extends Component<BoundaryProps, { error: Error | null }> {
  state: { error: Error | null } = { error: null };
  static getDerivedStateFromError(error: Error) { return { error }; }
  componentDidCatch(error: Error, info: ErrorInfo) { console.error("Route loading failed", error, info); }
  componentDidUpdate(previous: BoundaryProps) {
    if (previous.path !== this.props.path && this.state.error) this.setState({ error: null });
  }
  retry = () => { clearRouteLoad(this.props.path); this.setState({ error: null }); };
  render() {
    if (!this.state.error) return this.props.children;
    const needsReload = /dynamically imported module|importing a module script failed|error loading dynamically imported module|unable to preload CSS|chunkloaderror/i.test(this.state.error.message);
    return <AppShell title={this.props.title}><section className="route-load-error glass-panel" role="alert"><span aria-hidden="true">!</span><h1>{this.props.heading}</h1><p>{this.props.description}</p><div>{!needsReload && <button type="button" className="btn-primary" onClick={this.retry}>{this.props.retryLabel}</button>}<button type="button" className={needsReload ? "btn-primary" : "btn-secondary"} onClick={() => window.location.reload()}>{this.props.reloadLabel}</button></div></section></AppShell>;
  }
}

export const RouteErrorBoundary = ({ children }: { children: ReactNode }) => {
  const { t } = useTranslation();
  const location = useLocation();
  const route = getRouteDefinition(location.pathname);
  const title = route ? t(route.titleKey, { defaultValue: t("common.loading") }) : t("common.loading");
  return <Boundary path={location.pathname} title={title} retryLabel={t("common.retry")} reloadLabel={t("loading.reload")} heading={t("loading.errorTitle")} description={t("loading.errorDescription")}>{children}</Boundary>;
};
