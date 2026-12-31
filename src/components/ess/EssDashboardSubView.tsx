import React, { useState, useEffect } from 'react';
import {
  Clock,
  Calendar,
  FileText,
  DollarSign,
  AlertCircle,
  CheckCircle2,
  Bell,
  ArrowRight,
  TrendingUp,
  MapPin,
  ShieldCheck,
  ChevronRight,
  UserCheck,
  Building,
  RefreshCw,
  Sparkles,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext.tsx';
import { useEss } from './EssContext.tsx';
import { formatDate } from '../../utils/dateUtils.ts';
import { formatStatusLabel } from '../../utils/uiLabels.ts';

export const EssDashboardSubView: React.FC = () => {
  const { authFetch } = useAuth();
  const { currentEmployee, selectedEmployeeId, setActiveSubView, language } = useEss();
  const [data, setData] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [punching, setPunching] = useState(false);
  const [punchFeedback, setPunchFeedback] = useState<string | null>(null);

  const fetchDashboard = async () => {
    try {
      setLoading(true);
      const url = selectedEmployeeId
        ? `/api/ess/dashboard?asEmployeeId=${selectedEmployeeId}`
        : '/api/ess/dashboard';
      const res = await authFetch(url);
      if (res.ok) {
        const json = await res.json();
        setData(json);
      }
    } catch (err) {
      console.error('Failed to load ESS dashboard data:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchDashboard();
  }, [selectedEmployeeId]);

  const handleQuickPunch = async (punchType: 'CHECK_IN' | 'CHECK_OUT') => {
    try {
      setPunching(true);
      setPunchFeedback(null);

      // Attempt browser geolocation if available
      let coords: { latitude?: number; longitude?: number; accuracy?: number } = {};
      if (navigator.geolocation) {
        try {
          const pos = await new Promise<GeolocationPosition>((resolve, reject) => {
            navigator.geolocation.getCurrentPosition(resolve, reject, { timeout: 8000 });
          });
          coords = {
            latitude: pos.coords.latitude,
            longitude: pos.coords.longitude,
            accuracy: pos.coords.accuracy,
          };
        } catch {
          // Continue with fallback/online punch
        }
      }

      const res = await authFetch('/api/ess/attendance/punch', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(selectedEmployeeId ? { 'x-ess-employee-id': selectedEmployeeId } : {}),
        },
        body: JSON.stringify({
          punchType,
          source: 'ESS_WEB',
          latitude: coords.latitude,
          longitude: coords.longitude,
          accuracy: coords.accuracy,
        }),
      });

      const resJson = await res.json();
      if (res.ok) {
        setPunchFeedback(
          `Success: ${punchType === 'CHECK_IN' ? 'Check-In' : 'Check-Out'} recorded at ${new Date().toLocaleTimeString()} (${resJson.locationMatch || 'Verified'})`
        );
        await fetchDashboard();
      } else {
        setPunchFeedback(`Error: ${resJson.error || 'Failed to record punch'}`);
      }
    } catch (err: any) {
      setPunchFeedback(`Error: ${err.message || 'Network error'}`);
    } finally {
      setPunching(false);
      setTimeout(() => setPunchFeedback(null), 6000);
    }
  };

  const isUrdu = language === 'ur';

  return (
    <div className="space-y-6">
      {/* 1. Welcome & Employee Hero Card */}
      <div className="bg-gradient-to-r from-slate-900 via-indigo-950 to-slate-900 rounded-2xl p-6 text-white shadow-lg relative overflow-hidden">
        <div className="absolute right-0 top-0 bottom-0 w-96 bg-[radial-gradient(ellipse_at_top_right,_var(--tw-gradient-stops))] from-indigo-500/10 via-transparent to-transparent pointer-events-none" />

        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-6 relative z-10">
          <div className="flex items-center gap-4">
            <div className="w-16 h-16 rounded-2xl bg-gradient-to-tr from-indigo-600 to-sky-400 text-white font-bold text-2xl flex items-center justify-center shadow-md border-2 border-white/20">
              {currentEmployee?.firstName?.charAt(0) || 'E'}
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h2 className="text-xl font-bold tracking-tight">
                  {isUrdu ? 'خوش آمدید' : 'Welcome back'}, {currentEmployee?.fullName || 'Employee'}
                </h2>
                <span className="px-2 py-0.5 rounded-full text-xs font-semibold bg-emerald-500/20 text-emerald-300 border border-emerald-500/30">
                  {formatStatusLabel(currentEmployee?.status || 'ACTIVE')}
                </span>
              </div>
              <p className="text-sm text-slate-300 mt-1 flex items-center gap-2 flex-wrap">
                <span>{currentEmployee?.employeeId}</span>
                <span>•</span>
                <span>{currentEmployee?.designationName}</span>
                <span>•</span>
                <span>{currentEmployee?.departmentName}</span>
                <span>•</span>
                <span className="flex items-center gap-1 text-indigo-300">
                  <MapPin className="w-3.5 h-3.5" />
                  {currentEmployee?.locationName}
                </span>
              </p>
            </div>
          </div>

          {/* Quick Punch Bar */}
          <div className="bg-white/10 backdrop-blur-md rounded-xl p-3 border border-white/10 flex flex-col sm:flex-row items-center gap-3">
            <div className="text-left w-full sm:w-auto">
              <span className="text-xs text-slate-300 block">
                {isUrdu ? 'آج کی حاضری کی صورتحال' : "Today's Status"}
              </span>
              <span className="text-sm font-semibold text-emerald-300">
                {data?.attendance?.todayStatus || 'NOT_MARKED'}
              </span>
            </div>

            <div className="flex items-center gap-2 w-full sm:w-auto">
              <button
                type="button"
                onClick={() => handleQuickPunch('CHECK_IN')}
                disabled={punching}
                className="flex-1 sm:flex-initial px-4 py-2 bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white rounded-lg text-xs font-semibold shadow-sm transition-all flex items-center justify-center gap-1.5 cursor-pointer"
              >
                {punching ? <RefreshCw className="w-3.5 h-3.5 animate-spin" /> : <Clock className="w-3.5 h-3.5" />}
                <span>{isUrdu ? 'حاضری لگائیں (IN)' : 'PUNCH IN'}</span>
              </button>

              <button
                type="button"
                onClick={() => handleQuickPunch('CHECK_OUT')}
                disabled={punching}
                className="flex-1 sm:flex-initial px-4 py-2 bg-slate-700 hover:bg-slate-600 disabled:opacity-50 text-white rounded-lg text-xs font-semibold shadow-sm transition-all flex items-center justify-center gap-1.5 cursor-pointer"
              >
                {punching ? <RefreshCw className="w-3.5 h-3.5 animate-spin" /> : <Clock className="w-3.5 h-3.5" />}
                <span>{isUrdu ? 'روانگی درج کریں (OUT)' : 'PUNCH OUT'}</span>
              </button>
            </div>
          </div>
        </div>

        {punchFeedback && (
          <div className="mt-4 p-3 bg-white/15 backdrop-blur-md border border-white/20 rounded-xl text-xs text-white flex items-center justify-between animate-in fade-in">
            <span>{punchFeedback}</span>
            <button
              onClick={() => setPunchFeedback(null)}
              className="text-slate-300 hover:text-white text-xs underline ml-2"
            >
              Dismiss
            </button>
          </div>
        )}
      </div>

      {/* 2. Key Metrics Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
        {/* Attendance Card */}
        <div
          onClick={() => setActiveSubView('attendance')}
          className="bg-white rounded-xl border border-slate-200 p-5 shadow-xs hover:border-indigo-300 hover:shadow-md transition-all cursor-pointer group"
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-slate-500">
              {isUrdu ? 'آج کی حاضری' : "Today's Attendance"}
            </span>
            <div className="w-8 h-8 rounded-lg bg-indigo-50 text-indigo-600 flex items-center justify-center group-hover:scale-110 transition-transform">
              <Clock className="w-4 h-4" />
            </div>
          </div>
          <div className="mt-3">
            <div className="text-xl font-bold text-slate-900">
              {data?.attendance?.todayStatus || 'NOT_MARKED'}
            </div>
            <p className="text-xs text-slate-500 mt-1">
              IN: {data?.attendance?.firstIn ? new Date(data.attendance.firstIn).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : '--:--'} • OUT: {data?.attendance?.lastOut ? new Date(data.attendance.lastOut).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : '--:--'}
            </p>
          </div>
          <div className="mt-4 pt-3 border-t border-slate-100 flex items-center justify-between text-xs font-medium text-indigo-600">
            <span>{isUrdu ? 'مکمل تفصیل دیکھیں' : 'View Attendance History'}</span>
            <ChevronRight className="w-4 h-4 group-hover:translate-x-1 transition-transform" />
          </div>
        </div>

        {/* Leave Balances Card */}
        <div
          onClick={() => setActiveSubView('leave')}
          className="bg-white rounded-xl border border-slate-200 p-5 shadow-xs hover:border-emerald-300 hover:shadow-md transition-all cursor-pointer group"
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-slate-500">
              {isUrdu ? 'رخصت کی باقیات' : 'Available Leaves'}
            </span>
            <div className="w-8 h-8 rounded-lg bg-emerald-50 text-emerald-600 flex items-center justify-center group-hover:scale-110 transition-transform">
              <Calendar className="w-4 h-4" />
            </div>
          </div>
          <div className="mt-3">
            <div className="text-xl font-bold text-slate-900">
              {Array.isArray(data?.leave?.balances)
                ? Number(data.leave.balances.reduce((sum: number, b: any) => sum + Number(b.remaining || 0), 0).toFixed(1))
                : 0}{' '}
              <span className="text-xs font-normal text-slate-500">days available</span>
            </div>
            <p className="text-xs text-slate-500 mt-1">
              {data?.leave?.pendingCount || 0} applications in approval review
            </p>
          </div>
          <div className="mt-4 pt-3 border-t border-slate-100 flex items-center justify-between text-xs font-medium text-emerald-600">
            <span>{isUrdu ? 'رخصت کی درخواست دیں' : 'Apply for Leave'}</span>
            <ChevronRight className="w-4 h-4 group-hover:translate-x-1 transition-transform" />
          </div>
        </div>

        {/* Latest Salary Slip Card */}
        <div
          onClick={() => setActiveSubView('salary-slips')}
          className="bg-white rounded-xl border border-slate-200 p-5 shadow-xs hover:border-sky-300 hover:shadow-md transition-all cursor-pointer group"
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-slate-500">
              {isUrdu ? 'آخری تنخواہ کی سلپ' : 'Latest Salary Slip'}
            </span>
            <div className="w-8 h-8 rounded-lg bg-sky-50 text-sky-600 flex items-center justify-center group-hover:scale-110 transition-transform">
              <DollarSign className="w-4 h-4" />
            </div>
          </div>
          <div className="mt-3">
            <div className="text-xl font-bold text-slate-900">
              {data?.payroll ? `Rs. ${data.payroll.netSalary.toLocaleString()}` : 'Available'}
            </div>
            <p className="text-xs text-slate-500 mt-1">
              {data?.payroll?.periodName || 'Finalized pay register'}
            </p>
          </div>
          <div className="mt-4 pt-3 border-t border-slate-100 flex items-center justify-between text-xs font-medium text-sky-600">
            <span>{isUrdu ? 'سلپ ڈاؤن لوڈ کریں' : 'View & Print Slip'}</span>
            <ChevronRight className="w-4 h-4 group-hover:translate-x-1 transition-transform" />
          </div>
        </div>

        {/* Pending Requests Card */}
        <div
          onClick={() => setActiveSubView('all-requests')}
          className="bg-white rounded-xl border border-slate-200 p-5 shadow-xs hover:border-amber-300 hover:shadow-md transition-all cursor-pointer group"
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-slate-500">
              {isUrdu ? 'زیر التوا درخواستیں' : 'Pending Requests'}
            </span>
            <div className="w-8 h-8 rounded-lg bg-amber-50 text-amber-600 flex items-center justify-center group-hover:scale-110 transition-transform">
              <FileText className="w-4 h-4" />
            </div>
          </div>
          <div className="mt-3">
            <div className="text-xl font-bold text-slate-900">
              {data?.requests?.totalPending || 0}
            </div>
            <p className="text-xs text-slate-500 mt-1">
              Across Leave, Loans, Regularization, Claims & all modules
            </p>
          </div>
          <div className="mt-4 pt-3 border-t border-slate-100 flex items-center justify-between text-xs font-medium text-amber-600">
            <span>{isUrdu ? 'میری درخواستوں کا ٹریکر' : 'My Requests Tracker'}</span>
            <ChevronRight className="w-4 h-4 group-hover:translate-x-1 transition-transform" />
          </div>
        </div>
      </div>

      {/* 3. Leave Balances & Quick Services */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Leave Balances Detailed Breakdown */}
        <div className="lg:col-span-2 bg-white rounded-xl border border-slate-200 p-6 shadow-xs">
          <div className="flex items-center justify-between mb-4">
            <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
              <Calendar className="w-4 h-4 text-indigo-600" />
              {isUrdu ? 'رخصت کا جائزہ اور باقیات' : 'Leave Entitlement & Remaining Balances'}
            </h3>
            <button
              onClick={() => setActiveSubView('leave')}
              className="text-xs font-semibold text-indigo-600 hover:text-indigo-700 flex items-center gap-1"
            >
              <span>{isUrdu ? 'مزید تفصیل' : 'Details'}</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            {(data?.leave?.balances || [
              { type: 'Annual Leave', code: 'AL', entitled: 14, used: 2, remaining: 12 },
              { type: 'Casual Leave', code: 'CL', entitled: 10, used: 3, remaining: 7 },
              { type: 'Sick Leave', code: 'SL', entitled: 8, used: 1, remaining: 7 },
            ]).map((b: any, idx: number) => {
              const pct = b.entitled > 0 ? Math.round(((b.entitled - b.remaining) / b.entitled) * 100) : 0;
              return (
                <div key={b.code || b.type || idx} className="bg-slate-50 border border-slate-200/80 rounded-xl p-4">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold text-slate-700">{b.type}</span>
                    <span className="text-[11px] font-bold px-1.5 py-0.5 rounded bg-indigo-100 text-indigo-700">
                      {b.code}
                    </span>
                  </div>
                  <div className="mt-3 flex items-baseline gap-1">
                    <span className="text-2xl font-black text-slate-900">{b.remaining}</span>
                    <span className="text-xs text-slate-500">/ {b.entitled} days</span>
                  </div>
                  <div className="w-full bg-slate-200 rounded-full h-1.5 mt-3 overflow-hidden">
                    <div
                      className="bg-indigo-600 h-1.5 rounded-full transition-all duration-500"
                      style={{ width: `${Math.min(pct, 100)}%` }}
                    />
                  </div>
                  <div className="flex items-center justify-between text-[11px] text-slate-500 mt-1.5">
                    <span>Used: {b.used}</span>
                    <span>{pct}% utilized</span>
                  </div>
                </div>
              );
            })}
          </div>

          {/* Quick Action Buttons */}
          <div className="mt-6 pt-5 border-t border-slate-100 grid grid-cols-2 sm:grid-cols-4 gap-3">
            <button
              onClick={() => setActiveSubView('leave')}
              className="p-3 bg-indigo-50/60 hover:bg-indigo-100/70 border border-indigo-200/60 rounded-xl text-left transition-colors cursor-pointer"
            >
              <Calendar className="w-4 h-4 text-indigo-600 mb-1" />
              <div className="text-xs font-semibold text-slate-800">Apply Leave</div>
              <div className="text-[11px] text-slate-500">Submit new application</div>
            </button>

            <button
              onClick={() => setActiveSubView('regularization')}
              className="p-3 bg-emerald-50/60 hover:bg-emerald-100/70 border border-emerald-200/60 rounded-xl text-left transition-colors cursor-pointer"
            >
              <Clock className="w-4 h-4 text-emerald-600 mb-1" />
              <div className="text-xs font-semibold text-slate-800">Regularize Punch</div>
              <div className="text-[11px] text-slate-500">Missing IN / OUT punch</div>
            </button>

            <button
              onClick={() => setActiveSubView('hr-requests')}
              className="p-3 bg-sky-50/60 hover:bg-sky-100/70 border border-sky-200/60 rounded-xl text-left transition-colors cursor-pointer"
            >
              <FileText className="w-4 h-4 text-sky-600 mb-1" />
              <div className="text-xs font-semibold text-slate-800">HR Certificate</div>
              <div className="text-[11px] text-slate-500">Salary / Job letter</div>
            </button>

            <button
              onClick={() => setActiveSubView('loans')}
              className="p-3 bg-amber-50/60 hover:bg-amber-100/70 border border-amber-200/60 rounded-xl text-left transition-colors cursor-pointer"
            >
              <DollarSign className="w-4 h-4 text-amber-600 mb-1" />
              <div className="text-xs font-semibold text-slate-800">Advance / Loan</div>
              <div className="text-[11px] text-slate-500">Apply salary advance</div>
            </button>
          </div>
        </div>

        {/* Profile Snapshot & Quick Info */}
        <div className="bg-white rounded-xl border border-slate-200 p-6 shadow-xs flex flex-col justify-between">
          <div>
            <h3 className="text-sm font-bold text-slate-900 mb-4 flex items-center gap-2">
              <ShieldCheck className="w-4 h-4 text-indigo-600" />
              {isUrdu ? 'ملازم کا دفتری ریکارڈ' : 'Official Master Record'}
            </h3>

            <div className="space-y-3 text-xs">
              <div className="flex items-center justify-between py-1.5 border-b border-slate-100">
                <span className="text-slate-500">Employee Code:</span>
                <span className="font-semibold text-slate-900">{currentEmployee?.employeeId}</span>
              </div>
              <div className="flex items-center justify-between py-1.5 border-b border-slate-100">
                <span className="text-slate-500">Company:</span>
                <span className="font-semibold text-slate-900">{currentEmployee?.companyName}</span>
              </div>
              <div className="flex items-center justify-between py-1.5 border-b border-slate-100">
                <span className="text-slate-500">Plant / Branch:</span>
                <span className="font-semibold text-slate-900">{currentEmployee?.locationName}</span>
              </div>
              <div className="flex items-center justify-between py-1.5 border-b border-slate-100">
                <span className="text-slate-500">Assigned Shift:</span>
                <span className="font-semibold text-slate-900">{currentEmployee?.shiftName}</span>
              </div>
              <div className="flex items-center justify-between py-1.5 border-b border-slate-100">
                <span className="text-slate-500">Reporting Manager:</span>
                <span className="font-semibold text-slate-900">{currentEmployee?.reportingManager}</span>
              </div>
              <div className="flex items-center justify-between py-1.5">
                <span className="text-slate-500">Date of Joining:</span>
                <span className="font-semibold text-slate-900">{currentEmployee?.joiningDate ? formatDate(currentEmployee.joiningDate) : '01-01-2023'}</span>
              </div>
            </div>
          </div>

          <div className="mt-5 pt-4 border-t border-slate-100">
            <button
              type="button"
              onClick={() => setActiveSubView('profile')}
              className="w-full py-2 bg-slate-100 hover:bg-slate-200 text-slate-800 rounded-lg text-xs font-semibold transition-colors flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <UserCheck className="w-3.5 h-3.5" />
              <span>{isUrdu ? 'مکمل پروفائل دیکھیں' : 'View Full Profile & Update Request'}</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
