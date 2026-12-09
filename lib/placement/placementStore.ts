import 'server-only';
import crypto from 'crypto';
import { getSqliteDb } from '@/lib/db/nodeDb';

export type AutonomyMode = 'assisted' | 'approval' | 'pre_authorised';

export type ApplicationStatus =
  | 'Discovered'
  | 'Analysed'
  | 'Eligible'
  | 'Recommended'
  | 'Prepared'
  | 'Awaiting Approval'
  | 'Submitted'
  | 'Submission Failed'
  | 'Under Review'
  | 'Assessment Received'
  | 'Interview Scheduled'
  | 'Rejected'
  | 'Selected'
  | 'Offer Received';

function ensurePlacementTables() {
  const db = getSqliteDb();
  db.exec(`
    CREATE TABLE IF NOT EXISTS student_documents (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL,
      file_name TEXT NOT NULL,
      doc_type TEXT NOT NULL,
      mime_type TEXT,
      extracted_text TEXT,
      extracted_fields TEXT DEFAULT '{}',
      conflicts_detected TEXT DEFAULT '[]',
      verified_by_student INTEGER NOT NULL DEFAULT 0,
      created_at TEXT DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS job_sources (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      source_type TEXT NOT NULL,
      base_url TEXT NOT NULL,
      api_available INTEGER NOT NULL DEFAULT 0,
      automation_permitted INTEGER NOT NULL DEFAULT 0,
      terms_notes TEXT,
      last_synced_at TEXT,
      created_at TEXT DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS job_listings (
      id TEXT PRIMARY KEY,
      title TEXT NOT NULL,
      company TEXT NOT NULL,
      description TEXT NOT NULL,
      required_skills TEXT DEFAULT '[]',
      preferred_skills TEXT DEFAULT '[]',
      experience_requirement TEXT,
      education_requirement TEXT,
      cgpa_min REAL,
      backlogs_allowed INTEGER,
      salary TEXT,
      location TEXT,
      work_mode TEXT DEFAULT 'onsite',
      application_deadline TEXT,
      posted_at TEXT,
      apply_url TEXT NOT NULL,
      source TEXT NOT NULL,
      application_method TEXT NOT NULL DEFAULT 'manual_external',
      content_hash TEXT UNIQUE,
      status TEXT NOT NULL DEFAULT 'active',
      last_verified_at TEXT DEFAULT CURRENT_TIMESTAMP,
      created_at TEXT DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS job_matches (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL,
      job_id TEXT NOT NULL,
      eligibility_status TEXT NOT NULL,
      match_category TEXT NOT NULL,
      skills_match_pct INTEGER NOT NULL DEFAULT 0,
      resume_match_pct INTEGER NOT NULL DEFAULT 0,
      relevance_score INTEGER NOT NULL DEFAULT 0,
      missing_skills TEXT DEFAULT '[]',
      explanation TEXT,
      created_at TEXT DEFAULT CURRENT_TIMESTAMP,
      UNIQUE(user_id, job_id)
    );

    CREATE TABLE IF NOT EXISTS student_automation_rules (
      user_id TEXT PRIMARY KEY,
      autonomy_mode TEXT NOT NULL DEFAULT 'approval',
      max_applications INTEGER NOT NULL DEFAULT 25,
      allowed_roles TEXT DEFAULT '[]',
      preferred_cities TEXT DEFAULT '[]',
      min_match_score INTEGER NOT NULL DEFAULT 75,
      exclude_paid_registration INTEGER NOT NULL DEFAULT 1,
      require_verified_only INTEGER NOT NULL DEFAULT 1,
      updated_at TEXT DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS application_records (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL,
      job_id TEXT,
      company TEXT NOT NULL,
      job_title TEXT NOT NULL,
      apply_url TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'Prepared',
      autonomy_mode TEXT NOT NULL DEFAULT 'approval',
      resume_version_id TEXT,
      cover_letter TEXT,
      form_responses TEXT DEFAULT '{}',
      submission_confirmation TEXT,
      next_action TEXT,
      deadline TEXT,
      notes TEXT,
      applied_at TEXT,
      created_at TEXT DEFAULT CURRENT_TIMESTAMP,
      updated_at TEXT DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS application_audit_logs (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL,
      application_id TEXT,
      task_id TEXT,
      action TEXT NOT NULL,
      details TEXT DEFAULT '{}',
      created_at TEXT DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS ai_agent_tasks (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL,
      instruction TEXT NOT NULL,
      autonomy_mode TEXT NOT NULL DEFAULT 'approval',
      status TEXT NOT NULL DEFAULT 'running',
      discovered_count INTEGER NOT NULL DEFAULT 0,
      matched_count INTEGER NOT NULL DEFAULT 0,
      prepared_count INTEGER NOT NULL DEFAULT 0,
      submitted_count INTEGER NOT NULL DEFAULT 0,
      report TEXT DEFAULT '{}',
      created_at TEXT DEFAULT CURRENT_TIMESTAMP,
      completed_at TEXT
    );
  `);
}

export const placementStore = {
  saveStudentDocument(doc: {
    userId: string;
    fileName: string;
    docType: string;
    mimeType?: string;
    extractedText: string;
    extractedFields: Record<string, any>;
    conflictsDetected: string[];
  }) {
    ensurePlacementTables();
    const db = getSqliteDb();
    const id = crypto.randomUUID();
    const now = new Date().toISOString();
    db.prepare(`
      INSERT INTO student_documents (
        id, user_id, file_name, doc_type, mime_type, extracted_text,
        extracted_fields, conflicts_detected, verified_by_student, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 0, ?)
    `).run(
      id,
      doc.userId,
      doc.fileName,
      doc.docType,
      doc.mimeType || null,
      doc.extractedText,
      JSON.stringify(doc.extractedFields || {}),
      JSON.stringify(doc.conflictsDetected || []),
      now
    );
    return { id, ...doc, createdAt: now };
  },

  upsertJobListings(
    jobs: Array<{
      id: string;
      title: string;
      company: string;
      description: string;
      requiredSkills: string[];
      preferredSkills: string[];
      experienceRequirement?: string;
      educationRequirement?: string;
      cgpaMin?: number | null;
      backlogsAllowed?: boolean | null;
      salary?: string;
      location: string;
      workMode: 'remote' | 'hybrid' | 'onsite';
      applicationDeadline?: string | null;
      postedAt?: string | null;
      applyUrl: string;
      source: string;
      applicationMethod: 'api' | 'browser_assisted' | 'manual_external';
      status?: 'active' | 'expired';
    }>
  ) {
    ensurePlacementTables();
    const db = getSqliteDb();
    const now = new Date().toISOString();
    const stmt = db.prepare(`
      INSERT INTO job_listings (
        id, title, company, description, required_skills, preferred_skills,
        experience_requirement, education_requirement, cgpa_min, backlogs_allowed,
        salary, location, work_mode, application_deadline, posted_at, apply_url,
        source, application_method, content_hash, status, last_verified_at, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT(content_hash) DO UPDATE SET
        description = excluded.description,
        required_skills = excluded.required_skills,
        location = excluded.location,
        status = excluded.status,
        last_verified_at = excluded.last_verified_at
    `);

    let insertedOrUpdated = 0;
    for (const j of jobs) {
      const hash = crypto
        .createHash('sha256')
        .update(`${j.company.toLowerCase()}|${j.title.toLowerCase()}|${j.applyUrl.toLowerCase()}`)
        .digest('hex');
      stmt.run(
        j.id,
        j.title,
        j.company,
        j.description,
        JSON.stringify(j.requiredSkills || []),
        JSON.stringify(j.preferredSkills || []),
        j.experienceRequirement || null,
        j.educationRequirement || null,
        j.cgpaMin ?? null,
        j.backlogsAllowed === null || j.backlogsAllowed === undefined ? null : j.backlogsAllowed ? 1 : 0,
        j.salary || null,
        j.location,
        j.workMode || 'onsite',
        j.applicationDeadline || null,
        j.postedAt || now,
        j.applyUrl,
        j.source,
        j.applicationMethod,
        hash,
        j.status || 'active',
        now,
        now
      );
      insertedOrUpdated += 1;
    }
    return insertedOrUpdated;
  },

  listActiveJobs(limit = 150) {
    ensurePlacementTables();
    const db = getSqliteDb();
    const rows = db
      .prepare("SELECT * FROM job_listings WHERE status = 'active' ORDER BY last_verified_at DESC LIMIT ?")
      .all(limit) as any[];
    return rows.map((r) => ({
      ...r,
      requiredSkills: JSON.parse(r.required_skills || '[]'),
      preferredSkills: JSON.parse(r.preferred_skills || '[]'),
    }));
  },

  saveJobMatch(match: {
    userId: string;
    jobId: string;
    eligibilityStatus: string;
    matchCategory: string;
    skillsMatchPct: number;
    resumeMatchPct: number;
    relevanceScore: number;
    missingSkills: string[];
    explanation: string;
  }) {
    ensurePlacementTables();
    const db = getSqliteDb();
    db.prepare(`
      INSERT INTO job_matches (
        id, user_id, job_id, eligibility_status, match_category,
        skills_match_pct, resume_match_pct, relevance_score, missing_skills, explanation, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT(user_id, job_id) DO UPDATE SET
        eligibility_status = excluded.eligibility_status,
        match_category = excluded.match_category,
        skills_match_pct = excluded.skills_match_pct,
        resume_match_pct = excluded.resume_match_pct,
        relevance_score = excluded.relevance_score,
        missing_skills = excluded.missing_skills,
        explanation = excluded.explanation
    `).run(
      crypto.randomUUID(),
      match.userId,
      match.jobId,
      match.eligibilityStatus,
      match.matchCategory,
      match.skillsMatchPct,
      match.resumeMatchPct,
      match.relevanceScore,
      JSON.stringify(match.missingSkills || []),
      match.explanation,
      new Date().toISOString()
    );
  },

  getAutomationRules(userId: string) {
    ensurePlacementTables();
    const db = getSqliteDb();
    const row = db.prepare('SELECT * FROM student_automation_rules WHERE user_id = ?').get(userId) as any;
    if (!row) {
      return {
        userId,
        autonomyMode: 'approval' as AutonomyMode,
        maxApplications: 25,
        allowedRoles: ['Software Developer', 'Frontend Developer', 'Backend Developer', 'Full Stack Developer'],
        preferredCities: ['Bangalore', 'Hyderabad', 'Pune', 'Remote'],
        minMatchScore: 70,
        excludePaidRegistration: true,
        requireVerifiedOnly: true,
      };
    }
    return {
      userId: row.user_id,
      autonomyMode: row.autonomy_mode as AutonomyMode,
      maxApplications: row.max_applications,
      allowedRoles: JSON.parse(row.allowed_roles || '[]'),
      preferredCities: JSON.parse(row.preferred_cities || '[]'),
      minMatchScore: row.min_match_score,
      excludePaidRegistration: Boolean(row.exclude_paid_registration),
      requireVerifiedOnly: Boolean(row.require_verified_only),
    };
  },

  saveAutomationRules(rules: {
    userId: string;
    autonomyMode: AutonomyMode;
    maxApplications: number;
    allowedRoles: string[];
    preferredCities: string[];
    minMatchScore: number;
    excludePaidRegistration?: boolean;
    requireVerifiedOnly?: boolean;
  }) {
    ensurePlacementTables();
    const db = getSqliteDb();
    db.prepare(`
      INSERT INTO student_automation_rules (
        user_id, autonomy_mode, max_applications, allowed_roles, preferred_cities,
        min_match_score, exclude_paid_registration, require_verified_only, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT(user_id) DO UPDATE SET
        autonomy_mode = excluded.autonomy_mode,
        max_applications = excluded.max_applications,
        allowed_roles = excluded.allowed_roles,
        preferred_cities = excluded.preferred_cities,
        min_match_score = excluded.min_match_score,
        exclude_paid_registration = excluded.exclude_paid_registration,
        require_verified_only = excluded.require_verified_only,
        updated_at = excluded.updated_at
    `).run(
      rules.userId,
      rules.autonomyMode,
      rules.maxApplications,
      JSON.stringify(rules.allowedRoles || []),
      JSON.stringify(rules.preferredCities || []),
      rules.minMatchScore,
      rules.excludePaidRegistration === false ? 0 : 1,
      rules.requireVerifiedOnly === false ? 0 : 1,
      new Date().toISOString()
    );
    return this.getAutomationRules(rules.userId);
  },

  upsertApplicationRecord(rec: {
    userId: string;
    jobId?: string | null;
    company: string;
    jobTitle: string;
    applyUrl: string;
    status: ApplicationStatus;
    autonomyMode: AutonomyMode;
    resumeVersionId?: string;
    coverLetter?: string;
    formResponses?: Record<string, any>;
    submissionConfirmation?: string;
    nextAction?: string;
    deadline?: string | null;
    notes?: string;
    appliedAt?: string | null;
  }) {
    ensurePlacementTables();
    const db = getSqliteDb();
    const existing = db
      .prepare('SELECT * FROM application_records WHERE user_id = ? AND LOWER(company) = LOWER(?) AND LOWER(job_title) = LOWER(?)')
      .get(rec.userId, rec.company, rec.jobTitle) as any;

    const now = new Date().toISOString();
    if (existing) {
      db.prepare(`
        UPDATE application_records
        SET status = ?, cover_letter = COALESCE(?, cover_letter), form_responses = COALESCE(?, form_responses),
            submission_confirmation = COALESCE(?, submission_confirmation), next_action = COALESCE(?, next_action),
            notes = COALESCE(?, notes), applied_at = COALESCE(?, applied_at), updated_at = ?
        WHERE id = ?
      `).run(
        rec.status,
        rec.coverLetter || null,
        rec.formResponses ? JSON.stringify(rec.formResponses) : null,
        rec.submissionConfirmation || null,
        rec.nextAction || null,
        rec.notes || null,
        rec.appliedAt || null,
        now,
        existing.id
      );
      return { duplicate: true, record: db.prepare('SELECT * FROM application_records WHERE id = ?').get(existing.id) as any };
    }

    const id = crypto.randomUUID();
    db.prepare(`
      INSERT INTO application_records (
        id, user_id, job_id, company, job_title, apply_url, status, autonomy_mode,
        resume_version_id, cover_letter, form_responses, submission_confirmation,
        next_action, deadline, notes, applied_at, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      id,
      rec.userId,
      rec.jobId || null,
      rec.company,
      rec.jobTitle,
      rec.applyUrl,
      rec.status,
      rec.autonomyMode,
      rec.resumeVersionId || null,
      rec.coverLetter || null,
      JSON.stringify(rec.formResponses || {}),
      rec.submissionConfirmation || null,
      rec.nextAction || null,
      rec.deadline || null,
      rec.notes || null,
      rec.appliedAt || null,
      now,
      now
    );
    return { duplicate: false, record: db.prepare('SELECT * FROM application_records WHERE id = ?').get(id) as any };
  },

  listApplications(userId: string) {
    ensurePlacementTables();
    const db = getSqliteDb();
    const rows = db
      .prepare('SELECT * FROM application_records WHERE user_id = ? ORDER BY updated_at DESC')
      .all(userId) as any[];
    return rows.map((r) => ({
      ...r,
      formResponses: JSON.parse(r.form_responses || '{}'),
    }));
  },

  updateApplicationStatus(id: string, userId: string, status: ApplicationStatus, notes?: string) {
    ensurePlacementTables();
    const db = getSqliteDb();
    const now = new Date().toISOString();
    const appliedAt = status === 'Submitted' ? now : null;
    db.prepare(`
      UPDATE application_records
      SET status = ?, notes = COALESCE(?, notes), applied_at = COALESCE(applied_at, ?), updated_at = ?
      WHERE id = ? AND user_id = ?
    `).run(status, notes || null, appliedAt, now, id, userId);
    return db.prepare('SELECT * FROM application_records WHERE id = ?').get(id) as any;
  },

  logAudit(params: { userId: string; applicationId?: string; taskId?: string; action: string; details?: Record<string, any> }) {
    ensurePlacementTables();
    const db = getSqliteDb();
    db.prepare(`
      INSERT INTO application_audit_logs (id, user_id, application_id, task_id, action, details, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?)
    `).run(
      crypto.randomUUID(),
      params.userId,
      params.applicationId || null,
      params.taskId || null,
      params.action,
      JSON.stringify(params.details || {}),
      new Date().toISOString()
    );
  },

  listAuditLogs(userId: string, limit = 50) {
    ensurePlacementTables();
    const db = getSqliteDb();
    return (
      db
        .prepare('SELECT * FROM application_audit_logs WHERE user_id = ? ORDER BY created_at DESC LIMIT ?')
        .all(userId, limit) as any[]
    ).map((r) => ({ ...r, details: JSON.parse(r.details || '{}') }));
  },

  createAgentTask(userId: string, instruction: string, autonomyMode: AutonomyMode) {
    ensurePlacementTables();
    const db = getSqliteDb();
    const id = `task_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
    db.prepare(`
      INSERT INTO ai_agent_tasks (id, user_id, instruction, autonomy_mode, status, created_at)
      VALUES (?, ?, ?, ?, 'running', ?)
    `).run(id, userId, instruction, autonomyMode, new Date().toISOString());
    return id;
  },

  finishAgentTask(
    id: string,
    summary: { status: 'completed' | 'failed'; discovered: number; matched: number; prepared: number; submitted: number; report: Record<string, any> }
  ) {
    ensurePlacementTables();
    const db = getSqliteDb();
    db.prepare(`
      UPDATE ai_agent_tasks
      SET status = ?, discovered_count = ?, matched_count = ?, prepared_count = ?,
          submitted_count = ?, report = ?, completed_at = ?
      WHERE id = ?
    `).run(
      summary.status,
      summary.discovered,
      summary.matched,
      summary.prepared,
      summary.submitted,
      JSON.stringify(summary.report || {}),
      new Date().toISOString(),
      id
    );
  },

  listAgentTasks(userId: string, limit = 20) {
    ensurePlacementTables();
    const db = getSqliteDb();
    return (
      db
        .prepare('SELECT * FROM ai_agent_tasks WHERE user_id = ? ORDER BY created_at DESC LIMIT ?')
        .all(userId, limit) as any[]
    ).map((r) => ({ ...r, report: JSON.parse(r.report || '{}') }));
  },
};
