'use client';

import { useState } from 'react';
import type { CurrentUser } from '@/lib/session';
import { AppTopBar } from './AppTopBar';
import { AppSidebar } from './AppSidebar';
import { SnackbarProvider } from '@/components/ui/Snackbar';

// The logged-in frame: top bar + sidebar + the page. Client component because of one piece of state:
// is the sidebar collapsed? (the burger button toggles it; CSS .app.is-collapsed does the rest)
// SnackbarProvider: any page inside can show the bottom-left toast (lesson 24, "Base moved to trash").
export function AppShell({ user, children }: { user: CurrentUser; children: React.ReactNode }) {
  const [collapsed, setCollapsed] = useState(false);
  return (
    <div className={collapsed ? 'app is-collapsed' : 'app'}>
      <SnackbarProvider>
        <AppTopBar user={user} collapsed={collapsed} onToggleSidebar={() => setCollapsed((c) => !c)} />
        <div className="app-body">
          <AppSidebar />
          <main className="app-main" id="mainContent">
            <div className="app-main__inner">{children}</div>
          </main>
        </div>
      </SnackbarProvider>
    </div>
  );
}