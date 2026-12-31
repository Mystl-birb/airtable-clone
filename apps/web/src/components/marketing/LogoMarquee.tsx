// "Trusted by 500,000 leading teams": the endless strip of customer logos under the hero.
// A server component: the movement is pure CSS (@keyframes), so no JavaScript is needed.

const LOGOS = [
  { name: 'OpenAI', src: '/logos/openai.svg' },
  { name: 'Anthropic', src: '/logos/anthropic.svg' },
  { name: 'Harvey', src: '/logos/harvey.svg' },
  { name: 'Mercor', src: '/logos/mercor.webp' },
  { name: 'Amazon', src: '/logos/amazon.svg' },
  { name: 'Walmart', src: '/logos/walmart.svg' },
  { name: 'Johnson & Johnson', src: '/logos/johnson-and-johnson.svg' },
  { name: 'Airbnb', src: '/logos/airbnb.svg' },
  { name: 'American Express', src: '/logos/american-express.svg' },
  { name: 'Google', src: '/logos/google.svg' },
  { name: 'Hilton', src: '/logos/hilton.svg' },
  { name: 'The New York Times', src: '/logos/new-york-times.svg' },
  { name: 'Williams-Sonoma', src: '/logos/williams-sonoma.svg' },
  { name: 'Ford', src: '/logos/ford.svg' },
  { name: 'Coca-Cola', src: '/logos/coca-cola.svg' },
];

export function LogoMarquee() {
  // The list twice in a row: while copy 1 slides out on the left, copy 2 slides in behind it.
  // When the animation restarts, copy 2 is exactly where copy 1 began, so the loop has no visible seam.
  const items = [...LOGOS, ...LOGOS];

  return (
    <section className="logo-marquee" aria-label="Trusted by 500,000 leading teams">
      <div className="logo-marquee__heading-row">
        <h2 className="logo-marquee__heading">Trusted by 500,000 leading teams</h2>
      </div>
      <div className="logo-marquee__bar">
        <div className="logo-marquee__inner">
          <div className="logo-marquee__viewport" aria-label="Group of logos">
            <ul className="logo-marquee__list">
              {items.map((logo, i) => {
                const isCopy = i >= LOGOS.length; // the second set is only there for the loop
                return (
                  // key = index because each name appears twice
                  <li key={i} className="logo-marquee__item" aria-hidden={isCopy || undefined}>
                    <img className="logo-marquee__logo" src={logo.src} width={168} height={52} alt={isCopy ? '' : logo.name} />
                  </li>
                );
              })}
            </ul>
          </div>
        </div>
      </div>
    </section>
  );
}