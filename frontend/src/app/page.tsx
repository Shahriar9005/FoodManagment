'use client';

import React, { useState } from 'react';
import { useRouter } from 'next/navigation';
import { 
  Utensils, 
  QrCode, 
  ShieldCheck, 
  Lock, 
  UserCheck, 
  ChefHat, 
  ChevronRight, 
  Sparkles,
  AlertTriangle 
} from 'lucide-react';
import { auth, googleProvider } from '../lib/firebase';
import { signInWithPopup } from 'firebase/auth';
import { setStoredToken, fetchWithAuth } from '../lib/api';

export default function LandingLoginPage() {
  const router = useRouter();
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // 1. Google Sign-In (Real Firebase Auth Flow)
  const handleGoogleSignIn = async () => {
    setLoading(true);
    setError(null);
    try {
      const result = await signInWithPopup(auth, googleProvider);
      const idToken = await result.user.getIdToken();
      setStoredToken(idToken);

      // Verify with backend
      const res = await fetchWithAuth('/auth/me');
      if (res.success && res.user) {
        localStorage.setItem('university_meal_user', JSON.stringify(res.user));
        if (res.user.role === 'STUDENT') router.push('/student');
        else if (res.user.role === 'STAFF') router.push('/staff');
        else if (res.user.role === 'ADMIN') router.push('/admin');
      }
    } catch (err: any) {
      console.error('Google sign-in error:', err);
      setError(err.message || 'Failed to authenticate with Google. You can use the Quick-Launch demo buttons below.');
    } finally {
      setLoading(false);
    }
  };

  // 2. Quick Demo Role Switcher for local development / testing
  const handleQuickDemoLogin = async (role: 'STUDENT' | 'STAFF' | 'ADMIN') => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetchWithAuth('/auth/dev-login', {
        method: 'POST',
        body: JSON.stringify({ role }),
      });

      if (res.success && res.token && res.user) {
        setStoredToken(res.token);
        localStorage.setItem('university_meal_user', JSON.stringify(res.user));

        if (role === 'STUDENT') router.push('/student');
        else if (role === 'STAFF') router.push('/staff');
        else if (role === 'ADMIN') router.push('/admin');
      }
    } catch (err: any) {
      setError(err.message || 'Failed to sign in via demo credentials.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <main className="min-h-screen bg-slate-900 text-slate-100 flex flex-col justify-between selection:bg-indigo-500 selection:text-white relative overflow-hidden">
      {/* Background ambient lighting */}
      <div className="absolute top-0 -left-40 w-96 h-96 bg-indigo-600/20 rounded-full blur-3xl pointer-events-none" />
      <div className="absolute bottom-0 -right-40 w-96 h-96 bg-purple-600/20 rounded-full blur-3xl pointer-events-none" />

      {/* Header */}
      <header className="max-w-7xl mx-auto w-full px-6 py-6 flex items-center justify-between z-10">
        <div className="flex items-center gap-3">
          <div className="w-11 h-11 rounded-2xl bg-indigo-600 flex items-center justify-center text-white shadow-lg shadow-indigo-600/30">
            <Utensils className="w-6 h-6" />
          </div>
          <div>
            <h1 className="text-xl font-bold tracking-tight text-white">
              UniDining<span className="text-indigo-400">Pro</span>
            </h1>
            <p className="text-xs text-slate-400 font-medium">Campus Meal Management System</p>
          </div>
        </div>
        <div className="hidden sm:flex items-center gap-2 text-xs text-slate-400 bg-slate-800/80 px-3.5 py-1.5 rounded-full border border-slate-700/60">
          <ShieldCheck className="w-4 h-4 text-emerald-400" />
          <span>PostgreSQL ACID + Firebase Identity</span>
        </div>
      </header>

      {/* Main Content Hero */}
      <div className="max-w-6xl mx-auto px-6 py-8 flex-1 flex flex-col lg:flex-row items-center justify-center gap-12 z-10">
        <div className="flex-1 text-center lg:text-left space-y-6">
          <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-indigo-500/10 border border-indigo-500/20 text-indigo-300 text-xs font-semibold">
            <Sparkles className="w-3.5 h-3.5" />
            <span>Serving 1,000+ University Students Daily</span>
          </div>

          <h2 className="text-4xl sm:text-5xl font-extrabold tracking-tight text-white leading-tight">
            Secure, Scheduled Dining &amp; Instant <span className="text-transparent bg-clip-text bg-gradient-to-r from-indigo-400 to-purple-400">QR Redemption</span>
          </h2>

          <p className="text-slate-300 text-base sm:text-lg max-w-xl mx-auto lg:mx-0 leading-relaxed">
            Students select tomorrow&apos;s meals before the 10:00 PM deadline. Kitchen staff prepare exact cooking batches. Distribution staff scan cryptographically secure single-use QR codes.
          </p>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 pt-2">
            <div className="bg-slate-800/60 border border-slate-700/60 p-4 rounded-2xl backdrop-blur-sm">
              <QrCode className="w-6 h-6 text-indigo-400 mb-2" />
              <h4 className="font-semibold text-sm text-white">Single-Use QR</h4>
              <p className="text-xs text-slate-400 mt-1">Row-level locked transactions prevent double food claims.</p>
            </div>
            <div className="bg-slate-800/60 border border-slate-700/60 p-4 rounded-2xl backdrop-blur-sm">
              <ChefHat className="w-6 h-6 text-amber-400 mb-2" />
              <h4 className="font-semibold text-sm text-white">Cooking Forecast</h4>
              <p className="text-xs text-slate-400 mt-1">Automatic single/double meal calculation for zero waste.</p>
            </div>
            <div className="bg-slate-800/60 border border-slate-700/60 p-4 rounded-2xl backdrop-blur-sm">
              <Lock className="w-6 h-6 text-emerald-400 mb-2" />
              <h4 className="font-semibold text-sm text-white">10 PM Strict Cutoff</h4>
              <p className="text-xs text-slate-400 mt-1">Server-enforced deadline for booking &amp; adjustments.</p>
            </div>
          </div>
        </div>

        {/* Login & Portal Selector Box */}
        <div className="w-full max-w-md bg-slate-800/90 border border-slate-700/80 rounded-3xl p-6 sm:p-8 shadow-2xl backdrop-blur-xl">
          <div className="text-center mb-6">
            <h3 className="text-xl font-bold text-white">Access Dining Portal</h3>
            <p className="text-xs text-slate-400 mt-1">Sign in with your approved university account</p>
          </div>

          {error && (
            <div className="mb-4 p-3.5 bg-rose-500/10 border border-rose-500/30 rounded-xl text-rose-300 text-xs flex items-start gap-2.5">
              <AlertTriangle className="w-4 h-4 text-rose-400 flex-shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}

          {/* Real Google Workspace Login Button */}
          <button
            onClick={handleGoogleSignIn}
            disabled={loading}
            className="w-full py-3.5 px-4 bg-white hover:bg-slate-100 text-slate-900 font-semibold rounded-2xl text-sm flex items-center justify-center gap-3 transition-colors shadow-md disabled:opacity-50"
          >
            <svg className="w-5 h-5" viewBox="0 0 24 24">
              <path
                fill="#4285F4"
                d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
              />
              <path
                fill="#34A853"
                d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
              />
              <path
                fill="#FBBC05"
                d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.06H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.94l2.85-2.22.81-.63z"
              />
              <path
                fill="#EA4335"
                d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.06l3.66 2.84c.87-2.6 3.3-4.52 6.16-4.52z"
              />
            </svg>
            <span>Sign in with University Google</span>
          </button>

          <div className="relative my-6 text-center">
            <div className="absolute inset-0 flex items-center">
              <div className="w-full border-t border-slate-700/80" />
            </div>
            <span className="relative bg-slate-800 px-3 text-xs text-slate-400 uppercase tracking-wider font-semibold">
              Or Instant Role Preview
            </span>
          </div>

          {/* Quick Demo Access Buttons */}
          <div className="space-y-2.5">
            <button
              onClick={() => handleQuickDemoLogin('STUDENT')}
              disabled={loading}
              className="w-full p-3.5 bg-indigo-600/15 hover:bg-indigo-600/25 border border-indigo-500/30 text-indigo-300 hover:text-indigo-200 rounded-2xl text-left flex items-center justify-between transition-colors group"
            >
              <div className="flex items-center gap-3">
                <div className="w-8 h-8 rounded-xl bg-indigo-600/30 flex items-center justify-center text-indigo-400 font-bold">
                  S
                </div>
                <div>
                  <div className="text-sm font-semibold text-white">Student Portal</div>
                  <div className="text-[11px] text-slate-400">Shahriar Mahmud (CSE230245)</div>
                </div>
              </div>
              <ChevronRight className="w-4 h-4 text-indigo-400 group-hover:translate-x-1 transition-transform" />
            </button>

            <button
              onClick={() => handleQuickDemoLogin('STAFF')}
              disabled={loading}
              className="w-full p-3.5 bg-amber-600/15 hover:bg-amber-600/25 border border-amber-500/30 text-amber-300 hover:text-amber-200 rounded-2xl text-left flex items-center justify-between transition-colors group"
            >
              <div className="flex items-center gap-3">
                <div className="w-8 h-8 rounded-xl bg-amber-600/30 flex items-center justify-center text-amber-400 font-bold">
                  D
                </div>
                <div>
                  <div className="text-sm font-semibold text-white">Staff QR Scanner</div>
                  <div className="text-[11px] text-slate-400">Karim Ullah (STAFF001 • Dining Counter)</div>
                </div>
              </div>
              <ChevronRight className="w-4 h-4 text-amber-400 group-hover:translate-x-1 transition-transform" />
            </button>

            <button
              onClick={() => handleQuickDemoLogin('ADMIN')}
              disabled={loading}
              className="w-full p-3.5 bg-purple-600/15 hover:bg-purple-600/25 border border-purple-500/30 text-purple-300 hover:text-purple-200 rounded-2xl text-left flex items-center justify-between transition-colors group"
            >
              <div className="flex items-center gap-3">
                <div className="w-8 h-8 rounded-xl bg-purple-600/30 flex items-center justify-center text-purple-400 font-bold">
                  A
                </div>
                <div>
                  <div className="text-sm font-semibold text-white">Admin Management</div>
                  <div className="text-[11px] text-slate-400">Cooking Forecasts, CRUD &amp; Audit Logs</div>
                </div>
              </div>
              <ChevronRight className="w-4 h-4 text-purple-400 group-hover:translate-x-1 transition-transform" />
            </button>
          </div>

          <p className="text-center text-[11px] text-slate-500 mt-5">
            Role authorization determined strictly server-side by PostgreSQL.
          </p>
        </div>
      </div>

      {/* Footer */}
      <footer className="max-w-7xl mx-auto w-full px-6 py-6 text-center text-xs text-slate-500 border-t border-slate-800/80 z-10">
        University Dining Services &bull; Secure QR Meal Distribution System &bull; 1,000 Student Architecture
      </footer>
    </main>
  );
}
