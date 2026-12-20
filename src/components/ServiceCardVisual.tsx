import React, { useEffect, useRef, useState } from 'react';

interface ServiceCardVisualProps {
  imageUrl?: string | null;
  numberOrder: number;
  title: string;
  sizeClass?: string;
  textClass?: string;
}

export const ServiceCardVisual: React.FC<ServiceCardVisualProps> = ({
  imageUrl,
  numberOrder,
  title,
  sizeClass = 'w-12 h-12 sm:w-14 sm:h-14',
  textClass = 'text-xs sm:text-sm'
}) => {
  const imgRef = useRef<HTMLImageElement | null>(null);
  const [imgError, setImgError] = useState(false);
  const [loaded, setLoaded] = useState(false);
  const [retryAttempt, setRetryAttempt] = useState(0);

  useEffect(() => {
    setImgError(false);
    setLoaded(false);
    setRetryAttempt(0);
  }, [imageUrl]);

  useEffect(() => {
    const el = imgRef.current;
    if (el && el.complete && el.naturalWidth > 0) {
      setLoaded(true);
    }
  }, [imageUrl, retryAttempt]);

  const resolvedSrc = imageUrl
    ? retryAttempt > 0
      ? `${imageUrl}${imageUrl.includes('?') ? '&' : '?'}retry=${retryAttempt}`
      : imageUrl
    : null;

  const handleError = () => {
    if (retryAttempt < 1) {
      window.setTimeout(() => {
        setRetryAttempt((prev) => prev + 1);
      }, 1200);
    } else {
      setImgError(true);
    }
  };

  if (resolvedSrc && !imgError) {
    return (
      <div
        className={`${sizeClass} relative rounded-xl bg-sky-50 border border-sky-200 overflow-hidden shrink-0 shadow-xs flex items-center justify-center`}
      >
        {!loaded && (
          <div className="absolute inset-0 bg-gradient-to-br from-sky-100 via-sky-50 to-blue-100 animate-pulse" />
        )}
        <img
          ref={imgRef}
          src={resolvedSrc}
          alt={title}
          onLoad={() => setLoaded(true)}
          onError={handleError}
          decoding="async"
          fetchPriority="high"
          className={`w-full h-full object-cover transition-opacity duration-200 ${
            loaded ? 'opacity-100' : 'opacity-0'
          }`}
        />
      </div>
    );
  }

  return (
    <div
      className={`${sizeClass} rounded-xl bg-gradient-to-br from-[#38BDF8] to-[#2563EB] text-white font-mono-nums ${textClass} font-extrabold flex items-center justify-center shrink-0 shadow-xs`}
    >
      {String(numberOrder).padStart(2, '0')}
    </div>
  );
};
