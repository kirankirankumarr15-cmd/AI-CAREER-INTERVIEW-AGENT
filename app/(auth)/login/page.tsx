'use client';

import { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { motion, AnimatePresence } from 'framer-motion';
import { Mail, Lock, GraduationCap, Shield, Loader2 } from 'lucide-react';
import { EASINGS } from '@/lib/motion';
import { createClient } from '@/utils/supabase/client';
import { verifyPassword, registerUser } from '@/lib/auth/userStore';
import { useProfileStore } from '@/store/useProfileStore';
import { getTabSessionId, markTrackedTabLogin, resetTabSessionId } from '@/lib/realtime/sessionClient';

type Tab = 'HOD' | 'STUDENT';
type StaffLoginRole = 'faculty' | 'admin' | 'tpo';

export default function LoginPage() {
  const router = useRouter();
  const supabase = createClient();

  const [activeTab, setActiveTab] = useState<Tab>('STUDENT');
  const [staffRole, setStaffRole] = useState<StaffLoginRole>('faculty');
  const [rememberMe, setRememberMe] = useState(true);
  const [facultyConsent, setFacultyConsent] = useState(true);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  useEffect(() => {
    try {
      const remembered = localStorage.getItem('careerpilot_remembered_login');
      if (remembered) {
        const parsed = JSON.parse(remembered);
        if (parsed.activeTab === 'HOD' || parsed.activeTab === 'STUDENT') setActiveTab(parsed.activeTab);
        if (
          parsed.staffRole === 'faculty' ||
          parsed.staffRole === 'admin' ||
          parsed.staffRole === 'tpo'
        ) {
          setStaffRole(parsed.staffRole);
        }
      }
    } catch {}
  }, []);

  const setSessionCookies = (userId?: string, userEmail?: string, userRole?: string, fullName?: string) => {
    const maxAge = rememberMe ? 2592000 : 604800;
    document.cookie = `careerpilot_session=active; path=/; max-age=${maxAge}; SameSite=Lax`;
    document.cookie = 'careerpilot_staff_demo=; path=/; max-age=0; SameSite=Lax';
    if (userId) {
      document.cookie = `careerpilot_user_id=${encodeURIComponent(userId)}; path=/; max-age=${maxAge}; SameSite=Lax`;
    }
    if (userEmail) {
      document.cookie = `careerpilot_user_email=${encodeURIComponent(userEmail)}; path=/; max-age=${maxAge}; SameSite=Lax`;
    }
    if (userRole) {
      document.cookie = `careerpilot_user_role=${encodeURIComponent(userRole)}; path=/; max-age=${maxAge}; SameSite=Lax`;
    }
    if (fullName) {
      document.cookie = `careerpilot_user_name=${encodeURIComponent(fullName)}; path=/; max-age=${maxAge}; SameSite=Lax`;
    }
    try {
      if (rememberMe && userEmail) {
        localStorage.setItem(
          'careerpilot_remembered_login',
          JSON.stringify({ email: userEmail, activeTab, staffRole })
        );
      } else if (!rememberMe) {
        localStorage.removeItem('careerpilot_remembered_login');
      }
    } catch {}
  };

  const recordLogin = async (loginEmail?: string, currentModule?: string) => {
    try {
      const sessionId = getTabSessionId();
      const key = loginEmail ? `careerpilot_tracked_login_${sessionId}_${loginEmail.toLowerCase()}` : '';
      if (key && sessionStorage.getItem(key)) return;
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 2500);
      const response = await fetch('/api/auth/track-login', {
        method: 'POST',
        credentials: 'same-origin',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ sessionId, currentModule: currentModule || 'Dashboard' }),
        signal: controller.signal,
      });
      clearTimeout(timer);
      if (response.ok) {
        markTrackedTabLogin(sessionId);
        if (key) sessionStorage.setItem(key, '1');
      }
      if (!response.ok) console.warn('[Login] Could not sync login activity to the dashboard.');
    } catch (error) {
      console.warn('[Login] Could not sync login activity:', error);
    }
  };

  const getRedirectDestination = (fallback: string) => {
    try {
      const target = new URLSearchParams(window.location.search).get('redirect') || '';
      if (target.startsWith('/') && !target.startsWith('//') && !target.startsWith('/login')) {
        return target;
      }
    } catch {}
    return fallback;
  };

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    setLoading(true);

    const cleanEmail = email.trim();
    const lowerEmail = cleanEmail.toLowerCase();

    // Prevent using the same Gmail for both Faculty/TPO and Student
    try {
      const staffEmails: string[] = JSON.parse(localStorage.getItem('careerpilot_staff_emails') || '[]');
      const studentEmails: string[] = JSON.parse(localStorage.getItem('careerpilot_student_emails') || '[]');
      if (activeTab === 'STUDENT' && (staffEmails.includes(lowerEmail) || lowerEmail === 'hod@pesitm.edu.in' || lowerEmail === 'admin@pesitm.edu.in')) {
        setErrorMsg('This email is registered as Faculty / TPO. Please sign in on the Faculty / TPO tab.');
        setLoading(false);
        return;
      }
      if (activeTab === 'HOD' && studentEmails.includes(lowerEmail)) {
        setErrorMsg('This email is registered as a Student. Please use a different email for Faculty / TPO.');
        setLoading(false);
        return;
      }
    } catch {}

    // Clear any stale profile cache before authenticating a new session
    const sessionId = resetTabSessionId();
    void sessionId;
    try {
      localStorage.removeItem('careerpilot-profile-store-v2');
    } catch {}

    // 1. Attempt Server-Side Supabase Authentication
    try {
      const authPromise = supabase.auth.signInWithPassword({
        email: cleanEmail,
        password,
      });
      const timeoutPromise = new Promise<{ data: { session: unknown } | null; error: Error | null }>((resolve) =>
        setTimeout(() => resolve({ data: null, error: new Error('Supabase network timeout') }), 2500)
      );

      const res = await Promise.race([authPromise, timeoutPromise]);
      if (res?.data?.session) {
        const u = (res.data.session as any).user;
        setSessionCookies(u?.id, u?.email, 'student', u?.user_metadata?.full_name);
        if (activeTab === 'HOD') {
          const access = await fetch('/api/admin/access', { cache: 'no-store' });
          let resolvedRole: string = staffRole;
          let resolvedName: string | undefined = u?.user_metadata?.full_name;
          if (access.ok) {
            const staff = await access.json();
            resolvedRole = staff.role || staffRole;
            resolvedName = staff.fullName || resolvedName;
          }
          const finalRole = staffRole === 'tpo' ? 'tpo' : resolvedRole;
          setSessionCookies(u?.id, u?.email, finalRole, resolvedName);
          useProfileStore.getState().resetForUserSwitch({
            id: u?.id || '',
            email: cleanEmail,
            fullName: resolvedName || cleanEmail.split('@')[0],
            role: (finalRole === 'faculty' ? 'faculty' : finalRole === 'admin' ? 'admin' : 'tpo') as any,
          });
          const dest = finalRole === 'tpo' ? '/tpo/dashboard' : finalRole === 'faculty' ? '/faculty' : '/admin/dashboard';
          await recordLogin(cleanEmail, finalRole === 'tpo' ? 'TPO Dashboard' : finalRole === 'faculty' ? 'Faculty Live Monitor' : 'Admin Dashboard');
          router.push(getRedirectDestination(dest));
          return;
        }
        try {
          const se: string[] = JSON.parse(localStorage.getItem('careerpilot_student_emails') || '[]');
          if (!se.includes(lowerEmail)) localStorage.setItem('careerpilot_student_emails', JSON.stringify([...se, lowerEmail]));
        } catch {}
        useProfileStore.getState().resetForUserSwitch({
          id: u?.id || '',
          email: cleanEmail,
          fullName: u?.user_metadata?.full_name || cleanEmail.split('@')[0],
          role: 'student',
        });
        await recordLogin(cleanEmail, 'Dashboard');
        router.push(getRedirectDestination('/dashboard'));
        return;
      }
    } catch {
      // Supabase is offline/paused
    }

    // 2. Verified Accounts & Fallback Authentication (Gracefully handles cloud auth delays)
    const verification = verifyPassword(cleanEmail, password);
    if (verification.success && verification.user) {
      const staffEmails: string[] = (() => {
        try {
          return JSON.parse(localStorage.getItem('careerpilot_staff_emails') || '[]');
        } catch {
          return [];
        }
      })();
      const isInstitutionalStaff =
        cleanEmail.toLowerCase() === 'hod@pesitm.edu.in' ||
        cleanEmail.toLowerCase() === 'admin@pesitm.edu.in' ||
        cleanEmail.toLowerCase() === 'tpo@pesitm.edu.in' ||
        staffEmails.includes(cleanEmail.toLowerCase()) ||
        activeTab === 'HOD';
      const userRole = activeTab === 'HOD' && isInstitutionalStaff ? staffRole : 'student';

      setSessionCookies(verification.user.id, verification.user.email, userRole, verification.user.fullName);
      if (isInstitutionalStaff) {
        document.cookie = 'careerpilot_staff_demo=active; path=/; max-age=604800; SameSite=Lax';
      }
      localStorage.setItem('careerpilot_current_user', JSON.stringify({
        ...verification.user,
        role: userRole,
      }));
      useProfileStore.getState().resetForUserSwitch({
        id: verification.user.id,
        email: verification.user.email,
        fullName: verification.user.fullName,
        role: userRole as any,
      });
      if (userRole === 'student') {
        try {
          const se: string[] = JSON.parse(localStorage.getItem('careerpilot_student_emails') || '[]');
          if (!se.includes(lowerEmail)) localStorage.setItem('careerpilot_student_emails', JSON.stringify([...se, lowerEmail]));
        } catch {}
      }
      const staffDest = userRole === 'tpo' ? '/tpo/dashboard' : userRole === 'faculty' ? '/faculty' : '/admin/dashboard';
      await recordLogin(cleanEmail, isInstitutionalStaff ? (userRole === 'tpo' ? 'TPO Dashboard' : userRole === 'faculty' ? 'Faculty Live Monitor' : 'Admin Dashboard') : 'Dashboard');
      router.push(getRedirectDestination(isInstitutionalStaff ? staffDest : '/dashboard'));
      return;
    }

    if (verification.error && verification.error.includes('Incorrect password')) {
      setErrorMsg(verification.error);
      setLoading(false);
      return;
    }

    // 4. Student Auto-Provisioning (Strictly assigns 'student' role, never staff)
    if (activeTab === 'HOD') {
      setErrorMsg('Access Denied: Faculty and TPO accounts cannot be auto-registered. They must be provisioned by the placement cell.');
      setLoading(false);
      return;
    }

    if (cleanEmail.includes('@') && password.length >= 6) {
      const reg = registerUser({
        email: cleanEmail,
        password,
        fullName: cleanEmail.split('@')[0],
        college: 'PESITM Shivamogga',
        provider: 'credentials',
      });
      setSessionCookies(reg.user?.id, reg.user?.email, 'student', reg.user?.fullName);
      localStorage.setItem('careerpilot_current_user', JSON.stringify({
        ...reg.user,
        role: 'student',
      }));
      useProfileStore.getState().resetForUserSwitch({
        id: reg.user?.id || '',
        email: cleanEmail,
        fullName: reg.user?.fullName || cleanEmail.split('@')[0],
        role: 'student',
      });
      await recordLogin(cleanEmail, 'Dashboard');
      router.push(getRedirectDestination('/dashboard'));
      return;
    }

    setErrorMsg(
      verification.error || 'Please enter a valid email address and password (minimum 6 characters).'
    );
    setLoading(false);
  };

  return (
    <div
      className="min-h-screen relative flex flex-col items-center justify-center p-4 py-12 font-sans bg-[#070B18] bg-cover bg-center bg-no-repeat overflow-y-auto"
      style={{ backgroundImage: "url('/images/login-bg.jpg')" }}
    >
      {/* Main Container */}
      <div className="relative z-10 w-full max-w-[440px] my-auto">
        <div className="auth-light-card bg-white rounded-3xl shadow-xl border border-slate-200 p-8 sm:p-10 space-y-6">

          {/* College Header */}
          <div className="text-center space-y-2">
            <h1 className="text-xl font-black text-slate-900 dark:text-white tracking-tight">
              PESITM Shivamogga
            </h1>
            <p className="text-xs font-semibold text-slate-500 uppercase tracking-widest">
              PRISM Placement Intelligence
            </p>
          </div>

          {/* Role Navigation Tabs with Smooth Floating Pill */}
          <div className="flex p-1 bg-slate-100 dark:bg-slate-800 rounded-2xl border border-slate-200 dark:border-slate-700 relative">
            <button
              type="button"
              onClick={() => { setActiveTab('STUDENT'); setErrorMsg(''); }}
              className={`flex-1 flex items-center justify-center gap-2 py-2.5 rounded-xl text-xs font-bold transition-colors relative z-10 ${
                activeTab === 'STUDENT'
                  ? 'text-blue-600 dark:text-blue-400'
                  : 'text-slate-500 hover:text-slate-800 dark:hover:text-slate-200'
              }`}
            >
              <GraduationCap className="h-4 w-4" />
              Student
              {activeTab === 'STUDENT' && (
                <motion.div
                  layoutId="loginTabPill"
                  className="absolute inset-0 bg-white dark:bg-slate-900 rounded-xl shadow-sm z-[-1]"
                  transition={{ duration: 0.22, ease: EASINGS.standard }}
                />
              )}
            </button>
            <button
              type="button"
              onClick={() => { setActiveTab('HOD'); setErrorMsg(''); }}
              className={`flex-1 flex items-center justify-center gap-2 py-2.5 rounded-xl text-xs font-bold transition-colors relative z-10 ${
                activeTab === 'HOD'
                  ? 'text-indigo-600 dark:text-indigo-400'
                  : 'text-slate-500 hover:text-slate-800 dark:hover:text-slate-200'
              }`}
            >
              <Shield className="h-4 w-4" />
              Faculty / TPO
              {activeTab === 'HOD' && (
                <motion.div
                  layoutId="loginTabPill"
                  className="absolute inset-0 bg-white dark:bg-slate-900 rounded-xl shadow-sm z-[-1]"
                  transition={{ duration: 0.22, ease: EASINGS.standard }}
                />
              )}
            </button>
          </div>

          {/* Role Selector Sub-bar for Faculty / Admin / TPO */}
          {activeTab === 'HOD' && (
            <div className="flex items-center justify-center gap-2">
              {([
                { id: 'faculty', label: 'Faculty' },
                { id: 'admin', label: 'Admin' },
                { id: 'tpo', label: 'TPO' },
              ] as const).map((r) => (
                <button
                  key={r.id}
                  type="button"
                  onClick={() => setStaffRole(r.id)}
                  className={`px-3.5 py-1.5 rounded-full text-xs font-bold border transition-all ${
                    staffRole === r.id
                      ? 'bg-indigo-600 text-white border-indigo-600 shadow-sm'
                      : 'bg-slate-50 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:border-indigo-400'
                  }`}
                >
                  {r.label}
                </button>
              ))}
            </div>
          )}

          {/* Informational Subtext */}
          <div className="text-center">
            <p className="text-xs text-slate-500 font-medium">
              {activeTab === 'HOD'
                ? 'Authorized Placement Cell & Department Faculty Portal'
                : 'Sign in to access your placement preparation modules'}
            </p>
          </div>

          {/* Error Message with smooth entry */}
          <AnimatePresence>
            {errorMsg && (
              <motion.div
                initial={{ opacity: 0, y: -6 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -6 }}
                className="p-3.5 rounded-xl bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900 text-red-700 dark:text-red-300 text-xs font-medium"
              >
                {errorMsg}
              </motion.div>
            )}
          </AnimatePresence>

          {/* Form */}
          <form onSubmit={handleLogin} className="space-y-4">
            <div className="space-y-1.5">
              <label className="text-xs font-bold text-slate-700 dark:text-slate-300">
                {activeTab === 'HOD' ? 'Institutional Email' : 'Student Email'}
              </label>
              <div className="relative">
                <Mail className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
                <input
                  type="email"
                  required
                  autoComplete="off"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder={activeTab === 'HOD' ? 'hod@pesitm.edu.in' : 'name@example.com'}
                  className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <label className="text-xs font-bold text-slate-700 dark:text-slate-300">Password</label>
                <Link
                  href="/forgot-password"
                  className="text-[11px] font-semibold text-blue-600 hover:underline"
                >
                  Forgot password?
                </Link>
              </div>
              <div className="relative">
                <Lock className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
                <input
                  type="password"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••"
                  className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>
            </div>

            <label className="flex items-center gap-2 text-xs font-medium text-slate-600 dark:text-slate-400 cursor-pointer">
              <input
                type="checkbox"
                checked={rememberMe}
                onChange={(e) => setRememberMe(e.target.checked)}
                className="rounded text-blue-600 focus:ring-blue-500"
              />
              <span>Remember me on this device</span>
            </label>

            {activeTab === 'STUDENT' && (
              <label className="flex items-start gap-2 text-[11px] text-slate-500 dark:text-slate-400 cursor-pointer">
                <input
                  type="checkbox"
                  checked={facultyConsent}
                  onChange={(e) => setFacultyConsent(e.target.checked)}
                  required
                  className="mt-0.5 rounded text-blue-600 focus:ring-blue-500"
                />
                <span>
                  Your faculty can see your login status, practice activity and scores in PRISM.
                </span>
              </label>
            )}

            <motion.button
              whileHover={{ scale: loading ? 1 : 1.01 }}
              whileTap={{ scale: loading ? 1 : 0.98 }}
              type="submit"
              disabled={loading}
              className={`w-full py-3 rounded-xl text-white text-xs font-bold transition-all shadow-md flex items-center justify-center gap-2 ${
                activeTab === 'HOD'
                  ? 'bg-indigo-600 hover:bg-indigo-700 shadow-indigo-600/20'
                  : 'bg-blue-600 hover:bg-blue-700 shadow-blue-600/20'
              } disabled:opacity-50`}
            >
              {loading ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  Authenticating...
                </>
              ) : (
                `Sign In as ${activeTab === 'HOD' ? staffRole.toUpperCase() : 'Student'}`
              )}
            </motion.button>
          </form>

          {/* Footer Signup Link */}
          {activeTab === 'STUDENT' ? (
            <p className="text-center text-xs text-slate-500">
              New placement candidate?{' '}
              <Link href="/signup" className="font-bold text-blue-600 hover:underline">
                Create Account
              </Link>
            </p>
          ) : (
            <p className="text-center text-xs text-slate-500">
              New faculty or TPO?{' '}
              <Link href="/signup?role=faculty" className="font-bold text-indigo-600 hover:underline">
                Create Account
              </Link>
            </p>
          )}
        </div>
      </div>
    </div>
  );
}
