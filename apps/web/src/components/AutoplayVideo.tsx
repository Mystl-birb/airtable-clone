'use client';

import { useEffect, useRef } from 'react';

// A muted, looping background video that starts by itself.
// It's a client component only because it needs the real <video> element after load (useEffect + useRef);
// the sections that use it can stay server components.
type Props = {
  src: string;
  className?: string;
  preload?: 'auto' | 'metadata' | 'none';
  // true = stay on the first frame when the user's system asks for reduced motion (Airtable's quote video does this;
  // its agents video doesn't, so the default is false)
  respectReducedMotion?: boolean;
};

export function AutoplayVideo({ src, className, preload = 'auto', respectReducedMotion = false }: Props) {
  const ref = useRef<HTMLVideoElement>(null);

  useEffect(() => {
    const video = ref.current;
    if (!video) return;
    video.muted = true; // React doesn't put `muted` in the server HTML; browsers only autoplay muted videos
    if (respectReducedMotion && window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    video.play().catch(() => {}); // if the browser still blocks it, the first frame just stays
  }, [respectReducedMotion]);

  return (
    <video
      ref={ref}
      className={className}
      src={src}
      autoPlay={!respectReducedMotion} // the autoplay attribute would start it before our check runs
      muted
      loop
      playsInline
      preload={preload}
      aria-hidden="true"
    />
  );
}