import Link from 'next/link';
import type { CSSProperties } from 'react';
import { Button } from '@/components/ui/Button';

// "The path to 10x every person in your organization": four AI-play cards, copied from airtable.com.
// A server component: the hover effect is pure CSS (:hover and :focus-within).

type AiPlay = {
  span: 4 | 6 | 8; // how many of the 12 grid columns the card covers
  image: string;
  color: string; // text colour (also the pill's background)
  background: string; // card colour (also the pill's text)
  prompt: string;
};

const PLAYS: AiPlay[] = [
  { span: 8, image: '/ai-plays/campaigns.webp', color: '#AA2D00', background: '#FCAB79', prompt: 'Read this brief and generate 10 campaign ideas for our summer launch.' },
  { span: 4, image: '/ai-plays/event-invitees.webp', color: '#0A2E0E', background: '#C7E5F2', prompt: 'Gather intel on all event invitees to help me personalize outreach.' },
  { span: 6, image: '/ai-plays/competitors.webp', color: '#FA91E0', background: '#254FAD', prompt: 'What are customers saying about our competitors and where are our biggest opportunities?' },
  { span: 6, image: '/ai-plays/translation.webp', color: '#FCB42A', background: '#0A2E0E', prompt: 'Run language translation on 500 assets and check for local regulation requirements.' },
];

export function AiPlaysSection() {
  return (
    <section className="ai-plays">
      <div className="ai-plays__head">
        <div className="ai-plays__text">
          <h2 className="ai-plays__title">The path to 10x every person in your organization</h2>
          <p className="ai-plays__subtitle">Use cases and templates to activate AI in your workflows</p>
        </div>
        <div className="ai-plays__cta">
          <Button href="/ai-plays">See AI plays</Button>
        </div>
      </div>

      <div className="ai-plays__body">
        <div className="ai-plays__grid">
          <div className="ai-plays__cards">
            {PLAYS.map((play) => {
              const cardColours: CSSProperties = { color: play.color, backgroundColor: play.background };
              const pillColours: CSSProperties = { color: play.background, backgroundColor: play.color }; // swapped
              return (
                <Link key={play.image} href="/ai-plays" className={`ai-play ai-play--span-${play.span}`} style={cardColours}>
                  <img className="ai-play__image" src={play.image} alt="" />
                  <div className="ai-play__content">
                    <p className="ai-play__prompt">{play.prompt}</p>
                    <div className="ai-play__pill" style={pillColours}>
                      Explore AI Plays
                    </div>
                  </div>
                </Link>
              );
            })}
          </div>
        </div>
      </div>
    </section>
  );
}