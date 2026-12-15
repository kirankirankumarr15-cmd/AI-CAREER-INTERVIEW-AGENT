'use client';

import { useEffect, useState } from 'react';
import { UserCheck, Building2, Mail, Shield, CheckCircle2 } from 'lucide-react';

function getCookie(name: string): string {
  if (typeof document === 'undefined') return '';
  const match = document.cookie.match(new RegExp(`(?:^|; )${name}=([^;]*)`));
  return match ? decodeURIComponent(match[1]) : '';
}

export default function AdminProfilePage() {
  const [fullName, setFullName] = useState('Faculty / TPO');
  const [email, setEmail] = useState('faculty@pesitm.edu.in');
  const [role, setRole] = useState('Institution Admin / TPO');
  const [department, setDepartment] = useState('Training & Placement Cell');
  const [designation, setDesignation] = useState('Placement Coordinator');
  const [phone, setPhone] = useState('');
  const [saved, setSaved] = useState(false);

  useEffect(() => {
    const cookieName = getCookie('careerpilot_user_name');
    const cookieEmail = getCookie('careerpilot_user_email');
    const cookieRole = getCookie('careerpilot_user_role');
    if (cookieName) setFullName(cookieName);
    if (cookieEmail) setEmail(cookieEmail);
    if (cookieRole) setRole(cookieRole.toUpperCase());

    try {
      const stored = localStorage.getItem('careerpilot_admin_profile');
      if (stored) {
        const parsed = JSON.parse(stored);
        if (parsed.department) setDepartment(parsed.department);
        if (parsed.designation) setDesignation(parsed.designation);
        if (parsed.phone) setPhone(parsed.phone);
      }
    } catch {}
  }, []);

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    try {
      localStorage.setItem(
        'careerpilot_admin_profile',
        JSON.stringify({ fullName, email, department, designation, phone })
      );
      document.cookie = `careerpilot_user_name=${encodeURIComponent(fullName)}; path=/; max-age=604800; SameSite=Lax`;
      setSaved(true);
      setTimeout(() => setSaved(false), 3000);
    } catch {}
  };

  return (
    <div className="max-w-3xl space-y-6">
      <div>
        <p className="text-xs font-extrabold uppercase tracking-wider text-blue-600">
          Faculty &amp; Admin Account
        </p>
        <h1 className="text-2xl font-extrabold text-slate-900 mt-1">My Profile</h1>
        <p className="text-xs text-slate-500 mt-1">
          Manage your institutional faculty / TPO profile details.
        </p>
      </div>

      <form
        onSubmit={handleSave}
        className="bg-white border border-slate-200 rounded-2xl p-6 shadow-sm space-y-5"
      >
        <div className="flex items-center gap-4 pb-4 border-b border-slate-100">
          <div className="w-14 h-14 rounded-2xl bg-blue-600 text-white font-black text-xl flex items-center justify-center shadow-sm">
            {fullName.slice(0, 2).toUpperCase()}
          </div>
          <div>
            <div className="text-base font-extrabold text-slate-900">{fullName}</div>
            <div className="text-xs text-slate-500 flex items-center gap-2 mt-0.5">
              <Mail className="h-3.5 w-3.5" /> {email}
            </div>
            <div className="inline-flex items-center gap-1 mt-1.5 px-2.5 py-0.5 rounded-full bg-blue-50 text-blue-700 text-[11px] font-bold">
              <Shield className="h-3 w-3" /> {role}
            </div>
          </div>
        </div>

        <div className="grid sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">Full Name</label>
            <input
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
          </div>
          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">Institutional Email</label>
            <input
              value={email}
              disabled
              className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-500"
            />
          </div>
          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">Department</label>
            <input
              value={department}
              onChange={(e) => setDepartment(e.target.value)}
              className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
          </div>
          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">Designation</label>
            <input
              value={designation}
              onChange={(e) => setDesignation(e.target.value)}
              className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
          </div>
          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">Institution</label>
            <div className="flex items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-600">
              <Building2 className="h-4 w-4 text-slate-400" />
              <span>PESITM Shivamogga</span>
            </div>
          </div>
          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">Contact Phone (Optional)</label>
            <input
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              placeholder="+91 98765 43210"
              className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
          </div>
        </div>

        <div className="flex items-center justify-between pt-2">
          {saved ? (
            <span className="text-xs font-bold text-emerald-600 inline-flex items-center gap-1.5">
              <CheckCircle2 className="h-4 w-4" /> Profile saved!
            </span>
          ) : (
            <span />
          )}
          <button
            type="submit"
            className="px-5 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold inline-flex items-center gap-1.5 shadow-sm"
          >
            <UserCheck className="h-4 w-4" /> Save Profile
          </button>
        </div>
      </form>
    </div>
  );
}
