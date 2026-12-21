// Local persistence layer for personal use (zero backend required)
// Keeps Saved Vocab, Custom Collections, History, SRS stats, Settings, and Lookup Cache cleanly separated.

const KEYS = {
  SAVED: 'hypersense_saved_v1',
  HISTORY: 'hypersense_history_v1',
  COLLECTIONS: 'hypersense_collections_v1',
  SETTINGS: 'hypersense_settings_v1',
  CACHE: 'hypersense_cache_v1',
  STREAK: 'hypersense_streak_v1'
};

export const DEFAULT_COLLECTIONS = [
  { id: 'favorites', name: 'Favorites', color: '#ec4899', icon: 'heart', builtin: true },
  { id: 'reading', name: 'Reading', color: '#8b5cf6', icon: 'book', builtin: true },
  { id: 'exam', name: 'Exam Prep', color: '#f59e0b', icon: 'graduation', builtin: true },
  { id: 'daily', name: 'Daily Use', color: '#10b981', icon: 'sparkles', builtin: true },
  { id: 'phrases', name: 'Phrases & Idioms', color: '#3b82f6', icon: 'quote', builtin: true }
];

export const DEFAULT_SETTINGS = {
  theme: 'system', // 'light' | 'dark' | 'system'
  accent: 'en-US', // 'en-US' | 'en-GB'
  speechRate: 0.95,
  autoPronounce: false,
  showHinglish: true,
  showHindiExamples: true,
  defaultOcrEngine: 'local', // 'local' | 'ai'
  // AI Power Mode (optional user-provided API key)
  aiEnabled: false,
  aiProvider: 'gemini', // 'gemini' | 'openai-compat'
  aiApiKey: '',
  aiModel: 'gemini-2.5-flash',
  aiBaseUrl: 'https://api.openai.com/v1',
  aiAutoEnhance: true
};

function readJSON(key, fallback) {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw);
  } catch {
    return fallback;
  }
}

function writeJSON(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
    return true;
  } catch {
    return false;
  }
}

// --- Settings ---
export function getSettings() {
  return { ...DEFAULT_SETTINGS, ...readJSON(KEYS.SETTINGS, {}) };
}

export function saveSettings(partial) {
  const next = { ...getSettings(), ...partial };
  writeJSON(KEYS.SETTINGS, next);
  return next;
}

// --- Collections ---
export function getCollections() {
  const stored = readJSON(KEYS.COLLECTIONS, null);
  if (!Array.isArray(stored) || stored.length === 0) {
    writeJSON(KEYS.COLLECTIONS, DEFAULT_COLLECTIONS);
    return DEFAULT_COLLECTIONS;
  }
  return stored;
}

export function addCollection(name, color = '#8b5cf6') {
  const list = getCollections();
  const id = 'col_' + Date.now().toString(36) + '_' + Math.random().toString(36).slice(2, 6);
  const next = [...list, { id, name: name.trim(), color, icon: 'folder', builtin: false }];
  writeJSON(KEYS.COLLECTIONS, next);
  return next;
}

export function deleteCollection(id) {
  const list = getCollections().filter((c) => c.id !== id || c.builtin);
  writeJSON(KEYS.COLLECTIONS, list);
  // Remove collection id from saved items (keep the items themselves)
  const saved = getSavedWords().map((item) => ({
    ...item,
    collections: (item.collections || []).filter((cid) => cid !== id)
  }));
  writeJSON(KEYS.SAVED, saved);
  return list;
}

// --- Saved Vocabulary (separate from History) ---
export function getSavedWords() {
  return readJSON(KEYS.SAVED, []);
}

export function isWordSaved(key) {
  const normalized = (key || '').trim().toLowerCase();
  return getSavedWords().some((w) => w.id === normalized);
}

export function getSavedWord(key) {
  const normalized = (key || '').trim().toLowerCase();
  return getSavedWords().find((w) => w.id === normalized) || null;
}

export function saveWord(entry, collectionIds = ['favorites'], personalNote = '') {
  const id = (entry.word || '').trim().toLowerCase();
  if (!id) return getSavedWords();

  const saved = getSavedWords();
  const existingIdx = saved.findIndex((w) => w.id === id);
  const now = Date.now();

  if (existingIdx >= 0) {
    const existing = saved[existingIdx];
    const updated = {
      ...existing,
      entry: { ...existing.entry, ...entry },
      collections: collectionIds !== null ? Array.from(new Set(collectionIds)) : existing.collections,
      note: personalNote !== null ? personalNote : existing.note,
      updatedAt: now
    };
    saved[existingIdx] = updated;
  } else {
    const isPhrase = entry.isPhrase || (entry.word || '').trim().split(/\s+/).length > 1;
    const cols = new Set(collectionIds && collectionIds.length > 0 ? collectionIds : ['favorites']);
    if (isPhrase) cols.add('phrases');

    saved.unshift({
      id,
      word: entry.word,
      language: entry.language || 'en',
      isPhrase,
      entry,
      collections: Array.from(cols),
      note: personalNote || '',
      savedAt: now,
      updatedAt: now,
      // Spaced Repetition (SM-2 lite)
      srs: {
        level: 0, // 0: New, 1: Learning, 2: Familiar, 3+: Mastered
        intervalDays: 0,
        ease: 2.5,
        reps: 0,
        lapses: 0,
        nextReviewAt: now
      }
    });
  }

  writeJSON(KEYS.SAVED, saved);
  return saved;
}

export function updateSavedWordNote(id, note) {
  const normalized = (id || '').trim().toLowerCase();
  const saved = getSavedWords().map((w) =>
    w.id === normalized ? { ...w, note, updatedAt: Date.now() } : w
  );
  writeJSON(KEYS.SAVED, saved);
  return saved;
}

export function updateSavedWordCollections(id, collectionIds) {
  const normalized = (id || '').trim().toLowerCase();
  const saved = getSavedWords().map((w) =>
    w.id === normalized ? { ...w, collections: Array.from(new Set(collectionIds)), updatedAt: Date.now() } : w
  );
  writeJSON(KEYS.SAVED, saved);
  return saved;
}

export function removeSavedWord(id) {
  const normalized = (id || '').trim().toLowerCase();
  const saved = getSavedWords().filter((w) => w.id !== normalized);
  writeJSON(KEYS.SAVED, saved);
  return saved;
}

export function reviewSavedWord(id, quality) {
  // quality: 'again' (0) | 'hard' (1) | 'good' (2) | 'easy' (3)
  const normalized = (id || '').trim().toLowerCase();
  const now = Date.now();
  const DAY = 86400000;

  const saved = getSavedWords().map((item) => {
    if (item.id !== normalized) return item;
    const prev = item.srs || { level: 0, intervalDays: 0, ease: 2.5, reps: 0, lapses: 0, nextReviewAt: now };
    let { level, intervalDays, ease, reps, lapses } = prev;
    let nextReviewAt = now;

    if (quality === 'again') {
      level = 1;
      intervalDays = 0;
      lapses += 1;
      ease = Math.max(1.3, ease - 0.2);
      nextReviewAt = now + 5 * 60 * 1000; // 5 minutes
    } else if (quality === 'hard') {
      level = Math.max(1, level);
      intervalDays = intervalDays === 0 ? 1 : Math.max(1, Math.round(intervalDays * 1.2));
      ease = Math.max(1.3, ease - 0.15);
      reps += 1;
      nextReviewAt = now + intervalDays * DAY;
    } else if (quality === 'good') {
      reps += 1;
      if (intervalDays === 0) intervalDays = 1;
      else if (intervalDays === 1) intervalDays = 3;
      else intervalDays = Math.round(intervalDays * ease);
      level = intervalDays >= 14 ? 3 : intervalDays >= 3 ? 2 : 1;
      nextReviewAt = now + intervalDays * DAY;
    } else if (quality === 'easy') {
      reps += 1;
      ease = Math.min(3.2, ease + 0.15);
      if (intervalDays === 0) intervalDays = 4;
      else intervalDays = Math.round(intervalDays * ease * 1.3);
      level = intervalDays >= 10 ? 3 : 2;
      nextReviewAt = now + intervalDays * DAY;
    }

    return {
      ...item,
      updatedAt: now,
      srs: { level, intervalDays, ease: Number(ease.toFixed(2)), reps, lapses, nextReviewAt, lastReviewedAt: now }
    };
  });

  writeJSON(KEYS.SAVED, saved);
  bumpStreak();
  return saved;
}

// --- Search History (separate from Saved) ---
export function getHistory() {
  return readJSON(KEYS.HISTORY, []);
}

export function addToHistory(entry, source = 'search', contextSentence = '') {
  const word = (entry.word || '').trim();
  if (!word) return getHistory();
  const id = word.toLowerCase();

  const history = getHistory().filter((h) => h.id !== id);
  const record = {
    id,
    word,
    hindiMeaning: entry.hindiMeaning || '',
    shortMeaning: entry.shortMeaning || entry.quickTake?.slice(0, 120) || '',
    language: entry.language || 'en',
    isPhrase: entry.isPhrase || word.split(/\s+/).length > 1,
    source, // 'search' | 'camera' | 'tap' | 'voice' | 'wotd' | 'context'
    contextSentence: contextSentence || entry.contextSentence || '',
    aiEnhanced: Boolean(entry.aiEnhanced),
    timestamp: Date.now()
  };

  history.unshift(record);
  const trimmed = history.slice(0, 500);
  writeJSON(KEYS.HISTORY, trimmed);
  bumpStreak();
  return trimmed;
}

export function removeHistoryItem(id) {
  const normalized = (id || '').trim().toLowerCase();
  const next = getHistory().filter((h) => h.id !== normalized);
  writeJSON(KEYS.HISTORY, next);
  return next;
}

export function clearHistory() {
  writeJSON(KEYS.HISTORY, []);
  return [];
}

// --- Streak tracker ---
function todayKey() {
  return new Date().toISOString().slice(0, 10);
}

export function getStreak() {
  return readJSON(KEYS.STREAK, { count: 0, lastDate: null, totalLookups: 0 });
}

export function bumpStreak() {
  const today = todayKey();
  const s = getStreak();
  const totalLookups = (s.totalLookups || 0) + 1;
  if (s.lastDate === today) {
    const next = { ...s, totalLookups };
    writeJSON(KEYS.STREAK, next);
    return next;
  }
  const yesterday = new Date(Date.now() - 86400000).toISOString().slice(0, 10);
  const count = s.lastDate === yesterday ? (s.count || 0) + 1 : 1;
  const next = { count, lastDate: today, totalLookups };
  writeJSON(KEYS.STREAK, next);
  return next;
}

// --- Lookup cache ---
export function getCachedLookup(cacheKey) {
  const cache = readJSON(KEYS.CACHE, {});
  const item = cache[cacheKey];
  if (!item) return null;
  // 14-day TTL
  if (Date.now() - item.ts > 14 * 86400000) return null;
  return item.data;
}

export function setCachedLookup(cacheKey, data) {
  const cache = readJSON(KEYS.CACHE, {});
  const keys = Object.keys(cache);
  if (keys.length > 220) {
    // Evict oldest 40 entries
    keys
      .sort((a, b) => (cache[a].ts || 0) - (cache[b].ts || 0))
      .slice(0, 40)
      .forEach((k) => delete cache[k]);
  }
  cache[cacheKey] = { ts: Date.now(), data };
  writeJSON(KEYS.CACHE, cache);
}

export function clearLookupCache() {
  writeJSON(KEYS.CACHE, {});
}

// --- Export / Import JSON backup (excludes API key for safety) ---
export function exportBackupData() {
  const settings = { ...getSettings() };
  delete settings.aiApiKey; // never dump secret key into exported file
  return JSON.stringify(
    {
      app: 'HyperSense EN-HI',
      version: 1,
      exportedAt: new Date().toISOString(),
      saved: getSavedWords(),
      collections: getCollections(),
      history: getHistory(),
      streak: getStreak(),
      settings
    },
    null,
    2
  );
}

export function importBackupData(jsonString) {
  const parsed = JSON.parse(jsonString);
  if (!parsed || typeof parsed !== 'object') {
    throw new Error('Invalid backup file format.');
  }
  if (Array.isArray(parsed.collections)) {
    writeJSON(KEYS.COLLECTIONS, parsed.collections);
  }
  if (Array.isArray(parsed.saved)) {
    writeJSON(KEYS.SAVED, parsed.saved);
  }
  if (Array.isArray(parsed.history)) {
    writeJSON(KEYS.HISTORY, parsed.history);
  }
  if (parsed.streak && typeof parsed.streak === 'object') {
    writeJSON(KEYS.STREAK, parsed.streak);
  }
  if (parsed.settings && typeof parsed.settings === 'object') {
    const current = getSettings();
    writeJSON(KEYS.SETTINGS, {
      ...current,
      ...parsed.settings,
      aiApiKey: current.aiApiKey // preserve existing key on this device
    });
  }
  return {
    savedCount: Array.isArray(parsed.saved) ? parsed.saved.length : 0,
    historyCount: Array.isArray(parsed.history) ? parsed.history.length : 0
  };
}

export function resetAllData() {
  Object.values(KEYS).forEach((k) => {
    try {
      localStorage.removeItem(k);
    } catch {
      // ignore
    }
  });
}
