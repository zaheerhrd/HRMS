import React, { useState, useEffect } from 'react';
import { AuditLog } from '../../types/hrms.ts';
import { useAuth } from '../../context/AuthContext.tsx';
import { DataTable, Column } from '../common/DataTable.tsx';
import { Modal } from '../common/Modal.tsx';
import { Shield, Eye } from 'lucide-react';
import { formatActionLabel, formatModuleLabel, formatTableNameLabel } from '../../utils/uiLabels.ts';

export const AuditLogViewer: React.FC = () => {
  const { authFetch } = useAuth();
  const [logs, setLogs] = useState<AuditLog[]>([]);
  const [loading, setLoading] = useState(false);
  const [selectedLog, setSelectedLog] = useState<AuditLog | null>(null);

  const fetchLogs = async () => {
    try {
      setLoading(true);
      const res = await authFetch('/api/audit-logs?limit=100');
      if (res.ok) setLogs(await res.json());
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchLogs();
  }, []);

  const getActionBadge = (action: string) => {
    switch (action) {
      case 'CREATE':
        return 'bg-emerald-50 text-emerald-700 border-emerald-200';
      case 'UPDATE':
        return 'bg-amber-50 text-amber-700 border-amber-200';
      case 'DELETE':
      case 'DEACTIVATE':
        return 'bg-rose-50 text-rose-700 border-rose-200';
      case 'ACTIVATE':
        return 'bg-blue-50 text-blue-700 border-blue-200';
      case 'PERMISSION_CHANGE':
        return 'bg-purple-50 text-purple-700 border-purple-200';
      default:
        return 'bg-slate-100 text-slate-700 border-slate-200';
    }
  };

  const columns: Column<AuditLog>[] = [
    {
      key: 'performedAt',
      header: 'Timestamp',
      render: (l) => (
        <span className="font-mono text-xs text-slate-600">
          {new Date(l.performedAt).toLocaleString()}
        </span>
      ),
      width: '180px',
    },
    {
      key: 'action',
      header: 'Action',
      render: (l) => (
        <span
          className={`inline-flex items-center whitespace-nowrap px-2 py-0.5 rounded text-xs font-semibold border ${getActionBadge(
            l.action
          )}`}
        >
          {formatActionLabel(l.action)}
        </span>
      ),
      width: '160px',
    },
    {
      key: 'module',
      header: 'Module / Table',
      render: (l) => (
        <div>
          <span className="font-semibold text-slate-900 text-xs">{formatModuleLabel(l.module)}</span>
          <div className="text-[11px] text-slate-500">{formatTableNameLabel(l.tableName)}</div>
        </div>
      ),
      width: '190px',
    },
    {
      key: 'user',
      header: 'Actor',
      render: (l) => (
        <div className="text-xs">
          <span className="font-medium text-slate-800">
            {l.userFirstName ? `${l.userFirstName} ${l.userLastName}` : 'System / Admin'}
          </span>
          <div className="text-slate-400 font-mono text-[10px]">{l.ipAddress || 'Internal'}</div>
        </div>
      ),
    },
    {
      key: 'recordId',
      header: 'Record Identifier',
      render: (l) => (
        <span className="font-mono text-xs text-slate-500 truncate max-w-xs block">
          {l.recordId}
        </span>
      ),
    },
  ];

  return (
    <div className="space-y-6">
      <DataTable
        title="Immutable Security & Audit Ledger"
        subtitle="Cryptographically backed audit records capturing every creation, update, state transition, and authorization modification."
        data={logs}
        columns={columns}
        onView={(log) => setSelectedLog(log)}
        loading={loading}
        onRefresh={fetchLogs}
        searchPlaceholder="Search audit logs by action, table, record ID..."
      />

      {/* Log Detail Inspector Modal */}
      <Modal
        isOpen={Boolean(selectedLog)}
        onClose={() => setSelectedLog(null)}
        title="Audit Record Detail"
        subtitle="Complete snapshot of previous and updated entity states."
        maxWidth="3xl"
      >
        {selectedLog && (
          <div className="space-y-4 text-xs">
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 p-3 bg-slate-50 rounded-lg border border-slate-200">
              <div>
                <span className="text-slate-400 block text-[10px] uppercase font-bold">Action</span>
                <span className="font-semibold text-slate-800">{formatActionLabel(selectedLog.action)}</span>
              </div>
              <div>
                <span className="text-slate-400 block text-[10px] uppercase font-bold">Module</span>
                <span className="font-semibold text-slate-800">{formatModuleLabel(selectedLog.module)}</span>
              </div>
              <div>
                <span className="text-slate-400 block text-[10px] uppercase font-bold">Record Type</span>
                <span className="font-medium text-slate-800">{formatTableNameLabel(selectedLog.tableName)}</span>
              </div>
              <div>
                <span className="text-slate-400 block text-[10px] uppercase font-bold">IP Address</span>
                <span className="font-mono text-slate-800">{selectedLog.ipAddress || 'Internal'}</span>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <span className="font-semibold text-slate-700 block mb-1">Previous State</span>
                <pre className="p-3 bg-slate-900 text-slate-100 rounded-lg text-[11px] font-mono overflow-x-auto max-h-64">
                  {selectedLog.previousState
                    ? JSON.stringify(selectedLog.previousState, null, 2)
                    : '// Record did not exist prior to this event'}
                </pre>
              </div>

              <div>
                <span className="font-semibold text-slate-700 block mb-1">New State</span>
                <pre className="p-3 bg-slate-900 text-emerald-300 rounded-lg text-[11px] font-mono overflow-x-auto max-h-64">
                  {selectedLog.newState
                    ? JSON.stringify(selectedLog.newState, null, 2)
                    : '// No new state available'}
                </pre>
              </div>
            </div>

            <div className="pt-4 border-t border-slate-200 flex justify-end">
              <button
                type="button"
                onClick={() => setSelectedLog(null)}
                className="px-4 py-2 text-sm font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 transition-colors"
              >
                Close
              </button>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
};
