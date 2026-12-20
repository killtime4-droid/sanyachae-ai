import React, { useEffect, useState } from 'react';
import { X, ZoomIn, ZoomOut } from 'lucide-react';

export interface LightboxImageData {
  src: string;
  alt: string;
  caption?: string;
  badge?: string;
}

export interface ImageLightboxModalProps {
  image: LightboxImageData | null;
  onClose: () => void;
}

const ImageLightboxModal: React.FC<ImageLightboxModalProps> = ({ image, onClose }) => {
  const [zoomed, setZoomed] = useState<boolean>(false);

  useEffect(() => {
    setZoomed(false);
  }, [image?.src]);

  useEffect(() => {
    if (!image) return;

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };

    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    window.addEventListener('keydown', handleKeyDown);

    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [image, onClose]);

  if (!image) return null;

  return (
    <div
      className="fixed inset-0 z-[60] bg-black/80 backdrop-blur-sm flex flex-col animate-fadeIn"
      role="dialog"
      aria-modal="true"
      aria-label={image.caption || image.alt || '이미지 확대 보기'}
      onClick={onClose}
    >
      {/* Top Bar */}
      <div
        className="w-full px-4 py-3 safe-area-top bg-[#0B0F14]/92 border-b border-white/[0.08] flex items-center justify-between gap-3 shrink-0"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="min-w-0 flex items-center gap-2">
          {image.badge && (
            <span className="text-[10px] px-2 py-0.5 rounded-md bg-[#161D26] border border-white/[0.08] text-slate-300 font-medium shrink-0">
              {image.badge}
            </span>
          )}
          <span className="text-xs font-medium text-slate-100 truncate">
            {image.caption || image.alt}
          </span>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={() => setZoomed((prev) => !prev)}
            className="px-2.5 py-1.5 rounded-lg bg-[#161D26] hover:bg-[#1E2733] border border-white/[0.08] text-slate-200 text-xs font-mono font-medium flex items-center gap-1.5 transition"
            title={zoomed ? '1배 축소' : '2배 확대'}
            aria-label={zoomed ? '1배 축소' : '2배 확대'}
          >
            {zoomed ? (
              <>
                <ZoomOut className="w-3.5 h-3.5 text-emerald-400/90" />
                <span>2x</span>
              </>
            ) : (
              <>
                <ZoomIn className="w-3.5 h-3.5 text-slate-300" />
                <span>1x</span>
              </>
            )}
          </button>

          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg bg-[#161D26] hover:bg-[#1E2733] border border-white/[0.08] text-slate-200 transition"
            title="닫기"
            aria-label="이미지 뷰어 닫기"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Image Viewport */}
      <div
        className={`flex-1 w-full overflow-auto p-4 flex ${
          zoomed ? 'items-start justify-start' : 'items-center justify-center'
        }`}
        onClick={onClose}
      >
        <div
          className={`relative transition-all duration-200 ${
            zoomed ? 'm-auto' : 'max-w-full max-h-full flex items-center justify-center'
          }`}
          onClick={(e) => {
            e.stopPropagation();
            setZoomed((prev) => !prev);
          }}
        >
          <img
            src={image.src}
            alt={image.alt}
            className={`rounded-xl border border-white/[0.1] shadow-2xl select-none transition-all duration-200 ${
              zoomed
                ? 'w-[180vw] sm:w-[140vw] max-w-[1400px] h-auto cursor-zoom-out'
                : 'max-w-[92vw] max-h-[78vh] object-contain cursor-zoom-in'
            }`}
          />
        </div>
      </div>

      {/* Subtle Bottom Hint */}
      <div
        className="w-full px-4 py-2.5 safe-area-bottom text-center text-[11px] text-slate-400 bg-[#0B0F14]/92 border-t border-white/[0.08] shrink-0"
        onClick={(e) => e.stopPropagation()}
      >
        {zoomed
          ? '드래그하여 세부 특징을 확인하세요 · 이미지를 누르면 1x로 돌아갑니다'
          : '이미지를 누르거나 우측 상단 버튼으로 2배 확대할 수 있습니다'}
      </div>
    </div>
  );
};

export default ImageLightboxModal;
