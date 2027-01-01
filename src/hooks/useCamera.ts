import {useCallback, useEffect, useRef, useState} from 'react';
import {
  buildVideoConstraints,
  detectLowEndAndroidHints,
  inspectTrackCapabilities,
} from '../lib/capabilities';
import {captureVideoPoster, processCapturedFrames} from '../lib/imageProcessor';
import {saveMediaItem} from '../lib/storage';
import {
  CameraHardwareCapabilities,
  CameraMode,
  CameraSettings,
  CapturedMediaItem,
  FocusPoint,
  ProControls,
} from '../types/camera';

export type CameraStatus =
  | 'idle'
  | 'initializing'
  | 'ready'
  | 'permission-denied'
  | 'no-camera'
  | 'error';

interface UseCameraOptions {
  mode: CameraMode;
  facingMode: 'environment' | 'user';
  settings: CameraSettings;
  proControls: ProControls;
  zoom: number;
  onMediaSaved: (item: CapturedMediaItem) => void;
}

export function useCamera({
  mode,
  facingMode,
  settings,
  proControls,
  zoom,
  onMediaSaved,
}: UseCameraOptions) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const trackRef = useRef<MediaStreamTrack | null>(null);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const recordedChunksRef = useRef<Blob[]>([]);
  const recordStartTimeRef = useRef<number>(0);
  const recordTimerRef = useRef<number | null>(null);
  const activeConstraintsKeyRef = useRef<string>('');

  const [status, setStatus] = useState<CameraStatus>('idle');
  const [errorMessage, setErrorMessage] = useState<string>('');
  const [capabilities, setCapabilities] =
    useState<CameraHardwareCapabilities | null>(null);
  const [actualResolution, setActualResolution] = useState<{
    width: number;
    height: number;
    fps: number;
  } | null>(null);
  const [isCapturing, setIsCapturing] = useState(false);
  const [nightProgress, setNightProgress] = useState<{
    current: number;
    total: number;
  } | null>(null);
  const [isRecording, setIsRecording] = useState(false);
  const [recordingSeconds, setRecordingSeconds] = useState(0);
  const [screenFlashActive, setScreenFlashActive] = useState(false);
  const [hardwareZoomApplied, setHardwareZoomApplied] = useState(1);

  const isVideoMode = mode === 'video' || mode === 'cinematic';
  const deviceHints = useRef(detectLowEndAndroidHints());

  const stopStream = useCallback(() => {
    if (recorderRef.current && recorderRef.current.state !== 'inactive') {
      try {
        recorderRef.current.stop();
      } catch {
        // ignore
      }
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => {
        try {
          t.stop();
        } catch {
          // ignore
        }
      });
      streamRef.current = null;
    }
    trackRef.current = null;
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
    setHardwareZoomApplied(1);
  }, []);

  const applyAdvancedConstraint = useCallback(
    async (advanced: Record<string, unknown>) => {
      const track = trackRef.current;
      if (!track || typeof track.applyConstraints !== 'function') return false;
      try {
        await track.applyConstraints({
          advanced: [advanced as MediaTrackConstraintSet],
        });
        return true;
      } catch {
        return false;
      }
    },
    []
  );

  const startCamera = useCallback(async () => {
    if (
      typeof navigator === 'undefined' ||
      !navigator.mediaDevices ||
      typeof navigator.mediaDevices.getUserMedia !== 'function'
    ) {
      setStatus('error');
      setErrorMessage(
        'Browser ini tidak mendukung akses kamera. Gunakan Chrome Android terbaru melalui HTTPS.'
      );
      return;
    }

    setStatus('initializing');
    setErrorMessage('');
    stopStream();

    // Small pause lets Vivo Y16 / Android Camera2 release previous sensor cleanly
    await new Promise((r) => setTimeout(r, 80));

    const videoConstraints = buildVideoConstraints(
      facingMode,
      settings.resolution,
      isVideoMode,
      settings.thermalSaver
    );

    const requestAudio = isVideoMode && settings.audioEnabled;

    let stream: MediaStream | null = null;
    try {
      stream = await navigator.mediaDevices.getUserMedia({
        video: videoConstraints,
        audio: requestAudio
          ? {echoCancellation: true, noiseSuppression: true}
          : false,
      });
    } catch (err) {
      // Fallback: try video-only without audio or relaxed constraints
      const domErr = err as DOMException;
      if (requestAudio && domErr?.name !== 'NotAllowedError') {
        try {
          stream = await navigator.mediaDevices.getUserMedia({
            video: videoConstraints,
            audio: false,
          });
        } catch {
          // fall through to generic fallback
        }
      }
      if (!stream && domErr?.name !== 'NotAllowedError') {
        try {
          stream = await navigator.mediaDevices.getUserMedia({
            video: {facingMode: {ideal: facingMode}},
            audio: false,
          });
        } catch (fallbackErr) {
          const fb = fallbackErr as DOMException;
          if (fb?.name === 'NotAllowedError' || fb?.name === 'PermissionDeniedError') {
            setStatus('permission-denied');
            setErrorMessage(
              'Izin kamera ditolak. Aktifkan izin kamera pada pengaturan browser untuk memotret.'
            );
          } else if (fb?.name === 'NotFoundError' || fb?.name === 'DevicesNotFoundError') {
            setStatus('no-camera');
            setErrorMessage('Sensor kamera tidak ditemukan pada perangkat ini.');
          } else {
            setStatus('error');
            setErrorMessage(
              fb?.message || 'Kamera sedang digunakan aplikasi lain atau gagal dibuka.'
            );
          }
          return;
        }
      } else if (!stream) {
        setStatus('permission-denied');
        setErrorMessage(
          'Izin kamera ditolak. Ketuk izinkan kamera pada Chrome untuk mulai menggunakan LensaPro.'
        );
        return;
      }
    }

    streamRef.current = stream;
    const videoTrack = stream.getVideoTracks()[0];
    if (!videoTrack) {
      setStatus('no-camera');
      setErrorMessage('Track video kamera tidak tersedia.');
      return;
    }
    trackRef.current = videoTrack;

    const caps = inspectTrackCapabilities(videoTrack, facingMode);
    setCapabilities(caps);

    // Enable continuous autofocus / AE / AWB if supported by sensor
    const initAdv: Record<string, unknown> = {};
    if (caps.supportsFocusMode.includes('continuous')) {
      initAdv.focusMode = 'continuous';
    }
    if (caps.supportsWhiteBalanceMode.includes('continuous')) {
      initAdv.whiteBalanceMode = 'continuous';
    }
    if (Object.keys(initAdv).length > 0) {
      await applyAdvancedConstraint(initAdv);
    }

    const videoEl = videoRef.current;
    if (videoEl) {
      videoEl.srcObject = stream;
      try {
        await videoEl.play();
      } catch {
        // Autoplay might settle on loadedmetadata
      }
    }

    const trackSettings = videoTrack.getSettings();
    setActualResolution({
      width: trackSettings.width || caps.maxWidth,
      height: trackSettings.height || caps.maxHeight,
      fps: Math.round(trackSettings.frameRate || 30),
    });

    setStatus('ready');
  }, [
    applyAdvancedConstraint,
    facingMode,
    isVideoMode,
    settings.audioEnabled,
    settings.resolution,
    settings.thermalSaver,
    stopStream,
  ]);

  // Start / restart stream only when key hardware constraints change
  useEffect(() => {
    const key = `${facingMode}|${settings.resolution}|${isVideoMode ? 'v' : 'p'}|${
      isVideoMode && settings.audioEnabled ? 'a' : 'na'
    }|${settings.thermalSaver ? 't' : 'nt'}`;
    if (activeConstraintsKeyRef.current === key && streamRef.current) {
      return;
    }
    activeConstraintsKeyRef.current = key;
    startCamera();
  }, [
    facingMode,
    isVideoMode,
    settings.audioEnabled,
    settings.resolution,
    settings.thermalSaver,
    startCamera,
  ]);

  // Release camera safely on unmount & tab backgrounding (prevents Vivo Y16 heat)
  useEffect(() => {
    const handleVisibility = () => {
      if (document.hidden) {
        if (!recorderRef.current || recorderRef.current.state === 'inactive') {
          stopStream();
          activeConstraintsKeyRef.current = '';
        }
      } else if (!streamRef.current) {
        startCamera();
      }
    };
    document.addEventListener('visibilitychange', handleVisibility);
    return () => {
      document.removeEventListener('visibilitychange', handleVisibility);
      if (recordTimerRef.current) window.clearInterval(recordTimerRef.current);
      stopStream();
    };
  }, [startCamera, stopStream]);

  // Apply real hardware zoom when supported
  useEffect(() => {
    if (status !== 'ready' || !capabilities) return;
    if (capabilities.supportsHardwareZoom) {
      const clamped = Math.max(
        capabilities.zoomMin,
        Math.min(capabilities.zoomMax, zoom)
      );
      applyAdvancedConstraint({zoom: clamped}).then((ok) => {
        setHardwareZoomApplied(ok ? clamped : 1);
      });
    } else {
      setHardwareZoomApplied(1);
    }
  }, [applyAdvancedConstraint, capabilities, status, zoom]);

  // Apply real hardware torch when flash === 'on' on rear camera in video mode
  useEffect(() => {
    if (status !== 'ready' || !capabilities?.supportsTorch) return;
    const shouldTorchOn = isVideoMode && settings.flash === 'on' && facingMode === 'environment';
    applyAdvancedConstraint({torch: shouldTorchOn});
  }, [
    applyAdvancedConstraint,
    capabilities?.supportsTorch,
    facingMode,
    isVideoMode,
    settings.flash,
    status,
  ]);

  // Apply real hardware Pro controls when supported
  useEffect(() => {
    if (status !== 'ready' || !capabilities) return;
    const adv: Record<string, unknown> = {};
    if (capabilities.supportsExposureCompensation) {
      const clampedEv = Math.max(
        capabilities.evMin,
        Math.min(capabilities.evMax, proControls.ev)
      );
      adv.exposureCompensation = clampedEv;
    }
    if (mode === 'pro') {
      if (capabilities.supportsColorTemperature) {
        if (proControls.wb === 'auto') {
          if (capabilities.supportsWhiteBalanceMode.includes('continuous')) {
            adv.whiteBalanceMode = 'continuous';
          }
        } else {
          const temp = Number(proControls.wb);
          if (capabilities.supportsWhiteBalanceMode.includes('manual')) {
            adv.whiteBalanceMode = 'manual';
          }
          adv.colorTemperature = Math.max(
            capabilities.colorTempMin,
            Math.min(capabilities.colorTempMax, temp)
          );
        }
      }
      if (capabilities.supportsIso && proControls.iso !== null) {
        adv.iso = Math.max(
          capabilities.isoMin,
          Math.min(capabilities.isoMax, proControls.iso)
        );
      }
      if (capabilities.supportsFocusDistance && proControls.focusDistance !== null) {
        if (capabilities.supportsFocusMode.includes('manual')) {
          adv.focusMode = 'manual';
        }
        adv.focusDistance = Math.max(
          capabilities.focusDistMin,
          Math.min(capabilities.focusDistMax, proControls.focusDistance)
        );
      } else if (capabilities.supportsFocusMode.includes('continuous')) {
        adv.focusMode = 'continuous';
      }
    }
    if (Object.keys(adv).length > 0) {
      applyAdvancedConstraint(adv);
    }
  }, [applyAdvancedConstraint, capabilities, mode, proControls, status]);

  const triggerFocus = useCallback(
    async (point: FocusPoint) => {
      if (!capabilities) return;
      const adv: Record<string, unknown> = {};
      if (point.locked && capabilities.supportsFocusMode.includes('manual')) {
        adv.focusMode = 'manual';
      } else if (capabilities.supportsFocusMode.includes('single-shot')) {
        adv.focusMode = 'single-shot';
      } else if (capabilities.supportsFocusMode.includes('continuous')) {
        adv.focusMode = 'continuous';
      }
      if (Object.keys(adv).length > 0) {
        await applyAdvancedConstraint(adv);
      }
      // Best-effort Chrome Android pointsOfInterest support
      await applyAdvancedConstraint({
        pointsOfInterest: [{x: point.x, y: point.y}],
      });
    },
    [applyAdvancedConstraint, capabilities]
  );

  const capturePhoto = useCallback(
    async (focusPoint: FocusPoint | null): Promise<CapturedMediaItem | null> => {
      const videoEl = videoRef.current;
      const track = trackRef.current;
      if (!videoEl || !track || status !== 'ready' || isCapturing) return null;

      setIsCapturing(true);
      const isNight = mode === 'night';
      const useRearTorch =
        !isNight &&
        facingMode === 'environment' &&
        capabilities?.supportsTorch &&
        (settings.flash === 'on' || settings.flash === 'auto');
      const useFrontScreenFlash =
        facingMode === 'user' && (settings.flash === 'on' || settings.flash === 'auto');

      try {
        // Trigger flash briefly before exposure
        if (useRearTorch) {
          await applyAdvancedConstraint({torch: true});
          await new Promise((r) => setTimeout(r, 120));
        } else if (useFrontScreenFlash) {
          setScreenFlashActive(true);
          await new Promise((r) => setTimeout(r, 130));
        }

        const frames: Array<HTMLCanvasElement | ImageBitmap | HTMLVideoElement> = [];
        let hardwareApi: 'ImageCapture' | 'Canvas-HDR' = 'Canvas-HDR';

        // Thermal-safe max edge resolution tailored for Vivo Y16
        const maxEdgePx = settings.thermalSaver
          ? deviceHints.current.recommendLiteProcessing
            ? 1920
            : 2560
          : 3264;

        if (isNight) {
          // Multi-frame stacking: grab 3-5 consecutive video frames for real noise reduction
          const total = settings.nightFrames;
          for (let i = 0; i < total; i++) {
            setNightProgress({current: i + 1, total});
            const c = document.createElement('canvas');
            c.width = videoEl.videoWidth;
            c.height = videoEl.videoHeight;
            const cCtx = c.getContext('2d');
            if (cCtx && c.width > 0 && c.height > 0) {
              cCtx.drawImage(videoEl, 0, 0);
              frames.push(c);
            }
            if (i < total - 1) {
              await new Promise((r) => setTimeout(r, 140));
            }
          }
        } else {
          // Prefer real ImageCapture still frame if supported for highest sensor sharpness
          const WinWithIC = window as Window & {
            ImageCapture?: new (t: MediaStreamTrack) => {
              takePhoto: () => Promise<Blob>;
            };
          };
          if (capabilities?.supportsImageCapture && WinWithIC.ImageCapture) {
            try {
              const ic = new WinWithIC.ImageCapture(track);
              const photoBlob = await ic.takePhoto();
              const bitmap = await createImageBitmap(photoBlob);
              frames.push(bitmap);
              hardwareApi = 'ImageCapture';
            } catch {
              // Graceful fallback to live video frame (common on some Vivo/MediaTek builds)
              frames.push(videoEl);
            }
          } else {
            frames.push(videoEl);
          }
        }

        // Software EV compensation (only subtract what hardware already applied)
        const softwareEv = capabilities?.supportsExposureCompensation
          ? 0
          : proControls.ev;

        const {blob, thumbnailBlob, width, height} = await processCapturedFrames(
          frames,
          {
            mode,
            settings,
            ev: softwareEv,
            wb:
              mode === 'pro' && !capabilities?.supportsColorTemperature
                ? proControls.wb
                : 'auto',
            zoom,
            hardwareZoomApplied,
            mirror: facingMode === 'user' && settings.mirrorFrontCamera,
            focusPoint,
            maxEdgePx,
          }
        );

        // Close any created ImageBitmaps to free GPU/RAM immediately on Vivo Y16
        frames.forEach((f) => {
          if (typeof ImageBitmap !== 'undefined' && f instanceof ImageBitmap) {
            f.close();
          }
        });

        const item: CapturedMediaItem = {
          id: `lp_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
          type: 'photo',
          createdAt: Date.now(),
          blob,
          thumbnailBlob,
          mimeType: 'image/jpeg',
          extension: 'jpg',
          width,
          height,
          sizeBytes: blob.size,
          meta: {
            mode,
            facingMode,
            zoom,
            filter: settings.filter,
            smartHdr: settings.smartHdr,
            ev: proControls.ev,
            aperture: mode === 'portrait' ? settings.portraitAperture : undefined,
            beautyLevel: settings.beautyLevel > 0 ? settings.beautyLevel : undefined,
            nightFrames: isNight ? settings.nightFrames : undefined,
            hardwareApi,
          },
        };

        await saveMediaItem(item);
        onMediaSaved(item);
        return item;
      } finally {
        if (useRearTorch) {
          await applyAdvancedConstraint({torch: false});
        }
        if (useFrontScreenFlash) {
          setScreenFlashActive(false);
        }
        setNightProgress(null);
        setIsCapturing(false);
      }
    },
    [
      applyAdvancedConstraint,
      capabilities,
      facingMode,
      hardwareZoomApplied,
      isCapturing,
      mode,
      onMediaSaved,
      proControls.ev,
      proControls.wb,
      settings,
      status,
      zoom,
    ]
  );

  const startRecording = useCallback(() => {
    const stream = streamRef.current;
    if (!stream || !capabilities || isRecording) return;

    if (typeof MediaRecorder === 'undefined') {
      setErrorMessage('Perekaman video tidak didukung di browser ini.');
      return;
    }

    try {
      const bitrate =
        settings.resolution === '720p'
          ? 4_500_000
          : mode === 'cinematic'
          ? 8_000_000
          : 6_500_000;

      const options: MediaRecorderOptions = {
        mimeType: capabilities.videoMimeType,
        videoBitsPerSecond: bitrate,
      };

      const recorder = new MediaRecorder(stream, options);
      recordedChunksRef.current = [];
      recordStartTimeRef.current = Date.now();
      setRecordingSeconds(0);

      recorder.ondataavailable = (ev) => {
        if (ev.data && ev.data.size > 0) {
          recordedChunksRef.current.push(ev.data);
        }
      };

      recorder.onstop = async () => {
        if (recordTimerRef.current) {
          window.clearInterval(recordTimerRef.current);
          recordTimerRef.current = null;
        }
        const durationSec = Math.max(
          1,
          Math.round((Date.now() - recordStartTimeRef.current) / 1000)
        );
        const blob = new Blob(recordedChunksRef.current, {
          type: capabilities.videoMimeType,
        });
        recordedChunksRef.current = [];

        const poster = videoRef.current
          ? await captureVideoPoster(
              videoRef.current,
              facingMode === 'user' && settings.mirrorFrontCamera
            )
          : undefined;

        const item: CapturedMediaItem = {
          id: `lp_vid_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
          type: 'video',
          createdAt: Date.now(),
          blob,
          thumbnailBlob: poster,
          mimeType: capabilities.videoMimeType,
          extension: capabilities.videoExtension,
          width: actualResolution?.width || capabilities.maxWidth,
          height: actualResolution?.height || capabilities.maxHeight,
          sizeBytes: blob.size,
          durationSec,
          meta: {
            mode,
            facingMode,
            zoom,
            filter: settings.filter,
            smartHdr: false,
            ev: proControls.ev,
            stabilized: settings.videoStabilization,
            hardwareApi: 'MediaRecorder',
          },
        };

        await saveMediaItem(item);
        onMediaSaved(item);
        setIsRecording(false);
        setRecordingSeconds(0);
      };

      recorderRef.current = recorder;
      recorder.start(500);
      setIsRecording(true);
      recordTimerRef.current = window.setInterval(() => {
        setRecordingSeconds(
          Math.floor((Date.now() - recordStartTimeRef.current) / 1000)
        );
      }, 250);
    } catch (err) {
      setErrorMessage(
        err instanceof Error ? err.message : 'Gagal memulai perekaman video.'
      );
      setIsRecording(false);
    }
  }, [
    actualResolution?.height,
    actualResolution?.width,
    capabilities,
    facingMode,
    isRecording,
    mode,
    onMediaSaved,
    proControls.ev,
    settings.filter,
    settings.mirrorFrontCamera,
    settings.resolution,
    settings.videoStabilization,
    zoom,
  ]);

  const stopRecording = useCallback(() => {
    if (recorderRef.current && recorderRef.current.state !== 'inactive') {
      recorderRef.current.stop();
    }
  }, []);

  return {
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
    deviceHints: deviceHints.current,
    retryCamera: startCamera,
    triggerFocus,
    capturePhoto,
    startRecording,
    stopRecording,
  };
}
