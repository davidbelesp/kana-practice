import { useEffect } from "react";
import { useTranslation } from "react-i18next";
import { matchPath, useLocation } from "react-router-dom";
import { getGrammarLessonDescriptor } from "../../data/grammarCatalog";
import { getRouteDefinition } from "../../utils/routeRegistry";

const publicOrigin = "https://jp.davidbelesp.com";

export function RouteMetadata() {
  const { pathname, search } = useLocation();
  const { t, i18n } = useTranslation();
  const route = getRouteDefinition(pathname);
  const match = matchPath("/grammar/:trackId/:lessonId", pathname);
  const lesson = match && getGrammarLessonDescriptor(match.params.trackId ?? "", match.params.lessonId ?? "");
  const language = i18n.resolvedLanguage === "es" ? "es" : "en";
  const indexable = Boolean(route?.indexable && (!match || lesson));
  const title = lesson ? lesson.title[language] : match || !route ? t("loading.notFoundTitle") : t(route.titleKey);
  const description = lesson ? lesson.summary[language] : t(route?.descriptionKey ?? "index.studio.heroDescription");
  const explicitLocale = new URLSearchParams(search).get("lang");
  const path = (lesson ? "/grammar/" + lesson.track + "/" + lesson.id : route?.path) ?? "/";
  const canonical = indexable ? new URL(path + (explicitLocale === "es" ? "?lang=es" : ""), publicOrigin).href : null;

  useEffect(() => {
    document.title = title + " | Kana Studio";
    const meta = (selector: string, value: string) => document.querySelector(selector)?.setAttribute("content", value);
    meta('meta[name="description"]', description);
    meta('meta[name="robots"]', indexable ? "index, follow" : "noindex, follow");
    for (const group of ["og", "twitter"]) {
      meta('meta[property="' + group + ':title"]', document.title);
      meta('meta[property="' + group + ':description"]', description);
      meta('meta[property="' + group + ':url"]', canonical ?? location.origin + location.pathname);
    }
    meta('meta[property="og:locale"]', language === "es" ? "es_ES" : "en_US");
    document.querySelectorAll('link[rel="canonical"], link[hreflang]').forEach((link) => link.remove());
    if (!canonical) return;
    const link = document.createElement("link");
    link.rel = "canonical";
    link.href = canonical;
    document.head.append(link);
    for (const alternate of ["en", "es", "x-default"]) {
      const link = document.createElement("link");
      link.rel = "alternate";
      link.hreflang = alternate;
      link.href = new URL(path + (alternate === "x-default" ? "" : "?lang=" + alternate), publicOrigin).href;
      document.head.append(link);
    }
  }, [canonical, description, indexable, language, path, title]);

  return null;
}
