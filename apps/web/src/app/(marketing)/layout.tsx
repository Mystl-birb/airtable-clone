import { SiteFooter } from '@/components/marketing/SiteFooter';
import { SiteHeader } from '@/components/marketing/SiteHeader';

// Route group "(marketing)": the brackets mean the folder name is NOT part of the URL.
// Every logged-out marketing page inside it shares this header and footer; sign-up/login pages will have their own layout.
export default function MarketingLayout({ children }: { children: React.ReactNode }) {
  return (
    <>
      <SiteHeader />
      {children}
      <SiteFooter />
    </>
  );
}