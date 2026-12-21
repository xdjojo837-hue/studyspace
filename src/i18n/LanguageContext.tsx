import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import {
  SUPPORTED_LANGUAGES,
  getLanguageMeta,
  normalizeLanguageCode,
  type LanguageOption,
} from './languages';
import {
  applyLanguageToDocument,
  clearLanguageCache,
  setTranslationStatusListener,
} from './autoTranslator';
import { getBuiltInDictionary } from './translations';

const STORAGE_KEY = 'studyspace_language';

function readInitialLanguage(): string {
  try {
    const saved = localStorage.getItem(STORAGE_KEY);
    if (saved && saved.trim()) {
      return normalizeLanguageCode(saved);
    }
  } catch {
    // Ignore storage errors
  }
  return 'th';
}

interface LanguageContextValue {
  language: string;
  languageMeta: LanguageOption;
  dir: 'ltr' | 'rtl';
  isTranslating: boolean;
  translationError: boolean;
  availableLanguages: LanguageOption[];
  setLanguage: (code: string) => void;
  resetLanguageCache: () => void;
  t: (thaiText: string) => string;
}

const LanguageContext = createContext<LanguageContextValue | null>(null);

export const LanguageProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [language, setLanguageState] = useState<string>(() => readInitialLanguage());
  const [isTranslating, setIsTranslating] = useState(false);
  const [translationError, setTranslationError] = useState(false);

  const languageMeta = useMemo(() => getLanguageMeta(language), [language]);

  useEffect(() => {
    setTranslationStatusListener(({ translating, error }) => {
      setIsTranslating(translating);
      setTranslationError(error);
    });
    return () => setTranslationStatusListener(undefined);
  }, []);

  useEffect(() => {
    document.documentElement.lang = languageMeta.code;
    document.documentElement.dir = languageMeta.dir;
    applyLanguageToDocument(languageMeta.code);
  }, [languageMeta.code, languageMeta.dir]);

  const setLanguage = useCallback((rawCode: string) => {
    const normalized = normalizeLanguageCode(rawCode);
    setLanguageState(normalized);
    try {
      localStorage.setItem(STORAGE_KEY, normalized);
    } catch {
      // Ignore storage errors
    }
  }, []);

  const resetLanguageCache = useCallback(() => {
    clearLanguageCache(languageMeta.code);
    if (languageMeta.code !== 'th') {
      applyLanguageToDocument(languageMeta.code);
    }
  }, [languageMeta.code]);

  const t = useCallback(
    (thaiText: string): string => {
      if (languageMeta.code === 'th') return thaiText;
      const dict = getBuiltInDictionary(languageMeta.code);
      return dict[thaiText] || thaiText;
    },
    [languageMeta.code]
  );

  const value = useMemo<LanguageContextValue>(
    () => ({
      language: languageMeta.code,
      languageMeta,
      dir: languageMeta.dir,
      isTranslating,
      translationError,
      availableLanguages: SUPPORTED_LANGUAGES,
      setLanguage,
      resetLanguageCache,
      t,
    }),
    [languageMeta, isTranslating, translationError, setLanguage, resetLanguageCache, t]
  );

  return <LanguageContext.Provider value={value}>{children}</LanguageContext.Provider>;
};

export function useLanguage(): LanguageContextValue {
  const ctx = useContext(LanguageContext);
  if (!ctx) throw new Error('useLanguage must be used inside LanguageProvider');
  return ctx;
}
