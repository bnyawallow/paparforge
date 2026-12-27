import React, { useEffect, useRef, useState } from 'react';
import { Box } from 'lucide-react';
import { useModelThumbnail } from '../../lib/assets/modelThumbnailRenderer';

interface ModelThumbnailPreviewProps {
  thumbnailUrl?: string;
  modelUrl?: string;
  alt: string;
  className?: string;
  fallbackIcon?: React.ReactNode;
  fallbackGradient?: string;
  isOriginallyZUp?: boolean;
  /** Render neutral high-contrast backing behind monochrome 2D icons/sprites */
  contrastBackdrop?: boolean;
}

export function ModelThumbnailPreview({
  thumbnailUrl,
  modelUrl,
  alt,
  className = 'w-full h-full object-contain p-2',
  fallbackIcon,
  fallbackGradient,
  isOriginallyZUp = false,
  contrastBackdrop = false,
}: ModelThumbnailPreviewProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const [isVisible, setIsVisible] = useState<boolean>(() => !modelUrl || Boolean(thumbnailUrl));

  useEffect(() => {
    if (!modelUrl || thumbnailUrl || isVisible) return;
    const el = containerRef.current;
    if (!el || typeof IntersectionObserver === 'undefined') {
      setIsVisible(true);
      return;
    }

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) {
          setIsVisible(true);
          observer.disconnect();
        }
      },
      { rootMargin: '160px' }
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, [modelUrl, thumbnailUrl, isVisible]);

  const { src, isLoading, isRendered3D, triggerFallbackRender } = useModelThumbnail(
    thumbnailUrl,
    modelUrl,
    { isOriginallyZUp, enabled: isVisible }
  );
  const [imgFailed, setImgFailed] = useState(false);

  useEffect(() => {
    setImgFailed(false);
  }, [thumbnailUrl, modelUrl]);

  if (src && !imgFailed) {
    if (contrastBackdrop) {
      return (
        <div
          ref={containerRef}
          className="w-full h-full flex items-center justify-center p-2"
          style={{
            backgroundImage:
              'linear-gradient(45deg, rgba(255,255,255,0.06) 25%, transparent 25%), linear-gradient(-45deg, rgba(255,255,255,0.06) 25%, transparent 25%), linear-gradient(45deg, transparent 75%, rgba(255,255,255,0.06) 75%), linear-gradient(-45deg, transparent 75%, rgba(255,255,255,0.06) 75%)',
            backgroundSize: '12px 12px',
            backgroundPosition: '0 0, 0 6px, 6px -6px, -6px 0px',
            backgroundColor: '#1b1d28',
          }}
        >
          <img
            src={src}
            alt={alt}
            loading="lazy"
            referrerPolicy="no-referrer"
            className="w-full h-full object-contain drop-shadow-sm"
            onError={() => {
              if (modelUrl && !isRendered3D) {
                triggerFallbackRender();
              } else {
                setImgFailed(true);
              }
            }}
          />
        </div>
      );
    }

    return (
      <img
        src={src}
        alt={alt}
        loading="lazy"
        referrerPolicy="no-referrer"
        className={className}
        onError={() => {
          if (modelUrl && !isRendered3D) {
            triggerFallbackRender();
          } else {
            setImgFailed(true);
          }
        }}
      />
    );
  }

  return (
    <div
      ref={containerRef}
      className="w-full h-full flex flex-col items-center justify-center p-2 text-center select-none"
      style={
        fallbackGradient
          ? { background: fallbackGradient }
          : { background: 'linear-gradient(135deg, #11131b 0%, #171a26 100%)' }
      }
    >
      {isLoading || (!isVisible && modelUrl && !thumbnailUrl) ? (
        <div className="w-5 h-5 rounded-full border-2 border-white/15 border-t-cyan-400 animate-spin" />
      ) : fallbackIcon ? (
        <span className="text-3xl drop-shadow-md">{fallbackIcon}</span>
      ) : (
        <Box size={22} className="text-cyan-400/75" />
      )}
    </div>
  );
}
