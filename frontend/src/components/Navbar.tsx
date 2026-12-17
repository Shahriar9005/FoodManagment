'use client';

import React from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Utensils, LogOut, User, ShieldCheck, QrCode } from 'lucide-react';
import { UserProfile } from '../lib/types';
import { clearStoredToken } from '../lib/api';

interface NavbarProps {
  user?: UserProfile | null;
  activeRole?: string;
}

export const Navbar: React.FC<NavbarProps> = ({ user, activeRole }) => {
  const router = useRouter();

  const handleLogout = () => {
    clearStoredToken();
    router.push('/');
  };

  return (
    <header className="sticky top-0 z-40 bg-white/90 backdrop-blur-md border-b border-slate-200">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="flex justify-between items-center h-16">
          <Link href="/" className="flex items-center gap-3 group">
            <div className="w-10 h-10 rounded-xl bg-indigo-600 flex items-center justify-center text-white shadow-md shadow-indigo-200 group-hover:scale-105 transition-transform">
              <Utensils className="w-5 h-5" />
            </div>
            <div>
              <span className="font-bold text-lg text-slate-900 tracking-tight block">
                UniDining<span className="text-indigo-600">Pro</span>
              </span>
              <span className="text-xs text-slate-500 font-medium tracking-wider uppercase block">
                University Meal System
              </span>
            </div>
          </Link>

          {user ? (
            <div className="flex items-center gap-3">
              <div className="hidden sm:flex flex-col text-right">
                <span className="text-sm font-semibold text-slate-800">
                  {user.student?.name || user.staff?.name || user.email.split('@')[0]}
                </span>
                <span className="text-xs text-slate-500 flex items-center justify-end gap-1">
                  {user.role === 'STUDENT' && `ID: ${user.student?.studentId} • Serial: #${user.student?.serial}`}
                  {user.role === 'STAFF' && `Staff ID: ${user.staff?.staffId}`}
                  {user.role === 'ADMIN' && `System Administrator`}
                </span>
              </div>

              <span className={`px-2.5 py-1 text-xs font-bold rounded-full uppercase tracking-wider ${
                user.role === 'ADMIN'
                  ? 'bg-purple-100 text-purple-700 border border-purple-200'
                  : user.role === 'STAFF'
                  ? 'bg-amber-100 text-amber-800 border border-amber-200'
                  : 'bg-indigo-100 text-indigo-700 border border-indigo-200'
              }`}>
                {user.role}
              </span>

              <button
                onClick={handleLogout}
                title="Sign out"
                className="p-2 text-slate-500 hover:text-rose-600 hover:bg-rose-50 rounded-lg transition-colors"
              >
                <LogOut className="w-5 h-5" />
              </button>
            </div>
          ) : (
            <Link
              href="/"
              className="text-sm font-medium text-indigo-600 hover:text-indigo-700 bg-indigo-50 hover:bg-indigo-100 px-3.5 py-2 rounded-lg transition-colors"
            >
              Sign In
            </Link>
          )}
        </div>
      </div>
    </header>
  );
};
