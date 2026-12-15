import React, { useCallback, useEffect, useState } from 'react';
import { BadgeCheck, Camera, CreditCard, RefreshCw, UploadCloud } from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import {
  fetchVerificationOverview,
  submitVerificationApplication,
  type VerificationPlanItem,
  type VerificationRequestItem,
} from '../lib/economyService';

export const VerificationPage: React.FC = () => {
  const { user, refreshUser } = useAuth();
  const [plans, setPlans] = useState<VerificationPlanItem[]>([]);
  const [requests, setRequests] = useState<VerificationRequestItem[]>([]);
  const [statusData, setStatusData] = useState<Record<string, unknown>>({});
  const [loading, setLoading] = useState(true);

  const [selectedPlanId, setSelectedPlanId] = useState('');
  const [badgeType, setBadgeType] = useState<'BLUE' | 'GOLD'>('BLUE');
  const [fullName, setFullName] = useState('');
  const [documentType, setDocumentType] = useState('NATIONAL_ID');
  const [paymentMethod, setPaymentMethod] = useState('WALLET_COINS');
  const [transactionId, setTransactionId] = useState('');
  const [note, setNote] = useState('');
  const [frontFile, setFrontFile] = useState<File | null>(null);
  const [backFile, setBackFile] = useState<File | null>(null);
  const [selfieFile, setSelfieFile] = useState<File | null>(null);

  const [submitting, setSubmitting] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'error' | 'success'; text: string } | null>(null);

  const load = useCallback(async () => {
    if (!user?.handle) return;
    setLoading(true);
    try {
      const res = await fetchVerificationOverview(user.handle);
      setStatusData(res.status);
      setPlans(res.plans);
      setRequests(res.requests);
      if (res.plans[0] && !selectedPlanId) {
        setSelectedPlanId(res.plans[0].id);
        setBadgeType(res.plans[0].badge_type === 'GOLD' ? 'GOLD' : 'BLUE');
      }
      if (!fullName && user.name) setFullName(user.name);
    } finally {
      setLoading(false);
    }
  }, [fullName, selectedPlanId, user?.handle, user?.name]);

  useEffect(() => {
    void load();
  }, [load]);

  const isVerifiedActive = Boolean(
    user?.verification_badge || user?.is_verified || statusData.active
  );

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!frontFile || !backFile || !selfieFile) {
      setFeedback({
        type: 'error',
        text: 'Please upload Front ID, Back ID, and Selfie photos.',
      });
      return;
    }
    setSubmitting(true);
    setFeedback(null);
    try {
      await submitVerificationApplication({
        planId: selectedPlanId,
        badgeType,
        fullName,
        documentType,
        paymentMethod,
        transactionId,
        frontFile,
        backFile,
        selfieFile,
        note,
      });
      setFeedback({
        type: 'success',
        text: 'Verification application submitted! Reviewed in AvSocial Admin.',
      });
      setFrontFile(null);
      setBackFile(null);
      setSelfieFile(null);
      await Promise.all([load(), refreshUser()]);
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'Submission failed.',
      });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-black text-gray-900 dark:text-white flex items-center gap-2">
            <BadgeCheck className="w-6 h-6 text-[#1877F2]" /> Verification Badge
          </h1>
          <p className="text-xs text-gray-500 dark:text-zinc-400 mt-0.5">
            Apply for a Blue or Gold verified checkmark synced with AvSocial Admin.
          </p>
        </div>
        <button
          type="button"
          onClick={() => void load()}
          className="p-2 rounded-xl bg-white dark:bg-[#17181E] border border-gray-200 dark:border-[#2D303A] text-gray-600 dark:text-zinc-300 shadow-sm"
        >
          <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
        </button>
      </div>

      {/* Current Status */}
      <div className="bg-white dark:bg-[#17181E] border border-gray-200 dark:border-[#2D303A] rounded-2xl p-5 flex items-center justify-between shadow-sm">
        <div>
          <p className="text-xs text-gray-500 dark:text-zinc-400">Badge Status</p>
          <p className="text-lg font-black text-gray-900 dark:text-white mt-0.5">
            {isVerifiedActive
              ? `Verified (${String(user?.badge_type || statusData.badge_type || 'BLUE')})`
              : 'Not Verified'}
          </p>
        </div>
        <BadgeCheck
          className={`w-10 h-10 ${
            isVerifiedActive
              ? String(user?.badge_type || statusData.badge_type).toUpperCase() === 'GOLD'
                ? 'text-[#FFB800]'
                : 'text-[#1877F2]'
              : 'text-gray-300 dark:text-zinc-700'
          }`}
        />
      </div>

      {feedback && (
        <div
          className={`p-3.5 rounded-xl border text-xs ${
            feedback.type === 'error'
              ? 'bg-red-50 dark:bg-red-500/10 border-red-200 dark:border-red-500/30 text-red-700 dark:text-red-300'
              : 'bg-emerald-50 dark:bg-emerald-500/10 border-emerald-200 dark:border-emerald-500/30 text-emerald-700 dark:text-emerald-300'
          }`}
        >
          {feedback.text}
        </div>
      )}

      {/* Plans */}
      {plans.length > 0 && (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          {plans.map((p) => {
            const active = selectedPlanId === p.id;
            const isGold = p.badge_type.toUpperCase() === 'GOLD';
            return (
              <button
                key={p.id}
                type="button"
                onClick={() => {
                  setSelectedPlanId(p.id);
                  setBadgeType(isGold ? 'GOLD' : 'BLUE');
                }}
                className={`text-left p-4 rounded-2xl border-2 transition-all ${
                  active
                    ? 'border-[#7000FF] bg-purple-50/70 dark:bg-purple-500/10'
                    : 'border-gray-200 dark:border-[#2D303A] bg-white dark:bg-[#17181E]'
                }`}
              >
                <div className="flex items-center justify-between">
                  <span className="text-sm font-black text-gray-900 dark:text-white">
                    {p.plan_name}
                  </span>
                  <BadgeCheck className={`w-5 h-5 ${isGold ? 'text-[#FFB800]' : 'text-[#1877F2]'}`} />
                </div>
                <p className="text-xs text-gray-500 dark:text-zinc-400 mt-1">
                  {p.coin_cost.toLocaleString()} coins (${p.price_usd}) · {p.duration_days} days
                </p>
              </button>
            );
          })}
        </div>
      )}

      {/* Application Form */}
      <form
        onSubmit={handleSubmit}
        className="bg-white dark:bg-[#17181E] border border-gray-200 dark:border-[#2D303A] rounded-2xl p-5 space-y-4 shadow-sm"
      >
        <h2 className="text-sm font-bold text-gray-900 dark:text-white">
          Submit Verification Request
        </h2>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <input
            type="text"
            required
            value={fullName}
            onChange={(e) => setFullName(e.target.value)}
            placeholder="Full Legal Name"
            className="px-3.5 py-2.5 bg-gray-50 dark:bg-[#0F1014] border border-gray-200 dark:border-[#2D303A] rounded-xl text-xs text-gray-900 dark:text-white"
          />
          <select
            value={documentType}
            onChange={(e) => setDocumentType(e.target.value)}
            className="px-3.5 py-2.5 bg-gray-50 dark:bg-[#0F1014] border border-gray-200 dark:border-[#2D303A] rounded-xl text-xs text-gray-900 dark:text-white"
          >
            <option value="NATIONAL_ID">National ID</option>
            <option value="PASSPORT">Passport</option>
            <option value="DRIVING_LICENSE">Driving License</option>
          </select>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <select
            value={paymentMethod}
            onChange={(e) => setPaymentMethod(e.target.value)}
            className="px-3.5 py-2.5 bg-gray-50 dark:bg-[#0F1014] border border-gray-200 dark:border-[#2D303A] rounded-xl text-xs text-gray-900 dark:text-white"
          >
            <option value="WALLET_COINS">Pay with Wallet Coins</option>
            <option value="BKASH">bKash Manual</option>
            <option value="NAGAD">Nagad Manual</option>
          </select>
          <input
            type="text"
            value={transactionId}
            onChange={(e) => setTransactionId(e.target.value)}
            placeholder="Transaction ID (if manual payment)"
            className="px-3.5 py-2.5 bg-gray-50 dark:bg-[#0F1014] border border-gray-200 dark:border-[#2D303A] rounded-xl text-xs text-gray-900 dark:text-white"
          />
        </div>

        <div className="grid grid-cols-3 gap-2.5">
          {[
            { label: 'Front ID', file: frontFile, setFile: setFrontFile, icon: CreditCard },
            { label: 'Back ID', file: backFile, setFile: setBackFile, icon: CreditCard },
            { label: 'Selfie', file: selfieFile, setFile: setSelfieFile, icon: Camera },
          ].map((doc) => {
            const Icon = doc.icon;
            return (
              <label
                key={doc.label}
                className={`cursor-pointer rounded-xl border p-3 flex flex-col items-center justify-center text-center gap-1.5 ${
                  doc.file
                    ? 'bg-purple-50 dark:bg-purple-500/15 border-purple-500 text-purple-800 dark:text-purple-200'
                    : 'bg-gray-50 dark:bg-[#0F1014] border-gray-200 dark:border-[#2D303A] text-gray-500 dark:text-zinc-400'
                }`}
              >
                <Icon className="w-5 h-5" />
                <span className="text-[11px] font-bold truncate max-w-full">
                  {doc.file ? doc.file.name : doc.label}
                </span>
                <input
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={(e) => doc.setFile(e.target.files?.[0] ?? null)}
                />
              </label>
            );
          })}
        </div>

        <textarea
          rows={2}
          value={note}
          onChange={(e) => setNote(e.target.value)}
          placeholder="Optional note..."
          className="w-full p-3 bg-gray-50 dark:bg-[#0F1014] border border-gray-200 dark:border-[#2D303A] rounded-xl text-xs text-gray-900 dark:text-white"
        />

        <button
          type="submit"
          disabled={submitting}
          className="w-full py-3 rounded-xl bg-gradient-to-r from-[#7000FF] to-[#E1306C] text-xs font-bold text-white inline-flex items-center justify-center gap-2 disabled:opacity-50"
        >
          <UploadCloud className="w-4 h-4" />
          <span>{submitting ? 'Submitting...' : 'Submit Verification Request'}</span>
        </button>
      </form>

      {/* Past Requests */}
      {requests.length > 0 && (
        <div className="bg-white dark:bg-[#17181E] border border-gray-200 dark:border-[#2D303A] rounded-2xl divide-y divide-gray-200 dark:divide-[#2D303A] overflow-hidden shadow-sm">
          {requests.map((r) => (
            <div key={r.id} className="p-4 flex items-center justify-between gap-3">
              <div>
                <p className="text-xs font-bold text-gray-900 dark:text-white">
                  {r.badge_type} Badge · {r.document_type}
                </p>
                {r.rejection_reason && (
                  <p className="text-[11px] text-red-500 mt-0.5">{r.rejection_reason}</p>
                )}
              </div>
              <span className="px-2.5 py-1 rounded-full text-[11px] font-extrabold bg-purple-100 dark:bg-purple-500/15 text-purple-700 dark:text-purple-300">
                {r.status}
              </span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
