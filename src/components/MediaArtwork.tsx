import React, { useState } from 'react';
import { MediaItem } from '../types/jellyfin';

interface MediaArtworkProps {
  item: Pick<MediaItem, 'title' | 'originalTitle' | 'year' | 'type' | 'posterUrl' | 'backdropUrl' | 'motif' | 'accentHex' | 'director'>;
  variant?: 'poster' | 'backdrop' | 'square';
  className?: string;
}

const MOTIF_PALETTES: Record<
  NonNullable<MediaItem['motif']>,
  { bg1: string; bg2: string; stroke: string; glow: string }
> = {
  cosmos: { bg1: '#0A1320', bg2: '#0F1B2E', stroke: '#00A4DC', glow: 'rgba(0,164,220,0.22)' },
  fjord: { bg1: '#0D1722', bg2: '#162436', stroke: '#38BDF8', glow: 'rgba(56,189,248,0.18)' },
  noir: { bg1: '#15120E', bg2: '#241B12', stroke: '#F59E0B', glow: 'rgba(245,158,11,0.2)' },
  desert: { bg1: '#1A0E0A', bg2: '#2C160E', stroke: '#EA580C', glow: 'rgba(234,88,12,0.22)' },
  alpine: { bg1: '#0E141D', bg2: '#1C2430', stroke: '#FBBF24', glow: 'rgba(251,191,36,0.18)' },
  vinyl: { bg1: '#121215', bg2: '#1E1B18', stroke: '#F59E0B', glow: 'rgba(245,158,11,0.16)' },
  metro: { bg1: '#12151B', bg2: '#1F2530', stroke: '#94A3B8', glow: 'rgba(148,163,184,0.18)' },
  archive: { bg1: '#0B141D', bg2: '#132233', stroke: '#0EA5E9', glow: 'rgba(14,165,233,0.18)' },
};

export const MediaArtwork: React.FC<MediaArtworkProps> = ({
  item,
  variant = 'poster',
  className = '',
}) => {
  const [imgFailed, setImgFailed] = useState(false);

  const src =
    variant === 'backdrop'
      ? item.backdropUrl || item.posterUrl
      : item.posterUrl || item.backdropUrl;

  if (src && !imgFailed) {
    return (
      <img
        src={src}
        alt={item.title}
        referrerPolicy="no-referrer"
        onError={() => setImgFailed(true)}
        className={`w-full h-full object-cover ${className}`}
      />
    );
  }

  const palette = MOTIF_PALETTES[item.motif || 'cosmos'];
  const stroke = item.accentHex || palette.stroke;

  return (
    <div
      className={`relative w-full h-full overflow-hidden select-none flex flex-col justify-between p-4 ${className}`}
      style={{
        background: `radial-gradient(circle at 75% 22%, ${palette.glow} 0%, transparent 55%), linear-gradient(155deg, ${palette.bg1} 0%, ${palette.bg2} 100%)`,
      }}
    >
      {/* Bespoke geometric cinema SVG motif */}
      <svg
        viewBox="0 0 240 320"
        preserveAspectRatio="xMidYMid slice"
        className="absolute inset-0 w-full h-full opacity-45 pointer-events-none"
        aria-hidden="true"
      >
        {item.motif === 'desert' && (
          <>
            <circle cx="176" cy="72" r="34" fill="none" stroke={stroke} strokeWidth="1.2" opacity="0.6" />
            <path d="M0 230 Q 70 180 130 220 T 240 200 L 240 320 L 0 320 Z" fill={stroke} opacity="0.12" />
            <path d="M0 265 Q 90 225 160 258 T 240 245" fill="none" stroke={stroke} strokeWidth="1" opacity="0.5" />
          </>
        )}
        {item.motif === 'metro' && (
          <>
            <rect x="28" y="44" width="60" height="190" fill="none" stroke={stroke} strokeWidth="1" opacity="0.35" />
            <rect x="98" y="84" width="54" height="150" fill="none" stroke={stroke} strokeWidth="1" opacity="0.5" />
            <rect x="162" y="60" width="48" height="174" fill={stroke} opacity="0.08" />
            <line x1="20" y1="234" x2="220" y2="234" stroke={stroke} strokeWidth="1" opacity="0.45" />
          </>
        )}
        {item.motif === 'archive' && (
          <>
            <circle cx="120" cy="145" r="72" fill="none" stroke={stroke} strokeWidth="0.9" strokeDasharray="4 4" opacity="0.45" />
            <circle cx="120" cy="145" r="44" fill="none" stroke={stroke} strokeWidth="1.2" opacity="0.65" />
            <line x1="24" y1="145" x2="216" y2="145" stroke={stroke} strokeWidth="0.8" opacity="0.3" />
            <line x1="120" y1="45" x2="120" y2="245" stroke={stroke} strokeWidth="0.8" opacity="0.3" />
          </>
        )}
        {item.motif === 'vinyl' && (
          <>
            <circle cx="120" cy="150" r="84" fill="none" stroke={stroke} strokeWidth="1" opacity="0.3" />
            <circle cx="120" cy="150" r="64" fill="none" stroke={stroke} strokeWidth="0.8" opacity="0.45" />
            <circle cx="120" cy="150" r="44" fill="none" stroke={stroke} strokeWidth="0.8" opacity="0.3" />
            <circle cx="120" cy="150" r="14" fill={stroke} opacity="0.35" />
          </>
        )}
        {(item.motif === 'cosmos' || item.motif === 'fjord' || item.motif === 'noir' || item.motif === 'alpine' || !item.motif) && (
          <>
            <ellipse cx="140" cy="128" rx="95" ry="34" transform="rotate(-18 140 128)" fill="none" stroke={stroke} strokeWidth="1.1" opacity="0.45" />
            <circle cx="140" cy="128" r="46" fill="none" stroke={stroke} strokeWidth="1.2" opacity="0.55" />
            <line x1="20" y1="224" x2="220" y2="224" stroke={stroke} strokeWidth="0.7" opacity="0.25" />
          </>
        )}
      </svg>

      <div className="relative z-10 flex items-center justify-between text-[11px] font-mono-tabular tracking-wider text-white/55">
        <span>{item.year || 'ARCH'}</span>
        <span>
          {item.type === 'Series'
            ? 'СЕРИАЛ'
            : item.type === 'MusicAlbum'
              ? 'АЛЬБОМ'
              : 'ФИЛЬМ'}
        </span>
      </div>

      <div className="relative z-10 space-y-1">
        <p className="font-display font-semibold text-base leading-snug text-white/95 line-clamp-3">
          {item.title}
        </p>
        {(item.director || item.originalTitle) && (
          <p className="text-[11px] text-white/55 truncate">
            {item.director || item.originalTitle}
          </p>
        )}
      </div>
    </div>
  );
};
