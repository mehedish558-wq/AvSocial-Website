import React, { useEffect, useState } from 'react';
import {
  Mic,
  MicOff,
  Phone,
  PhoneOff,
  Video,
  VideoOff,
  X,
} from 'lucide-react';
import { useCall } from '../contexts/CallContext';
import { UserAvatar } from './PrivateMedia';

const formatDuration = (secs: number): string => {
  const m = Math.floor(secs / 60);
  const s = secs % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
};

export const CallOverlay: React.FC = () => {
  const {
    callPhase,
    activeCall,
    incomingSignal,
    micMuted,
    cameraMuted,
    remoteVideoPresent,
    callError,
    localVideoContainerRef,
    remoteVideoContainerRef,
    acceptIncomingCall,
    declineIncomingCall,
    endActiveCall,
    toggleMic,
    toggleCamera,
    clearCallError,
  } = useCall();

  const [elapsedSec, setElapsedSec] = useState(0);

  useEffect(() => {
    if (callPhase !== 'connected') {
      setElapsedSec(0);
      return;
    }
    const id = window.setInterval(() => {
      setElapsedSec((prev) => prev + 1);
    }, 1000);
    return () => window.clearInterval(id);
  }, [callPhase]);

  if (callPhase === 'idle' && !callError) return null;

  return (
    <>
      {callError && callPhase === 'idle' && (
        <div className="fixed bottom-5 right-5 z-50 max-w-sm bg-red-600 text-white px-4 py-3 rounded-2xl shadow-xl flex items-center justify-between gap-3">
          <span className="text-xs font-semibold">{callError}</span>
          <button
            type="button"
            onClick={clearCallError}
            className="p-1 rounded-lg hover:bg-white/15"
            aria-label="Dismiss call error"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {callPhase === 'incoming' && incomingSignal && (
        <div className="fixed bottom-5 right-5 z-50 w-80 bg-white dark:bg-[#17181E] border border-gray-200 dark:border-[#2D303A] rounded-3xl shadow-2xl p-5 space-y-4">
          <div className="flex items-center gap-3">
            <UserAvatar
              name={incomingSignal.callerName}
              avatarPath={incomingSignal.callerAvatar}
              size="lg"
            />
            <div className="min-w-0 flex-1">
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-100 dark:bg-emerald-500/20 text-emerald-700 dark:text-emerald-300 text-[10px] font-bold uppercase tracking-wider">
                {incomingSignal.callType === 'VIDEO' ? 'Incoming Video Call' : 'Incoming Voice Call'}
              </span>
              <h3 className="text-sm font-black text-gray-900 dark:text-white truncate mt-1">
                {incomingSignal.callerName}
              </h3>
              <p className="text-xs text-gray-500 dark:text-zinc-400 truncate">
                @{incomingSignal.callerHandle}
              </p>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2.5">
            <button
              type="button"
              onClick={() => void declineIncomingCall()}
              className="py-2.5 rounded-xl bg-red-500 hover:bg-red-600 text-white text-xs font-bold inline-flex items-center justify-center gap-1.5"
            >
              <PhoneOff className="w-4 h-4" /> Decline
            </button>
            <button
              type="button"
              onClick={() => void acceptIncomingCall()}
              className="py-2.5 rounded-xl bg-emerald-500 hover:bg-emerald-600 text-white text-xs font-bold inline-flex items-center justify-center gap-1.5"
            >
              {incomingSignal.callType === 'VIDEO' ? (
                <Video className="w-4 h-4" />
              ) : (
                <Phone className="w-4 h-4" />
              )}
              Accept
            </button>
          </div>
        </div>
      )}

      {(callPhase === 'outgoing' || callPhase === 'connected') && activeCall && (
        <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="w-full max-w-2xl bg-[#121318] border border-zinc-800 rounded-3xl overflow-hidden shadow-2xl flex flex-col">
            {/* Stage */}
            <div className="relative h-[420px] bg-gradient-to-br from-zinc-900 via-[#151722] to-purple-950/50 flex items-center justify-center">
              {/* Remote Video Stream */}
              <div
                ref={remoteVideoContainerRef}
                className={`absolute inset-0 w-full h-full ${
                  activeCall.callType === 'VIDEO' && remoteVideoPresent ? 'block' : 'hidden'
                }`}
              />

              {/* Audio / Waiting Centerpiece */}
              {(!remoteVideoPresent || activeCall.callType === 'VOICE') && (
                <div className="relative z-10 text-center space-y-3 px-4">
                  <div className="mx-auto w-24 h-24 rounded-full ring-4 ring-purple-500/30 flex items-center justify-center">
                    <UserAvatar
                      name={activeCall.peerName}
                      avatarPath={activeCall.peerAvatar}
                      size="xl"
                    />
                  </div>
                  <div>
                    <h2 className="text-xl font-black text-white">{activeCall.peerName}</h2>
                    <p className="text-xs text-zinc-400">@{activeCall.peerHandle}</p>
                    <p className="text-xs font-bold text-purple-300 mt-1">
                      {callPhase === 'outgoing'
                        ? 'Ringing...'
                        : `Connected · ${formatDuration(elapsedSec)}`}
                    </p>
                  </div>
                </div>
              )}

              {/* Local PIP */}
              {activeCall.callType === 'VIDEO' && (
                <div className="absolute bottom-4 right-4 z-20 w-36 h-48 rounded-2xl overflow-hidden bg-zinc-950 border border-zinc-700 shadow-lg">
                  <div ref={localVideoContainerRef} className="w-full h-full" />
                  {cameraMuted && (
                    <div className="absolute inset-0 bg-zinc-900/90 flex items-center justify-center text-[11px] font-bold text-zinc-400">
                      Camera Off
                    </div>
                  )}
                </div>
              )}
            </div>

            {/* Call Controls */}
            <div className="px-6 py-4 bg-[#17181E] border-t border-zinc-800 flex items-center justify-center gap-4">
              <button
                type="button"
                onClick={() => void toggleMic()}
                className={`w-12 h-12 rounded-full flex items-center justify-center transition-colors ${
                  micMuted
                    ? 'bg-red-500/20 text-red-400 border border-red-500/40'
                    : 'bg-zinc-800 text-white hover:bg-zinc-700'
                }`}
                title={micMuted ? 'Unmute mic' : 'Mute mic'}
              >
                {micMuted ? <MicOff className="w-5 h-5" /> : <Mic className="w-5 h-5" />}
              </button>

              {activeCall.callType === 'VIDEO' && (
                <button
                  type="button"
                  onClick={() => void toggleCamera()}
                  className={`w-12 h-12 rounded-full flex items-center justify-center transition-colors ${
                    cameraMuted
                      ? 'bg-red-500/20 text-red-400 border border-red-500/40'
                      : 'bg-zinc-800 text-white hover:bg-zinc-700'
                  }`}
                  title={cameraMuted ? 'Turn camera on' : 'Turn camera off'}
                >
                  {cameraMuted ? <VideoOff className="w-5 h-5" /> : <Video className="w-5 h-5" />}
                </button>
              )}

              <button
                type="button"
                onClick={() => void endActiveCall()}
                className="px-6 h-12 rounded-full bg-red-600 hover:bg-red-700 text-white text-xs font-bold inline-flex items-center gap-2"
              >
                <PhoneOff className="w-4 h-4" /> End Call
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
};
