import React, { useEffect, useRef, useState } from 'react';
import QRCode from 'qrcode';
import {
  AlertCircle,
  Check,
  CheckCircle2,
  Coffee,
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
  Search,
  Share2,
  Trash2,
  Upload,
  X,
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

// === Legacy cover URL resolver so existing Firestore docs use bundled /assets/cafe/ photos ===
export function resolveCafeImageSrc(src?: string | null, fallback = '/assets/cafe/cafe_study_corner.jpg'): string {
  if (!src) return fallback;
  if (src.startsWith('/assets/')) return src;
  if (src.startsWith('/src/assets/')) {
    if (src.includes('science')) return '/assets/cafe/cafe_journal_paper.jpg';
    if (src.includes('auth_hero')) return '/assets/cafe/cafe_table_hero.jpg';
    return '/assets/cafe/cafe_study_corner.jpg';
  }
  if (src.startsWith('https://') || src.startsWith('http://')) return src;
  return fallback;
}

// === Safe Responsive Photograph with Graceful Warm CSS Fallback ===
export const SafeImage: React.FC<{
  src: string;
  alt: string;
  fallbackSrc?: string;
  className?: string;
  containerClassName?: string;
  loading?: 'lazy' | 'eager';
  overlayClassName?: string;
}> = ({
  src,
  alt,
  fallbackSrc = '/assets/cafe/cafe_study_corner.jpg',
  className = 'w-full h-full object-cover',
  containerClassName = '',
  loading = 'lazy',
  overlayClassName,
}) => {
  const [failed, setFailed] = useState(false);
  const [currentSrc, setCurrentSrc] = useState(() => resolveCafeImageSrc(src, fallbackSrc));
  const triedFallbackRef = useRef(false);

  useEffect(() => {
    setFailed(false);
    triedFallbackRef.current = false;
    setCurrentSrc(resolveCafeImageSrc(src, fallbackSrc));
  }, [src, fallbackSrc]);

  return (
    <div className={`relative overflow-hidden bg-[#EEE7DD] ${containerClassName}`}>
      {!failed ? (
        <img
          src={currentSrc}
          alt={alt}
          loading={loading}
          decoding="async"
          referrerPolicy="no-referrer"
          onError={() => {
            if (!triedFallbackRef.current && currentSrc !== fallbackSrc) {
              triedFallbackRef.current = true;
              setCurrentSrc(fallbackSrc);
            } else {
              setFailed(true);
            }
          }}
          className={`${className} transition-opacity duration-300`}
        />
      ) : (
        <div
          role="img"
          aria-label={alt}
          className="w-full h-full flex items-center justify-center bg-gradient-to-br from-[#EEE7DD] via-[#E6DED3] to-[#D8CAB8] text-[#795B45]/55"
        >
          <Coffee className="w-8 h-8" />
        </div>
      )}
      {overlayClassName && <div className={`pointer-events-none ${overlayClassName}`} />}
    </div>
  );
};

// === Reusable Café Buttons ===
export const PrimaryButton: React.FC<
  React.ButtonHTMLAttributes<HTMLButtonElement> & { loading?: boolean }
> = ({ loading = false, disabled, className = '', children, type = 'button', ...rest }) => (
  <button
    type={type}
    disabled={disabled || loading}
    className={`cafe-press inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-[10px] bg-[#795B45] hover:bg-[#453326] text-[#FFFEFB] text-sm font-medium shadow-xs disabled:opacity-60 disabled:cursor-not-allowed whitespace-nowrap ${className}`}
    {...rest}
  >
    {loading && <Loader2 className="w-4 h-4 animate-spin shrink-0" />}
    {children}
  </button>
);

export const SecondaryButton: React.FC<React.ButtonHTMLAttributes<HTMLButtonElement>> = ({
  className = '',
  children,
  type = 'button',
  ...rest
}) => (
  <button
    type="button"
    className={`cafe-press inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-[10px] border border-[#E6DED3] bg-[#FFFEFB] hover:bg-[#EEE7DD]/65 hover:border-[#D7CCC0] text-[#342A23] text-sm font-medium disabled:opacity-60 disabled:cursor-not-allowed whitespace-nowrap ${className}`}
    {...rest}
  >
    {children}
  </button>
);

export const IconButton: React.FC<React.ButtonHTMLAttributes<HTMLButtonElement>> = ({
  className = '',
  children,
  type = 'button',
  ...rest
}) => (
  <button
    type="button"
    className={`cafe-press w-9 h-9 rounded-[10px] inline-flex items-center justify-center text-[#887A6D] hover:text-[#342A23] hover:bg-[#EEE7DD] disabled:opacity-50 disabled:cursor-not-allowed shrink-0 ${className}`}
    {...rest}
  >
    {children}
  </button>
);

// === Café Reusable Section Header ===
export const SectionHeader: React.FC<{
  title: string;
  subtitle?: string;
  action?: React.ReactNode;
  className?: string;
}> = ({ title, subtitle, action, className = '' }) => (
  <div className={`flex flex-col sm:flex-row sm:items-end justify-between gap-2.5 ${className}`}>
    <div className="min-w-0">
      <h2 className="text-lg font-semibold text-[#342A23] tracking-tight">{title}</h2>
      {subtitle && <p className="text-xs sm:text-sm text-[#887A6D] mt-0.5">{subtitle}</p>}
    </div>
    {action && <div className="shrink-0">{action}</div>}
  </div>
);

// === Calm Subject Tag (no loud badges) ===
export const SubjectBadge: React.FC<{
  name: string;
  color?: string;
  className?: string;
}> = ({ name, color = '#795B45', className = '' }) => (
  <span
    className={`inline-flex items-center gap-1.5 text-xs font-medium text-[#342A23]/85 max-w-[160px] ${className}`}
  >
    <span
      className="w-2 h-2 rounded-full shrink-0"
      style={{ backgroundColor: color }}
      aria-hidden="true"
    />
    <span className="truncate">{name}</span>
  </span>
);

// === Reusable Search Field ===
export const SearchField: React.FC<{
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  className?: string;
  ariaLabel?: string;
}> = ({ value, onChange, placeholder = 'ค้นหา...', className = '', ariaLabel }) => (
  <div className={`relative ${className}`}>
    <Search className="w-4 h-4 text-[#887A6D] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
    <input
      type="search"
      value={value}
      onChange={(e) => onChange(e.target.value)}
      placeholder={placeholder}
      aria-label={ariaLabel || placeholder}
      className="w-full pl-9 pr-8 py-2 rounded-[10px] border border-[#E6DED3] bg-[#FFFEFB] text-sm text-[#342A23] placeholder:text-[#887A6D]/70 focus:border-[#795B45] transition-colors outline-none"
    />
    {value && (
      <button
        type="button"
        onClick={() => onChange('')}
        aria-label="ล้างคำค้นหา"
        className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[#887A6D] hover:text-[#342A23]"
      >
        <X className="w-3.5 h-3.5" />
      </button>
    )}
  </div>
);

// === Form Field Wrapper ===
export const FormField: React.FC<{
  label: string;
  htmlFor?: string;
  hint?: string;
  children: React.ReactNode;
}> = ({ label, htmlFor, hint, children }) => (
  <div className="space-y-1.5">
    <label htmlFor={htmlFor} className="block text-sm font-medium text-[#342A23]">
      {label}
    </label>
    {children}
    {hint && <p className="text-xs text-[#887A6D]">{hint}</p>}
  </div>
);

// === Gentle Progress Bar ===
export const ProgressIndicator: React.FC<{
  value: number;
  label?: string;
  showPercent?: boolean;
  colorClass?: string;
  heightClass?: string;
}> = ({ value, label, showPercent = false, colorClass = 'bg-[#795B45]', heightClass = 'h-2' }) => {
  const pct = Math.max(0, Math.min(100, Math.round(value)));
  return (
    <div className="space-y-1.5">
      {(label || showPercent) && (
        <div className="flex items-center justify-between gap-2 text-xs text-[#887A6D]">
          <span>{label}</span>
          {showPercent && <span className="font-medium text-[#342A23] tabular-nums">{pct}%</span>}
        </div>
      )}
      <div
        className={`w-full rounded-full bg-[#EEE7DD] overflow-hidden ${heightClass}`}
        role="progressbar"
        aria-valuenow={pct}
        aria-valuemin={0}
        aria-valuemax={100}
      >
        <div
          className={`h-full rounded-full transition-[width] duration-500 ease-out ${colorClass}`}
          style={{ width: `${pct}%` }}
        />
      </div>
    </div>
  );
};

// === Animated Task Completion Checkbox ===
export const TaskCheckButton: React.FC<{
  checked: boolean;
  onToggle: () => void;
  ariaLabel: string;
  disabled?: boolean;
}> = ({ checked, onToggle, ariaLabel, disabled = false }) => (
  <button
    type="button"
    onClick={onToggle}
    disabled={disabled}
    aria-label={ariaLabel}
    aria-pressed={checked}
    className={`cafe-press w-5 h-5 rounded-[6px] border flex items-center justify-center shrink-0 transition-colors ${
      checked
        ? 'bg-[#71866C] border-[#71866C] text-[#FFFEFB]'
        : 'bg-[#FFFEFB] border-[#C9BCAE] hover:border-[#795B45]'
    } disabled:opacity-50`}
  >
    {checked && <Check className="w-3.5 h-3.5 stroke-[2.75] cafe-check-pop" />}
  </button>
);

// === Accessible Modal (with gentle fade & scale enter transition) ===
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
      className="cafe-backdrop-enter fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-[#342A23]/40 backdrop-blur-[2px] p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label={title}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        className={`cafe-modal-enter w-full ${maxWidth} bg-[#FFFEFB] border border-[#E6DED3] rounded-t-2xl sm:rounded-2xl shadow-[0_20px_50px_-14px_rgba(69,51,38,0.22)] max-h-[92dvh] flex flex-col overflow-hidden`}
      >
        <div className="flex items-start justify-between gap-4 px-6 py-5 border-b border-[#EEE7DD]">
          <div className="min-w-0">
            <h2 className="text-lg font-semibold text-[#342A23]">{title}</h2>
            {subtitle && <p className="text-sm text-[#887A6D] mt-0.5">{subtitle}</p>}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="ปิดหน้าต่าง"
            className="cafe-press w-9 h-9 rounded-[10px] flex items-center justify-center text-[#887A6D] hover:bg-[#F5F1EA] hover:text-[#342A23] shrink-0"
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
    <p className="text-sm text-[#887A6D] leading-relaxed mb-6">{description}</p>
    <div className="flex items-center justify-end gap-3">
      <SecondaryButton onClick={onCancel} disabled={loading}>
        ยกเลิก
      </SecondaryButton>
      <button
        type="button"
        onClick={onConfirm}
        disabled={loading}
        className={`cafe-press inline-flex items-center gap-2 px-4 py-2.5 rounded-[10px] text-sm font-medium text-[#FFFEFB] disabled:opacity-60 ${
          danger ? 'bg-[#B66D62] hover:bg-[#95544B]' : 'bg-[#795B45] hover:bg-[#453326]'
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
  <div className="flex flex-col items-center justify-center text-center py-12 px-6 border border-dashed border-[#D7CCC0] rounded-2xl bg-[#FAF6F0]">
    <div className="w-12 h-12 rounded-xl bg-[#EEE7DD] text-[#795B45] flex items-center justify-center mb-4">
      {icon}
    </div>
    <h3 className="text-base font-semibold text-[#342A23] mb-1">{title}</h3>
    <p className="text-sm text-[#887A6D] max-w-md leading-relaxed mb-5">{description}</p>
    {action}
  </div>
);

// === Loading Skeleton ===
export const LoadingRows: React.FC<{ count?: number }> = ({ count = 3 }) => (
  <div className="space-y-3" aria-busy="true" aria-label="กำลังโหลดข้อมูล">
    {Array.from({ length: count }).map((_, i) => (
      <div
        key={i}
        className="h-16 rounded-2xl bg-[#EEE7DD]/70 animate-pulse border border-[#E6DED3]/60"
      />
    ))}
  </div>
);

// === Clean Unboxed Status Text ===
export const StatusText: React.FC<{ status: SubmissionStatus }> = ({ status }) => {
  const colorMap: Record<SubmissionStatus, string> = {
    not_started: 'text-[#887A6D]',
    in_progress: 'text-[#B68B50]',
    submitted: 'text-[#71866C]',
    reviewed: 'text-[#71866C] font-semibold',
    late: 'text-[#B66D62]',
  };
  return (
    <span className={`text-xs font-medium whitespace-nowrap ${colorMap[status]}`}>
      {SUBMISSION_STATUS_LABELS_TH[status]}
    </span>
  );
};

// === Toast Container (with smooth enter transition) ===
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
          className={`cafe-toast-enter pointer-events-auto flex items-start gap-3 px-4 py-3 rounded-xl border bg-[#FFFEFB] shadow-[0_10px_28px_-8px_rgba(69,51,38,0.16)] text-sm ${
            toast.type === 'error'
              ? 'border-[#E6C5BE] text-[#8E4C42]'
              : toast.type === 'success'
              ? 'border-[#C8D7C4] text-[#4E6449]'
              : 'border-[#E6DED3] text-[#342A23]'
          }`}
        >
          {toast.type === 'error' ? (
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-[#B66D62]" />
          ) : toast.type === 'success' ? (
            <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5 text-[#71866C]" />
          ) : (
            <Info className="w-4 h-4 shrink-0 mt-0.5 text-[#795B45]" />
          )}
          <span className="flex-1 leading-snug">{toast.message}</span>
          <button
            type="button"
            onClick={() => dismissToast(toast.id)}
            aria-label="ปิดการแจ้งเตือน"
            className="text-[#887A6D] hover:text-[#342A23] shrink-0"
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
          dark: '#342A23',
          light: '#FFFEFB',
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
            title: `คำเชิญเข้ากลุ่ม ${label}`,
            text: `สแกนหรือเปิดลิงก์เพื่อเข้าร่วมกลุ่ม ${label} บน StudySpace`,
            url: value,
            files: [new File([blob], `studyspace-${code || 'invite'}.png`, { type: 'image/png' })],
          });
          return;
        }
        await navigator.share({
          title: `คำเชิญเข้ากลุ่ม ${label}`,
          text: `รหัสกลุ่ม: ${code ?? ''}`,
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
    <div className="flex flex-col items-center gap-4 p-5 bg-[#FAF6F0] rounded-2xl border border-[#E6DED3]">
      <canvas ref={canvasRef} className="rounded-xl border border-[#EEE7DD] bg-[#FFFEFB]" />
      <p className="text-xs text-[#887A6D] text-center">
        สแกนเพื่อเข้าร่วมกลุ่ม <span className="font-medium text-[#342A23]">{label}</span>
      </p>
      <div className="flex items-center gap-2">
        <SecondaryButton onClick={handleDownload} className="px-3.5 py-2 text-xs">
          <Download className="w-3.5 h-3.5" />
          ดาวน์โหลด QR
        </SecondaryButton>
        <PrimaryButton onClick={handleShare} className="px-3.5 py-2 text-xs">
          <Share2 className="w-3.5 h-3.5" />
          แชร์
        </PrimaryButton>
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
            className="flex items-center justify-between gap-3 px-3 py-2 rounded-[10px] bg-[#FAF6F0] border border-[#EEE7DD] text-sm"
          >
            <div className="flex items-center gap-2.5 min-w-0">
              <FileText className="w-4 h-4 text-[#795B45] shrink-0" />
              <div className="min-w-0">
                <p className="font-medium text-[#342A23] truncate">{item.name}</p>
                <p className="text-xs text-[#887A6D]">{getMimeLabelTh(item.mimeType)}</p>
              </div>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              {safe && (
                <a
                  href={item.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 text-xs font-medium text-[#795B45] hover:text-[#453326] hover:underline whitespace-nowrap"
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
                  className="text-[#887A6D] hover:text-[#B66D62] transition-colors"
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
      <div className="flex flex-wrap items-center justify-between gap-2">
        <label className="inline-flex items-center gap-1.5 text-sm font-medium text-[#342A23]">
          <Paperclip className="w-4 h-4 text-[#795B45]" />
          ไฟล์แนบและ Google Drive ({attachments.length}/{maxItems})
        </label>
        <div className="flex items-center gap-2">
          <button
            type="button"
            disabled={driveBusy || !canAddMore}
            onClick={() => fileInputRef.current?.click()}
            className="cafe-press inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-[10px] border border-[#D7CCC0] bg-[#FFFEFB] text-xs font-medium text-[#342A23] hover:bg-[#F5F1EA] disabled:opacity-50"
          >
            <Upload className="w-3.5 h-3.5 text-[#795B45]" />
            อัปโหลดเข้า Drive
          </button>
          <button
            type="button"
            disabled={driveBusy || !canAddMore}
            onClick={handleOpenDriveFiles}
            className="cafe-press inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-[10px] border border-[#D7CCC0] bg-[#FFFEFB] text-xs font-medium text-[#342A23] hover:bg-[#F5F1EA] disabled:opacity-50"
          >
            {driveBusy ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <HardDrive className="w-3.5 h-3.5 text-[#795B45]" />}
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

      <p className="text-xs text-[#887A6D] leading-relaxed">
        ไฟล์จะถูกเก็บใน Google Drive ของคุณโดยตรง (สิทธิ์เฉพาะไฟล์ที่ใช้กับแอป) การแนบลิงก์ไม่เปลี่ยนสิทธิ์การแชร์อัตโนมัติ กรุณาตรวจสอบสิทธิ์การเข้าถึงใน Google Drive
      </p>

      {driveFiles && driveFiles.length > 0 && (
        <div className="border border-[#E6DED3] rounded-xl p-3 bg-[#FAF6F0] space-y-1.5 max-h-44 overflow-y-auto">
          <div className="flex items-center justify-between text-xs text-[#887A6D] mb-1">
            <span>ไฟล์ใน Google Drive ที่เชื่อมกับ StudySpace</span>
            <button type="button" onClick={() => setDriveFiles(null)} className="hover:text-[#342A23]">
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
              className="w-full flex items-center justify-between gap-2 px-2.5 py-2 rounded-[10px] bg-[#FFFEFB] border border-[#EEE7DD] text-left text-xs hover:border-[#B58B68] transition-colors"
            >
              <span className="flex items-center gap-2 min-w-0">
                <FolderOpen className="w-3.5 h-3.5 text-[#795B45] shrink-0" />
                <span className="truncate font-medium text-[#342A23]">{f.name}</span>
              </span>
              <span className="text-[#887A6D] shrink-0">{getMimeLabelTh(f.mimeType)}</span>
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
              className="w-full px-3 py-2 rounded-[10px] border border-[#E6DED3] bg-[#FFFEFB] text-sm text-[#342A23] placeholder:text-[#887A6D]/70 focus:border-[#795B45] outline-none"
            />
          </div>
          <div className="sm:col-span-5">
            <input
              type="url"
              value={url}
              onChange={(e) => setUrl(e.target.value)}
              placeholder="วางลิงก์ Drive / Docs / Sheets / Slides"
              className="w-full px-3 py-2 rounded-[10px] border border-[#E6DED3] bg-[#FFFEFB] text-sm text-[#342A23] placeholder:text-[#887A6D]/70 focus:border-[#795B45] outline-none"
            />
          </div>
          <button
            type="button"
            onClick={handleAddManual}
            disabled={!url.trim()}
            className="cafe-press sm:col-span-2 inline-flex items-center justify-center gap-1 px-3 py-2 rounded-[10px] bg-[#EEE7DD] text-[#342A23] text-sm font-medium hover:bg-[#E6DED3] disabled:opacity-50"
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
