import React, { useState } from 'react';
import { BACKGROUNDS, BackgroundKey } from '../utils/backgrounds';

interface PageBackgroundProps {
  variant: BackgroundKey;
  children: React.ReactNode;
  scrimOpacity?: 'light' | 'medium' | 'deep';
}

export function PageBackground({
  variant,
  children,
  scrimOpacity = 'medium',
}: PageBackgroundProps) {
  const bg = BACKGROUNDS[variant];
  const [imgFailed, setImgFailed] = useState(false);

  const scrimClass =
    scrimOpacity === 'light'
      ? 'bg-gradient-to-b from-[#0B1424]/70 via-[#0B1424]/60 to-[#0B1424]/92'
      : scrimOpacity === 'deep'
      ? 'bg-gradient-to-b from-[#0B1424]/88 via-[#0B1424]/82 to-[#0B1424]/95'
      : 'bg-gradient-to-b from-[#0B1424]/80 via-[#0B1424]/72 to-[#0B1424]/92';

  return (
    <div
      className="relative min-h-screen w-full overflow-x-hidden text-[#F5EFE6]"
      style={{ background: bg.fallbackGradient }}
    >
      {!imgFailed && (
        <img
          src={bg.src}
          alt={bg.alt}
          referrerPolicy="no-referrer"
          onError={() => setImgFailed(true)}
          className="fixed inset-0 h-full w-full object-cover select-none pointer-events-none"
        />
      )}
      <div className={`fixed inset-0 pointer-events-none ${scrimClass}`} />
      <div className="relative z-10 min-h-screen flex flex-col">{children}</div>
    </div>
  );
}
