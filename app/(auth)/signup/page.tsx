'use client';

import { useState, useEffect } from 'react';
import { User, Mail, Lock, GraduationCap, Loader2, RefreshCw, KeyRound, CheckCircle2 } from 'lucide-react';
import Link from 'next/link';
import { AuthShell } from '@/components/auth/AuthShell';
import { createClient } from '@/utils/supabase/client';
import { registerUser } from '@/lib/auth/userStore';
import { useProfileStore } from '@/store/useProfileStore';
import { useRouter } from 'next/navigation';

export default function StudentSignUpPage() {
  const router = useRouter();
  const supabase = createClient();

  const [loading, setLoading] = useState(false);
  const [role, setRole] = useState<'student' | 'faculty'>('student');
  const [errorMsg, setErrorMsg] = useState('');

  useEffect(() => {
    if (typeof window !== 'undefined') {
      const params = new URLSearchParams(window.location.search);
      if (params.get('role') === 'faculty') {
        setRole('faculty');
      }
    }
  }, []);
  const [successMsg, setSuccessMsg] = useState('');

  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [isOtpSent, setIsOtpSent] = useState(false);
  const [otp, setOtp] = useState('');
  const [resendCooldown, setResendCooldown] = useState(0);

  // Timer countdown for resending OTP
  useEffect(() => {
    if (resendCooldown <= 0) return;
    const interval = setInterval(() => {
      setResendCooldown((prev) => prev - 1);
    }, 1000);
    return () => clearInterval(interval);
  }, [resendCooldown]);

  const handleSignup = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    setSuccessMsg('');

    if (password !== confirmPassword) {
      setErrorMsg('Passwords do not match.');
      return;
    }

    if (password.length < 6) {
      setErrorMsg('Password must be at least 6 characters.');
      return;
    }

    setLoading(true);

    try {
      // Send 6-digit OTP to student's email via Nodemailer Gmail SMTP
      const res = await fetch('/api/auth/send-otp', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: email.trim(),
          purpose: 'signup',
        }),
      });

      const data = await res.json();

      if (!res.ok || !data.success) {
        throw new Error(data.error || 'Failed to send verification code. Please try again.');
      }

      setIsOtpSent(true);
      setResendCooldown(30);
      setSuccessMsg(data.message || `Verification code sent to ${email.trim()}`);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Error sending verification code.';
      setErrorMsg(msg);
    } finally {
      setLoading(false);
    }
  };

  const handleResendOtp = async () => {
    if (resendCooldown > 0 || loading) return;
    setErrorMsg('');
    setSuccessMsg('');
    setLoading(true);

    try {
      const res = await fetch('/api/auth/send-otp', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: email.trim(),
          purpose: 'signup',
        }),
      });

      const data = await res.json();

      if (!res.ok || !data.success) {
        throw new Error(data.error || 'Failed to resend code.');
      }

      setResendCooldown(30);
      setSuccessMsg('A new verification code has been dispatched to your email.');
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Could not resend code.';
      setErrorMsg(msg);
    } finally {
      setLoading(false);
    }
  };

  const handleVerifyOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    setSuccessMsg('');

    const cleanOtp = otp.trim();
    if (cleanOtp.length < 6) {
      setErrorMsg('Please enter the complete 6-digit code.');
      return;
    }

    setLoading(true);

    try {
      // 1. Verify code and create/sync user account in Supabase
      const res = await fetch('/api/auth/register', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: email.trim(),
          password,
          fullName: fullName.trim(),
          code: cleanOtp,
        }),
      });

      const data = await res.json();

      if (!res.ok || !data.success) {
        throw new Error(data.error || 'Verification failed.');
      }

      // 2. Try Supabase sign-in (non-blocking — will fail gracefully if Supabase is offline)
      try {
        const authPromise = supabase.auth.signInWithPassword({
          email: email.trim(),
          password,
        });
        const timeout = new Promise((resolve) => setTimeout(() => resolve(null), 2000));
        await Promise.race([authPromise, timeout]);
      } catch {
        // Supabase offline — proceed with local session
      }

      // 3. Register user and set session cookies
      const reg = registerUser({
        email: email.trim(),
        fullName: fullName.trim(),
        password,
        college: 'PESITM Shivamogga',
        provider: 'credentials',
      });

      document.cookie = 'careerpilot_session=active; path=/; max-age=604800; SameSite=Lax';
      if (reg.user?.id) {
        document.cookie = `careerpilot_user_id=${encodeURIComponent(reg.user.id)}; path=/; max-age=604800; SameSite=Lax`;
        document.cookie = `careerpilot_user_email=${encodeURIComponent(email.trim())}; path=/; max-age=604800; SameSite=Lax`;
        document.cookie = `careerpilot_user_role=${role}; path=/; max-age=604800; SameSite=Lax`;
        document.cookie = `careerpilot_user_name=${encodeURIComponent(fullName.trim())}; path=/; max-age=604800; SameSite=Lax`;
      }
      document.cookie = 'careerpilot_staff_demo=; path=/; max-age=0; SameSite=Lax';
      try {
        const syncResponse = await fetch('/api/auth/track-login', { method: 'POST' });
        if (!syncResponse.ok) console.warn('[Signup] Could not sync login activity to the dashboard.');
      } catch (syncError) {
        console.warn('[Signup] Could not sync login activity:', syncError);
      }

      // 5. Sync profile store & remember staff email if faculty/admin/TPO
      if (role === 'faculty') {
        try {
          const existingStaff = JSON.parse(localStorage.getItem('careerpilot_staff_emails') || '[]') as string[];
          const lower = email.trim().toLowerCase();
          if (!existingStaff.includes(lower)) {
            localStorage.setItem('careerpilot_staff_emails', JSON.stringify([...existingStaff, lower]));
          }
          localStorage.setItem(
            'careerpilot_remembered_login',
            JSON.stringify({ email: email.trim(), activeTab: 'HOD', staffRole: 'faculty' })
          );
        } catch {}
      }
      localStorage.setItem('careerpilot_current_user', JSON.stringify({
        email: email.trim(),
        fullName: fullName.trim(),
      }));
      useProfileStore.getState().updateProfile({
        email: email.trim(),
        fullName: fullName.trim(),
      });

      // 6. Redirect to dashboard or admin dashboard
      router.push(role === 'faculty' ? '/admin/dashboard' : '/dashboard');
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Verification failed. Please check the code.';
      setErrorMsg(msg);
      setLoading(false);
    }
  };

  return (
    <AuthShell>
      {/* Main Form Card */}
      <div className="auth-light-card bg-white rounded-3xl p-6 sm:p-8 shadow-xl border border-slate-200 space-y-6 animate-fade-in-up">
        {/* Header Section */}
        <div className="flex flex-col items-center text-center">
          <p className="text-[17px] font-black text-slate-900 tracking-tight">
            PESITM Shivamogga
          </p>
          <p className="text-[10px] font-bold text-slate-500 uppercase tracking-[0.18em] mt-0.5">
            PRISM PLACEMENT INTELLIGENCE
          </p>
          <div className="h-11 w-11 rounded-[14px] bg-[#5B3CF5]/10 flex items-center justify-center mt-4 mb-3 shadow-sm border border-[#5B3CF5]/20">
            <GraduationCap className="h-5 w-5 text-[#5B3CF5]" />
          </div>
          <h1 className="text-xl font-extrabold text-slate-900 tracking-tight">
            {role === 'faculty' ? 'Faculty / TPO Sign Up' : 'Student Sign Up'}
          </h1>
          <p className="text-[12px] font-medium text-slate-500 mt-1">
            {role === 'faculty'
              ? 'Create your placement cell & faculty account.'
              : 'Create your student account to begin your career preparation.'}
          </p>
        </div>

        {!isOtpSent ? (
          <form className="space-y-4" onSubmit={handleSignup}>
            {errorMsg && (
              <div className="bg-red-50 text-red-600 text-[13px] font-bold p-3 rounded-xl border border-red-200 text-center">
                {errorMsg}
              </div>
            )}

            {/* Full Name */}
            <div className="space-y-1.5">
              <label className="text-[11px] font-extrabold text-slate-700 uppercase tracking-widest pl-1">
                Full Name
              </label>
              <div className="relative flex items-center">
                <User className="absolute left-3.5 h-4 w-4 text-slate-400" />
                <input
                  type="text"
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  required
                  placeholder="Enter your full name"
                  className="w-full bg-slate-50 border border-slate-200 rounded-xl py-3 pl-10 pr-4 text-[13px] text-slate-800 placeholder:text-slate-400 focus:outline-none focus:border-blue-500 focus:ring-1 focus:ring-blue-500 transition-all font-semibold shadow-sm"
                />
              </div>
            </div>

            {/* Email Address */}
            <div className="space-y-1.5">
              <label className="text-[11px] font-extrabold text-slate-700 uppercase tracking-widest pl-1">
                Email Address
              </label>
              <div className="relative flex items-center">
                <Mail className="absolute left-3.5 h-4 w-4 text-slate-400" />
                <input
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  required
                  placeholder="name@example.com"
                  className="w-full bg-slate-50 border border-slate-200 rounded-xl py-3 pl-10 pr-4 text-[13px] text-slate-800 placeholder:text-slate-400 focus:outline-none focus:border-blue-500 focus:ring-1 focus:ring-blue-500 transition-all font-semibold shadow-sm"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              {/* Password */}
              <div className="space-y-1.5 pt-1">
                <label className="text-[11px] font-extrabold text-slate-700 uppercase tracking-widest pl-1">
                  Password
                </label>
                <div className="relative flex items-center">
                  <Lock className="absolute left-3.5 h-4 w-4 text-slate-400" />
                  <input
                    type="password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    required
                    minLength={6}
                    placeholder="Min 6 chars"
                    className="w-full bg-slate-50 border border-slate-200 rounded-xl py-3 pl-10 pr-4 text-[13px] text-slate-800 placeholder:text-slate-400 focus:outline-none focus:border-blue-500 focus:ring-1 focus:ring-blue-500 transition-all font-semibold shadow-sm"
                  />
                </div>
              </div>

              {/* Confirm Password */}
              <div className="space-y-1.5 pt-1">
                <label className="text-[11px] font-extrabold text-slate-700 uppercase tracking-widest pl-1">
                  Confirm
                </label>
                <div className="relative flex items-center">
                  <Lock className="absolute left-3.5 h-4 w-4 text-slate-400" />
                  <input
                    type="password"
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    required
                    minLength={6}
                    placeholder="Re-enter password"
                    className="w-full bg-slate-50 border border-slate-200 rounded-xl py-3 pl-10 pr-4 text-[13px] text-slate-800 placeholder:text-slate-400 focus:outline-none focus:border-blue-500 focus:ring-1 focus:ring-blue-500 transition-all font-semibold shadow-sm"
                  />
                </div>
              </div>
            </div>

            {/* Submit Button */}
            <div className="pt-2">
              <button
                type="submit"
                disabled={loading}
                className="w-full py-3.5 rounded-xl bg-[#5B3CF5] hover:bg-[#4B2CE0] text-white text-[14px] font-bold shadow-md shadow-[#5B3CF5]/25 transition-all active:scale-95 flex items-center justify-center disabled:opacity-70 cursor-pointer"
              >
                {loading ? <Loader2 className="h-5 w-5 animate-spin" /> : 'Create Account'}
              </button>
            </div>

            <div className="text-center mt-4">
              <Link href="/login" className="text-[12px] font-bold text-slate-500 hover:text-[#5B3CF5] transition-colors">
                Already have an account? Log In
              </Link>
            </div>
          </form>
        ) : (
          <form className="space-y-4" onSubmit={handleVerifyOtp}>
            <div className="text-center mb-4">
              <p className="text-[13px] font-medium text-slate-600">
                We&apos;ve sent a 6-digit verification code to <span className="font-bold text-slate-900">{email}</span>.
              </p>
              <p className="text-[11px] text-slate-400 mt-1">
                Please check your Gmail inbox (and Spam folder).
              </p>
            </div>

            {successMsg && (
              <div className="bg-blue-50 text-blue-700 text-[12px] font-semibold p-2.5 rounded-xl border border-blue-200 text-center flex items-center justify-center gap-1.5">
                <CheckCircle2 className="h-4 w-4 text-blue-600 shrink-0" />
                <span>{successMsg}</span>
              </div>
            )}

            {errorMsg && (
              <div className="bg-red-50 text-red-600 text-[13px] font-bold p-3 rounded-xl border border-red-200 text-center">
                {errorMsg}
              </div>
            )}

            <div className="space-y-1.5">
              <label className="text-[11px] font-extrabold text-slate-700 uppercase tracking-widest pl-1">
                Verification Code
              </label>
              <div className="relative flex items-center">
                <KeyRound className="absolute left-3.5 h-4 w-4 text-slate-400" />
                <input
                  type="text"
                  value={otp}
                  onChange={(e) => setOtp(e.target.value.replace(/\D/g, '').slice(0, 6))}
                  required
                  placeholder="Enter 6-digit code"
                  className="w-full bg-slate-50 border border-slate-200 rounded-xl py-3 pl-10 pr-4 text-[15px] text-slate-800 placeholder:text-slate-400 focus:outline-none focus:border-blue-500 focus:ring-1 focus:ring-blue-500 transition-all font-bold shadow-sm text-center tracking-[0.5em]"
                  maxLength={6}
                  autoFocus
                />
              </div>
            </div>

            <div className="pt-3">
              <button
                type="submit"
                disabled={loading || otp.length < 6}
                className="w-full py-3.5 rounded-xl bg-[#5B3CF5] hover:bg-[#4B2CE0] text-white text-[14px] font-bold shadow-md shadow-[#5B3CF5]/25 transition-all active:scale-95 flex items-center justify-center disabled:opacity-50 cursor-pointer"
              >
                {loading ? <Loader2 className="h-5 w-5 animate-spin" /> : 'Verify & Continue'}
              </button>
            </div>

            <div className="flex items-center justify-between pt-2 px-1 text-[12px]">
              <button
                type="button"
                onClick={() => { setIsOtpSent(false); setOtp(''); setErrorMsg(''); setSuccessMsg(''); }}
                className="font-bold text-slate-500 hover:text-blue-600 transition-colors"
              >
                ← Back to Sign Up
              </button>

              <button
                type="button"
                onClick={handleResendOtp}
                disabled={resendCooldown > 0 || loading}
                className={`font-bold transition-colors flex items-center gap-1 ${resendCooldown > 0
                    ? 'text-slate-400 cursor-not-allowed'
                    : 'text-blue-600 hover:text-blue-700 cursor-pointer'
                  }`}
              >
                <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
                {resendCooldown > 0 ? `Resend code (${resendCooldown}s)` : 'Resend Code'}
              </button>
            </div>
          </form>
        )}
      </div>
    </AuthShell>
  );
}
