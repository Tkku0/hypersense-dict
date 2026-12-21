import React, { useState, useRef, useEffect } from 'react';
import {
  Camera,
  Upload,
  Sparkles,
  ScanText,
  X,
  RotateCcw,
  Loader2,
  BookOpen,
  AlertCircle,
  ExternalLink,
  CheckCircle2
} from 'lucide-react';
import { runLocalOCR, runAiVisionOCR, tokenizeText } from '../services/ocrService.js';
import WordResultView from './WordResultView.jsx';

const SAMPLE_PASSAGE = `The desert wildflowers were ephemeral beauties, blooming right after the rare monsoon rain.
Small local shops stayed remarkably resilient, taking a pragmatic approach instead of procrastinating.
Finding that quiet old bookstore down a wrong turn felt like pure serendipity.
His eloquent words turned a brief awkward pause into a warm moment of empathy.`;

export default function ScannerView({
  settings,
  savedWords,
  onLookupWord,
  onOpenFullWord,
  onQuickSave,
  onOpenSaveModal,
  onNotify
}) {
  const [mode, setMode] = useState('upload'); // 'camera' | 'upload'
  const [engine, setEngine] = useState(
    settings?.defaultOcrEngine === 'ai' && settings?.aiApiKey?.trim() ? 'ai' : 'local'
  );
  const [cameraActive, setCameraActive] = useState(false);
  const [cameraError, setCameraError] = useState('');
  const [imagePreview, setImagePreview] = useState(null);
  const [scanning, setScanning] = useState(false);
  const [progress, setProgress] = useState({ status: '', progress: 0 });
  const [ocrResult, setOcrResult] = useState(null);
  const [scanError, setScanError] = useState('');
  const [manualText, setManualText] = useState('');

  // Bottom sheet state when tapping a scanned word
  const [selectedWord, setSelectedWord] = useState(null);
  const [selectedContext, setSelectedContext] = useState('');
  const [wordData, setWordData] = useState(null);
  const [wordLoading, setWordLoading] = useState(false);
  const [wordError, setWordError] = useState('');

  const videoRef = useRef(null);
  const streamRef = useRef(null);
  const fileInputRef = useRef(null);

  const stopCamera = () => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    setCameraActive(false);
  };

  useEffect(() => {
    return () => stopCamera();
  }, []);

  const startCamera = async () => {
    setMode('camera');
    setCameraError('');
    setOcrResult(null);
    setScanError('');
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: { ideal: 'environment' }, width: { ideal: 1280 }, height: { ideal: 720 } },
        audio: false
      });
      streamRef.current = stream;
      setCameraActive(true);
      setTimeout(() => {
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          videoRef.current.play().catch(() => {});
        }
      }, 60);
    } catch {
      setCameraError(
        'Camera access blocked or unavailable. Use "Upload Photo" to capture from your phone camera or gallery.'
      );
      setMode('upload');
    }
  };

  const captureFromCamera = () => {
    if (!videoRef.current) return;
    const video = videoRef.current;
    const canvas = document.createElement('canvas');
    canvas.width = video.videoWidth || 1280;
    canvas.height = video.videoHeight || 720;
    const ctx = canvas.getContext('2d');
    ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
    const dataUrl = canvas.toDataURL('image/jpeg', 0.9);
    stopCamera();
    setImagePreview(dataUrl);
    executeScan(dataUrl);
  };

  const handleFileChange = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = reader.result;
      setImagePreview(dataUrl);
      executeScan(dataUrl);
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  };

  const executeScan = async (dataUrl) => {
    setScanning(true);
    setScanError('');
    setOcrResult(null);
    setProgress({ status: 'Starting scanner...', progress: 0.05 });

    try {
      const useAi = engine === 'ai' && settings?.aiApiKey?.trim();
      const result = useAi
        ? await runAiVisionOCR(dataUrl, settings, setProgress)
        : await runLocalOCR(dataUrl, setProgress);

      if (!result.text || !result.text.trim()) {
        setScanError('No clear text detected. Try better lighting, zoom closer to the page, or try AI Vision.');
      } else {
        setOcrResult(result);
        onNotify(`Scanned ${result.text.split(/\s+/).length} words — tap any word!`, 'success');
      }
    } catch (err) {
      setScanError(err.message || 'Scanning failed.');
    } finally {
      setScanning(false);
    }
  };

  const loadSamplePage = () => {
    stopCamera();
    setImagePreview(null);
    setScanError('');
    setOcrResult({
      engine: 'demo',
      text: SAMPLE_PASSAGE,
      lines: SAMPLE_PASSAGE.split('\n'),
      words: []
    });
    onNotify('Sample book page loaded — tap any highlighted word!', 'info');
  };

  const loadManualParagraph = () => {
    const t = manualText.trim();
    if (!t) return;
    setImagePreview(null);
    setOcrResult({
      engine: 'manual',
      text: t,
      lines: t.split('\n').filter(Boolean),
      words: []
    });
  };

  const handleTapWord = async (word, sentence) => {
    setSelectedWord(word);
    setSelectedContext(sentence);
    setWordData(null);
    setWordError('');
    setWordLoading(true);
    try {
      const data = await onLookupWord(word, { source: 'camera', contextSentence: sentence });
      setWordData(data);
    } catch (err) {
      setWordError(err.message || 'Could not load meaning.');
    } finally {
      setWordLoading(false);
    }
  };

  const tokenizedLines = tokenizeText(ocrResult?.text || '');
  const hasAiKey = Boolean(settings?.aiApiKey?.trim());

  return (
    <div className="space-y-5 animate-fade-in">
      {/* Header & Engine Toggle */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-extrabold tracking-tight text-slate-900 dark:text-white flex items-center gap-2">
            <ScanText className="w-6 h-6 text-brand-600 dark:text-brand-400" />
            Visual Word Scanner
          </h1>
          <p className="text-sm text-slate-500 dark:text-slate-400 mt-0.5">
            Scan any printed page, book, or screenshot — tap any word for instant EN↔HI contextual meaning.
          </p>
        </div>

        {/* Engine Switch */}
        <div className="inline-flex p-1 rounded-2xl bg-slate-200/70 dark:bg-slate-800/80">
          <button
            onClick={() => setEngine('local')}
            className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all ${
              engine === 'local'
                ? 'bg-white dark:bg-[#151526] text-slate-900 dark:text-white shadow-sm'
                : 'text-slate-500 dark:text-slate-400'
            }`}
          >
            Free Local OCR
          </button>
          <button
            onClick={() => {
              if (!hasAiKey) {
                onNotify('Add an API key in Settings to use AI Vision OCR.', 'info');
                return;
              }
              setEngine('ai');
            }}
            className={`inline-flex items-center gap-1 px-3 py-1.5 rounded-xl text-xs font-bold transition-all ${
              engine === 'ai'
                ? 'brand-gradient text-white shadow-sm'
                : 'text-slate-500 dark:text-slate-400'
            }`}
          >
            <Sparkles className="w-3 h-3" /> AI Vision
          </button>
        </div>
      </div>

      {/* Scanner Controls Card */}
      <div className="rounded-3xl bg-white dark:bg-[#151526] border border-slate-200/80 dark:border-slate-800/80 shadow-card dark:shadow-card-dark p-5">
        {/* Action Buttons */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 mb-4">
          <button
            onClick={startCamera}
            className="flex items-center justify-center gap-2 py-3 px-4 rounded-2xl brand-gradient text-white text-sm font-bold shadow-soft hover:opacity-95 transition-opacity"
          >
            <Camera className="w-4 h-4" /> Open Live Camera
          </button>

          <button
            onClick={() => fileInputRef.current?.click()}
            className="flex items-center justify-center gap-2 py-3 px-4 rounded-2xl bg-slate-100 dark:bg-slate-800 text-slate-800 dark:text-slate-100 text-sm font-bold hover:bg-slate-200 dark:hover:bg-slate-700 transition-colors"
          >
            <Upload className="w-4 h-4" /> Upload / Snap Photo
          </button>

          <button
            onClick={loadSamplePage}
            className="flex items-center justify-center gap-2 py-3 px-4 rounded-2xl bg-brand-50 dark:bg-brand-500/15 text-brand-700 dark:text-brand-300 border border-brand-200/70 dark:border-brand-500/30 text-sm font-bold hover:bg-brand-100 dark:hover:bg-brand-500/25 transition-colors"
          >
            <BookOpen className="w-4 h-4" /> Try Sample Page
          </button>
        </div>

        <input
          ref={fileInputRef}
          type="file"
          accept="image/*"
          capture="environment"
          onChange={handleFileChange}
          className="hidden"
        />

        {cameraError && (
          <div className="mb-4 flex items-center gap-2 p-3 rounded-2xl bg-amber-50 dark:bg-amber-500/15 text-amber-800 dark:text-amber-300 text-xs font-medium">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{cameraError}</span>
          </div>
        )}

        {/* Live Camera Viewfinder */}
        {mode === 'camera' && cameraActive && (
          <div className="relative rounded-2xl overflow-hidden bg-black aspect-[4/3] max-h-[420px] mx-auto">
            <video
              ref={videoRef}
              playsInline
              muted
              autoPlay
              className="w-full h-full object-cover"
            />
            {/* Reticle overlay */}
            <div className="pointer-events-none absolute inset-6 border-2 border-white/50 rounded-2xl overflow-hidden">
              <div className="absolute inset-x-0 h-0.5 bg-gradient-to-r from-transparent via-brand-400 to-transparent animate-scan-line h-full opacity-70" />
              <div className="absolute top-0 left-0 w-6 h-6 border-t-4 border-l-4 border-brand-400 rounded-tl-xl" />
              <div className="absolute top-0 right-0 w-6 h-6 border-t-4 border-r-4 border-brand-400 rounded-tr-xl" />
              <div className="absolute bottom-0 left-0 w-6 h-6 border-b-4 border-l-4 border-brand-400 rounded-bl-xl" />
              <div className="absolute bottom-0 right-0 w-6 h-6 border-b-4 border-r-4 border-brand-400 rounded-br-xl" />
            </div>
            <div className="absolute bottom-4 inset-x-0 flex items-center justify-center gap-4">
              <button
                onClick={stopCamera}
                className="p-3 rounded-full bg-black/60 text-white backdrop-blur-md"
              >
                <X className="w-5 h-5" />
              </button>
              <button
                onClick={captureFromCamera}
                className="px-6 py-3 rounded-full brand-gradient text-white font-bold text-sm shadow-xl flex items-center gap-2"
              >
                <Camera className="w-4 h-4" /> Capture & Scan
              </button>
            </div>
          </div>
        )}

        {/* Uploaded / Captured Image Preview */}
        {imagePreview && !cameraActive && (
          <div className="relative rounded-2xl overflow-hidden border border-slate-200 dark:border-slate-700 bg-slate-950/5 mb-4">
            <img
              src={imagePreview}
              alt="Scanned page"
              className="w-full max-h-[300px] object-contain mx-auto"
            />
            <button
              onClick={() => {
                setImagePreview(null);
                setOcrResult(null);
              }}
              className="absolute top-3 right-3 p-2 rounded-full bg-slate-900/70 text-white hover:bg-slate-900"
              title="Clear image"
            >
              <X className="w-4 h-4" />
            </button>
            {!scanning && (
              <button
                onClick={() => executeScan(imagePreview)}
                className="absolute bottom-3 right-3 inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-slate-900/75 text-white text-xs font-bold backdrop-blur-md"
              >
                <RotateCcw className="w-3.5 h-3.5" /> Re-scan
              </button>
            )}
          </div>
        )}

        {/* OCR Progress Bar */}
        {scanning && (
          <div className="p-5 rounded-2xl brand-gradient-soft border border-brand-200/70 dark:border-brand-500/30">
            <div className="flex items-center gap-3 mb-2">
              <Loader2 className="w-5 h-5 text-brand-600 dark:text-brand-400 animate-spin" />
              <span className="text-sm font-bold text-slate-800 dark:text-white">
                {progress.status || 'Reading text...'}
              </span>
              <span className="ml-auto text-xs font-bold text-brand-600 dark:text-brand-400">
                {Math.round((progress.progress || 0) * 100)}%
              </span>
            </div>
            <div className="h-2 rounded-full bg-white/70 dark:bg-slate-800 overflow-hidden">
              <div
                className="h-full brand-gradient transition-all duration-200 rounded-full"
                style={{ width: `${Math.max(6, Math.round((progress.progress || 0) * 100))}%` }}
              />
            </div>
            <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-2">
              {engine === 'local'
                ? 'First scan downloads a small local OCR model (~2–3 MB). Next scans are instant!'
                : 'Using AI Vision for crisp accuracy on books, handwriting & Hindi/English mixed pages.'}
            </p>
          </div>
        )}

        {scanError && (
          <div className="p-3.5 rounded-2xl bg-rose-50 dark:bg-rose-500/15 border border-rose-200 dark:border-rose-500/30 text-rose-700 dark:text-rose-300 text-xs font-medium flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{scanError}</span>
          </div>
        )}

        {/* Paste a paragraph fallback */}
        {!ocrResult && !scanning && !cameraActive && (
          <div className="mt-4 pt-4 border-t border-slate-100 dark:border-slate-800">
            <label className="block text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-2">
              Or paste any article / paragraph to make every word tappable
            </label>
            <div className="flex flex-col sm:flex-row gap-2">
              <textarea
                value={manualText}
                onChange={(e) => setManualText(e.target.value)}
                rows={2}
                placeholder="Paste English or Hindi text from a book, PDF, or news article..."
                className="flex-1 px-3.5 py-2.5 rounded-2xl text-sm bg-slate-100 dark:bg-slate-800 border border-transparent focus:border-brand-500 outline-none text-slate-900 dark:text-white resize-none"
              />
              <button
                onClick={loadManualParagraph}
                disabled={!manualText.trim()}
                className="px-4 py-2.5 rounded-2xl text-xs font-bold bg-slate-900 dark:bg-brand-600 text-white disabled:opacity-40 shrink-0"
              >
                Read & Tap
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Interactive Tap-to-Define Overlay Result */}
      {ocrResult && tokenizedLines.length > 0 && (
        <div className="rounded-3xl bg-white dark:bg-[#151526] border border-slate-200/80 dark:border-slate-800/80 shadow-card dark:shadow-card-dark p-5 sm:p-6 animate-slide-up">
          <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
            <div className="flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 text-emerald-500" />
              <h2 className="text-sm font-bold text-slate-900 dark:text-white">
                Tap any word below to define in context
              </h2>
              <span className="px-2 py-0.5 rounded-full text-[10px] font-bold uppercase bg-brand-50 text-brand-700 dark:bg-brand-500/15 dark:text-brand-300">
                {ocrResult.engine === 'ai'
                  ? 'AI Vision'
                  : ocrResult.engine === 'demo'
                    ? 'Sample Page'
                    : ocrResult.engine === 'manual'
                      ? 'Reader Mode'
                      : 'Tesseract OCR'}
              </span>
            </div>
            <button
              onClick={() => setOcrResult(null)}
              className="text-xs font-semibold text-slate-500 hover:text-rose-500"
            >
              Clear
            </button>
          </div>

          <div className="space-y-3 p-4 rounded-2xl bg-slate-50 dark:bg-[#0f0f1c] border border-slate-200/70 dark:border-slate-800 font-serif text-[17px] leading-relaxed text-slate-800 dark:text-slate-100">
            {tokenizedLines.map((line, li) => (
              <p key={li}>
                {line.tokens.map((tok, ti) =>
                  tok.isWord ? (
                    <span
                      key={ti}
                      onClick={() => handleTapWord(tok.clean, line.sentence)}
                      className={`cursor-pointer rounded-md px-0.5 py-0.5 transition-all ${
                        selectedWord?.toLowerCase() === tok.clean.toLowerCase()
                          ? 'brand-gradient text-white shadow-sm'
                          : 'hover:bg-brand-100 hover:text-brand-800 dark:hover:bg-brand-500/25 dark:hover:text-brand-200'
                      }`}
                    >
                      {tok.raw}
                    </span>
                  ) : (
                    <React.Fragment key={ti}>{tok.raw}</React.Fragment>
                  )
                )}
              </p>
            ))}
          </div>
          <p className="text-[11px] text-slate-400 mt-3">
            Tip: Every tapped word automatically uses its full sentence for “In This Context” meaning and logs to your History!
          </p>
        </div>
      )}

      {/* Bottom Sheet Word Meaning Preview */}
      {selectedWord && (
        <div className="fixed inset-0 z-40 flex items-end sm:items-center justify-center bg-slate-950/55 backdrop-blur-sm animate-fade-in">
          <div className="w-full max-w-2xl max-h-[85vh] overflow-y-auto rounded-t-3xl sm:rounded-3xl bg-slate-50 dark:bg-[#0d0d18] border border-slate-200 dark:border-slate-800 shadow-2xl p-4 sm:p-5 animate-slide-up">
            <div className="flex items-center justify-between mb-3 px-1">
              <div className="text-xs font-bold uppercase tracking-wider text-brand-600 dark:text-brand-400">
                Contextual Lookup
              </div>
              <div className="flex items-center gap-2">
                {wordData && (
                  <button
                    onClick={() => {
                      setSelectedWord(null);
                      onOpenFullWord(wordData);
                    }}
                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full text-xs font-bold bg-white dark:bg-[#151526] border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200"
                  >
                    Open Full Page <ExternalLink className="w-3 h-3" />
                  </button>
                )}
                <button
                  onClick={() => setSelectedWord(null)}
                  className="p-1.5 rounded-full bg-slate-200/80 dark:bg-slate-800 text-slate-600 dark:text-slate-300"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            {wordLoading ? (
              <div className="flex flex-col items-center justify-center py-12 text-center">
                <Loader2 className="w-8 h-8 text-brand-600 animate-spin mb-3" />
                <div className="font-bold text-slate-800 dark:text-white">
                  Analyzing “{selectedWord}”
                </div>
                <p className="text-xs text-slate-500 mt-1 max-w-xs truncate">
                  {selectedContext}
                </p>
              </div>
            ) : wordError ? (
              <div className="p-5 rounded-2xl bg-rose-50 dark:bg-rose-500/15 text-rose-700 dark:text-rose-300 text-sm">
                {wordError}
              </div>
            ) : wordData ? (
              <WordResultView
                entry={wordData}
                savedItem={savedWords.find((w) => w.id === wordData.word.toLowerCase())}
                settings={settings}
                compact
                onLookupWord={(w, ctx) => handleTapWord(w, ctx || selectedContext)}
                onOpenSaveModal={onOpenSaveModal}
                onQuickToggleSave={onQuickSave}
                onNotify={onNotify}
              />
            ) : null}
          </div>
        </div>
      )}
    </div>
  );
}
