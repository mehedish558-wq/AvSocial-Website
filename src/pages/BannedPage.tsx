import React, { useEffect, useState } from 'react';
import { Ban, Camera, CheckCircle2, CreditCard, LogOut, ShieldAlert, UploadCloud } from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { supabase } from '../lib/supabase';

export const BannedPage: React.FC = () => {
  const { user, refreshUser, signOut } = useAuth();
  const [appealText, setAppealText] = useState('');
  const [hasPendingAppeal, setHasPendingAppeal] = useState(false);
  const [checking, setChecking] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'error' | 'success'; text: string } | null>(null);

  const [idFrontFile, setIdFrontFile] = useState<File | null>(null);
  const [idBackFile, setIdBackFile] = useState<File | null>(null);
  const [selfieFile, setSelfieFile] = useState<File | null>(null);

  const userHandle = user?.handle || '';
  const banReason = user?.ban_reason || 'Violation of AvSocial community guidelines.';

  useEffect(() => {
    let active = true;
    const checkAppeal = async () => {
      if (!userHandle) {
        if (active) setChecking(false);
        return;
      }
      setChecking(true);
      try {
        const { data } = await supabase
          .from('ban_appeals')
          .select('id')
          .eq('user_handle', userHandle)
          .eq('status', 'PENDING')
          .limit(1);
        if (active) {
          setHasPendingAppeal(Array.isArray(data) && data.length > 0);
        }
      } finally {
        if (active) setChecking(false);
      }
    };

    void checkAppeal();
    return () => {
      active = false;
    };
  }, [userHandle]);

  useEffect(() => {
    const timer = window.setInterval(() => {
      void refreshUser();
    }, 5000);
    return () => window.clearInterval(timer);
  }, [refreshUser]);

  const uploadProof = async (file: File): Promise<string> => {
    const safeName = file.name.replace(/[^A-Za-z0-9._-]/g, '_');
    const objectPath = `appeals/${crypto.randomUUID()}-${safeName}`;
    const { error } = await supabase.storage
      .from('verification_proofs')
      .upload(objectPath, file, { contentType: file.type || 'image/jpeg', upsert: false });
    if (error) throw error;
    return objectPath;
  };

  const handleSubmitAppeal = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!userHandle) return;
    if (!appealText.trim()) {
      setFeedback({ type: 'error', text: 'Please explain why your account should be restored.' });
      return;
    }
    if (!idFrontFile || !idBackFile || !selfieFile) {
      setFeedback({
        type: 'error',
        text: 'Please attach all 3 verification photos: Front ID, Back ID, and Live Selfie.',
      });
      return;
    }

    setSubmitting(true);
    setFeedback(null);
    try {
      const [frontPath, backPath, selfiePath] = await Promise.all([
        uploadProof(idFrontFile),
        uploadProof(idBackFile),
        uploadProof(selfieFile),
      ]);

      const { error } = await supabase.from('ban_appeals').insert({
        user_handle: userHandle,
        ban_reason: banReason,
        appeal_text: appealText.trim(),
        id_card_front_url: frontPath,
        id_card_back_url: backPath,
        selfie_url: selfiePath,
        status: 'PENDING',
      });

      if (error) throw error;
      setHasPendingAppeal(true);
      setFeedback({
        type: 'success',
        text: 'Appeal submitted! Our moderation team will review it in AvSocial Admin.',
      });
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'Failed to submit unban appeal.',
      });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#F9FAFB] text-gray-900 dark:bg-[#0F1014] dark:text-gray-100 flex items-center justify-center p-4">
      <div className="w-full max-w-lg bg-white dark:bg-[#17181E] border border-gray-200 dark:border-[#2D303A] rounded-3xl p-8 space-y-6 shadow-xl">
        <div className="text-center space-y-3">
          <div className="w-16 h-16 mx-auto rounded-full bg-red-100 dark:bg-red-500/15 border border-red-200 dark:border-red-500/30 flex items-center justify-center">
            <Ban className="w-8 h-8 text-red-600 dark:text-red-400" />
          </div>
          <h1 className="text-2xl font-black text-gray-900 dark:text-white">Account Suspended</h1>
          <p className="text-xs text-gray-500 dark:text-zinc-400">@{userHandle || 'user'}</p>
          <div className="p-3.5 rounded-xl bg-red-50 dark:bg-red-500/10 border border-red-200 dark:border-red-500/25 text-xs text-red-700 dark:text-red-300 flex items-start gap-2 text-left">
            <ShieldAlert className="w-4 h-4 shrink-0 mt-0.5" />
            <span>
              <strong>Reason:</strong> {banReason}
            </span>
          </div>
        </div>

        {feedback && (
          <div
            className={`p-3 rounded-xl border text-xs ${
              feedback.type === 'error'
                ? 'bg-red-50 dark:bg-red-500/10 border-red-200 dark:border-red-500/30 text-red-700 dark:text-red-300'
                : 'bg-emerald-50 dark:bg-emerald-500/10 border-emerald-200 dark:border-emerald-500/30 text-emerald-700 dark:text-emerald-300'
            }`}
          >
            {feedback.text}
          </div>
        )}

        {checking ? (
          <p className="text-center text-xs text-gray-500 dark:text-zinc-400">
            Checking appeal status...
          </p>
        ) : hasPendingAppeal ? (
          <div className="p-4 rounded-2xl bg-purple-50 dark:bg-purple-500/10 border border-purple-200 dark:border-purple-500/30 text-purple-900 dark:text-purple-200 text-xs text-center space-y-2">
            <CheckCircle2 className="w-6 h-6 text-purple-600 dark:text-purple-400 mx-auto" />
            <p className="font-bold">Your unban appeal is currently under review.</p>
            <p className="text-gray-600 dark:text-zinc-400">
              Once an admin approves it in AvSocial Admin, this page will unlock automatically.
            </p>
          </div>
        ) : (
          <form onSubmit={handleSubmitAppeal} className="space-y-4">
            <div>
              <label className="block text-xs font-bold text-gray-700 dark:text-zinc-300 mb-1.5">
                Submit an Unban Appeal with ID Proof
              </label>
              <textarea
                rows={3}
                value={appealText}
                onChange={(e) => setAppealText(e.target.value)}
                placeholder="Explain why your account should be restored..."
                className="w-full p-3 bg-gray-50 dark:bg-[#0F1014] border border-gray-200 dark:border-[#2D303A] rounded-xl text-sm text-gray-900 dark:text-white placeholder-gray-400 dark:placeholder-zinc-500 focus:outline-none focus:border-[#7000FF]"
              />
            </div>

            <div className="grid grid-cols-3 gap-2.5">
              {[
                { label: 'Front ID', file: idFrontFile, setFile: setIdFrontFile, icon: CreditCard },
                { label: 'Back ID', file: idBackFile, setFile: setIdBackFile, icon: CreditCard },
                { label: 'Selfie', file: selfieFile, setFile: setSelfieFile, icon: Camera },
              ].map((item) => {
                const Icon = item.icon;
                return (
                  <label
                    key={item.label}
                    className={`cursor-pointer rounded-xl border p-3 flex flex-col items-center justify-center text-center gap-1.5 transition-colors ${
                      item.file
                        ? 'bg-purple-50 dark:bg-purple-600/15 border-purple-500 text-purple-800 dark:text-purple-200'
                        : 'bg-gray-50 dark:bg-[#0F1014] border-gray-200 dark:border-[#2D303A] text-gray-500 dark:text-zinc-400 hover:border-gray-400 dark:hover:border-zinc-500'
                    }`}
                  >
                    <Icon className="w-5 h-5" />
                    <span className="text-[11px] font-bold truncate max-w-full">
                      {item.file ? item.file.name : item.label}
                    </span>
                    <input
                      type="file"
                      accept="image/*"
                      className="hidden"
                      onChange={(e) => item.setFile(e.target.files?.[0] ?? null)}
                    />
                  </label>
                );
              })}
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="w-full py-3 rounded-xl font-bold text-sm text-white bg-gradient-to-r from-[#7000FF] to-[#E1306C] hover:opacity-95 disabled:opacity-50 inline-flex items-center justify-center gap-2"
            >
              <UploadCloud className="w-4 h-4" />
              <span>{submitting ? 'Submitting Appeal...' : 'Submit Unban Appeal'}</span>
            </button>
          </form>
        )}

        <button
          type="button"
          onClick={() => void signOut()}
          className="w-full py-2.5 rounded-xl border border-gray-200 dark:border-[#2D303A] text-xs font-bold text-gray-700 dark:text-zinc-300 hover:bg-gray-50 dark:hover:bg-white/5 inline-flex items-center justify-center gap-2"
        >
          <LogOut className="w-4 h-4" /> Sign Out
        </button>
      </div>
    </div>
  );
};
