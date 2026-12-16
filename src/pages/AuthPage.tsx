import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowLeft,
  Calendar,
  KeyRound,
  Lock,
  Mail,
  Moon,
  Phone,
  Sparkles,
  Sun,
  User,
  X,
} from 'lucide-react';
import {
  formatDisplayNameFromEmail,
  formatHandleFromEmail,
  useAuth,
} from '../contexts/AuthContext';
import { useTheme } from '../contexts/ThemeContext';

type AuthMode = 'LOGIN' | 'SIGNUP' | 'FORGOT';
type ChannelMode = 'EMAIL' | 'PHONE';

export const AuthPage: React.FC = () => {
  const {
    config,
    signInWithEmailOrPhone,
    signInWithGoogle,
    signInWithDirectGmail,
    signUpWithEmail,
    sendOtp,
    completePhoneSignup,
    resetPasswordEmail,
    resetPasswordPhone,
  } = useAuth();
  const { theme, toggleTheme } = useTheme();

  const [mode, setMode] = useState<AuthMode>('LOGIN');
  const [channel, setChannel] = useState<ChannelMode>('EMAIL');

  const [identifier, setIdentifier] = useState('');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [dateOfBirth, setDateOfBirth] = useState('');
  const [password, setPassword] = useState('');
  const [referralCode, setReferralCode] = useState('');
  const [otpCode, setOtpCode] = useState('');
  const [otpSentTo, setOtpSentTo] = useState<string | null>(null);

  const [directGmailOpen, setDirectGmailOpen] = useState(false);
  const [directGmailInput, setDirectGmailInput] = useState('');

  const [submitting, setSubmitting] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'error' | 'success'; text: string } | null>(null);

  useEffect(() => {
    const searchParams = new URLSearchParams(window.location.search);
    const hashParams = new URLSearchParams(window.location.hash.replace(/^#/, ''));
    const oauthErr =
      searchParams.get('error_description') ||
      hashParams.get('error_description') ||
      searchParams.get('error') ||
      hashParams.get('error');
    if (oauthErr) {
      setFeedback({ type: 'error', text: oauthErr });
    }
  }, []);

  const signupsDisabled = !config.app.registration_enabled || config.app.kill_signups;

  const resetFeedback = () => setFeedback(null);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    resetFeedback();
    setSubmitting(true);
    try {
      await signInWithEmailOrPhone(identifier, password);
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'Sign in failed.',
      });
    } finally {
      setSubmitting(false);
    }
  };

  const handleGoogleSignIn = async () => {
    resetFeedback();
    const typedCandidate =
      (identifier.includes('@') ? identifier : email.includes('@') ? email : '').trim();

    setSubmitting(true);
    try {
      const { useDirectGmail } = await signInWithGoogle();
      if (useDirectGmail) {
        setSubmitting(false);
        if (typedCandidate) {
          setSubmitting(true);
          await signInWithDirectGmail(typedCandidate, name || undefined);
        } else {
          setDirectGmailInput('');
          setDirectGmailOpen(true);
        }
      }
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'Google / Gmail sign-in failed.',
      });
      setSubmitting(false);
    }
  };

  const handleDirectGmailSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    resetFeedback();
    setSubmitting(true);
    try {
      await signInWithDirectGmail(directGmailInput);
      setDirectGmailOpen(false);
    } catch (err) {
      setDirectGmailOpen(false);
      setIdentifier(directGmailInput.trim());
      setMode('LOGIN');
      setFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'Gmail sign-in failed.',
      });
    } finally {
      setSubmitting(false);
    }
  };

  const handleEmailSignup = async (e: React.FormEvent) => {
    e.preventDefault();
    resetFeedback();
    if (password.length < 6) {
      setFeedback({ type: 'error', text: 'Password must be at least 6 characters.' });
      return;
    }
    setSubmitting(true);
    try {
      const { needsEmailConfirm } = await signUpWithEmail(name, email, password);
      if (needsEmailConfirm) {
        setFeedback({
          type: 'success',
          text: 'Account created! Please check your email inbox to confirm your address before signing in.',
        });
        setMode('LOGIN');
      }
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'Sign up failed.',
      });
    } finally {
      setSubmitting(false);
    }
  };

  const handleSendOtp = async (purpose: 'signup' | 'reset_password') => {
    resetFeedback();
    setSubmitting(true);
    try {
      const normalized = await sendOtp(phone, purpose);
      setOtpSentTo(normalized);
      setFeedback({
        type: 'success',
        text: `Verification OTP sent via SMS to ${normalized}.`,
      });
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'Could not send OTP.',
      });
    } finally {
      setSubmitting(false);
    }
  };

  const handlePhoneSignup = async (e: React.FormEvent) => {
    e.preventDefault();
    resetFeedback();
    if (!otpSentTo) {
      await handleSendOtp('signup');
      return;
    }
    setSubmitting(true);
    try {
      await completePhoneSignup({
        name,
        rawPhone: phone,
        dateOfBirth,
        password,
        otpCode,
        referralCode,
      });
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'Phone verification failed.',
      });
    } finally {
      setSubmitting(false);
    }
  };

  const handleForgot = async (e: React.FormEvent) => {
    e.preventDefault();
    resetFeedback();
    setSubmitting(true);
    try {
      if (channel === 'EMAIL') {
        await resetPasswordEmail(email);
        setFeedback({
          type: 'success',
          text: 'Password reset link sent to your email address.',
        });
      } else if (!otpSentTo) {
        const normalized = await sendOtp(phone, 'reset_password');
        setOtpSentTo(normalized);
        setFeedback({
          type: 'success',
          text: `SMS reset code sent to ${normalized}.`,
        });
      } else {
        const msg = await resetPasswordPhone(phone, otpCode, password);
        setFeedback({ type: 'success', text: msg });
        setMode('LOGIN');
        setOtpSentTo(null);
        setOtpCode('');
      }
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'Password reset failed.',
      });
    } finally {
      setSubmitting(false);
    }
  };

  const inputClass =
    'w-full pl-10 pr-4 py-3 bg-gray-50 dark:bg-[#0F1014] border border-gray-200 dark:border-[#2D303A] rounded-xl text-sm text-gray-900 dark:text-white placeholder-gray-400 dark:placeholder-zinc-500 focus:outline-none focus:border-[#7000FF]';

  return (
    <div className="min-h-screen bg-[#F9FAFB] text-gray-900 dark:bg-[#0F1014] dark:text-gray-100 flex items-center justify-center p-4 relative">
      <button
        type="button"
        onClick={toggleTheme}
        title={theme === 'light' ? 'Switch to Dark Mode' : 'Switch to Light Mode'}
        className="absolute top-4 right-4 p-2.5 rounded-full bg-white dark:bg-[#17181E] border border-gray-200 dark:border-[#2D303A] text-gray-700 dark:text-zinc-300 shadow-sm"
      >
        {theme === 'light' ? <Moon className="w-4 h-4" /> : <Sun className="w-4 h-4" />}
      </button>

      <div className="w-full max-w-4xl grid grid-cols-1 lg:grid-cols-2 bg-white dark:bg-[#17181E] border border-gray-200 dark:border-[#2D303A] rounded-3xl overflow-hidden shadow-xl">
        {/* Brand Panel */}
        <div className="p-8 lg:p-10 bg-gradient-to-br from-purple-50 via-white to-pink-50 dark:from-[#1B1230] dark:via-[#17181E] dark:to-[#231020] border-b lg:border-b-0 lg:border-r border-gray-200 dark:border-[#2D303A] flex flex-col justify-between">
          <div className="space-y-6">
            <div className="inline-flex items-center gap-3">
              <div className="w-11 h-11 rounded-2xl bg-gradient-to-br from-[#7000FF] to-[#E1306C] flex items-center justify-center shadow-lg shadow-purple-500/25">
                <Sparkles className="w-6 h-6 text-white" />
              </div>
              <span className="inline-flex items-baseline text-gray-900 dark:text-white pr-1 whitespace-nowrap">
                <span className="font-sans italic font-black text-[34px] leading-none -mr-0.5 tracking-tight">
                  A
                </span>
                <span className="font-brand-script text-[32px] leading-snug">vSocial</span>
              </span>
            </div>

            <div className="space-y-2">
              <h1 className="text-3xl font-black text-gray-900 dark:text-white leading-tight">
                Connect, Watch Reels, Chat &amp; Earn.
              </h1>
              <p className="text-sm text-gray-600 dark:text-zinc-400 leading-relaxed">
                {config.website.meta_description}
              </p>
            </div>
          </div>

          <div className="mt-8 pt-6 border-t border-gray-200 dark:border-white/10 flex flex-wrap gap-4 text-xs text-gray-500 dark:text-zinc-400">
            <Link to="/legal/privacy" className="hover:text-gray-900 dark:hover:text-white transition-colors">
              Privacy Policy
            </Link>
            <Link to="/legal/terms" className="hover:text-gray-900 dark:hover:text-white transition-colors">
              Terms of Service
            </Link>
            <Link to="/support" className="hover:text-gray-900 dark:hover:text-white transition-colors">
              Support ({config.website.support_email})
            </Link>
          </div>
        </div>

        {/* Auth Form Panel */}
        <div className="p-8 lg:p-10 space-y-6">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-xl font-bold text-gray-900 dark:text-white">
                {mode === 'LOGIN' && 'Welcome back'}
                {mode === 'SIGNUP' && 'Create your account'}
                {mode === 'FORGOT' && 'Reset password'}
              </h2>
              <p className="text-xs text-gray-500 dark:text-zinc-400 mt-1">
                {mode === 'LOGIN' && 'Sign in with email or phone number'}
                {mode === 'SIGNUP' && 'Join AvSocial on the web'}
                {mode === 'FORGOT' && 'Recover access via Email or SMS OTP'}
              </p>
            </div>
            {mode === 'FORGOT' && (
              <button
                type="button"
                onClick={() => {
                  setMode('LOGIN');
                  setOtpSentTo(null);
                  resetFeedback();
                }}
                className="text-xs text-gray-500 dark:text-zinc-400 hover:text-gray-900 dark:hover:text-white inline-flex items-center gap-1"
              >
                <ArrowLeft className="w-3.5 h-3.5" /> Back
              </button>
            )}
          </div>

          {feedback && (
            <div
              className={`p-3.5 rounded-xl border text-xs leading-relaxed ${
                feedback.type === 'error'
                  ? 'bg-red-50 dark:bg-red-500/10 border-red-200 dark:border-red-500/30 text-red-700 dark:text-red-300'
                  : 'bg-emerald-50 dark:bg-emerald-500/10 border-emerald-200 dark:border-emerald-500/30 text-emerald-700 dark:text-emerald-300'
              }`}
            >
              {feedback.text}
            </div>
          )}

          {mode === 'LOGIN' && (
            <form onSubmit={handleLogin} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-gray-600 dark:text-zinc-400 mb-1.5">
                  Email or Phone Number
                </label>
                <div className="relative">
                  <Mail className="w-4 h-4 text-gray-400 dark:text-zinc-500 absolute left-3.5 top-3.5" />
                  <input
                    type="text"
                    required
                    value={identifier}
                    onChange={(e) => setIdentifier(e.target.value)}
                    placeholder="you@example.com or +8801XXXXXXXXX"
                    className={inputClass}
                  />
                </div>
              </div>

              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label className="block text-xs font-semibold text-gray-600 dark:text-zinc-400">
                    Password
                  </label>
                  <button
                    type="button"
                    onClick={() => {
                      setMode('FORGOT');
                      setOtpSentTo(null);
                      resetFeedback();
                    }}
                    className="text-xs text-purple-600 dark:text-purple-400 hover:underline font-semibold"
                  >
                    Forgot password?
                  </button>
                </div>
                <div className="relative">
                  <Lock className="w-4 h-4 text-gray-400 dark:text-zinc-500 absolute left-3.5 top-3.5" />
                  <input
                    type="password"
                    required
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="••••••••"
                    className={inputClass}
                  />
                </div>
              </div>

              <button
                type="submit"
                disabled={submitting}
                className="w-full py-3 rounded-xl font-bold text-sm text-white bg-gradient-to-r from-[#7000FF] to-[#E1306C] hover:opacity-95 transition-opacity disabled:opacity-50"
              >
                {submitting ? 'Signing in...' : 'Sign In'}
              </button>

              <div className="relative flex items-center py-1">
                <div className="flex-grow border-t border-gray-200 dark:border-[#2D303A]" />
                <span className="shrink mx-3 text-[11px] font-bold uppercase text-gray-400">
                  or
                </span>
                <div className="flex-grow border-t border-gray-200 dark:border-[#2D303A]" />
              </div>

              <button
                type="button"
                disabled={submitting}
                onClick={() => void handleGoogleSignIn()}
                className="w-full py-2.5 px-4 rounded-xl border border-gray-300 dark:border-[#2D303A] bg-white dark:bg-[#0F1014] hover:bg-gray-50 dark:hover:bg-[#23252E] text-xs font-bold text-gray-800 dark:text-white flex items-center justify-center gap-2.5 shadow-sm disabled:opacity-50"
              >
                <svg className="w-4 h-4 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
                  <path
                    fill="#EA4335"
                    d="M12 10.2v3.9h5.5c-.2 1.3-1.5 3.9-5.5 3.9-3.3 0-6-2.7-6-6s2.7-6 6-6c1.9 0 3.1.8 3.8 1.5l2.6-2.5C16.7 3.4 14.6 2.5 12 2.5 6.8 2.5 2.5 6.8 2.5 12s4.3 9.5 9.5 9.5c5.5 0 9.1-3.9 9.1-9.3 0-.6-.1-1.1-.2-1.6H12z"
                  />
                  <path
                    fill="#34A853"
                    d="M3.6 7.5l3.2 2.3C7.7 7.7 9.7 6.3 12 6.3c1.9 0 3.1.8 3.8 1.5l2.6-2.5C16.7 3.4 14.6 2.5 12 2.5c-3.7 0-6.9 2.1-8.4 5z"
                  />
                  <path
                    fill="#FBBC05"
                    d="M12 21.5c2.6 0 4.8-.9 6.4-2.3l-3-2.4c-.8.6-1.9 1-3.4 1-2.6 0-4.8-1.7-5.6-4.1l-3.2 2.5C4.8 19.3 8.1 21.5 12 21.5z"
                  />
                  <path
                    fill="#4285F4"
                    d="M21.1 12.2c0-.7-.1-1.3-.2-2H12v3.9h5.1c-.2 1.1-.9 2-1.9 2.7l3 2.4c1.8-1.6 2.9-4 2.9-7z"
                  />
                </svg>
                <span>Continue with Google / Gmail</span>
              </button>
            </form>
          )}

          {mode === 'SIGNUP' && (
            <div className="space-y-4">
              {signupsDisabled ? (
                <div className="p-4 rounded-xl bg-amber-50 dark:bg-amber-500/10 border border-amber-200 dark:border-amber-500/30 text-amber-800 dark:text-amber-300 text-xs">
                  New account sign-ups are currently paused by the administrator.
                </div>
              ) : (
                <>
                  <div className="grid grid-cols-2 gap-2 p-1 bg-gray-100 dark:bg-[#0F1014] rounded-xl border border-gray-200 dark:border-[#2D303A]">
                    <button
                      type="button"
                      onClick={() => {
                        setChannel('EMAIL');
                        setOtpSentTo(null);
                        resetFeedback();
                      }}
                      className={`py-2 text-xs font-bold rounded-lg transition-colors ${
                        channel === 'EMAIL'
                          ? 'bg-white dark:bg-[#23252E] text-gray-900 dark:text-white shadow-sm'
                          : 'text-gray-500 dark:text-zinc-400'
                      }`}
                    >
                      Email Sign Up
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setChannel('PHONE');
                        setOtpSentTo(null);
                        resetFeedback();
                      }}
                      className={`py-2 text-xs font-bold rounded-lg transition-colors ${
                        channel === 'PHONE'
                          ? 'bg-white dark:bg-[#23252E] text-gray-900 dark:text-white shadow-sm'
                          : 'text-gray-500 dark:text-zinc-400'
                      }`}
                    >
                      Phone + OTP
                    </button>
                  </div>

                  {channel === 'EMAIL' ? (
                    <form onSubmit={handleEmailSignup} className="space-y-3">
                      <div className="relative">
                        <User className="w-4 h-4 text-gray-400 dark:text-zinc-500 absolute left-3.5 top-3.5" />
                        <input
                          type="text"
                          required
                          value={name}
                          onChange={(e) => setName(e.target.value)}
                          placeholder="Full Name"
                          className={inputClass}
                        />
                      </div>
                      <div className="relative">
                        <Mail className="w-4 h-4 text-gray-400 dark:text-zinc-500 absolute left-3.5 top-3.5" />
                        <input
                          type="email"
                          required
                          value={email}
                          onChange={(e) => setEmail(e.target.value)}
                          placeholder="Email Address"
                          className={inputClass}
                        />
                      </div>
                      <div className="relative">
                        <Lock className="w-4 h-4 text-gray-400 dark:text-zinc-500 absolute left-3.5 top-3.5" />
                        <input
                          type="password"
                          required
                          value={password}
                          onChange={(e) => setPassword(e.target.value)}
                          placeholder="Password (min 6 characters)"
                          className={inputClass}
                        />
                      </div>
                      <button
                        type="submit"
                        disabled={submitting}
                        className="w-full py-3 rounded-xl font-bold text-sm text-white bg-gradient-to-r from-[#7000FF] to-[#E1306C] hover:opacity-95 disabled:opacity-50"
                      >
                        {submitting ? 'Creating account...' : 'Create Account'}
                      </button>
                    </form>
                  ) : (
                    <form onSubmit={handlePhoneSignup} className="space-y-3">
                      <div className="relative">
                        <User className="w-4 h-4 text-gray-400 dark:text-zinc-500 absolute left-3.5 top-3.5" />
                        <input
                          type="text"
                          required
                          value={name}
                          onChange={(e) => setName(e.target.value)}
                          placeholder="Full Name"
                          className={inputClass}
                        />
                      </div>
                      <div className="relative">
                        <Phone className="w-4 h-4 text-gray-400 dark:text-zinc-500 absolute left-3.5 top-3.5" />
                        <input
                          type="tel"
                          required
                          value={phone}
                          onChange={(e) => setPhone(e.target.value)}
                          placeholder="+8801XXXXXXXXX"
                          className={inputClass}
                        />
                      </div>
                      <div className="grid grid-cols-2 gap-2">
                        <div className="relative">
                          <Calendar className="w-4 h-4 text-gray-400 dark:text-zinc-500 absolute left-3.5 top-3.5" />
                          <input
                            type="date"
                            required
                            value={dateOfBirth}
                            onChange={(e) => setDateOfBirth(e.target.value)}
                            className="w-full pl-10 pr-3 py-3 bg-gray-50 dark:bg-[#0F1014] border border-gray-200 dark:border-[#2D303A] rounded-xl text-xs text-gray-900 dark:text-white focus:outline-none focus:border-[#7000FF]"
                          />
                        </div>
                        <input
                          type="text"
                          value={referralCode}
                          onChange={(e) => setReferralCode(e.target.value)}
                          placeholder="Referral (optional)"
                          className="w-full px-3.5 py-3 bg-gray-50 dark:bg-[#0F1014] border border-gray-200 dark:border-[#2D303A] rounded-xl text-xs text-gray-900 dark:text-white placeholder-gray-400 dark:placeholder-zinc-500 focus:outline-none focus:border-[#7000FF]"
                        />
                      </div>
                      <div className="relative">
                        <Lock className="w-4 h-4 text-gray-400 dark:text-zinc-500 absolute left-3.5 top-3.5" />
                        <input
                          type="password"
                          required
                          value={password}
                          onChange={(e) => setPassword(e.target.value)}
                          placeholder="Password (min 6 characters)"
                          className={inputClass}
                        />
                      </div>
                      {otpSentTo && (
                        <div className="relative">
                          <KeyRound className="w-4 h-4 text-gray-400 dark:text-zinc-500 absolute left-3.5 top-3.5" />
                          <input
                            type="text"
                            required
                            value={otpCode}
                            onChange={(e) => setOtpCode(e.target.value)}
                            placeholder="Enter SMS OTP Code"
                            className="w-full pl-10 pr-4 py-3 bg-gray-50 dark:bg-[#0F1014] border border-purple-500/60 rounded-xl text-sm text-gray-900 dark:text-white placeholder-gray-400 dark:placeholder-zinc-500 focus:outline-none focus:border-[#7000FF]"
                          />
                        </div>
                      )}
                      <button
                        type="submit"
                        disabled={submitting}
                        className="w-full py-3 rounded-xl font-bold text-sm text-white bg-gradient-to-r from-[#7000FF] to-[#E1306C] hover:opacity-95 disabled:opacity-50"
                      >
                        {submitting
                          ? 'Please wait...'
                          : otpSentTo
                            ? 'Verify OTP & Create Account'
                            : 'Send SMS OTP'}
                      </button>
                    </form>
                  )}

                  <div className="relative flex items-center py-1">
                    <div className="flex-grow border-t border-gray-200 dark:border-[#2D303A]" />
                    <span className="shrink mx-3 text-[11px] font-bold uppercase text-gray-400">
                      or
                    </span>
                    <div className="flex-grow border-t border-gray-200 dark:border-[#2D303A]" />
                  </div>

                  <button
                    type="button"
                    disabled={submitting}
                    onClick={() => void handleGoogleSignIn()}
                    className="w-full py-2.5 px-4 rounded-xl border border-gray-300 dark:border-[#2D303A] bg-white dark:bg-[#0F1014] hover:bg-gray-50 dark:hover:bg-[#23252E] text-xs font-bold text-gray-800 dark:text-white flex items-center justify-center gap-2.5 shadow-sm disabled:opacity-50"
                  >
                    <svg className="w-4 h-4 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
                      <path
                        fill="#EA4335"
                        d="M12 10.2v3.9h5.5c-.2 1.3-1.5 3.9-5.5 3.9-3.3 0-6-2.7-6-6s2.7-6 6-6c1.9 0 3.1.8 3.8 1.5l2.6-2.5C16.7 3.4 14.6 2.5 12 2.5 6.8 2.5 2.5 6.8 2.5 12s4.3 9.5 9.5 9.5c5.5 0 9.1-3.9 9.1-9.3 0-.6-.1-1.1-.2-1.6H12z"
                      />
                      <path
                        fill="#34A853"
                        d="M3.6 7.5l3.2 2.3C7.7 7.7 9.7 6.3 12 6.3c1.9 0 3.1.8 3.8 1.5l2.6-2.5C16.7 3.4 14.6 2.5 12 2.5c-3.7 0-6.9 2.1-8.4 5z"
                      />
                      <path
                        fill="#FBBC05"
                        d="M12 21.5c2.6 0 4.8-.9 6.4-2.3l-3-2.4c-.8.6-1.9 1-3.4 1-2.6 0-4.8-1.7-5.6-4.1l-3.2 2.5C4.8 19.3 8.1 21.5 12 21.5z"
                      />
                      <path
                        fill="#4285F4"
                        d="M21.1 12.2c0-.7-.1-1.3-.2-2H12v3.9h5.1c-.2 1.1-.9 2-1.9 2.7l3 2.4c1.8-1.6 2.9-4 2.9-7z"
                      />
                    </svg>
                    <span>Sign up with Google / Gmail</span>
                  </button>
                </>
              )}
            </div>
          )}

          {mode === 'FORGOT' && (
            <form onSubmit={handleForgot} className="space-y-4">
              <div className="grid grid-cols-2 gap-2 p-1 bg-gray-100 dark:bg-[#0F1014] rounded-xl border border-gray-200 dark:border-[#2D303A]">
                <button
                  type="button"
                  onClick={() => {
                    setChannel('EMAIL');
                    setOtpSentTo(null);
                    resetFeedback();
                  }}
                  className={`py-2 text-xs font-bold rounded-lg transition-colors ${
                    channel === 'EMAIL'
                      ? 'bg-white dark:bg-[#23252E] text-gray-900 dark:text-white shadow-sm'
                      : 'text-gray-500 dark:text-zinc-400'
                  }`}
                >
                  Via Email
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setChannel('PHONE');
                    setOtpSentTo(null);
                    resetFeedback();
                  }}
                  className={`py-2 text-xs font-bold rounded-lg transition-colors ${
                    channel === 'PHONE'
                      ? 'bg-white dark:bg-[#23252E] text-gray-900 dark:text-white shadow-sm'
                      : 'text-gray-500 dark:text-zinc-400'
                  }`}
                >
                  Via Phone OTP
                </button>
              </div>

              {channel === 'EMAIL' ? (
                <div className="relative">
                  <Mail className="w-4 h-4 text-gray-400 dark:text-zinc-500 absolute left-3.5 top-3.5" />
                  <input
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="Registered email address"
                    className={inputClass}
                  />
                </div>
              ) : (
                <>
                  <div className="relative">
                    <Phone className="w-4 h-4 text-gray-400 dark:text-zinc-500 absolute left-3.5 top-3.5" />
                    <input
                      type="tel"
                      required
                      value={phone}
                      onChange={(e) => setPhone(e.target.value)}
                      placeholder="+8801XXXXXXXXX"
                      className={inputClass}
                    />
                  </div>
                  {otpSentTo && (
                    <>
                      <input
                        type="text"
                        required
                        value={otpCode}
                        onChange={(e) => setOtpCode(e.target.value)}
                        placeholder="SMS OTP Code"
                        className="w-full px-4 py-3 bg-gray-50 dark:bg-[#0F1014] border border-purple-500/60 rounded-xl text-sm text-gray-900 dark:text-white placeholder-gray-400 dark:placeholder-zinc-500 focus:outline-none focus:border-[#7000FF]"
                      />
                      <input
                        type="password"
                        required
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        placeholder="New Password (min 6 characters)"
                        className="w-full px-4 py-3 bg-gray-50 dark:bg-[#0F1014] border border-gray-200 dark:border-[#2D303A] rounded-xl text-sm text-gray-900 dark:text-white placeholder-gray-400 dark:placeholder-zinc-500 focus:outline-none focus:border-[#7000FF]"
                      />
                    </>
                  )}
                </>
              )}

              <button
                type="submit"
                disabled={submitting}
                className="w-full py-3 rounded-xl font-bold text-sm text-white bg-gradient-to-r from-[#7000FF] to-[#E1306C] hover:opacity-95 disabled:opacity-50"
              >
                {submitting
                  ? 'Processing...'
                  : channel === 'EMAIL'
                    ? 'Send Reset Link'
                    : otpSentTo
                      ? 'Verify & Reset Password'
                      : 'Send SMS OTP'}
              </button>
            </form>
          )}

          {mode !== 'FORGOT' && (
            <div className="pt-4 border-t border-gray-200 dark:border-[#2D303A] text-center text-xs text-gray-500 dark:text-zinc-400">
              {mode === 'LOGIN' ? (
                <>
                  Don&apos;t have an account?{' '}
                  <button
                    type="button"
                    onClick={() => {
                      setMode('SIGNUP');
                      setOtpSentTo(null);
                      resetFeedback();
                    }}
                    className="text-purple-600 dark:text-purple-400 font-bold hover:underline"
                  >
                    Create one
                  </button>
                </>
              ) : (
                <>
                  Already have an account?{' '}
                  <button
                    type="button"
                    onClick={() => {
                      setMode('LOGIN');
                      setOtpSentTo(null);
                      resetFeedback();
                    }}
                    className="text-purple-600 dark:text-purple-400 font-bold hover:underline"
                  >
                    Sign in
                  </button>
                </>
              )}
            </div>
          )}
        </div>
      </div>

      {/* Direct Gmail Quick Login / Auto-Create Modal */}
      {directGmailOpen && (
        <div className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4">
          <form
            onSubmit={handleDirectGmailSubmit}
            className="w-full max-w-md bg-white dark:bg-[#17181E] border border-gray-200 dark:border-[#2D303A] rounded-2xl p-6 space-y-4 shadow-2xl"
          >
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-base font-black text-gray-900 dark:text-white">
                  Continue with Gmail
                </h3>
                <p className="text-xs text-gray-500 dark:text-zinc-400 mt-0.5">
                  Direct login — if no account exists, one will be created automatically.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setDirectGmailOpen(false)}
                className="p-1.5 rounded-full text-gray-400 hover:text-gray-800 dark:hover:text-white"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="relative">
              <Mail className="w-4 h-4 text-gray-400 dark:text-zinc-500 absolute left-3.5 top-3.5" />
              <input
                type="email"
                required
                autoFocus
                value={directGmailInput}
                onChange={(e) => setDirectGmailInput(e.target.value)}
                placeholder="yourname@gmail.com"
                className={inputClass}
              />
            </div>

            {directGmailInput.includes('@') && (
              <div className="p-3 rounded-xl bg-purple-50 dark:bg-purple-500/10 border border-purple-200 dark:border-purple-500/30 text-xs space-y-1">
                <p className="text-gray-700 dark:text-zinc-200">
                  Name: <strong>{formatDisplayNameFromEmail(directGmailInput)}</strong>
                </p>
                <p className="text-purple-700 dark:text-purple-300">
                  AvSocial Username: <strong>@{formatHandleFromEmail(directGmailInput)}</strong>
                </p>
              </div>
            )}

            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setDirectGmailOpen(false)}
                className="px-4 py-2 rounded-xl bg-gray-100 dark:bg-[#23252E] text-xs font-bold text-gray-700 dark:text-zinc-300"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={submitting || !directGmailInput.trim()}
                className="px-5 py-2 rounded-xl bg-gradient-to-r from-[#7000FF] to-[#E1306C] text-xs font-bold text-white disabled:opacity-50"
              >
                {submitting ? 'Signing in...' : 'Continue'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
