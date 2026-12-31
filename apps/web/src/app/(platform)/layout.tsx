import { SiteFooter } from '@/components/marketing/SiteFooter';
import { SiteHeader } from '@/components/marketing/SiteHeader';

// Route group "(platform)": like (marketing), but airtable.com/platform uses its "Season" shell:
// header + footer in ATSeasonSans, one step heavier, with a narrower wordmark. Same components, one prop.
export default function PlatformLayout({ children }: { children: React.ReactNode }) {
  return (
    <>
      <SiteHeader season />
      {children}
      <SiteFooter season />
    </>
  );
}