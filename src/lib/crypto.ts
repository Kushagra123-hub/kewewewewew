/**
 * Utility for AES-GCM encryption using standard Web Crypto API.
 * This handles password-based key derivation using PBKDF2.
 */

const ITERATIONS = 100000;
const SALT_SIZE = 16;
const IV_SIZE = 12;

export async function encryptData(data: Uint8Array, password: string): Promise<Uint8Array> {
  const salt = window.crypto.getRandomValues(new Uint8Array(SALT_SIZE));
  const passwordKey = await window.crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(password),
    { name: "PBKDF2" },
    false,
    ["deriveKey"]
  );

  const aesKey = await window.crypto.subtle.deriveKey(
    {
      name: "PBKDF2",
      salt,
      iterations: ITERATIONS,
      hash: "SHA-256",
    },
    passwordKey,
    { name: "AES-GCM", length: 256 },
    false,
    ["encrypt"]
  );

  const iv = window.crypto.getRandomValues(new Uint8Array(IV_SIZE));
  const encryptedContent = await window.crypto.subtle.encrypt(
    { name: "AES-GCM", iv },
    aesKey,
    data
  );

  // Result structure: [SALT(16) | IV(12) | CONTENT(...)]
  const result = new Uint8Array(SALT_SIZE + IV_SIZE + encryptedContent.byteLength);
  result.set(salt, 0);
  result.set(iv, SALT_SIZE);
  result.set(new Uint8Array(encryptedContent), SALT_SIZE + IV_SIZE);

  return result;
}

export async function decryptData(encryptedData: Uint8Array, password: string): Promise<Uint8Array> {
  const salt = encryptedData.slice(0, SALT_SIZE);
  const iv = encryptedData.slice(SALT_SIZE, SALT_SIZE + IV_SIZE);
  const content = encryptedData.slice(SALT_SIZE + IV_SIZE);

  const passwordKey = await window.crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(password),
    { name: "PBKDF2" },
    false,
    ["deriveKey"]
  );

  const aesKey = await window.crypto.subtle.deriveKey(
    {
      name: "PBKDF2",
      salt,
      iterations: ITERATIONS,
      hash: "SHA-256",
    },
    passwordKey,
    { name: "AES-GCM", length: 256 },
    false,
    ["decrypt"]
  );

  try {
    const decrypted = await window.crypto.subtle.decrypt(
      { name: "AES-GCM", iv },
      aesKey,
      content
    );
    return new Uint8Array(decrypted);
  } catch (e) {
    throw new Error("Invalid password or corrupted data.");
  }
}
