import { useMemo } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  Clock,
  Crown,
  Gift,
  IndianRupee,
  TrendingUp,
  Users,
  CheckCircle2,
  XCircle,
  AlertCircle,
} from 'lucide-react';
import { formatShortDate, toMillis } from '../../services/monetization';
import type {
  FreePreviewUsage,
  MonetizationLog,
  PaymentRequest,
  UserMembership,
  UserProfile,
} from '../../types';

interface Props {
  users: UserProfile[];
  memberships: UserMembership[];
  payments: PaymentRequest[];
  previewUsage: FreePreviewUsage[];
  logs: MonetizationLog[];
}

export function AdminMonetizationOverviewTab({
  users,
  memberships,
  payments,
  previewUsage,
  logs,
}: Props) {
  const stats = useMemo(() => {
    const now = Date.now();
    const dayStart = new Date();
    dayStart.setHours(0, 0, 0, 0);
    const monthStart = new Date(dayStart.getFullYear(), dayStart.getMonth(), 1);
    const yearStart = new Date(dayStart.getFullYear(), 0, 1);

    let activePaid = 0;
    let activeGrant = 0;
    let expiredCount = 0;

    for (const m of memberships) {
      const expMs = toMillis(m.expiryDate);
      if (m.status === 'active' && expMs > now) {
        if (m.source === 'ADMIN_GRANT') activeGrant += 1;
        else activePaid += 1;
      } else {
        expiredCount += 1;
      }
    }

    const freeUsers = Math.max(0, users.length - activePaid - activeGrant);

    // Strictly verified PAID_UPI approved payments only (NEVER pending/rejected/refunded/ADMIN_GRANT)
    const approvedPayments = payments.filter((p) => p.status === 'Approved');
    const pendingPayments = payments.filter((p) => p.status === 'Pending' || p.status === 'Under Review');
    const rejectedPayments = payments.filter((p) => p.status === 'Rejected');

    let dailyRev = 0;
    let monthlyRev = 0;
    let yearlyRev = 0;
    let totalRev = 0;

    for (const p of approvedPayments) {
      const amt = Number(p.amountPaid || 0);
      totalRev += amt;
      const ms = toMillis(p.reviewedAt || p.createdAt);
      if (ms >= dayStart.getTime()) dailyRev += amt;
      if (ms >= monthStart.getTime()) monthlyRev += amt;
      if (ms >= yearStart.getTime()) yearlyRev += amt;
    }

    const previewStarted = previewUsage.length;
    const previewCompleted = previewUsage.filter((u) => u.completed).length;
    const completionRate = previewStarted > 0 ? Math.round((previewCompleted / previewStarted) * 100) : 0;
    const conversionRate =
      previewCompleted > 0
        ? Math.min(100, Math.round((activePaid / previewCompleted) * 100))
        : users.length > 0
        ? Math.round((activePaid / users.length) * 100)
        : 0;

    return {
      totalUsers: users.length,
      freeUsers,
      activePaid,
      activeGrant,
      expiredCount,
      approvedCount: approvedPayments.length,
      pendingCount: pendingPayments.length,
      rejectedCount: rejectedPayments.length,
      dailyRev,
      monthlyRev,
      yearlyRev,
      totalRev,
      previewStarted,
      previewCompleted,
      completionRate,
      conversionRate,
    };
  }, [users, memberships, payments, previewUsage]);

  const membershipPie = [
    { name: 'Free Users', value: stats.freeUsers, color: '#64748B' },
    { name: 'Paid Premium', value: stats.activePaid, color: '#10B981' },
    { name: 'Admin Grant', value: stats.activeGrant, color: '#8B5CF6' },
    { name: 'Expired/Inactive', value: stats.expiredCount, color: '#F59E0B' },
  ].filter((d) => d.value > 0);

  const revenueBars = [
    { period: 'Today', revenue: stats.dailyRev },
    { period: 'This Month', revenue: stats.monthlyRev },
    { period: 'This Year', revenue: stats.yearlyRev },
    { period: 'All Time', revenue: stats.totalRev },
  ];

  const cards = [
    { label: 'Verified Revenue (Total)', value: `₹${stats.totalRev.toLocaleString('en-IN')}`, icon: IndianRupee, tone: 'text-emerald-300', sub: 'Approved UPI payments only' },
    { label: 'Monthly Revenue', value: `₹${stats.monthlyRev.toLocaleString('en-IN')}`, icon: TrendingUp, tone: 'text-emerald-300', sub: `Today: ₹${stats.dailyRev.toLocaleString('en-IN')}` },
    { label: 'Active Paid Premium', value: String(stats.activePaid), icon: Crown, tone: 'text-[#FCA5A5]', sub: `Yearly rev: ₹${stats.yearlyRev.toLocaleString('en-IN')}` },
    { label: 'Admin Free Grants', value: String(stats.activeGrant), icon: Gift, tone: 'text-[#DDD6FE]', sub: 'Excluded from revenue' },
    { label: 'Free Users', value: String(stats.freeUsers), icon: Users, tone: 'text-[#D4D4E4]', sub: `${stats.expiredCount} expired memberships` },
    { label: 'Pending Payments', value: String(stats.pendingCount), icon: AlertCircle, tone: 'text-amber-300', sub: `${stats.approvedCount} approved · ${stats.rejectedCount} rejected` },
    { label: 'Previews Completed', value: String(stats.previewCompleted), icon: Clock, tone: 'text-sky-300', sub: `${stats.completionRate}% of ${stats.previewStarted} started` },
    { label: 'Conversion Rate', value: `${stats.conversionRate}%`, icon: CheckCircle2, tone: 'text-emerald-300', sub: 'Active paid vs completed previews' },
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="font-display text-xl font-bold text-white">Monetization Analytics</h2>
          <p className="text-xs text-[#9A9AB2] mt-0.5">
            Live Firestore revenue & membership metrics. Pending, Rejected, and Admin-Granted memberships are strictly excluded from revenue.
          </p>
        </div>
      </div>

      {/* KPI Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {cards.map((c) => (
          <div
            key={c.label}
            className="rounded-2xl bg-[#11111A] border border-white/[0.08] p-5 space-y-2"
          >
            <div className="flex items-center justify-between">
              <span className="text-xs text-[#9A9AB2]">{c.label}</span>
              <c.icon className={`h-4 w-4 ${c.tone}`} />
            </div>
            <p className="font-display text-2xl font-bold text-white tabular-nums">{c.value}</p>
            <p className="text-[11px] text-[#7D7D98]">{c.sub}</p>
          </div>
        ))}
      </div>

      {/* Charts */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <div className="lg:col-span-7 rounded-2xl bg-[#11111A] border border-white/[0.08] p-5">
          <h3 className="text-sm font-semibold text-white mb-4">Verified UPI Revenue (INR)</h3>
          <div className="h-[260px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={revenueBars}>
                <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.06)" />
                <XAxis dataKey="period" stroke="#9A9AB2" fontSize={11} />
                <YAxis stroke="#9A9AB2" fontSize={11} />
                <Tooltip
                  contentStyle={{
                    backgroundColor: '#0D0D16',
                    borderColor: 'rgba(255,255,255,0.12)',
                    borderRadius: '12px',
                    fontSize: '12px',
                    color: '#fff',
                  }}
                />
                <Bar dataKey="revenue" fill="#E50914" radius={[8, 8, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="lg:col-span-5 rounded-2xl bg-[#11111A] border border-white/[0.08] p-5">
          <h3 className="text-sm font-semibold text-white mb-4">Audience Breakdown</h3>
          {membershipPie.length === 0 ? (
            <div className="h-[260px] flex items-center justify-center text-xs text-[#8D8DA6]">
              No membership data recorded yet.
            </div>
          ) : (
            <div className="h-[260px] w-full">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={membershipPie}
                    dataKey="value"
                    nameKey="name"
                    cx="50%"
                    cy="50%"
                    innerRadius={55}
                    outerRadius={88}
                    paddingAngle={3}
                  >
                    {membershipPie.map((entry) => (
                      <Cell key={entry.name} fill={entry.color} />
                    ))}
                  </Pie>
                  <Tooltip
                    contentStyle={{
                      backgroundColor: '#0D0D16',
                      borderColor: 'rgba(255,255,255,0.12)',
                      borderRadius: '12px',
                      fontSize: '12px',
                      color: '#fff',
                    }}
                  />
                </PieChart>
              </ResponsiveContainer>
            </div>
          )}
          <div className="flex flex-wrap justify-center gap-3 mt-2 text-[11px] text-[#C4C4D8]">
            {membershipPie.map((item) => (
              <span key={item.name} className="inline-flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: item.color }} />
                {item.name}: {item.value}
              </span>
            ))}
          </div>
        </div>
      </div>

      {/* Recent Immutable Monetization Logs */}
      <div className="rounded-2xl bg-[#11111A] border border-white/[0.08] p-5">
        <h3 className="text-sm font-semibold text-white mb-3">Recent Monetization Audit Logs</h3>
        {logs.length === 0 ? (
          <p className="text-xs text-[#8D8DA6]">No monetization events logged yet.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs min-w-[680px]">
              <thead>
                <tr className="border-b border-white/10 text-[#8D8DA6]">
                  <th className="py-2 pr-4 font-medium">Action</th>
                  <th className="py-2 pr-4 font-medium">Actor</th>
                  <th className="py-2 pr-4 font-medium">Details</th>
                  <th className="py-2 font-medium">Date</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/[0.05]">
                {logs.slice(0, 12).map((log) => (
                  <tr key={log.id} className="text-[#D4D4E4]">
                    <td className="py-2.5 pr-4 font-medium text-white inline-flex items-center gap-1.5">
                      {log.action.toLowerCase().includes('reject') || log.action.toLowerCase().includes('revoke') ? (
                        <XCircle className="h-3.5 w-3.5 text-[#FCA5A5] shrink-0" />
                      ) : (
                        <CheckCircle2 className="h-3.5 w-3.5 text-emerald-400 shrink-0" />
                      )}
                      {log.action}
                    </td>
                    <td className="py-2.5 pr-4 text-[#A1A1B5]">{log.actorEmail || log.actorUid}</td>
                    <td className="py-2.5 pr-4 text-[#B8B8CE]">{log.details || log.reason || '—'}</td>
                    <td className="py-2.5 text-[#8D8DA6]">{formatShortDate(log.createdAt)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
