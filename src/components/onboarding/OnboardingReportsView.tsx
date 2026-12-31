import React, { useState, useEffect } from 'react';
import { useAuth } from '../../context/AuthContext.tsx';
import { useCompany } from '../../context/CompanyContext.tsx';
import { OnboardingRecord, OnboardingStats } from '../../types/onboarding.ts';
import {
  BarChart3,
  Download,
  Printer,
  Filter,
  Users,
  CheckCircle2,
  Clock,
  ShieldCheck,
  TrendingUp,
  Building2,
  Calendar,
} from 'lucide-react';
import { exportTableToPDF } from '../../utils/pdfExport.ts';
import { formatDate } from '../../utils/dateUtils.ts';
import { formatStatusLabel } from '../../utils/uiLabels.ts';

export const OnboardingReportsView: React.FC = () => {
  const { authFetch } = useAuth();
  const { activeCompany } = useCompany();

  const [stats, setStats] = useState<OnboardingStats | null>(null);
  const [records, setRecords] = useState<OnboardingRecord[]>([]);
  const [tasks, setTasks] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [reportType, setReportType] = useState<
    'status' | 'pendingJoinings' | 'ratio' | 'overdueTasks' | 'probation'
  >('status');

  const fetchData = async () => {
    try {
      setLoading(true);
      const q = activeCompany ? `?companyId=${activeCompany.id}` : '';
      const [sRes, rRes] = await Promise.all([
        authFetch(`/api/onboarding/stats${q}`),
        authFetch(`/api/onboarding/records${q}`),
      ]);
      if (sRes.ok) setStats(await sRes.json());
      if (rRes.ok) setRecords(await rRes.json());
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchData();
  }, [activeCompany]);

  const handlePrint = () => {
    window.print();
  };

  const handleExportPDF = async () => {
    let title = 'Enterprise Onboarding Status Master Breakdown';
    let subtitle = 'Audit Joining Progress, Verification Checklists & Departmental Timelines';
    let columns = [
      { header: 'Onboarding #', dataKey: 'onboardingNumber', align: 'left' as const, width: 80 },
      { header: 'Candidate Name', dataKey: 'candidateName', align: 'left' as const, width: 110 },
      { header: 'Designation', dataKey: 'designation', align: 'left' as const, width: 100 },
      { header: 'Department', dataKey: 'department', align: 'left' as const, width: 100 },
      { header: 'Joining Date', dataKey: 'joiningDate', align: 'center' as const, width: 75 },
      { header: 'Stage', dataKey: 'stage', align: 'center' as const, width: 70 },
      { header: 'Status', dataKey: 'status', align: 'right' as const, width: 65 },
    ];
    let dataRows: any[] = [];

    if (reportType === 'status') {
      dataRows = records.map((r) => ({
        onboardingNumber: r.onboardingNumber,
        candidateName: r.candidate?.fullName || '—',
        designation: r.designation?.designationName || '—',
        department: r.department?.departmentName || '—',
        joiningDate: r.actualJoiningDate || r.expectedJoiningDate || '—',
        stage: r.status,
        status: r.joiningStatus,
      }));
    } else if (reportType === 'pendingJoinings') {
      title = 'Expected Joinings & Induction Schedule';
      subtitle = 'Upcoming New Hire Arrivals, Document Checklists & Station Readiness';
      columns = [
        { header: 'Onboarding #', dataKey: 'onboardingNumber', align: 'left' as const, width: 85 },
        { header: 'Candidate Name', dataKey: 'candidateName', align: 'left' as const, width: 120 },
        { header: 'Expected Joining', dataKey: 'expectedDate', align: 'center' as const, width: 85 },
        { header: 'Designation', dataKey: 'designation', align: 'left' as const, width: 110 },
        { header: 'Department', dataKey: 'department', align: 'left' as const, width: 100 },
        { header: 'Mobile Contact', dataKey: 'mobile', align: 'right' as const, width: 80 },
      ];
      dataRows = records
        .filter((r) => r.joiningStatus === 'PENDING')
        .map((r) => ({
          onboardingNumber: r.onboardingNumber,
          candidateName: r.candidate?.fullName || '—',
          expectedDate: r.expectedJoiningDate || '—',
          designation: r.designation?.designationName || '—',
          department: r.department?.departmentName || '—',
          mobile: r.candidate?.mobile || '—',
        }));
    } else {
      title = 'Joining Conversion & Success Metrics Audit';
      subtitle = 'Offer-to-Induction Ratios, Registration Master Codes & Operational Metrics';
      columns = [
        { header: 'Onboarding #', dataKey: 'onboardingNumber', align: 'left' as const, width: 90 },
        { header: 'Employee Code', dataKey: 'empCode', align: 'center' as const, width: 85 },
        { header: 'Candidate Name', dataKey: 'candidateName', align: 'left' as const, width: 130 },
        { header: 'Department', dataKey: 'department', align: 'left' as const, width: 110 },
        { header: 'Induction Status', dataKey: 'status', align: 'right' as const, width: 85 },
      ];
      dataRows = records.map((r) => ({
        onboardingNumber: r.onboardingNumber,
        empCode: r.employee?.employeeId || 'Pending Reg',
        candidateName: r.candidate?.fullName || '—',
        department: r.department?.departmentName || '—',
        status: r.status,
      }));
    }

    const pendingCount = records.filter((r) => r.joiningStatus === 'PENDING').length;
    const completedCount = records.filter((r) => r.status === 'COMPLETED').length;

    await exportTableToPDF({
      title,
      subtitle,
      moduleName: 'Onboarding & Induction Management',
      companyName: activeCompany?.companyName || 'Enterprise Organization',
      companyLegalName: activeCompany?.legalName || activeCompany?.companyName || 'Enterprise Organization',
      period: `Calendar Year ${new Date().getFullYear()}`,
      confidentialityLabel: 'CONFIDENTIAL - TALENT ONBOARDING AUDIT',
      summaryCards: [
        { label: 'Total In-Flight', value: records.length },
        { label: 'Expected Joiners', value: pendingCount, highlight: true },
        { label: 'Completed Inductions', value: completedCount },
        { label: 'Induction Conversion', value: records.length > 0 ? `${Math.round((completedCount / records.length) * 100)}%` : '100%' },
      ],
      filters: {
        Company: activeCompany?.name || 'All Entities',
        'Report View': reportType.toUpperCase(),
        Records: dataRows.length,
        Generated: formatDate(new Date()),
      },
      columns,
      data: dataRows,
      totalsRow: {
        onboardingNumber: `TOTAL: ${dataRows.length} RECORDS`,
      },
      filename: `Onboarding_${reportType}_${activeCompany?.name || 'CPI'}_${new Date().toISOString().slice(0, 10)}.pdf`,
    });
  };

  const handleExportCSV = () => {
    let headers: string[] = [];
    let rows: string[][] = [];

    if (reportType === 'status') {
      headers = ['Onboarding No', 'Candidate Name', 'Designation', 'Department', 'Joining Date', 'Stage', 'Status'];
      rows = records.map((r) => [
        r.onboardingNumber,
        r.candidate?.fullName || '',
        r.designation?.designationName || '',
        r.department?.departmentName || '',
        r.actualJoiningDate || r.expectedJoiningDate || '',
        r.status,
        r.joiningStatus,
      ]);
    } else if (reportType === 'pendingJoinings') {
      headers = ['Onboarding No', 'Candidate Name', 'Expected Joining Date', 'Designation', 'Department', 'Mobile'];
      rows = records
        .filter((r) => r.joiningStatus === 'PENDING')
        .map((r) => [
          r.onboardingNumber,
          r.candidate?.fullName || '',
          r.expectedJoiningDate || '',
          r.designation?.designationName || '',
          r.department?.departmentName || '',
          r.candidate?.mobile || '',
        ]);
    } else {
      headers = ['Onboarding No', 'Employee Master ID', 'Candidate Name', 'Department', 'Status'];
      rows = records.map((r) => [
        r.onboardingNumber,
        r.employee?.employeeId || 'Not Registered',
        r.candidate?.fullName || '',
        r.department?.departmentName || '',
        r.status,
      ]);
    }

    const csvContent =
      'data:text/csv;charset=utf-8,' +
      [headers.join(','), ...rows.map((e) => e.map((val) => `"${val}"`).join(','))].join('\n');

    const encodedUri = encodeURI(csvContent);
    const link = document.createElement('a');
    link.setAttribute('href', encodedUri);
    link.setAttribute('download', `onboarding_${reportType}_report_${new Date().toISOString().split('T')[0]}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-xs flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
        <div>
          <div className="flex items-center gap-2">
            <BarChart3 className="w-5 h-5 text-indigo-600" />
            <h2 className="text-base font-bold text-slate-900">Enterprise Onboarding Reports & Analytics</h2>
          </div>
          <p className="text-xs text-slate-500 mt-1">
            Audit joining conversion metrics, departmental onboarding timelines, and pending compliance requirements.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={handleExportPDF}
            className="px-3.5 py-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl text-xs font-semibold flex items-center gap-1.5 shadow-xs transition-colors cursor-pointer"
          >
            <Download className="w-4 h-4" />
            <span>Download PDF</span>
          </button>
          <button
            type="button"
            onClick={handleExportCSV}
            className="px-3.5 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl text-xs font-semibold flex items-center gap-1.5 transition-colors cursor-pointer"
          >
            <Download className="w-4 h-4 text-slate-500" />
            <span>CSV</span>
          </button>
          <button
            type="button"
            onClick={handlePrint}
            className="px-3 py-2 border border-slate-300 hover:bg-slate-50 text-slate-700 rounded-xl text-xs font-semibold flex items-center gap-1.5 transition-colors cursor-pointer"
          >
            <Printer className="w-4 h-4 text-slate-500" />
            <span>Print</span>
          </button>
        </div>
      </div>

      {/* Tabs */}
      <div className="flex items-center gap-2 border-b border-slate-200 pb-2 overflow-x-auto text-xs font-semibold">
        {[
          { id: 'status', label: '1. Onboarding Status Master Breakdown' },
          { id: 'pendingJoinings', label: '2. Pending Expected Joinings Schedule' },
          { id: 'ratio', label: '3. Joining Conversion & Success Metrics' },
        ].map((tab) => (
          <button
            key={tab.id}
            onClick={() => setReportType(tab.id as any)}
            className={`px-3 py-1.5 rounded-lg transition-colors whitespace-nowrap ${
              reportType === tab.id
                ? 'bg-indigo-600 text-white shadow-xs'
                : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* Summary Cards */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3.5">
        <div className="p-4 bg-white rounded-xl border border-slate-200 shadow-xs">
          <span className="text-[11px] font-semibold text-slate-500 block">Total Candidates Initiated</span>
          <span className="text-xl font-bold text-slate-900 mt-1 block">{records.length}</span>
        </div>
        <div className="p-4 bg-white rounded-xl border border-slate-200 shadow-xs">
          <span className="text-[11px] font-semibold text-slate-500 block">Successfully Joined</span>
          <span className="text-xl font-bold text-emerald-700 mt-1 block">
            {records.filter((r) => r.joiningStatus === 'JOINED').length}
          </span>
        </div>
        <div className="p-4 bg-white rounded-xl border border-slate-200 shadow-xs">
          <span className="text-[11px] font-semibold text-slate-500 block">Registered into EMP Master</span>
          <span className="text-xl font-bold text-indigo-700 mt-1 block">
            {records.filter((r) => !!r.employeeId).length}
          </span>
        </div>
        <div className="p-4 bg-white rounded-xl border border-slate-200 shadow-xs">
          <span className="text-[11px] font-semibold text-slate-500 block">Fully Completed Onboardings</span>
          <span className="text-xl font-bold text-teal-700 mt-1 block">
            {records.filter((r) => r.status === 'COMPLETED').length}
          </span>
        </div>
      </div>

      {/* Report Table Display */}
      <div className="bg-white rounded-xl border border-slate-200 overflow-hidden shadow-xs">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 text-slate-600 text-[10px] uppercase border-b border-slate-200 font-semibold">
              <tr>
                <th className="p-3.5">Onboarding No</th>
                <th className="p-3.5">Candidate / Employee</th>
                <th className="p-3.5">Designation & Department</th>
                <th className="p-3.5">Joining Date</th>
                <th className="p-3.5">Joining Status</th>
                <th className="p-3.5">Workflow Lifecycle Stage</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loading ? (
                <tr>
                  <td colSpan={6} className="p-8 text-center text-slate-400">Loading report data...</td>
                </tr>
              ) : records.length === 0 ? (
                <tr>
                  <td colSpan={6} className="p-8 text-center text-slate-400">No records found.</td>
                </tr>
              ) : (
                records.map((r) => (
                  <tr key={r.id} className="hover:bg-slate-50">
                    <td className="p-3.5 font-mono text-[11px] font-bold text-indigo-700">{r.onboardingNumber}</td>
                    <td className="p-3.5">
                      <div className="font-bold text-slate-900">{r.candidate?.fullName}</div>
                      {r.employee && (
                        <div className="font-mono text-[10px] text-emerald-700 font-semibold">
                          EMP Master: {r.employee.employeeId}
                        </div>
                      )}
                    </td>
                    <td className="p-3.5">
                      <div className="font-medium text-slate-800">{r.designation?.designationName}</div>
                      <div className="text-[10px] text-slate-400">{r.department?.departmentName}</div>
                    </td>
                    <td className="p-3.5 text-slate-700">{r.actualJoiningDate || r.expectedJoiningDate}</td>
                    <td className="p-3.5">
                      <span
                        className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                          r.joiningStatus === 'JOINED'
                            ? 'bg-emerald-100 text-emerald-800'
                            : 'bg-amber-100 text-amber-800'
                        }`}
                      >
                        {r.joiningStatus}
                      </span>
                    </td>
                    <td className="p-3.5">
                      <span className="font-bold text-[10px] px-2 py-0.5 rounded bg-slate-100 text-slate-700">
                        {formatStatusLabel(r.status)}
                      </span>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
