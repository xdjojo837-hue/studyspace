import React, { useCallback, useEffect, useId, useRef, useState } from 'react';
import { AlertTriangle, ExternalLink, Pencil, RefreshCw, Youtube } from 'lucide-react';
import type { PlaybackLifecycleStatus, YouTubeEntry } from '../types';
import { PLAYBACK_STATUS_LABELS_TH } from '../types';
import {
  getSafeOrigin,
  loadYouTubeIframeApi,
  mapYouTubeErrorCodeToThai,
  type YTPlayerInstance,
} from '../services/youtubeIframeApi';
import { getOpenOnYouTubeUrl } from '../utils/youtubeUrl';
import { useMediaLab } from '../context/MediaLabContext';

interface YouTubePlayerViewProps {
  entry: YouTubeEntry | null;
  playerKey: string;
  onEditEntry?: (entry: YouTubeEntry) => void;
  contextLabel?: string;
}

/**
 * Compliant Official YouTube IFrame Player API component:
 * - Always visible (min 200x200 px, preferred >= 480x270 px)
 * - No overlays covering the iframe or standard controls
 * - No forced autoplay
 * - Single active YouTube player lock across the app
 * - Honest lifecycle state reporting (never assumes URL valid === playable)
 */
export const YouTubePlayerView: React.FC<YouTubePlayerViewProps> = ({
  entry,
  playerKey,
  onEditEntry,
  contextLabel,
}) => {
  const {
    claimActiveYtPlayer,
    releaseActiveYtPlayer,
    recordTestResult,
    recordYtPlaybackStatus,
    settings,
  } = useMediaLab();

  const mountId = useId();
  const ownerId = `${playerKey}:${mountId}`;
  const containerRef = useRef<HTMLDivElement | null>(null);
  const hostElRef = useRef<HTMLDivElement | null>(null);
  const playerRef = useRef<YTPlayerInstance | null>(null);

  const [status, setStatus] = useState<PlaybackLifecycleStatus>('not_tested');
  const [errorCode, setErrorCode] = useState<number | undefined>(undefined);
  const [errorTitle, setErrorTitle] = useState<string | null>(null);
  const [errorDetail, setErrorDetail] = useState<string | null>(null);
  const [errorCauses, setErrorCauses] = useState<string | null>(null);
  const [eventLog, setEventLog] = useState<string[]>([]);
  const [retryCount, setRetryCount] = useState(0);
  const [dims, setDims] = useState<{ width: number; height: number }>({ width: 0, height: 0 });
  const hasPlayedOnceRef = useRef(false);

  const pushEvent = useCallback((msg: string) => {
    const time = new Date().toLocaleTimeString('th-TH', { hour12: false });
    setEventLog((prev) => [`[${time}] ${msg}`, ...prev].slice(0, 8));
  }, []);

  // Measure real rendered viewport dimensions to enforce >= 200x200 px policy
  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const update = () => {
      const rect = el.getBoundingClientRect();
      setDims({ width: Math.round(rect.width), height: Math.round(rect.height) });
    };
    update();
    const ro = new ResizeObserver(update);
    ro.observe(el);
    return () => ro.disconnect();
  }, [entry?.id]);

  // Mount / destroy official YouTube IFrame player instance cleanly
  useEffect(() => {
    if (!entry) {
      if (playerRef.current) {
        try {
          playerRef.current.destroy();
        } catch {
          // Ignore destroy errors
        }
        playerRef.current = null;
      }
      releaseActiveYtPlayer(ownerId);
      setStatus('not_tested');
      setErrorTitle(null);
      setErrorDetail(null);
      setErrorCauses(null);
      setErrorCode(undefined);
      return;
    }

    let cancelled = false;
    hasPlayedOnceRef.current = false;
    setStatus('initializing');
    setErrorTitle(null);
    setErrorDetail(null);
    setErrorCauses(null);
    setErrorCode(undefined);
    setEventLog([]);
    recordYtPlaybackStatus(entry.id, 'initializing');
    pushEvent(`เริ่มโหลด IFrame API สำหรับ ${entry.contentType === 'playlist' ? 'เพลย์ลิสต์' : 'วิดีโอ'}`);

    const destroyCurrent = () => {
      if (playerRef.current) {
        try {
          playerRef.current.destroy();
        } catch {
          // Ignore destroy errors
        }
        playerRef.current = null;
      }
    };

    const mountPlayer = async () => {
      let YT: Awaited<ReturnType<typeof loadYouTubeIframeApi>>;
      try {
        YT = await loadYouTubeIframeApi();
      } catch (err) {
        if (cancelled) return;
        const msg = err instanceof Error ? err.message : 'โหลด YouTube IFrame API ไม่สำเร็จ';
        setErrorTitle('ไม่สามารถเริ่มต้นเครื่องเล่น YouTube ได้');
        setErrorDetail(msg);
        setErrorCauses('ตรวจสอบการเชื่อมต่ออินเทอร์เน็ตหรือส่วนขยายเบราว์เซอร์ที่อาจบล็อก youtube.com');
        setStatus('failed');
        recordYtPlaybackStatus(entry.id, 'failed', undefined, msg);
        pushEvent(`โหลด API ไม่สำเร็จ: ${msg}`);
        recordTestResult('yt_api_init', 'failed', 'โหลด Official YouTube IFrame API ไม่สำเร็จ', {
          errorInfo: msg,
          verified: true,
        });
        return;
      }

      if (cancelled || !hostElRef.current) return;

      recordTestResult('yt_api_init', 'passed', 'โหลด Official YouTube IFrame API (onYouTubeIframeAPIReady) สำเร็จ', {
        verified: true,
      });

      try {
        destroyCurrent();
        // Create clean inner mount div for YT.Player so React never conflicts with replaced iframe node
        hostElRef.current.innerHTML = '';
        const target = document.createElement('div');
        target.style.width = '100%';
        target.style.height = '100%';
        target.style.minHeight = '200px';
        hostElRef.current.appendChild(target);

        const origin = getSafeOrigin();
        const playerVars: Record<string, string | number | undefined> = {
          autoplay: 0, // Never force autoplay
          controls: 1, // Keep standard YouTube controls enabled
          enablejsapi: 1,
          rel: 0,
          modestbranding: 0, // Keep standard YouTube branding
          playsinline: 1,
          ...(origin ? { origin } : {}),
        };

        if (entry.contentType === 'playlist' && entry.playlistId) {
          playerVars.listType = 'playlist';
          playerVars.list = entry.playlistId;
        }

        // Only include videoId when a real video ID exists; passing videoId: undefined throws "Invalid video id" for playlists.
        const playerOptions: ConstructorParameters<typeof YT.Player>[1] = {
          width: '100%',
          height: '100%',
          playerVars,
          ...(entry.videoId ? { videoId: entry.videoId } : {}),
          events: {
            onReady: () => {
              if (cancelled) return;
              setStatus('ready');
              recordYtPlaybackStatus(entry.id, 'ready');
              pushEvent('เครื่องเล่น YouTube พร้อมใช้งาน (onReady) — รอผู้ใช้กดเล่น');

              const rect = containerRef.current?.getBoundingClientRect();
              const w = Math.round(rect?.width ?? 0);
              const h = Math.round(rect?.height ?? 0);
              if (w >= 200 && h >= 200) {
                recordTestResult(
                  'yt_player_render',
                  'passed',
                  `เครื่องเล่นแสดงขนาด ${w}×${h} px (ผ่านเกณฑ์ขั้นต่ำ 200×200 px)`,
                  { verified: true }
                );
              } else {
                recordTestResult(
                  'yt_player_render',
                  'limited',
                  `พื้นที่แสดงผล ${w}×${h} px เล็กกว่าเกณฑ์ขั้นต่ำ 200×200 px`,
                  { verified: true }
                );
              }

              if (entry.contentType === 'playlist') {
                recordTestResult(
                  'pl_player_init',
                  'passed',
                  `เริ่มต้นเครื่องเล่นเพลย์ลิสต์ (${entry.playlistId}) สำเร็จ`,
                  { verified: true }
                );
              }

              if (contextLabel === 'youtube_focus' && w >= 200 && h >= 200) {
                recordTestResult(
                  'focus_coexist',
                  'passed',
                  `เครื่องเล่น (${w}×${h} px) แสดงร่วมกับ Focus Timer ในหน้า YouTube Focus ได้จริง`,
                  { verified: true }
                );
                recordTestResult(
                  'focus_visible_player',
                  'passed',
                  'ตรวจสอบแล้วว่าเครื่องเล่น YouTube แสดงให้เห็นบนหน้าจอและไม่ถูกซ่อน',
                  { verified: true }
                );
              }
            },
            onStateChange: (ev) => {
              if (cancelled) return;
              if (ev.data === YT.PlayerState.PLAYING) {
                claimActiveYtPlayer(ownerId, () => {
                  try {
                    playerRef.current?.pauseVideo();
                  } catch {
                    // Ignore
                  }
                });
                hasPlayedOnceRef.current = true;
                setStatus('playing');
                recordYtPlaybackStatus(entry.id, 'playing');
                pushEvent('กำลังเล่นวิดีโอ (PLAYING)');
                if (entry.contentType === 'playlist') {
                  recordTestResult(
                    'pl_playback',
                    'passed',
                    'ยืนยันการเล่นภายในเพลย์ลิสต์ YouTube (PLAYING event จริง)',
                    { verified: true }
                  );
                } else {
                  recordTestResult(
                    'yt_playback',
                    'passed',
                    `ยืนยันการเล่นวิดีโอจริง (PLAYING event) สำหรับ ${entry.videoId}`,
                    { verified: true }
                  );
                }
              } else if (ev.data === YT.PlayerState.PAUSED) {
                setStatus('paused');
                recordYtPlaybackStatus(entry.id, 'paused');
                pushEvent('หยุดชั่วคราว (PAUSED)');
                if (hasPlayedOnceRef.current) {
                  recordTestResult(
                    'yt_pause_resume',
                    'passed',
                    'ตรวจจับการหยุดชั่วคราวหลังเล่นจริง (PAUSED event)',
                    { verified: true }
                  );
                }
              } else if (ev.data === YT.PlayerState.ENDED) {
                setStatus('ended');
                recordYtPlaybackStatus(entry.id, 'ended');
                pushEvent('เล่นจบแล้ว (ENDED)');
              } else if (ev.data === YT.PlayerState.BUFFERING) {
                pushEvent('กำลังโหลดข้อมูลวิดีโอ (BUFFERING)');
              }
            },
            onError: (ev) => {
              if (cancelled) return;
              const mapped = mapYouTubeErrorCodeToThai(ev.data);
              setErrorCode(ev.data);
              setErrorTitle(mapped.title);
              setErrorDetail(mapped.detail);
              setErrorCauses(mapped.possibleCauses);
              setStatus('failed');
              recordYtPlaybackStatus(entry.id, 'failed', ev.data, mapped.title);
              pushEvent(`ข้อผิดพลาด YouTube Error ${ev.data}`);
              recordTestResult(
                'yt_playback_errors',
                'passed',
                `จับเหตุการณ์ onError จริงได้แล้ว (รหัส ${ev.data}: ${mapped.title})`,
                { errorInfo: mapped.possibleCauses, verified: true }
              );
            },
          },
        };

        const player = new YT.Player(target, playerOptions);
        playerRef.current = player;
      } catch (err) {
        if (cancelled) return;
        const msg = err instanceof Error ? err.message : 'ไม่สามารถสร้างเครื่องเล่น YouTube ได้';
        setErrorTitle('ไม่สามารถเริ่มต้นเครื่องเล่น YouTube ได้');
        setErrorDetail(msg);
        setErrorCauses(
          entry.contentType === 'playlist'
            ? 'ตรวจสอบว่าลิงก์เพลย์ลิสต์เป็นสาธารณะและมีรูปแบบ ?list=... ที่ถูกต้อง'
            : 'ตรวจสอบรหัสวิดีโอ YouTube และการตั้งค่าการฝังวิดีโอ'
        );
        setStatus('failed');
        recordYtPlaybackStatus(entry.id, 'failed', undefined, msg);
        pushEvent(`สร้างเครื่องเล่นไม่สำเร็จ: ${msg}`);
        if (entry.contentType === 'playlist') {
          recordTestResult('pl_player_init', 'failed', 'สร้างเครื่องเล่นเพลย์ลิสต์ไม่สำเร็จ', {
            errorInfo: msg,
            verified: true,
          });
        } else {
          recordTestResult('yt_player_render', 'failed', 'สร้างเครื่องเล่นวิดีโอไม่สำเร็จ', {
            errorInfo: msg,
            verified: true,
          });
        }
      }
    };

    void mountPlayer();

    return () => {
      cancelled = true;
      destroyCurrent();
      releaseActiveYtPlayer(ownerId);
    };
  }, [
    entry?.id,
    entry?.normalizedUrl,
    retryCount,
    ownerId,
    contextLabel,
    claimActiveYtPlayer,
    releaseActiveYtPlayer,
    recordTestResult,
    recordYtPlaybackStatus,
    pushEvent,
  ]);

  if (!entry) {
    return (
      <div className="bg-white border border-[#E0D7CB] rounded-2xl p-8 flex flex-col items-center justify-center text-center min-h-[270px] space-y-2">
        <Youtube className="w-8 h-8 text-[#8B6B52]" />
        <p className="text-sm font-semibold text-[#302820]">ยังไม่ได้เลือกวิดีโอหรือเพลย์ลิสต์</p>
        <p className="text-xs text-[#87796C] max-w-sm">
          เพิ่มหรือเลือกรายการ YouTube จากรายการด้านข้างเพื่อแสดงเครื่องเล่นมาตรฐานของ YouTube (ไม่เล่นอัตโนมัติ)
        </p>
      </div>
    );
  }

  const tooSmall = dims.width > 0 && (dims.width < 200 || dims.height < 200);
  const openUrl = getOpenOnYouTubeUrl(entry);

  return (
    <div className="space-y-3">
      {/* Player Frame: zero overlays on top of YouTube iframe or controls */}
      <div
        ref={containerRef}
        data-testid="yt-player-frame"
        className="w-full min-w-[200px] min-h-[202px] aspect-video bg-[#1E1915] rounded-xl overflow-hidden border border-[#E0D7CB]"
      >
        {tooSmall ? (
          <div className="w-full h-full p-4 flex flex-col items-center justify-center text-center text-[#F5F1EA] space-y-2">
            <AlertTriangle className="w-6 h-6 text-[#D8B28A]" />
            <p className="text-xs font-medium">
              หน้าจอนี้แคบเกินเกณฑ์ขั้นต่ำ 200×200 px ({dims.width}×{dims.height} px)
            </p>
            <p className="text-[11px] text-[#C8BCAE]">
              ตามนโยบาย YouTube ระบบจะไม่ย่อหรือซ่อนเครื่องเล่น กรุณาขยายหน้าต่างหรือหมุนหน้าจอแนวนอน
            </p>
          </div>
        ) : (
          <div ref={hostElRef} className="w-full h-full min-h-[200px]" />
        )}
      </div>

      {/* Honest Error Panel placed BELOW player (never covering the player) */}
      {status === 'failed' && errorTitle && (
        <div className="p-4 rounded-xl bg-[#F9ECEA] border border-[#E6C5C1] space-y-2.5 text-sm">
          <div className="flex items-start gap-2.5">
            <AlertTriangle className="w-4 h-4 text-[#9B4B44] shrink-0 mt-0.5" />
            <div className="space-y-1 min-w-0">
              <p className="font-semibold text-[#7A322C]">{errorTitle}</p>
              {errorDetail && <p className="text-xs text-[#7A322C]">{errorDetail}</p>}
              {errorCauses && <p className="text-xs text-[#87796C]">{errorCauses}</p>}
              {errorCode !== undefined && (
                <p className="text-[11px] font-mono text-[#9B4B44] tabular-nums">
                  YouTube onError code: {errorCode}
                </p>
              )}
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2 pt-1">
            <button
              type="button"
              onClick={() => setRetryCount((c) => c + 1)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#8B6B52] text-white text-xs font-medium hover:bg-[#74563F]"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              ลองใหม่
            </button>
            {onEditEntry && (
              <button
                type="button"
                onClick={() => onEditEntry(entry)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#D9CFC2] bg-white text-xs font-medium text-[#302820] hover:bg-[#FAF7F2]"
              >
                <Pencil className="w-3.5 h-3.5" />
                แก้ไขลิงก์
              </button>
            )}
            <a
              href={openUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#D9CFC2] bg-white text-xs font-medium text-[#302820] hover:bg-[#FAF7F2]"
            >
              <ExternalLink className="w-3.5 h-3.5" />
              เปิดบน YouTube
            </a>
          </div>
        </div>
      )}

      {/* Unboxed Meta / Status Line */}
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[#87796C]">
        <div className="flex flex-wrap items-center gap-2 min-w-0">
          <span className="font-medium text-[#302820] truncate max-w-[320px]">{entry.title}</span>
          <span aria-hidden="true">·</span>
          <span>{PLAYBACK_STATUS_LABELS_TH[status]}</span>
          <span aria-hidden="true">·</span>
          <span className="font-mono tabular-nums">
            {dims.width}×{dims.height} px
          </span>
        </div>
        <div className="flex items-center gap-3 shrink-0">
          <button
            type="button"
            onClick={() => setRetryCount((c) => c + 1)}
            className="hover:text-[#302820] underline underline-offset-2 whitespace-nowrap"
          >
            โหลดเครื่องเล่นใหม่
          </button>
          <a
            href={openUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1 text-[#8B6B52] hover:underline whitespace-nowrap"
          >
            เปิดบน YouTube
            <ExternalLink className="w-3 h-3" />
          </a>
        </div>
      </div>

      {settings.showTechnicalEvents && eventLog.length > 0 && (
        <div className="px-3 py-2.5 rounded-lg bg-[#EBE4DA]/60 text-[11px] font-mono text-[#5B4F44] space-y-0.5 max-h-28 overflow-y-auto">
          {eventLog.map((line, i) => (
            <div key={i} className="tabular-nums">
              {line}
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
