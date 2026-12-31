import { CATEGORY_LABELS, type AiPlay } from './aiPlaysContent';

// One AI Play card: category pill, title, text, picture at the bottom.
// It's the same Airtable card as lesson 11b, so it reuses the .resource-card* CSS (hover lift + grey title included).
// No 'use client': it has no state, so it works inside server and client components alike.
// Decorative: the single play pages aren't built, so the link goes nowhere.
export function PlayCard({ play }: { play: AiPlay }) {
  return (
    <a href="#" className="resource-card-link">
      <div className="resource-card">
        <div className="resource-card__content">
          <div className="resource-card__eyebrow">
            <span className={`play-pill play-pill--${play.category}`}>
              <span className="play-pill__row">
                <span className="play-pill__icon" aria-hidden="true" />
                <span className="play-pill__label">{CATEGORY_LABELS[play.category]}</span>
              </span>
            </span>
          </div>
          <h3 className="resource-card__title">{play.title}</h3>
          <p className="resource-card__description">{play.description}</p>
        </div>
        <div className="resource-card__image">
          <img src={`/ai-plays/plays/${play.slug}.webp`} alt="" width={960} height={540} loading="lazy" />
        </div>
      </div>
    </a>
  );
}