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
import { Download, Printer } from 'lucide-react';
import { exportRowsToCsv } from '../../lib/permissions';
import { formatViews } from '../../utils/format';
import type {
  AnalyticsEvent,
  DownloadLogItem,
  Movie,
  MovieRequest,
  Series,
  UserProfile,
  WatchProgressItem,
} from '../../types';

const PIE_COLORS = ['#E50914', '#8B5CF6', '#38BDF8', '#10B981', '#F59E0B', '#EC4899'];

interface AdminAnalyticsTabProps {
  users: UserProfile[];
  movies: Movie[];
  series: Series[];
  requests: MovieRequest[];
  watchProgress: WatchProgressItem[];
  downloadLogs: DownloadLogItem[];
  analyticsEvents: AnalyticsEvent[];
}

export function AdminAnalyticsTab({
  users,
  movies,
  series,
  requests,
  watchProgress,
  downloadLogs,
  analyticsEvents,
}: AdminAnalyticsTabProps) {
  const stats = useMemo(() => {
    const completedWatch = watchProgress.filter((w) => (w.progressPercent || 0) >= 85).length;
    const completionRate = watchProgress.length > 0 ? Math.round((completedWatch / watchProgress.length) * 100) : 0;
    const avgDurationMin =
      watchProgress.length > 0
        ? Math.round(watchProgress.reduce((s, w) => s + (w.progressSeconds || 0), 0) / watchProgress.length / 60)
        : 0;

    const approvedReqs = requests.filter((r) => r.status === 'Approved' || r.status === 'Added to OTT HUB').length;
    const addedReqs = requests.filter((r) => r.status === 'Added to OTT HUB').length;
    const approvalRate = requests.length > 0 ? Math.round((approvedReqs / requests.length) * 100) : 0;
    const reqCompletionRate = requests.length > 0 ? Math.round((addedReqs / requests.length) * 100) : 0;

    const playbackErrors = analyticsEvents.filter((e) => e.eventType === 'playback_error').length;
    const bufferingEvents = analyticsEvents.filter((e) => e.eventType === 'buffering').length;
    const completedDL = downloadLogs.filter((d) => d.status === 'completed').length;
    const failedDL = downloadLogs.filter((d) => d.status === 'failed').length;

    return {
      completionRate,
      avgDurationMin,
      approvalRate,
      reqCompletionRate,
      playbackErrors,
      bufferingEvents,
      completedDL,
      failedDL,
      totalDL: downloadLogs.length,
    };
  }, [watchProgress, requests, analyticsEvents, downloadLogs]);

  const langData = useMemo(() => {
    const map = new Map<string, number>();
    [...movies, ...series].forEach((item) => {
      const l = item.language || 'Other';
      map.set(l, (map.get(l) || 0) + (item.views || 0));
    });
    return Array.from(map.entries())
      .map(([name, value]) => ({ name, value }))
      .sort((a, b) => b.value - a.value)
      .slice(0, 6);
  }, [movies, series]);

  const genreData = useMemo(() => {
    const map = new Map<string, number>();
    [...movies, ...series].forEach((item) => {
      (item.genres || []).forEach((g) => map.set(g, (map.get(g) || 0) + (item.views || 0)));
    });
    return Array.from(map.entries())
      .map(([name, views]) => ({ name, views }))
      .sort((a, b) => b.views - a.views)
      .slice(0, 6);
  }, [movies, series]);

  const handleExportCsv = () => {
    exportRowsToCsv(
      `ott-hub-analytics-${new Date().toISOString().slice(0, 10)}.csv`,
      ['Type', 'Title', 'Language', 'Year', 'Views', 'Status'],
      [
        ...movies.map((m) => ['Movie', m.title, m.language, m.year, m.views || 0, m.status]),
        ...series.map((s) => ['Series', s.title, s.language, s.year, s.views || 0, s.status]),
      ]
    );
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3 print:hidden">
        <div>
          <h2 className="font-display text-2xl font-bold text-white">Analytics & Reports</h2>
          <p className="text-xs text-[#8D8DA6] mt-0.5">Real metrics calculated exclusively from stored Firestore data.</p>
        </div>
        <div className="flex gap-2">
          <button
            type="button"
            onClick={handleExportCsv}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#8B5CF6] hover:bg-[#7C3AED] px-4 py-2 text-xs font-semibold text-white"
          >
            <Download className="h-3.5 w-3.5" /> Export CSV
          </button>
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-1.5 rounded-lg bg-white/10 hover:bg-white/15 px-4 py-2 text-xs font-semibold text-white"
          >
            <Printer className="h-3.5 w-3.5" /> Print Report
          </button>
        </div>
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
        {[
          { label: 'Registered Users', value: users.length },
          { label: 'Avg Watch Duration', value: `${stats.avgDurationMin}m` },
          { label: 'Completion Rate', value: `${stats.completionRate}%` },
          { label: 'Req Approval Rate', value: `${stats.approvalRate}%` },
          { label: 'Req Added Rate', value: `${stats.reqCompletionRate}%` },
          { label: 'Playback Errors', value: stats.playbackErrors },
        ].map((k) => (
          <div key={k.label} className="rounded-xl bg-[#11111A] border border-white/[0.06] p-4">
            <p className="text-[11px] text-[#8D8DA6]">{k.label}</p>
            <p className="mt-1 font-display text-2xl font-bold text-white tabular-nums">{k.value}</p>
          </div>
        ))}
      </div>

      <div className="grid lg:grid-cols-2 gap-5">
        <div className="rounded-2xl bg-[#11111A] border border-white/[0.06] p-5">
          <h3 className="font-display text-base font-semibold text-white mb-4">Views by Genre</h3>
          {genreData.length === 0 ? (
            <p className="py-16 text-center text-xs text-[#8D8DA6]">No genre analytics available yet.</p>
          ) : (
            <div className="h-[240px]">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={genreData}>
                  <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.05)" vertical={false} />
                  <XAxis dataKey="name" tick={{ fill: '#8D8DA6', fontSize: 11 }} axisLine={false} tickLine={false} />
                  <YAxis tick={{ fill: '#8D8DA6', fontSize: 11 }} axisLine={false} tickLine={false} />
                  <Tooltip contentStyle={{ background: '#171724', border: '1px solid rgba(255,255,255,0.12)', borderRadius: 10, fontSize: 12 }} />
                  <Bar dataKey="views" fill="#8B5CF6" radius={[6, 6, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>

        <div className="rounded-2xl bg-[#11111A] border border-white/[0.06] p-5">
          <h3 className="font-display text-base font-semibold text-white mb-4">Views by Language</h3>
          {langData.length === 0 ? (
            <p className="py-16 text-center text-xs text-[#8D8DA6]">No language analytics available yet.</p>
          ) : (
            <div className="h-[240px]">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie data={langData} dataKey="value" nameKey="name" innerRadius={55} outerRadius={88} paddingAngle={3}>
                    {langData.map((_, i) => (
                      <Cell key={i} fill={PIE_COLORS[i % PIE_COLORS.length]} />
                    ))}
                  </Pie>
                  <Tooltip contentStyle={{ background: '#171724', border: '1px solid rgba(255,255,255,0.12)', borderRadius: 10, fontSize: 12 }} />
                </PieChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>
      </div>

      {/* Downloads & Player Breakdown */}
      <div className="grid md:grid-cols-2 gap-5">
        <div className="rounded-2xl bg-[#11111A] border border-white/[0.06] p-5 space-y-2 text-xs">
          <h3 className="font-display text-sm font-semibold text-white mb-2">Download Activity</h3>
          <div className="flex justify-between py-1.5 border-b border-white/[0.05]"><span className="text-[#A1A1B5]">Total Download Attempts</span><span className="text-white font-semibold tabular-nums">{stats.totalDL}</span></div>
          <div className="flex justify-between py-1.5 border-b border-white/[0.05]"><span className="text-[#A1A1B5]">Completed Downloads</span><span className="text-emerald-300 font-semibold tabular-nums">{stats.completedDL}</span></div>
          <div className="flex justify-between py-1.5"><span className="text-[#A1A1B5]">Failed Downloads</span><span className="text-[#FCA5A5] font-semibold tabular-nums">{stats.failedDL}</span></div>
        </div>

        <div className="rounded-2xl bg-[#11111A] border border-white/[0.06] p-5 space-y-2 text-xs">
          <h3 className="font-display text-sm font-semibold text-white mb-2">Player Health Summary</h3>
          <div className="flex justify-between py-1.5 border-b border-white/[0.05]"><span className="text-[#A1A1B5]">Recorded Analytics Events</span><span className="text-white font-semibold tabular-nums">{analyticsEvents.length}</span></div>
          <div className="flex justify-between py-1.5 border-b border-white/[0.05]"><span className="text-[#A1A1B5]">Playback Errors</span><span className="text-[#FCA5A5] font-semibold tabular-nums">{stats.playbackErrors}</span></div>
          <div className="flex justify-between py-1.5"><span className="text-[#A1A1B5]">Buffering Events</span><span className="text-amber-300 font-semibold tabular-nums">{stats.bufferingEvents}</span></div>
        </div>
      </div>

      {/* Top Titles Table */}
      <div className="rounded-2xl bg-[#11111A] border border-white/[0.06] overflow-hidden">
        <div className="px-5 py-3 border-b border-white/[0.06]">
          <h3 className="font-display text-sm font-semibold text-white">Top Performing Titles</h3>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-white/[0.03] text-[#8D8DA6]">
              <tr>
                <th className="py-2.5 px-4">Title</th>
                <th className="py-2.5 px-4">Language</th>
                <th className="py-2.5 px-4">Year</th>
                <th className="py-2.5 px-4 text-right">Views</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/[0.05]">
              {[...movies, ...series]
                .sort((a, b) => (b.views || 0) - (a.views || 0))
                .slice(0, 10)
                .map((item) => (
                  <tr key={item.id}>
                    <td className="py-2.5 px-4 text-white font-medium">{item.title}</td>
                    <td className="py-2.5 px-4 text-[#A1A1B5]">{item.language}</td>
                    <td className="py-2.5 px-4 text-[#8D8DA6] tabular-nums">{item.year}</td>
                    <td className="py-2.5 px-4 text-right text-white tabular-nums">{formatViews(item.views || 0)}</td>
                  </tr>
                ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
