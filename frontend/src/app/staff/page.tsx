'use client';

import React, { useState, useEffect } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { 
  QrCode, 
  Utensils, 
  CheckCircle2, 
  Clock, 
  AlertCircle, 
  ArrowRight, 
  RefreshCw,
  History,
  ShieldCheck,
  Users
} from 'lucide-react';
import { Navbar } from '../../components/Navbar';
import { UserProfile, CookingStats } from '../../lib/types';
import { fetchWithAuth, getStoredToken } from '../../lib/api';

export default function StaffDashboardPage() {
  const router = useRouter();
  const [user, setUser] = useState<UserProfile | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [stats, setStats] = useState<CookingStats | null>(null);
  const [recentRedemptions, setRecentRedemptions] = useState<any[]>([]);

  const loadStaffData = async () => {
    try {
      const statsRes = await fetchWithAuth('/staff/stats');
      if (statsRes.success && statsRes.stats) {
        setStats(statsRes.stats);
      }

      const historyRes = await fetchWithAuth('/staff/history');
      if (historyRes.success && historyRes.records) {
        setRecentRedemptions(historyRes.records);
      }
    } catch (err) {
      console.error('Failed to load staff stats:', err);
    }
  };

  useEffect(() => {
    const token = getStoredToken();
    if (!token) {
      router.push('/');
      return;
    }

    fetchWithAuth('/auth/me')
      .then((data) => {
        if (data.success && data.user) {
          if (data.user.role !== 'STAFF' && data.user.role !== 'ADMIN') {
            router.push('/');
            return;
          }
          setUser(data.user);
          loadStaffData();
        }
      })
      .catch(() => router.push('/'))
      .finally(() => setLoading(false));
  }, []);

  const handleRefresh = async () => {
    setRefreshing(true);
    await loadStaffData();
    setRefreshing(false);
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center">
        <div className="flex flex-col items-center gap-3">
          <div className="w-10 h-10 border-4 border-amber-600 border-t-transparent rounded-full animate-spin" />
          <p className="text-sm text-slate-500 font-medium">Loading Staff Portal...</p>
        </div>
      </div>
    );
  }

  const staff = user?.staff;
  const todayFormatted = new Date().toLocaleDateString('en-GB', {
    weekday: 'long',
    day: '2-digit',
    month: 'long',
    year: 'numeric',
  });

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col">
      <Navbar user={user} activeRole="STAFF" />

      <main className="flex-1 max-w-5xl mx-auto w-full px-4 sm:px-6 py-6 space-y-6">
        {/* Staff Welcome Banner */}
        <div className="bg-gradient-to-br from-slate-900 to-slate-800 rounded-3xl p-6 text-white shadow-xl relative overflow-hidden">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 relative z-10">
            <div>
              <span className="text-xs uppercase tracking-wider font-semibold text-amber-400">
                Staff Dining Distribution Portal
              </span>
              <h2 className="text-2xl sm:text-3xl font-black tracking-tight mt-0.5">
                TODAY&apos;S DISTRIBUTION OVERVIEW
              </h2>
              <p className="text-xs sm:text-sm text-slate-300 mt-1">
                {todayFormatted} &bull; Counter Officer: <strong>{staff?.name || 'Staff Member'}</strong> ({staff?.staffId || 'STAFF'})
              </p>
            </div>

            <div className="flex items-center gap-2">
              <button
                onClick={handleRefresh}
                disabled={refreshing}
                className="px-3.5 py-2 bg-slate-800 hover:bg-slate-700 border border-slate-700 rounded-xl text-xs font-semibold text-slate-200 flex items-center gap-1.5 transition-colors"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${refreshing ? 'animate-spin' : ''}`} />
                <span>Refresh</span>
              </button>

              <Link
                href="/staff/scanner"
                className="px-5 py-2.5 bg-amber-500 hover:bg-amber-400 text-slate-950 font-black rounded-xl text-xs sm:text-sm flex items-center gap-2 shadow-lg shadow-amber-500/20 transition-all hover:scale-105"
              >
                <QrCode className="w-4 h-4" />
                <span>OPEN QR SCANNER</span>
              </Link>
            </div>
          </div>
        </div>

        {/* Meal Counts Overview Cards (Section 28) */}
        <section className="space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="text-base font-bold text-slate-900">Today&apos;s Meal Statistics</h3>
            <span className="text-xs text-slate-500">Live Counter Tracking</span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {(['BREAKFAST', 'LUNCH', 'DINNER'] as const).map((period) => {
              const data = stats?.breakdown[period] || { required: 0, served: 0, remaining: 0 };
              const percentServed = data.required > 0 ? Math.round((data.served / data.required) * 100) : 0;

              return (
                <div
                  key={period}
                  className="bg-white rounded-3xl p-5 border border-slate-200 shadow-sm flex flex-col justify-between"
                >
                  <div>
                    <div className="flex items-center justify-between mb-2">
                      <span className="text-xs font-bold uppercase tracking-wider text-slate-500">
                        {period}
                      </span>
                      <span className="text-xs font-bold text-indigo-600 bg-indigo-50 px-2.5 py-0.5 rounded-full">
                        {percentServed}% Served
                      </span>
                    </div>

                    <div className="space-y-2 mt-3">
                      <div className="flex justify-between items-center text-sm">
                        <span className="text-slate-500 font-medium">Required:</span>
                        <span className="text-slate-900 font-bold">{data.required}</span>
                      </div>
                      <div className="flex justify-between items-center text-sm">
                        <span className="text-emerald-600 font-medium">Served:</span>
                        <span className="text-emerald-700 font-bold">{data.served}</span>
                      </div>
                      <div className="flex justify-between items-center text-sm">
                        <span className="text-amber-600 font-medium">Remaining:</span>
                        <span className="text-amber-700 font-bold">{data.remaining}</span>
                      </div>
                    </div>

                    {/* Progress Bar */}
                    <div className="w-full bg-slate-100 rounded-full h-2 mt-4 overflow-hidden">
                      <div
                        className="bg-emerald-500 h-2 rounded-full transition-all duration-500"
                        style={{ width: `${percentServed}%` }}
                      />
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </section>

        {/* Large Action Buttons */}
        <section className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <Link
            href="/staff/scanner"
            className="p-6 bg-gradient-to-r from-amber-500 to-amber-600 hover:from-amber-400 hover:to-amber-500 rounded-3xl text-slate-950 font-black shadow-lg shadow-amber-500/20 flex items-center justify-between transition-all group"
          >
            <div className="flex items-center gap-4">
              <div className="w-12 h-12 rounded-2xl bg-slate-950 text-amber-400 flex items-center justify-center">
                <QrCode className="w-6 h-6" />
              </div>
              <div>
                <div className="text-lg">LAUNCH MEAL SCANNER</div>
                <div className="text-xs text-slate-900 font-medium">Point camera to verify and serve student passes</div>
              </div>
            </div>
            <ArrowRight className="w-5 h-5 text-slate-950 group-hover:translate-x-1 transition-transform" />
          </Link>

          <div className="p-6 bg-white border border-slate-200 rounded-3xl flex items-center justify-between">
            <div className="flex items-center gap-4">
              <div className="w-12 h-12 rounded-2xl bg-indigo-50 text-indigo-600 flex items-center justify-center">
                <Users className="w-6 h-6" />
              </div>
              <div>
                <div className="text-base font-bold text-slate-900">Total Today&apos;s Claims</div>
                <div className="text-xs text-slate-500">
                  {stats?.totalRequired || 0} required &bull; {stats?.totalServed || 0} served &bull; {stats?.totalRemaining || 0} remaining
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Recent Redemptions Table */}
        <section className="bg-white rounded-3xl p-6 border border-slate-200 shadow-sm space-y-4">
          <div className="flex items-center justify-between pb-3 border-b border-slate-100">
            <div className="flex items-center gap-2">
              <History className="w-5 h-5 text-amber-600" />
              <h3 className="text-base font-bold text-slate-900">Recent Served Redemptions Today</h3>
            </div>
            <span className="text-xs text-slate-400">Live distribution stream</span>
          </div>

          {recentRedemptions.length === 0 ? (
            <p className="text-center text-slate-400 py-6 text-sm">No meals redeemed at this counter yet today.</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-slate-100 text-slate-400 font-bold uppercase tracking-wider">
                    <th className="py-2.5">Time</th>
                    <th className="py-2.5">Serial</th>
                    <th className="py-2.5">Student ID</th>
                    <th className="py-2.5">Name</th>
                    <th className="py-2.5">Dept</th>
                    <th className="py-2.5">Meal</th>
                    <th className="py-2.5 text-right">Portions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 font-medium">
                  {recentRedemptions.map((r, i) => (
                    <tr key={i} className="hover:bg-slate-50">
                      <td className="py-3 text-slate-500">
                        {r.used_at ? new Date(r.used_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : '-'}
                      </td>
                      <td className="py-3 font-mono font-bold text-slate-800">#{r.student_serial}</td>
                      <td className="py-3 font-mono text-indigo-600 font-semibold">{r.student_id}</td>
                      <td className="py-3 text-slate-800">{r.student_name}</td>
                      <td className="py-3 text-slate-500">{r.student_department}</td>
                      <td className="py-3 capitalize font-semibold text-slate-700">{r.meal_type.toLowerCase()}</td>
                      <td className="py-3 text-right">
                        <span className="inline-block px-2 py-0.5 bg-slate-100 text-slate-800 font-bold rounded">
                          {r.quantity}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      </main>
    </div>
  );
}
