import type { Metadata } from 'next';
import { PlatformHero } from '../../../components/PlatformHero';
import { PlatformLogos } from '../../../components/PlatformLogos';
import { PlatformTabs } from '../../../components/PlatformTabs';
import { PlatformBento } from '../../../components/PlatformBento';
import { PlatformIntegrations } from '../../../components/PlatformIntegrations';
import { PlatformJoin } from '../../../components/PlatformJoin';
import { PlatformStart } from '../../../components/PlatformStart';

// /platform: the folder name is the URL. It sits inside (marketing), so it gets the same header + footer.
export const metadata: Metadata = { title: 'The digital operations platform | Airtable' }; // airtable.com's tab title

export default function PlatformPage() {
  return (
    <main>
      <PlatformHero />
      <PlatformLogos />
      <PlatformTabs />
      <PlatformIntegrations />
      <PlatformBento />
      {/* Airtable's customer-story carousel goes here; left out on purpose */}
      <PlatformStart />
      <PlatformJoin />
    </main>
  );
}