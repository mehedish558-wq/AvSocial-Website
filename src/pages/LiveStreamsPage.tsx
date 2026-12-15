import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useLocation, useParams } from 'react-router-dom';
import AgoraRTC, {
  IAgoraRTCClient,
  IAgoraRTCRemoteUser,
  ICameraVideoTrack,
  IMicrophoneAudioTrack,
} from 'agora-rtc-sdk-ng';
import {
  Eye,
  LogIn,
  Mic,
  MicOff,
  Radio,
  RefreshCw,
  Send,
  Share2,
  Video,
  VideoOff,
  X,
} from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { supabase } from '../lib/supabase';
import {
  endLiveStream,
  fetchActiveLiveStreams,
  fetchAgoraToken,
  fetchLiveComments,
  sendLiveComment,
  startLiveStream,
  updateLiveViewers,
} from '../lib/agoraService';
import { buildShareUrl, type SharePayload } from '../lib/shareService';
import { UserAvatar } from '../components/PrivateMedia';
import { ShareSheetModal } from '../components/ShareSheetModal';
import { LiveCommentItem, LiveStreamItem } from '../types/avsocial';

export const LiveStreamsPage: React.FC = () => {
  const { id: sharedStreamId } = useParams<{ id: string }>();
  const location = useLocation();
  const { session, user, config } = useAuth();
  const [streams, setStreams] = useState<LiveStreamItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [goLiveModalOpen, setGoLiveModalOpen] = useState(false);
  const [streamTitle, setStreamTitle] = useState('');
  const [startingLive, setStartingLive] = useState(false);
  const [sharePayload, setSharePayload] = useState<SharePayload | null>(null);

  const [activeStream, setActiveStream] = useState<LiveStreamItem | null>(null);
  const [isHost, setIsHost] = useState(false);
  const [connectingStage, setConnectingStage] = useState(false);
  const [micMuted, setMicMuted] = useState(false);
  const [cameraMuted, setCameraMuted] = useState(false);
  const [remoteVideoPresent, setRemoteVideoPresent] = useState(false);

  const [comments, setComments] = useState<LiveCommentItem[]>([]);
  const [commentInput, setCommentInput] = useState('');
  const [sendingComment, setSendingComment] = useState(false);

  const clientRef = useRef<IAgoraRTCClient | null>(null);
  const localAudioRef = useRef<IMicrophoneAudioTrack | null>(null);
  const localVideoRef = useRef<ICameraVideoTrack | null>(null);
  const stageContainerRef = useRef<HTMLDivElement | null>(null);
  const activeStreamRef = useRef<LiveStreamItem | null>(null);

  useEffect(() => {
    activeStreamRef.current = activeStream;
  }, [activeStream]);

  const loadStreams = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const list = await fetchActiveLiveStreams();
      setStreams(list);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load live streams.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadStreams();
    const channel = supabase
      .channel('live_streams_lobby')
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'live_streams' },
        () => {
          void loadStreams();
        }
      )
      .subscribe();
    return () => {
      void supabase.removeChannel(channel);
    };
  }, [loadStreams]);

  const leaveAgoraStage = useCallback(async (endRemoteIfHost = false) => {
    const current = activeStreamRef.current;
    try {
      localAudioRef.current?.stop();
      localAudioRef.current?.close();
    } catch {
      // ignore
    }
    localAudioRef.current = null;

    try {
      localVideoRef.current?.stop();
      localVideoRef.current?.close();
    } catch {
      // ignore
    }
    localVideoRef.current = null;

    if (clientRef.current) {
      try {
        await clientRef.current.leave();
      } catch {
        // ignore
      }
      clientRef.current.removeAllListeners();
      clientRef.current = null;
    }

    if (current && endRemoteIfHost) {
      await endLiveStream(current.id).catch(() => undefined);
    } else if (current && !endRemoteIfHost) {
      await updateLiveViewers(current.id, Math.max(0, current.viewersCount - 1)).catch(() => undefined);
    }

    setActiveStream(null);
    setIsHost(false);
    setMicMuted(false);
    setCameraMuted(false);
    setRemoteVideoPresent(false);
    setComments([]);
  }, []);

  useEffect(() => {
    return () => {
      void leaveAgoraStage(false);
    };
  }, [leaveAgoraStage]);

  // Listen to live comments whenever inside a stream
  useEffect(() => {
    if (!activeStream?.id) return;
    const streamId = activeStream.id;
    void fetchLiveComments(streamId).then(setComments);

    const channel = supabase
      .channel(`live_comments:${streamId}`)
      .on(
        'postgres_changes',
        {
          event: 'INSERT',
          schema: 'public',
          table: 'live_stream_comments',
          filter: `stream_id=eq.${streamId}`,
        },
        (payload) => {
          const row = payload.new as Record<string, unknown>;
          const item: LiveCommentItem = {
            id: String(row.id || Date.now()),
            streamId,
            authorHandle: String(row.author_handle || ''),
            authorName: String(row.author_name || row.author_handle || 'User'),
            authorAvatar: row.author_avatar ? String(row.author_avatar) : null,
            message: String(row.message || ''),
            createdAt: String(row.created_at || ''),
          };
          setComments((prev) =>
            prev.some((c) => c.id === item.id) ? prev : [...prev, item]
          );
        }
      )
      .subscribe();

    return () => {
      void supabase.removeChannel(channel);
    };
  }, [activeStream?.id]);

  const handleGoLive = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!session?.access_token || !user?.uid || !user.handle) return;
    if (!config.app.enable_live_streaming) {
      setError('Live streaming is currently paused by AvSocial Admin.');
      return;
    }

    setStartingLive(true);
    setError(null);
    let created: LiveStreamItem | null = null;
    try {
      await leaveAgoraStage(false);
      created = await startLiveStream({
        hostId: user.uid,
        hostHandle: user.handle,
        hostName: user.name || user.handle,
        hostAvatarPath: user.avatar_path || user.avatar_type || null,
        title: streamTitle.trim() || `${user.name || user.handle}'s Live`,
      });

      const tokenData = await fetchAgoraToken({
        accessToken: session.access_token,
        channelName: created.agoraChannel,
        uid: 0,
        role: 'publisher',
      });

      const client = AgoraRTC.createClient({ mode: 'live', codec: 'vp8', role: 'host' });
      clientRef.current = client;

      setActiveStream(created);
      setIsHost(true);
      setGoLiveModalOpen(false);
      setStreamTitle('');

      await client.join(
        tokenData.appId,
        tokenData.channelName,
        tokenData.token,
        tokenData.uid || null
      );

      const audioTrack = await AgoraRTC.createMicrophoneAudioTrack();
      const videoTrack = await AgoraRTC.createCameraVideoTrack();
      localAudioRef.current = audioTrack;
      localVideoRef.current = videoTrack;

      window.setTimeout(() => {
        if (stageContainerRef.current) {
          videoTrack.play(stageContainerRef.current);
        }
      }, 60);

      await client.publish([audioTrack, videoTrack]);
      void loadStreams();
    } catch (err) {
      if (created) {
        await endLiveStream(created.id).catch(() => undefined);
      }
      await leaveAgoraStage(false);
      setError(err instanceof Error ? err.message : 'Could not start live stream.');
    } finally {
      setStartingLive(false);
    }
  };

  const handleJoinAsAudience = async (stream: LiveStreamItem) => {
    if (!session?.access_token) return;
    if (!config.app.enable_live_streaming) {
      setError('Live streaming is currently paused by AvSocial Admin.');
      return;
    }
    setConnectingStage(true);
    setError(null);
    try {
      await leaveAgoraStage(false);
      const tokenData = await fetchAgoraToken({
        accessToken: session.access_token,
        channelName: stream.agoraChannel,
        uid: 0,
        role: 'audience',
      });

      const client = AgoraRTC.createClient({ mode: 'live', codec: 'vp8', role: 'audience' });
      clientRef.current = client;

      client.on('user-published', async (remoteUser: IAgoraRTCRemoteUser, mediaType) => {
        await client.subscribe(remoteUser, mediaType);
        if (mediaType === 'audio') {
          remoteUser.audioTrack?.play();
        }
        if (mediaType === 'video') {
          setRemoteVideoPresent(true);
          window.setTimeout(() => {
            if (stageContainerRef.current) {
              remoteUser.videoTrack?.play(stageContainerRef.current);
            }
          }, 50);
        }
      });

      client.on('user-unpublished', (_remoteUser, mediaType) => {
        if (mediaType === 'video') {
          setRemoteVideoPresent(false);
        }
      });

      setActiveStream({ ...stream, viewersCount: stream.viewersCount + 1 });
      setIsHost(false);

      await client.join(
        tokenData.appId,
        tokenData.channelName,
        tokenData.token,
        tokenData.uid || null
      );
      await updateLiveViewers(stream.id, stream.viewersCount + 1).catch(() => undefined);
    } catch (err) {
      await leaveAgoraStage(false);
      setError(err instanceof Error ? err.message : 'Could not join live stream.');
    } finally {
      setConnectingStage(false);
    }
  };

  const handleToggleHostMic = async () => {
    if (!localAudioRef.current) return;
    const nextMuted = !micMuted;
    await localAudioRef.current.setEnabled(!nextMuted);
    setMicMuted(nextMuted);
  };

  const handleToggleHostCam = async () => {
    if (!localVideoRef.current) return;
    const nextMuted = !cameraMuted;
    await localVideoRef.current.setEnabled(!nextMuted);
    setCameraMuted(nextMuted);
  };

  const handleSendComment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeStream || !user?.handle || !commentInput.trim()) return;
    setSendingComment(true);
    try {
      const created = await sendLiveComment({
        streamId: activeStream.id,
        authorHandle: user.handle,
        authorName: user.name || user.handle,
        authorAvatar: user.avatar_path || user.avatar_type || null,
        message: commentInput,
      });
      setComments((prev) =>
        prev.some((c) => c.id === created.id) ? prev : [...prev, created]
      );
      setCommentInput('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to send comment.');
    } finally {
      setSendingComment(false);
    }
  };

  if (!config.app.enable_live_streaming) {
    return (
      <div className="bg-white dark:bg-[#17181E] border border-gray-200 dark:border-[#2D303A] rounded-2xl p-8 text-center space-y-2 shadow-sm">
        <Radio className="w-8 h-8 text-rose-500 mx-auto" />
        <h1 className="text-lg font-bold text-gray-900 dark:text-white">Live Streaming Paused</h1>
        <p className="text-xs text-gray-500 dark:text-zinc-400">
          Live broadcasts are temporarily disabled by AvSocial Admin.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="bg-white dark:bg-[#17181E] border border-gray-200 dark:border-[#2D303A] rounded-2xl p-5 flex flex-wrap items-center justify-between gap-4 shadow-sm">
        <div>
          <h1 className="text-xl font-black text-gray-900 dark:text-white flex items-center gap-2">
            <Radio className="w-5 h-5 text-rose-500" /> Live Streams
          </h1>
          <p className="text-xs text-gray-500 dark:text-zinc-400 mt-1">
            Broadcast live or watch creators in real time powered by Agora Web SDK.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => void loadStreams()}
            className="px-3 py-2 rounded-xl bg-gray-100 dark:bg-[#23252E] text-xs font-bold text-gray-700 dark:text-zinc-200 inline-flex items-center gap-1.5"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            Refresh
          </button>

          {!activeStream && session && (
            <button
              type="button"
              onClick={() => setGoLiveModalOpen(true)}
              className="px-4 py-2 rounded-xl bg-gradient-to-r from-rose-600 to-[#7000FF] text-white text-xs font-bold inline-flex items-center gap-1.5 shadow-sm"
            >
              <Radio className="w-3.5 h-3.5" /> Go Live
            </button>
          )}
          {!session && (
            <Link
              to={`/auth?redirect=${encodeURIComponent(location.pathname)}`}
              className="px-4 py-2 rounded-xl bg-[#7000FF] text-white text-xs font-bold inline-flex items-center gap-1.5"
            >
              <LogIn className="w-3.5 h-3.5" /> Sign In to Watch
            </Link>
          )}
        </div>
      </div>

      {sharedStreamId && !activeStream && (
        <div className="p-3 rounded-2xl bg-purple-50 dark:bg-purple-500/10 border border-purple-200 dark:border-purple-500/30 text-xs text-purple-900 dark:text-purple-200 flex items-center justify-between gap-2">
          <span>
            {streams.some((s) => s.id === sharedStreamId)
              ? 'Shared live stream is active below — click Watch Live to join!'
              : 'Looking for shared stream. Active broadcasts appear below.'}
          </span>
        </div>
      )}

      {error && (
        <div className="p-3 rounded-2xl bg-red-50 dark:bg-red-500/10 border border-red-200 dark:border-red-500/30 text-xs text-red-700 dark:text-red-300 flex items-center justify-between gap-2">
          <span>{error}</span>
          <button type="button" onClick={() => setError(null)}>
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Active Live Stage */}
      {activeStream && (
        <div className="bg-white dark:bg-[#17181E] border border-gray-200 dark:border-[#2D303A] rounded-2xl overflow-hidden shadow-sm grid grid-cols-1 lg:grid-cols-12">
          {/* Video Stage */}
          <div className="lg:col-span-8 bg-[#0E0F14] relative min-h-[380px] flex flex-col justify-between">
            <div ref={stageContainerRef} className="absolute inset-0 w-full h-full" />

            {!isHost && !remoteVideoPresent && (
              <div className="relative z-10 m-auto text-center space-y-2 p-6">
                <UserAvatar
                  name={activeStream.hostName}
                  avatarPath={activeStream.hostAvatarPath}
                  size="xl"
                />
                <p className="text-sm font-bold text-white">
                  {connectingStage ? 'Connecting to broadcast...' : 'Waiting for host camera feed...'}
                </p>
              </div>
            )}

            {/* Top bar */}
            <div className="relative z-20 p-4 flex items-center justify-between gap-3 bg-gradient-to-b from-black/75 to-transparent">
              <div className="flex items-center gap-2.5 min-w-0">
                <span className="px-2 py-0.5 rounded-md bg-rose-600 text-white text-[10px] font-black uppercase tracking-wider">
                  LIVE
                </span>
                <span className="text-sm font-bold text-white truncate">
                  {activeStream.title}
                </span>
              </div>

              <span className="px-2.5 py-1 rounded-full bg-black/60 text-white text-xs font-bold inline-flex items-center gap-1">
                <Eye className="w-3.5 h-3.5 text-rose-400" /> {activeStream.viewersCount}
              </span>
            </div>

            {/* Bottom Controls */}
            <div className="relative z-20 p-4 flex items-center justify-between gap-3 bg-gradient-to-t from-black/80 to-transparent">
              <div className="flex items-center gap-2">
                <UserAvatar
                  name={activeStream.hostName}
                  avatarPath={activeStream.hostAvatarPath}
                  size="sm"
                />
                <div className="text-xs text-white">
                  <span className="font-bold">{activeStream.hostName}</span>{' '}
                  <span className="text-zinc-300">@{activeStream.hostHandle}</span>
                </div>
              </div>

              <div className="flex items-center gap-2">
                {isHost && (
                  <>
                    <button
                      type="button"
                      onClick={() => void handleToggleHostMic()}
                      className={`p-2.5 rounded-xl text-white ${
                        micMuted ? 'bg-red-600' : 'bg-white/15 hover:bg-white/25'
                      }`}
                      title={micMuted ? 'Unmute mic' : 'Mute mic'}
                    >
                      {micMuted ? <MicOff className="w-4 h-4" /> : <Mic className="w-4 h-4" />}
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleToggleHostCam()}
                      className={`p-2.5 rounded-xl text-white ${
                        cameraMuted ? 'bg-red-600' : 'bg-white/15 hover:bg-white/25'
                      }`}
                      title={cameraMuted ? 'Turn camera on' : 'Turn camera off'}
                    >
                      {cameraMuted ? (
                        <VideoOff className="w-4 h-4" />
                      ) : (
                        <Video className="w-4 h-4" />
                      )}
                    </button>
                  </>
                )}

                <button
                  type="button"
                  onClick={() => {
                    const url = buildShareUrl(`/live/${activeStream.id}`);
                    setSharePayload({
                      kind: 'LIVE',
                      title: activeStream.title,
                      subtitle: `@${activeStream.hostHandle} is LIVE on AvSocial`,
                      url,
                      shareText: `${activeStream.title} — @${activeStream.hostHandle} is LIVE on AvSocial!\n${url}`,
                    });
                  }}
                  title="Share Stream"
                  className="p-2.5 rounded-xl bg-white/15 hover:bg-white/25 text-white"
                >
                  <Share2 className="w-4 h-4" />
                </button>

                <button
                  type="button"
                  onClick={() => void leaveAgoraStage(isHost)}
                  className="px-4 py-2 rounded-xl bg-red-600 hover:bg-red-700 text-white text-xs font-bold"
                >
                  {isHost ? 'End Stream' : 'Leave'}
                </button>
              </div>
            </div>
          </div>

          {/* Live Chat Panel */}
          <div className="lg:col-span-4 border-t lg:border-t-0 lg:border-l border-gray-200 dark:border-[#2D303A] flex flex-col h-[380px]">
            <div className="px-4 py-3 border-b border-gray-200 dark:border-[#2D303A] text-xs font-black text-gray-900 dark:text-white uppercase tracking-wider">
              Live Chat
            </div>

            <div className="flex-1 overflow-y-auto p-3 space-y-2.5">
              {comments.length === 0 ? (
                <p className="text-xs text-gray-500 dark:text-zinc-400 text-center py-8">
                  No messages yet. Say hello!
                </p>
              ) : (
                comments.map((c) => (
                  <div key={c.id} className="flex items-start gap-2">
                    <UserAvatar
                      name={c.authorName}
                      avatarPath={c.authorAvatar}
                      size="sm"
                    />
                    <div className="min-w-0 text-xs">
                      <span className="font-bold text-gray-900 dark:text-white mr-1.5">
                        @{c.authorHandle}
                      </span>
                      <span className="text-gray-700 dark:text-zinc-300 break-words">
                        {c.message}
                      </span>
                    </div>
                  </div>
                ))
              )}
            </div>

            <form
              onSubmit={(e) => void handleSendComment(e)}
              className="p-3 border-t border-gray-200 dark:border-[#2D303A] flex items-center gap-2"
            >
              <input
                type="text"
                value={commentInput}
                onChange={(e) => setCommentInput(e.target.value)}
                placeholder="Write a live comment..."
                className="flex-1 px-3 py-2 rounded-xl bg-gray-100 dark:bg-[#0F1014] border border-gray-200 dark:border-[#2D303A] text-xs text-gray-900 dark:text-white focus:outline-none"
              />
              <button
                type="submit"
                disabled={sendingComment || !commentInput.trim()}
                className="p-2 rounded-xl bg-[#7000FF] text-white disabled:opacity-50"
              >
                <Send className="w-4 h-4" />
              </button>
            </form>
          </div>
        </div>
      )}

      {/* Active Streams Grid */}
      {loading && streams.length === 0 ? (
        <div className="bg-white dark:bg-[#17181E] border border-gray-200 dark:border-[#2D303A] rounded-2xl p-8 text-center text-xs text-gray-500 dark:text-zinc-400">
          Checking live broadcasts...
        </div>
      ) : streams.length === 0 ? (
        <div className="bg-white dark:bg-[#17181E] border border-gray-200 dark:border-[#2D303A] rounded-2xl p-10 text-center space-y-3 shadow-sm">
          <Radio className="w-9 h-9 text-rose-500 mx-auto" />
          <h2 className="text-base font-bold text-gray-900 dark:text-white">
            No Active Live Streams
          </h2>
          <p className="text-xs text-gray-500 dark:text-zinc-400 max-w-md mx-auto">
            Nobody is live right now. Click Go Live to start a real-time broadcast with your followers.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {streams.map((stream) => (
            <div
              key={stream.id}
              className="bg-white dark:bg-[#17181E] border border-gray-200 dark:border-[#2D303A] rounded-2xl p-4 space-y-3 shadow-sm flex flex-col justify-between"
            >
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <span className="px-2 py-0.5 rounded-full bg-rose-100 dark:bg-rose-500/20 text-rose-700 dark:text-rose-300 text-[10px] font-black uppercase tracking-wider inline-flex items-center gap-1">
                    <span className="w-1.5 h-1.5 rounded-full bg-rose-500 animate-pulse" />
                    LIVE
                  </span>
                  <span className="text-xs font-bold text-gray-500 dark:text-zinc-400 inline-flex items-center gap-1">
                    <Eye className="w-3.5 h-3.5" /> {stream.viewersCount}
                  </span>
                </div>

                <div className="flex items-center gap-3">
                  <UserAvatar
                    name={stream.hostName}
                    avatarPath={stream.hostAvatarPath}
                    size="md"
                  />
                  <div className="min-w-0">
                    <h3 className="text-sm font-bold text-gray-900 dark:text-white truncate">
                      {stream.title}
                    </h3>
                    <p className="text-xs text-gray-500 dark:text-zinc-400 truncate">
                      {stream.hostName} (@{stream.hostHandle})
                    </p>
                  </div>
                </div>
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={activeStream?.id === stream.id || !session}
                  onClick={() => void handleJoinAsAudience(stream)}
                  className="flex-1 py-2.5 rounded-xl bg-[#7000FF] hover:bg-[#5E00D9] text-white text-xs font-bold disabled:opacity-50"
                >
                  {!session
                    ? 'Sign in to Watch'
                    : activeStream?.id === stream.id
                      ? 'Currently Watching'
                      : 'Watch Live'}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const url = buildShareUrl(`/live/${stream.id}`);
                    setSharePayload({
                      kind: 'LIVE',
                      title: stream.title,
                      subtitle: `@${stream.hostHandle} is LIVE on AvSocial`,
                      url,
                      shareText: `${stream.title} — @${stream.hostHandle} is LIVE on AvSocial!\n${url}`,
                    });
                  }}
                  title="Share Live Stream"
                  className="p-2.5 rounded-xl bg-gray-100 dark:bg-[#23252E] text-gray-700 dark:text-zinc-200 hover:text-purple-600"
                >
                  <Share2 className="w-4 h-4" />
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Go Live Modal */}
      {goLiveModalOpen && (
        <div className="fixed inset-0 z-40 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4">
          <form
            onSubmit={(e) => void handleGoLive(e)}
            className="w-full max-w-md bg-white dark:bg-[#17181E] border border-gray-200 dark:border-[#2D303A] rounded-2xl p-6 space-y-4 shadow-2xl"
          >
            <div className="flex items-center justify-between">
              <h2 className="text-base font-black text-gray-900 dark:text-white">
                Start Live Broadcast
              </h2>
              <button type="button" onClick={() => setGoLiveModalOpen(false)}>
                <X className="w-5 h-5 text-gray-500" />
              </button>
            </div>

            <div>
              <label className="block text-xs font-bold text-gray-700 dark:text-zinc-300 mb-1.5">
                Broadcast Title
              </label>
              <input
                type="text"
                value={streamTitle}
                onChange={(e) => setStreamTitle(e.target.value)}
                placeholder="e.g., Late night Q&A or hangout"
                maxLength={100}
                className="w-full px-3.5 py-2.5 rounded-xl bg-gray-50 dark:bg-[#0F1014] border border-gray-200 dark:border-[#2D303A] text-sm text-gray-900 dark:text-white focus:outline-none focus:border-purple-500"
              />
            </div>

            <p className="text-[11px] text-gray-500 dark:text-zinc-400">
              Your browser will request camera and microphone access to publish via Agora Live RTC.
            </p>

            <div className="flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setGoLiveModalOpen(false)}
                className="px-4 py-2 rounded-xl bg-gray-100 dark:bg-[#23252E] text-xs font-bold text-gray-700 dark:text-zinc-300"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={startingLive}
                className="px-5 py-2 rounded-xl bg-gradient-to-r from-rose-600 to-[#7000FF] text-white text-xs font-bold disabled:opacity-60"
              >
                {startingLive ? 'Starting...' : 'Go Live Now'}
              </button>
            </div>
          </form>
        </div>
      )}

      <ShareSheetModal
        payload={sharePayload}
        onClose={() => setSharePayload(null)}
      />
    </div>
  );
};
