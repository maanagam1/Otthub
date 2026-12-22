import { CheckCircle2, Clock, Eye, Sparkles, XCircle } from 'lucide-react';
import type { RequestStatus } from '../../types';

const STATUS_STYLE: Record<RequestStatus, { cls: string; icon: typeof Clock }> = {
  Pending: {
    cls: 'bg-amber-500/15 text-amber-300 border-amber-500/30',
    icon: Clock,
  },
  'Under Review': {
    cls: 'bg-sky-500/15 text-sky-300 border-sky-500/30',
    icon: Eye,
  },
  Approved: {
    cls: 'bg-[#8B5CF6]/20 text-[#DDD6FE] border-[#8B5CF6]/40',
    icon: CheckCircle2,
  },
  Rejected: {
    cls: 'bg-[#E50914]/15 text-[#FCA5A5] border-[#E50914]/35',
    icon: XCircle,
  },
  'Added to OTT HUB': {
    cls: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/35',
    icon: Sparkles,
  },
  Cancelled: {
    cls: 'bg-white/[0.06] text-[#8D8DA6] border-white/10',
    icon: XCircle,
  },
};

export function RequestStatusBadge({ status }: { status: RequestStatus }) {
  const cfg = STATUS_STYLE[status] || STATUS_STYLE.Pending;
  const Icon = cfg.icon;
  return (
    <span className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11px] font-semibold whitespace-nowrap ${cfg.cls}`}>
      <Icon className="h-3 w-3 shrink-0" />
      {status}
    </span>
  );
}

const PROGRESS_STEPS: RequestStatus[] = ['Pending', 'Under Review', 'Approved', 'Added to OTT HUB'];

export function RequestProgressTrack({ status }: { status: RequestStatus }) {
  if (status === 'Rejected' || status === 'Cancelled') {
    return (
      <div className="rounded-lg bg-white/[0.03] border border-white/[0.06] px-3 py-2 text-xs text-[#A1A1B5]">
        {status === 'Cancelled'
          ? 'This request was cancelled by you.'
          : 'This request was declined by the OTT HUB content team.'}
      </div>
    );
  }

  const activeIdx = Math.max(0, PROGRESS_STEPS.indexOf(status));

  return (
    <div className="grid grid-cols-4 gap-1.5">
      {PROGRESS_STEPS.map((step, idx) => {
        const done = idx <= activeIdx;
        return (
          <div key={step} className="space-y-1">
            <div
              className={`h-1.5 rounded-full transition-colors ${
                done
                  ? step === 'Added to OTT HUB'
                    ? 'bg-emerald-400'
                    : 'bg-gradient-to-r from-[#8B5CF6] to-[#E50914]'
                  : 'bg-white/10'
              }`}
            />
            <p className={`text-[10px] leading-tight truncate ${done ? 'text-white font-medium' : 'text-[#707089]'}`}>
              {step === 'Added to OTT HUB' ? 'Added' : step}
            </p>
          </div>
        );
      })}
    </div>
  );
}
