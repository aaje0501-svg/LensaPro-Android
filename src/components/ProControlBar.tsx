import React, {useState} from 'react';
import {
  CameraHardwareCapabilities,
  ProControls,
  WhiteBalancePreset,
} from '../types/camera';

interface ProControlBarProps {
  controls: ProControls;
  capabilities: CameraHardwareCapabilities | null;
  onChange: (patch: Partial<ProControls>) => void;
}

const WB_OPTIONS: Array<{value: WhiteBalancePreset; label: string}> = [
  {value: 'auto', label: 'AWB'},
  {value: '3200', label: '3200K'},
  {value: '4500', label: '4500K'},
  {value: '5500', label: '5500K'},
  {value: '7000', label: '7000K'},
];

type ProParam = 'ev' | 'wb' | 'iso' | 'focus';

export const ProControlBar: React.FC<ProControlBarProps> = ({
  controls,
  capabilities,
  onChange,
}) => {
  const [selected, setSelected] = useState<ProParam>('ev');

  const canIso = Boolean(capabilities?.supportsIso);
  const canFocus = Boolean(capabilities?.supportsFocusDistance);
  const evMin = capabilities?.supportsExposureCompensation
    ? capabilities.evMin
    : -2;
  const evMax = capabilities?.supportsExposureCompensation
    ? capabilities.evMax
    : 2;

  return (
    <div className="w-full bg-black/85 backdrop-blur-md border-t border-white/10 px-4 py-2.5 space-y-2.5">
      {/* Parameter Tabs (only real supported controls + EV/WB software fallback honestly labeled) */}
      <div className="flex items-center justify-center gap-4">
        <button
          type="button"
          onClick={() => setSelected('ev')}
          className={`min-h-[36px] px-2 flex flex-col items-center justify-center transition-colors ${
            selected === 'ev' ? 'text-[#FFD60A]' : 'text-white/65'
          }`}
        >
          <span className="text-[10px] tracking-wider uppercase">EV</span>
          <span className="font-mono text-xs tabular-nums">
            {controls.ev > 0 ? `+${controls.ev.toFixed(1)}` : controls.ev.toFixed(1)}
          </span>
        </button>

        <button
          type="button"
          onClick={() => setSelected('wb')}
          className={`min-h-[36px] px-2 flex flex-col items-center justify-center transition-colors ${
            selected === 'wb' ? 'text-[#FFD60A]' : 'text-white/65'
          }`}
        >
          <span className="text-[10px] tracking-wider uppercase">WB</span>
          <span className="font-mono text-xs tabular-nums">
            {controls.wb === 'auto' ? 'Auto' : `${controls.wb}K`}
          </span>
        </button>

        {canIso && (
          <button
            type="button"
            onClick={() => setSelected('iso')}
            className={`min-h-[36px] px-2 flex flex-col items-center justify-center transition-colors ${
              selected === 'iso' ? 'text-[#FFD60A]' : 'text-white/65'
            }`}
          >
            <span className="text-[10px] tracking-wider uppercase">ISO</span>
            <span className="font-mono text-xs tabular-nums">
              {controls.iso ?? 'Auto'}
            </span>
          </button>
        )}

        {canFocus && (
          <button
            type="button"
            onClick={() => setSelected('focus')}
            className={`min-h-[36px] px-2 flex flex-col items-center justify-center transition-colors ${
              selected === 'focus' ? 'text-[#FFD60A]' : 'text-white/65'
            }`}
          >
            <span className="text-[10px] tracking-wider uppercase">Fokus</span>
            <span className="font-mono text-xs tabular-nums">
              {controls.focusDistance === null
                ? 'Auto'
                : controls.focusDistance.toFixed(2)}
            </span>
          </button>
        )}
      </div>

      {/* Active slider / options */}
      {selected === 'ev' && (
        <div className="flex items-center gap-3">
          <span className="font-mono text-[11px] tabular-nums text-white/55">
            {evMin.toFixed(1)}
          </span>
          <input
            type="range"
            min={evMin}
            max={evMax}
            step={0.1}
            value={controls.ev}
            onChange={(e) => onChange({ev: Number(e.target.value)})}
            aria-label="Kompensasi pencahayaan EV"
            className="camera-slider flex-1"
          />
          <span className="font-mono text-[11px] tabular-nums text-white/55">
            +{evMax.toFixed(1)}
          </span>
          {controls.ev !== 0 && (
            <button
              type="button"
              onClick={() => onChange({ev: 0})}
              className="text-xs text-[#FFD60A] whitespace-nowrap shrink-0 px-1.5 py-1"
            >
              Reset
            </button>
          )}
        </div>
      )}

      {selected === 'wb' && (
        <div className="flex items-center justify-center gap-1.5 overflow-x-auto no-scrollbar">
          {WB_OPTIONS.map((opt) => {
            const active = controls.wb === opt.value;
            return (
              <button
                key={opt.value}
                type="button"
                onClick={() => onChange({wb: opt.value})}
                className={`min-h-[34px] px-3 font-mono text-xs tabular-nums rounded-full whitespace-nowrap shrink-0 transition-colors ${
                  active
                    ? 'bg-[#FFD60A] text-black font-semibold'
                    : 'bg-white/10 text-white/80 hover:bg-white/15'
                }`}
              >
                {opt.label}
              </button>
            );
          })}
        </div>
      )}

      {selected === 'iso' && canIso && capabilities && (
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() => onChange({iso: null})}
            className={`min-h-[32px] px-2.5 text-xs rounded-full whitespace-nowrap shrink-0 ${
              controls.iso === null
                ? 'bg-[#FFD60A] text-black font-semibold'
                : 'bg-white/10 text-white/80'
            }`}
          >
            Auto
          </button>
          <input
            type="range"
            min={capabilities.isoMin}
            max={capabilities.isoMax}
            step={50}
            value={controls.iso ?? capabilities.isoMin}
            onChange={(e) => onChange({iso: Number(e.target.value)})}
            aria-label="Pengaturan ISO manual"
            className="camera-slider flex-1"
          />
          <span className="font-mono text-xs tabular-nums text-white/80 w-10 text-right">
            {controls.iso ?? 'Auto'}
          </span>
        </div>
      )}

      {selected === 'focus' && canFocus && capabilities && (
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() => onChange({focusDistance: null})}
            className={`min-h-[32px] px-2.5 text-xs rounded-full whitespace-nowrap shrink-0 ${
              controls.focusDistance === null
                ? 'bg-[#FFD60A] text-black font-semibold'
                : 'bg-white/10 text-white/80'
            }`}
          >
            AF
          </button>
          <input
            type="range"
            min={capabilities.focusDistMin}
            max={capabilities.focusDistMax}
            step={0.05}
            value={controls.focusDistance ?? capabilities.focusDistMin}
            onChange={(e) => onChange({focusDistance: Number(e.target.value)})}
            aria-label="Jarak fokus manual"
            className="camera-slider flex-1"
          />
        </div>
      )}
    </div>
  );
};
