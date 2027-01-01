export type CameraMode =
  | 'cinematic'
  | 'video'
  | 'photo'
  | 'portrait'
  | 'night'
  | 'pro';

export type FilterPreset = 'natural' | 'cinematic' | 'warm' | 'cool';

export type AspectRatio = '4:3' | '16:9' | '1:1';

export type FlashMode = 'off' | 'auto' | 'on';

export type TimerOption = 0 | 3 | 10;

export type ResolutionPreset = 'max' | '1080p' | '720p';

export type JpegQuality = 0.95 | 0.92 | 0.85;

export type WhiteBalancePreset = 'auto' | '3200' | '4500' | '5500' | '7000';

export interface CameraHardwareCapabilities {
  facingMode: 'environment' | 'user';
  label: string;
  supportsTorch: boolean;
  supportsHardwareZoom: boolean;
  zoomMin: number;
  zoomMax: number;
  zoomStep: number;
  supportsExposureCompensation: boolean;
  evMin: number;
  evMax: number;
  evStep: number;
  supportsIso: boolean;
  isoMin: number;
  isoMax: number;
  supportsColorTemperature: boolean;
  colorTempMin: number;
  colorTempMax: number;
  supportsFocusMode: string[];
  supportsFocusDistance: boolean;
  focusDistMin: number;
  focusDistMax: number;
  supportsWhiteBalanceMode: string[];
  supportsImageCapture: boolean;
  maxWidth: number;
  maxHeight: number;
  maxFps: number;
  videoMimeType: string;
  videoExtension: 'mp4' | 'webm';
}

export interface CameraSettings {
  gridEnabled: boolean;
  levelEnabled: boolean;
  smartHdr: boolean;
  deepFusionSharpness: boolean;
  naturalSkinTone: boolean;
  beautyLevel: number; // 0 - 100
  portraitAperture: number; // 1.4 - 8.0
  resolution: ResolutionPreset;
  jpegQuality: JpegQuality;
  videoStabilization: boolean;
  audioEnabled: boolean;
  mirrorFrontCamera: boolean;
  thermalSaver: boolean;
  aspectRatio: AspectRatio;
  filter: FilterPreset;
  timer: TimerOption;
  flash: FlashMode;
  nightFrames: 3 | 4 | 5;
}

export interface ProControls {
  ev: number; // -2.0 to +2.0
  wb: WhiteBalancePreset;
  iso: number | null; // null = auto
  focusDistance: number | null; // null = auto
}

export interface FocusPoint {
  x: number; // normalized 0..1 relative to visible preview
  y: number; // normalized 0..1 relative to visible preview
  locked: boolean;
  timestamp: number;
}

export interface CapturedMediaItem {
  id: string;
  type: 'photo' | 'video';
  createdAt: number;
  blob: Blob;
  thumbnailBlob?: Blob;
  mimeType: string;
  extension: 'jpg' | 'mp4' | 'webm';
  width: number;
  height: number;
  sizeBytes: number;
  durationSec?: number;
  meta: {
    mode: CameraMode;
    facingMode: 'environment' | 'user';
    zoom: number;
    filter: FilterPreset;
    smartHdr: boolean;
    ev: number;
    aperture?: number;
    beautyLevel?: number;
    nightFrames?: number;
    stabilized?: boolean;
    hardwareApi: 'ImageCapture' | 'Canvas-HDR' | 'MediaRecorder';
  };
}

export const MODE_ORDER: CameraMode[] = [
  'cinematic',
  'video',
  'photo',
  'portrait',
  'night',
  'pro',
];

export const MODE_LABELS: Record<CameraMode, string> = {
  cinematic: 'Sinematik',
  video: 'Video',
  photo: 'Foto',
  portrait: 'Potret',
  night: 'Malam',
  pro: 'Pro',
};

export const FILTER_LABELS: Record<FilterPreset, string> = {
  natural: 'Natural',
  cinematic: 'Sinematik',
  warm: 'Hangat',
  cool: 'Sejuk',
};

export const DEFAULT_SETTINGS: CameraSettings = {
  gridEnabled: true,
  levelEnabled: true,
  smartHdr: true,
  deepFusionSharpness: true,
  naturalSkinTone: true,
  beautyLevel: 0,
  portraitAperture: 2.8,
  resolution: 'max',
  jpegQuality: 0.92,
  videoStabilization: true,
  audioEnabled: true,
  mirrorFrontCamera: true,
  thermalSaver: true,
  aspectRatio: '4:3',
  filter: 'natural',
  timer: 0,
  flash: 'off',
  nightFrames: 4,
};
