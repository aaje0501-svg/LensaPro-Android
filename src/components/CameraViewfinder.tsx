import React, {useCallback, useEffect, useRef, useState} from 'react';
import {CameraOff, RefreshCw, Sun} from 'lucide-react';
import {CameraStatus} from '../hooks/useCamera';
import {getPreviewFilterCss} from '../lib/imageProcessor';
import {
  CameraHardwareCapabilities,
  CameraMode,
  CameraSettings,
  FocusPoint,
  WhiteBalancePreset,
} from '../types/camera';

interface CameraViewfinderProps {
  videoRef: React.RefObject<HTMLVideoElement | null>;
  status: CameraStatus;
  errorMessage: string;
  mode: CameraMode;
  facingMode: 'environment' | 'user';
  settings: CameraSettings;
  capabilities: CameraHardwareCapabilities | null;
  zoom: number;
  hardwareZoomApplied: number;
  ev: number;
  wb: WhiteBalancePreset;
  focusPoint: FocusPoint | null;
  tiltDeg: number | null;
  countdown: number | null;
  nightProgress: {current: number; total: number} | null;
  shutterFlash: boolean;
  screenFlashActive: boolean;
  onFocusChange: (point: FocusPoint) => void;
  onEvChange: (ev: number) => void;
  onZoomChange: (zoom: number) => void;
  onRetry: () => void;
}

export const CameraViewfinder: React.FC<CameraViewfinderProps> = ({
  videoRef,
  status,
  errorMessage,
  mode,
  facingMode,
  settings,
  capabilities,
  zoom,
  hardwareZoomApplied,
  ev,
  wb,
  focusPoint,
  tiltDeg,
  countdown,
  nightProgress,
  shutterFlash,
  screenFlashActive,
  onFocusChange,
  onEvChange,
  onZoomChange,
  onRetry,
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const pinchStartRef = useRef<{dist: number; zoom: number} | null>(null);
  const evDragRef = useRef<{startY: number; startEv: number} | null>(null);
  const [showReticle, setShowReticle] = useState(false);

  // Auto-hide focus reticle after 3.2s unless locked
  useEffect(() => {
    if (!focusPoint) {
      setShowReticle(false);
      return;
    }
    setShowReticle(true);
    if (focusPoint.locked) return;
    const t = window.setTimeout(() => setShowReticle(false), 3200);
    return () => window.clearTimeout(t);
  }, [focusPoint]);

  const handleTap = useCallback(
    (e: React.MouseEvent<HTMLDivElement>) => {
      if (status !== 'ready') return;
      const rect = containerRef.current?.getBoundingClientRect();
      if (!rect || rect.width === 0 || rect.height === 0) return;
      const x = Math.max(0.06, Math.min(0.94, (e.clientX - rect.left) / rect.width));
      const y = Math.max(0.06, Math.min(0.94, (e.clientY - rect.top) / rect.height));
      onFocusChange({
        x,
        y,
        locked: false,
        timestamp: Date.now(),
      });
    },
    [onFocusChange, status]
  );

  const handleDoubleClick = useCallback(
    (e: React.MouseEvent<HTMLDivElement>) => {
      if (status !== 'ready') return;
      const rect = containerRef.current?.getBoundingClientRect();
      if (!rect) return;
      const x = Math.max(0.06, Math.min(0.94, (e.clientX - rect.left) / rect.width));
      const y = Math.max(0.06, Math.min(0.94, (e.clientY - rect.top) / rect.height));
      onFocusChange({
        x,
        y,
        locked: true,
        timestamp: Date.now(),
      });
    },
    [onFocusChange, status]
  );

  // Pinch-to-zoom for Vivo Y16 touch screens
  const handleTouchStart = (e: React.TouchEvent<HTMLDivElement>) => {
    if (e.touches.length === 2) {
      const dx = e.touches[0].clientX - e.touches[1].clientX;
      const dy = e.touches[0].clientY - e.touches[1].clientY;
      pinchStartRef.current = {dist: Math.hypot(dx, dy), zoom};
    }
  };

  const handleTouchMove = (e: React.TouchEvent<HTMLDivElement>) => {
    if (e.touches.length === 2 && pinchStartRef.current) {
      const dx = e.touches[0].clientX - e.touches[1].clientX;
      const dy = e.touches[0].clientY - e.touches[1].clientY;
      const dist = Math.hypot(dx, dy);
      const ratio = dist / Math.max(1, pinchStartRef.current.dist);
      const maxZoom = Math.max(3, Math.min(5, capabilities?.zoomMax || 3));
      const next = Math.max(1, Math.min(maxZoom, pinchStartRef.current.zoom * ratio));
      onZoomChange(Math.round(next * 10) / 10);
    }
  };

  const handleTouchEnd = (e: React.TouchEvent<HTMLDivElement>) => {
    if (e.touches.length < 2) {
      pinchStartRef.current = null;
    }
  };

  const handleEvPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    e.stopPropagation();
    evDragRef.current = {startY: e.clientY, startEv: ev};
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
  };

  const handleEvPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!evDragRef.current) return;
    e.stopPropagation();
    const deltaY = evDragRef.current.startY - e.clientY;
    const minEv = capabilities?.supportsExposureCompensation
      ? capabilities.evMin
      : -2;
    const maxEv = capabilities?.supportsExposureCompensation
      ? capabilities.evMax
      : 2;
    const next = Math.max(
      minEv,
      Math.min(maxEv, Math.round((evDragRef.current.startEv + deltaY / 55) * 10) / 10)
    );
    onEvChange(next);
  };

  const handleEvPointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    e.stopPropagation();
    evDragRef.current = null;
  };

  // Remaining zoom handled cleanly via CSS preview transform
  const digitalZoom = Math.max(1, zoom / Math.max(1, hardwareZoomApplied));
  const mirror = facingMode === 'user' && settings.mirrorFrontCamera;
  const videoTransform = `scale(${mirror ? -digitalZoom : digitalZoom}, ${digitalZoom})`;

  // Aspect ratio frame class inside container
  const aspectClass =
    settings.aspectRatio === '1:1'
      ? 'aspect-square max-h-full w-auto max-w-full'
      : settings.aspectRatio === '16:9'
      ? 'w-full h-full'
      : 'w-full h-full';

  const filterCss = getPreviewFilterCss(
    settings.filter,
    capabilities?.supportsExposureCompensation ? 0 : ev,
    capabilities?.supportsColorTemperature && mode === 'pro' ? 'auto' : wb,
    settings.smartHdr,
    mode
  );

  // Subtle radial bokeh preview hint in Portrait mode
  const portraitBlurPx =
    mode === 'portrait'
      ? Math.max(1.5, ((8.0 - settings.portraitAperture) / 6.6) * 5.5)
      : 0;
  const fxPct = `${Math.round((focusPoint?.x ?? 0.5) * 100)}%`;
  const fyPct = `${Math.round((focusPoint?.y ?? 0.42) * 100)}%`;

  const isLevelFlat = tiltDeg !== null && Math.abs(tiltDeg) <= 1.0;

  return (
    <div
      ref={containerRef}
      onClick={handleTap}
      onDoubleClick={handleDoubleClick}
      onTouchStart={handleTouchStart}
      onTouchMove={handleTouchMove}
      onTouchEnd={handleTouchEnd}
      className="relative flex-1 min-h-0 w-full flex items-center justify-center bg-black overflow-hidden touch-none"
    >
      <div className={`relative overflow-hidden bg-black ${aspectClass}`}>
        <video
          ref={videoRef}
          autoPlay
          playsInline
          muted
          style={{
            transform: videoTransform,
            filter: filterCss,
          }}
          className="h-full w-full object-cover transition-transform duration-150 ease-out will-change-transform"
        />

        {/* Subtle Portrait optical depth preview ring */}
        {mode === 'portrait' && status === 'ready' && (
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0"
            style={{
              backdropFilter: `blur(${portraitBlurPx.toFixed(1)}px)`,
              WebkitBackdropFilter: `blur(${portraitBlurPx.toFixed(1)}px)`,
              maskImage: `radial-gradient(ellipse 36% 42% at ${fxPct} ${fyPct}, transparent 52%, black 100%)`,
              WebkitMaskImage: `radial-gradient(ellipse 36% 42% at ${fxPct} ${fyPct}, transparent 52%, black 100%)`,
            }}
          />
        )}

        {/* Rule of Thirds 3x3 grid */}
        {settings.gridEnabled && status === 'ready' && (
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0"
          >
            <div className="absolute left-1/3 top-0 bottom-0 w-px bg-white/25" />
            <div className="absolute left-2/3 top-0 bottom-0 w-px bg-white/25" />
            <div className="absolute top-1/3 left-0 right-0 h-px bg-white/25" />
            <div className="absolute top-2/3 left-0 right-0 h-px bg-white/25" />
          </div>
        )}

        {/* Horizon tilt level indicator */}
        {settings.levelEnabled && tiltDeg !== null && status === 'ready' && (
          <div
            aria-hidden="true"
            className="pointer-events-none absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 flex items-center gap-2"
          >
            <div
              className={`w-8 h-px ${
                isLevelFlat ? 'bg-[#FFD60A]' : 'bg-white/40'
              }`}
            />
            <div
              className={`w-16 h-[1.5px] transition-transform duration-75 ${
                isLevelFlat ? 'bg-[#FFD60A]' : 'bg-white/80'
              }`}
              style={{transform: `rotate(${-tiltDeg}deg)`}}
            />
            <div
              className={`w-8 h-px ${
                isLevelFlat ? 'bg-[#FFD60A]' : 'bg-white/40'
              }`}
            />
          </div>
        )}

        {/* Cinematic subtle letterbox guide */}
        {mode === 'cinematic' && status === 'ready' && (
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-x-0 top-0 bottom-0 flex flex-col justify-between"
          >
            <div className="h-[5%] bg-black/55" />
            <div className="h-[5%] bg-black/55" />
          </div>
        )}

        {/* Tap-to-focus reticle + vertical exposure sun slider */}
        {showReticle && focusPoint && status === 'ready' && (
          <div
            style={{
              left: `${focusPoint.x * 100}%`,
              top: `${focusPoint.y * 100}%`,
            }}
            className="absolute z-20 animate-focus-reticle select-none"
          >
            <div className="relative h-16 w-16 border border-[#FFD60A]">
              {/* Corner tick marks */}
              <div className="absolute left-1/2 top-0 h-1.5 w-px -translate-x-1/2 bg-[#FFD60A]" />
              <div className="absolute left-1/2 bottom-0 h-1.5 w-px -translate-x-1/2 bg-[#FFD60A]" />
              <div className="absolute top-1/2 left-0 w-1.5 h-px -translate-y-1/2 bg-[#FFD60A]" />
              <div className="absolute top-1/2 right-0 w-1.5 h-px -translate-y-1/2 bg-[#FFD60A]" />

              {focusPoint.locked && (
                <div className="absolute -top-6 left-1/2 -translate-x-1/2 whitespace-nowrap bg-[#FFD60A] px-1.5 py-0.5 text-[10px] font-semibold text-black">
                  AE/AF Terkunci
                </div>
              )}

              {/* Vertical EV sun slider */}
              <div
                onClick={(e) => e.stopPropagation()}
                onPointerDown={handleEvPointerDown}
                onPointerMove={handleEvPointerMove}
                onPointerUp={handleEvPointerUp}
                className="absolute -right-9 top-1/2 -translate-y-1/2 flex flex-col items-center py-2 px-2 cursor-ns-resize touch-none"
                title="Geser atas/bawah untuk atur pencahayaan"
              >
                <div className="relative h-24 w-px bg-[#FFD60A]/55">
                  <div
                    className="absolute left-1/2 -translate-x-1/2 -translate-y-1/2 text-[#FFD60A] drop-shadow"
                    style={{
                      top: `${50 - Math.max(-1, Math.min(1, ev / 2)) * 45}%`,
                    }}
                  >
                    <Sun className="h-4 w-4 fill-[#FFD60A]" />
                  </div>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* Night mode multi-frame progress overlay */}
        {nightProgress && (
          <div className="pointer-events-none absolute inset-0 z-30 flex items-center justify-center bg-black/25">
            <div className="flex flex-col items-center gap-2 bg-black/75 px-5 py-3.5 backdrop-blur-md rounded-2xl">
              <span className="font-mono text-lg font-medium tabular-nums text-[#FFD60A]">
                {nightProgress.current}/{nightProgress.total}
              </span>
              <span className="text-xs text-white/90">
                Tahan perangkat tetap stabil
              </span>
            </div>
          </div>
        )}

        {/* Timer countdown overlay */}
        {countdown !== null && countdown > 0 && (
          <div className="pointer-events-none absolute inset-0 z-30 flex items-center justify-center bg-black/20">
            <span className="font-mono text-7xl font-semibold tabular-nums text-white drop-shadow-[0_2px_16px_rgba(0,0,0,0.85)]">
              {countdown}
            </span>
          </div>
        )}

        {/* Quick shutter feedback */}
        {shutterFlash && (
          <div className="pointer-events-none absolute inset-0 z-40 bg-black animate-shutter-flash" />
        )}
      </div>

      {/* Initializing / Error / Permission States */}
      {status === 'initializing' && (
        <div className="absolute inset-0 z-20 flex flex-col items-center justify-center gap-3 bg-black/90 text-center px-6">
          <div className="h-9 w-9 rounded-full border-2 border-white/20 border-t-[#FFD60A] animate-spin" />
          <p className="text-sm text-white/80">Menyiapkan sensor kamera...</p>
        </div>
      )}

      {(status === 'permission-denied' ||
        status === 'no-camera' ||
        status === 'error') && (
        <div className="absolute inset-0 z-20 flex flex-col items-center justify-center gap-4 bg-[#0A0A0C] text-center px-8">
          <div className="flex h-14 w-14 items-center justify-center rounded-full bg-white/10">
            <CameraOff className="h-7 w-7 text-white/80" />
          </div>
          <div className="max-w-xs space-y-1.5">
            <h2 className="text-base font-semibold text-white">
              {status === 'permission-denied'
                ? 'Akses Kamera Diperlukan'
                : status === 'no-camera'
                ? 'Kamera Tidak Tersedia'
                : 'Kamera Tidak Dapat Dibuka'}
            </h2>
            <p className="text-sm leading-relaxed text-white/65">
              {errorMessage}
            </p>
          </div>
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onRetry();
            }}
            className="min-h-[44px] inline-flex items-center gap-2 rounded-full bg-[#FFD60A] px-6 py-2.5 text-sm font-semibold text-black active:scale-[0.98] transition-transform"
          >
            <RefreshCw className="h-4 w-4" />
            Coba Lagi
          </button>
        </div>
      )}

      {/* Front-camera Screen Flash overlay */}
      {screenFlashActive && (
        <div className="pointer-events-none fixed inset-0 z-50 bg-[#FFFDF5]" />
      )}
    </div>
  );
};
