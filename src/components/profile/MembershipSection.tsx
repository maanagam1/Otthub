import { Link } from 'react-router-dom';
import { Crown, ShieldCheck, Clock, ArrowRight } from 'lucide-react';
import { useAuth } from '../../contexts/AuthContext';
import { useMyMembership, useMyPaymentRequests } from '../../hooks/useMonetization';
import { formatShortDate } from '../../services/monetization';

export function MembershipSection() {
  const { user } = useAuth();
  const { entitlement, isLoading } = useMyMembership(user?.uid);
  const { data: myPayments = [] } = useMyPaymentRequests(user?.uid);

  const mem = entitlement.membership;

  return (
    <div className="rounded-2xl bg-[#11111A] border border-white/[0.08] p-6 space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div
            className={`h-11 w-11 rounded-xl border flex items-center justify-center ${
              entitlement.isPremiumActive
                ? 'bg-emerald-500/15 border-emerald-500/35 text-emerald-300'
                : entitlement.tier === 'expired'
                ? 'bg-amber-500/15 border-amber-500/35 text-amber-300'
                : 'bg-[#E50914]/15 border-[#E50914]/35 text-[#FCA5A5]'
            }`}
          >
            {entitlement.isPremiumActive ? <Crown className="h-5 w-5" /> : <Clock className="h-5 w-5" />}
          </div>
          <div>
            <h2 className="font-display text-lg font-semibold text-white">Membership & Plan</h2>
            <p className="text-xs text-[#9A9AB2]">
              {isLoading
                ? 'Checking membership status…'
                : entitlement.isPremiumActive
                ? entitlement.tier === 'admin_grant'
                  ? 'Active Admin-Granted Premium'
                  : 'Active Paid Premium Membership'
                : entitlement.tier === 'expired'
                ? 'Membership Expired — Free Preview rules apply'
                : 'Free Plan — Preview timer applies'}
            </p>
          </div>
        </div>

        <Link
          to="/premium"
          className="inline-flex items-center gap-1.5 rounded-lg bg-[#E50914] hover:bg-[#F4111D] px-4 py-2 text-xs font-semibold text-white transition-colors"
        >
          <Crown className="h-3.5 w-3.5" />
          {entitlement.isPremiumActive ? 'Renew / Manage' : 'Buy Premium'}
          <ArrowRight className="h-3.5 w-3.5" />
        </Link>
      </div>

      {mem ? (
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          <div className="rounded-xl bg-[#0B0B13] border border-white/[0.06] p-3">
            <p className="text-[11px] text-[#8D8DA6]">Plan</p>
            <p className="text-xs font-semibold text-white mt-1 truncate">{mem.planName}</p>
          </div>
          <div className="rounded-xl bg-[#0B0B13] border border-white/[0.06] p-3">
            <p className="text-[11px] text-[#8D8DA6]">Source</p>
            <p className="text-xs font-semibold text-[#DDD6FE] mt-1 inline-flex items-center gap-1">
              <ShieldCheck className="h-3 w-3" />
              {mem.source === 'ADMIN_GRANT' ? 'Admin Grant' : 'Paid UPI'}
            </p>
          </div>
          <div className="rounded-xl bg-[#0B0B13] border border-white/[0.06] p-3">
            <p className="text-[11px] text-[#8D8DA6]">Valid Until</p>
            <p className="text-xs font-semibold text-white mt-1">{formatShortDate(mem.expiryDate)}</p>
          </div>
          <div className="rounded-xl bg-[#0B0B13] border border-white/[0.06] p-3">
            <p className="text-[11px] text-[#8D8DA6]">Remaining</p>
            <p className="text-xs font-semibold text-emerald-300 mt-1 tabular-nums">
              {entitlement.isPremiumActive ? `${entitlement.remainingDays} days` : '0 days'}
            </p>
          </div>
        </div>
      ) : (
        <div className="rounded-xl bg-[#0B0B13] border border-white/[0.06] p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
          <span className="text-[#A1A1B5]">
            Upgrade to <strong className="text-white">OTT HUB Premium</strong> to enjoy unlimited viewing with no Free Preview timer limits.
          </span>
        </div>
      )}

      {myPayments.length > 0 && (
        <div className="pt-3 border-t border-white/[0.06]">
          <p className="text-xs font-semibold text-white mb-2">Recent Payment Requests</p>
          <div className="space-y-2">
            {myPayments.slice(0, 3).map((pr) => (
              <div
                key={pr.paymentRequestId}
                className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-[#0B0B13] border border-white/[0.05] px-3 py-2 text-xs"
              >
                <div>
                  <span className="font-medium text-white">{pr.planName}</span>
                  <span className="text-[#8D8DA6] ml-2 font-mono text-[11px]">{pr.transactionId}</span>
                </div>
                <div className="flex items-center gap-3">
                  <span className="text-[#D4D4E4] tabular-nums">
                    {pr.currency === 'INR' ? '₹' : `${pr.currency} `}{pr.amountPaid}
                  </span>
                  <span
                    className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                      pr.status === 'Approved'
                        ? 'bg-emerald-500/15 text-emerald-300'
                        : pr.status === 'Rejected'
                        ? 'bg-[#E50914]/15 text-[#FCA5A5]'
                        : 'bg-amber-500/15 text-amber-300'
                    }`}
                  >
                    {pr.status}
                  </span>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
