// "19 hours ago": the same wording and cut-offs as moment.js's fromNow(), which reads like airtable.com's
// "Opened 19 hours ago". Python comparison: a hand-written humanize.naturaltime().
export function timeAgo(iso: string, now: number): string {
  const seconds = Math.max(0, (now - new Date(iso).getTime()) / 1000);
  const minutes = seconds / 60;
  const hours = minutes / 60;
  const days = hours / 24;

  if (seconds < 45) return 'a few seconds ago';
  if (seconds < 90) return 'a minute ago';
  if (minutes < 45) return `${Math.round(minutes)} minutes ago`;
  if (minutes < 90) return 'an hour ago';
  if (hours < 22) return `${Math.round(hours)} hours ago`;
  if (hours < 36) return 'a day ago';
  if (days < 26) return `${Math.round(days)} days ago`;
  if (days < 45) return 'a month ago';
  if (days < 320) return `${Math.round(days / 30.4)} months ago`;
  if (days < 548) return 'a year ago';
  return `${Math.round(days / 365)} years ago`;
}