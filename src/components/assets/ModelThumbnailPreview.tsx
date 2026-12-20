import React, { useState } from 'react';
import { Box } from 'lucide-react';
import { useModelThumbnail } from '../../lib/assets/modelThumbnailRenderer';

interface ModelThumbnailPreviewProps {
  thumbnailUrl?: string;
  modelUrl?: string;
  alt: string;
  className?: string;
  fallbackIcon?: React.ReactNode;
  fallbackGradient?: string;
}

export function ModelThumbnailPreview({
  thumbnailUrl,
  modelUrl,
  alt,
  className = 'w-full h-full object-contain p-2',
  fallbackIcon,
  fallbackGradient,
}: ModelThumbnailPreviewProps) {
  const { src, isLoading, isRendered3D, triggerFallbackRender } = useModelThumbnail(
    thumbnailUrl,
    modelUrl
  );
  const [imgFailed, setImgFailed] = useState(false);

  if (src && !imgFailed) {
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
      className="w-full h-full flex flex-col items-center justify-center p-2 text-center select-none"
      style={
        fallbackGradient
          ? { background: fallbackGradient }
          : { background: 'linear-gradient(135deg, #11131b 0%, #171a26 100%)' }
      }
    >
      {isLoading ? (
        <div className="w-6 h-6 rounded-full border-2 border-white/15 border-t-cyan-400 animate-spin" />
      ) : fallbackIcon ? (
        <span className="text-3xl drop-shadow-md">{fallbackIcon}</span>
      ) : (
        <Box size={24} className="text-cyan-400/80" />
      )}
    </div>
  );
}
