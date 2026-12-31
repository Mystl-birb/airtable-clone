import { AiPlaysSection } from '@/components/marketing/AiPlaysSection';
import { CalloutSection } from '@/components/marketing/CalloutSection';
import { HomeHero } from '@/components/marketing/HomeHero';
import { LogoMarquee } from '@/components/marketing/LogoMarquee';
import { QuoteSection } from '@/components/marketing/QuoteSection';
import { ResourcesSection } from '@/components/marketing/ResourcesSection';
import { WorkflowsSection } from '@/components/marketing/WorkflowsSection';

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