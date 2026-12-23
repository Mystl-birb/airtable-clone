import type { Metadata } from 'next';
import './globals.css';
import { Providers } from './Providers';

// Temporary tab title: the real one is copied from airtable.com in the homepage lessons
export const metadata: Metadata = { title: 'Airtable clone' };

// The root layout wraps every page (like a base template in Django/Jinja)
export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}