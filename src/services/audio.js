// Web Speech API + Audio URL pronunciation helper for English (US/UK) and Hindi

let activeAudio = null;

export function stopSpeaking() {
  if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
    window.speechSynthesis.cancel();
  }
  if (activeAudio) {
    try {
      activeAudio.pause();
      activeAudio.currentTime = 0;
    } catch {
      // ignore
    }
    activeAudio = null;
  }
}

export function speakText(text, options = {}) {
  if (!text) return;
  const { lang = 'en-US', rate = 0.95, audioUrl = null, onEnd = null } = options;

  stopSpeaking();

  // Prefer native audio URL if provided and rate is near normal (not slow mode)
  if (audioUrl && Math.abs(rate - 1) < 0.2 && lang.startsWith('en')) {
    try {
      const audio = new Audio(audioUrl);
      activeAudio = audio;
      audio.onended = () => {
        activeAudio = null;
        if (onEnd) onEnd();
      };
      audio.onerror = () => {
        activeAudio = null;
        speakViaSynthesis(text, lang, rate, onEnd);
      };
      audio.play().catch(() => {
        activeAudio = null;
        speakViaSynthesis(text, lang, rate, onEnd);
      });
      return;
    } catch {
      // fall through
    }
  }

  speakViaSynthesis(text, lang, rate, onEnd);
}

function speakViaSynthesis(text, lang, rate, onEnd) {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
    if (onEnd) onEnd();
    return;
  }

  const synth = window.speechSynthesis;
  const utter = new SpeechSynthesisUtterance(text);
  utter.lang = lang;
  utter.rate = rate;

  const voices = synth.getVoices() || [];
  const exact = voices.find((v) => v.lang.toLowerCase() === lang.toLowerCase());
  const prefix = voices.find((v) => v.lang.toLowerCase().startsWith(lang.slice(0, 2).toLowerCase()));
  if (exact) utter.voice = exact;
  else if (prefix) utter.voice = prefix;

  utter.onend = () => {
    if (onEnd) onEnd();
  };
  utter.onerror = () => {
    if (onEnd) onEnd();
  };

  synth.speak(utter);
}

export function supportsVoiceInput() {
  if (typeof window === 'undefined') return false;
  return Boolean(window.SpeechRecognition || window.webkitSpeechRecognition);
}

export function startVoiceRecognition({ lang = 'en-IN', onResult, onError, onEnd }) {
  const SR = typeof window !== 'undefined' && (window.SpeechRecognition || window.webkitSpeechRecognition);
  if (!SR) {
    if (onError) onError('Voice search is not supported in this browser.');
    return null;
  }

  const recognition = new SR();
  recognition.lang = lang;
  recognition.interimResults = false;
  recognition.maxAlternatives = 1;

  recognition.onresult = (event) => {
    const transcript = event.results?.[0]?.[0]?.transcript || '';
    if (onResult && transcript) onResult(transcript);
  };
  recognition.onerror = (event) => {
    if (onError) onError(event.error || 'Voice recognition failed.');
  };
  recognition.onend = () => {
    if (onEnd) onEnd();
  };

  try {
    recognition.start();
  } catch (err) {
    if (onError) onError(err.message);
  }
  return recognition;
}
