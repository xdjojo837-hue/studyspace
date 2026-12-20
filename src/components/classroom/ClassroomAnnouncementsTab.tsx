import React, { useState } from 'react';
import { Loader2, Megaphone, MessageSquare, Pin, Plus, Send, Trash2 } from 'lucide-react';
import type {
  Announcement,
  AnnouncementComment,
  Classroom,
  ClassroomRole,
  DriveAttachment,
} from '../../types';
import { ROLE_LABELS_TH } from '../../types';
import {
  createAnnouncement,
  createComment,
  deleteAnnouncement,
  deleteComment,
  listComments,
  updateAnnouncement,
} from '../../services/firestore/academicService';
import { formatThaiDateTime } from '../../utils/thaiDate';
import {
  AttachmentList,
  ConfirmDialog,
  DriveAttachmentEditor,
  EmptyState,
  Modal,
} from '../ui/Common';
import { useApp } from '../../contexts/AppContext';
import { getThaiErrorMessage } from '../../services/firebase/config';

export const ClassroomAnnouncementsTab: React.FC<{
  classroom: Classroom;
  role: ClassroomRole;
  announcements: Announcement[];
  onRefresh: () => Promise<void>;
}> = ({ classroom, role, announcements, onRefresh }) => {
  const { user, profile, pushToast } = useApp();
  const isStaff = role === 'owner' || role === 'teacher' || role === 'admin';
  const canComment = isStaff || classroom.allowStudentComments !== false;

  const [createOpen, setCreateOpen] = useState(false);
  const [title, setTitle] = useState('');
  const [content, setContent] = useState('');
  const [pinned, setPinned] = useState(false);
  const [attachments, setAttachments] = useState<DriveAttachment[]>([]);
  const [saving, setSaving] = useState(false);

  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [commentsByAnn, setCommentsByAnn] = useState<Record<string, AnnouncementComment[]>>({});
  const [commentText, setCommentText] = useState('');
  const [replyTo, setReplyTo] = useState<AnnouncementComment | null>(null);
  const [postingComment, setPostingComment] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<Announcement | null>(null);

  const handlePublish = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !title.trim() || !content.trim()) return;
    setSaving(true);
    try {
      await createAnnouncement(
        classroom.id,
        { uid: user.uid, displayName: profile?.displayName || user.displayName || 'สมาชิก' },
        { title, content, pinned, attachments }
      );
      setCreateOpen(false);
      setTitle('');
      setContent('');
      setPinned(false);
      setAttachments([]);
      await onRefresh();
      pushToast('โพสต์ข้อความเรียบร้อยแล้ว', 'success');
    } catch (err) {
      pushToast(getThaiErrorMessage(err), 'error');
    } finally {
      setSaving(false);
    }
  };

  const toggleComments = async (annId: string) => {
    if (expandedId === annId) {
      setExpandedId(null);
      return;
    }
    setExpandedId(annId);
    setReplyTo(null);
    try {
      const list = await listComments(classroom.id, annId);
      setCommentsByAnn((prev) => ({ ...prev, [annId]: list }));
    } catch (err) {
      pushToast(getThaiErrorMessage(err), 'error');
    }
  };

  const handleAddComment = async (annId: string) => {
    if (!user || !commentText.trim()) return;
    setPostingComment(true);
    try {
      const created = await createComment(
        classroom.id,
        annId,
        {
          uid: user.uid,
          displayName: profile?.displayName || user.displayName || 'สมาชิก',
          role,
        },
        commentText,
        replyTo?.id
      );
      setCommentsByAnn((prev) => ({
        ...prev,
        [annId]: [...(prev[annId] ?? []), created],
      }));
      setCommentText('');
      setReplyTo(null);
    } catch (err) {
      pushToast(getThaiErrorMessage(err), 'error');
    } finally {
      setPostingComment(false);
    }
  };

  const handleDeleteComment = async (annId: string, commentId: string) => {
    try {
      await deleteComment(classroom.id, annId, commentId);
      setCommentsByAnn((prev) => ({
        ...prev,
        [annId]: (prev[annId] ?? []).filter((c) => c.id !== commentId),
      }));
    } catch (err) {
      pushToast(getThaiErrorMessage(err), 'error');
    }
  };

  const handleTogglePin = async (ann: Announcement) => {
    try {
      await updateAnnouncement(classroom.id, ann.id, { pinned: !ann.pinned });
      await onRefresh();
    } catch (err) {
      pushToast(getThaiErrorMessage(err), 'error');
    }
  };

  const handleDeleteAnnouncement = async () => {
    if (!deleteTarget) return;
    try {
      await deleteAnnouncement(classroom.id, deleteTarget.id);
      setDeleteTarget(null);
      await onRefresh();
      pushToast('ลบประกาศแล้ว', 'success');
    } catch (err) {
      pushToast(getThaiErrorMessage(err), 'error');
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h3 className="text-lg font-semibold text-[#342A23]">กระดานคุยและประกาศกลุ่ม</h3>
          <p className="text-xs text-[#887A6D]">พื้นที่แจ้งข่าวสารและพูดคุยแลกเปลี่ยนกับเพื่อนในกลุ่ม</p>
        </div>
        {isStaff && (
          <button
            type="button"
            onClick={() => setCreateOpen(true)}
            className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-lg bg-[#795B45] text-white text-sm font-medium hover:bg-[#453326] whitespace-nowrap"
          >
            <Plus className="w-4 h-4" />
            สร้างประกาศ
          </button>
        )}
      </div>

      {announcements.length === 0 ? (
        <EmptyState
          icon={<Megaphone className="w-6 h-6" />}
          title="ยังไม่มีโพสต์ในกระดานคุย"
          description="ใช้พื้นที่นี้แจ้งนัดหมาย แชร์สรุป หรือคุยเรื่องเรียนกับเพื่อนในกลุ่ม"
          action={
            isStaff && (
              <button
                type="button"
                onClick={() => setCreateOpen(true)}
                className="px-4 py-2 rounded-lg bg-[#795B45] text-white text-sm font-medium hover:bg-[#453326]"
              >
                โพสต์ข้อความแรก
              </button>
            )
          }
        />
      ) : (
        <div className="space-y-4">
          {announcements.map((ann) => {
            const comments = commentsByAnn[ann.id] ?? [];
            const isOpen = expandedId === ann.id;
            return (
              <article key={ann.id} className="bg-white border border-[#E6DED3] rounded-2xl p-5 space-y-4">
                <div className="flex items-start justify-between gap-4">
                  <div className="space-y-1 min-w-0">
                    <div className="flex flex-wrap items-center gap-2 text-xs text-[#887A6D] tabular-nums">
                      {ann.pinned && (
                        <span className="inline-flex items-center gap-1 font-medium text-[#795B45]">
                          <Pin className="w-3 h-3" />
                          ปักหมุด
                        </span>
                      )}
                      <span>{ann.authorName}</span>
                      <span>·</span>
                      <span>{formatThaiDateTime(ann.createdAt)}</span>
                    </div>
                    <h4 className="text-base font-semibold text-[#342A23]">{ann.title}</h4>
                  </div>
                  {isStaff && (
                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => void handleTogglePin(ann)}
                        aria-label={ann.pinned ? 'เลิกปักหมุด' : 'ปักหมุดประกาศ'}
                        className={`p-2 rounded-lg border text-xs transition-colors ${
                          ann.pinned
                            ? 'border-[#795B45] bg-[#FAF6F0] text-[#795B45]'
                            : 'border-[#E6DED3] text-[#887A6D] hover:text-[#342A23]'
                        }`}
                      >
                        <Pin className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setDeleteTarget(ann)}
                        aria-label={`ลบประกาศ ${ann.title}`}
                        className="p-2 rounded-lg border border-[#E6DED3] text-[#887A6D] hover:text-[#B66D62]"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  )}
                </div>

                <p className="text-sm text-[#6A5D52] whitespace-pre-wrap leading-relaxed">{ann.content}</p>
                <AttachmentList items={ann.attachments} />

                <div className="pt-3 border-t border-[#F5F1EA] flex items-center justify-between">
                  <button
                    type="button"
                    onClick={() => void toggleComments(ann.id)}
                    className="inline-flex items-center gap-1.5 text-xs font-medium text-[#795B45] hover:underline"
                  >
                    <MessageSquare className="w-3.5 h-3.5" />
                    {isOpen ? 'ซ่อนความคิดเห็น' : 'ดูและแสดงความคิดเห็น'}
                  </button>
                </div>

                {isOpen && (
                  <div className="pt-3 space-y-3 border-t border-[#F5F1EA]">
                    {comments.length === 0 ? (
                      <p className="text-xs text-[#887A6D]">ยังไม่มีความคิดเห็นในประกาศนี้</p>
                    ) : (
                      <ul className="space-y-2.5">
                        {comments.map((c) => (
                          <li
                            key={c.id}
                            className={`p-3 rounded-xl bg-[#FAF6F0] border border-[#EEE7DD] text-sm space-y-1 ${
                              c.replyToId ? 'ml-6' : ''
                            }`}
                          >
                            <div className="flex items-center justify-between gap-2 text-xs text-[#887A6D]">
                              <span className="font-medium text-[#342A23]">
                                {c.authorName}
                                {c.authorRole && (
                                  <span className="font-normal text-[#887A6D]">
                                    {' '}
                                    · {ROLE_LABELS_TH[c.authorRole]}
                                  </span>
                                )}
                              </span>
                              <div className="flex items-center gap-2">
                                {canComment && !c.replyToId && (
                                  <button
                                    type="button"
                                    onClick={() => setReplyTo(c)}
                                    className="text-[#795B45] hover:underline"
                                  >
                                    ตอบกลับ
                                  </button>
                                )}
                                {(c.authorId === user?.uid || isStaff) && (
                                  <button
                                    type="button"
                                    onClick={() => void handleDeleteComment(ann.id, c.id)}
                                    aria-label="ลบความคิดเห็น"
                                    className="hover:text-[#B66D62]"
                                  >
                                    <Trash2 className="w-3 h-3" />
                                  </button>
                                )}
                              </div>
                            </div>
                            <p className="text-[#342A23] whitespace-pre-wrap leading-snug">{c.content}</p>
                          </li>
                        ))}
                      </ul>
                    )}

                    {canComment ? (
                      <div className="space-y-1.5">
                        {replyTo && (
                          <div className="flex items-center justify-between text-xs text-[#795B45]">
                            <span>กำลังตอบกลับ {replyTo.authorName}</span>
                            <button type="button" onClick={() => setReplyTo(null)} className="hover:underline">
                              ยกเลิก
                            </button>
                          </div>
                        )}
                        <div className="flex gap-2">
                          <input
                            type="text"
                            value={commentText}
                            onChange={(e) => setCommentText(e.target.value)}
                            placeholder="เขียนความคิดเห็นหรือคำถาม..."
                            className="flex-1 px-3 py-2 rounded-lg border border-[#E6DED3] text-sm focus:border-[#795B45] outline-none"
                          />
                          <button
                            type="button"
                            disabled={postingComment || !commentText.trim()}
                            onClick={() => void handleAddComment(ann.id)}
                            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#795B45] text-white text-xs font-medium hover:bg-[#453326] disabled:opacity-50"
                          >
                            <Send className="w-3.5 h-3.5" />
                            ส่ง
                          </button>
                        </div>
                      </div>
                    ) : (
                      <p className="text-xs text-[#887A6D]">เจ้าของกลุ่มปิดการแสดงความคิดเห็นชั่วคราว</p>
                    )}
                  </div>
                )}
              </article>
            );
          })}
        </div>
      )}

      <Modal open={createOpen} onClose={() => setCreateOpen(false)} title="สร้างประกาศใหม่" maxWidth="max-w-xl">
        <form onSubmit={handlePublish} className="space-y-4">
          <div className="space-y-1.5">
            <label htmlFor="ann-title" className="block text-sm font-medium text-[#342A23]">
              หัวข้อประกาศ *
            </label>
            <input
              id="ann-title"
              required
              maxLength={200}
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="เช่น แจ้งเลื่อนสอบเก็บคะแนนครั้งที่ 1"
              className="w-full px-3.5 py-2.5 rounded-lg border border-[#E6DED3] text-sm focus:border-[#795B45] outline-none"
            />
          </div>
          <div className="space-y-1.5">
            <label htmlFor="ann-content" className="block text-sm font-medium text-[#342A23]">
              เนื้อหาประกาศ *
            </label>
            <textarea
              id="ann-content"
              rows={4}
              required
              maxLength={5000}
              value={content}
              onChange={(e) => setContent(e.target.value)}
              placeholder="รายละเอียดที่ต้องการแจ้งหรือพูดคุยกับเพื่อนในกลุ่ม"
              className="w-full px-3.5 py-2.5 rounded-lg border border-[#E6DED3] text-sm focus:border-[#795B45] outline-none resize-none"
            />
          </div>
          <label className="inline-flex items-center gap-2 text-sm text-[#342A23] cursor-pointer">
            <input
              type="checkbox"
              checked={pinned}
              onChange={(e) => setPinned(e.target.checked)}
              className="rounded border-[#D9CFC2] accent-[#795B45]"
            />
            ปักหมุดประกาศนี้ไว้ด้านบน
          </label>
          <DriveAttachmentEditor attachments={attachments} onChange={setAttachments} />
          <div className="flex justify-end gap-3 pt-3 border-t border-[#EEE7DD]">
            <button
              type="button"
              onClick={() => setCreateOpen(false)}
              className="px-4 py-2 rounded-lg border border-[#E6DED3] text-sm font-medium text-[#342A23]"
            >
              ยกเลิก
            </button>
            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center gap-2 px-5 py-2 rounded-lg bg-[#795B45] text-white text-sm font-medium hover:bg-[#453326] disabled:opacity-60"
            >
              {saving && <Loader2 className="w-4 h-4 animate-spin" />}
              เผยแพร่ประกาศ
            </button>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="ยืนยันการลบประกาศ"
        description={`ต้องการลบประกาศ "${deleteTarget?.title}" ใช่หรือไม่`}
        confirmLabel="ลบประกาศ"
        onConfirm={() => void handleDeleteAnnouncement()}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
};
