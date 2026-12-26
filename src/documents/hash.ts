import "server-only";
import { createHash } from "node:crypto";

const MAX_FILE_BYTES = 25 * 1024 * 1024;
const ALLOWED_MIME_TYPES = new Set([
  "application/pdf",
  "image/png",
  "image/jpeg",
  "image/jpg",
]);

export function sha256Hex(bytes: Uint8Array): string {
  return createHash("sha256").update(bytes).digest("hex");
}

export type FileCheckResult =
  | { ok: true; mimeType: string; sha256: string }
  | { ok: false; reason: "unsupported_type" | "too_large" | "password_protected" | "unreadable" };

export function inspectDocumentBytes(bytes: Uint8Array, declaredMimeType: string): FileCheckResult {
  const mimeType = declaredMimeType.trim().toLowerCase();
  if (!ALLOWED_MIME_TYPES.has(mimeType)) {
    return { ok: false, reason: "unsupported_type" };
  }
  if (bytes.byteLength === 0) {
    return { ok: false, reason: "unreadable" };
  }
  if (bytes.byteLength > MAX_FILE_BYTES) {
    return { ok: false, reason: "too_large" };
  }

  if (mimeType === "application/pdf") {
    const header = Buffer.from(bytes.subarray(0, 8)).toString("latin1");
    if (!header.startsWith("%PDF-")) {
      return { ok: false, reason: "unreadable" };
    }
    if (isPdfEncrypted(bytes)) {
      return { ok: false, reason: "password_protected" };
    }
  } else if (mimeType === "image/png") {
    const sig = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
    if (bytes.byteLength < 8 || !sig.every((b, i) => bytes[i] === b)) {
      return { ok: false, reason: "unreadable" };
    }
  } else if (mimeType === "image/jpeg" || mimeType === "image/jpg") {
    if (bytes.byteLength < 3 || bytes[0] !== 0xff || bytes[1] !== 0xd8 || bytes[2] !== 0xff) {
      return { ok: false, reason: "unreadable" };
    }
  }

  return { ok: true, mimeType, sha256: sha256Hex(bytes) };
}

export function isPdfEncrypted(bytes: Uint8Array): boolean {
  const sampleTail = Buffer.from(
    bytes.subarray(Math.max(0, bytes.byteLength - 131_072)),
  ).toString("latin1");
  const sampleHead = Buffer.from(
    bytes.subarray(0, Math.min(bytes.byteLength, 32_768)),
  ).toString("latin1");
  return /\/Encrypt\b/.test(sampleTail) || /\/Encrypt\b/.test(sampleHead);
}

