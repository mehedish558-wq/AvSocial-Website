import React, { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowDownLeft,
  ArrowUpRight,
  Coins,
  Gem,
  Gift,
  RefreshCw,
  Send,
  Wallet as WalletIcon,
} from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import {
  fetchWalletFullState,
  requestWalletWithdrawal,
  type WalletDashboardData,
  type WalletTransactionItem,
  type WithdrawalItem,
} from '../lib/economyService';

export const WalletPage: React.FC = () => {
  const { user, config, refreshUser } = useAuth();
  const [summary, setSummary] = useState<WalletDashboardData | null>(null);
  const [transactions, setTransactions] = useState<WalletTransactionItem[]>([]);
  const [withdrawals, setWithdrawals] = useState<WithdrawalItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [tab, setTab] = useState<'OVERVIEW' | 'WITHDRAWALS' | 'LEDGER'>('OVERVIEW');

  const [method, setMethod] = useState('bKash');
  const [accountNumber, setAccountNumber] = useState('');
  const [creditsToWithdraw, setCreditsToWithdraw] = useState('2000');
  const [submitting, setSubmitting] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'error' | 'success'; text: string } | null>(null);

  const load = useCallback(async () => {
    if (!user?.handle) return;
    setLoading(true);
    try {
      const res = await fetchWalletFullState(user.handle);
      setSummary(res.summary);
      setTransactions(res.transactions);
      setWithdrawals(res.withdrawals);
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'Failed to load wallet.',
      });
    } finally {
      setLoading(false);
    }
  }, [user?.handle]);

  useEffect(() => {
    void load();
  }, [load]);

  const creditsNum = Math.max(0, Math.floor(Number(creditsToWithdraw) || 0));
  const cpd = summary?.credits_per_dollar || config.app.credits_per_dollar || 2000;
  const usdRate = summary?.usd_to_bdt || config.app.usd_to_bdt || 120;
  const estUsd = creditsNum / cpd;
  const estBdt = estUsd * usdRate;

  const handleWithdraw = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user?.handle) return;
    if (config.app.kill_withdrawals) {
      setFeedback({
        type: 'error',
        text: 'Withdrawals are temporarily paused by administrator.',
      });
      return;
    }
    if (!accountNumber.trim() || creditsNum <= 0) {
      setFeedback({ type: 'error', text: 'Enter a valid account number and coin amount.' });
      return;
    }
    setSubmitting(true);
    setFeedback(null);
    try {
      const id = await requestWalletWithdrawal({
        userHandle: user.handle,
        email: user.email || '',
        method,
        accountNumber,
        credits: creditsNum,
        amountUsd: estUsd,
        amountBdt: estBdt,
      });
      setFeedback({
        type: 'success',
        text: `Withdrawal request submitted (Ref: ${id}). Track status under Withdrawals.`,
      });
      setAccountNumber('');
      await Promise.all([load(), refreshUser()]);
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'Withdrawal failed.',
      });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-black text-gray-900 dark:text-white flex items-center gap-2">
            <WalletIcon className="w-6 h-6 text-[#FFB800]" /> Wallet
          </h1>
          <p className="text-xs text-gray-500 dark:text-zinc-400 mt-0.5">
            Server-authoritative coin balance, withdrawals &amp; transaction ledger.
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

      {/* Balance Card */}
      <div className="bg-gradient-to-br from-[#1B1230] via-[#281548] to-[#3B1034] text-white rounded-3xl p-6 space-y-4 shadow-xl border border-purple-500/30">
        <div className="flex items-start justify-between">
          <div>
            <p className="text-xs font-semibold text-purple-200 uppercase tracking-wider">
              Withdrawable Coin Balance
            </p>
            <div className="flex items-center gap-2.5 mt-1">
              <Coins className="w-7 h-7 text-[#FFB800]" />
              <span className="text-3xl font-black">
                {(summary?.withdrawable_credits ?? 0).toLocaleString()}
              </span>
            </div>
            <p className="text-xs text-purple-200 mt-1">
              ≈ ${(summary?.withdrawable_usd ?? 0).toFixed(2)} USD · ৳
              {(summary?.withdrawable_bdt ?? 0).toFixed(0)} BDT
            </p>
          </div>
          <span className="px-3 py-1 rounded-full bg-white/10 text-[11px] font-bold">
            {cpd.toLocaleString()} Coins = $1
          </span>
        </div>

        <div className="grid grid-cols-2 gap-2.5 pt-2">
          <Link
            to="/rewards"
            className="py-2.5 px-3 rounded-xl bg-white/10 hover:bg-white/20 text-xs font-bold inline-flex items-center justify-center gap-1.5"
          >
            <Gift className="w-4 h-4 text-amber-300" /> Daily Rewards
          </Link>
          <Link
            to="/monetization"
            className="py-2.5 px-3 rounded-xl bg-white/10 hover:bg-white/20 text-xs font-bold inline-flex items-center justify-center gap-1.5"
          >
            <Gem className="w-4 h-4 text-cyan-300" /> Creator Monetization
          </Link>
        </div>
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

      {/* Tabs */}
      <div className="grid grid-cols-3 gap-2 p-1 bg-white dark:bg-[#17181E] border border-gray-200 dark:border-[#2D303A] rounded-2xl shadow-sm">
        {(
          [
            { id: 'OVERVIEW', label: 'Withdraw' },
            { id: 'WITHDRAWALS', label: `Requests (${withdrawals.length})` },
            { id: 'LEDGER', label: `Ledger (${transactions.length})` },
          ] as Array<{ id: 'OVERVIEW' | 'WITHDRAWALS' | 'LEDGER'; label: string }>
        ).map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setTab(t.id)}
            className={`py-2 rounded-xl text-xs font-bold transition-colors ${
              tab === t.id
                ? 'bg-gray-900 text-white dark:bg-[#23252E]'
                : 'text-gray-500 dark:text-zinc-400 hover:text-gray-900 dark:hover:text-white'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {tab === 'OVERVIEW' && (
        <form
          onSubmit={handleWithdraw}
          className="bg-white dark:bg-[#17181E] border border-gray-200 dark:border-[#2D303A] rounded-2xl p-5 space-y-4 shadow-sm"
        >
          <h2 className="text-sm font-bold text-gray-900 dark:text-white">Request Payout</h2>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
            {['bKash', 'Nagad', 'Rocket', 'Bank'].map((m) => (
              <button
                key={m}
                type="button"
                onClick={() => setMethod(m)}
                className={`py-2 rounded-xl text-xs font-bold border ${
                  method === m
                    ? 'bg-purple-600 text-white border-transparent'
                    : 'bg-gray-50 dark:bg-[#0F1014] border-gray-200 dark:border-[#2D303A] text-gray-700 dark:text-zinc-300'
                }`}
              >
                {m}
              </button>
            ))}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-gray-600 dark:text-zinc-400 mb-1">
                {method} Account Number
              </label>
              <input
                type="text"
                required
                value={accountNumber}
                onChange={(e) => setAccountNumber(e.target.value)}
                placeholder="01XXXXXXXXX"
                className="w-full px-3.5 py-2.5 bg-gray-50 dark:bg-[#0F1014] border border-gray-200 dark:border-[#2D303A] rounded-xl text-sm text-gray-900 dark:text-white"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-gray-600 dark:text-zinc-400 mb-1">
                Coins to Withdraw
              </label>
              <input
                type="number"
                min={100}
                required
                value={creditsToWithdraw}
                onChange={(e) => setCreditsToWithdraw(e.target.value)}
                className="w-full px-3.5 py-2.5 bg-gray-50 dark:bg-[#0F1014] border border-gray-200 dark:border-[#2D303A] rounded-xl text-sm text-gray-900 dark:text-white"
              />
            </div>
          </div>

          <div className="p-3 rounded-xl bg-gray-50 dark:bg-[#0F1014] border border-gray-200 dark:border-[#2D303A] flex items-center justify-between text-xs">
            <span className="text-gray-500 dark:text-zinc-400">Estimated Payout:</span>
            <span className="font-black text-gray-900 dark:text-white">
              ${estUsd.toFixed(2)} USD (৳{estBdt.toFixed(0)} BDT)
            </span>
          </div>

          <button
            type="submit"
            disabled={submitting || config.app.kill_withdrawals}
            className="w-full py-3 rounded-xl bg-gradient-to-r from-[#7000FF] to-[#E1306C] text-xs font-bold text-white inline-flex items-center justify-center gap-2 disabled:opacity-50"
          >
            <Send className="w-4 h-4" />
            <span>
              {config.app.kill_withdrawals
                ? 'Withdrawals Paused by Admin'
                : submitting
                  ? 'Submitting...'
                  : 'Submit Withdrawal Request'}
            </span>
          </button>
        </form>
      )}

      {tab === 'WITHDRAWALS' && (
        <div className="bg-white dark:bg-[#17181E] border border-gray-200 dark:border-[#2D303A] rounded-2xl divide-y divide-gray-200 dark:divide-[#2D303A] overflow-hidden shadow-sm">
          {withdrawals.length === 0 ? (
            <p className="p-6 text-center text-xs text-gray-500 dark:text-zinc-400">
              No withdrawal requests yet.
            </p>
          ) : (
            withdrawals.map((w) => (
              <div key={w.id} className="p-4 flex items-center justify-between gap-3">
                <div>
                  <p className="text-sm font-bold text-gray-900 dark:text-white">
                    {w.method} · {w.account_number}
                  </p>
                  <p className="text-xs text-gray-500 dark:text-zinc-400">
                    {w.credits_used.toLocaleString()} coins · ৳{Number(w.amount_bdt || 0).toFixed(0)}
                  </p>
                  {w.transaction_note && (
                    <p className="text-[11px] text-amber-600 dark:text-amber-300 mt-0.5">
                      Note: {w.transaction_note}
                    </p>
                  )}
                </div>
                <span className="px-2.5 py-1 rounded-full text-[11px] font-extrabold bg-purple-100 dark:bg-purple-500/15 text-purple-700 dark:text-purple-300">
                  {w.status}
                </span>
              </div>
            ))
          )}
        </div>
      )}

      {tab === 'LEDGER' && (
        <div className="bg-white dark:bg-[#17181E] border border-gray-200 dark:border-[#2D303A] rounded-2xl divide-y divide-gray-200 dark:divide-[#2D303A] overflow-hidden shadow-sm">
          {transactions.length === 0 ? (
            <p className="p-6 text-center text-xs text-gray-500 dark:text-zinc-400">
              No ledger entries yet.
            </p>
          ) : (
            transactions.map((tx) => {
              const isCredit = String(tx.credit_or_debit).toUpperCase() === 'CREDIT';
              return (
                <div key={tx.id} className="p-4 flex items-center justify-between gap-3">
                  <div className="flex items-center gap-3">
                    <div
                      className={`w-8 h-8 rounded-xl flex items-center justify-center ${
                        isCredit
                          ? 'bg-emerald-100 text-emerald-600 dark:bg-emerald-500/15 dark:text-emerald-400'
                          : 'bg-rose-100 text-rose-600 dark:bg-rose-500/15 dark:text-rose-400'
                      }`}
                    >
                      {isCredit ? (
                        <ArrowDownLeft className="w-4 h-4" />
                      ) : (
                        <ArrowUpRight className="w-4 h-4" />
                      )}
                    </div>
                    <div>
                      <p className="text-xs font-bold text-gray-900 dark:text-white">
                        {tx.tx_type} · {tx.source}
                      </p>
                      <p className="text-[11px] text-gray-500 dark:text-zinc-400">
                        {tx.reference || tx.status}
                      </p>
                    </div>
                  </div>
                  <span
                    className={`text-sm font-black ${
                      isCredit
                        ? 'text-emerald-600 dark:text-emerald-400'
                        : 'text-rose-600 dark:text-rose-400'
                    }`}
                  >
                    {isCredit ? '+' : '-'}
                    {tx.coin_amount.toLocaleString()}
                  </span>
                </div>
              );
            })
          )}
        </div>
      )}
    </div>
  );
};
