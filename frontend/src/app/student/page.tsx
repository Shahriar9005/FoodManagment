'use client';

import React, { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { 
  Utensils, 
  QrCode, 
  Clock, 
  CheckCircle2, 
  AlertCircle, 
  Calendar, 
  ChevronRight, 
  History, 
  Plus, 
  Minus, 
  RefreshCw,
  Sparkles
} from 'lucide-react';
import { Navbar } from '../../components/Navbar';
import { QRModal } from '../../components/QRModal';
import { UserProfile, MealItem } from '../../lib/types';
import { fetchWithAuth, getStoredToken } from '../../lib/api';

export default function StudentDashboardPage() {
  const router = useRouter();
  const [user, setUser] = useState<UserProfile | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  // Today's & Tomorrow's data
  const [todayMeals, setTodayMeals] = useState<Record<string, MealItem>>({});
  const [todayDate, setTodayDate] = useState<string>('');
  const [tomorrowDate, setTomorrowDate] = useState<string>('');
  const [tomorrowSelections, setTomorrowSelections] = useState({
    breakfast: 1,
    lunch: 1,
    dinner: 1,
  });
  const [deadlineInfo, setDeadlineInfo] = useState<{
    isPassed: boolean;
    deadlineTime: string;
    serverTime: string;
  }>({
    isPassed: false,
    deadlineTime: '22:00:00',
    serverTime: '',
  });

  // Modal & History state
  const [selectedMealForQr, setSelectedMealForQr] = useState<MealItem | null>(null);
  const [historyList, setHistoryList] = useState<any[]>([]);
  const [activeTab, setActiveTab] = useState<'today' | 'tomorrow' | 'history'>('today');

  // Load Dashboard Data
  const loadDashboard = async () => {
    try {
      setError(null);
      const res = await fetchWithAuth('/student/dashboard');
      if (res.success) {
        setTodayMeals(res.today.meals || {});
        setTodayDate(res.today.date || '');
        setTomorrowDate(res.tomorrow.date || '');
        if (res.tomorrow.selections) {
          setTomorrowSelections(res.tomorrow.selections);
        }
        if (res.tomorrow.deadline) {
          setDeadlineInfo(res.tomorrow.deadline);
        }
      }
    } catch (err: any) {
      setError(err.message || 'Failed to load meal data');
    }
  };

  const loadHistory = async () => {
    try {
      const res = await fetchWithAuth('/student/history');
      if (res.success) {
        setHistoryList(res.history || []);
      }
    } catch (err: any) {
      console.error('Failed to load history:', err);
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
          if (data.user.role !== 'STUDENT') {
            router.push(`/${data.user.role.toLowerCase()}`);
            return;
          }
          setUser(data.user);
          loadDashboard();
        }
      })
      .catch(() => router.push('/'))
      .finally(() => setLoading(false));
  }, []);

  const handleRefresh = async () => {
    setRefreshing(true);
    await loadDashboard();
    if (activeTab === 'history') await loadHistory();
    setRefreshing(false);
  };

  // Adjust tomorrow meal quantities (+ / -)
  const adjustQuantity = (meal: 'breakfast' | 'lunch' | 'dinner', delta: number) => {
    if (deadlineInfo.isPassed) return;
    setTomorrowSelections((prev) => {
      const current = prev[meal];
      const updated = Math.max(0, Math.min(2, current + delta));
      return { ...prev, [meal]: updated };
    });
  };

  // Save Tomorrow's Meal Plan
  const handleSaveTomorrowMeals = async () => {
    if (deadlineInfo.isPassed) {
      setError('Meal selection deadline (10:00 PM) has passed. Changes for tomorrow are closed.');
      return;
    }

    try {
      setError(null);
      setSuccessMsg(null);
      const res = await fetchWithAuth('/student/meals', {
        method: 'POST',
        body: JSON.stringify(tomorrowSelections),
      });

      if (res.success) {
        setSuccessMsg('Meal plan for tomorrow saved successfully! Meal claims generated.');
        setTimeout(() => setSuccessMsg(null), 4000);
        await loadDashboard();
      }
    } catch (err: any) {
      setError(err.message || 'Failed to save meals');
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center">
        <div className="flex flex-col items-center gap-3">
          <div className="w-10 h-10 border-4 border-indigo-600 border-t-transparent rounded-full animate-spin" />
          <p className="text-sm text-slate-500 font-medium">Loading Student Portal...</p>
        </div>
      </div>
    );
  }

  const student = user?.student;

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col">
      <Navbar user={user} activeRole="STUDENT" />

      {/* Main Container */}
      <main className="flex-1 max-w-4xl mx-auto w-full px-4 sm:px-6 py-6 space-y-6">
        {/* Welcome Card */}
        <div className="bg-gradient-to-br from-indigo-600 to-indigo-800 rounded-3xl p-6 text-white shadow-xl shadow-indigo-600/15 relative overflow-hidden">
          <div className="absolute right-0 bottom-0 translate-x-4 translate-y-4 opacity-10 pointer-events-none">
            <Utensils className="w-64 h-64 text-white" />
          </div>

          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 relative z-10">
            <div>
              <span className="text-xs uppercase tracking-wider font-semibold text-indigo-200">
                Student Dining Pass
              </span>
              <h2 className="text-2xl sm:text-3xl font-black tracking-tight mt-0.5">
                WELCOME, {student?.name?.toUpperCase() || 'STUDENT'}
              </h2>
              <div className="flex flex-wrap items-center gap-3 mt-2 text-xs sm:text-sm text-indigo-100 font-medium">
                <span>Student ID: <strong className="font-mono text-white">{student?.studentId}</strong></span>
                <span>•</span>
                <span>Department: <strong className="text-white">{student?.department}</strong></span>
                <span>•</span>
                <span>Serial: <strong className="text-white font-mono">#{student?.serial}</strong></span>
              </div>
            </div>

            <button
              onClick={handleRefresh}
              disabled={refreshing}
              className="self-start sm:self-auto px-4 py-2 bg-white/10 hover:bg-white/20 border border-white/20 rounded-xl text-xs font-semibold text-white flex items-center gap-2 backdrop-blur-sm transition-colors"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${refreshing ? 'animate-spin' : ''}`} />
              <span>Refresh</span>
            </button>
          </div>
        </div>

        {/* Status Alerts */}
        {error && (
          <div className="p-4 bg-rose-50 border border-rose-200 rounded-2xl text-rose-800 text-sm flex items-start gap-3">
            <AlertCircle className="w-5 h-5 text-rose-600 flex-shrink-0 mt-0.5" />
            <div>
              <div className="font-semibold">Notice</div>
              <div className="text-xs text-rose-700 mt-0.5">{error}</div>
            </div>
          </div>
        )}

        {successMsg && (
          <div className="p-4 bg-emerald-50 border border-emerald-200 rounded-2xl text-emerald-800 text-sm flex items-start gap-3 animate-fadeIn">
            <CheckCircle2 className="w-5 h-5 text-emerald-600 flex-shrink-0 mt-0.5" />
            <div className="font-medium text-xs sm:text-sm">{successMsg}</div>
          </div>
        )}

        {/* Tab Navigation */}
        <div className="flex bg-slate-200/80 p-1.5 rounded-2xl text-xs font-bold text-slate-600">
          <button
            onClick={() => setActiveTab('today')}
            className={`flex-1 py-2.5 rounded-xl transition-all ${
              activeTab === 'today'
                ? 'bg-white text-indigo-600 shadow-sm'
                : 'hover:text-slate-900'
            }`}
          >
            Today&apos;s Meals &amp; QR
          </button>
          <button
            onClick={() => setActiveTab('tomorrow')}
            className={`flex-1 py-2.5 rounded-xl transition-all ${
              activeTab === 'tomorrow'
                ? 'bg-white text-indigo-600 shadow-sm'
                : 'hover:text-slate-900'
            }`}
          >
            Tomorrow&apos;s Booking
          </button>
          <button
            onClick={() => {
              setActiveTab('history');
              loadHistory();
            }}
            className={`flex-1 py-2.5 rounded-xl transition-all ${
              activeTab === 'history'
                ? 'bg-white text-indigo-600 shadow-sm'
                : 'hover:text-slate-900'
            }`}
          >
            Meal History
          </button>
        </div>

        {/* TAB 1: TODAY'S MEALS */}
        {activeTab === 'today' && (
          <section className="space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-lg font-bold text-slate-900">Today&apos;s Meals</h3>
                <p className="text-xs text-slate-500">
                  {new Date().toLocaleDateString('en-GB', { weekday: 'long', day: '2-digit', month: 'long', year: 'numeric' })}
                </p>
              </div>
              <span className="text-xs bg-indigo-50 text-indigo-700 px-3 py-1 rounded-full font-semibold border border-indigo-100">
                Live Distribution
              </span>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              {(['BREAKFAST', 'LUNCH', 'DINNER'] as const).map((period) => {
                const item = todayMeals[period];
                const qty = item?.quantity || 0;
                const status = item?.status || 'NOT_BOOKED';
                const isServed = status === 'USED';
                const isPending = status === 'PENDING' && qty > 0;

                return (
                  <div
                    key={period}
                    className="bg-white rounded-3xl p-5 border border-slate-200 shadow-sm flex flex-col justify-between hover:border-indigo-300 transition-colors"
                  >
                    <div>
                      <div className="flex items-center justify-between mb-3">
                        <span className="text-xs font-bold uppercase tracking-wider text-slate-500">
                          {period}
                        </span>
                        <span
                          className={`text-[10px] font-black uppercase tracking-wider px-2.5 py-0.5 rounded-full ${
                            isServed
                              ? 'bg-emerald-100 text-emerald-800 border border-emerald-200'
                              : isPending
                              ? 'bg-amber-100 text-amber-800 border border-amber-200'
                              : 'bg-slate-100 text-slate-600'
                          }`}
                        >
                          {isServed ? 'SERVED' : isPending ? 'NOT SERVED' : 'NOT BOOKED'}
                        </span>
                      </div>

                      <div className="my-2">
                        <div className="text-2xl font-black text-slate-900">
                          {qty} {qty === 1 ? 'Meal' : 'Meals'}
                        </div>
                        {qty === 2 && (
                          <span className="inline-block mt-1 text-[11px] font-semibold text-indigo-600 bg-indigo-50 px-2 py-0.5 rounded-md">
                            ★ Double Meal (1 QR)
                          </span>
                        )}
                        {item?.startTime && item?.endTime && (
                          <div className="text-xs text-slate-400 mt-2 flex items-center gap-1">
                            <Clock className="w-3.5 h-3.5" />
                            <span>{item.startTime.substring(0, 5)} - {item.endTime.substring(0, 5)}</span>
                          </div>
                        )}
                      </div>
                    </div>

                    <div className="mt-5 pt-4 border-t border-slate-100">
                      {isPending ? (
                        <button
                          onClick={() => setSelectedMealForQr(item)}
                          className="w-full py-3 bg-indigo-600 hover:bg-indigo-700 text-white font-bold rounded-2xl text-xs sm:text-sm flex items-center justify-center gap-2 shadow-md shadow-indigo-600/20 transition-all hover:scale-[1.02]"
                        >
                          <QrCode className="w-4 h-4" />
                          <span>SHOW QR</span>
                        </button>
                      ) : isServed ? (
                        <div className="py-2.5 bg-emerald-50 text-emerald-700 font-semibold rounded-2xl text-xs text-center border border-emerald-100 flex items-center justify-center gap-1.5">
                          <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                          <span>Redeemed at {item?.usedAt ? new Date(item.usedAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : 'counter'}</span>
                        </div>
                      ) : (
                        <div className="py-2.5 bg-slate-50 text-slate-400 font-medium rounded-2xl text-xs text-center">
                          No meal booked
                        </div>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </section>
        )}

        {/* TAB 2: TOMORROW'S MEAL SELECTION */}
        {activeTab === 'tomorrow' && (
          <section className="bg-white rounded-3xl p-6 border border-slate-200 shadow-sm space-y-6">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-slate-100">
              <div>
                <h3 className="text-lg font-bold text-slate-900">Tomorrow&apos;s Meal Selection</h3>
                <p className="text-xs text-slate-500">
                  Target Date: <strong className="text-slate-800">{tomorrowDate}</strong>
                </p>
              </div>

              {/* Deadline Indicator */}
              <div className={`px-4 py-2 rounded-2xl text-xs flex items-center gap-2 ${
                deadlineInfo.isPassed
                  ? 'bg-rose-100 text-rose-800 border border-rose-200'
                  : 'bg-amber-50 text-amber-900 border border-amber-200'
              }`}>
                <Clock className="w-4 h-4 flex-shrink-0" />
                <div>
                  <span className="font-bold">Deadline: Today {deadlineInfo.deadlineTime.substring(0, 5)} (10:00 PM)</span>
                  <div className="text-[11px] opacity-80">
                    {deadlineInfo.isPassed ? 'Modification closed by backend.' : 'Open for updates.'}
                  </div>
                </div>
              </div>
            </div>

            {/* Meal Selectors */}
            <div className="space-y-4">
              {(['breakfast', 'lunch', 'dinner'] as const).map((mealKey) => {
                const count = tomorrowSelections[mealKey];
                return (
                  <div
                    key={mealKey}
                    className="flex items-center justify-between p-4 bg-slate-50 rounded-2xl border border-slate-200/80"
                  >
                    <div>
                      <span className="font-black text-slate-900 text-base capitalize block">
                        {mealKey}
                      </span>
                      <span className="text-xs text-slate-500">
                        {count === 0 ? 'No meal' : count === 1 ? 'Standard Single Meal' : 'Double Meal (2 Portions)'}
                      </span>
                    </div>

                    <div className="flex items-center gap-3">
                      <button
                        onClick={() => adjustQuantity(mealKey, -1)}
                        disabled={count <= 0 || deadlineInfo.isPassed}
                        className="w-10 h-10 rounded-xl bg-white border border-slate-200 hover:bg-slate-100 text-slate-700 flex items-center justify-center font-bold text-lg disabled:opacity-40 transition-colors shadow-sm"
                      >
                        <Minus className="w-4 h-4" />
                      </button>

                      <span className="w-8 text-center text-xl font-black text-slate-900">
                        {count}
                      </span>

                      <button
                        onClick={() => adjustQuantity(mealKey, 1)}
                        disabled={count >= 2 || deadlineInfo.isPassed}
                        className="w-10 h-10 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white flex items-center justify-center font-bold text-lg disabled:opacity-40 transition-colors shadow-sm shadow-indigo-600/20"
                      >
                        <Plus className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>

            <div className="pt-2">
              <button
                onClick={handleSaveTomorrowMeals}
                disabled={deadlineInfo.isPassed}
                className="w-full py-4 bg-indigo-600 hover:bg-indigo-700 text-white font-bold rounded-2xl text-sm sm:text-base transition-colors shadow-lg shadow-indigo-600/25 disabled:opacity-40 flex items-center justify-center gap-2"
              >
                <span>SAVE MEAL PLAN</span>
                <ChevronRight className="w-4 h-4" />
              </button>
              <p className="text-center text-xs text-slate-400 mt-3">
                Double meals generate a single high-security QR containing both portions.
              </p>
            </div>
          </section>
        )}

        {/* TAB 3: MEAL HISTORY */}
        {activeTab === 'history' && (
          <section className="bg-white rounded-3xl p-6 border border-slate-200 shadow-sm space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <div className="flex items-center gap-2">
                <History className="w-5 h-5 text-indigo-600" />
                <h3 className="text-lg font-bold text-slate-900">Past Meal Records</h3>
              </div>
              <span className="text-xs text-slate-400">Past 30 Days</span>
            </div>

            {historyList.length === 0 ? (
              <p className="text-center text-slate-400 py-8 text-sm">No past meal history available yet.</p>
            ) : (
              <div className="space-y-3">
                {historyList.map((entry, idx) => (
                  <div
                    key={idx}
                    className="p-4 bg-slate-50 rounded-2xl border border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                  >
                    <div>
                      <div className="font-bold text-slate-900 text-sm">{entry.date}</div>
                      <div className="text-xs text-slate-500 mt-0.5">
                        {entry.meals?.length || 0} meal sessions recorded
                      </div>
                    </div>

                    <div className="flex flex-wrap gap-2">
                      {entry.meals?.map((m: any, mIdx: number) => (
                        <div
                          key={mIdx}
                          className="px-3 py-1.5 bg-white border border-slate-200 rounded-xl text-xs flex items-center gap-2"
                        >
                          <span className="font-bold text-slate-700 capitalize">{m.mealType.toLowerCase()}:</span>
                          <span className="text-slate-900 font-semibold">{m.quantity}</span>
                          <span
                            className={`px-1.5 py-0.5 rounded text-[10px] font-bold uppercase ${
                              m.status === 'USED'
                                ? 'bg-emerald-100 text-emerald-800'
                                : 'bg-slate-100 text-slate-600'
                            }`}
                          >
                            {m.status === 'USED' ? 'Served' : 'Not Served'}
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>
        )}
      </main>

      {/* QR MODAL */}
      <QRModal
        meal={selectedMealForQr}
        studentName={student?.name || 'Student'}
        studentId={student?.studentId || ''}
        onClose={() => setSelectedMealForQr(null)}
      />
    </div>
  );
}
