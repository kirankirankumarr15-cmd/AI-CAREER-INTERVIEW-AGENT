-- Job Listings Persistence, Target Role Keywords, and Application Preparation Kits

CREATE TABLE IF NOT EXISTS public.job_listings (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  source TEXT NOT NULL,
  source_job_id TEXT NOT NULL,
  title TEXT NOT NULL,
  company TEXT NOT NULL,
  location TEXT NOT NULL DEFAULT 'Remote',
  remote BOOLEAN NOT NULL DEFAULT false,
  work_mode TEXT NOT NULL DEFAULT 'onsite',
  description TEXT NOT NULL DEFAULT '',
  apply_url TEXT NOT NULL,
  company_logo TEXT DEFAULT '',
  required_skills JSONB NOT NULL DEFAULT '[]'::jsonb,
  salary TEXT DEFAULT '',
  posted_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  fetched_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  expires_at TIMESTAMPTZ NOT NULL DEFAULT (now() + interval '7 days'),
  UNIQUE (source, source_job_id)
);

CREATE INDEX IF NOT EXISTS idx_job_listings_posted ON public.job_listings (posted_at DESC);
CREATE INDEX IF NOT EXISTS idx_job_listings_expires ON public.job_listings (expires_at);

ALTER TABLE public.job_listings ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "job_listings_authenticated_read" ON public.job_listings;
CREATE POLICY "job_listings_authenticated_read"
  ON public.job_listings FOR SELECT TO authenticated
  USING (true);

CREATE TABLE IF NOT EXISTS public.role_keywords (
  role_name TEXT PRIMARY KEY,
  title_keywords TEXT[] NOT NULL DEFAULT '{}',
  synonym_keywords TEXT[] NOT NULL DEFAULT '{}',
  exclude_keywords TEXT[] NOT NULL DEFAULT '{}',
  nearby_roles TEXT[] NOT NULL DEFAULT '{}',
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE public.role_keywords ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "role_keywords_authenticated_read" ON public.role_keywords;
CREATE POLICY "role_keywords_authenticated_read"
  ON public.role_keywords FOR SELECT TO authenticated
  USING (true);

INSERT INTO public.role_keywords (role_name, title_keywords, synonym_keywords, exclude_keywords, nearby_roles)
VALUES
  (
    'Cybersecurity Analyst',
    ARRAY['cybersecurity', 'cyber security', 'security analyst', 'soc analyst', 'information security', 'infosec', 'penetration tester', 'pentester', 'vulnerability analyst', 'threat analyst', 'grc analyst', 'application security', 'appsec', 'devsecops', 'cloud security', 'network security', 'incident response'],
    ARRAY['siem', 'soc', 'owasp', 'nessus', 'burp suite', 'nmap', 'splunk', 'wireshark', 'iso 27001', 'nist', 'iam', 'zero trust', 'firewall', 'malware', 'penetration testing', 'threat hunting'],
    ARRAY['inside sales', 'copywriter', 'supply chain', 'account executive', 'recruiter', 'payroll', 'bookkeeper', 'graphic designer', 'cam-ingenieur', 'mechanical', 'sales representative'],
    ARRAY['SOC Analyst', 'Information Security Analyst', 'Cloud Security Engineer', 'Network Security Engineer']
  ),
  (
    'Software Developer (SDE)',
    ARRAY['software developer', 'software engineer', 'sde', 'full stack', 'full-stack', 'backend developer', 'frontend developer', 'web developer', 'application developer', 'associate engineer', 'graduate engineer'],
    ARRAY['typescript', 'javascript', 'react', 'node.js', 'python', 'java', 'c++', 'sql', 'rest api', 'git', 'data structures', 'microservices'],
    ARRAY['inside sales', 'copywriter', 'supply chain', 'account executive', 'recruiter', 'payroll', 'customer support specialist', 'cam-ingenieur'],
    ARRAY['Full Stack Developer', 'Backend Developer', 'Frontend Developer', 'Cloud / DevOps Engineer']
  ),
  (
    'Frontend Developer',
    ARRAY['frontend', 'front-end', 'front end', 'react developer', 'next.js developer', 'ui engineer', 'web developer', 'javascript developer'],
    ARRAY['react', 'next.js', 'typescript', 'javascript', 'tailwind', 'css', 'html', 'redux', 'accessibility', 'web performance'],
    ARRAY['inside sales', 'copywriter', 'supply chain', 'account executive', 'recruiter', 'payroll'],
    ARRAY['Full Stack Developer', 'Software Developer (SDE)', 'UI/UX Designer']
  ),
  (
    'Backend Developer',
    ARRAY['backend', 'back-end', 'back end', 'api developer', 'server engineer', 'node.js developer', 'java developer', 'python developer', 'go developer'],
    ARRAY['node.js', 'python', 'java', 'spring boot', 'go', 'postgresql', 'mysql', 'redis', 'docker', 'rest api', 'graphql', 'microservices'],
    ARRAY['inside sales', 'copywriter', 'supply chain', 'account executive', 'recruiter'],
    ARRAY['Full Stack Developer', 'Software Developer (SDE)', 'Cloud / DevOps Engineer']
  ),
  (
    'Full Stack Developer',
    ARRAY['full stack', 'full-stack', 'fullstack', 'software engineer', 'software developer', 'mern', 'next.js'],
    ARRAY['react', 'next.js', 'node.js', 'typescript', 'postgresql', 'mongodb', 'sql', 'rest api', 'docker'],
    ARRAY['inside sales', 'copywriter', 'supply chain', 'account executive', 'recruiter'],
    ARRAY['Frontend Developer', 'Backend Developer', 'Software Developer (SDE)']
  ),
  (
    'Data Analyst',
    ARRAY['data analyst', 'business intelligence', 'bi analyst', 'analytics engineer', 'reporting analyst', 'product analyst'],
    ARRAY['sql', 'python', 'power bi', 'tableau', 'excel', 'pandas', 'looker', 'data visualization', 'statistics', 'etl'],
    ARRAY['inside sales', 'copywriter', 'supply chain', 'account executive', 'recruiter'],
    ARRAY['Data Scientist', 'Business Analyst', 'Analytics Engineer']
  ),
  (
    'Data Scientist',
    ARRAY['data scientist', 'applied scientist', 'machine learning', 'ml engineer', 'ai engineer', 'quantitative analyst'],
    ARRAY['python', 'pandas', 'scikit-learn', 'pytorch', 'tensorflow', 'sql', 'nlp', 'llm', 'statistics', 'deep learning'],
    ARRAY['inside sales', 'copywriter', 'supply chain', 'account executive', 'recruiter'],
    ARRAY['Machine Learning Engineer', 'Data Analyst', 'AI Engineer']
  ),
  (
    'Cloud / DevOps Engineer',
    ARRAY['devops', 'cloud engineer', 'site reliability', 'sre', 'platform engineer', 'infrastructure engineer', 'cloudops'],
    ARRAY['aws', 'azure', 'gcp', 'kubernetes', 'docker', 'terraform', 'ci/cd', 'linux', 'github actions', 'prometheus'],
    ARRAY['inside sales', 'copywriter', 'supply chain', 'account executive', 'recruiter'],
    ARRAY['Backend Developer', 'Cybersecurity Analyst', 'Site Reliability Engineer']
  ),
  (
    'QA / Test Engineer',
    ARRAY['qa engineer', 'quality assurance', 'sdet', 'test engineer', 'automation tester', 'quality engineer'],
    ARRAY['selenium', 'playwright', 'cypress', 'api testing', 'postman', 'pytest', 'jest', 'ci/cd', 'regression testing'],
    ARRAY['inside sales', 'copywriter', 'supply chain', 'account executive', 'recruiter'],
    ARRAY['Software Developer (SDE)', 'Frontend Developer', 'DevOps Engineer']
  )
ON CONFLICT (role_name) DO UPDATE SET
  title_keywords = EXCLUDED.title_keywords,
  synonym_keywords = EXCLUDED.synonym_keywords,
  exclude_keywords = EXCLUDED.exclude_keywords,
  nearby_roles = EXCLUDED.nearby_roles,
  updated_at = now();

CREATE TABLE IF NOT EXISTS public.application_prep_kits (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  job_id UUID NOT NULL REFERENCES public.job_listings(id) ON DELETE CASCADE,
  kit_json JSONB NOT NULL DEFAULT '{}'::jsonb,
  checklist_json JSONB NOT NULL DEFAULT '{"resume_updated":false,"cover_letter_ready":false,"portfolio_link":false,"applied":false}'::jsonb,
  tracker_status TEXT NOT NULL DEFAULT 'Saved' CHECK (tracker_status IN ('Saved', 'Applied', 'Interview', 'Offer', 'Rejected')),
  cover_letter TEXT DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (user_id, job_id)
);

ALTER TABLE public.application_prep_kits ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "application_prep_kits_owner_all" ON public.application_prep_kits;
CREATE POLICY "application_prep_kits_owner_all"
  ON public.application_prep_kits FOR ALL TO authenticated
  USING (user_id = (select auth.uid()))
  WITH CHECK (user_id = (select auth.uid()));
