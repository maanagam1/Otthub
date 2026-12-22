import { useMemo, useState } from 'react';
import { Download, Search } from 'lucide-react';
import { exportRowsToCsv } from '../../lib/permissions';
import { formatTimestamp } from '../../utils/format';
import type { AdminLog } from '../../types';

interface AdminAuditLogsTabProps {
  logs: AdminLog[];
}

export function AdminAuditLogsTab({ logs }: AdminAuditLogsTabProps) {
  const [search, setSearch] = useState('');
  const [targetFilter, setTargetFilter] = useState('all');

  const targetTypes = useMemo(() => {
    const s = new Set<string>();
    logs.forEach((l) => l.targetType && s.add(l.targetType));
    return Array.from(s).sort();
  }, [logs]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return logs.filter((l) => {
      if (targetFilter !== 'all' && l.targetType !== targetFilter) return false;
      if (
        q &&
        !l.action.toLowerCase().includes(q) &&
        !(l.details || '').toLowerCase().includes(q) &&
        !(l.adminEmail || '').toLowerCase().includes(q)
      ) {
        return false;
      }
      return true;
    });
  }, [logs, search, targetFilter]);

  const handleExport = () => {
    exportRowsToCsv(
      `ott-hub-audit-logs-${new Date().toISOString().slice(0, 10)}.csv`,
      ['Log ID', 'Actor Email', 'Role', 'Action', 'Target Type', 'Target ID', 'Details', 'Result'],
      filtered.map((l) => [l.id, l.adminEmail || l.adminUid, l.actorRole || 'ADMIN', l.action, l.targetType, l.targetId || '', l.details || '', l.result || 'success'])
    );
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap gap-2.5 flex-1">
          <div className="relative flex-1 min-w-[220px] max-w-sm">
            <Search className="h-4 w-4 text-[#707089] absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search action, actor email, details..."
              className="w-full rounded-lg bg-[#11111A] border border-white/10 pl-9 pr-3 py-2 text-xs text-white"
            />
          </div>
          <select
            value={targetFilter}
            onChange={(e) => setTargetFilter(e.target.value)}
            className="rounded-lg bg-[#11111A] border border-white/10 px-3 py-2 text-xs text-white"
          >
            <option value="all">All Target Types</option>
            {targetTypes.map((t) => (
              <option key={t} value={t}>{t}</option>
            ))}
          </select>
        </div>

        <button
          type="button"
          onClick={handleExport}
          className="inline-flex items-center gap-1.5 rounded-lg bg-white/10 hover:bg-white/15 px-3.5 py-2 text-xs font-semibold text-white"
        >
          <Download className="h-3.5 w-3.5" /> Export CSV
        </button>
      </div>

      <div className="rounded-2xl bg-[#11111A] border border-white/[0.06] overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-white/[0.03] text-[#8D8DA6] border-b border-white/[0.06]">
              <tr>
                <th className="py-3 px-4">Timestamp</th>
                <th className="py-3 px-4">Actor / Role</th>
                <th className="py-3 px-4">Action</th>
                <th className="py-3 px-4">Target</th>
                <th className="py-3 px-4">Summary</th>
                <th className="py-3 px-4">Result</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/[0.05]">
              {filtered.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-12 text-center text-[#8D8DA6]">No matching audit logs found.</td>
                </tr>
              ) : (
                filtered.map((l) => (
                  <tr key={l.id} className="hover:bg-white/[0.02]">
                    <td className="py-3 px-4 text-[#8D8DA6] whitespace-nowrap">{formatTimestamp(l.createdAt)}</td>
                    <td className="py-3 px-4">
                      <p className="text-white font-medium">{l.adminEmail || l.adminUid.slice(0, 10)}</p>
                      <p className="text-[10px] text-[#C4B5FD] uppercase">{l.actorRole || 'ADMIN'}</p>
                    </td>
                    <td className="py-3 px-4 text-white font-semibold">{l.action}</td>
                    <td className="py-3 px-4 text-[#A1A1B5]">{l.targetType}{l.targetId ? ` (${l.targetId.slice(0, 10)})` : ''}</td>
                    <td className="py-3 px-4 text-[#D4D4E4] max-w-xs truncate">{l.details || '—'}</td>
                    <td className="py-3 px-4">
                      <span className={`px-2 py-0.5 rounded text-[10px] font-semibold uppercase ${l.result === 'failure' ? 'bg-[#E50914]/15 text-[#FCA5A5]' : 'bg-emerald-500/15 text-emerald-300'}`}>
                        {l.result || 'success'}
                      </span>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
      <p className="text-[11px] text-[#707089]">
        Audit logs are append-only and immutable under Firestore security rules—no admin can edit or delete existing records.
      </p>
    </div>
  );
}
