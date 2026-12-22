import { useState } from 'react';
import { Flag, X } from 'lucide-react';
import { submitUserReport } from '../../services/chat';
import { useAuth } from '../../contexts/AuthContext';
import { useToast } from '../../contexts/ToastContext';
import { formatFirestoreErrorMessage } from '../../lib/firebase';
import type { UserReportCategory } from '../../types';

interface ReportUserModalProps {
  target: {
    uid: string;
    displayName: string;
    conversationId?: string;
    messageId?: string;
    messageSnippet?: string;
  } | null;
  onClose: () => void;
}

const CATEGORIES: Array<{ value: UserReportCategory; label: string }> = [
  { value: 'spam', label: 'Spam' },
  { value: 'abuse', label: 'Abuse' },
  { value: 'harassment', label: 'Harassment' },
  { value: 'inappropriate', label: 'Inappropriate Content' },
  { value: 'scam', label: 'Scam / Fraud' },
  { value: 'other', label: 'Other' },
];

export function ReportUserModal({ target, onClose }: ReportUserModalProps) {
  const { user } = useAuth();
  const { showToast } = useToast();
  const [category, setCategory] = useState<UserReportCategory>('spam');
  const [reason, setReason] = useState('');
  const [submitting, setSubmitting] = useState(false);

  if (!target || !user) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!reason.trim()) {
      showToast('Details required', 'Please describe why you are reporting this.', 'info');
      return;
    }
    setSubmitting(true);
    try {
      await submitUserReport({
        reporterUid: user.uid,
        reportedUserId: target.uid,
        reportedDisplayName: target.displayName,
        conversationId: target.conversationId,
        messageId: target.messageId,
        reportedMessageSnippet: target.messageSnippet,
        category,
        reason: reason.trim(),
      });
      showToast('Report submitted', 'Our moderation team will review this safely.', 'success');
      setReason('');
      setCategory('spam');
      onClose();
    } catch (err) {
      showToast('Report failed', formatFirestoreErrorMessage(err), 'error');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-sm p-4"
      onClick={onClose}
    >
      <form
        onSubmit={(e) => void handleSubmit(e)}
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-md rounded-2xl bg-[#0F131C] border border-white/10 shadow-2xl overflow-hidden"
      >
        <div className="px-5 py-4 border-b border-white/[0.08] flex items-center justify-between">
          <div className="flex items-center gap-2 text-white">
            <Flag className="h-4 w-4 text-[#E50914]" />
            <h2 className="font-display text-base font-bold">
              Report {target.displayName}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="p-1.5 rounded-lg text-[#9CA3AF] hover:text-white hover:bg-white/[0.06]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="p-5 space-y-4">
          {target.messageSnippet && (
            <div className="rounded-xl bg-[#080A10] border border-white/[0.08] p-3">
              <p className="text-[10px] font-semibold uppercase tracking-wider text-[#9CA3AF] mb-1">
                Reported Message Snippet
              </p>
              <p className="text-xs text-[#E5E7EB] line-clamp-3">{target.messageSnippet}</p>
            </div>
          )}

          <div>
            <label className="block text-xs font-medium text-[#9CA3AF] mb-1.5">Category</label>
            <select
              value={category}
              onChange={(e) => setCategory(e.target.value as UserReportCategory)}
              className="w-full rounded-xl bg-[#080A10] border border-white/10 px-3.5 py-2.5 text-sm text-white focus:outline-none focus:border-[#E50914]"
            >
              {CATEGORIES.map((c) => (
                <option key={c.value} value={c.value}>
                  {c.label}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-medium text-[#9CA3AF] mb-1.5">
              Reason (required)
            </label>
            <textarea
              value={reason}
              onChange={(e) => setReason(e.target.value.slice(0, 800))}
              rows={4}
              required
              placeholder="Explain what happened..."
              className="w-full rounded-xl bg-[#080A10] border border-white/10 px-3.5 py-2.5 text-sm text-white placeholder:text-[#6B7280] focus:outline-none focus:border-[#E50914] resize-none"
            />
          </div>

          <p className="text-[11px] text-[#6B7280] leading-relaxed">
            Only this report and the selected message snippet (if any) are shared with authorized moderators. Your full conversation remains private.
          </p>
        </div>

        <div className="px-5 py-3.5 border-t border-white/[0.08] flex justify-end gap-2.5">
          <button
            type="button"
            onClick={onClose}
            className="rounded-xl bg-white/[0.06] hover:bg-white/[0.1] px-4 py-2 text-xs font-semibold text-white"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={submitting}
            className="rounded-xl bg-[#E50914] hover:bg-[#F4111D] disabled:opacity-50 px-5 py-2 text-xs font-semibold text-white"
          >
            {submitting ? 'Submitting...' : 'Submit Report'}
          </button>
        </div>
      </form>
    </div>
  );
}
