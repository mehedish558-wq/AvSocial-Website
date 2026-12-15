import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import type {
  IAgoraRTCClient,
  IAgoraRTCRemoteUser,
  ICameraVideoTrack,
  IMicrophoneAudioTrack,
} from 'agora-rtc-sdk-ng';
import { useAuth } from './AuthContext';
import { supabase } from '../lib/supabase';
import {
  createCallSignal,
  extractAgoraChannelFromSdp,
  fetchAgoraToken,
  fetchPendingIncomingCalls,
  normalizeHandle,
  updateCallSignalStatus,
} from '../lib/agoraService';
import { CallSignalItem, CallType } from '../types/avsocial';

export type CallPhase = 'idle' | 'outgoing' | 'incoming' | 'connected';

export interface ActiveCallSession {
  signalId: string;
  peerHandle: string;
  peerName: string;
  peerAvatar?: string | null;
  callType: CallType;
  channelName: string;
  isCaller: boolean;
  startedAt?: number;
}

interface StartCallInput {
  receiverHandle: string;
  receiverName: string;
  receiverAvatar?: string | null;
  callType: CallType;
}

interface CallContextValue {
  callPhase: CallPhase;
  activeCall: ActiveCallSession | null;
  incomingSignal: CallSignalItem | null;
  micMuted: boolean;
  cameraMuted: boolean;
  remoteVideoPresent: boolean;
  callError: string | null;
  localVideoContainerRef: React.RefObject<HTMLDivElement>;
  remoteVideoContainerRef: React.RefObject<HTMLDivElement>;
  startCall: (input: StartCallInput) => Promise<void>;
  acceptIncomingCall: () => Promise<void>;
  declineIncomingCall: () => Promise<void>;
  endActiveCall: () => Promise<void>;
  toggleMic: () => Promise<void>;
  toggleCamera: () => Promise<void>;
  clearCallError: () => void;
}

const CallContext = createContext<CallContextValue | undefined>(undefined);

export const CallProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { session, user, config } = useAuth();
  const [callPhase, setCallPhase] = useState<CallPhase>('idle');
  const [activeCall, setActiveCall] = useState<ActiveCallSession | null>(null);
  const [incomingSignal, setIncomingSignal] = useState<CallSignalItem | null>(null);
  const [micMuted, setMicMuted] = useState(false);
  const [cameraMuted, setCameraMuted] = useState(false);
  const [remoteVideoPresent, setRemoteVideoPresent] = useState(false);
  const [callError, setCallError] = useState<string | null>(null);

  const clientRef = useRef<IAgoraRTCClient | null>(null);
  const localAudioRef = useRef<IMicrophoneAudioTrack | null>(null);
  const localVideoRef = useRef<ICameraVideoTrack | null>(null);
  const localVideoContainerRef = useRef<HTMLDivElement>(null);
  const remoteVideoContainerRef = useRef<HTMLDivElement>(null);
  const activeSignalIdRef = useRef<string>('');
  const callPhaseRef = useRef<CallPhase>('idle');

  useEffect(() => {
    callPhaseRef.current = callPhase;
  }, [callPhase]);

  useEffect(() => {
    activeSignalIdRef.current = activeCall?.signalId || incomingSignal?.id || '';
  }, [activeCall?.signalId, incomingSignal?.id]);

  const cleanupMediaAndClient = useCallback(async () => {
    try {
      localAudioRef.current?.stop();
      localAudioRef.current?.close();
    } catch {
      // ignore cleanup errors
    }
    localAudioRef.current = null;

    try {
      localVideoRef.current?.stop();
      localVideoRef.current?.close();
    } catch {
      // ignore cleanup errors
    }
    localVideoRef.current = null;

    if (clientRef.current) {
      try {
        await clientRef.current.leave();
      } catch {
        // ignore leave errors
      }
      clientRef.current.removeAllListeners();
      clientRef.current = null;
    }

    setMicMuted(false);
    setCameraMuted(false);
    setRemoteVideoPresent(false);
  }, []);

  const resetCallState = useCallback(async () => {
    await cleanupMediaAndClient();
    setActiveCall(null);
    setIncomingSignal(null);
    setCallPhase('idle');
  }, [cleanupMediaAndClient]);

  const joinAgoraChannel = useCallback(
    async (channelName: string, callType: CallType) => {
      if (!session?.access_token) {
        throw new Error('Sign in session expired.');
      }

      const tokenData = await fetchAgoraToken({
        accessToken: session.access_token,
        channelName,
        uid: 0,
        expireInSeconds: 3600,
        role: 'publisher',
      });

      const { default: AgoraRTC } = await import('agora-rtc-sdk-ng');
      const client = AgoraRTC.createClient({ mode: 'rtc', codec: 'vp8' });
      clientRef.current = client;

      client.on('user-published', async (remoteUser: IAgoraRTCRemoteUser, mediaType) => {
        try {
          await client.subscribe(remoteUser, mediaType);
          if (mediaType === 'audio') {
            remoteUser.audioTrack?.play();
          }
          if (mediaType === 'video') {
            setRemoteVideoPresent(true);
            window.setTimeout(() => {
              if (remoteVideoContainerRef.current) {
                remoteUser.videoTrack?.play(remoteVideoContainerRef.current);
              }
            }, 50);
          }
        } catch (err) {
          console.error('Agora remote subscribe failed', err);
        }
      });

      client.on('user-unpublished', (_remoteUser, mediaType) => {
        if (mediaType === 'video') {
          setRemoteVideoPresent(false);
        }
      });

      client.on('user-left', () => {
        void resetCallState();
      });

      await client.join(tokenData.appId, tokenData.channelName, tokenData.token, tokenData.uid || null);

      const audioTrack = await AgoraRTC.createMicrophoneAudioTrack();
      localAudioRef.current = audioTrack;

      if (callType === 'VIDEO') {
        const videoTrack = await AgoraRTC.createCameraVideoTrack();
        localVideoRef.current = videoTrack;
        if (localVideoContainerRef.current) {
          videoTrack.play(localVideoContainerRef.current);
        }
        await client.publish([audioTrack, videoTrack]);
      } else {
        await client.publish([audioTrack]);
      }
    },
    [resetCallState, session?.access_token]
  );

  // Re-attach local video track whenever phase transitions to connected/outgoing and container mounts
  useEffect(() => {
    if (localVideoRef.current && localVideoContainerRef.current) {
      try {
        localVideoRef.current.play(localVideoContainerRef.current);
      } catch {
        // ignore if already playing
      }
    }
  }, [callPhase, activeCall?.channelName]);

  const startCall = useCallback(
    async (input: StartCallInput) => {
      setCallError(null);
      const myHandle = normalizeHandle(user?.handle);
      const targetHandle = normalizeHandle(input.receiverHandle);

      if (!myHandle || !targetHandle) {
        setCallError('Cannot place call without valid account handles.');
        return;
      }
      if (myHandle === targetHandle) {
        setCallError('You cannot call yourself.');
        return;
      }
      if (!config.app.enable_calls) {
        setCallError('Voice & Video Calls are currently paused by AvSocial Admin.');
        return;
      }
      if (user?.is_call_banned) {
        setCallError('Calling privileges are restricted on your account.');
        return;
      }
      if (callPhaseRef.current !== 'idle') {
        setCallError('Finish your current call before starting another.');
        return;
      }

      const sorted = [myHandle, targetHandle].sort().join('_');
      const channelName = `call_${sorted}_${Date.now()}`;

      try {
        const signal = await createCallSignal({
          callerHandle: myHandle,
          callerName: user?.name || myHandle,
          callerAvatar: user?.avatar_path || user?.avatar_type || null,
          receiverHandle: targetHandle,
          callType: input.callType,
          channelName,
        });

        setActiveCall({
          signalId: signal.id,
          peerHandle: targetHandle,
          peerName: input.receiverName || targetHandle,
          peerAvatar: input.receiverAvatar || null,
          callType: input.callType,
          channelName,
          isCaller: true,
        });
        setCallPhase('outgoing');

        await joinAgoraChannel(channelName, input.callType);
      } catch (err) {
        await resetCallState();
        setCallError(err instanceof Error ? err.message : 'Failed to start call.');
      }
    },
    [config.app.enable_calls, joinAgoraChannel, resetCallState, user]
  );

  const acceptIncomingCall = useCallback(async () => {
    if (!incomingSignal) return;
    setCallError(null);
    const channelName = extractAgoraChannelFromSdp(incomingSignal.sdp);
    if (!channelName) {
      await updateCallSignalStatus(incomingSignal.id, 'DECLINED').catch(() => undefined);
      setIncomingSignal(null);
      setCallPhase('idle');
      setCallError('Incompatible legacy WebRTC call signal (missing Agora channel).');
      return;
    }

    try {
      await updateCallSignalStatus(incomingSignal.id, 'ANSWERED');
      setActiveCall({
        signalId: incomingSignal.id,
        peerHandle: incomingSignal.callerHandle,
        peerName: incomingSignal.callerName,
        peerAvatar: incomingSignal.callerAvatar || null,
        callType: incomingSignal.callType,
        channelName,
        isCaller: false,
        startedAt: Date.now(),
      });
      setIncomingSignal(null);
      setCallPhase('connected');
      await joinAgoraChannel(channelName, incomingSignal.callType);
    } catch (err) {
      await updateCallSignalStatus(incomingSignal.id, 'ENDED').catch(() => undefined);
      await resetCallState();
      setCallError(err instanceof Error ? err.message : 'Could not join call.');
    }
  }, [incomingSignal, joinAgoraChannel, resetCallState]);

  const declineIncomingCall = useCallback(async () => {
    const id = incomingSignal?.id;
    setIncomingSignal(null);
    setCallPhase('idle');
    if (id) {
      await updateCallSignalStatus(id, 'DECLINED').catch(() => undefined);
    }
  }, [incomingSignal?.id]);

  const endActiveCall = useCallback(async () => {
    const id = activeCall?.signalId || incomingSignal?.id;
    if (id) {
      await updateCallSignalStatus(id, 'ENDED').catch(() => undefined);
    }
    await resetCallState();
  }, [activeCall?.signalId, incomingSignal?.id, resetCallState]);

  const toggleMic = useCallback(async () => {
    if (!localAudioRef.current) return;
    const nextMuted = !micMuted;
    await localAudioRef.current.setEnabled(!nextMuted);
    setMicMuted(nextMuted);
  }, [micMuted]);

  const toggleCamera = useCallback(async () => {
    if (!localVideoRef.current) return;
    const nextMuted = !cameraMuted;
    await localVideoRef.current.setEnabled(!nextMuted);
    setCameraMuted(nextMuted);
  }, [cameraMuted]);

  const clearCallError = useCallback(() => setCallError(null), []);

  // Poll initial pending incoming calls + listen for realtime call_signals
  useEffect(() => {
    const myHandle = normalizeHandle(user?.handle);
    if (!myHandle || !session?.access_token) return;

    void fetchPendingIncomingCalls(myHandle).then((pending) => {
      if (pending.length > 0 && callPhaseRef.current === 'idle') {
        const latest = pending[0];
        if (extractAgoraChannelFromSdp(latest.sdp)) {
          setIncomingSignal(latest);
          setCallPhase('incoming');
        }
      }
    });

    const channel = supabase
      .channel(`call_signals:${myHandle}`)
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'call_signals' },
        (payload) => {
          const row = (payload.new || payload.old) as Record<string, unknown> | undefined;
          if (!row) return;
          const receiver = normalizeHandle(String(row.receiver_handle || ''));
          const caller = normalizeHandle(String(row.caller_handle || ''));
          const status = String(row.status || '').toUpperCase();
          const rowId = String(row.id || '');

          if (receiver === myHandle && status === 'OFFERING' && payload.eventType === 'INSERT') {
            if (callPhaseRef.current === 'idle' && config.app.enable_calls && !user?.is_call_banned) {
              const sdp = String(row.sdp || '');
              if (!extractAgoraChannelFromSdp(sdp)) return;
              setIncomingSignal({
                id: rowId,
                callerHandle: caller,
                callerName: String(row.caller_name || caller),
                callerAvatar: row.caller_avatar ? String(row.caller_avatar) : null,
                receiverHandle: receiver,
                callType: String(row.call_type || 'VOICE').toUpperCase() === 'VIDEO' ? 'VIDEO' : 'VOICE',
                status: 'OFFERING',
                sdp,
                timestamp: Number(row.timestamp || Date.now()),
              });
              setCallPhase('incoming');
            }
            return;
          }

          if (rowId && rowId === activeSignalIdRef.current) {
            if (status === 'ANSWERED' && callPhaseRef.current === 'outgoing') {
              setCallPhase('connected');
              setActiveCall((prev) => (prev ? { ...prev, startedAt: Date.now() } : prev));
            } else if (status === 'DECLINED' || status === 'ENDED') {
              if (status === 'DECLINED' && callPhaseRef.current === 'outgoing') {
                setCallError('Call was declined.');
              }
              void resetCallState();
            }
          }
        }
      )
      .subscribe();

    return () => {
      void supabase.removeChannel(channel);
    };
  }, [config.app.enable_calls, resetCallState, session?.access_token, user?.handle, user?.is_call_banned]);

  useEffect(() => {
    return () => {
      void cleanupMediaAndClient();
    };
  }, [cleanupMediaAndClient]);

  return (
    <CallContext.Provider
      value={{
        callPhase,
        activeCall,
        incomingSignal,
        micMuted,
        cameraMuted,
        remoteVideoPresent,
        callError,
        localVideoContainerRef,
        remoteVideoContainerRef,
        startCall,
        acceptIncomingCall,
        declineIncomingCall,
        endActiveCall,
        toggleMic,
        toggleCamera,
        clearCallError,
      }}
    >
      {children}
    </CallContext.Provider>
  );
};

export function useCall(): CallContextValue {
  const ctx = useContext(CallContext);
  if (!ctx) {
    throw new Error('useCall must be used inside CallProvider');
  }
  return ctx;
}

export function useOptionalCall(): CallContextValue | null {
  return useContext(CallContext) ?? null;
}

