'use client';

import React from 'react';

interface AuthShellProps {
  children: React.ReactNode;
  maxWidthClass?: string;
}

export function AuthShell({ children, maxWidthClass = 'max-w-[440px]' }: AuthShellProps) {
  return (
    <div
      className="min-h-screen w-full relative flex flex-col items-center justify-center p-4 py-10 sm:py-12 font-sans bg-[#070B18] bg-cover bg-center bg-no-repeat overflow-y-auto"
      style={{ backgroundImage: "url('/images/login-bg.jpg')" }}
    >
      <div className={`relative z-10 w-full ${maxWidthClass} my-auto`}>
        {children}
      </div>
    </div>
  );
}
