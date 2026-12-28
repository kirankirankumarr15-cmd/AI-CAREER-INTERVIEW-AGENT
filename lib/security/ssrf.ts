const PRIVATE_IPV4_PATTERNS = [
  /^127\./,
  /^10\./,
  /^192\.168\./,
  /^172\.(1[6-9]|2\d|3[0-1])\./,
  /^169\.254\./,
  /^0\./,
];

const BLOCKED_HOSTS = new Set([
  'localhost',
  'localhost.localdomain',
  '0.0.0.0',
  '::1',
  '[::1]',
  'metadata.google.internal',
]);

export function validateSafeExternalUrl(rawUrl: string): { ok: true; url: URL } | { ok: false; reason: string } {
  let parsed: URL;
  try {
    parsed = new URL(rawUrl.trim());
  } catch {
    return { ok: false, reason: 'Invalid URL format' };
  }

  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    return { ok: false, reason: `Blocked protocol: ${parsed.protocol}` };
  }

  const host = parsed.hostname.toLowerCase();
  if (!host || BLOCKED_HOSTS.has(host) || host.endsWith('.local') || host.endsWith('.internal')) {
    return { ok: false, reason: `Blocked internal host: ${host}` };
  }

  if (PRIVATE_IPV4_PATTERNS.some((re) => re.test(host))) {
    return { ok: false, reason: `Blocked private IPv4 address: ${host}` };
  }

  if (host.startsWith('[') && (host.includes('fe80:') || host.includes('fc00:') || host.includes('fd00:'))) {
    return { ok: false, reason: `Blocked private/link-local IPv6 address: ${host}` };
  }

  return { ok: true, url: parsed };
}
