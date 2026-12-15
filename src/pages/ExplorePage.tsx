import React, { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { Flag, Search, Users } from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { searchExplore, type AuthorBadgeInfo } from '../lib/feedService';
import type { AppUser, PageGroupSummary, PostItem } from '../types/avsocial';
import { PostCard } from '../components/PostCard';
import { UserAvatar, VerifiedBadge } from '../components/PrivateMedia';

type ExploreTab = 'ALL' | 'PEOPLE' | 'POSTS' | 'COMMUNITIES';

export const ExplorePage: React.FC = () => {
  const { user } = useAuth();
  const [searchParams, setSearchParams] = useSearchParams();
  const initialQ = searchParams.get('q') || '';

  const [query, setQuery] = useState(initialQ);
  const [activeTab, setActiveTab] = useState<ExploreTab>('ALL');
  const [loading, setLoading] = useState(true);

  const [people, setPeople] = useState<AppUser[]>([]);
  const [posts, setPosts] = useState<PostItem[]>([]);
  const [pagesAndGroups, setPagesAndGroups] = useState<PageGroupSummary[]>([]);
  const [badgesByHandle, setBadgesByHandle] = useState<Record<string, AuthorBadgeInfo>>({});

  useEffect(() => {
    setQuery(searchParams.get('q') || '');
  }, [searchParams]);

  useEffect(() => {
    let active = true;
    const run = async () => {
      setLoading(true);
      try {
        const res = await searchExplore({
          query: searchParams.get('q') || '',
          currentUid: user?.uid,
          currentHandle: user?.handle,
        });
        if (!active) return;
        setPeople(res.users);
        setPosts(res.posts);
        setPagesAndGroups(res.pagesAndGroups);
        setBadgesByHandle(res.badgesByHandle);
      } finally {
        if (active) setLoading(false);
      }
    };
    void run();
    return () => {
      active = false;
    };
  }, [searchParams, user?.handle, user?.uid]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const clean = query.trim();
    setSearchParams(clean ? { q: clean } : {});
  };

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-2xl font-black text-gray-900 dark:text-white">Explore</h1>
        <p className="text-xs text-gray-500 dark:text-zinc-400 mt-0.5">
          Search people, trending posts, pages &amp; communities across AvSocial.
        </p>
      </div>

      <form onSubmit={handleSubmit} className="flex gap-2">
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-gray-400 dark:text-zinc-500 absolute left-3.5 top-3" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search by name, @handle, caption, page or group..."
            className="w-full pl-10 pr-4 py-2.5 bg-white dark:bg-[#17181E] border border-gray-200 dark:border-[#2D303A] rounded-xl text-sm text-gray-900 dark:text-white placeholder-gray-500 dark:placeholder-zinc-500 focus:outline-none focus:border-[#7000FF]"
          />
        </div>
        <button
          type="submit"
          className="px-4 py-2.5 rounded-xl bg-gradient-to-r from-[#7000FF] to-[#E1306C] text-xs font-bold text-white"
        >
          Search
        </button>
      </form>

      {/* Filter Tabs */}
      <div className="flex flex-wrap gap-2">
        {(
          [
            { id: 'ALL', label: 'All' },
            { id: 'PEOPLE', label: `People (${people.length})` },
            { id: 'POSTS', label: `Posts (${posts.length})` },
            { id: 'COMMUNITIES', label: `Pages & Groups (${pagesAndGroups.length})` },
          ] as Array<{ id: ExploreTab; label: string }>
        ).map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setActiveTab(t.id)}
            className={`px-3.5 py-1.5 rounded-xl text-xs font-bold border transition-colors ${
              activeTab === t.id
                ? 'bg-gray-900 text-white border-gray-900 dark:bg-[#23252E] dark:border-purple-500/40'
                : 'bg-white dark:bg-[#17181E] text-gray-600 dark:text-zinc-400 border-gray-200 dark:border-[#2D303A] hover:text-gray-900 dark:hover:text-white'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {loading ? (
        <p className="text-xs text-gray-500 dark:text-zinc-400 py-4">Searching AvSocial...</p>
      ) : (
        <div className="space-y-6">
          {/* People */}
          {(activeTab === 'ALL' || activeTab === 'PEOPLE') && people.length > 0 && (
            <section className="space-y-3">
              <h2 className="text-xs font-bold uppercase tracking-wider text-gray-500 dark:text-zinc-400">
                People
              </h2>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {people.map((person) => (
                  <Link
                    key={person.uid}
                    to={`/@${person.handle}`}
                    className="bg-white dark:bg-[#17181E] border border-gray-200 dark:border-[#2D303A] hover:border-purple-400 dark:hover:border-purple-500/40 rounded-2xl p-3.5 flex items-center gap-3 transition-colors shadow-sm"
                  >
                    <UserAvatar name={person.name} avatarPath={person.avatar_type} size="md" />
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1.5">
                        <span className="text-sm font-bold text-gray-900 dark:text-white truncate">
                          {person.name}
                        </span>
                        <VerifiedBadge
                          verified={Boolean(person.verification_badge || person.is_verified)}
                          badgeType={person.badge_type}
                        />
                      </div>
                      <p className="text-xs text-gray-500 dark:text-zinc-400 truncate">
                        @{person.handle}
                      </p>
                    </div>
                  </Link>
                ))}
              </div>
            </section>
          )}

          {/* Pages & Groups */}
          {(activeTab === 'ALL' || activeTab === 'COMMUNITIES') && pagesAndGroups.length > 0 && (
            <section className="space-y-3">
              <h2 className="text-xs font-bold uppercase tracking-wider text-gray-500 dark:text-zinc-400">
                Pages &amp; Groups
              </h2>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {pagesAndGroups.map((pg) => {
                  const isGroup = String(pg.type).toUpperCase() === 'GROUP';
                  return (
                    <Link
                      key={pg.id}
                      to={isGroup ? '/groups' : '/pages'}
                      className="bg-white dark:bg-[#17181E] border border-gray-200 dark:border-[#2D303A] hover:border-purple-400 dark:hover:border-purple-500/40 rounded-2xl p-3.5 flex items-center gap-3 transition-colors shadow-sm"
                    >
                      <UserAvatar name={pg.name} avatarPath={pg.avatar_url} size="md" />
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-1.5">
                          <span className="text-sm font-bold text-gray-900 dark:text-white truncate">
                            {pg.name}
                          </span>
                          <VerifiedBadge
                            verified={Boolean(pg.is_verified)}
                            badgeType={pg.badge_type}
                          />
                        </div>
                        <p className="text-xs text-gray-500 dark:text-zinc-400 truncate inline-flex items-center gap-1">
                          {isGroup ? (
                            <Users className="w-3 h-3 text-emerald-500 dark:text-emerald-400" />
                          ) : (
                            <Flag className="w-3 h-3 text-indigo-500 dark:text-indigo-400" />
                          )}
                          <span>
                            {isGroup ? 'Group' : 'Page'} · {pg.category || 'Community'}
                          </span>
                        </p>
                      </div>
                    </Link>
                  );
                })}
              </div>
            </section>
          )}

          {/* Posts */}
          {(activeTab === 'ALL' || activeTab === 'POSTS') && (
            <section className="space-y-3">
              <h2 className="text-xs font-bold uppercase tracking-wider text-gray-500 dark:text-zinc-400">
                Trending Posts
              </h2>
              {posts.length === 0 ? (
                <div className="bg-white dark:bg-[#17181E] border border-gray-200 dark:border-[#2D303A] rounded-2xl p-6 text-center text-xs text-gray-500 dark:text-zinc-400">
                  No matching posts found.
                </div>
              ) : (
                <div className="space-y-4">
                  {posts.map((post) => (
                    <PostCard
                      key={post.remoteId || post.id}
                      post={post}
                      badgeInfo={badgesByHandle[post.userHandle.toLowerCase()]}
                      onPostUpdated={(updated) =>
                        setPosts((prev) =>
                          prev.map((p) => (p.remoteId === updated.remoteId ? updated : p))
                        )
                      }
                      onPostDeleted={(postId) =>
                        setPosts((prev) => prev.filter((p) => p.remoteId !== postId))
                      }
                    />
                  ))}
                </div>
              )}
            </section>
          )}
        </div>
      )}
    </div>
  );
};
