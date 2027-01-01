import {
  AspectRatio,
  CameraMode,
  CameraSettings,
  FilterPreset,
  FocusPoint,
  WhiteBalancePreset,
} from '../types/camera';

export interface ProcessPhotoOptions {
  mode: CameraMode;
  settings: CameraSettings;
  ev: number; // software EV bias (-2..+2)
  wb: WhiteBalancePreset;
  zoom: number; // total desired zoom
  hardwareZoomApplied: number; // zoom already handled by hardware lens
  mirror: boolean;
  focusPoint: FocusPoint | null;
  maxEdgePx: number; // thermal-safe ceiling for Vivo Y16
}

/**
 * Compute CSS preview filter that visually approximates the computational
 * look at 60fps with zero canvas overhead on Vivo Y16.
 */
export function getPreviewFilterCss(
  filter: FilterPreset,
  ev: number,
  wb: WhiteBalancePreset,
  smartHdr: boolean,
  mode: CameraMode
): string {
  const parts: string[] = [];

  // Software exposure compensation approximation
  const brightnessBase = Math.pow(2, ev * 0.28);
  const modeBrightness = mode === 'night' ? 1.12 : 1.0;
  parts.push(`brightness(${(brightnessBase * modeBrightness).toFixed(3)})`);

  // Contrast & saturation by photographic style (tuned to stay natural like iPhone)
  switch (filter) {
    case 'cinematic':
      parts.push(`contrast(${smartHdr ? 1.09 : 1.12})`);
      parts.push('saturate(0.92)');
      parts.push('sepia(0.08)');
      break;
    case 'warm':
      parts.push(`contrast(${smartHdr ? 1.03 : 1.06})`);
      parts.push('saturate(1.06)');
      parts.push('sepia(0.14)');
      break;
    case 'cool':
      parts.push(`contrast(${smartHdr ? 1.04 : 1.07})`);
      parts.push('saturate(0.96)');
      parts.push('hue-rotate(-8deg)');
      break;
    case 'natural':
    default:
      parts.push(`contrast(${smartHdr ? 1.02 : 1.05})`);
      parts.push('saturate(1.04)');
      break;
  }

  // White balance preview shift
  if (wb === '3200') {
    parts.push('sepia(0.18) hue-rotate(-10deg)');
  } else if (wb === '4500') {
    parts.push('sepia(0.09)');
  } else if (wb === '7000') {
    parts.push('hue-rotate(10deg) saturate(0.95)');
  }

  return parts.join(' ');
}

function getWbGains(wb: WhiteBalancePreset): [number, number, number] {
  switch (wb) {
    case '3200':
      return [1.12, 1.01, 0.86];
    case '4500':
      return [1.05, 1.01, 0.94];
    case '5500':
      return [1.0, 1.0, 1.0];
    case '7000':
      return [0.91, 0.99, 1.11];
    case 'auto':
    default:
      return [1.0, 1.0, 1.0];
  }
}

function getCropRect(
  srcW: number,
  srcH: number,
  aspectRatio: AspectRatio,
  digitalZoom: number
): {sx: number; sy: number; sw: number; sh: number} {
  let targetRatio = 4 / 3;
  if (aspectRatio === '16:9') targetRatio = 16 / 9;
  if (aspectRatio === '1:1') targetRatio = 1;

  // Match orientation of source frame (portrait vs landscape)
  const srcRatio = srcW / srcH;
  const effectiveRatio =
    srcRatio < 1 && targetRatio > 1 ? 1 / targetRatio : targetRatio;

  let baseW = srcW;
  let baseH = srcH;
  if (srcRatio > effectiveRatio) {
    baseW = srcH * effectiveRatio;
  } else {
    baseH = srcW / effectiveRatio;
  }

  const safeZoom = Math.max(1, digitalZoom);
  const sw = baseW / safeZoom;
  const sh = baseH / safeZoom;
  const sx = (srcW - sw) / 2;
  const sy = (srcH - sh) / 2;
  return {sx, sy, sw, sh};
}

/**
 * Compute gentle automatic white balance gains using gray-world with highlight exclusion.
 */
function computeAutoWhiteBalance(data: Uint8ClampedArray): [number, number, number] {
  let sumR = 0;
  let sumG = 0;
  let sumB = 0;
  let count = 0;
  // Subsample aggressively for speed on Vivo Y16
  const stride = 4 * 24;
  for (let i = 0; i < data.length; i += stride) {
    const r = data[i];
    const g = data[i + 1];
    const b = data[i + 2];
    const lum = 0.299 * r + 0.587 * g + 0.114 * b;
    if (lum > 30 && lum < 225) {
      sumR += r;
      sumG += g;
      sumB += b;
      count++;
    }
  }
  if (count < 50) return [1, 1, 1];
  const avgR = sumR / count;
  const avgG = sumG / count;
  const avgB = sumB / count;
  const avgGray = (avgR + avgG + avgB) / 3;

  // Clamp gently (max ±8%) so sunset/golden hour scenes keep their natural mood
  const clampGain = (v: number) => Math.max(0.92, Math.min(1.08, v));
  return [
    clampGain(avgGray / Math.max(1, avgR)) * 0.55 + 0.45,
    clampGain(avgGray / Math.max(1, avgG)) * 0.55 + 0.45,
    clampGain(avgGray / Math.max(1, avgB)) * 0.55 + 0.45,
  ];
}

/**
 * Build a 256-entry Smart HDR tone mapping LUT:
 * lifts shadows smoothly, protects sky/skin highlights, adds subtle iPhone-style S-curve.
 */
function buildToneLut(
  ev: number,
  smartHdr: boolean,
  isNight: boolean
): Uint8ClampedArray {
  const lut = new Uint8ClampedArray(256);
  const evGain = Math.pow(2, ev * 0.42);
  for (let i = 0; i < 256; i++) {
    let x = i / 255;

    // EV adjustment in pseudo-linear space
    x = Math.pow(Math.max(0, x), 2.0) * evGain;
    x = Math.pow(x, 1 / 2.0);

    if (smartHdr || isNight) {
      // Shadow lift & highlight roll-off curve inspired by Smart HDR
      const shadowLift = isNight ? 0.22 : 0.11;
      const lifted = x + shadowLift * Math.pow(1 - Math.min(1, x), 2.6) * Math.min(1, x * 2.4);
      // Soft knee highlight compression above 0.72 so skies retain clouds
      const highlightCompressed =
        lifted > 0.72
          ? 0.72 + (1 - Math.exp(-((lifted - 0.72) * 3.1))) * 0.28
          : lifted;
      x = highlightCompressed;
    }

    // Subtle filmic S-curve for natural depth without harsh contrast
    const s = x * x * (3 - 2 * x);
    const sMix = smartHdr ? 0.14 : 0.18;
    x = x * (1 - sMix) + s * sMix;

    lut[i] = Math.max(0, Math.min(255, Math.round(x * 255)));
  }
  return lut;
}

/**
 * Edge-aware Deep Fusion-inspired unsharp mask + lightweight natural beauty softening.
 * Operates in-place with one scratch copy. Designed to run in ~120ms on mid/entry Android.
 */
function applyDetailAndBeautyPass(
  data: Uint8ClampedArray,
  width: number,
  height: number,
  sharpenStrength: number,
  beautyStrength: number,
  protectSkin: boolean
) {
  if (sharpenStrength <= 0 && beautyStrength <= 0) return;

  const src = new Uint8ClampedArray(data);
  const w4 = width * 4;
  const edgeThreshold = 14; // avoids amplifying flat sensor noise

  for (let y = 1; y < height - 1; y++) {
    const row = y * w4;
    for (let x = 1; x < width - 1; x++) {
      const i = row + x * 4;
      const r = src[i];
      const g = src[i + 1];
      const b = src[i + 2];

      // 4-neighbor average (fast local low-pass)
      const nR = (src[i - 4] + src[i + 4] + src[i - w4] + src[i + w4]) * 0.25;
      const nG =
        (src[i - 3] + src[i + 5] + src[i - w4 + 1] + src[i + w4 + 1]) * 0.25;
      const nB =
        (src[i - 2] + src[i + 6] + src[i - w4 + 2] + src[i + w4 + 2]) * 0.25;

      const dR = r - nR;
      const dG = g - nG;
      const dB = b - nB;
      const lumDiff = Math.abs(0.299 * dR + 0.587 * dG + 0.114 * dB);

      // Simple RGB skin heuristic to preserve natural texture & avoid chalky whitening
      const isSkin =
        protectSkin &&
        r > 78 &&
        g > 40 &&
        b > 22 &&
        r > g &&
        g > b &&
        r - g >= 10 &&
        Math.abs(r - b) > 15;

      // Beauty mode: smooth only subtle skin variations (keeps eyes/brows/lips crisp)
      if (beautyStrength > 0 && isSkin && lumDiff < 26) {
        const blend = beautyStrength * 0.52 * (1 - lumDiff / 26);
        data[i] = Math.max(0, Math.min(255, Math.round(r * (1 - blend) + nR * blend)));
        data[i + 1] = Math.max(0, Math.min(255, Math.round(g * (1 - blend) + nG * blend)));
        data[i + 2] = Math.max(0, Math.min(255, Math.round(b * (1 - blend) + nB * blend)));
      } else if (sharpenStrength > 0 && lumDiff > edgeThreshold && lumDiff < 75) {
        // Gentle adaptive sharpening: reduce sharpening slightly on skin so faces look natural
        const factor = isSkin ? sharpenStrength * 0.35 : sharpenStrength;
        data[i] = Math.max(0, Math.min(255, Math.round(r + dR * factor)));
        data[i + 1] = Math.max(0, Math.min(255, Math.round(g + dG * factor)));
        data[i + 2] = Math.max(0, Math.min(255, Math.round(b + dB * factor)));
      }
    }
  }
}

/**
 * Lightweight optical bokeh compositing for Portrait mode.
 * Draws a blurred copy behind an elliptical sharp mask centered on focusPoint.
 */
function applyPortraitBokeh(
  ctx: CanvasRenderingContext2D,
  canvas: HTMLCanvasElement,
  aperture: number,
  focusPoint: FocusPoint | null
) {
  const w = canvas.width;
  const h = canvas.height;
  // f/1.4 => strongest blur, f/8.0 => mildest blur
  const normalized = Math.max(0, Math.min(1, (8.0 - aperture) / (8.0 - 1.4)));
  const blurPx = Math.round((Math.min(w, h) / 110) * (0.35 + normalized * 1.15));
  if (blurPx < 2) return;

  // Create downscaled blurred background (much faster & cooler on Vivo Y16)
  const scale = 0.5;
  const blurCanvas = document.createElement('canvas');
  blurCanvas.width = Math.max(1, Math.round(w * scale));
  blurCanvas.height = Math.max(1, Math.round(h * scale));
  const bCtx = blurCanvas.getContext('2d');
  if (!bCtx) return;

  bCtx.filter = `blur(${Math.max(1, Math.round(blurPx * scale))}px)`;
  bCtx.drawImage(canvas, 0, 0, blurCanvas.width, blurCanvas.height);

  // Create sharp subject mask
  const sharpCanvas = document.createElement('canvas');
  sharpCanvas.width = w;
  sharpCanvas.height = h;
  const sCtx = sharpCanvas.getContext('2d');
  if (!sCtx) return;
  sCtx.drawImage(canvas, 0, 0);

  const fx = (focusPoint?.x ?? 0.5) * w;
  const fy = (focusPoint?.y ?? 0.42) * h;
  const rx = Math.min(w, h) * (0.28 + (1 - normalized) * 0.14);
  const ry = Math.min(w, h) * (0.38 + (1 - normalized) * 0.16);

  sCtx.globalCompositeOperation = 'destination-in';
  const maxR = Math.max(rx, ry);
  sCtx.save();
  sCtx.translate(fx, fy);
  sCtx.scale(rx / maxR, ry / maxR);
  const grad = sCtx.createRadialGradient(0, 0, maxR * 0.45, 0, 0, maxR * 1.05);
  grad.addColorStop(0, 'rgba(0,0,0,1)');
  grad.addColorStop(0.62, 'rgba(0,0,0,0.92)');
  grad.addColorStop(1, 'rgba(0,0,0,0)');
  sCtx.fillStyle = grad;
  sCtx.beginPath();
  sCtx.arc(0, 0, maxR * 1.1, 0, Math.PI * 2);
  sCtx.fill();
  sCtx.restore();

  // Composite blurred BG + sharp feathered subject
  ctx.save();
  ctx.globalCompositeOperation = 'source-over';
  ctx.drawImage(blurCanvas, 0, 0, w, h);
  ctx.drawImage(sharpCanvas, 0, 0);
  ctx.restore();
}

/**
 * Full computational photography pipeline operating on a Canvas/ImageBitmap/Video frame.
 * Returns a high-quality JPEG Blob plus a compact thumbnail Blob.
 */
export async function processCapturedFrames(
  frames: Array<HTMLCanvasElement | HTMLVideoElement | ImageBitmap>,
  options: ProcessPhotoOptions
): Promise<{
  blob: Blob;
  thumbnailBlob: Blob;
  width: number;
  height: number;
}> {
  if (frames.length === 0) {
    throw new Error('Tidak ada frame kamera yang tersedia.');
  }

  const first = frames[0];
  const srcW =
    first instanceof HTMLVideoElement
      ? first.videoWidth
      : first.width;
  const srcH =
    first instanceof HTMLVideoElement
      ? first.videoHeight
      : first.height;

  if (!srcW || !srcH) {
    throw new Error('Resolusi sensor belum siap.');
  }

  const digitalZoom = Math.max(1, options.zoom / Math.max(1, options.hardwareZoomApplied));
  const {sx, sy, sw, sh} = getCropRect(
    srcW,
    srcH,
    options.settings.aspectRatio,
    digitalZoom
  );

  // Respect thermal/memory ceiling while preserving high detail
  const scale = Math.min(1, options.maxEdgePx / Math.max(sw, sh));
  const outW = Math.max(2, Math.round(sw * scale));
  const outH = Math.max(2, Math.round(sh * scale));

  const workCanvas = document.createElement('canvas');
  workCanvas.width = outW;
  workCanvas.height = outH;
  const ctx = workCanvas.getContext('2d', {willReadFrequently: true});
  if (!ctx) throw new Error('Gagal menginisialisasi kanvas pemrosesan.');

  // Multi-frame temporal averaging (Night Mode noise reduction & dynamic range boost)
  if (frames.length > 1) {
    const accum = new Uint32Array(outW * outH * 4);
    for (let f = 0; f < frames.length; f++) {
      ctx.save();
      ctx.clearRect(0, 0, outW, outH);
      if (options.mirror) {
        ctx.translate(outW, 0);
        ctx.scale(-1, 1);
      }
      ctx.drawImage(frames[f], sx, sy, sw, sh, 0, 0, outW, outH);
      ctx.restore();

      const img = ctx.getImageData(0, 0, outW, outH).data;
      for (let i = 0; i < img.length; i++) {
        accum[i] += img[i];
      }
    }
    const outImg = ctx.createImageData(outW, outH);
    const inv = 1 / frames.length;
    for (let i = 0; i < accum.length; i++) {
      outImg.data[i] = Math.round(accum[i] * inv);
    }
    ctx.putImageData(outImg, 0, 0);
  } else {
    ctx.save();
    if (options.mirror) {
      ctx.translate(outW, 0);
      ctx.scale(-1, 1);
    }
    ctx.drawImage(first, sx, sy, sw, sh, 0, 0, outW, outH);
    ctx.restore();
  }

  // Pixel-level tone, WB, skin protection, and photographic style grading
  const imageData = ctx.getImageData(0, 0, outW, outH);
  const data = imageData.data;

  const isNight = options.mode === 'night';
  const lut = buildToneLut(options.ev, options.settings.smartHdr, isNight);
  const [wbR, wbG, wbB] =
    options.wb === 'auto'
      ? computeAutoWhiteBalance(data)
      : getWbGains(options.wb);

  const filter = options.settings.filter;
  const protectSkin = options.settings.naturalSkinTone;

  for (let i = 0; i < data.length; i += 4) {
    let r = lut[Math.min(255, Math.max(0, Math.round(data[i] * wbR)))];
    let g = lut[Math.min(255, Math.max(0, Math.round(data[i + 1] * wbG)))];
    let b = lut[Math.min(255, Math.max(0, Math.round(data[i + 2] * wbB)))];

    // Natural iPhone skin-tone check
    const isSkin =
      protectSkin &&
      r > 80 &&
      g > 42 &&
      b > 24 &&
      r > g &&
      g > b &&
      r - g >= 8;

    const lum = 0.299 * r + 0.587 * g + 0.114 * b;

    // Vibrance / style color science
    let sat = 1.04;
    if (filter === 'cinematic') {
      sat = 0.92;
      // Subtle teal shadows + warm highlights
      if (lum < 110) {
        const s = (110 - lum) / 110;
        r -= s * 5;
        b += s * 7;
      } else if (lum > 155) {
        const h = (lum - 155) / 100;
        r += h * 7;
        g += h * 3;
        b -= h * 5;
      }
    } else if (filter === 'warm') {
      sat = 1.07;
      r += 7;
      g += 2;
      b -= 6;
    } else if (filter === 'cool') {
      sat = 0.97;
      r -= 6;
      b += 9;
    }

    if (isSkin) {
      // Gentle natural warmth, prevent overly white/pale faces
      r = r * 0.97 + 4.5;
      g = g * 0.985;
      b = b * 0.97;
      sat = Math.min(sat, 1.03);
    }

    // Apply saturation around luminance
    r = lum + (r - lum) * sat;
    g = lum + (g - lum) * sat;
    b = lum + (b - lum) * sat;

    data[i] = Math.max(0, Math.min(255, Math.round(r)));
    data[i + 1] = Math.max(0, Math.min(255, Math.round(g)));
    data[i + 2] = Math.max(0, Math.min(255, Math.round(b)));
  }

  // Deep Fusion-inspired sharpening & natural beauty pass (skip heavy pass if >2MP on low-end)
  const sharpenStrength = options.settings.deepFusionSharpness
    ? isNight
      ? 0.24
      : 0.34
    : 0;
  const beautyStrength = options.settings.beautyLevel / 100;
  if (sharpenStrength > 0 || beautyStrength > 0) {
    applyDetailAndBeautyPass(
      data,
      outW,
      outH,
      sharpenStrength,
      beautyStrength,
      protectSkin
    );
  }

  ctx.putImageData(imageData, 0, 0);

  // Portrait optical bokeh pass
  if (options.mode === 'portrait') {
    applyPortraitBokeh(
      ctx,
      workCanvas,
      options.settings.portraitAperture,
      options.focusPoint
    );
  }

  // Encode JPEG at user-selected high quality
  const blob = await new Promise<Blob>((resolve, reject) => {
    workCanvas.toBlob(
      (b) => (b ? resolve(b) : reject(new Error('Gagal menyimpan JPEG.'))),
      'image/jpeg',
      options.settings.jpegQuality
    );
  });

  // Compact thumbnail for fast Gallery rendering on Vivo Y16 RAM
  const thumbMax = 280;
  const tScale = Math.min(1, thumbMax / Math.max(outW, outH));
  const thumbCanvas = document.createElement('canvas');
  thumbCanvas.width = Math.max(1, Math.round(outW * tScale));
  thumbCanvas.height = Math.max(1, Math.round(outH * tScale));
  const tCtx = thumbCanvas.getContext('2d');
  tCtx?.drawImage(workCanvas, 0, 0, thumbCanvas.width, thumbCanvas.height);

  const thumbnailBlob = await new Promise<Blob>((resolve) => {
    thumbCanvas.toBlob((b) => resolve(b || blob), 'image/jpeg', 0.78);
  });

  return {blob, thumbnailBlob, width: outW, height: outH};
}

/**
 * Create a quick JPEG poster frame from a live video element when recording stops.
 */
export async function captureVideoPoster(
  video: HTMLVideoElement,
  mirror: boolean
): Promise<Blob | undefined> {
  if (!video.videoWidth || !video.videoHeight) return undefined;
  const maxDim = 320;
  const scale = Math.min(1, maxDim / Math.max(video.videoWidth, video.videoHeight));
  const c = document.createElement('canvas');
  c.width = Math.max(1, Math.round(video.videoWidth * scale));
  c.height = Math.max(1, Math.round(video.videoHeight * scale));
  const ctx = c.getContext('2d');
  if (!ctx) return undefined;
  if (mirror) {
    ctx.translate(c.width, 0);
    ctx.scale(-1, 1);
  }
  ctx.drawImage(video, 0, 0, c.width, c.height);
  return new Promise((resolve) => c.toBlob((b) => resolve(b ?? undefined), 'image/jpeg', 0.8));
}
