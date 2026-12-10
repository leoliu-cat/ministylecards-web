import React, { useState, MouseEvent } from 'react';

export function ImageMagnifier({
  src,
  srcSet,
  sizes,
  zoomSrc,
  fallbackSrc,
  alt,
  width,
  height,
  loading = 'eager',
  fetchPriority,
  className = '',
}: {
  src: string;
  srcSet?: string;
  sizes?: string;
  zoomSrc?: string;
  fallbackSrc?: string;
  alt: string;
  width?: number;
  height?: number;
  loading?: 'eager' | 'lazy';
  fetchPriority?: 'high' | 'low' | 'auto';
  className?: string;
}) {
  const [position, setPosition] = useState({ x: 0, y: 0 });
  const [showMagnifier, setShowMagnifier] = useState(false);
  const [cursorPosition, setCursorPosition] = useState({ x: 0, y: 0 });

  const handleMouseHover = (e: MouseEvent<HTMLDivElement>) => {
    const { left, top, width: boxW, height: boxH } = e.currentTarget.getBoundingClientRect();
    const x = ((e.clientX - left) / boxW) * 100;
    const y = ((e.clientY - top) / boxH) * 100;
    setPosition({ x, y });
    setCursorPosition({ x: e.clientX - left, y: e.clientY - top });
  };

  return (
    <div
      className="relative overflow-hidden cursor-zoom-in"
      onMouseEnter={() => setShowMagnifier(true)}
      onMouseLeave={() => setShowMagnifier(false)}
      onMouseMove={handleMouseHover}
    >
      <img
        src={src}
        srcSet={srcSet}
        sizes={sizes}
        width={width}
        height={height}
        loading={loading}
        decoding="async"
        fetchPriority={fetchPriority}
        alt={alt}
        onError={(e) => {
          if (fallbackSrc && e.currentTarget.src !== fallbackSrc) {
            e.currentTarget.removeAttribute('srcset');
            e.currentTarget.src = fallbackSrc;
          }
        }}
        className={className}
      />

      {showMagnifier && (
        <div
          className="absolute pointer-events-none rounded-full border-2 border-white shadow-[0_0_15px_rgba(0,0,0,0.15)] bg-white overflow-hidden"
          style={{
            top: `${cursorPosition.y - 125}px`,
            left: `${cursorPosition.x - 125}px`,
            width: '250px',
            height: '250px',
            backgroundImage: `url(${zoomSrc || src})`,
            backgroundPosition: `${position.x}% ${position.y}%`,
            backgroundSize: '250%',
            backgroundRepeat: 'no-repeat',
            zIndex: 10,
          }}
        />
      )}
    </div>
  );
}
