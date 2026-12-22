import { ShieldAlert } from 'lucide-react';
import { Link } from 'react-router-dom';

interface CopyrightNoticeProps {
  variant?: 'default' | 'compact';
  className?: string;
}

export function CopyrightNotice({ variant = 'default', className = '' }: CopyrightNoticeProps) {
  if (variant === 'compact') {
    return (
      <div
        className={`rounded-xl border border-white/[0.08] bg-white/[0.03] px-3.5 py-2.5 text-[11px] leading-relaxed text-[#A1A1AA] ${className}`}
      >
        <span>
          All third-party trademarks and intellectual property belong to their respective owners.
          OTT HUB does not claim ownership of third-party content. Content is made available only
          where the necessary rights or permissions exist. Copyright concerns can be submitted
          through our{' '}
          <Link
            to="/copyright#complaint-form"
            className="text-violet-300 underline decoration-violet-400/50 underline-offset-2 hover:text-white transition-colors"
          >
            Copyright Complaint Form
          </Link>
          .
        </span>
      </div>
    );
  }

  return (
    <div
      className={`rounded-2xl border border-white/[0.08] bg-[#0D1018]/90 px-4 py-3.5 text-xs leading-relaxed text-[#B4B4BD] flex items-start gap-3 ${className}`}
    >
      <ShieldAlert className="w-4 h-4 text-violet-400 shrink-0 mt-0.5" />
      <p>
        All third-party trademarks and intellectual property belong to their respective owners. OTT
        HUB does not claim ownership of third-party content. Content is made available only where
        the necessary rights or permissions exist. Copyright concerns can be submitted through our{' '}
        <Link
          to="/copyright#complaint-form"
          className="text-violet-300 hover:text-white underline decoration-violet-400/60 underline-offset-2 font-medium transition-colors"
        >
          Copyright Complaint Form
        </Link>
        .
      </p>
    </div>
  );
}
