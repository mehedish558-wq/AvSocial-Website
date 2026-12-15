import React, { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowLeft,
  FileText,
  HelpCircle,
  Mail,
  MessageSquarePlus,
  Send,
  ShieldCheck,
} from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { supabase } from '../lib/supabase';

interface SupportTicketRow {
  id: string;
  subject: string;
  category: string;
  message: string;
  status: string;
  admin_reply?: string | null;
  created_at?: string;
}

export const LegalSupportPage: React.FC<{ section: 'privacy' | 'terms' | 'support' }> = ({
  section,
}) => {
  const { config, session, user } = useAuth();
  const { website } = config;

  const [tickets, setTickets] = useState<SupportTicketRow[]>([]);
  const [subject, setSubject] = useState('');
  const [category, setCategory] = useState('Account');
  const [message, setMessage] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const loadTickets = useCallback(async () => {
    if (section !== 'support' || !user?.uid) return;
    try {
      const { data } = await supabase
        .from('support_tickets')
        .select('*')
        .eq('user_id', user.uid)
        .order('created_at', { ascending: false })
        .limit(20);
      setTickets((data ?? []) as SupportTicketRow[]);
    } catch {
      // non-fatal
    }
  }, [section, user?.uid]);

  useEffect(() => {
    void loadTickets();
  }, [loadTickets]);

  const handleSubmitTicket = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user?.uid || !user.handle || !subject.trim() || !message.trim()) return;
    setSubmitting(true);
    setError(null);
    setNotice(null);
    try {
      const { data, error: err } = await supabase
        .from('support_tickets')
        .insert({
          user_id: user.uid,
          user_handle: user.handle,
          subject: subject.trim(),
          category,
          message: message.trim(),
          status: 'OPEN',
        })
        .select('*')
        .single();
      if (err) throw err;
      if (data) setTickets((prev) => [data as SupportTicketRow, ...prev]);
      setSubject('');
      setMessage('');
      setNotice('Support ticket submitted! Our team will respond shortly.');
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to submit support ticket.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#F9FAFB] text-gray-900 dark:bg-[#0F1014] dark:text-gray-100 p-6">
      <div className="max-w-3xl mx-auto space-y-6">
        <div className="flex items-center justify-between">
          <Link
            to={session ? '/dashboard' : '/auth'}
            className="inline-flex items-center gap-2 text-xs font-bold text-gray-500 dark:text-zinc-400 hover:text-gray-900 dark:hover:text-white"
          >
            <ArrowLeft className="w-4 h-4" /> Back
          </Link>
          <div className="flex gap-2 text-xs font-bold">
            <Link
              to="/legal/privacy"
              className={`px-3 py-1.5 rounded-lg ${
                section === 'privacy'
                  ? 'bg-[#7000FF] text-white'
                  : 'bg-white dark:bg-[#17181E] border border-gray-200 dark:border-[#2D303A] text-gray-600 dark:text-zinc-400'
              }`}
            >
              Privacy
            </Link>
            <Link
              to="/legal/terms"
              className={`px-3 py-1.5 rounded-lg ${
                section === 'terms'
                  ? 'bg-[#7000FF] text-white'
                  : 'bg-white dark:bg-[#17181E] border border-gray-200 dark:border-[#2D303A] text-gray-600 dark:text-zinc-400'
              }`}
            >
              Terms
            </Link>
            <Link
              to="/support"
              className={`px-3 py-1.5 rounded-lg ${
                section === 'support'
                  ? 'bg-[#7000FF] text-white'
                  : 'bg-white dark:bg-[#17181E] border border-gray-200 dark:border-[#2D303A] text-gray-600 dark:text-zinc-400'
              }`}
            >
              Support
            </Link>
          </div>
        </div>

        <div className="bg-white dark:bg-[#17181E] border border-gray-200 dark:border-[#2D303A] rounded-2xl p-6 space-y-4 shadow-sm">
          {section === 'privacy' && (
            <>
              <h1 className="text-xl font-black text-gray-900 dark:text-white flex items-center gap-2">
                <ShieldCheck className="w-5 h-5 text-[#7000FF] dark:text-purple-400" /> Privacy Policy
              </h1>
              <p className="text-sm text-gray-700 dark:text-zinc-300 whitespace-pre-wrap leading-relaxed">
                {website.privacy_policy?.trim() ||
                  'Privacy policy text is managed from AvSocial Web Admin -> Website Settings.'}
              </p>
            </>
          )}

          {section === 'terms' && (
            <>
              <h1 className="text-xl font-black text-gray-900 dark:text-white flex items-center gap-2">
                <FileText className="w-5 h-5 text-[#7000FF] dark:text-purple-400" /> Terms of Service
              </h1>
              <p className="text-sm text-gray-700 dark:text-zinc-300 whitespace-pre-wrap leading-relaxed">
                {website.terms_of_service?.trim() ||
                  'Terms of Service text is managed from AvSocial Web Admin -> Website Settings.'}
              </p>
            </>
          )}

          {section === 'support' && (
            <>
              <h1 className="text-xl font-black text-gray-900 dark:text-white flex items-center gap-2">
                <HelpCircle className="w-5 h-5 text-[#7000FF] dark:text-purple-400" /> Help &amp; Support
              </h1>
              <p className="text-sm text-gray-700 dark:text-zinc-300 leading-relaxed">
                Need help with your account, verification, monetization, or a bug report? Submit a
                support ticket below or reach our official support email:
              </p>
              <a
                href={`mailto:${website.support_email}`}
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-purple-50 dark:bg-purple-600/20 border border-purple-200 dark:border-purple-500/30 text-purple-800 dark:text-purple-200 text-xs font-bold hover:bg-purple-100 dark:hover:bg-purple-600/30"
              >
                <Mail className="w-4 h-4" /> {website.support_email}
              </a>

              {user?.uid && (
                <div className="pt-4 border-t border-gray-100 dark:border-[#2D303A] space-y-5">
                  {error && (
                    <div className="p-3 rounded-xl bg-red-50 dark:bg-red-500/10 border border-red-200 dark:border-red-500/30 text-xs text-red-700 dark:text-red-300">
                      {error}
                    </div>
                  )}
                  {notice && (
                    <div className="p-3 rounded-xl bg-emerald-50 dark:bg-emerald-500/10 border border-emerald-200 dark:border-emerald-500/30 text-xs text-emerald-700 dark:text-emerald-300 font-semibold">
                      {notice}
                    </div>
                  )}

                  <form onSubmit={handleSubmitTicket} className="space-y-3">
                    <h2 className="text-sm font-bold text-gray-900 dark:text-white flex items-center gap-2">
                      <MessageSquarePlus className="w-4 h-4 text-purple-500" /> Submit a Ticket
                    </h2>
                    <div className="grid sm:grid-cols-3 gap-3">
                      <input
                        type="text"
                        required
                        value={subject}
                        onChange={(e) => setSubject(e.target.value)}
                        placeholder="Subject..."
                        className="sm:col-span-2 px-3.5 py-2 rounded-xl bg-gray-50 dark:bg-[#0F1014] border border-gray-200 dark:border-[#2D303A] text-xs text-gray-900 dark:text-white"
                      />
                      <select
                        value={category}
                        onChange={(e) => setCategory(e.target.value)}
                        className="px-3 py-2 rounded-xl bg-gray-50 dark:bg-[#0F1014] border border-gray-200 dark:border-[#2D303A] text-xs text-gray-900 dark:text-white"
                      >
                        <option value="Account">Account</option>
                        <option value="Wallet">Wallet &amp; Payouts</option>
                        <option value="Verification">Verification</option>
                        <option value="Bug">Bug Report</option>
                        <option value="Other">Other</option>
                      </select>
                    </div>
                    <textarea
                      rows={3}
                      required
                      value={message}
                      onChange={(e) => setMessage(e.target.value)}
                      placeholder="Describe your issue clearly..."
                      className="w-full p-3 rounded-xl bg-gray-50 dark:bg-[#0F1014] border border-gray-200 dark:border-[#2D303A] text-xs text-gray-900 dark:text-white"
                    />
                    <button
                      type="submit"
                      disabled={submitting}
                      className="px-4 py-2 rounded-xl bg-gradient-to-r from-[#7000FF] to-[#E1306C] text-xs font-bold text-white inline-flex items-center gap-1.5 disabled:opacity-50"
                    >
                      <Send className="w-3.5 h-3.5" />
                      <span>{submitting ? 'Sending...' : 'Submit Ticket'}</span>
                    </button>
                  </form>

                  <div className="space-y-2.5">
                    <h2 className="text-sm font-bold text-gray-900 dark:text-white">
                      My Support Tickets ({tickets.length})
                    </h2>
                    {tickets.length === 0 ? (
                      <p className="text-xs text-gray-500 dark:text-zinc-400">
                        You have not submitted any tickets yet.
                      </p>
                    ) : (
                      <div className="space-y-2">
                        {tickets.map((t) => (
                          <div
                            key={t.id}
                            className="p-3.5 rounded-xl bg-gray-50 dark:bg-[#0F1014] border border-gray-200 dark:border-[#2D303A] space-y-1.5"
                          >
                            <div className="flex items-center justify-between gap-2">
                              <span className="text-xs font-bold text-gray-900 dark:text-white">
                                {t.subject}
                              </span>
                              <span className="px-2 py-0.5 rounded-full bg-purple-100 dark:bg-purple-500/20 text-purple-700 dark:text-purple-300 text-[10px] font-bold uppercase">
                                {t.status}
                              </span>
                            </div>
                            <p className="text-[11px] text-gray-500 dark:text-zinc-400">
                              Category: {t.category}
                            </p>
                            <p className="text-xs text-gray-700 dark:text-zinc-300">{t.message}</p>
                            {t.admin_reply && (
                              <div className="mt-2 p-2.5 rounded-lg bg-emerald-50 dark:bg-emerald-500/10 border border-emerald-200 dark:border-emerald-500/30 text-xs text-emerald-800 dark:text-emerald-200">
                                <strong>Admin Reply:</strong> {t.admin_reply}
                              </div>
                            )}
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
};
