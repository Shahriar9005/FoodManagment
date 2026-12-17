'use client';

import React from 'react';
import { X, ShieldCheck, Download, AlertCircle } from 'lucide-react';
import { MealItem } from '../lib/types';

interface QRModalProps {
  meal: MealItem | null;
  studentName: string;
  studentId: string;
  onClose: () => void;
}

export const QRModal: React.FC<QRModalProps> = ({ meal, studentName, studentId, onClose }) => {
  if (!meal) return null;

  const formattedDate = new Date(meal.mealDate).toLocaleDateString('en-GB', {
    day: '2-digit',
    month: 'long',
    year: 'numeric',
  });

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/75 backdrop-blur-sm animate-fadeIn">
      <div 
        className="bg-white rounded-3xl max-w-sm w-full p-6 text-center shadow-2xl border border-slate-100 relative overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Decorative background glow */}
        <div className="absolute top-0 left-1/2 -translate-x-1/2 w-48 h-48 bg-indigo-500/10 rounded-full blur-2xl pointer-events-none" />

        {/* Close Button */}
        <button
          onClick={onClose}
          className="absolute top-4 right-4 p-2 text-slate-400 hover:text-slate-600 hover:bg-slate-100 rounded-full transition-colors"
        >
          <X className="w-5 h-5" />
        </button>

        {/* Header Info */}
        <div className="mb-4">
          <span className="inline-block px-3 py-1 bg-indigo-50 text-indigo-700 text-xs font-bold uppercase tracking-wider rounded-full mb-2">
            Secure Digital Meal Pass
          </span>
          <h3 className="text-2xl font-black text-slate-900 tracking-tight capitalize">
            {meal.mealType.toLowerCase()}
          </h3>
          <p className="text-sm font-semibold text-indigo-600">
            {meal.quantity} {meal.quantity === 1 ? 'Meal' : 'Meals'}
          </p>
          <p className="text-xs text-slate-500 mt-0.5">{formattedDate}</p>
        </div>

        {/* QR Code Frame */}
        <div className="p-3 bg-white border-2 border-slate-100 rounded-2xl shadow-inner inline-block my-2">
          {meal.qrDataUrl ? (
            <img
              src={meal.qrDataUrl}
              alt="Meal QR Code"
              className="w-56 h-56 mx-auto rounded-xl"
            />
          ) : (
            <div className="w-56 h-56 flex flex-col items-center justify-center bg-slate-50 rounded-xl text-slate-400">
              <AlertCircle className="w-8 h-8 mb-2" />
              <span className="text-xs">QR unavailable</span>
            </div>
          )}
        </div>

        {/* Student & Instructions */}
        <div className="mt-4 p-3 bg-slate-50 rounded-xl border border-slate-100 text-xs text-slate-600">
          <div className="font-semibold text-slate-800 text-sm">{studentName}</div>
          <div className="text-slate-500 font-mono mb-2">ID: {studentId}</div>
          <div className="flex items-center justify-center gap-1.5 text-emerald-700 font-medium">
            <ShieldCheck className="w-4 h-4 text-emerald-600" />
            <span>Show this QR code to meal staff.</span>
          </div>
        </div>

        <p className="text-[11px] text-slate-400 mt-3">
          Single-use cryptographic claim. Server verified upon scan.
        </p>

        <button
          onClick={onClose}
          className="mt-4 w-full py-3 bg-slate-900 hover:bg-slate-800 text-white font-semibold rounded-xl text-sm transition-colors"
        >
          Close Pass
        </button>
      </div>
    </div>
  );
};
