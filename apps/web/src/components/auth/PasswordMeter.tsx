'use client';

import { useEffect, useState } from 'react';
import type zxcvbnFunction from 'zxcvbn';

type Zxcvbn = typeof zxcvbnFunction;
type Level = { label: string; dots: number; colour: 'orange' | 'yellow' | 'green' };

// zxcvbn gives a score from 0 (guessable) to 4 (very hard). Airtable shows it like this (checked on airtable.com):
const LEVELS: Level[] = [
  { label: 'Very weak', dots: 1, colour: 'orange' }, // score 0
  { label: 'Very weak', dots: 1, colour: 'orange' }, // score 1
  { label: 'Weak', dots: 2, colour: 'yellow' }, // score 2
  { label: 'Good', dots: 3, colour: 'green' }, // score 3
  { label: 'Great!', dots: 4, colour: 'green' }, // score 4
];

// Airtable's strength meter: 4 dots at the right edge of the window, filled from the bottom, with a tooltip
// on hover ("Very weak" + zxcvbn's hint). The level is also read out to screen readers (aria-live).
export function PasswordMeter({ password }: { password: string }) {
  const [zxcvbn, setZxcvbn] = useState<Zxcvbn | null>(null);

  // zxcvbn carries big word lists (~800 KB), so it's downloaded only when this step shows ("dynamic import").
  useEffect(() => {
    let cancelled = false;
    import('zxcvbn').then((module) => {
      // A function in setState means "compute the new value", so wrap it: () => fn stores fn itself
      if (!cancelled) setZxcvbn(() => module.default);
    });
    return () => {
      cancelled = true; // the step closed before the download finished: don't set state any more
    };
  }, []);

  const result = password && zxcvbn ? zxcvbn(password) : null;
  const level = result ? LEVELS[result.score] : null;
  const filled = level ? level.dots : 0;

  return (
    <div className="pw-meter">
      <div className="pw-meter__dots" aria-hidden="true">
        {[0, 1, 2, 3].map((i) => {
          const isFilled = level !== null && i >= 4 - filled; // bottom dots first
          return <div key={i} className={isFilled ? `pw-meter__dot pw-meter__dot--${level.colour}` : 'pw-meter__dot'} />;
        })}
      </div>
      {level && result && (
        <div className="pw-meter__tip" aria-hidden="true">
          <strong>{level.label}</strong>
          {result.feedback.warning && <div className="pw-meter__hint">{result.feedback.warning}</div>}
        </div>
      )}
      <span className="visually-hidden" aria-live="polite">
        {level ? level.label : ''}
      </span>
    </div>
  );
}