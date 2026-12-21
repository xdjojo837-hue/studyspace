import { getBuiltInDictionary } from './translations';

const THAI_REGEX = /[\u0E00-\u0E7F]/;
const CACHE_PREFIX = 'studyspace_i18n_v1_';
const TRANSLATABLE_ATTRS = ['placeholder', 'title', 'aria-label'] as const;
const SKIP_TAGS = new Set(['SCRIPT', 'STYLE', 'NOSCRIPT', 'CODE', 'PRE', 'TEXTAREA', 'SVG', 'PATH']);
const BATCH_DELIMITER = '\n[[[__SS__]]]\n';
const MAX_BATCH_CHARS = 1800;

interface TranslationState {
  currentLang: string;
  cache: Map<string, string>;
  pendingStrings: Set<string>;
  inFlight: Set<string>;
  flushTimer: number | null;
  observer: MutationObserver | null;
  applying: boolean;
  onStatusChange?: (status: { translating: boolean; error: boolean }) => void;
  hadError: boolean;
  originalTitle: string;
}

const originalTextMap = new WeakMap<Text, string>();
const lastAppliedTextMap = new WeakMap<Text, string>();
const originalAttrMap = new WeakMap<Element, Partial<Record<(typeof TRANSLATABLE_ATTRS)[number], string>>>();
const lastAppliedAttrMap = new WeakMap<Element, Partial<Record<(typeof TRANSLATABLE_ATTRS)[number], string>>>();

const state: TranslationState = {
  currentLang: 'th',
  cache: new Map(),
  pendingStrings: new Set(),
  inFlight: new Set(),
  flushTimer: null,
  observer: null,
  applying: false,
  hadError: false,
  originalTitle: typeof document !== 'undefined' ? document.title : 'StudySpace',
};

function loadCache(lang: string): Map<string, string> {
  const map = new Map<string, string>();
  // Pre-seed with instant built-in dictionary first
  const builtIn = getBuiltInDictionary(lang);
  for (const [k, v] of Object.entries(builtIn)) {
    map.set(k, v);
  }
  try {
    const raw = localStorage.getItem(CACHE_PREFIX + lang.toLowerCase());
    if (raw) {
      const parsed = JSON.parse(raw) as Record<string, string>;
      for (const [k, v] of Object.entries(parsed)) {
        if (typeof v === 'string' && v.length > 0 && !map.has(k)) {
          map.set(k, v);
        }
      }
    }
  } catch {
    // Ignore storage read errors
  }
  return map;
}

function persistCache(lang: string, cache: Map<string, string>) {
  if (lang === 'th') return;
  try {
    const builtIn = getBuiltInDictionary(lang);
    const toSave: Record<string, string> = {};
    let count = 0;
    for (const [k, v] of cache.entries()) {
      if (builtIn[k] === v) continue;
      toSave[k] = v;
      count++;
      if (count >= 1200) break;
    }
    localStorage.setItem(CACHE_PREFIX + lang.toLowerCase(), JSON.stringify(toSave));
  } catch {
    // Ignore quota errors
  }
}

function shouldSkipElement(el: Element | null): boolean {
  if (!el) return true;
  if (SKIP_TAGS.has(el.tagName)) return true;
  if (el.closest('[data-no-translate], [contenteditable="true"], script, style, code, pre, textarea')) {
    return true;
  }
  return false;
}

function splitWhitespace(text: string): { leading: string; core: string; trailing: string } {
  const match = text.match(/^(\s*)([\s\S]*?)(\s*)$/);
  if (!match) return { leading: '', core: text, trailing: '' };
  return { leading: match[1], core: match[2], trailing: match[3] };
}

function emitStatus() {
  state.onStatusChange?.({
    translating: state.inFlight.size > 0 || state.pendingStrings.size > 0,
    error: state.hadError,
  });
}

async function fetchGoogleTranslation(text: string, targetLang: string): Promise<string | null> {
  const url =
    `https://translate.googleapis.com/translate_a/single?client=gtx&sl=th&tl=${encodeURIComponent(
      targetLang
    )}&dt=t&q=${encodeURIComponent(text)}`;
  const res = await fetch(url, { method: 'GET' });
  if (!res.ok) return null;
  const data = (await res.json()) as unknown;
  if (!Array.isArray(data) || !Array.isArray(data[0])) return null;
  return (data[0] as unknown[])
    .map((part) => (Array.isArray(part) && typeof part[0] === 'string' ? part[0] : ''))
    .join('');
}

async function translateBatch(items: string[], targetLang: string): Promise<void> {
  if (items.length === 0 || state.currentLang !== targetLang) return;

  try {
    const joined = items.join(BATCH_DELIMITER);
    const translated = await fetchGoogleTranslation(joined, targetLang);
    if (translated && items.length === 1) {
      state.cache.set(items[0], translated.trim());
    } else if (translated) {
      // Split using a resilient regex in case the translator alters spacing/brackets slightly
      const parts = translated.split(/\s*\[\[\[?\s*__?SS__?\s*\]?\]\]\s*/i);
      if (parts.length === items.length) {
        items.forEach((orig, idx) => {
          const val = parts[idx]?.trim();
          if (val) state.cache.set(orig, val);
        });
      } else {
        // Fallback: translate individually (bounded to avoid spamming)
        await Promise.all(
          items.map(async (orig) => {
            try {
              const single = await fetchGoogleTranslation(orig, targetLang);
              if (single && single.trim()) {
                state.cache.set(orig, single.trim());
              }
            } catch {
              // Ignore individual failure
            }
          })
        );
      }
    } else {
      state.hadError = true;
    }
  } catch {
    state.hadError = true;
  } finally {
    items.forEach((s) => state.inFlight.delete(s));
  }
}

function scheduleFlush() {
  if (state.flushTimer !== null || state.currentLang === 'th') return;
  state.flushTimer = window.setTimeout(() => {
    state.flushTimer = null;
    void flushPending();
  }, 60);
}

async function flushPending(): Promise<void> {
  const targetLang = state.currentLang;
  if (targetLang === 'th' || state.pendingStrings.size === 0) {
    emitStatus();
    return;
  }

  const allPending = Array.from(state.pendingStrings).filter(
    (s) => !state.cache.has(s) && !state.inFlight.has(s)
  );
  state.pendingStrings.clear();
  if (allPending.length === 0) {
    emitStatus();
    return;
  }

  // Group into batches <= MAX_BATCH_CHARS
  const batches: string[][] = [];
  let current: string[] = [];
  let currentLen = 0;

  for (const s of allPending) {
    state.inFlight.add(s);
    const addedLen = s.length + BATCH_DELIMITER.length;
    if (current.length > 0 && currentLen + addedLen > MAX_BATCH_CHARS) {
      batches.push(current);
      current = [s];
      currentLen = s.length;
    } else {
      current.push(s);
      currentLen += addedLen;
    }
  }
  if (current.length > 0) batches.push(current);

  emitStatus();

  // Execute up to 3 batches concurrently for fast full-page switching
  const concurrency = 3;
  for (let i = 0; i < batches.length; i += concurrency) {
    if (state.currentLang !== targetLang) break;
    await Promise.all(batches.slice(i, i + concurrency).map((b) => translateBatch(b, targetLang)));
  }

  if (state.currentLang === targetLang) {
    persistCache(targetLang, state.cache);
    applyToSubtree(document.body);
    if (THAI_REGEX.test(state.originalTitle)) {
      const tTitle = state.cache.get(state.originalTitle.trim());
      if (tTitle) document.title = tTitle;
    }
  }
  emitStatus();
}

function handleTextNode(node: Text) {
  const parent = node.parentElement;
  if (shouldSkipElement(parent)) return;

  const currentValue = node.nodeValue ?? '';
  let source = originalTextMap.get(node);
  const lastApplied = lastAppliedTextMap.get(node);

  if (source === undefined) {
    if (!THAI_REGEX.test(currentValue)) return;
    source = currentValue;
    originalTextMap.set(node, source);
  } else if (state.currentLang === 'th') {
    if (lastApplied !== undefined && currentValue === lastApplied && currentValue !== source) {
      node.nodeValue = source;
    } else if (currentValue !== lastApplied && currentValue !== source) {
      // React already updated this node to new text
      originalTextMap.set(node, currentValue);
    }
    lastAppliedTextMap.delete(node);
    return;
  } else if (currentValue !== source && currentValue !== lastApplied) {
    // React updated this text node to new content (Thai or non-Thai like a count/name)
    if (THAI_REGEX.test(currentValue)) {
      source = currentValue;
      originalTextMap.set(node, source);
      lastAppliedTextMap.delete(node);
    } else {
      originalTextMap.delete(node);
      lastAppliedTextMap.delete(node);
      return;
    }
  }

  if (state.currentLang === 'th') return;

  const { leading, core, trailing } = splitWhitespace(source);
  if (!core || !THAI_REGEX.test(core)) return;

  const cached = state.cache.get(core);
  if (cached) {
    const nextValue = `${leading}${cached}${trailing}`;
    if (node.nodeValue !== nextValue) {
      node.nodeValue = nextValue;
    }
    lastAppliedTextMap.set(node, nextValue);
  } else if (!state.inFlight.has(core)) {
    state.pendingStrings.add(core);
  }
}

function handleElementAttrs(el: Element) {
  if (el.closest('[data-no-translate]')) return;
  let stored = originalAttrMap.get(el);
  let lastStored = lastAppliedAttrMap.get(el);

  for (const attr of TRANSLATABLE_ATTRS) {
    const current = el.getAttribute(attr);
    if (current === null) continue;

    let source = stored?.[attr];
    const lastApplied = lastStored?.[attr];

    if (source === undefined) {
      if (!THAI_REGEX.test(current)) continue;
      if (!stored) {
        stored = {};
        originalAttrMap.set(el, stored);
      }
      source = current;
      stored[attr] = source;
    } else if (state.currentLang === 'th') {
      if (lastApplied !== undefined && current === lastApplied && current !== source) {
        el.setAttribute(attr, source);
      }
      if (lastStored) delete lastStored[attr];
      continue;
    } else if (current !== source && current !== lastApplied) {
      if (THAI_REGEX.test(current)) {
        source = current;
        if (!stored) {
          stored = {};
          originalAttrMap.set(el, stored);
        }
        stored[attr] = source;
        if (lastStored) delete lastStored[attr];
      } else {
        if (stored) delete stored[attr];
        if (lastStored) delete lastStored[attr];
        continue;
      }
    }

    if (state.currentLang === 'th') continue;

    const trimmed = source.trim();
    if (!trimmed || !THAI_REGEX.test(trimmed)) continue;

    const cached = state.cache.get(trimmed);
    if (cached) {
      if (current !== cached) el.setAttribute(attr, cached);
      if (!lastStored) {
        lastStored = {};
        lastAppliedAttrMap.set(el, lastStored);
      }
      lastStored[attr] = cached;
    } else if (!state.inFlight.has(trimmed)) {
      state.pendingStrings.add(trimmed);
    }
  }
}

function applyToSubtree(root: Node | null) {
  if (!root || state.applying) return;
  state.applying = true;
  try {
    if (root.nodeType === Node.TEXT_NODE) {
      handleTextNode(root as Text);
      return;
    }
    if (root.nodeType !== Node.ELEMENT_NODE && root.nodeType !== Node.DOCUMENT_NODE) {
      return;
    }

    if (root.nodeType === Node.ELEMENT_NODE) {
      handleElementAttrs(root as Element);
    }

    const walker = document.createTreeWalker(
      root,
      NodeFilter.SHOW_TEXT | NodeFilter.SHOW_ELEMENT
    );
    let node: Node | null;
    while ((node = walker.nextNode())) {
      if (node.nodeType === Node.TEXT_NODE) {
        handleTextNode(node as Text);
      } else if (node.nodeType === Node.ELEMENT_NODE) {
        handleElementAttrs(node as Element);
      }
    }
  } finally {
    state.applying = false;
  }

  if (state.pendingStrings.size > 0) {
    scheduleFlush();
  }
}

function startObserver() {
  if (state.observer || typeof MutationObserver === 'undefined' || !document.body) return;
  state.observer = new MutationObserver((mutations) => {
    if (state.applying || state.currentLang === 'th') return;
    for (const m of mutations) {
      if (m.type === 'childList') {
        m.addedNodes.forEach((n) => applyToSubtree(n));
      } else if (m.type === 'characterData') {
        applyToSubtree(m.target);
      } else if (m.type === 'attributes' && m.target.nodeType === Node.ELEMENT_NODE) {
        handleElementAttrs(m.target as Element);
      }
    }
    if (state.pendingStrings.size > 0) {
      scheduleFlush();
    }
  });

  state.observer.observe(document.body, {
    childList: true,
    subtree: true,
    characterData: true,
    attributes: true,
    attributeFilter: [...TRANSLATABLE_ATTRS],
  });
}

function stopObserver() {
  if (state.observer) {
    state.observer.disconnect();
    state.observer = null;
  }
}

export function setTranslationStatusListener(
  listener?: (status: { translating: boolean; error: boolean }) => void
) {
  state.onStatusChange = listener;
}

export function applyLanguageToDocument(langCode: string) {
  if (typeof document === 'undefined') return;
  const normalized = langCode.trim() || 'th';
  state.currentLang = normalized;
  state.hadError = false;
  state.pendingStrings.clear();

  if (state.flushTimer !== null) {
    window.clearTimeout(state.flushTimer);
    state.flushTimer = null;
  }

  if (normalized === 'th') {
    stopObserver();
    applyToSubtree(document.body);
    document.title = state.originalTitle;
    emitStatus();
    return;
  }

  state.cache = loadCache(normalized);

  // Immediately translate the document title if cached or queue it
  const trimmedTitle = state.originalTitle.trim();
  if (THAI_REGEX.test(trimmedTitle)) {
    const cachedTitle = state.cache.get(trimmedTitle);
    if (cachedTitle) {
      document.title = cachedTitle;
    } else {
      state.pendingStrings.add(trimmedTitle);
    }
  }

  applyToSubtree(document.body);
  startObserver();
  emitStatus();
}

export function clearLanguageCache(langCode?: string) {
  try {
    if (langCode) {
      localStorage.removeItem(CACHE_PREFIX + langCode.toLowerCase());
    } else {
      Object.keys(localStorage)
        .filter((k) => k.startsWith(CACHE_PREFIX))
        .forEach((k) => localStorage.removeItem(k));
    }
  } catch {
    // Ignore storage errors
  }
}
