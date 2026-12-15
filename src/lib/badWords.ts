import { supabase } from './supabase';

export interface BadWordRule {
  word: string;
  severity: 'BLOCK' | 'HIDE' | 'WARN' | string;
}

export interface ModerationCheckResult {
  action: 'PASS' | 'BLOCK' | 'HIDE' | 'WARN';
  matchedWord?: string;
  message?: string;
}

let cachedRules: BadWordRule[] | null = null;
let cacheTimestamp = 0;
const CACHE_TTL_MS = 15_000;

function normalizeText(raw: string): string {
  return raw
    .replace(/[\u200B-\u200D\uFEFF]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .toLowerCase();
}

export async function fetchBadWordRules(forceRefresh = false): Promise<BadWordRule[]> {
  const now = Date.now();
  if (!forceRefresh && cachedRules && now - cacheTimestamp < CACHE_TTL_MS) {
    return cachedRules;
  }

  try {
    const { data, error } = await supabase
      .from('bad_words_filter')
      .select('word, word_or_pattern, severity');

    if (error || !Array.isArray(data)) {
      return cachedRules ?? [];
    }

    const rules: BadWordRule[] = [];
    for (const row of data as Array<{ word?: string; word_or_pattern?: string; severity?: string }>) {
      const rawWord = (row.word || row.word_or_pattern || '').trim();
      const word = normalizeText(rawWord);
      if (!word) continue;
      rules.push({
        word,
        severity: String(row.severity || 'BLOCK').toUpperCase(),
      });
    }

    cachedRules = rules;
    cacheTimestamp = now;
    return rules;
  } catch {
    return cachedRules ?? [];
  }
}

export async function checkTextModeration(text: string): Promise<ModerationCheckResult> {
  const clean = normalizeText(text);
  if (!clean) return { action: 'PASS' };

  const rules = await fetchBadWordRules();
  for (const rule of rules) {
    if (!rule.word) continue;
    const escaped = rule.word.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const regex = rule.word.includes(' ')
      ? new RegExp(escaped, 'i')
      : new RegExp(`\\b${escaped}\\b`, 'i');

    if (regex.test(clean) || clean.includes(rule.word)) {
      if (rule.severity === 'BLOCK') {
        return {
          action: 'BLOCK',
          matchedWord: rule.word,
          message: `Your text contains restricted wording ("${rule.word}") and cannot be published.`,
        };
      }
      if (rule.severity === 'WARN') {
        return {
          action: 'WARN',
          matchedWord: rule.word,
          message: `Heads up: "${rule.word}" is flagged by community moderation rules.`,
        };
      }
      return {
        action: 'HIDE',
        matchedWord: rule.word,
      };
    }
  }

  return { action: 'PASS' };
}
