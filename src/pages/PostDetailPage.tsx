import React, { useEffect, useState } from 'react';
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft, LogIn, Share2 } from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { fetchSinglePost, isVideoMedia, type AuthorBadgeInfo } from '../lib/feedService';
import { createPostSharePayload, type SharePayload } from '../lib/shareService';
import type { PostItem } from '../types/avsocial';
import { PostCard } from '../components/PostCard';
import { ShareSheetModal } from '../components/ShareSheetModal';

export const PostDetailPage: React.FC = () => {
  const { id } = useParams<{ id: string }>();
  const location = useLocation();
  const { user, session } = useAuth();
  const navigate = useNavigate();

  const isVideoRoute = location.pathname.startsWith('/video/');
  const [post, setPost] = useState<PostItem | null>(null);
  const [badgesByHandle, setBadgesByHandle] = useState<Record<string, AuthorBadgeInfo>>({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [sharePayload, setSharePayload] = useState<SharePayload | null>(null);

  useEffect(() => {
    if (!id) return;
    let active = true;
    const load = async () => {
      setLoading(true);
      setError(null);
      try {
        const res = await fetchSinglePost(id, user?.uid, user?.handle);
        if (!active) return;
        setPost(res.post);
        setBadgesByHandle(res.badgesByHandle);
      } catch (err) {
        if (active) {
          setError(err instanceof Error ? err.message : 'Failed to load post.');
        }
      } finally {
        if (active) setLoading(false);
      }
    };
    void load();
    return () => {
      active = false;
    };
  }, [id, user?.handle, user?.uid]);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Link
          to="/"
          className="inline-flex items-center gap-2 text-xs font-bold text-gray-500 dark:text-zinc-400 hover:text-gray-900 dark:hover:text-white"
        >
          <ArrowLeft className="w-4 h-4" />
          {session ? 'Back to Home Feed' : 'Explore AvSocial'}
        </Link>

        {post && (
          <button
            type="button"
            onClick={() =>
              setSharePayload(
                createPostSharePayload({
                  remoteId: post.remoteId,
                  caption: post.caption,
                  authorName: post.username || post.userHandle,
                  isVideo: isVideoRoute || isVideoMedia(post),
                })
              )
            }
            className="px-3.5 py-1.5 rounded-xl bg-white dark:bg-[#17181E] border border-gray-200 dark:border-[#2D303A] text-xs font-bold text-gray-800 dark:text-white hover:border-purple-400 inline-flex items-center gap-1.5 shadow-sm"
          >
            <Share2 className="w-3.5 h-3.5 text-purple-600 dark:text-purple-400" />
            Share {isVideoRoute || isVideoMedia(post) ? 'Video' : 'Post'}
          </button>
        )}
      </div>

      {!session && (
        <div className="bg-gradient-to-r from-[#7000FF]/10 via-[#833AB4]/10 to-[#E1306C]/10 border border-purple-200 dark:border-purple-500/30 rounded-2xl p-4 flex flex-wrap items-center justify-between gap-3">
          <div className="text-xs text-gray-800 dark:text-zinc-200">
            <span className="font-bold">Viewing shared content on AvSocial.</span>{' '}
            Sign in to like, comment, repost, or follow @{post?.userHandle || 'creators'}.
          </div>
          <Link
            to={`/auth?redirect=${encodeURIComponent(location.pathname)}`}
            className="px-3.5 py-2 rounded-xl bg-[#7000FF] text-white text-xs font-bold inline-flex items-center gap-1.5"
          >
            <LogIn className="w-3.5 h-3.5" /> Sign In
          </Link>
        </div>
      )}

      {loading ? (
        <div className="bg-white dark:bg-[#17181E] border border-gray-200 dark:border-[#2D303A] rounded-2xl p-8 text-center text-xs text-gray-500 dark:text-zinc-400">
          Loading {isVideoRoute ? 'video' : 'post'}...
        </div>
      ) : error ? (
        <div className="p-4 rounded-xl bg-red-50 dark:bg-red-500/10 border border-red-200 dark:border-red-500/30 text-xs text-red-700 dark:text-red-300">
          {error}
        </div>
      ) : !post ? (
        <div className="bg-white dark:bg-[#17181E] border border-gray-200 dark:border-[#2D303A] rounded-2xl p-8 text-center space-y-2 shadow-sm">
          <p className="text-sm font-bold text-gray-900 dark:text-white">
            {isVideoRoute ? 'Video not found' : 'Post not found'}
          </p>
          <p className="text-xs text-gray-500 dark:text-zinc-400">
            It may have been deleted or set to private by the author.
          </p>
        </div>
      ) : (
        <PostCard
          post={post}
          badgeInfo={badgesByHandle[post.userHandle.toLowerCase()]}
          onPostUpdated={setPost}
          onPostDeleted={() => navigate('/')}
        />
      )}

      <ShareSheetModal
        payload={sharePayload}
        onClose={() => setSharePayload(null)}
      />
    </div>
  );
};
