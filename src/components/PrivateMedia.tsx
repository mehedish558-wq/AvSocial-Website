import React, { useCallback, useEffect, useRef, useState } from 'react';
import { BadgeCheck, User, Volume2, VolumeX } from 'lucide-react';
import { isPrivateR2Path, resolveMediaUrl } from '../lib/mediaUrl';
import { supabase, SUPABASE_KEY } from '../lib/supabase';

const privateBlobCache = new Map<string, string>();
const inflightBlobLoads = new Map<string, Promise<string>>();

async function resolvePrivateBlob(resolvedUrl: string): Promise<string> {
  const existing = privateBlobCache.get(resolvedUrl);
  if (existing) return existing;

  const inflight = inflightBlobLoads.get(resolvedUrl);
  if (inflight) return inflight;

  const task = (async () => {
    try {
      const {
        data: { session },
      } = await supabase.auth.getSession();
      const token = session?.access_token;
      if (!token) return '';
      const res = await fetch(resolvedUrl, {
        headers: {
          apikey: SUPABASE_KEY,
          Authorization: `Bearer ${token}`,
        },
      });
      if (!res.ok) return '';
      const blob = await res.blob();
      const objUrl = URL.createObjectURL(blob);
      privateBlobCache.set(resolvedUrl, objUrl);
      return objUrl;
    } catch {
      return '';
    } finally {
      inflightBlobLoads.delete(resolvedUrl);
    }
  })();

  inflightBlobLoads.set(resolvedUrl, task);
  return task;
}

export function prefetchPrivateMedia(pathOrUrl?: string | null): void {
  const resolved = resolveMediaUrl(pathOrUrl);
  if (!resolved) return;
  const needsAuthFetch = isPrivateR2Path(pathOrUrl) || isPrivateR2Path(resolved);
  if (needsAuthFetch) {
    void resolvePrivateBlob(resolved);
  }
}

/**
 * Resolves an R2/HTTP media reference to a browser-usable URL.
 * For private R2 paths (`chats/`, `chat/`, `private/`), fetches with the
 * active Supabase JWT and caches the Blob URL across mounts.
 */
export function usePrivateMediaUrl(pathOrUrl?: string | null): string {
  const resolved = resolveMediaUrl(pathOrUrl);
  const needsAuthFetch = isPrivateR2Path(pathOrUrl) || isPrivateR2Path(resolved);
  const [blobUrl, setBlobUrl] = useState<string>(() =>
    resolved && needsAuthFetch ? privateBlobCache.get(resolved) || '' : ''
  );

  useEffect(() => {
    if (!resolved || !needsAuthFetch) {
      setBlobUrl('');
      return;
    }

    const cached = privateBlobCache.get(resolved);
    if (cached) {
      setBlobUrl(cached);
      return;
    }

    let cancelled = false;
    void resolvePrivateBlob(resolved).then((url) => {
      if (!cancelled && url) setBlobUrl(url);
    });

    return () => {
      cancelled = true;
    };
  }, [resolved, needsAuthFetch]);

  if (!resolved) return '';
  return needsAuthFetch ? blobUrl : resolved;
}

interface PrivateImageProps extends React.ImgHTMLAttributes<HTMLImageElement> {
  srcPath?: string | null;
  fallback?: React.ReactNode;
}

export const PrivateImage: React.FC<PrivateImageProps> = ({
  srcPath,
  fallback = null,
  className = '',
  alt = '',
  ...rest
}) => {
  const url = usePrivateMediaUrl(srcPath);
  const [errored, setErrored] = useState(false);

  useEffect(() => {
    setErrored(false);
  }, [url]);

  if (!url || errored) {
    return <>{fallback}</>;
  }

  return (
    <img
      src={url}
      alt={alt}
      className={className}
      onError={() => setErrored(true)}
      {...rest}
    />
  );
};

interface PrivateVideoProps extends React.VideoHTMLAttributes<HTMLVideoElement> {
  srcPath?: string | null;
  posterPath?: string | null;
  autoPlayInView?: boolean;
}

export const PrivateVideo: React.FC<PrivateVideoProps> = ({
  srcPath,
  posterPath,
  className = '',
  controls = true,
  autoPlayInView = true,
  loop = true,
  ...rest
}) => {
  const url = usePrivateMediaUrl(srcPath);
  const posterUrl = usePrivateMediaUrl(posterPath);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const [inView, setInView] = useState(false);
  const [isMuted, setIsMuted] = useState(true);

  const attemptPlay = useCallback(() => {
    const el = videoRef.current;
    if (!el || !url) return;
    el.muted = isMuted;
    el.playsInline = true;
    el.play().catch(() => {
      // Browser blocked unmuted autoplay; fall back to muted autoplay
      if (!el.muted) {
        el.muted = true;
        setIsMuted(true);
        el.play().catch(() => undefined);
      }
    });
  }, [isMuted, url]);

  useEffect(() => {
    const el = videoRef.current;
    if (!el || !autoPlayInView) return;

    const observer = new IntersectionObserver(
      (entries) => {
        const entry = entries[0];
        if (!entry) return;
        setInView(entry.isIntersecting && entry.intersectionRatio >= 0.5);
      },
      { threshold: [0, 0.5, 0.75] }
    );

    observer.observe(el);
    return () => observer.disconnect();
  }, [autoPlayInView, url]);

  useEffect(() => {
    const el = videoRef.current;
    if (!el) return;
    el.muted = isMuted;
    if (!autoPlayInView) return;
    if (inView) {
      attemptPlay();
    } else {
      el.pause();
    }
  }, [autoPlayInView, attemptPlay, inView, isMuted]);

  if (!url) {
    return (
      <div className={`bg-gray-100 dark:bg-[#0F1014] flex items-center justify-center text-xs text-gray-500 dark:text-zinc-500 ${className}`}>
        Video unavailable
      </div>
    );
  }

  return (
    <div className="relative w-full h-full flex items-center justify-center">
      <video
        ref={videoRef}
        src={url}
        poster={posterUrl || undefined}
        controls={controls}
        autoPlay={autoPlayInView}
        loop={loop}
        muted={isMuted}
        playsInline
        preload="auto"
        onCanPlay={() => {
          if (autoPlayInView && inView) attemptPlay();
        }}
        className={className}
        {...rest}
      />
      {autoPlayInView && (
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            setIsMuted((prev) => {
              const next = !prev;
              if (videoRef.current) videoRef.current.muted = next;
              return next;
            });
          }}
          title={isMuted ? 'Unmute video' : 'Mute video'}
          className="absolute top-3 right-3 z-10 p-2 rounded-full bg-black/60 text-white hover:bg-black/80 transition-colors"
        >
          {isMuted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
        </button>
      )}
    </div>
  );
};

interface AvatarProps {
  name?: string | null;
  avatarPath?: string | null;
  size?: 'xs' | 'sm' | 'md' | 'lg' | 'xl' | '2xl';
  storyRing?: boolean;
  className?: string;
}

const SIZE_MAP: Record<NonNullable<AvatarProps['size']>, string> = {
  xs: 'w-7 h-7 text-xs',
  sm: 'w-9 h-9 text-sm',
  md: 'w-11 h-11 text-base',
  lg: 'w-14 h-14 text-lg',
  xl: 'w-20 h-20 text-2xl',
  '2xl': 'w-32 h-32 sm:w-36 sm:h-36 text-4xl',
};

export const UserAvatar: React.FC<AvatarProps> = ({
  name,
  avatarPath,
  size = 'md',
  storyRing = false,
  className = '',
}) => {
  const initial = (name?.trim()?.[0] ?? 'A').toUpperCase();
  const sizeClass = SIZE_MAP[size];

  const inner = (
    <div
      className={`${sizeClass} rounded-full overflow-hidden bg-gradient-to-br from-[#7000FF] to-[#E1306C] flex items-center justify-center font-bold text-white shrink-0 ${className}`}
    >
      <PrivateImage
        srcPath={avatarPath}
        alt={name || 'User'}
        className="w-full h-full object-cover"
        fallback={
          name?.trim() ? (
            <span>{initial}</span>
          ) : (
            <User className="w-1/2 h-1/2 text-white/90" />
          )
        }
      />
    </div>
  );

  if (!storyRing) return inner;

  return (
    <div className="p-[2px] rounded-full bg-gradient-to-tr from-[#F43F5E] to-[#F59E0B] shrink-0">
      <div className="p-[2px] rounded-full bg-white dark:bg-[#0F1014]">{inner}</div>
    </div>
  );
};

export const VerifiedBadge: React.FC<{
  verified?: boolean;
  badgeType?: string | null;
  className?: string;
}> = ({ verified, badgeType, className = 'w-4 h-4' }) => {
  if (!verified) return null;
  const isGold = String(badgeType ?? '').toUpperCase() === 'GOLD';
  return (
    <BadgeCheck
      className={`${className} shrink-0 ${isGold ? 'text-[#FFB800]' : 'text-[#1877F2]'}`}
      aria-label={isGold ? 'Gold Verified' : 'Verified'}
    />
  );
};
