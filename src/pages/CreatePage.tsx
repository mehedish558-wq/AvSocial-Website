import React, { useEffect, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import {
  Film,
  Globe,
  Image as ImageIcon,
  Music,
  Play,
  Sparkles,
  UploadCloud,
  Users,
  Wand2,
  X,
} from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { createPost, createStory } from '../lib/feedService';
import { createReel, fetchAudioLibrary, type AudioTrackItem } from '../lib/reelsService';

const BG_PRESETS = [
  { id: '', label: 'None', className: 'bg-gray-100 dark:bg-[#0F1014] border-gray-200 dark:border-[#2D303A] text-gray-800 dark:text-white' },
  { id: 'purple', label: 'AvSocial', className: 'bg-gradient-to-br from-[#7000FF] to-[#E1306C] text-white' },
  { id: 'ocean', label: 'Ocean', className: 'bg-gradient-to-br from-blue-600 to-cyan-500 text-white' },
  { id: 'sunset', label: 'Sunset', className: 'bg-gradient-to-br from-rose-500 to-amber-500 text-white' },
  { id: 'emerald', label: 'Emerald', className: 'bg-gradient-to-br from-emerald-600 to-teal-500 text-white' },
];

const REEL_EFFECTS = [
  { id: '', label: 'Original', filter: 'none' },
  { id: 'Cinematic', label: 'Cinematic', filter: 'contrast(1.12) saturate(0.9)' },
  { id: 'Warm Sunset', label: 'Warm Sunset', filter: 'sepia(0.28) saturate(1.28)' },
  { id: 'Vivid Glow', label: 'Vivid Glow', filter: 'saturate(1.4) brightness(1.06)' },
  { id: 'Noir', label: 'Noir B&W', filter: 'grayscale(1) contrast(1.2)' },
  { id: 'Retro', label: 'Retro Fade', filter: 'sepia(0.45) contrast(0.95)' },
];

type CreateTab = 'POST' | 'STORY' | 'REEL';

export const CreatePage: React.FC = () => {
  const { user, session, activePage, config } = useAuth();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();

  const rawTab = searchParams.get('tab');
  const initialTab: CreateTab =
    rawTab === 'story' ? 'STORY' : rawTab === 'reel' ? 'REEL' : 'POST';

  const [tab, setTab] = useState<CreateTab>(initialTab);
  const [caption, setCaption] = useState('');
  const [musicTitle, setMusicTitle] = useState('Original Audio');
  const [audioUrl, setAudioUrl] = useState('');
  const [effectName, setEffectName] = useState('');
  const [audioTracks, setAudioTracks] = useState<AudioTrackItem[]>([]);
  const [audioPickerOpen, setAudioPickerOpen] = useState(false);
  const [audioQuery, setAudioQuery] = useState('');
  const [audience, setAudience] = useState<'PUBLIC' | 'FRIENDS'>('PUBLIC');
  const [bgStyle, setBgStyle] = useState('');
  const [file, setFile] = useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [uploadProgress, setUploadProgress] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (tab === 'REEL' && audioTracks.length === 0) {
      void fetchAudioLibrary().then(setAudioTracks).catch(() => undefined);
    }
  }, [tab, audioTracks.length]);

  const actingName = activePage ? activePage.name : user?.name || 'AvSocial User';
  const actingHandle = activePage ? activePage.handle || activePage.id : user?.handle || 'user';
  const actingAvatarPath = activePage ? activePage.avatar_url : user?.avatar_type;

  const handleFileChange = (selected: File | null) => {
    if (previewUrl) URL.revokeObjectURL(previewUrl);
    setFile(selected);
    setPreviewUrl(selected ? URL.createObjectURL(selected) : null);
    if (selected) setBgStyle('');
  };

  const handlePublish = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!session?.access_token || !user?.uid) return;
    setError(null);

    if (tab === 'POST' && config.app.kill_post_uploads) {
      setError('Post uploads are temporarily paused by administrator.');
      return;
    }
    if (tab === 'STORY' && !config.app.enable_stories) {
      setError('Stories are temporarily disabled by administrator.');
      return;
    }
    if (tab === 'REEL') {
      if (!config.app.enable_reels || config.app.kill_reels_upload) {
        setError('Reels upload is temporarily paused by administrator.');
        return;
      }
      if (!file || !file.type.startsWith('video/')) {
        setError('Please select a video file to publish a Reel.');
        return;
      }
    }

    setSubmitting(true);
    setUploadProgress(file ? 0 : null);
    try {
      if (tab === 'POST') {
        await createPost({
          username: actingName,
          userHandle: actingHandle,
          userAvatarType: 'default',
          userAvatarPath: actingAvatarPath,
          caption,
          audience,
          bgStyle,
          file,
          accessToken: session.access_token,
          onProgress: (pct) => setUploadProgress(pct),
        });
        navigate('/');
      } else if (tab === 'STORY') {
        await createStory({
          uid: user.uid,
          username: actingHandle,
          userAvatarType: 'default',
          userAvatarPath: actingAvatarPath,
          caption,
          file,
          accessToken: session.access_token,
          onProgress: (pct) => setUploadProgress(pct),
        });
        navigate('/');
      } else if (file) {
        await createReel({
          author: actingName,
          handle: actingHandle,
          avatarType: 'default',
          userAvatarPath: actingAvatarPath,
          caption,
          music: musicTitle,
          audioUrl: audioUrl || undefined,
          effectName: effectName || null,
          audience,
          file,
          accessToken: session.access_token,
          onProgress: (pct) => setUploadProgress(pct),
        });
        navigate('/reels');
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Publishing failed.');
    } finally {
      setSubmitting(false);
      setUploadProgress(null);
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-black text-gray-900 dark:text-white">Create</h1>
          <p className="text-xs text-gray-500 dark:text-zinc-400 mt-0.5">
            Posting as{' '}
            <span className="text-purple-600 dark:text-purple-300 font-semibold">
              @{actingHandle}
            </span>
          </p>
        </div>
        <button
          type="button"
          onClick={() => navigate('/reels')}
          className="px-3 py-1.5 rounded-xl bg-white dark:bg-[#17181E] border border-gray-200 dark:border-[#2D303A] text-xs font-bold text-gray-700 dark:text-zinc-300 hover:text-gray-900 dark:hover:text-white inline-flex items-center gap-1.5 shadow-sm"
        >
          <Film className="w-3.5 h-3.5 text-pink-500" /> Watch Reels
        </button>
      </div>

      {/* Mode Switcher */}
      <div className="grid grid-cols-3 gap-2 p-1 bg-white dark:bg-[#17181E] border border-gray-200 dark:border-[#2D303A] rounded-2xl shadow-sm">
        <button
          type="button"
          onClick={() => {
            setTab('POST');
            setError(null);
          }}
          className={`py-2.5 rounded-xl text-xs font-bold transition-colors ${
            tab === 'POST'
              ? 'bg-gradient-to-r from-[#7000FF] to-[#E1306C] text-white'
              : 'text-gray-500 dark:text-zinc-400 hover:text-gray-900 dark:hover:text-white'
          }`}
        >
          Feed Post
        </button>
        <button
          type="button"
          onClick={() => {
            setTab('STORY');
            setError(null);
          }}
          className={`py-2.5 rounded-xl text-xs font-bold transition-colors ${
            tab === 'STORY'
              ? 'bg-gradient-to-r from-[#F43F5E] to-[#F59E0B] text-white'
              : 'text-gray-500 dark:text-zinc-400 hover:text-gray-900 dark:hover:text-white'
          }`}
        >
          24h Story
        </button>
        <button
          type="button"
          onClick={() => {
            setTab('REEL');
            setError(null);
          }}
          className={`py-2.5 rounded-xl text-xs font-bold transition-colors ${
            tab === 'REEL'
              ? 'bg-gradient-to-r from-[#E1306C] to-[#7000FF] text-white'
              : 'text-gray-500 dark:text-zinc-400 hover:text-gray-900 dark:hover:text-white'
          }`}
        >
          Reel Video
        </button>
      </div>

      {error && (
        <div className="p-3.5 rounded-xl bg-red-50 dark:bg-red-500/10 border border-red-200 dark:border-red-500/30 text-xs text-red-700 dark:text-red-300">
          {error}
        </div>
      )}

      <form
        onSubmit={handlePublish}
        className="bg-white dark:bg-[#17181E] border border-gray-200 dark:border-[#2D303A] rounded-2xl p-5 space-y-4 shadow-sm"
      >
        <textarea
          rows={4}
          value={caption}
          onChange={(e) => setCaption(e.target.value)}
          placeholder={
            tab === 'POST'
              ? `What's on your mind, ${actingName}?`
              : tab === 'STORY'
                ? 'Add a story caption or text...'
                : 'Write a catchy caption & hashtags for your Reel...'
          }
          className="w-full p-3.5 bg-gray-50 dark:bg-[#0F1014] border border-gray-200 dark:border-[#2D303A] rounded-xl text-sm text-gray-900 dark:text-white placeholder-gray-400 dark:placeholder-zinc-500 focus:outline-none focus:border-[#7000FF]"
        />

        {tab === 'REEL' && (
          <div className="space-y-3">
            <div className="flex flex-wrap gap-2 items-center">
              <div className="relative flex-1 min-w-[200px]">
                <Music className="w-4 h-4 text-gray-400 dark:text-zinc-500 absolute left-3.5 top-3" />
                <input
                  type="text"
                  value={musicTitle}
                  onChange={(e) => {
                    setMusicTitle(e.target.value);
                    setAudioUrl('');
                  }}
                  placeholder="Audio track name (e.g. Original Audio)"
                  className="w-full pl-10 pr-4 py-2.5 bg-gray-50 dark:bg-[#0F1014] border border-gray-200 dark:border-[#2D303A] rounded-xl text-xs text-gray-900 dark:text-white placeholder-gray-400 dark:placeholder-zinc-500 focus:outline-none focus:border-[#7000FF]"
                />
              </div>
              <button
                type="button"
                onClick={() => setAudioPickerOpen((v) => !v)}
                className="px-3.5 py-2.5 rounded-xl bg-purple-50 dark:bg-purple-500/15 border border-purple-200 dark:border-purple-500/30 text-xs font-bold text-purple-700 dark:text-purple-300 inline-flex items-center gap-1.5"
              >
                <Music className="w-3.5 h-3.5" /> Audio Library ({audioTracks.length})
              </button>
            </div>

            {audioPickerOpen && (
              <div className="p-3 rounded-xl bg-gray-50 dark:bg-[#0F1014] border border-gray-200 dark:border-[#2D303A] space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <input
                    type="text"
                    value={audioQuery}
                    onChange={(e) => setAudioQuery(e.target.value)}
                    placeholder="Search soundtrack by title or artist..."
                    className="flex-1 px-3 py-1.5 rounded-lg bg-white dark:bg-[#17181E] border border-gray-200 dark:border-[#2D303A] text-xs text-gray-900 dark:text-white"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      setMusicTitle('Original Audio');
                      setAudioUrl('');
                      setAudioPickerOpen(false);
                    }}
                    className="px-2.5 py-1.5 rounded-lg bg-gray-200 dark:bg-[#23252E] text-[11px] font-bold text-gray-700 dark:text-zinc-300"
                  >
                    Reset
                  </button>
                </div>
                <div className="max-h-44 overflow-y-auto space-y-1.5">
                  {audioTracks
                    .filter((t) =>
                      `${t.title} ${t.artist}`.toLowerCase().includes(audioQuery.toLowerCase())
                    )
                    .map((track) => (
                      <div
                        key={track.id}
                        className="flex items-center justify-between gap-2 p-2 rounded-lg bg-white dark:bg-[#17181E] border border-gray-200 dark:border-[#2D303A]"
                      >
                        <div className="min-w-0">
                          <p className="text-xs font-bold text-gray-900 dark:text-white truncate">
                            {track.title}
                          </p>
                          <p className="text-[10px] text-gray-500 dark:text-zinc-400 truncate">
                            {track.artist}
                            {track.durationSeconds ? ` · ${track.durationSeconds}s` : ''}
                          </p>
                        </div>
                        <div className="flex items-center gap-1.5 shrink-0">
                          {track.audioUrl && (
                            <audio src={track.audioUrl} controls className="h-7 w-36" />
                          )}
                          <button
                            type="button"
                            onClick={() => {
                              setMusicTitle(`${track.title} — ${track.artist}`);
                              setAudioUrl(track.audioUrl);
                              setAudioPickerOpen(false);
                            }}
                            className="px-2.5 py-1 rounded-lg bg-[#7000FF] text-white text-[11px] font-bold inline-flex items-center gap-1"
                          >
                            <Play className="w-3 h-3" /> Use
                          </button>
                        </div>
                      </div>
                    ))}
                  {audioTracks.length === 0 && (
                    <p className="text-[11px] text-gray-400 text-center py-3">
                      No library tracks published yet — type a custom track name above.
                    </p>
                  )}
                </div>
              </div>
            )}

            {/* Reel Effects / Filter Studio */}
            <div className="flex items-center gap-2 flex-wrap">
              <span className="text-xs text-gray-500 dark:text-zinc-400 flex items-center gap-1 mr-1">
                <Wand2 className="w-3.5 h-3.5 text-pink-500" /> Effects:
              </span>
              {REEL_EFFECTS.map((fx) => (
                <button
                  key={fx.id || 'none'}
                  type="button"
                  onClick={() => setEffectName(fx.id)}
                  className={`px-2.5 py-1 rounded-lg text-[11px] font-bold border ${
                    effectName === fx.id
                      ? 'bg-[#7000FF] text-white border-[#7000FF]'
                      : 'bg-gray-100 dark:bg-[#0F1014] border-gray-200 dark:border-[#2D303A] text-gray-700 dark:text-zinc-300'
                  }`}
                >
                  {fx.label}
                </button>
              ))}
            </div>
          </div>
        )}

        {/* Text Background Presets for Posts */}
        {tab === 'POST' && !file && (
          <div className="flex items-center gap-2 flex-wrap">
            <span className="text-xs text-gray-500 dark:text-zinc-400 flex items-center gap-1 mr-1">
              <Sparkles className="w-3.5 h-3.5 text-purple-500" /> Background:
            </span>
            {BG_PRESETS.map((preset) => (
              <button
                key={preset.id}
                type="button"
                onClick={() => setBgStyle(preset.id)}
                className={`px-3 py-1.5 rounded-lg text-[11px] font-bold border ${preset.className} ${
                  bgStyle === preset.id
                    ? 'ring-2 ring-[#7000FF] dark:ring-white'
                    : 'opacity-80 hover:opacity-100'
                }`}
              >
                {preset.label}
              </button>
            ))}
          </div>
        )}

        {/* File Preview */}
        {previewUrl && file && (
          <div className="relative rounded-2xl overflow-hidden bg-black border border-gray-200 dark:border-[#2D303A]">
            <button
              type="button"
              onClick={() => handleFileChange(null)}
              className="absolute top-2 right-2 z-10 p-1.5 rounded-full bg-black/70 text-white hover:bg-black"
            >
              <X className="w-4 h-4" />
            </button>
            {file.type.startsWith('video/') ? (
              <video
                src={previewUrl}
                controls
                style={{
                  filter:
                    tab === 'REEL'
                      ? REEL_EFFECTS.find((f) => f.id === effectName)?.filter || 'none'
                      : 'none',
                }}
                className="w-full max-h-80 object-contain"
              />
            ) : (
              <img src={previewUrl} alt="Preview" className="w-full max-h-80 object-contain" />
            )}
          </div>
        )}

        <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-gray-200 dark:border-[#2D303A]">
          <div className="flex items-center gap-2">
            <label className="cursor-pointer px-3.5 py-2 rounded-xl bg-gray-100 dark:bg-[#0F1014] border border-gray-200 dark:border-[#2D303A] hover:border-purple-500/50 text-xs font-bold text-gray-800 dark:text-zinc-200 inline-flex items-center gap-2">
              <ImageIcon className="w-4 h-4 text-emerald-500 dark:text-emerald-400" />
              <span>{tab === 'REEL' ? 'Select Video' : 'Photo / Video'}</span>
              <input
                type="file"
                accept={tab === 'REEL' ? 'video/*' : 'image/*,video/*'}
                className="hidden"
                onChange={(e) => handleFileChange(e.target.files?.[0] ?? null)}
              />
            </label>

            {tab !== 'STORY' && (
              <button
                type="button"
                onClick={() => setAudience((a) => (a === 'PUBLIC' ? 'FRIENDS' : 'PUBLIC'))}
                className="px-3.5 py-2 rounded-xl bg-gray-100 dark:bg-[#0F1014] border border-gray-200 dark:border-[#2D303A] text-xs font-bold text-gray-700 dark:text-zinc-300 inline-flex items-center gap-1.5"
              >
                {audience === 'PUBLIC' ? (
                  <>
                    <Globe className="w-3.5 h-3.5 text-sky-500 dark:text-sky-400" /> Public
                  </>
                ) : (
                  <>
                    <Users className="w-3.5 h-3.5 text-purple-500 dark:text-purple-400" /> Friends
                  </>
                )}
              </button>
            )}
          </div>

          <button
            type="submit"
            disabled={submitting}
            className="px-5 py-2.5 rounded-xl font-bold text-xs text-white bg-gradient-to-r from-[#7000FF] to-[#E1306C] hover:opacity-95 disabled:opacity-50 inline-flex items-center gap-2"
          >
            <UploadCloud className="w-4 h-4" />
            <span>
              {submitting
                ? uploadProgress !== null
                  ? `Uploading ${uploadProgress}%...`
                  : 'Publishing...'
                : tab === 'POST'
                  ? 'Publish Post'
                  : tab === 'STORY'
                    ? 'Share Story'
                    : 'Publish Reel'}
            </span>
          </button>
        </div>

        {submitting && uploadProgress !== null && (
          <div className="space-y-1.5 pt-1">
            <div className="flex items-center justify-between text-[11px] font-bold text-purple-600 dark:text-purple-400">
              <span>Uploading media...</span>
              <span>{uploadProgress}%</span>
            </div>
            <div className="w-full h-2 rounded-full bg-gray-100 dark:bg-zinc-800 overflow-hidden">
              <div
                className="h-full bg-gradient-to-r from-[#7000FF] to-[#E1306C] transition-all duration-200"
                style={{ width: `${uploadProgress}%` }}
              />
            </div>
          </div>
        )}
      </form>
    </div>
  );
};
