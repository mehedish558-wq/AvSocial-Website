import { supabase } from './supabase';

export interface SharePayload {
  kind: 'PROFILE' | 'POST' | 'VIDEO' | 'REEL' | 'PAGE' | 'GROUP' | 'LIVE';
  title: string;
  subtitle?: string;
  url: string;
  shareText: string;
  remoteId?: string;
}

export function buildShareUrl(path: string): string {
  const normalized = path.startsWith('/') ? path : `/${path}`;
  return `${window.location.origin}${normalized}`;
}

export async function copyTextReliable(text: string): Promise<boolean> {
  if (navigator.clipboard && window.isSecureContext) {
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch {
      // fall through to textarea copy
    }
  }

  try {
    const textarea = document.createElement('textarea');
    textarea.value = text;
    textarea.setAttribute('readonly', '');
    textarea.style.position = 'fixed';
    textarea.style.top = '-9999px';
    textarea.style.left = '-9999px';
    document.body.appendChild(textarea);
    textarea.focus();
    textarea.select();
    const ok = document.execCommand('copy');
    document.body.removeChild(textarea);
    return ok;
  } catch {
    return false;
  }
}

export async function recordShareEvent(
  kind: SharePayload['kind'],
  remoteId?: string
): Promise<void> {
  const idNum = Number(remoteId);
  if (!remoteId || !Number.isFinite(idNum) || idNum <= 0) return;
  try {
    if (kind === 'POST' || kind === 'VIDEO') {
      const { data } = await supabase
        .from('posts')
        .select('shares_count')
        .eq('id', idNum)
        .maybeSingle();
      const next = Number((data as { shares_count?: number } | null)?.shares_count ?? 0) + 1;
      await supabase.from('posts').update({ shares_count: next }).eq('id', idNum);
    } else if (kind === 'REEL') {
      const { data } = await supabase
        .from('reels')
        .select('shares_count')
        .eq('id', idNum)
        .maybeSingle();
      const next = Number((data as { shares_count?: number } | null)?.shares_count ?? 0) + 1;
      await supabase.from('reels').update({ shares_count: next }).eq('id', idNum);
    }
  } catch {
    // non-fatal analytics increment
  }
}

export function createProfileSharePayload(params: {
  handle: string;
  name?: string | null;
}): SharePayload {
  const cleanHandle = params.handle.replace(/^@+/, '').trim();
  const url = buildShareUrl(`/@${cleanHandle}`);
  const displayName = params.name?.trim() || `@${cleanHandle}`;
  return {
    kind: 'PROFILE',
    title: displayName,
    subtitle: `@${cleanHandle}`,
    url,
    shareText: `Check out ${displayName} (@${cleanHandle}) on AvSocial:\n${url}`,
  };
}

export function createPostSharePayload(params: {
  remoteId: string;
  caption?: string | null;
  authorName?: string | null;
  isVideo?: boolean;
}): SharePayload {
  const path = params.isVideo ? `/video/${params.remoteId}` : `/post/${params.remoteId}`;
  const url = buildShareUrl(path);
  const snippet = params.caption?.trim() || (params.isVideo ? 'Video on AvSocial' : 'Post on AvSocial');
  return {
    kind: params.isVideo ? 'VIDEO' : 'POST',
    title: params.authorName ? `${params.authorName}'s ${params.isVideo ? 'Video' : 'Post'}` : 'AvSocial Post',
    subtitle: snippet,
    url,
    remoteId: params.remoteId,
    shareText: params.caption?.trim()
      ? `${params.caption.trim()}\n\nView on AvSocial:\n${url}`
      : `View this post on AvSocial:\n${url}`,
  };
}

export function createReelSharePayload(params: {
  remoteId: string;
  caption?: string | null;
  authorName?: string | null;
  isVideoPostFallback?: boolean;
}): SharePayload {
  const path = params.isVideoPostFallback
    ? `/post/${params.remoteId}`
    : `/reel/${params.remoteId}`;
  const url = buildShareUrl(path);
  return {
    kind: params.isVideoPostFallback ? 'POST' : 'REEL',
    title: params.authorName ? `${params.authorName}'s Reel` : 'AvSocial Reel',
    subtitle: params.caption?.trim() || 'Watch this reel on AvSocial',
    url,
    remoteId: params.remoteId,
    shareText: params.caption?.trim()
      ? `${params.caption.trim()}\n\nWatch this reel on AvSocial:\n${url}`
      : `Watch this reel on AvSocial:\n${url}`,
  };
}
