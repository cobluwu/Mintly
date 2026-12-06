import React, { useCallback, useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  AlertCircle,
  CameraOff,
  CheckCircle2,
  Image as ImageIcon,
  QrCode,
  RefreshCw,
  ShieldAlert,
  Sparkles,
  X,
} from 'lucide-react';
import jsQR from 'jsqr';
import type { LanguageCode } from '../shared/types';
import { SPRING_BOUNCY, triggerHaptic } from '../shared/motion';
import {
  DEMO_SCANNER_QR_SAMPLES,
  parseAndValidateUpiQr,
  type ValidatedUpiQrPayload,
} from '../lib/upiScanner';

// Note: Browser camera access via `navigator.mediaDevices.getUserMedia` requires a
// secure context (HTTPS in production, or localhost during local development).
// In unsecured HTTP previews, camera access is blocked by the browser and Mintly
// cleanly falls back to gallery QR upload and Demo QR payloads.

type CameraStatus = 'initializing' | 'live' | 'denied' | 'no_camera';

interface BarcodeDetectorLike {
  detect: (source: ImageBitmapSource) => Promise<Array<{ rawValue?: string }>>;
}

interface BarcodeDetectorConstructor {
  new (options?: { formats?: string[] }): BarcodeDetectorLike;
}

interface QrScannerOverlayProps {
  open: boolean;
  language: LanguageCode;
  onClose: () => void;
  onScanSuccess: (payload: ValidatedUpiQrPayload) => void;
}

const MAX_LIVE_SCAN_WIDTH = 480;
const MAX_GALLERY_DECODE_DIM = 1024;
const SCAN_INTERVAL_MS = 200;

function createNativeBarcodeDetector(): BarcodeDetectorLike | null {
  if (typeof window === 'undefined' || !('BarcodeDetector' in window)) {
    return null;
  }
  try {
    const DetectorCtor = (
      window as unknown as { BarcodeDetector?: BarcodeDetectorConstructor }
    ).BarcodeDetector;
    if (!DetectorCtor) return null;
    return new DetectorCtor({ formats: ['qr_code'] });
  } catch {
    return null;
  }
}

export const QrScannerOverlay: React.FC<QrScannerOverlayProps> = ({
  open,
  language,
  onClose,
  onScanSuccess,
}) => {
  const isHinglish = language === 'hinglish';

  const [cameraStatus, setCameraStatus] = useState<CameraStatus>('initializing');
  const [scanError, setScanError] = useState<string | null>(null);
  const [decodeSuccess, setDecodeSuccess] = useState(false);
  const [successPayeeName, setSuccessPayeeName] = useState<string | null>(null);
  const [demoTrayOpen, setDemoTrayOpen] = useState(false);
  const [decodingGallery, setDecodingGallery] = useState(false);

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const detectorRef = useRef<BarcodeDetectorLike | null>(null);
  const scanBusyRef = useRef(false);
  const lockedRef = useRef(false);
  const handoffTimerRef = useRef<number | null>(null);

  const stopCameraStream = useCallback(() => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => {
        try {
          track.stop();
        } catch {
          // Ignore track stop errors on already-ended tracks
        }
      });
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
  }, []);

  const clearPendingHandoff = useCallback(() => {
    if (handoffTimerRef.current !== null) {
      window.clearTimeout(handoffTimerRef.current);
      handoffTimerRef.current = null;
    }
  }, []);

  const handleRawQrValue = useCallback(
    (rawText: string) => {
      if (lockedRef.current) return;
      const result = parseAndValidateUpiQr(rawText);

      if (!result.ok) {
        lockedRef.current = true;
        setDemoTrayOpen(false);
        setScanError(isHinglish ? result.messageHinglish : result.message);
        triggerHaptic([18, 35, 18]);
        return;
      }

      lockedRef.current = true;
      setScanError(null);
      setDemoTrayOpen(false);
      setSuccessPayeeName(result.payload.pn);
      setDecodeSuccess(true);

      if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
        try {
          navigator.vibrate([15, 30, 20]);
        } catch {
          // Ignore vibration errors in restricted browsers
        }
      }
      triggerHaptic([15, 30, 20]);

      stopCameraStream();
      clearPendingHandoff();
      handoffTimerRef.current = window.setTimeout(() => {
        onScanSuccess(result.payload);
      }, 320);
    },
    [clearPendingHandoff, isHinglish, onScanSuccess, stopCameraStream]
  );

  // Manage camera lifecycle whenever overlay opens/closes
  useEffect(() => {
    if (!open) {
      stopCameraStream();
      clearPendingHandoff();
      lockedRef.current = false;
      setDecodeSuccess(false);
      setSuccessPayeeName(null);
      setScanError(null);
      setDemoTrayOpen(false);
      setCameraStatus('initializing');
      return;
    }

    let cancelled = false;
    lockedRef.current = false;
    setDecodeSuccess(false);
    setSuccessPayeeName(null);
    setScanError(null);
    setDemoTrayOpen(false);
    setCameraStatus('initializing');
    detectorRef.current = createNativeBarcodeDetector();

    const startCamera = async () => {
      if (
        typeof navigator === 'undefined' ||
        !navigator.mediaDevices ||
        typeof navigator.mediaDevices.getUserMedia !== 'function'
      ) {
        if (!cancelled) setCameraStatus('no_camera');
        return;
      }

      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: { ideal: 'environment' } },
          audio: false,
        });

        if (cancelled) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }

        streamRef.current = stream;
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          await videoRef.current.play().catch(() => {});
        }
        if (!cancelled) {
          setCameraStatus('live');
        }
      } catch (err) {
        if (cancelled) return;
        const name = (err as DOMException | undefined)?.name || '';
        if (name === 'NotAllowedError' || name === 'PermissionDeniedError' || name === 'SecurityError') {
          setCameraStatus('denied');
        } else {
          setCameraStatus('no_camera');
        }
      }
    };

    void startCamera();

    return () => {
      cancelled = true;
      stopCameraStream();
      clearPendingHandoff();
    };
  }, [clearPendingHandoff, open, stopCameraStream]);

  // Periodic QR decode loop while live camera is active (~200ms on downscaled canvas)
  useEffect(() => {
    if (!open || cameraStatus !== 'live' || scanError || decodeSuccess) return;

    const intervalId = window.setInterval(async () => {
      if (scanBusyRef.current || lockedRef.current) return;
      const video = videoRef.current;
      if (!video || video.readyState < 2 || video.videoWidth === 0 || video.videoHeight === 0) {
        return;
      }

      scanBusyRef.current = true;
      try {
        // Prepare downscaled offscreen canvas (~480px max width) so CPU stays low
        let canvas = canvasRef.current;
        if (!canvas) {
          canvas = document.createElement('canvas');
          canvasRef.current = canvas;
        }
        const scale = Math.min(1, MAX_LIVE_SCAN_WIDTH / video.videoWidth);
        const targetW = Math.max(1, Math.round(video.videoWidth * scale));
        const targetH = Math.max(1, Math.round(video.videoHeight * scale));
        if (canvas.width !== targetW || canvas.height !== targetH) {
          canvas.width = targetW;
          canvas.height = targetH;
        }
        const ctx = canvas.getContext('2d', { willReadFrequently: true });
        if (!ctx) return;
        ctx.drawImage(video, 0, 0, targetW, targetH);

        // 1) Try native BarcodeDetector first when supported
        const detector = detectorRef.current;
        if (detector) {
          try {
            const barcodes = await detector.detect(canvas);
            const raw = barcodes.find((b) => typeof b.rawValue === 'string' && b.rawValue.trim())
              ?.rawValue;
            if (raw) {
              handleRawQrValue(raw);
              return;
            }
          } catch {
            // Fall through to jsQR if native detector fails on a frame
          }
        }

        // 2) Fallback: jsQR on downscaled canvas ImageData
        const imageData = ctx.getImageData(0, 0, targetW, targetH);
        const decoded = jsQR(imageData.data, targetW, targetH, {
          inversionAttempts: 'dontInvert',
        });
        if (decoded?.data) {
          handleRawQrValue(decoded.data);
        }
      } finally {
        scanBusyRef.current = false;
      }
    }, SCAN_INTERVAL_MS);

    return () => {
      window.clearInterval(intervalId);
      scanBusyRef.current = false;
    };
  }, [cameraStatus, decodeSuccess, handleRawQrValue, open, scanError]);

  // Escape key closes scanner
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose, open]);

  const handleGalleryFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    // Reset input value so picking the same image twice still fires onChange
    e.target.value = '';
    if (!file) return;

    setDecodingGallery(true);
    setScanError(null);
    setDemoTrayOpen(false);
    lockedRef.current = false;

    try {
      const objectUrl = URL.createObjectURL(file);
      try {
        const img = await new Promise<HTMLImageElement>((resolve, reject) => {
          const el = new Image();
          el.onload = () => resolve(el);
          el.onerror = () => reject(new Error('Image load failed'));
          el.src = objectUrl;
        });

        const scale = Math.min(
          1,
          MAX_GALLERY_DECODE_DIM / Math.max(img.naturalWidth || 1, img.naturalHeight || 1)
        );
        const width = Math.max(1, Math.round((img.naturalWidth || 1) * scale));
        const height = Math.max(1, Math.round((img.naturalHeight || 1) * scale));

        const offscreen = document.createElement('canvas');
        offscreen.width = width;
        offscreen.height = height;
        const ctx = offscreen.getContext('2d', { willReadFrequently: true });
        if (!ctx) {
          throw new Error('Canvas unavailable');
        }
        ctx.drawImage(img, 0, 0, width, height);

        let decodedText: string | null = null;

        const detector = detectorRef.current ?? createNativeBarcodeDetector();
        if (detector) {
          try {
            const found = await detector.detect(offscreen);
            const raw = found.find((b) => typeof b.rawValue === 'string' && b.rawValue.trim())
              ?.rawValue;
            if (raw) decodedText = raw;
          } catch {
            // Fall through to jsQR
          }
        }

        if (!decodedText) {
          const imageData = ctx.getImageData(0, 0, width, height);
          const result = jsQR(imageData.data, width, height, {
            inversionAttempts: 'attemptBoth',
          });
          if (result?.data) {
            decodedText = result.data;
          }
        }

        if (!decodedText) {
          lockedRef.current = true;
          setScanError(
            isHinglish
              ? 'Is photo mein koi QR code nahi mila'
              : 'No QR code found in this image'
          );
          triggerHaptic([18, 35, 18]);
          return;
        }

        handleRawQrValue(decodedText);
      } finally {
        URL.revokeObjectURL(objectUrl);
      }
    } catch {
      lockedRef.current = true;
      setScanError(
        isHinglish
          ? 'Photo padhne mein dikkat aayi — doosri image try karo'
          : 'Could not read that image — try another QR screenshot'
      );
    } finally {
      setDecodingGallery(false);
    }
  };

  const handleTryAgain = () => {
    triggerHaptic(8);
    lockedRef.current = false;
    setScanError(null);
    setDecodeSuccess(false);
    setSuccessPayeeName(null);
  };

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          role="dialog"
          aria-modal="true"
          aria-label={isHinglish ? 'QR Scan & Pay' : 'Scan QR to Pay'}
          data-testid="qr-scanner-overlay"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.2 }}
          className="fixed inset-0 z-[70] bg-[#061515] text-white flex flex-col justify-between overflow-hidden select-none"
        >
          {/* Live rear camera feed behind dark scrim */}
          <video
            ref={videoRef}
            playsInline
            muted
            autoPlay
            aria-label="Live QR camera feed"
            className={`absolute inset-0 w-full h-full object-cover transition-opacity duration-300 ${
              cameraStatus === 'live' ? 'opacity-100' : 'opacity-0'
            }`}
          />

          {/* Ambient dark Mochi-toned scrim over video / fallback backdrop */}
          <div
            aria-hidden="true"
            className={`absolute inset-0 transition-colors duration-300 ${
              cameraStatus === 'live'
                ? 'bg-[#041111]/50'
                : 'bg-[radial-gradient(circle_at_25%_20%,rgba(169,214,184,0.18),transparent_48%),radial-gradient(circle_at_80%_78%,rgba(139,205,174,0.12),transparent_50%),linear-gradient(165deg,#071C1C_0%,#051212_100%)]'
            }`}
          />

          {/* Hidden file input for gallery QR decoding */}
          <input
            ref={fileInputRef}
            type="file"
            accept="image/*"
            onChange={handleGalleryFileChange}
            className="hidden"
            data-testid="scanner-gallery-input"
          />

          {/* Top Bar: Close (left), Title (center), spacer (right) */}
          <header className="relative z-20 flex items-center justify-between px-4 pt-5 pb-3 max-w-[430px] w-full mx-auto">
            <motion.button
              type="button"
              whileTap={{ scale: 0.94 }}
              transition={SPRING_BOUNCY}
              onClick={() => {
                triggerHaptic(8);
                onClose();
              }}
              aria-label="Close scanner"
              data-testid="scanner-close-btn"
              className="min-h-[44px] min-w-[44px] rounded-full bg-white/12 hover:bg-white/20 backdrop-blur-xl border border-white/15 flex items-center justify-center text-white cursor-pointer"
            >
              <X className="w-5 h-5" />
            </motion.button>

            <span className="font-display text-base font-medium tracking-[-0.02em] text-white">
              {isHinglish ? 'Scan & Pay' : 'Scan to Pay'}
            </span>

            <span className="w-11 h-11 shrink-0" aria-hidden="true" />
          </header>

          {/* Center Viewfinder Stage */}
          <main className="relative z-20 flex-1 flex flex-col items-center justify-center px-6 max-w-[430px] w-full mx-auto">
            {/* Rounded Square Scan Frame with Animated Glowing Corner Brackets */}
            <motion.div
              animate={
                decodeSuccess
                  ? { scale: [1, 0.94, 1.03, 1] }
                  : { scale: 1 }
              }
              transition={{ duration: 0.3, ease: [0.16, 1, 0.3, 1] }}
              className={`relative w-64 h-64 rounded-[28px] flex items-center justify-center transition-shadow duration-200 ${
                decodeSuccess
                  ? 'shadow-[0_0_0_2px_rgba(169,214,184,0.85),0_0_48px_rgba(116,225,176,0.55)] bg-[#A9D6B8]/15'
                  : 'shadow-[0_0_0_1px_rgba(255,255,255,0.12),0_0_40px_rgba(169,214,184,0.18)] bg-black/15'
              }`}
            >
              {/* 4 Animated Glowing Corner Brackets */}
              {(
                [
                  'top-0 left-0 border-t-[3.5px] border-l-[3.5px] rounded-tl-[26px]',
                  'top-0 right-0 border-t-[3.5px] border-r-[3.5px] rounded-tr-[26px]',
                  'bottom-0 left-0 border-b-[3.5px] border-l-[3.5px] rounded-bl-[26px]',
                  'bottom-0 right-0 border-b-[3.5px] border-r-[3.5px] rounded-br-[26px]',
                ] as const
              ).map((posClass, idx) => (
                <motion.span
                  key={idx}
                  aria-hidden="true"
                  animate={
                    decodeSuccess
                      ? {
                          opacity: 1,
                          borderColor: '#7BE3B5',
                          filter: 'drop-shadow(0 0 14px rgba(123,227,181,0.95))',
                        }
                      : {
                          opacity: [0.75, 1, 0.75],
                          borderColor: '#A9D6B8',
                          filter: [
                            'drop-shadow(0 0 6px rgba(169,214,184,0.45))',
                            'drop-shadow(0 0 12px rgba(169,214,184,0.85))',
                            'drop-shadow(0 0 6px rgba(169,214,184,0.45))',
                          ],
                        }
                  }
                  transition={
                    decodeSuccess
                      ? { duration: 0.22 }
                      : { duration: 2.2, repeat: Infinity, ease: 'easeInOut' }
                  }
                  className={`absolute w-9 h-9 pointer-events-none ${posClass}`}
                />
              ))}

              {/* Subtle Laser Line while Live Camera is Scanning */}
              {cameraStatus === 'live' && !scanError && !decodeSuccess && (
                <motion.div
                  aria-hidden="true"
                  animate={{ top: ['14%', '86%', '14%'] }}
                  transition={{ duration: 2.4, repeat: Infinity, ease: 'easeInOut' }}
                  className="absolute left-5 right-5 h-[2px] rounded-full bg-gradient-to-r from-transparent via-[#A9D6B8] to-transparent shadow-[0_0_14px_rgba(169,214,184,0.85)]"
                />
              )}

              {/* Success Snap Overlay inside Frame */}
              <AnimatePresence>
                {decodeSuccess && (
                  <motion.div
                    initial={{ scale: 0.78, opacity: 0 }}
                    animate={{ scale: 1, opacity: 1 }}
                    exit={{ opacity: 0 }}
                    transition={SPRING_BOUNCY}
                    className="flex flex-col items-center justify-center gap-2 text-center px-4"
                  >
                    <span className="w-12 h-12 rounded-full bg-[#A9D6B8]/25 border border-[#A9D6B8]/70 flex items-center justify-center shadow-[0_0_24px_rgba(169,214,184,0.55)]">
                      <CheckCircle2 className="w-6 h-6 text-[#A9D6B8]" />
                    </span>
                    <p className="text-sm font-medium text-white truncate max-w-[200px]">
                      {successPayeeName || 'QR Verified'}
                    </p>
                  </motion.div>
                )}
              </AnimatePresence>

              {/* Permission Denied or No Camera Fallback Inside Frame */}
              {!decodeSuccess && (cameraStatus === 'denied' || cameraStatus === 'no_camera') && (
                <div
                  data-testid={`scanner-state-${cameraStatus}`}
                  className="px-5 text-center space-y-2.5"
                >
                  <span className="w-11 h-11 mx-auto rounded-full bg-white/10 border border-white/15 flex items-center justify-center text-[#A9D6B8]">
                    {cameraStatus === 'denied' ? (
                      <ShieldAlert className="w-5 h-5" />
                    ) : (
                      <CameraOff className="w-5 h-5" />
                    )}
                  </span>
                  <div className="space-y-1">
                    <p className="text-sm font-medium text-white">
                      {cameraStatus === 'denied'
                        ? isHinglish
                          ? 'Camera permission off hai'
                          : 'Camera access blocked'
                        : isHinglish
                          ? 'Camera available nahi hai'
                          : 'No camera detected'}
                    </p>
                    <p className="text-xs text-white/70 leading-relaxed">
                      {cameraStatus === 'denied'
                        ? isHinglish
                          ? 'Gallery se QR screenshot chuno ya Demo QR test karo.'
                          : 'Pick a QR screenshot from your gallery or try a Demo QR below.'
                        : isHinglish
                          ? 'Gallery se QR photo upload karo ya Demo QR try karo.'
                          : 'Upload a QR image from your gallery or load a Demo QR below.'}
                    </p>
                  </div>
                </div>
              )}

              {/* Initializing Spinner */}
              {!decodeSuccess && cameraStatus === 'initializing' && (
                <div className="flex flex-col items-center gap-2 text-white/75">
                  <QrCode className="w-7 h-7 text-[#A9D6B8] animate-pulse" />
                  <span className="text-xs font-medium">
                    {isHinglish ? 'Camera shuru ho raha hai...' : 'Starting camera...'}
                  </span>
                </div>
              )}
            </motion.div>

            {/* Caption beneath viewfinder when camera is live */}
            {cameraStatus === 'live' && !scanError && !decodeSuccess && (
              <p className="mt-5 text-xs text-white/75 text-center">
                {isHinglish
                  ? 'Kisi bhi UPI QR ko frame ke andar rakho'
                  : 'Align any UPI QR code inside the frame'}
              </p>
            )}

            {/* Friendly Error Card with Try Again button (Non-UPI QR, bad amount, unreadable image) */}
            <AnimatePresence>
              {scanError && (
                <motion.div
                  role="alert"
                  data-testid="scanner-error-card"
                  initial={{ opacity: 0, y: 12, scale: 0.96 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  exit={{ opacity: 0, y: 8, scale: 0.96 }}
                  transition={SPRING_BOUNCY}
                  className="mt-5 w-full max-w-[330px] rounded-[24px] bg-[#142928]/95 backdrop-blur-2xl border border-[#F28C7D]/40 p-4 shadow-[0_18px_40px_rgba(0,0,0,0.45)] flex flex-col items-center gap-3 text-center"
                >
                  <div className="flex items-center gap-2 text-[#F7B2A7]">
                    <AlertCircle className="w-4 h-4 shrink-0" />
                    <span className="text-xs font-medium leading-snug">{scanError}</span>
                  </div>
                  <motion.button
                    type="button"
                    whileTap={{ scale: 0.96 }}
                    transition={SPRING_BOUNCY}
                    onClick={handleTryAgain}
                    data-testid="scanner-try-again"
                    className="min-h-[40px] px-5 rounded-full bg-white text-[#0E2B2B] text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <RefreshCw className="w-3.5 h-3.5" />
                    <span>{isHinglish ? 'Phir try karo' : 'Try again'}</span>
                  </motion.button>
                </motion.div>
              )}
            </AnimatePresence>
          </main>

          {/* Bottom Action Dock: Demo QR Drawer + Gallery & Demo Buttons */}
          <footer className="relative z-20 px-5 pb-7 pt-3 max-w-[430px] w-full mx-auto space-y-3">
            {/* Compact Demo QR Sample Picker Drawer */}
            <AnimatePresence>
              {demoTrayOpen && (
                <motion.div
                  data-testid="scanner-demo-tray"
                  initial={{ opacity: 0, y: 14, scale: 0.97 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  exit={{ opacity: 0, y: 10, scale: 0.97 }}
                  transition={SPRING_BOUNCY}
                  className="rounded-[26px] bg-[#0D2221]/92 backdrop-blur-2xl border border-white/15 p-3 shadow-[0_20px_48px_rgba(0,0,0,0.5)] space-y-2"
                >
                  <div className="flex items-center justify-between px-1.5">
                    <span className="text-[11px] font-medium uppercase tracking-wider text-[#A9D6B8]">
                      {isHinglish ? 'Demo QR Chuno' : 'Pick a Demo QR'}
                    </span>
                    <button
                      type="button"
                      onClick={() => setDemoTrayOpen(false)}
                      aria-label="Close demo QR list"
                      className="text-white/60 hover:text-white text-xs px-1.5 py-0.5 cursor-pointer"
                    >
                      {isHinglish ? 'Band karo' : 'Close'}
                    </button>
                  </div>

                  <div className="space-y-1.5">
                    {DEMO_SCANNER_QR_SAMPLES.map((sample) => (
                      <motion.button
                        key={sample.id}
                        type="button"
                        whileTap={{ scale: 0.98 }}
                        transition={SPRING_BOUNCY}
                        data-testid={`demo-qr-${sample.id}`}
                        onClick={() => {
                          lockedRef.current = false;
                          handleRawQrValue(sample.uri);
                        }}
                        className="w-full min-h-[46px] px-3.5 py-2 rounded-2xl bg-white/[0.07] hover:bg-white/[0.14] border border-white/10 text-left flex items-center justify-between gap-2 cursor-pointer transition-colors"
                      >
                        <div className="min-w-0">
                          <p className="text-xs font-medium text-white truncate">
                            {sample.label}
                          </p>
                          <p className="text-[11px] text-white/60 truncate">
                            {sample.subtitle}
                          </p>
                        </div>
                        <QrCode className="w-4 h-4 text-[#A9D6B8] shrink-0" />
                      </motion.button>
                    ))}
                  </div>
                </motion.div>
              )}
            </AnimatePresence>

            {/* Primary Bottom Controls: Pick QR from gallery + Demo QR */}
            <div className="grid grid-cols-2 gap-2.5">
              <motion.button
                type="button"
                whileTap={{ scale: 0.96 }}
                transition={SPRING_BOUNCY}
                disabled={decodingGallery}
                data-testid="scanner-gallery-btn"
                onClick={() => {
                  triggerHaptic(8);
                  fileInputRef.current?.click();
                }}
                className={`min-h-[48px] px-3.5 rounded-full text-xs font-medium inline-flex items-center justify-center gap-2 cursor-pointer transition-colors ${
                  cameraStatus === 'denied' || cameraStatus === 'no_camera'
                    ? 'bg-[#A9D6B8] hover:bg-[#95CAA7] text-[#0E2B2B] shadow-[0_10px_24px_-8px_rgba(169,214,184,0.65)]'
                    : 'bg-white/14 hover:bg-white/22 backdrop-blur-xl border border-white/18 text-white'
                }`}
              >
                <ImageIcon className="w-4 h-4 shrink-0" />
                <span className="truncate">
                  {decodingGallery
                    ? isHinglish
                      ? 'Padh raha hai...'
                      : 'Reading QR...'
                    : isHinglish
                      ? 'Gallery se QR'
                      : 'Pick QR from gallery'}
                </span>
              </motion.button>

              <motion.button
                type="button"
                whileTap={{ scale: 0.96 }}
                transition={SPRING_BOUNCY}
                data-testid="scanner-demo-qr-btn"
                onClick={() => {
                  triggerHaptic(8);
                  setScanError(null);
                  lockedRef.current = false;
                  setDemoTrayOpen((prev) => !prev);
                }}
                className={`min-h-[48px] px-3.5 rounded-full text-xs font-medium inline-flex items-center justify-center gap-2 cursor-pointer transition-colors ${
                  demoTrayOpen
                    ? 'bg-white text-[#0E2B2B]'
                    : 'bg-white/14 hover:bg-white/22 backdrop-blur-xl border border-white/18 text-white'
                }`}
              >
                <Sparkles className="w-4 h-4 shrink-0 text-[#A9D6B8]" />
                <span className="truncate">Demo QR</span>
              </motion.button>
            </div>
          </footer>
        </motion.div>
      )}
    </AnimatePresence>
  );
};
