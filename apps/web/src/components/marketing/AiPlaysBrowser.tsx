'use client';

import { useState } from 'react';
import { CATEGORY_LABELS, FEATURE_LABELS, PLAYS, type PlayCategory, type PlayFeature } from './aiPlaysContent';
import { PlayCard } from './PlayCard';

// The filter column + the results grid. Same rules as airtable.com:
// - ticks inside one group widen the results (Operations OR Marketing),
// - ticks in both groups narrow them (a ticked Category AND a ticked AI Feature),
// - nothing ticked in a group = that group doesn't filter.
export function AiPlaysBrowser() {
  const [categories, setCategories] = useState<PlayCategory[]>([]);
  const [features, setFeatures] = useState<PlayFeature[]>([]);

  // Worked out on every render from the state (no extra state to keep in sync)
  const visible = PLAYS.filter(
    (play) =>
      (categories.length === 0 || categories.includes(play.category)) &&
      (features.length === 0 || play.features.some((feature) => features.includes(feature))),
  );
  const nothingTicked = categories.length === 0 && features.length === 0;

  function clearAll() {
    setCategories([]);
    setFeatures([]);
  }

  return (
    <div className="ai-plays-grid">
      <aside className="ai-plays-filter">
        <div className="ai-plays-heading">
          <h2 className="ai-plays-heading__title">Filter</h2>
          <hr className="ai-plays-heading__line" />
        </div>
        <div>
          <FilterGroup title="Category" labels={CATEGORY_LABELS} selected={categories} onChange={setCategories} />
          <hr className="ai-plays-filter__divider" />
          <FilterGroup title="AI Feature" labels={FEATURE_LABELS} selected={features} onChange={setFeatures} />
          <button type="button" className="filter-clear" disabled={nothingTicked} onClick={clearAll}>
            <span className="filter-clear__icon">
              <img src="/ai-plays/plays/close.svg" width={16} height={17} alt="" />
            </span>
            Clear all
          </button>
        </div>
      </aside>

      <section className="ai-plays-results">
        <div className="ai-plays-heading">
          <h2 className="ai-plays-heading__title">AI Plays</h2>
          <hr className="ai-plays-heading__line" />
        </div>
        <div className="ai-plays-cards">
          {visible.map((play) => (
            <PlayCard key={play.slug} play={play} />
          ))}
        </div>
      </section>
    </div>
  );
}

// One checkbox group with a header that folds it. <K extends string> = "works for any set of string keys",
// so the same component serves categories and features with full type checking.
function FilterGroup<K extends string>({
  title,
  labels,
  selected,
  onChange,
}: {
  title: string;
  labels: Record<K, string>;
  selected: K[];
  onChange: (next: K[]) => void;
}) {
  const [open, setOpen] = useState(true); // folding is local to this group; the ticks live in the parent
  const keys = Object.keys(labels) as K[];

  function toggle(key: K) {
    // A new array every time (never push into the old one), so React sees the change
    onChange(selected.includes(key) ? selected.filter((k) => k !== key) : [...selected, key]);
  }

  return (
    <div className={open ? 'filter-group' : 'filter-group is-collapsed'}>
      <button type="button" className="filter-group__header" aria-expanded={open} onClick={() => setOpen(!open)}>
        <span className="filter-group__title">{title}</span>
        <span className="filter-group__chevron">
          <img src="/ai-plays/plays/chevron.svg" width={16} height={10} alt="" />
        </span>
      </button>
      {/* Like airtable.com, a folded group removes its list; the ticks survive because they're the parent's state */}
      {open && (
        <div className="filter-group__list">
          {keys.map((key) => (
            <label key={key} className="filter-check">
              <span className="filter-check__field">
                <input
                  type="checkbox"
                  className="filter-check__input"
                  checked={selected.includes(key)}
                  onChange={() => toggle(key)}
                />
                <span className="filter-check__box">
                  <img className="filter-check__off" src="/ai-plays/plays/checkbox-unchecked.svg" width={17} height={18} alt="" />
                  <img className="filter-check__on" src="/ai-plays/plays/checkbox-checked.svg" width={17} height={18} alt="" />
                </span>
                <span className="filter-check__title">
                  <span className="filter-check__text">{labels[key]}</span>
                </span>
              </span>
            </label>
          ))}
        </div>
      )}
    </div>
  );
}