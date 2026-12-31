import React, { useCallback, useEffect, useMemo, useState } from 'react';
import * as XLSX from '../../utils/excelAdapter.ts';
import { Building2, Briefcase, MapPin, Landmark, List, BarChart3, Search } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { formatDate, formatDateTime } from '../../utils/dateUtils';
import {
  type EmployeeListGroup,
  type EmployeeListGroupBy,
  type EmployeeListRow,
  type EmployeeListSummary,
  EMPLOYEE_LIST_CONFIGS,
  buildEmployeeListExcelData,
  getSecondaryColumnsForGroup,
} from '../../utils/employeeListReports';
import {
  exportCrystalLeaveReportToPDF,
  type CrystalLeavePdfColumn,
  type CrystalLeavePdfFooterCell,
} from '../../utils/crystalLeavePdfExport';
import { CrystalLeaveReportShell, type LeaveKpiCard } from './CrystalLeaveReportShell';

interface FilterOption {
  id: string;
  name: string;
}

interface EmployeeListApiResponse {
  meta: {
    formCode: string;
    title: string;
    subtitle: string;
    groupBy: EmployeeListGroupBy;
    employmentStatus: string;
    gender: string;
    companyId: string | null;
    companyName: string;
    generatedAt: string;
  };
  companies: Array<{ id: string; companyName: string; companyCode?: string }>;
  departments: Array<{ id: string; departmentName: string }>;
  designations: Array<{ id: string; designationName: string }>;
  locations: Array<{ id: string; locationName: string }>;
  groups: EmployeeListGroup[];
  rows: EmployeeListRow[];
  summary: EmployeeListSummary;
}

export interface CrystalEmployeeListViewProps {
  groupBy: EmployeeListGroupBy;
  initialCompanyId?: string;
  initialDepartmentId?: string;
  initialDesignationId?: string;
  initialLocationId?: string;
  initialEmploymentStatus?: string;
  initialGender?: string;
  initialSearch?: string;
  initialViewMode?: 'detailed' | 'summary';
  initialShowKpi?: boolean;
  initialShowSignatures?: boolean;
  onBack?: () => void;
}

const GROUP_ICONS: Record<EmployeeListGroupBy, React.ElementType> = {
  department: Building2,
  designation: Briefcase,
  location: MapPin,
  company: Landmark,
};

export const CrystalEmployeeListView: React.FC<CrystalEmployeeListViewProps> = ({
  groupBy,
  initialCompanyId,
  initialDepartmentId = 'ALL',
  initialDesignationId = 'ALL',
  initialLocationId = 'ALL',
  initialEmploymentStatus = 'ACTIVE_ONLY',
  initialGender = 'ALL',
  initialSearch = '',
  initialViewMode = 'detailed',
  initialShowKpi = true,
  initialShowSignatures = true,
  onBack,
}) => {
  const { authFetch, user } = useAuth();
  const cfg = EMPLOYEE_LIST_CONFIGS[groupBy];
  const Icon = GROUP_ICONS[groupBy];
  const secondaryCols = useMemo(() => getSecondaryColumnsForGroup(groupBy), [groupBy]);

  const [companyId, setCompanyId] = useState(initialCompanyId || 'ALL');
  const [departmentId, setDepartmentId] = useState(initialDepartmentId || 'ALL');
  const [designationId, setDesignationId] = useState(initialDesignationId || 'ALL');
  const [locationId, setLocationId] = useState(initialLocationId || 'ALL');
  const [employmentStatus, setEmploymentStatus] = useState(initialEmploymentStatus || 'ACTIVE_ONLY');
  const [gender, setGender] = useState(initialGender || 'ALL');
  const [searchInput, setSearchInput] = useState(initialSearch || '');
  const [searchQuery, setSearchQuery] = useState(initialSearch || '');
  const [viewMode, setViewMode] = useState<'detailed' | 'summary'>(initialViewMode);

  const [data, setData] = useState<EmployeeListApiResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const fetchReport = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const qs = new URLSearchParams();
      qs.set('groupBy', groupBy);
      if (companyId && companyId !== 'ALL') qs.set('companyId', companyId);
      if (departmentId && departmentId !== 'ALL') qs.set('departmentId', departmentId);
      if (designationId && designationId !== 'ALL') qs.set('designationId', designationId);
      if (locationId && locationId !== 'ALL') qs.set('locationId', locationId);
      if (employmentStatus) qs.set('employmentStatus', employmentStatus);
      if (gender && gender !== 'ALL') qs.set('gender', gender);
      if (searchQuery.trim()) qs.set('search', searchQuery.trim());

      const url = `/api/employees/reports/employee-list?${qs.toString()}`;
      const res = await (authFetch ? authFetch(url) : fetch(url));
      if (!res.ok) {
        const body = await res.json().catch(() => ({}));
        throw new Error(body.error || `Failed to load ${cfg.title}`);
      }
      const payload: EmployeeListApiResponse = await res.json();
      setData(payload);
    } catch (err: any) {
      setError(err?.message || `Failed to load ${cfg.title}`);
    } finally {
      setLoading(false);
    }
  }, [
    authFetch,
    cfg.title,
    companyId,
    departmentId,
    designationId,
    employmentStatus,
    gender,
    groupBy,
    locationId,
    searchQuery,
  ]);

  useEffect(() => {
    fetchReport();
  }, [fetchReport]);

  const deptOptions: FilterOption[] = useMemo(
    () => (data?.departments || []).map((d) => ({ id: d.id, name: d.departmentName })),
    [data?.departments]
  );
  const desigOptions: FilterOption[] = useMemo(
    () => (data?.designations || []).map((d) => ({ id: d.id, name: d.designationName })),
    [data?.designations]
  );
  const locOptions: FilterOption[] = useMemo(
    () => (data?.locations || []).map((l) => ({ id: l.id, name: l.locationName })),
    [data?.locations]
  );

  const filtersText = useMemo(() => {
    const parts: string[] = [];
    if (employmentStatus === 'ACTIVE_ONLY') parts.push('Scope: Active Employees');
    else if (employmentStatus === 'ALL') parts.push('Scope: All Employees');
    else parts.push(`Status: ${employmentStatus.replace(/_/g, ' ')}`);

    if (departmentId !== 'ALL') {
      const label = deptOptions.find((d) => d.id === departmentId)?.name;
      if (label) parts.push(`Dept: ${label}`);
    }
    if (designationId !== 'ALL') {
      const label = desigOptions.find((d) => d.id === designationId)?.name;
      if (label) parts.push(`Desig: ${label}`);
    }
    if (locationId !== 'ALL') {
      const label = locOptions.find((l) => l.id === locationId)?.name;
      if (label) parts.push(`Loc: ${label}`);
    }
    if (gender !== 'ALL') parts.push(`Gender: ${gender}`);
    if (searchQuery.trim()) parts.push(`Search: "${searchQuery.trim()}"`);
    return parts.join('  •  ');
  }, [
    departmentId,
    deptOptions,
    desigOptions,
    designationId,
    employmentStatus,
    gender,
    locOptions,
    locationId,
    searchQuery,
  ]);

  const kpis: LeaveKpiCard[] = useMemo(() => {
    if (!data) return [];
    const s = data.summary;
    return [
      { label: `Total ${cfg.groupPluralLabel}`, value: s.totalGroups, tone: 'indigo' },
      { label: 'Total Employees', value: s.totalEmployees, tone: 'slate' },
      { label: 'Active Staff', value: s.activeCount, tone: 'emerald' },
      { label: 'Inactive / Exited', value: s.inactiveCount, tone: s.inactiveCount > 0 ? 'amber' : 'slate' },
      { label: 'Male / Female', value: `${s.maleCount} / ${s.femaleCount}`, tone: 'blue' },
      {
        label: `Avg / ${cfg.groupColumnLabel}`,
        value: s.avgPerGroup.toFixed(1),
        tone: 'slate',
      },
    ];
  }, [cfg.groupColumnLabel, cfg.groupPluralLabel, data]);

  const generatedByName =
    user?.fullName || (user as any)?.name || user?.email || 'HR Officer';

  const handleExportExcel = useCallback(() => {
    if (!data) return;
    const { detailedRows, summaryRows } = buildEmployeeListExcelData(
      {
        groupBy,
        config: cfg,
        groups: data.groups,
        rows: data.rows,
        summary: data.summary,
      },
      {
        companyName: data.meta.companyName,
        filtersText,
        generatedAtLabel: formatDateTime(data.meta.generatedAt),
      }
    );

    const wb = XLSX.utils.book_new();
    const wsDetail = XLSX.utils.aoa_to_sheet(detailedRows);
    wsDetail['!cols'] = [
      { wch: 6 },
      { wch: 13 },
      { wch: 24 },
      { wch: 22 },
      { wch: 22 },
      { wch: 22 },
      { wch: 20 },
      { wch: 20 },
      { wch: 13 },
      { wch: 10 },
      { wch: 18 },
      { wch: 15 },
      { wch: 14 },
    ];
    XLSX.utils.book_append_sheet(wb, wsDetail, 'Detailed List');

    const wsSummary = XLSX.utils.aoa_to_sheet(summaryRows);
    wsSummary['!cols'] = [
      { wch: 6 },
      { wch: 30 },
      { wch: 16 },
      { wch: 12 },
      { wch: 16 },
      { wch: 10 },
      { wch: 10 },
      { wch: 10 },
      { wch: 12 },
    ];
    XLSX.utils.book_append_sheet(wb, wsSummary, 'Group Summary');

    const stamp = formatDate(new Date()).replace(/-/g, '');
    XLSX.writeFile(wb, `${cfg.filenamePrefix}_${stamp}.xlsx`);
  }, [cfg, data, filtersText, groupBy]);

  const handleExportPdf = useCallback(async () => {
    if (!data) return;
    const stamp = formatDate(new Date()).replace(/-/g, '');

    if (viewMode === 'summary') {
      const columns: CrystalLeavePdfColumn[] = [
        { header: 'Sr.', dataKey: 'groupSrNo', width: 28, align: 'center' },
        { header: cfg.groupColumnLabel, dataKey: 'groupName', width: 196, align: 'left', bold: true },
        { header: 'Total Staff', dataKey: 'totalEmployees', width: 76, align: 'right', bold: true },
        { header: 'Active', dataKey: 'activeCount', width: 68, align: 'right' },
        { header: 'Inactive / Other', dataKey: 'inactiveCount', width: 80, align: 'right' },
        { header: 'Male', dataKey: 'maleCount', width: 62, align: 'right' },
        { header: 'Female', dataKey: 'femaleCount', width: 62, align: 'right' },
        { header: 'Other', dataKey: 'otherGenderCount', width: 58, align: 'right' },
        { header: 'Share %', dataKey: 'sharePctLabel', width: 70, align: 'right', bold: true },
      ];

      const pdfRows = data.groups.map((g) => ({
        ...g,
        sharePctLabel: `${g.sharePercent.toFixed(1)}%`,
      }));

      const footerRow: CrystalLeavePdfFooterCell[] = [
        { content: `GRAND TOTAL (${data.summary.totalGroups} ${data.summary.totalGroups === 1 ? cfg.groupColumnLabel : cfg.groupPluralLabel})`, colSpan: 2, align: 'right' },
        { content: data.summary.totalEmployees, align: 'right' },
        { content: data.summary.activeCount, align: 'right' },
        { content: data.summary.inactiveCount, align: 'right' },
        { content: data.summary.maleCount, align: 'right' },
        { content: data.summary.femaleCount, align: 'right' },
        { content: data.summary.otherGenderCount, align: 'right' },
        { content: '100.0%', align: 'right' },
      ];

      await exportCrystalLeaveReportToPDF({
        formCode: cfg.formCode,
        title: `${cfg.title} — Summary`,
        subtitle: cfg.subtitle,
        companyName: data.meta.companyName,
        periodLabel: `As of ${formatDate(data.meta.generatedAt)}`,
        generatedAt: data.meta.generatedAt,
        generatedBy: generatedByName,
        filtersText,
        kpis,
        showKpi: initialShowKpi,
        showSignatures: initialShowSignatures,
        preparedBySubtitle: 'HR Operations Officer',
        columns,
        rows: pdfRows,
        footerRow,
        filename: `${cfg.filenamePrefix}_Summary_${stamp}.pdf`,
        orientation: 'landscape',
      });
      return;
    }

    const columns: CrystalLeavePdfColumn[] = [
      { header: 'Sr.', dataKey: 'srNo', width: 20, align: 'center' },
      { header: 'Emp ID', dataKey: 'employeeId', width: 48, align: 'left', bold: true },
      { header: 'Employee Name', dataKey: 'fullName', width: 112, align: 'left', bold: true },
      { header: 'Father Name', dataKey: 'fatherName', width: 90, align: 'left' },
      { header: secondaryCols[0].header, dataKey: secondaryCols[0].key, width: secondaryCols[0].width, align: 'left' },
      { header: secondaryCols[1].header, dataKey: secondaryCols[1].key, width: secondaryCols[1].width - 4, align: 'left' },
      { header: secondaryCols[2].header, dataKey: secondaryCols[2].key, width: secondaryCols[2].width - 4, align: 'left' },
      { header: 'Joining', dataKey: 'joiningDateFormatted', width: 52, align: 'center' },
      { header: 'Gender', dataKey: 'gender', width: 34, align: 'center' },
      { header: 'CNIC', dataKey: 'cnic', width: 74, align: 'center' },
      { header: 'Mobile', dataKey: 'mobileNumber', width: 64, align: 'center' },
      { header: 'Status', dataKey: 'employmentStatus', width: 50, align: 'center' },
    ];

    const pdfRows: Record<string, any>[] = [];
    for (const grp of data.groups) {
      pdfRows.push({
        _rowKind: 'groupHeader',
        _rowLabel: `${cfg.groupColumnLabel.toUpperCase()}: ${grp.groupName}   (${grp.totalEmployees} Employee${grp.totalEmployees === 1 ? '' : 's'}  |  Active: ${grp.activeCount}  |  Male: ${grp.maleCount}  |  Female: ${grp.femaleCount})`,
      });
      for (const emp of grp.employees) {
        pdfRows.push({
          ...emp,
          joiningDateFormatted: emp.joiningDate ? formatDate(emp.joiningDate) : '—',
        });
      }
      pdfRows.push({
        _rowKind: 'groupSubtotal',
        _rowLabel: `Subtotal — ${grp.groupName}: ${grp.totalEmployees} Staff  |  Active: ${grp.activeCount}  |  Inactive: ${grp.inactiveCount}`,
      });
    }

    const footerRow: CrystalLeavePdfFooterCell[] = [
      {
        content: `GRAND TOTAL: ${data.summary.totalEmployees} Staff (${data.summary.totalGroups} ${data.summary.totalGroups === 1 ? cfg.groupColumnLabel : cfg.groupPluralLabel})`,
        colSpan: 7,
        align: 'left',
      },
      { content: `Active: ${data.summary.activeCount}`, colSpan: 2, align: 'center' },
      { content: `M: ${data.summary.maleCount} / F: ${data.summary.femaleCount}`, colSpan: 3, align: 'center' },
    ];

    await exportCrystalLeaveReportToPDF({
      formCode: cfg.formCode,
      title: cfg.title,
      subtitle: cfg.subtitle,
      companyName: data.meta.companyName,
      periodLabel: `As of ${formatDate(data.meta.generatedAt)}`,
      generatedAt: data.meta.generatedAt,
      generatedBy: generatedByName,
      filtersText,
      kpis,
      showKpi: initialShowKpi,
      showSignatures: initialShowSignatures,
      preparedBySubtitle: 'HR Operations Officer',
      columns,
      rows: pdfRows,
      footerRow,
      filename: `${cfg.filenamePrefix}_${stamp}.pdf`,
      orientation: 'landscape',
    });
  }, [
    cfg,
    data,
    filtersText,
    generatedByName,
    initialShowKpi,
    initialShowSignatures,
    kpis,
    secondaryCols,
    viewMode,
  ]);

  const filterBar = (
    <>
      <div className="inline-flex rounded-lg border border-slate-300 bg-slate-50 p-0.5 mr-1">
        <button
          type="button"
          onClick={() => setViewMode('detailed')}
          className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-[11px] font-medium cursor-pointer transition-colors ${
            viewMode === 'detailed' ? 'bg-slate-900 text-white' : 'text-slate-600 hover:text-slate-900'
          }`}
        >
          <List className="w-3 h-3" />
          Detailed List
        </button>
        <button
          type="button"
          onClick={() => setViewMode('summary')}
          className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-[11px] font-medium cursor-pointer transition-colors ${
            viewMode === 'summary' ? 'bg-slate-900 text-white' : 'text-slate-600 hover:text-slate-900'
          }`}
        >
          <BarChart3 className="w-3 h-3" />
          Group Summary
        </button>
      </div>

      <select
        value={companyId}
        onChange={(e) => setCompanyId(e.target.value)}
        className="px-2 py-1 rounded-md border border-slate-300 bg-white text-slate-800"
      >
        <option value="ALL">All Companies</option>
        {(data?.companies || []).map((c) => (
          <option key={c.id} value={c.id}>
            {c.companyName}
          </option>
        ))}
      </select>

      <select
        value={departmentId}
        onChange={(e) => setDepartmentId(e.target.value)}
        className="px-2 py-1 rounded-md border border-slate-300 bg-white text-slate-800"
      >
        <option value="ALL">All Departments</option>
        {deptOptions.map((d) => (
          <option key={d.id} value={d.id}>
            {d.name}
          </option>
        ))}
      </select>

      <select
        value={designationId}
        onChange={(e) => setDesignationId(e.target.value)}
        className="px-2 py-1 rounded-md border border-slate-300 bg-white text-slate-800"
      >
        <option value="ALL">All Designations</option>
        {desigOptions.map((d) => (
          <option key={d.id} value={d.id}>
            {d.name}
          </option>
        ))}
      </select>

      <select
        value={locationId}
        onChange={(e) => setLocationId(e.target.value)}
        className="px-2 py-1 rounded-md border border-slate-300 bg-white text-slate-800"
      >
        <option value="ALL">All Locations</option>
        {locOptions.map((l) => (
          <option key={l.id} value={l.id}>
            {l.name}
          </option>
        ))}
      </select>

      <select
        value={employmentStatus}
        onChange={(e) => setEmploymentStatus(e.target.value)}
        className="px-2 py-1 rounded-md border border-slate-300 bg-white text-slate-800"
      >
        <option value="ACTIVE_ONLY">Active Employees</option>
        <option value="ALL">All Employees</option>
        <option value="CONFIRMED">Confirmed</option>
        <option value="PROBATION">Probation</option>
        <option value="NOTICE_PERIOD">Notice Period</option>
        <option value="RESIGNED">Resigned</option>
        <option value="TERMINATED">Terminated</option>
      </select>

      <select
        value={gender}
        onChange={(e) => setGender(e.target.value)}
        className="px-2 py-1 rounded-md border border-slate-300 bg-white text-slate-800"
      >
        <option value="ALL">All Genders</option>
        <option value="Male">Male</option>
        <option value="Female">Female</option>
        <option value="Other">Other</option>
      </select>

      <form
        onSubmit={(e) => {
          e.preventDefault();
          setSearchQuery(searchInput);
        }}
        className="inline-flex items-center gap-1"
      >
        <div className="relative">
          <Search className="w-3 h-3 text-slate-400 absolute left-2 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={searchInput}
            onChange={(e) => setSearchInput(e.target.value)}
            placeholder="Search ID, name, CNIC..."
            className="pl-6 pr-2 py-1 w-44 rounded-md border border-slate-300 bg-white text-slate-800"
          />
        </div>
        <button
          type="submit"
          className="px-2.5 py-1 rounded-md bg-slate-800 text-white text-[11px] font-medium hover:bg-slate-700 cursor-pointer"
        >
          Apply
        </button>
      </form>
    </>
  );

  return (
    <CrystalLeaveReportShell
      sheetId={`crystal-employee-list-${groupBy}`}
      formCode={cfg.formCode}
      title={cfg.title}
      subtitle={cfg.subtitle}
      companyName={data?.meta.companyName || 'All Operating Entities'}
      periodLabel={`As of ${formatDate(data?.meta.generatedAt || new Date())}`}
      generatedAt={data?.meta.generatedAt}
      generatedBy={generatedByName}
      icon={<Icon className="w-4 h-4 text-slate-700" />}
      pdfTitle={cfg.title}
      pdfFilenameSuffix={cfg.filenamePrefix}
      orientation="landscape"
      loading={loading}
      hasData={Boolean(data)}
      error={error}
      onRefresh={fetchReport}
      onExportExcel={handleExportExcel}
      onExportPdf={handleExportPdf}
      onBack={onBack}
      filters={filterBar}
      kpis={kpis}
      showKpi={initialShowKpi}
      showSignatures={initialShowSignatures}
      preparedBySubtitle="HR Operations Officer"
    >
      {data && data.summary.totalEmployees === 0 ? (
        <div className="px-6 py-14 text-center text-sm text-slate-500">
          No employees matched the selected filters.
        </div>
      ) : data && viewMode === 'summary' ? (
        <div className="overflow-x-auto">
          <table className="w-full text-[11px] border-collapse">
            <thead>
              <tr className="bg-slate-900 text-white text-[10px] uppercase tracking-wider">
                <th className="px-2.5 py-2 border border-slate-700 text-center w-10">Sr.</th>
                <th className="px-3 py-2 border border-slate-700 text-left">{cfg.groupColumnLabel}</th>
                <th className="px-2.5 py-2 border border-slate-700 text-right w-24">Total Staff</th>
                <th className="px-2.5 py-2 border border-slate-700 text-right w-20">Active</th>
                <th className="px-2.5 py-2 border border-slate-700 text-right w-28">Inactive / Other</th>
                <th className="px-2.5 py-2 border border-slate-700 text-right w-20">Male</th>
                <th className="px-2.5 py-2 border border-slate-700 text-right w-20">Female</th>
                <th className="px-2.5 py-2 border border-slate-700 text-right w-20">Other</th>
                <th className="px-2.5 py-2 border border-slate-700 text-right w-24">Share %</th>
              </tr>
            </thead>
            <tbody>
              {data.groups.map((grp) => (
                <tr key={grp.groupKey} className="even:bg-slate-50 hover:bg-indigo-50/40">
                  <td className="px-2.5 py-1.5 border border-slate-200 text-center font-mono text-slate-500">
                    {grp.groupSrNo}
                  </td>
                  <td className="px-3 py-1.5 border border-slate-200 font-semibold text-slate-900">
                    {grp.groupName}
                  </td>
                  <td className="px-2.5 py-1.5 border border-slate-200 text-right font-mono font-bold text-slate-900">
                    {grp.totalEmployees}
                  </td>
                  <td className="px-2.5 py-1.5 border border-slate-200 text-right font-mono text-emerald-700">
                    {grp.activeCount}
                  </td>
                  <td className="px-2.5 py-1.5 border border-slate-200 text-right font-mono text-amber-700">
                    {grp.inactiveCount}
                  </td>
                  <td className="px-2.5 py-1.5 border border-slate-200 text-right font-mono text-slate-700">
                    {grp.maleCount}
                  </td>
                  <td className="px-2.5 py-1.5 border border-slate-200 text-right font-mono text-slate-700">
                    {grp.femaleCount}
                  </td>
                  <td className="px-2.5 py-1.5 border border-slate-200 text-right font-mono text-slate-500">
                    {grp.otherGenderCount}
                  </td>
                  <td className="px-2.5 py-1.5 border border-slate-200 text-right font-mono font-semibold text-indigo-700">
                    {grp.sharePercent.toFixed(1)}%
                  </td>
                </tr>
              ))}
            </tbody>
            <tfoot>
              <tr className="bg-slate-100 font-bold text-slate-900 border-t-2 border-slate-900">
                <td colSpan={2} className="px-3 py-2 border border-slate-300 text-right">
                  GRAND TOTAL ({data.summary.totalGroups}{' '}
                  {data.summary.totalGroups === 1 ? cfg.groupColumnLabel : cfg.groupPluralLabel})
                </td>
                <td className="px-2.5 py-2 border border-slate-300 text-right font-mono">
                  {data.summary.totalEmployees}
                </td>
                <td className="px-2.5 py-2 border border-slate-300 text-right font-mono text-emerald-700">
                  {data.summary.activeCount}
                </td>
                <td className="px-2.5 py-2 border border-slate-300 text-right font-mono text-amber-700">
                  {data.summary.inactiveCount}
                </td>
                <td className="px-2.5 py-2 border border-slate-300 text-right font-mono">
                  {data.summary.maleCount}
                </td>
                <td className="px-2.5 py-2 border border-slate-300 text-right font-mono">
                  {data.summary.femaleCount}
                </td>
                <td className="px-2.5 py-2 border border-slate-300 text-right font-mono">
                  {data.summary.otherGenderCount}
                </td>
                <td className="px-2.5 py-2 border border-slate-300 text-right font-mono">100.0%</td>
              </tr>
            </tfoot>
          </table>
        </div>
      ) : data ? (
        <div className="overflow-x-auto">
          <table className="w-full text-[10.5px] border-collapse">
            <thead>
              <tr className="bg-slate-900 text-white text-[9.5px] uppercase tracking-wider">
                <th className="px-2 py-2 border border-slate-700 text-center w-9">Sr.</th>
                <th className="px-2 py-2 border border-slate-700 text-left w-24">Emp ID</th>
                <th className="px-2 py-2 border border-slate-700 text-left">Employee Name</th>
                <th className="px-2 py-2 border border-slate-700 text-left">Father Name</th>
                <th className="px-2 py-2 border border-slate-700 text-left">{secondaryCols[0].header}</th>
                <th className="px-2 py-2 border border-slate-700 text-left">{secondaryCols[1].header}</th>
                <th className="px-2 py-2 border border-slate-700 text-left">{secondaryCols[2].header}</th>
                <th className="px-2 py-2 border border-slate-700 text-center w-24">Joining Date</th>
                <th className="px-2 py-2 border border-slate-700 text-center w-16">Gender</th>
                <th className="px-2 py-2 border border-slate-700 text-center w-32">CNIC</th>
                <th className="px-2 py-2 border border-slate-700 text-center w-28">Mobile</th>
                <th className="px-2 py-2 border border-slate-700 text-center w-24">Status</th>
              </tr>
            </thead>
            <tbody>
              {data.groups.map((grp) => (
                <React.Fragment key={grp.groupKey}>
                  <tr className="bg-slate-200 text-slate-900 font-bold border-t border-slate-400">
                    <td colSpan={12} className="px-3 py-1.5 text-[10.5px]">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="uppercase tracking-wide">
                          {cfg.groupColumnLabel}: {grp.groupName}
                        </span>
                        <span className="font-mono text-[10px] font-semibold text-slate-700">
                          {grp.totalEmployees} Employee{grp.totalEmployees === 1 ? '' : 's'} &nbsp;|&nbsp; Active:{' '}
                          {grp.activeCount} &nbsp;|&nbsp; M: {grp.maleCount} / F: {grp.femaleCount}
                        </span>
                      </div>
                    </td>
                  </tr>
                  {grp.employees.map((emp) => (
                    <tr key={emp.id} className="even:bg-slate-50 hover:bg-indigo-50/40">
                      <td className="px-2 py-1 border border-slate-200 text-center font-mono text-slate-500">
                        {emp.srNo}
                      </td>
                      <td className="px-2 py-1 border border-slate-200 font-mono font-semibold text-slate-900 whitespace-nowrap">
                        {emp.employeeId}
                      </td>
                      <td className="px-2 py-1 border border-slate-200 font-semibold text-slate-900">
                        {emp.fullName}
                      </td>
                      <td className="px-2 py-1 border border-slate-200 text-slate-700">{emp.fatherName}</td>
                      <td className="px-2 py-1 border border-slate-200 text-slate-700">
                        {emp[secondaryCols[0].key]}
                      </td>
                      <td className="px-2 py-1 border border-slate-200 text-slate-700">
                        {emp[secondaryCols[1].key]}
                      </td>
                      <td className="px-2 py-1 border border-slate-200 text-slate-700">
                        {emp[secondaryCols[2].key]}
                      </td>
                      <td className="px-2 py-1 border border-slate-200 text-center font-mono whitespace-nowrap">
                        {emp.joiningDate ? formatDate(emp.joiningDate) : '—'}
                      </td>
                      <td className="px-2 py-1 border border-slate-200 text-center">{emp.gender}</td>
                      <td className="px-2 py-1 border border-slate-200 text-center font-mono whitespace-nowrap">
                        {emp.cnic}
                      </td>
                      <td className="px-2 py-1 border border-slate-200 text-center font-mono whitespace-nowrap">
                        {emp.mobileNumber}
                      </td>
                      <td className="px-2 py-1 border border-slate-200 text-center">
                        <span
                          className={`inline-block px-1.5 py-0.5 rounded text-[9.5px] font-semibold ${
                            emp.isActive
                              ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                              : 'bg-amber-50 text-amber-700 border border-amber-200'
                          }`}
                        >
                          {emp.employmentStatus}
                        </span>
                      </td>
                    </tr>
                  ))}
                  <tr className="bg-slate-100 text-slate-700 font-semibold text-[10px]">
                    <td colSpan={12} className="px-3 py-1 border border-slate-200 text-right font-mono">
                      Subtotal — {grp.groupName}: {grp.totalEmployees} Employee
                      {grp.totalEmployees === 1 ? '' : 's'} (Active: {grp.activeCount}, Inactive/Other:{' '}
                      {grp.inactiveCount})
                    </td>
                  </tr>
                </React.Fragment>
              ))}
            </tbody>
            <tfoot>
              <tr className="bg-slate-100 font-bold text-slate-900 border-t-2 border-slate-900 text-[10.5px]">
                <td colSpan={7} className="px-3 py-2 border border-slate-300 text-right">
                  GRAND TOTAL: {data.summary.totalEmployees} Employees across {data.summary.totalGroups}{' '}
                  {data.summary.totalGroups === 1 ? cfg.groupColumnLabel : cfg.groupPluralLabel}
                </td>
                <td colSpan={2} className="px-2 py-2 border border-slate-300 text-center font-mono text-emerald-700">
                  Active: {data.summary.activeCount}
                </td>
                <td colSpan={3} className="px-2 py-2 border border-slate-300 text-center font-mono text-slate-700">
                  M: {data.summary.maleCount} / F: {data.summary.femaleCount}
                </td>
              </tr>
            </tfoot>
          </table>
        </div>
      ) : null}
    </CrystalLeaveReportShell>
  );
};
