'use client';

import { useCreateBase } from '@/lib/bases/useCreateBase';

// The Home start card "Build an app on your own": one click creates a base (no dialog), like the dialog's option.
// A tiny client component, so page.tsx can stay a server component.
export function CreateBlankBaseButton({ children }: { children: React.ReactNode }) {
  const createBase = useCreateBase();
  return (
    <button
      type="button"
      className="home-card__link"
      aria-busy={createBase.isPending}
      onClick={() => {
        if (!createBase.isPending) createBase.mutate();
      }}
    >
      {children}
    </button>
  );
}