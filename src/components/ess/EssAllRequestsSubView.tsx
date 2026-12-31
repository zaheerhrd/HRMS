import React, { useState, useEffect } from 'react';
import {
  Layers,
  Filter,
  Search,
  CheckCircle2,
  AlertCircle,
  Clock,
  Calendar,
  FileText,
  DollarSign,
  ShieldAlert,
  GraduationCap,
  RefreshCw,
  Edit3,
  TrendingUp,
  CreditCard,
  Receipt,
  Download,
  ExternalLink,
  X,
  XCircle,
  ChevronRight,
  User,
  Info,
  CheckCircle,
  FileCheck,
  Building,
  HelpCircle,
  ChevronDown,
  Paperclip,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext.tsx';
import { useEss, EssSubView } from './EssContext.tsx';
import { formatDate } from '../../utils/dateUtils.ts';
import {
  RequestModule,
  DisplayStatus,
  TrackedRequest,
  RequestSummaryCounts,
  TimelineEvent,
  RequestDetailResponse,
} from '../../types/requestTracker.ts';

export const EssAllRequestsSubView: React.FC = () => {
  const { authFetch } = useAuth();
  const { selectedEmployeeId, language, setActiveSubView } = useEss();

  const [requests, setRequests] = useState<TrackedRequest[]>([]);
  const [summary, setSummary] = useState<RequestSummaryCounts>({
    total: 0,
    draft: 0,
    submitted: 0,
    pendingApproval: 0,
    inProcess: 0,
    approved: 0,
    rejected: 0,
    returnedForCorrection: 0,
    cancelled: 0,
    completed: 0,
  });

  const [loading, setLoading] = useState(true);
  const [exporting, setExporting] = useState(false);
  const [selectedModule, setSelectedModule] = useState<RequestModule | 'ALL'>('ALL');
  const [selectedStatusTab, setSelectedStatusTab] = useState<'ALL' | 'ACTIVE' | 'PENDING' | 'COMPLETED' | 'CANCELLED'>('ALL');
  const [searchQuery, setSearchQuery] = useState('');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [sortBy, setSortBy] = useState<'newest' | 'oldest' | 'lastUpdated'>('newest');

  // Detail & Timeline Modal State
  const [activeModalRequest, setActiveModalRequest] = useState<TrackedRequest | null>(null);
  const [modalDetail, setModalDetail] = useState<RequestDetailResponse | null>(null);
  const [loadingModalDetail, setLoadingModalDetail] = useState(false);
  const [cancellingRequestId, setCancellingRequestId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; message: string } | null>(null);

  const isUrdu = language === 'ur';

  // Fetch Summary Counts
  const fetchSummary = async () => {
    try {
      const url = selectedEmployeeId
        ? `/api/ess/requests/summary?asEmployeeId=${selectedEmployeeId}`
        : '/api/ess/requests/summary';
      const res = await authFetch(url);
      if (res.ok) {
        const json = await res.json();
        if (json.summary) setSummary(json.summary);
      }
    } catch (err) {
      console.error('Failed to load request summary counts:', err);
    }
  };

  // Fetch Requests List
  const fetchRequests = async () => {
    try {
      setLoading(true);
      const params = new URLSearchParams();
      if (selectedEmployeeId) params.append('asEmployeeId', selectedEmployeeId);
      if (selectedModule !== 'ALL') params.append('module', selectedModule);
      if (selectedStatusTab !== 'ALL') params.append('status', selectedStatusTab);
      if (searchQuery.trim()) params.append('search', searchQuery.trim());
      if (dateFrom) params.append('dateFrom', dateFrom);
      if (dateTo) params.append('dateTo', dateTo);
      params.append('sortBy', sortBy);
      params.append('pageSize', '100');

      const res = await authFetch(`/api/ess/requests?${params.toString()}`);
      if (res.ok) {
        const json = await res.json();
        setRequests(json.requests || []);
      }
    } catch (err) {
      console.error('Failed to load aggregated requests:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchSummary();
    fetchRequests();
  }, [selectedEmployeeId, selectedModule, selectedStatusTab, sortBy]);

  // Handle Search on Enter or debounce
  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    fetchRequests();
  };

  // Open Details & Timeline Modal
  const openDetailModal = async (reqItem: TrackedRequest) => {
    setActiveModalRequest(reqItem);
    setModalDetail(null);
    setLoadingModalDetail(true);

    try {
      const url = selectedEmployeeId
        ? `/api/ess/requests/${reqItem.module}/${reqItem.id}?asEmployeeId=${selectedEmployeeId}`
        : `/api/ess/requests/${reqItem.module}/${reqItem.id}`;
      const res = await authFetch(url);
      if (res.ok) {
        const json = await res.json();
        setModalDetail(json);
      } else {
        const err = await res.json();
        setFeedback({ type: 'error', message: err.error || 'Failed to load request details' });
      }
    } catch (err: any) {
      setFeedback({ type: 'error', message: err.message || 'Network error' });
    } finally {
      setLoadingModalDetail(false);
    }
  };

  // Cancel Request Action
  const handleCancelRequest = async (module: RequestModule, id: string) => {
    const reason = window.prompt(isUrdu ? 'منسوخی کی وجہ درج کریں:' : 'Please enter reason for cancelling this request:') || '';
    if (!reason.trim()) return;

    try {
      setCancellingRequestId(id);
      const url = selectedEmployeeId
        ? `/api/ess/requests/${module}/${id}/cancel?asEmployeeId=${selectedEmployeeId}`
        : `/api/ess/requests/${module}/${id}/cancel`;

      const res = await authFetch(url, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(selectedEmployeeId ? { 'x-ess-employee-id': selectedEmployeeId } : {}),
        },
        body: JSON.stringify({ reason }),
      });

      if (res.ok) {
        setFeedback({
          type: 'success',
          message: isUrdu ? 'درخواست کامیابی کے ساتھ منسوخ کر دی گئی ہے' : 'Request cancelled successfully',
        });
        setActiveModalRequest(null);
        await fetchSummary();
        await fetchRequests();
      } else {
        const err = await res.json();
        setFeedback({ type: 'error', message: err.error || 'Failed to cancel request' });
      }
    } catch (err: any) {
      setFeedback({ type: 'error', message: err.message || 'Network error' });
    } finally {
      setCancellingRequestId(null);
    }
  };

  // Export to Excel
  const handleExportExcel = async () => {
    try {
      setExporting(true);
      const params = new URLSearchParams();
      if (selectedEmployeeId) params.append('asEmployeeId', selectedEmployeeId);
      if (selectedModule !== 'ALL') params.append('module', selectedModule);
      if (selectedStatusTab !== 'ALL') params.append('status', selectedStatusTab);
      if (searchQuery.trim()) params.append('search', searchQuery.trim());
      if (dateFrom) params.append('dateFrom', dateFrom);
      if (dateTo) params.append('dateTo', dateTo);

      const res = await authFetch(`/api/ess/requests/export?${params.toString()}`);
      if (res.ok) {
        const blob = await res.blob();
        const url = window.URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `My_Requests_Report_${new Date().toISOString().split('T')[0]}.xlsx`;
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        window.URL.revokeObjectURL(url);
      } else {
        alert('Failed to generate Excel report');
      }
    } catch (err) {
      console.error('Export failed:', err);
    } finally {
      setExporting(false);
    }
  };

  // Color & Icon Helpers
  const getModuleIcon = (mod: RequestModule) => {
    switch (mod) {
      case 'LEAVE':
        return <Calendar className="w-4 h-4 text-emerald-600" />;
      case 'LOAN':
        return <DollarSign className="w-4 h-4 text-amber-600" />;
      case 'ATTENDANCE_REGULARIZATION':
        return <Clock className="w-4 h-4 text-indigo-600" />;
      case 'OVERTIME':
        return <TrendingUp className="w-4 h-4 text-orange-600" />;
      case 'CLAIM':
        return <Receipt className="w-4 h-4 text-teal-600" />;
      case 'PROFILE_CHANGE':
        return <Edit3 className="w-4 h-4 text-sky-600" />;
      case 'HR_SERVICE':
        return <FileText className="w-4 h-4 text-blue-600" />;
      case 'TRAINING':
        return <GraduationCap className="w-4 h-4 text-purple-600" />;
      case 'GRIEVANCE':
        return <ShieldAlert className="w-4 h-4 text-rose-600" />;
      case 'SUGGESTION':
        return <Layers className="w-4 h-4 text-cyan-600" />;
      case 'PF_WITHDRAWAL':
        return <CreditCard className="w-4 h-4 text-emerald-700" />;
      case 'RESIGNATION':
        return <Building className="w-4 h-4 text-slate-600" />;
      default:
        return <Layers className="w-4 h-4 text-slate-600" />;
    }
  };

  const getStatusBadge = (status: DisplayStatus) => {
    switch (status) {
      case 'DRAFT':
        return 'bg-purple-50 text-purple-700 border-purple-200';
      case 'SUBMITTED':
        return 'bg-sky-50 text-sky-700 border-sky-200';
      case 'PENDING_APPROVAL':
        return 'bg-amber-50 text-amber-700 border-amber-200';
      case 'IN_PROCESS':
        return 'bg-blue-50 text-blue-700 border-blue-200';
      case 'APPROVED':
        return 'bg-emerald-50 text-emerald-700 border-emerald-200';
      case 'COMPLETED':
        return 'bg-teal-50 text-teal-700 border-teal-200';
      case 'REJECTED':
        return 'bg-rose-50 text-rose-700 border-rose-200';
      case 'RETURNED_FOR_CORRECTION':
        return 'bg-orange-50 text-orange-700 border-orange-200';
      case 'CANCELLED':
        return 'bg-slate-100 text-slate-600 border-slate-200';
      default:
        return 'bg-slate-50 text-slate-700 border-slate-200';
    }
  };

  const formatDisplayStatus = (st: DisplayStatus) => {
    switch (st) {
      case 'DRAFT':
        return isUrdu ? 'ڈرافٹ' : 'Draft';
      case 'SUBMITTED':
        return isUrdu ? 'جمع شدہ' : 'Submitted';
      case 'PENDING_APPROVAL':
        return isUrdu ? 'منظوری کا منتظر' : 'Pending Approval';
      case 'IN_PROCESS':
        return isUrdu ? 'زیر کارروائی' : 'In Process';
      case 'APPROVED':
        return isUrdu ? 'منظور شدہ' : 'Approved';
      case 'COMPLETED':
        return isUrdu ? 'مکمل' : 'Completed';
      case 'REJECTED':
        return isUrdu ? 'مسترد' : 'Rejected';
      case 'RETURNED_FOR_CORRECTION':
        return isUrdu ? 'درستگی کے لیے واپس' : 'Returned for Correction';
      case 'CANCELLED':
        return isUrdu ? 'منسوخ / واپس شدہ' : 'Cancelled / Withdrawn';
      default:
        return st;
    }
  };

  return (
    <div className="space-y-6">
      {/* Page Title & Subtitle */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-bold text-slate-900 flex items-center gap-2">
            <Layers className="w-5 h-5 text-indigo-600" />
            <span>{isUrdu ? 'میری درخواستوں کا ٹریکر' : 'My Requests Tracker'}</span>
          </h2>
          <p className="text-xs text-slate-500 mt-1">
            {isUrdu
              ? 'تمام ایچ آر ماڈیولز میں اپنی جمع کروائی گئی تمام درخواستوں کا ریئل ٹائم مانیٹرنگ اور لائیو ٹائم لائن'
              : 'Centralized live tracking, status timeline, and action management across all 12 HRMS request modules.'}
          </p>
        </div>

        {/* Global Actions */}
        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={handleExportExcel}
            disabled={exporting || loading}
            className="px-3.5 py-2 bg-white hover:bg-slate-50 border border-slate-300 rounded-xl text-xs font-semibold text-slate-700 flex items-center gap-1.5 shadow-2xs transition-colors cursor-pointer disabled:opacity-50"
            title="Download Excel Report"
          >
            {exporting ? (
              <RefreshCw className="w-3.5 h-3.5 animate-spin text-slate-500" />
            ) : (
              <Download className="w-3.5 h-3.5 text-slate-500" />
            )}
            <span>{isUrdu ? 'ایکسل رپورٹ' : 'Export Excel'}</span>
          </button>

          <button
            type="button"
            onClick={() => {
              fetchSummary();
              fetchRequests();
            }}
            disabled={loading}
            className="px-3 py-2 bg-indigo-50 hover:bg-indigo-100 border border-indigo-200 rounded-xl text-xs font-semibold text-indigo-700 flex items-center gap-1.5 transition-colors cursor-pointer"
            title="Refresh Data"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span>{isUrdu ? 'تازہ کریں' : 'Refresh'}</span>
          </button>
        </div>
      </div>

      {/* Alert Feedback Banner */}
      {feedback && (
        <div
          className={`p-3.5 rounded-xl border flex items-center justify-between text-xs animate-in fade-in ${
            feedback.type === 'success'
              ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
              : 'bg-rose-50 text-rose-800 border-rose-200'
          }`}
        >
          <div className="flex items-center gap-2">
            {feedback.type === 'success' ? (
              <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
            ) : (
              <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
            )}
            <span className="font-medium">{feedback.message}</span>
          </div>
          <button
            type="button"
            onClick={() => setFeedback(null)}
            className="text-slate-400 hover:text-slate-600 cursor-pointer ml-3"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* 1. Summary KPI Cards Row */}
      <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-5 lg:grid-cols-9 gap-3">
        {/* Total */}
        <div
          onClick={() => setSelectedStatusTab('ALL')}
          className={`p-3 rounded-2xl border transition-all cursor-pointer ${
            selectedStatusTab === 'ALL'
              ? 'bg-indigo-600 text-white border-indigo-600 shadow-md scale-[1.02]'
              : 'bg-white hover:bg-slate-50 border-slate-200 text-slate-800 shadow-2xs'
          }`}
        >
          <div className="text-[11px] font-bold opacity-80 uppercase tracking-wider">
            {isUrdu ? 'کل درخواستیں' : 'Total'}
          </div>
          <div className="text-xl font-black mt-1">{summary.total}</div>
        </div>

        {/* Submitted */}
        <div
          onClick={() => setSelectedStatusTab('PENDING')}
          className={`p-3 rounded-2xl border transition-all cursor-pointer ${
            selectedStatusTab === 'PENDING'
              ? 'bg-sky-600 text-white border-sky-600 shadow-md scale-[1.02]'
              : 'bg-white hover:bg-slate-50 border-slate-200 text-slate-800 shadow-2xs'
          }`}
        >
          <div className="text-[11px] font-bold text-sky-600 dark:text-sky-400 uppercase tracking-wider">
            {isUrdu ? 'جمع شدہ' : 'Submitted'}
          </div>
          <div className="text-xl font-black mt-1 text-sky-700">{summary.submitted}</div>
        </div>

        {/* Pending Approval */}
        <div
          onClick={() => setSelectedStatusTab('PENDING')}
          className="p-3 rounded-2xl border bg-white hover:bg-slate-50 border-slate-200 text-slate-800 shadow-2xs cursor-pointer"
        >
          <div className="text-[11px] font-bold text-amber-600 uppercase tracking-wider">
            {isUrdu ? 'زیر التوا' : 'Pending Appr.'}
          </div>
          <div className="text-xl font-black mt-1 text-amber-700">{summary.pendingApproval}</div>
        </div>

        {/* In Process */}
        <div
          onClick={() => setSelectedStatusTab('ACTIVE')}
          className="p-3 rounded-2xl border bg-white hover:bg-slate-50 border-slate-200 text-slate-800 shadow-2xs cursor-pointer"
        >
          <div className="text-[11px] font-bold text-blue-600 uppercase tracking-wider">
            {isUrdu ? 'زیر کارروائی' : 'In Process'}
          </div>
          <div className="text-xl font-black mt-1 text-blue-700">{summary.inProcess}</div>
        </div>

        {/* Approved */}
        <div
          onClick={() => setSelectedStatusTab('COMPLETED')}
          className="p-3 rounded-2xl border bg-white hover:bg-slate-50 border-slate-200 text-slate-800 shadow-2xs cursor-pointer"
        >
          <div className="text-[11px] font-bold text-emerald-600 uppercase tracking-wider">
            {isUrdu ? 'منظور شدہ' : 'Approved'}
          </div>
          <div className="text-xl font-black mt-1 text-emerald-700">{summary.approved}</div>
        </div>

        {/* Completed */}
        <div
          onClick={() => setSelectedStatusTab('COMPLETED')}
          className={`p-3 rounded-2xl border transition-all cursor-pointer ${
            selectedStatusTab === 'COMPLETED'
              ? 'bg-teal-600 text-white border-teal-600 shadow-md scale-[1.02]'
              : 'bg-white hover:bg-slate-50 border-slate-200 text-slate-800 shadow-2xs'
          }`}
        >
          <div className="text-[11px] font-bold text-teal-600 uppercase tracking-wider">
            {isUrdu ? 'مکمل' : 'Completed'}
          </div>
          <div className="text-xl font-black mt-1 text-teal-700">{summary.completed}</div>
        </div>

        {/* Rejected */}
        <div
          onClick={() => setSelectedStatusTab('ALL')}
          className="p-3 rounded-2xl border bg-white hover:bg-slate-50 border-slate-200 text-slate-800 shadow-2xs cursor-pointer"
        >
          <div className="text-[11px] font-bold text-rose-600 uppercase tracking-wider">
            {isUrdu ? 'مسترد' : 'Rejected'}
          </div>
          <div className="text-xl font-black mt-1 text-rose-700">{summary.rejected}</div>
        </div>

        {/* Cancelled */}
        <div
          onClick={() => setSelectedStatusTab('CANCELLED')}
          className={`p-3 rounded-2xl border transition-all cursor-pointer ${
            selectedStatusTab === 'CANCELLED'
              ? 'bg-slate-700 text-white border-slate-700 shadow-md scale-[1.02]'
              : 'bg-white hover:bg-slate-50 border-slate-200 text-slate-800 shadow-2xs'
          }`}
        >
          <div className="text-[11px] font-bold text-slate-500 uppercase tracking-wider">
            {isUrdu ? 'منسوخ شدہ' : 'Cancelled'}
          </div>
          <div className="text-xl font-black mt-1 text-slate-700">{summary.cancelled}</div>
        </div>

        {/* Drafts */}
        <div
          onClick={() => setSelectedStatusTab('ALL')}
          className="p-3 rounded-2xl border bg-white hover:bg-slate-50 border-slate-200 text-slate-800 shadow-2xs cursor-pointer"
        >
          <div className="text-[11px] font-bold text-purple-600 uppercase tracking-wider">
            {isUrdu ? 'ڈرافٹس' : 'Drafts'}
          </div>
          <div className="text-xl font-black mt-1 text-purple-700">{summary.draft}</div>
        </div>
      </div>

      {/* 2. Search & Filter Bar */}
      <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-xs space-y-3">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          {/* Status Quick Pills */}
          <div className="flex items-center gap-1.5 flex-wrap">
            <span className="text-[11px] font-bold text-slate-400 uppercase tracking-wider mr-1">
              {isUrdu ? 'فلٹر:' : 'Filter:'}
            </span>
            {(['ALL', 'ACTIVE', 'PENDING', 'COMPLETED', 'CANCELLED'] as const).map((tab) => {
              const isActive = selectedStatusTab === tab;
              const labels = {
                ALL: isUrdu ? 'تمام' : 'All Requests',
                ACTIVE: isUrdu ? 'ایکٹو' : 'Active Pipeline',
                PENDING: isUrdu ? 'زیر التوا' : 'Pending',
                COMPLETED: isUrdu ? 'مکمل' : 'Completed',
                CANCELLED: isUrdu ? 'منسوخ شدہ' : 'Cancelled',
              };

              return (
                <button
                  key={tab}
                  type="button"
                  onClick={() => setSelectedStatusTab(tab)}
                  className={`px-3 py-1.5 rounded-xl text-xs font-semibold transition-all cursor-pointer ${
                    isActive
                      ? 'bg-indigo-600 text-white shadow-2xs'
                      : 'bg-slate-100 text-slate-600 hover:bg-slate-200/80 hover:text-slate-900'
                  }`}
                >
                  {labels[tab]}
                </button>
              );
            })}
          </div>

          {/* Module Selector & Sort Dropdown */}
          <div className="flex items-center gap-2 flex-wrap">
            {/* Module Filter */}
            <div className="flex items-center gap-1.5">
              <span className="text-[11px] font-semibold text-slate-500">
                {isUrdu ? 'ماڈیول:' : 'Module:'}
              </span>
              <select
                value={selectedModule}
                onChange={(e) => setSelectedModule(e.target.value as any)}
                className="text-xs px-3 py-1.5 border border-slate-300 rounded-xl focus:ring-2 focus:ring-indigo-500 bg-white cursor-pointer font-medium text-slate-700"
              >
                <option value="ALL">{isUrdu ? 'تمام ماڈیولز (12)' : 'All 12 Modules'}</option>
                <option value="LEAVE">Leave Applications</option>
                <option value="LOAN">Loans & Advances</option>
                <option value="ATTENDANCE_REGULARIZATION">Attendance Regularization</option>
                <option value="OVERTIME">Overtime Requests</option>
                <option value="CLAIM">Claims & Expenses</option>
                <option value="PROFILE_CHANGE">Profile Updates</option>
                <option value="HR_SERVICE">HR Service Letters</option>
                <option value="TRAINING">Training Requests</option>
                <option value="GRIEVANCE">Grievances / ER Cases</option>
                <option value="SUGGESTION">Suggestion Box</option>
                <option value="PF_WITHDRAWAL">Provident Fund Withdrawals</option>
                <option value="RESIGNATION">Resignation / Separation</option>
              </select>
            </div>

            {/* Sort Dropdown */}
            <div className="flex items-center gap-1.5">
              <span className="text-[11px] font-semibold text-slate-500">
                {isUrdu ? 'ترتیب:' : 'Sort:'}
              </span>
              <select
                value={sortBy}
                onChange={(e) => setSortBy(e.target.value as any)}
                className="text-xs px-3 py-1.5 border border-slate-300 rounded-xl focus:ring-2 focus:ring-indigo-500 bg-white cursor-pointer font-medium text-slate-700"
              >
                <option value="newest">{isUrdu ? 'تازہ ترین' : 'Newest First'}</option>
                <option value="oldest">{isUrdu ? 'قدیم ترین' : 'Oldest First'}</option>
                <option value="lastUpdated">{isUrdu ? 'آخری اپ ڈیٹ' : 'Last Updated'}</option>
              </select>
            </div>
          </div>
        </div>

        {/* Search Input & Date Range Pickers */}
        <form onSubmit={handleSearchSubmit} className="flex flex-col sm:flex-row items-center gap-2 pt-2 border-t border-slate-100">
          <div className="relative flex-1 w-full">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder={isUrdu ? 'حوالہ نمبر، عنوان یا سبب کے ذریعے تلاش کریں...' : 'Search by reference number, subject, details, or approver...'}
              className="w-full text-xs pl-8 pr-3 py-2 border border-slate-300 rounded-xl focus:ring-2 focus:ring-indigo-500 bg-white"
            />
          </div>

          <div className="flex items-center gap-2 w-full sm:w-auto">
            <div className="flex items-center gap-1 text-xs text-slate-500">
              <span>{isUrdu ? 'از:' : 'From:'}</span>
              <input
                type="date"
                value={dateFrom}
                onChange={(e) => setDateFrom(e.target.value)}
                className="text-xs px-2.5 py-1.5 border border-slate-300 rounded-xl focus:ring-2 focus:ring-indigo-500 bg-white"
              />
            </div>

            <div className="flex items-center gap-1 text-xs text-slate-500">
              <span>{isUrdu ? 'تا:' : 'To:'}</span>
              <input
                type="date"
                value={dateTo}
                onChange={(e) => setDateTo(e.target.value)}
                className="text-xs px-2.5 py-1.5 border border-slate-300 rounded-xl focus:ring-2 focus:ring-indigo-500 bg-white"
              />
            </div>

            <button
              type="submit"
              className="px-4 py-2 bg-slate-900 hover:bg-slate-800 text-white rounded-xl text-xs font-semibold cursor-pointer shrink-0 transition-colors"
            >
              {isUrdu ? 'تلاش' : 'Search'}
            </button>
          </div>
        </form>
      </div>

      {/* 3. Consolidated Request Table */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-100/80 text-slate-700 font-semibold border-b border-slate-200">
              <tr>
                <th className="py-3 px-4">{isUrdu ? 'حوالہ نمبر' : 'Reference #'}</th>
                <th className="py-3 px-4">{isUrdu ? 'سروس کیٹیگری' : 'Service Category'}</th>
                <th className="py-3 px-4">{isUrdu ? 'تفصیلات / دائرہ کار' : 'Details / Scope'}</th>
                <th className="py-3 px-4">{isUrdu ? 'جمع کرانے کی تاریخ' : 'Submission Date'}</th>
                <th className="py-3 px-4">{isUrdu ? 'موجودہ اسٹیٹس' : 'Current Status'}</th>
                <th className="py-3 px-4">{isUrdu ? 'منظور کنندہ / تفویض شدہ' : 'Pending Approver'}</th>
                <th className="py-3 px-4">{isUrdu ? 'آخری اپ ڈیٹ' : 'Last Updated'}</th>
                <th className="py-3 px-4 text-right">{isUrdu ? 'کارروائی' : 'Actions'}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loading ? (
                <tr>
                  <td colSpan={8} className="py-12 text-center text-slate-500">
                    <RefreshCw className="w-6 h-6 animate-spin mx-auto mb-2 text-indigo-600" />
                    <span className="font-medium">
                      {isUrdu ? 'تمام ماڈیولز سے درخواستیں جمع کی جا رہی ہیں...' : 'Aggregating requests across all 12 modules...'}
                    </span>
                  </td>
                </tr>
              ) : requests.length === 0 ? (
                <tr>
                  <td colSpan={8} className="py-12 text-center text-slate-400">
                    <Layers className="w-8 h-8 mx-auto mb-2 text-slate-300" />
                    <p className="font-semibold text-slate-600">
                      {isUrdu ? 'کوئی درخواست نہیں ملی' : 'No requests found matching your filters.'}
                    </p>
                    <p className="text-[11px] text-slate-400 mt-1">
                      {isUrdu ? 'فلٹر تبدیل کریں یا نئی درخواست جمع کروائیں' : 'Try adjusting the search criteria or category filter.'}
                    </p>
                  </td>
                </tr>
              ) : (
                requests.map((r) => {
                  return (
                    <tr key={`${r.module}-${r.id}`} className="hover:bg-slate-50/80 transition-colors">
                      {/* Ref # */}
                      <td className="py-3 px-4 font-bold text-slate-900 whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() => openDetailModal(r)}
                          className="hover:text-indigo-600 hover:underline cursor-pointer flex items-center gap-1.5"
                          title="Click to view full timeline"
                        >
                          <span>{r.reference}</span>
                        </button>
                      </td>

                      {/* Service Category */}
                      <td className="py-3 px-4 whitespace-nowrap">
                        <div className="flex items-center gap-2">
                          <div className="w-7 h-7 rounded-lg bg-slate-100 flex items-center justify-center shrink-0">
                            {getModuleIcon(r.module)}
                          </div>
                          <div>
                            <div className="font-semibold text-slate-800">{r.moduleLabel}</div>
                            <div className="text-[10px] text-slate-400">{r.requestType}</div>
                          </div>
                        </div>
                      </td>

                      {/* Details / Scope */}
                      <td className="py-3 px-4 max-w-xs text-slate-700 truncate" title={r.description}>
                        <div className="font-medium text-slate-800 truncate">{r.description}</div>
                        {r.remarks && (
                          <div className="text-[10px] text-slate-400 truncate" title={r.remarks}>
                            {r.remarks}
                          </div>
                        )}
                      </td>

                      {/* Submission Date */}
                      <td className="py-3 px-4 text-slate-500 whitespace-nowrap">
                        {formatDate(r.submissionDate)}
                      </td>

                      {/* Current Status */}
                      <td className="py-3 px-4 whitespace-nowrap">
                        <span
                          className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-bold border ${getStatusBadge(
                            r.displayStatus
                          )}`}
                        >
                          {formatDisplayStatus(r.displayStatus)}
                        </span>
                      </td>

                      {/* Pending Approver */}
                      <td className="py-3 px-4 text-slate-600 max-w-[140px] truncate" title={r.pendingApprover || '-'}>
                        <div className="flex items-center gap-1.5">
                          <User className="w-3 h-3 text-slate-400 shrink-0" />
                          <span className="truncate">{r.pendingApprover || '-'}</span>
                        </div>
                      </td>

                      {/* Last Updated */}
                      <td className="py-3 px-4 text-slate-400 whitespace-nowrap">
                        {formatDate(r.lastUpdatedDate)}
                      </td>

                      {/* Action buttons */}
                      <td className="py-3 px-4 text-right whitespace-nowrap">
                        <div className="flex items-center justify-end gap-1.5">
                          {/* View Details / Timeline */}
                          <button
                            type="button"
                            onClick={() => openDetailModal(r)}
                            className="p-1.5 rounded-lg hover:bg-indigo-50 text-indigo-600 border border-slate-200 transition-colors cursor-pointer"
                            title={isUrdu ? 'تفصیلات اور ٹائم لائن دیکھیں' : 'View Timeline & Details'}
                          >
                            <Info className="w-3.5 h-3.5" />
                          </button>

                          {/* Open in Original Module */}
                          {r.targetSubView && (
                            <button
                              type="button"
                              onClick={() => setActiveSubView(r.targetSubView as EssSubView)}
                              className="p-1.5 rounded-lg hover:bg-slate-100 text-slate-600 border border-slate-200 transition-colors cursor-pointer"
                              title={`Open directly in ${r.moduleLabel}`}
                            >
                              <ExternalLink className="w-3.5 h-3.5" />
                            </button>
                          )}

                          {/* Cancel Request (where permitted) */}
                          {r.canCancel && (
                            <button
                              type="button"
                              onClick={() => handleCancelRequest(r.module, r.id)}
                              disabled={cancellingRequestId === r.id}
                              className="p-1.5 rounded-lg hover:bg-rose-50 text-rose-600 border border-slate-200 transition-colors cursor-pointer disabled:opacity-50"
                              title={isUrdu ? 'درخواست منسوخ کریں' : 'Cancel Request'}
                            >
                              {cancellingRequestId === r.id ? (
                                <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                              ) : (
                                <XCircle className="w-3.5 h-3.5" />
                              )}
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* 4. Request Details & Chronological Timeline Modal */}
      {activeModalRequest && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto animate-in fade-in">
          <div className="bg-white rounded-3xl border border-slate-200 shadow-2xl w-full max-w-2xl overflow-hidden animate-in zoom-in-95">
            {/* Modal Header */}
            <div className="p-5 bg-gradient-to-r from-slate-900 to-indigo-950 text-white flex items-center justify-between">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-white/10 flex items-center justify-center">
                  {getModuleIcon(activeModalRequest.module)}
                </div>
                <div>
                  <div className="flex items-center gap-2">
                    <span className="text-base font-bold">{activeModalRequest.reference}</span>
                    <span
                      className={`text-[10px] font-bold px-2 py-0.5 rounded-full border ${getStatusBadge(
                        activeModalRequest.displayStatus
                      )}`}
                    >
                      {formatDisplayStatus(activeModalRequest.displayStatus)}
                    </span>
                  </div>
                  <div className="text-xs text-slate-300">
                    {activeModalRequest.moduleLabel} • {activeModalRequest.requestType}
                  </div>
                </div>
              </div>

              <button
                type="button"
                onClick={() => setActiveModalRequest(null)}
                className="w-8 h-8 rounded-full bg-white/10 hover:bg-white/20 flex items-center justify-center text-white cursor-pointer transition-colors"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Modal Body */}
            <div className="p-6 space-y-6 max-h-[75vh] overflow-y-auto">
              {loadingModalDetail ? (
                <div className="py-16 text-center text-slate-500">
                  <RefreshCw className="w-6 h-6 animate-spin mx-auto mb-2 text-indigo-600" />
                  <p className="text-xs font-medium">Reconstructing audit history and timeline...</p>
                </div>
              ) : (
                <>
                  {/* Request Overview Grid */}
                  <div className="bg-slate-50 rounded-2xl p-4 border border-slate-200 grid grid-cols-2 sm:grid-cols-3 gap-3 text-xs">
                    <div>
                      <div className="text-[10px] font-bold text-slate-400 uppercase">
                        {isUrdu ? 'جمع کرانے کی تاریخ' : 'Submission Date'}
                      </div>
                      <div className="font-semibold text-slate-800 mt-0.5">
                        {new Date(activeModalRequest.submissionDate).toLocaleString()}
                      </div>
                    </div>

                    <div>
                      <div className="text-[10px] font-bold text-slate-400 uppercase">
                        {isUrdu ? 'آخری اپ ڈیٹ' : 'Last Updated'}
                      </div>
                      <div className="font-semibold text-slate-800 mt-0.5">
                        {new Date(activeModalRequest.lastUpdatedDate).toLocaleString()}
                      </div>
                    </div>

                    <div>
                      <div className="text-[10px] font-bold text-slate-400 uppercase">
                        {isUrdu ? 'موجودہ تفویض' : 'Pending Approver'}
                      </div>
                      <div className="font-semibold text-slate-800 mt-0.5">
                        {activeModalRequest.pendingApprover || 'Not Assigned'}
                      </div>
                    </div>

                    {activeModalRequest.amount !== null && activeModalRequest.amount !== undefined && (
                      <div>
                        <div className="text-[10px] font-bold text-slate-400 uppercase">
                          {isUrdu ? 'رقم' : 'Requested Amount'}
                        </div>
                        <div className="font-bold text-emerald-600 mt-0.5">
                          Rs. {Number(activeModalRequest.amount).toLocaleString()}
                        </div>
                      </div>
                    )}

                    <div className="col-span-2">
                      <div className="text-[10px] font-bold text-slate-400 uppercase">
                        {isUrdu ? 'تفصیل' : 'Scope & Details'}
                      </div>
                      <div className="font-medium text-slate-800 mt-0.5">
                        {activeModalRequest.description}
                      </div>
                    </div>
                  </div>

                  {/* Remarks / Purpose */}
                  {activeModalRequest.remarks && (
                    <div className="bg-amber-50/60 rounded-2xl p-4 border border-amber-200/60 text-xs">
                      <div className="text-[10px] font-bold text-amber-800 uppercase tracking-wider">
                        {isUrdu ? 'سبب / مقصد' : 'Purpose / Justification'}
                      </div>
                      <div className="text-slate-800 font-medium mt-1">
                        {activeModalRequest.remarks}
                      </div>
                    </div>
                  )}

                  {/* Supporting Document Download */}
                  {activeModalRequest.supportingDocUrl && (
                    <div className="flex items-center justify-between p-3.5 bg-indigo-50/50 rounded-2xl border border-indigo-200 text-xs">
                      <div className="flex items-center gap-2">
                        <Paperclip className="w-4 h-4 text-indigo-600" />
                        <span className="font-semibold text-indigo-950">
                          {isUrdu ? 'منسلک دستاویز موجود ہے' : 'Supporting Attachment Document'}
                        </span>
                      </div>
                      <a
                        href={activeModalRequest.supportingDocUrl}
                        target="_blank"
                        rel="noreferrer"
                        className="px-3 py-1.5 bg-indigo-600 hover:bg-indigo-700 text-white rounded-lg font-semibold flex items-center gap-1.5 transition-colors"
                      >
                        <Download className="w-3.5 h-3.5" />
                        <span>{isUrdu ? 'ڈاؤن لوڈ' : 'View / Download'}</span>
                      </a>
                    </div>
                  )}

                  {/* Chronological Approval Timeline Stepper */}
                  <div>
                    <h4 className="text-xs font-bold text-slate-900 uppercase tracking-wider mb-4 flex items-center gap-1.5">
                      <Clock className="w-3.5 h-3.5 text-indigo-600" />
                      <span>{isUrdu ? 'منظوری کی تاریخی ٹائم لائن' : 'Approval & Processing Timeline'}</span>
                    </h4>

                    {modalDetail?.timeline && modalDetail.timeline.length > 0 ? (
                      <div className="relative pl-6 space-y-6 before:absolute before:left-2.5 before:top-2 before:bottom-2 before:w-0.5 before:bg-slate-200">
                        {modalDetail.timeline.map((step, idx) => {
                          const isLast = idx === modalDetail.timeline.length - 1;
                          return (
                            <div key={idx} className="relative">
                              {/* Step Dot */}
                              <div
                                className={`absolute -left-6 top-1 w-5 h-5 rounded-full border-2 flex items-center justify-center bg-white ${
                                  isLast
                                    ? 'border-indigo-600 text-indigo-600 ring-4 ring-indigo-50'
                                    : 'border-slate-300 text-slate-400'
                                }`}
                              >
                                <div
                                  className={`w-2 h-2 rounded-full ${
                                    isLast ? 'bg-indigo-600' : 'bg-slate-300'
                                  }`}
                                />
                              </div>

                              <div className="bg-white p-3.5 rounded-2xl border border-slate-200 shadow-2xs space-y-1">
                                <div className="flex items-center justify-between gap-2">
                                  <div className="font-bold text-xs text-slate-900">
                                    {step.title}
                                  </div>
                                  <div className="text-[10px] text-slate-400 font-medium">
                                    {new Date(step.date).toLocaleString()}
                                  </div>
                                </div>

                                {step.actorName && (
                                  <div className="text-[11px] text-slate-600 flex items-center gap-1">
                                    <User className="w-3 h-3 text-slate-400" />
                                    <span>
                                      <strong>{step.actorName}</strong>
                                      {step.actorRole ? ` (${step.actorRole})` : ''}
                                    </span>
                                  </div>
                                )}

                                {step.comments && (
                                  <div className="text-xs text-slate-600 bg-slate-50 p-2 rounded-xl mt-1.5 italic">
                                    "{step.comments}"
                                  </div>
                                )}
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    ) : (
                      <div className="p-4 bg-slate-50 rounded-2xl text-center text-xs text-slate-400">
                        No additional approval events recorded yet.
                      </div>
                    )}
                  </div>
                </>
              )}
            </div>

            {/* Modal Footer */}
            <div className="p-4 bg-slate-50 border-t border-slate-200 flex items-center justify-between gap-3">
              <div>
                {activeModalRequest.targetSubView && (
                  <button
                    type="button"
                    onClick={() => {
                      const target = activeModalRequest.targetSubView as EssSubView;
                      setActiveModalRequest(null);
                      setActiveSubView(target);
                    }}
                    className="px-4 py-2 bg-white hover:bg-slate-100 border border-slate-300 rounded-xl text-xs font-bold text-slate-700 flex items-center gap-1.5 transition-colors cursor-pointer"
                  >
                    <ExternalLink className="w-3.5 h-3.5 text-indigo-600" />
                    <span>Open in {activeModalRequest.moduleLabel}</span>
                  </button>
                )}
              </div>

              <div className="flex items-center gap-2">
                {activeModalRequest.canCancel && (
                  <button
                    type="button"
                    onClick={() => handleCancelRequest(activeModalRequest.module, activeModalRequest.id)}
                    disabled={cancellingRequestId === activeModalRequest.id}
                    className="px-4 py-2 bg-rose-50 hover:bg-rose-100 border border-rose-200 rounded-xl text-xs font-bold text-rose-700 flex items-center gap-1.5 transition-colors cursor-pointer"
                  >
                    <XCircle className="w-3.5 h-3.5" />
                    <span>Cancel Request</span>
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => setActiveModalRequest(null)}
                  className="px-4 py-2 bg-slate-900 hover:bg-slate-800 text-white rounded-xl text-xs font-bold transition-colors cursor-pointer"
                >
                  Close
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
