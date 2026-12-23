// Airtable's "Continue" only wakes up once the text looks like name@domain.tld ("a@b.c" is enough, "a@b" isn't).
// Used by the email step (button on/off) and by the page (is ?email= good enough to show step 2?).
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function looksLikeEmail(value: string) {
  return EMAIL_PATTERN.test(value);
}