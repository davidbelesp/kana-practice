import i18n from 'i18next';
import { initReactI18next } from 'react-i18next';
import LanguageDetector from 'i18next-browser-languagedetector';

import en from './locales/en.json';
import es from './locales/es.json';
import enKanji from './locales/en/kanji_meanings.json';
import esKanji from './locales/es/kanji_meanings.json';

i18n
  .use(LanguageDetector)
  .use(initReactI18next)
  .init({
    resources: {
      en: { 
        translation: en,
        kanji_meanings: enKanji
      },
      es: { 
        translation: es,
        kanji_meanings: esKanji
      }
    },
    supportedLngs: ['en', 'es'],
    load: 'languageOnly',
    fallbackLng: 'en',
    interpolation: {
      escapeValue: false
    },
    detection: {
      order: ['querystring', 'localStorage', 'navigator'],
      lookupQuerystring: 'lang',
      caches: ['localStorage']
    }
  });

export default i18n;
