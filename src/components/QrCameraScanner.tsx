import { useCallback, useEffect, useRef, useState, type ChangeEvent } from 'react';
import jsQR from 'jsqr';
import { Camera, ImageUp, RefreshCw, ShieldAlert } from 'lucide-react';
import { parseScannedQrPayload, type QRBeacon } from '../campus/qrDispatch';

export interface QrCameraScannerProps {
  onScanBeacon: (beacon: QRBeacon) => void;
  onSwitchToManual?: () => void;
}

type CameraStatus = 'starting' | 'active' | 'denied' | 'unsupported';

/**
 * Lightweight zero-3D camera QR scanner powered by getUserMedia + jsQR.
 * Uses a detached offscreen canvas in memory so zero WebGL/DOM canvases are mounted,
 * and includes a 1-tap photo QR fallback for devices without live camera access.
 */
export function QrCameraScanner({
  onScanBeacon,
  onSwitchToManual,
}: QrCameraScannerProps) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const rafRef = useRef<number | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const scanLockedRef = useRef<boolean>(false);
  const lastDecodeMsRef = useRef<number>(0);

  const [cameraStatus, setCameraStatus] = useState<CameraStatus>('starting');
  const [scanNotice, setScanNotice] = useState<string | null>(null);
  const [retryNonce, setRetryNonce] = useState(0);

  const stopCamera = useCallback(() => {
    if (rafRef.current !== null) {
      window.cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    if (streamRef.current) {
      for (const track of streamRef.current.getTracks()) {
        track.stop();
      }
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
  }, []);

  const handleDecodedText = useCallback(
    (rawText: string) => {
      if (scanLockedRef.current) return;
      const beacon = parseScannedQrPayload(rawText);
      if (beacon) {
        scanLockedRef.current = true;
        setScanNotice(null);
        stopCamera();
        onScanBeacon(beacon);
      } else {
        setScanNotice(
          'That QR code is not an Alliance campus corner beacon. Scan a floor corner QR placard.',
        );
      }
    },
    [onScanBeacon, stopCamera],
  );

  useEffect(() => {
    let cancelled = false;
    scanLockedRef.current = false;

    const startCamera = async () => {
      if (
        typeof navigator === 'undefined' ||
        !navigator.mediaDevices ||
        typeof navigator.mediaDevices.getUserMedia !== 'function'
      ) {
        setCameraStatus('unsupported');
        return;
      }

      setCameraStatus('starting');
      setScanNotice(null);

      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          video: {
            facingMode: { ideal: 'environment' },
            width: { ideal: 1280 },
            height: { ideal: 720 },
          },
          audio: false,
        });

        if (cancelled) {
          for (const track of stream.getTracks()) track.stop();
          return;
        }

        streamRef.current = stream;
        const video = videoRef.current;
        if (!video) return;

        video.srcObject = stream;
        video.setAttribute('playsinline', 'true');
        await video.play();

        if (cancelled) return;
        setCameraStatus('active');

        // Detached offscreen canvas in memory for frame decoding
        const offscreen = document.createElement('canvas');
        const ctx = offscreen.getContext('2d', { willReadFrequently: true });

        const tick = (now: number) => {
          if (cancelled || scanLockedRef.current) return;
          if (
            ctx &&
            video.readyState >= HTMLMediaElement.HAVE_ENOUGH_DATA &&
            video.videoWidth > 0 &&
            video.videoHeight > 0 &&
            now - lastDecodeMsRef.current >= 120
          ) {
            lastDecodeMsRef.current = now;
            // Downscale wide frames slightly for fast mobile decoding
            const maxDim = 640;
            const scale = Math.min(1, maxDim / Math.max(video.videoWidth, video.videoHeight));
            const w = Math.max(1, Math.round(video.videoWidth * scale));
            const h = Math.max(1, Math.round(video.videoHeight * scale));
            if (offscreen.width !== w || offscreen.height !== h) {
              offscreen.width = w;
              offscreen.height = h;
            }
            ctx.drawImage(video, 0, 0, w, h);
            const imageData = ctx.getImageData(0, 0, w, h);
            const result = jsQR(imageData.data, w, h, { inversionAttempts: 'dontInvert' });
            if (result?.data) {
              handleDecodedText(result.data);
              if (scanLockedRef.current) return;
            }
          }
          rafRef.current = window.requestAnimationFrame(tick);
        };

        rafRef.current = window.requestAnimationFrame(tick);
      } catch {
        if (!cancelled) {
          setCameraStatus('denied');
        }
      }
    };

    void startCamera();

    return () => {
      cancelled = true;
      stopCamera();
    };
  }, [handleDecodedText, retryNonce, stopCamera]);

  const handlePhotoUpload = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    setScanNotice(null);
    try {
      const bitmapUrl = URL.createObjectURL(file);
      const img = new Image();
      await new Promise<void>((resolve, reject) => {
        img.onload = () => resolve();
        img.onerror = () => reject(new Error('Could not load image'));
        img.src = bitmapUrl;
      });
      URL.revokeObjectURL(bitmapUrl);

      const offscreen = document.createElement('canvas');
      const maxDim = 1024;
      const scale = Math.min(1, maxDim / Math.max(img.naturalWidth, img.naturalHeight));
      const w = Math.max(1, Math.round(img.naturalWidth * scale));
      const h = Math.max(1, Math.round(img.naturalHeight * scale));
      offscreen.width = w;
      offscreen.height = h;
      const ctx = offscreen.getContext('2d', { willReadFrequently: true });
      if (!ctx) return;

      ctx.drawImage(img, 0, 0, w, h);
      const imageData = ctx.getImageData(0, 0, w, h);
      const decoded = jsQR(imageData.data, w, h, { inversionAttempts: 'attemptBoth' });
      if (decoded?.data) {
        handleDecodedText(decoded.data);
      } else {
        setScanNotice(
          'No QR code detected in that photo. Move closer to the corner placard and try again.',
        );
      }
    } catch {
      setScanNotice('Unable to read that image. Try capturing a clearer photo of the QR placard.');
    }
  };

  return (
    <div className="space-y-4" data-testid="qr-camera-scanner">
      {/* Camera Viewfinder Frame */}
      <div className="relative w-full aspect-[4/3] sm:aspect-[16/10] rounded-lg overflow-hidden bg-[#14171A] border border-[#DDD9D0]">
        <video
          ref={videoRef}
          muted
          playsInline
          autoPlay
          className={`w-full h-full object-cover transition-opacity duration-300 ${
            cameraStatus === 'active' ? 'opacity-100' : 'opacity-0'
          }`}
          aria-label="Live camera viewfinder for scanning floor corner QR code"
        />

        {/* Crisp Architectural Corner Reticle */}
        {cameraStatus === 'active' && (
          <div
            className="pointer-events-none absolute inset-0 flex items-center justify-center p-8"
            aria-hidden="true"
          >
            <div className="relative w-52 h-52 sm:w-56 sm:h-56">
              <span className="absolute top-0 left-0 w-7 h-7 border-t-[3px] border-l-[3px] border-white rounded-tl-sm" />
              <span className="absolute top-0 right-0 w-7 h-7 border-t-[3px] border-r-[3px] border-white rounded-tr-sm" />
              <span className="absolute bottom-0 left-0 w-7 h-7 border-b-[3px] border-l-[3px] border-white rounded-bl-sm" />
              <span className="absolute bottom-0 right-0 w-7 h-7 border-b-[3px] border-r-[3px] border-white rounded-br-sm" />
            </div>
          </div>
        )}

        {/* Starting / Fallback States */}
        {cameraStatus !== 'active' && (
          <div className="absolute inset-0 flex flex-col items-center justify-center p-6 text-center text-[#F7F6F3] space-y-3">
            <Camera className="w-8 h-8 text-[#D4D0C7]" aria-hidden="true" />
            <div className="space-y-1 max-w-xs">
              <div className="text-sm font-semibold">
                {cameraStatus === 'starting' && 'Opening rear camera...'}
                {cameraStatus === 'denied' && 'Camera access unavailable'}
                {cameraStatus === 'unsupported' && 'Live camera not available on this browser'}
              </div>
              <p className="text-xs text-[#C6C2B8] leading-relaxed">
                {cameraStatus === 'starting'
                  ? 'Point at any Alliance floor corner QR placard to auto-ping QRF Command.'
                  : 'Allow camera permission to scan directly, or upload a photo of the corner QR placard below.'}
              </p>
            </div>

            {(cameraStatus === 'denied' || cameraStatus === 'unsupported') && (
              <div className="flex flex-wrap items-center justify-center gap-2.5 pt-1">
                {cameraStatus === 'denied' && (
                  <button
                    type="button"
                    onClick={() => setRetryNonce((n) => n + 1)}
                    className="min-h-[44px] inline-flex items-center gap-2 px-4 py-2 rounded-md bg-white text-[#14171A] hover:bg-[#EFECE6] text-xs font-semibold transition-colors cursor-pointer"
                  >
                    <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Retry Camera</span>
                  </button>
                )}
                {onSwitchToManual && (
                  <button
                    type="button"
                    onClick={onSwitchToManual}
                    className="min-h-[44px] inline-flex items-center gap-2 px-4 py-2 rounded-md bg-[#B91C1C] hover:bg-[#991B1B] text-white text-xs font-semibold transition-colors cursor-pointer"
                  >
                    <span>Enter Location Manually</span>
                  </button>
                )}
              </div>
            )}
          </div>
        )}

        {/* Quiet bottom caption inside active viewfinder */}
        {cameraStatus === 'active' && (
          <div className="pointer-events-none absolute inset-x-0 bottom-0 px-4 py-2.5 bg-gradient-to-t from-black/75 to-transparent text-center">
            <span className="text-xs font-medium text-white">
              Align corner QR code inside the frame — QRF is pinged automatically
            </span>
          </div>
        )}
      </div>

      {/* Inline validation error if a non-campus QR was scanned */}
      {scanNotice && (
        <div
          role="alert"
          className="p-3.5 rounded-md bg-[#FEF2F2] border border-[#FECACA] text-[#7F1D1D] text-xs flex items-start gap-2.5"
        >
          <ShieldAlert className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
          <span>{scanNotice}</span>
        </div>
      )}

      {/* Photo QR Fallback + Native Camera Tip */}
      <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3 pt-1">
        <input
          ref={fileInputRef}
          type="file"
          accept="image/*"
          capture="environment"
          onChange={handlePhotoUpload}
          className="hidden"
          aria-label="Upload or capture photo of floor corner QR code"
        />
        <button
          type="button"
          onClick={() => fileInputRef.current?.click()}
          data-testid="qr-photo-upload-btn"
          className="min-h-[46px] inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-md border border-[#CCC7BC] bg-[#F7F6F3] hover:bg-[#EFECE6] text-sm font-medium text-[#14171A] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          <ImageUp className="w-4 h-4 text-[#525862]" aria-hidden="true" />
          <span>Scan QR from Photo</span>
        </button>

        <p className="text-xs text-[#525862] sm:text-right leading-snug">
          Or point your phone’s built-in Camera app at any floor corner QR placard to trigger
          instantly.
        </p>
      </div>
    </div>
  );
}
