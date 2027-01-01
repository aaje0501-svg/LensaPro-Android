import React from 'react';
import {Download, X} from 'lucide-react';
import {usePWAInstall} from '../hooks/usePWAInstall';

export const PWAInstallButton: React.FC = () => {
  const {isInstallable, isInstalled, isIOS, install} = usePWAInstall();

  if (isInstalled) return null;

  if (isInstallable) {
    return (
      <button
        type="button"
        onClick={install}
        className="w-full min-h-[44px] inline-flex items-center justify-center gap-2 rounded-xl bg-[#FFD60A] px-4 py-2.5 text-sm font-semibold text-black active:scale-[0.98] transition-transform"
      >
        <Download className="h-4 w-4" />
        Pasang LensaPro ke Layar Utama
      </button>
    );
  }

  if (isIOS) {
    return (
      <div className="rounded-xl bg-white/5 border border-white/10 p-3.5 text-xs text-white/75 leading-relaxed">
        <p className="font-semibold text-white mb-1">Pasang di Layar Utama</p>
        Ketuk ikon Bagikan pada Safari lalu pilih{' '}
        <span className="text-white font-medium">Tambah ke Layar Utama</span>.
      </div>
    );
  }

  return (
    <div className="rounded-xl bg-white/5 border border-white/10 p-3.5 text-xs text-white/70 leading-relaxed">
      <p className="font-semibold text-white mb-1">Tips Android (Vivo Y16)</p>
      Di Chrome Android, buka menu titik tiga lalu pilih{' '}
      <span className="text-white font-medium">Tambahkan ke layar utama</span>{' '}
      agar LensaPro berjalan layar penuh seperti aplikasi kamera bawaan.
    </div>
  );
};

interface InstallBannerProps {
  onDismiss: () => void;
}

export const InstallBanner: React.FC<InstallBannerProps> = ({onDismiss}) => {
  const {isInstallable, isInstalled, install} = usePWAInstall();
  if (isInstalled || !isInstallable) return null;

  return (
    <div className="flex items-center justify-between gap-2 bg-[#161618] border-b border-white/10 px-4 py-2 text-xs">
      <span className="text-white/85 truncate">
        Pasang LensaPro untuk akses cepat & offline
      </span>
      <div className="flex items-center gap-1.5 shrink-0">
        <button
          type="button"
          onClick={install}
          className="min-h-[32px] px-3 rounded-full bg-[#FFD60A] text-black font-semibold whitespace-nowrap"
        >
          Pasang
        </button>
        <button
          type="button"
          onClick={onDismiss}
          aria-label="Tutup banner instalasi"
          className="min-h-[32px] min-w-[32px] flex items-center justify-center text-white/55"
        >
          <X className="h-4 w-4" />
        </button>
      </div>
    </div>
  );
};
