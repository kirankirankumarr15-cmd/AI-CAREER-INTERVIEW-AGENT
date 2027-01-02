import { create } from 'zustand';
import { persist, createJSONStorage } from 'zustand/middleware';
import { createClient } from '@/utils/supabase/client';
import {
  StudentProfile,
  EducationItem,
  SkillItem,
  ProjectItem,
  ExperienceItem,
  CertificationItem,
  DocumentRecord,
  VerificationStatus,
  AchievementItem,
  WeeklyAssignmentItem,
} from '@/types';
import {
  syncEntireProfileToVectorDB,
  syncSkillsChunkToVectorDB,
  syncProjectChunkToVectorDB,
  syncCertificationChunkToVectorDB,
  syncExperienceChunkToVectorDB,
  deleteFromVectorDB,
} from '@/lib/rag/sync';
import { notifyCrossTabSync } from '@/lib/realtime/sessionClient';

export function computeProfileCompletion(
  profile: StudentProfile,
  skillsCount: number = 0,
  educationCount: number = 0,
  projectsCount: number = 0
): number {
  let score = 0;
  if (profile.fullName && profile.email) score += 20;
  if (profile.branch || educationCount > 0) score += 20;
  if (profile.cgpa && profile.cgpa > 0) score += 10;
  if (profile.targetRole || (profile.targetRoles && profile.targetRoles.length > 0)) score += 20;
  if (skillsCount >= 3) score += 20;
  else if (skillsCount > 0) score += 10;
  if (projectsCount > 0 || profile.githubUrl || profile.linkedInUrl) score += 10;
  return Math.min(100, Math.max(10, score));
}

const defaultProfile: StudentProfile = {
  id: '',
  email: '',
  fullName: '',
  role: 'student',
  phone: '',
  location: '',
  college: '',
  branch: '',
  year: 1,
  graduationYear: new Date().getFullYear(),
  cgpa: 0,
  targetRole: 'Software Developer',
  targetRoles: ['Software Developer'],
  targetCompanies: [],
  preferredLocations: [],
  achievements: [],
  readinessScore: 0,
  profileCompletionPercentage: 0,
  verificationStatus: 'Unverified',
};

if (typeof window !== 'undefined') {
  try {
    const legacy = localStorage.getItem('careerpilot-profile-store');
    if (legacy && (legacy.includes('PESITM Shivamogga') || legacy.includes('"readinessScore":65') || legacy.includes('"cgpa":8.5'))) {
      localStorage.removeItem('careerpilot-profile-store');
    }
  } catch {}
}

interface ProfileState {
  profile: StudentProfile;
  education: EducationItem[];
  skills: SkillItem[];
  projects: ProjectItem[];
  experiences: ExperienceItem[];
  certifications: CertificationItem[];
  documents: DocumentRecord[];
  weeklyAssignments: WeeklyAssignmentItem[];
  lastSyncedAt: string | null;

  resetForUserSwitch: (user?: {
    id?: string;
    email?: string;
    fullName?: string;
    role?: StudentProfile['role'];
  }) => void;
  updateProfile: (data: Partial<StudentProfile>) => Promise<void>;
  addSkill: (skill: Omit<SkillItem, 'id'>) => Promise<void>;
  removeSkill: (id: string) => Promise<void>;
  updateSkillVerification: (id: string, status: SkillItem['verificationStatus']) => Promise<void>;
  addProject: (project: Omit<ProjectItem, 'id'>) => Promise<void>;
  updateProject: (id: string, data: Partial<ProjectItem>) => Promise<void>;
  removeProject: (id: string) => Promise<void>;
  addAchievement: (achievement: Omit<AchievementItem, 'id'>) => Promise<void>;
  removeAchievement: (id: string) => Promise<void>;
  addAssignment: (assignment: {
    weekNumber?: number;
    title: string;
    description?: string;
    module?: string;
    dueDate?: string | null;
  }) => Promise<void>;
  updateAssignment: (
    id: string,
    patch: Partial<{
      weekNumber: number;
      title: string;
      description: string;
      module: string;
      status: 'pending' | 'in_progress' | 'completed';
      dueDate: string | null;
    }>
  ) => Promise<void>;
  removeAssignment: (id: string) => Promise<void>;
  addEducation: (edu: Omit<EducationItem, 'id'>) => Promise<void>;
  addExperience: (exp: Omit<ExperienceItem, 'id'>) => Promise<void>;
  addCertification: (cert: Omit<CertificationItem, 'id'>) => Promise<void>;
  removeCertification: (id: string) => Promise<void>;
  addDocument: (doc: DocumentRecord) => Promise<void>;
  updateDocumentStatus: (id: string, status: DocumentRecord['status']) => Promise<void>;
  confirmExtractedData: (docId: string) => Promise<void>;
  syncWithSupabase: () => Promise<void>;
  syncVectorKnowledgeBase: () => Promise<{ total: number; synced: number }>;
}

export const useProfileStore = create<ProfileState>()(
  persist(
    (set, get) => ({
      profile: defaultProfile,
      education: [],
      skills: [],
      projects: [],
      experiences: [],
      certifications: [],
      documents: [],
      weeklyAssignments: [],
      lastSyncedAt: null,

      resetForUserSwitch: (user) => {
        set({
          profile: {
            ...defaultProfile,
            id: user?.id || '',
            email: user?.email || '',
            fullName: user?.fullName || '',
            role: user?.role || 'student',
          },
          education: [],
          skills: [],
          projects: [],
          experiences: [],
          certifications: [],
          documents: [],
          weeklyAssignments: [],
          lastSyncedAt: null,
        });
      },

      updateProfile: async (data) => {
        const current = get();
        const merged = { ...current.profile, ...data };
        const completion = computeProfileCompletion(
          merged,
          current.skills.length,
          current.education.length,
          current.projects.length
        );
        set({
          profile: {
            ...merged,
            profileCompletionPercentage: completion,
          },
        });

        const cleanOpt = (v: string | undefined, minLen = 1) =>
          typeof v === 'string' && v.trim().length >= minLen ? v.trim() : undefined;

        try {
          const res = await fetch('/api/profile', {
            method: 'PUT',
            credentials: 'same-origin',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              fullName: cleanOpt(data.fullName ?? merged.fullName, 2),
              college: cleanOpt(data.college ?? merged.college, 2),
              branch: cleanOpt(data.branch ?? merged.branch, 2),
              year: data.year ?? merged.year,
              cgpa: data.cgpa ?? merged.cgpa,
              phone: data.phone ?? merged.phone ?? '',
              location: data.location ?? merged.location ?? '',
              targetRole: cleanOpt(data.targetRole ?? merged.targetRole, 2),
              targetRoles: data.targetRoles ?? merged.targetRoles,
              targetCompanies: data.targetCompanies ?? merged.targetCompanies,
              skills: data.skills ?? current.skills.map((s) => s.name),
              achievements: data.achievements ?? merged.achievements ?? [],
              githubUrl: data.githubUrl ?? merged.githubUrl ?? '',
              linkedInUrl: data.linkedInUrl ?? merged.linkedInUrl ?? '',
              portfolioUrl: data.portfolioUrl ?? merged.portfolioUrl ?? '',
            }),
          });
          if (!res.ok) {
            const err = await res.json().catch(() => ({}));
            throw new Error(err.error || 'Failed to save profile');
          }
          notifyCrossTabSync('profile', merged.id || undefined, 'profile-updated');
        } catch (err) {
          console.error('[ProfileStore] updateProfile failed:', err);
          throw err;
        }
      },

      addSkill: async (skill) => {
        const state = get();
        let addedSkill: SkillItem | null = null;
        try {
          const supabase = createClient();
          const { data: { user } } = await supabase.auth.getUser();
          if (user) {
            const { data, error } = await supabase
              .from('skills')
              .insert({
                user_id: user.id,
                name: skill.name,
                category: skill.category,
                proficiency: skill.proficiency,
                verification_status: skill.verificationStatus || 'Unverified',
              })
              .select()
              .single();
            if (data && !error) {
              addedSkill = {
                id: data.id,
                name: data.name,
                category: data.category as SkillItem['category'],
                proficiency: data.proficiency as SkillItem['proficiency'],
                verificationStatus: (data.verification_status || 'Unverified') as VerificationStatus,
              };
            }
          }
        } catch {}

        if (!addedSkill) {
          addedSkill = {
            id: typeof crypto !== 'undefined' && crypto.randomUUID ? crypto.randomUUID() : `sk-${Date.now()}`,
            name: skill.name,
            category: skill.category,
            proficiency: skill.proficiency,
            verificationStatus: skill.verificationStatus || 'Verified',
          };
        }

        const updatedSkills = [...state.skills, addedSkill];
        set({ skills: updatedSkills });

        // Persist skills list via /api/profile as well for SQLite + Realtime triggers
        await fetch('/api/profile', {
          method: 'PUT',
          credentials: 'same-origin',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            skills: updatedSkills.map((s) => s.name),
          }),
        }).catch(() => {});

        if (state.profile.id) {
          syncSkillsChunkToVectorDB(state.profile.id, updatedSkills).catch(() => {});
        }
        notifyCrossTabSync('profile', state.profile.id || undefined, 'skill-added');
      },

      removeSkill: async (id) => {
        const state = get();
        try {
          const supabase = createClient();
          await supabase.from('skills').delete().eq('id', id);
        } catch {}

        const updatedSkills = state.skills.filter((s) => s.id !== id);
        set({ skills: updatedSkills });

        await fetch('/api/profile', {
          method: 'PUT',
          credentials: 'same-origin',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            skills: updatedSkills.map((s) => s.name),
          }),
        }).catch(() => {});

        if (state.profile.id) {
          syncSkillsChunkToVectorDB(state.profile.id, updatedSkills).catch(() => {});
        }
        notifyCrossTabSync('profile', state.profile.id || undefined, 'skill-removed');
      },

      updateSkillVerification: async (id, status) => {
        try {
          const supabase = createClient();
          await supabase.from('skills').update({ verification_status: status }).eq('id', id);
        } catch {}
        const updatedSkills = get().skills.map((s) => (s.id === id ? { ...s, verificationStatus: status } : s));
        set({ skills: updatedSkills });
        const userId = get().profile.id;
        if (userId) {
          syncSkillsChunkToVectorDB(userId, updatedSkills).catch(() => {});
        }
        notifyCrossTabSync('profile', userId || undefined, 'skill-updated');
      },

      addProject: async (project) => {
        const res = await fetch('/api/student/projects', {
          method: 'POST',
          credentials: 'same-origin',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(project),
        });
        const payload = await res.json().catch(() => ({}));
        if (!res.ok || !payload.project) {
          throw new Error(payload.error || 'Failed to add project');
        }
        const saved: ProjectItem = {
          id: payload.project.id,
          title: payload.project.title,
          description: payload.project.description || '',
          techStack: payload.project.techStack || [],
          architectureSummary: payload.project.architectureSummary || '',
          studentContribution: payload.project.studentContribution || '',
          githubUrl: payload.project.githubUrl || '',
          liveUrl: payload.project.liveUrl || '',
          verificationStatus: (payload.project.verificationStatus || 'Unverified') as VerificationStatus,
        };
        set((state) => ({
          projects: [saved, ...state.projects.filter((p) => p.id !== saved.id)],
        }));
        const userId = get().profile.id;
        if (userId) {
          syncProjectChunkToVectorDB(userId, saved).catch(() => {});
        }
        notifyCrossTabSync('projects', userId || undefined, 'project-added');
      },

      updateProject: async (id, data) => {
        const res = await fetch('/api/student/projects', {
          method: 'PATCH',
          credentials: 'same-origin',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ id, ...data }),
        });
        const payload = await res.json().catch(() => ({}));
        if (!res.ok || !payload.project) {
          throw new Error(payload.error || 'Failed to update project');
        }
        const updatedProjects = get().projects.map((p) =>
          p.id === id ? { ...p, ...data, ...payload.project } : p
        );
        set({ projects: updatedProjects });
        const targetProj = updatedProjects.find((p) => p.id === id);
        const userId = get().profile.id;
        if (userId && targetProj) {
          syncProjectChunkToVectorDB(userId, targetProj).catch(() => {});
        }
        notifyCrossTabSync('projects', userId || undefined, 'project-updated');
      },

      removeProject: async (id) => {
        const res = await fetch(`/api/student/projects?id=${encodeURIComponent(id)}`, {
          method: 'DELETE',
          credentials: 'same-origin',
        });
        const payload = await res.json().catch(() => ({}));
        if (!res.ok) {
          throw new Error(payload.error || 'Failed to delete project');
        }
        set((state) => ({ projects: state.projects.filter((p) => p.id !== id) }));
        const userId = get().profile.id;
        if (userId) {
          deleteFromVectorDB(userId, 'project', id).catch(() => {});
        }
        notifyCrossTabSync('projects', userId || undefined, 'project-deleted');
      },

      addAchievement: async (achievement) => {
        const current = get().profile.achievements || [];
        const newItem: AchievementItem = {
          id: typeof crypto !== 'undefined' && crypto.randomUUID ? crypto.randomUUID() : `ach-${Date.now()}`,
          ...achievement,
        };
        const next = [newItem, ...current];
        await get().updateProfile({ achievements: next });
      },

      removeAchievement: async (id) => {
        const current = get().profile.achievements || [];
        const next = current.filter((a) => a.id !== id);
        await get().updateProfile({ achievements: next });
      },

      addAssignment: async (assignment) => {
        const res = await fetch('/api/student/assignments', {
          method: 'POST',
          credentials: 'same-origin',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            weekNumber: assignment.weekNumber ?? 1,
            title: assignment.title,
            description: assignment.description ?? '',
            category: assignment.module ?? 'General',
            dueDate: assignment.dueDate ?? null,
          }),
        });
        const payload = await res.json().catch(() => ({}));
        if (!res.ok || !payload.assignment) {
          throw new Error(payload.error || 'Failed to create weekly assignment');
        }
        const saved: WeeklyAssignmentItem = {
          id: payload.assignment.id,
          userId: payload.assignment.userId,
          weekNumber: payload.assignment.weekNumber,
          title: payload.assignment.title,
          description: payload.assignment.description,
          module: payload.assignment.category,
          dueDate: payload.assignment.dueDate,
          status: payload.assignment.status,
          completedAt: payload.assignment.completedAt,
          updatedAt: payload.assignment.updatedAt,
        };
        set((state) => ({
          weeklyAssignments: [saved, ...state.weeklyAssignments.filter((a) => a.id !== saved.id)],
        }));
        notifyCrossTabSync('assignments', get().profile.id || undefined, 'assignment-added');
      },

      updateAssignment: async (id, patch) => {
        const res = await fetch('/api/student/assignments', {
          method: 'PATCH',
          credentials: 'same-origin',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            id,
            weekNumber: patch.weekNumber,
            title: patch.title,
            description: patch.description,
            category: patch.module,
            status: patch.status,
            dueDate: patch.dueDate,
          }),
        });
        const payload = await res.json().catch(() => ({}));
        if (!res.ok || !payload.assignment) {
          throw new Error(payload.error || 'Failed to update weekly assignment');
        }
        set((state) => ({
          weeklyAssignments: state.weeklyAssignments.map((a) =>
            a.id === id
              ? {
                  ...a,
                  ...patch,
                  status: payload.assignment.status,
                  completedAt: payload.assignment.completedAt,
                  updatedAt: payload.assignment.updatedAt,
                }
              : a
          ),
        }));
        notifyCrossTabSync('assignments', get().profile.id || undefined, 'assignment-updated');
      },

      removeAssignment: async (id) => {
        const res = await fetch(`/api/student/assignments?id=${encodeURIComponent(id)}`, {
          method: 'DELETE',
          credentials: 'same-origin',
        });
        const payload = await res.json().catch(() => ({}));
        if (!res.ok) {
          throw new Error(payload.error || 'Failed to delete weekly assignment');
        }
        set((state) => ({
          weeklyAssignments: state.weeklyAssignments.filter((a) => a.id !== id),
        }));
        notifyCrossTabSync('assignments', get().profile.id || undefined, 'assignment-deleted');
      },

      addEducation: async (edu) => {
        const supabase = createClient();
        const { data: { user } } = await supabase.auth.getUser();
        if (!user) return;

        const { data, error } = await supabase
          .from('education')
          .insert({
            user_id: user.id,
            institution: edu.institution,
            degree: edu.degree,
            field_of_study: edu.fieldOfStudy,
            start_year: edu.startYear,
            end_year: edu.endYear,
            cgpa: edu.cgpa,
            verification_status: edu.verificationStatus || 'Unverified',
          })
          .select()
          .single();

        if (data && !error) {
          set((state) => ({
            education: [
              ...state.education,
              {
                id: data.id,
                institution: data.institution,
                degree: data.degree,
                fieldOfStudy: data.field_of_study,
                startYear: data.start_year || 0,
                endYear: data.end_year || 0,
                cgpa: data.cgpa || 0,
                verificationStatus: (data.verification_status || 'Unverified') as VerificationStatus,
              },
            ],
          }));
          notifyCrossTabSync('profile', user.id, 'education-added');
        }
      },

      addExperience: async (exp) => {
        const supabase = createClient();
        const { data: { user } } = await supabase.auth.getUser();
        if (!user) return;

        const { data, error } = await supabase
          .from('experiences')
          .insert({
            user_id: user.id,
            company: exp.company,
            role: exp.role,
            location: exp.location,
            start_date: exp.startDate,
            end_date: exp.endDate,
            is_current: exp.isCurrent,
            description: exp.description,
            achievements: exp.achievements,
            verification_status: exp.verificationStatus || 'Unverified',
          })
          .select()
          .single();

        if (data && !error) {
          const newExp: ExperienceItem = {
            id: data.id,
            company: data.company,
            role: data.role,
            location: data.location || '',
            startDate: data.start_date,
            endDate: data.end_date,
            isCurrent: data.is_current || false,
            description: data.description || '',
            achievements: data.achievements || [],
            verificationStatus: (data.verification_status || 'Unverified') as VerificationStatus,
          };
          set((state) => ({
            experiences: [...state.experiences, newExp],
          }));
          syncExperienceChunkToVectorDB(user.id, newExp).catch(() => {});
          notifyCrossTabSync('profile', user.id, 'experience-added');
        }
      },

      addCertification: async (cert) => {
        const supabase = createClient();
        const { data: { user } } = await supabase.auth.getUser();
        if (!user) return;

        const { data, error } = await supabase
          .from('certifications')
          .insert({
            user_id: user.id,
            name: cert.name,
            issuer: cert.issuer,
            issue_date: cert.issueDate,
            credential_url: cert.credentialUrl,
            verification_status: cert.verificationStatus || 'Unverified',
          })
          .select()
          .single();

        if (data && !error) {
          const newCert: CertificationItem = {
            id: data.id,
            name: data.name,
            issuer: data.issuer,
            issueDate: data.issue_date,
            credentialUrl: data.credential_url,
            verificationStatus: (data.verification_status || 'Unverified') as VerificationStatus,
          };
          set((state) => ({
            certifications: [...state.certifications, newCert],
          }));
          syncCertificationChunkToVectorDB(user.id, newCert).catch(() => {});
          notifyCrossTabSync('profile', user.id, 'certification-added');
        }
      },

      removeCertification: async (id) => {
        try {
          const supabase = createClient();
          await supabase.from('certifications').delete().eq('id', id);
        } catch {}
        set((state) => ({
          certifications: state.certifications.filter((c) => c.id !== id),
        }));
        notifyCrossTabSync('profile', get().profile.id || undefined, 'certification-removed');
      },

      addDocument: async (doc) => {
        const supabase = createClient();
        const { data: { user } } = await supabase.auth.getUser();
        if (!user) return;

        const { error } = await supabase.from('documents').insert({
          id: doc.id,
          user_id: user.id,
          file_name: doc.fileName,
          file_url: doc.fileUrl,
          doc_type: doc.docType,
          status: doc.status,
        });

        if (!error) {
          set((state) => ({ documents: [doc, ...state.documents] }));
          notifyCrossTabSync('profile', user.id, 'document-added');
        }
      },

      updateDocumentStatus: async (id, status) => {
        const supabase = createClient();
        await supabase.from('documents').update({ status }).eq('id', id);
        set((state) => ({
          documents: state.documents.map((d) => (d.id === id ? { ...d, status } : d)),
        }));
      },

      confirmExtractedData: async (docId) => {
        const supabase = createClient();
        await supabase.from('documents').update({ status: 'Confirmed' }).eq('id', docId);
        set((state) => ({
          documents: state.documents.map((d) => (d.id === docId ? { ...d, status: 'Confirmed' as const } : d)),
        }));
      },

      syncWithSupabase: async () => {
        try {
          const res = await fetch('/api/student/sync', {
            credentials: 'same-origin',
            cache: 'no-store',
          });

          if (res.status === 401) {
            get().resetForUserSwitch();
            return;
          }
          if (!res.ok) return;

          const data = await res.json();
          const currentId = get().profile.id;
          const incomingId = String(data.userId || '');
          const p = (data.profile || {}) as Record<string, any>;

          const nextSkills: SkillItem[] = Array.isArray(data.skills)
            ? data.skills.map((s: any) => ({
                id: String(s.id),
                name: String(s.name),
                category: (s.category || 'Technical') as SkillItem['category'],
                proficiency: (s.proficiency || 'Intermediate') as SkillItem['proficiency'],
                verificationStatus: (s.verification_status || s.verificationStatus || 'Unverified') as VerificationStatus,
              }))
            : currentId && currentId !== incomingId
              ? []
              : get().skills;

          const nextProjects: ProjectItem[] = Array.isArray(data.projects)
            ? data.projects.map((proj: any) => ({
                id: String(proj.id),
                title: String(proj.title || ''),
                description: String(proj.description || ''),
                techStack: Array.isArray(proj.tech_stack)
                  ? proj.tech_stack
                  : typeof proj.tech_stack === 'string'
                    ? (() => { try { return JSON.parse(proj.tech_stack); } catch { return []; } })()
                    : Array.isArray(proj.techStack)
                      ? proj.techStack
                      : [],
                architectureSummary: proj.architecture_summary || proj.architectureSummary || '',
                studentContribution: proj.student_contribution || proj.studentContribution || '',
                githubUrl: proj.github_url || proj.githubUrl || '',
                liveUrl: proj.live_url || proj.liveUrl || '',
                keyChallenges: proj.key_challenges || [],
                verificationStatus: (proj.verification_status || proj.verificationStatus || 'Unverified') as VerificationStatus,
              }))
            : currentId && currentId !== incomingId
              ? []
              : get().projects;

          const nextAssignments: WeeklyAssignmentItem[] = Array.isArray(data.assignments)
            ? data.assignments.map((a: any) => ({
                id: String(a.id),
                userId: String(a.user_id || a.userId || incomingId),
                weekNumber: Number(a.week_number ?? a.weekNumber ?? 1),
                title: String(a.title || ''),
                description: String(a.description || ''),
                module: String(a.category || a.module || 'General'),
                dueDate: a.due_date ?? a.dueDate ?? null,
                status: (a.status || 'pending') as WeeklyAssignmentItem['status'],
                completedAt: a.completed_at ?? a.completedAt ?? null,
                updatedAt: String(a.updated_at || a.updatedAt || ''),
              }))
            : [];

          const nextProfile: StudentProfile = {
            id: incomingId || p.id || '',
            email: p.email || '',
            fullName: p.full_name || p.fullName || '',
            role: (p.role || 'student') as StudentProfile['role'],
            college: p.college || '',
            branch: p.branch || '',
            year: p.year ?? 4,
            location: p.location || '',
            phone: p.phone || '',
            graduationYear: p.graduation_year || p.graduationYear || 2026,
            cgpa: p.cgpa ?? 0,
            githubUrl: p.github_url || p.githubUrl || '',
            linkedInUrl: p.linkedin_url || p.linkedInUrl || '',
            portfolioUrl: p.portfolio_url || p.portfolioUrl || '',
            targetRole: p.target_role || p.targetRole || 'Software Developer',
            targetRoles: p.target_roles || p.targetRoles || ['Software Developer'],
            targetCompanies: p.target_companies || p.targetCompanies || [],
            preferredLocations: p.preferred_locations || p.preferredLocations || [],
            achievements: Array.isArray(p.achievements) ? p.achievements : [],
            readinessScore: p.readiness_score ?? p.readinessScore ?? 0,
            profileCompletionPercentage:
              p.profile_completion_percentage ??
              p.profileCompletionPercentage ??
              computeProfileCompletion(
                {
                  ...defaultProfile,
                  id: incomingId,
                  email: p.email || '',
                  fullName: p.full_name || p.fullName || '',
                  branch: p.branch || '',
                  cgpa: p.cgpa ?? 0,
                  targetRole: p.target_role || p.targetRole || '',
                },
                nextSkills.length,
                Array.isArray(data.education) ? data.education.length : 0,
                nextProjects.length
              ),
            verificationStatus: (p.verification_status || 'Unverified') as VerificationStatus,
          };

          const statePatch: Partial<ProfileState> = {
            profile: nextProfile,
            skills: nextSkills,
            projects: nextProjects,
            weeklyAssignments: nextAssignments,
            lastSyncedAt: data.fetchedAt || new Date().toISOString(),
          };

          if (Array.isArray(data.education)) {
            statePatch.education = data.education.map((e: any) => ({
              id: e.id,
              institution: e.institution,
              degree: e.degree,
              fieldOfStudy: e.field_of_study,
              startYear: e.start_year || 0,
              endYear: e.end_year || 0,
              cgpa: e.cgpa || 0,
              verificationStatus: (e.verification_status || 'Unverified') as VerificationStatus,
            }));
          }

          if (Array.isArray(data.experiences)) {
            statePatch.experiences = data.experiences.map((e: any) => ({
              id: e.id,
              company: e.company,
              role: e.role,
              location: e.location || '',
              startDate: e.start_date,
              endDate: e.end_date,
              isCurrent: e.is_current || false,
              description: e.description || '',
              achievements: e.achievements || [],
              verificationStatus: (e.verification_status || 'Unverified') as VerificationStatus,
            }));
          }

          if (Array.isArray(data.certifications)) {
            statePatch.certifications = data.certifications.map((c: any) => ({
              id: c.id,
              name: c.name,
              issuer: c.issuer,
              issueDate: c.issue_date,
              credentialUrl: c.credential_url,
              verificationStatus: (c.verification_status || 'Unverified') as VerificationStatus,
            }));
          }

          // Also refresh documents when Supabase session exists
          try {
            const supabase = createClient();
            const { data: { user } } = await supabase.auth.getUser();
            if (user) {
              const { data: docs } = await supabase.from('documents').select('*').eq('user_id', user.id);
              if (docs) {
                statePatch.documents = docs.map((d: any) => ({
                  id: d.id,
                  fileName: d.file_name,
                  fileUrl: d.file_url,
                  docType: d.doc_type as DocumentRecord['docType'],
                  status: d.status as DocumentRecord['status'],
                  createdAt: d.created_at,
                }));
              }
            } else if (currentId && currentId !== incomingId) {
              statePatch.documents = [];
            }
          } catch {}

          set(statePatch as Partial<ProfileState>);
        } catch (error) {
          console.error('Failed to sync student state:', error);
        }
      },

      syncVectorKnowledgeBase: async () => {
        const state = get();
        const supabase = createClient();
        const { data: { user } } = await supabase.auth.getUser();
        if (!user) return { total: 0, synced: 0 };
        return await syncEntireProfileToVectorDB(user.id, {
          profile: state.profile,
          skills: state.skills,
          projects: state.projects,
          experiences: state.experiences,
        });
      },
    }),
    {
      name: 'careerpilot-profile-store-v2',
      version: 3,
      migrate: (persistedState: any) => {
        if (!persistedState || typeof persistedState !== 'object') return persistedState;
        return {
          ...persistedState,
          weeklyAssignments: Array.isArray(persistedState.weeklyAssignments)
            ? persistedState.weeklyAssignments
            : [],
        };
      },
      storage: createJSONStorage(() =>
        typeof window !== 'undefined'
          ? localStorage
          : {
              getItem: () => null,
              setItem: () => {},
              removeItem: () => {},
            }
      ),
    }
  )
);
