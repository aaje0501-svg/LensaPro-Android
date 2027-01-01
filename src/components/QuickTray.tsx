import React from 'react';
import {
  AspectRatio,
  CameraMode,
  CameraSettings,
  FILTER_LABELS,
  FilterPreset,
} from '../types/camera';

interface QuickTrayProps {
  mode: CameraMode;
  settings: CameraSettings;
  onUpdateSettings: (patch: Partial<CameraSettings>) => void;
}

const FILTERS: FilterPreset[] = ['natural', 'cinematic', 'warm', 'cool'];
const RATIOS: AspectRatio[] = ['4:3', '16:9', '1:1'];
const APERTURES = [1.4, 2.0, 2.8, 4.0, 5.6, 8.0];
const NIGHT_FRAMES: Array<3 | 4 | 5> = [3, 4, 5];

export const QuickTray: React.FC<QuickTrayProps> = ({
  mode,
  settings,
  onUpdateSettings,
}) => {
  return (
    <div className="w-full bg-black/85 backdrop-blur-md border-t border-white/10 px-4 py-3 space-y-3">
      {/* Row 1: Photographic Styles / Filter */}
      <div className="flex items-center justify-between gap-2">
        <span className="text-xs text-white/60 whitespace-nowrap shrink-0">
          Gaya
        </span>
        <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
          {FILTERS.map((f) => {
            const active = settings.filter === f;
            return (
              <button
                key={f}
                type="button"
                onClick={() => onUpdateSettings({filter: f})}
                className={`min-h-[36px] px-3 text-xs font-medium rounded-full whitespace-nowrap shrink-0 transition-colors ${
                  active
                    ? 'bg-[#FFD60A] text-black'
                    : 'bg-white/10 text-white/85 hover:bg-white/15'
                }`}
              >
                {FILTER_LABELS[f]}
              </button>
            );
          })}
        </div>
      </div>

      {/* Row 2: Context controls based on mode */}
      {mode === 'portrait' && (
        <div className="flex items-center justify-between gap-2">
          <span className="text-xs text-white/60 whitespace-nowrap shrink-0">
            Bukaan
          </span>
          <div className="flex items-center gap-1 overflow-x-auto no-scrollbar">
            {APERTURES.map((ap) => {
              const active = settings.portraitAperture === ap;
              return (
                <button
                  key={ap}
                  type="button"
                  onClick={() => onUpdateSettings({portraitAperture: ap})}
                  className={`min-h-[34px] px-2.5 font-mono text-xs tabular-nums rounded-full whitespace-nowrap shrink-0 transition-colors ${
                    active
                      ? 'bg-[#FFD60A] text-black font-semibold'
                      : 'bg-white/10 text-white/80 hover:bg-white/15'
                  }`}
                >
                  f/{ap.toFixed(1)}
                </button>
              );
            })}
          </div>
        </div>
      )}

      {mode === 'night' && (
        <div className="flex items-center justify-between gap-2">
          <span className="text-xs text-white/60 whitespace-nowrap shrink-0">
            Frame Malam
          </span>
          <div className="flex items-center gap-1.5">
            {NIGHT_FRAMES.map((n) => {
              const active = settings.nightFrames === n;
              return (
                <button
                  key={n}
                  type="button"
                  onClick={() => onUpdateSettings({nightFrames: n})}
                  className={`min-h-[34px] px-3 font-mono text-xs tabular-nums rounded-full whitespace-nowrap shrink-0 transition-colors ${
                    active
                      ? 'bg-[#FFD60A] text-black font-semibold'
                      : 'bg-white/10 text-white/80 hover:bg-white/15'
                  }`}
                >
                  {n}x
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* Beauty slider (natural texture-preserving) */}
      {mode !== 'video' && mode !== 'cinematic' && (
        <div className="flex items-center gap-3">
          <span className="text-xs text-white/60 whitespace-nowrap shrink-0 w-14">
            Beauty
          </span>
          <input
            type="range"
            min={0}
            max={100}
            step={5}
            value={settings.beautyLevel}
            onChange={(e) =>
              onUpdateSettings({beautyLevel: Number(e.target.value)})
            }
            aria-label="Tingkat Beauty alami"
            className="camera-slider flex-1"
          />
          <span className="font-mono text-xs tabular-nums text-white/85 w-9 text-right">
            {settings.beautyLevel}%
          </span>
        </div>
      )}

      {/* Aspect ratio + Smart HDR toggle */}
      <div className="flex items-center justify-between gap-2 pt-0.5">
        <div className="flex items-center gap-1">
          {RATIOS.map((r) => {
            const active = settings.aspectRatio === r;
            return (
              <button
                key={r}
                type="button"
                onClick={() => onUpdateSettings({aspectRatio: r})}
                className={`min-h-[34px] px-2.5 font-mono text-xs tabular-nums rounded-md whitespace-nowrap shrink-0 transition-colors ${
                  active
                    ? 'bg-white/20 text-[#FFD60A] font-semibold'
                    : 'text-white/65 hover:text-white'
                }`}
              >
                {r}
              </button>
            );
          })}
        </div>

        <button
          type="button"
          onClick={() => onUpdateSettings({smartHdr: !settings.smartHdr})}
          className={`min-h-[34px] px-3 text-xs font-medium rounded-full whitespace-nowrap shrink-0 transition-colors ${
            settings.smartHdr
              ? 'bg-[#FFD60A]/20 text-[#FFD60A]'
              : 'bg-white/10 text-white/60'
          }`}
        >
          Smart HDR {settings.smartHdr ? 'Aktif' : 'Mati'}
        </button>
      </div>
    </div>
  );
};
