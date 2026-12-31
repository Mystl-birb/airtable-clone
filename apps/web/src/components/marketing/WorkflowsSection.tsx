'use client';

import { Fragment, useEffect, useRef, useState, type CSSProperties } from 'react';
import { Button } from '@/components/ui/Button';

// "Sophisticated workflows in minutes, not months": sticky 01-04 menu + four cards, copied from airtable.com.
// A client component: it watches scrolling (which card is in the middle? has card 1 come into view?).

const MENU = [
  { label: '01 AI app building', color: '#912E1F' },
  { label: '02 Agents at Scale', color: '#B6E995' },
  { label: '03 Meet Omni', color: '#002D98' },
  { label: '04 Enterprise capabilities', color: '#214224' },
];

// card 1's four screens: where each one slides to (% of its own width) when the card comes into view
const FAN = [
  { src: '/workflows/app-building-1.png', x: '-90%' },
  { src: '/workflows/app-building-2.png', x: '-28%' },
  { src: '/workflows/app-building-3.png', x: '28%' },
  { src: '/workflows/app-building-4.png', x: '87%' },
];

const ENTERPRISE = [
  {
    heading: 'Scalable infrastructure',
    items: [
      'HyperDB with record limits in the hundreds of millions',
      'Scale workflows to tens of thousands of users',
      'Use AI models from leading providers (OpenAI, Gemini, Llama, Anthropic, and more)',
    ],
  },
  {
    heading: 'Flexible administration',
    items: [
      'Admin roles, robust permissions, fine-grained RBAC',
      'Fine-grained controls to enable AI',
      'Programmatic provisioning and de-provisioning',
      'IDP synced groups',
    ],
  },
  {
    heading: 'Security and compliance',
    items: [
      'ISO, HIPAA, SOC 2',
      'No customer data retained or used to train AI models',
      'Models run fully in Airtable’s AWS environment',
      'EKM, data loss prevention, audit logs, e-discovery',
      'European and Australian data residency support',
    ],
  },
];

export function WorkflowsSection() {
  const [active, setActive] = useState(0); // which menu item is highlighted
  const cardRefs = useRef<(HTMLDivElement | null)[]>([]); // the four card elements

  // Scroll-spy: the observer's "screen" is shrunk to a 0px line across the middle of the window
  // (-50% from the top and -50% from the bottom). Whichever card crosses that line becomes active.
  useEffect(() => {
    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) setActive(Number((entry.target as HTMLElement).dataset.index));
        }
      },
      { rootMargin: '-50% 0px -50% 0px' },
    );
    cardRefs.current.forEach((card) => card && observer.observe(card));
    return () => observer.disconnect(); // stop watching when the component goes away
  }, []);

  // Clicking a menu item jumps to its card. CSS scroll-margin-top makes it stop just under the top menu.
  function jumpTo(index: number) {
    cardRefs.current[index]?.scrollIntoView({ block: 'start' });
  }

  // gives each card its ref and its position (read back by the observer above)
  const cardProps = (index: number) => ({
    ref: (el: HTMLDivElement | null) => {
      cardRefs.current[index] = el;
    },
    'data-index': index,
  });

  return (
    <section className="workflows">
      <div className="workflows__head">
        <h2 className="workflows__title">Sophisticated workflows in minutes, not months</h2>
      </div>

      <div className="workflows__grid">
        <div className="workflows__layout">
          <nav className="workflows__menu" aria-label="Sophisticated workflows">
            <div className="workflows__menu-nav">
              {MENU.map((item, i) => (
                <button
                  key={item.label}
                  type="button"
                  className={i === active ? 'workflows__menu-item is-active' : 'workflows__menu-item'}
                  aria-current={i === active ? 'true' : undefined}
                  onClick={() => jumpTo(i)}
                >
                  <span className="workflows__indicator" style={{ backgroundColor: item.color }} />
                  <span className="workflows__menu-text">{item.label}</span>
                </button>
              ))}
            </div>
          </nav>

          <div className="workflows__cards">
            {/* 01: AI app building */}
            <div {...cardProps(0)} className="wf-card wf-card--app">
              <div className="wf-card__heading">
                <div className="wf-card__text">
                  <h3 className="wf-card__title">Production apps at prototype speed</h3>
                  <div className="wf-card__body">
                    <p>
                      Streamline your team’s critical data through conversational building. Generate apps with
                      Airtable’s best-in-class no-code components—no technical expertise required.
                    </p>
                  </div>
                </div>
                <div className="wf-card__buttons">
                  <Button href="#" variant="inverse">Learn more</Button>
                </div>
              </div>
              <FanImages />
            </div>

            {/* 02: Agents at Scale */}
            <div {...cardProps(1)} className="wf-card wf-card--agents">
              <div className="wf-card__media">
                <AutoplayVideo src="/workflows/agents.mp4" />
              </div>
              <div className="wf-card__heading">
                <div className="wf-card__text">
                  <h3 className="wf-card__title">Don’t just ask AI. Deploy it.</h3>
                  <div className="wf-card__body">
                    <p>
                      Embed intelligence into every workflow—Airtable agents think dynamically across thousands of
                      records and orchestrate actions across your entire operation.
                    </p>
                  </div>
                </div>
                <div className="wf-card__buttons">
                  <Button href="#">Learn more</Button>
                </div>
              </div>
            </div>

            {/* 03: Meet Omni */}
            <div {...cardProps(2)} className="wf-card wf-card--omni">
              <div className="wf-card__left">
                <div className="wf-card__icon-box">
                  <img src="/workflows/omni.gif" width={226} height={226} alt="" />
                </div>
                <div className="wf-card__content">
                  <h3 className="wf-card__title">Say hello to Omni</h3>
                  <div className="wf-card__body">
                    <p>Use it to build any enterprise-grade applications with your data. The possibilities are endless.</p>
                  </div>
                  <Button href="#">Learn more</Button>
                </div>
              </div>
            </div>

            {/* 04: Enterprise capabilities */}
            <div {...cardProps(3)} className="wf-card wf-card--enterprise">
              <div className="wf-card__left">
                <img src="/workflows/enterprise-icon.svg" width={48} height={48} alt="" />
                <h3 className="wf-card__title">The power of AI with the industrial-grade platform your business demands</h3>
              </div>
              <div className="wf-card__list">
                {ENTERPRISE.map((group) => (
                  // Fragment = a wrapper that adds no element, so <p> and <ul> stay siblings (the CSS relies on it)
                  <Fragment key={group.heading}>
                    <p>
                      <strong>{group.heading}</strong>
                    </p>
                    <ul>
                      {group.items.map((item) => (
                        <li key={item}>{item}</li>
                      ))}
                    </ul>
                  </Fragment>
                ))}
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}

// Card 1's four screens. They start stacked in the middle; once the picture area reaches the middle of the
// window they fan out (CSS transition on .is-open). Scrolling back above folds them again; scrolling past keeps them open.
function FanImages() {
  const ref = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    // rootMargin -50% at the bottom = only the top half of the window counts as "in view"
    const observer = new IntersectionObserver(
      ([entry]) => setOpen(entry.isIntersecting || entry.boundingClientRect.top < 0), // top < 0 = already scrolled past
      { rootMargin: '0px 0px -50% 0px' },
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  return (
    <div ref={ref} className={open ? 'wf-fan is-open' : 'wf-fan'}>
      {FAN.map((screen, i) => (
        // --x is a CSS variable: each screen's own slide distance, used by .wf-fan.is-open in globals.css
        <div key={screen.src} className="wf-fan__item" style={{ zIndex: i + 1, '--x': screen.x } as CSSProperties}>
          <img src={screen.src} alt="" />
        </div>
      ))}
    </div>
  );
}

// Card 2's looping video. Airtable plays it even with "reduce motion" on, so no check here (unlike the hero).
function AutoplayVideo({ src }: { src: string }) {
  const ref = useRef<HTMLVideoElement>(null);

  useEffect(() => {
    const video = ref.current;
    if (!video) return;
    video.muted = true; // React doesn't put `muted` in the server HTML; browsers only autoplay muted videos
    video.play().catch(() => {}); // if the browser still blocks it, just leave the first frame
  }, []);

  return <video ref={ref} className="wf-card__video" src={src} autoPlay muted loop playsInline preload="auto" />;
}