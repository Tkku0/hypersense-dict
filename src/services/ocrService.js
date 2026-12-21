// Unified OCR Service:
// 1. Free local OCR via Tesseract.js (lazy-loaded on first scan)
// 2. AI Vision OCR via Gemini or OpenAI-compatible Vision API (if user configured API key)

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
