import React, { useState, useEffect } from 'react';
import {
  Lightbulb,
  Plus,
  RefreshCw,
  Search,
  CheckCircle2,
  Clock,
  AlertTriangle,
  Lock,
  Shield,
  MessageSquare,
  Award,
  ChevronDown,
  Building,
  Send,
  FileText,
  Sparkles,
  Calendar,
  Layers,
  Download,
  Filter,
  Eye,
  Edit,
  UserCheck,
  TrendingUp,
  X,
  Check,
  AlertCircle,
  FileSpreadsheet,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext.tsx';
import { useCompany } from '../../context/CompanyContext.tsx';
import type {
  SuggestionCategory,
  SuggestionFeasibility,
  SuggestionImplementationStatus,
  SuggestionItem,
  SuggestionPriority,
  SuggestionRewardType,
  SuggestionStats,
  SuggestionStatus,
  EvaluateSuggestionInput,
  UpdateImplementationInput,
  CommunicateSuggestionInput,
  RewardSuggestionInput,
} from '../../types/suggestion.ts';
import { exportTableToPDF } from '../../utils/pdfExport.ts';
import { EmployeeSearchSelect } from '../common/EmployeeSearchSelect.tsx';
import { formatDate } from '../../utils/dateUtils.ts';
import { formatActionLabel } from '../../utils/uiLabels.ts';

export const SuggestionManagementTab: React.FC = () => {
  const { authFetch } = useAuth();
  const { selectedCompanyId } = useCompany();

  // State
  const [suggestions, setSuggestions] = useState<SuggestionItem[]>([]);
  const [stats, setStats] = useState<SuggestionStats>({
    totalSuggestions: 0,
    newCount: 0,
    underReviewCount: 0,
    evaluationCount: 0,
    approvedCount: 0,
    inProgressCount: 0,
    implementedCount: 0,
    rejectedCount: 0,
    onHoldCount: 0,
    closedCount: 0,
    anonymousCount: 0,
    identifiedCount: 0,
    implementationRate: 0,
    totalEstimatedSavings: 0,
  });

  const [loading, setLoading] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<string>('ALL');
  const [categoryFilter, setCategoryFilter] = useState<string>('ALL');
  const [priorityFilter, setPriorityFilter] = useState<string>('ALL');
  const [modeFilter, setModeFilter] = useState<string>('ALL'); // ALL, ANONYMOUS, IDENTIFIED
  const [departmentFilter, setDepartmentFilter] = useState<string>('ALL');

  // Master Data
  const [departmentsList, setDepartmentsList] = useState<any[]>([]);
  const [employeesList, setEmployeesList] = useState<any[]>([]);

  // Modals
  const [selectedDetailsItem, setSelectedDetailsItem] = useState<SuggestionItem | null>(null);
  const [reviewModalItem, setReviewModalItem] = useState<SuggestionItem | null>(null);
  const [evaluationModalItem, setEvaluationModalItem] = useState<SuggestionItem | null>(null);
  const [implementationModalItem, setImplementationModalItem] = useState<SuggestionItem | null>(null);
  const [communicationModalItem, setCommunicationModalItem] = useState<SuggestionItem | null>(null);
  const [rewardModalItem, setRewardModalItem] = useState<SuggestionItem | null>(null);

  // Form states for Review / Assign Modal
  const [reviewStatus, setReviewStatus] = useState<SuggestionStatus>('UNDER_REVIEW');
  const [reviewPriority, setReviewPriority] = useState<SuggestionPriority>('MEDIUM');
  const [reviewDepartmentId, setReviewDepartmentId] = useState('');
  const [reviewUserId, setReviewUserId] = useState('');
  const [reviewNotes, setReviewNotes] = useState('');
  const [isSubmittingReview, setIsSubmittingReview] = useState(false);

  // Form states for Evaluation Modal
  const [evalFeasibility, setEvalFeasibility] = useState<SuggestionFeasibility>('FEASIBLE');
  const [evalCost, setEvalCost] = useState<string>('');
  const [evalSavings, setEvalSavings] = useState<string>('');
  const [evalProductivity, setEvalProductivity] = useState('');
  const [evalQuality, setEvalQuality] = useState('');
  const [evalSafety, setEvalSafety] = useState('');
  const [evalComplexity, setEvalComplexity] = useState<'LOW' | 'MEDIUM' | 'HIGH'>('MEDIUM');
  const [evalComments, setEvalComments] = useState('');
  const [evalRecommendation, setEvalRecommendation] = useState<'APPROVE' | 'REJECT' | 'HOLD' | 'MODIFY'>('APPROVE');
  const [isSubmittingEval, setIsSubmittingEval] = useState(false);

  // Form states for Implementation Modal
  const [impStatus, setImpStatus] = useState<SuggestionImplementationStatus>('IN_PROGRESS');
  const [impTargetDate, setImpTargetDate] = useState('');
  const [impActualDate, setImpActualDate] = useState('');
  const [impDeptId, setImpDeptId] = useState('');
  const [impNotes, setImpNotes] = useState('');
  const [isSubmittingImp, setIsSubmittingImp] = useState(false);

  // Form states for Communication Modal
  const [commMessage, setCommMessage] = useState('');
  const [commIsInternal, setCommIsInternal] = useState(false);
  const [isSubmittingComm, setIsSubmittingComm] = useState(false);

  // Form states for Reward Modal
  const [rewardType, setRewardType] = useState<SuggestionRewardType>('RECOGNITION_AWARD');
  const [rewardAmount, setRewardAmount] = useState<string>('');
  const [rewardDate, setRewardDate] = useState(new Date().toISOString().slice(0, 10));
  const [rewardRemarks, setRewardRemarks] = useState('');
  const [isSubmittingReward, setIsSubmittingReward] = useState(false);

  // Status Notification Message
  const [toastMsg, setToastMsg] = useState<{ text: string; type: 'success' | 'error' } | null>(null);

  const showToast = (text: string, type: 'success' | 'error' = 'success') => {
    setToastMsg({ text, type });
    setTimeout(() => setToastMsg(null), 4000);
  };

  // Load Master Data
  useEffect(() => {
    const fetchMasters = async () => {
      try {
        const [deptRes, empRes] = await Promise.all([
          authFetch('/api/departments'),
          authFetch('/api/employees?limit=200'),
        ]);
        if (deptRes.ok) {
          const dData = await deptRes.json();
          setDepartmentsList(Array.isArray(dData) ? dData : dData.departments || []);
        }
        if (empRes.ok) {
          const eData = await empRes.json();
          setEmployeesList(Array.isArray(eData) ? eData : eData.employees || []);
        }
      } catch (err) {
        console.warn('Failed to load master data:', err);
      }
    };
    fetchMasters();
  }, []);

  // Fetch Suggestions List & Stats
  const fetchSuggestionsData = async () => {
    try {
      setLoading(true);
      const params = new URLSearchParams();
      if (selectedCompanyId) params.set('companyId', selectedCompanyId);
      if (statusFilter !== 'ALL') params.set('status', statusFilter);
      if (categoryFilter !== 'ALL') params.set('category', categoryFilter);
      if (priorityFilter !== 'ALL') params.set('priority', priorityFilter);
      if (modeFilter === 'ANONYMOUS') params.set('isAnonymous', 'true');
      if (modeFilter === 'IDENTIFIED') params.set('isAnonymous', 'false');
      if (departmentFilter !== 'ALL') params.set('departmentId', departmentFilter);
      if (searchQuery.trim()) params.set('search', searchQuery.trim());

      const [listRes, statsRes] = await Promise.all([
        authFetch(`/api/suggestions?${params.toString()}`),
        authFetch(`/api/suggestions/stats${selectedCompanyId ? `?companyId=${selectedCompanyId}` : ''}`),
      ]);

      if (listRes.ok) {
        const data = await listRes.json();
        setSuggestions(data.suggestions || []);
      }
      if (statsRes.ok) {
        const sData = await statsRes.json();
        setStats(sData.stats);
      }
    } catch (err) {
      console.warn('Failed to fetch suggestions data:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchSuggestionsData();
  }, [selectedCompanyId, statusFilter, categoryFilter, priorityFilter, modeFilter, departmentFilter]);

  // Handle Search Submission
  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    fetchSuggestionsData();
  };

  // Open Review / Assign Modal
  const openReviewModal = (item: SuggestionItem) => {
    setReviewModalItem(item);
    setReviewStatus(item.status);
    setReviewPriority(item.priority || 'MEDIUM');
    setReviewDepartmentId(item.assignedToDepartmentId || item.targetDepartmentId || '');
    setReviewUserId(item.assignedToUserId || '');
    setReviewNotes('');
  };

  // Submit Review / Assign
  const handleSaveReview = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!reviewModalItem) return;

    try {
      setIsSubmittingReview(true);

      // 1. Assign reviewer / department
      await authFetch(`/api/suggestions/${reviewModalItem.id}/assign`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          assignedToDepartmentId: reviewDepartmentId || null,
          assignedToUserId: reviewUserId || null,
          priority: reviewPriority,
          status: reviewStatus,
          notes: reviewNotes.trim() || undefined,
        }),
      });

      showToast('Suggestion assignments and review status updated successfully.');
      setReviewModalItem(null);
      fetchSuggestionsData();
    } catch (err: any) {
      showToast(err.message || 'Failed to update review status', 'error');
    } finally {
      setIsSubmittingReview(false);
    }
  };

  // Open Evaluation Modal
  const openEvaluationModal = (item: SuggestionItem) => {
    setEvaluationModalItem(item);
    if (item.evaluation) {
      setEvalFeasibility(item.evaluation.feasibility);
      setEvalCost(item.evaluation.estimatedImplementationCost ? String(item.evaluation.estimatedImplementationCost) : '');
      setEvalSavings(item.evaluation.expectedCostSavings ? String(item.evaluation.expectedCostSavings) : '');
      setEvalProductivity(item.evaluation.expectedProductivityImprovement || '');
      setEvalQuality(item.evaluation.expectedQualityImprovement || '');
      setEvalSafety(item.evaluation.safetyWelfareImpact || '');
      setEvalComplexity(item.evaluation.implementationComplexity || 'MEDIUM');
      setEvalComments(item.evaluation.evaluationComments || '');
      setEvalRecommendation(item.evaluation.finalRecommendation || 'APPROVE');
    } else {
      setEvalFeasibility('FEASIBLE');
      setEvalCost('');
      setEvalSavings('');
      setEvalProductivity('');
      setEvalQuality('');
      setEvalSafety('');
      setEvalComplexity('MEDIUM');
      setEvalComments('');
      setEvalRecommendation('APPROVE');
    }
  };

  // Submit Evaluation
  const handleSaveEvaluation = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!evaluationModalItem) return;

    if (!evalComments.trim()) {
      showToast('Please provide detailed evaluation comments.', 'error');
      return;
    }

    try {
      setIsSubmittingEval(true);
      const payload: EvaluateSuggestionInput = {
        feasibility: evalFeasibility,
        estimatedImplementationCost: evalCost ? Number(evalCost) : null,
        expectedCostSavings: evalSavings ? Number(evalSavings) : null,
        expectedProductivityImprovement: evalProductivity.trim() || null,
        expectedQualityImprovement: evalQuality.trim() || null,
        safetyWelfareImpact: evalSafety.trim() || null,
        implementationComplexity: evalComplexity,
        evaluationComments: evalComments.trim(),
        finalRecommendation: evalRecommendation,
      };

      const res = await authFetch(`/api/suggestions/${evaluationModalItem.id}/evaluate`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });

      if (!res.ok) {
        const err = await res.json();
        throw new Error(err.error || 'Failed to save evaluation.');
      }

      showToast('Feasibility and benefit evaluation recorded successfully.');
      setEvaluationModalItem(null);
      fetchSuggestionsData();
    } catch (err: any) {
      showToast(err.message || 'Failed to submit evaluation', 'error');
    } finally {
      setIsSubmittingEval(false);
    }
  };

  // Open Implementation Modal
  const openImplementationModal = (item: SuggestionItem) => {
    setImplementationModalItem(item);
    setImpStatus(item.implementationStatus || 'IN_PROGRESS');
    setImpTargetDate(item.targetImplementationDate ? item.targetImplementationDate.slice(0, 10) : '');
    setImpActualDate(item.actualImplementationDate ? item.actualImplementationDate.slice(0, 10) : '');
    setImpDeptId(item.assignedToDepartmentId || item.targetDepartmentId || '');
    setImpNotes(item.implementationNotes || '');
  };

  // Submit Implementation
  const handleSaveImplementation = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!implementationModalItem) return;

    try {
      setIsSubmittingImp(true);
      const payload: UpdateImplementationInput = {
        implementationStatus: impStatus,
        targetImplementationDate: impTargetDate || null,
        actualImplementationDate: impActualDate || null,
        responsibleDepartmentId: impDeptId || null,
        implementationNotes: impNotes.trim() || null,
      };

      const res = await authFetch(`/api/suggestions/${implementationModalItem.id}/implementation`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });

      if (!res.ok) {
        const err = await res.json();
        throw new Error(err.error || 'Failed to update implementation.');
      }

      showToast('Implementation milestones and progress updated.');
      setImplementationModalItem(null);
      fetchSuggestionsData();
    } catch (err: any) {
      showToast(err.message || 'Failed to update implementation', 'error');
    } finally {
      setIsSubmittingImp(false);
    }
  };

  // Open Communication Modal
  const openCommunicationModal = async (item: SuggestionItem) => {
    try {
      const res = await authFetch(`/api/suggestions/${item.id}`);
      if (res.ok) {
        const data = await res.json();
        setCommunicationModalItem(data.suggestion);
      } else {
        setCommunicationModalItem(item);
      }
    } catch {
      setCommunicationModalItem(item);
    }
    setCommMessage('');
    setCommIsInternal(false);
  };

  // Send Communication
  const handleSendCommunication = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!communicationModalItem || !commMessage.trim()) return;

    try {
      setIsSubmittingComm(true);
      const payload: CommunicateSuggestionInput = {
        messageText: commMessage.trim(),
        isInternalNote: commIsInternal,
      };

      const res = await authFetch(`/api/suggestions/${communicationModalItem.id}/communicate`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });

      if (!res.ok) {
        const err = await res.json();
        throw new Error(err.error || 'Failed to post message.');
      }

      const data = await res.json();
      setCommunicationModalItem(data.suggestion);
      setCommMessage('');
      showToast(commIsInternal ? 'Confidential internal note saved.' : 'Response sent to submitter.');
      fetchSuggestionsData();
    } catch (err: any) {
      showToast(err.message || 'Failed to post message', 'error');
    } finally {
      setIsSubmittingComm(false);
    }
  };

  // Open Reward Modal
  const openRewardModal = (item: SuggestionItem) => {
    setRewardModalItem(item);
    if (item.reward) {
      setRewardType(item.reward.rewardType);
      setRewardAmount(item.reward.rewardAmount ? String(item.reward.rewardAmount) : '');
      setRewardDate(item.reward.recognitionDate ? item.reward.recognitionDate.slice(0, 10) : new Date().toISOString().slice(0, 10));
      setRewardRemarks(item.reward.remarks || '');
    } else {
      setRewardType('RECOGNITION_AWARD');
      setRewardAmount('');
      setRewardDate(new Date().toISOString().slice(0, 10));
      setRewardRemarks('');
    }
  };

  // Submit Reward
  const handleSaveReward = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!rewardModalItem) return;

    try {
      setIsSubmittingReward(true);
      const payload: RewardSuggestionInput = {
        rewardType,
        rewardAmount: rewardAmount ? Number(rewardAmount) : null,
        recognitionDate: rewardDate || null,
        remarks: rewardRemarks.trim() || null,
      };

      const res = await authFetch(`/api/suggestions/${rewardModalItem.id}/reward`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });

      if (!res.ok) {
        const err = await res.json();
        throw new Error(err.error || 'Failed to record recognition.');
      }

      showToast('Employee recognition & reward recorded successfully.');
      setRewardModalItem(null);
      fetchSuggestionsData();
    } catch (err: any) {
      showToast(err.message || 'Failed to record reward', 'error');
    } finally {
      setIsSubmittingReward(false);
    }
  };

  // Export to Excel
  const handleExportExcel = async () => {
    try {
      const params = new URLSearchParams();
      if (selectedCompanyId) params.set('companyId', selectedCompanyId);
      if (statusFilter !== 'ALL') params.set('status', statusFilter);
      if (categoryFilter !== 'ALL') params.set('category', categoryFilter);

      const res = await authFetch(`/api/suggestions/export?${params.toString()}`);
      if (!res.ok) throw new Error('Failed to export suggestions to Excel');
      const blob = await res.blob();
      const url = window.URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `HRMS_Suggestions_Register_${new Date().toISOString().slice(0, 10)}.xlsx`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      window.URL.revokeObjectURL(url);
      showToast('Excel report generated and downloaded.');
    } catch (err: any) {
      showToast(err.message || 'Excel export failed', 'error');
    }
  };

  // Export to PDF
  const handleExportPDF = () => {
    try {
      exportTableToPDF({
        title: 'Suggestion Box & Kaizen Improvement Register',
        subtitle: 'Comprehensive Suggestion Log, Feasibility Evaluations, and Implementation Milestones',
        companyName: 'Packaging Industry HRMS',
        orientation: 'landscape',
        columns: [
          { header: 'Ref #', dataKey: 'refNumber', width: 25 },
          { header: 'Title', dataKey: 'title', width: 50 },
          { header: 'Category', dataKey: 'category', width: 35 },
          { header: 'Submitter', dataKey: 'submitter', width: 35 },
          { header: 'Department', dataKey: 'department', width: 30 },
          { header: 'Priority', dataKey: 'priority', width: 20 },
          { header: 'Status', dataKey: 'status', width: 25 },
          { header: 'Savings (Est.)', dataKey: 'savings', width: 25, align: 'right' },
          { header: 'Submitted', dataKey: 'submittedAt', width: 25 },
        ],
        data: suggestions.map((s) => ({
          refNumber: s.refNumber,
          title: s.title,
          category: s.category.replace(/_/g, ' '),
          submitter: s.isAnonymous ? 'Anonymous' : (s.employeeName || 'Identified'),
          department: s.targetDepartmentName || s.assignedToDepartmentName || '-',
          priority: s.priority,
          status: s.status,
          savings: s.evaluation?.expectedCostSavings ? `PKR ${s.evaluation.expectedCostSavings.toLocaleString()}` : '-',
          submittedAt: formatDate(s.createdAt),
        })),
        summaryCards: [
          { label: 'Total Suggestions', value: stats.totalSuggestions },
          { label: 'New / Under Review', value: stats.newCount + stats.underReviewCount },
          { label: 'Approved / In Progress', value: stats.approvedCount + stats.inProgressCount },
          { label: 'Implemented', value: stats.implementedCount },
          { label: 'Total Savings', value: `PKR ${stats.totalEstimatedSavings.toLocaleString()}` },
        ],
        filename: `HRMS_Suggestions_Report_${new Date().toISOString().slice(0, 10)}.pdf`,
      });
      showToast('PDF summary report generated.');
    } catch (err: any) {
      showToast(err.message || 'PDF export failed', 'error');
    }
  };

  const getStatusBadge = (status: SuggestionStatus) => {
    switch (status) {
      case 'SUBMITTED':
        return <span className="px-2 py-0.5 rounded text-[11px] font-bold bg-blue-50 text-blue-700 border border-blue-200">Submitted</span>;
      case 'ACKNOWLEDGED':
        return <span className="px-2 py-0.5 rounded text-[11px] font-bold bg-indigo-50 text-indigo-700 border border-indigo-200">Acknowledged</span>;
      case 'UNDER_REVIEW':
        return <span className="px-2 py-0.5 rounded text-[11px] font-bold bg-purple-50 text-purple-700 border border-purple-200">Under Review</span>;
      case 'EVALUATION':
        return <span className="px-2 py-0.5 rounded text-[11px] font-bold bg-amber-50 text-amber-700 border border-amber-200">Evaluation</span>;
      case 'APPROVED':
        return <span className="px-2 py-0.5 rounded text-[11px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200">Approved</span>;
      case 'IN_PROGRESS':
        return <span className="px-2 py-0.5 rounded text-[11px] font-bold bg-cyan-50 text-cyan-700 border border-cyan-200">In Progress</span>;
      case 'IMPLEMENTED':
        return <span className="px-2 py-0.5 rounded text-[11px] font-bold bg-green-100 text-green-800 border border-green-300">Implemented</span>;
      case 'REJECTED':
        return <span className="px-2 py-0.5 rounded text-[11px] font-bold bg-rose-50 text-rose-700 border border-rose-200">Declined</span>;
      case 'ON_HOLD':
        return <span className="px-2 py-0.5 rounded text-[11px] font-bold bg-slate-100 text-slate-700 border border-slate-300">On Hold</span>;
      case 'CLOSED':
        return <span className="px-2 py-0.5 rounded text-[11px] font-bold bg-slate-100 text-slate-600 border border-slate-200">Closed</span>;
      default:
        return null;
    }
  };

  const getPriorityBadge = (priority: SuggestionPriority) => {
    switch (priority) {
      case 'URGENT':
        return <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-rose-100 text-rose-800 border border-rose-300">URGENT</span>;
      case 'HIGH':
        return <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-orange-100 text-orange-800 border border-orange-300">HIGH</span>;
      case 'MEDIUM':
        return <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-blue-100 text-blue-800 border border-blue-300">MEDIUM</span>;
      case 'LOW':
        return <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-slate-100 text-slate-700 border border-slate-300">LOW</span>;
      default:
        return null;
    }
  };

  const formatCategory = (cat: SuggestionCategory) => {
    return cat.split('_').map((w) => w.charAt(0) + w.slice(1).toLowerCase()).join(' ');
  };

  return (
    <div className="space-y-6">
      {/* Toast Alert */}
      {toastMsg && (
        <div
          className={`p-3.5 rounded-xl border flex items-center justify-between text-xs font-semibold ${
            toastMsg.type === 'success'
              ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
              : 'bg-rose-50 text-rose-800 border-rose-200'
          }`}
        >
          <div className="flex items-center gap-2">
            {toastMsg.type === 'success' ? (
              <Check className="w-4 h-4 text-emerald-600" />
            ) : (
              <AlertCircle className="w-4 h-4 text-rose-600" />
            )}
            <span>{toastMsg.text}</span>
          </div>
          <button type="button" onClick={() => setToastMsg(null)}>
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* KPI Cards Row */}
      <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-3">
        <div className="bg-white p-3.5 rounded-xl border border-slate-200 shadow-2xs">
          <div className="flex items-center justify-between text-slate-500 text-xs font-semibold">
            <span>Total Ideas</span>
            <Lightbulb className="w-4 h-4 text-amber-500" />
          </div>
          <div className="text-xl font-bold text-slate-900 mt-1.5">{stats.totalSuggestions}</div>
          <div className="text-[10px] text-slate-400 mt-0.5">{stats.anonymousCount} anonymous</div>
        </div>

        <div className="bg-white p-3.5 rounded-xl border border-slate-200 shadow-2xs">
          <div className="flex items-center justify-between text-slate-500 text-xs font-semibold">
            <span>New / Submitted</span>
            <Clock className="w-4 h-4 text-blue-500" />
          </div>
          <div className="text-xl font-bold text-blue-600 mt-1.5">{stats.newCount}</div>
          <div className="text-[10px] text-blue-500 font-medium mt-0.5">Pending intake</div>
        </div>

        <div className="bg-white p-3.5 rounded-xl border border-slate-200 shadow-2xs">
          <div className="flex items-center justify-between text-slate-500 text-xs font-semibold">
            <span>Under Review</span>
            <UserCheck className="w-4 h-4 text-purple-500" />
          </div>
          <div className="text-xl font-bold text-purple-600 mt-1.5">{stats.underReviewCount}</div>
          <div className="text-[10px] text-purple-500 font-medium mt-0.5">Assigned to HODs</div>
        </div>

        <div className="bg-white p-3.5 rounded-xl border border-slate-200 shadow-2xs">
          <div className="flex items-center justify-between text-slate-500 text-xs font-semibold">
            <span>Evaluation</span>
            <Layers className="w-4 h-4 text-amber-500" />
          </div>
          <div className="text-xl font-bold text-amber-600 mt-1.5">{stats.evaluationCount}</div>
          <div className="text-[10px] text-amber-500 font-medium mt-0.5">Cost & feasibility</div>
        </div>

        <div className="bg-white p-3.5 rounded-xl border border-slate-200 shadow-2xs">
          <div className="flex items-center justify-between text-slate-500 text-xs font-semibold">
            <span>Approved</span>
            <CheckCircle2 className="w-4 h-4 text-emerald-500" />
          </div>
          <div className="text-xl font-bold text-emerald-600 mt-1.5">{stats.approvedCount}</div>
          <div className="text-[10px] text-emerald-500 font-medium mt-0.5">Ready for rollout</div>
        </div>

        <div className="bg-white p-3.5 rounded-xl border border-slate-200 shadow-2xs">
          <div className="flex items-center justify-between text-slate-500 text-xs font-semibold">
            <span>In Progress</span>
            <TrendingUp className="w-4 h-4 text-cyan-500" />
          </div>
          <div className="text-xl font-bold text-cyan-600 mt-1.5">{stats.inProgressCount}</div>
          <div className="text-[10px] text-cyan-500 font-medium mt-0.5">Active implementation</div>
        </div>

        <div className="bg-white p-3.5 rounded-xl border border-slate-200 shadow-2xs">
          <div className="flex items-center justify-between text-slate-500 text-xs font-semibold">
            <span>Implemented</span>
            <Sparkles className="w-4 h-4 text-green-600" />
          </div>
          <div className="text-xl font-bold text-green-700 mt-1.5">{stats.implementedCount}</div>
          <div className="text-[10px] text-green-600 font-medium mt-0.5">
            PKR {Math.round(stats.totalEstimatedSavings / 1000)}k savings
          </div>
        </div>
      </div>

      {/* Filter and Action Bar */}
      <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-xs flex flex-wrap items-center justify-between gap-3">
        <form onSubmit={handleSearchSubmit} className="flex flex-wrap items-center gap-2 flex-1 min-w-[280px]">
          <div className="relative flex-1 min-w-[180px]">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              placeholder="Search by title, ref #, or submitter..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full pl-9 pr-3 py-1.5 text-xs border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-amber-500"
            />
          </div>

          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="px-2.5 py-1.5 text-xs font-medium border border-slate-200 rounded-lg bg-white"
          >
            <option value="ALL">All Statuses</option>
            <option value="SUBMITTED">Submitted</option>
            <option value="ACKNOWLEDGED">Acknowledged</option>
            <option value="UNDER_REVIEW">Under Review</option>
            <option value="EVALUATION">Evaluation</option>
            <option value="APPROVED">Approved</option>
            <option value="IN_PROGRESS">In Progress</option>
            <option value="IMPLEMENTED">Implemented</option>
            <option value="REJECTED">Declined</option>
            <option value="ON_HOLD">On Hold</option>
            <option value="CLOSED">Closed</option>
          </select>

          <select
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value)}
            className="px-2.5 py-1.5 text-xs font-medium border border-slate-200 rounded-lg bg-white"
          >
            <option value="ALL">All Categories</option>
            <option value="PRODUCTION_IMPROVEMENT">Production Improvement</option>
            <option value="COST_REDUCTION">Cost Reduction</option>
            <option value="QUALITY_IMPROVEMENT">Quality Improvement</option>
            <option value="WORKPLACE_SAFETY">Workplace Safety</option>
            <option value="EMPLOYEE_WELFARE">Employee Welfare</option>
            <option value="PROCESS_IMPROVEMENT">Process Improvement</option>
            <option value="ENERGY_CONSERVATION">Energy Conservation</option>
            <option value="WASTE_REDUCTION">Waste Reduction</option>
            <option value="TECHNOLOGY_AUTOMATION">Technology & Automation</option>
            <option value="HR_POLICIES_PROCEDURES">HR Policies & Procedures</option>
            <option value="GENERAL_SUGGESTIONS">General Suggestions</option>
            <option value="OTHER">Other</option>
          </select>

          <select
            value={priorityFilter}
            onChange={(e) => setPriorityFilter(e.target.value)}
            className="px-2.5 py-1.5 text-xs font-medium border border-slate-200 rounded-lg bg-white"
          >
            <option value="ALL">All Priorities</option>
            <option value="URGENT">Urgent</option>
            <option value="HIGH">High</option>
            <option value="MEDIUM">Medium</option>
            <option value="LOW">Low</option>
          </select>

          <select
            value={modeFilter}
            onChange={(e) => setModeFilter(e.target.value)}
            className="px-2.5 py-1.5 text-xs font-medium border border-slate-200 rounded-lg bg-white"
          >
            <option value="ALL">All Modes</option>
            <option value="IDENTIFIED">Identified Only</option>
            <option value="ANONYMOUS">Anonymous Only</option>
          </select>

          <select
            value={departmentFilter}
            onChange={(e) => setDepartmentFilter(e.target.value)}
            className="px-2.5 py-1.5 text-xs font-medium border border-slate-200 rounded-lg bg-white max-w-[160px]"
          >
            <option value="ALL">All Departments</option>
            {departmentsList.map((d) => (
              <option key={d.id} value={d.id}>
                {d.departmentName}
              </option>
            ))}
          </select>
        </form>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={fetchSuggestionsData}
            className="px-3 py-1.5 text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors flex items-center gap-1.5"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span>Sync</span>
          </button>

          <button
            type="button"
            onClick={handleExportExcel}
            className="px-3 py-1.5 text-xs font-semibold text-emerald-700 bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 rounded-lg transition-colors flex items-center gap-1.5 cursor-pointer"
          >
            <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-600" />
            <span>Excel</span>
          </button>

          <button
            type="button"
            onClick={handleExportPDF}
            className="px-3 py-1.5 text-xs font-semibold text-rose-700 bg-rose-50 hover:bg-rose-100 border border-rose-200 rounded-lg transition-colors flex items-center gap-1.5 cursor-pointer"
          >
            <Download className="w-3.5 h-3.5 text-rose-600" />
            <span>PDF</span>
          </button>
        </div>
      </div>

      {/* Suggestion Register Table */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-100 text-slate-700 font-bold uppercase tracking-wider border-b border-slate-200">
              <tr>
                <th className="px-3.5 py-3">Ref #</th>
                <th className="px-3.5 py-3">Title & Category</th>
                <th className="px-3.5 py-3">Submitter</th>
                <th className="px-3.5 py-3">Target / Assigned Dept</th>
                <th className="px-3.5 py-3 text-center">Priority</th>
                <th className="px-3.5 py-3 text-center">Status</th>
                <th className="px-3.5 py-3">Submitted</th>
                <th className="px-3.5 py-3 text-right">Workflow Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loading ? (
                <tr>
                  <td colSpan={8} className="px-4 py-12 text-center text-slate-400">
                    <RefreshCw className="w-6 h-6 animate-spin mx-auto mb-2 text-amber-600" />
                    <span>Loading suggestions register...</span>
                  </td>
                </tr>
              ) : suggestions.length === 0 ? (
                <tr>
                  <td colSpan={8} className="px-4 py-12 text-center text-slate-400">
                    No suggestions found matching current criteria.
                  </td>
                </tr>
              ) : (
                suggestions.map((item) => (
                  <tr key={item.id} className="hover:bg-slate-50/80 transition-colors">
                    <td className="px-3.5 py-3 font-mono font-bold text-amber-800 whitespace-nowrap">
                      {item.refNumber}
                    </td>

                    <td className="px-3.5 py-3">
                      <div className="font-bold text-slate-900 max-w-[260px] truncate">{item.title}</div>
                      <div className="text-[11px] text-slate-500">{formatCategory(item.category)}</div>
                    </td>

                    <td className="px-3.5 py-3 whitespace-nowrap">
                      {item.isAnonymous ? (
                        <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-slate-600 bg-slate-100 px-2 py-0.5 rounded border border-slate-200">
                          <Lock className="w-3 h-3 text-slate-500" />
                          <span>Anonymous</span>
                        </span>
                      ) : (
                        <div>
                          <div className="font-semibold text-slate-800">{item.employeeName || 'Identified User'}</div>
                          {item.employeeCode && (
                            <div className="text-[10px] font-mono text-slate-400">{item.employeeCode}</div>
                          )}
                        </div>
                      )}
                    </td>

                    <td className="px-3.5 py-3 text-slate-600 whitespace-nowrap">
                      {item.assignedToDepartmentName ? (
                        <span className="font-semibold text-slate-800">{item.assignedToDepartmentName}</span>
                      ) : item.targetDepartmentName ? (
                        <span>{item.targetDepartmentName}</span>
                      ) : (
                        <span className="text-slate-400 italic">Unassigned</span>
                      )}
                    </td>

                    <td className="px-3.5 py-3 text-center whitespace-nowrap">
                      {getPriorityBadge(item.priority)}
                    </td>

                    <td className="px-3.5 py-3 text-center whitespace-nowrap">
                      {getStatusBadge(item.status)}
                    </td>

                    <td className="px-3.5 py-3 text-slate-500 whitespace-nowrap font-mono text-[11px]">
                      {formatDate(item.createdAt)}
                    </td>

                    <td className="px-3.5 py-3 text-right whitespace-nowrap">
                      <div className="flex items-center justify-end gap-1">
                        {/* Details */}
                        <button
                          type="button"
                          onClick={() => setSelectedDetailsItem(item)}
                          title="View Full Details & History"
                          className="p-1.5 text-slate-600 hover:text-indigo-600 hover:bg-indigo-50 rounded-lg transition-colors cursor-pointer"
                        >
                          <Eye className="w-4 h-4" />
                        </button>

                        {/* Review / Assign */}
                        <button
                          type="button"
                          onClick={() => openReviewModal(item)}
                          title="Review & Assign Department / Reviewer"
                          className="p-1.5 text-slate-600 hover:text-blue-600 hover:bg-blue-50 rounded-lg transition-colors cursor-pointer"
                        >
                          <UserCheck className="w-4 h-4" />
                        </button>

                        {/* Evaluate */}
                        <button
                          type="button"
                          onClick={() => openEvaluationModal(item)}
                          title="Feasibility & Benefit Evaluation"
                          className="p-1.5 text-slate-600 hover:text-amber-600 hover:bg-amber-50 rounded-lg transition-colors cursor-pointer"
                        >
                          <Layers className="w-4 h-4" />
                        </button>

                        {/* Implementation */}
                        <button
                          type="button"
                          onClick={() => openImplementationModal(item)}
                          title="Implementation Milestones Tracker"
                          className="p-1.5 text-slate-600 hover:text-cyan-600 hover:bg-cyan-50 rounded-lg transition-colors cursor-pointer"
                        >
                          <TrendingUp className="w-4 h-4" />
                        </button>

                        {/* Communication */}
                        <button
                          type="button"
                          onClick={() => openCommunicationModal(item)}
                          title="Communication & Internal Notes"
                          className="p-1.5 text-slate-600 hover:text-purple-600 hover:bg-purple-50 rounded-lg transition-colors cursor-pointer"
                        >
                          <MessageSquare className="w-4 h-4" />
                        </button>

                        {/* Reward */}
                        <button
                          type="button"
                          onClick={() => openRewardModal(item)}
                          title="Recognition & Rewards"
                          className="p-1.5 text-slate-600 hover:text-amber-600 hover:bg-amber-50 rounded-lg transition-colors cursor-pointer"
                        >
                          <Award className="w-4 h-4" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* MODAL 1: VIEW DETAILS & AUDIT LOG */}
      {selectedDetailsItem && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 backdrop-blur-xs p-4 overflow-y-auto">
          <div className="bg-white rounded-2xl shadow-xl w-full max-w-3xl overflow-hidden border border-slate-200 max-h-[90vh] flex flex-col animate-fade-in">
            {/* Modal Header */}
            <div className="p-5 border-b border-slate-200 bg-slate-900 text-white flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-amber-500 text-white flex items-center justify-center font-bold">
                  <Lightbulb className="w-5 h-5" />
                </div>
                <div>
                  <div className="flex items-center gap-2">
                    <span className="font-mono text-xs font-bold text-amber-400 bg-amber-950/70 px-2 py-0.5 rounded border border-amber-800">
                      {selectedDetailsItem.refNumber}
                    </span>
                    <span className="text-xs text-slate-300">
                      {formatCategory(selectedDetailsItem.category)}
                    </span>
                  </div>
                  <h3 className="text-base font-bold mt-0.5">{selectedDetailsItem.title}</h3>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setSelectedDetailsItem(null)}
                className="text-slate-400 hover:text-white p-1 rounded-lg"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Modal Body */}
            <div className="p-6 space-y-6 overflow-y-auto flex-1 text-xs">
              {/* Meta Grid */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 p-4 bg-slate-50 rounded-xl border border-slate-200">
                <div>
                  <span className="text-slate-400 block font-medium">Status</span>
                  <div className="mt-1">{getStatusBadge(selectedDetailsItem.status)}</div>
                </div>
                <div>
                  <span className="text-slate-400 block font-medium">Priority</span>
                  <div className="mt-1">{getPriorityBadge(selectedDetailsItem.priority)}</div>
                </div>
                <div>
                  <span className="text-slate-400 block font-medium">Submitter Mode</span>
                  <div className="mt-1 font-semibold text-slate-800">
                    {selectedDetailsItem.isAnonymous ? 'Strictly Anonymous' : (selectedDetailsItem.employeeName || 'Identified')}
                  </div>
                </div>
                <div>
                  <span className="text-slate-400 block font-medium">Submitted Date</span>
                  <div className="mt-1 font-semibold text-slate-800">
                    {formatDate(selectedDetailsItem.createdAt)}
                  </div>
                </div>
              </div>

              {/* Description & Problem/Solution/Benefits */}
              <div className="space-y-3">
                <div className="p-4 bg-white rounded-xl border border-slate-200">
                  <span className="font-bold text-slate-800 block mb-1">Detailed Description</span>
                  <p className="text-slate-600 whitespace-pre-wrap leading-relaxed">
                    {selectedDetailsItem.description}
                  </p>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  {selectedDetailsItem.problemIdentified && (
                    <div className="p-3 bg-white rounded-xl border border-slate-200">
                      <span className="font-bold text-slate-800 block mb-1">Problem Identified</span>
                      <p className="text-slate-600">{selectedDetailsItem.problemIdentified}</p>
                    </div>
                  )}
                  {selectedDetailsItem.proposedSolution && (
                    <div className="p-3 bg-white rounded-xl border border-slate-200">
                      <span className="font-bold text-slate-800 block mb-1">Proposed Solution</span>
                      <p className="text-slate-600">{selectedDetailsItem.proposedSolution}</p>
                    </div>
                  )}
                  {selectedDetailsItem.expectedBenefits && (
                    <div className="p-3 bg-white rounded-xl border border-slate-200">
                      <span className="font-bold text-slate-800 block mb-1">Expected Benefits</span>
                      <p className="text-slate-600">{selectedDetailsItem.expectedBenefits}</p>
                    </div>
                  )}
                </div>
              </div>

              {/* Evaluation Section (if exists) */}
              {selectedDetailsItem.evaluation && (
                <div className="p-4 bg-amber-50/70 border border-amber-200 rounded-xl space-y-2">
                  <div className="flex items-center justify-between text-xs font-bold text-amber-900">
                    <span className="flex items-center gap-1.5">
                      <Layers className="w-4 h-4 text-amber-700" />
                      <span>Feasibility & Benefit Evaluation</span>
                    </span>
                    <span className="px-2 py-0.5 rounded bg-amber-200 text-amber-900 font-mono">
                      {selectedDetailsItem.evaluation.finalRecommendation}
                    </span>
                  </div>
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 pt-1 text-slate-700">
                    <div>
                      <span className="font-semibold text-slate-500">Feasibility:</span>{' '}
                      {selectedDetailsItem.evaluation.feasibility}
                    </div>
                    <div>
                      <span className="font-semibold text-slate-500">Est. Cost:</span>{' '}
                      PKR {selectedDetailsItem.evaluation.estimatedImplementationCost?.toLocaleString() || '0'}
                    </div>
                    <div>
                      <span className="font-semibold text-slate-500">Exp. Savings:</span>{' '}
                      PKR {selectedDetailsItem.evaluation.expectedCostSavings?.toLocaleString() || '0'}
                    </div>
                  </div>
                  <p className="text-slate-700 pt-1 border-t border-amber-200/60 leading-relaxed">
                    <span className="font-semibold text-slate-800">Evaluator Comments:</span>{' '}
                    {selectedDetailsItem.evaluation.evaluationComments}
                  </p>
                </div>
              )}

              {/* Implementation Progress (if exists) */}
              {selectedDetailsItem.implementationStatus && (
                <div className="p-4 bg-cyan-50/70 border border-cyan-200 rounded-xl space-y-1.5 text-xs text-cyan-950">
                  <div className="flex items-center justify-between font-bold text-cyan-900">
                    <span className="flex items-center gap-1.5">
                      <TrendingUp className="w-4 h-4 text-cyan-700" />
                      <span>Implementation Status: {selectedDetailsItem.implementationStatus}</span>
                    </span>
                    {selectedDetailsItem.targetImplementationDate && (
                      <span className="text-[11px] text-cyan-700 font-medium">
                        Target: {formatDate(selectedDetailsItem.targetImplementationDate)}
                      </span>
                    )}
                  </div>
                  {selectedDetailsItem.implementationNotes && (
                    <p className="text-cyan-900 leading-relaxed">
                      {selectedDetailsItem.implementationNotes}
                    </p>
                  )}
                </div>
              )}

              {/* Recognition & Reward (if exists) */}
              {selectedDetailsItem.reward && (
                <div className="p-4 bg-amber-100/70 border border-amber-300 rounded-xl flex items-start gap-3">
                  <Award className="w-5 h-5 text-amber-700 shrink-0 mt-0.5" />
                  <div className="space-y-1 text-amber-950">
                    <div className="font-bold flex items-center gap-2">
                      <span>Awarded: {selectedDetailsItem.reward.rewardType}</span>
                      {selectedDetailsItem.reward.rewardAmount && (
                        <span className="px-2 py-0.5 rounded bg-amber-200 font-mono">
                          PKR {selectedDetailsItem.reward.rewardAmount.toLocaleString()}
                        </span>
                      )}
                    </div>
                    {selectedDetailsItem.reward.remarks && (
                      <p className="text-amber-900">{selectedDetailsItem.reward.remarks}</p>
                    )}
                  </div>
                </div>
              )}

              {/* Status Audit Trail Stepper */}
              {selectedDetailsItem.history && selectedDetailsItem.history.length > 0 && (
                <div className="space-y-2 pt-2 border-t border-slate-200">
                  <h4 className="font-bold text-slate-800 flex items-center gap-1.5">
                    <Clock className="w-3.5 h-3.5 text-slate-500" />
                    <span>Audit Trail & Lifecycle History</span>
                  </h4>
                  <div className="space-y-2">
                    {selectedDetailsItem.history.map((hist) => (
                      <div
                        key={hist.id}
                        className="p-2.5 rounded-lg bg-slate-50 border border-slate-200 flex items-start justify-between text-[11px]"
                      >
                        <div>
                          <span className="font-bold text-slate-800">{formatActionLabel(hist.action)}</span>
                          {hist.previousStatus && (
                            <span className="text-slate-500 ml-1">
                              ({hist.previousStatus} → {hist.newStatus})
                            </span>
                          )}
                          {hist.notes && <p className="text-slate-600 mt-0.5">{hist.notes}</p>}
                        </div>
                        <div className="text-slate-400 font-mono text-[10px] text-right shrink-0">
                          <div>{new Date(hist.changedAt).toLocaleString('en-GB')}</div>
                          {hist.changedByName && <div>by {hist.changedByName}</div>}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>

            {/* Modal Footer */}
            <div className="p-4 border-t border-slate-200 bg-slate-50 flex items-center justify-end">
              <button
                type="button"
                onClick={() => setSelectedDetailsItem(null)}
                className="px-4 py-2 text-xs font-bold text-slate-700 bg-white border border-slate-200 hover:bg-slate-100 rounded-xl transition-colors cursor-pointer"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL 2: REVIEW & ASSIGN */}
      {reviewModalItem && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 backdrop-blur-xs p-4">
          <div className="bg-white rounded-2xl shadow-xl w-full max-w-lg overflow-hidden border border-slate-200 animate-fade-in">
            <div className="p-5 border-b border-slate-200 bg-slate-50 flex items-center justify-between">
              <div>
                <h3 className="text-base font-bold text-slate-900">Review & Assign Suggestion</h3>
                <p className="text-xs text-slate-500 mt-0.5 font-mono">{reviewModalItem.refNumber}: {reviewModalItem.title}</p>
              </div>
              <button
                type="button"
                onClick={() => setReviewModalItem(null)}
                className="text-slate-400 hover:text-slate-600"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSaveReview} className="p-6 space-y-4 text-xs">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Lifecycle Status</label>
                  <select
                    value={reviewStatus}
                    onChange={(e) => setReviewStatus(e.target.value as SuggestionStatus)}
                    className="w-full px-3 py-2 border border-slate-200 rounded-lg bg-white"
                  >
                    <option value="SUBMITTED">SUBMITTED</option>
                    <option value="ACKNOWLEDGED">ACKNOWLEDGED</option>
                    <option value="UNDER_REVIEW">UNDER_REVIEW</option>
                    <option value="EVALUATION">EVALUATION</option>
                    <option value="APPROVED">APPROVED</option>
                    <option value="REJECTED">REJECTED</option>
                    <option value="ON_HOLD">ON_HOLD</option>
                    <option value="IN_PROGRESS">IN_PROGRESS</option>
                    <option value="IMPLEMENTED">IMPLEMENTED</option>
                    <option value="CLOSED">CLOSED</option>
                  </select>
                </div>

                <div>
                  <label className="block font-bold text-slate-700 mb-1">Priority Level</label>
                  <select
                    value={reviewPriority}
                    onChange={(e) => setReviewPriority(e.target.value as SuggestionPriority)}
                    className="w-full px-3 py-2 border border-slate-200 rounded-lg bg-white"
                  >
                    <option value="LOW">LOW</option>
                    <option value="MEDIUM">MEDIUM</option>
                    <option value="HIGH">HIGH</option>
                    <option value="URGENT">URGENT</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block font-bold text-slate-700 mb-1">Assign to Department</label>
                <select
                  value={reviewDepartmentId}
                  onChange={(e) => setReviewDepartmentId(e.target.value)}
                  className="w-full px-3 py-2 border border-slate-200 rounded-lg bg-white"
                >
                  <option value="">-- Select Department --</option>
                  {departmentsList.map((d) => (
                    <option key={d.id} value={d.id}>
                      {d.departmentName}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block font-bold text-slate-700 mb-1">Assign to Reviewer / Lead</label>
                <EmployeeSearchSelect
                  employees={employeesList}
                  value={reviewUserId}
                  onChange={(val) => setReviewUserId(val)}
                  placeholder="Search evaluator by ID or name..."
                  emptyLabel="-- Select Evaluator / Reviewer --"
                  allowClear
                />
              </div>

              <div>
                <label className="block font-bold text-slate-700 mb-1">Audit / Transition Notes</label>
                <textarea
                  rows={3}
                  placeholder="Record reasons for status change or specific guidance for department..."
                  value={reviewNotes}
                  onChange={(e) => setReviewNotes(e.target.value)}
                  className="w-full px-3 py-2 border border-slate-200 rounded-lg"
                />
              </div>

              <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-200">
                <button
                  type="button"
                  onClick={() => setReviewModalItem(null)}
                  className="px-4 py-2 font-bold text-slate-600 bg-slate-100 hover:bg-slate-200 rounded-xl"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSubmittingReview}
                  className="px-4 py-2 font-bold text-white bg-blue-600 hover:bg-blue-700 rounded-xl disabled:opacity-50"
                >
                  {isSubmittingReview ? 'Saving...' : 'Save Assignments'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL 3: FEASIBILITY & BENEFIT EVALUATION */}
      {evaluationModalItem && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 backdrop-blur-xs p-4 overflow-y-auto">
          <div className="bg-white rounded-2xl shadow-xl w-full max-w-2xl overflow-hidden border border-slate-200 animate-fade-in max-h-[90vh] flex flex-col">
            <div className="p-5 border-b border-slate-200 bg-slate-50 flex items-center justify-between">
              <div>
                <h3 className="text-base font-bold text-slate-900">Feasibility & Benefit Evaluation</h3>
                <p className="text-xs text-slate-500 mt-0.5 font-mono">{evaluationModalItem.refNumber}: {evaluationModalItem.title}</p>
              </div>
              <button
                type="button"
                onClick={() => setEvaluationModalItem(null)}
                className="text-slate-400 hover:text-slate-600"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSaveEvaluation} className="p-6 space-y-4 text-xs overflow-y-auto flex-1">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-slate-700 mb-1">
                    Feasibility Assessment <span className="text-rose-500">*</span>
                  </label>
                  <select
                    value={evalFeasibility}
                    onChange={(e) => setEvalFeasibility(e.target.value as SuggestionFeasibility)}
                    className="w-full px-3 py-2 border border-slate-200 rounded-lg bg-white"
                  >
                    <option value="FEASIBLE">Feasible (Ready to implement)</option>
                    <option value="FEASIBLE_WITH_MODIFICATIONS">Feasible with Modifications</option>
                    <option value="NOT_FEASIBLE">Not Feasible</option>
                    <option value="FURTHER_INFO_REQUIRED">Further Info Required</option>
                  </select>
                </div>

                <div>
                  <label className="block font-bold text-slate-700 mb-1">
                    Final Recommendation <span className="text-rose-500">*</span>
                  </label>
                  <select
                    value={evalRecommendation}
                    onChange={(e) => setEvalRecommendation(e.target.value as any)}
                    className="w-full px-3 py-2 border border-slate-200 rounded-lg bg-white font-bold"
                  >
                    <option value="APPROVE">APPROVE for Implementation</option>
                    <option value="REJECT">REJECT Proposal</option>
                    <option value="HOLD">HOLD for Future Review</option>
                    <option value="MODIFY">MODIFY Before Approval</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Implementation Cost (PKR)</label>
                  <input
                    type="number"
                    min="0"
                    placeholder="e.g. 50000"
                    value={evalCost}
                    onChange={(e) => setEvalCost(e.target.value)}
                    className="w-full px-3 py-2 border border-slate-200 rounded-lg font-mono"
                  />
                </div>

                <div>
                  <label className="block font-bold text-slate-700 mb-1">Expected Cost Savings (PKR)</label>
                  <input
                    type="number"
                    min="0"
                    placeholder="e.g. 250000"
                    value={evalSavings}
                    onChange={(e) => setEvalSavings(e.target.value)}
                    className="w-full px-3 py-2 border border-slate-200 rounded-lg font-mono"
                  />
                </div>

                <div>
                  <label className="block font-bold text-slate-700 mb-1">Complexity</label>
                  <select
                    value={evalComplexity}
                    onChange={(e) => setEvalComplexity(e.target.value as any)}
                    className="w-full px-3 py-2 border border-slate-200 rounded-lg bg-white"
                  >
                    <option value="LOW">Low</option>
                    <option value="MEDIUM">Medium</option>
                    <option value="HIGH">High</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block font-bold text-slate-700 mb-1">Productivity / Efficiency Improvement</label>
                <input
                  type="text"
                  placeholder="e.g. Estimated to save 4 hours of machine setup downtime per week."
                  value={evalProductivity}
                  onChange={(e) => setEvalProductivity(e.target.value)}
                  className="w-full px-3 py-2 border border-slate-200 rounded-lg"
                />
              </div>

              <div>
                <label className="block font-bold text-slate-700 mb-1">Quality / Waste Reduction Impact</label>
                <input
                  type="text"
                  placeholder="e.g. Expected 2% reduction in paper wastage during offset press setup."
                  value={evalQuality}
                  onChange={(e) => setEvalQuality(e.target.value)}
                  className="w-full px-3 py-2 border border-slate-200 rounded-lg"
                />
              </div>

              <div>
                <label className="block font-bold text-slate-700 mb-1">Safety & Employee Welfare Impact</label>
                <input
                  type="text"
                  placeholder="e.g. Eliminates slip and fall hazards in the ink-mixing area."
                  value={evalSafety}
                  onChange={(e) => setEvalSafety(e.target.value)}
                  className="w-full px-3 py-2 border border-slate-200 rounded-lg"
                />
              </div>

              <div>
                <label className="block font-bold text-slate-700 mb-1">
                  Evaluation Comments & Justification <span className="text-rose-500">*</span>
                </label>
                <textarea
                  rows={3}
                  required
                  placeholder="Comprehensive technical, financial, and operational review comments..."
                  value={evalComments}
                  onChange={(e) => setEvalComments(e.target.value)}
                  className="w-full px-3 py-2 border border-slate-200 rounded-lg"
                />
              </div>

              <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-200">
                <button
                  type="button"
                  onClick={() => setEvaluationModalItem(null)}
                  className="px-4 py-2 font-bold text-slate-600 bg-slate-100 hover:bg-slate-200 rounded-xl"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSubmittingEval}
                  className="px-4 py-2 font-bold text-white bg-amber-600 hover:bg-amber-700 rounded-xl disabled:opacity-50"
                >
                  {isSubmittingEval ? 'Recording Evaluation...' : 'Record Evaluation'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL 4: IMPLEMENTATION TRACKER */}
      {implementationModalItem && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 backdrop-blur-xs p-4">
          <div className="bg-white rounded-2xl shadow-xl w-full max-w-lg overflow-hidden border border-slate-200 animate-fade-in">
            <div className="p-5 border-b border-slate-200 bg-slate-50 flex items-center justify-between">
              <div>
                <h3 className="text-base font-bold text-slate-900">Implementation Progress Tracker</h3>
                <p className="text-xs text-slate-500 mt-0.5 font-mono">{implementationModalItem.refNumber}: {implementationModalItem.title}</p>
              </div>
              <button
                type="button"
                onClick={() => setImplementationModalItem(null)}
                className="text-slate-400 hover:text-slate-600"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSaveImplementation} className="p-6 space-y-4 text-xs">
              <div>
                <label className="block font-bold text-slate-700 mb-1">Implementation Status</label>
                <select
                  value={impStatus}
                  onChange={(e) => setImpStatus(e.target.value as SuggestionImplementationStatus)}
                  className="w-full px-3 py-2 border border-slate-200 rounded-lg bg-white"
                >
                  <option value="NOT_STARTED">NOT STARTED</option>
                  <option value="IN_PROGRESS">IN PROGRESS</option>
                  <option value="COMPLETED">COMPLETED (Fully Implemented)</option>
                  <option value="DELAYED">DELAYED</option>
                </select>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Target Completion Date</label>
                  <input
                    type="date"
                    value={impTargetDate}
                    onChange={(e) => setImpTargetDate(e.target.value)}
                    className="w-full px-3 py-2 border border-slate-200 rounded-lg"
                  />
                </div>

                <div>
                  <label className="block font-bold text-slate-700 mb-1">Actual Completion Date</label>
                  <input
                    type="date"
                    value={impActualDate}
                    onChange={(e) => setImpActualDate(e.target.value)}
                    className="w-full px-3 py-2 border border-slate-200 rounded-lg"
                  />
                </div>
              </div>

              <div>
                <label className="block font-bold text-slate-700 mb-1">Responsible Department</label>
                <select
                  value={impDeptId}
                  onChange={(e) => setImpDeptId(e.target.value)}
                  className="w-full px-3 py-2 border border-slate-200 rounded-lg bg-white"
                >
                  <option value="">-- Select Department --</option>
                  {departmentsList.map((d) => (
                    <option key={d.id} value={d.id}>
                      {d.departmentName}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block font-bold text-slate-700 mb-1">Implementation Milestone Notes</label>
                <textarea
                  rows={3}
                  placeholder="Record current milestone, equipment ordered, trial results, or rollout progress..."
                  value={impNotes}
                  onChange={(e) => setImpNotes(e.target.value)}
                  className="w-full px-3 py-2 border border-slate-200 rounded-lg"
                />
              </div>

              <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-200">
                <button
                  type="button"
                  onClick={() => setImplementationModalItem(null)}
                  className="px-4 py-2 font-bold text-slate-600 bg-slate-100 hover:bg-slate-200 rounded-xl"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSubmittingImp}
                  className="px-4 py-2 font-bold text-white bg-cyan-600 hover:bg-cyan-700 rounded-xl disabled:opacity-50"
                >
                  {isSubmittingImp ? 'Updating...' : 'Update Implementation'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL 5: COMMUNICATION & DISCUSSION */}
      {communicationModalItem && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 backdrop-blur-xs p-4 overflow-y-auto">
          <div className="bg-white rounded-2xl shadow-xl w-full max-w-xl overflow-hidden border border-slate-200 animate-fade-in max-h-[90vh] flex flex-col">
            <div className="p-5 border-b border-slate-200 bg-slate-50 flex items-center justify-between">
              <div>
                <h3 className="text-base font-bold text-slate-900">Communication & Discussion</h3>
                <p className="text-xs text-slate-500 mt-0.5 font-mono">
                  {communicationModalItem.refNumber}: {communicationModalItem.title}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setCommunicationModalItem(null)}
                className="text-slate-400 hover:text-slate-600"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Conversation Log */}
            <div className="p-6 space-y-3 overflow-y-auto flex-1 text-xs max-h-[350px]">
              {communicationModalItem.communications && communicationModalItem.communications.length > 0 ? (
                communicationModalItem.communications.map((msg) => {
                  const isInternal = msg.isInternalNote;
                  const isHR = msg.senderType === 'HR';
                  return (
                    <div
                      key={msg.id}
                      className={`p-3.5 rounded-xl border text-xs leading-relaxed ${
                        isInternal
                          ? 'bg-amber-50 border-amber-200 text-amber-950'
                          : isHR
                          ? 'bg-indigo-50 border-indigo-200 text-indigo-950 ml-6'
                          : 'bg-slate-50 border-slate-200 text-slate-800 mr-6'
                      }`}
                    >
                      <div className="flex items-center justify-between text-[11px] font-bold mb-1 opacity-75">
                        <span className="flex items-center gap-1.5">
                          {isInternal && <Lock className="w-3 h-3 text-amber-600" />}
                          <span>
                            {isInternal
                              ? 'Confidential Internal HR Note'
                              : isHR
                              ? 'Official HR Response'
                              : 'Submitter Message'}
                          </span>
                        </span>
                        <span className="font-mono text-[10px]">
                          {new Date(msg.createdAt).toLocaleString('en-GB')}
                        </span>
                      </div>
                      <p className="whitespace-pre-wrap">{msg.messageText}</p>
                    </div>
                  );
                })
              ) : (
                <div className="p-6 text-center text-slate-400">
                  No communications or internal notes recorded yet.
                </div>
              )}
            </div>

            {/* Post Message Form */}
            <form onSubmit={handleSendCommunication} className="p-5 border-t border-slate-200 bg-slate-50 space-y-3 text-xs">
              <div>
                <textarea
                  rows={3}
                  required
                  placeholder="Type official response to employee or internal HR committee note..."
                  value={commMessage}
                  onChange={(e) => setCommMessage(e.target.value)}
                  className="w-full px-3 py-2 border border-slate-200 rounded-lg bg-white"
                />
              </div>

              <div className="flex items-center justify-between">
                <label className="flex items-center gap-2 cursor-pointer font-semibold text-slate-700">
                  <input
                    type="checkbox"
                    checked={commIsInternal}
                    onChange={(e) => setCommIsInternal(e.target.checked)}
                    className="w-4 h-4 text-indigo-600 rounded border-slate-300"
                  />
                  <span className="flex items-center gap-1">
                    <Lock className="w-3 h-3 text-amber-600" />
                    <span>Confidential Internal Note (Invisible to employee)</span>
                  </span>
                </label>

                <button
                  type="submit"
                  disabled={!commMessage.trim() || isSubmittingComm}
                  className="px-4 py-2 font-bold text-white bg-indigo-600 hover:bg-indigo-700 rounded-xl transition-colors disabled:opacity-50 flex items-center gap-1.5 cursor-pointer"
                >
                  <Send className="w-3.5 h-3.5" />
                  <span>{isSubmittingComm ? 'Posting...' : 'Post Message'}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL 6: RECOGNITION & REWARDS */}
      {rewardModalItem && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 backdrop-blur-xs p-4">
          <div className="bg-white rounded-2xl shadow-xl w-full max-w-lg overflow-hidden border border-slate-200 animate-fade-in">
            <div className="p-5 border-b border-slate-200 bg-slate-50 flex items-center justify-between">
              <div>
                <h3 className="text-base font-bold text-slate-900">Record Recognition & Reward</h3>
                <p className="text-xs text-slate-500 mt-0.5 font-mono">{rewardModalItem.refNumber}: {rewardModalItem.title}</p>
              </div>
              <button
                type="button"
                onClick={() => setRewardModalItem(null)}
                className="text-slate-400 hover:text-slate-600"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSaveReward} className="p-6 space-y-4 text-xs">
              <div className="p-3 bg-amber-50 border border-amber-200 rounded-xl text-amber-900 flex items-start gap-2">
                <Award className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                <p className="text-[11px]">
                  Reward high-value suggestions with certificates, monetary bonuses, or recognition awards to motivate continuous Kaizen improvement.
                </p>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Reward Type</label>
                  <select
                    value={rewardType}
                    onChange={(e) => setRewardType(e.target.value as SuggestionRewardType)}
                    className="w-full px-3 py-2 border border-slate-200 rounded-lg bg-white"
                  >
                    <option value="RECOGNITION_AWARD">Recognition Award</option>
                    <option value="CERTIFICATE">Certificate of Appreciation</option>
                    <option value="CASH_BONUS">Cash Bonus / Monetary</option>
                    <option value="GIFT">Gift / Token of Appreciation</option>
                    <option value="OTHER">Other</option>
                  </select>
                </div>

                <div>
                  <label className="block font-bold text-slate-700 mb-1">Bonus Amount (PKR, Optional)</label>
                  <input
                    type="number"
                    min="0"
                    placeholder="e.g. 10000"
                    value={rewardAmount}
                    onChange={(e) => setRewardAmount(e.target.value)}
                    className="w-full px-3 py-2 border border-slate-200 rounded-lg font-mono"
                  />
                </div>
              </div>

              <div>
                <label className="block font-bold text-slate-700 mb-1">Recognition Date</label>
                <input
                  type="date"
                  value={rewardDate}
                  onChange={(e) => setRewardDate(e.target.value)}
                  className="w-full px-3 py-2 border border-slate-200 rounded-lg"
                />
              </div>

              <div>
                <label className="block font-bold text-slate-700 mb-1">Citation & Remarks</label>
                <textarea
                  rows={3}
                  placeholder="Official commendation citation, e.g. Awarded for innovative waste reduction Kaizen idea..."
                  value={rewardRemarks}
                  onChange={(e) => setRewardRemarks(e.target.value)}
                  className="w-full px-3 py-2 border border-slate-200 rounded-lg"
                />
              </div>

              <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-200">
                <button
                  type="button"
                  onClick={() => setRewardModalItem(null)}
                  className="px-4 py-2 font-bold text-slate-600 bg-slate-100 hover:bg-slate-200 rounded-xl"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSubmittingReward}
                  className="px-4 py-2 font-bold text-white bg-amber-600 hover:bg-amber-700 rounded-xl disabled:opacity-50"
                >
                  {isSubmittingReward ? 'Recording...' : 'Record Award'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
