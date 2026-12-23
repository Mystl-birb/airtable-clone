import type { Metadata } from 'next';
import { PlatformHero } from '../../../components/PlatformHero';
import { PlatformLogos } from '../../../components/PlatformLogos';
import { PlatformTabs } from '../../../components/PlatformTabs';

// /platform: the folder name is the URL. It sits inside (marketing), so it gets the same header + footer.
export const metadata: Metadata = { title: 'The digital operations platform | Airtable' }; // airtable.com's tab title

export default function PlatformPage() {
  return (
    <main>
      <PlatformHero />
      <PlatformLogos />
      <PlatformTabs />
      {/* 13a-2: "Plan in Claude" + AI foundation bento. 13a-3: customer story, ways to start, Join 2M+ */}
    </main>
  );
}