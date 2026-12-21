import React, { useState, useRef, useEffect, useCallback } from 'react';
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
  CheckCircle2,
  Pause,
  Play,
  Volume2,
  Bookmark,
  BookmarkCheck,
  Zap,
  ZapOff,
  Crosshair,
  Lock,
  Unlock
} from 'lucide-react';
import {
  recognizeLiveFrame,
  enhanceCanvasForOCR,
  terminateLiveOcrWorker,
  runLocalOCR,
  runAiVisionOCR,
  tokenizeText
} from '../services/ocrService.js';
import { speakText } from '../services/audio.js';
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
  const [tab, setTab] = useState('live'); // 'live' | 'photo' | 'text'
  const [photoEngine, setPhotoEngine] = useState(
    settings?.defaultOcrEngine === 'ai' && settings?.aiApiKey?.trim() ? 'ai' : 'local'
  );

  // Live Camera Lens state
  const [cameraActive, setCameraActive] = useState(false);
  const [startingCamera, setStartingCamera] = useState(false);
  const [cameraError, setCameraError] = useState('');
  const [livePaused, setLivePaused] = useState(false);
  const [lockedWord, setLockedWord] = useState(null);
  const [engineReady, setEngineReady] = useState(false);
  const [engineStatus, setEngineStatus] = useState('');
  const [engineProgress, setEngineProgress] = useState(0);
  const [liveScanningPulse, setLiveScanningPulse] = useState(false);
  const [torchOn, setTorchOn] = useState(false);
  const [torchSupported, setTorchSupported] = useState(false);
  const [boxSize, setBoxSize] = useState('line'); // 'word' | 'line' | 'para'

  // Live detected data
  const [detectedBoxes, setDetectedBoxes] = useState([]);
  const [detectedCenter, setDetectedCenter] = useState('');
  const [detectedContext, setDetectedContext] = useState('');
  const [liveCard, setLiveCard] = useState(null);
  const [liveCardLoading, setLiveCardLoading] = useState(false);
  const [liveFps, setLiveFps] = useState(0);

  // Photo / Text scan state
  const [imagePreview, setImagePreview] = useState(null);
  const [scanning, setScanning] = useState(false);
  const [progress, setProgress] = useState({ status: '', progress: 0 });
  const [ocrResult, setOcrResult] = useState(null);
  const [scanError, setScanError] = useState('');
  const [manualText, setManualText] = useState('');

  // Bottom sheet state (for full preview from Photo/Text or Live "More")
  const [selectedWord, setSelectedWord] = useState(null);
  const [selectedContext, setSelectedContext] = useState('');
  const [wordData, setWordData] = useState(null);
  const [wordLoading, setWordLoading] = useState(false);
  const [wordError, setWordError] = useState('');

  // Refs for non-blocking live loop
  const videoRef = useRef(null);
  const streamRef = useRef(null);
  const canvasRef = useRef(null);
  const fileInputRef = useRef(null);
  const loopActiveRef = useRef(false);
  const pausedRef = useRef(false);
  const lockedRef = useRef(null);
  const lastLookupWordRef = useRef('');
  const stableCandidateRef = useRef({ word: '', count: 0 });
  const boxSizeRef = useRef('line');
  const roiRef = useRef({ x: 0.1, y: 0.38, w: 0.8, h: 0.24 });

  useEffect(() => {
    pausedRef.current = livePaused;
  }, [livePaused]);

  useEffect(() => {
    lockedRef.current = lockedWord;
  }, [lockedWord]);

  useEffect(() => {
    boxSizeRef.current = boxSize;
    if (boxSize === 'word') roiRef.current = { x: 0.25, y: 0.41, w: 0.5, h: 0.18 };
    else if (boxSize === 'para') roiRef.current = { x: 0.08, y: 0.28, w: 0.84, h: 0.44 };
    else roiRef.current = { x: 0.1, y: 0.38, w: 0.8, h: 0.24 };
  }, [boxSize]);

  const stopCamera = useCallback(() => {
    loopActiveRef.current = false;
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    setCameraActive(false);
    setTorchOn(false);
    setTorchSupported(false);
    setLiveScanningPulse(false);
  }, []);

  useEffect(() => {
    return () => {
      stopCamera();
      terminateLiveOcrWorker();
    };
  }, [stopCamera]);

  // Fast lookup helper for Live Lens floating card (zero lag, zero quota waste, zero history spam)
  const fetchLiveCardMeaning = useCallback(
    async (word, contextSentence, recordHistory = false) => {
      const clean = (word || '').trim();
      if (!clean || clean.length < 2) return;
      const lower = clean.toLowerCase();
      if (!recordHistory && lower === lastLookupWordRef.current) return;
      lastLookupWordRef.current = lower;

      setLiveCardLoading(true);
      try {
        const res = await onLookupWord(clean, {
          source: 'camera',
          contextSentence: contextSentence || '',
          forceFree: true,
          recordHistory
        });
        if (lastLookupWordRef.current === lower) {
          setLiveCard(res);
        }
      } catch {
        // Keep previous card gracefully if frame OCR produced a typo
        lastLookupWordRef.current = '';
      } finally {
        setLiveCardLoading(false);
      }
    },
    [onLookupWord]
  );

  // Continuous live frame OCR loop
  const runLiveLoop = useCallback(async () => {
    if (!loopActiveRef.current) return;
    if (!videoRef.current || !streamRef.current) return;

    if (pausedRef.current || lockedRef.current) {
      setTimeout(() => {
        if (loopActiveRef.current) runLiveLoop();
      }, 250);
      return;
    }

    const video = videoRef.current;
    if (video.readyState >= 2 && video.videoWidth > 0) {
      const t0 = performance.now();
      const roi = roiRef.current;
      // Map the CSS box over an object-cover <video> accurately to raw video coordinates
      const dispW = video.clientWidth || 1;
      const dispH = video.clientHeight || 1;
      const vidW = video.videoWidth;
      const vidH = video.videoHeight;
      const vidAspect = vidW / vidH;
      const dispAspect = dispW / dispH;

      let visX = 0;
      let visY = 0;
      let visW = vidW;
      let visH = vidH;
      if (vidAspect > dispAspect) {
        // Video is wider than container — left & right sides are cropped by object-cover
        visW = vidH * dispAspect;
        visX = (vidW - visW) / 2;
      } else {
        // Video is taller than container — top & bottom are cropped
        visH = vidW / dispAspect;
        visY = (vidH - visH) / 2;
      }

      const sx = Math.max(0, Math.floor(visX + visW * roi.x));
      const sy = Math.max(0, Math.floor(visY + visH * roi.y));
      const sw = Math.min(vidW - sx, Math.floor(visW * roi.w));
      const sh = Math.min(vidH - sy, Math.floor(visH * roi.h));

      // Scale ROI to optimal width for fast crisp Tesseract OCR
      const targetW = Math.min(720, Math.max(360, sw));
      const scale = targetW / Math.max(1, sw);
      const targetH = Math.max(60, Math.round(sh * scale));

      if (!canvasRef.current) {
        canvasRef.current = document.createElement('canvas');
      }
      const canvas = canvasRef.current;
      canvas.width = targetW;
      canvas.height = targetH;
      const ctx = canvas.getContext('2d', { willReadFrequently: true });
      ctx.drawImage(video, sx, sy, sw, sh, 0, 0, targetW, targetH);
      enhanceCanvasForOCR(ctx, targetW, targetH);

      try {
        setLiveScanningPulse(true);
        const frame = await recognizeLiveFrame(canvas, 0.5, 0.5, (p) => {
          setEngineStatus(p.status || 'Preparing live lens...');
          setEngineProgress(p.progress || 0);
        });
        setEngineReady(true);

        if (!loopActiveRef.current || pausedRef.current || lockedRef.current) return;

        const dt = performance.now() - t0;
        setLiveFps(Number((1000 / Math.max(1, dt)).toFixed(1)));
        setDetectedBoxes(frame.words || []);
        setDetectedContext(frame.contextLine || '');

        if (frame.centerWord?.clean) {
          const w = frame.centerWord.clean;
          const lower = w.toLowerCase();
          setDetectedCenter(w);

          // Stability smoothing: switch immediately on first clear high-conf word or 2 consecutive reads
          if (stableCandidateRef.current.word === lower) {
            stableCandidateRef.current.count += 1;
          } else {
            stableCandidateRef.current = { word: lower, count: 1 };
          }

          if (frame.centerWord.confidence >= 68 || stableCandidateRef.current.count >= 2) {
            fetchLiveCardMeaning(w, frame.contextLine);
          }
        }
      } catch (err) {
        setEngineStatus(err.message || 'Retrying...');
      } finally {
        setLiveScanningPulse(false);
      }
    }

    // Small breath before next frame so UI stays silky 60fps and phone stays cool
    if (loopActiveRef.current) {
      setTimeout(() => {
        if (loopActiveRef.current) runLiveLoop();
      }, 180);
    }
  }, [fetchLiveCardMeaning]);

  const startLiveCamera = async () => {
    setStartingCamera(true);
    setCameraError('');
    setLivePaused(false);
    setLockedWord(null);
    setDetectedBoxes([]);
    setDetectedCenter('');
    setLiveCard(null);
    lastLookupWordRef.current = '';
    stableCandidateRef.current = { word: '', count: 0 };

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: {
          facingMode: { ideal: 'environment' },
          width: { ideal: 1280 },
          height: { ideal: 720 }
        },
        audio: false
      });

      streamRef.current = stream;
      setCameraActive(true);

      // Check torch / flashlight capability
      const track = stream.getVideoTracks?.()[0];
      const caps = track?.getCapabilities?.();
      if (caps && caps.torch) {
        setTorchSupported(true);
      }

      setTimeout(() => {
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          videoRef.current.play().catch(() => {});
        }
        loopActiveRef.current = true;
        runLiveLoop();
      }, 80);
    } catch {
      setCameraError(
        'Camera permission denied or unavailable. Make sure Safari/Chrome has Camera access allowed, or use Photo Scan.'
      );
    } finally {
      setStartingCamera(false);
    }
  };

  const toggleTorch = async () => {
    const track = streamRef.current?.getVideoTracks?.()[0];
    if (!track) return;
    try {
      const next = !torchOn;
      await track.applyConstraints({ advanced: [{ torch: next }] });
      setTorchOn(next);
    } catch {
      onNotify('Flashlight not supported on this device/browser.', 'info');
    }
  };

  const handleTapLiveWordChip = (wordText) => {
    setLockedWord(wordText);
    setDetectedCenter(wordText);
    lastLookupWordRef.current = '';
    // Explicitly tapped by user -> log to history
    fetchLiveCardMeaning(wordText, detectedContext, true);
  };

  // Photo Upload / Snap OCR
  const handleFileChange = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = reader.result;
      setImagePreview(dataUrl);
      executePhotoScan(dataUrl);
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  };

  const executePhotoScan = async (dataUrl) => {
    setScanning(true);
    setScanError('');
    setOcrResult(null);
    setProgress({ status: 'Starting scanner...', progress: 0.05 });

    try {
      const useAi = photoEngine === 'ai' && settings?.aiApiKey?.trim();
      const result = useAi
        ? await runAiVisionOCR(dataUrl, settings, setProgress)
        : await runLocalOCR(dataUrl, setProgress);

      if (!result.text || !result.text.trim()) {
        setScanError('No clear text detected. Try better lighting, zoom closer, or use AI Vision.');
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
    setTab('text');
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
  const autoStartAttemptedRef = useRef(false);

  // Immediately start live camera on open — single tap from bottom bar / home!
  useEffect(() => {
    if (tab === 'live' && !cameraActive && !autoStartAttemptedRef.current) {
      autoStartAttemptedRef.current = true;
      startLiveCamera();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const isLiveCardSaved = liveCard ? savedWords.some((w) => w.id === liveCard.word.toLowerCase()) : false;
  const activeRoi =
    boxSize === 'word'
      ? { left: '25%', top: '41%', width: '50%', height: '18%' }
      : boxSize === 'para'
        ? { left: '8%', top: '28%', width: '84%', height: '44%' }
        : { left: '10%', top: '38%', width: '80%', height: '24%' };

  return (
    <div className="space-y-4 animate-fade-in">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-extrabold tracking-tight text-slate-900 dark:text-white flex items-center gap-2">
            <ScanText className="w-6 h-6 text-brand-600 dark:text-brand-400" />
            Live Visual Lens
          </h1>
          <p className="text-sm text-slate-500 dark:text-slate-400 mt-0.5">
            Point camera at any word — detects & defines live, zero shutter click needed!
          </p>
        </div>
      </div>

      {/* Mode Tabs */}
      <div className="grid grid-cols-3 gap-1.5 p-1 rounded-2xl bg-slate-200/75 dark:bg-slate-800/80">
        <button
          onClick={() => {
            setTab('live');
            if (!cameraActive) startLiveCamera();
          }}
          className={`flex items-center justify-center gap-1.5 py-2.5 rounded-xl text-xs font-bold transition-all ${
            tab === 'live'
              ? 'brand-gradient text-white shadow-sm'
              : 'text-slate-600 dark:text-slate-300'
          }`}
        >
          <Crosshair className="w-3.5 h-3.5" /> Live Lens
        </button>
        <button
          onClick={() => {
            stopCamera();
            setTab('photo');
          }}
          className={`flex items-center justify-center gap-1.5 py-2.5 rounded-xl text-xs font-bold transition-all ${
            tab === 'photo'
              ? 'bg-white dark:bg-[#151526] text-slate-900 dark:text-white shadow-sm'
              : 'text-slate-600 dark:text-slate-300'
          }`}
        >
          <Upload className="w-3.5 h-3.5" /> Photo Scan
        </button>
        <button
          onClick={() => {
            stopCamera();
            setTab('text');
          }}
          className={`flex items-center justify-center gap-1.5 py-2.5 rounded-xl text-xs font-bold transition-all ${
            tab === 'text'
              ? 'bg-white dark:bg-[#151526] text-slate-900 dark:text-white shadow-sm'
              : 'text-slate-600 dark:text-slate-300'
          }`}
        >
          <BookOpen className="w-3.5 h-3.5" /> Paste / Demo
        </button>
      </div>

      {/* ========== TAB 1: REAL-TIME LIVE CAMERA WORD LENS ========== */}
      {tab === 'live' && (
        <div className="space-y-3">
          {!cameraActive ? (
            startingCamera ? (
              <div className="rounded-3xl bg-slate-950 border border-slate-800 shadow-2xl h-[62vh] min-h-[380px] flex flex-col items-center justify-center text-white gap-3">
                <div className="w-14 h-14 rounded-2xl brand-gradient flex items-center justify-center shadow-glow">
                  <Loader2 className="w-7 h-7 animate-spin" />
                </div>
                <div className="font-bold text-base">Opening Live Camera Lens...</div>
                <p className="text-xs text-slate-400">Allow camera permission if prompted</p>
              </div>
            ) : (
            <div className="rounded-3xl bg-white dark:bg-[#151526] border border-slate-200/80 dark:border-slate-800/80 shadow-card dark:shadow-card-dark p-6 sm:p-8 text-center">
              <div className="w-16 h-16 rounded-3xl brand-gradient text-white flex items-center justify-center mx-auto mb-4 shadow-glow">
                <Crosshair className="w-8 h-8" />
              </div>
              <h2 className="text-xl font-extrabold text-slate-900 dark:text-white">
                Point & Read — Live Word Detection
              </h2>
              <p className="text-sm text-slate-500 dark:text-slate-400 mt-2 max-w-md mx-auto leading-relaxed">
                Keep any printed book, newspaper, or screen word inside the center box. HyperSense automatically reads & shows Hindi + English meaning live — bina photo click kiye!
              </p>

              {cameraError && (
                <div className="mt-4 flex items-center gap-2 p-3 rounded-2xl bg-amber-50 dark:bg-amber-500/15 text-amber-800 dark:text-amber-300 text-xs font-medium text-left max-w-md mx-auto">
                  <AlertCircle className="w-4 h-4 shrink-0" />
                  <span>{cameraError}</span>
                </div>
              )}

              <div className="flex flex-col sm:flex-row items-center justify-center gap-3 mt-6">
                <button
                  onClick={startLiveCamera}
                  className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-7 py-3.5 rounded-2xl brand-gradient text-white font-bold text-sm shadow-glow hover:opacity-95 transition-opacity"
                >
                  <Camera className="w-5 h-5" /> Start Live Camera Lens
                </button>
                <button
                  onClick={loadSamplePage}
                  className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-5 py-3.5 rounded-2xl bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 font-bold text-sm"
                >
                  <BookOpen className="w-4 h-4" /> Try Sample Page
                </button>
              </div>

              <p className="text-[11px] text-slate-400 mt-4">
                Note: First time opening Live Lens loads a tiny (~2 MB) on-device English OCR model. Uske baad live detection turant chalta hai!
              </p>
            </div>
            )
          ) : (
            /* LIVE FULL-BLEED VIEWFINDER */
            <div className="relative rounded-3xl overflow-hidden bg-black shadow-2xl border border-slate-800 h-[68vh] min-h-[460px] max-h-[700px]">
              <video
                ref={videoRef}
                playsInline
                muted
                autoPlay
                className="w-full h-full object-cover"
              />

              {/* Top Controls Overlay */}
              <div className="absolute top-3 inset-x-3 z-20 flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5">
                  <button
                    onClick={stopCamera}
                    className="p-2.5 rounded-full bg-black/55 text-white backdrop-blur-md hover:bg-black/75"
                    title="Close camera"
                  >
                    <X className="w-4 h-4" />
                  </button>
                  <div className="px-3 py-1.5 rounded-full bg-black/55 text-white backdrop-blur-md flex items-center gap-1.5 text-[11px] font-bold">
                    <span
                      className={`w-2 h-2 rounded-full ${
                        !engineReady
                          ? 'bg-amber-400 animate-pulse'
                          : lockedWord
                            ? 'bg-sky-400'
                            : livePaused
                              ? 'bg-slate-400'
                              : liveScanningPulse
                                ? 'bg-emerald-400 animate-ping'
                                : 'bg-emerald-400'
                      }`}
                    />
                    {!engineReady
                      ? `${engineStatus || 'Loading...'} ${Math.round(engineProgress * 100)}%`
                      : lockedWord
                        ? 'Word Locked'
                        : livePaused
                          ? 'Paused'
                          : `LIVE · ${liveFps > 0 ? `${liveFps} fps` : 'Aim at text'}`}
                  </div>
                </div>

                <div className="flex items-center gap-1.5">
                  {torchSupported && (
                    <button
                      onClick={toggleTorch}
                      className={`p-2.5 rounded-full backdrop-blur-md ${
                        torchOn ? 'bg-amber-400 text-slate-950' : 'bg-black/55 text-white'
                      }`}
                      title="Flashlight"
                    >
                      {torchOn ? <Zap className="w-4 h-4" /> : <ZapOff className="w-4 h-4" />}
                    </button>
                  )}
                  <button
                    onClick={() => {
                      if (lockedWord) {
                        setLockedWord(null);
                      } else {
                        setLivePaused((p) => !p);
                      }
                    }}
                    className="p-2.5 rounded-full bg-black/55 text-white backdrop-blur-md hover:bg-black/75"
                    title={livePaused ? 'Resume scanning' : 'Pause'}
                  >
                    {livePaused ? <Play className="w-4 h-4" /> : <Pause className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              {/* Focus Box Size Switcher */}
              <div className="absolute top-14 left-1/2 -translate-x-1/2 z-20 inline-flex p-0.5 rounded-full bg-black/50 backdrop-blur-md">
                {[
                  { id: 'word', label: 'Word' },
                  { id: 'line', label: 'Line' },
                  { id: 'para', label: 'Wide' }
                ].map((opt) => (
                  <button
                    key={opt.id}
                    onClick={() => setBoxSize(opt.id)}
                    className={`px-3 py-1 rounded-full text-[10px] font-bold transition-all ${
                      boxSize === opt.id ? 'bg-brand-500 text-white' : 'text-white/75'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>

              {/* Darkened vignette frame with active Focus Window */}
              <div
                className="pointer-events-none absolute z-10 rounded-2xl border-2 border-brand-400/90 shadow-[0_0_0_9999px_rgba(0,0,0,0.42)] transition-all duration-200"
                style={activeRoi}
              >
                {/* Corner brackets */}
                <div className="absolute -top-0.5 -left-0.5 w-6 h-6 border-t-4 border-l-4 border-white rounded-tl-xl" />
                <div className="absolute -top-0.5 -right-0.5 w-6 h-6 border-t-4 border-r-4 border-white rounded-tr-xl" />
                <div className="absolute -bottom-0.5 -left-0.5 w-6 h-6 border-b-4 border-l-4 border-white rounded-bl-xl" />
                <div className="absolute -bottom-0.5 -right-0.5 w-6 h-6 border-b-4 border-r-4 border-white rounded-br-xl" />

                {/* Live detected word highlight bounding boxes */}
                {detectedBoxes.map((b, i) => {
                  const isCenter =
                    detectedCenter && b.clean.toLowerCase() === detectedCenter.toLowerCase();
                  return (
                    <div
                      key={i}
                      className={`absolute rounded transition-all duration-150 ${
                        isCenter
                          ? 'bg-brand-500/35 border-2 border-white shadow-[0_0_16px_rgba(168,85,247,0.85)]'
                          : 'bg-white/10 border border-white/35'
                      }`}
                      style={{
                        left: `${b.normBox.left}%`,
                        top: `${b.normBox.top}%`,
                        width: `${b.normBox.width}%`,
                        height: `${b.normBox.height}%`
                      }}
                    />
                  );
                })}

                {/* Center crosshair target */}
                <div className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 flex items-center justify-center">
                  <div className="w-7 h-7 rounded-full border-2 border-white/90 shadow-lg flex items-center justify-center">
                    <div className="w-1.5 h-1.5 rounded-full bg-brand-300" />
                  </div>
                </div>

                {/* Live center word badge right on top of ROI */}
                {detectedCenter && (
                  <div className="absolute -top-8 left-1/2 -translate-x-1/2 px-3 py-1 rounded-full brand-gradient text-white text-xs font-extrabold shadow-lg whitespace-nowrap tracking-wide">
                    {detectedCenter}
                  </div>
                )}
              </div>

              {/* Bottom Live Floating Dictionary Card */}
              <div className="absolute bottom-3 inset-x-3 z-20 space-y-2">
                {/* Tappable nearby detected words strip */}
                {detectedBoxes.length > 1 && (
                  <div className="flex gap-1.5 overflow-x-auto no-scrollbar px-0.5">
                    {detectedBoxes.slice(0, 10).map((item, idx) => {
                      const active =
                        detectedCenter?.toLowerCase() === item.clean.toLowerCase();
                      return (
                        <button
                          key={`${item.clean}_${idx}`}
                          onClick={() => handleTapLiveWordChip(item.clean)}
                          className={`shrink-0 px-2.5 py-1 rounded-full text-[11px] font-bold backdrop-blur-md transition-all ${
                            active
                              ? 'brand-gradient text-white shadow'
                              : 'bg-black/55 text-white/90 border border-white/15'
                          }`}
                        >
                          {item.clean}
                        </button>
                      );
                    })}
                  </div>
                )}

                {/* Instant Meaning Card */}
                <div className="rounded-3xl bg-white/95 dark:bg-[#151526]/95 backdrop-blur-xl border border-white/40 dark:border-slate-700/70 shadow-2xl p-4">
                  {!liveCard && !liveCardLoading ? (
                    <div className="flex items-center gap-3 text-slate-600 dark:text-slate-300 py-1">
                      <Crosshair className="w-5 h-5 text-brand-600 dark:text-brand-400 shrink-0 animate-pulse" />
                      <div className="text-xs sm:text-sm font-medium">
                        {!engineReady
                          ? 'Preparing live word lens engine — ek baar load hone ke baad instant chalega...'
                          : 'Hold the center circle over any printed English word...'}
                      </div>
                    </div>
                  ) : (
                    <div>
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <div className="flex items-center gap-2 flex-wrap">
                            <h3 className="text-xl font-extrabold text-slate-900 dark:text-white leading-tight truncate">
                              {liveCard?.word || detectedCenter}
                            </h3>
                            {liveCard?.syllables && liveCard.syllables !== liveCard.word && (
                              <span className="text-xs font-semibold text-brand-600 dark:text-brand-400">
                                {liveCard.syllables}
                              </span>
                            )}
                            {liveCardLoading && (
                              <Loader2 className="w-3.5 h-3.5 text-brand-500 animate-spin" />
                            )}
                          </div>

                          {liveCard?.hindiMeaning && (
                            <div className="font-deva text-base font-bold text-fuchsia-700 dark:text-fuchsia-300 mt-0.5 line-clamp-1">
                              {liveCard.hindiMeaning}
                            </div>
                          )}
                        </div>

                        <div className="flex items-center gap-1 shrink-0">
                          <button
                            onClick={() => {
                              setLockedWord(lockedWord ? null : liveCard?.word || detectedCenter);
                              if (!lockedWord && liveCard?.word) {
                                // User explicitly locked this word to inspect it
                                onLookupWord(liveCard.word, {
                                  source: 'camera',
                                  contextSentence: liveCard.contextSentence || detectedContext || '',
                                  forceFree: true,
                                  recordHistory: true
                                }).catch(() => {});
                              }
                            }}
                            className={`p-2 rounded-xl transition-colors ${
                              lockedWord
                                ? 'bg-sky-100 text-sky-700 dark:bg-sky-500/25 dark:text-sky-300'
                                : 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300'
                            }`}
                            title={lockedWord ? 'Unlock live scan' : 'Lock this word'}
                          >
                            {lockedWord ? <Lock className="w-4 h-4" /> : <Unlock className="w-4 h-4" />}
                          </button>

                          {liveCard && (
                            <>
                              <button
                                onClick={() => speakText(liveCard.word, { lang: 'en-US', audioUrl: liveCard.audioUrl })}
                                className="p-2 rounded-xl bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300"
                                title="Pronounce"
                              >
                                <Volume2 className="w-4 h-4" />
                              </button>
                              <button
                                onClick={() => onQuickSave(liveCard)}
                                className={`p-2 rounded-xl transition-colors ${
                                  isLiveCardSaved
                                    ? 'bg-brand-600 text-white'
                                    : 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300'
                                }`}
                                title={isLiveCardSaved ? 'Saved' : 'Save word'}
                              >
                                {isLiveCardSaved ? <BookmarkCheck className="w-4 h-4" /> : <Bookmark className="w-4 h-4" />}
                              </button>
                            </>
                          )}
                        </div>
                      </div>

                      {liveCard?.quickTake && (
                        <p className="text-xs text-slate-600 dark:text-slate-300 mt-1.5 line-clamp-2 leading-relaxed">
                          {liveCard.quickTake}
                        </p>
                      )}

                      {liveCard && (
                        <div className="flex items-center justify-between gap-2 mt-3 pt-2.5 border-t border-slate-200/70 dark:border-slate-700/70">
                          <span className="text-[10px] font-semibold text-slate-400 truncate">
                            {lockedWord ? '🔒 Locked — tap Unlock to resume' : 'Tap any word chip above or Lock to freeze'}
                          </span>
                          <button
                            onClick={() => {
                              stopCamera();
                              onOpenFullWord(liveCard);
                            }}
                            className="shrink-0 inline-flex items-center gap-1 px-3 py-1.5 rounded-full text-xs font-bold brand-gradient text-white shadow-sm"
                          >
                            Full Meaning <ExternalLink className="w-3 h-3" />
                          </button>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              </div>
            </div>
          )}
        </div>
      )}

      {/* ========== TAB 2: PHOTO / GALLERY SCAN ========== */}
      {tab === 'photo' && (
        <div className="rounded-3xl bg-white dark:bg-[#151526] border border-slate-200/80 dark:border-slate-800/80 shadow-card dark:shadow-card-dark p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              Photo OCR Engine
            </span>
            <div className="inline-flex p-1 rounded-2xl bg-slate-200/70 dark:bg-slate-800/80">
              <button
                onClick={() => setPhotoEngine('local')}
                className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all ${
                  photoEngine === 'local'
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
                  setPhotoEngine('ai');
                }}
                className={`inline-flex items-center gap-1 px-3 py-1.5 rounded-xl text-xs font-bold transition-all ${
                  photoEngine === 'ai'
                    ? 'brand-gradient text-white shadow-sm'
                    : 'text-slate-500 dark:text-slate-400'
                }`}
              >
                <Sparkles className="w-3 h-3" /> AI Vision
              </button>
            </div>
          </div>

          <button
            onClick={() => fileInputRef.current?.click()}
            className="w-full py-8 px-4 rounded-2xl border-2 border-dashed border-brand-300 dark:border-brand-700 bg-brand-50/50 dark:bg-brand-500/5 hover:bg-brand-50 dark:hover:bg-brand-500/10 transition-colors flex flex-col items-center justify-center gap-2"
          >
            <Upload className="w-8 h-8 text-brand-600 dark:text-brand-400" />
            <div className="font-bold text-sm text-slate-900 dark:text-white">
              Upload screenshot or full book page
            </div>
            <div className="text-xs text-slate-500 dark:text-slate-400">
              Best for dense full pages, PDFs, or Hindi+English pages (with AI Vision)
            </div>
          </button>

          <input
            ref={fileInputRef}
            type="file"
            accept="image/*"
            onChange={handleFileChange}
            className="hidden"
          />

          {imagePreview && (
            <div className="relative rounded-2xl overflow-hidden border border-slate-200 dark:border-slate-700 bg-slate-950/5">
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
                className="absolute top-3 right-3 p-2 rounded-full bg-slate-900/70 text-white"
              >
                <X className="w-4 h-4" />
              </button>
              {!scanning && (
                <button
                  onClick={() => executePhotoScan(imagePreview)}
                  className="absolute bottom-3 right-3 inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-slate-900/75 text-white text-xs font-bold backdrop-blur-md"
                >
                  <RotateCcw className="w-3.5 h-3.5" /> Re-scan
                </button>
              )}
            </div>
          )}

          {scanning && (
            <div className="p-4 rounded-2xl brand-gradient-soft border border-brand-200/70 dark:border-brand-500/30">
              <div className="flex items-center gap-3 mb-2">
                <Loader2 className="w-5 h-5 text-brand-600 animate-spin" />
                <span className="text-sm font-bold text-slate-800 dark:text-white">
                  {progress.status || 'Reading text...'}
                </span>
                <span className="ml-auto text-xs font-bold text-brand-600">
                  {Math.round((progress.progress || 0) * 100)}%
                </span>
              </div>
              <div className="h-2 rounded-full bg-white/70 dark:bg-slate-800 overflow-hidden">
                <div
                  className="h-full brand-gradient transition-all duration-200 rounded-full"
                  style={{ width: `${Math.max(6, Math.round((progress.progress || 0) * 100))}%` }}
                />
              </div>
            </div>
          )}

          {scanError && (
            <div className="p-3.5 rounded-2xl bg-rose-50 dark:bg-rose-500/15 border border-rose-200 dark:border-rose-500/30 text-rose-700 dark:text-rose-300 text-xs font-medium flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{scanError}</span>
            </div>
          )}
        </div>
      )}

      {/* ========== TAB 3: PASTE / SAMPLE READER ========== */}
      {tab === 'text' && (
        <div className="rounded-3xl bg-white dark:bg-[#151526] border border-slate-200/80 dark:border-slate-800/80 shadow-card dark:shadow-card-dark p-5 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <label className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              Paste any paragraph or article
            </label>
            <button
              onClick={loadSamplePage}
              className="text-xs font-bold text-brand-600 dark:text-brand-400 hover:underline"
            >
              Load Sample Page
            </button>
          </div>
          <textarea
            value={manualText}
            onChange={(e) => setManualText(e.target.value)}
            rows={4}
            placeholder="Paste English or Hindi text from any novel, article, or PDF — every word becomes tappable!"
            className="w-full px-3.5 py-2.5 rounded-2xl text-sm bg-slate-100 dark:bg-slate-800 border border-transparent focus:border-brand-500 outline-none text-slate-900 dark:text-white resize-none"
          />
          <button
            onClick={loadManualParagraph}
            disabled={!manualText.trim()}
            className="px-5 py-2.5 rounded-xl text-xs font-bold brand-gradient text-white disabled:opacity-40"
          >
            Make Every Word Tappable
          </button>
        </div>
      )}

      {/* Interactive Tap-to-Define Overlay Result (for Photo & Paste modes) */}
      {tab !== 'live' && ocrResult && tokenizedLines.length > 0 && (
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
        </div>
      )}

      {/* Bottom Sheet Word Meaning Preview (Photo/Paste) */}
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
