import { Button } from '@/components/ui/Button';
import { HeroVideo } from './HeroVideo';

// The homepage's first block, copied from airtable.com. A server component: plain HTML, no JavaScript of its own.
export function HomeHero() {
  return (
    <section className="hero">
      <div className="hero__grid">
        <div className="hero__top">
          <h1 className="hero__title">All your teams, all their workflows—connected in one workspace</h1>
        </div>
        <div className="hero__bottom">
          <div className="hero__subheading">
            <p>
              Build AI-powered workflows that unify data, maximize collaboration, and set your teams up for long-term
              success. No code required.
            </p>
          </div>
          <div className="hero__ctas">
            {/* decorative until the sign-up page exists (lesson 14) */}
            <Button href="#">Get started for free</Button>
            <Button href="#" variant="secondary">Book demo</Button>
          </div>
        </div>
        <div className="hero__media">
          <HeroVideo src="/hero/hero-video.mp4" />
        </div>
      </div>
    </section>
  );
}