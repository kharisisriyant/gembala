import { createCipheriv, createHash, randomBytes } from "node:crypto"
import { SecretBox } from "./secret-box"

describe("SecretBox", () => {
  const secret = "x".repeat(32)

  it("round-trips", () => {
    const box = new SecretBox(secret)
    expect(box.decrypt(box.encrypt("sk-abc"))).toBe("sk-abc")
  })

  it("produces different ciphertext each time", () => {
    const box = new SecretBox(secret)
    expect(box.encrypt("a")).not.toBe(box.encrypt("a"))
  })

  it("throws when decrypting with the wrong secret", () => {
    const stored = new SecretBox("a".repeat(32)).encrypt("sk-abc")
    expect(() => new SecretBox("b".repeat(32)).decrypt(stored)).toThrow()
  })

  it("reads the format Google refresh tokens were stored in", () => {
    // The pre-extraction GoogleOAuthService.encrypt, verbatim.
    const key = createHash("sha256").update(secret).digest()
    const iv = randomBytes(12)
    const cipher = createCipheriv("aes-256-gcm", key, iv)
    const data = Buffer.concat([cipher.update("refresh-token", "utf8"), cipher.final()])
    const stored = [iv, cipher.getAuthTag(), data].map((part) => part.toString("base64url")).join(".")
    expect(new SecretBox(secret).decrypt(stored)).toBe("refresh-token")
  })
})
