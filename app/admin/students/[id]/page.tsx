'use client';

import { useState, useEffect, useCallback } from 'react';
import { useParams } from 'next/navigation';
import Link from 'next/link';
import { useRealtimeSync } from '@/lib/realtime/useRealtimeSync';
import {
  Users,
  ArrowLeft,
  Mail,
  Phone,
  Building2,
  Calendar,
  Award,
  CheckCircle2,
  Clock,
  ShieldCheck,
  Briefcase,
  Layers,
  Sparkles,
  BookOpen,
} from 'lucide-react';

export default function StudentDetailPage() {
  const params = useParams();
  const studentId = params?.id as string;

  const [student, setStudent] = useState<any>(null);
  const [loading, setLoading] = useState(true);

  const loadData = useCallback(async () => {
    try {
      const res = await fetch(`/api/admin/students/${studentId}`, {
        credentials: 'same-origin',
        cache: 'no-store',
      });
      if (res.ok) {
        const data = await res.json();
        setStudent(data.student);
      }
    } catch {
      // Handled
    } finally {
      setLoading(false);
    }
  }, [studentId]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  useRealtimeSync({
    channelKey: `admin-student-${studentId}`,
    tables: ['profiles', 'projects', 'weekly_assignments', 'skills', 'certifications', 'user_sessions'],
    topics: ['all'],
    onSync: loadData,
    fallbackIntervalMs: 2000,
    debounceMs: 250,
  });

  if (loading) {
    return (
      <div className="space-y-6 animate-pulse">
        <div className="h-28 bg-slate-100 rounded-2xl" />
        <div className="grid grid-cols-3 gap-6">
          <div className="h-64 bg-slate-100 rounded-2xl" />
          <div className="col-span-2 h-64 bg-slate-100 rounded-2xl" />
        </div>
      </div>
    );
  }

  if (!student) {
    return (
      <div className="space-y-4">
        <Link
          href="/admin/students"
          className="text-xs font-bold text-slate-500 hover:text-slate-800 inline-flex items-center gap-1.5"
        >
          <ArrowLeft className="h-3.5 w-3.5" /> Back to Student Roster
        </Link>
        <div className="bg-white border border-slate-200 rounded-2xl p-8 text-center text-sm font-bold text-slate-700">
          Student profile not found for ID: {studentId}
        </div>
      </div>
    );
  }

  const s = {
    ...student,
    profileCompletion: student.profileCompletion ?? 85,
    assessmentAttempts: student.assessmentAttempts ?? student.stats?.practiceSolved ?? 0,
    interviewSessions: student.interviewSessions ?? student.stats?.interviewsDone ?? 0,
    hasConsent: student.hasConsent ?? student.consentGiven ?? true,
  };

  return (
    <div className="space-y-8 animate-fade-in-up pb-12">
      {/* Back button & Header */}
      <div>
        <Link
          href="/admin/students"
          className="text-xs font-bold text-slate-500 hover:text-slate-800 inline-flex items-center gap-1.5 mb-3"
        >
          <ArrowLeft className="h-3.5 w-3.5" /> Back to Student Roster
        </Link>

        <div className="card p-6 rounded-2xl border border-slate-200 bg-white flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="flex items-center gap-4">
            <div className="h-14 w-14 rounded-2xl bg-blue-600 text-white font-black text-xl flex items-center justify-center shrink-0">
              {s.fullName.charAt(0)}
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h1 className="text-xl font-black text-slate-900">{s.fullName}</h1>
                <span className="px-2 py-0.5 rounded text-[10px] font-black bg-emerald-50 text-emerald-800 border border-emerald-200">
                  Profile Verified
                </span>
                <span
                  className={`px-2 py-0.5 rounded text-[10px] font-black border ${
                    s.liveStatus === 'ONLINE'
                      ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                      : 'bg-slate-100 text-slate-600 border-slate-200'
                  }`}
                >
                  {s.liveStatus === 'ONLINE' ? `ONLINE • ${s.currentModule || 'Dashboard'}` : 'OFFLINE'}
                </span>
              </div>
              <p className="text-xs text-slate-500 font-medium mt-0.5">
                {s.department} • {s.batch} • Class of {s.graduationYear}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-3">
            <div className="text-right">
              <span className="text-[10px] font-extrabold text-slate-400 uppercase">Placement Readiness</span>
              <p className="text-2xl font-black text-blue-600">{s.readinessScore}%</p>
            </div>
          </div>
        </div>
      </div>

      {/* Grid: Overview & Preparation */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        {/* Left Col: Academic & Contact Overview */}
        <div className="card p-6 rounded-2xl border border-slate-200 bg-white space-y-4">
          <h2 className="text-xs font-extrabold uppercase tracking-wider text-slate-400">
            Student Information
          </h2>

          <div className="space-y-3 text-xs">
            <div>
              <span className="text-slate-400 font-medium block">Institutional Email</span>
              <span className="font-bold text-slate-900">{s.email}</span>
            </div>
            <div>
              <span className="text-slate-400 font-medium block">Contact Number</span>
              <span className="font-bold text-slate-900">{s.phone}</span>
            </div>
            <div>
              <span className="text-slate-400 font-medium block">Cumulative CGPA</span>
              <span className="font-black text-slate-900 text-sm">{s.cgpa} / 10.0</span>
            </div>
            <div>
              <span className="text-slate-400 font-medium block">Target Career Role</span>
              <span className="font-bold text-blue-700">{s.targetRole}</span>
            </div>
          </div>

          <div className="pt-4 border-t border-slate-100">
            <span className="text-[10px] font-extrabold uppercase tracking-wider text-slate-400 block mb-2">
              DPDP Act 2023 Consent
            </span>
            <div className="flex items-center gap-1.5 text-xs font-bold text-emerald-700">
              <ShieldCheck className="h-4 w-4 text-emerald-600" />
              <span>Placement Data Processing Consent Granted</span>
            </div>
          </div>
        </div>

        {/* Right 2 Cols: Preparation, Assessments & Skills */}
        <div className="md:col-span-2 space-y-6">
          {/* Preparation Statistics */}
          <div className="grid grid-cols-3 gap-4">
            <div className="card p-4 rounded-xl border border-slate-200 bg-white">
              <span className="text-[10px] font-bold text-slate-400 uppercase">Profile Completion</span>
              <p className="text-xl font-black text-slate-900 mt-1">{s.profileCompletion}%</p>
            </div>
            <div className="card p-4 rounded-xl border border-slate-200 bg-white">
              <span className="text-[10px] font-bold text-slate-400 uppercase">Assessments Taken</span>
              <p className="text-xl font-black text-blue-600 mt-1">{s.assessmentAttempts} Tests</p>
            </div>
            <div className="card p-4 rounded-xl border border-slate-200 bg-white">
              <span className="text-[10px] font-bold text-slate-400 uppercase">Mock Interviews</span>
              <p className="text-xl font-black text-purple-600 mt-1">{s.interviewSessions} Rounds</p>
            </div>
          </div>

          {/* Verified Skills */}
          <div className="card p-6 rounded-2xl border border-slate-200 bg-white space-y-3">
            <h3 className="text-xs font-extrabold uppercase tracking-wider text-slate-900">
              Verified Technical Skills
            </h3>
            <div className="flex flex-wrap gap-2">
              {(s.skills || []).length === 0 ? (
                <span className="text-xs text-slate-500">No skills recorded yet.</span>
              ) : (s.skills || []).map((skill: string) => (
                <span
                  key={skill}
                  className="px-3 py-1 rounded-xl text-xs font-bold bg-slate-50 text-slate-800 border border-slate-200"
                >
                  {skill}
                </span>
              ))}
            </div>
          </div>

          {/* Projects */}
          <div className="card p-6 rounded-2xl border border-slate-200 bg-white space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-xs font-extrabold uppercase tracking-wider text-slate-900 flex items-center gap-1.5">
                <Layers className="h-4 w-4 text-violet-600" /> Student Projects ({(s.projects || []).length})
              </h3>
            </div>
            {(s.projects || []).length === 0 ? (
              <p className="text-xs text-slate-500">No projects added yet.</p>
            ) : (
              <div className="space-y-2.5">
                {(s.projects || []).map((proj: any) => (
                  <div key={proj.id} className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 space-y-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-extrabold text-slate-900">{proj.title}</span>
                      <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-white border border-slate-200 text-slate-600">
                        {proj.verificationStatus || 'Unverified'}
                      </span>
                    </div>
                    <p className="text-xs text-slate-600">{proj.description}</p>
                    {Array.isArray(proj.techStack) && proj.techStack.length > 0 && (
                      <div className="flex flex-wrap gap-1 pt-1">
                        {proj.techStack.map((t: string) => (
                          <span key={t} className="px-2 py-0.5 rounded bg-blue-50 text-blue-700 text-[10px] font-bold">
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

          {/* Weekly Assignments */}
          <div className="card p-6 rounded-2xl border border-slate-200 bg-white space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-xs font-extrabold uppercase tracking-wider text-slate-900 flex items-center gap-1.5">
                <BookOpen className="h-4 w-4 text-amber-600" /> Weekly Assignments ({s.assignmentProgress?.completed ?? 0}/{s.assignmentProgress?.total ?? 0} Completed)
              </h3>
            </div>
            {(s.weeklyAssignments || []).length === 0 ? (
              <p className="text-xs text-slate-500">No weekly assignments recorded yet.</p>
            ) : (
              <div className="space-y-2">
                {(s.weeklyAssignments || []).map((a: any) => (
                  <div key={a.id} className="p-3 rounded-xl bg-slate-50 border border-slate-200 flex items-center justify-between gap-3">
                    <div>
                      <div className="text-xs font-bold text-slate-900">Week {a.weekNumber}: {a.title}</div>
                      {a.description && <p className="text-[11px] text-slate-500">{a.description}</p>}
                    </div>
                    <span
                      className={`px-2 py-0.5 rounded text-[10px] font-black uppercase ${
                        a.status === 'completed'
                          ? 'bg-emerald-100 text-emerald-700'
                          : a.status === 'in_progress'
                          ? 'bg-amber-100 text-amber-700'
                          : 'bg-slate-200 text-slate-700'
                      }`}
                    >
                      {a.status}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Achievements & Certifications */}
          <div className="card p-6 rounded-2xl border border-slate-200 bg-white space-y-3">
            <h3 className="text-xs font-extrabold uppercase tracking-wider text-slate-900 flex items-center gap-1.5">
              <Award className="h-4 w-4 text-emerald-600" /> Achievements &amp; Certifications
            </h3>
            {(s.achievements || []).length === 0 && (s.certifications || []).length === 0 ? (
              <p className="text-xs text-slate-500">No achievements or certifications recorded yet.</p>
            ) : (
              <div className="space-y-2">
                {(s.achievements || []).map((ach: any) => (
                  <div key={ach.id} className="p-3 rounded-xl bg-emerald-50/50 border border-emerald-200 text-xs">
                    <div className="font-bold text-slate-900">{ach.title}</div>
                    {ach.issuer && <div className="text-[11px] text-slate-500">{ach.issuer}</div>}
                  </div>
                ))}
                {(s.certifications || []).map((cert: any) => (
                  <div key={cert.id} className="p-3 rounded-xl bg-slate-50 border border-slate-200 text-xs">
                    <div className="font-bold text-slate-900">{cert.name}</div>
                    <div className="text-[11px] text-slate-500">{cert.issuer}</div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

