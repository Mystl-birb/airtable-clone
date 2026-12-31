import type { Metadata } from 'next';
import { AiPlaysBrowser } from '@/components/marketing/AiPlaysBrowser';
import { Breadcrumb } from '@/components/marketing/Breadcrumb';
import { FEATURED_PLAYS } from '@/components/marketing/aiPlaysContent';
import { PlayCard } from '@/components/marketing/PlayCard';

// /ai-plays: inside (marketing), so it gets the normal Archivo header + footer (no "Season" shell here).
export const metadata: Metadata = { title: 'Airtable AI Plays: Real world AI use cases | Airtable' }; // airtable.com's tab title

// A server component: only the breadcrumb and the filter area are client components ('use client').
export default function AiPlaysPage() {
  return (
    <main>
      <Breadcrumb current="AI Plays" />
      <section className="ai-plays-hero">
        <div className="ai-plays-frame">
          <div className="ai-plays-grid">
            <h1 className="ai-plays-hero__title">Airtable AI Plays: High-impact workflows to try today</h1>
            <div className="ai-plays-hero__description">
              <p className="ai-plays-hero__text">Put AI to work and unlock speed, insight, and decision making at scale.</p>
            </div>
          </div>
        </div>
      </section>
      <div className="ai-plays-frame">
        <section className="ai-plays-cards" aria-label="Featured AI Plays">
          {FEATURED_PLAYS.map((play) => (
            <PlayCard key={play.slug} play={play} />
          ))}
        </section>
        <AiPlaysBrowser />
      </div>
    </main>
  );
}