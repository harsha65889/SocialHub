import crypto from "crypto"

const ALGORITHM = "aes-256-gcm"
const IV_LENGTH = 12
const TAG_LENGTH = 16
const KEY_CACHE = {
  value: null,
}

function normalizeKey(rawKey) {
  const input = String(rawKey || "").trim()
  if (!input) throw new Error("TOKEN_ENCRYPTION_KEY is not configured")

  if (/^[a-f0-9]{64}$/i.test(input)) {
    return Buffer.from(input, "hex")
  }

  if (/^[A-Za-z0-9+/=]+$/.test(input) && input.length >= 43) {
    try {
      const decoded = Buffer.from(input, "base64")
      if (decoded.length === 32) return decoded
    } catch {
      // fall through
    }
  }

  return crypto.createHash("sha256").update(input).digest()
}

function getKey() {
  if (!KEY_CACHE.value) {
    KEY_CACHE.value = normalizeKey(process.env.TOKEN_ENCRYPTION_KEY)
  }
  return KEY_CACHE.value
}

export function encryptText(plainText) {
  const value = String(plainText || "")
  if (!value) return ""

  const iv = crypto.randomBytes(IV_LENGTH)
  const cipher = crypto.createCipheriv(ALGORITHM, getKey(), iv)
  const encrypted = Buffer.concat([cipher.update(value, "utf8"), cipher.final()])
  const tag = cipher.getAuthTag()
  return ["enc", "v1", iv.toString("base64url"), tag.toString("base64url"), encrypted.toString("base64url")].join(":")
}

export function decryptText(payload) {
  const value = String(payload || "")
  if (!value) return ""
  if (!value.startsWith("enc:v1:")) return value

  const [, , ivPart, tagPart, dataPart] = value.split(":")
  if (!ivPart || !tagPart || !dataPart) {
    throw new Error("Invalid encrypted payload")
  }

  const iv = Buffer.from(ivPart, "base64url")
  const tag = Buffer.from(tagPart, "base64url")
  const data = Buffer.from(dataPart, "base64url")
  const decipher = crypto.createDecipheriv(ALGORITHM, getKey(), iv)
  decipher.setAuthTag(tag)
  return Buffer.concat([decipher.update(data), decipher.final()]).toString("utf8")
}

export function isEncryptedPayload(value) {
  return String(value || "").startsWith("enc:v1:")
}
