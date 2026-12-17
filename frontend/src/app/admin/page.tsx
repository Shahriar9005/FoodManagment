'use client';

import React, { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { 
  Users, 
  ChefHat, 
  Settings, 
  FileText, 
  ShieldAlert, 
  Search, 
  Plus, 
  Download, 
  RefreshCw, 
  CheckCircle2, 
  AlertCircle, 
  Calendar,
  Lock,
  Edit,
  Trash2,
  Sliders,
  TrendingUp
} from 'lucide-react';
import { Navbar } from '../../components/Navbar';
import { UserProfile } from '../../lib/types';
import { fetchWithAuth, getStoredToken } from '../../lib/api';

export default function AdminDashboardPage() {
  const router = useRouter();
  const [user, setUser] = useState<UserProfile | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [activeTab, setActiveTab] = useState<'metrics' | 'students' | 'staff' | 'overrides' | 'reports' | 'audit' | 'settings'>('metrics');

  // Metrics Data
  const [metrics, setMetrics] = useState<any | null>(null);

  // Students Data
  const [studentsList, setStudentsList] = useState<any[]>([]);
  const [studentSearch, setStudentSearch] = useState('');
  const [newStudent, setNewStudent] = useState({
    email: '',
    studentSerial: 301,
    studentId: '',
    name: '',
    department: 'CSE',
  });
  const [showAddStudentModal, setShowAddStudentModal] = useState(false);

  // Staff Data
  const [staffList, setStaffList] = useState<any[]>([]);
  const [newStaff, setNewStaff] = useState({
    email: '',
    staffId: '',
    name: '',
    department: 'Dining Services',
  });
  const [showAddStaffModal, setShowAddStaffModal] = useState(false);

  // Override Data
  const [overrideForm, setOverrideForm] = useState({
    studentId: '',
    targetDate: new Date().toISOString().split('T')[0],
    breakfast: 1,
    lunch: 1,
    dinner: 1,
  });

  // Reports Data
  const [reportsList, setReportsList] = useState<any[]>([]);

  // Audit Logs Data
  const [auditLogs, setAuditLogs] = useState<any[]>([]);

  // Settings Data
  const [settingsData, setSettingsData] = useState<{
    systemSettings: Record<string, string>;
    mealSettings: any[];
  }>({
    systemSettings: {},
    mealSettings: [],
  });

  const [notification, setNotification] = useState<{ type: 'success' | 'error'; message: string } | null>(null);

  const showNotice = (type: 'success' | 'error', message: string) => {
    setNotification({ type, message });
    setTimeout(() => setNotification(null), 4000);
  };

  const loadDataForTab = async (tab: string) => {
    try {
      if (tab === 'metrics') {
        const res = await fetchWithAuth('/admin/metrics');
        if (res.success) setMetrics(res);
      } else if (tab === 'students') {
        const res = await fetchWithAuth(`/admin/students?search=${encodeURIComponent(studentSearch)}`);
        if (res.success) setStudentsList(res.students || []);
      } else if (tab === 'staff') {
        const res = await fetchWithAuth('/admin/staff');
        if (res.success) setStaffList(res.staff || []);
      } else if (tab === 'reports') {
        const res = await fetchWithAuth('/admin/reports?days=14');
        if (res.success) setReportsList(res.reports || []);
      } else if (tab === 'audit') {
        const res = await fetchWithAuth('/admin/audit-logs?limit=50');
        if (res.success) setAuditLogs(res.logs || []);
      } else if (tab === 'settings') {
        const res = await fetchWithAuth('/admin/settings');
        if (res.success) setSettingsData(res);
      }
    } catch (err: any) {
      console.error(`Failed to load ${tab}:`, err);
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
          if (data.user.role !== 'ADMIN') {
            router.push('/');
            return;
          }
          setUser(data.user);
          loadDataForTab('metrics');
        }
      })
      .catch(() => router.push('/'))
      .finally(() => setLoading(false));
  }, []);

  const handleTabChange = (tab: any) => {
    setActiveTab(tab);
    loadDataForTab(tab);
  };

  const handleRefresh = async () => {
    setRefreshing(true);
    await loadDataForTab(activeTab);
    setRefreshing(false);
  };

  // Add Student Handler
  const handleCreateStudent = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const res = await fetchWithAuth('/admin/students', {
        method: 'POST',
        body: JSON.stringify(newStudent),
      });
      if (res.success) {
        showNotice('success', `Student ${newStudent.name} (${newStudent.studentId}) created successfully!`);
        setShowAddStudentModal(false);
        setNewStudent({ email: '', studentSerial: Math.floor(1000 + Math.random() * 9000), studentId: '', name: '', department: 'CSE' });
        loadDataForTab('students');
      }
    } catch (err: any) {
      showNotice('error', err.message || 'Failed to create student');
    }
  };

  // Add Staff Handler
  const handleCreateStaff = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const res = await fetchWithAuth('/admin/staff', {
        method: 'POST',
        body: JSON.stringify(newStaff),
      });
      if (res.success) {
        showNotice('success', `Staff member ${newStaff.name} created!`);
        setShowAddStaffModal(false);
        setNewStaff({ email: '', staffId: '', name: '', department: 'Dining Services' });
        loadDataForTab('staff');
      }
    } catch (err: any) {
      showNotice('error', err.message || 'Failed to create staff');
    }
  };

  // Meal Override Handler
  const handleOverrideMeal = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      // Find student db id
      const student = studentsList.find((s) => s.student_id === overrideForm.studentId || s.id === overrideForm.studentId);
      const studentDbId = student ? student.id : overrideForm.studentId;

      const res = await fetchWithAuth('/admin/override-meal', {
        method: 'POST',
        body: JSON.stringify({
          studentId: studentDbId,
          targetDate: overrideForm.targetDate,
          selections: {
            breakfast: overrideForm.breakfast,
            lunch: overrideForm.lunch,
            dinner: overrideForm.dinner,
          },
        }),
      });

      if (res.success) {
        showNotice('success', 'Admin meal override applied successfully!');
      }
    } catch (err: any) {
      showNotice('error', err.message || 'Override failed');
    }
  };

  // Update Setting Handler
  const handleUpdateSetting = async (key: string, value: string) => {
    try {
      await fetchWithAuth('/admin/settings', {
        method: 'POST',
        body: JSON.stringify({ key, value }),
      });
      showNotice('success', `Setting '${key}' updated to '${value}'`);
      loadDataForTab('settings');
    } catch (err: any) {
      showNotice('error', err.message || 'Failed to update setting');
    }
  };

  // CSV Download Handler
  const handleDownloadCsv = () => {
    const token = getStoredToken();
    const API_BASE = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:4000/api';
    window.open(`${API_BASE}/admin/reports/csv?days=30&token=${token}`, '_blank');
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center">
        <div className="w-10 h-10 border-4 border-purple-600 border-t-transparent rounded-full animate-spin" />
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col">
      <Navbar user={user} activeRole="ADMIN" />

      <main className="flex-1 max-w-7xl mx-auto w-full px-4 sm:px-6 py-6 space-y-6">
        {/* Top Header */}
        <div className="bg-gradient-to-br from-slate-950 via-purple-950 to-slate-900 rounded-3xl p-6 text-white shadow-xl flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <span className="text-xs uppercase tracking-wider font-semibold text-purple-400">
              Campus Dining Control Center
            </span>
            <h2 className="text-2xl sm:text-3xl font-black tracking-tight mt-0.5">
              ADMINISTRATIVE PORTAL
            </h2>
            <p className="text-xs sm:text-sm text-slate-300 mt-1">
              Full control over meal planning, cooking calculations, accounts, and cryptographic redemption logs.
            </p>
          </div>

          <button
            onClick={handleRefresh}
            disabled={refreshing}
            className="self-start sm:self-auto px-4 py-2.5 bg-purple-600/30 hover:bg-purple-600/50 border border-purple-500/30 rounded-xl text-xs font-semibold text-purple-200 flex items-center gap-2 transition-colors"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${refreshing ? 'animate-spin' : ''}`} />
            <span>Refresh</span>
          </button>
        </div>

        {/* Notification Toast */}
        {notification && (
          <div className={`p-4 rounded-2xl text-xs sm:text-sm flex items-center gap-2.5 animate-fadeIn ${
            notification.type === 'success'
              ? 'bg-emerald-50 border border-emerald-200 text-emerald-800'
              : 'bg-rose-50 border border-rose-200 text-rose-800'
          }`}>
            {notification.type === 'success' ? (
              <CheckCircle2 className="w-4 h-4 text-emerald-600 flex-shrink-0" />
            ) : (
              <AlertCircle className="w-4 h-4 text-rose-600 flex-shrink-0" />
            )}
            <span className="font-medium">{notification.message}</span>
          </div>
        )}

        {/* Tab Navigation Menu */}
        <div className="flex overflow-x-auto gap-2 p-1.5 bg-slate-200/80 rounded-2xl text-xs font-bold text-slate-600 no-scrollbar">
          {[
            { id: 'metrics', label: 'Cooking & Dashboard', icon: ChefHat },
            { id: 'students', label: 'Students', icon: Users },
            { id: 'staff', label: 'Staff Members', icon: ShieldAlert },
            { id: 'overrides', label: 'Meal Overrides', icon: Sliders },
            { id: 'reports', label: 'Meal Reports', icon: FileText },
            { id: 'audit', label: 'Audit Logs', icon: Lock },
            { id: 'settings', label: 'System Settings', icon: Settings },
          ].map((tab) => {
            const Icon = tab.icon;
            return (
              <button
                key={tab.id}
                onClick={() => handleTabChange(tab.id)}
                className={`py-2.5 px-4 rounded-xl flex items-center gap-2 whitespace-nowrap transition-all ${
                  activeTab === tab.id
                    ? 'bg-white text-purple-700 shadow-sm'
                    : 'hover:text-slate-900'
                }`}
              >
                <Icon className="w-4 h-4" />
                <span>{tab.label}</span>
              </button>
            );
          })}
        </div>

        {/* TAB 1: METRICS & COOKING REQUIREMENT DASHBOARD (Section 11, 29) */}
        {activeTab === 'metrics' && metrics && (
          <div className="space-y-6 animate-fadeIn">
            {/* Top Stat Cards */}
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
              <div className="bg-white p-5 rounded-3xl border border-slate-200 shadow-sm">
                <span className="text-xs font-bold text-slate-500 uppercase">Registered Students</span>
                <div className="text-2xl sm:text-3xl font-black text-slate-900 mt-1">
                  {metrics.totalActiveStudents || 1000}
                </div>
                <span className="text-[11px] text-emerald-600 font-semibold mt-1 block">Active meal profiles</span>
              </div>

              <div className="bg-white p-5 rounded-3xl border border-slate-200 shadow-sm">
                <span className="text-xs font-bold text-slate-500 uppercase">Dining Staff</span>
                <div className="text-2xl sm:text-3xl font-black text-slate-900 mt-1">
                  {metrics.totalActiveStaff}
                </div>
                <span className="text-[11px] text-slate-400 mt-1 block">Distribution counters</span>
              </div>

              <div className="bg-white p-5 rounded-3xl border border-slate-200 shadow-sm">
                <span className="text-xs font-bold text-slate-500 uppercase">Today&apos;s Required</span>
                <div className="text-2xl sm:text-3xl font-black text-indigo-600 mt-1">
                  {metrics.today?.totalRequired || 0}
                </div>
                <span className="text-[11px] text-slate-500 mt-1 block">
                  {metrics.today?.totalServed || 0} served &bull; {metrics.today?.totalRemaining || 0} remaining
                </span>
              </div>

              <div className="bg-white p-5 rounded-3xl border border-slate-200 shadow-sm">
                <span className="text-xs font-bold text-slate-500 uppercase">Tomorrow Required</span>
                <div className="text-2xl sm:text-3xl font-black text-purple-600 mt-1">
                  {metrics.tomorrow?.totalRequired || 0}
                </div>
                <span className="text-[11px] text-purple-600 font-semibold mt-1 block">Kitchen cooking target</span>
              </div>
            </div>

            {/* Cooking Forecast Section (Section 11) */}
            <div className="bg-white rounded-3xl p-6 border border-slate-200 shadow-sm space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-4 border-b border-slate-100">
                <div>
                  <h3 className="text-lg font-bold text-slate-900 flex items-center gap-2">
                    <ChefHat className="w-5 h-5 text-purple-600" />
                    <span>Kitchen Cooking Requirement Forecast (Tomorrow)</span>
                  </h3>
                  <p className="text-xs text-slate-500">
                    Automatic calculation: Single meals + Double meals = Total food to prepare.
                  </p>
                </div>

                <div className="px-3.5 py-1.5 bg-purple-50 text-purple-700 text-xs font-bold rounded-xl border border-purple-200">
                  Target: {metrics.tomorrow?.date}
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                {(['BREAKFAST', 'LUNCH', 'DINNER'] as const).map((period) => {
                  const b = metrics.tomorrow?.breakdown?.[period] || { required: 0, singleCount: 0, doubleCount: 0 };
                  return (
                    <div key={period} className="p-5 bg-slate-50 rounded-2xl border border-slate-200 space-y-3">
                      <div className="flex justify-between items-center">
                        <span className="font-black text-sm uppercase tracking-wider text-slate-700">{period}</span>
                        <span className="text-xl font-black text-purple-700">{b.required}</span>
                      </div>
                      <div className="text-xs text-slate-500 space-y-1 bg-white p-3 rounded-xl border border-slate-100">
                        <div className="flex justify-between">
                          <span>Single Meals (&times;1):</span>
                          <strong className="text-slate-800">{b.singleCount}</strong>
                        </div>
                        <div className="flex justify-between">
                          <span>Double Meals (&times;2):</span>
                          <strong className="text-slate-800">{b.doubleCount} ({b.doubleCount * 2} meals)</strong>
                        </div>
                      </div>
                      <div className="text-[11px] text-slate-400 font-medium">
                        Total {period.toLowerCase()} required: <strong>{b.required} meals</strong>
                      </div>
                    </div>
                  );
                })}
              </div>

              <div className="p-4 bg-purple-900 text-white rounded-2xl flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <div>
                  <span className="text-xs text-purple-200 font-semibold uppercase tracking-wider block">Grand Total</span>
                  <div className="text-2xl font-black">
                    {metrics.tomorrow?.totalRequired || 0} Total Meals to Cook Tomorrow
                  </div>
                </div>
                <div className="text-xs text-purple-200">
                  10:00 PM Booking Deadline Status: <strong>{metrics.deadlineInfo?.isPassed ? 'CLOSED' : 'OPEN'}</strong>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* TAB 2: STUDENTS MANAGEMENT */}
        {activeTab === 'students' && (
          <div className="bg-white rounded-3xl p-6 border border-slate-200 shadow-sm space-y-4 animate-fadeIn">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-slate-100">
              <div>
                <h3 className="text-lg font-bold text-slate-900">Registered Students</h3>
                <p className="text-xs text-slate-500">Manage student meal identities and statuses</p>
              </div>

              <div className="flex gap-2">
                <div className="relative">
                  <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                  <input
                    type="text"
                    placeholder="Search ID, name, dept..."
                    value={studentSearch}
                    onChange={(e) => setStudentSearch(e.target.value)}
                    onKeyDown={(e) => e.key === 'Enter' && loadDataForTab('students')}
                    className="pl-9 pr-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs focus:outline-none focus:border-purple-600"
                  />
                </div>
                <button
                  onClick={() => setShowAddStudentModal(true)}
                  className="px-4 py-2 bg-purple-600 hover:bg-purple-700 text-white font-bold text-xs rounded-xl flex items-center gap-1.5 transition-colors"
                >
                  <Plus className="w-4 h-4" />
                  <span>Add Student</span>
                </button>
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-slate-100 text-slate-400 font-bold uppercase">
                    <th className="py-2.5">Serial</th>
                    <th className="py-2.5">Student ID</th>
                    <th className="py-2.5">Name</th>
                    <th className="py-2.5">Email</th>
                    <th className="py-2.5">Dept</th>
                    <th className="py-2.5">Batch</th>
                    <th className="py-2.5">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 font-medium">
                  {studentsList.map((s) => (
                    <tr key={s.id} className="hover:bg-slate-50">
                      <td className="py-3 font-mono font-bold text-slate-800">#{s.student_serial}</td>
                      <td className="py-3 font-mono text-purple-700 font-bold">{s.student_id}</td>
                      <td className="py-3 text-slate-900 font-semibold">{s.name}</td>
                      <td className="py-3 text-slate-500">{s.email}</td>
                      <td className="py-3 text-slate-700">{s.department}</td>
                      <td className="py-3 text-slate-500">{s.batch}</td>
                      <td className="py-3">
                        <span className={`px-2 py-0.5 rounded text-[10px] font-black uppercase ${
                          s.status === 'ACTIVE'
                            ? 'bg-emerald-100 text-emerald-800'
                            : 'bg-rose-100 text-rose-800'
                        }`}>
                          {s.status}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {/* Add Student Modal */}
            {showAddStudentModal && (
              <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-sm">
                <form onSubmit={handleCreateStudent} className="bg-white rounded-3xl max-w-md w-full p-6 shadow-2xl space-y-4">
                  <h4 className="text-lg font-bold text-slate-900">Add New Student Profile</h4>
                  <div>
                    <label className="text-xs font-semibold text-slate-600 block mb-1">Student Full Name</label>
                    <input
                      type="text"
                      required
                      value={newStudent.name}
                      onChange={(e) => setNewStudent({ ...newStudent, name: e.target.value })}
                      placeholder="e.g. Tanvir Hasan"
                      className="w-full p-2.5 border border-slate-200 rounded-xl text-xs"
                    />
                  </div>
                  <div>
                    <label className="text-xs font-semibold text-slate-600 block mb-1">University Email (@student.university.edu)</label>
                    <input
                      type="email"
                      required
                      value={newStudent.email}
                      onChange={(e) => setNewStudent({ ...newStudent, email: e.target.value })}
                      placeholder="student@student.university.edu"
                      className="w-full p-2.5 border border-slate-200 rounded-xl text-xs"
                    />
                  </div>
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="text-xs font-semibold text-slate-600 block mb-1">Student ID</label>
                      <input
                        type="text"
                        required
                        value={newStudent.studentId}
                        onChange={(e) => setNewStudent({ ...newStudent, studentId: e.target.value })}
                        placeholder="CSE230301"
                        className="w-full p-2.5 border border-slate-200 rounded-xl text-xs"
                      />
                    </div>
                    <div>
                      <label className="text-xs font-semibold text-slate-600 block mb-1">Serial Number</label>
                      <input
                        type="number"
                        required
                        value={newStudent.studentSerial}
                        onChange={(e) => setNewStudent({ ...newStudent, studentSerial: parseInt(e.target.value, 10) })}
                        className="w-full p-2.5 border border-slate-200 rounded-xl text-xs"
                      />
                    </div>
                  </div>
                  <div>
                    <label className="text-xs font-semibold text-slate-600 block mb-1">Department</label>
                    <input
                      type="text"
                      required
                      value={newStudent.department}
                      onChange={(e) => setNewStudent({ ...newStudent, department: e.target.value })}
                      placeholder="CSE, EEE, BBA..."
                      className="w-full p-2.5 border border-slate-200 rounded-xl text-xs"
                    />
                  </div>
                  <div className="flex gap-2 pt-2">
                    <button
                      type="button"
                      onClick={() => setShowAddStudentModal(false)}
                      className="flex-1 py-2.5 bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-xs rounded-xl"
                    >
                      Cancel
                    </button>
                    <button
                      type="submit"
                      className="flex-1 py-2.5 bg-purple-600 hover:bg-purple-700 text-white font-bold text-xs rounded-xl"
                    >
                      Save Student
                    </button>
                  </div>
                </form>
              </div>
            )}
          </div>
        )}

        {/* TAB 3: STAFF MEMBERS MANAGEMENT */}
        {activeTab === 'staff' && (
          <div className="bg-white rounded-3xl p-6 border border-slate-200 shadow-sm space-y-4 animate-fadeIn">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <div>
                <h3 className="text-lg font-bold text-slate-900">Staff Distribution Officers</h3>
                <p className="text-xs text-slate-500">Authorized personnel who can scan and redeem student meals</p>
              </div>
              <button
                onClick={() => setShowAddStaffModal(true)}
                className="px-4 py-2 bg-purple-600 hover:bg-purple-700 text-white font-bold text-xs rounded-xl flex items-center gap-1.5"
              >
                <Plus className="w-4 h-4" />
                <span>Add Staff</span>
              </button>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-slate-100 text-slate-400 font-bold uppercase">
                    <th className="py-2.5">Staff Code</th>
                    <th className="py-2.5">Name</th>
                    <th className="py-2.5">Email</th>
                    <th className="py-2.5">Department</th>
                    <th className="py-2.5">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 font-medium">
                  {staffList.map((st) => (
                    <tr key={st.id} className="hover:bg-slate-50">
                      <td className="py-3 font-mono font-bold text-amber-700">{st.staff_id}</td>
                      <td className="py-3 text-slate-900 font-semibold">{st.name}</td>
                      <td className="py-3 text-slate-500">{st.email}</td>
                      <td className="py-3 text-slate-700">{st.department}</td>
                      <td className="py-3">
                        <span className="px-2 py-0.5 rounded text-[10px] font-black uppercase bg-emerald-100 text-emerald-800">
                          {st.status}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {/* Add Staff Modal */}
            {showAddStaffModal && (
              <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-sm">
                <form onSubmit={handleCreateStaff} className="bg-white rounded-3xl max-w-md w-full p-6 shadow-2xl space-y-4">
                  <h4 className="text-lg font-bold text-slate-900">Add Staff Account</h4>
                  <div>
                    <label className="text-xs font-semibold text-slate-600 block mb-1">Staff Officer Name</label>
                    <input
                      type="text"
                      required
                      value={newStaff.name}
                      onChange={(e) => setNewStaff({ ...newStaff, name: e.target.value })}
                      placeholder="e.g. Rafiqul Islam"
                      className="w-full p-2.5 border border-slate-200 rounded-xl text-xs"
                    />
                  </div>
                  <div>
                    <label className="text-xs font-semibold text-slate-600 block mb-1">Staff Email (@university.edu)</label>
                    <input
                      type="email"
                      required
                      value={newStaff.email}
                      onChange={(e) => setNewStaff({ ...newStaff, email: e.target.value })}
                      placeholder="rafiq@university.edu"
                      className="w-full p-2.5 border border-slate-200 rounded-xl text-xs"
                    />
                  </div>
                  <div>
                    <label className="text-xs font-semibold text-slate-600 block mb-1">Staff ID Code</label>
                    <input
                      type="text"
                      required
                      value={newStaff.staffId}
                      onChange={(e) => setNewStaff({ ...newStaff, staffId: e.target.value })}
                      placeholder="STAFF003"
                      className="w-full p-2.5 border border-slate-200 rounded-xl text-xs"
                    />
                  </div>
                  <div className="flex gap-2 pt-2">
                    <button
                      type="button"
                      onClick={() => setShowAddStaffModal(false)}
                      className="flex-1 py-2.5 bg-slate-100 text-slate-700 font-bold text-xs rounded-xl"
                    >
                      Cancel
                    </button>
                    <button
                      type="submit"
                      className="flex-1 py-2.5 bg-purple-600 text-white font-bold text-xs rounded-xl"
                    >
                      Save Staff
                    </button>
                  </div>
                </form>
              </div>
            )}
          </div>
        )}

        {/* TAB 4: MEAL OVERRIDES (Section 6, 10) */}
        {activeTab === 'overrides' && (
          <div className="bg-white rounded-3xl p-6 border border-slate-200 shadow-sm space-y-4 animate-fadeIn max-w-xl">
            <div>
              <h3 className="text-lg font-bold text-slate-900">Admin Meal Deadline Override</h3>
              <p className="text-xs text-slate-500">
                Administrator privilege to modify any student&apos;s meal booking, even after the 10:00 PM deadline has passed.
              </p>
            </div>

            <form onSubmit={handleOverrideMeal} className="space-y-4 pt-2">
              <div>
                <label className="text-xs font-semibold text-slate-700 block mb-1">Student ID or Database UUID</label>
                <input
                  type="text"
                  required
                  placeholder="e.g. CSE230245"
                  value={overrideForm.studentId}
                  onChange={(e) => setOverrideForm({ ...overrideForm, studentId: e.target.value })}
                  className="w-full p-3 bg-slate-50 border border-slate-200 rounded-xl text-xs font-mono"
                />
              </div>

              <div>
                <label className="text-xs font-semibold text-slate-700 block mb-1">Target Meal Date</label>
                <input
                  type="date"
                  required
                  value={overrideForm.targetDate}
                  onChange={(e) => setOverrideForm({ ...overrideForm, targetDate: e.target.value })}
                  className="w-full p-3 bg-slate-50 border border-slate-200 rounded-xl text-xs"
                />
              </div>

              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="text-xs font-semibold text-slate-700 block mb-1">Breakfast (0-2)</label>
                  <input
                    type="number"
                    min="0"
                    max="2"
                    value={overrideForm.breakfast}
                    onChange={(e) => setOverrideForm({ ...overrideForm, breakfast: parseInt(e.target.value, 10) })}
                    className="w-full p-3 bg-slate-50 border border-slate-200 rounded-xl text-xs font-bold text-center"
                  />
                </div>
                <div>
                  <label className="text-xs font-semibold text-slate-700 block mb-1">Lunch (0-2)</label>
                  <input
                    type="number"
                    min="0"
                    max="2"
                    value={overrideForm.lunch}
                    onChange={(e) => setOverrideForm({ ...overrideForm, lunch: parseInt(e.target.value, 10) })}
                    className="w-full p-3 bg-slate-50 border border-slate-200 rounded-xl text-xs font-bold text-center"
                  />
                </div>
                <div>
                  <label className="text-xs font-semibold text-slate-700 block mb-1">Dinner (0-2)</label>
                  <input
                    type="number"
                    min="0"
                    max="2"
                    value={overrideForm.dinner}
                    onChange={(e) => setOverrideForm({ ...overrideForm, dinner: parseInt(e.target.value, 10) })}
                    className="w-full p-3 bg-slate-50 border border-slate-200 rounded-xl text-xs font-bold text-center"
                  />
                </div>
              </div>

              <button
                type="submit"
                className="w-full py-3.5 bg-purple-600 hover:bg-purple-700 text-white font-bold text-xs sm:text-sm rounded-xl transition-colors shadow-md"
              >
                APPLY EMERGENCY OVERRIDE
              </button>
            </form>
          </div>
        )}

        {/* TAB 5: REPORTS & CSV EXPORT (Section 34) */}
        {activeTab === 'reports' && (
          <div className="bg-white rounded-3xl p-6 border border-slate-200 shadow-sm space-y-4 animate-fadeIn">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-slate-100">
              <div>
                <h3 className="text-lg font-bold text-slate-900">Dining &amp; Consumption Reports</h3>
                <p className="text-xs text-slate-500">Historical summary of required vs served meals across meal periods</p>
              </div>

              <button
                onClick={handleDownloadCsv}
                className="px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs rounded-xl flex items-center gap-1.5 transition-colors shadow-sm"
              >
                <Download className="w-4 h-4" />
                <span>Export CSV Report</span>
              </button>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-slate-100 text-slate-400 font-bold uppercase">
                    <th className="py-2.5">Date</th>
                    <th className="py-2.5">Breakfast (Req/Srv)</th>
                    <th className="py-2.5">Lunch (Req/Srv)</th>
                    <th className="py-2.5">Dinner (Req/Srv)</th>
                    <th className="py-2.5">Total Required</th>
                    <th className="py-2.5">Total Served</th>
                    <th className="py-2.5 text-right">Served %</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 font-medium">
                  {reportsList.map((r, i) => {
                    const percent = r.totalReq > 0 ? Math.round((r.totalSrv / r.totalReq) * 100) : 0;
                    return (
                      <tr key={i} className="hover:bg-slate-50">
                        <td className="py-3 font-bold text-slate-800">{r.date}</td>
                        <td className="py-3 text-slate-600">{r.breakfastReq} / <strong className="text-emerald-700">{r.breakfastSrv}</strong></td>
                        <td className="py-3 text-slate-600">{r.lunchReq} / <strong className="text-emerald-700">{r.lunchSrv}</strong></td>
                        <td className="py-3 text-slate-600">{r.dinnerReq} / <strong className="text-emerald-700">{r.dinnerSrv}</strong></td>
                        <td className="py-3 font-bold text-slate-900">{r.totalReq}</td>
                        <td className="py-3 font-bold text-emerald-700">{r.totalSrv}</td>
                        <td className="py-3 text-right">
                          <span className="px-2 py-0.5 bg-slate-100 text-slate-700 font-bold rounded">
                            {percent}%
                          </span>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* TAB 6: AUDIT LOGS (Section 35) */}
        {activeTab === 'audit' && (
          <div className="bg-white rounded-3xl p-6 border border-slate-200 shadow-sm space-y-4 animate-fadeIn">
            <div>
              <h3 className="text-lg font-bold text-slate-900">Security &amp; Transaction Audit Trail</h3>
              <p className="text-xs text-slate-500">Immutable record of redemptions, scans, deadline overrides, and logins</p>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-slate-100 text-slate-400 font-bold uppercase">
                    <th className="py-2.5">Timestamp</th>
                    <th className="py-2.5">Action</th>
                    <th className="py-2.5">User</th>
                    <th className="py-2.5">Target</th>
                    <th className="py-2.5">Status</th>
                    <th className="py-2.5">Details</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 font-medium">
                  {auditLogs.map((log) => (
                    <tr key={log.id} className="hover:bg-slate-50">
                      <td className="py-3 text-slate-400 font-mono">
                        {new Date(log.created_at).toLocaleString([], { dateStyle: 'short', timeStyle: 'short' })}
                      </td>
                      <td className="py-3 font-bold text-purple-700">{log.action}</td>
                      <td className="py-3 text-slate-600">{log.user_email || 'System'}</td>
                      <td className="py-3 text-slate-500">{log.target_type}</td>
                      <td className="py-3">
                        <span className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase ${
                          log.status === 'SUCCESS' ? 'bg-emerald-100 text-emerald-800' : 'bg-rose-100 text-rose-800'
                        }`}>
                          {log.status}
                        </span>
                      </td>
                      <td className="py-3 text-[11px] text-slate-500 font-mono truncate max-w-xs">
                        {JSON.stringify(log.metadata || {})}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* TAB 7: SYSTEM SETTINGS (Section 38, 48) */}
        {activeTab === 'settings' && (
          <div className="bg-white rounded-3xl p-6 border border-slate-200 shadow-sm space-y-6 animate-fadeIn max-w-2xl">
            <div>
              <h3 className="text-lg font-bold text-slate-900">System &amp; Meal Configuration</h3>
              <p className="text-xs text-slate-500">Configure email domain policies, deadlines, and meal quotas</p>
            </div>

            <div className="space-y-4">
              <div className="p-4 bg-slate-50 rounded-2xl border border-slate-200">
                <label className="text-xs font-bold text-slate-700 block mb-1">
                  Allowed Student Google Email Domain
                </label>
                <div className="flex gap-2">
                  <input
                    type="text"
                    defaultValue={settingsData.systemSettings['allowed_student_domain'] || '@student.university.edu'}
                    id="student_domain_input"
                    className="flex-1 p-2 bg-white border border-slate-200 rounded-xl text-xs font-mono"
                  />
                  <button
                    onClick={() => {
                      const val = (document.getElementById('student_domain_input') as HTMLInputElement)?.value;
                      handleUpdateSetting('allowed_student_domain', val);
                    }}
                    className="px-4 py-2 bg-purple-600 text-white font-bold text-xs rounded-xl"
                  >
                    Save
                  </button>
                </div>
              </div>

              <div className="p-4 bg-slate-50 rounded-2xl border border-slate-200">
                <label className="text-xs font-bold text-slate-700 block mb-1">
                  Daily Meal Booking Cutoff Deadline
                </label>
                <div className="flex gap-2">
                  <input
                    type="time"
                    step="1"
                    defaultValue={settingsData.systemSettings['default_booking_deadline'] || '22:00:00'}
                    id="deadline_input"
                    className="flex-1 p-2 bg-white border border-slate-200 rounded-xl text-xs font-mono"
                  />
                  <button
                    onClick={() => {
                      const val = (document.getElementById('deadline_input') as HTMLInputElement)?.value;
                      handleUpdateSetting('default_booking_deadline', val);
                    }}
                    className="px-4 py-2 bg-purple-600 text-white font-bold text-xs rounded-xl"
                  >
                    Save
                  </button>
                </div>
              </div>

              <div className="p-4 bg-slate-50 rounded-2xl border border-slate-200 flex items-center justify-between">
                <div>
                  <div className="text-xs font-bold text-slate-800">Emergency Booking Override</div>
                  <div className="text-[11px] text-slate-500">Temporarily permits student changes past 10:00 PM</div>
                </div>
                <button
                  onClick={() => {
                    const current = settingsData.systemSettings['booking_deadline_override'] === 'true';
                    handleUpdateSetting('booking_deadline_override', current ? 'false' : 'true');
                  }}
                  className={`px-4 py-2 rounded-xl text-xs font-bold transition-colors ${
                    settingsData.systemSettings['booking_deadline_override'] === 'true'
                      ? 'bg-rose-600 text-white'
                      : 'bg-slate-200 text-slate-700'
                  }`}
                >
                  {settingsData.systemSettings['booking_deadline_override'] === 'true' ? 'Override ACTIVE' : 'Override Disabled'}
                </button>
              </div>
            </div>
          </div>
        )}
      </main>
    </div>
  );
}
