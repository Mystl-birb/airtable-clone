import { HomeHero } from '../../components/HomeHero';
import { LogoMarquee } from '../../components/LogoMarquee';
import { WorkflowsSection } from '../../components/WorkflowsSection';

// The homepage (/). Lesson 11 adds the card grids, quote and callout; lesson 12 the footer.
export default function HomePage() {
  return (
    <main>
      <HomeHero />
      <LogoMarquee />
      <WorkflowsSection />
    </main>
  );
}