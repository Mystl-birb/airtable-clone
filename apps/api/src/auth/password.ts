import { randomBytes, scrypt, timingSafeEqual } from 'node:crypto';

const KEY_LENGTH = 64; // bytes of hash

// Node's scrypt takes a callback; wrap it in a Promise so we can `await` it.
function scryptAsync(password: string, salt: Buffer, keyLength: number): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    scrypt(password, salt, keyLength, (err, key) => (err ? reject(err) : resolve(key)));
  });
}

// Turn a password into something safe to store. scrypt is deliberately slow and memory-hungry, so guessing
// billions of passwords against a stolen database is too expensive. The random salt makes two users with the
// same password get different hashes. Stored as "scrypt$<salt>$<hash>" so lesson 15 knows how to check it.
export async function hashPassword(password: string) {
  const salt = randomBytes(16);
  const hash = await scryptAsync(password, salt, KEY_LENGTH);
  return `scrypt$${salt.toString('base64')}$${hash.toString('base64')}`;
}

// Check a typed password against a stored "scrypt$salt$hash": hash the attempt with the SAME salt and compare.
export async function verifyPassword(password: string, stored: string) {
  const [algorithm, salt, hash] = stored.split('$');
  if (algorithm !== 'scrypt' || !salt || !hash) return false;
  const expected = Buffer.from(hash, 'base64');
  const actual = await scryptAsync(password, Buffer.from(salt, 'base64'), expected.length);
  // timingSafeEqual takes the same time however many bytes match, so the response time gives nothing away
  return timingSafeEqual(actual, expected);
}