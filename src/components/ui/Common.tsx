import React, { useEffect, useRef, useState } from 'react';
import QRCode from 'qrcode';
import {
  CheckCircle2,
  Download,
  ExternalLink,
  FileText,
  FolderOpen,
  HardDrive,
  Info,
  Link2,
  Loader2,
  Paperclip,
  Plus,
  Share2,
  Trash2,
  Upload,
  X,
  AlertCircle,
} from 'lucide-react';
import type { DriveAttachment, SubmissionStatus } from '../../types';
import { SUBMISSION_STATUS_LABELS_TH } from '../../types';
import { getMimeLabelTh, isSafeHttpUrl } from '../../utils/drive';
import {
  buildAttachmentFromManualUrl,
  ensureDriveToken,
  listAppDriveFiles,
  uploadFileToGoogleDrive,
  type DriveFileItem,
} from '../../services/google-drive/driveService';
import { useApp } from '../../contexts/AppContext';

// === Accessible Modal ===
export const Modal: React.FC<{
  open: boolean;
  onClose: () => void;
  title: string;
  subtitle?: string;
  maxWidth?: string;
  children: React.ReactNode;
}> = ({ open, onClose, title, subtitle, maxWidth = 'max-w-lg', children }) => {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;
  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-[#302820]/35 backdrop-blur-[2px] p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label={title}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        className={`w-full ${maxWidth} bg-white border border-[#E0D7CB] rounded-t-2xl sm:rounded-2xl shadow-lg max-h-[92dvh] flex flex-col overflow-hidden`}
      >
        <div className="flex items-start justify-between gap-4 px-6 py-5 border-b border-[#EBE4DA]">
          <div className="min-w-0">
            <h2 className="text-lg font-semibold text-[#302820]">{title}</h2>
            {subtitle && <p className="text-sm text-[#87796C] mt-0.5">{subtitle}</p>}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="ปิดหน้าต่าง"
            className="w-9 h-9 rounded-lg flex items-center justify-center text-[#87796C] hover:bg-[#F5F1EA] hover:text-[#302820] transition-colors shrink-0"
          >
            <X className="w-5 h-5" />
          </button>
        </div>
        <div className="p-6 overflow-y-auto">{children}</div>
      </div>
    </div>
  );
};

// === Confirm Dialog (for destructive actions) ===
export const ConfirmDialog: React.FC<{
  open: boolean;
  title: string;
  description: string;
  confirmLabel?: string;
  danger?: boolean;
  loading?: boolean;
  onConfirm: () => void | Promise<void>;
  onCancel: () => void;
}> = ({
  open,
  title,
  description,
  confirmLabel = 'ยืนยัน',
  danger = true,
  loading = false,
  onConfirm,
  onCancel,
}) => (
  <Modal open={open} onClose={onCancel} title={title} maxWidth="max-w-md">
    <p className="text-sm text-[#87796C] leading-relaxed mb-6">{description}</p>
    <div className="flex items-center justify-end gap-3">
      <button
        type="button"
        onClick={onCancel}
        disabled={loading}
        className="px-4 py-2 rounded-lg border border-[#E0D7CB] text-sm font-medium text-[#302820] hover:bg-[#F5F1EA] transition-colors"
      >
        ยกเลิก
      </button>
      <button
        type="button"
        onClick={onConfirm}
        disabled={loading}
        className={`inline-flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-medium text-white transition-colors disabled:opacity-60 ${
          danger ? 'bg-[#9B4B44] hover:bg-[#823D37]' : 'bg-[#8B6B52] hover:bg-[#74563F]'
        }`}
      >
        {loading && <Loader2 className="w-4 h-4 animate-spin" />}
        {confirmLabel}
      </button>
    </div>
  </Modal>
);

// === Empty State ===
export const EmptyState: React.FC<{
  icon: React.ReactNode;
  title: string;
  description: string;
  action?: React.ReactNode;
}> = ({ icon, title, description, action }) => (
  <div className="flex flex-col items-center justify-center text-center py-12 px-6 border border-dashed border-[#D9CFC2] rounded-2xl bg-[#FAF7F2]">
    <div className="w-12 h-12 rounded-xl bg-[#EBE4DA] text-[#8B6B52] flex items-center justify-center mb-4">
      {icon}
    </div>
    <h3 className="text-base font-semibold text-[#302820] mb-1">{title}</h3>
    <p className="text-sm text-[#87796C] max-w-md leading-relaxed mb-5">{description}</p>
    {action}
  </div>
);

// === Loading Skeleton ===
export const LoadingRows: React.FC<{ count?: number }> = ({ count = 3 }) => (
  <div className="space-y-3" aria-busy="true" aria-label="กำลังโหลดข้อมูล">
    {Array.from({ length: count }).map((_, i) => (
      <div
        key={i}
        className="h-16 rounded-xl bg-[#EBE4DA]/65 animate-pulse"
      />
    ))}
  </div>
);

// === Clean Unboxed Status Text ===
export const StatusText: React.FC<{ status: SubmissionStatus }> = ({ status }) => {
  const colorMap: Record<SubmissionStatus, string> = {
    not_started: 'text-[#87796C]',
    in_progress: 'text-[#A27136]',
    submitted: 'text-[#4F7259]',
    reviewed: 'text-[#4F7259] font-semibold',
    late: 'text-[#9B4B44]',
  };
  return (
    <span className={`text-xs font-medium whitespace-nowrap ${colorMap[status]}`}>
      {SUBMISSION_STATUS_LABELS_TH[status]}
    </span>
  );
};

// === Toast Container ===
export const ToastContainer: React.FC = () => {
  const { toasts, dismissToast } = useApp();
  if (toasts.length === 0) return null;
  return (
    <div
      className="fixed bottom-20 lg:bottom-6 right-4 left-4 sm:left-auto z-50 flex flex-col gap-2 sm:w-96 pointer-events-none"
      aria-live="polite"
    >
      {toasts.map((toast) => (
        <div
          key={toast.id}
          className={`pointer-events-auto flex items-start gap-3 px-4 py-3 rounded-xl border bg-white shadow-md text-sm ${
            toast.type === 'error'
              ? 'border-[#E6C5C1] text-[#7D3A34]'
              : toast.type === 'success'
              ? 'border-[#C7DBC9] text-[#3B5A43]'
              : 'border-[#E0D7CB] text-[#302820]'
          }`}
        >
          {toast.type === 'error' ? (
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-[#9B4B44]" />
          ) : toast.type === 'success' ? (
            <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5 text-[#4F7259]" />
          ) : (
            <Info className="w-4 h-4 shrink-0 mt-0.5 text-[#8B6B52]" />
          )}
          <span className="flex-1 leading-snug">{toast.message}</span>
          <button
            type="button"
            onClick={() => dismissToast(toast.id)}
            aria-label="ปิดการแจ้งเตือน"
            className="text-[#87796C] hover:text-[#302820] shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      ))}
    </div>
  );
};

// === Browser-Generated QR Code (Zero External APIs) ===
export const QrCodePanel: React.FC<{ value: string; label: string; code?: string }> = ({
  value,
  label,
  code,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const { pushToast } = useApp();

  useEffect(() => {
    if (!canvasRef.current || !value) return;
    QRCode.toCanvas(
      canvasRef.current,
      value,
      {
        width: 220,
        margin: 2,
        color: {
          dark: '#302820',
          light: '#FFFFFF',
        },
      },
      (err) => {
        if (err) console.error('QR generation error:', err);
      }
    );
  }, [value]);

  const handleDownload = () => {
    if (!canvasRef.current) return;
    const dataUrl = canvasRef.current.toDataURL('image/png');
    const a = document.createElement('a');
    a.href = dataUrl;
    a.download = `studyspace-qr-${code || 'invite'}.png`;
    a.click();
    pushToast('ดาวน์โหลด QR Code แล้ว', 'success');
  };

  const handleShare = async () => {
    if (!canvasRef.current) return;
    try {
      if (navigator.share) {
        const blob = await new Promise<Blob | null>((resolve) =>
          canvasRef.current?.toBlob(resolve, 'image/png')
        );
        if (blob && navigator.canShare?.({ files: [new File([blob], 'qr.png', { type: 'image/png' })] })) {
          await navigator.share({
            title: `คำเชิญเข้าห้องเรียน ${label}`,
            text: `สแกนหรือเปิดลิงก์เพื่อเข้าร่วมห้องเรียน ${label} บน StudySpace`,
            url: value,
            files: [new File([blob], `studyspace-${code || 'invite'}.png`, { type: 'image/png' })],
          });
          return;
        }
        await navigator.share({
          title: `คำเชิญเข้าห้องเรียน ${label}`,
          text: `รหัสห้องเรียน: ${code ?? ''}`,
          url: value,
        });
      } else {
        await navigator.clipboard.writeText(value);
        pushToast('คัดลอกลิงก์เชิญแทนการแชร์แล้ว', 'info');
      }
    } catch {
      // User cancelled share sheet
    }
  };

  return (
    <div className="flex flex-col items-center gap-4 p-5 bg-[#FAF7F2] rounded-xl border border-[#E0D7CB]">
      <canvas ref={canvasRef} className="rounded-lg border border-[#EBE4DA] bg-white" />
      <p className="text-xs text-[#87796C] text-center">
        สแกนเพื่อเข้าร่วมห้องเรียน <span className="font-medium text-[#302820]">{label}</span>
      </p>
      <div className="flex items-center gap-2">
        <button
          type="button"
          onClick={handleDownload}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-[#D9CFC2] bg-white text-xs font-medium text-[#302820] hover:bg-[#F5F1EA] transition-colors"
        >
          <Download className="w-3.5 h-3.5" />
          ดาวน์โหลด QR
        </button>
        <button
          type="button"
          onClick={handleShare}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#8B6B52] text-white text-xs font-medium hover:bg-[#74563F] transition-colors"
        >
          <Share2 className="w-3.5 h-3.5" />
          แชร์
        </button>
      </div>
    </div>
  );
};

// === Attachment List ===
export const AttachmentList: React.FC<{
  items?: DriveAttachment[];
  onRemove?: (idx: number) => void;
}> = ({ items = [], onRemove }) => {
  if (items.length === 0) return null;
  return (
    <ul className="space-y-1.5">
      {items.map((item, idx) => {
        const safe = isSafeHttpUrl(item.url);
        return (
          <li
            key={`${item.url}-${idx}`}
            className="flex items-center justify-between gap-3 px-3 py-2 rounded-lg bg-[#FAF7F2] border border-[#EBE4DA] text-sm"
          >
            <div className="flex items-center gap-2.5 min-w-0">
              <FileText className="w-4 h-4 text-[#8B6B52] shrink-0" />
              <div className="min-w-0">
                <p className="font-medium text-[#302820] truncate">{item.name}</p>
                <p className="text-xs text-[#87796C]">{getMimeLabelTh(item.mimeType)}</p>
              </div>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              {safe && (
                <a
                  href={item.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 text-xs font-medium text-[#8B6B52] hover:underline whitespace-nowrap"
                >
                  เปิดไฟล์
                  <ExternalLink className="w-3 h-3" />
                </a>
              )}
              {onRemove && (
                <button
                  type="button"
                  onClick={() => onRemove(idx)}
                  aria-label={`ลบไฟล์แนบ ${item.name}`}
                  className="text-[#87796C] hover:text-[#9B4B44] transition-colors"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          </li>
        );
      })}
    </ul>
  );
};

// === Google Drive & Manual Link Attachment Tool ===
export const DriveAttachmentEditor: React.FC<{
  attachments: DriveAttachment[];
  onChange: (next: DriveAttachment[]) => void;
  maxItems?: number;
}> = ({ attachments, onChange, maxItems = 5 }) => {
  const { pushToast, refreshDriveStatus } = useApp();
  const [url, setUrl] = useState('');
  const [name, setName] = useState('');
  const [driveBusy, setDriveBusy] = useState(false);
  const [driveFiles, setDriveFiles] = useState<DriveFileItem[] | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const canAddMore = attachments.length < maxItems;

  const handleAddManual = () => {
    if (!canAddMore) {
      pushToast(`แนบไฟล์ได้สูงสุด ${maxItems} รายการ`, 'error');
      return;
    }
    try {
      const att = buildAttachmentFromManualUrl(url, name);
      onChange([...attachments, att]);
      setUrl('');
      setName('');
      pushToast('เพิ่มลิงก์เอกสารเรียบร้อยแล้ว', 'success');
    } catch (err) {
      pushToast(err instanceof Error ? err.message : 'ลิงก์ไม่ถูกต้อง', 'error');
    }
  };

  const handleOpenDriveFiles = async () => {
    setDriveBusy(true);
    try {
      await ensureDriveToken();
      refreshDriveStatus();
      const files = await listAppDriveFiles();
      setDriveFiles(files);
      if (files.length === 0) {
        pushToast('ยังไม่พบไฟล์ที่เชื่อมกับ StudySpace คุณสามารถอัปโหลดขึ้น Drive หรือวางลิงก์ Drive ได้เลย', 'info');
      }
    } catch (err) {
      pushToast(err instanceof Error ? err.message : 'ไม่สามารถเชื่อมต่อ Google Drive ได้', 'error');
    } finally {
      setDriveBusy(false);
    }
  };

  const handleUploadToDrive = async (file: File) => {
    if (!canAddMore) {
      pushToast(`แนบไฟล์ได้สูงสุด ${maxItems} รายการ`, 'error');
      return;
    }
    setDriveBusy(true);
    try {
      const att = await uploadFileToGoogleDrive(file);
      refreshDriveStatus();
      onChange([...attachments, att]);
      pushToast(`อัปโหลด "${att.name}" ขึ้น Google Drive ของคุณแล้ว`, 'success');
    } catch (err) {
      pushToast(err instanceof Error ? err.message : 'อัปโหลดไม่สำเร็จ', 'error');
    } finally {
      setDriveBusy(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between gap-2">
        <label className="inline-flex items-center gap-1.5 text-sm font-medium text-[#302820]">
          <Paperclip className="w-4 h-4 text-[#8B6B52]" />
          ไฟล์แนบและ Google Drive ({attachments.length}/{maxItems})
        </label>
        <div className="flex items-center gap-2">
          <button
            type="button"
            disabled={driveBusy || !canAddMore}
            onClick={() => fileInputRef.current?.click()}
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-[#D9CFC2] bg-white text-xs font-medium text-[#302820] hover:bg-[#F5F1EA] transition-colors disabled:opacity-50"
          >
            <Upload className="w-3.5 h-3.5 text-[#8B6B52]" />
            อัปโหลดเข้า Drive
          </button>
          <button
            type="button"
            disabled={driveBusy || !canAddMore}
            onClick={handleOpenDriveFiles}
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-[#D9CFC2] bg-white text-xs font-medium text-[#302820] hover:bg-[#F5F1EA] transition-colors disabled:opacity-50"
          >
            {driveBusy ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <HardDrive className="w-3.5 h-3.5 text-[#8B6B52]" />}
            เลือกจาก Drive
          </button>
          <input
            ref={fileInputRef}
            type="file"
            className="hidden"
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) void handleUploadToDrive(f);
            }}
          />
        </div>
      </div>

      <p className="text-xs text-[#87796C] leading-relaxed">
        ไฟล์จะถูกเก็บใน Google Drive ของคุณโดยตรง (สิทธิ์เฉพาะไฟล์ที่ใช้กับแอป) การแนบลิงก์ไม่เปลี่ยนสิทธิ์การแชร์อัตโนมัติ กรุณาตรวจสอบสิทธิ์การเข้าถึงใน Google Drive
      </p>

      {driveFiles && driveFiles.length > 0 && (
        <div className="border border-[#E0D7CB] rounded-xl p-3 bg-[#FAF7F2] space-y-1.5 max-h-44 overflow-y-auto">
          <div className="flex items-center justify-between text-xs text-[#87796C] mb-1">
            <span>ไฟล์ใน Google Drive ที่เชื่อมกับ StudySpace</span>
            <button type="button" onClick={() => setDriveFiles(null)} className="hover:text-[#302820]">
              ซ่อน
            </button>
          </div>
          {driveFiles.map((f) => (
            <button
              key={f.id}
              type="button"
              onClick={() => {
                if (!canAddMore) return;
                onChange([
                  ...attachments,
                  {
                    name: f.name.slice(0, 250),
                    url: f.webViewLink,
                    driveFileId: f.id,
                    mimeType: f.mimeType,
                  },
                ]);
                pushToast(`แนบ "${f.name}" แล้ว`, 'success');
              }}
              className="w-full flex items-center justify-between gap-2 px-2.5 py-2 rounded-lg bg-white border border-[#EBE4DA] text-left text-xs hover:border-[#B18B6A] transition-colors"
            >
              <span className="flex items-center gap-2 min-w-0">
                <FolderOpen className="w-3.5 h-3.5 text-[#8B6B52] shrink-0" />
                <span className="truncate font-medium text-[#302820]">{f.name}</span>
              </span>
              <span className="text-[#87796C] shrink-0">{getMimeLabelTh(f.mimeType)}</span>
            </button>
          ))}
        </div>
      )}

      {canAddMore && (
        <div className="grid grid-cols-1 sm:grid-cols-12 gap-2">
          <div className="sm:col-span-5">
            <input
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="ชื่อเอกสาร (ไม่บังคับ)"
              className="w-full px-3 py-2 rounded-lg border border-[#E0D7CB] bg-white text-sm text-[#302820] placeholder:text-[#87796C]/70 focus:border-[#8B6B52] outline-none"
            />
          </div>
          <div className="sm:col-span-5">
            <input
              type="url"
              value={url}
              onChange={(e) => setUrl(e.target.value)}
              placeholder="วางลิงก์ Drive / Docs / Sheets / Slides"
              className="w-full px-3 py-2 rounded-lg border border-[#E0D7CB] bg-white text-sm text-[#302820] placeholder:text-[#87796C]/70 focus:border-[#8B6B52] outline-none"
            />
          </div>
          <button
            type="button"
            onClick={handleAddManual}
            disabled={!url.trim()}
            className="sm:col-span-2 inline-flex items-center justify-center gap-1 px-3 py-2 rounded-lg bg-[#EBE4DA] text-[#302820] text-sm font-medium hover:bg-[#E0D7CB] transition-colors disabled:opacity-50"
          >
            <Plus className="w-4 h-4" />
            <Link2 className="w-3.5 h-3.5 sm:hidden" />
            เพิ่ม
          </button>
        </div>
      )}

      <AttachmentList
        items={attachments}
        onRemove={(idx) => onChange(attachments.filter((_, i) => i !== idx))}
      />
    </div>
  );
};
