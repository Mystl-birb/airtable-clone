import { BENTO_CARDS } from './platformContent';

// "An AI foundation shaped around your work": 2 x 2 cards. Each whole card is one link (decorative here).
export function PlatformBento() {
  return (
    <section className="platform-bento">
      <div className="platform-shell">
        <div className="platform-bento__band">
          <h2 className="platform-bento__heading">An AI foundation shaped around your work</h2>
        </div>
        <ul className="platform-bento__grid">
          {BENTO_CARDS.map((card) => (
            <li key={card.title} className="platform-bento__cell">
              <a className="platform-bento__card" href="#" aria-label={`Learn more about ${card.title}`}>
                <div className="platform-bento__copy">
                  <h3 className="platform-bento__title">{card.title}</h3>
                  <p className="platform-bento__body">{card.body}</p>
                  <span className="platform-bento__more">
                    Learn more
                    <svg width="16" height="16" viewBox="0 0 16 16" fill="none" aria-hidden="true">
                      <path d="M3 8H13M13 8L9 4M13 8L9 12" stroke="currentColor" strokeWidth="1.25" strokeLinecap="round" strokeLinejoin="round" />
                    </svg>
                  </span>
                </div>
                <div className="platform-bento__visual">
                  <img className="platform-bento__image" src={card.image} alt="" />
                </div>
              </a>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}