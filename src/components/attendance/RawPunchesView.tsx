import React, { useState, useEffect } from 'react';
import { useAuth } from '../../context/AuthContext.tsx';
import { useCompany } from '../../context/CompanyContext.tsx';
import { AttendancePunch } from '../../types/attendance.ts';
import { WebPunchModal } from './WebPunchModal.tsx';
import {
  Fingerprint,
  Smartphone,
  Globe,
  PenTool,
  Search,
  Filter,
  Clock,
  Calendar,
  Download,
  Plus,
  RefreshCw,
  MapPin,
  ShieldCheck,
  CheckCircle2,
} from 'lucide-react';

export const RawPunchesView: React.FC = () => {
  const { authFetch } = useAuth();
  const { selectedCompany } = useCompany();

  const [punches, setPunches] = useState<AttendancePunch[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedDate, setSelectedDate] = useState<string>(new Date().toISOString().split('T')[0]);
  const [sourceFilter, setSourceFilter] = useState('ALL');
  const [typeFilter, setTypeFilter] = useState('ALL');
  const [searchTerm, setSearchTerm] = useState('');
  const [isPunchModalOpen, setIsPunchModalOpen] = useState(false);

  const fetchPunches = async () => {
    try {
      setLoading(true);
      const srcParam = sourceFilter !== 'ALL' ? `source=${sourceFilter}&` : '';
      const typeParam = typeFilter !== 'ALL' ? `punchType=${typeFilter}&` : '';
      const res = await authFetch(`/api/attendance/punches?${srcParam}${typeParam}date=${selectedDate}`);
      if (res.ok) {
        const data = await res.json();
        setPunches(Array.isArray(data) ? data : []);
      }
    } catch (err) {
      console.error('Error fetching raw punches:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchPunches();
  }, [selectedDate, sourceFilter, typeFilter, selectedCompany]);

  const getSourceIcon = (src: string) => {
    switch (src) {
      case 'BIOMETRIC':
      case 'DEVICE':
        return <Fingerprint className="w-3.5 h-3.5 text-indigo-600" />;
      case 'MOBILE':
        return <Smartphone className="w-3.5 h-3.5 text-emerald-600" />;
      case 'WEB':
        return <Globe className="w-3.5 h-3.5 text-blue-600" />;
      case 'MANUAL':
        return <PenTool className="w-3.5 h-3.5 text-amber-600" />;
      default:
        return <Clock className="w-3.5 h-3.5 text-slate-500" />;
    }
  };

  const filtered = punches.filter(
    (p) =>
      p.employeeName?.toLowerCase().includes(searchTerm.toLowerCase()) ||
      p.employeeCode?.toLowerCase().includes(searchTerm.toLowerCase()) ||
      p.deviceCode?.toLowerCase().includes(searchTerm.toLowerCase())
  );

  const exportCSV = () => {
    const headers = ['Punch Time', 'Date', 'Employee Code', 'Employee Name', 'Type', 'Source', 'Device Code', 'Device Name', 'GPS Latitude', 'GPS Longitude', 'Manual Reason'];
    const rows = filtered.map((p) => [
      `"${p.punchTime}"`,
      p.punchDate,
      `"${p.employeeCode || ''}"`,
      `"${p.employeeName || ''}"`,
      p.punchType,
      p.punchSource,
      `"${p.deviceCode || ''}"`,
      `"${p.deviceName || ''}"`,
      p.latitude || '',
      p.longitude || '',
      `"${p.manualEntryReason || ''}"`,
    ]);
    const csvContent = 'data:text/csv;charset=utf-8,' + [headers.join(','), ...rows.map((e) => e.join(','))].join('\n');
    const encodedUri = encodeURI(csvContent);
    const link = document.createElement('a');
    link.setAttribute('href', encodedUri);
    link.setAttribute('download', `Raw_Attendance_Punches_${selectedDate}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  return (
    <div className="space-y-5">
      {/* Top Header */}
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3 bg-white p-4 rounded-xl border border-slate-200 shadow-xs">
        <div>
          <h2 className="text-base font-bold text-slate-800">Raw Attendance Punches (Layer 1)</h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Immutable raw punch events captured from biometric edge readers, mobile GPS geofenced check-ins, web portal, and manual entries.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <input
            type="date"
            value={selectedDate}
            onChange={(e) => setSelectedDate(e.target.value)}
            className="px-3 py-1.5 bg-slate-50 text-slate-800 border border-slate-300 rounded-lg text-xs font-semibold focus:outline-none focus:ring-1 focus:ring-indigo-500"
          />

          <button
            onClick={exportCSV}
            className="flex items-center gap-1.5 px-3 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-medium rounded-lg transition-colors cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Export CSV</span>
          </button>

          <button
            onClick={() => setIsPunchModalOpen(true)}
            className="flex items-center gap-1.5 px-3 py-1.5 bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold rounded-lg shadow-xs transition-colors cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Record Punch</span>
          </button>
        </div>
      </div>

      {/* Filter and Search Bar */}
      <div className="flex flex-col md:flex-row gap-3 items-center justify-between">
        <div className="relative w-full md:w-80">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            placeholder="Search employee, ID, device..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="w-full pl-9 pr-3 py-1.5 bg-white border border-slate-200 rounded-xl text-xs text-slate-700 focus:outline-none focus:ring-2 focus:ring-indigo-500 shadow-xs"
          />
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {/* Source Filter */}
          <div className="flex items-center gap-1 bg-white p-1 rounded-lg border border-slate-200 text-xs">
            <span className="text-[10px] text-slate-400 font-bold px-1 uppercase">Source:</span>
            {['ALL', 'DEVICE', 'MOBILE', 'WEB', 'MANUAL'].map((src) => (
              <button
                key={src}
                onClick={() => setSourceFilter(src)}
                className={`px-2 py-0.5 rounded text-[11px] font-semibold transition-colors cursor-pointer ${
                  sourceFilter === src ? 'bg-indigo-600 text-white' : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {src}
              </button>
            ))}
          </div>

          {/* Type Filter */}
          <div className="flex items-center gap-1 bg-white p-1 rounded-lg border border-slate-200 text-xs">
            <span className="text-[10px] text-slate-400 font-bold px-1 uppercase">Type:</span>
            {['ALL', 'CHECK_IN', 'CHECK_OUT'].map((t) => (
              <button
                key={t}
                onClick={() => setTypeFilter(t)}
                className={`px-2 py-0.5 rounded text-[11px] font-semibold transition-colors cursor-pointer ${
                  typeFilter === t ? 'bg-indigo-600 text-white' : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {t === 'CHECK_IN' ? 'IN' : t === 'CHECK_OUT' ? 'OUT' : 'ALL'}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Table Card */}
      <div className="bg-white rounded-xl border border-slate-200 shadow-xs overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-slate-600 font-semibold uppercase tracking-wider text-[10px]">
                <th className="py-3 px-4">Punch Timestamp</th>
                <th className="py-3 px-3">Employee</th>
                <th className="py-3 px-3">Type</th>
                <th className="py-3 px-3">Source</th>
                <th className="py-3 px-3">Device / Terminal</th>
                <th className="py-3 px-3">GPS / Location</th>
                <th className="py-3 px-3">Entry Classification</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-slate-700">
              {loading ? (
                <tr>
                  <td colSpan={7} className="py-12 text-center text-slate-400">
                    <div className="flex flex-col items-center justify-center gap-2">
                      <RefreshCw className="w-5 h-5 animate-spin text-indigo-500" />
                      <span>Loading raw attendance punches...</span>
                    </div>
                  </td>
                </tr>
              ) : filtered.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-12 text-center text-slate-400">
                    <Fingerprint className="w-8 h-8 text-slate-300 mx-auto mb-2" />
                    <span>No raw punches found matching your criteria.</span>
                  </td>
                </tr>
              ) : (
                filtered.map((p) => (
                  <tr key={p.id} className="hover:bg-slate-50/70 transition-colors">
                    <td className="py-3 px-4 font-mono font-semibold text-slate-800">
                      <div>{new Date(p.punchTime).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' })}</div>
                      <div className="text-[10px] text-slate-400 font-normal">{p.punchDate}</div>
                    </td>
                    <td className="py-3 px-3">
                      <div className="font-semibold text-slate-900">{p.employeeName}</div>
                      <div className="text-[10px] text-slate-400 font-mono">{p.employeeCode}</div>
                    </td>
                    <td className="py-3 px-3">
                      {p.punchType === 'CHECK_IN' || p.punchType === 'IN' ? (
                        <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-100 text-emerald-800 border border-emerald-200">
                          CHECK-IN
                        </span>
                      ) : (
                        <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-100 text-amber-800 border border-amber-200">
                          CHECK-OUT
                        </span>
                      )}
                    </td>
                    <td className="py-3 px-3">
                      <div className="flex items-center gap-1.5 font-medium">
                        {getSourceIcon(p.punchSource)}
                        <span>{p.punchSource}</span>
                      </div>
                    </td>
                    <td className="py-3 px-3">
                      {p.deviceCode ? (
                        <div>
                          <div className="font-medium text-slate-800">{p.deviceName || p.deviceCode}</div>
                          <div className="text-[10px] text-slate-400 font-mono">{p.deviceCode}</div>
                        </div>
                      ) : (
                        <span className="text-slate-400 italic">Virtual / Web</span>
                      )}
                    </td>
                    <td className="py-3 px-3">
                      {p.latitude && p.longitude ? (
                        <div className="flex items-center gap-1 text-[11px] font-mono text-emerald-700">
                          <MapPin className="w-3 h-3 text-emerald-500 shrink-0" />
                          <span>
                            {Number(p.latitude).toFixed(4)}, {Number(p.longitude).toFixed(4)}
                          </span>
                        </div>
                      ) : (
                        <span className="text-slate-400">—</span>
                      )}
                    </td>
                    <td className="py-3 px-3">
                      {p.isManual ? (
                        <div>
                          <span className="px-1.5 py-0.5 rounded text-[10px] font-medium bg-amber-100 text-amber-800">
                            Manual HR Entry
                          </span>
                          {p.manualEntryReason && (
                            <div className="text-[10px] text-slate-500 mt-0.5 max-w-xs truncate">{p.manualEntryReason}</div>
                          )}
                        </div>
                      ) : (
                        <span className="px-1.5 py-0.5 rounded text-[10px] font-medium bg-slate-100 text-slate-600">
                          Automated Raw Capture
                        </span>
                      )}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Web Punch Modal */}
      {isPunchModalOpen && (
        <WebPunchModal
          isOpen={isPunchModalOpen}
          onClose={() => setIsPunchModalOpen(false)}
          onSuccess={fetchPunches}
        />
      )}
    </div>
  );
};
