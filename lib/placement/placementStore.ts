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
      event_type TEXT,
      entity_type TEXT DEFAULT 'application',
      entity_id TEXT,
      job_id TEXT,
      company TEXT,
      job_title TEXT,
      from_status TEXT,
      to_status TEXT,
      metadata TEXT DEFAULT '{}',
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

  // Safely migrate existing SQLite application_audit_logs columns if created by earlier versions
  const auditCols = new Set(
    (db.prepare('PRAGMA table_info(application_audit_logs)').all() as Array<{ name: string }>).map((c) => c.name)
  );
  const addAuditCols: Array<[string, string]> = [
    ['event_type', 'TEXT'],
    ['entity_type', "TEXT DEFAULT 'application'"],
    ['entity_id', 'TEXT'],
    ['job_id', 'TEXT'],
    ['company', 'TEXT'],
    ['job_title', 'TEXT'],
    ['from_status', 'TEXT'],
    ['to_status', 'TEXT'],
    ['metadata', "TEXT DEFAULT '{}'"],
  ];
  for (const [col, def] of addAuditCols) {
    if (!auditCols.has(col)) {
      db.exec(`ALTER TABLE application_audit_logs ADD COLUMN ${col} ${def};`);
    }
  }

  db.exec(`
    CREATE INDEX IF NOT EXISTS idx_audit_logs_user_created_v2
      ON application_audit_logs (user_id, created_at DESC);
  `);

  try {
    db.exec(`
      CREATE UNIQUE INDEX IF NOT EXISTS idx_application_records_user_job_unique
        ON application_records (user_id, job_id)
        WHERE job_id IS NOT NULL AND job_id != '';
    `);
  } catch {
    // Legacy duplicate rows may exist; review via scripts/list-duplicate-applications.mjs
  }
}

export type AuditEntityType = 'application' | 'job' | 'resume' | 'agent';

export interface AuditEventRecord {
  id: string;
  user_id: string;
  event_type: string;
  entity_type: AuditEntityType;
  entity_id: string | null;
  job_id: string | null;
  application_id: string | null;
  task_id: string | null;
  company: string | null;
  job_title: string | null;
  from_status: string | null;
  to_status: string | null;
  metadata: Record<string, any>;
  created_at: string;
}

const FORBIDDEN_METADATA_KEYS = new Set([
  'resumetext',
  'text',
  'token',
  'password',
  'secret',
  'filecontent',
  'buffer',
  'coverletter',
  'cover_letter',
  'emailbody',
]);

function sanitizeAuditMetadata(input?: Record<string, any>): Record<string, any> {
  if (!input || typeof input !== 'object') return {};
  const clean: Record<string, any> = {};
  for (const [k, v] of Object.entries(input)) {
    if (FORBIDDEN_METADATA_KEYS.has(k.toLowerCase())) continue;
    if (v === undefined || v === null) continue;
    if (typeof v === 'string') {
      clean[k] = v.slice(0, 300);
    } else if (typeof v === 'number' || typeof v === 'boolean') {
      clean[k] = v;
    } else if (Array.isArray(v)) {
      clean[k] = v.slice(0, 10).map((item) => (typeof item === 'string' ? item.slice(0, 80) : item));
    }
  }
  return clean;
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
    const cleanJobId = rec.jobId && String(rec.jobId).trim() ? String(rec.jobId).trim() : null;
    const existing = cleanJobId
      ? ((db
          .prepare('SELECT * FROM application_records WHERE user_id = ? AND job_id = ? LIMIT 1')
          .get(rec.userId, cleanJobId) as any) ||
          (db
            .prepare('SELECT * FROM application_records WHERE user_id = ? AND LOWER(company) = LOWER(?) AND LOWER(job_title) = LOWER(?) LIMIT 1')
            .get(rec.userId, rec.company, rec.jobTitle) as any))
      : (db
          .prepare('SELECT * FROM application_records WHERE user_id = ? AND LOWER(company) = LOWER(?) AND LOWER(job_title) = LOWER(?) LIMIT 1')
          .get(rec.userId, rec.company, rec.jobTitle) as any);

    const now = new Date().toISOString();
    if (existing) {
      const previousStatus = existing.status as ApplicationStatus;
      const statusChanged = previousStatus !== rec.status;
      const appliedAt = rec.appliedAt || (rec.status === 'Submitted' && !existing.applied_at ? now : null);
      db.prepare(`
        UPDATE application_records
        SET job_id = COALESCE(job_id, ?),
            status = ?,
            cover_letter = COALESCE(?, cover_letter),
            form_responses = COALESCE(?, form_responses),
            submission_confirmation = COALESCE(?, submission_confirmation),
            next_action = COALESCE(?, next_action),
            notes = COALESCE(?, notes),
            applied_at = COALESCE(applied_at, ?),
            updated_at = ?
        WHERE id = ?
      `).run(
        cleanJobId,
        rec.status,
        rec.coverLetter || null,
        rec.formResponses ? JSON.stringify(rec.formResponses) : null,
        rec.submissionConfirmation || null,
        rec.nextAction || null,
        rec.notes || null,
        appliedAt,
        now,
        existing.id
      );
      return {
        created: false,
        duplicate: true,
        statusChanged,
        previousStatus,
        record: db.prepare('SELECT * FROM application_records WHERE id = ?').get(existing.id) as any,
      };
    }

    const id = crypto.randomUUID();
    const appliedAt = rec.appliedAt || (rec.status === 'Submitted' ? now : null);
    db.prepare(`
      INSERT INTO application_records (
        id, user_id, job_id, company, job_title, apply_url, status, autonomy_mode,
        resume_version_id, cover_letter, form_responses, submission_confirmation,
        next_action, deadline, notes, applied_at, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      id,
      rec.userId,
      cleanJobId,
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
      appliedAt,
      now,
      now
    );
    return {
      created: true,
      duplicate: false,
      statusChanged: false,
      previousStatus: null,
      record: db.prepare('SELECT * FROM application_records WHERE id = ?').get(id) as any,
    };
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
    const existing = db
      .prepare('SELECT * FROM application_records WHERE id = ? AND user_id = ?')
      .get(id, userId) as any;
    if (!existing) {
      return { application: null, statusChanged: false, previousStatus: null as string | null };
    }

    const previousStatus = existing.status as ApplicationStatus;
    const statusChanged = previousStatus !== status;
    if (!statusChanged && !notes) {
      return { application: existing, statusChanged: false, previousStatus };
    }

    const now = new Date().toISOString();
    const appliedAt = status === 'Submitted' ? now : null;
    db.prepare(`
      UPDATE application_records
      SET status = ?, notes = COALESCE(?, notes), applied_at = COALESCE(applied_at, ?), updated_at = ?
      WHERE id = ? AND user_id = ?
    `).run(status, notes || null, appliedAt, now, id, userId);
    return {
      application: db.prepare('SELECT * FROM application_records WHERE id = ?').get(id) as any,
      statusChanged,
      previousStatus,
    };
  },

  logAudit(params: {
    userId: string;
    eventType?: string;
    action?: string;
    entityType?: AuditEntityType;
    entityId?: string | null;
    jobId?: string | null;
    applicationId?: string | null;
    taskId?: string | null;
    company?: string | null;
    jobTitle?: string | null;
    fromStatus?: string | null;
    toStatus?: string | null;
    metadata?: Record<string, any>;
    details?: Record<string, any>;
  }): AuditEventRecord {
    ensurePlacementTables();
    const db = getSqliteDb();
    const id = crypto.randomUUID();
    const createdAt = new Date().toISOString();
    const eventType = params.eventType || params.action || 'APPLICATION_CREATED';
    const entityType: AuditEntityType =
      params.entityType ||
      (eventType.startsWith('AGENT_') ? 'agent' : eventType.includes('RESUME') ? 'resume' : 'application');

    const rawMeta = { ...(params.details || {}), ...(params.metadata || {}) };
    const cleanMeta = sanitizeAuditMetadata(rawMeta);
    const company = params.company || (typeof rawMeta.company === 'string' ? rawMeta.company : null);
    const jobTitle =
      params.jobTitle ||
      (typeof rawMeta.role === 'string'
        ? rawMeta.role
        : typeof rawMeta.jobTitle === 'string'
        ? rawMeta.jobTitle
        : null);
    const fromStatus =
      params.fromStatus || (typeof rawMeta.fromStatus === 'string' ? rawMeta.fromStatus : null);
    const toStatus =
      params.toStatus ||
      (typeof rawMeta.toStatus === 'string'
        ? rawMeta.toStatus
        : typeof rawMeta.status === 'string'
        ? rawMeta.status
        : null);
    const entityId = params.entityId || params.applicationId || params.jobId || params.taskId || null;

    db.prepare(`
      INSERT INTO application_audit_logs (
        id, user_id, application_id, task_id, action, details,
        event_type, entity_type, entity_id, job_id, company, job_title,
        from_status, to_status, metadata, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      id,
      params.userId,
      params.applicationId || null,
      params.taskId || null,
      eventType,
      JSON.stringify(cleanMeta),
      eventType,
      entityType,
      entityId,
      params.jobId || null,
      company,
      jobTitle,
      fromStatus,
      toStatus,
      JSON.stringify(cleanMeta),
      createdAt
    );

    return {
      id,
      user_id: params.userId,
      event_type: eventType,
      entity_type: entityType,
      entity_id: entityId,
      job_id: params.jobId || null,
      application_id: params.applicationId || null,
      task_id: params.taskId || null,
      company,
      job_title: jobTitle,
      from_status: fromStatus,
      to_status: toStatus,
      metadata: cleanMeta,
      created_at: createdAt,
    };
  },

  listAuditLogs(
    userId: string,
    opts?: {
      filter?: 'all' | 'applications' | 'agent' | 'errors';
      q?: string;
      limit?: number;
      offset?: number;
    }
  ): { events: AuditEventRecord[]; total: number; hasMore: boolean } {
    ensurePlacementTables();
    const db = getSqliteDb();
    const rows = db
      .prepare('SELECT * FROM application_audit_logs WHERE user_id = ? ORDER BY created_at DESC')
      .all(userId) as any[];

    const normalized: AuditEventRecord[] = rows.map((r) => {
      let legacyDetails: Record<string, any> = {};
      let structuredMeta: Record<string, any> = {};
      try {
        legacyDetails = r.details ? JSON.parse(r.details) : {};
      } catch {
        legacyDetails = {};
      }
      try {
        structuredMeta = r.metadata ? JSON.parse(r.metadata) : {};
      } catch {
        structuredMeta = {};
      }
      const mergedMeta = { ...legacyDetails, ...structuredMeta };
      const eventType = String(r.event_type || r.action || 'APPLICATION_CREATED');
      const entityType = (r.entity_type ||
        (eventType.startsWith('AGENT_') ? 'agent' : 'application')) as AuditEntityType;

      return {
        id: String(r.id),
        user_id: String(r.user_id),
        event_type: eventType,
        entity_type: entityType,
        entity_id: r.entity_id || r.application_id || r.job_id || null,
        job_id: r.job_id || null,
        application_id: r.application_id || null,
        task_id: r.task_id || null,
        company: r.company || mergedMeta.company || null,
        job_title: r.job_title || mergedMeta.jobTitle || mergedMeta.role || null,
        from_status: r.from_status || mergedMeta.fromStatus || null,
        to_status: r.to_status || mergedMeta.toStatus || mergedMeta.status || null,
        metadata: mergedMeta,
        created_at: String(r.created_at),
      };
    });

    const filter = opts?.filter || 'all';
    const q = (opts?.q || '').trim().toLowerCase();

    const filtered = normalized.filter((ev) => {
      if (filter === 'applications') {
        if (ev.entity_type !== 'application') return false;
      } else if (filter === 'agent') {
        if (ev.entity_type !== 'agent' && !ev.event_type.startsWith('AGENT_')) return false;
      } else if (filter === 'errors') {
        const isErr =
          ev.event_type.includes('ERROR') ||
          ev.event_type.includes('FAILED') ||
          Boolean(ev.metadata?.error);
        if (!isErr) return false;
      }

      if (q) {
        const hay = [
          ev.event_type,
          ev.company,
          ev.job_title,
          ev.from_status,
          ev.to_status,
          ev.metadata?.source,
          ev.metadata?.result,
          ev.metadata?.error,
        ]
          .filter(Boolean)
          .join(' ')
          .toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    const limit = Math.max(1, Math.min(opts?.limit ?? 20, 100));
    const offset = Math.max(0, opts?.offset ?? 0);
    const slice = filtered.slice(offset, offset + limit);

    return {
      events: slice,
      total: filtered.length,
      hasMore: offset + slice.length < filtered.length,
    };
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
