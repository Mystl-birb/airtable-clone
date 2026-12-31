// "Opened 19 hours ago". Cut-offs from moment.js fromNow(); wording from airtable.com: "just now" under 45 s and
// numbers instead of "a"/"an" ("1 minute ago", seen by the user). The hour/day/month/year singulars ("1 hour ago")
// follow the same pattern but were not seen. Python comparison: a hand-written humanize.naturaltime().
function ago(n: number, unit: string): string {
  return `${n} ${unit}${n === 1 ? '' : 's'} ago`; // 1 minute / 2 minutes
}

export function timeAgo(iso: string, now: number): string {
  const seconds = Math.max(0, (now - new Date(iso).getTime()) / 1000);
  const minutes = seconds / 60;
  const hours = minutes / 60;
  const days = hours / 24;

  if (seconds < 45) return 'just now';
  if (seconds < 90) return ago(1, 'minute');
  if (minutes < 45) return ago(Math.round(minutes), 'minute');
  if (minutes < 90) return ago(1, 'hour');
  if (hours < 22) return ago(Math.round(hours), 'hour');
  if (hours < 36) return ago(1, 'day');
  if (days < 26) return ago(Math.round(days), 'day');
  if (days < 45) return ago(1, 'month');
  if (days < 320) return ago(Math.round(days / 30.4), 'month');
  if (days < 548) return ago(1, 'year');
  return ago(Math.round(days / 365), 'year');
}