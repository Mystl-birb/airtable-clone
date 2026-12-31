import Link from 'next/link';

// /platform hero. A server component: no state, no clicks. The fade/rise animations are pure CSS.
export function PlatformHero() {
  return (
    <section className="platform-hero" aria-label="Hero">
      <div className="platform-shell">
        <div className="platform-hero__copy">
          <p className="platform-hero__eyebrow">The Airtable Platform</p>
          <h1 className="platform-hero__heading">
            <span className="platform-hero__heading-line">Humans and agents,</span>
            <span className="platform-hero__heading-line">on the same page</span>
          </h1>
          <p className="platform-hero__sub">One relational source of truth for every app, agent, and workflow.</p>
          <div className="platform-hero__ctas">
            <Link className="platform-cta platform-cta--primary" href="/signup">
              Try it now
            </Link>
            {/* decorative: no demo page on our roadmap */}
            <a className="platform-cta platform-cta--secondary" href="#">
              Book demo
            </a>
          </div>
        </div>

        <div className="platform-hero__media">
          <div className="platform-hero__pattern" aria-hidden="true">
            <img src="/platform/hero-pattern.svg" alt="" />
          </div>
          <img
            className="platform-hero__image"
            src="/platform/hero.webp"
            width={2277}
            height={1003}
            alt="Airtable FY27 Pipeline base with High Growth SaaS Targets table and AI agent cards"
          />
        </div>
      </div>
    </section>
  );
}