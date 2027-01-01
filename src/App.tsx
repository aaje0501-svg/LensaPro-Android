import {useCallback, useEffect, useMemo, useRef, useState} from 'react';
import {
  ChevronDown,
  ChevronUp,
  Image as ImageIcon,
  RefreshCw,
  Settings,
  Timer,
  WifiOff,
  Zap,
  ZapOff,
} from 'lucide-react';
import {CameraViewfinder} from './components/CameraViewfinder';
import {GalleryModal} from './components/GalleryModal';
import {InstallBanner} from './components/PWAInstallButton';
import {ProControlBar} from './components/ProControlBar';
import {QuickTray} from './components/QuickTray';
import {SettingsSheet} from './components/SettingsSheet';
import {useCamera} from './hooks/useCamera';
import {useDeviceLevel} from './hooks/useDeviceLevel';
import {useOnlineStatus} from './hooks/useOnlineStatus';
import {
  clearAllMedia,
  deleteMediaItem,
  formatDuration,
  listMediaItems,
  loadSettings,
  saveSettings,
} from './lib/storage';
import {
  CameraMode,
  CameraSettings,
  CapturedMediaItem,
  FlashMode,
  FocusPoint,
  MODE_LABELS,
  MODE_ORDER,
  ProControls,
  TimerOption,
} from './types/camera';

const ZOOM_PRESETS = [1, 2, 3] as const;

export default function App() {
  const [mode, setMode] = useState<CameraMode>('photo');
  const [facingMode, setFacingMode] = useState<'environment' | 'user'>(
    'environment'
  );
  const [settings, setSettings] = useState<CameraSettings>(() =>
    loadSettings()
  );
  const [proControls, setProControls] = useState<ProControls>({
    ev: 0,
    wb: 'auto',
    iso: null,
    focusDistance: null,
  });
  const [zoom, setZoom] = useState<number>(1);
  const [focusPoint, setFocusPoint] = useState<FocusPoint | null>(null);
  const [trayOpen, setTrayOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [galleryOpen, setGalleryOpen] = useState(false);
  const [showInstallBanner, setShowInstallBanner] = useState(true);
  const [mediaItems, setMediaItems] = useState<CapturedMediaItem[]>([]);
  const [countdown, setCountdown] = useState<number | null>(null);
  const [shutterFlash, setShutterFlash] = useState(false);
  const [flipAngle, setFlipAngle] = useState(0);
  const [toast, setToast] = useState<string | null>(null);

  const countdownRef = useRef<number | null>(null);
  const toastTimerRef = useRef<number | null>(null);
  const isOnline = useOnlineStatus();
  const tiltDeg = useDeviceLevel(settings.levelEnabled);

  const showToast = useCallback((message: string) => {
    setToast(message);
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => setToast(null), 2200);
  }, []);

  // Load persisted gallery from IndexedDB
  useEffect(() => {
    listMediaItems().then(setMediaItems);
  }, []);

  // Persist user settings to localStorage
  useEffect(() => {
    saveSettings(settings);
  }, [settings]);

  const handleMediaSaved = useCallback(
    (item: CapturedMediaItem) => {
      setMediaItems((prev) => [item, ...prev]);
      showToast(
        item.type === 'video' ? 'Video tersimpan ke galeri' : 'Foto tersimpan'
      );
    },
    [showToast]
  );

  const {
    videoRef,
    status,
    errorMessage,
    capabilities,
    actualResolution,
    hardwareZoomApplied,
    isCapturing,
    nightProgress,
    isRecording,
    recordingSeconds,
    screenFlashActive,
    deviceHints,
    retryCamera,
    triggerFocus,
    capturePhoto,
    startRecording,
    stopRecording,
  } = useCamera({
    mode,
    facingMode,
    settings,
    proControls,
    zoom,
    onMediaSaved: handleMediaSaved,
  });

  // Reset zoom & focus when flipping camera
  const handleFlipCamera = useCallback(() => {
    if (isRecording) return;
    setFlipAngle((a) => a + 180);
    setZoom(1);
    setFocusPoint(null);
    setFacingMode((prev) => (prev === 'environment' ? 'user' : 'environment'));
  }, [isRecording]);

  const updateSettings = useCallback((patch: Partial<CameraSettings>) => {
    setSettings((prev) => ({...prev, ...patch}));
  }, []);

  const updateProControls = useCallback((patch: Partial<ProControls>) => {
    setProControls((prev) => ({...prev, ...patch}));
  }, []);

  const handleFocusChange = useCallback(
    (pt: FocusPoint) => {
      setFocusPoint(pt);
      triggerFocus(pt);
    },
    [triggerFocus]
  );

  const cycleFlash = useCallback(() => {
    const order: FlashMode[] = ['off', 'auto', 'on'];
    const idx = order.indexOf(settings.flash);
    updateSettings({flash: order[(idx + 1) % order.length]});
  }, [settings.flash, updateSettings]);

  const cycleTimer = useCallback(() => {
    const order: TimerOption[] = [0, 3, 10];
    const idx = order.indexOf(settings.timer);
    updateSettings({timer: order[(idx + 1) % order.length]});
  }, [settings.timer, updateSettings]);

  const isVideoMode = mode === 'video' || mode === 'cinematic';

  // Flash supported if rear camera exposes torch OR front camera uses screen-flash
  const flashAvailable =
    facingMode === 'user' || Boolean(capabilities?.supportsTorch);

  const executePhotoCapture = useCallback(async () => {
    setShutterFlash(true);
    window.setTimeout(() => setShutterFlash(false), 200);
    try {
      await capturePhoto(focusPoint);
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : 'Gagal mengambil gambar.'
      );
    }
  }, [capturePhoto, focusPoint, showToast]);

  const cancelCountdown = useCallback(() => {
    if (countdownRef.current) {
      window.clearInterval(countdownRef.current);
      countdownRef.current = null;
    }
    setCountdown(null);
  }, []);

  const handleShutterPress = useCallback(() => {
    if (status !== 'ready') return;

    if (isVideoMode) {
      if (isRecording) {
        stopRecording();
      } else {
        startRecording();
      }
      return;
    }

    if (countdown !== null) {
      cancelCountdown();
      return;
    }

    if (isCapturing) return;

    if (settings.timer > 0) {
      let remaining = settings.timer;
      setCountdown(remaining);
      countdownRef.current = window.setInterval(() => {
        remaining -= 1;
        if (remaining <= 0) {
          cancelCountdown();
          executePhotoCapture();
        } else {
          setCountdown(remaining);
        }
      }, 1000);
    } else {
      executePhotoCapture();
    }
  }, [
    cancelCountdown,
    countdown,
    executePhotoCapture,
    isCapturing,
    isRecording,
    isVideoMode,
    settings.timer,
    startRecording,
    status,
    stopRecording,
  ]);

  // Last thumbnail URL
  const latestItem = mediaItems[0] ?? null;
  const latestThumbUrl = useMemo(() => {
    if (!latestItem) return null;
    return URL.createObjectURL(latestItem.thumbnailBlob || latestItem.blob);
  }, [latestItem]);

  useEffect(() => {
    return () => {
      if (latestThumbUrl) URL.revokeObjectURL(latestThumbUrl);
    };
  }, [latestThumbUrl]);

  const handleDeleteMedia = useCallback(async (id: string) => {
    await deleteMediaItem(id);
    setMediaItems((prev) => prev.filter((item) => item.id !== id));
  }, []);

  const handleClearGallery = useCallback(async () => {
    await clearAllMedia();
    setMediaItems([]);
    showToast('Galeri lokal dibersihkan');
  }, [showToast]);

  // Clean up timers on unmount
  useEffect(() => {
    return () => {
      if (countdownRef.current) window.clearInterval(countdownRef.current);
      if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    };
  }, []);

  // Desktop keyboard shortcut (Space to shoot)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (
        settingsOpen ||
        galleryOpen ||
        e.target instanceof HTMLInputElement ||
        e.target instanceof HTMLTextAreaElement
      ) {
        return;
      }
      if (e.code === 'Space' && !e.repeat) {
        e.preventDefault();
        handleShutterPress();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [galleryOpen, handleShutterPress, settingsOpen]);

  const resBadge = useMemo(() => {
    if (isRecording) return formatDuration(recordingSeconds);
    if (actualResolution) {
      if (isVideoMode) {
        const h = Math.min(actualResolution.width, actualResolution.height);
        return `${h >= 1000 ? '1080p' : h >= 700 ? '720p' : `${h}p`} · ${
          actualResolution.fps
        }`;
      }
      const mp =
        (actualResolution.width * actualResolution.height) / 1_000_000;
      return mp >= 1 ? `${mp.toFixed(1)} MP` : settings.aspectRatio;
    }
    return isVideoMode ? '1080p' : settings.aspectRatio;
  }, [actualResolution, isRecording, isVideoMode, recordingSeconds, settings.aspectRatio]);

  return (
    <div className="h-[100dvh] w-full flex flex-col lg:flex-row bg-black text-white overflow-hidden">
      {/* Main Camera Viewport Column */}
      <div className="flex-1 min-h-0 flex flex-col bg-black relative">
        {/* Optional PWA install banner (dismissable) */}
        {showInstallBanner && !isRecording && (
          <InstallBanner onDismiss={() => setShowInstallBanner(false)} />
        )}

        {/* Top Utility Bar */}
        <header className="h-14 pt-safe px-3 flex items-center justify-between gap-2 bg-black/90 shrink-0 z-20">
          <div className="flex items-center gap-1">
            {flashAvailable ? (
              <button
                type="button"
                onClick={cycleFlash}
                disabled={isRecording}
                aria-label={`Flash ${settings.flash}`}
                className={`min-h-[44px] min-w-[44px] inline-flex items-center justify-center gap-0.5 rounded-full transition-colors ${
                  settings.flash === 'off'
                    ? 'text-white/75'
                    : 'text-[#FFD60A]'
                }`}
              >
                {settings.flash === 'off' ? (
                  <ZapOff className="h-5 w-5" />
                ) : (
                  <Zap className="h-5 w-5 fill-[#FFD60A]/25" />
                )}
                {settings.flash === 'auto' && (
                  <span className="text-[10px] font-semibold">A</span>
                )}
              </button>
            ) : (
              <div className="min-w-[44px]" aria-hidden="true" />
            )}

            <button
              type="button"
              onClick={cycleTimer}
              disabled={isRecording || isVideoMode}
              aria-label={`Timer ${settings.timer} detik`}
              className={`min-h-[44px] min-w-[44px] inline-flex items-center justify-center gap-0.5 rounded-full transition-colors disabled:opacity-35 ${
                settings.timer > 0 ? 'text-[#FFD60A]' : 'text-white/75'
              }`}
            >
              <Timer className="h-5 w-5" />
              {settings.timer > 0 && (
                <span className="font-mono text-[10px] tabular-nums font-semibold">
                  {settings.timer}s
                </span>
              )}
            </button>
          </div>

          {/* Center live readout */}
          <div className="flex items-center gap-2 min-w-0">
            {isRecording ? (
              <div className="inline-flex items-center gap-1.5 rounded-full bg-red-600 px-3 py-1 font-mono text-xs font-semibold tabular-nums text-white">
                <span className="h-2 w-2 rounded-full bg-white animate-pulse" />
                {resBadge}
              </div>
            ) : (
              <span className="font-mono text-xs tabular-nums text-white/80 whitespace-nowrap">
                {resBadge}
              </span>
            )}
            {!isRecording && settings.smartHdr && !isVideoMode && (
              <span className="text-[11px] font-medium text-[#FFD60A]/90 whitespace-nowrap">
                HDR
              </span>
            )}
            {!isOnline && (
              <WifiOff
                className="h-3.5 w-3.5 text-amber-400 shrink-0"
                aria-label="Mode offline"
              />
            )}
          </div>

          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => setTrayOpen((v) => !v)}
              disabled={isRecording}
              aria-label={trayOpen ? 'Tutup kontrol cepat' : 'Buka kontrol cepat'}
              className={`min-h-[44px] min-w-[44px] flex items-center justify-center rounded-full transition-colors ${
                trayOpen ? 'text-[#FFD60A] bg-white/10' : 'text-white/80'
              }`}
            >
              {trayOpen ? (
                <ChevronDown className="h-5 w-5" />
              ) : (
                <ChevronUp className="h-5 w-5" />
              )}
            </button>

            <button
              type="button"
              onClick={() => setSettingsOpen(true)}
              disabled={isRecording}
              aria-label="Pengaturan kamera"
              className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-full text-white/80 hover:text-white"
            >
              <Settings className="h-5 w-5" />
            </button>
          </div>
        </header>

        {/* Live Camera Viewfinder */}
        <div className="relative flex-1 min-h-0 flex flex-col">
          <CameraViewfinder
            videoRef={videoRef}
            status={status}
            errorMessage={errorMessage}
            mode={mode}
            facingMode={facingMode}
            settings={settings}
            capabilities={capabilities}
            zoom={zoom}
            hardwareZoomApplied={hardwareZoomApplied}
            ev={proControls.ev}
            wb={proControls.wb}
            focusPoint={focusPoint}
            tiltDeg={tiltDeg}
            countdown={countdown}
            nightProgress={nightProgress}
            shutterFlash={shutterFlash}
            screenFlashActive={screenFlashActive}
            onFocusChange={handleFocusChange}
            onEvChange={(ev) => updateProControls({ev})}
            onZoomChange={setZoom}
            onRetry={retryCamera}
          />

          {/* Floating Zoom Selector (1x · 2x · 3x) */}
          {status === 'ready' && (
            <div className="pointer-events-none absolute inset-x-0 bottom-3 z-20 flex justify-center">
              <div className="pointer-events-auto inline-flex items-center gap-1 rounded-full bg-black/55 backdrop-blur-md p-1">
                {ZOOM_PRESETS.map((z) => {
                  const isActive = Math.abs(zoom - z) < 0.25;
                  const label =
                    isActive && Math.abs(zoom - z) >= 0.05
                      ? `${zoom.toFixed(1)}×`
                      : `${z}×`;
                  return (
                    <button
                      key={z}
                      type="button"
                      onClick={() => setZoom(z)}
                      className={`h-9 min-w-[36px] px-2 rounded-full font-mono text-xs tabular-nums transition-all ${
                        isActive
                          ? 'bg-white/20 text-[#FFD60A] font-semibold scale-105'
                          : 'text-white/85 hover:text-white'
                      }`}
                    >
                      {label}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* Subtle Save / Error Toast */}
          {toast && (
            <div className="pointer-events-none absolute top-3 left-1/2 -translate-x-1/2 z-30 rounded-full bg-black/80 backdrop-blur-md px-4 py-1.5 text-xs font-medium text-white shadow-lg">
              {toast}
            </div>
          )}
        </div>

        {/* Mobile Pro Controls & Collapsible Quick Tray */}
        <div className="lg:hidden shrink-0">
          {mode === 'pro' && !isRecording && (
            <ProControlBar
              controls={proControls}
              capabilities={capabilities}
              onChange={updateProControls}
            />
          )}
          {trayOpen && !isRecording && (
            <QuickTray
              mode={mode}
              settings={settings}
              onUpdateSettings={updateSettings}
            />
          )}
        </div>

        {/* Mobile Bottom Thumb Deck (iPhone Pro Camera Layout) */}
        <footer className="lg:hidden bg-black pt-2 pb-safe shrink-0 z-20">
          {/* Mode Carousel */}
          <nav
            aria-label="Mode kamera"
            className="flex items-center justify-center gap-4 px-4 overflow-x-auto no-scrollbar pb-3"
          >
            {MODE_ORDER.map((m) => {
              const active = mode === m;
              return (
                <button
                  key={m}
                  type="button"
                  disabled={isRecording}
                  onClick={() => {
                    cancelCountdown();
                    setMode(m);
                  }}
                  className={`min-h-[32px] text-xs font-semibold tracking-wider uppercase whitespace-nowrap shrink-0 transition-colors disabled:opacity-40 ${
                    active ? 'text-[#FFD60A]' : 'text-white/65 hover:text-white'
                  }`}
                >
                  {MODE_LABELS[m]}
                </button>
              );
            })}
          </nav>

          {/* Shutter Row */}
          <div className="flex items-center justify-around px-6 pb-5 pt-1">
            {/* Gallery Thumbnail */}
            <button
              type="button"
              onClick={() => setGalleryOpen(true)}
              aria-label="Buka galeri"
              className="h-[52px] w-[52px] rounded-xl overflow-hidden bg-white/10 border border-white/15 flex items-center justify-center active:scale-95 transition-transform"
            >
              {latestThumbUrl ? (
                <img
                  src={latestThumbUrl}
                  alt="Foto terakhir"
                  className="h-full w-full object-cover"
                />
              ) : (
                <ImageIcon className="h-5 w-5 text-white/60" />
              )}
            </button>

            {/* Primary 74px iPhone-style Shutter Button */}
            <button
              type="button"
              onClick={handleShutterPress}
              disabled={status !== 'ready'}
              aria-label={
                isVideoMode
                  ? isRecording
                    ? 'Hentikan perekaman'
                    : 'Mulai rekam video'
                  : countdown !== null
                  ? 'Batalkan timer'
                  : 'Ambil foto'
              }
              className="relative h-[74px] w-[74px] rounded-full border-[4px] border-white flex items-center justify-center active:scale-95 transition-transform disabled:opacity-40"
            >
              {isVideoMode ? (
                <span
                  className={`bg-[#FF3B30] transition-all duration-150 ${
                    isRecording
                      ? 'h-7 w-7 rounded-md'
                      : 'h-[58px] w-[58px] rounded-full'
                  }`}
                />
              ) : (
                <span
                  className={`h-[58px] w-[58px] rounded-full transition-colors ${
                    countdown !== null
                      ? 'bg-[#FFD60A]'
                      : isCapturing
                      ? 'bg-white/60 scale-95'
                      : 'bg-white'
                  }`}
                />
              )}
            </button>

            {/* Flip Camera */}
            <button
              type="button"
              onClick={handleFlipCamera}
              disabled={isRecording}
              aria-label="Ganti kamera depan atau belakang"
              className="h-[52px] w-[52px] rounded-full bg-white/12 flex items-center justify-center text-white active:scale-95 transition-transform disabled:opacity-35"
            >
              <RefreshCw
                className="h-6 w-6 transition-transform duration-300"
                style={{transform: `rotate(${flipAngle}deg)`}}
              />
            </button>
          </div>
        </footer>
      </div>

      {/* Desktop Studio Side Deck (1024px+): keeps full viewport cohesive */}
      <aside className="hidden lg:flex w-[340px] shrink-0 flex-col bg-[#0E0E10] border-l border-white/10">
        <div className="px-5 py-4 border-b border-white/10 flex items-center justify-between">
          <div>
            <h1 className="text-base font-semibold tracking-tight text-white">
              LensaPro
            </h1>
            <p className="text-xs text-white/50">
              {facingMode === 'environment'
                ? 'Kamera Belakang'
                : 'Kamera Depan'}
            </p>
          </div>
          <button
            type="button"
            onClick={() => setSettingsOpen(true)}
            aria-label="Pengaturan kamera"
            className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-full bg-white/10 hover:bg-white/15 text-white/85"
          >
            <Settings className="h-4 w-4" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto divide-y divide-white/10">
          {/* Mode selector grid */}
          <div className="p-4 space-y-2.5">
            <span className="text-xs text-white/55">Mode Kamera</span>
            <div className="grid grid-cols-3 gap-1.5">
              {MODE_ORDER.map((m) => {
                const active = mode === m;
                return (
                  <button
                    key={m}
                    type="button"
                    disabled={isRecording}
                    onClick={() => {
                      cancelCountdown();
                      setMode(m);
                    }}
                    className={`min-h-[38px] rounded-xl text-xs font-medium transition-colors disabled:opacity-40 ${
                      active
                        ? 'bg-[#FFD60A] text-black font-semibold'
                        : 'bg-white/5 text-white/80 hover:bg-white/10'
                    }`}
                  >
                    {MODE_LABELS[m]}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Inline Pro controls on desktop */}
          {mode === 'pro' && (
            <ProControlBar
              controls={proControls}
              capabilities={capabilities}
              onChange={updateProControls}
            />
          )}

          {/* Inline Quick Tray on desktop */}
          <QuickTray
            mode={mode}
            settings={settings}
            onUpdateSettings={updateSettings}
          />
        </div>

        {/* Desktop Shutter Action Dock */}
        <div className="p-5 border-t border-white/10 flex items-center justify-between gap-4 bg-black/50">
          <button
            type="button"
            onClick={() => setGalleryOpen(true)}
            aria-label="Buka galeri"
            className="h-13 w-13 rounded-xl overflow-hidden bg-white/10 border border-white/15 flex items-center justify-center shrink-0"
          >
            {latestThumbUrl ? (
              <img
                src={latestThumbUrl}
                alt="Foto terakhir"
                className="h-full w-full object-cover"
              />
            ) : (
              <ImageIcon className="h-5 w-5 text-white/60" />
            )}
          </button>

          <button
            type="button"
            onClick={handleShutterPress}
            disabled={status !== 'ready'}
            aria-label={isVideoMode ? 'Rekam video' : 'Ambil foto'}
            className="h-[68px] w-[68px] rounded-full border-[4px] border-white flex items-center justify-center active:scale-95 transition-transform disabled:opacity-40"
          >
            {isVideoMode ? (
              <span
                className={`bg-[#FF3B30] transition-all duration-150 ${
                  isRecording
                    ? 'h-6 w-6 rounded-md'
                    : 'h-[52px] w-[52px] rounded-full'
                }`}
              />
            ) : (
              <span
                className={`h-[52px] w-[52px] rounded-full ${
                  isCapturing ? 'bg-white/60' : 'bg-white'
                }`}
              />
            )}
          </button>

          <button
            type="button"
            onClick={handleFlipCamera}
            disabled={isRecording}
            aria-label="Ganti kamera"
            className="h-13 w-13 rounded-full bg-white/12 hover:bg-white/20 flex items-center justify-center shrink-0"
          >
            <RefreshCw
              className="h-5 w-5 transition-transform duration-300"
              style={{transform: `rotate(${flipAngle}deg)`}}
            />
          </button>
        </div>
      </aside>

      {/* Gallery Modal */}
      {galleryOpen && (
        <GalleryModal
          items={mediaItems}
          onClose={() => setGalleryOpen(false)}
          onDelete={handleDeleteMedia}
        />
      )}

      {/* Settings Bottom Sheet */}
      {settingsOpen && (
        <SettingsSheet
          settings={settings}
          capabilities={capabilities}
          actualResolution={actualResolution}
          mediaCount={mediaItems.length}
          deviceHints={deviceHints}
          onUpdateSettings={updateSettings}
          onClearGallery={handleClearGallery}
          onClose={() => setSettingsOpen(false)}
        />
      )}
    </div>
  );
}
