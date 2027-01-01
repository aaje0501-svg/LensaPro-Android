import {CameraHardwareCapabilities, ResolutionPreset} from '../types/camera';

// Extended MediaTrackCapabilities covering Chrome/Android Camera2-backed constraints
interface ExtendedCapabilities extends MediaTrackCapabilities {
  torch?: boolean;
  zoom?: {min: number; max: number; step?: number};
  exposureCompensation?: {min: number; max: number; step?: number};
  iso?: {min: number; max: number; step?: number};
  colorTemperature?: {min: number; max: number; step?: number};
  focusMode?: string[];
  focusDistance?: {min: number; max: number; step?: number};
  whiteBalanceMode?: string[];
  width?: {min: number; max: number};
  height?: {min: number; max: number};
  frameRate?: {min: number; max: number};
}

export function pickSupportedVideoMime(): {
  mimeType: string;
  extension: 'mp4' | 'webm';
} {
  if (typeof MediaRecorder === 'undefined') {
    return {mimeType: 'video/webm', extension: 'webm'};
  }

  // Prefer MP4/H.264 on Android Chrome/Vivo Y16 when hardware encoding exists for smoother recording and lower heat
  const candidates: Array<{mimeType: string; extension: 'mp4' | 'webm'}> = [
    {mimeType: 'video/mp4;codecs=avc1.42E01E,mp4a.40.2', extension: 'mp4'},
    {mimeType: 'video/mp4', extension: 'mp4'},
    {mimeType: 'video/webm;codecs=h264,opus', extension: 'webm'},
    {mimeType: 'video/webm;codecs=vp8,opus', extension: 'webm'},
    {mimeType: 'video/webm;codecs=vp9,opus', extension: 'webm'},
    {mimeType: 'video/webm', extension: 'webm'},
  ];

  for (const c of candidates) {
    try {
      if (MediaRecorder.isTypeSupported(c.mimeType)) {
        return c;
      }
    } catch {
      // ignore unsupported check errors
    }
  }

  return {mimeType: 'video/webm', extension: 'webm'};
}

export function inspectTrackCapabilities(
  track: MediaStreamTrack,
  facingMode: 'environment' | 'user'
): CameraHardwareCapabilities {
  const rawCaps = (
    typeof track.getCapabilities === 'function' ? track.getCapabilities() : {}
  ) as ExtendedCapabilities;
  const settings =
    typeof track.getSettings === 'function' ? track.getSettings() : {};

  const {mimeType, extension} = pickSupportedVideoMime();

  const hasImageCapture =
    typeof window !== 'undefined' && 'ImageCapture' in window;

  return {
    facingMode,
    label: track.label || (facingMode === 'environment' ? 'Kamera Belakang' : 'Kamera Depan'),
    supportsTorch: Boolean(rawCaps.torch),
    supportsHardwareZoom:
      Boolean(rawCaps.zoom) && (rawCaps.zoom?.max ?? 1) > (rawCaps.zoom?.min ?? 1),
    zoomMin: rawCaps.zoom?.min ?? 1,
    zoomMax: rawCaps.zoom?.max ?? 1,
    zoomStep: rawCaps.zoom?.step ?? 0.1,
    supportsExposureCompensation:
      Boolean(rawCaps.exposureCompensation) &&
      (rawCaps.exposureCompensation?.max ?? 0) >
        (rawCaps.exposureCompensation?.min ?? 0),
    evMin: rawCaps.exposureCompensation?.min ?? -2,
    evMax: rawCaps.exposureCompensation?.max ?? 2,
    evStep: rawCaps.exposureCompensation?.step ?? 0.25,
    supportsIso:
      Boolean(rawCaps.iso) && (rawCaps.iso?.max ?? 0) > (rawCaps.iso?.min ?? 0),
    isoMin: rawCaps.iso?.min ?? 100,
    isoMax: rawCaps.iso?.max ?? 1600,
    supportsColorTemperature:
      Boolean(rawCaps.colorTemperature) &&
      (rawCaps.colorTemperature?.max ?? 0) >
        (rawCaps.colorTemperature?.min ?? 0),
    colorTempMin: rawCaps.colorTemperature?.min ?? 2800,
    colorTempMax: rawCaps.colorTemperature?.max ?? 7500,
    supportsFocusMode: Array.isArray(rawCaps.focusMode) ? rawCaps.focusMode : [],
    supportsFocusDistance:
      Boolean(rawCaps.focusDistance) &&
      (rawCaps.focusDistance?.max ?? 0) > (rawCaps.focusDistance?.min ?? 0),
    focusDistMin: rawCaps.focusDistance?.min ?? 0,
    focusDistMax: rawCaps.focusDistance?.max ?? 1,
    supportsWhiteBalanceMode: Array.isArray(rawCaps.whiteBalanceMode)
      ? rawCaps.whiteBalanceMode
      : [],
    supportsImageCapture: hasImageCapture,
    maxWidth: rawCaps.width?.max ?? settings.width ?? 1280,
    maxHeight: rawCaps.height?.max ?? settings.height ?? 720,
    maxFps: Math.round(rawCaps.frameRate?.max ?? settings.frameRate ?? 30),
    videoMimeType: mimeType,
    videoExtension: extension,
  };
}

export function buildVideoConstraints(
  facingMode: 'environment' | 'user',
  resolution: ResolutionPreset,
  isVideoMode: boolean,
  thermalSaver: boolean
): MediaTrackConstraints {
  let idealWidth = 1920;
  let idealHeight = 1440;
  let idealFps = 30;

  if (isVideoMode) {
    if (resolution === '720p') {
      idealWidth = 1280;
      idealHeight = 720;
    } else {
      idealWidth = 1920;
      idealHeight = 1080;
    }
    idealFps = thermalSaver ? 30 : 30;
  } else {
    if (resolution === '720p') {
      idealWidth = 1280;
      idealHeight = 960;
    } else if (resolution === '1080p') {
      idealWidth = 1920;
      idealHeight = 1440;
    } else {
      // Request high resolution safely without failing on 13MP/5MP Vivo Y16 sensors
      idealWidth = facingMode === 'environment' ? 2560 : 1920;
      idealHeight = facingMode === 'environment' ? 1920 : 1440;
    }
    idealFps = thermalSaver ? 24 : 30;
  }

  return {
    facingMode: {ideal: facingMode},
    width: {ideal: idealWidth},
    height: {ideal: idealHeight},
    frameRate: {ideal: idealFps, max: 30},
  };
}

export function detectLowEndAndroidHints(): {
  deviceMemoryGb: number | null;
  cores: number | null;
  isAndroid: boolean;
  isLikelyVivo: boolean;
  recommendLiteProcessing: boolean;
} {
  if (typeof navigator === 'undefined') {
    return {
      deviceMemoryGb: null,
      cores: null,
      isAndroid: false,
      isLikelyVivo: false,
      recommendLiteProcessing: false,
    };
  }
  const nav = navigator as Navigator & {deviceMemory?: number};
  const ua = navigator.userAgent || '';
  const deviceMemoryGb =
    typeof nav.deviceMemory === 'number' ? nav.deviceMemory : null;
  const cores =
    typeof navigator.hardwareConcurrency === 'number'
      ? navigator.hardwareConcurrency
      : null;
  const isAndroid = /android/i.test(ua);
  const isLikelyVivo = /vivo|v2204|v2214|y16/i.test(ua);
  const recommendLiteProcessing =
    (deviceMemoryGb !== null && deviceMemoryGb <= 4) || isLikelyVivo;

  return {
    deviceMemoryGb,
    cores,
    isAndroid,
    isLikelyVivo,
    recommendLiteProcessing,
  };
}
