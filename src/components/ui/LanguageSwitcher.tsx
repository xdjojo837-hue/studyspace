import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Check,
  ChevronDown,
  Globe,
  Loader2,
  RotateCcw,
  Search,
  Sparkles,
  X,
} from 'lucide-react';
import { useLanguage } from '../../i18n/LanguageContext';
import {
  getLanguageMeta,
  isValidCustomLanguageCode,
  type LanguageOption,
} from '../../i18n/languages';

interface LanguageSwitcherProps {
  variant?: 'compact' | 'panel';
  align?: 'left' | 'right';
}

const LANGUAGE_PICKER_COPY: Record<
  string,
  {
    title: string;
    subtitle: string;
    searchPlaceholder: string;
    popular: string;
    allLanguages: string;
    customHint: string;
    useCustom: string;
    translating: string;
    error: string;
    refreshCache: string;
    noResults: string;
    rtlTag: string;
  }
> = {
  th: {
    title: 'ภาษา (Language)',
    subtitle: 'สลับภาษาได้ทุกภาษาทั่วโลก ระบบจะแปลหน้าจอและจำค่าไว้ให้อัตโนมัติ',
    searchPlaceholder: 'ค้นหาภาษา หรือพิมพ์รหัสภาษา (เช่น en, ja, ar, lo, sw)...',
    popular: 'ภาษายอดนิยม',
    allLanguages: 'ภาษาทั้งหมด',
    customHint: 'รองรับทุกภาษาทั่วโลกผ่านรหัส BCP-47 เช่น cy, mn, ka, eo, zu',
    useCustom: 'สลับเป็นภาษา',
    translating: 'กำลังแปลภาษา...',
    error: 'ไม่สามารถเชื่อมต่อบริการแปลภาษาได้บางส่วน กำลังแสดงคำแปลที่บันทึกไว้',
    refreshCache: 'แปลใหม่',
    noResults: 'ไม่พบภาษาที่ตรงกัน ลองพิมพ์รหัสภาษา 2 ตัวอักษร เช่น en, ja, fr, es',
    rtlTag: 'RTL',
  },
  en: {
    title: 'Language',
    subtitle: 'Switch to any language in the world. Translations are cached locally for instant reload.',
    searchPlaceholder: 'Search language or enter code (e.g. th, ja, es, ar, lo)...',
    popular: 'Popular languages',
    allLanguages: 'All languages',
    customHint: 'Enter any BCP-47 language code like cy, mn, ka, eo, or zu',
    useCustom: 'Switch to',
    translating: 'Translating...',
    error: 'Some text could not be fetched right now. Showing cached translations.',
    refreshCache: 'Refresh',
    noResults: 'No matching language. Try a 2-letter code like th, ja, fr, or es.',
    rtlTag: 'RTL',
  },
};

function getPickerCopy(langCode: string) {
  if (langCode === 'th') return LANGUAGE_PICKER_COPY.th;
  return LANGUAGE_PICKER_COPY.en;
}

export const LanguageSwitcher: React.FC<LanguageSwitcherProps> = ({
  variant = 'compact',
  align = 'right',
}) => {
  const {
    language,
    languageMeta,
    isTranslating,
    translationError,
    availableLanguages,
    setLanguage,
    resetLanguageCache,
  } = useLanguage();

  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const searchRef = useRef<HTMLInputElement | null>(null);
  const copy = getPickerCopy(language);

  useEffect(() => {
    if (open) {
      window.setTimeout(() => searchRef.current?.focus(), 40);
    } else {
      setQuery('');
    }
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open]);

  const trimmedQuery = query.trim();
  const normalizedQuery = trimmedQuery.toLowerCase();

  const filteredLanguages = useMemo(() => {
    if (!normalizedQuery) return availableLanguages;
    return availableLanguages.filter(
      (item) =>
        item.name.toLowerCase().includes(normalizedQuery) ||
        item.englishName.toLowerCase().includes(normalizedQuery) ||
        item.code.toLowerCase().includes(normalizedQuery) ||
        item.shortLabel.toLowerCase().includes(normalizedQuery)
    );
  }, [availableLanguages, normalizedQuery]);

  const popularLanguages = useMemo(
    () => availableLanguages.filter((l) => l.popular),
    [availableLanguages]
  );

  const customOption: LanguageOption | null = useMemo(() => {
    if (!trimmedQuery || !isValidCustomLanguageCode(trimmedQuery)) return null;
    const alreadyExists = availableLanguages.some(
      (l) => l.code.toLowerCase() === normalizedQuery
    );
    if (alreadyExists) return null;
    return getLanguageMeta(trimmedQuery);
  }, [trimmedQuery, normalizedQuery, availableLanguages]);

  const handleSelect = (code: string) => {
    setLanguage(code);
    setOpen(false);
  };

  if (variant === 'panel') {
    return (
      <section className="cafe-card p-6 space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="space-y-1">
            <div className="flex items-center gap-2">
              <Globe className="w-4 h-4 text-[#795B45]" />
              <h3 className="text-base font-semibold text-[#342A23]">{copy.title}</h3>
              {isTranslating && (
                <span className="inline-flex items-center gap-1 text-xs text-[#795B45]">
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  <span>{copy.translating}</span>
                </span>
              )}
            </div>
            <p className="text-xs text-[#887A6D] leading-relaxed">{copy.subtitle}</p>
          </div>
          <div className="flex items-center gap-2">
            <span
              data-no-translate
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-[10px] bg-[#FAF6F0] border border-[#E6DED3] text-xs font-medium text-[#342A23]"
            >
              <span className="font-mono text-[#795B45]">{languageMeta.shortLabel}</span>
              <span>{languageMeta.name}</span>
            </span>
            {language !== 'th' && (
              <button
                type="button"
                onClick={resetLanguageCache}
                title={copy.refreshCache}
                className="cafe-press inline-flex items-center gap-1 px-2.5 py-1.5 rounded-[10px] border border-[#E6DED3] bg-[#FFFEFB] hover:bg-[#EEE7DD]/65 text-xs text-[#887A6D] hover:text-[#342A23]"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>{copy.refreshCache}</span>
              </button>
            )}
          </div>
        </div>

        {translationError && (
          <div className="p-2.5 rounded-[10px] bg-[#FBF4E8] border border-[#E6D4B6] text-xs text-[#765629]">
            {copy.error}
          </div>
        )}

        {/* Quick pick popular languages */}
        <div className="space-y-2">
          <p className="text-xs font-medium text-[#887A6D]">{copy.popular}</p>
          <div className="flex flex-wrap gap-2">
            {popularLanguages.map((item) => {
              const active = item.code.toLowerCase() === language.toLowerCase();
              return (
                <button
                  key={item.code}
                  type="button"
                  data-no-translate
                  onClick={() => handleSelect(item.code)}
                  className={`cafe-press inline-flex items-center gap-1.5 px-3 py-1.5 rounded-[10px] border text-xs font-medium ${
                    active
                      ? 'bg-[#795B45] border-[#795B45] text-[#FFFEFB]'
                      : 'bg-[#FFFEFB] border-[#E6DED3] text-[#342A23] hover:bg-[#FAF6F0] hover:border-[#D7CCC0]'
                  }`}
                >
                  <span>{item.name}</span>
                  {active && <Check className="w-3 h-3" />}
                </button>
              );
            })}
          </div>
        </div>

        {/* Search any language + custom BCP-47 */}
        <div className="space-y-2.5 pt-1">
          <div className="relative">
            <Search className="w-4 h-4 text-[#887A6D] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={copy.searchPlaceholder}
              className="w-full pl-9 pr-8 py-2.5 rounded-[10px] border border-[#E6DED3] bg-[#FFFEFB] text-sm text-[#342A23] placeholder:text-[#887A6D]/70 focus:border-[#795B45] outline-none"
            />
            {query && (
              <button
                type="button"
                onClick={() => setQuery('')}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[#887A6D] hover:text-[#342A23]"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          {customOption && (
            <button
              type="button"
              data-no-translate
              onClick={() => handleSelect(customOption.code)}
              className="cafe-press w-full flex items-center justify-between gap-2 px-3.5 py-2.5 rounded-[10px] border border-[#B58B68] bg-[#FBF6EE] text-left text-sm text-[#342A23] hover:bg-[#F3EADF]"
            >
              <span className="inline-flex items-center gap-2">
                <Sparkles className="w-4 h-4 text-[#795B45]" />
                <span>
                  {copy.useCustom}: <strong className="font-semibold">{customOption.name}</strong>{' '}
                  <span className="font-mono text-xs text-[#887A6D]">({customOption.code})</span>
                </span>
              </span>
              <span className="text-xs font-medium text-[#795B45]">{customOption.englishName}</span>
            </button>
          )}

          <div className="max-h-56 overflow-y-auto grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-1.5 pr-1">
            {filteredLanguages.map((item) => {
              const active = item.code.toLowerCase() === language.toLowerCase();
              return (
                <button
                  key={item.code}
                  type="button"
                  data-no-translate
                  onClick={() => handleSelect(item.code)}
                  className={`cafe-press flex items-center justify-between gap-2 px-3 py-2 rounded-[10px] border text-left text-xs ${
                    active
                      ? 'bg-[#FAF6F0] border-[#795B45] text-[#342A23] font-semibold'
                      : 'bg-[#FFFEFB] border-[#EEE7DD] text-[#342A23] hover:bg-[#FAF6F0] hover:border-[#D7CCC0]'
                  }`}
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5">
                      <span className="truncate font-medium">{item.name}</span>
                      {item.dir === 'rtl' && (
                        <span className="text-[9px] font-mono px-1 rounded bg-[#EEE7DD] text-[#887A6D]">
                          {copy.rtlTag}
                        </span>
                      )}
                    </div>
                    <p className="text-[11px] text-[#887A6D] truncate">
                      {item.englishName} · <span className="font-mono">{item.code}</span>
                    </p>
                  </div>
                  {active && <Check className="w-3.5 h-3.5 text-[#795B45] shrink-0" />}
                </button>
              );
            })}
          </div>

          {filteredLanguages.length === 0 && !customOption && (
            <p className="text-xs text-[#887A6D] text-center py-3">{copy.noResults}</p>
          )}
          <p className="text-[11px] text-[#887A6D]">{copy.customHint}</p>
        </div>
      </section>
    );
  }

  return (
    <div className="relative">
      <button
        type="button"
        data-no-translate
        onClick={() => setOpen((v) => !v)}
        aria-label="Language"
        aria-expanded={open}
        className="cafe-press inline-flex items-center gap-1.5 h-9 px-2.5 rounded-[10px] border border-[#E6DED3] bg-[#FFFEFB] hover:bg-[#EEE7DD]/65 text-xs font-medium text-[#342A23] whitespace-nowrap"
      >
        {isTranslating ? (
          <Loader2 className="w-3.5 h-3.5 animate-spin text-[#795B45]" />
        ) : (
          <Globe className="w-3.5 h-3.5 text-[#795B45]" />
        )}
        <span className="font-mono tracking-tight">{languageMeta.shortLabel}</span>
        <ChevronDown className="w-3 h-3 text-[#887A6D]" />
      </button>

      {open && (
        <>
          <div className="fixed inset-0 z-40" onClick={() => setOpen(false)} />
          <div
            data-no-translate
            className={`cafe-modal-enter absolute ${
              align === 'left' ? 'left-0' : 'right-0'
            } top-11 z-50 w-72 sm:w-80 bg-[#FFFEFB] border border-[#E6DED3] rounded-2xl shadow-[0_14px_36px_-10px_rgba(69,51,38,0.2)] overflow-hidden`}
          >
            <div className="p-3 border-b border-[#EEE7DD] space-y-2">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-semibold text-[#342A23] flex items-center gap-1.5">
                  <Globe className="w-3.5 h-3.5 text-[#795B45]" />
                  {copy.title}
                </span>
                {isTranslating && (
                  <span className="text-[11px] text-[#795B45] inline-flex items-center gap-1">
                    <Loader2 className="w-3 h-3 animate-spin" />
                    {copy.translating}
                  </span>
                )}
              </div>
              <div className="relative">
                <Search className="w-3.5 h-3.5 text-[#887A6D] absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  ref={searchRef}
                  type="text"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder={copy.searchPlaceholder}
                  className="w-full pl-8 pr-7 py-1.5 rounded-[9px] border border-[#E6DED3] bg-[#FAF6F0] text-xs text-[#342A23] placeholder:text-[#887A6D]/70 focus:border-[#795B45] focus:bg-[#FFFEFB] outline-none"
                />
                {query && (
                  <button
                    type="button"
                    onClick={() => setQuery('')}
                    className="absolute right-2 top-1/2 -translate-y-1/2 text-[#887A6D] hover:text-[#342A23]"
                  >
                    <X className="w-3 h-3" />
                  </button>
                )}
              </div>
            </div>

            {customOption && (
              <div className="p-2 border-b border-[#EEE7DD]">
                <button
                  type="button"
                  onClick={() => handleSelect(customOption.code)}
                  className="cafe-press w-full flex items-center justify-between gap-2 px-2.5 py-2 rounded-[9px] bg-[#FBF6EE] border border-[#B58B68] text-left text-xs text-[#342A23] hover:bg-[#F3EADF]"
                >
                  <span className="inline-flex items-center gap-1.5 truncate">
                    <Sparkles className="w-3.5 h-3.5 text-[#795B45] shrink-0" />
                    <span className="truncate">
                      {copy.useCustom}: <strong>{customOption.name}</strong> ({customOption.code})
                    </span>
                  </span>
                </button>
              </div>
            )}

            <div className="max-h-72 overflow-y-auto p-1.5 space-y-0.5">
              {filteredLanguages.map((item) => {
                const active = item.code.toLowerCase() === language.toLowerCase();
                return (
                  <button
                    key={item.code}
                    type="button"
                    onClick={() => handleSelect(item.code)}
                    className={`w-full flex items-center justify-between gap-2 px-2.5 py-2 rounded-[9px] text-left text-xs transition-colors ${
                      active
                        ? 'bg-[#FAF6F0] text-[#342A23] font-semibold'
                        : 'text-[#342A23] hover:bg-[#F5F1EA]'
                    }`}
                  >
                    <div className="min-w-0 flex items-center gap-2">
                      <span className="font-mono text-[10px] w-8 text-[#887A6D] uppercase shrink-0">
                        {item.shortLabel}
                      </span>
                      <div className="min-w-0">
                        <span className="block truncate">{item.name}</span>
                        <span className="block text-[10px] text-[#887A6D] truncate">
                          {item.englishName}
                          {item.dir === 'rtl' ? ' · RTL' : ''}
                        </span>
                      </div>
                    </div>
                    {active && <Check className="w-3.5 h-3.5 text-[#795B45] shrink-0" />}
                  </button>
                );
              })}

              {filteredLanguages.length === 0 && !customOption && (
                <p className="text-[11px] text-[#887A6D] text-center px-3 py-4">{copy.noResults}</p>
              )}
            </div>

            {translationError && (
              <div className="px-3 py-2 border-t border-[#E6D4B6] bg-[#FBF4E8] text-[10px] text-[#765629]">
                {copy.error}
              </div>
            )}

            <div className="px-3 py-2 border-t border-[#EEE7DD] bg-[#FAF6F0] flex items-center justify-between gap-2 text-[10px] text-[#887A6D]">
              <span className="truncate">{copy.customHint}</span>
              {language !== 'th' && (
                <button
                  type="button"
                  onClick={resetLanguageCache}
                  className="inline-flex items-center gap-1 text-[#795B45] hover:underline shrink-0"
                >
                  <RotateCcw className="w-3 h-3" />
                  {copy.refreshCache}
                </button>
              )}
            </div>
          </div>
        </>
      )}
    </div>
  );
};
