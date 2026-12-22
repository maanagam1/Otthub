import { useMemo, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Eye,
  ReceiptIndianRupee,
  X,
  XCircle,
} from 'lucide-react';
import {
  approvePaymentRequestAdmin,
  formatShortDate,
  updatePaymentRequestStatusAdmin,
} from '../../services/monetization';
import type { PaymentRequest, PaymentRequestStatus } from '../../types';

interface Props {
  payments: PaymentRequest[];
  actor: { uid: string; email?: string; role?: string };
  onRefresh: () => void;
}

const BADGE: Record<PaymentRequestStatus, string> = {
  Pending: 'bg-amber-500/15 text-amber-300 border-amber-500/35',
  'Under Review': 'bg-sky-500/15 text-sky-300 border-sky-500/35',
  Approved: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/35',
  Rejected: 'bg-[#E50914]/15 text-[#FCA5A5] border-[#E50914]/35',
  Refunded: 'bg-white/10 text-[#D4D4E4] border-white/20',
};

export function AdminPaymentsTab({ payments, actor, onRefresh }: Props) {
  const [filter, setFilter] = useState<'ALL' | PaymentRequestStatus>('ALL');
  const [selected, setSelected] = useState<PaymentRequest | null>(null);
  const [adminNote, setAdminNote] = useState('');
  const [confirmApprove, setConfirmApprove] = useState(false);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const filtered = useMemo(
    () => (filter === 'ALL' ? payments : payments.filter((p) => p.status === filter)),
    [payments, filter]
  );

  const counts = useMemo(() => {
    const approved = payments.filter((p) => p.status === 'Approved');
    return {
      total: payments.length,
      pending: payments.filter((p) => p.status === 'Pending' || p.status === 'Under Review').length,
      approved: approved.length,
      rejected: payments.filter((p) => p.status === 'Rejected').length,
      revenue: approved.reduce((sum, p) => sum + Number(p.amountPaid || 0), 0),
    };
  }, [payments]);

  const openDetails = (pr: PaymentRequest) => {
    setSelected(pr);
    setAdminNote(pr.adminNote || '');
    setConfirmApprove(false);
    setMsg(null);
  };

  const handleApprove = async () => {
    if (!selected) return;
    setBusy(true);
    setMsg(null);
    try {
      const res = await approvePaymentRequestAdmin({
        paymentRequestId: selected.paymentRequestId,
        adminNote,
        actor,
      });
      setMsg({
        type: 'ok',
        text: `Approved payment & activated ${selected.planName} until ${res.expiryDate.toLocaleDateString('en-IN')}.`,
      });
      setSelected(null);
      setConfirmApprove(false);
      onRefresh();
    } catch (err) {
      setMsg({ type: 'err', text: err instanceof Error ? err.message : 'Approval failed.' });
    } finally {
      setBusy(false);
    }
  };

  const handleStatusChange = async (status: 'Under Review' | 'Rejected' | 'Refunded') => {
    if (!selected) return;
    setBusy(true);
    setMsg(null);
    try {
      await updatePaymentRequestStatusAdmin({
        paymentRequestId: selected.paymentRequestId,
        status,
        adminNote,
        actor,
      });
      setMsg({ type: 'ok', text: `Payment request marked as ${status}.` });
      setSelected(null);
      onRefresh();
    } catch (err) {
      setMsg({ type: 'err', text: err instanceof Error ? err.message : 'Status update failed.' });
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h2 className="font-display text-xl font-bold text-white flex items-center gap-2">
          <ReceiptIndianRupee className="h-5 w-5 text-[#E50914]" /> Manual Payment Verification
        </h2>
        <p className="text-xs text-[#9A9AB2] mt-0.5">
          Verify UTR/Transaction IDs against your bank statement before approving. Approvals atomically lock the transaction reference and extend active membership expiry.
        </p>
      </div>

      {/* KPIs */}
      <div className="grid grid-cols-2 lg:grid-cols-5 gap-3">
        <div className="rounded-xl bg-[#11111A] border border-white/[0.08] p-4">
          <p className="text-[11px] text-[#8D8DA6]">Total Requests</p>
          <p className="font-display text-xl font-bold text-white mt-1 tabular-nums">{counts.total}</p>
        </div>
        <div className="rounded-xl bg-[#11111A] border border-amber-500/25 p-4">
          <p className="text-[11px] text-amber-300">Pending / Review</p>
          <p className="font-display text-xl font-bold text-white mt-1 tabular-nums">{counts.pending}</p>
        </div>
        <div className="rounded-xl bg-[#11111A] border border-emerald-500/25 p-4">
          <p className="text-[11px] text-emerald-300">Approved</p>
          <p className="font-display text-xl font-bold text-white mt-1 tabular-nums">{counts.approved}</p>
        </div>
        <div className="rounded-xl bg-[#11111A] border border-[#E50914]/25 p-4">
          <p className="text-[11px] text-[#FCA5A5]">Rejected</p>
          <p className="font-display text-xl font-bold text-white mt-1 tabular-nums">{counts.rejected}</p>
        </div>
        <div className="rounded-xl bg-[#11111A] border border-emerald-500/35 p-4 col-span-2 lg:col-span-1">
          <p className="text-[11px] text-emerald-300">Verified Revenue</p>
          <p className="font-display text-xl font-bold text-white mt-1 tabular-nums">
            ₹{counts.revenue.toLocaleString('en-IN')}
          </p>
        </div>
      </div>

      {msg && (
        <div
          className={`rounded-xl border px-4 py-3 text-xs flex items-center gap-2 ${
            msg.type === 'ok'
              ? 'bg-emerald-500/12 border-emerald-500/35 text-emerald-200'
              : 'bg-[#E50914]/15 border-[#E50914]/35 text-[#FCA5A5]'
          }`}
        >
          {msg.type === 'ok' ? <CheckCircle2 className="h-4 w-4 shrink-0" /> : <AlertCircle className="h-4 w-4 shrink-0" />}
          <span>{msg.text}</span>
        </div>
      )}

      {/* Filter pills */}
      <div className="flex flex-wrap gap-2">
        {(['ALL', 'Pending', 'Under Review', 'Approved', 'Rejected', 'Refunded'] as const).map((st) => (
          <button
            key={st}
            type="button"
            onClick={() => setFilter(st)}
            className={`rounded-lg border px-3 py-1.5 text-xs font-semibold transition-colors ${
              filter === st
                ? 'bg-[#E50914] border-[#E50914] text-white'
                : 'bg-[#11111A] border-white/10 text-[#C4C4D8] hover:border-white/25'
            }`}
          >
            {st}
          </button>
        ))}
      </div>

      {/* Table */}
      <div className="rounded-2xl bg-[#11111A] border border-white/[0.08] overflow-hidden">
        {filtered.length === 0 ? (
          <p className="p-6 text-xs text-[#8D8DA6]">No payment requests match this filter.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs min-w-[780px]">
              <thead>
                <tr className="border-b border-white/10 text-[#8D8DA6] bg-[#0D0D16]">
                  <th className="py-3 px-4 font-medium">User</th>
                  <th className="py-3 px-4 font-medium">Plan</th>
                  <th className="py-3 px-4 font-medium">UTR / Ref</th>
                  <th className="py-3 px-4 font-medium">Amount</th>
                  <th className="py-3 px-4 font-medium">Date</th>
                  <th className="py-3 px-4 font-medium">Status</th>
                  <th className="py-3 px-4 font-medium text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/[0.05]">
                {filtered.map((pr) => (
                  <tr key={pr.paymentRequestId} className="text-[#D4D4E4] hover:bg-white/[0.02]">
                    <td className="py-3 px-4">
                      <p className="font-medium text-white">{pr.userName || 'User'}</p>
                      <p className="text-[11px] text-[#8D8DA6]">{pr.userEmail || pr.userId}</p>
                    </td>
                    <td className="py-3 px-4">
                      {pr.planName}
                      <span className="block text-[11px] text-[#8D8DA6]">{pr.durationDays} days</span>
                    </td>
                    <td className="py-3 px-4 font-mono text-[11px] text-white">{pr.transactionId}</td>
                    <td className="py-3 px-4 font-semibold text-white tabular-nums">
                      {pr.currency === 'INR' ? '₹' : `${pr.currency} `}{pr.amountPaid}
                    </td>
                    <td className="py-3 px-4 text-[#A1A1B5]">{pr.paymentDate || formatShortDate(pr.createdAt)}</td>
                    <td className="py-3 px-4">
                      <span className={`inline-flex rounded-full border px-2.5 py-0.5 text-[10px] font-semibold ${BADGE[pr.status]}`}>
                        {pr.status}
                      </span>
                    </td>
                    <td className="py-3 px-4 text-right">
                      <button
                        type="button"
                        onClick={() => openDetails(pr)}
                        className="inline-flex items-center gap-1 rounded-lg bg-white/10 hover:bg-white/15 px-3 py-1.5 text-[11px] font-semibold text-white"
                      >
                        <Eye className="h-3.5 w-3.5" /> Review
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Review Modal */}
      {selected && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4">
          <div className="w-full max-w-xl max-h-[90vh] overflow-y-auto rounded-2xl bg-[#11111A] border border-white/15 p-6 space-y-5">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h3 className="font-display text-lg font-bold text-white">Review Payment Request</h3>
                <p className="text-[11px] font-mono text-[#8D8DA6] mt-0.5">{selected.paymentRequestId}</p>
              </div>
              <button
                type="button"
                onClick={() => setSelected(null)}
                className="rounded-lg p-1.5 text-[#A1A1B5] hover:bg-white/10 hover:text-white"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="grid grid-cols-2 gap-3 text-xs">
              <div className="rounded-xl bg-[#0B0B13] border border-white/[0.06] p-3">
                <p className="text-[#8D8DA6]">User</p>
                <p className="text-white font-semibold mt-0.5">{selected.userName || '—'}</p>
                <p className="text-[11px] text-[#9A9AB2] break-all">{selected.userEmail || selected.userId}</p>
              </div>
              <div className="rounded-xl bg-[#0B0B13] border border-white/[0.06] p-3">
                <p className="text-[#8D8DA6]">Transaction ID / UTR</p>
                <p className="text-white font-mono font-semibold mt-0.5 break-all">{selected.transactionId}</p>
              </div>
              <div className="rounded-xl bg-[#0B0B13] border border-white/[0.06] p-3">
                <p className="text-[#8D8DA6]">Amount Paid</p>
                <p className="text-emerald-300 font-bold mt-0.5 tabular-nums">
                  {selected.currency === 'INR' ? '₹' : `${selected.currency} `}{selected.amountPaid}
                </p>
              </div>
              <div className="rounded-xl bg-[#0B0B13] border border-white/[0.06] p-3">
                <p className="text-[#8D8DA6]">Plan & Duration</p>
                <p className="text-white font-semibold mt-0.5">
                  {selected.planName} ({selected.durationDays}d)
                </p>
              </div>
            </div>

            {selected.note && (
              <div className="rounded-xl bg-[#0B0B13] border border-white/[0.06] p-3 text-xs">
                <p className="text-[#8D8DA6] mb-1">User Note</p>
                <p className="text-[#D4D4E4]">{selected.note}</p>
              </div>
            )}

            {selected.screenshotURL && (
              <div className="space-y-1.5">
                <p className="text-xs text-[#8D8DA6]">Uploaded Payment Screenshot</p>
                <a
                  href={selected.screenshotURL}
                  target="_blank"
                  rel="noreferrer"
                  className="block rounded-xl overflow-hidden border border-white/10 bg-[#0B0B13]"
                >
                  <img
                    src={selected.screenshotURL}
                    alt="Payment proof"
                    className="w-full max-h-[300px] object-contain"
                  />
                </a>
              </div>
            )}

            <label className="block space-y-1.5">
              <span className="text-xs font-medium text-[#D4D4E4]">Admin Note (sent to user on update)</span>
              <textarea
                rows={2}
                value={adminNote}
                onChange={(e) => setAdminNote(e.target.value)}
                placeholder="Verification note or rejection reason…"
                className="w-full rounded-xl bg-[#0B0B13] border border-white/10 px-3.5 py-2 text-xs text-white outline-none resize-none"
              />
            </label>

            {confirmApprove && selected.status !== 'Approved' && (
              <div className="rounded-xl bg-emerald-500/12 border border-emerald-500/35 p-4 text-xs text-emerald-100 space-y-3">
                <p className="font-semibold">
                  Confirm that {selected.currency} {selected.amountPaid} (UTR: {selected.transactionId}) has been received in your bank account?
                </p>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => void handleApprove()}
                    className="rounded-lg bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 px-4 py-2 text-xs font-semibold text-white"
                  >
                    {busy ? 'Activating…' : 'Yes, Approve & Activate Premium'}
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmApprove(false)}
                    className="rounded-lg bg-white/10 hover:bg-white/15 px-3 py-2 text-xs font-medium text-white"
                  >
                    Cancel
                  </button>
                </div>
              </div>
            )}

            <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-white/10">
              {selected.status !== 'Approved' && !confirmApprove && (
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => setConfirmApprove(true)}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 px-4 py-2 text-xs font-semibold text-white"
                >
                  <CheckCircle2 className="h-3.5 w-3.5" /> Approve Payment
                </button>
              )}
              {selected.status === 'Pending' && (
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => void handleStatusChange('Under Review')}
                  className="rounded-lg bg-sky-600/80 hover:bg-sky-600 px-3.5 py-2 text-xs font-semibold text-white"
                >
                  Mark Under Review
                </button>
              )}
              {selected.status !== 'Approved' && selected.status !== 'Rejected' && (
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => void handleStatusChange('Rejected')}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-[#E50914] hover:bg-[#F4111D] px-3.5 py-2 text-xs font-semibold text-white"
                >
                  <XCircle className="h-3.5 w-3.5" /> Reject
                </button>
              )}
              {selected.status === 'Approved' && (
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => void handleStatusChange('Refunded')}
                  className="rounded-lg bg-white/10 hover:bg-white/15 px-3.5 py-2 text-xs font-semibold text-white"
                >
                  Mark Refunded
                </button>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
