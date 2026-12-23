import { HomeHero } from '../../components/HomeHero';
import { LogoMarquee } from '../../components/LogoMarquee';

// The homepage (/). Lessons 10b-12 add the rest of the sections and the footer.
export default function HomePage() {
  return (
    <main>
      <HomeHero />
      <LogoMarquee />
    </main>
  );
}