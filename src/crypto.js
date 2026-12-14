import { createCipheriv, createDecipheriv, randomBytes } from 'node:crypto';

export function makeHistoryCrypto(base64key) {
  const key = Buffer.from(base64key || '', 'base64');
  if (key.length !== 32) throw new Error('HISTORY_KEY_BASE64 must decode to 32 bytes');
  return {
    encrypt(value, owner) {
      const nonce = randomBytes(12);
      const cipher = createCipheriv('aes-256-gcm', key, nonce);
      cipher.setAAD(Buffer.from(owner));
      const ciphertext = Buffer.concat([cipher.update(JSON.stringify(value)), cipher.final()]);
      return { nonce, ciphertext, tag: cipher.getAuthTag() };
    },
    decrypt(row, owner) {
      const decipher = createDecipheriv('aes-256-gcm', key, row.nonce);
      decipher.setAAD(Buffer.from(owner));
      decipher.setAuthTag(row.tag);
      return JSON.parse(Buffer.concat([decipher.update(row.ciphertext), decipher.final()]).toString());
    }
  };
}
