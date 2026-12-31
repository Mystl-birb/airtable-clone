import type { Metadata } from 'next';
import { PlatformHero } from '@/components/marketing/platform/PlatformHero';
import { PlatformLogos } from '@/components/marketing/platform/PlatformLogos';
import { PlatformTabs } from '@/components/marketing/platform/PlatformTabs';
import { PlatformBento } from '@/components/marketing/platform/PlatformBento';
import { PlatformIntegrations } from '@/components/marketing/platform/PlatformIntegrations';
import { PlatformJoin } from '@/components/marketing/platform/PlatformJoin';
import { PlatformStart } from '@/components/marketing/platform/PlatformStart';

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