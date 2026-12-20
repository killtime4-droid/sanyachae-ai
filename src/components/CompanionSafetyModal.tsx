import React, { useEffect, useImperativeHandle, useRef, useState } from 'react';
import {
  Bell,
  ChevronRight,
  ExternalLink,
  MapPin,
  Mic,
  MicOff,
  Radio,
  RefreshCw,
  Send,
  Share2,
  Square,
  Sun,
  Volume2,
  WifiOff,
  X,
} from 'lucide-react';
import type { DataConnection, MediaConnection, Peer } from 'peerjs';
import {
  SOS_MORSE_STEPS,
  WhistleController,
  WhistleMode,
  playCompanionPingTone,
  startEmergencyWhistle,
} from '../utils/emergencyAudio.ts';
import type { ResolvedLocale } from '../i18n.ts';

export interface CompanionChannelHandle {
  sendExternalSummary: (summary: string) => boolean;
}

export interface CompanionSafetyModalProps {
  open: boolean;
  isOnline: boolean;
  locale?: ResolvedLocale;
  recentResultSummary?: string | null;
  onConnectionStateChange?: (connected: boolean, peerCount: number) => void;
  onShowToast?: (msg: string) => void;
  onClose: () => void;
}

interface ChatMessage {
  id: string;
  sender: string;
  text: string;
  time: string;
  kind: 'chat' | 'ping' | 'system' | 'location';
  coords?: { lat: string; lng: string; accuracyM?: number };
}

interface ChannelPacket {
  type: 'chat' | 'ping' | 'location' | 'hello';
  sender: string;
  text?: string;
  lat?: string;
  lng?: string;
  accuracyM?: number;
  timestamp: number;
}

function formatClockTime(ts: number): string {
  const d = new Date(ts);
  const hh = String(d.getHours()).padStart(2, '0');
  const mm = String(d.getMinutes()).padStart(2, '0');
  return `${hh}:${mm}`;
}

function sanitizeChannelCode(raw: string): string {
  return raw.replace(/[^a-zA-Z0-9]/g, '').toUpperCase().slice(0, 8);
}

const CHANNEL_PREFIX = 'sanyachae-ch-';
const COMPANION_NICKNAME_STORAGE_KEY = 'sanyachae_companion_nickname_v1';

function loadSavedNickname(): string {
  try {
    const saved = localStorage.getItem(COMPANION_NICKNAME_STORAGE_KEY);
    if (saved && saved.trim()) return saved.trim().slice(0, 12);
  } catch {
    // ignore
  }
  return '산행자';
}

function saveNickname(value: string): void {
  try {
    const cleaned = value.trim().slice(0, 12);
    if (cleaned) {
      localStorage.setItem(COMPANION_NICKNAME_STORAGE_KEY, cleaned);
    }
  } catch {
    // ignore
  }
}

const CompanionSafetyModal = React.forwardRef<CompanionChannelHandle, CompanionSafetyModalProps>(
  ({ open, isOnline, locale = 'ko', recentResultSummary, onConnectionStateChange, onShowToast, onClose }, ref) => {
    const en = locale === 'en';
    const [activeSubTab, setActiveSubTab] = useState<'emergency' | 'channel'>('emergency');

    // 1) Offline Emergency Whistle & SOS Flash State
    const [whistleMode, setWhistleMode] = useState<WhistleMode>('continuous');
    const [whistleActive, setWhistleActive] = useState<boolean>(false);
    const [sosActive, setSosActive] = useState<boolean>(false);
    const [sosLit, setSosLit] = useState<boolean>(false);
    const whistleRef = useRef<WhistleController | null>(null);
    const sosTimerRef = useRef<number | null>(null);

    // 2) PeerJS P2P Companion Channel State (in-memory only, never persisted)
    const [channelCode, setChannelCode] = useState<string>('');
    const [nickname, setNickname] = useState<string>(() => loadSavedNickname());
    const [connectionState, setConnectionState] = useState<
      'idle' | 'connecting' | 'host' | 'guest' | 'disconnected'
    >('idle');
    const [connectedPeerCount, setConnectedPeerCount] = useState<number>(0);
    const [peerNames, setPeerNames] = useState<string[]>([]);
    const peerNameMapRef = useRef<Map<string, string>>(new Map());
    const [channelError, setChannelError] = useState<string | null>(null);
    const [messages, setMessages] = useState<ChatMessage[]>([]);
    const [chatDraft, setChatDraft] = useState<string>('');
    const [voiceActive, setVoiceActive] = useState<boolean>(false);
    const [voiceNotice, setVoiceNotice] = useState<string | null>(null);
    const [locatingGps, setLocatingGps] = useState<boolean>(false);
    const [gpsNotice, setGpsNotice] = useState<string | null>(null);
    const [emergencyStepsOpen, setEmergencyStepsOpen] = useState<boolean>(false);

    const peerRef = useRef<Peer | null>(null);
    const connsRef = useRef<DataConnection[]>([]);
    const mediaConnsRef = useRef<MediaConnection[]>([]);
    const localStreamRef = useRef<MediaStream | null>(null);
    const remoteAudioRef = useRef<HTMLAudioElement | null>(null);
    const chatScrollRef = useRef<HTMLDivElement | null>(null);
    const lastSessionRef = useRef<{ mode: 'host' | 'guest'; code: string } | null>(null);
    const manualLeaveRef = useRef<boolean>(false);

    // Notify parent whenever live channel connection state changes
    useEffect(() => {
      const isLive = connectionState === 'host' || connectionState === 'guest';
      onConnectionStateChange?.(isLive, connectedPeerCount);
    }, [connectionState, connectedPeerCount, onConnectionStateChange]);

    // Auto-scroll chat feed
    useEffect(() => {
      if (chatScrollRef.current) {
        chatScrollRef.current.scrollTop = chatScrollRef.current.scrollHeight;
      }
    }, [messages, open]);

    // SOS Morse flash loop (··· --- ···)
    useEffect(() => {
      if (!sosActive) {
        if (sosTimerRef.current !== null) {
          window.clearTimeout(sosTimerRef.current);
          sosTimerRef.current = null;
        }
        setSosLit(false);
        return;
      }

      let stepIdx = 0;
      let cancelled = false;

      const runStep = () => {
        if (cancelled) return;
        const [lit, duration] = SOS_MORSE_STEPS[stepIdx];
        setSosLit(lit);
        stepIdx = (stepIdx + 1) % SOS_MORSE_STEPS.length;
        sosTimerRef.current = window.setTimeout(runStep, duration);
      };

      runStep();

      return () => {
        cancelled = true;
        if (sosTimerRef.current !== null) {
          window.clearTimeout(sosTimerRef.current);
          sosTimerRef.current = null;
        }
        setSosLit(false);
      };
    }, [sosActive]);

    const stopWhistle = () => {
      if (whistleRef.current) {
        whistleRef.current.stop();
        whistleRef.current = null;
      }
      setWhistleActive(false);
    };

    const handleToggleWhistle = () => {
      if (whistleActive) {
        stopWhistle();
        return;
      }
      const ctrl = startEmergencyWhistle(whistleMode);
      if (!ctrl) {
        onShowToast?.('이 브라우저에서 오디오 출력을 시작할 수 없습니다.');
        return;
      }
      whistleRef.current = ctrl;
      setWhistleActive(true);
    };

    const handleChangeWhistleMode = (nextMode: WhistleMode) => {
      setWhistleMode(nextMode);
      if (whistleActive) {
        stopWhistle();
        const ctrl = startEmergencyWhistle(nextMode);
        if (ctrl) {
          whistleRef.current = ctrl;
          setWhistleActive(true);
        }
      }
    };

    const handleStopAllEmergency = () => {
      stopWhistle();
      setSosActive(false);
    };

    const appendMessage = (msg: Omit<ChatMessage, 'id'>) => {
      setMessages((prev) => [
        ...prev.slice(-79),
        {
          ...msg,
          id: `m_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        },
      ]);
    };

    const releaseAudioAndMicResources = () => {
      for (const mc of mediaConnsRef.current) {
        try {
          mc.close();
        } catch {
          // ignore
        }
      }
      mediaConnsRef.current = [];
      if (localStreamRef.current) {
        localStreamRef.current.getTracks().forEach((track) => {
          try {
            track.stop();
          } catch {
            // ignore
          }
        });
        localStreamRef.current = null;
      }
      if (remoteAudioRef.current) {
        try {
          remoteAudioRef.current.pause();
          remoteAudioRef.current.srcObject = null;
        } catch {
          // ignore
        }
      }
      setVoiceActive(false);
    };

    const teardownPeerAndConnections = () => {
      releaseAudioAndMicResources();
      for (const conn of connsRef.current) {
        try {
          conn.close();
        } catch {
          // ignore
        }
      }
      connsRef.current = [];
      peerNameMapRef.current.clear();
      setPeerNames([]);
      if (peerRef.current) {
        try {
          peerRef.current.destroy();
        } catch {
          // ignore
        }
        peerRef.current = null;
      }
      setConnectedPeerCount(0);
    };

    const handleLeaveRoom = (silent = false) => {
      manualLeaveRef.current = true;
      lastSessionRef.current = null;
      teardownPeerAndConnections();
      setConnectionState('idle');
      setVoiceNotice(null);
      setGpsNotice(null);
      setChannelError(null);
      if (!silent) {
        appendMessage({
          sender: '시스템',
          text: '동행 채널 방에서 나갔습니다.',
          time: formatClockTime(Date.now()),
          kind: 'system',
        });
      }
    };

    const markDisconnected = (reasonText?: string) => {
      teardownPeerAndConnections();
      setConnectionState('disconnected');
      setVoiceNotice(null);
      if (reasonText) {
        appendMessage({
          sender: '시스템',
          text: reasonText,
          time: formatClockTime(Date.now()),
          kind: 'system',
        });
      }
    };

    // Full resource cleanup on component unmount
    useEffect(() => {
      return () => {
        stopWhistle();
        if (sosTimerRef.current !== null) {
          window.clearTimeout(sosTimerRef.current);
        }
        teardownPeerAndConnections();
      };
    }, []);

    // Handle sudden network loss gracefully (preserve reconnect info)
    useEffect(() => {
      if (!isOnline && (connectionState === 'host' || connectionState === 'guest')) {
        markDisconnected('네트워크가 일시 단절되어 연결이 끊겼습니다.');
      }
    }, [isOnline, connectionState]);

    const broadcastPacket = (packet: ChannelPacket, excludePeerId?: string) => {
      for (const conn of connsRef.current) {
        if (excludePeerId && conn.peer === excludePeerId) continue;
        if (conn.open) {
          try {
            conn.send(packet);
          } catch {
            // ignore
          }
        }
      }
    };

    const registerDataConnection = (conn: DataConnection, isHostMode: boolean) => {
      const syncPeers = () => {
        connsRef.current = connsRef.current.filter((c) => c.open);
        const activeIds = new Set(connsRef.current.map((c) => c.peer));
        for (const id of Array.from(peerNameMapRef.current.keys())) {
          if (!activeIds.has(id)) {
            peerNameMapRef.current.delete(id);
          }
        }
        setConnectedPeerCount(connsRef.current.length);
        setPeerNames(Array.from(peerNameMapRef.current.values()));
      };

      conn.on('open', () => {
        if (!connsRef.current.some((c) => c.peer === conn.peer)) {
          connsRef.current.push(conn);
        }
        syncPeers();
        // Exchange nickname immediately on open
        const myName = nickname.trim().slice(0, 12) || '산행자';
        try {
          conn.send({
            type: 'hello',
            sender: myName,
            timestamp: Date.now(),
          } satisfies ChannelPacket);
        } catch {
          // ignore
        }
        appendMessage({
          sender: '시스템',
          text: isHostMode ? '동행자가 채널에 참여했습니다.' : '채널에 연결되었습니다.',
          time: formatClockTime(Date.now()),
          kind: 'system',
        });
      });

      conn.on('data', (raw: unknown) => {
        const packet = raw as ChannelPacket;
        if (!packet || typeof packet !== 'object') return;
        const senderName = String(packet.sender || '동행자').slice(0, 16);
        const timeStr = formatClockTime(
          typeof packet.timestamp === 'number' ? packet.timestamp : Date.now()
        );

        if (packet.type === 'hello') {
          peerNameMapRef.current.set(conn.peer, senderName);
          syncPeers();
          return;
        }

        if (senderName && !peerNameMapRef.current.has(conn.peer)) {
          peerNameMapRef.current.set(conn.peer, senderName);
          syncPeers();
        }

        if (packet.type === 'ping') {
          playCompanionPingTone();
          appendMessage({
            sender: senderName,
            text: '호출 신호음을 보냈습니다.',
            time: timeStr,
            kind: 'ping',
          });
        } else if (
          packet.type === 'location' &&
          typeof packet.lat === 'string' &&
          typeof packet.lng === 'string'
        ) {
          const lat = packet.lat.trim().slice(0, 14);
          const lng = packet.lng.trim().slice(0, 14);
          const accuracyM =
            typeof packet.accuracyM === 'number' &&
            Number.isFinite(packet.accuracyM) &&
            packet.accuracyM > 0
              ? Math.round(packet.accuracyM)
              : undefined;
          if (/^-?\d{1,2}\.\d+$/.test(lat) && /^-?\d{1,3}\.\d+$/.test(lng)) {
            appendMessage({
              sender: senderName,
              text: `현재 위치 공유 (${lat}, ${lng}${accuracyM ? ` ±${accuracyM}m` : ''})`,
              time: timeStr,
              kind: 'location',
              coords: { lat, lng, accuracyM },
            });
          }
        } else if (packet.type === 'chat' && typeof packet.text === 'string' && packet.text.trim()) {
          appendMessage({
            sender: senderName,
            text: packet.text.trim().slice(0, 220),
            time: timeStr,
            kind: 'chat',
          });
        }

        if (isHostMode) {
          broadcastPacket(packet, conn.peer);
        }
      });

      conn.on('close', () => {
        syncPeers();
        if (!isHostMode && !manualLeaveRef.current) {
          markDisconnected('호스트와의 연결이 끊겼습니다.');
        } else {
          appendMessage({
            sender: '시스템',
            text: '동행자 1명의 연결이 종료되었습니다.',
            time: formatClockTime(Date.now()),
            kind: 'system',
          });
        }
      });

      conn.on('error', () => {
        syncPeers();
      });
    };

    const attachIncomingVoiceHandler = (peer: Peer) => {
      peer.on('call', async (call: MediaConnection) => {
        try {
          let stream = localStreamRef.current;
          if (!stream && navigator.mediaDevices && navigator.mediaDevices.getUserMedia) {
            stream = await navigator.mediaDevices.getUserMedia({ audio: true });
            localStreamRef.current = stream;
            setVoiceActive(true);
          }
          call.answer(stream || undefined);
          mediaConnsRef.current.push(call);
          call.on('stream', (remoteStream) => {
            if (remoteAudioRef.current) {
              remoteAudioRef.current.srcObject = remoteStream;
              remoteAudioRef.current.play().catch(() => {});
            }
            setVoiceNotice('음성 무전(PTT)이 연결되었습니다.');
          });
          call.on('close', () => {
            mediaConnsRef.current = mediaConnsRef.current.filter((m) => m !== call);
          });
        } catch {
          setVoiceNotice('마이크 권한이 없어 음성 수신 연결에 실패했습니다.');
        }
      });
    };

    const handleStartChannel = async (mode: 'host' | 'guest', overrideCode?: string) => {
      if (!isOnline) {
        setChannelError('인터넷 연결 시 동행 채널을 사용할 수 있습니다.');
        return;
      }
      const cleanCode = sanitizeChannelCode(overrideCode ?? channelCode);
      if (cleanCode.length < 4) {
        setChannelError('채널 코드는 영문/숫자 4~8자로 입력해 주세요.');
        return;
      }
      manualLeaveRef.current = false;
      lastSessionRef.current = { mode, code: cleanCode };
      setChannelCode(cleanCode);
      setChannelError(null);
      setVoiceNotice(null);
      setGpsNotice(null);
      teardownPeerAndConnections();
      setConnectionState('connecting');

      try {
        const { default: PeerCtor } = await import('peerjs');
        const hostPeerId = `${CHANNEL_PREFIX}${cleanCode}`;
        const peer = mode === 'host' ? new PeerCtor(hostPeerId) : new PeerCtor();
        peerRef.current = peer;
        attachIncomingVoiceHandler(peer);

        peer.on('open', () => {
          if (mode === 'host') {
            setConnectionState('host');
            appendMessage({
              sender: '시스템',
              text: `채널 ${cleanCode} 방을 열었습니다. 일행에게 코드를 알려주세요.`,
              time: formatClockTime(Date.now()),
              kind: 'system',
            });
          } else {
            const conn = peer.connect(hostPeerId, { reliable: true });
            registerDataConnection(conn, false);
            setConnectionState('guest');
          }
        });

        if (mode === 'host') {
          peer.on('connection', (conn) => {
            registerDataConnection(conn, true);
          });
        }

        peer.on('disconnected', () => {
          if (!manualLeaveRef.current) {
            markDisconnected('신호 서버와의 연결이 끊겼습니다.');
          }
        });

        peer.on('error', (err: any) => {
          const type = err?.type || '';
          if (type === 'unavailable-id') {
            setChannelError('이미 사용 중인 채널 코드입니다. 다른 코드를 입력하거나 [참여하기]를 눌러주세요.');
            handleLeaveRoom(true);
          } else if (type === 'peer-unavailable') {
            setChannelError('해당 채널 코드의 호스트를 찾을 수 없습니다. 코드를 다시 확인해 주세요.');
            handleLeaveRoom(true);
          } else if (!manualLeaveRef.current && lastSessionRef.current) {
            markDisconnected('네트워크 오류로 연결이 끊겼습니다.');
          } else {
            setChannelError('P2P 신호 서버 연결에 실패했습니다. 잠시 후 다시 시도해 주세요.');
            handleLeaveRoom(true);
          }
        });
      } catch {
        setChannelError('P2P 모듈을 불러오지 못했습니다. 네트워크 상태를 확인해 주세요.');
        handleLeaveRoom(true);
      }
    };

    const handleReconnect = () => {
      const prev = lastSessionRef.current;
      if (!prev) {
        setConnectionState('idle');
        return;
      }
      handleStartChannel(prev.mode, prev.code);
    };

    const handleSendChat = (overrideText?: string): boolean => {
      const text = (overrideText ?? chatDraft).trim();
      if (!text) return false;
      if (connectionState !== 'host' && connectionState !== 'guest') return false;
      const sender = nickname.trim().slice(0, 12) || '산행자';
      const now = Date.now();
      const packet: ChannelPacket = {
        type: 'chat',
        sender,
        text: text.slice(0, 220),
        timestamp: now,
      };
      broadcastPacket(packet);
      appendMessage({
        sender: `${sender} (나)`,
        text: packet.text!,
        time: formatClockTime(now),
        kind: 'chat',
      });
      if (!overrideText) {
        setChatDraft('');
      }
      return true;
    };

    useImperativeHandle(
      ref,
      () => ({
        sendExternalSummary: (summary: string) => handleSendChat(summary),
      }),
      [connectionState, nickname]
    );

    const handleSendLocation = () => {
      if (connectionState !== 'host' && connectionState !== 'guest') return;
      if (locatingGps) return;
      if (typeof navigator === 'undefined' || !navigator.geolocation) {
        setGpsNotice('이 기기에서는 위치(GPS) 기능을 지원하지 않습니다.');
        return;
      }
      setLocatingGps(true);
      setGpsNotice(null);
      try {
        navigator.geolocation.getCurrentPosition(
          (pos) => {
            const lat = pos.coords.latitude.toFixed(5);
            const lng = pos.coords.longitude.toFixed(5);
            const accuracyM =
              typeof pos.coords.accuracy === 'number' &&
              Number.isFinite(pos.coords.accuracy) &&
              pos.coords.accuracy > 0
                ? Math.max(1, Math.round(pos.coords.accuracy))
                : undefined;
            const sender = nickname.trim().slice(0, 12) || '산행자';
            const now = Date.now();
            const packet: ChannelPacket = {
              type: 'location',
              sender,
              lat,
              lng,
              accuracyM,
              timestamp: now,
            };
            broadcastPacket(packet);
            appendMessage({
              sender: `${sender} (나)`,
              text: `현재 위치 공유 (${lat}, ${lng}${accuracyM ? ` ±${accuracyM}m` : ''})`,
              time: formatClockTime(now),
              kind: 'location',
              coords: { lat, lng, accuracyM },
            });
            setLocatingGps(false);
            onShowToast?.('현재 좌표와 정확도를 동행 채널에 전송했습니다.');
          },
          () => {
            setGpsNotice('위치 권한이 거부되었거나 현재 좌표를 가져오지 못했습니다.');
            setLocatingGps(false);
          },
          {
            enableHighAccuracy: true,
            timeout: 8000,
            maximumAge: 30000,
          }
        );
      } catch {
        setGpsNotice('이 환경에서는 위치(GPS) 권한을 요청할 수 없습니다.');
        setLocatingGps(false);
      }
    };

    const handleSendPing = () => {
      if (connectionState !== 'host' && connectionState !== 'guest') return;
      if (connectedPeerCount === 0) {
        onShowToast?.('연결된 동행자가 없습니다. 일행 참여 후 호출해 주세요.');
        return;
      }
      const sender = nickname.trim().slice(0, 12) || '산행자';
      const now = Date.now();
      const packet: ChannelPacket = {
        type: 'ping',
        sender,
        timestamp: now,
      };
      broadcastPacket(packet);
      appendMessage({
        sender: `${sender} (나)`,
        text: '호출 신호음을 전송했습니다.',
        time: formatClockTime(now),
        kind: 'ping',
      });
      onShowToast?.('동행자에게 호출 신호음을 보냈습니다.');
    };

    const handleToggleVoicePtt = async () => {
      if (voiceActive) {
        releaseAudioAndMicResources();
        setVoiceNotice('음성 무전(PTT) 연결을 해제했습니다.');
        return;
      }
      if (connectedPeerCount === 0 || !peerRef.current) {
        setVoiceNotice('동행자와 채널이 연결된 뒤 음성 무전을 켤 수 있습니다.');
        return;
      }
      if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia) {
        setVoiceNotice('이 브라우저에서는 음성 무전(마이크)을 지원하지 않습니다.');
        return;
      }
      try {
        const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
        localStreamRef.current = stream;
        setVoiceActive(true);
        setVoiceNotice('음성 무전(PTT) 송수신 중입니다.');

        for (const conn of connsRef.current) {
          if (!conn.open) continue;
          const call = peerRef.current.call(conn.peer, stream);
          if (!call) continue;
          mediaConnsRef.current.push(call);
          call.on('stream', (remoteStream) => {
            if (remoteAudioRef.current) {
              remoteAudioRef.current.srcObject = remoteStream;
              remoteAudioRef.current.play().catch(() => {});
            }
          });
          call.on('close', () => {
            mediaConnsRef.current = mediaConnsRef.current.filter((m) => m !== call);
          });
        }
      } catch {
        setVoiceNotice('마이크 권한이 거부되었거나 장치를 사용할 수 없습니다.');
        releaseAudioAndMicResources();
      }
    };

    const isChannelLive = connectionState === 'host' || connectionState === 'guest';

    return (
      <>
        <audio ref={remoteAudioRef} autoPlay playsInline className="hidden" />

        {/* Fullscreen Night SOS Flash Overlay (··· --- ···) */}
        {sosActive && (
          <div
            className="fixed inset-0 z-[70] flex flex-col items-center justify-between p-6 transition-colors duration-75"
            style={{
              backgroundColor: sosLit ? '#FFFFFF' : '#000000',
              color: sosLit ? '#18181B' : '#F8FAFC',
            }}
            role="alertdialog"
            aria-modal="true"
            aria-label="야간 SOS 점멸 작동 중"
          >
            <div className="pt-8 text-center">
              <p className="text-xs tracking-widest uppercase opacity-75">SOS SIGNAL</p>
              <p className="text-2xl tabular-nums mt-1" style={{ fontWeight: 500 }}>
                ··· --- ···
              </p>
            </div>

            <button
              type="button"
              onClick={handleStopAllEmergency}
              className="w-full max-w-xs min-h-[56px] rounded-lg border-2 text-base transition active:scale-[0.98] safe-area-bottom"
              style={{
                backgroundColor: sosLit ? '#18181B' : '#FFFFFF',
                color: sosLit ? '#FFFFFF' : '#18181B',
                borderColor: sosLit ? '#18181B' : '#FFFFFF',
                fontWeight: 500,
              }}
            >
              {en ? 'STOP' : '정지'}
            </button>
          </div>
        )}

        {/* Main Modal (kept mounted while channel is live so ResultCardView can send directly) */}
        {open && (
          <div
            className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-3 animate-fadeIn"
            onClick={onClose}
            role="dialog"
            aria-modal="true"
            aria-label="동행 안전 및 비상 신호"
          >
            <div
              className="w-full max-w-md max-h-[90vh] bg-[var(--bg-canvas)] border border-[var(--border-hairline)] rounded-xl flex flex-col overflow-hidden"
              onClick={(e) => e.stopPropagation()}
            >
              {/* Header */}
              <div className="px-4 py-3.5 border-b border-[var(--border-hairline)] flex items-center justify-between gap-2 shrink-0">
                <div className="min-w-0">
                  <h2 className="text-[15px] text-[var(--text-primary)] truncate" style={{ fontWeight: 500 }}>
                    {en ? 'Companion Safety · SOS' : '동행 안전 · 비상 신호'}
                  </h2>
                  <p className="text-[11px] text-[var(--text-secondary)] mt-0.5 truncate">
                    {en
                      ? 'Offline Whistle · Night SOS · P2P Companion Channel'
                      : '오프라인 비상 호각 · SOS 점멸 · P2P 동행 채널'}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={onClose}
                  className="w-11 h-11 flex items-center justify-center text-[var(--text-secondary)] hover:text-[var(--text-primary)] shrink-0 transition"
                  aria-label={en ? 'Close' : '닫기'}
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              {/* 1px Underline Sub-Tabs */}
              <div className="px-4 flex items-center gap-6 border-b border-[var(--border-hairline)] text-[13px] shrink-0">
                <button
                  type="button"
                  onClick={() => setActiveSubTab('emergency')}
                  className={`min-h-[44px] -mb-px border-b-2 transition whitespace-nowrap ${
                    activeSubTab === 'emergency'
                      ? 'border-[var(--accent)] text-[var(--accent)]'
                      : 'border-transparent text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                  }`}
                >
                  {en ? 'Whistle · SOS' : '비상 호각 · SOS'}
                </button>
                <button
                  type="button"
                  onClick={() => setActiveSubTab('channel')}
                  className={`min-h-[44px] -mb-px border-b-2 transition whitespace-nowrap flex items-center gap-1.5 ${
                    activeSubTab === 'channel'
                      ? 'border-[var(--accent)] text-[var(--accent)]'
                      : 'border-transparent text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                  }`}
                >
                  <span>{en ? 'Companion Channel' : '동행 채널'}</span>
                  {isChannelLive && (
                    <span className="text-[11px] tabular-nums">({connectedPeerCount})</span>
                  )}
                </button>
              </div>

              {/* Body */}
              <div className="flex-1 overflow-y-auto px-4 py-4 flex flex-col gap-4">
                {activeSubTab === 'emergency' ? (
                  <>
                    {/* 1. High-Frequency Whistle (Continuous / SOS Pattern) */}
                    <div className="pb-4 border-b border-[var(--border-hairline)] flex flex-col gap-3">
                      <div className="flex items-center justify-between gap-2">
                        <div>
                          <h3 className="text-[14px] text-[var(--text-primary)]" style={{ fontWeight: 500 }}>
                            {en ? 'Emergency Whistle Tone' : '비상 호각 신호음'}
                          </h3>
                          <p className="text-xs text-[var(--text-secondary)] mt-0.5 tabular-nums">
                            {whistleMode === 'sos'
                              ? en
                                ? '2950 Hz International SOS (··· --- ···) · Offline'
                                : '2950 Hz 국제 조난 SOS(··· --- ···) 리듬 · 오프라인'
                              : en
                              ? '2880–3150 Hz High-Freq Pulse · 100% Offline'
                              : '2880~3150 Hz 간헐적 고주파 · 100% 오프라인 동작'}
                          </p>
                        </div>
                        <span
                          className="text-xs tabular-nums shrink-0"
                          style={{
                            color: whistleActive ? 'var(--safe-toxic)' : 'var(--text-secondary)',
                          }}
                        >
                          {whistleActive ? (en ? 'Active' : '송출 중') : en ? 'Standby' : '대기'}
                        </span>
                      </div>

                      {/* 1px Underline 2-Mode Switch */}
                      <div className="flex items-center gap-5 border-b border-[var(--border-hairline)] text-xs">
                        <button
                          type="button"
                          onClick={() => handleChangeWhistleMode('continuous')}
                          aria-pressed={whistleMode === 'continuous'}
                          className={`min-h-[44px] -mb-px border-b-2 transition whitespace-nowrap ${
                            whistleMode === 'continuous'
                              ? 'border-[var(--accent)] text-[var(--accent)]'
                              : 'border-transparent text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                          }`}
                        >
                          {en ? 'Continuous Tone' : '연속 고주파'}
                        </button>
                        <button
                          type="button"
                          onClick={() => handleChangeWhistleMode('sos')}
                          aria-pressed={whistleMode === 'sos'}
                          className={`min-h-[44px] -mb-px border-b-2 transition whitespace-nowrap ${
                            whistleMode === 'sos'
                              ? 'border-[var(--accent)] text-[var(--accent)]'
                              : 'border-transparent text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                          }`}
                        >
                          {en ? 'SOS Pattern (··· --- ···)' : 'SOS 패턴(··· --- ···)'}
                        </button>
                      </div>

                      <button
                        type="button"
                        onClick={handleToggleWhistle}
                        className={`w-full min-h-[48px] px-4 rounded-lg border text-xs flex items-center justify-center gap-2 transition ${
                          whistleActive
                            ? 'border-[var(--safe-toxic)] bg-[var(--safe-toxic-soft)] text-[var(--safe-toxic)]'
                            : 'border-[var(--accent)] bg-[var(--accent)] text-white btn-accent-solid'
                        }`}
                      >
                        {whistleActive ? (
                          <>
                            <Square className="w-4 h-4 fill-current" />
                            <span>{en ? 'Stop' : '정지'}</span>
                          </>
                        ) : (
                          <>
                            <Volume2 className="w-4 h-4" />
                            <span>
                              {whistleMode === 'sos'
                                ? en
                                  ? 'Start SOS Whistle'
                                  : 'SOS 패턴 호각 켜기'
                                : en
                                ? 'Start Emergency Whistle'
                                : '비상 호각 켜기'}
                            </span>
                          </>
                        )}
                      </button>
                    </div>

                    {/* 2. Night SOS Screen Flash */}
                    <div className="pb-4 border-b border-[var(--border-hairline)] flex flex-col gap-3">
                      <div className="flex items-center justify-between gap-2">
                        <div>
                          <h3 className="text-[14px] text-[var(--text-primary)]" style={{ fontWeight: 500 }}>
                            {en ? 'Night SOS Screen Flash' : '야간 SOS 화면 점멸'}
                          </h3>
                          <p className="text-xs text-[var(--text-secondary)] mt-0.5">
                            {en
                              ? 'High-contrast white/black SOS (··· --- ···) Morse flash'
                              : '고대비 흰색·검정 SOS(··· --- ···) 모스 부호 점멸'}
                          </p>
                        </div>
                        <span className="text-xs text-[var(--text-secondary)] shrink-0">
                          {sosActive ? (en ? 'Flashing' : '점멸 중') : en ? 'Standby' : '대기'}
                        </span>
                      </div>

                      <button
                        type="button"
                        onClick={() => setSosActive((prev) => !prev)}
                        className="w-full min-h-[48px] px-4 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-inset)] hover:bg-[var(--bg-hover)] text-[var(--text-primary)] text-xs flex items-center justify-center gap-2 transition"
                      >
                        <Sun className="w-4 h-4 text-[var(--accent)]" />
                        <span>
                          {sosActive
                            ? en
                              ? 'Stop SOS Flash'
                              : 'SOS 점멸 정지'
                            : en
                            ? 'Start Night SOS Flash'
                            : '야간 SOS 점멸 시작'}
                        </span>
                      </button>
                    </div>

                    <p className="text-[11px] text-[var(--text-secondary)] leading-relaxed">
                      {en
                        ? 'Works 100% offline in zero-signal mountain areas. Set media volume to maximum for greater outdoor range.'
                        : '통신이 완전히 끊긴 산속에서도 즉시 작동합니다. 기기 미디어 음량을 최대로 올리면 더 멀리 전달됩니다.'}
                    </p>
                  </>
                ) : !isOnline && connectionState !== 'disconnected' ? (
                  <div className="py-8 flex flex-col items-center text-center gap-2.5">
                    <WifiOff className="w-5 h-5 text-[var(--safe-caution)]" />
                    <p className="text-xs text-[var(--text-primary)] leading-relaxed">
                      {en
                        ? 'Companion Channel requires an internet connection (Emergency Whistle works offline).'
                        : '인터넷 연결 시 동행 채널을 사용할 수 있습니다 (비상 호각은 오프라인 사용 가능)'}
                    </p>
                    <button
                      type="button"
                      onClick={() => setActiveSubTab('emergency')}
                      className="mt-1 min-h-[44px] px-4 text-xs text-[var(--accent)] hover:opacity-80 transition"
                    >
                      {en ? 'Go to Emergency Whistle' : '비상 호각 탭으로 이동'}
                    </button>
                  </div>
                ) : (
                  <div className="flex flex-col gap-3.5">
                    {connectionState === 'idle' || connectionState === 'connecting' ? (
                      <>
                        <div className="grid grid-cols-2 gap-2">
                          <div className="flex flex-col gap-1 min-w-0">
                            <label className="text-[11px] text-[var(--text-secondary)]">
                              {en ? 'Channel Code (4–8)' : '채널 코드 (4~8자)'}
                            </label>
                            <input
                              type="text"
                              value={channelCode}
                              onChange={(e) => setChannelCode(sanitizeChannelCode(e.target.value))}
                              placeholder={en ? 'e.g. SAN77' : '예: SAN77'}
                              maxLength={8}
                              disabled={connectionState === 'connecting'}
                              className="w-full min-h-[44px] px-3 rounded-lg bg-[var(--bg-inset)] border border-[var(--border-hairline)] text-xs tabular-nums text-[var(--text-primary)] placeholder:text-[var(--text-tertiary)] focus:outline-none focus:border-[var(--accent)]"
                            />
                          </div>
                          <div className="flex flex-col gap-1 min-w-0">
                            <label className="text-[11px] text-[var(--text-secondary)]">
                              {en ? 'Nickname' : '닉네임'}
                            </label>
                            <input
                              type="text"
                              value={nickname}
                              onChange={(e) => {
                                const next = e.target.value.slice(0, 12);
                                setNickname(next);
                                saveNickname(next);
                              }}
                              placeholder={en ? 'Hiker' : '산행자'}
                              maxLength={12}
                              disabled={connectionState === 'connecting'}
                              className="w-full min-h-[44px] px-3 rounded-lg bg-[var(--bg-inset)] border border-[var(--border-hairline)] text-xs text-[var(--text-primary)] placeholder:text-[var(--text-tertiary)] focus:outline-none focus:border-[var(--accent)]"
                            />
                          </div>
                        </div>

                        <div className="grid grid-cols-2 gap-2">
                          <button
                            type="button"
                            disabled={connectionState === 'connecting'}
                            onClick={() => handleStartChannel('host')}
                            className="min-h-[44px] px-3 rounded-lg bg-[var(--accent)] hover:bg-[var(--accent-hover)] disabled:opacity-50 text-white btn-accent-solid text-xs transition"
                          >
                            {connectionState === 'connecting'
                              ? en
                                ? 'Connecting...'
                                : '연결 중...'
                              : en
                              ? 'Host Room'
                              : '방 열기(호스트)'}
                          </button>
                          <button
                            type="button"
                            disabled={connectionState === 'connecting'}
                            onClick={() => handleStartChannel('guest')}
                            className="min-h-[44px] px-3 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-inset)] hover:bg-[var(--bg-hover)] disabled:opacity-50 text-[var(--text-primary)] text-xs transition"
                          >
                            {en ? 'Join Room' : '참여하기'}
                          </button>
                        </div>

                        {channelError && (
                          <p className="text-xs text-[var(--safe-toxic)] leading-relaxed">
                            {channelError}
                          </p>
                        )}

                        <p className="text-[11px] text-[var(--text-secondary)] leading-relaxed pt-1 border-t border-[var(--border-hairline)]">
                          {en
                            ? 'Enter the same channel code with companions. One taps Host Room and others tap Join Room for serverless P2P messaging. Messages are not stored on any server.'
                            : '일행과 같은 채널 코드를 입력하고 한 명은 [방 열기], 다른 일행은 [참여하기]를 누르면 별도 가입 없이 P2P로 연결됩니다. 대화는 서버에 저장되지 않습니다.'}
                        </p>
                      </>
                    ) : (
                      <>
                        {/* Disconnected 1-Line Reconnect Bar */}
                        {connectionState === 'disconnected' ? (
                          <div className="pb-2.5 border-b border-[var(--border-hairline)] flex items-center justify-between gap-2 text-xs">
                            <span className="text-[var(--safe-caution)] flex items-center gap-1.5 min-w-0 truncate">
                              <WifiOff className="w-3.5 h-3.5 shrink-0" />
                              <span className="truncate">
                                {en ? `Disconnected · Code ${channelCode}` : `연결 끊김 · 코드 ${channelCode}`}
                              </span>
                            </span>
                            <div className="flex items-center gap-2 shrink-0">
                              <button
                                type="button"
                                disabled={!isOnline}
                                onClick={handleReconnect}
                                className="min-h-[36px] px-2.5 rounded-md border border-[var(--accent-border)] text-[var(--accent)] hover:bg-[var(--accent-soft)] disabled:opacity-40 text-[11px] inline-flex items-center gap-1 transition"
                              >
                                <RefreshCw className="w-3 h-3" />
                                <span>{en ? 'Reconnect' : '다시 연결'}</span>
                              </button>
                              <button
                                type="button"
                                onClick={() => handleLeaveRoom(false)}
                                className="min-h-[36px] px-1.5 text-[11px] text-[var(--text-secondary)] hover:text-[var(--text-primary)] transition"
                              >
                                {en ? 'Leave' : '방 나가기'}
                              </button>
                            </div>
                          </div>
                        ) : (
                          /* Connected Status Bar + 1-Line Peer Summary Caption */
                          <div className="border-b border-[var(--border-hairline)] flex flex-col">
                            <div className="pb-2 flex items-center justify-between gap-2 text-xs">
                              <div className="flex items-center gap-2 min-w-0">
                                <Radio className="w-3.5 h-3.5 text-[var(--accent)] shrink-0" />
                                <span className="text-[var(--text-primary)] tabular-nums truncate">
                                  {en
                                    ? `Code ${channelCode} · ${connectionState === 'host' ? 'Host' : 'Guest'}`
                                    : `코드 ${channelCode} · ${connectionState === 'host' ? '호스트' : '참여자'}`}
                                </span>
                              </div>
                              <button
                                type="button"
                                onClick={() => handleLeaveRoom(false)}
                                className="min-h-[36px] px-2 text-[11px] text-[var(--safe-toxic)] hover:opacity-80 shrink-0 transition"
                              >
                                {en ? 'Leave' : '방 나가기'}
                              </button>
                            </div>
                            <div className="py-1.5 border-t border-[var(--border-hairline)] flex items-center justify-between gap-2 text-[11px] text-[var(--text-secondary)]">
                              <span className="truncate">
                                {en ? 'Connected' : '연결됨'} ·{' '}
                                {peerNames.length > 0
                                  ? peerNames.join(', ')
                                  : en
                                  ? 'Waiting for peer'
                                  : '상대방 대기 중'}
                              </span>
                              <span className="tabular-nums shrink-0 whitespace-nowrap">
                                {en ? `${connectedPeerCount + 1} in room` : `참여 ${connectedPeerCount + 1}명`}
                              </span>
                            </div>
                          </div>
                        )}

                        {/* Ping, GPS Location & Voice PTT Controls */}
                        <div className="grid grid-cols-3 gap-1.5">
                          <button
                            type="button"
                            disabled={!isChannelLive}
                            onClick={handleSendPing}
                            className="min-h-[44px] px-2 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-inset)] hover:bg-[var(--bg-hover)] disabled:opacity-40 text-[var(--text-primary)] text-[11px] flex items-center justify-center gap-1 transition"
                          >
                            <Bell className="w-3.5 h-3.5 text-[var(--accent)] shrink-0" />
                            <span className="truncate">{en ? 'Ping' : '호출음'}</span>
                          </button>
                          <button
                            type="button"
                            disabled={!isChannelLive || locatingGps}
                            onClick={handleSendLocation}
                            className="min-h-[44px] px-2 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-inset)] hover:bg-[var(--bg-hover)] disabled:opacity-40 text-[var(--text-primary)] text-[11px] flex items-center justify-center gap-1 transition"
                          >
                            <MapPin className="w-3.5 h-3.5 text-[var(--accent)] shrink-0" />
                            <span className="truncate">
                              {locatingGps
                                ? en
                                  ? 'Locating'
                                  : '측정 중'
                                : en
                                ? 'Send GPS'
                                : '위치 전송'}
                            </span>
                          </button>
                          <button
                            type="button"
                            disabled={!isChannelLive}
                            onClick={handleToggleVoicePtt}
                            className={`min-h-[44px] px-2 rounded-lg border text-[11px] disabled:opacity-40 flex items-center justify-center gap-1 transition ${
                              voiceActive
                                ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)]'
                                : 'border-[var(--border-hairline)] bg-[var(--bg-inset)] hover:bg-[var(--bg-hover)] text-[var(--text-primary)]'
                            }`}
                          >
                            {voiceActive ? (
                              <>
                                <MicOff className="w-3.5 h-3.5 shrink-0" />
                                <span className="truncate">{en ? 'Mute PTT' : '무전 끄기'}</span>
                              </>
                            ) : (
                              <>
                                <Mic className="w-3.5 h-3.5 text-[var(--accent)] shrink-0" />
                                <span className="truncate">{en ? 'Voice PTT' : '음성 무전'}</span>
                              </>
                            )}
                          </button>
                        </div>

                        {voiceNotice && (
                          <p className="text-[11px] text-[var(--text-secondary)]">{voiceNotice}</p>
                        )}
                        {gpsNotice && (
                          <p className="text-[11px] text-[var(--safe-caution)]">{gpsNotice}</p>
                        )}

                        {/* 1-Tap Recent Result Share */}
                        {isChannelLive && recentResultSummary && (
                          <button
                            type="button"
                            onClick={() =>
                              handleSendChat(
                                en
                                  ? `[Scan Share] ${recentResultSummary}`
                                  : `[판별 공유] ${recentResultSummary}`
                              )
                            }
                            className="w-full min-h-[44px] px-3 rounded-lg border border-[var(--border-hairline)] hover:bg-[var(--bg-hover)] text-xs text-[var(--accent)] flex items-center justify-between gap-2 transition"
                          >
                            <span className="flex items-center gap-1.5 min-w-0 truncate">
                              <Share2 className="w-3.5 h-3.5 shrink-0" />
                              <span className="truncate">
                                {en
                                  ? `Share latest: ${recentResultSummary}`
                                  : `최근 판별 1줄 공유: ${recentResultSummary}`}
                              </span>
                            </span>
                            <span className="shrink-0">{en ? 'Send' : '전송'}</span>
                          </button>
                        )}

                        {/* In-Memory Chat Feed */}
                        <div
                          ref={chatScrollRef}
                          className="h-44 overflow-y-auto border-y border-[var(--border-hairline)] divide-y divide-[var(--border-hairline)] text-xs"
                        >
                          {messages.length === 0 ? (
                            <div className="h-full flex items-center justify-center text-[11px] text-[var(--text-tertiary)]">
                              {en
                                ? 'Exchange short messages & GPS coordinates with companions.'
                                : '연결된 일행과 짧은 메시지·좌표를 주고받을 수 있습니다.'}
                            </div>
                          ) : (
                            messages.map((m) => (
                              <div key={m.id} className="py-2 px-1 flex flex-col gap-0.5">
                                <div className="flex items-center justify-between gap-2 text-[11px]">
                                  <span
                                    className={
                                      m.kind === 'ping' || m.kind === 'location'
                                        ? 'text-[var(--accent)]'
                                        : m.kind === 'system'
                                        ? 'text-[var(--text-tertiary)]'
                                        : 'text-[var(--text-primary)]'
                                    }
                                    style={{ fontWeight: m.kind === 'system' ? 400 : 500 }}
                                  >
                                    {m.sender}
                                  </span>
                                  <span className="tabular-nums text-[var(--text-tertiary)] shrink-0">
                                    {m.time}
                                  </span>
                                </div>
                                {m.kind === 'location' && m.coords ? (
                                  <div className="flex items-center justify-between gap-2 flex-wrap">
                                    <span className="tabular-nums text-[var(--text-primary)] text-[11px]">
                                      {m.coords.lat}, {m.coords.lng}
                                      {m.coords.accuracyM ? ` (±${m.coords.accuracyM}m)` : ''}
                                    </span>
                                    <a
                                      href={`https://maps.google.com/?q=${m.coords.lat},${m.coords.lng}`}
                                      target="_blank"
                                      rel="noopener noreferrer"
                                      className="text-[11px] text-[var(--accent)] hover:opacity-80 inline-flex items-center gap-1 transition shrink-0"
                                    >
                                      <span>{en ? 'View on Map' : '지도에서 보기'}</span>
                                      <ExternalLink className="w-3 h-3" />
                                    </a>
                                  </div>
                                ) : (
                                  <p className="text-[var(--text-secondary)] break-words leading-snug">
                                    {m.text}
                                  </p>
                                )}
                              </div>
                            ))
                          )}
                        </div>

                        {/* Chat Input Row */}
                        <div className="flex items-center gap-2">
                          <input
                            type="text"
                            disabled={!isChannelLive}
                            value={chatDraft}
                            onChange={(e) => setChatDraft(e.target.value.slice(0, 220))}
                            onKeyDown={(e) => {
                              if (e.key === 'Enter') handleSendChat();
                            }}
                            placeholder={
                              isChannelLive
                                ? en
                                  ? 'Type a short message'
                                  : '짧은 메시지 입력'
                                : en
                                ? 'Reconnect to send'
                                : '다시 연결 후 전송 가능'
                            }
                            className="flex-1 min-w-0 min-h-[44px] px-3 rounded-lg bg-[var(--bg-inset)] border border-[var(--border-hairline)] disabled:opacity-50 text-xs text-[var(--text-primary)] placeholder:text-[var(--text-tertiary)] focus:outline-none focus:border-[var(--accent)]"
                          />
                          <button
                            type="button"
                            disabled={!isChannelLive || !chatDraft.trim()}
                            onClick={() => handleSendChat()}
                            className="min-h-[44px] min-w-[56px] px-3 rounded-lg bg-[var(--accent)] hover:bg-[var(--accent-hover)] disabled:opacity-40 text-white btn-accent-solid text-xs inline-flex items-center justify-center gap-1 shrink-0 transition"
                          >
                            <Send className="w-3.5 h-3.5" />
                            <span>{en ? 'Send' : '전송'}</span>
                          </button>
                        </div>
                      </>
                    )}
                  </div>
                )}
              </div>

              {/* Collapsible Offline Emergency 3-Step Guide (Default: Collapsed) */}
              <div className="border-t border-[var(--border-hairline)] shrink-0">
                <button
                  type="button"
                  onClick={() => setEmergencyStepsOpen((prev) => !prev)}
                  aria-expanded={emergencyStepsOpen}
                  className="w-full min-h-[44px] px-4 py-2.5 flex items-center justify-between gap-2 text-left hover:bg-[var(--bg-hover)] transition"
                >
                  <span className="text-xs text-[var(--text-primary)]" style={{ fontWeight: 500 }}>
                    {en ? 'Emergency 3-Step Guide' : '비상 대응 3단계'}
                  </span>
                  <span className="flex items-center gap-1.5 text-[11px] text-[var(--text-secondary)] shrink-0">
                    <span>{en ? 'Offline 3 Rules' : '오프라인 3원칙'}</span>
                    <ChevronRight
                      className={`w-3.5 h-3.5 transition-transform ${
                        emergencyStepsOpen ? 'rotate-90' : ''
                      }`}
                    />
                  </span>
                </button>
                {emergencyStepsOpen && (
                  <div className="px-4 pb-3.5 pt-2 border-t border-[var(--border-hairline)] bg-[var(--bg-inset)] flex flex-col gap-1.5 text-[11px] text-[var(--text-secondary)] leading-relaxed animate-fadeIn">
                    {en ? (
                      <>
                        <p>1. Lost or injured: Stop moving, stay warm, and signal your location with SOS whistle/flash.</p>
                        <p>2. Suspected toxic ingestion: Do not induce vomiting; call 119 immediately and seek medical care.</p>
                        <p>3. Bring specimen data: Present remaining plant material or Archive/Card View photos to doctors.</p>
                      </>
                    ) : (
                      <>
                        <p>1. 길 잃음·부상: 이동을 멈추고 보온을 유지하며 SOS 호각/점멸로 위치 알리기</p>
                        <p>2. 독초·독버섯 오식 의심: 무리하게 구토를 유도하지 말고 즉시 119 연락 및 의료기관 이동</p>
                        <p>3. 판별 자료 지참: 남은 식물체 또는 [내 도감]/[카드 뷰] 사진을 의료진에게 제시</p>
                      </>
                    )}
                  </div>
                )}
              </div>
            </div>
          </div>
        )}
      </>
    );
  }
);

CompanionSafetyModal.displayName = 'CompanionSafetyModal';

export default CompanionSafetyModal;
