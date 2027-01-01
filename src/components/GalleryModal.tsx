import React, {useEffect, useMemo, useState} from 'react';
import {
  ChevronLeft,
  Download,
  Film,
  Info,
  Share2,
  Trash2,
  X,
} from 'lucide-react';
import {
  downloadMediaItem,
  formatBytes,
  formatDuration,
} from '../lib/storage';
import {
  CapturedMediaItem,
  FILTER_LABELS,
  MODE_LABELS,
} from '../types/camera';

interface GalleryModalProps {
  items: CapturedMediaItem[];
  initialSelectedId?: string | null;
  onClose: () => void;
  onDelete: (id: string) => void;
}

export const GalleryModal: React.FC<GalleryModalProps> = ({
  items,
  initialSelectedId,
  onClose,
  onDelete,
}) => {
  const [selectedId, setSelectedId] = useState<string | null>(
    initialSelectedId ?? items[0]?.id ?? null
  );
  const [showInfo, setShowInfo] = useState(false);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  useEffect(() => {
    if (selectedId && !items.some((i) => i.id === selectedId)) {
      setSelectedId(items[0]?.id ?? null);
    }
  }, [items, selectedId]);

  const activeItem = useMemo(
    () => items.find((i) => i.id === selectedId) ?? null,
    [items, selectedId]
  );

  const [activeUrl, setActiveUrl] = useState<string | null>(null);
  useEffect(() => {
    if (!activeItem) {
      setActiveUrl(null);
      return;
    }
    const url = URL.createObjectURL(activeItem.blob);
    setActiveUrl(url);
    return () => URL.revokeObjectURL(url);
  }, [activeItem]);

  const [thumbUrls, setThumbUrls] = useState<Record<string, string>>({});
  useEffect(() => {
    const map: Record<string, string> = {};
    items.forEach((it) => {
      map[it.id] = URL.createObjectURL(it.thumbnailBlob || it.blob);
    });
    setThumbUrls(map);
    return () => {
      Object.values(map).forEach((u) => URL.revokeObjectURL(u));
    };
  }, [items]);

  const handleShare = async (item: CapturedMediaItem) => {
    try {
      const file = new File(
        [item.blob],
        `LensaPro_${item.id}.${item.extension}`,
        {type: item.mimeType}
      );
      if (
        typeof navigator.share === 'function' &&
        (!navigator.canShare || navigator.canShare({files: [file]}))
      ) {
        await navigator.share({
          files: [file],
          title: 'LensaPro',
        });
      } else {
        downloadMediaItem(item);
      }
    } catch {
      // user cancelled share
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Galeri LensaPro"
      className="fixed inset-0 z-50 flex flex-col bg-black text-white pt-safe pb-safe"
    >
      {/* Top Bar */}
      <div className="flex items-center justify-between px-3 h-14 border-b border-white/10 shrink-0">
        <button
          type="button"
          onClick={onClose}
          className="min-h-[44px] min-w-[44px] inline-flex items-center gap-1 text-sm text-[#FFD60A] whitespace-nowrap shrink-0"
        >
          <ChevronLeft className="h-5 w-5" />
          Kamera
        </button>

        <div className="text-center">
          <h2 className="text-sm font-semibold">Galeri</h2>
          <p className="text-[11px] text-white/55 tabular-nums">
            {items.length} file lokal
          </p>
        </div>

        <button
          type="button"
          onClick={() => setShowInfo((v) => !v)}
          disabled={!activeItem}
          aria-label="Info foto"
          className={`min-h-[44px] min-w-[44px] flex items-center justify-center rounded-full transition-colors ${
            showInfo
              ? 'text-[#FFD60A]'
              : 'text-white/80 disabled:text-white/25'
          }`}
        >
          <Info className="h-5 w-5" />
        </button>
      </div>

      {/* Main Preview Stage */}
      {!activeItem ? (
        <div className="flex-1 flex flex-col items-center justify-center px-8 text-center gap-3">
          <p className="text-base font-medium text-white/90">
            Belum ada foto atau video
          </p>
          <p className="text-sm text-white/55 max-w-xs">
            Semua hasil jepretan tersimpan langsung di perangkat Anda dengan
            kualitas JPEG tinggi.
          </p>
          <button
            type="button"
            onClick={onClose}
            className="mt-2 min-h-[44px] rounded-full bg-[#FFD60A] px-6 text-sm font-semibold text-black"
          >
            Mulai Memotret
          </button>
        </div>
      ) : (
        <>
          <div className="relative flex-1 min-h-0 flex items-center justify-center bg-black overflow-hidden">
            {activeItem.type === 'video' && activeUrl ? (
              <video
                key={activeItem.id}
                src={activeUrl}
                controls
                playsInline
                className="max-h-full max-w-full object-contain"
              />
            ) : activeUrl ? (
              <img
                key={activeItem.id}
                src={activeUrl}
                alt={`Foto ${MODE_LABELS[activeItem.meta.mode]}`}
                className="max-h-full max-w-full object-contain"
              />
            ) : null}

            {/* Metadata panel */}
            {showInfo && (
              <div className="absolute inset-x-4 bottom-4 rounded-2xl bg-black/85 backdrop-blur-md border border-white/15 p-4 text-xs space-y-2">
                <div className="flex items-center justify-between">
                  <span className="font-semibold text-white">
                    {MODE_LABELS[activeItem.meta.mode]} ·{' '}
                    {activeItem.meta.facingMode === 'environment'
                      ? 'Kamera Belakang'
                      : 'Kamera Depan'}
                  </span>
                  <button
                    type="button"
                    onClick={() => setShowInfo(false)}
                    aria-label="Tutup info"
                    className="p-1 text-white/60 hover:text-white"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>
                <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-white/70 tabular-nums">
                  <span>
                    {activeItem.width}×{activeItem.height}
                  </span>
                  <span aria-hidden="true">·</span>
                  <span>{formatBytes(activeItem.sizeBytes)}</span>
                  <span aria-hidden="true">·</span>
                  <span>{activeItem.extension.toUpperCase()}</span>
                  <span aria-hidden="true">·</span>
                  <span>{activeItem.meta.zoom.toFixed(1)}x</span>
                  <span aria-hidden="true">·</span>
                  <span>{FILTER_LABELS[activeItem.meta.filter]}</span>
                  {activeItem.meta.smartHdr && (
                    <>
                      <span aria-hidden="true">·</span>
                      <span>Smart HDR</span>
                    </>
                  )}
                  {activeItem.meta.aperture && (
                    <>
                      <span aria-hidden="true">·</span>
                      <span>f/{activeItem.meta.aperture.toFixed(1)}</span>
                    </>
                  )}
                  {activeItem.meta.nightFrames && (
                    <>
                      <span aria-hidden="true">·</span>
                      <span>{activeItem.meta.nightFrames} frame malam</span>
                    </>
                  )}
                  {activeItem.durationSec !== undefined && (
                    <>
                      <span aria-hidden="true">·</span>
                      <span>{formatDuration(activeItem.durationSec)}</span>
                    </>
                  )}
                </div>
                <p className="text-white/50">
                  {new Date(activeItem.createdAt).toLocaleString('id-ID', {
                    dateStyle: 'medium',
                    timeStyle: 'short',
                  })}{' '}
                  · {activeItem.meta.hardwareApi}
                </p>
              </div>
            )}
          </div>

          {/* Thumbnail strip */}
          {items.length > 1 && (
            <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar px-4 py-2 border-t border-white/10 bg-[#0B0B0D] shrink-0">
              {items.map((it) => {
                const isSelected = it.id === activeItem.id;
                return (
                  <button
                    key={it.id}
                    type="button"
                    onClick={() => {
                      setSelectedId(it.id);
                      setConfirmDeleteId(null);
                    }}
                    className={`relative h-12 w-12 shrink-0 overflow-hidden rounded-lg transition-transform ${
                      isSelected
                        ? 'ring-2 ring-[#FFD60A] scale-105'
                        : 'opacity-65 hover:opacity-100'
                    }`}
                  >
                    {thumbUrls[it.id] && (
                      <img
                        src={thumbUrls[it.id]}
                        alt="Pratinjau"
                        className="h-full w-full object-cover"
                      />
                    )}
                    {it.type === 'video' && (
                      <div className="absolute bottom-0.5 right-0.5 bg-black/70 rounded p-0.5">
                        <Film className="h-2.5 w-2.5 text-white" />
                      </div>
                    )}
                  </button>
                );
              })}
            </div>
          )}

          {/* Action Bar */}
          <div className="flex items-center justify-around px-4 h-16 border-t border-white/10 bg-black shrink-0">
            <button
              type="button"
              onClick={() => handleShare(activeItem)}
              className="min-h-[44px] min-w-[64px] flex flex-col items-center justify-center gap-0.5 text-white/90 active:text-[#FFD60A]"
            >
              <Share2 className="h-5 w-5" />
              <span className="text-[11px]">Bagikan</span>
            </button>

            <button
              type="button"
              onClick={() => downloadMediaItem(activeItem)}
              className="min-h-[44px] min-w-[64px] flex flex-col items-center justify-center gap-0.5 text-white/90 active:text-[#FFD60A]"
            >
              <Download className="h-5 w-5" />
              <span className="text-[11px]">Simpan</span>
            </button>

            {confirmDeleteId === activeItem.id ? (
              <button
                type="button"
                onClick={() => {
                  onDelete(activeItem.id);
                  setConfirmDeleteId(null);
                }}
                className="min-h-[44px] px-4 rounded-full bg-red-600 text-xs font-semibold text-white"
              >
                Hapus Permanen
              </button>
            ) : (
              <button
                type="button"
                onClick={() => setConfirmDeleteId(activeItem.id)}
                className="min-h-[44px] min-w-[64px] flex flex-col items-center justify-center gap-0.5 text-white/80 hover:text-red-400"
              >
                <Trash2 className="h-5 w-5" />
                <span className="text-[11px]">Hapus</span>
              </button>
            )}
          </div>
        </>
      )}
    </div>
  );
};
