'use client';

import { useState } from 'react';

const AVATAR_COLORS = [
  'bg-blue-600',
  'bg-indigo-600',
  'bg-emerald-600',
  'bg-violet-600',
  'bg-sky-600',
];

function inferDomain(companyName: string, domain?: string): string {
  if (domain && domain.trim()) return domain.trim();
  const slug = companyName
    .toLowerCase()
    .replace(/\b(inc|llc|gmbh|ltd|corp|co|technologies|digital|international|solutions|pvt)\b\.?/g, '')
    .replace(/[^a-z0-9]/g, '');
  return slug ? `${slug}.com` : '';
}

export function CompanyLogo({
  company,
  domain,
  index = 0,
  size = 'md',
}: {
  company: string;
  domain?: string;
  index?: number;
  size?: 'sm' | 'md';
}) {
  const [failed, setFailed] = useState(false);
  const resolvedDomain = inferDomain(company || 'Company', domain);
  const logoUrl = resolvedDomain
    ? `https://www.google.com/s2/favicons?domain=${encodeURIComponent(resolvedDomain)}&sz=128`
    : '';
  const avatarBg = AVATAR_COLORS[index % AVATAR_COLORS.length];
  const boxCls = size === 'sm' ? 'w-7 h-7 rounded-lg text-[10px]' : 'w-12 h-12 rounded-xl text-sm';
  const imgCls = size === 'sm' ? 'h-6 w-6 object-contain rounded' : 'h-12 max-h-12 w-auto object-contain rounded-lg';

  if (failed || !logoUrl) {
    return (
      <div
        className={`${boxCls} ${avatarBg} text-white font-black flex items-center justify-center shadow-sm shrink-0`}
      >
        {(company || 'CO').slice(0, 2).toUpperCase()}
      </div>
    );
  }

  return (
    <img
      src={logoUrl}
      alt={`${company} logo`}
      className={`${imgCls} shrink-0`}
      onLoad={(e) => {
        if (e.currentTarget.naturalWidth <= 16) setFailed(true);
      }}
      onError={() => setFailed(true)}
    />
  );
}
