import React, { useEffect, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { Users } from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { fetchSinglePageOrGroup, requestJoinPrivateGroup, toggleMembership } from '../lib/communitiesService';
import type { PageGroupSummary } from '../types/avsocial';

export const JoinInvitePage: React.FC = () => {
  const [searchParams] = useSearchParams();
  const { user } = useAuth();
  const navigate = useNavigate();

  const groupId = searchParams.get('group') || searchParams.get('id') || '';
  const refCode = searchParams.get('code') || searchParams.get('ref') || '';

  const [group, setGroup] = useState<PageGroupSummary | null>(null);
  const [loading, setLoading] = useState(true);
  const [status, setStatus] = useState<string | null>(null);

  useEffect(() => {
    if (!groupId) {
      setLoading(false);
      return;
    }
    void fetchSinglePageOrGroup(groupId)
      .then(setGroup)
      .finally(() => setLoading(false));
  }, [groupId]);

  const handleJoin = async () => {
    if (!group) return;
    if (!user?.handle || !user?.uid) {
      navigate(`/auth?redirect=${encodeURIComponent(`/join?${searchParams.toString()}`)}`);
      return;
    }
    if (String(group.privacy).toUpperCase() === 'PRIVATE') {
      const msg = await requestJoinPrivateGroup({
        groupId: group.id,
        userHandle: user.handle,
        userUid: user.uid,
      });
      setStatus(msg);
      return;
    }
    await toggleMembership({
      id: group.id,
      type: 'GROUP',
      currentCount: Number(group.members ?? group.members_count ?? 0),
      joining: true,
      userHandle: user.handle,
    });
    navigate(`/groups?id=${encodeURIComponent(group.id)}`);
  };

  return (
    <div className="bg-white dark:bg-[#17181E] border border-gray-200 dark:border-[#2D303A] rounded-2xl p-8 text-center space-y-4 shadow-sm">
      <div className="w-12 h-12 mx-auto rounded-2xl bg-emerald-100 dark:bg-emerald-500/15 flex items-center justify-center">
        <Users className="w-6 h-6 text-emerald-600 dark:text-emerald-400" />
      </div>
      {loading ? (
        <p className="text-xs text-gray-500 dark:text-zinc-400">Checking invite...</p>
      ) : group ? (
        <>
          <h1 className="text-xl font-black text-gray-900 dark:text-white">{group.name}</h1>
          <p className="text-xs text-gray-500 dark:text-zinc-400">
            {group.description || 'You were invited to join this AvSocial group.'}
          </p>
          {status ? (
            <p className="text-xs font-bold text-emerald-600 dark:text-emerald-400">{status}</p>
          ) : (
            <button
              type="button"
              onClick={() => void handleJoin()}
              className="px-5 py-2.5 rounded-xl bg-gradient-to-r from-[#7000FF] to-[#E1306C] text-xs font-bold text-white"
            >
              Join Group
            </button>
          )}
        </>
      ) : refCode ? (
        <>
          <h1 className="text-xl font-black text-gray-900 dark:text-white">Referral Code</h1>
          <p className="text-xs text-gray-500 dark:text-zinc-400">
            Invite code <span className="font-mono font-bold">{refCode}</span> detected.
          </p>
          <Link
            to="/rewards"
            className="inline-block px-5 py-2.5 rounded-xl bg-gradient-to-r from-[#7000FF] to-[#E1306C] text-xs font-bold text-white"
          >
            Go to Rewards
          </Link>
        </>
      ) : (
        <p className="text-xs text-gray-500 dark:text-zinc-400">Invalid or expired invite link.</p>
      )}
    </div>
  );
};
