import React, {useState} from 'react';
import {Trash2, X} from 'lucide-react';
import {
  CameraHardwareCapabilities,
  CameraSettings,
  JpegQuality,
  ResolutionPreset,
} from '../types/camera';
import {PWAInstallButton} from './PWAInstallButton';

interface SettingsSheetProps {
  settings: CameraSettings;
  capabilities: CameraHardwareCapabilities | null;
  actualResolution: {width: number; height: number; fps: number} | null;
  mediaCount: number;
  deviceHints: {
    deviceMemoryGb: number | null;
    cores: number | null;
    isAndroid: boolean;
    isLikelyVivo: boolean;
    recommendLiteProcessing: boolean;
  };
  onUpdateSettings: (patch: Partial<CameraSettings>) => void;
  onClearGallery: () => void;
  onClose: () => void;
}

const ToggleRow: React.FC<{
  label: string;
  description?: string;
  checked: boolean;
  onToggle: () => void;
}> = ({label, description, checked, onToggle}) => (
  <button
    type="button"
    onClick={onToggle}
    className="w-full min-h-[52px] flex items-center justify-between gap-4 py-2.5 text-left"
  >
    <div className="min-w-0">
      <div className="text-sm text-white">{label}</div>
      {description && (
        <div className="text-xs text-white/50 mt-0.5 leading-snug">
          {description}
        </div>
      )}
    </div>
    <div
      className={`relative h-7 w-12 shrink-0 rounded-full transition-colors ${
        checked ? 'bg-[#FFD60A]' : 'bg-white/20'
      }`}
    >
      <div
        className={`absolute top-0.5 h-6 w-6 rounded-full bg-white shadow transition-transform ${
          checked ? 'translate-x-5.5' : 'translate-x-0.5'
        }`}
      />
    </div>
  </button>
);

export const SettingsSheet: React.FC<SettingsSheetProps> = ({
  settings,
  capabilities,
  actualResolution,
  mediaCount,
  deviceHints,
  onUpdateSettings,
  onClearGallery,
  onClose,
}) => {
  const [confirmClear, setConfirmClear] = useState(false);

  const resolutions: Array<{value: ResolutionPreset; label: string}> = [
    {value: 'max', label: 'Maks'},
    {value: '1080p', label: '1080p'},
    {value: '720p', label: '720p'},
  ];

  const qualities: Array<{value: JpegQuality; label: string}> = [
    {value: 0.95, label: '95%'},
    {value: 0.92, label: '92%'},
    {value: 0.85, label: '85%'},
  ];

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Pengaturan Kamera"
      className="fixed inset-0 z-50 flex items-end md:items-center justify-center bg-black/70 backdrop-blur-sm"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-lg max-h-[88dvh] flex flex-col rounded-t-3xl md:rounded-3xl bg-[#111113] border border-white/10 text-white overflow-hidden"
      >
        {/* Drag handle on mobile */}
        <div className="md:hidden pt-2.5 flex justify-center">
          <div className="w-10 h-1 rounded-full bg-white/25" />
        </div>

        {/* Header */}
        <div className="flex items-center justify-between px-5 py-3.5 border-b border-white/10 shrink-0">
          <h2 className="text-base font-semibold">Pengaturan Kamera</h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup pengaturan"
            className="min-h-[44px] min-w-[44px] -mr-2 flex items-center justify-center text-white/70 hover:text-white"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Scrollable body */}
        <div className="flex-1 overflow-y-auto px-5 py-4 space-y-6 pb-safe">
          {/* Install PWA */}
          <PWAInstallButton />

          {/* Pemrosesan Foto */}
          <section className="space-y-1">
            <h3 className="text-xs font-semibold text-white/50 tracking-wide">
              Kualitas Fotografi
            </h3>
            <div className="divide-y divide-white/10">
              <ToggleRow
                label="Smart HDR"
                description="Detail langit dan bayangan seimbang dengan rentang dinamis luas."
                checked={settings.smartHdr}
                onToggle={() =>
                  onUpdateSettings({smartHdr: !settings.smartHdr})
                }
              />
              <ToggleRow
                label="Ketajaman Deep Fusion"
                description="Mikro-kontras adaptif yang tajam tanpa noise berlebih."
                checked={settings.deepFusionSharpness}
                onToggle={() =>
                  onUpdateSettings({
                    deepFusionSharpness: !settings.deepFusionSharpness,
                  })
                }
              />
              <ToggleRow
                label="Warna Kulit Alami"
                description="Menjaga skin tone tetap natural dan tidak terlihat pucat."
                checked={settings.naturalSkinTone}
                onToggle={() =>
                  onUpdateSettings({naturalSkinTone: !settings.naturalSkinTone})
                }
              />
            </div>

            {/* Resolusi */}
            <div className="pt-3 flex items-center justify-between gap-4">
              <span className="text-sm text-white">Resolusi</span>
              <div className="flex items-center gap-1 p-1 bg-white/10 rounded-lg">
                {resolutions.map((r) => (
                  <button
                    key={r.value}
                    type="button"
                    onClick={() => onUpdateSettings({resolution: r.value})}
                    className={`min-h-[34px] px-3 text-xs font-medium rounded-md whitespace-nowrap transition-colors ${
                      settings.resolution === r.value
                        ? 'bg-[#FFD60A] text-black'
                        : 'text-white/75'
                    }`}
                  >
                    {r.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Kualitas JPEG */}
            <div className="pt-3 flex items-center justify-between gap-4">
              <span className="text-sm text-white">Kualitas JPEG</span>
              <div className="flex items-center gap-1 p-1 bg-white/10 rounded-lg">
                {qualities.map((q) => (
                  <button
                    key={q.value}
                    type="button"
                    onClick={() => onUpdateSettings({jpegQuality: q.value})}
                    className={`min-h-[34px] px-3 font-mono text-xs tabular-nums font-medium rounded-md whitespace-nowrap transition-colors ${
                      settings.jpegQuality === q.value
                        ? 'bg-[#FFD60A] text-black'
                        : 'text-white/75'
                    }`}
                  >
                    {q.label}
                  </button>
                ))}
              </div>
            </div>
          </section>

          {/* Komposisi & Video */}
          <section className="space-y-1">
            <h3 className="text-xs font-semibold text-white/50 tracking-wide">
              Komposisi & Video
            </h3>
            <div className="divide-y divide-white/10">
              <ToggleRow
                label="Grid 3×3"
                checked={settings.gridEnabled}
                onToggle={() =>
                  onUpdateSettings({gridEnabled: !settings.gridEnabled})
                }
              />
              <ToggleRow
                label="Garis Kemiringan (Level)"
                description="Memakai sensor orientasi perangkat jika tersedia."
                checked={settings.levelEnabled}
                onToggle={() =>
                  onUpdateSettings({levelEnabled: !settings.levelEnabled})
                }
              />
              <ToggleRow
                label="Cermin Kamera Depan"
                checked={settings.mirrorFrontCamera}
                onToggle={() =>
                  onUpdateSettings({
                    mirrorFrontCamera: !settings.mirrorFrontCamera,
                  })
                }
              />
              <ToggleRow
                label="Rekam Audio Video"
                checked={settings.audioEnabled}
                onToggle={() =>
                  onUpdateSettings({audioEnabled: !settings.audioEnabled})
                }
              />
              <ToggleRow
                label="Hemat Daya & Suhu"
                description="Optimasi ringan agar Vivo Y16 tidak cepat panas atau force close."
                checked={settings.thermalSaver}
                onToggle={() =>
                  onUpdateSettings({thermalSaver: !settings.thermalSaver})
                }
              />
            </div>
          </section>

          {/* Honest Hardware Diagnostics */}
          <section className="space-y-2.5">
            <h3 className="text-xs font-semibold text-white/50 tracking-wide">
              Kemampuan Sensor Perangkat
            </h3>
            <div className="rounded-2xl bg-white/[0.04] border border-white/10 p-4 space-y-2 text-xs">
              {capabilities ? (
                <>
                  <div className="flex justify-between gap-4">
                    <span className="text-white/55">Sensor aktif</span>
                    <span className="text-white text-right truncate max-w-[60%]">
                      {capabilities.label}
                    </span>
                  </div>
                  <div className="flex justify-between gap-4">
                    <span className="text-white/55">Resolusi stream</span>
                    <span className="font-mono tabular-nums text-white">
                      {actualResolution
                        ? `${actualResolution.width}×${actualResolution.height} @ ${actualResolution.fps}fps`
                        : `${capabilities.maxWidth}×${capabilities.maxHeight}`}
                    </span>
                  </div>
                  <div className="flex justify-between gap-4">
                    <span className="text-white/55">Format video</span>
                    <span className="font-mono text-white">
                      {capabilities.videoExtension.toUpperCase()}
                    </span>
                  </div>
                  <div className="flex justify-between gap-4">
                    <span className="text-white/55">Lampu flash hardware</span>
                    <span className="text-white">
                      {capabilities.supportsTorch
                        ? 'Didukung'
                        : capabilities.facingMode === 'user'
                        ? 'Screen flash'
                        : 'Tidak didukung'}
                    </span>
                  </div>
                  <div className="flex justify-between gap-4">
                    <span className="text-white/55">Zoom lensa hardware</span>
                    <span className="text-white">
                      {capabilities.supportsHardwareZoom
                        ? `${capabilities.zoomMin.toFixed(1)}×–${capabilities.zoomMax.toFixed(1)}×`
                        : 'Zoom digital halus'}
                    </span>
                  </div>
                  <div className="flex justify-between gap-4">
                    <span className="text-white/55">Exposure / EV hardware</span>
                    <span className="text-white">
                      {capabilities.supportsExposureCompensation
                        ? 'Didukung'
                        : 'Penyesuaian software'}
                    </span>
                  </div>
                  <div className="flex justify-between gap-4">
                    <span className="text-white/55">ISO manual hardware</span>
                    <span className="text-white">
                      {capabilities.supportsIso
                        ? `${capabilities.isoMin}–${capabilities.isoMax}`
                        : 'Otomatis oleh sensor'}
                    </span>
                  </div>
                  <div className="flex justify-between gap-4">
                    <span className="text-white/55">API pengambilan foto</span>
                    <span className="text-white">
                      {capabilities.supportsImageCapture
                        ? 'ImageCapture + HDR'
                        : 'Canvas HDR'}
                    </span>
                  </div>
                  {deviceHints.deviceMemoryGb && (
                    <div className="flex justify-between gap-4">
                      <span className="text-white/55">Memori perangkat</span>
                      <span className="font-mono tabular-nums text-white">
                        {deviceHints.deviceMemoryGb} GB RAM
                      </span>
                    </div>
                  )}
                </>
              ) : (
                <p className="text-white/55">
                  Izinkan akses kamera untuk melihat kemampuan sensor asli
                  perangkat.
                </p>
              )}
              <p className="pt-2 border-t border-white/10 text-[11px] text-white/45 leading-relaxed">
                Versi web ini mengakses kamera melalui API standar Chrome
                Android (berbasis Camera2 di perangkat Android modern). Fitur
                hardware yang tidak diekspos browser tidak ditampilkan secara
                palsu.
              </p>
            </div>
          </section>

          {/* Clear Gallery */}
          {mediaCount > 0 && (
            <section className="pt-1">
              {confirmClear ? (
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      onClearGallery();
                      setConfirmClear(false);
                    }}
                    className="flex-1 min-h-[44px] rounded-xl bg-red-600 text-sm font-semibold text-white"
                  >
                    Hapus Semua ({mediaCount})
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmClear(false)}
                    className="min-h-[44px] px-4 rounded-xl bg-white/10 text-sm text-white/85"
                  >
                    Batal
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => setConfirmClear(true)}
                  className="w-full min-h-[44px] inline-flex items-center justify-center gap-2 rounded-xl bg-white/5 hover:bg-white/10 text-sm text-red-400"
                >
                  <Trash2 className="h-4 w-4" />
                  Bersihkan Galeri Lokal ({mediaCount})
                </button>
              )}
            </section>
          )}
        </div>
      </div>
    </div>
  );
};
