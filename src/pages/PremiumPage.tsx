import React, { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { useQueryClient } from '@tanstack/react-query';
import {
  CheckCircle2,
  Clock,
  Copy,
  Crown,
  ExternalLink,
  ImagePlus,
  QrCode,
  ShieldCheck,
  Sparkles,
  Trash2,
  AlertCircle,
} from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import {
  useMembershipPlans,
  useMyMembership,
  useMyPaymentRequests,
  useUpiPaymentSettings,
} from '../hooks/useMonetization';
import {
  DEFAULT_PREMIUM_PLAN,
  PAYMENT_SUBMITTED_MESSAGE,
  formatShortDate,
  generateMonetizationId,
  submitPaymentRequest,
} from '../services/monetization';
import { uploadPaymentScreenshot, validateImageFile } from '../services/storage';
import { paymentRequestSchema } from '../lib/validation';
import type { MembershipPlan, PaymentRequestStatus } from '../types';

const STATUS_BADGE: Record<PaymentRequestStatus, string> = {
  Pending: 'bg-amber-500/15 text-amber-300 border-amber-500/35',
  'Under Review': 'bg-sky-500/15 text-sky-300 border-sky-500/35',
  Approved: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/35',
  Rejected: 'bg-[#E50914]/15 text-[#FCA5A5] border-[#E50914]/35',
  Refunded: 'bg-white/10 text-[#D4D4E4] border-white/20',
};

export function PremiumPage() {
  const { user, profile } = useAuth();
  const queryClient = useQueryClient();
  const { data: plans = [DEFAULT_PREMIUM_PLAN] } = useMembershipPlans();
  const { data: upi } = useUpiPaymentSettings(Boolean(user?.uid));
  const { entitlement } = useMyMembership(user?.uid);
  const { data: myPayments = [] } = useMyPaymentRequests(user?.uid);

  const enabledPlans = useMemo(() => {
    const active = plans.filter((p) => p.enabled);
    return active.length > 0 ? active : [DEFAULT_PREMIUM_PLAN];
  }, [plans]);

  const [selectedPlanId, setSelectedPlanId] = useState<string>('');
  const selectedPlan: MembershipPlan = useMemo(
    () => enabledPlans.find((p) => p.id === selectedPlanId) || enabledPlans[0],
    [enabledPlans, selectedPlanId]
  );

  const [copied, setCopied] = useState(false);
  const [transactionId, setTransactionId] = useState('');
  const [amountPaid, setAmountPaid] = useState<string>('');
  const [paymentDate, setPaymentDate] = useState<string>(new Date().toISOString().slice(0, 10));
  const [note, setNote] = useState('');
  const [screenshotFile, setScreenshotFile] = useState<File | null>(null);
  const [screenshotPreview, setScreenshotPreview] = useState('');
  const [uploadProgress, setUploadProgress] = useState<number>(0);
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [successMsg, setSuccessMsg] = useState('');

  const effectiveAmount = amountPaid !== '' ? amountPaid : String(selectedPlan.price);
  const currencySymbol = selectedPlan.currency === 'INR' ? '₹' : `${selectedPlan.currency} `;

  const upiDeepLink = useMemo(() => {
    if (!upi?.upiId) return '';
    const params = new URLSearchParams({
      pa: upi.upiId,
      pn: upi.accountDisplayName || 'OTT HUB',
      am: String(selectedPlan.price),
      cu: selectedPlan.currency || 'INR',
      tn: `${selectedPlan.name}`.slice(0, 40),
    });
    return `upi://pay?${params.toString()}`;
  }, [upi, selectedPlan]);

  const handleCopyUpi = async () => {
    if (!upi?.upiId) return;
    try {
      await navigator.clipboard.writeText(upi.upiId);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      setErrorMsg('Could not copy UPI ID. Please select and copy it manually.');
    }
  };

  const handleSelectScreenshot = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const check = validateImageFile(file);
    if (!check.ok) {
      setErrorMsg(check.error || 'Invalid screenshot file.');
      return;
    }
    setErrorMsg('');
    setScreenshotFile(file);
    setScreenshotPreview(URL.createObjectURL(file));
  };

  const clearScreenshot = () => {
    if (screenshotPreview) URL.revokeObjectURL(screenshotPreview);
    setScreenshotFile(null);
    setScreenshotPreview('');
    setUploadProgress(0);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user?.uid) {
      setErrorMsg('Please sign in to submit a payment request.');
      return;
    }
    setErrorMsg('');
    setSuccessMsg('');

    const parsed = paymentRequestSchema.safeParse({
      transactionId,
      amountPaid: Number(effectiveAmount),
      paymentDate,
      note,
    });
    if (!parsed.success) {
      setErrorMsg(parsed.error.issues[0]?.message || 'Please check the payment details.');
      return;
    }

    setSubmitting(true);
    try {
      const paymentRequestId = generateMonetizationId('pay');
      let screenshotURL = '';
      let screenshotStoragePath = '';

      if (screenshotFile) {
        const up = await uploadPaymentScreenshot(user.uid, paymentRequestId, screenshotFile, (pct) => {
          setUploadProgress(pct);
        });
        screenshotURL = up.downloadURL;
        screenshotStoragePath = up.storagePath;
      }

      await submitPaymentRequest({
        paymentRequestId,
        userId: user.uid,
        userName: profile?.displayName || user.displayName || '',
        userEmail: profile?.email || user.email || '',
        plan: selectedPlan,
        transactionId: parsed.data.transactionId,
        amountPaid: parsed.data.amountPaid,
        paymentDate: parsed.data.paymentDate,
        screenshotURL,
        screenshotStoragePath,
        note: parsed.data.note || '',
      });

      setTransactionId('');
      setAmountPaid('');
      setNote('');
      clearScreenshot();
      setSuccessMsg(PAYMENT_SUBMITTED_MESSAGE);
      await queryClient.invalidateQueries({ queryKey: ['monetization', 'myPaymentRequests', user.uid] });
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to submit payment request.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#09090F] pt-24 pb-24">
      <div className="max-w-[1160px] mx-auto px-4 sm:px-6 lg:px-8 space-y-8">
        {/* Hero */}
        <section className="rounded-3xl bg-gradient-to-br from-[#190C14] via-[#10101A] to-[#16102A] border border-white/10 p-6 sm:p-10">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-6">
            <div>
              <div className="inline-flex items-center gap-2 rounded-full bg-[#E50914]/15 border border-[#E50914]/35 px-3 py-1 text-[11px] font-semibold text-[#FCA5A5] mb-4">
                <Crown className="h-3.5 w-3.5" /> OTT HUB Membership
              </div>
              <h1 className="font-display text-3xl sm:text-4xl font-bold text-white tracking-tight">
                Upgrade to {selectedPlan.name}
              </h1>
              <p className="mt-2.5 max-w-xl text-sm text-[#B8B8CE] leading-relaxed">
                Watch authorized titles without Free Preview timer limits. Complete your UPI payment below and submit your transaction reference for manual Admin verification.
              </p>
            </div>

            {entitlement.isPremiumActive && (
              <div className="rounded-2xl bg-emerald-500/10 border border-emerald-500/35 px-5 py-4 shrink-0">
                <p className="text-xs font-semibold text-emerald-300 flex items-center gap-1.5">
                  <ShieldCheck className="h-4 w-4" /> Premium Already Active
                </p>
                <p className="text-lg font-bold text-white mt-1 tabular-nums">
                  {entitlement.remainingDays} days left
                </p>
                <p className="text-[11px] text-[#A1A1B5] mt-0.5">
                  Renewing extends from your current expiry date.
                </p>
              </div>
            )}
          </div>
        </section>

        {/* Plan cards */}
        <section className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {enabledPlans.map((plan) => {
            const selected = plan.id === selectedPlan.id;
            const sym = plan.currency === 'INR' ? '₹' : `${plan.currency} `;
            return (
              <button
                key={plan.id}
                type="button"
                onClick={() => {
                  setSelectedPlanId(plan.id);
                  setAmountPaid(String(plan.price));
                }}
                className={`text-left rounded-2xl border p-6 transition-all ${
                  selected
                    ? 'bg-[#17121E] border-[#E50914] shadow-[0_0_0_1px_rgba(229,9,20,0.45)]'
                    : 'bg-[#11111A] border-white/10 hover:border-white/25'
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <h2 className="font-display text-lg font-bold text-white">{plan.name}</h2>
                    <p className="text-xs text-[#9A9AB2] mt-0.5">
                      {plan.billingCycle} · {plan.durationDays} days
                    </p>
                  </div>
                  {selected && (
                    <span className="inline-flex items-center gap-1 rounded-full bg-[#E50914]/20 border border-[#E50914]/40 px-2.5 py-0.5 text-[10px] font-semibold text-[#FCA5A5]">
                      <Sparkles className="h-3 w-3" /> Selected
                    </span>
                  )}
                </div>

                <div className="mt-4 flex items-baseline gap-1">
                  <span className="font-display text-3xl font-bold text-white tabular-nums">
                    {sym}{plan.price}
                  </span>
                  <span className="text-xs text-[#9A9AB2]">/ {plan.billingCycle}</span>
                </div>

                <ul className="mt-4 space-y-2">
                  {plan.benefits.map((b, i) => (
                    <li key={i} className="flex items-start gap-2 text-xs text-[#D4D4E4]">
                      <CheckCircle2 className="h-3.5 w-3.5 text-emerald-400 shrink-0 mt-0.5" />
                      <span>{b}</span>
                    </li>
                  ))}
                </ul>
              </button>
            );
          })}
        </section>

        {/* Payment Instructions + Submission Grid */}
        <section className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* UPI QR & Details */}
          <div className="lg:col-span-5 rounded-2xl bg-[#11111A] border border-white/10 p-6 space-y-5">
            <div className="flex items-center justify-between">
              <h2 className="font-display text-lg font-semibold text-white flex items-center gap-2">
                <QrCode className="h-5 w-5 text-[#E50914]" /> Pay via UPI
              </h2>
              <span className="text-sm font-bold text-white tabular-nums">
                {currencySymbol}{selectedPlan.price}
              </span>
            </div>

            {!upi?.enabled || (!upi.upiId && !upi.qrCodeURL) ? (
              <div className="rounded-xl bg-amber-500/10 border border-amber-500/30 p-4 text-xs text-amber-200 leading-relaxed">
                UPI payment details are currently being configured by the Super Admin. Please check back shortly.
              </div>
            ) : (
              <>
                {upi.qrCodeURL && (
                  <div className="rounded-2xl bg-white p-4 max-w-[240px] mx-auto">
                    <img
                      src={upi.qrCodeURL}
                      alt="OTT HUB UPI QR Code"
                      className="w-full h-auto rounded-lg object-contain"
                    />
                  </div>
                )}

                {upi.upiId && (
                  <div className="rounded-xl bg-[#0B0B13] border border-white/10 p-3.5">
                    <p className="text-[11px] uppercase tracking-wider text-[#8D8DA6] mb-1">UPI ID</p>
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-sm font-mono text-white truncate">{upi.upiId}</span>
                      <button
                        type="button"
                        onClick={() => void handleCopyUpi()}
                        className="inline-flex items-center gap-1 rounded-lg bg-white/10 hover:bg-white/15 px-3 py-1.5 text-xs font-semibold text-white shrink-0"
                      >
                        <Copy className="h-3.5 w-3.5" />
                        {copied ? 'Copied' : 'Copy'}
                      </button>
                    </div>
                  </div>
                )}

                {upiDeepLink && (
                  <a
                    href={upiDeepLink}
                    className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-[#8B5CF6] hover:bg-[#7C3AED] px-4 py-3 text-sm font-semibold text-white transition-colors"
                  >
                    <ExternalLink className="h-4 w-4" />
                    Pay {currencySymbol}{selectedPlan.price} via UPI App
                  </a>
                )}

                {upi.instructions && (
                  <p className="text-xs text-[#A1A1B5] leading-relaxed whitespace-pre-line">
                    {upi.instructions}
                  </p>
                )}

                <div className="rounded-xl bg-white/[0.04] border border-white/[0.07] p-3 text-[11px] text-[#9A9AB2]">
                  For your security, never enter your UPI PIN, OTP, or banking password on this website. Opening a UPI app never activates Premium automatically—Admin verification is required after submitting your UTR.
                </div>
              </>
            )}
          </div>

          {/* Payment Submission Form */}
          <form
            onSubmit={(e) => void handleSubmit(e)}
            className="lg:col-span-7 rounded-2xl bg-[#11111A] border border-white/10 p-6 space-y-4"
          >
            <div>
              <h2 className="font-display text-lg font-semibold text-white">Submit Payment Details</h2>
              <p className="text-xs text-[#9A9AB2] mt-1">
                After completing payment, fill out this form so our team can verify and activate your membership.
              </p>
            </div>

            {successMsg && (
              <div className="rounded-xl bg-emerald-500/12 border border-emerald-500/35 p-4 flex items-start gap-2.5 text-xs text-emerald-200 leading-relaxed">
                <CheckCircle2 className="h-4 w-4 text-emerald-400 shrink-0 mt-0.5" />
                <span>{successMsg}</span>
              </div>
            )}

            {errorMsg && (
              <div className="rounded-xl bg-[#E50914]/15 border border-[#E50914]/35 p-4 flex items-start gap-2.5 text-xs text-[#FCA5A5] leading-relaxed">
                <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
                <span>{errorMsg}</span>
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <label className="block space-y-1.5">
                <span className="text-xs font-medium text-[#D4D4E4]">Transaction ID / UTR *</span>
                <input
                  type="text"
                  required
                  value={transactionId}
                  onChange={(e) => setTransactionId(e.target.value)}
                  placeholder="e.g., 435612345678"
                  className="w-full rounded-xl bg-[#0B0B13] border border-white/10 focus:border-[#E50914] px-3.5 py-2.5 text-sm text-white outline-none"
                />
              </label>

              <label className="block space-y-1.5">
                <span className="text-xs font-medium text-[#D4D4E4]">Amount Paid ({selectedPlan.currency}) *</span>
                <input
                  type="number"
                  required
                  min="1"
                  step="any"
                  value={effectiveAmount}
                  onChange={(e) => setAmountPaid(e.target.value)}
                  className="w-full rounded-xl bg-[#0B0B13] border border-white/10 focus:border-[#E50914] px-3.5 py-2.5 text-sm text-white outline-none tabular-nums"
                />
              </label>
            </div>

            <label className="block space-y-1.5">
              <span className="text-xs font-medium text-[#D4D4E4]">Payment Date *</span>
              <input
                type="date"
                required
                value={paymentDate}
                onChange={(e) => setPaymentDate(e.target.value)}
                className="w-full rounded-xl bg-[#0B0B13] border border-white/10 focus:border-[#E50914] px-3.5 py-2.5 text-sm text-white outline-none"
              />
            </label>

            {/* Optional Screenshot Upload */}
            <div className="space-y-2">
              <span className="text-xs font-medium text-[#D4D4E4]">Payment Screenshot (Optional · JPG/PNG/WEBP, max 5 MB)</span>
              {!screenshotPreview ? (
                <label className="flex items-center justify-center gap-2 rounded-xl border border-dashed border-white/20 hover:border-[#8B5CF6]/60 bg-[#0B0B13] px-4 py-5 text-xs text-[#A1A1B5] cursor-pointer transition-colors">
                  <ImagePlus className="h-4 w-4 text-[#C4B5FD]" />
                  <span>Upload payment receipt screenshot</span>
                  <input
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    onChange={handleSelectScreenshot}
                    className="sr-only"
                  />
                </label>
              ) : (
                <div className="rounded-xl bg-[#0B0B13] border border-white/10 p-3 flex items-center gap-3">
                  <img
                    src={screenshotPreview}
                    alt="Payment proof preview"
                    className="h-16 w-16 rounded-lg object-cover border border-white/10"
                  />
                  <div className="flex-1 min-w-0">
                    <p className="text-xs font-medium text-white truncate">{screenshotFile?.name}</p>
                    {submitting && uploadProgress > 0 && (
                      <p className="text-[11px] text-[#C4B5FD] mt-0.5 tabular-nums">Uploading {uploadProgress}%…</p>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={clearScreenshot}
                    className="rounded-lg p-2 text-[#FCA5A5] hover:bg-[#E50914]/15"
                    aria-label="Remove screenshot"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              )}
            </div>

            <label className="block space-y-1.5">
              <span className="text-xs font-medium text-[#D4D4E4]">Note (Optional)</span>
              <textarea
                rows={2}
                value={note}
                onChange={(e) => setNote(e.target.value)}
                maxLength={500}
                placeholder="Any helpful note for verification (e.g., sender name or UPI app used)"
                className="w-full rounded-xl bg-[#0B0B13] border border-white/10 focus:border-[#E50914] px-3.5 py-2.5 text-sm text-white outline-none resize-none"
              />
            </label>

            <button
              type="submit"
              disabled={submitting || !user?.uid}
              className="w-full rounded-xl bg-[#E50914] hover:bg-[#F4111D] disabled:opacity-50 px-5 py-3 text-sm font-semibold text-white transition-colors"
            >
              {submitting ? 'Submitting Payment Request…' : 'Submit Payment for Verification'}
            </button>
          </form>
        </section>

        {/* Payment Request History */}
        <section className="rounded-2xl bg-[#11111A] border border-white/10 p-6">
          <div className="flex items-center justify-between gap-3 mb-4">
            <h2 className="font-display text-lg font-semibold text-white flex items-center gap-2">
              <Clock className="h-5 w-5 text-[#C4B5FD]" /> My Payment Requests
            </h2>
            <Link to="/profile" className="text-xs font-medium text-[#A1A1B5] hover:text-white">
              View Profile
            </Link>
          </div>

          {myPayments.length === 0 ? (
            <p className="text-xs text-[#9A9AB2]">You have not submitted any payment requests yet.</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs min-w-[640px]">
                <thead>
                  <tr className="border-b border-white/10 text-[#8D8DA6]">
                    <th className="py-2.5 pr-4 font-medium">Plan</th>
                    <th className="py-2.5 pr-4 font-medium">UTR / Ref</th>
                    <th className="py-2.5 pr-4 font-medium">Amount</th>
                    <th className="py-2.5 pr-4 font-medium">Payment Date</th>
                    <th className="py-2.5 pr-4 font-medium">Status</th>
                    <th className="py-2.5 font-medium">Admin Note</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/[0.06]">
                  {myPayments.map((pr) => (
                    <tr key={pr.paymentRequestId} className="text-[#D4D4E4]">
                      <td className="py-3 pr-4 font-medium text-white">{pr.planName}</td>
                      <td className="py-3 pr-4 font-mono text-[11px]">{pr.transactionId}</td>
                      <td className="py-3 pr-4 tabular-nums">
                        {pr.currency === 'INR' ? '₹' : `${pr.currency} `}{pr.amountPaid}
                      </td>
                      <td className="py-3 pr-4">{pr.paymentDate || formatShortDate(pr.createdAt)}</td>
                      <td className="py-3 pr-4">
                        <span className={`inline-flex rounded-full border px-2.5 py-0.5 text-[10px] font-semibold ${STATUS_BADGE[pr.status]}`}>
                          {pr.status}
                        </span>
                      </td>
                      <td className="py-3 text-[#9A9AB2]">{pr.adminNote || '—'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
