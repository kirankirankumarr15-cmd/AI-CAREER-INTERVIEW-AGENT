export interface RawJobItem {
  id: string;
  company: string;
  title: string;
  location: string;
  source: string;
  applyUrl?: string;
  description?: string;
  requiredSkills?: string[];
}

export interface RankedJobItem extends RawJobItem {
  matchPct: number;
  matchReason: string;
  isSenior: boolean;
  isNonTech: boolean;
  languageWarning?: string;
  locationWarning?: string;
}

const SENIOR_REGEX = /\b(senior|sr\.?|lead|principal|staff|manager|director|vp|head of|architect)\b/i;
const NON_TECH_REGEX = /\b(account executive|sales|people operations|recruiter|hr\b|marketing|customer success|legal|finance)\b/i;
const NON_ENGLISH_REGEX = /\b(german-speaking|german|french|dutch|spanish|japanese|mandarin)\b/i;

export function rankAndFilterJobs(
  jobs: RawJobItem[],
  options: {
    targetRole?: string;
    studentSkills?: string[];
    hideSenior?: boolean;
    locationFilter?: 'all' | 'india' | 'remote';
  }
): RankedJobItem[] {
  const targetTokens = (options.targetRole || 'Software Developer')
    .toLowerCase()
    .split(/[\s,/()]+/)
    .filter((w) => w.length >= 2);
  const skills = (options.studentSkills || []).map((s) => s.toLowerCase());

  const ranked: RankedJobItem[] = jobs.map((job) => {
    const titleLower = (job.title || '').toLowerCase();
    const descLower = (job.description || '').toLowerCase();
    const locLower = (job.location || '').toLowerCase();

    const isSenior = SENIOR_REGEX.test(titleLower);
    const isNonTech = NON_TECH_REGEX.test(titleLower);
    const hasLangReq = NON_ENGLISH_REGEX.test(`${titleLower} ${descLower}`);

    let score = 45;
    const matchedReasons: string[] = [];

    for (const tok of targetTokens) {
      if (titleLower.includes(tok)) {
        score += 15;
      }
    }

    const jobSkills = job.requiredSkills || [];
    for (const sk of skills) {
      if (
        jobSkills.some((js) => js.toLowerCase().includes(sk)) ||
        descLower.includes(sk) ||
        titleLower.includes(sk)
      ) {
        score += 8;
        if (matchedReasons.length < 3) matchedReasons.push(sk);
      }
    }

    if (locLower.includes('india') || locLower.includes('bangalore') || locLower.includes('hyderabad') || locLower.includes('pune') || locLower.includes('remote')) {
      score += 10;
    }

    if (isSenior) score -= 30;
    if (isNonTech) score -= 35;
    if (hasLangReq) score -= 30;

    const matchPct = Math.max(10, Math.min(98, score));
    const matchReason =
      matchedReasons.length > 0
        ? `Matches ${matchedReasons.join(', ')}`
        : isNonTech
        ? 'Low role alignment (non-engineering)'
        : 'Matches fresher engineering profile';

    return {
      ...job,
      matchPct,
      matchReason,
      isSenior,
      isNonTech,
      languageWarning: hasLangReq ? 'Requires non-English language' : undefined,
      locationWarning:
        locLower.includes('germany') || locLower.includes('netherlands') || locLower.includes('uk')
          ? 'Region/visa restriction may apply'
          : undefined,
    };
  });

  return ranked
    .filter((j) => {
      if (options.hideSenior !== false && j.isSenior) return false;
      if (j.isNonTech && j.matchPct < 40) return false;
      if (options.locationFilter === 'india') {
        return j.location.toLowerCase().includes('india') || j.location.toLowerCase().includes('bangalore') || j.location.toLowerCase().includes('hyderabad') || j.location.toLowerCase().includes('pune');
      }
      if (options.locationFilter === 'remote') {
        return j.location.toLowerCase().includes('remote');
      }
      return true;
    })
    .sort((a, b) => b.matchPct - a.matchPct);
}
