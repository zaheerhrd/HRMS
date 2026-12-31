import React, { useState, useEffect } from 'react';
import { useAuth } from '../../context/AuthContext';
import { useMss } from './MssContext';
import {
  FileSpreadsheet,
  Download,
  Filter,
  Search,
  RefreshCw,
  Calendar,
  Users,
  Clock,
  CheckCircle2,
  AlertCircle,
  FileText,
} from 'lucide-react';

import { useCompany } from '../../context/CompanyContext.tsx';
import { exportTableToPDF } from '../../utils/pdfExport.ts';

export const MssTeamReportsSubView: React.FC = () => {
  const { authFetch } = useAuth();
  const { selectedCompany } = useCompany();
  const { activeManagerId, managerProfile } = useMss();

  const [reportType, setReportType] = useState<'ATTENDANCE' | 'LEAVE' | 'WORKFORCE'>('ATTENDANCE');
  const [reportData, setReportData] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [searchTerm, setSearchTerm] = useState('');
  const [startDate, setStartDate] = useState(
    new Date(Date.now() - 30 * 86400000).toISOString().split('T')[0]
  );
  const [endDate, setEndDate] = useState(
    new Date().toISOString().split('T')[0]
  );

  const fetchReports = async () => {
    try {
      setLoading(true);
      setError(null);
      const queryParams = new URLSearchParams();
      if (activeManagerId) queryParams.append('asManagerId', activeManagerId);
      queryParams.append('type', reportType);
      queryParams.append('startDate', startDate);
      queryParams.append('endDate', endDate);

      const res = await authFetch(`/api/mss/reports?${queryParams.toString()}`);
      if (res.ok) {
        const data = await res.json();
        const records = Array.isArray(data) ? data : (data?.records || []);
        setReportData(records);
      } else {
        const err = await res.json();
        setError(err.error || 'Failed to fetch team report');
      }
    } catch (e: any) {
      setError(e.message || 'Error generating team report');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchReports();
  }, [activeManagerId, reportType, startDate, endDate]);

  const handleExportPDF = async () => {
    if (!Array.isArray(filtered) || filtered.length === 0 || displayColumns.length === 0) return;

    const columns = displayColumns.map((key) => ({
      header: key
        .replace(/([A-Z])/g, ' $1')
        .replace(/_/g, ' ')
        .trim()
        .replace(/^./, (str) => str.toUpperCase()),
      dataKey: key,
      align: 'left' as const,
    }));

    const titles: Record<string, string> = {
      ATTENDANCE: 'Manager Team Attendance & Overtime Report',
      LEAVE: 'Manager Team Leave Utilization & Entitlements Statement',
      WORKFORCE: 'Departmental Workforce Active Headcount Roster',
    };

    const companyName = selectedCompany?.companyName || 'Enterprise Organization';
    const companyLegalName = selectedCompany?.legalName || selectedCompany?.companyName || 'Enterprise Organization';
    const managerName = managerProfile?.fullName || 'Reporting Line Manager';

    await exportTableToPDF({
      title: titles[reportType] || 'Team Operational Analytics Report',
      subtitle: `Managed by: ${managerName} • Date Range: ${startDate} to ${endDate}`,
      moduleName: 'Manager Self-Service (MSS) Intelligence',
      companyName,
      companyLegalName,
      period: `${startDate} to ${endDate}`,
      generatedBy: managerName,
      confidentialityLabel: 'CONFIDENTIAL - LINE MANAGER OPERATIONAL AUDIT',
      summaryCards: [
        { label: 'Reporting Headcount', value: filtered.length },
        { label: 'Report Stream', value: reportType, highlight: true },
        { label: 'Reporting Manager', value: managerName },
      ],
      filters: {
        Company: companyName,
        Manager: managerName,
        'Start Date': startDate,
        'End Date': endDate,
      },
      columns,
      data: filtered,
      totalsRow: {
        [displayColumns[0]]: `TOTAL: ${filtered.length} TEAM RECORDS`,
      },
      filename: `MSS_${reportType}_${managerName.replace(/\s+/g, '_')}_${startDate}_to_${endDate}.pdf`,
    });
  };

  const handleExportCsv = () => {
    if (!Array.isArray(filtered) || filtered.length === 0 || displayColumns.length === 0) {
      alert('No data to export.');
      return;
    }

    const headers = displayColumns;

    const csvRows = [
      headers.map(h => `"${h.replace(/([A-Z])/g, ' $1').replace(/_/g, ' ').trim().toUpperCase()}"`).join(','),
      ...filtered.map((row) =>
        headers
          .map((h) => {
            const val = row[h] == null ? '' : String(row[h]);
            return `"${val.replace(/"/g, '""')}"`;
          })
          .join(',')
      ),
    ];

    const blob = new Blob([csvRows.join('\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.setAttribute('download', `team_${reportType.toLowerCase()}_report_${startDate}_to_${endDate}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const safeReportData = Array.isArray(reportData) ? reportData : [];
  const filtered = safeReportData.filter((r) => {
    if (!searchTerm) return true;
    const str = JSON.stringify(r).toLowerCase();
    return str.includes(searchTerm.toLowerCase());
  });

  // Business columns excluding internal technical IDs and raw UUIDs
  const displayColumns = filtered.length > 0
    ? Object.keys(filtered[0]).filter((col) => {
        const lower = col.toLowerCase();
        if (lower === 'id' || lower === 'uuid' || lower.endsWith('_id') || lower === 'row_id') return false;
        // Check if sample values are UUID strings
        const sampleVal = filtered[0][col];
        if (typeof sampleVal === 'string' && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(sampleVal)) {
          return false;
        }
        return true;
      })
    : [];

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="bg-white rounded-2xl border border-slate-200/80 p-5 shadow-xs flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-teal-600 to-teal-800 text-white flex items-center justify-center font-bold shadow-xs">
              <FileSpreadsheet className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-lg font-bold text-slate-900 tracking-tight">
                Team Operational Reports
              </h2>
              <p className="text-xs text-slate-500">
                Generate and export attendance, leave utilization, and team demographic summaries
              </p>
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2 self-end md:self-center">
          <button
            type="button"
            onClick={handleExportPDF}
            disabled={reportData.length === 0}
            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold text-white bg-teal-600 hover:bg-teal-700 disabled:opacity-50 rounded-lg transition-colors cursor-pointer shadow-xs"
          >
            <Download className="w-4 h-4" />
            <span>Download PDF</span>
          </button>
          <button
            type="button"
            onClick={handleExportCsv}
            disabled={reportData.length === 0}
            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 disabled:opacity-50 rounded-lg transition-colors cursor-pointer shadow-2xs"
          >
            <FileSpreadsheet className="w-4 h-4 text-slate-600" />
            <span>Export CSV</span>
          </button>
          <button
            type="button"
            onClick={fetchReports}
            disabled={loading}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-slate-700 border border-slate-300 hover:bg-slate-50 rounded-lg transition-colors cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span>Refresh</span>
          </button>
        </div>
      </div>

      {/* Report Type Selector & Date Filter */}
      <div className="bg-white p-4 rounded-xl border border-slate-200/80 shadow-2xs flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setReportType('ATTENDANCE')}
            className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-all cursor-pointer flex items-center gap-1.5 ${
              reportType === 'ATTENDANCE'
                ? 'bg-teal-700 text-white shadow-xs'
                : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
            }`}
          >
            <Clock className="w-3.5 h-3.5" />
            <span>Attendance & Overtime</span>
          </button>
          <button
            type="button"
            onClick={() => setReportType('LEAVE')}
            className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-all cursor-pointer flex items-center gap-1.5 ${
              reportType === 'LEAVE'
                ? 'bg-teal-700 text-white shadow-xs'
                : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
            }`}
          >
            <Calendar className="w-3.5 h-3.5" />
            <span>Leave Utilization</span>
          </button>
          <button
            type="button"
            onClick={() => setReportType('WORKFORCE')}
            className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-all cursor-pointer flex items-center gap-1.5 ${
              reportType === 'WORKFORCE'
                ? 'bg-teal-700 text-white shadow-xs'
                : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
            }`}
          >
            <Users className="w-3.5 h-3.5" />
            <span>Workforce Roster</span>
          </button>
        </div>

        <div className="flex items-center gap-2 flex-wrap text-xs">
          <div className="flex items-center gap-1">
            <span className="text-slate-500 font-medium">From:</span>
            <input
              type="date"
              value={startDate}
              onChange={(e) => setStartDate(e.target.value)}
              className="text-xs p-1.5 border border-slate-200 rounded-lg bg-slate-50 focus:outline-none focus:ring-1 focus:ring-teal-500"
            />
          </div>
          <div className="flex items-center gap-1">
            <span className="text-slate-500 font-medium">To:</span>
            <input
              type="date"
              value={endDate}
              onChange={(e) => setEndDate(e.target.value)}
              className="text-xs p-1.5 border border-slate-200 rounded-lg bg-slate-50 focus:outline-none focus:ring-1 focus:ring-teal-500"
            />
          </div>
          <div className="relative">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-2" />
            <input
              type="text"
              placeholder="Filter table..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="pl-8 pr-2.5 py-1 text-xs border border-slate-200 rounded-lg bg-slate-50 focus:outline-none focus:ring-1 focus:ring-teal-500"
            />
          </div>
        </div>
      </div>

      {/* Table Display */}
      <div className="bg-white rounded-2xl border border-slate-200/80 shadow-xs overflow-hidden">
        {loading ? (
          <div className="p-12 text-center text-slate-400 text-xs flex flex-col items-center justify-center gap-2">
            <RefreshCw className="w-6 h-6 animate-spin text-teal-500" />
            <span>Compiling report records...</span>
          </div>
        ) : error ? (
          <div className="p-8 text-center text-rose-600 text-xs flex flex-col items-center justify-center gap-2">
            <AlertCircle className="w-6 h-6" />
            <span>{error}</span>
          </div>
        ) : filtered.length === 0 ? (
          <div className="p-12 text-center text-slate-400 text-xs flex flex-col items-center justify-center gap-2">
            <FileText className="w-8 h-8 text-slate-300" />
            <span className="font-semibold text-slate-700 text-sm">No Records Found</span>
            <span>No data available for the selected dates and report criteria.</span>
          </div>
        ) : (
          <div className="overflow-x-auto max-h-[600px] overflow-y-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50/90 sticky top-0 z-10 border-b border-slate-200 text-slate-600 font-semibold uppercase tracking-wider text-[11px]">
                <tr>
                  <th className="py-3 px-3 w-12 text-center text-slate-400">#</th>
                  {displayColumns.map((col) => (
                    <th key={col} className="py-3 px-4 capitalize whitespace-nowrap">
                      {col.replace(/([A-Z])/g, ' $1').replace(/_/g, ' ').trim()}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 font-mono text-[11px]">
                {filtered.map((row, idx) => (
                  <tr key={idx} className="hover:bg-slate-50/70 transition-colors">
                    <td className="py-2.5 px-3 text-center text-slate-400 font-sans font-medium">{idx + 1}</td>
                    {displayColumns.map((col, cIdx) => {
                      const val = row[col];
                      let displayVal = val != null ? String(val) : '—';
                      // Format ISO date strings (YYYY-MM-DD...) into clean DD-MM-YYYY
                      if (typeof val === 'string' && /^\d{4}-\d{2}-\d{2}/.test(val)) {
                        const parts = val.split('T')[0].split('-');
                        if (parts.length === 3) displayVal = `${parts[2]}-${parts[1]}-${parts[0]}`;
                      }
                      return (
                        <td key={cIdx} className="py-2.5 px-4 text-slate-700 whitespace-nowrap">
                          {displayVal}
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
};
