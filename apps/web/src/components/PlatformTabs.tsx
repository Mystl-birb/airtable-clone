'use client';

import { useEffect, useRef, useState, type KeyboardEvent } from 'react';
import { PLATFORM_TABS } from './platformContent';

// "Build workflows that the whole org can run with": 4 tabs on the left, the active tab's picture on the right.
// Client component: it remembers which tab is open (useState) and handles clicks, keys and the video.
// Like airtable.com: no auto-rotation, no hover style; ↑↓←→ move and wrap around, Home/End jump to the ends.
export function PlatformTabs() {
  const [active, setActive] = useState(0);
  const tabRefs = useRef<(HTMLButtonElement | null)[]>([]); // the 4 tab buttons, to move focus with the keys
  const videoRefs = useRef<(HTMLVideoElement | null)[]>([]); // only index 2 ("Open surfaces") gets a video

  // Keep the videos in step with the active tab: play the active one, pause the others.
  // With reduced motion Airtable never plays it (it stays on its first frame), so we don't either.
  useEffect(() => {
    const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    videoRefs.current.forEach((video, i) => {
      if (!video) return;
      if (i === active && !reduceMotion) {
        video.muted = true; // browsers only autoplay muted videos
        video.play().catch(() => {}); // blocked = the first frame stays
      } else {
        video.pause(); // pause() keeps the position, so coming back resumes (Airtable does the same)
      }
    });
  }, [active]);

  function onTabKeyDown(e: KeyboardEvent<HTMLButtonElement>) {
    const last = PLATFORM_TABS.length - 1;
    let next: number;
    if (e.key === 'ArrowDown' || e.key === 'ArrowRight') next = active === last ? 0 : active + 1;
    else if (e.key === 'ArrowUp' || e.key === 'ArrowLeft') next = active === 0 ? last : active - 1;
    else if (e.key === 'Home') next = 0;
    else if (e.key === 'End') next = last;
    else return; // any other key: let the browser handle it (Tab, Enter, ...)
    e.preventDefault(); // stop the arrows from scrolling the page
    setActive(next);
    tabRefs.current[next]?.focus();
  }

  return (
    <section className="platform-tabs" aria-labelledby="platform-tabs-heading">
      <div className="platform-shell">
        <div className="platform-tabs__intro">
          <h2 id="platform-tabs-heading" className="platform-tabs__heading">
            Build workflows that the whole org can run with
          </h2>
        </div>

        <div className="platform-tabs__panel">
          <div className="platform-tabs__list" role="tablist" aria-label="Build workflows that the whole org can run with">
            {PLATFORM_TABS.map((tab, i) => {
              const isActive = i === active;
              return (
                // Airtable's order: each item = its panel (copy + picture) first, then its tab button
                <div key={tab.key} className={isActive ? 'platform-tabs__item is-active' : 'platform-tabs__item'}>
                  <div
                    className="platform-tabs__tabpanel"
                    role="tabpanel"
                    id={`platform-tab-panel-${i}`}
                    aria-labelledby={`platform-tab-${i}`}
                    aria-hidden={!isActive}
                    tabIndex={isActive ? 0 : -1}
                  >
                    <div className="platform-tabs__expand">
                      <div className="platform-tabs__expand-inner">
                        <div className="platform-tabs__copy">
                          <p className="platform-tabs__title">{tab.title}</p>
                          <p className="platform-tabs__body">{tab.body}</p>
                        </div>
                        <div className={`platform-tabs__media platform-tabs__media--${tab.key}`}>
                          <img className="platform-tabs__pattern" src={tab.pattern} alt="" />
                          <img className="platform-tabs__image" src={tab.image} alt={tab.alt} />
                          {tab.video && (
                            <video
                              ref={(el) => {
                                videoRefs.current[i] = el;
                              }}
                              className="platform-tabs__video"
                              src={tab.video}
                              muted
                              loop
                              playsInline
                              preload="metadata"
                              aria-hidden="true"
                            />
                          )}
                        </div>
                      </div>
                    </div>
                  </div>

                  <button
                    ref={(el) => {
                      tabRefs.current[i] = el;
                    }}
                    id={`platform-tab-${i}`}
                    type="button"
                    role="tab"
                    className={isActive ? 'platform-tabs__tab is-active' : 'platform-tabs__tab'}
                    aria-selected={isActive}
                    aria-controls={`platform-tab-panel-${i}`}
                    tabIndex={isActive ? 0 : -1} // "roving tabindex": only the active tab is in the Tab order
                    onClick={() => setActive(i)}
                    onKeyDown={onTabKeyDown}
                  >
                    {isActive && <span className="platform-tabs__marker" aria-hidden="true" />}
                    <span className="platform-tabs__label">{tab.label}</span>
                  </button>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </section>
  );
}