// Hybrid EN↔HI Dictionary Engine
// Mode 1 (Default Free): Offline rich dict + Free Dictionary API + MyMemory EN↔HI + Datamuse syn/ant
// Mode 2 (AI Power Mode with user's API key): Gemini or OpenAI-compatible rich Vocabulary.com-style analysis

import { OFFLINE_MAP, OFFLINE_ENTRIES } from '../data/offlineDictionary.js';
import { getCachedLookup, setCachedLookup } from './storage.js';

export function isDevanagari(text) {
  return /[\u0900-\u097F]/.test(text || '');
}

export function cleanQuery(raw) {
  return (raw || '').trim().replace(/\s+/g, ' ');
}

export function splitSyllables(word) {
  if (!word || word.includes(' ') || isDevanagari(word) || word.length <= 3) return word;
  // Lightweight readable syllable heuristic for display when API doesn't return one
  const chunks = word
    .toLowerCase()
    .match(/[^aeiouy]*[aeiouy]+(?:[^aeiouy](?![aeiouy]))?/g);
  if (!chunks || chunks.length <= 1) return word;
  return chunks.join('·');
}

function makeVocabStyleFallback(word, hindiMeaning, primaryDef, pos, hasAiKey = false) {
  const clean = word.trim();
  if (primaryDef) {
    return `In plain words, "${clean}" (${pos || 'word'}) means: ${primaryDef.replace(/\.$/, '')}.${
      hindiMeaning ? ` Hindi mein seedha matlab hai — ${hindiMeaning}.` : ''
    }`;
  }
  if (hindiMeaning) {
    return hasAiKey
      ? `"${clean}" ka Hindi matlab hai "${hindiMeaning}". Tap "AI Deep Dive" for a rich Vocabulary.com-style breakdown, nuances, and memory tricks.`
      : `"${clean}" ka seedha Hindi matlab hai "${hindiMeaning}". Turn on AI Power Mode with an API key in Settings for deep Vocabulary.com-style stories, nuances, and memory tricks.`;
  }
  return `Looking up "${clean}". Try checking spelling or enabling AI Power Mode in Settings for phrase and slang explanations.`;
}

async function fetchJsonWithTimeout(url, options = {}, timeoutMs = 8500) {
  const controller = new AbortController();
  const id = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, { ...options, signal: controller.signal });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return await res.json();
  } finally {
    clearTimeout(id);
  }
}

async function translateMyMemory(text, langPair) {
  try {
    const url = `https://api.mymemory.translated.net/get?q=${encodeURIComponent(text)}&langpair=${encodeURIComponent(langPair)}`;
    const data = await fetchJsonWithTimeout(url, {}, 7000);
    const primary = data?.responseData?.translatedText || '';
    const matches = (data?.matches || [])
      .map((m) => (m.translation || '').trim())
      .filter((t) => t && t.toLowerCase() !== text.toLowerCase());

    const unique = [];
    for (const candidate of [primary, ...matches]) {
      const cleaned = candidate.trim();
      if (!cleaned) continue;
      if (cleaned.toUpperCase().includes('MYMEMORY WARNING')) continue;
      if (!unique.some((u) => u.toLowerCase() === cleaned.toLowerCase())) {
        unique.push(cleaned);
      }
      if (unique.length >= 3) break;
    }
    return unique.join(', ');
  } catch {
    return '';
  }
}

async function fetchFreeDict(word) {
  try {
    const url = `https://api.dictionaryapi.dev/api/v2/entries/en/${encodeURIComponent(word.toLowerCase())}`;
    const data = await fetchJsonWithTimeout(url, {}, 7500);
    if (!Array.isArray(data) || !data[0]) return null;
    return data[0];
  } catch {
    return null;
  }
}

async function fetchDatamuseWords(word, rel) {
  try {
    const url = `https://api.datamuse.com/words?${rel}=${encodeURIComponent(word)}&max=8`;
    const data = await fetchJsonWithTimeout(url, {}, 5000);
    return Array.isArray(data) ? data.map((item) => item.word).filter(Boolean) : [];
  } catch {
    return [];
  }
}

// Autocomplete suggestions (instant offline + optional Datamuse)
export async function getSuggestions(query) {
  const q = cleanQuery(query).toLowerCase();
  if (!q) return [];

  const localMatches = OFFLINE_ENTRIES.filter(
    (e) =>
      e.word.toLowerCase().includes(q) ||
      (e.hindiMeaning || '').toLowerCase().includes(q) ||
      (e.transliteration || '').toLowerCase().includes(q)
  )
    .slice(0, 5)
    .map((e) => ({
      word: e.word,
      hint: e.hindiMeaning,
      language: e.language,
      local: true
    }));

  if (isDevanagari(q) || q.includes(' ') || q.length < 2) {
    return localMatches;
  }

  try {
    const data = await fetchJsonWithTimeout(
      `https://api.datamuse.com/sug?s=${encodeURIComponent(q)}&max=6`,
      {},
      2600
    );
    const seen = new Set(localMatches.map((m) => m.word.toLowerCase()));
    const remote = (data || [])
      .map((item) => item.word)
      .filter((w) => w && !seen.has(w.toLowerCase()))
      .slice(0, 5)
      .map((word) => ({ word, hint: '', language: 'en', local: false }));
    return [...localMatches, ...remote].slice(0, 7);
  } catch {
    return localMatches;
  }
}

// AI enrichment via Gemini or OpenAI-compatible API
async function fetchAiEnrichment(query, contextSentence, settings) {
  const apiKey = (settings?.aiApiKey || '').trim();
  if (!apiKey) return null;

  const isHi = isDevanagari(query);
  const systemInstruction = `You are HyperSense, a world-class English ↔ Hindi Visual Dictionary & Vocabulary coach.
Write explanations in the lively, crystal-clear, memorable style of Vocabulary.com — NEVER dry or robotic.
Focus strictly on English, Hindi (Devanagari), and Hinglish. No other languages.
Always return STRICT valid JSON ONLY with no markdown code fences.`;

  const userPrompt = `Analyze this ${isHi ? 'Hindi' : 'English'} word, phrase, or sentence: "${query}"
${contextSentence ? `Context sentence where the user found it: "${contextSentence}"` : ''}

Return a single JSON object with EXACTLY these keys:
{
  "word": "${query}",
  "syllables": "dot-separated syllables e.g. e·phem·er·al",
  "phonetic": "IPA phonetic e.g. /ɪˈfɛm.ər.əl/",
  "language": "${isHi ? 'hi' : 'en'}",
  "isPhrase": ${query.split(/\s+/).length > 1},
  "hindiMeaning": "concise Devanagari meaning (or English meaning if input is Hindi)",
  "transliteration": "Romanized pronunciation guide",
  "register": "e.g. Formal · Literary / Everyday · Casual / Exam / Idiom",
  "quickTake": "2-3 vivid, punchy Vocabulary.com-style sentences explaining what it really means and feels like.",
  "hinglishTip": "Relatable Hinglish explanation (2 sentences max) so an Indian learner gets it immediately.",
  "inContext": "${contextSentence ? 'Exact meaning of this word INSIDE the provided context sentence (in simple English + Hindi).' : ''}",
  "meanings": [
    {
      "partOfSpeech": "noun / verb / adjective / idiom / phrase",
      "definitions": [
        {
          "definition": "clear definition",
          "hindi": "Devanagari translation of this definition",
          "example": "natural modern example sentence",
          "hindiExample": "Hindi translation of that example"
        }
      ]
    }
  ],
  "synonyms": ["up to 6 strong synonyms"],
  "antonyms": ["up to 5 strong antonyms"],
  "collocations": ["up to 4 natural word pairings"],
  "wordFamily": ["related forms e.g. word (n), wordly (adj)"],
  "etymology": "concise interesting origin story",
  "mnemonic": "short clever memory trick",
  "usageNote": "nuance, common mistake, or formal vs casual tip"
}`;

  let rawText = '';

  if (settings.aiProvider === 'gemini') {
    const model = settings.aiModel || 'gemini-2.5-flash';
    const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(apiKey)}`;
    const res = await fetchJsonWithTimeout(
      url,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          systemInstruction: { parts: [{ text: systemInstruction }] },
          contents: [{ parts: [{ text: userPrompt }] }],
          generationConfig: {
            temperature: 0.35,
            responseMimeType: 'application/json'
          }
        })
      },
      18000
    );
    rawText = res?.candidates?.[0]?.content?.parts?.[0]?.text || '';
  } else {
    const baseUrl = (settings.aiBaseUrl || 'https://api.openai.com/v1').replace(/\/+$/, '');
    const model = settings.aiModel || 'gpt-4o-mini';
    const res = await fetchJsonWithTimeout(
      `${baseUrl}/chat/completions`,
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${apiKey}`
        },
        body: JSON.stringify({
          model,
          temperature: 0.35,
          messages: [
            { role: 'system', content: systemInstruction },
            { role: 'user', content: userPrompt }
          ]
        })
      },
      18000
    );
    rawText = res?.choices?.[0]?.message?.content || '';
  }

  if (!rawText) return null;
  const cleaned = rawText
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/\s*```$/i, '')
    .trim();

  const parsed = JSON.parse(cleaned);
  return {
    ...parsed,
    word: parsed.word || query,
    aiEnhanced: true,
    engine: settings.aiProvider === 'gemini' ? 'Gemini AI' : 'Custom AI'
  };
}

// Test user's API key from Settings screen
export async function testAiConnection(settings) {
  const apiKey = (settings?.aiApiKey || '').trim();
  if (!apiKey) throw new Error('Please enter an API key first.');

  if (settings.aiProvider === 'gemini') {
    const model = settings.aiModel || 'gemini-2.5-flash';
    const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(apiKey)}`;
    const res = await fetchJsonWithTimeout(
      url,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          contents: [{ parts: [{ text: 'Reply with ONLY the word: OK' }] }],
          generationConfig: { maxOutputTokens: 10 }
        })
      },
      12000
    );
    const reply = res?.candidates?.[0]?.content?.parts?.[0]?.text?.trim();
    if (!reply) throw new Error('Empty response from Gemini.');
    return `Connected to Gemini (${model}) successfully!`;
  } else {
    const baseUrl = (settings.aiBaseUrl || 'https://api.openai.com/v1').replace(/\/+$/, '');
    const model = settings.aiModel || 'gpt-4o-mini';
    const res = await fetchJsonWithTimeout(
      `${baseUrl}/chat/completions`,
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${apiKey}`
        },
        body: JSON.stringify({
          model,
          max_tokens: 10,
          messages: [{ role: 'user', content: 'Reply with ONLY the word: OK' }]
        })
      },
      12000
    );
    const reply = res?.choices?.[0]?.message?.content?.trim();
    if (!reply) throw new Error('Empty response from API.');
    return `Connected to ${model} successfully!`;
  }
}

// Main lookup function
export async function lookupTerm(rawQuery, options = {}) {
  const query = cleanQuery(rawQuery);
  if (!query) throw new Error('Type a word, Hindi term, or phrase to search.');

  const {
    contextSentence = '',
    settings = {},
    forceAi = false,
    forceFree = false,
    skipCache = false
  } = options;

  const isHi = isDevanagari(query);
  const isPhrase = query.split(/\s+/).length > 1;
  const normalizedKey = query.toLowerCase();
  const canUseAi = Boolean(
    !forceFree &&
      settings?.aiEnabled &&
      settings?.aiApiKey?.trim() &&
      (forceAi || settings?.aiAutoEnhance !== false)
  );
  const hasAiKey = Boolean(settings?.aiApiKey?.trim());
  const cacheKey = `${canUseAi ? 'ai' : 'free'}::${normalizedKey}::${contextSentence.trim().toLowerCase().slice(0, 80)}`;

  // 1. Check cache
  if (!skipCache && !forceAi) {
    const cached = getCachedLookup(cacheKey);
    if (cached) return { ...cached, fromCache: true };
  }

  // 2. If AI is enabled & forced (or context sentence is provided), go AI first
  let aiWarning = null;
  if (canUseAi && (forceAi || contextSentence || !OFFLINE_MAP[normalizedKey])) {
    try {
      const aiResult = await fetchAiEnrichment(query, contextSentence, settings);
      if (aiResult) {
        const enriched = {
          ...aiResult,
          contextSentence: contextSentence || aiResult.contextSentence || '',
          audioUrl: null,
          shortMeaning: aiResult.meanings?.[0]?.definitions?.[0]?.definition || aiResult.quickTake?.slice(0, 120) || ''
        };
        setCachedLookup(cacheKey, enriched);
        return enriched;
      }
    } catch (err) {
      aiWarning = `AI unavailable (${err.message}). Showing free dictionary result.`;
    }
  }

  // 3. Rich built-in offline entry (instant!)
  const offline = OFFLINE_MAP[normalizedKey];
  if (offline && !contextSentence) {
    return {
      ...offline,
      engine: 'HyperSense Offline',
      aiWarning,
      shortMeaning: offline.meanings?.[0]?.definitions?.[0]?.definition || offline.quickTake?.slice(0, 120)
    };
  }
  if (offline && contextSentence) {
    return {
      ...offline,
      contextSentence,
      inContext: `In this sentence, "${offline.word}" reflects its core sense: ${offline.meanings?.[0]?.definitions?.[0]?.definition || offline.quickTake}`,
      engine: 'HyperSense Offline',
      aiWarning,
      shortMeaning: offline.meanings?.[0]?.definitions?.[0]?.definition || offline.quickTake?.slice(0, 120)
    };
  }

  // 4. Free Live Lookup (Hindi → EN or EN → Hindi)
  if (isHi) {
    const enTranslation = await translateMyMemory(query, 'hi|en');
    const primaryEnWord = (enTranslation.split(',')[0] || '').trim();
    let dictData = null;
    if (primaryEnWord && primaryEnWord.split(/\s+/).length === 1) {
      dictData = await fetchFreeDict(primaryEnWord);
    }

    const firstDef = dictData?.meanings?.[0]?.definitions?.[0]?.definition || '';
    const result = {
      word: query,
      syllables: query,
      phonetic: dictData?.phonetic || '',
      language: 'hi',
      isPhrase,
      hindiMeaning: enTranslation || 'Translation unavailable offline',
      transliteration: '',
      register: isPhrase ? 'Hindi Phrase' : 'Hindi → English',
      quickTake: enTranslation
        ? `"${query}" translates into English as "${enTranslation}".${firstDef ? ` That means: ${firstDef}` : ''}`
        : `No live translation returned for "${query}". Check internet connection or try AI Power Mode in Settings.`,
      hinglishTip: enTranslation
        ? `English mein ise "${enTranslation}" bolte hain. Tap any English word below to explore its deep meaning.`
        : '',
      contextSentence,
      inContext: contextSentence ? `Used inside: "${contextSentence}"` : '',
      meanings: dictData?.meanings
        ? dictData.meanings.slice(0, 3).map((m) => ({
            partOfSpeech: `${m.partOfSpeech} (English: ${primaryEnWord})`,
            definitions: (m.definitions || []).slice(0, 3).map((d) => ({
              definition: d.definition,
              hindi: '',
              example: d.example || '',
              hindiExample: ''
            }))
          }))
        : [
            {
              partOfSpeech: isPhrase ? 'phrase' : 'translation',
              definitions: [
                {
                  definition: enTranslation || 'No translation found.',
                  hindi: query,
                  example: '',
                  hindiExample: ''
                }
              ]
            }
          ],
      synonyms: enTranslation
        ? enTranslation
            .split(',')
            .map((s) => s.trim())
            .filter(Boolean)
        : [],
      antonyms: [],
      collocations: [],
      wordFamily: [],
      etymology: '',
      mnemonic: '',
      usageNote: !enTranslation ? 'Offline or API limit reached. Add an AI key in Settings for unlimited Hindi↔English explanations.' : '',
      audioUrl: null,
      engine: 'Free Dict + MyMemory',
      aiWarning,
      shortMeaning: enTranslation || ''
    };
    setCachedLookup(cacheKey, result);
    return result;
  }

  // English word or phrase (Free Dictionary API + MyMemory + Datamuse in parallel)
  const [dictData, hindiTranslation, dmSyn, dmAnt] = await Promise.all([
    !isPhrase ? fetchFreeDict(query) : Promise.resolve(null),
    translateMyMemory(query, 'en|hi'),
    !isPhrase ? fetchDatamuseWords(query, 'rel_syn') : Promise.resolve([]),
    !isPhrase ? fetchDatamuseWords(query, 'rel_ant') : Promise.resolve([])
  ]);

  if (!dictData && !hindiTranslation && !isPhrase) {
    throw new Error(`No definition found for "${query}". Check spelling or try searching a shorter form.`);
  }

  // Pick best phonetic & audio URL
  const phonetics = dictData?.phonetics || [];
  const phoneticText =
    dictData?.phonetic || phonetics.find((p) => p.text)?.text || '';
  const audioUrlUs =
    phonetics.find((p) => p.audio && p.audio.includes('-us'))?.audio ||
    phonetics.find((p) => p.audio)?.audio ||
    null;
  const audioUrlUk =
    phonetics.find((p) => p.audio && p.audio.includes('-uk'))?.audio ||
    audioUrlUs;

  const meanings = (dictData?.meanings || []).map((m) => ({
    partOfSpeech: m.partOfSpeech,
    definitions: (m.definitions || []).slice(0, 4).map((d) => ({
      definition: d.definition,
      hindi: '',
      example: d.example || '',
      hindiExample: ''
    })),
    synonyms: m.synonyms || [],
    antonyms: m.antonyms || []
  }));

  const dictSyns = meanings.flatMap((m) => m.synonyms || []);
  const dictAnts = meanings.flatMap((m) => m.antonyms || []);
  const synonyms = Array.from(new Set([...dictSyns, ...dmSyn])).slice(0, 10);
  const antonyms = Array.from(new Set([...dictAnts, ...dmAnt])).slice(0, 8);

  const primaryPos = meanings[0]?.partOfSpeech || (isPhrase ? 'phrase' : '');
  const primaryDef = meanings[0]?.definitions?.[0]?.definition || '';

  const normalizedResult = {
    word: dictData?.word || query,
    syllables: isPhrase ? query : splitSyllables(dictData?.word || query),
    phonetic: phoneticText,
    language: 'en',
    isPhrase,
    hindiMeaning: hindiTranslation || '',
    transliteration: '',
    register: isPhrase ? 'Phrase / Sentence' : primaryPos ? primaryPos.toUpperCase() : 'English',
    quickTake: makeVocabStyleFallback(dictData?.word || query, hindiTranslation, primaryDef, primaryPos, hasAiKey),
    hinglishTip: hindiTranslation
      ? `Seedha matlab: "${hindiTranslation}".${isPhrase ? ' Ye ek phrase/sentence hai — AI mode on karne par har word ka exact nuance milega.' : ''}`
      : '',
    contextSentence,
    inContext: contextSentence
      ? primaryDef
        ? `In this context ("${contextSentence}"), "${dictData?.word || query}" conveys: ${primaryDef}`
        : `Found in sentence: "${contextSentence}"`
      : '',
    meanings:
      meanings.length > 0
        ? meanings
        : [
            {
              partOfSpeech: isPhrase ? 'phrase' : 'translation',
              definitions: [
                {
                  definition: hindiTranslation || 'No English definition found.',
                  hindi: hindiTranslation,
                  example: '',
                  hindiExample: ''
                }
              ]
            }
          ],
    synonyms,
    antonyms,
    collocations: [],
    wordFamily: [],
    etymology: dictData?.origin || '',
    mnemonic: '',
    usageNote:
      isPhrase && !canUseAi
        ? 'Free mode gives direct Hindi translation for phrases. Enable your AI API key in Settings for idiom origins, tone & Hinglish breakdown.'
        : '',
    audioUrl: audioUrlUs,
    audioUrlUk,
    engine: dictData ? 'Free Dict + MyMemory' : 'MyMemory Translation',
    aiWarning,
    shortMeaning: primaryDef || hindiTranslation || ''
  };

  setCachedLookup(cacheKey, normalizedResult);
  return normalizedResult;
}
