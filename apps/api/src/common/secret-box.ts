import { createCipheriv, createDecipheriv, createHash, randomBytes } from "node:crypto"

// AES-256-GCM for secrets at rest (OAuth refresh tokens, provider API keys).
// Stored as iv.tag.ciphertext, each part base64url; the key is sha256(secret).
export class SecretBox {
  private readonly key: Buffer

  constructor(secret: string) {
    this.key = createHash("sha256").update(secret).digest()
  }

  encrypt(plain: string): string {
    const iv = randomBytes(12)
    const cipher = createCipheriv("aes-256-gcm", this.key, iv)
    const data = Buffer.concat([cipher.update(plain, "utf8"), cipher.final()])
    return [iv, cipher.getAuthTag(), data].map((part) => part.toString("base64url")).join(".")
  }

  decrypt(stored: string): string {
    const [iv, tag, data] = stored.split(".").map((part) => Buffer.from(part, "base64url"))
    const decipher = createDecipheriv("aes-256-gcm", this.key, iv)
    decipher.setAuthTag(tag)
    return Buffer.concat([decipher.update(data), decipher.final()]).toString("utf8")
  }
}
