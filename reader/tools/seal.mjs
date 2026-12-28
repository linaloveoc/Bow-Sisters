// Encryption for locked parts: AES-128-GCM, stored as 12-byte iv + ciphertext + 16-byte tag (what WebCrypto expects).
// The iv comes from the key and the content, so sealing the same thing twice gives the same file and the hourly sync
// only commits real changes.
import { createCipheriv, createHmac } from 'node:crypto';
export const mac = (secretHex, label) => createHmac('sha256', Buffer.from(secretHex, 'hex')).update(label).digest();
export function seal(key, content) {
  const data = Buffer.isBuffer(content) ? content : Buffer.from(content, 'utf8');
  const iv = createHmac('sha256', key).update(data).digest().subarray(0, 12), c = createCipheriv('aes-128-gcm', key, iv);
  return Buffer.concat([iv, c.update(data), c.final(), c.getAuthTag()]);
}
