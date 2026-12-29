export interface DomainWeekSpec {
  num: number;
  obj: string;
  mil: string;
  cat: 'dsa' | 'aptitude' | 'technical' | 'communication' | 'resume' | 'interview' | 'gd';
  coreUrl: string;
  drillUrl: string;
  topic: string;
  subtopic: string;
  coreDesc: string;
  drillDesc: string;
}

export function canonicalizeRoleId(role?: string | null): string {
  const raw = (role || '').trim().toLowerCase();
  if (!raw) return 'full-stack-developer';
  if (raw.includes('cyber') || raw.includes('security')) return 'cybersecurity-analyst';
  if (raw.includes('data scientist')) return 'data-scientist';
  if (raw.includes('data analyst')) return 'data-analyst';
  if (raw.includes('ai/ml') || raw.includes('machine learning') || raw.includes('ml engineer')) return 'ai-ml-engineer';
  if (raw.includes('cloud') || raw.includes('devops')) return 'cloud-devops';
  if (raw.includes('frontend')) return 'frontend-developer';
  if (raw.includes('backend')) return 'backend-developer';
  if (raw.includes('software developer') || raw.includes('software engineer') || raw === 'sde') return 'software-developer';
  if (raw.includes('full stack') || raw.includes('fullstack')) return 'full-stack-developer';
  if (raw.includes('ui/ux') || raw.includes('designer')) return 'ui-ux-designer';
  if (raw.includes('mobile')) return 'mobile-app-developer';
  if (raw.includes('qa') || raw.includes('test')) return 'qa-test-engineer';
  if (raw.includes('database admin') || raw.includes('dba')) return 'database-administrator';
  return raw.replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'software-developer';
}

const CYBERSECURITY_WEEKS: DomainWeekSpec[] = [
  { num: 1, obj: 'Cybersecurity Fundamentals & Baseline Assessment', mil: 'Security Baseline', cat: 'aptitude', coreUrl: '/practice/aptitude', drillUrl: '/practice/cn', topic: 'Cybersecurity Fundamentals', subtopic: 'CIA Triad & Threat Landscape', coreDesc: 'Complete baseline security aptitude diagnostic and review CIA triad, threat actors, and attack surfaces.', drillDesc: 'Solve 10 security & networking baseline questions.' },
  { num: 2, obj: 'Computer Networks, TCP/IP & Network Security', mil: 'Network Defense', cat: 'technical', coreUrl: '/practice/cn', drillUrl: '/practice/cn', topic: 'Computer Networks', subtopic: 'TCP/IP, Firewalls & Packet Inspection', coreDesc: 'Master OSI/TCP-IP layers, DNS/HTTP/TLS handshakes, subnetting, firewalls, and IDS/IPS rules.', drillDesc: 'Timed 30-min Network Security drill.' },
  { num: 3, obj: 'Linux Fundamentals & System Hardening', mil: 'Linux Hardening', cat: 'technical', coreUrl: '/practice/os', drillUrl: '/practice/os', topic: 'Operating Systems', subtopic: 'Linux Permissions, Processes & Hardening', coreDesc: 'Practice Linux file permissions, systemd services, SSH hardening, and process/port auditing.', drillDesc: 'Timed 30-min Linux & OS security drill.' },
  { num: 4, obj: 'Security Principles, Threats & Risk Management', mil: 'Risk & Governance', cat: 'technical', coreUrl: '/practice/os', drillUrl: '/practice/communication', topic: 'Security Principles', subtopic: 'Threat Modeling & Risk Assessment', coreDesc: 'Study STRIDE threat modeling, CVSS scoring, least privilege, and risk mitigation frameworks.', drillDesc: '60-sec drill: explain a security risk scenario clearly.' },
  { num: 5, obj: 'Cryptography, Authentication & Access Control', mil: 'Crypto & IAM', cat: 'technical', coreUrl: '/practice/cn', drillUrl: '/practice/cn', topic: 'Cryptography & Auth', subtopic: 'AES, RSA, Hashing, OAuth2 & RBAC', coreDesc: 'Understand symmetric/asymmetric encryption, PKI certificates, password hashing, JWT, and RBAC.', drillDesc: 'Timed 30-min Cryptography & Auth quiz.' },
  { num: 6, obj: 'Vulnerability Assessment & Remediation', mil: 'Vulnerability Management', cat: 'technical', coreUrl: '/practice/cn', drillUrl: '/practice/os', topic: 'Vulnerability Assessment', subtopic: 'CVE Triage & Patch Prioritization', coreDesc: 'Learn safe vulnerability scanning concepts, CVE/CWE classification, and remediation prioritization.', drillDesc: 'Review 5 common misconfigurations and fixes.' },
  { num: 7, obj: 'Web Application Security & OWASP Top 10', mil: 'AppSec & OWASP', cat: 'technical', coreUrl: '/practice/web', drillUrl: '/interview/gd', topic: 'OWASP Top 10', subtopic: 'XSS, SQLi, CSRF & Broken Access Control', coreDesc: 'Analyze OWASP Top 10 vulnerabilities (SQLi, XSS, CSRF, SSRF, IDOR) and secure coding defenses.', drillDesc: 'Participate in AI Group Discussion on security trade-offs.' },
  { num: 8, obj: 'Security Monitoring, Logs & SIEM Fundamentals', mil: 'SIEM & Log Analysis', cat: 'technical', coreUrl: '/practice/os', drillUrl: '/practice/dbms', topic: 'SIEM & Log Analysis', subtopic: 'Event Correlation & Anomaly Detection', coreDesc: 'Analyze auth logs, web access logs, SIEM correlation rules, and false-positive triage.', drillDesc: 'Write SQL/log queries to detect suspicious login spikes.' },
  { num: 9, obj: 'Incident Response & Digital Forensics Fundamentals', mil: 'Incident Response', cat: 'technical', coreUrl: '/practice/os', drillUrl: '/practice/communication', topic: 'Incident Response', subtopic: 'PICERL Lifecycle & Containment', coreDesc: 'Master the NIST PICERL incident response lifecycle, evidence preservation, and containment playbooks.', drillDesc: 'Walk through an incident triage scenario verbally.' },
  { num: 10, obj: 'Cloud Security & Identity Management', mil: 'Cloud & IAM Security', cat: 'technical', coreUrl: '/practice/cn', drillUrl: '/practice/oop', topic: 'Cloud Security', subtopic: 'Zero Trust, IAM Policies & VPC Security', coreDesc: 'Study Zero Trust architecture, cloud IAM least-privilege policies, KMS, and security groups.', drillDesc: 'Design a secure multi-tier cloud VPC architecture.' },
  { num: 11, obj: 'Defensive Security Project & Practical Assessment', mil: 'SOC Readiness Mock', cat: 'aptitude', coreUrl: '/practice/packs/tcs-nqt', drillUrl: '/resume/ats', topic: 'Security Assessment', subtopic: 'Timed Security & Aptitude Mock', coreDesc: 'Complete timed placement mock & document your authorized defensive security lab project.', drillDesc: 'Run ATS audit on your Cybersecurity Analyst resume.' },
  { num: 12, obj: 'Cybersecurity Mock Interview & Placement Prep', mil: 'SOC Interview Ready', cat: 'interview', coreUrl: '/interview/room', drillUrl: '/resume', topic: 'Cybersecurity Mock Interview', subtopic: 'SOC Analyst Technical & HR Round', coreDesc: 'Complete a full AI Mock Interview tailored for Cybersecurity Analyst (networking, OWASP, SIEM, IR).', drillDesc: 'Finalize security portfolio bullets in Resume Studio.' },
];

const DATA_ANALYST_WEEKS: DomainWeekSpec[] = [
  { num: 1, obj: 'Data Analytics Foundations & Quantitative Diagnostic', mil: 'Analytics Baseline', cat: 'aptitude', coreUrl: '/practice/aptitude', drillUrl: '/practice/dbms', topic: 'Quantitative & Data', subtopic: 'Ratios, Percentages & Data Interpretation', coreDesc: 'Complete quantitative & data interpretation diagnostic and review descriptive statistics.', drillDesc: 'Solve 10 Data Interpretation & percentage problems.' },
  { num: 2, obj: 'SQL Mastery: Joins, Aggregations & Subqueries', mil: 'SQL Core Fluency', cat: 'technical', coreUrl: '/practice/dbms', drillUrl: '/practice/dbms', topic: 'DBMS & SQL', subtopic: 'INNER/LEFT JOIN, GROUP BY & HAVING', coreDesc: 'Master multi-table SQL joins, aggregations, CASE statements, and filtering.', drillDesc: 'Timed 30-min SQL query drill.' },
  { num: 3, obj: 'Advanced SQL: Window Functions & CTEs', mil: 'Analytical SQL', cat: 'technical', coreUrl: '/practice/dbms', drillUrl: '/practice/dbms', topic: 'SQL Window Functions', subtopic: 'RANK, ROW_NUMBER, LAG & CTEs', coreDesc: 'Solve cohort, retention, and running-total problems using CTEs and window functions.', drillDesc: 'Timed 30-min Window Function SQL drill.' },
  { num: 4, obj: 'Excel, Spreadsheets & KPI Modeling', mil: 'Spreadsheet Analytics', cat: 'aptitude', coreUrl: '/practice/aptitude', drillUrl: '/practice/communication', topic: 'KPI & Business Metrics', subtopic: 'Pivot Tables, Lookups & Funnel Metrics', coreDesc: 'Practice XLOOKUP, pivot aggregations, churn/CAC/LTV KPI definitions, and sanity checks.', drillDesc: '60-sec drill: present a KPI insight concisely.' },
  { num: 5, obj: 'Python for Data Analysis (Pandas & NumPy)', mil: 'Python Data Wrangling', cat: 'dsa', coreUrl: '/practice/dsa', drillUrl: '/practice/dsa', topic: 'Arrays', subtopic: 'Data Cleaning, Grouping & Transformations', coreDesc: 'Practice Python data structures, missing-value handling, and vectorized aggregations.', drillDesc: 'Solve 2 array/hashing transformation problems.' },
  { num: 6, obj: 'Probability, Distributions & Hypothesis Testing', mil: 'Statistical Reasoning', cat: 'aptitude', coreUrl: '/practice/aptitude', drillUrl: '/practice/aptitude', topic: 'Statistics & Probability', subtopic: 'Mean/Median, Variance, p-Value & A/B Tests', coreDesc: 'Study normal distribution, confidence intervals, t-tests, and A/B test pitfalls.', drillDesc: 'Timed 30-min probability & stats quiz.' },
  { num: 7, obj: 'Stakeholder Communication & Group Discussion', mil: 'Insight Storytelling', cat: 'gd', coreUrl: '/interview/gd', drillUrl: '/practice/communication', topic: 'Group Discussion', subtopic: 'Data-Driven Argumentation', coreDesc: 'Defend business recommendations using evidence and metrics in the AI Group Discussion.', drillDesc: '60-sec executive summary speaking drill.' },
  { num: 8, obj: 'Data Visualization & Dashboard Design', mil: 'BI & Dashboards', cat: 'technical', coreUrl: '/practice/web', drillUrl: '/practice/dbms', topic: 'Dashboards & BI', subtopic: 'Chart Selection & Executive Storytelling', coreDesc: 'Learn chart selection, Power BI/Tableau dashboard layout, and metric drill-downs.', drillDesc: 'Write SQL queries powering a sales dashboard.' },
  { num: 9, obj: 'Data Warehousing, ETL & Schema Design', mil: 'Data Modeling', cat: 'technical', coreUrl: '/practice/dbms', drillUrl: '/practice/oop', topic: 'Data Modeling', subtopic: 'Star Schema, Normalization & ETL', coreDesc: 'Compare OLTP vs OLAP, star/snowflake schemas, and data quality validation.', drillDesc: 'Design an analytics event schema.' },
  { num: 10, obj: 'Case Studies: Product & Business Analytics', mil: 'Product Case Solving', cat: 'communication', coreUrl: '/practice/communication', drillUrl: '/practice/aptitude', topic: 'Business Case Studies', subtopic: 'Root-Cause Analysis & Metric Drops', coreDesc: 'Practice diagnosing sudden DAU/conversion drops with structured metric trees.', drillDesc: 'Solve 2 data interpretation caselets.' },
  { num: 11, obj: 'Data Analyst Full Placement Assessment', mil: 'Placement Mock', cat: 'aptitude', coreUrl: '/practice/packs/tcs-nqt', drillUrl: '/resume/ats', topic: 'Placement Mock', subtopic: 'Aptitude, SQL & Case Mock', coreDesc: 'Complete full timed placement screening mock.', drillDesc: 'Run ATS audit on your Data Analyst resume.' },
  { num: 12, obj: 'Data Analyst Mock Interview & Portfolio Polish', mil: 'Interview Ready', cat: 'interview', coreUrl: '/interview/room', drillUrl: '/resume', topic: 'Data Analyst Mock Interview', subtopic: 'SQL, Statistics & Case Round', coreDesc: 'Complete a full AI Mock Interview for Data Analyst.', drillDesc: 'Polish quantified project impact in Resume Studio.' },
];

const AI_ML_WEEKS: DomainWeekSpec[] = [
  { num: 1, obj: 'Python, Linear Algebra & ML Baseline Assessment', mil: 'ML Foundations', cat: 'aptitude', coreUrl: '/practice/aptitude', drillUrl: '/practice/dsa', topic: 'Math & Python', subtopic: 'Vectors, Matrices & Probability', coreDesc: 'Complete quantitative & probability baseline diagnostic for AI/ML roles.', drillDesc: 'Solve 2 Python array/matrix problems.' },
  { num: 2, obj: 'Data Structures & Algorithmic Complexity in Python', mil: 'Coding Fluency', cat: 'dsa', coreUrl: '/practice/dsa', drillUrl: '/practice/dsa', topic: 'Arrays', subtopic: 'Hashing, Sorting & Complexity', coreDesc: 'Master Python algorithmic problem solving and time/space optimization.', drillDesc: 'Timed 30-min coding drill.' },
  { num: 3, obj: 'Supervised Learning: Regression & Classification', mil: 'Classical ML', cat: 'technical', coreUrl: '/practice/oop', drillUrl: '/practice/aptitude', topic: 'Supervised Learning', subtopic: 'Linear/Logistic Regression, Trees & SVM', coreDesc: 'Understand bias-variance tradeoff, regularization (L1/L2), decision trees, and ensembles.', drillDesc: 'Solve probability & gradient intuition questions.' },
  { num: 4, obj: 'Feature Engineering, Metrics & Cross-Validation', mil: 'Model Evaluation', cat: 'technical', coreUrl: '/practice/dbms', drillUrl: '/practice/aptitude', topic: 'Model Evaluation', subtopic: 'ROC-AUC, Precision-Recall, F1 & Leakage', coreDesc: 'Master imbalanced dataset metrics, k-fold CV, and preventing data leakage.', drillDesc: 'Practice SQL feature extraction queries.' },
  { num: 5, obj: 'Unsupervised Learning & Dimensionality Reduction', mil: 'Clustering & PCA', cat: 'technical', coreUrl: '/practice/dsa', drillUrl: '/practice/dsa', topic: 'Trees', subtopic: 'K-Means, DBSCAN & PCA', coreDesc: 'Study clustering algorithms, cosine similarity, and PCA eigenvalue decomposition.', drillDesc: 'Solve 2 tree/graph similarity problems.' },
  { num: 6, obj: 'Neural Networks & Deep Learning Fundamentals', mil: 'Deep Learning', cat: 'technical', coreUrl: '/practice/dsa', drillUrl: '/practice/dsa', topic: 'Dynamic Programming', subtopic: 'Backprop, Activations, CNNs & Optimizers', coreDesc: 'Understand backpropagation, Adam/SGD, BatchNorm, dropout, and CNN architectures.', drillDesc: 'Solve 2 DP / computational graph problems.' },
  { num: 7, obj: 'NLP, Transformers & LLM Engineering', mil: 'GenAI & RAG', cat: 'gd', coreUrl: '/interview/gd', drillUrl: '/practice/communication', topic: 'Transformers & LLMs', subtopic: 'Attention, Embeddings & RAG Evaluation', coreDesc: 'Discuss AI ethics, hallucination mitigation, and RAG architectures in Group Discussion.', drillDesc: '60-sec drill: explain Transformer self-attention.' },
  { num: 8, obj: 'ML System Design & Inference Optimization', mil: 'MLOps & Serving', cat: 'technical', coreUrl: '/practice/oop', drillUrl: '/practice/oop', topic: 'OOP & System Design', subtopic: 'Feature Stores, Latency & Drift Monitoring', coreDesc: 'Design end-to-end recommendation/ranking pipelines with caching and monitoring.', drillDesc: 'Complete 2 ML system design scenarios.' },
  { num: 9, obj: 'SQL & Big Data Pipelines for ML', mil: 'Data Engineering', cat: 'technical', coreUrl: '/practice/dbms', drillUrl: '/practice/dbms', topic: 'DBMS & SQL', subtopic: 'Window Functions & Feature Pipelines', coreDesc: 'Build clean training datasets using SQL joins, windowing, and deduplication.', drillDesc: 'Timed 30-min SQL feature query drill.' },
  { num: 10, obj: 'End-to-End ML Project & Experimentation', mil: 'Applied ML Project', cat: 'technical', coreUrl: '/learn', drillUrl: '/resume', topic: 'ML Project', subtopic: 'Baseline -> Ablation -> Deployment', coreDesc: 'Document problem framing, baseline model, error analysis, and API deployment.', drillDesc: 'Update ML project metrics in Resume Studio.' },
  { num: 11, obj: 'AI/ML Coding & Aptitude Mock Assessment', mil: 'Screening Mock', cat: 'aptitude', coreUrl: '/practice/packs/tcs-nqt', drillUrl: '/resume/ats', topic: 'Placement Mock', subtopic: 'Timed Coding & Aptitude', coreDesc: 'Complete full timed placement screening test.', drillDesc: 'Run ATS check against AI/ML Engineer JD.' },
  { num: 12, obj: 'AI/ML Engineer Mock Interview & Final Polish', mil: 'ML Interview Ready', cat: 'interview', coreUrl: '/interview/room', drillUrl: '/resume', topic: 'AI/ML Mock Interview', subtopic: 'ML Theory, Coding & Project Deep-Dive', coreDesc: 'Complete a full AI Mock Interview for AI/ML Engineer.', drillDesc: 'Final resume & portfolio review.' },
];

const CLOUD_DEVOPS_WEEKS: DomainWeekSpec[] = [
  { num: 1, obj: 'Cloud & Linux Foundations Baseline', mil: 'Infra Baseline', cat: 'aptitude', coreUrl: '/practice/aptitude', drillUrl: '/practice/os', topic: 'Cloud & Linux', subtopic: 'Shell, Processes & Permissions', coreDesc: 'Complete baseline assessment and review Linux CLI, systemd, and file permissions.', drillDesc: 'Timed 30-min OS/Linux drill.' },
  { num: 2, obj: 'Networking, DNS, Load Balancing & VPCs', mil: 'Cloud Networking', cat: 'technical', coreUrl: '/practice/cn', drillUrl: '/practice/cn', topic: 'Computer Networks', subtopic: 'CIDR, Subnets, NAT, DNS & TLS', coreDesc: 'Master CIDR subnetting, route tables, DNS records, reverse proxies, and TLS termination.', drillDesc: 'Timed 30-min Networking drill.' },
  { num: 3, obj: 'Git Workflows, Scripting & Automation', mil: 'Automation Core', cat: 'dsa', coreUrl: '/practice/dsa', drillUrl: '/practice/dsa', topic: 'Strings', subtopic: 'Log Parsing, Bash/Python Automation', coreDesc: 'Practice scripting, log parsing, and algorithmic problem solving for DevOps coding rounds.', drillDesc: 'Solve 2 string/array scripting problems.' },
  { num: 4, obj: 'Operating Systems, Containers & Namespaces', mil: 'Container Internals', cat: 'technical', coreUrl: '/practice/os', drillUrl: '/practice/os', topic: 'Operating Systems', subtopic: 'cgroups, Namespaces, Dockerfiles & Multi-stage Builds', coreDesc: 'Understand Linux cgroups/namespaces, Docker image layers, and non-root container hardening.', drillDesc: 'Timed 30-min OS & container concepts drill.' },
  { num: 5, obj: 'Kubernetes Orchestration & Service Networking', mil: 'K8s Operations', cat: 'technical', coreUrl: '/practice/oop', drillUrl: '/practice/cn', topic: 'Kubernetes', subtopic: 'Pods, Deployments, Services & Ingress', coreDesc: 'Master K8s scheduling, readiness probes, HPA autoscaling, ConfigMaps, and Ingress.', drillDesc: 'Review K8s networking & DNS resolution.' },
  { num: 6, obj: 'CI/CD Pipelines, Testing & Artifact Security', mil: 'CI/CD Engineering', cat: 'technical', coreUrl: '/practice/oop', drillUrl: '/practice/communication', topic: 'CI/CD Pipelines', subtopic: 'GitHub Actions, Blue-Green & Canary Deploys', coreDesc: 'Design zero-downtime deployment pipelines with automated tests, SAST, and rollbacks.', drillDesc: '60-sec drill: explain blue-green vs canary.' },
  { num: 7, obj: 'Infrastructure as Code & Architecture Trade-offs', mil: 'IaC & Collaboration', cat: 'gd', coreUrl: '/interview/gd', drillUrl: '/practice/communication', topic: 'Group Discussion', subtopic: 'Cloud Cost vs Reliability Trade-offs', coreDesc: 'Practice architecture trade-off discussions in the AI Group Discussion simulator.', drillDesc: '60-sec speaking drill on incident postmortems.' },
  { num: 8, obj: 'Observability: Metrics, Logs & Distributed Tracing', mil: 'SRE & Monitoring', cat: 'technical', coreUrl: '/practice/os', drillUrl: '/practice/dbms', topic: 'Observability & SLIs', subtopic: 'Prometheus, Grafana, SLOs & Error Budgets', coreDesc: 'Define SLIs/SLOs, golden signals, alerting rules, and root-cause log correlation.', drillDesc: 'Query incident metrics & logs.' },
  { num: 9, obj: 'Cloud IAM, Secrets Management & High Availability', mil: 'Cloud Security & HA', cat: 'technical', coreUrl: '/practice/oop', drillUrl: '/practice/cn', topic: 'OOP & System Design', subtopic: 'Multi-AZ, Failover, IAM Least Privilege', coreDesc: 'Design highly available multi-region architectures with KMS and IAM least privilege.', drillDesc: 'Complete 2 scalability & failover exercises.' },
  { num: 10, obj: 'Managed Databases, Caching & Backup Recovery', mil: 'Stateful Infra', cat: 'technical', coreUrl: '/practice/dbms', drillUrl: '/practice/dbms', topic: 'DBMS & SQL', subtopic: 'Read Replicas, Redis, Backups & RPO/RTO', coreDesc: 'Master RDS replication, Redis caching, connection pooling, and disaster recovery.', drillDesc: 'Timed 30-min database reliability drill.' },
  { num: 11, obj: 'Cloud/DevOps Placement Mock Assessment', mil: 'Screening Mock', cat: 'aptitude', coreUrl: '/practice/packs/tcs-nqt', drillUrl: '/resume/ats', topic: 'Placement Mock', subtopic: 'Timed Placement Screening', coreDesc: 'Complete full timed placement screening mock.', drillDesc: 'Run ATS audit on your Cloud/DevOps resume.' },
  { num: 12, obj: 'Cloud/DevOps Mock Interview & Final Polish', mil: 'DevOps Ready', cat: 'interview', coreUrl: '/interview/room', drillUrl: '/resume', topic: 'Cloud/DevOps Mock Interview', subtopic: 'Linux, Docker, K8s & Troubleshooting', coreDesc: 'Complete a full AI Mock Interview for Cloud/DevOps.', drillDesc: 'Finalize infra project metrics in Resume Studio.' },
];

const FRONTEND_WEEKS: DomainWeekSpec[] = [
  { num: 1, obj: 'HTML5 Semantics, Accessibility & Baseline Audit', mil: 'Web Foundations', cat: 'aptitude', coreUrl: '/practice/web', drillUrl: '/practice/aptitude', topic: 'HTML & Accessibility', subtopic: 'ARIA, Semantic Landmarks & Keyboard Nav', coreDesc: 'Complete baseline assessment and audit semantic HTML, WCAG contrast, and keyboard navigation.', drillDesc: 'Solve 10 logical & aptitude warm-up questions.' },
  { num: 2, obj: 'Modern CSS, Flexbox, Grid & Responsive Design', mil: 'Layout Mastery', cat: 'technical', coreUrl: '/practice/web', drillUrl: '/practice/web', topic: 'CSS & Layout', subtopic: 'Flexbox, CSS Grid, Tailwind & CLS', coreDesc: 'Master responsive Grid/Flexbox layouts, container queries, and preventing layout shifts.', drillDesc: 'Timed 30-min CSS & DOM drill.' },
  { num: 3, obj: 'JavaScript Core: Closures, Event Loop & Async', mil: 'JS Internals', cat: 'technical', coreUrl: '/practice/web', drillUrl: '/practice/dsa', topic: 'JavaScript Internals', subtopic: 'Closures, Promises, Microtasks & `this`', coreDesc: 'Master JS execution context, microtask vs macrotask queue, debouncing, and prototypes.', drillDesc: 'Solve 2 JS array/string problems.' },
  { num: 4, obj: 'TypeScript & Type-Safe Component Design', mil: 'TypeScript Fluency', cat: 'technical', coreUrl: '/practice/web', drillUrl: '/practice/oop', topic: 'TypeScript', subtopic: 'Generics, Discriminated Unions & Utility Types', coreDesc: 'Practice strict TypeScript modeling for API responses, forms, and reusable components.', drillDesc: 'Complete 2 OOP/type-modeling exercises.' },
  { num: 5, obj: 'React Core: Hooks, Rendering & State Management', mil: 'React Proficiency', cat: 'technical', coreUrl: '/practice/web', drillUrl: '/practice/web', topic: 'React & Hooks', subtopic: 'useEffect, Memoization, Context & Zustand', coreDesc: 'Understand reconciliation, stale closures, custom hooks, and avoiding unnecessary re-renders.', drillDesc: 'Timed 30-min React debugging drill.' },
  { num: 6, obj: 'Next.js App Router, SSR, RSC & Routing', mil: 'Full-Stack React', cat: 'technical', coreUrl: '/practice/web', drillUrl: '/practice/cn', topic: 'Next.js & Rendering', subtopic: 'SSR vs CSR vs SSG, Caching & HTTP', coreDesc: 'Master Server vs Client Components, streaming Suspense, and HTTP caching headers.', drillDesc: 'Review HTTP status codes & caching.' },
  { num: 7, obj: 'Frontend Architecture & Group Discussion', mil: 'Engineering Communication', cat: 'gd', coreUrl: '/interview/gd', drillUrl: '/practice/communication', topic: 'Group Discussion', subtopic: 'DX, Performance & Accessibility Trade-offs', coreDesc: 'Practice communicating architectural trade-offs in the AI Group Discussion simulator.', drillDesc: '60-sec speaking drill on Core Web Vitals.' },
  { num: 8, obj: 'DSA for Frontend: Trees, DOM Traversal & Recursion', mil: 'Frontend DSA', cat: 'dsa', coreUrl: '/practice/dsa', drillUrl: '/practice/dsa', topic: 'Trees', subtopic: 'DOM Trees, Recursion & BFS/DFS', coreDesc: 'Solve tree traversal, cloning, and flattening problems relevant to UI state trees.', drillDesc: 'Timed 30-min Tree/Graph DSA drill.' },
  { num: 9, obj: 'Web Performance, Security (XSS/CSRF) & Testing', mil: 'Production Frontend', cat: 'technical', coreUrl: '/practice/web', drillUrl: '/practice/oop', topic: 'Web Performance & Security', subtopic: 'LCP/INP, Code Splitting, CSP & Playwright', coreDesc: 'Optimize bundle size, Core Web Vitals, CSP headers, and write Playwright E2E checks.', drillDesc: 'Design a scalable frontend architecture.' },
  { num: 10, obj: 'API Integration, Forms & Optimistic UI', mil: 'Data Fetching & UX', cat: 'technical', coreUrl: '/practice/web', drillUrl: '/resume', topic: 'State & API UX', subtopic: 'Validation, Error Boundaries & Optimistic Updates', coreDesc: 'Build resilient forms, race-condition-free fetches, and accessible loading/error states.', drillDesc: 'Highlight frontend performance wins in Resume Studio.' },
  { num: 11, obj: 'Frontend Placement Screening Mock', mil: 'Placement Mock', cat: 'aptitude', coreUrl: '/practice/packs/tcs-nqt', drillUrl: '/resume/ats', topic: 'Placement Mock', subtopic: 'Aptitude & Coding Mock', coreDesc: 'Complete full timed placement mock test.', drillDesc: 'Run ATS check on your Frontend Developer resume.' },
  { num: 12, obj: 'Frontend Developer Mock Interview & Final Polish', mil: 'Frontend Ready', cat: 'interview', coreUrl: '/interview/room', drillUrl: '/resume', topic: 'Frontend Mock Interview', subtopic: 'React, JS, CSS & Machine Coding', coreDesc: 'Complete a full AI Mock Interview for Frontend Developer.', drillDesc: 'Final resume polish.' },
];

const BACKEND_WEEKS: DomainWeekSpec[] = [
  { num: 1, obj: 'Backend Foundations & Baseline Assessment', mil: 'Backend Baseline', cat: 'aptitude', coreUrl: '/practice/aptitude', drillUrl: '/practice/dbms', topic: 'Backend Foundations', subtopic: 'HTTP, Databases & Quantitative Screening', coreDesc: 'Complete baseline diagnostic and review REST API fundamentals.', drillDesc: 'Solve 10 SQL & backend warm-up questions.' },
  { num: 2, obj: 'Relational Databases, SQL & Indexing Internals', mil: 'Database Mastery', cat: 'technical', coreUrl: '/practice/dbms', drillUrl: '/practice/dbms', topic: 'DBMS & SQL', subtopic: 'B-Trees, ACID, Isolation Levels & Query Plans', coreDesc: 'Master ACID transactions, isolation levels, composite indexes, and N+1 elimination.', drillDesc: 'Timed 30-min SQL optimization drill.' },
  { num: 3, obj: 'DSA Core: Hashing, Stacks, Queues & Graphs', mil: 'Backend DSA', cat: 'dsa', coreUrl: '/practice/dsa', drillUrl: '/practice/dsa', topic: 'Stacks & Queues', subtopic: 'LRU Cache, Rate Limiters & Priority Queues', coreDesc: 'Solve algorithmic problems behind caches, job queues, and dependency graphs.', drillDesc: 'Timed 30-min DSA drill.' },
  { num: 4, obj: 'Operating Systems, Concurrency & Thread Safety', mil: 'Concurrency & OS', cat: 'technical', coreUrl: '/practice/os', drillUrl: '/practice/os', topic: 'Operating Systems', subtopic: 'Threads, Locks, Deadlocks & Async I/O', coreDesc: 'Master mutexes, semaphores, deadlocks, event loops, and connection pooling.', drillDesc: 'Timed 30-min OS concurrency drill.' },
  { num: 5, obj: 'Computer Networks, HTTP/2, gRPC & Security', mil: 'Network Protocols', cat: 'technical', coreUrl: '/practice/cn', drillUrl: '/practice/cn', topic: 'Computer Networks', subtopic: 'TCP, TLS, WebSockets, JWT & OAuth2', coreDesc: 'Understand TCP flow control, TLS, JWT/OAuth2 auth, and API rate limiting.', drillDesc: 'Timed 30-min Networking & Auth drill.' },
  { num: 6, obj: 'REST API Design, Validation & Error Handling', mil: 'API Engineering', cat: 'technical', coreUrl: '/practice/backend', drillUrl: '/practice/backend', topic: 'Backend & APIs', subtopic: 'Idempotency, Pagination, Zod & Status Codes', coreDesc: 'Design idempotent endpoints, cursor pagination, structured errors, and webhook retries.', drillDesc: 'Timed 30-min Backend API drill.' },
  { num: 7, obj: 'Backend Architecture & Group Discussion', mil: 'System Communication', cat: 'gd', coreUrl: '/interview/gd', drillUrl: '/practice/communication', topic: 'Group Discussion', subtopic: 'Monolith vs Microservices Trade-offs', coreDesc: 'Debate architectural trade-offs in the AI Group Discussion simulator.', drillDesc: '60-sec drill: explain idempotency & retries.' },
  { num: 8, obj: 'Graph Algorithms & Distributed Scheduling', mil: 'Graph & Queue DSA', cat: 'dsa', coreUrl: '/practice/dsa', drillUrl: '/practice/dsa', topic: 'Graphs', subtopic: 'Topological Sort, Shortest Path & DAGs', coreDesc: 'Solve DAG scheduling, BFS/DFS, and shortest-path problems.', drillDesc: 'Timed 30-min Graph DSA drill.' },
  { num: 9, obj: 'System Design: Caching, Queues & Scalability', mil: 'Scalable Systems', cat: 'technical', coreUrl: '/practice/oop', drillUrl: '/practice/oop', topic: 'OOP & System Design', subtopic: 'Redis Cache-Aside, Kafka & Sharding', coreDesc: 'Design rate limiters, URL shorteners, and async notification pipelines.', drillDesc: 'Complete 2 HLD/LLD design problems.' },
  { num: 10, obj: 'Observability, Testing & Production Readiness', mil: 'Reliability Engineering', cat: 'technical', coreUrl: '/practice/backend', drillUrl: '/resume', topic: 'Testing & Reliability', subtopic: 'Integration Tests, Structured Logs & Tracing', coreDesc: 'Practice unit/integration testing, circuit breakers, and graceful shutdown.', drillDesc: 'Update backend metrics in Resume Studio.' },
  { num: 11, obj: 'Backend Placement Screening Mock', mil: 'Placement Mock', cat: 'aptitude', coreUrl: '/practice/packs/tcs-nqt', drillUrl: '/resume/ats', topic: 'Placement Mock', subtopic: 'Aptitude, CS & Coding Mock', coreDesc: 'Complete full timed placement screening mock.', drillDesc: 'Run ATS check on your Backend Developer resume.' },
  { num: 12, obj: 'Backend Developer Mock Interview & Final Polish', mil: 'Backend Ready', cat: 'interview', coreUrl: '/interview/room', drillUrl: '/resume', topic: 'Backend Mock Interview', subtopic: 'APIs, DBs, Concurrency & System Design', coreDesc: 'Complete a full AI Mock Interview for Backend Developer.', drillDesc: 'Final resume polish.' },
];

const FULL_STACK_WEEKS: DomainWeekSpec[] = [
  { num: 1, obj: 'Placement Diagnostic & Career Profile Calibration', mil: 'Baseline Diagnostic', cat: 'aptitude', coreUrl: '/practice/aptitude', drillUrl: '/resume/ats', topic: 'Quantitative & Profile', subtopic: 'Baseline Assessment & ATS Audit', coreDesc: 'Complete initial placement diagnostic and calibrate your target skills.', drillDesc: 'Audit your resume with ATS Analyzer.' },
  { num: 2, obj: 'DBMS, SQL Optimization & React Foundations', mil: 'Core Full-Stack', cat: 'technical', coreUrl: '/practice/dbms', drillUrl: '/practice/web', topic: 'DBMS & SQL', subtopic: 'Indexing, Joins & React State', coreDesc: 'Master SQL joins/indexes and React component state management.', drillDesc: 'Timed 30-min Frontend & Web drill.' },
  { num: 3, obj: 'Data Structures: Linked Lists, Stacks & Queues', mil: 'Linear DSA Mastery', cat: 'dsa', coreUrl: '/practice/dsa', drillUrl: '/practice/dsa', topic: 'Stacks & Queues', subtopic: 'Linked Lists, Stacks & Queues', coreDesc: 'Master pointer manipulation, monotonic stacks, and queue patterns; solve 3 linear DSA problems.', drillDesc: 'Timed 30-min drill: solve 2 Linked List / Stack problems.' },
  { num: 4, obj: 'Operating Systems: Concurrency, Deadlocks & Memory', mil: 'OS Systems Competency', cat: 'technical', coreUrl: '/practice/os', drillUrl: '/practice/os', topic: 'Operating Systems', subtopic: 'Scheduling, Deadlocks & Paging', coreDesc: 'Study CPU scheduling, mutexes/semaphores, deadlock conditions, and virtual memory paging.', drillDesc: 'Timed 30-min OS drill.' },
  { num: 5, obj: 'Computer Networks & TCP/IP Protocols', mil: 'Networking Fundamentals', cat: 'technical', coreUrl: '/practice/cn', drillUrl: '/practice/cn', topic: 'Computer Networks', subtopic: 'OSI, TCP/UDP, DNS & HTTP', coreDesc: 'Review OSI vs TCP/IP layers, 3-way handshake, congestion control, DNS, and HTTPS.', drillDesc: 'Timed 30-min Networking drill.' },
  { num: 6, obj: 'Trees & Binary Search Trees Traversal Patterns', mil: 'Hierarchical DSA Proficiency', cat: 'dsa', coreUrl: '/practice/dsa', drillUrl: '/practice/dsa', topic: 'Trees', subtopic: 'DFS Traversals, BST & LCA', coreDesc: 'Practice preorder/inorder/postorder/level-order traversals, BST validation, and LCA problems.', drillDesc: 'Timed 30-min Tree drill.' },
  { num: 7, obj: 'Group Discussion Multi-Bot Simulator Practice', mil: 'GD Verbal Initiative', cat: 'gd', coreUrl: '/interview/gd', drillUrl: '/practice/communication', topic: 'Group Discussion', subtopic: 'Structured Argumentation & Turn-Taking', coreDesc: 'Run a live 4-participant AI Group Discussion session.', drillDesc: '60-second speaking drill.' },
  { num: 8, obj: 'Graph Algorithms: BFS, DFS & Shortest Path', mil: 'Graph Theory Foundations', cat: 'dsa', coreUrl: '/practice/dsa', drillUrl: '/practice/dsa', topic: 'Graphs', subtopic: 'BFS, DFS & Dijkstra', coreDesc: 'Learn graph representations, solve BFS & DFS problems, and implement Dijkstra shortest path.', drillDesc: 'Timed 30-min Graph drill.' },
  { num: 9, obj: 'System Design Basics: REST, Caching & Scalability', mil: 'Architecture Awareness', cat: 'technical', coreUrl: '/practice/oop', drillUrl: '/practice/oop', topic: 'OOP & System Design', subtopic: 'SOLID, Caching, Load Balancing', coreDesc: 'Study SOLID principles, caching strategies, load balancing, and URL shortener / rate limiter design.', drillDesc: 'Timed 30-min System Design drill.' },
  { num: 10, obj: 'Dynamic Programming: Memoization & Tabulation', mil: 'Algorithmic Optimization', cat: 'dsa', coreUrl: '/practice/dsa', drillUrl: '/practice/dsa', topic: 'Dynamic Programming', subtopic: '1D/2D DP & State Transitions', coreDesc: 'Identify overlapping subproblems and optimal substructure; solve Knapsack, LCS, and Coin Change.', drillDesc: 'Timed 30-min DP drill.' },
  { num: 11, obj: 'Company-Specific Full Length Placement Mock', mil: 'Screening Simulation', cat: 'aptitude', coreUrl: '/practice/packs/tcs-nqt', drillUrl: '/practice/aptitude', topic: 'TCS NQT & Placement Mock', subtopic: 'Aptitude, Reasoning & Coding', coreDesc: 'Complete a full timed placement mock covering Quantitative, Verbal, Reasoning, and Coding.', drillDesc: 'Timed 30-min Aptitude drill.' },
  { num: 12, obj: 'Comprehensive Technical & HR Final Polish', mil: 'Placement Ready Certification', cat: 'interview', coreUrl: '/interview/room', drillUrl: '/resume/ats', topic: 'Mock Interview', subtopic: 'Technical & HR Final Round', coreDesc: 'Complete a full AI Mock Interview for Full Stack Developer.', drillDesc: 'Final ATS & resume audit.' },
];

export function getDomain12WeekBlueprint(role: string): DomainWeekSpec[] {
  const id = canonicalizeRoleId(role);
  switch (id) {
    case 'cybersecurity-analyst':
      return CYBERSECURITY_WEEKS;
    case 'data-analyst':
      return DATA_ANALYST_WEEKS;
    case 'ai-ml-engineer':
    case 'data-scientist':
      return AI_ML_WEEKS;
    case 'cloud-devops':
      return CLOUD_DEVOPS_WEEKS;
    case 'frontend-developer':
      return FRONTEND_WEEKS;
    case 'backend-developer':
      return BACKEND_WEEKS;
    case 'full-stack-developer':
      return FULL_STACK_WEEKS;
    case 'software-developer':
    default:
      // Role-customized SWE / generic domain blueprint (never hardcoded as "Full Stack Developer")
      return FULL_STACK_WEEKS.map((w) =>
        w.num === 2
          ? {
              ...w,
              obj: `Core ${role} Foundations & DBMS Indexing`,
              coreDesc: `Master SQL indexing, query plans, and core engineering skills for ${role}.`,
            }
          : w
      );
  }
}

export const SUPPORTED_CAREER_DOMAINS = [
  'Cybersecurity Analyst',
  'Full Stack Developer',
  'Software Developer',
  'Frontend Developer',
  'Backend Developer',
  'Data Analyst',
  'AI/ML Engineer',
  'Cloud/DevOps',
] as const;
