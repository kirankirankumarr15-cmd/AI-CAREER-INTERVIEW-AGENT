import { getSqliteDb } from '@/lib/db/nodeDb';

export interface LocalStudentSnapshot {
  id: string;
  email: string;
  fullName: string;
  college: string;
  branch: string;
  year: number;
  cgpa: number;
  phone: string;
  location: string;
  targetRole: string;
  skills: string[];
  achievements: Array<{ id: string; title: string; issuer?: string; date?: string; description?: string }>;
  profileCompletion: number;
  updatedAt: string;
  projects: Array<{
    id: string;
    title: string;
    description: string;
    techStack: string[];
    verificationStatus: string;
    githubUrl: string;
    liveUrl: string;
  }>;
  assignments: Array<{
    id: string;
    weekNumber: number;
    title: string;
    description: string;
    category: string;
    status: string;
    completedAt: string | null;
    updatedAt: string;
  }>;
}

export function listLocalStudentSnapshots(): LocalStudentSnapshot[] {
  try {
    const db = getSqliteDb();
    let users: Array<Record<string, unknown>> = [];
    try {
      users = db
        .prepare("SELECT id, email, full_name, role, college, created_at FROM users WHERE lower(role) = 'student' OR role IS NULL")
        .all() as Array<Record<string, unknown>>;
    } catch {
      users = [];
    }

    let profiles: Array<Record<string, unknown>> = [];
    try {
      profiles = db.prepare('SELECT * FROM local_student_profiles').all() as Array<Record<string, unknown>>;
    } catch {}
    const profileMap = new Map(profiles.map((p) => [String(p.user_id), p]));

    let projects: Array<Record<string, unknown>> = [];
    try {
      projects = db
        .prepare('SELECT * FROM local_student_projects ORDER BY created_at DESC')
        .all() as Array<Record<string, unknown>>;
    } catch {}
    const projByUser = new Map<string, LocalStudentSnapshot['projects']>();
    for (const p of projects) {
      const uid = String(p.user_id);
      let techStack: string[] = [];
      try {
        techStack = JSON.parse(String(p.tech_stack || '[]'));
      } catch {}
      projByUser.set(uid, [
        ...(projByUser.get(uid) || []),
        {
          id: String(p.id),
          title: String(p.title || ''),
          description: String(p.description || ''),
          techStack,
          verificationStatus: String(p.verification_status || 'Unverified'),
          githubUrl: String(p.github_url || ''),
          liveUrl: String(p.live_url || ''),
        },
      ]);
    }

    let assignments: Array<Record<string, unknown>> = [];
    try {
      assignments = db
        .prepare('SELECT * FROM weekly_assignments ORDER BY week_number ASC, updated_at DESC')
        .all() as Array<Record<string, unknown>>;
    } catch {}
    const assignByUser = new Map<string, LocalStudentSnapshot['assignments']>();
    for (const a of assignments) {
      const uid = String(a.user_id);
      assignByUser.set(uid, [
        ...(assignByUser.get(uid) || []),
        {
          id: String(a.id),
          weekNumber: Number(a.week_number ?? 1),
          title: String(a.title || ''),
          description: String(a.description || ''),
          category: String(a.category || 'General'),
          status: String(a.status || 'pending'),
          completedAt: a.completed_at ? String(a.completed_at) : null,
          updatedAt: String(a.updated_at || ''),
        },
      ]);
    }

    const ids = new Set<string>([
      ...users.map((u) => String(u.id)),
      ...profiles.map((p) => String(p.user_id)),
      ...projByUser.keys(),
      ...assignByUser.keys(),
    ]);

    const userMap = new Map(users.map((u) => [String(u.id), u]));

    return Array.from(ids).map((id) => {
      const u = userMap.get(id);
      const p = profileMap.get(id);
      let skills: string[] = [];
      let achievements: LocalStudentSnapshot['achievements'] = [];
      try {
        if (p?.skills) skills = JSON.parse(String(p.skills));
      } catch {}
      try {
        if (p?.achievements) achievements = JSON.parse(String(p.achievements));
      } catch {}
      return {
        id,
        email: String(p?.email || u?.email || ''),
        fullName: String(p?.full_name || u?.full_name || 'Student'),
        college: String(p?.college || u?.college || 'PESITM Shivamogga'),
        branch: String(p?.branch || 'Computer Science & Engineering'),
        year: Number(p?.year ?? 4),
        cgpa: Number(p?.cgpa ?? 0),
        phone: String(p?.phone || ''),
        location: String(p?.location || ''),
        targetRole: String(p?.target_role || 'Software Developer'),
        skills: Array.isArray(skills) ? skills : [],
        achievements: Array.isArray(achievements) ? achievements : [],
        profileCompletion: Number(p?.profile_completion_percentage ?? 50),
        updatedAt: String(p?.updated_at || u?.created_at || new Date().toISOString()),
        projects: projByUser.get(id) || [],
        assignments: assignByUser.get(id) || [],
      };
    });
  } catch {
    return [];
  }
}

export function getLocalStudentSnapshot(studentId: string): LocalStudentSnapshot | null {
  return listLocalStudentSnapshots().find((s) => s.id === studentId || s.email === studentId) || null;
}
