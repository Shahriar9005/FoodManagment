'use client';

import React, { useState, useEffect, useRef } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { 
  Camera, 
  ArrowLeft, 
  CheckCircle2, 
  XCircle, 
  AlertTriangle, 
  ShieldCheck, 
  Sparkles,
  RefreshCw,
  QrCode,
  Volume2
} from 'lucide-react';
import { Navbar } from '../../../components/Navbar';
import { UserProfile } from '../../../lib/types';
import { fetchWithAuth, getStoredToken, playScanSound } from '../../../lib/api';

export default function StaffScannerPage() {
  const router = useRouter();
  const [user, setUser] = useState<UserProfile | null>(null);
  const [loading, setLoading] = useState(true);

  // Scanner States
  const [scannerActive, setScannerActive] = useState(false);
  const [manualToken, setManualToken] = useState('');
  const [scanningLoading, setScanningLoading] = useState(false);
  const [servingLoading, setServingLoading] = useState(false);

  // Scan Result State
  const [scanResult, setScanResult] = useState<{
    status: 'IDLE' | 'VALID' | 'ALREADY_USED' | 'INVALID' | 'WRONG_MEAL' | 'EXPIRED' | 'ACCOUNT_ERROR';
    message: string;
    token?: string;
    student?: {
      serial: number;
      name: string;
      department: string;
      studentId: string;
    };
    meal?: {
      type: string;
      quantity: number;
      date: string;
    };
    usedAt?: string;
    servedBy?: string;
  }>({
    status: 'IDLE',
    message: '',
  });

  // Served Confirmation State
  const [servedResult, setServedResult] = useState<any | null>(null);

  // HTML5QrCode instance reference
  const html5QrCodeRef = useRef<any>(null);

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
        }
      })
      .catch(() => router.push('/'))
      .finally(() => setLoading(false));

    return () => {
      stopCameraScanner();
    };
  }, []);

  // Initialize html5-qrcode scanner
  const startCameraScanner = async () => {
    try {
      const { Html5Qrcode } = await import('html5-qrcode');
      if (!html5QrCodeRef.current) {
        html5QrCodeRef.current = new Html5Qrcode('qr-reader-viewport');
      }

      await html5QrCodeRef.current.start(
        { facingMode: 'environment' }, // Rear camera on mobile
        {
          fps: 10,
          qrbox: { width: 250, height: 250 },
        },
        (decodedText: string) => {
          handleTokenScanned(decodedText);
          stopCameraScanner();
        },
        () => {
          // ignore scan frame errors
        }
      );

      setScannerActive(true);
    } catch (err: any) {
      console.error('Camera start error:', err);
      alert('Camera access failed or permission denied. You can test by entering the token manually.');
    }
  };

  const stopCameraScanner = async () => {
    if (html5QrCodeRef.current && scannerActive) {
      try {
        await html5QrCodeRef.current.stop();
        html5QrCodeRef.current.clear();
      } catch (err) {
        // ignore
      }
      setScannerActive(false);
    }
  };

  // Step 1: Handle Token Scanned (validates without consuming yet)
  const handleTokenScanned = async (tokenStr: string) => {
    if (!tokenStr) return;
    setScanningLoading(true);
    setServedResult(null);

    try {
      const res = await fetchWithAuth('/staff/scan', {
        method: 'POST',
        body: JSON.stringify({ token: tokenStr }),
      });

      if (res.status === 'VALID') {
        playScanSound('success');
      } else if (res.status === 'ALREADY_USED') {
        playScanSound('already_used');
      } else {
        playScanSound('error');
      }

      setScanResult({
        status: res.status,
        message: res.message,
        token: tokenStr,
        student: res.student,
        meal: res.meal,
        usedAt: res.usedAt,
        servedBy: res.servedBy,
      });
    } catch (err: any) {
      playScanSound('error');
      setScanResult({
        status: 'INVALID',
        message: err.message || 'Failed to verify token with server',
        token: tokenStr,
      });
    } finally {
      setScanningLoading(false);
    }
  };

  // Step 2: Confirm and Redeem Meal (Atomic PostgreSQL transaction)
  const handleServeMeal = async () => {
    if (!scanResult.token) return;
    setServingLoading(true);

    try {
      const res = await fetchWithAuth('/staff/redeem', {
        method: 'POST',
        body: JSON.stringify({ token: scanResult.token }),
      });

      if (res.success) {
        playScanSound('success');
        setServedResult(res);
        setScanResult({ status: 'IDLE', message: '' });
      }
    } catch (err: any) {
      playScanSound('already_used');
      setScanResult({
        status: 'ALREADY_USED',
        message: err.message || 'This meal has already been served.',
      });
    } finally {
      setServingLoading(false);
    }
  };

  const resetForNextStudent = () => {
    setScanResult({ status: 'IDLE', message: '' });
    setServedResult(null);
    setManualToken('');
    startCameraScanner();
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-slate-900 flex items-center justify-center text-white">
        <div className="w-10 h-10 border-4 border-amber-500 border-t-transparent rounded-full animate-spin" />
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 flex flex-col">
      <Navbar user={user} activeRole="STAFF" />

      <main className="flex-1 max-w-xl mx-auto w-full px-4 py-4 sm:py-6 flex flex-col space-y-4">
        {/* Navigation Bar */}
        <div className="flex items-center justify-between">
          <Link
            href="/staff"
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-400 hover:text-white"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Staff Dashboard</span>
          </Link>
          <div className="flex items-center gap-2 text-xs text-amber-400 font-bold bg-amber-500/10 px-3 py-1 rounded-full border border-amber-500/20">
            <Volume2 className="w-3.5 h-3.5" />
            <span>Audio &amp; Vibration Feedback Active</span>
          </div>
        </div>

        {/* 1. CAMERA SCANNER VIEWPORT */}
        <div className="bg-slate-900 border border-slate-800 rounded-3xl p-4 shadow-2xl relative overflow-hidden flex flex-col items-center">
          <div className="w-full flex items-center justify-between mb-3 px-1">
            <h2 className="text-sm font-bold text-white flex items-center gap-2">
              <Camera className="w-4 h-4 text-amber-400" />
              <span>Camera QR Scanner</span>
            </h2>
            <button
              onClick={scannerActive ? stopCameraScanner : startCameraScanner}
              className="text-xs font-semibold px-3 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 transition-colors"
            >
              {scannerActive ? 'Turn Off Camera' : 'Turn On Camera'}
            </button>
          </div>

          {/* Video Container */}
          <div className="w-full max-w-xs h-64 bg-slate-950 rounded-2xl border border-slate-800 relative flex items-center justify-center overflow-hidden">
            <div id="qr-reader-viewport" className="w-full h-full" />
            {!scannerActive && (
              <div className="absolute inset-0 flex flex-col items-center justify-center p-4 text-center bg-slate-950/90">
                <QrCode className="w-12 h-12 text-slate-600 mb-2" />
                <p className="text-xs text-slate-400 font-medium">Camera is currently paused.</p>
                <button
                  onClick={startCameraScanner}
                  className="mt-3 px-4 py-2 bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-xs rounded-xl shadow-md transition-colors"
                >
                  Start Camera
                </button>
              </div>
            )}
          </div>

          {/* Fallback Manual Token Input */}
          <div className="w-full mt-4 pt-3 border-t border-slate-800 flex gap-2">
            <input
              type="text"
              placeholder="Or enter token / demo claim..."
              value={manualToken}
              onChange={(e) => setManualToken(e.target.value)}
              className="flex-1 bg-slate-950 border border-slate-800 text-white rounded-xl px-3.5 py-2 text-xs focus:outline-none focus:border-amber-500 font-mono"
            />
            <button
              onClick={() => handleTokenScanned(manualToken)}
              disabled={!manualToken || scanningLoading}
              className="px-4 py-2 bg-slate-800 hover:bg-slate-700 text-amber-400 font-bold text-xs rounded-xl border border-slate-700 disabled:opacity-40 transition-colors"
            >
              Verify
            </button>
          </div>
        </div>

        {/* 2. SCAN RESULT DISPLAY (Sections 21, 22, 27) */}

        {/* LOADING INDICATOR */}
        {scanningLoading && (
          <div className="p-6 bg-slate-900 rounded-3xl border border-slate-800 text-center animate-pulse">
            <RefreshCw className="w-8 h-8 text-amber-400 animate-spin mx-auto mb-2" />
            <p className="text-sm font-bold text-white">Verifying Token with PostgreSQL Database...</p>
          </div>
        )}

        {/* A. VALID MEAL SCAN RESULT */}
        {scanResult.status === 'VALID' && scanResult.student && scanResult.meal && (
          <div className="bg-emerald-950/40 border-2 border-emerald-500/60 rounded-3xl p-6 shadow-2xl animate-fadeIn space-y-4">
            <div className="flex items-center gap-2.5 text-emerald-400 font-black text-lg">
              <CheckCircle2 className="w-7 h-7 text-emerald-400 flex-shrink-0" />
              <span>✓ VALID MEAL</span>
            </div>

            <div className="grid grid-cols-2 gap-3 text-xs bg-slate-900/90 p-4 rounded-2xl border border-emerald-500/30">
              <div>
                <span className="text-slate-400 block font-medium">Student Serial:</span>
                <span className="text-lg font-black font-mono text-emerald-400">
                  #{scanResult.student.serial}
                </span>
              </div>
              <div>
                <span className="text-slate-400 block font-medium">Student ID:</span>
                <span className="text-base font-bold font-mono text-white">
                  {scanResult.student.studentId}
                </span>
              </div>
              <div className="col-span-2">
                <span className="text-slate-400 block font-medium">Student Name:</span>
                <span className="text-base font-bold text-white">{scanResult.student.name}</span>
              </div>
              <div>
                <span className="text-slate-400 block font-medium">Department:</span>
                <span className="text-sm font-semibold text-slate-200">{scanResult.student.department}</span>
              </div>
              <div>
                <span className="text-slate-400 block font-medium">Meal Type:</span>
                <span className="text-sm font-bold text-amber-400 uppercase">{scanResult.meal.type}</span>
              </div>
              <div>
                <span className="text-slate-400 block font-medium">Portions to Issue:</span>
                <span className="text-lg font-black text-white">
                  {scanResult.meal.quantity} {scanResult.meal.quantity === 1 ? 'Meal' : 'Meals'}
                </span>
              </div>
              <div>
                <span className="text-slate-400 block font-medium">Claim Date:</span>
                <span className="text-xs font-semibold text-slate-300">{scanResult.meal.date}</span>
              </div>
            </div>

            {/* Large Serve Meal Button */}
            <button
              onClick={handleServeMeal}
              disabled={servingLoading}
              className="w-full py-4 bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-black text-lg rounded-2xl shadow-xl shadow-emerald-500/30 flex items-center justify-center gap-2 transition-all hover:scale-[1.02] disabled:opacity-50"
            >
              {servingLoading ? (
                <>
                  <RefreshCw className="w-5 h-5 animate-spin" />
                  <span>Processing Transaction...</span>
                </>
              ) : (
                <>
                  <CheckCircle2 className="w-6 h-6" />
                  <span>SERVE MEAL</span>
                </>
              )}
            </button>
          </div>
        )}

        {/* B. ALREADY USED SCAN RESULT (Section 23, 24, 27) */}
        {scanResult.status === 'ALREADY_USED' && (
          <div className="bg-rose-950/50 border-2 border-rose-500 rounded-3xl p-6 shadow-2xl animate-shake space-y-3 text-center">
            <XCircle className="w-12 h-12 text-rose-500 mx-auto" />
            <h3 className="text-2xl font-black text-rose-400">✗ ALREADY USED</h3>
            <p className="text-sm text-slate-200 font-medium">
              This meal QR has already been redeemed.
            </p>
            {scanResult.usedAt && (
              <div className="text-xs text-rose-300 bg-slate-950/60 p-3 rounded-xl border border-rose-500/30 inline-block">
                Redeemed at: <strong>{scanResult.usedAt}</strong>
                {scanResult.servedBy && ` by ${scanResult.servedBy}`}
              </div>
            )}
            <div className="pt-2">
              <button
                onClick={resetForNextStudent}
                className="w-full py-3 bg-slate-800 hover:bg-slate-700 text-white font-bold text-xs rounded-xl transition-colors"
              >
                Scan Next Student
              </button>
            </div>
          </div>
        )}

        {/* C. INVALID QR */}
        {scanResult.status === 'INVALID' && (
          <div className="bg-rose-950/40 border border-rose-500/50 rounded-3xl p-6 text-center space-y-3">
            <AlertTriangle className="w-10 h-10 text-rose-400 mx-auto" />
            <h3 className="text-xl font-black text-rose-400">✗ INVALID QR</h3>
            <p className="text-xs text-slate-300">{scanResult.message || 'This QR code is not valid.'}</p>
            <button
              onClick={resetForNextStudent}
              className="mt-2 w-full py-3 bg-slate-800 text-white font-bold text-xs rounded-xl"
            >
              Try Again
            </button>
          </div>
        )}

        {/* D. WRONG MEAL / EXPIRED / ACCOUNT ERROR */}
        {(scanResult.status === 'WRONG_MEAL' || scanResult.status === 'EXPIRED' || scanResult.status === 'ACCOUNT_ERROR') && (
          <div className="bg-amber-950/40 border border-amber-500/50 rounded-3xl p-6 text-center space-y-3">
            <AlertTriangle className="w-10 h-10 text-amber-400 mx-auto" />
            <h3 className="text-xl font-black text-amber-400">
              {scanResult.status === 'WRONG_MEAL' ? '✗ WRONG MEAL' : scanResult.status === 'EXPIRED' ? '✗ EXPIRED QR' : '✗ ACCOUNT ERROR'}
            </h3>
            <p className="text-xs text-slate-300">{scanResult.message}</p>
            <button
              onClick={resetForNextStudent}
              className="mt-2 w-full py-3 bg-slate-800 text-white font-bold text-xs rounded-xl"
            >
              Scan Next
            </button>
          </div>
        )}

        {/* 3. SERVED CONFIRMATION SCREEN (Section 22) */}
        {servedResult && (
          <div className="bg-emerald-950/60 border-2 border-emerald-400 rounded-3xl p-6 shadow-2xl text-center space-y-4 animate-fadeIn">
            <div className="w-14 h-14 bg-emerald-500 text-slate-950 rounded-full flex items-center justify-center mx-auto shadow-lg shadow-emerald-500/40">
              <CheckCircle2 className="w-8 h-8" />
            </div>

            <div>
              <span className="text-xs font-black uppercase tracking-wider text-emerald-400">
                Transaction Committed
              </span>
              <h3 className="text-2xl font-black text-white mt-0.5">
                ✓ MEAL SERVED SUCCESSFULLY
              </h3>
            </div>

            <div className="bg-slate-950/90 rounded-2xl p-4 text-xs text-left space-y-1.5 border border-emerald-500/30">
              <div className="flex justify-between">
                <span className="text-slate-400">Student:</span>
                <span className="text-white font-bold">{servedResult.student?.name}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-400">Department:</span>
                <span className="text-slate-200">{servedResult.student?.department}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-400">Student ID:</span>
                <span className="text-emerald-400 font-mono font-bold">{servedResult.student?.studentId}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-400">Meal:</span>
                <span className="text-amber-400 font-bold uppercase">{servedResult.meal}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-400">Quantity:</span>
                <span className="text-white font-black text-sm">{servedResult.quantity}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-400">Served at:</span>
                <span className="text-slate-200">{servedResult.servedAt}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-400">Served by:</span>
                <span className="text-slate-200 font-mono">{servedResult.servedBy}</span>
              </div>
            </div>

            <button
              onClick={resetForNextStudent}
              className="w-full py-4 bg-amber-500 hover:bg-amber-400 text-slate-950 font-black text-base rounded-2xl shadow-lg transition-all hover:scale-105"
            >
              SCAN NEXT STUDENT
            </button>
          </div>
        )}
      </main>
    </div>
  );
}
