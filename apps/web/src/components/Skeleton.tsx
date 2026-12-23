// A grey placeholder block shown while data loads (styled by .skeleton in globals.css).
// It is aria-hidden: screen readers get a "Loading…" text from the parent instead of meaningless boxes.
type SkeletonProps = {
  width?: number | string; // number = pixels, or any CSS size like '100%'
  height?: number | string;
  radius?: 'md' | 'lg' | 'pill' | 'circle'; // Airtable's radius options (md = 6px)
  tone?: 'default' | 'medium' | 'strong'; // Airtable's background strengths
  className?: string;
};

export function Skeleton({ width = '100%', height = 16, radius = 'md', tone = 'default', className }: SkeletonProps) {
  const classes = ['skeleton', radius !== 'md' && `skeleton--${radius}`, tone !== 'default' && `skeleton--${tone}`, className]
    .filter(Boolean)
    .join(' ');
  // width/height change per use, so they go inline; every fixed look stays in globals.css
  return <span className={classes} style={{ width, height }} aria-hidden="true" />;
}