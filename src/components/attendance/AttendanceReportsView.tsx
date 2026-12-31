import React, { useState, useEffect } from 'react';
import { useAuth } from '../../context/AuthContext.tsx';
import { useCompany } from '../../context/CompanyContext.tsx';
import { DailyAttendanceRecord } from '../../types/attendance.ts';
import {
  BarChart3,
  Download,
  Calendar,
  Search,
  Filter,
  RefreshCw,
  FileSpreadsheet,
  Building2,
  Clock,
  TrendingUp,
  AlertTriangle,
  FileText,
  Loader2,
} from 'lucide-react';
import { exportTableToPDF, formatNumber } from '../../utils/pdfExport.ts';
import { formatDate } from '../../utils/dateUtils.ts';
import { formatStatusLabel } from '../../utils/uiLabels.ts';
import {
  CrystalMachineSyncReportView,
  CrystalShiftChangeHistoryView,
  CrystalShiftAssignmentRegisterView,
} from '../reports/CrystalOperationsReportsView.tsx';

export const AttendanceReportsView: React.FC = () => {
  const { authFetch } = useAuth();
  const { selectedCompany } = useCompany();

  const [activeReport, setActiveReport] = useState<
    | 'DAILY'
    | 'MONTHLY'
    | 'WEEKLY_OFF'
    | 'LATE'
    | 'EARLY'
    | 'ABSENCE'
    | 'OVERTIME'
    | 'EXCEPTIONS'
    | 'MACHINE_SYNC'
    | 'SHIFT_CHANGE'
    | 'SHIFT_ASSIGNMENT'
  >('DAILY');

  const [dateFrom, setDateFrom] = useState(
    new Date(Date.now() - 30 * 86400000).toISOString().split('T')[0]
  );
  const [dateTo, setDateTo] = useState(new Date().toISOString().split('T')[0]);
  const [records, setRecords] = useState<DailyAttendanceRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState('');
  const [weeklyOffDayFilter, setWeeklyOffDayFilter] = useState('ALL');
  const [departmentFilter, setDepartmentFilter] = useState('ALL');
  const [shiftFilter, setShiftFilter] = useState('ALL');
  const [shiftsList, setShiftsList] = useState<any[]>([]);
  const [departmentsList, setDepartmentsList] = useState<any[]>([]);
  const [exportingPDF, setExportingPDF] = useState(false);

  const fetchFilters = async () => {
    try {
      const compParam = selectedCompany ? `?companyId=${selectedCompany.id}` : '';
      const [sRes, dRes] = await Promise.all([
        authFetch(`/api/shifts${compParam}`),
        authFetch(`/api/departments${compParam}`),
      ]);
      if (sRes.ok) setShiftsList(await sRes.json());
      if (dRes.ok) setDepartmentsList(await dRes.json());
    } catch (err) {
      console.error('Error fetching filters:', err);
    }
  };

  useEffect(() => {
    fetchFilters();
  }, [selectedCompany]);

  const fetchReportData = async () => {
    try {
      setLoading(true);
      const compParam = selectedCompany ? `companyId=${selectedCompany.id}&` : '';
      const res = await authFetch(
        `/api/attendance/daily?${compParam}dateFrom=${dateFrom}&dateTo=${dateTo}`
      );
      if (res.ok) {
        const data = await res.json();
        setRecords(Array.isArray(data) ? data : []);
      }
    } catch (err) {
      console.error('Error fetching report data:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchReportData();
  }, [selectedCompany, dateFrom, dateTo]);

  // Compute records depending on active report
  let displayData: any[] = [];

  if (activeReport === 'DAILY') {
    displayData = records;
  } else if (activeReport === 'WEEKLY_OFF') {
    displayData = records.filter(
      (r) => r.attendanceStatus === 'WEEKLY_OFF' || r.attendanceStatus === 'OFF_DAY_WORKED'
    );
  } else if (activeReport === 'LATE') {
    displayData = records.filter((r) => r.isLate || r.lateMinutes > 0);
  } else if (activeReport === 'EARLY') {
    displayData = records.filter((r) => r.earlyDepartureMinutes > 0);
  } else if (activeReport === 'ABSENCE') {
    displayData = records.filter((r) => r.attendanceStatus === 'ABSENT');
  } else if (activeReport === 'OVERTIME') {
    displayData = records.filter((r) => Number(r.overtimeHours) > 0 || r.isOvertime);
  } else if (activeReport === 'EXCEPTIONS') {
    displayData = records.filter(
      (r) =>
        r.attendanceStatus === 'MISSING_PUNCH' ||
        r.attendanceStatus === 'INCOMPLETE' ||
        r.isLate ||
        r.earlyDepartureMinutes > 0 ||
        Number(r.shortHours) > 0
    );
  } else if (activeReport === 'MONTHLY') {
    // Aggregate by employee
    const empMap = new Map<string, any>();
    records.forEach((r) => {
      const existing = empMap.get(r.employeeId) || {
        employeeId: r.employeeId,
        employeeName: r.employeeName,
        employeeCode: r.employeeCode,
        departmentName: r.departmentName,
        shiftName: r.shiftName,
        weeklyOffDays: r.weeklyOffDays,
        totalDays: 0,
        presentDays: 0,
        lateDays: 0,
        absentDays: 0,
        leaveDays: 0,
        halfDays: 0,
        offDays: 0,
        offDaysWorked: 0,
        holidays: 0,
        workedHours: 0,
        overtimeHours: 0,
        lateMinutes: 0,
        earlyMinutes: 0,
      };

      existing.totalDays++;
      if (['PRESENT', 'LATE', 'HALF_DAY', 'OFF_DAY_WORKED', 'HOLIDAY_WORKED'].includes(r.attendanceStatus)) {
        existing.presentDays++;
      }
      if (r.isLate) existing.lateDays++;
      if (r.attendanceStatus === 'ABSENT') existing.absentDays++;
      if (r.attendanceStatus === 'ON_LEAVE') existing.leaveDays++;
      if (r.isHalfDay) existing.halfDays++;
      if (r.attendanceStatus === 'WEEKLY_OFF') existing.offDays++;
      if (r.attendanceStatus === 'OFF_DAY_WORKED') existing.offDaysWorked++;
      if (r.attendanceStatus === 'HOLIDAY') existing.holidays++;
      existing.workedHours += Number(r.workedHours || 0);
      existing.overtimeHours += Number(r.overtimeHours || 0);
      existing.lateMinutes += Number(r.lateMinutes || 0);
      existing.earlyMinutes += Number(r.earlyDepartureMinutes || 0);

      empMap.set(r.employeeId, existing);
    });

    displayData = Array.from(empMap.values());
  }

  const dayNames = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

  const filtered = displayData.filter((d) => {
    const q = searchTerm.toLowerCase();
    const matchesSearch =
      d.employeeName?.toLowerCase().includes(q) ||
      d.employeeCode?.toLowerCase().includes(q) ||
      d.departmentName?.toLowerCase().includes(q) ||
      d.shiftName?.toLowerCase().includes(q);

    if (!matchesSearch) return false;

    if (departmentFilter !== 'ALL' && d.departmentName !== departmentFilter) {
      return false;
    }

    if (shiftFilter !== 'ALL' && d.shiftName !== shiftFilter) {
      return false;
    }

    if (weeklyOffDayFilter !== 'ALL') {
      if (d.attendanceDate) {
        const dObj = new Date(d.attendanceDate + 'T00:00:00Z');
        const dayOfWeek = dayNames[dObj.getUTCDay()];
        if (dayOfWeek.toLowerCase() !== weeklyOffDayFilter.toLowerCase()) {
          return false;
        }
      } else if (Array.isArray(d.weeklyOffDays)) {
        if (!d.weeklyOffDays.map((x: string) => x.toLowerCase()).includes(weeklyOffDayFilter.toLowerCase())) {
          return false;
        }
      }
    }

    return true;
  });

  const exportCurrentReportCSV = () => {
    let headers: string[] = [];
    let rows: any[] = [];

    if (activeReport === 'MONTHLY') {
      headers = [
        'Employee Code',
        'Employee Name',
        'Department',
        'Total Tracked Days',
        'Present Days',
        'Late Days',
        'Absent Days',
        'Leave Days',
        'Half Days',
        'Weekly Off Days',
        'Off-Days Worked',
        'Holidays',
        'Total Worked Hours',
        'Overtime Hours',
        'Total Late (mins)',
      ];
      rows = filtered.map((e) => [
        `"${e.employeeCode || ''}"`,
        `"${e.employeeName || ''}"`,
        `"${e.departmentName || ''}"`,
        e.totalDays,
        e.presentDays,
        e.lateDays,
        e.absentDays,
        e.leaveDays,
        e.halfDays,
        e.offDays,
        e.offDaysWorked || 0,
        e.holidays,
        e.workedHours.toFixed(2),
        e.overtimeHours.toFixed(2),
        e.lateMinutes,
      ]);
    } else if (activeReport === 'WEEKLY_OFF') {
      headers = [
        'Date',
        'Day of Week',
        'Employee Code',
        'Employee Name',
        'Department',
        'Shift',
        'Weekly Off Source',
        'Actual In',
        'Actual Out',
        'Worked Hours',
        'Overtime Hours',
        'Status',
      ];
      rows = filtered.map((r) => {
        const dObj = new Date(r.attendanceDate + 'T00:00:00Z');
        const dayName = dayNames[dObj.getUTCDay()];
        return [
          formatDate(r.attendanceDate),
          dayName,
          `"${r.employeeCode || ''}"`,
          `"${r.employeeName || ''}"`,
          `"${r.departmentName || ''}"`,
          `"${r.shiftName || ''}"`,
          r.weeklyOffSource || 'SHIFT_DEFAULT',
          r.actualIn || '—',
          r.actualOut || '—',
          r.workedHours || '0.00',
          r.overtimeHours || '0.00',
          r.attendanceStatus,
        ];
      });
    } else {
      headers = [
        'Date',
        'Employee Code',
        'Employee Name',
        'Department',
        'Shift',
        'Weekly Off Source',
        'Scheduled In',
        'Scheduled Out',
        'Actual In',
        'Actual Out',
        'Worked Hours',
        'Normal Hours',
        'Overtime Hours',
        'Late (Mins)',
        'Early Leave (Mins)',
        'Short Hours',
        'Status',
      ];
      rows = filtered.map((r) => [
        formatDate(r.attendanceDate),
        `"${r.employeeCode || ''}"`,
        `"${r.employeeName || ''}"`,
        `"${r.departmentName || ''}"`,
        `"${r.shiftName || ''}"`,
        r.weeklyOffSource || 'NONE',
        r.scheduledIn || '—',
        r.scheduledOut || '—',
        r.actualIn || '—',
        r.actualOut || '—',
        r.workedHours || '0.00',
        r.normalHours || '0.00',
        r.overtimeHours || '0.00',
        r.lateMinutes || 0,
        r.earlyDepartureMinutes || 0,
        r.shortHours || '0.00',
        r.attendanceStatus,
      ]);
    }

    const csvContent =
      'data:text/csv;charset=utf-8,' + [headers.join(','), ...rows.map((e) => e.join(','))].join('\n');
    const encodedUri = encodeURI(csvContent);
    const link = document.createElement('a');
    link.setAttribute('href', encodedUri);
    link.setAttribute('download', `Attendance_Report_${activeReport}_${dateFrom}_to_${dateTo}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const exportCurrentReportPDF = async () => {
    if (!filtered || filtered.length === 0) return;
    try {
      setExportingPDF(true);

      let reportTitle = 'Daily Attendance Register';
      let columns: any[] = [];
      let dataRows: any[] = [];
      let totals: Record<string, any> | undefined = undefined;

      if (activeReport === 'MONTHLY') {
        reportTitle = 'Monthly Attendance & Manpower Aggregation Register';
        columns = [
          { header: 'Code', dataKey: 'employeeCode', align: 'left' },
          { header: 'Employee Name', dataKey: 'employeeName', align: 'left' },
          { header: 'Department', dataKey: 'departmentName', align: 'left' },
          { header: 'Tracked Days', dataKey: 'totalDays', align: 'center' },
          { header: 'Present', dataKey: 'presentDays', align: 'center' },
          { header: 'Late Days', dataKey: 'lateDays', align: 'center' },
          { header: 'Absent', dataKey: 'absentDays', align: 'center' },
          { header: 'Leave', dataKey: 'leaveDays', align: 'center' },
          { header: 'Off Days', dataKey: 'offDays', align: 'center' },
          { header: 'Off Worked', dataKey: 'offDaysWorked', align: 'center' },
          { header: 'Worked Hrs', dataKey: 'workedHours', align: 'right' },
          { header: 'OT Hrs', dataKey: 'overtimeHours', align: 'right' },
          { header: 'Late Mins', dataKey: 'lateMinutes', align: 'right' },
        ];
        dataRows = filtered.map((e) => ({
          employeeCode: e.employeeCode || '—',
          employeeName: e.employeeName || '—',
          departmentName: e.departmentName || '—',
          totalDays: e.totalDays,
          presentDays: e.presentDays,
          lateDays: e.lateDays,
          absentDays: e.absentDays,
          leaveDays: e.leaveDays,
          offDays: e.offDays,
          offDaysWorked: e.offDaysWorked || 0,
          workedHours: Number(e.workedHours || 0).toFixed(1),
          overtimeHours: Number(e.overtimeHours || 0).toFixed(1),
          lateMinutes: e.lateMinutes,
        }));
        const totalWorkedHrs = filtered.reduce((s, e) => s + Number(e.workedHours || 0), 0);
        const totalOtHrs = filtered.reduce((s, e) => s + Number(e.overtimeHours || 0), 0);
        totals = {
          employeeCode: 'SUMMARY TOTALS',
          workedHours: totalWorkedHrs.toFixed(1),
          overtimeHours: totalOtHrs.toFixed(1),
        };
      } else if (activeReport === 'WEEKLY_OFF') {
        reportTitle = 'Weekly Off Schedule & Off-Day Working Register';
        columns = [
          { header: 'Date', dataKey: 'attendanceDate', align: 'center' },
          { header: 'Code', dataKey: 'employeeCode', align: 'left' },
          { header: 'Employee Name', dataKey: 'employeeName', align: 'left' },
          { header: 'Department', dataKey: 'departmentName', align: 'left' },
          { header: 'Shift', dataKey: 'shiftName', align: 'left' },
          { header: 'Source', dataKey: 'weeklyOffSource', align: 'left' },
          { header: 'Actual In', dataKey: 'checkInTime', align: 'center' },
          { header: 'Actual Out', dataKey: 'checkOutTime', align: 'center' },
          { header: 'Worked Hrs', dataKey: 'workedHours', align: 'right' },
          { header: 'Status', dataKey: 'attendanceStatus', align: 'center' },
        ];
        dataRows = filtered.map((r) => ({
          attendanceDate: r.attendanceDate ? formatDate(r.attendanceDate) : '—',
          employeeCode: r.employeeCode || '—',
          employeeName: r.employeeName || '—',
          departmentName: r.departmentName || '—',
          shiftName: r.shiftName || '—',
          weeklyOffSource: r.weeklyOffSource || 'Standard Weekly Off',
          checkInTime: r.checkInTime ? r.checkInTime.slice(11, 16) : '—',
          checkOutTime: r.checkOutTime ? r.checkOutTime.slice(11, 16) : '—',
          workedHours: Number(r.workedHours || 0).toFixed(1),
          attendanceStatus: r.attendanceStatus || '—',
        }));
      } else if (activeReport === 'LATE') {
        reportTitle = 'Late Arrival Audit & Disciplinary Register';
        columns = [
          { header: 'Date', dataKey: 'attendanceDate', align: 'center' },
          { header: 'Code', dataKey: 'employeeCode', align: 'left' },
          { header: 'Employee Name', dataKey: 'employeeName', align: 'left' },
          { header: 'Department', dataKey: 'departmentName', align: 'left' },
          { header: 'Shift', dataKey: 'shiftName', align: 'left' },
          { header: 'Expected In', dataKey: 'expectedIn', align: 'center' },
          { header: 'Actual Check-In', dataKey: 'checkInTime', align: 'center' },
          { header: 'Late Minutes', dataKey: 'lateMinutes', align: 'right' },
          { header: 'Status', dataKey: 'attendanceStatus', align: 'center' },
        ];
        dataRows = filtered.map((r) => ({
          attendanceDate: r.attendanceDate || '—',
          employeeCode: r.employeeCode || '—',
          employeeName: r.employeeName || '—',
          departmentName: r.departmentName || '—',
          shiftName: r.shiftName || '—',
          expectedIn: r.shiftStartTime || '—',
          checkInTime: r.checkInTime ? r.checkInTime.slice(11, 16) : '—',
          lateMinutes: `${r.lateMinutes || 0} min`,
          attendanceStatus: r.attendanceStatus || '—',
        }));
      } else if (activeReport === 'OVERTIME') {
        reportTitle = 'Overtime Disbursement & Verification Register';
        columns = [
          { header: 'Date', dataKey: 'attendanceDate', align: 'center' },
          { header: 'Code', dataKey: 'employeeCode', align: 'left' },
          { header: 'Employee Name', dataKey: 'employeeName', align: 'left' },
          { header: 'Department', dataKey: 'departmentName', align: 'left' },
          { header: 'Shift', dataKey: 'shiftName', align: 'left' },
          { header: 'Actual Out', dataKey: 'checkOutTime', align: 'center' },
          { header: 'Worked Hours', dataKey: 'workedHours', align: 'right' },
          { header: 'Overtime Hours', dataKey: 'overtimeHours', align: 'right' },
          { header: 'Approval', dataKey: 'approvalStatus', align: 'center' },
        ];
        dataRows = filtered.map((r) => ({
          attendanceDate: r.attendanceDate || '—',
          employeeCode: r.employeeCode || '—',
          employeeName: r.employeeName || '—',
          departmentName: r.departmentName || '—',
          shiftName: r.shiftName || '—',
          checkOutTime: r.checkOutTime ? r.checkOutTime.slice(11, 16) : '—',
          workedHours: Number(r.workedHours || 0).toFixed(1),
          overtimeHours: Number(r.overtimeHours || 0).toFixed(1),
          approvalStatus: r.overtimeApprovalStatus || 'Approved',
        }));
        const totalOt = filtered.reduce((s, r) => s + Number(r.overtimeHours || 0), 0);
        totals = {
          attendanceDate: 'TOTAL OVERTIME',
          overtimeHours: `${totalOt.toFixed(1)} hrs`,
        };
      } else {
        // DAILY / ABSENCE / EXCEPTIONS / EARLY
        reportTitle = `Attendance Register - ${activeReport}`;
        columns = [
          { header: 'Date', dataKey: 'attendanceDate', align: 'center' },
          { header: 'Code', dataKey: 'employeeCode', align: 'left' },
          { header: 'Employee Name', dataKey: 'employeeName', align: 'left' },
          { header: 'Department', dataKey: 'departmentName', align: 'left' },
          { header: 'Shift', dataKey: 'shiftName', align: 'left' },
          { header: 'Check In', dataKey: 'checkInTime', align: 'center' },
          { header: 'Check Out', dataKey: 'checkOutTime', align: 'center' },
          { header: 'Worked Hrs', dataKey: 'workedHours', align: 'right' },
          { header: 'OT Hrs', dataKey: 'overtimeHours', align: 'right' },
          { header: 'Status', dataKey: 'attendanceStatus', align: 'center' },
        ];
        dataRows = filtered.map((r) => ({
          attendanceDate: r.attendanceDate || '—',
          employeeCode: r.employeeCode || '—',
          employeeName: r.employeeName || '—',
          departmentName: r.departmentName || '—',
          shiftName: r.shiftName || '—',
          checkInTime: r.checkInTime ? r.checkInTime.slice(11, 16) : '—',
          checkOutTime: r.checkOutTime ? r.checkOutTime.slice(11, 16) : '—',
          workedHours: Number(r.workedHours || 0).toFixed(1),
          overtimeHours: Number(r.overtimeHours || 0).toFixed(1),
          attendanceStatus: r.attendanceStatus || '—',
        }));
      }

      await exportTableToPDF({
        title: reportTitle,
        subtitle: `Attendance Period: ${dateFrom} to ${dateTo}`,
        orientation: 'landscape',
        companyName: selectedCompany?.companyName || 'Continental Plastic Industries (Pvt) Ltd.',
        companyLegalName: selectedCompany?.legalName,
        moduleName: 'Attendance & Time Management',
        period: `${dateFrom} to ${dateTo}`,
        dateRange: `${dateFrom} to ${dateTo}`,
        filters: {
          Report: activeReport,
          Department: departmentFilter !== 'ALL' ? departmentFilter : undefined,
          Shift: shiftFilter !== 'ALL' ? shiftFilter : undefined,
          Total: `${filtered.length} Records`,
        },
        summaryCards: [
          { label: 'Total Records', value: filtered.length, highlight: true },
          { label: 'Report Category', value: activeReport },
          { label: 'Date Range', value: `${dateFrom} → ${dateTo}` },
        ],
        columns,
        data: dataRows,
        totalsRow: totals,
        filename: `Attendance_${activeReport}_${dateFrom}_to_${dateTo}.pdf`,
      });
    } catch (err) {
      console.error('Error exporting attendance PDF:', err);
    } finally {
      setExportingPDF(false);
    }
  };

  if (activeReport === 'MACHINE_SYNC') {
    return (
      <CrystalMachineSyncReportView
        initialFromDate={dateFrom}
        initialToDate={dateTo}
        initialCompanyId={selectedCompany?.id}
        onBack={() => setActiveReport('DAILY')}
      />
    );
  }
  if (activeReport === 'SHIFT_CHANGE') {
    return (
      <CrystalShiftChangeHistoryView
        initialFromDate={dateFrom}
        initialToDate={dateTo}
        initialCompanyId={selectedCompany?.id}
        onBack={() => setActiveReport('DAILY')}
      />
    );
  }
  if (activeReport === 'SHIFT_ASSIGNMENT') {
    return (
      <CrystalShiftAssignmentRegisterView
        initialCompanyId={selectedCompany?.id}
        onBack={() => setActiveReport('DAILY')}
      />
    );
  }

  return (
    <div className="space-y-5">
      {/* Top Header */}
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3 bg-white p-4 rounded-xl border border-slate-200 shadow-xs">
        <div>
          <h2 className="text-base font-bold text-slate-800">Attendance & Time Reports</h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Audit-grade reporting across daily records, monthly aggregations, overtime distribution, and attendance exceptions.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-1.5 text-xs text-slate-600 bg-slate-50 p-1.5 rounded-lg border border-slate-200">
            <span className="font-semibold text-[11px] text-slate-500">Period:</span>
            <input
              type="date"
              value={dateFrom}
              onChange={(e) => setDateFrom(e.target.value)}
              className="bg-transparent font-semibold text-slate-800 focus:outline-none"
            />
            <span>→</span>
            <input
              type="date"
              value={dateTo}
              onChange={(e) => setDateTo(e.target.value)}
              className="bg-transparent font-semibold text-slate-800 focus:outline-none"
            />
          </div>

          <button
            onClick={exportCurrentReportPDF}
            disabled={exportingPDF || filtered.length === 0}
            className="flex items-center gap-1.5 px-3 py-1.5 bg-rose-600 hover:bg-rose-700 text-white text-xs font-semibold rounded-lg shadow-xs transition-colors cursor-pointer disabled:opacity-50"
            title="Download Professional PDF with Company Letterhead & Repeated Headers"
          >
            {exportingPDF ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <FileText className="w-3.5 h-3.5" />
            )}
            <span>Download PDF</span>
          </button>

          <button
            onClick={exportCurrentReportCSV}
            className="flex items-center gap-1.5 px-3 py-1.5 bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold rounded-lg shadow-xs transition-colors cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Download CSV</span>
          </button>
        </div>
      </div>

      {/* Report Selector Pills */}
      <div className="flex flex-wrap items-center gap-1.5 bg-white p-2 rounded-xl border border-slate-200 shadow-xs">
        {[
          { id: 'DAILY', label: 'Daily Attendance Register' },
          { id: 'MONTHLY', label: 'Monthly Summary' },
          { id: 'WEEKLY_OFF', label: 'Weekly Off & Off-Day Working' },
          { id: 'LATE', label: 'Late Coming Report' },
          { id: 'EARLY', label: 'Early Leaving Report' },
          { id: 'ABSENCE', label: 'Absenteeism Analysis' },
          { id: 'OVERTIME', label: 'Overtime Register' },
          { id: 'EXCEPTIONS', label: 'Exception Report' },
          { id: 'MACHINE_SYNC', label: 'Machine Sync Report' },
          { id: 'SHIFT_CHANGE', label: 'Shift Change History' },
          { id: 'SHIFT_ASSIGNMENT', label: 'Shift Assignment Register' },
        ].map((rep) => (
          <button
            key={rep.id}
            onClick={() => setActiveReport(rep.id as any)}
            className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-all cursor-pointer ${
              activeReport === rep.id
                ? 'bg-indigo-600 text-white shadow-xs'
                : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
            }`}
          >
            {rep.label}
          </button>
        ))}
      </div>

      {/* Filter Toolbar */}
      <div className="flex flex-wrap items-center gap-2.5 bg-white p-3 rounded-xl border border-slate-200 shadow-xs text-xs">
        <div className="flex items-center gap-1 text-slate-500 font-semibold">
          <Filter className="w-3.5 h-3.5" />
          <span>Filters:</span>
        </div>

        {/* Weekly Off Day Filter */}
        <div className="flex items-center gap-1">
          <span className="text-slate-500 text-[11px]">Rest Day:</span>
          <select
            value={weeklyOffDayFilter}
            onChange={(e) => setWeeklyOffDayFilter(e.target.value)}
            className="px-2.5 py-1 bg-slate-50 border border-slate-200 rounded-lg text-slate-700 font-medium focus:outline-none focus:ring-1 focus:ring-indigo-500"
          >
            <option value="ALL">All Days</option>
            <option value="Sunday">Sunday</option>
            <option value="Monday">Monday</option>
            <option value="Tuesday">Tuesday</option>
            <option value="Wednesday">Wednesday</option>
            <option value="Thursday">Thursday</option>
            <option value="Friday">Friday</option>
            <option value="Saturday">Saturday</option>
          </select>
        </div>

        {/* Department Filter */}
        <div className="flex items-center gap-1">
          <span className="text-slate-500 text-[11px]">Dept:</span>
          <select
            value={departmentFilter}
            onChange={(e) => setDepartmentFilter(e.target.value)}
            className="px-2.5 py-1 bg-slate-50 border border-slate-200 rounded-lg text-slate-700 font-medium focus:outline-none focus:ring-1 focus:ring-indigo-500"
          >
            <option value="ALL">All Departments</option>
            {departmentsList.map((d) => (
              <option key={d.id} value={d.departmentName}>
                {d.departmentName}
              </option>
            ))}
          </select>
        </div>

        {/* Shift Filter */}
        <div className="flex items-center gap-1">
          <span className="text-slate-500 text-[11px]">Shift:</span>
          <select
            value={shiftFilter}
            onChange={(e) => setShiftFilter(e.target.value)}
            className="px-2.5 py-1 bg-slate-50 border border-slate-200 rounded-lg text-slate-700 font-medium focus:outline-none focus:ring-1 focus:ring-indigo-500"
          >
            <option value="ALL">All Shifts</option>
            {shiftsList.map((s) => (
              <option key={s.id} value={s.shiftName}>
                {s.shiftName}
              </option>
            ))}
          </select>
        </div>

        {/* Search */}
        <div className="relative flex-1 min-w-[200px]">
          <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            placeholder="Search employee, ID, department..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="w-full pl-8 pr-3 py-1 bg-slate-50 border border-slate-200 rounded-lg text-xs text-slate-700 focus:outline-none focus:ring-1 focus:ring-indigo-500"
          />
        </div>
      </div>

      {/* Table */}
      <div className="bg-white rounded-xl border border-slate-200 shadow-xs overflow-hidden">
        <div className="overflow-x-auto">
          {activeReport === 'MONTHLY' ? (
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-slate-600 font-semibold uppercase tracking-wider text-[10px]">
                  <th className="py-3 px-4">Employee</th>
                  <th className="py-3 px-3">Total Days</th>
                  <th className="py-3 px-3">Present</th>
                  <th className="py-3 px-3">Late Days</th>
                  <th className="py-3 px-3">Absent</th>
                  <th className="py-3 px-3">Leave</th>
                  <th className="py-3 px-3">Weekly Offs</th>
                  <th className="py-3 px-3">Off-Day Worked</th>
                  <th className="py-3 px-3">Worked Hrs</th>
                  <th className="py-3 px-3">OT Hrs</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-slate-700">
                {loading ? (
                  <tr>
                    <td colSpan={10} className="py-12 text-center text-slate-400">
                      <RefreshCw className="w-5 h-5 animate-spin mx-auto text-indigo-500" />
                    </td>
                  </tr>
                ) : filtered.length === 0 ? (
                  <tr>
                    <td colSpan={10} className="py-12 text-center text-slate-400">
                      No monthly records aggregated for this period.
                    </td>
                  </tr>
                ) : (
                  filtered.map((emp) => (
                    <tr key={emp.employeeId} className="hover:bg-slate-50/70 transition-colors">
                      <td className="py-3 px-4">
                        <div className="font-semibold text-slate-900">{emp.employeeName}</div>
                        <div className="text-[10px] text-slate-400 font-mono">
                          {emp.employeeCode} • {emp.departmentName}
                        </div>
                      </td>
                      <td className="py-3 px-3 font-semibold text-slate-800">{emp.totalDays}</td>
                      <td className="py-3 px-3 font-bold text-emerald-700">{emp.presentDays}</td>
                      <td className="py-3 px-3 font-semibold text-amber-700">{emp.lateDays}</td>
                      <td className="py-3 px-3 font-semibold text-rose-700">{emp.absentDays}</td>
                      <td className="py-3 px-3 font-semibold text-blue-700">{emp.leaveDays}</td>
                      <td className="py-3 px-3 font-semibold text-slate-700">{emp.offDays}</td>
                      <td className="py-3 px-3 font-semibold text-teal-700">{emp.offDaysWorked || 0}</td>
                      <td className="py-3 px-3 font-mono font-bold text-slate-900">{emp.workedHours.toFixed(1)}h</td>
                      <td className="py-3 px-3 font-mono font-bold text-teal-700">
                        {emp.overtimeHours > 0 ? `+${emp.overtimeHours.toFixed(1)}h` : '—'}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          ) : activeReport === 'WEEKLY_OFF' ? (
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-slate-600 font-semibold uppercase tracking-wider text-[10px]">
                  <th className="py-3 px-4">Date / Day</th>
                  <th className="py-3 px-3">Employee</th>
                  <th className="py-3 px-3">Shift & Source</th>
                  <th className="py-3 px-3">Actual In / Out</th>
                  <th className="py-3 px-3">Worked Hrs</th>
                  <th className="py-3 px-3">OT Hrs (Off-Day)</th>
                  <th className="py-3 px-3">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-slate-700">
                {loading ? (
                  <tr>
                    <td colSpan={7} className="py-12 text-center text-slate-400">
                      <RefreshCw className="w-5 h-5 animate-spin mx-auto text-indigo-500" />
                    </td>
                  </tr>
                ) : filtered.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="py-12 text-center text-slate-400">
                      No weekly off records found for this period and filter.
                    </td>
                  </tr>
                ) : (
                  filtered.map((r) => {
                    const dObj = new Date(r.attendanceDate + 'T00:00:00Z');
                    const dayName = dayNames[dObj.getUTCDay()];
                    return (
                      <tr key={r.id} className="hover:bg-slate-50/70 transition-colors">
                        <td className="py-3 px-4">
                          <div className="font-mono font-semibold text-slate-900">{formatDate(r.attendanceDate)}</div>
                          <div className="text-[10px] font-bold text-indigo-600 uppercase">{dayName}</div>
                        </td>
                        <td className="py-3 px-3">
                          <div className="font-semibold text-slate-900">{r.employeeName}</div>
                          <div className="text-[10px] text-slate-400 font-mono">
                            {r.employeeCode} • {r.departmentName}
                          </div>
                        </td>
                        <td className="py-3 px-3">
                          <div className="text-slate-800 font-medium">{r.shiftName || 'General'}</div>
                          <span className="text-[9px] font-bold px-1.5 py-0.5 rounded bg-slate-100 text-slate-600 border border-slate-200">
                            {r.weeklyOffSource || 'SHIFT_DEFAULT'}
                          </span>
                        </td>
                        <td className="py-3 px-3 font-mono font-medium text-slate-800">
                          {r.actualIn || '—'} → {r.actualOut || '—'}
                        </td>
                        <td className="py-3 px-3 font-mono font-bold text-slate-900">
                          {r.workedHours}h
                        </td>
                        <td className="py-3 px-3 font-mono">
                          {Number(r.overtimeHours) > 0 ? (
                            <span className="font-bold text-teal-700 bg-teal-50 px-1.5 py-0.5 rounded border border-teal-200">
                              +{r.overtimeHours}h OT
                            </span>
                          ) : (
                            <span className="text-slate-400">—</span>
                          )}
                        </td>
                        <td className="py-3 px-3">
                          {r.attendanceStatus === 'OFF_DAY_WORKED' ? (
                            <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-teal-100 text-teal-800 border border-teal-200">
                              OFF-DAY WORKED
                            </span>
                          ) : (
                            <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-slate-100 text-slate-700 border border-slate-200">
                              WEEKLY OFF
                            </span>
                          )}
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          ) : (
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-slate-600 font-semibold uppercase tracking-wider text-[10px]">
                  <th className="py-3 px-4">Date</th>
                  <th className="py-3 px-3">Employee</th>
                  <th className="py-3 px-3">Shift & Source</th>
                  <th className="py-3 px-3">Actual In / Out</th>
                  <th className="py-3 px-3">Worked Hrs</th>
                  <th className="py-3 px-3">OT Hrs</th>
                  <th className="py-3 px-3">Late (mins)</th>
                  <th className="py-3 px-3">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-slate-700">
                {loading ? (
                  <tr>
                    <td colSpan={8} className="py-12 text-center text-slate-400">
                      <RefreshCw className="w-5 h-5 animate-spin mx-auto text-indigo-500" />
                    </td>
                  </tr>
                ) : filtered.length === 0 ? (
                  <tr>
                    <td colSpan={8} className="py-12 text-center text-slate-400">
                      No records found matching this report criteria.
                    </td>
                  </tr>
                ) : (
                  filtered.map((r) => (
                    <tr key={r.id} className="hover:bg-slate-50/70 transition-colors">
                      <td className="py-3 px-4 font-mono font-semibold text-slate-900">{formatDate(r.attendanceDate)}</td>
                      <td className="py-3 px-3">
                        <div className="font-semibold text-slate-900">{r.employeeName}</div>
                        <div className="text-[10px] text-slate-400 font-mono">
                          {r.employeeCode} • {r.departmentName}
                        </div>
                      </td>
                      <td className="py-3 px-3">
                        <div className="text-slate-700">{r.shiftName || 'General'}</div>
                        {r.weeklyOffSource && r.weeklyOffSource !== 'NONE' && (
                          <span className="text-[9px] font-medium text-slate-500">
                            Source: {r.weeklyOffSource}
                          </span>
                        )}
                      </td>
                      <td className="py-3 px-3 font-mono font-medium text-slate-800">
                        {r.actualIn || '—'} → {r.actualOut || '—'}
                      </td>
                      <td className="py-3 px-3 font-mono font-bold text-slate-900">{r.workedHours}h</td>
                      <td className="py-3 px-3 font-mono font-bold text-emerald-600">
                        {Number(r.overtimeHours) > 0 ? `+${r.overtimeHours}h` : '—'}
                      </td>
                      <td className="py-3 px-3 font-mono font-medium text-amber-700">
                        {r.lateMinutes > 0 ? `${r.lateMinutes}m` : '—'}
                      </td>
                      <td className="py-3 px-3">
                        <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-slate-100 text-slate-700">
                          {formatStatusLabel(r.attendanceStatus)}
                        </span>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          )}
        </div>
      </div>
    </div>
  );
};
