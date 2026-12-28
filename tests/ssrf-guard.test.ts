import { describe, expect, it } from 'vitest';
import { validateSafeExternalUrl } from '../lib/security/ssrf';

describe('SSRF URL Guard', () => {
  it('blocks localhost, private IPs, metadata endpoints, and non-http protocols', () => {
    expect(validateSafeExternalUrl('http://localhost:3000/api').ok).toBe(false);
    expect(validateSafeExternalUrl('http://127.0.0.1:8080').ok).toBe(false);
    expect(validateSafeExternalUrl('http://10.0.0.5/admin').ok).toBe(false);
    expect(validateSafeExternalUrl('http://192.168.1.1').ok).toBe(false);
    expect(validateSafeExternalUrl('http://169.254.169.254/latest/meta-data/').ok).toBe(false);
    expect(validateSafeExternalUrl('file:///etc/passwd').ok).toBe(false);
  });

  it('allows valid public https URLs', () => {
    const res = validateSafeExternalUrl('https://pages.cs.wisc.edu/~remzi/OSTEP/');
    expect(res.ok).toBe(true);
  });
});
