import { SUPABASE_KEY, SUPABASE_URL } from './supabase';

const encodePath = (path: string) =>
  path
    .replace(/^\/+/, '')
    .split('/')
    .map((segment) => encodeURIComponent(segment))
    .join('/');

export const isPrivateR2Path = (value?: string | null): boolean => {
  const path = value?.trim() ?? '';
  if (!path) return false;
  let normalized = path;
  if (path.includes('/functions/v1/r2-download')) {
    try {
      const parsed = new URL(path);
      normalized = parsed.searchParams.get('path') ?? '';
    } catch {
      normalized = path;
    }
  }
  const clean = normalized.replace(/\\/g, '/').replace(/^\/+/, '').toLowerCase();
  return clean.startsWith('chats/') || clean.startsWith('chat/') || clean.startsWith('private/');
};

export const resolveMediaUrl = (value?: string | null): string => {
  const path = value?.trim();
  if (!path || ['default', 'none', 'null', 'undefined'].includes(path.toLowerCase())) return '';
  if (path.startsWith('content://') || path.startsWith('file://')) return '';
  if (path.includes('b2-download') || path.includes('backblazeb2.com')) return '';

  const downloadUrl = (key: string) =>
    `${SUPABASE_URL}/functions/v1/r2-download?path=${encodePath(key)}&apikey=${encodeURIComponent(SUPABASE_KEY)}`;

  if (/^https?:\/\//i.test(path)) {
    if (path.includes('/functions/v1/r2-download')) {
      if (/[?&]apikey=/.test(path)) return path;
      return `${path}${path.includes('?') ? '&' : '?'}apikey=${encodeURIComponent(SUPABASE_KEY)}`;
    }

    const r2Host = path.match(/\.r2\.cloudflarestorage\.com\/|\.r2\.dev\//);
    if (r2Host) {
      const keyStart = path.indexOf(r2Host[0]) + r2Host[0].length;
      return downloadUrl(path.slice(keyStart).split('?')[0]);
    }
    return path;
  }

  return downloadUrl(path);
};

export interface R2UploadResult {
  key: string;
  path: string;
  storage_path: string;
  url: string;
  type: string;
  size: number;
}

export type R2UploadType =
  | 'profile'
  | 'cover'
  | 'post'
  | 'post_image'
  | 'post_video'
  | 'reel'
  | 'story'
  | 'chat'
  | 'audio'
  | 'personal_id'
  | 'advance_number'
  | 'appeal';

export async function uploadMediaToR2(
  file: File,
  type: R2UploadType,
  accessToken: string,
  extra?: {
    appealId?: string;
    userName?: string;
    onProgress?: (percent: number) => void;
  }
): Promise<R2UploadResult> {
  if (!accessToken) {
    throw new Error('Authentication required to upload media.');
  }

  const formData = new FormData();
  formData.append('file', file);
  formData.append('type', type);
  if (extra?.appealId) formData.append('appealId', extra.appealId);
  if (extra?.userName) formData.append('userName', extra.userName);

  const onProgress = extra?.onProgress;
  onProgress?.(1);

  return new Promise<R2UploadResult>((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open('POST', `${SUPABASE_URL}/functions/v1/r2-upload`, true);
    xhr.setRequestHeader('apikey', SUPABASE_KEY);
    xhr.setRequestHeader('Authorization', `Bearer ${accessToken}`);

    xhr.upload.onprogress = (event) => {
      if (!event.lengthComputable) return;
      const pct = Math.min(99, Math.max(1, Math.round((event.loaded / event.total) * 100)));
      onProgress?.(pct);
    };

    xhr.onload = () => {
      let data: Record<string, unknown> = {};
      try {
        data = JSON.parse(xhr.responseText || '{}') as Record<string, unknown>;
      } catch {
        data = {};
      }
      if (xhr.status < 200 || xhr.status >= 300) {
        reject(
          new Error(
            typeof data?.error === 'string' && data.error
              ? data.error
              : `Media upload failed (HTTP ${xhr.status})`
          )
        );
        return;
      }
      onProgress?.(100);
      resolve(data as unknown as R2UploadResult);
    };

    xhr.onerror = () => {
      reject(new Error('Network error while uploading media.'));
    };

    xhr.send(formData);
  });
}

export async function deleteMediaFromR2(objectPath: string, accessToken: string): Promise<void> {
  if (!objectPath || !accessToken) return;
  const response = await fetch(`${SUPABASE_URL}/functions/v1/r2-delete`, {
    method: 'POST',
    headers: {
      apikey: SUPABASE_KEY,
      Authorization: `Bearer ${accessToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ path: objectPath }),
  });

  if (!response.ok) {
    const data = await response.json().catch(() => ({}));
    throw new Error(data?.error || `Media delete failed (HTTP ${response.status})`);
  }
}
