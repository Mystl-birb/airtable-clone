import { START_CARDS } from './platformContent';

// "Ways to start building with agents": three black resource cards (decorative links).
export function PlatformStart() {
  return (
    <section className="platform-start">
      <div className="platform-shell">
        <div className="platform-start__band">
          <h2 className="platform-start__heading">Ways to start building with agents</h2>
        </div>
        <ul className="platform-start__row">
          {START_CARDS.map((card) => (
            <li key={card.title} className="platform-start__card">
              <a className="platform-start__link" href="#">
                <div className="platform-start__copy">
                  <p className={`platform-start__eyebrow platform-start__eyebrow--${card.color}`}>{card.eyebrow}</p>
                  <p className="platform-start__title">{card.title}</p>
                </div>
                <div className="platform-start__art">
                  <img className="platform-start__image" src={card.image} alt={card.alt} />
                </div>
              </a>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}