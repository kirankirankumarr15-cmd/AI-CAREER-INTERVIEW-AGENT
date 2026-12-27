export interface RawJobItem {
  id: string;
  company: string;
  title: string;
  location: string;
  source: string;
  remote?: boolean;
  workMode?: 'remote' | 'hybrid' | 'onsite';
  postedAt?: string;
  applyUrl?: string;
  description?: string;
  requiredSkills?: string[];
  companyLogo?: string;
  salary?: string;
}

export interface RoleKeywordFilter {
  role_name?: string;
  title_keywords?: string[];
  synonym_keywords?: string[];
  exclude_keywords?: string[];
  nearby_roles?: string[];
}

export interface RankedJobItem extends RawJobItem {
  matchPct: number;
  relevanceScore: number;
  relevanceBadge: 'Strong Match' | 'Good Match' | 'Role Match';
  whyMatches: string;
  matchReason: string;
  isSenior: boolean;
  isNonTech: boolean;
  languageWarning?: string;
  locationWarning?: string;
}

const SENIOR_REGEX = /\b(senior|sr\.?|lead|principal|staff|manager|director|vp|head of|architect)\b/i;
const FRESHER_REGEX = /\b(fresher|entry[- ]level|junior|jr\.?|intern|internship|associate|new grad|graduate|trainee|analyst|0-1|0-2|1-2)\b/i;
const NON_ENGLISH_REGEX = /\b(german-speaking|german|french|dutch|spanish|japanese|mandarin)\b/i;
const GLOBAL_EXCLUDE_MISMATCH = [
  'inside sales',
  'copywriter',
  'freelance copywriter',
  'supply chain',
  'account executive',
  'cold caller',
  'telemarketer',
  'payroll specialist',
  'bookkeeper',
  'cam-ingenieur',
];
const MAX_AGE_DAYS = 60;

export function isWithinMaxAgeDays(postedAt?: string, maxDays = MAX_AGE_DAYS): boolean {
  if (!postedAt) return true;
  const parsed = Date.parse(postedAt);
  if (!Number.isFinite(parsed)) return true;
  const cutoff = Date.now() - maxDays * 24 * 60 * 60 * 1000;
  return parsed >= cutoff;
}

export function isValidExternalUrl(url?: string): boolean {
  if (!url) return false;
  try {
    const parsed = new URL(url.trim());
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

export function filterAndRankByTargetRole(
  jobs: RawJobItem[],
  options: {
    targetRole?: string;
    roleRule?: RoleKeywordFilter;
    studentSkills?: string[];
    hideSenior?: boolean;
    locationFilter?: 'all' | 'india' | 'remote';
  }
): {
  jobs: RankedJobItem[];
  fewMatches: boolean;
  nearbyRoles: string[];
} {
  const targetRole = (options.targetRole || 'Software Developer (SDE)').trim();
  const titleKeywords = (options.roleRule?.title_keywords || [])
    .map((k) => k.toLowerCase().trim())
    .filter(Boolean);
  const synonymKeywords = (options.roleRule?.synonym_keywords || [])
    .map((k) => k.toLowerCase().trim())
    .filter(Boolean);
  const excludeKeywords = Array.from(
    new Set([
      ...GLOBAL_EXCLUDE_MISMATCH,
      ...(options.roleRule?.exclude_keywords || []).map((k) => k.toLowerCase().trim()),
    ])
  ).filter(Boolean);

  const fallbackTokens = targetRole
    .toLowerCase()
    .split(/[\s,/()]+/)
    .filter((w) => w.length >= 3);

  const effectiveTitleKw = titleKeywords.length > 0 ? titleKeywords : fallbackTokens;
  const effectiveSynKw = synonymKeywords;
  const studentSkills = (options.studentSkills || []).map((s) => s.toLowerCase().trim()).filter(Boolean);

  const filtered: RankedJobItem[] = [];

  for (const job of jobs) {
    if (!isValidExternalUrl(job.applyUrl)) continue;
    if (!isWithinMaxAgeDays(job.postedAt, MAX_AGE_DAYS)) continue;

    const titleLower = (job.title || '').toLowerCase();
    const descLower = (job.description || '').toLowerCase();
    const locLower = (job.location || '').toLowerCase();
    const combined = `${titleLower} ${descLower}`;

    // Drop explicit mismatches unless the user's target role literally asks for them
    const targetLower = targetRole.toLowerCase();
    const isExcluded = excludeKeywords.some(
      (bad) => !targetLower.includes(bad) && titleLower.includes(bad)
    );
    if (isExcluded) continue;

    const isSenior = SENIOR_REGEX.test(titleLower);
    if (options.hideSenior !== false && isSenior) continue;

    if (options.locationFilter === 'india') {
      const inIndia =
        locLower.includes('india') ||
        locLower.includes('bangalore') ||
        locLower.includes('bengaluru') ||
        locLower.includes('hyderabad') ||
        locLower.includes('pune') ||
        locLower.includes('chennai') ||
        locLower.includes('mumbai') ||
        locLower.includes('noida') ||
        locLower.includes('gurgaon');
      if (!inIndia) continue;
    } else if (options.locationFilter === 'remote') {
      if (!job.remote && job.workMode !== 'remote' && !locLower.includes('remote')) continue;
    }

    // Check keyword alignment with targetRole
    const matchedTitleKw = effectiveTitleKw.filter((kw) => titleLower.includes(kw));
    const matchedDescKw = effectiveTitleKw.filter((kw) => !titleLower.includes(kw) && descLower.includes(kw));
    const matchedSynKw = effectiveSynKw.filter((kw) => combined.includes(kw));

    const hasRoleMatch = matchedTitleKw.length > 0 || matchedDescKw.length > 0 || matchedSynKw.length >= 3;
    if (!hasRoleMatch) continue;

    let score = 40;
    const reasons: string[] = [];

    if (matchedTitleKw.length > 0) {
      score += 28 + Math.min(12, (matchedTitleKw.length - 1) * 6);
      reasons.push(`Title matches "${matchedTitleKw[0]}"`);
    } else if (matchedDescKw.length > 0) {
      score += 18;
      reasons.push(`Description mentions "${matchedDescKw[0]}"`);
    }

    if (matchedSynKw.length > 0) {
      score += Math.min(15, matchedSynKw.length * 5);
      if (reasons.length < 2) reasons.push(`Domain tools/terms: ${matchedSynKw.slice(0, 3).join(', ')}`);
    }

    const jobSkills = job.requiredSkills || [];
    const matchedStudentSkills = studentSkills.filter(
      (sk) =>
        jobSkills.some((js) => js.toLowerCase().includes(sk)) ||
        descLower.includes(sk) ||
        titleLower.includes(sk)
    );
    if (matchedStudentSkills.length > 0) {
      score += Math.min(12, matchedStudentSkills.length * 4);
      reasons.push(`Matches your skills: ${matchedStudentSkills.slice(0, 2).join(', ')}`);
    }

    if (FRESHER_REGEX.test(combined)) {
      score += 8;
      reasons.push('Entry/fresher friendly');
    }

    const isIndia =
      locLower.includes('india') ||
      locLower.includes('bangalore') ||
      locLower.includes('bengaluru') ||
      locLower.includes('hyderabad') ||
      locLower.includes('pune') ||
      locLower.includes('chennai') ||
      locLower.includes('mumbai');
    const isRemote = Boolean(job.remote || job.workMode === 'remote' || locLower.includes('remote'));

    if (isIndia) {
      score += 8;
      reasons.push('India location');
    } else if (isRemote) {
      score += 5;
      reasons.push('Remote-friendly');
    }

    const hasLangReq = NON_ENGLISH_REGEX.test(combined);
    if (hasLangReq) score -= 25;

    const relevanceScore = Math.max(15, Math.min(99, score));
    const relevanceBadge: RankedJobItem['relevanceBadge'] =
      relevanceScore >= 80 ? 'Strong Match' : relevanceScore >= 62 ? 'Good Match' : 'Role Match';
    const whyMatches = reasons.slice(0, 3).join(' • ') || `Matches ${targetRole}`;

    filtered.push({
      ...job,
      matchPct: relevanceScore,
      relevanceScore,
      relevanceBadge,
      whyMatches,
      matchReason: whyMatches,
      isSenior,
      isNonTech: false,
      languageWarning: hasLangReq ? 'Requires non-English language' : undefined,
      locationWarning:
        locLower.includes('germany') || locLower.includes('netherlands') || locLower.includes('uk')
          ? 'Region/visa restriction may apply'
          : undefined,
    });
  }

  // Sort by relevanceScore desc, then newest postedAt desc
  filtered.sort((a, b) => {
    if (b.relevanceScore !== a.relevanceScore) return b.relevanceScore - a.relevanceScore;
    const dateA = a.postedAt ? Date.parse(a.postedAt) || 0 : 0;
    const dateB = b.postedAt ? Date.parse(b.postedAt) || 0 : 0;
    return dateB - dateA;
  });

  return {
    jobs: filtered,
    fewMatches: filtered.length < 3,
    nearbyRoles:
      options.roleRule?.nearby_roles && options.roleRule.nearby_roles.length > 0
        ? options.roleRule.nearby_roles
        : ['SOC Analyst', 'Cloud Security Engineer', 'Software Developer (SDE)'],
  };
}

export function rankAndFilterJobs(
  jobs: RawJobItem[],
  options: {
    targetRole?: string;
    roleRule?: RoleKeywordFilter;
    studentSkills?: string[];
    hideSenior?: boolean;
    locationFilter?: 'all' | 'india' | 'remote';
  }
): RankedJobItem[] {
  return filterAndRankByTargetRole(jobs, options).jobs;
}
