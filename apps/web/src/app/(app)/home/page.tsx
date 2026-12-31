import { AppIcon, type IconName } from '@/components/ui/AppIcon';
import { HomeBases } from '@/components/home/HomeBases';
import { CreateBlankBaseButton } from '@/components/home/CreateBlankBaseButton';

// The four "Start" cards at the top of airtable.com's Home. Only "Build an app on your own" works (lesson 21).
const START_CARDS: { icon: IconName; tone: string; title: string; text: string }[] = [
  { icon: 'Omni', tone: 'omni', title: 'Start with Omni', text: 'Use AI to build a custom app tailored to your workflow' },
  { icon: 'GridFour', tone: 'templates', title: 'Start with templates', text: 'Select a template to get started and customize as you go.' },
  { icon: 'ArrowUp', tone: 'upload', title: 'Quickly upload', text: 'Easily migrate your existing projects in just a few minutes.' },
  { icon: 'Table', tone: 'app', title: 'Build an app on your own', text: 'Start with a blank app and build your ideal workflow.' },
];

// Server component: the static top half. HomeBases (client) fetches and shows the bases.
export default function HomePage() {
  return (
    <div className="home">
      <h1 className="home__title">Home</h1>

      <div className="home__start">
        <div className="home__start-grid">
          {START_CARDS.map((card) => (
            <div key={card.title} className="home-card">
              <div className="home-card__head">
                <AppIcon name={card.icon} size={20} className={`home-card__icon--${card.tone}`} />
                <h2 className="home-card__title">
                  {/* the button's ::after stretches over the whole card, so the card is one big click target */}
                  {card.tone === 'app' ? (
                    <CreateBlankBaseButton>{card.title}</CreateBlankBaseButton>
                  ) : (
                    <button type="button" className="home-card__link">{card.title}</button>
                  )}
                </h2>
              </div>
              <p className="home-card__text">{card.text}</p>
            </div>
          ))}
        </div>
      </div>

      <HomeBases />
    </div>
  );
}