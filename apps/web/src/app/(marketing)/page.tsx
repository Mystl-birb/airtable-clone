import { AiPlaysSection } from '../../components/AiPlaysSection';
import { CalloutSection } from '../../components/CalloutSection';
import { HomeHero } from '../../components/HomeHero';
import { LogoMarquee } from '../../components/LogoMarquee';
import { QuoteSection } from '../../components/QuoteSection';
import { ResourcesSection } from '../../components/ResourcesSection';
import { WorkflowsSection } from '../../components/WorkflowsSection';

// The homepage (/). Lesson 12 adds the footer.
export default function HomePage() {
  return (
    <main>
      <HomeHero />
      <LogoMarquee />
      <WorkflowsSection />
      <AiPlaysSection />
      <ResourcesSection />
      <QuoteSection />
      <CalloutSection />
    </main>
  );
}