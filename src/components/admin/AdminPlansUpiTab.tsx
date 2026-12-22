import React, { useEffect, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  CreditCard,
  ImagePlus,
  Plus,
  QrCode,
  Save,
  Trash2,
} from 'lucide-react';
import {
  DEFAULT_PREMIUM_PLAN,
  deleteMembershipPlan,
  saveMembershipPlan,
  saveUpiPaymentSettings,
} from '../../services/monetization';
import { deleteStorageAssetSafely, uploadUpiQrCode } from '../../services/storage';
import { membershipPlanSchema, upiPaymentSettingsSchema } from '../../lib/validation';
import type { MembershipPlan, UpiPaymentSettings } from '../../types';

interface Props {
  plans: MembershipPlan[];
  upiSettings: UpiPaymentSettings;
  isSuperAdmin: boolean;
  actor: { uid: string; email?: string; role?: string };
  onRefresh: () => void;
}

export function AdminPlansUpiTab({ plans, upiSettings, isSuperAdmin, actor, onRefresh }: Props) {
  // UPI Settings form
  const [upiEnabled, setUpiEnabled] = useState(upiSettings.enabled);
  const [upiId, setUpiId] = useState(upiSettings.upiId);
  const [displayName, setDisplayName] = useState(upiSettings.accountDisplayName);
  const [instructions, setInstructions] = useState(upiSettings.instructions);
  const [acceptedAmount, setAcceptedAmount] = useState(String(upiSettings.acceptedAmount));
  const [memDays, setMemDays] = useState(String(upiSettings.membershipDurationDays));
  const [qrUrl, setQrUrl] = useState(upiSettings.qrCodeURL);
  const [qrPath, setQrPath] = useState(upiSettings.qrStoragePath || '');
  const [uploadingQr, setUploadingQr] = useState(false);
  const [savingUpi, setSavingUpi] = useState(false);

  // Plan editor state
  const [editingPlanId, setEditingPlanId] = useState('ott_hub_premium');
  const [planName, setPlanName] = useState(DEFAULT_PREMIUM_PLAN.name);
  const [planPrice, setPlanPrice] = useState(String(DEFAULT_PREMIUM_PLAN.price));
  const [planCurrency, setPlanCurrency] = useState(DEFAULT_PREMIUM_PLAN.currency);
  const [planDays, setPlanDays] = useState(String(DEFAULT_PREMIUM_PLAN.durationDays));
  const [planCycle, setPlanCycle] = useState(DEFAULT_PREMIUM_PLAN.billingCycle);
  const [planBenefits, setPlanBenefits] = useState(DEFAULT_PREMIUM_PLAN.benefits.join('\n'));
  const [planEnabled, setPlanEnabled] = useState(true);
  const [savingPlan, setSavingPlan] = useState(false);

  const [msg, setMsg] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  useEffect(() => {
    setUpiEnabled(upiSettings.enabled);
    setUpiId(upiSettings.upiId);
    setDisplayName(upiSettings.accountDisplayName);
    setInstructions(upiSettings.instructions);
    setAcceptedAmount(String(upiSettings.acceptedAmount));
    setMemDays(String(upiSettings.membershipDurationDays));
    setQrUrl(upiSettings.qrCodeURL);
    setQrPath(upiSettings.qrStoragePath || '');
  }, [upiSettings]);

  const loadPlanIntoForm = (plan: MembershipPlan) => {
    setEditingPlanId(plan.id);
    setPlanName(plan.name);
    setPlanPrice(String(plan.price));
    setPlanCurrency(plan.currency);
    setPlanDays(String(plan.durationDays));
    setPlanCycle(plan.billingCycle);
    setPlanBenefits(plan.benefits.join('\n'));
    setPlanEnabled(plan.enabled);
  };

  const handleQrUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setMsg(null);
    setUploadingQr(true);
    try {
      const oldPath = qrPath;
      const res = await uploadUpiQrCode(file);
      setQrUrl(res.downloadURL);
      setQrPath(res.storagePath);
      if (oldPath && oldPath !== res.storagePath) {
        await deleteStorageAssetSafely(oldPath);
      }
      setMsg({ type: 'ok', text: 'QR image uploaded to Firebase Storage. Click "Save UPI Settings" to publish.' });
    } catch (err) {
      setMsg({ type: 'err', text: err instanceof Error ? err.message : 'Failed to upload QR code.' });
    } finally {
      setUploadingQr(false);
    }
  };

  const handleSaveUpi = async () => {
    setMsg(null);
    const check = upiPaymentSettingsSchema.safeParse({
      enabled: upiEnabled,
      upiId,
      accountDisplayName: displayName,
      instructions,
      acceptedAmount: Number(acceptedAmount),
      membershipDurationDays: Number(memDays),
    });
    if (!check.success) {
      setMsg({ type: 'err', text: check.error.issues[0]?.message || 'Check UPI settings.' });
      return;
    }
    setSavingUpi(true);
    try {
      await saveUpiPaymentSettings(
        {
          enabled: check.data.enabled,
          upiId: check.data.upiId,
          qrCodeURL: qrUrl,
          qrStoragePath: qrPath,
          accountDisplayName: check.data.accountDisplayName || 'OTT HUB',
          instructions: check.data.instructions || '',
          acceptedAmount: check.data.acceptedAmount,
          membershipDurationDays: check.data.membershipDurationDays,
        },
        actor
      );
      setMsg({ type: 'ok', text: 'UPI & QR payment settings saved successfully.' });
      onRefresh();
    } catch (err) {
      setMsg({ type: 'err', text: err instanceof Error ? err.message : 'Failed to save UPI settings.' });
    } finally {
      setSavingUpi(false);
    }
  };

  const handleSavePlan = async () => {
    setMsg(null);
    const benefitsArr = planBenefits
      .split('\n')
      .map((s) => s.trim())
      .filter(Boolean);
    const check = membershipPlanSchema.safeParse({
      name: planName,
      price: Number(planPrice),
      currency: planCurrency,
      durationDays: Number(planDays),
      billingCycle: planCycle,
      benefits: benefitsArr,
      enabled: planEnabled,
    });
    if (!check.success) {
      setMsg({ type: 'err', text: check.error.issues[0]?.message || 'Check plan details.' });
      return;
    }
    setSavingPlan(true);
    try {
      await saveMembershipPlan(
        {
          id: editingPlanId || `plan_${Date.now()}`,
          name: check.data.name,
          price: check.data.price,
          currency: check.data.currency,
          durationDays: check.data.durationDays,
          billingCycle: check.data.billingCycle,
          benefits: check.data.benefits,
          enabled: check.data.enabled,
          isDefault: editingPlanId === 'ott_hub_premium',
        },
        actor
      );
      setMsg({ type: 'ok', text: `Saved membership plan "${check.data.name}".` });
      onRefresh();
    } catch (err) {
      setMsg({ type: 'err', text: err instanceof Error ? err.message : 'Failed to save plan.' });
    } finally {
      setSavingPlan(false);
    }
  };

  const handleDeletePlan = async (planId: string) => {
    if (!isSuperAdmin || planId === 'ott_hub_premium') return;
    try {
      await deleteMembershipPlan(planId, actor);
      setMsg({ type: 'ok', text: 'Plan deleted.' });
      onRefresh();
    } catch (err) {
      setMsg({ type: 'err', text: err instanceof Error ? err.message : 'Failed to delete plan.' });
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h2 className="font-display text-xl font-bold text-white flex items-center gap-2">
          <CreditCard className="h-5 w-5 text-[#E50914]" /> Membership Plans & UPI Settings
        </h2>
        <p className="text-xs text-[#9A9AB2] mt-0.5">
          Manage OTT HUB Premium pricing (default ₹100 / 365 days) and your UPI QR payment details. Never enter or collect UPI PIN, OTP, or banking passwords.
        </p>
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

      {/* UPI & QR Settings */}
      <div className="rounded-2xl bg-[#11111A] border border-white/[0.08] p-6 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h3 className="text-base font-semibold text-white flex items-center gap-2">
            <QrCode className="h-4 w-4 text-[#C4B5FD]" /> UPI & QR Payment Configuration
          </h3>
          <label className="inline-flex items-center gap-2 text-xs font-semibold text-white cursor-pointer">
            <input
              type="checkbox"
              checked={upiEnabled}
              onChange={(e) => setUpiEnabled(e.target.checked)}
              className="h-4 w-4 accent-[#E50914]"
            />
            Enable UPI Payments
          </label>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <label className="block space-y-1.5">
            <span className="text-xs font-medium text-[#D4D4E4]">UPI ID (syntax validated only)</span>
            <input
              type="text"
              value={upiId}
              onChange={(e) => setUpiId(e.target.value)}
              placeholder="yourname@okaxis"
              className="w-full rounded-xl bg-[#0B0B13] border border-white/10 px-3.5 py-2.5 text-sm text-white outline-none font-mono"
            />
          </label>
          <label className="block space-y-1.5">
            <span className="text-xs font-medium text-[#D4D4E4]">Account Display Name</span>
            <input
              type="text"
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
              placeholder="OTT HUB"
              className="w-full rounded-xl bg-[#0B0B13] border border-white/10 px-3.5 py-2.5 text-sm text-white outline-none"
            />
          </label>
          <label className="block space-y-1.5">
            <span className="text-xs font-medium text-[#D4D4E4]">Accepted Amount (INR)</span>
            <input
              type="number"
              min="0"
              value={acceptedAmount}
              onChange={(e) => setAcceptedAmount(e.target.value)}
              className="w-full rounded-xl bg-[#0B0B13] border border-white/10 px-3.5 py-2.5 text-sm text-white outline-none tabular-nums"
            />
          </label>
          <label className="block space-y-1.5">
            <span className="text-xs font-medium text-[#D4D4E4]">Default Membership Duration (Days)</span>
            <input
              type="number"
              min="1"
              max="3650"
              value={memDays}
              onChange={(e) => setMemDays(e.target.value)}
              className="w-full rounded-xl bg-[#0B0B13] border border-white/10 px-3.5 py-2.5 text-sm text-white outline-none tabular-nums"
            />
          </label>
        </div>

        <label className="block space-y-1.5">
          <span className="text-xs font-medium text-[#D4D4E4]">Payment Instructions</span>
          <textarea
            rows={3}
            value={instructions}
            onChange={(e) => setInstructions(e.target.value)}
            className="w-full rounded-xl bg-[#0B0B13] border border-white/10 px-3.5 py-2.5 text-xs text-white outline-none resize-none"
          />
        </label>

        {/* QR Upload */}
        <div className="flex flex-wrap items-center gap-4">
          {qrUrl ? (
            <div className="rounded-xl bg-white p-2 w-28 h-28 flex items-center justify-center shrink-0">
              <img src={qrUrl} alt="UPI QR preview" className="w-full h-full object-contain" />
            </div>
          ) : (
            <div className="rounded-xl bg-[#0B0B13] border border-dashed border-white/20 w-28 h-28 flex items-center justify-center text-[11px] text-[#8D8DA6] shrink-0">
              No QR
            </div>
          )}
          <div className="space-y-2">
            <label className="inline-flex items-center gap-2 rounded-lg bg-[#8B5CF6]/20 hover:bg-[#8B5CF6]/30 border border-[#8B5CF6]/40 px-4 py-2 text-xs font-semibold text-[#DDD6FE] cursor-pointer">
              <ImagePlus className="h-4 w-4" />
              {uploadingQr ? 'Uploading…' : qrUrl ? 'Replace QR Image' : 'Upload QR Image'}
              <input
                type="file"
                accept="image/jpeg,image/png,image/webp"
                onChange={(e) => void handleQrUpload(e)}
                className="sr-only"
              />
            </label>
            {qrUrl && (
              <button
                type="button"
                onClick={() => {
                  setQrUrl('');
                  setQrPath('');
                }}
                className="ml-2 inline-flex items-center gap-1 rounded-lg bg-white/5 hover:bg-white/10 px-3 py-2 text-xs text-[#FCA5A5]"
              >
                <Trash2 className="h-3.5 w-3.5" /> Remove
              </button>
            )}
            <p className="text-[11px] text-[#8D8DA6]">Stored in Firebase Storage (`paymentSettings/`), JPG/PNG/WEBP, max 5 MB.</p>
          </div>
        </div>

        <button
          type="button"
          disabled={savingUpi || uploadingQr}
          onClick={() => void handleSaveUpi()}
          className="inline-flex items-center gap-2 rounded-xl bg-[#E50914] hover:bg-[#F4111D] disabled:opacity-50 px-5 py-2.5 text-sm font-semibold text-white"
        >
          <Save className="h-4 w-4" />
          {savingUpi ? 'Saving…' : 'Save UPI Settings'}
        </button>
      </div>

      {/* Membership Plan Editor */}
      <div className="rounded-2xl bg-[#11111A] border border-white/[0.08] p-6 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h3 className="text-base font-semibold text-white">Membership Plans</h3>
          <button
            type="button"
            onClick={() =>
              loadPlanIntoForm({
                id: `plan_${Date.now()}`,
                name: '',
                price: 100,
                currency: 'INR',
                durationDays: 365,
                billingCycle: 'Yearly',
                benefits: ['Unlimited authorized video viewing', 'No Free Preview time restriction'],
                enabled: true,
              })
            }
            className="inline-flex items-center gap-1.5 rounded-lg bg-white/10 hover:bg-white/15 px-3 py-1.5 text-xs font-semibold text-white"
          >
            <Plus className="h-3.5 w-3.5" /> New Plan
          </button>
        </div>

        <div className="flex flex-wrap gap-2">
          {plans.map((p) => (
            <div key={p.id} className="inline-flex items-center rounded-xl bg-[#0B0B13] border border-white/10 overflow-hidden">
              <button
                type="button"
                onClick={() => loadPlanIntoForm(p)}
                className={`px-3.5 py-2 text-xs font-medium ${
                  editingPlanId === p.id ? 'bg-[#E50914]/20 text-white' : 'text-[#C4C4D8] hover:text-white'
                }`}
              >
                {p.name} · {p.currency === 'INR' ? '₹' : `${p.currency} `}{p.price}
              </button>
              {isSuperAdmin && p.id !== 'ott_hub_premium' && (
                <button
                  type="button"
                  onClick={() => void handleDeletePlan(p.id)}
                  className="px-2 py-2 text-[#FCA5A5] hover:bg-[#E50914]/20"
                  aria-label={`Delete ${p.name}`}
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              )}
            </div>
          ))}
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
          <label className="block space-y-1.5 lg:col-span-2">
            <span className="text-xs font-medium text-[#D4D4E4]">Plan Name</span>
            <input
              type="text"
              value={planName}
              onChange={(e) => setPlanName(e.target.value)}
              className="w-full rounded-xl bg-[#0B0B13] border border-white/10 px-3.5 py-2.5 text-sm text-white outline-none"
            />
          </label>
          <label className="block space-y-1.5">
            <span className="text-xs font-medium text-[#D4D4E4]">Price ({planCurrency})</span>
            <input
              type="number"
              min="0"
              value={planPrice}
              onChange={(e) => setPlanPrice(e.target.value)}
              className="w-full rounded-xl bg-[#0B0B13] border border-white/10 px-3.5 py-2.5 text-sm text-white outline-none tabular-nums"
            />
          </label>
          <label className="block space-y-1.5">
            <span className="text-xs font-medium text-[#D4D4E4]">Duration (Days)</span>
            <input
              type="number"
              min="1"
              max="3650"
              value={planDays}
              onChange={(e) => setPlanDays(e.target.value)}
              className="w-full rounded-xl bg-[#0B0B13] border border-white/10 px-3.5 py-2.5 text-sm text-white outline-none tabular-nums"
            />
          </label>
          <label className="block space-y-1.5">
            <span className="text-xs font-medium text-[#D4D4E4]">Currency</span>
            <input
              type="text"
              value={planCurrency}
              onChange={(e) => setPlanCurrency(e.target.value.toUpperCase())}
              className="w-full rounded-xl bg-[#0B0B13] border border-white/10 px-3.5 py-2.5 text-sm text-white outline-none"
            />
          </label>
          <label className="block space-y-1.5">
            <span className="text-xs font-medium text-[#D4D4E4]">Billing Cycle Label</span>
            <input
              type="text"
              value={planCycle}
              onChange={(e) => setPlanCycle(e.target.value)}
              placeholder="Yearly"
              className="w-full rounded-xl bg-[#0B0B13] border border-white/10 px-3.5 py-2.5 text-sm text-white outline-none"
            />
          </label>
          <div className="flex items-end pb-2 lg:col-span-2">
            <label className="inline-flex items-center gap-2 text-xs font-semibold text-white cursor-pointer">
              <input
                type="checkbox"
                checked={planEnabled}
                onChange={(e) => setPlanEnabled(e.target.checked)}
                className="h-4 w-4 accent-[#E50914]"
              />
              Plan Enabled for Purchase
            </label>
          </div>
        </div>

        <label className="block space-y-1.5">
          <span className="text-xs font-medium text-[#D4D4E4]">Benefits (one per line — list only supported features)</span>
          <textarea
            rows={5}
            value={planBenefits}
            onChange={(e) => setPlanBenefits(e.target.value)}
            className="w-full rounded-xl bg-[#0B0B13] border border-white/10 px-3.5 py-2.5 text-xs text-white outline-none"
          />
        </label>

        <button
          type="button"
          disabled={savingPlan}
          onClick={() => void handleSavePlan()}
          className="inline-flex items-center gap-2 rounded-xl bg-[#8B5CF6] hover:bg-[#7C3AED] disabled:opacity-50 px-5 py-2.5 text-sm font-semibold text-white"
        >
          <Save className="h-4 w-4" />
          {savingPlan ? 'Saving Plan…' : 'Save Membership Plan'}
        </button>
      </div>
    </div>
  );
}
