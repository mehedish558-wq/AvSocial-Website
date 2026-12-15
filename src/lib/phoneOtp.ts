import { SUPABASE_KEY, SUPABASE_URL } from './supabase';

export type OtpPurpose = 'signup' | 'reset_password' | 'advance_number';

const SMS_OTP_EDGE_FUNCTION = 'send-sms-otp';

export const isPhoneInput = (raw: string): boolean => {
  const trimmed = raw.trim();
  if (!trimmed || trimmed.includes('@')) return false;
  const digitCount = (trimmed.match(/\d/g) ?? []).length;
  return digitCount >= 7;
};

export const normalizePhone = (raw: string): string | null => {
  let digits = raw.replace(/\D/g, '');
  if (digits.length < 7) return null;
  if (digits.startsWith('00')) digits = digits.slice(2);
  if (digits.startsWith('0')) digits = `880${digits.slice(1)}`;
  const normalized = `+${digits}`;
  return normalized.length >= 9 && normalized.length <= 17 ? normalized : null;
};

async function callOtpEdge(payload: Record<string, unknown>): Promise<Record<string, unknown>> {
  const response = await fetch(`${SUPABASE_URL}/functions/v1/${SMS_OTP_EDGE_FUNCTION}`, {
    method: 'POST',
    headers: {
      apikey: SUPABASE_KEY,
      Authorization: `Bearer ${SUPABASE_KEY}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(payload),
  });

  const text = await response.text();
  let parsed: Record<string, unknown> = {};
  if (text) {
    try {
      parsed = JSON.parse(text) as Record<string, unknown>;
    } catch {
      parsed = {};
    }
  }

  if (!response.ok) {
    if (response.status === 404) {
      throw new Error('SMS OTP backend (send-sms-otp) is not deployed yet on Supabase.');
    }
    const errMsg = String(parsed.error || parsed.message || parsed.msg || '').trim();
    throw new Error(errMsg || `OTP request failed (HTTP ${response.status})`);
  }

  if (parsed.ok === false) {
    throw new Error(String(parsed.message || 'Verification failed'));
  }

  return parsed;
}

export async function sendPhoneOtp(rawPhone: string, purpose: OtpPurpose): Promise<string> {
  const phone = normalizePhone(rawPhone);
  if (!phone) {
    throw new Error('Enter a valid phone number (e.g. +8801XXXXXXXXX)');
  }
  await callOtpEdge({ action: 'send_otp', phone, purpose });
  return phone;
}

export async function verifySignupOtp(params: {
  rawPhone: string;
  otpCode: string;
  name: string;
  dateOfBirth: string;
  password: string;
  referralCode?: string;
}): Promise<Record<string, unknown>> {
  const phone = normalizePhone(params.rawPhone);
  if (!phone) throw new Error('Invalid phone number');
  if (params.otpCode.trim().length < 4) {
    throw new Error('Enter the verification code sent to your phone');
  }
  return callOtpEdge({
    action: 'verify_signup',
    phone,
    code: params.otpCode.trim(),
    name: params.name.trim(),
    date_of_birth: params.dateOfBirth.trim(),
    password: params.password,
    ...(params.referralCode?.trim() ? { referral_code: params.referralCode.trim() } : {}),
  });
}

export async function verifyResetPasswordOtp(params: {
  rawPhone: string;
  otpCode: string;
  newPassword: string;
}): Promise<string> {
  const phone = normalizePhone(params.rawPhone);
  if (!phone) throw new Error('Enter a valid phone number');
  if (params.otpCode.trim().length < 4) {
    throw new Error('Enter the OTP code from your SMS');
  }
  if (params.newPassword.length < 6) {
    throw new Error('New password must be at least 6 characters');
  }
  const res = await callOtpEdge({
    action: 'verify_reset_password',
    phone,
    code: params.otpCode.trim(),
    new_password: params.newPassword,
  });
  return String(res.message || 'Password updated successfully! Please sign in.');
}
