'use client';

import { useEffect, useRef, useState } from 'react';

// The hero's looping video + Airtable's round pause/play button.
// A client component because it needs state and a click handler; the rest of the hero stays on the server.
export function HeroVideo({ src }: { src: string }) {
  const videoRef = useRef<HTMLVideoElement>(null); // the real <video> element, so we can call play()/pause()
  const [paused, setPaused] = useState(false);

  // Safety net: React doesn't put `muted` into the server HTML, and browsers only autoplay muted videos.
  // So after the page loads we mute it ourselves and start it. play() returns a Promise that rejects if the browser blocks it.
  useEffect(() => {
    const video = videoRef.current;
    if (!video) return;
    video.muted = true;
    video.play().catch(() => setPaused(true)); // blocked: show the ▶ button instead of lying with ❚❚
  }, []);

  function toggle() {
    const video = videoRef.current;
    if (!video) return;
    if (video.paused) {
      void video.play(); // `void` = we don't wait for the Promise here
      setPaused(false);
    } else {
      video.pause();
      setPaused(true);
    }
  }

  return (
    <div className="hero__video-box">
      <video ref={videoRef} className="hero__video" src={src} autoPlay muted loop playsInline preload="auto" />
      <button
        type="button"
        className="hero__video-toggle"
        aria-label={paused ? 'Play video' : 'Pause video'}
        aria-pressed={paused}
        onClick={toggle}
      >
        {paused ? <PlayIcon /> : <PauseIcon />}
      </button>
    </div>
  );
}

// Airtable's two 16px icons (Lucide "pause" and "play")
function PauseIcon() {
  return (
    <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <rect x="14" y="3" width="5" height="18" rx="1" />
      <rect x="5" y="3" width="5" height="18" rx="1" />
    </svg>
  );
}

function PlayIcon() {
  return (
    <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M5 5a2 2 0 0 1 3.008-1.728l11.997 6.998a2 2 0 0 1 .003 3.458l-12 7A2 2 0 0 1 5 19z" />
    </svg>
  );
}