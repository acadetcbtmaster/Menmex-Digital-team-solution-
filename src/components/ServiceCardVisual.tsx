import React, { useEffect, useState } from 'react';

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
  const [imgError, setImgError] = useState(false);

  useEffect(() => {
    setImgError(false);
  }, [imageUrl]);

  if (imageUrl && !imgError) {
    return (
      <div
        className={`${sizeClass} rounded-xl bg-white border border-sky-200 overflow-hidden shrink-0 shadow-xs flex items-center justify-center`}
      >
        <img
          src={imageUrl}
          alt={title}
          onError={() => setImgError(true)}
          className="w-full h-full object-cover"
          loading="lazy"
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
