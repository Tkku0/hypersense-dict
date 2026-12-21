// Unified OCR Service:
// 1. Reusable persistent Tesseract.js worker for true real-time Live Camera Word Lens
// 2. One-shot local OCR for uploaded photos
// 3. AI Vision OCR via Gemini or OpenAI-compatible Vision API (if user configured API key)

let liveWorkerPromise = null;
let liveWorkerInstance = null;

export async function getLiveOcrWorker(onProgress = () => {}) {
  if (liveWorkerInstance) return liveWorkerInstance;
  if (liveWorkerPromise) return liveWorkerPromise;

  liveWorkerPromise = (async () => {
    onProgress({ status: 'Starting live lens engine...', progress: 0.1 });
    const Tesseract = await import('tesseract.js');
    const createWorker = Tesseract.createWorker || Tesseract.default?.createWorker;

    const worker = await createWorker('eng', 1, {
      logger: (m) => {
        if (m.status?.includes('loading')) {
          onProgress({ status: 'Loading live word model...', progress: Math.min(0.6, (m.progress || 0) * 0.6) });
        } else if (m.status?.includes('initializing')) {
          onProgress({ status: 'Calibrating lens...', progress: 0.8 });
        }
      }
    });

    await worker.setParameters({
      tessedit_pageseg_mode: '6', // Assume a single uniform block of text (fast on cropped ROI)
      preserve_interword_spaces: '1'
    });

    onProgress({ status: 'Live lens ready!', progress: 1 });
    liveWorkerInstance = worker;
    return worker;
  })();

  try {
    return await liveWorkerPromise;
  } catch (err) {
    liveWorkerPromise = null;
    liveWorkerInstance = null;
    throw err;
  }
}

export async function terminateLiveOcrWorker() {
  const w = liveWorkerInstance;
  liveWorkerInstance = null;
  liveWorkerPromise = null;
  if (w) {
    try {
      await w.terminate();
    } catch {
      // ignore
    }
  }
}

// Fast grayscale + contrast enhancement on cropped canvas so printed text pops sharply
export function enhanceCanvasForOCR(ctx, width, height) {
  const imageData = ctx.getImageData(0, 0, width, height);
  const data = imageData.data;

  // Sample min/max luminance for fast auto-contrast stretch
  let min = 255;
  let max = 0;
  for (let i = 0; i < data.length; i += 16) {
    const lum = 0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2];
    if (lum < min) min = lum;
    if (lum > max) max = lum;
  }
  const range = Math.max(25, max - min);

  for (let i = 0; i < data.length; i += 4) {
    const lum = 0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2];
    let norm = ((lum - min) / range) * 255;
    // Slight S-curve boost to push background white and text crisp dark
    norm = norm < 128 ? norm * 0.8 : Math.min(255, norm * 1.15 + 16);
    const val = Math.max(0, Math.min(255, norm));
    data[i] = val;
    data[i + 1] = val;
    data[i + 2] = val;
  }
  ctx.putImageData(imageData, 0, 0);
}

// Cleans OCR token into a dictionary-friendly word
export function sanitizeWord(raw) {
  return (raw || '')
    .replace(/^[^A-Za-z\u0900-\u097F]+|[^A-Za-z\u0900-\u097F]+$/g, '')
    .replace(/[0-9_]/g, '')
    .trim();
}

// Runs fast OCR on a cropped canvas and picks the exact word under the crosshair center
export async function recognizeLiveFrame(canvas, targetNormX = 0.5, targetNormY = 0.5, onProgress) {
  const worker = await getLiveOcrWorker(onProgress);
  const { data } = await worker.recognize(canvas);

  const w = canvas.width;
  const h = canvas.height;
  const targetX = w * targetNormX;
  const targetY = h * targetNormY;

  const validWords = (data.words || [])
    .map((item) => {
      const clean = sanitizeWord(item.text);
      const bbox = item.bbox || { x0: 0, y0: 0, x1: 0, y1: 0 };
      const cx = (bbox.x0 + bbox.x1) / 2;
      const cy = (bbox.y0 + bbox.y1) / 2;
      const inside =
        targetX >= bbox.x0 - 8 &&
        targetX <= bbox.x1 + 8 &&
        targetY >= bbox.y0 - 10 &&
        targetY <= bbox.y1 + 10;
      const dx = cx - targetX;
      const dy = (cy - targetY) * 1.8; // strongly prefer words on the exact crosshair line
      const dist = Math.hypot(dx, dy);

      return {
        raw: item.text || '',
        clean,
        confidence: item.confidence || 0,
        bbox,
        normBox: {
          left: (bbox.x0 / w) * 100,
          top: (bbox.y0 / h) * 100,
          width: ((bbox.x1 - bbox.x0) / w) * 100,
          height: ((bbox.y1 - bbox.y0) / h) * 100
        },
        inside,
        dist
      };
    })
    .filter((item) => item.clean.length >= 2 && item.confidence >= 40 && /^[A-Za-z'-]+$/.test(item.clean));

  // Find the word centered under crosshair
  let centerWord = null;
  if (validWords.length > 0) {
    const insideMatches = validWords.filter((item) => item.inside);
    if (insideMatches.length > 0) {
      centerWord = insideMatches.sort((a, b) => a.dist - b.dist)[0];
    } else {
      centerWord = [...validWords].sort((a, b) => a.dist - b.dist)[0];
    }
  }

  // Extract clean context line containing the center word
  const lines = (data.lines || [])
    .map((l) => (l.text || '').replace(/\s+/g, ' ').trim())
    .filter(Boolean);
  let contextLine = '';
  if (centerWord && lines.length) {
    contextLine =
      lines.find((l) => l.toLowerCase().includes(centerWord.clean.toLowerCase())) || lines[0];
  } else if (lines.length) {
    contextLine = lines[0];
  }

  return {
    centerWord,
    words: validWords.slice(0, 18),
    contextLine,
    fullText: (data.text || '').trim()
  };
}

export async function runLocalOCR(imageSource, onProgress = () => {}) {
  onProgress({ status: 'Loading OCR engine...', progress: 0.08 });
  const Tesseract = await import('tesseract.js');
  const createWorker = Tesseract.createWorker || Tesseract.default?.createWorker;

  const worker = await createWorker('eng', 1, {
    logger: (m) => {
      if (m.status === 'recognizing text') {
        onProgress({ status: 'Reading words on page...', progress: 0.25 + (m.progress || 0) * 0.72 });
      } else if (m.status?.includes('loading')) {
        onProgress({ status: 'Preparing text engine...', progress: Math.min(0.22, (m.progress || 0) * 0.22) });
      }
    }
  });

  try {
    const { data } = await worker.recognize(imageSource);
    const fullText = (data.text || '').replace(/\s+\n/g, '\n').trim();
    const lines = (data.lines || [])
      .map((l) => l.text?.trim())
      .filter(Boolean);

    const words = (data.words || [])
      .map((w) => ({
        text: (w.text || '').trim(),
        confidence: w.confidence || 0,
        bbox: w.bbox || null
      }))
      .filter((w) => w.text && /[A-Za-z\u0900-\u097F]/.test(w.text));

    onProgress({ status: 'Done', progress: 1 });
    return {
      engine: 'local',
      text: fullText,
      lines: lines.length ? lines : fullText.split('\n').filter(Boolean),
      words
    };
  } finally {
    await worker.terminate();
  }
}

function dataUrlToBase64Parts(dataUrl) {
  const match = /^data:([^;]+);base64,(.+)$/.exec(dataUrl);
  if (!match) {
    return { mimeType: 'image/jpeg', base64: dataUrl };
  }
  return { mimeType: match[1], base64: match[2] };
}

export async function runAiVisionOCR(dataUrl, settings, onProgress = () => {}) {
  const apiKey = (settings.aiApiKey || '').trim();
  if (!apiKey) {
    throw new Error('No AI API key configured. Add one in Settings or switch to Free Local OCR.');
  }

  onProgress({ status: 'Scanning page with AI Vision...', progress: 0.35 });
  const { mimeType, base64 } = dataUrlToBase64Parts(dataUrl);

  const prompt = `Extract ALL visible English and Hindi text from this image accurately, preserving line breaks and sentences cleanly.
Do NOT add commentary, markdown formatting, or explanations. Return ONLY the extracted text.`;

  let extracted = '';

  if (settings.aiProvider === 'gemini') {
    const model = settings.aiModel || 'gemini-2.5-flash';
    const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(apiKey)}`;
    const res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        contents: [
          {
            parts: [
              { text: prompt },
              { inline_data: { mime_type: mimeType, data: base64 } }
            ]
          }
        ],
        generationConfig: { temperature: 0.1 }
      })
    });

    if (!res.ok) {
      const errText = await res.text().catch(() => '');
      throw new Error(`Gemini Vision error (${res.status}): ${errText.slice(0, 140)}`);
    }
    const json = await res.json();
    extracted = json?.candidates?.[0]?.content?.parts?.[0]?.text?.trim() || '';
  } else {
    const baseUrl = (settings.aiBaseUrl || 'https://api.openai.com/v1').replace(/\/+$/, '');
    const model = settings.aiModel || 'gpt-4o-mini';
    const res = await fetch(`${baseUrl}/chat/completions`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${apiKey}`
      },
      body: JSON.stringify({
        model,
        temperature: 0.1,
        messages: [
          {
            role: 'user',
            content: [
              { type: 'text', text: prompt },
              { type: 'image_url', image_url: { url: dataUrl } }
            ]
          }
        ]
      })
    });

    if (!res.ok) {
      const errText = await res.text().catch(() => '');
      throw new Error(`Vision API error (${res.status}): ${errText.slice(0, 140)}`);
    }
    const json = await res.json();
    extracted = json?.choices?.[0]?.message?.content?.trim() || '';
  }

  onProgress({ status: 'Done', progress: 1 });
  const lines = extracted.split('\n').map((l) => l.trim()).filter(Boolean);
  return {
    engine: 'ai',
    text: extracted,
    lines,
    words: []
  };
}

// Helper to split scanned text into clean clickable sentence/word tokens
export function tokenizeText(text) {
  if (!text) return [];
  return text
    .split('\n')
    .filter((line) => line.trim().length > 0)
    .map((line) => ({
      sentence: line.trim(),
      tokens: line.trim().split(/(\s+)/).map((raw) => {
        const clean = raw.replace(/^[^\w\u0900-\u097F'-]+|[^\w\u0900-\u097F'-]+$/g, '');
        const isWord = clean.length > 0 && /[A-Za-z\u0900-\u097F]/.test(clean);
        return { raw, clean, isWord };
      })
    }));
}
