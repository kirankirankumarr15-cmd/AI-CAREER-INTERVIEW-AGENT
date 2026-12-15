import 'server-only';
import { extractTextFromBuffer, extractTextFromHtml, isLowQualityContent } from '@/lib/rag/extractors';
import { categorizeContent } from '@/lib/rag/categories';
import { SEEDED_PUBLIC_SOURCES, type PublicKnowledgeSource } from './sources';

const USER_AGENT = 'PRISM-Educational-Research-Bot/1.0 (+https://prism-careerpilot.local; respects robots.txt)';
const robotsCache = new Map<string, { disallowed: string[]; checkedAt: number }>();

export interface DiscoveredResource {
  url: string;
  title: string;
  category: string;
  company?: string;
  sourceId: string;
  sourceName: string;
  license: string;
  contentType: string;
  status: 'indexed_ready' | 'metadata_only' | 'restricted' | 'low_quality' | 'failed';
  content?: string;
  reason?: string;
  discoveredAt: string;
}

export interface DiscoveryCapabilities {
  seededRegistryCount: number;
  robotsComplianceEnabled: boolean;
  searchApiConfigured: boolean;
  searchProviderNote: string;
}

export function getDiscoveryCapabilities(): DiscoveryCapabilities {
  const hasSearchKey = Boolean(process.env.SERPER_API_KEY || process.env.TAVILY_API_KEY || process.env.GOOGLE_CSE_KEY);
  return {
    seededRegistryCount: SEEDED_PUBLIC_SOURCES.length,
    robotsComplianceEnabled: true,
    searchApiConfigured: hasSearchKey,
    searchProviderNote: hasSearchKey
      ? 'External search API configured for expanded discovery.'
      : 'No external search API key (SERPER_API_KEY / TAVILY_API_KEY / GOOGLE_CSE_KEY) configured; using seeded public source registry, sitemaps, and GitHub raw repositories.',
  };
}

/**
 * Fetch and parse robots.txt for a host. Never bypasses Disallow rules.
 */
export async function isAllowedByRobots(targetUrl: string): Promise<{ allowed: boolean; reason?: string }> {
  try {
    const parsed = new URL(targetUrl);
    if (parsed.hostname === 'raw.githubusercontent.com') {
      return { allowed: true };
    }
    const origin = parsed.origin;
    const cached = robotsCache.get(origin);
    let disallowed: string[] = [];

    if (cached && Date.now() - cached.checkedAt < 1000 * 60 * 30) {
      disallowed = cached.disallowed;
    } else {
      const ctrl = new AbortController();
      const timer = setTimeout(() => ctrl.abort(), 5000);
      try {
        const res = await fetch(`${origin}/robots.txt`, {
          headers: { 'User-Agent': USER_AGENT },
          signal: ctrl.signal,
        });
        clearTimeout(timer);
        if (res.ok) {
          const txt = await res.text();
          let inGlobalSection = false;
          for (const rawLine of txt.split(/\r?\n/)) {
            const line = rawLine.split('#')[0].trim();
            if (!line) continue;
            if (/^user-agent:\s*\*/i.test(line)) {
              inGlobalSection = true;
              continue;
            }
            if (/^user-agent:/i.test(line)) {
              inGlobalSection = false;
              continue;
            }
            if (inGlobalSection && /^disallow:\s*(.+)$/i.test(line)) {
              const rule = line.replace(/^disallow:\s*/i, '').trim();
              if (rule) disallowed.push(rule);
            }
          }
        }
      } catch {
        clearTimeout(timer);
      }
      robotsCache.set(origin, { disallowed, checkedAt: Date.now() });
    }

    const path = parsed.pathname + parsed.search;
    for (const rule of disallowed) {
      if (rule === '/') {
        return { allowed: false, reason: 'Blocked by robots.txt (Disallow: /)' };
      }
      if (rule.length > 1 && path.startsWith(rule)) {
        return { allowed: false, reason: `Blocked by robots.txt (Disallow: ${rule})` };
      }
    }
    return { allowed: true };
  } catch {
    return { allowed: false, reason: 'Invalid URL' };
  }
}

export async function fetchPermittedResource(source: PublicKnowledgeSource, targetUrl?: string): Promise<DiscoveredResource> {
  const url = targetUrl || source.url;
  const now = new Date().toISOString();

  if (source.permissionStatus === 'metadata_only' || source.crawlStrategy === 'metadata_only') {
    return {
      url,
      title: source.name,
      category: source.category,
      company: source.company,
      sourceId: source.id,
      sourceName: source.name,
      license: source.license,
      contentType: 'metadata/reference',
      status: 'metadata_only',
      reason: source.notes || 'Source marked metadata-only to respect site terms.',
      discoveredAt: now,
    };
  }

  const robots = await isAllowedByRobots(url);
  if (!robots.allowed) {
    return {
      url,
      title: source.name,
      category: source.category,
      company: source.company,
      sourceId: source.id,
      sourceName: source.name,
      license: source.license,
      contentType: 'restricted',
      status: 'restricted',
      reason: robots.reason || 'Disallowed by robots.txt — saved reference link only.',
      discoveredAt: now,
    };
  }

  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 12000);

  try {
    const res = await fetch(url, {
      headers: {
        'User-Agent': USER_AGENT,
        Accept: 'text/html,text/plain,text/markdown,application/pdf,application/vnd.openxmlformats-officedocument.presentationml.presentation,application/vnd.openxmlformats-officedocument.wordprocessingml.document,*/*',
      },
      redirect: 'follow',
      signal: ctrl.signal,
    });
    clearTimeout(timer);

    if (res.status === 401 || res.status === 403 || res.status === 429) {
      return {
        url,
        title: source.name,
        category: source.category,
        company: source.company,
        sourceId: source.id,
        sourceName: source.name,
        license: source.license,
        contentType: 'restricted',
        status: 'restricted',
        reason: `HTTP ${res.status} — saved source link & metadata only without bypassing access controls.`,
        discoveredAt: now,
      };
    }

    if (!res.ok) {
      return {
        url,
        title: source.name,
        category: source.category,
        company: source.company,
        sourceId: source.id,
        sourceName: source.name,
        license: source.license,
        contentType: 'unknown',
        status: 'failed',
        reason: `HTTP ${res.status} ${res.statusText}`,
        discoveredAt: now,
      };
    }

    const contentType = (res.headers.get('content-type') || 'text/html').toLowerCase();
    const arrayBuf = await res.arrayBuffer();
    const buffer = Buffer.from(arrayBuf);

    // Cap single downloaded document at 8MB
    if (buffer.byteLength > 8 * 1024 * 1024) {
      return {
        url,
        title: source.name,
        category: source.category,
        company: source.company,
        sourceId: source.id,
        sourceName: source.name,
        license: source.license,
        contentType,
        status: 'metadata_only',
        reason: 'Document exceeds 8MB download limit; saved reference link only.',
        discoveredAt: now,
      };
    }

    let extractedTitle = source.name;
    let extractedText = '';

    if (contentType.includes('application/pdf') || url.toLowerCase().endsWith('.pdf')) {
      extractedText = await extractTextFromBuffer(buffer, 'doc.pdf');
    } else if (url.toLowerCase().endsWith('.pptx')) {
      extractedText = await extractTextFromBuffer(buffer, 'slides.pptx');
    } else if (url.toLowerCase().endsWith('.docx')) {
      extractedText = await extractTextFromBuffer(buffer, 'doc.docx');
    } else if (contentType.includes('text/plain') || contentType.includes('text/markdown') || url.toLowerCase().endsWith('.md')) {
      extractedText = await extractTextFromBuffer(buffer, 'readme.md');
    } else {
      const html = buffer.toString('utf-8');
      const parsed = extractTextFromHtml(html);
      if (parsed.title) extractedTitle = parsed.title.slice(0, 180);
      extractedText = parsed.text;
    }

    const quality = isLowQualityContent(extractedText);
    if (quality.lowQuality) {
      return {
        url,
        title: extractedTitle,
        category: source.category,
        company: source.company,
        sourceId: source.id,
        sourceName: source.name,
        license: source.license,
        contentType,
        status: 'low_quality',
        reason: quality.reason,
        discoveredAt: now,
      };
    }

    const category = categorizeContent(extractedTitle, extractedText, source.category);

    return {
      url,
      title: extractedTitle,
      category,
      company: source.company,
      sourceId: source.id,
      sourceName: source.name,
      license: source.license,
      contentType,
      status: 'indexed_ready',
      content: extractedText,
      discoveredAt: now,
    };
  } catch (err: unknown) {
    clearTimeout(timer);
    return {
      url,
      title: source.name,
      category: source.category,
      company: source.company,
      sourceId: source.id,
      sourceName: source.name,
      license: source.license,
      contentType: 'unknown',
      status: 'failed',
      reason: err instanceof Error ? err.message : 'Fetch error',
      discoveredAt: now,
    };
  }
}

export async function runAutomatedDiscovery(options?: {
  group?: string;
  limit?: number;
}): Promise<{
  capabilities: DiscoveryCapabilities;
  results: DiscoveredResource[];
}> {
  const limit = Math.max(1, Math.min(options?.limit ?? 8, 25));
  const pool = options?.group
    ? SEEDED_PUBLIC_SOURCES.filter((s) => s.group === options.group)
    : SEEDED_PUBLIC_SOURCES;

  const selected = pool.slice(0, limit);
  const results: DiscoveredResource[] = [];

  for (const src of selected) {
    const item = await fetchPermittedResource(src);
    results.push(item);
    // Polite crawl delay between external requests
    await new Promise((r) => setTimeout(r, 250));
  }

  // Optional Serper search expansion for fresh public educational resources
  const serperKey = process.env.SERPER_API_KEY;
  if (serperKey && results.length < limit + 4) {
    try {
      const searchQ = options?.group
        ? `${options.group} interview preparation documentation`
        : 'software engineering interview preparation dbms os dsa documentation';
      const ctrl = new AbortController();
      const timer = setTimeout(() => ctrl.abort(), 7000);
      const sRes = await fetch('https://google.serper.dev/search', {
        method: 'POST',
        headers: { 'X-API-KEY': serperKey, 'Content-Type': 'application/json' },
        body: JSON.stringify({ q: searchQ, num: 4 }),
        signal: ctrl.signal,
      });
      clearTimeout(timer);
      if (sRes.ok) {
        const sData = await sRes.json();
        const organic = Array.isArray(sData?.organic) ? sData.organic : [];
        for (const o of organic.slice(0, 3)) {
          if (!o.link) continue;
          const item = await fetchPermittedResource(
            {
              id: `serper-${Buffer.from(String(o.link)).toString('base64').slice(0, 12)}`,
              name: String(o.title || 'Discovered Resource'),
              domain: new URL(String(o.link)).hostname,
              url: String(o.link),
              group: 'Interview Preparation',
              category: 'General',
              crawlStrategy: 'html',
              license: 'Public Web Resource (Verify Terms)',
              permissionStatus: 'permitted',
              notes: String(o.snippet || ''),
            },
            String(o.link)
          );
          results.push(item);
        }
      }
    } catch {
      // non-blocking
    }
  }

  return {
    capabilities: getDiscoveryCapabilities(),
    results,
  };
}
