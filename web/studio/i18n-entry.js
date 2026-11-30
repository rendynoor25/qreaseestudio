import { t, uiLocale, initI18n, setLanguage } from './i18n.js';

// Keep the legacy concatenated files working while this module is migrated.
window.t = t;
window.uiLocale = uiLocale;
window.initI18n = initI18n;
window.setLanguage = setLanguage;
