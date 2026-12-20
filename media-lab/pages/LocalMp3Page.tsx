import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  ArrowDown,
  ArrowUp,
  Check,
  Disc3,
  Pause,
  Pencil,
  Play,
  Plus,
  Search,
  SkipBack,
  SkipForward,
  Trash2,
  Upload,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { useMediaLab } from '../context/MediaLabContext';
import {
  formatBytes,
  hasValidMp3HeaderBytes,
  validateMp3FileMetadata,
} from '../utils/mp3Validation';
import { estimateStorageUsage, getMp3TrackBlob } from '../utils/mp3Db';
import { createId } from '../utils/storage';
import { formatClock } from '../utils/timer';

export const LocalMp3Page: React.FC = () => {
  const {
    mp3Tracks,
    mp3Playlists,
    mp3LoadedFromDb,
    mp3LoadError,
    addMp3Track,
    removeMp3Track,
    reorderMp3Track,
    addMp3Playlist,
    renameMp3Playlist,
    deleteMp3Playlist,
    recordTestResult,
    pushToast,
  } = useMediaLab();

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const currentObjectUrlRef = useRef<string | null>(null);

  const [selectedPlaylistId, setSelectedPlaylistId] = useState<string>(
    () => mp3Playlists[0]?.id || 'mp3_pl_default'
  );
  const [newPlaylistName, setNewPlaylistName] = useState('');
  const [renamingPlaylistId, setRenamingPlaylistId] = useState<string | null>(null);
  const [renameDraft, setRenameDraft] = useState('');
  const [search, setSearch] = useState('');
  const [importing, setImporting] = useState(false);
  const [importError, setImportError] = useState<string | null>(null);
  const [storageInfo, setStorageInfo] = useState<{ supported: boolean; usageBytes: number; quotaBytes: number }>({
    supported: false,
    usageBytes: 0,
    quotaBytes: 0,
  });

  // Playback state (native HTMLAudioElement)
  const [activeTrackId, setActiveTrackId] = useState<string | null>(null);
  const [isPlaying, setIsPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [volume, setVolume] = useState(0.8);
  const [muted, setMuted] = useState(false);
  const [audioError, setAudioError] = useState<string | null>(null);

  const refreshQuota = () => {
    void estimateStorageUsage().then(setStorageInfo);
  };

  useEffect(() => {
    refreshQuota();
    return () => {
      if (currentObjectUrlRef.current) {
        URL.revokeObjectURL(currentObjectUrlRef.current);
        currentObjectUrlRef.current = null;
      }
    };
  }, []);

  useEffect(() => {
    if (!mp3Playlists.some((p) => p.id === selectedPlaylistId) && mp3Playlists[0]) {
      setSelectedPlaylistId(mp3Playlists[0].id);
    }
  }, [mp3Playlists, selectedPlaylistId]);

  const playlistTracks = useMemo(() => {
    const q = search.trim().toLowerCase();
    return mp3Tracks
      .filter((t) => t.playlistId === selectedPlaylistId)
      .filter((t) => (!q ? true : t.name.toLowerCase().includes(q)))
      .sort((a, b) => a.order - b.order);
  }, [mp3Tracks, selectedPlaylistId, search]);

  const activeTrack = useMemo(
    () => mp3Tracks.find((t) => t.id === activeTrackId) ?? null,
    [mp3Tracks, activeTrackId]
  );

  const loadAndPlayTrack = async (trackId: string, autoPlay = true) => {
    setAudioError(null);
    try {
      const blob = await getMp3TrackBlob(trackId);
      if (!blob) {
        setAudioError('ไม่พบข้อมูลไฟล์เสียงนี้ใน IndexedDB (อาจถูกลบหรือเบราว์เซอร์ล้างข้อมูล)');
        return;
      }
      if (currentObjectUrlRef.current) {
        URL.revokeObjectURL(currentObjectUrlRef.current);
      }
      const objectUrl = URL.createObjectURL(blob);
      currentObjectUrlRef.current = objectUrl;
      setActiveTrackId(trackId);
      const audio = audioRef.current;
      if (!audio) return;
      audio.src = objectUrl;
      audio.volume = volume;
      audio.muted = muted;
      audio.load();
      if (autoPlay) {
        await audio.play();
        setIsPlaying(true);
        recordTestResult('mp3_playback', 'passed', 'เล่นไฟล์ MP3 จาก IndexedDB ผ่าน HTMLAudioElement สำเร็จ', {
          verified: true,
        });
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'ไม่สามารถเล่นไฟล์ MP3 นี้ได้ (ไฟล์อาจเสียหาย)';
      setAudioError(msg);
      setIsPlaying(false);
      recordTestResult('mp3_playback', 'failed', 'เล่นไฟล์ MP3 ไม่สำเร็จ', {
        errorInfo: msg,
        verified: true,
      });
    }
  };

  const handleTogglePlay = async () => {
    const audio = audioRef.current;
    if (!audio) return;
    if (!activeTrackId) {
      if (playlistTracks[0]) {
        await loadAndPlayTrack(playlistTracks[0].id, true);
      }
      return;
    }
    try {
      if (audio.paused) {
        await audio.play();
        setIsPlaying(true);
      } else {
        audio.pause();
        setIsPlaying(false);
      }
    } catch (err) {
      setAudioError(err instanceof Error ? err.message : 'เบราว์เซอร์ไม่อนุญาตให้เล่นเสียง');
    }
  };

  const handleStepTrack = (delta: -1 | 1) => {
    if (playlistTracks.length === 0) return;
    const idx = playlistTracks.findIndex((t) => t.id === activeTrackId);
    const nextIdx = idx === -1 ? 0 : (idx + delta + playlistTracks.length) % playlistTracks.length;
    void loadAndPlayTrack(playlistTracks[nextIdx].id, true);
  };

  const handleFilesSelected = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []);
    e.target.value = '';
    if (files.length === 0) return;

    setImportError(null);
    setImporting(true);
    let importedCount = 0;
    const errors: string[] = [];

    try {
      let maxOrder = mp3Tracks
        .filter((t) => t.playlistId === selectedPlaylistId)
        .reduce((m, t) => Math.max(m, t.order), -1);

      for (const file of files) {
        const metaCheck = validateMp3FileMetadata({
          name: file.name,
          size: file.size,
          type: file.type,
        });
        if (!metaCheck.valid) {
          errors.push(metaCheck.error || `ไฟล์ "${file.name}" ไม่ผ่านการตรวจสอบ`);
          continue;
        }

        const headerSlice = new Uint8Array(await file.slice(0, 16).arrayBuffer());
        if (!hasValidMp3HeaderBytes(headerSlice)) {
          errors.push(`ไฟล์ "${file.name}" ไม่มีหัวไฟล์ MP3 ที่ถูกต้อง (อาจเสียหายหรือเปลี่ยนนามสกุล)`);
          continue;
        }

        maxOrder += 1;
        const res = await addMp3Track(
          {
            id: createId('mp3'),
            name: file.name.replace(/\.mp3$/i, '').slice(0, 120),
            sizeBytes: file.size,
            mimeType: file.type || 'audio/mpeg',
            playlistId: selectedPlaylistId,
            order: maxOrder,
            dateAdded: new Date().toISOString(),
          },
          file
        );
        if (res.ok) importedCount += 1;
        else errors.push(res.error || `บันทึก "${file.name}" ไม่สำเร็จ`);
      }

      refreshQuota();
      if (importedCount > 0) {
        pushToast(`นำเข้าไฟล์ MP3 สำเร็จ ${importedCount} เพลง (เก็บใน IndexedDB)`, 'success');
      }
      if (errors.length > 0) {
        setImportError(errors.join(' · '));
      }
    } finally {
      setImporting(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
        <div className="space-y-1">
          <p className="text-xs font-medium text-[#8B6B52]">MP3: เล่นไฟล์เสียงในเครื่อง (แยกจาก YouTube โดยสิ้นเชิง)</p>
          <h1 className="text-2xl font-semibold text-[#302820]">เครื่องเล่นเพลง MP3 ในเครื่อง (Mode C)</h1>
          <p className="text-sm text-[#87796C]">
            ใช้ HTMLAudioElement และ IndexedDB เก็บไฟล์ Blob สูงสุด 25 MB/เพลง ไม่แปลงหรือดึงเสียงจาก YouTube
          </p>
        </div>

        <div>
          <input
            ref={fileInputRef}
            type="file"
            accept=".mp3,audio/mpeg"
            multiple
            onChange={(e) => void handleFilesSelected(e)}
            className="hidden"
          />
          <button
            type="button"
            disabled={importing}
            onClick={() => fileInputRef.current?.click()}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-[#8B6B52] text-white text-sm font-medium hover:bg-[#74563F] disabled:opacity-60 whitespace-nowrap"
          >
            <Upload className="w-4 h-4" />
            {importing ? 'กำลังนำเข้า...' : 'นำเข้าไฟล์ MP3'}
          </button>
        </div>
      </div>

      {/* Native hidden audio element strictly for USER-IMPORTED local MP3 files */}
      <audio
        ref={audioRef}
        onTimeUpdate={(e) => setCurrentTime(e.currentTarget.currentTime)}
        onLoadedMetadata={(e) => setDuration(e.currentTarget.duration || 0)}
        onEnded={() => {
          setIsPlaying(false);
          if (playlistTracks.length > 1) {
            handleStepTrack(1);
          }
        }}
        onError={() => {
          setAudioError('ไฟล์ MP3 นี้เสียหายหรือไม่สามารถถอดรหัสเสียงได้ในเบราว์เซอร์นี้');
          setIsPlaying(false);
        }}
      />

      {(importError || mp3LoadError) && (
        <div className="p-3.5 rounded-xl bg-[#F9ECEA] border border-[#E6C5C1] text-xs text-[#7A322C] flex items-start gap-2">
          <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
          <span>{importError || mp3LoadError}</span>
        </div>
      )}

      {/* Storage Quota Strip */}
      <div className="bg-white border border-[#E0D7CB] rounded-xl px-4 py-3 flex flex-wrap items-center justify-between gap-2 text-xs text-[#87796C]">
        <span>
          สถานะ IndexedDB:{' '}
          <strong className="text-[#302820] font-medium">
            {mp3LoadedFromDb ? `พร้อมใช้งาน (โหลดแล้ว ${mp3Tracks.length} เพลง)` : 'กำลังโหลด...'}
          </strong>
        </span>
        {storageInfo.supported && (
          <span className="font-mono tabular-nums">
            พื้นที่เบราว์เซอร์: {formatBytes(storageInfo.usageBytes)} / {formatBytes(storageInfo.quotaBytes)}
          </span>
        )}
      </div>

      {/* Audio Player Deck */}
      <section className="bg-white border border-[#E0D7CB] rounded-2xl p-6 space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-11 h-11 rounded-xl bg-[#EBE4DA] text-[#8B6B52] flex items-center justify-center shrink-0">
              <Disc3 className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <p className="text-xs text-[#8B6B52] font-medium">Local MP3 Audio</p>
              <h2 className="text-base font-semibold text-[#302820] truncate">
                {activeTrack ? activeTrack.name : 'ยังไม่ได้เลือกเพลง'}
              </h2>
              <p className="text-xs text-[#87796C] tabular-nums">
                {activeTrack ? formatBytes(activeTrack.sizeBytes) : 'นำเข้าหรือเลือกเพลงจากรายการด้านล่าง'}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => handleStepTrack(-1)}
              aria-label="เพลงก่อนหน้า"
              className="p-2 rounded-lg border border-[#D9CFC2] hover:bg-[#FAF7F2]"
            >
              <SkipBack className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => void handleTogglePlay()}
              aria-label={isPlaying ? 'หยุดชั่วคราว' : 'เล่นเพลง MP3'}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-[#8B6B52] text-white text-sm font-medium hover:bg-[#74563F]"
            >
              {isPlaying ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4" />}
              {isPlaying ? 'หยุด' : 'เล่น'}
            </button>
            <button
              type="button"
              onClick={() => handleStepTrack(1)}
              aria-label="เพลงถัดไป"
              className="p-2 rounded-lg border border-[#D9CFC2] hover:bg-[#FAF7F2]"
            >
              <SkipForward className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Seek Bar */}
        <div className="space-y-1.5">
          <input
            type="range"
            min={0}
            max={Math.max(1, duration)}
            step={0.1}
            value={Math.min(currentTime, Math.max(1, duration))}
            onChange={(e) => {
              const t = Number(e.target.value);
              if (audioRef.current) audioRef.current.currentTime = t;
              setCurrentTime(t);
            }}
            aria-label="เลื่อนเวลาเพลง MP3"
            className="w-full accent-[#8B6B52]"
          />
          <div className="flex items-center justify-between text-xs font-mono text-[#87796C] tabular-nums">
            <span>{formatClock(currentTime)}</span>
            <span>{formatClock(duration)}</span>
          </div>
        </div>

        {/* Volume */}
        <div className="flex items-center gap-3 pt-2 border-t border-[#F0EAE0]">
          <button
            type="button"
            onClick={() => {
              const next = !muted;
              setMuted(next);
              if (audioRef.current) audioRef.current.muted = next;
              recordTestResult('mp3_volume', 'passed', 'ทดสอบปุ่มปิด/เปิดเสียง (Mute) ของ MP3 สำเร็จ', {
                verified: true,
              });
            }}
            aria-label={muted ? 'เปิดเสียง MP3' : 'ปิดเสียง MP3'}
            className="p-1.5 rounded-lg border border-[#E0D7CB] text-[#6A5D52] hover:bg-[#FAF7F2]"
          >
            {muted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
          </button>
          <input
            type="range"
            min={0}
            max={1}
            step={0.05}
            value={volume}
            onChange={(e) => {
              const v = Number(e.target.value);
              setVolume(v);
              if (audioRef.current) audioRef.current.volume = v;
              recordTestResult('mp3_volume', 'passed', `ปรับระดับเสียง MP3 เป็น ${Math.round(v * 100)}% สำเร็จ`, {
                verified: true,
              });
            }}
            aria-label="ระดับเสียงเพลง MP3"
            className="w-40 accent-[#8B6B52]"
          />
          <span className="text-xs font-mono text-[#87796C] tabular-nums">{Math.round(volume * 100)}%</span>
        </div>

        {audioError && <p className="text-xs text-[#9B4B44]">{audioError}</p>}
      </section>

      {/* Playlists & Tracklist */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        <aside className="lg:col-span-4 bg-white border border-[#E0D7CB] rounded-2xl p-5 space-y-4">
          <h3 className="text-sm font-semibold text-[#302820]">เพลย์ลิสต์ MP3 ในเครื่อง</h3>
          <div className="flex gap-2">
            <input
              type="text"
              value={newPlaylistName}
              onChange={(e) => setNewPlaylistName(e.target.value)}
              placeholder="สร้างเพลย์ลิสต์ใหม่"
              className="flex-1 px-3 py-2 rounded-lg border border-[#E0D7CB] text-xs"
            />
            <button
              type="button"
              onClick={() => {
                const res = addMp3Playlist(newPlaylistName);
                if (res.ok && res.id) {
                  setSelectedPlaylistId(res.id);
                  setNewPlaylistName('');
                } else {
                  pushToast(res.error || 'สร้างเพลย์ลิสต์ไม่สำเร็จ', 'error');
                }
              }}
              aria-label="เพิ่มเพลย์ลิสต์ MP3"
              className="px-3 py-2 rounded-lg bg-[#EBE4DA] text-[#302820] hover:bg-[#E0D7CB]"
            >
              <Plus className="w-4 h-4" />
            </button>
          </div>
          <ul className="space-y-1">
            {mp3Playlists.map((pl) => {
              const count = mp3Tracks.filter((t) => t.playlistId === pl.id).length;
              const active = pl.id === selectedPlaylistId;
              return (
                <li
                  key={pl.id}
                  className={`flex items-center justify-between gap-2 px-3 py-2 rounded-lg text-sm ${
                    active ? 'bg-[#EBE4DA] text-[#302820] font-medium' : 'hover:bg-[#FAF7F2] text-[#6A5D52]'
                  }`}
                >
                  {renamingPlaylistId === pl.id ? (
                    <div className="flex items-center gap-1 flex-1 min-w-0">
                      <input
                        type="text"
                        value={renameDraft}
                        onChange={(e) => setRenameDraft(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter' && renameDraft.trim()) {
                            renameMp3Playlist(pl.id, renameDraft);
                            setRenamingPlaylistId(null);
                          } else if (e.key === 'Escape') {
                            setRenamingPlaylistId(null);
                          }
                        }}
                        aria-label="แก้ไขชื่อเพลย์ลิสต์"
                        className="flex-1 min-w-0 px-2 py-1 rounded border border-[#D9CFC2] bg-white text-xs text-[#302820]"
                        autoFocus
                      />
                      <button
                        type="button"
                        onClick={() => {
                          if (renameDraft.trim()) renameMp3Playlist(pl.id, renameDraft);
                          setRenamingPlaylistId(null);
                        }}
                        aria-label="บันทึกชื่อเพลย์ลิสต์"
                        className="p-1 text-[#4F7259] hover:text-[#35553E]"
                      >
                        <Check className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setRenamingPlaylistId(null)}
                        aria-label="ยกเลิกแก้ไขชื่อ"
                        className="p-1 text-[#87796C] hover:text-[#302820]"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ) : (
                    <>
                      <button
                        type="button"
                        onClick={() => setSelectedPlaylistId(pl.id)}
                        className="flex-1 text-left truncate"
                      >
                        {pl.name} <span className="text-xs text-[#87796C] tabular-nums">({count})</span>
                      </button>
                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          onClick={() => {
                            setRenamingPlaylistId(pl.id);
                            setRenameDraft(pl.name);
                          }}
                          aria-label={`เปลี่ยนชื่อ ${pl.name}`}
                          className="p-1 text-[#87796C] hover:text-[#302820]"
                        >
                          <Pencil className="w-3.5 h-3.5" />
                        </button>
                        {mp3Playlists.length > 1 && (
                          <button
                            type="button"
                            onClick={() => void deleteMp3Playlist(pl.id)}
                            aria-label={`ลบเพลย์ลิสต์ ${pl.name}`}
                            className="p-1 text-[#87796C] hover:text-[#9B4B44]"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    </>
                  )}
                </li>
              );
            })}
          </ul>
        </aside>

        <section className="lg:col-span-8 bg-white border border-[#E0D7CB] rounded-2xl p-5 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <h3 className="text-sm font-semibold text-[#302820]">
              รายชื่อเพลงในเพลย์ลิสต์ ({playlistTracks.length})
            </h3>
            <div className="relative w-full sm:w-64">
              <Search className="w-3.5 h-3.5 text-[#87796C] absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="ค้นหาชื่อเพลง..."
                className="w-full pl-8 pr-3 py-1.5 rounded-lg border border-[#E0D7CB] text-xs"
              />
            </div>
          </div>

          {playlistTracks.length === 0 ? (
            <p className="text-xs text-[#87796C] text-center py-8 leading-relaxed">
              ยังไม่มีไฟล์ MP3 ในเพลย์ลิสต์นี้ กด &quot;นำเข้าไฟล์ MP3&quot; ด้านบนเพื่อเลือกไฟล์จากอุปกรณ์ของคุณ
            </p>
          ) : (
            <ul className="divide-y divide-[#F0EAE0]">
              {playlistTracks.map((track, idx) => {
                const isActive = track.id === activeTrackId;
                return (
                  <li
                    key={track.id}
                    className={`py-3 px-2 rounded-lg flex items-center justify-between gap-3 ${
                      isActive ? 'bg-[#FBF6EE]' : 'hover:bg-[#FAF7F2]'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => void loadAndPlayTrack(track.id, true)}
                      className="flex-1 text-left min-w-0"
                    >
                      <p className="text-sm font-medium text-[#302820] truncate">{track.name}</p>
                      <p className="text-xs text-[#87796C] tabular-nums">
                        {formatBytes(track.sizeBytes)} · เก็บใน IndexedDB แล้ว
                      </p>
                    </button>
                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        disabled={idx === 0}
                        onClick={() => void reorderMp3Track(track.id, 'up')}
                        aria-label={`เลื่อน ${track.name} ขึ้น`}
                        className="p-1.5 text-[#87796C] hover:text-[#302820] disabled:opacity-30"
                      >
                        <ArrowUp className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        disabled={idx === playlistTracks.length - 1}
                        onClick={() => void reorderMp3Track(track.id, 'down')}
                        aria-label={`เลื่อน ${track.name} ลง`}
                        className="p-1.5 text-[#87796C] hover:text-[#302820] disabled:opacity-30"
                      >
                        <ArrowDown className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          if (activeTrackId === track.id) {
                            audioRef.current?.pause();
                            setActiveTrackId(null);
                            setIsPlaying(false);
                          }
                          void removeMp3Track(track.id).then(refreshQuota);
                        }}
                        aria-label={`ลบเพลง ${track.name}`}
                        className="p-1.5 text-[#87796C] hover:text-[#9B4B44]"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </section>
      </div>
    </div>
  );
};
