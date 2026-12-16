// Server-side OTP store with TTL expiration + stateless HMAC token for serverless
import crypto from 'node:crypto';

interface StoredOtp {
  code: string;
  expiresAt: number;
  attempts: number;
}

declare global {
  var __careerpilot_otp_cache: Map<string, StoredOtp> | undefined;
}

const otpCache = globalThis.__careerpilot_otp_cache || new Map<string, StoredOtp>();
globalThis.__careerpilot_otp_cache = otpCache;

export function storeServerOtp(email: string, code: string, ttlMs = 10 * 60 * 1000): void {
  const normalized = email.trim().toLowerCase();
  otpCache.set(normalized, {
    code,
    expiresAt: Date.now() + ttlMs,
    attempts: 0,
  });
}

export function getServerOtp(email: string): string | null {
  const normalized = email.trim().toLowerCase();
  const entry = otpCache.get(normalized);
  if (!entry) return null;
  if (Date.now() > entry.expiresAt) {
    otpCache.delete(normalized);
    return null;
  }
  return entry.code;
}

export function verifyServerOtp(
  email: string,
  enteredCode: string
): { success: boolean; error?: string } {
  const normalized = email.trim().toLowerCase();
  const entry = otpCache.get(normalized);

  if (!entry) {
    return {
      success: false,
      error: 'OTP has expired or was not requested. Please request a new code.',
    };
  }

  if (Date.now() > entry.expiresAt) {
    otpCache.delete(normalized);
    return {
      success: false,
      error: 'OTP code has expired. Please request a new code.',
    };
  }

  if (entry.attempts >= 5) {
    otpCache.delete(normalized);
    return {
      success: false,
      error: 'Too many incorrect attempts. Please request a new verification code.',
    };
  }

  entry.attempts += 1;

  if (entry.code !== enteredCode.trim()) {
    return {
      success: false,
      error: 'Invalid verification code. Please check your Gmail or retry.',
    };
  }

  // OTP verified successfully - clear it
  otpCache.delete(normalized);
  return { success: true };
}

function getOtpSecret(): string {
  return (
    process.env.OTP_SECRET ||
    process.env.RESEND_API_KEY ||
    process.env.GEMINI_API_KEY ||
    'prism-otp-fallback-secret'
  );
}

export function createSignedOtpToken(
  email: string,
  code: string,
  ttlMs = 10 * 60 * 1000
): string {
  const payload = JSON.stringify({
    email: email.trim().toLowerCase(),
    code: code.trim(),
    exp: Date.now() + ttlMs,
  });
  const b64 = Buffer.from(payload, 'utf8').toString('base64url');
  const sig = crypto.createHmac('sha256', getOtpSecret()).update(b64).digest('base64url');
  return `${b64}.${sig}`;
}

export function verifySignedOtpToken(
  token: string | undefined,
  email: string,
  enteredCode: string
): { success: boolean; error?: string } {
  if (!token || !token.includes('.')) {
    return {
      success: false,
      error: 'OTP has expired or was not requested. Please request a new code.',
    };
  }
  const [b64, sig] = token.split('.');
  const expectedSig = crypto.createHmac('sha256', getOtpSecret()).update(b64).digest('base64url');
  if (sig.length !== expectedSig.length || !crypto.timingSafeEqual(Buffer.from(sig), Buffer.from(expectedSig))) {
    return {
      success: false,
      error: 'Invalid verification session. Please request a new code.',
    };
  }
  try {
    const parsed = JSON.parse(Buffer.from(b64, 'base64url').toString('utf8')) as {
      email: string;
      code: string;
      exp: number;
    };
    if (parsed.email !== email.trim().toLowerCase()) {
      return { success: false, error: 'Email mismatch for verification code.' };
    }
    if (Date.now() > parsed.exp) {
      return { success: false, error: 'OTP code has expired. Please request a new code.' };
    }
    if (parsed.code !== enteredCode.trim()) {
      return { success: false, error: 'Invalid verification code. Please check your Gmail or retry.' };
    }
    return { success: true };
  } catch {
    return { success: false, error: 'Invalid OTP token. Please request a new code.' };
  }
}
