import { useState } from 'react';
import { Film } from 'lucide-react';

interface PosterArtworkProps {
  src?: string;
  alt: string;
  title: string;
  subtitle?: string;
  accentColor?: string;
  className?: string;
  variant?: 'poster' | 'landscape';
}

export function PosterArtwork({
  src,
  alt,
  title,
  subtitle,
  accentColor = '#8B5CF6',
  className = '',
  variant = 'poster',
}: PosterArtworkProps) {
  const [failed, setFailed] = useState(false);

  if (src && !failed) {
    return (
      <img
        src={src}
        alt={alt}
        referrerPolicy="no-referrer"
        loading="lazy"
        onError={() => setFailed(true)}
        className={`w-full h-full object-cover ${className}`}
      />
    );
  }

  return (
    <div
      className={`relative w-full h-full overflow-hidden flex flex-col justify-between p-4 select-none ${className}`}
      style={{
        background: `radial-gradient(120% 90% at 15% 15%, ${accentColor}40 0%, #141422 52%, #09090F 100%)`,
      }}
    >
      <svg
        aria-hidden="true"
        className="absolute inset-0 w-full h-full opacity-[0.07] pointer-events-none"
        viewBox="0 0 200 300"
        preserveAspectRatio="none"
      >
        <defs>
          <pattern id={`grid_${variant}`} width="24" height="24" patternUnits="userSpaceOnUse">
            <path d="M 24 0 L 0 0 0 24" fill="none" stroke="white" strokeWidth="0.6" />
          </pattern>
        </defs>
        <rect width="200" height="300" fill={`url(#grid_${variant})`} />
      </svg>

      <div className="relative z-10 flex items-center justify-between text-white/45">
        <Film className="h-4 w-4" />
        <span className="text-[10px] tracking-[0.18em] uppercase font-mono">OTT HUB</span>
      </div>

      <div className="relative z-10">
        <div
          className="h-0.5 w-8 mb-3 rounded-full"
          style={{ backgroundColor: accentColor }}
        />
        <p
          className={`font-display font-bold text-white leading-tight ${
            variant === 'landscape' ? 'text-xl sm:text-2xl' : 'text-lg sm:text-xl'
          }`}
        >
          {title}
        </p>
        {subtitle && (
          <p className="mt-1 text-xs text-white/60 truncate">{subtitle}</p>
        )}
      </div>
    </div>
  );
}
