'use client';

import { useState, useEffect, useCallback } from 'react';
import { 
  CheckCircle2, MapPin, Phone, Mail, Upload,
  Briefcase, GraduationCap, Award,
  Sparkles, Edit3, X, Target, FolderGit2, Trash2, Plus, BookOpen
} from 'lucide-react';
import Link from 'next/link';
import { useProfileStore } from '@/store/useProfileStore';
import { useRealtimeSync } from '@/lib/realtime/useRealtimeSync';

function VerifiedBadge() {
  return (
    <span className="flex items-center gap-1 text-[10px] font-black text-emerald-600 bg-emerald-50 dark:bg-emerald-950/40 px-2 py-0.5 rounded uppercase tracking-widest border border-emerald-200 dark:border-emerald-800">
      <CheckCircle2 className="h-3 w-3" /> Verified
    </span>
  );
}

function SkillPill({ name, verified, onRemove }: { name: string; verified?: boolean; onRemove?: () => void }) {
  return (
    <div className="flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-slate-900 dark:bg-slate-800 text-white text-[10px] font-bold shadow-sm">
      {name} {verified && <CheckCircle2 className="h-3 w-3 text-emerald-400" />}
      {onRemove && (
        <button
          type="button"
          onClick={onRemove}
          aria-label={`Remove skill ${name}`}
          className="ml-0.5 text-slate-400 hover:text-rose-300"
        >
          <X className="h-3 w-3" />
        </button>
      )}
    </div>
  );
}

const BRANCHES = [
  'Computer Science & Engineering',
  'Information Science & Engineering',
  'Artificial Intelligence & Machine Learning',
  'Electronics & Communication Engineering',
  'Electrical & Electronics Engineering',
  'Mechanical Engineering',
  'Civil Engineering',
];

export default function ProfilePage() {
  const {
    profile,
    skills,
    projects,
    weeklyAssignments,
    updateProfile,
    addSkill,
    removeSkill,
    addProject,
    updateProject,
    removeProject,
    addAchievement,
    removeAchievement,
    addAssignment,
    updateAssignment,
    removeAssignment,
    syncWithSupabase,
  } = useProfileStore();

  const [isEditModalOpen, setIsEditModalOpen] = useState(false);
  const [editName, setEditName] = useState(profile.fullName || '');
  const [editBranch, setEditBranch] = useState(profile.branch || 'Computer Science & Engineering');
  const [editYear, setEditYear] = useState(profile.year || 4);
  const [editCgpa, setEditCgpa] = useState(profile.cgpa ? String(profile.cgpa) : '8.5');
  const [editTargetRole, setEditTargetRole] = useState(profile.targetRole || 'Software Developer');
  const [editPhone, setEditPhone] = useState(profile.phone || '');
  const [editLocation, setEditLocation] = useState(profile.location || 'Shivamogga, India');
  const [newSkillName, setNewSkillName] = useState('');

  // Project CRUD state
  const [projTitle, setProjTitle] = useState('');
  const [projDesc, setProjDesc] = useState('');
  const [projTech, setProjTech] = useState('');
  const [editingProjId, setEditingProjId] = useState<string | null>(null);

  // Weekly Assignment CRUD state
  const [assignTitle, setAssignTitle] = useState('');
  const [assignWeek, setAssignWeek] = useState(1);
  const [assignDesc, setAssignDesc] = useState('');

  // Achievement CRUD state
  const [achTitle, setAchTitle] = useState('');
  const [achIssuer, setAchIssuer] = useState('');
  const [statusMessage, setStatusMessage] = useState<string | null>(null);

  useEffect(() => {
    setEditName(profile.fullName || '');
    setEditBranch(profile.branch || 'Computer Science & Engineering');
    setEditYear(profile.year || 4);
    setEditCgpa(profile.cgpa ? String(profile.cgpa) : '8.5');
    setEditTargetRole(profile.targetRole || 'Software Developer');
    setEditPhone(profile.phone || '');
    setEditLocation(profile.location || 'Shivamogga, India');
  }, [profile]);

  const handleRealtimeProfileSync = useCallback(async () => {
    await syncWithSupabase();
  }, [syncWithSupabase]);

  useRealtimeSync({
    channelKey: 'student-profile',
    tables: ['profiles', 'projects', 'weekly_assignments', 'skills', 'certifications'],
    topics: ['profile', 'projects', 'assignments', 'all'],
    onSync: handleRealtimeProfileSync,
    fallbackIntervalMs: 3000,
    debounceMs: 300,
  });

  const initials = (profile.fullName || 'Student User')
    .split(' ')
    .map((n) => n[0])
    .slice(0, 2)
    .join('')
    .toUpperCase();

  const technicalSkills = skills.filter((s) => s.category === 'Technical');
  const frameworkSkills = skills.filter((s) => s.category === 'Framework');
  const toolSkills = skills.filter((s) => s.category === 'Tool');
  const softSkills = skills.filter((s) => s.category === 'Soft');

  const completionScore = profile.profileCompletionPercentage || 75;

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await updateProfile({
        fullName: editName.trim() || profile.fullName || 'Student',
        branch: editBranch,
        year: Number(editYear),
        cgpa: parseFloat(editCgpa) || 8.0,
        targetRole: editTargetRole.trim() || 'Software Developer',
        phone: editPhone,
        location: editLocation,
      });
      setStatusMessage('Profile changes saved and synced.');
      setIsEditModalOpen(false);
    } catch (err) {
      setStatusMessage(err instanceof Error ? err.message : 'Failed to save profile changes');
    }
  };

  const handleAddQuickSkill = async (e: React.KeyboardEvent) => {
    if (e.key === 'Enter' && newSkillName.trim()) {
      e.preventDefault();
      await addSkill({
        name: newSkillName.trim(),
        category: 'Technical',
        proficiency: 'Intermediate',
        verificationStatus: 'Verified',
      });
      setNewSkillName('');
    }
  };

  const handleSaveProject = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!projTitle.trim() || !projDesc.trim()) return;
    const techList = projTech
      .split(',')
      .map((t) => t.trim())
      .filter(Boolean);
    try {
      if (editingProjId) {
        await updateProject(editingProjId, {
          title: projTitle.trim(),
          description: projDesc.trim(),
          techStack: techList,
        });
        setStatusMessage('Project updated and synced.');
      } else {
        await addProject({
          title: projTitle.trim(),
          description: projDesc.trim(),
          techStack: techList,
          verificationStatus: 'Unverified',
        });
        setStatusMessage('Project added and synced.');
      }
      setProjTitle('');
      setProjDesc('');
      setProjTech('');
      setEditingProjId(null);
    } catch (err) {
      setStatusMessage(err instanceof Error ? err.message : 'Project save failed');
    }
  };

  const handleAddAssignment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!assignTitle.trim()) return;
    try {
      await addAssignment({
        weekNumber: Number(assignWeek) || 1,
        title: assignTitle.trim(),
        description: assignDesc.trim(),
        module: profile.targetRole || 'General',
      });
      setAssignTitle('');
      setAssignDesc('');
      setStatusMessage('Weekly assignment added and synced.');
    } catch (err) {
      setStatusMessage(err instanceof Error ? err.message : 'Failed to create weekly assignment');
    }
  };

  const handleAddAchievement = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!achTitle.trim()) return;
    await addAchievement({
      title: achTitle.trim(),
      issuer: achIssuer.trim() || undefined,
    });
    setAchTitle('');
    setAchIssuer('');
    setStatusMessage('Achievement saved and synced.');
  };

  return (
    <div className="max-w-[1100px] mx-auto space-y-6 pb-16 animate-fade-in-up font-sans">
      
      {/* Top Header Card */}
      <div className="bg-[#111113] rounded-3xl p-6 sm:p-8 text-white shadow-xl relative overflow-hidden border border-slate-800">
        <div className="flex flex-col md:flex-row justify-between gap-6 relative z-10 mb-6">
          <div className="flex gap-6 items-start">
            <div className="h-20 w-20 rounded-2xl bg-blue-600/30 border-2 border-blue-500/50 flex items-center justify-center text-2xl font-black text-blue-300 shrink-0 shadow-inner">
              {initials}
            </div>
            <div className="space-y-2">
              <div className="flex flex-wrap items-center gap-3">
                <h1 className="text-2xl md:text-3xl font-black tracking-tight">
                  {profile.fullName || 'Student Career Profile'}
                </h1>
                <span className="text-[10px] font-bold px-2.5 py-1 rounded-full bg-blue-500/20 text-blue-300 tracking-widest uppercase border border-blue-500/30">
                  Target: {profile.targetRole || 'Software Developer'}
                </span>
                <span className="text-[10px] font-extrabold px-2 py-0.5 rounded bg-emerald-500/20 text-emerald-300 border border-emerald-500/30 uppercase">
                  {profile.role === 'admin' ? 'Placement Admin (TPO)' : 'Engineering Student'}
                </span>
              </div>

              <div className="text-xs text-slate-300 font-medium">
                <span>{profile.branch || 'Computer Science & Engineering'}</span> • <span>Year {profile.year || 4}</span> • <span className="text-emerald-400 font-bold">{profile.cgpa || 8.5} CGPA</span>
              </div>
              
              <div className="flex flex-wrap items-center gap-4 text-xs font-semibold text-slate-400">
                {profile.email && (
                  <span className="flex items-center gap-1.5"><Mail className="h-3.5 w-3.5" /> {profile.email}</span>
                )}
                {profile.phone && (
                  <span className="flex items-center gap-1.5"><Phone className="h-3.5 w-3.5" /> {profile.phone}</span>
                )}
                <span className="flex items-center gap-1.5"><MapPin className="h-3.5 w-3.5" /> {profile.location || 'PESITM Shivamogga'}</span>
              </div>

              <div className="flex items-center gap-3 pt-2">
                <button
                  onClick={() => setIsEditModalOpen(true)}
                  className="px-3.5 py-1.5 rounded-xl bg-blue-600 hover:bg-blue-500 text-white text-xs font-bold flex items-center gap-1.5 shadow-md shadow-blue-600/30 transition-all active:scale-95"
                >
                  <Edit3 className="h-3.5 w-3.5" /> Edit Profile
                </button>
                <Link
                  href="/documents"
                  className="px-3.5 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-bold flex items-center gap-1.5 border border-slate-700 transition-colors"
                >
                  <Upload className="h-3.5 w-3.5" /> Upload Credentials
                </Link>
              </div>
            </div>
          </div>

          {/* Readiness & Completion Widgets */}
          <div className="flex flex-col gap-3 shrink-0">
            {/* Profile Completion Bar */}
            <div className="bg-slate-900 border border-slate-800 rounded-2xl p-4 w-full md:w-64 space-y-2">
              <div className="flex items-center justify-between text-xs font-bold">
                <span className="text-slate-300">Profile Completion</span>
                <span className="text-emerald-400 tabular-nums">{completionScore}%</span>
              </div>
              <div className="w-full bg-slate-800 h-2 rounded-full overflow-hidden">
                <div
                  className="bg-gradient-to-r from-blue-500 to-emerald-400 h-full rounded-full transition-all duration-300"
                  style={{ width: `${completionScore}%` }}
                />
              </div>
              <p className="text-[10px] text-slate-400">
                {completionScore >= 80 ? 'Placement Drive Ready' : 'Add skills & CGPA to reach 100%'}
              </p>
            </div>

            {/* Overall Placement Readiness */}
            <div className="bg-white text-slate-900 rounded-2xl p-4 flex items-center gap-3 shadow-lg w-full md:w-64">
              <div className="h-10 w-10 rounded-full border-4 border-blue-500 flex items-center justify-center shrink-0">
                <span className="text-xs font-black text-slate-900">{profile.readinessScore || 78}%</span>
              </div>
              <div>
                <p className="text-[10px] font-black text-blue-700 uppercase tracking-wider">Placement Readiness</p>
                <p className="text-[10px] font-bold text-slate-500">{skills.length} Skills • {projects.length} Projects</p>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Academics & Branch Overview */}
      <div className="bg-white rounded-3xl border border-slate-200 shadow-sm p-6 sm:p-8 space-y-6">
        <div className="flex items-center justify-between border-b border-slate-100 pb-4">
          <h2 className="text-base font-black text-slate-900 flex items-center gap-2">
            <GraduationCap className="h-5 w-5 text-blue-600" /> Academic & Placement Standing
          </h2>
          <span className="text-xs font-bold text-slate-400">PESITM Shivamogga</span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div className="bg-slate-50 rounded-2xl p-4 border border-slate-200">
            <span className="text-[10px] uppercase font-bold text-slate-400 tracking-wider">Branch</span>
            <p className="text-sm font-black text-slate-900 mt-1">{profile.branch || 'Computer Science & Engineering'}</p>
          </div>
          <div className="bg-slate-50 rounded-2xl p-4 border border-slate-200">
            <span className="text-[10px] uppercase font-bold text-slate-400 tracking-wider">Year of Study</span>
            <p className="text-sm font-black text-slate-900 mt-1">Year {profile.year || 4} (Final Year)</p>
          </div>
          <div className="bg-slate-50 rounded-2xl p-4 border border-slate-200">
            <span className="text-[10px] uppercase font-bold text-slate-400 tracking-wider">Current CGPA</span>
            <p className="text-sm font-black text-emerald-600 mt-1">{profile.cgpa || 8.5} / 10.0</p>
          </div>
        </div>
      </div>

      {/* Skills & Competencies */}
      <div className="bg-white rounded-3xl border border-slate-200 shadow-sm p-6 sm:p-8 space-y-6">
        <div className="flex items-center justify-between border-b border-slate-100 pb-4">
          <h2 className="text-base font-black text-slate-900 flex items-center gap-2">
            <Sparkles className="h-5 w-5 text-blue-600" /> Verified Skills &amp; Competencies
          </h2>
          <span className="text-xs font-bold text-slate-400">{skills.length} Verified Skills</span>
        </div>

        {/* Quick Add Skill Input */}
        <div className="flex gap-2">
          <input
            type="text"
            value={newSkillName}
            onChange={(e) => setNewSkillName(e.target.value)}
            onKeyDown={handleAddQuickSkill}
            placeholder="Type skill & press Enter (e.g. Docker, Python, System Design)..."
            className="flex-1 bg-slate-50 border border-slate-200 rounded-xl px-4 py-2.5 text-xs text-slate-800 placeholder:text-slate-400 focus:outline-none focus:border-blue-500 font-medium"
          />
        </div>

        {skills.length === 0 ? (
          <p className="text-xs text-slate-500 py-4">No skills added yet. Type a skill above or complete onboarding.</p>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {technicalSkills.length > 0 && (
              <div className="bg-slate-50 rounded-2xl border border-slate-200 p-5">
                <h3 className="text-[10px] font-black text-slate-500 uppercase tracking-widest mb-3">TECHNICAL & LANGUAGES</h3>
                <div className="flex flex-wrap gap-2">
                  {technicalSkills.map((s) => (
                    <SkillPill key={s.id} name={s.name} verified={s.verificationStatus === 'Verified'} onRemove={() => removeSkill(s.id)} />
                  ))}
                </div>
              </div>
            )}
            {frameworkSkills.length > 0 && (
              <div className="bg-slate-50 rounded-2xl border border-slate-200 p-5">
                <h3 className="text-[10px] font-black text-slate-500 uppercase tracking-widest mb-3">FRAMEWORKS & LIBRARIES</h3>
                <div className="flex flex-wrap gap-2">
                  {frameworkSkills.map((s) => (
                    <SkillPill key={s.id} name={s.name} verified={s.verificationStatus === 'Verified'} />
                  ))}
                </div>
              </div>
            )}
            {toolSkills.length > 0 && (
              <div className="bg-slate-50 rounded-2xl border border-slate-200 p-5">
                <h3 className="text-[10px] font-black text-slate-500 uppercase tracking-widest mb-3">TOOLS & PLATFORMS</h3>
                <div className="flex flex-wrap gap-2">
                  {toolSkills.map((s) => (
                    <SkillPill key={s.id} name={s.name} verified={s.verificationStatus === 'Verified'} />
                  ))}
                </div>
              </div>
            )}
            {softSkills.length > 0 && (
              <div className="bg-slate-50 rounded-2xl border border-slate-200 p-5">
                <h3 className="text-[10px] font-black text-slate-500 uppercase tracking-widest mb-3">SOFT & INTERPERSONAL</h3>
                <div className="flex flex-wrap gap-2">
                  {softSkills.map((s) => (
                    <SkillPill key={s.id} name={s.name} verified={s.verificationStatus === 'Verified'} />
                  ))}
                </div>
              </div>
            )}
          </div>
        )}
      </div>

      {/* Target Companies & Roles */}
      <div className="bg-white rounded-3xl border border-slate-200 shadow-sm p-6 sm:p-8 space-y-4">
        <h2 className="text-base font-black text-slate-900 flex items-center gap-2 border-b border-slate-100 pb-3">
          <Target className="h-5 w-5 text-blue-600" /> Target Roles & Dream Companies
        </h2>
        
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <span className="text-[10px] uppercase font-bold text-slate-400 tracking-wider">Aspirations</span>
            <div className="flex flex-wrap gap-2 mt-2">
              {(profile.targetRoles && profile.targetRoles.length > 0 ? profile.targetRoles : [profile.targetRole || 'Software Developer']).map((r) => (
                <span key={r} className="px-3 py-1.5 rounded-xl bg-blue-50 text-blue-700 font-bold text-xs border border-blue-200">
                  {r}
                </span>
              ))}
            </div>
          </div>

          <div>
            <span className="text-[10px] uppercase font-bold text-slate-400 tracking-wider">Target Companies</span>
            <div className="flex flex-wrap gap-2 mt-2">
              {(profile.targetCompanies && profile.targetCompanies.length > 0 ? profile.targetCompanies : ['Google', 'Microsoft', 'Infosys']).map((c) => (
                <span key={c} className="px-3 py-1.5 rounded-xl bg-emerald-50 text-emerald-700 font-bold text-xs border border-emerald-200">
                  {c}
                </span>
              ))}
            </div>
          </div>
        </div>
      </div>

      {statusMessage && (
        <div className="rounded-xl border border-blue-200 bg-blue-50 px-4 py-2.5 text-xs font-bold text-blue-800 flex items-center justify-between">
          <span>{statusMessage}</span>
          <button type="button" onClick={() => setStatusMessage(null)} className="text-blue-600 hover:underline">
            Dismiss
          </button>
        </div>
      )}

      {/* Projects Section (Full CRUD synced across Admin / DPO / Faculty) */}
      <div className="bg-white rounded-3xl border border-slate-200 shadow-sm p-6 sm:p-8 space-y-5">
        <div className="flex items-center justify-between border-b border-slate-100 pb-4">
          <h2 className="text-base font-black text-slate-900 flex items-center gap-2">
            <FolderGit2 className="h-5 w-5 text-violet-600" /> Projects Portfolio ({projects.length})
          </h2>
        </div>

        <form onSubmit={handleSaveProject} className="grid grid-cols-1 md:grid-cols-3 gap-3 text-xs">
          <input
            type="text"
            value={projTitle}
            onChange={(e) => setProjTitle(e.target.value)}
            placeholder="Project title..."
            required
            className="bg-slate-50 border border-slate-200 rounded-xl px-3.5 py-2.5 text-slate-900 font-medium"
          />
          <input
            type="text"
            value={projDesc}
            onChange={(e) => setProjDesc(e.target.value)}
            placeholder="Short summary..."
            required
            className="bg-slate-50 border border-slate-200 rounded-xl px-3.5 py-2.5 text-slate-900 font-medium"
          />
          <div className="flex gap-2">
            <input
              type="text"
              value={projTech}
              onChange={(e) => setProjTech(e.target.value)}
              placeholder="Tech (React, Node)"
              className="flex-1 bg-slate-50 border border-slate-200 rounded-xl px-3 py-2.5 text-slate-900 font-medium"
            />
            <button
              type="submit"
              className="px-4 py-2.5 rounded-xl bg-violet-600 hover:bg-violet-700 text-white font-bold inline-flex items-center gap-1 shrink-0"
            >
              <Plus className="h-3.5 w-3.5" />
              {editingProjId ? 'Update' : 'Add'}
            </button>
          </div>
        </form>

        {projects.length === 0 ? (
          <p className="text-xs text-slate-500">No projects added yet.</p>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {projects.map((p) => (
              <div key={p.id} className="rounded-2xl border border-slate-200 bg-slate-50 p-4 space-y-2">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <h3 className="text-sm font-extrabold text-slate-900">{p.title}</h3>
                    <p className="text-xs text-slate-600 mt-0.5">{p.description}</p>
                  </div>
                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      onClick={() => {
                        setEditingProjId(p.id);
                        setProjTitle(p.title);
                        setProjDesc(p.description);
                        setProjTech((p.techStack || []).join(', '));
                      }}
                      className="p-1.5 rounded-lg text-slate-500 hover:text-blue-600 hover:bg-white"
                      aria-label={`Edit ${p.title}`}
                    >
                      <Edit3 className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => removeProject(p.id)}
                      className="p-1.5 rounded-lg text-slate-500 hover:text-rose-600 hover:bg-white"
                      aria-label={`Delete ${p.title}`}
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
                {Array.isArray(p.techStack) && p.techStack.length > 0 && (
                  <div className="flex flex-wrap gap-1">
                    {p.techStack.map((t) => (
                      <span key={t} className="px-2 py-0.5 rounded bg-white border border-slate-200 text-[10px] font-bold text-slate-700">
                        {t}
                      </span>
                    ))}
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Weekly Assignments Section */}
      <div className="bg-white rounded-3xl border border-slate-200 shadow-sm p-6 sm:p-8 space-y-5">
        <div className="flex items-center justify-between border-b border-slate-100 pb-4">
          <h2 className="text-base font-black text-slate-900 flex items-center gap-2">
            <BookOpen className="h-5 w-5 text-amber-600" /> Weekly Assignments ({weeklyAssignments.length})
          </h2>
          <span className="text-xs font-bold text-emerald-600">
            {weeklyAssignments.filter((a) => a.status === 'completed').length} / {weeklyAssignments.length} Completed
          </span>
        </div>

        <form onSubmit={handleAddAssignment} className="grid grid-cols-1 md:grid-cols-4 gap-3 text-xs">
          <input
            type="number"
            min={1}
            max={52}
            value={assignWeek}
            onChange={(e) => setAssignWeek(Number(e.target.value))}
            placeholder="Week #"
            className="bg-slate-50 border border-slate-200 rounded-xl px-3.5 py-2.5 text-slate-900 font-bold"
          />
          <input
            type="text"
            value={assignTitle}
            onChange={(e) => setAssignTitle(e.target.value)}
            placeholder="Assignment title..."
            required
            className="md:col-span-2 bg-slate-50 border border-slate-200 rounded-xl px-3.5 py-2.5 text-slate-900 font-medium"
          />
          <div className="flex gap-2">
            <input
              type="text"
              value={assignDesc}
              onChange={(e) => setAssignDesc(e.target.value)}
              placeholder="Notes (optional)"
              className="flex-1 bg-slate-50 border border-slate-200 rounded-xl px-3 py-2.5 text-slate-900 font-medium"
            />
            <button
              type="submit"
              className="px-4 py-2.5 rounded-xl bg-amber-600 hover:bg-amber-700 text-white font-bold inline-flex items-center gap-1 shrink-0"
            >
              <Plus className="h-3.5 w-3.5" /> Add
            </button>
          </div>
        </form>

        {weeklyAssignments.length === 0 ? (
          <p className="text-xs text-slate-500">No weekly assignments logged yet.</p>
        ) : (
          <div className="space-y-2.5">
            {weeklyAssignments.map((a) => (
              <div key={a.id} className="rounded-2xl border border-slate-200 bg-slate-50 px-4 py-3 flex flex-wrap items-center justify-between gap-3">
                <div>
                  <div className="text-xs font-extrabold text-slate-900">
                    Week {a.weekNumber}: {a.title}
                  </div>
                  {a.description && <p className="text-[11px] text-slate-500">{a.description}</p>}
                </div>
                <div className="flex items-center gap-2">
                  <select
                    value={a.status}
                    onChange={(e) =>
                      updateAssignment(a.id, { status: e.target.value as 'pending' | 'in_progress' | 'completed' })
                    }
                    aria-label={`Status for ${a.title}`}
                    className="rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-bold text-slate-700"
                  >
                    <option value="pending">Pending</option>
                    <option value="in_progress">In Progress</option>
                    <option value="completed">Completed</option>
                  </select>
                  <button
                    type="button"
                    onClick={() => removeAssignment(a.id)}
                    className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-white"
                    aria-label={`Delete ${a.title}`}
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Achievements Section */}
      <div className="bg-white rounded-3xl border border-slate-200 shadow-sm p-6 sm:p-8 space-y-5">
        <div className="flex items-center justify-between border-b border-slate-100 pb-4">
          <h2 className="text-base font-black text-slate-900 flex items-center gap-2">
            <Award className="h-5 w-5 text-emerald-600" /> Achievements ({(profile.achievements || []).length})
          </h2>
        </div>

        <form onSubmit={handleAddAchievement} className="grid grid-cols-1 md:grid-cols-3 gap-3 text-xs">
          <input
            type="text"
            value={achTitle}
            onChange={(e) => setAchTitle(e.target.value)}
            placeholder="Achievement title (e.g. SIH Finalist)..."
            required
            className="bg-slate-50 border border-slate-200 rounded-xl px-3.5 py-2.5 text-slate-900 font-medium"
          />
          <input
            type="text"
            value={achIssuer}
            onChange={(e) => setAchIssuer(e.target.value)}
            placeholder="Organization / Issuer..."
            className="bg-slate-50 border border-slate-200 rounded-xl px-3.5 py-2.5 text-slate-900 font-medium"
          />
          <button
            type="submit"
            className="px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold inline-flex items-center justify-center gap-1"
          >
            <Plus className="h-3.5 w-3.5" /> Add Achievement
          </button>
        </form>

        {(profile.achievements || []).length === 0 ? (
          <p className="text-xs text-slate-500">No achievements added yet.</p>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {(profile.achievements || []).map((ach) => (
              <div key={ach.id} className="rounded-2xl border border-emerald-200 bg-emerald-50/40 px-4 py-3 flex items-center justify-between gap-2">
                <div>
                  <div className="text-xs font-extrabold text-slate-900">{ach.title}</div>
                  {ach.issuer && <div className="text-[11px] text-slate-500">{ach.issuer}</div>}
                </div>
                <button
                  type="button"
                  onClick={() => removeAchievement(ach.id)}
                  className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-white"
                  aria-label={`Remove ${ach.title}`}
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Edit Profile Modal */}
      {isEditModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/70 backdrop-blur-sm animate-fade-in">
          <div className="w-full max-w-lg bg-white rounded-3xl shadow-2xl border border-slate-200 p-6 sm:p-8 space-y-5 animate-scale-up">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h3 className="text-lg font-black text-slate-900 flex items-center gap-2">
                <Edit3 className="h-5 w-5 text-blue-600" /> Edit Placement Profile
              </h3>
              <button
                onClick={() => setIsEditModalOpen(false)}
                className="p-1 rounded-lg text-slate-400 hover:text-slate-600 hover:bg-slate-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handleSaveProfile} className="space-y-4 text-xs font-semibold">
              <div>
                <label className="block text-slate-700 mb-1">Full Name</label>
                <input
                  type="text"
                  value={editName}
                  onChange={(e) => setEditName(e.target.value)}
                  required
                  className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3.5 py-2.5 text-slate-900 focus:outline-none focus:border-blue-500"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-slate-700 mb-1">Engineering Branch</label>
                  <select
                    value={editBranch}
                    onChange={(e) => setEditBranch(e.target.value)}
                    className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2.5 text-slate-900 focus:outline-none focus:border-blue-500"
                  >
                    {BRANCHES.map((b) => (
                      <option key={b} value={b}>{b}</option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-slate-700 mb-1">Year of Study</label>
                  <select
                    value={editYear}
                    onChange={(e) => setEditYear(Number(e.target.value))}
                    className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2.5 text-slate-900 focus:outline-none focus:border-blue-500"
                  >
                    <option value={1}>1st Year</option>
                    <option value={2}>2nd Year</option>
                    <option value={3}>3rd Year</option>
                    <option value={4}>4th Year</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-slate-700 mb-1">CGPA (out of 10.0)</label>
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    max="10"
                    value={editCgpa}
                    onChange={(e) => setEditCgpa(e.target.value)}
                    required
                    className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3.5 py-2.5 text-slate-900 focus:outline-none focus:border-blue-500"
                  />
                </div>

                <div>
                  <label className="block text-slate-700 mb-1">Primary Target Role</label>
                  <input
                    type="text"
                    value={editTargetRole}
                    onChange={(e) => setEditTargetRole(e.target.value)}
                    required
                    className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3.5 py-2.5 text-slate-900 focus:outline-none focus:border-blue-500"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-slate-700 mb-1">Phone Number</label>
                  <input
                    type="text"
                    value={editPhone}
                    onChange={(e) => setEditPhone(e.target.value)}
                    placeholder="+91 9876543210"
                    className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3.5 py-2.5 text-slate-900 focus:outline-none focus:border-blue-500"
                  />
                </div>

                <div>
                  <label className="block text-slate-700 mb-1">Campus / Location</label>
                  <input
                    type="text"
                    value={editLocation}
                    onChange={(e) => setEditLocation(e.target.value)}
                    className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3.5 py-2.5 text-slate-900 focus:outline-none focus:border-blue-500"
                  />
                </div>
              </div>

              <div className="flex justify-end gap-2 pt-3 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setIsEditModalOpen(false)}
                  className="px-4 py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-5 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-bold shadow-md shadow-blue-600/20"
                >
                  Save Changes
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

    </div>
  );
}
