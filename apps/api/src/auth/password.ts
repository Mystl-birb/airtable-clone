import { randomBytes, scrypt } from 'node:crypto';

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