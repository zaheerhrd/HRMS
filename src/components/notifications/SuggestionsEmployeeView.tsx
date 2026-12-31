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
  ChevronUp,
  Building,
  Send,
  Copy,
  Check,
  FileText,
  Sparkles,
  Calendar,
  Layers,
  ArrowRight,
  TrendingUp,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext.tsx';
import { useCompany } from '../../context/CompanyContext.tsx';
import type {
  SuggestionCategory,
  SuggestionItem,
  SuggestionStatus,
  CommunicateSuggestionInput,
} from '../../types/suggestion.ts';
import { SuggestionSubmitModal } from './SuggestionSubmitModal.tsx';
import { formatDate, formatDateTime } from '../../utils/dateUtils.ts';

export const SuggestionsEmployeeView: React.FC = () => {
  const { authFetch } = useAuth();
  const { selectedCompanyId } = useCompany();

  const [subTab, setSubTab] = useState<'my' | 'track'>('my');
  const [suggestions, setSuggestions] = useState<SuggestionItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<string>('ALL');
  const [categoryFilter, setCategoryFilter] = useState<string>('ALL');

  // Submit Modal
  const [showSubmitModal, setShowSubmitModal] = useState(false);
  const [departmentsList, setDepartmentsList] = useState<any[]>([]);

  // Expanded card IDs
  const [expandedId, setExpandedId] = useState<string | null>(null);

  // Communication message state
  const [replyTextMap, setReplyTextMap] = useState<Record<string, string>>({});
  const [isSendingReply, setIsSendingReply] = useState<string | null>(null);

  // Track Anonymous State
  const [trackRefNumber, setTrackRefNumber] = useState('');
  const [trackToken, setTrackToken] = useState('');
  const [trackedSuggestion, setTrackedSuggestion] = useState<SuggestionItem | null>(null);
  const [isTracking, setIsTracking] = useState(false);
  const [trackError, setTrackError] = useState<string | null>(null);
  const [copiedToken, setCopiedToken] = useState(false);

  // Fetch departments for submission modal
  useEffect(() => {
    const fetchDepartments = async () => {
      try {
        const res = await authFetch('/api/departments');
        if (res.ok) {
          const data = await res.json();
          setDepartmentsList(Array.isArray(data) ? data : data.departments || []);
        }
      } catch (err) {
        console.warn('Failed to load departments:', err);
      }
    };
    fetchDepartments();
  }, []);

  // Fetch My Suggestions
  const fetchMySuggestions = async () => {
    try {
      setLoading(true);
      const res = await authFetch('/api/suggestions/my-suggestions');
      if (res.ok) {
        const data = await res.json();
        setSuggestions(data.suggestions || []);
      }
    } catch (err) {
      console.warn('Failed to fetch my suggestions:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (subTab === 'my') {
      fetchMySuggestions();
    }
  }, [subTab]);

  // Handle Track Anonymous Suggestion
  const handleTrackSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!trackRefNumber.trim()) {
      setTrackError('Please enter the Suggestion Reference Number (e.g. SUG-2026-0001).');
      return;
    }
    if (!trackToken.trim()) {
      setTrackError('Please enter your confidential Tracking Token (e.g. TRK-XXXXXXXX).');
      return;
    }

    try {
      setIsTracking(true);
      setTrackError(null);
      setTrackedSuggestion(null);

      const res = await authFetch('/api/suggestions/track', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          refNumber: trackRefNumber.trim(),
          trackingToken: trackToken.trim(),
        }),
      });

      if (!res.ok) {
        const errData = await res.json();
        throw new Error(errData.error || 'Invalid Reference Number or Tracking Token.');
      }

      const data = await res.json();
      setTrackedSuggestion(data.suggestion);
    } catch (err: any) {
      setTrackError(err.message || 'Failed to track suggestion.');
    } finally {
      setIsTracking(false);
    }
  };

  // Handle Sending Employee Reply
  const handleSendReply = async (suggestionId: string) => {
    const message = replyTextMap[suggestionId]?.trim();
    if (!message) return;

    try {
      setIsSendingReply(suggestionId);
      const res = await authFetch(`/api/suggestions/${suggestionId}/communicate`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          messageText: message,
          isInternalNote: false,
        } as CommunicateSuggestionInput),
      });

      if (res.ok) {
        const data = await res.json();
        // Clear reply box
        setReplyTextMap((prev) => ({ ...prev, [suggestionId]: '' }));

        // Update list or tracked
        if (trackedSuggestion && trackedSuggestion.id === suggestionId) {
          setTrackedSuggestion(data.suggestion);
        } else {
          setSuggestions((prev) =>
            prev.map((s) => (s.id === suggestionId ? data.suggestion : s))
          );
        }
      } else {
        const err = await res.json();
        alert(err.error || 'Failed to post reply.');
      }
    } catch (err: any) {
      alert(err.message || 'Failed to send reply');
    } finally {
      setIsSendingReply(null);
    }
  };

  const getStatusBadge = (status: SuggestionStatus) => {
    switch (status) {
      case 'SUBMITTED':
        return (
          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-blue-50 text-blue-700 border border-blue-200">
            <Clock className="w-3 h-3 text-blue-600" />
            <span>Submitted</span>
          </span>
        );
      case 'ACKNOWLEDGED':
        return (
          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-indigo-50 text-indigo-700 border border-indigo-200">
            <CheckCircle2 className="w-3 h-3 text-indigo-600" />
            <span>Acknowledged</span>
          </span>
        );
      case 'UNDER_REVIEW':
        return (
          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-purple-50 text-purple-700 border border-purple-200">
            <Clock className="w-3 h-3 text-purple-600" />
            <span>Under Review</span>
          </span>
        );
      case 'EVALUATION':
        return (
          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-amber-50 text-amber-700 border border-amber-200">
            <Layers className="w-3 h-3 text-amber-600" />
            <span>Under Evaluation</span>
          </span>
        );
      case 'APPROVED':
        return (
          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200">
            <CheckCircle2 className="w-3 h-3 text-emerald-600" />
            <span>Approved</span>
          </span>
        );
      case 'IN_PROGRESS':
        return (
          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-cyan-50 text-cyan-700 border border-cyan-200">
            <Clock className="w-3 h-3 text-cyan-600 animate-spin" />
            <span>In Progress</span>
          </span>
        );
      case 'IMPLEMENTED':
        return (
          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-green-100 text-green-800 border border-green-300">
            <Sparkles className="w-3 h-3 text-green-700" />
            <span>Implemented</span>
          </span>
        );
      case 'REJECTED':
        return (
          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-rose-50 text-rose-700 border border-rose-200">
            <AlertTriangle className="w-3 h-3 text-rose-600" />
            <span>Declined</span>
          </span>
        );
      case 'ON_HOLD':
        return (
          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-slate-100 text-slate-700 border border-slate-300">
            <Clock className="w-3 h-3 text-slate-500" />
            <span>On Hold</span>
          </span>
        );
      case 'CLOSED':
        return (
          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-slate-100 text-slate-600 border border-slate-200">
            <span>Closed</span>
          </span>
        );
      default:
        return null;
    }
  };

  const formatCategory = (cat: SuggestionCategory) => {
    return cat
      .split('_')
      .map((w) => w.charAt(0) + w.slice(1).toLowerCase())
      .join(' ');
  };

  // Filtered Suggestions
  const filteredSuggestions = suggestions.filter((s) => {
    const matchesSearch =
      searchQuery.trim() === '' ||
      s.title.toLowerCase().includes(searchQuery.toLowerCase()) ||
      s.refNumber.toLowerCase().includes(searchQuery.toLowerCase()) ||
      s.description.toLowerCase().includes(searchQuery.toLowerCase());

    const matchesStatus = statusFilter === 'ALL' || s.status === statusFilter;
    const matchesCategory = categoryFilter === 'ALL' || s.category === categoryFilter;

    return matchesSearch && matchesStatus && matchesCategory;
  });

  return (
    <div className="space-y-6">
      {/* Header Banner */}
      <div className="bg-white p-6 rounded-2xl border border-slate-200 shadow-xs flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-amber-500 text-white flex items-center justify-center shadow-xs">
              <Lightbulb className="w-5 h-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h1 className="text-xl font-bold text-slate-900 tracking-tight">
                  Suggestion Box & Kaizen Improvement Hub
                </h1>
                <span className="px-2 py-0.5 text-[10px] font-bold bg-amber-50 text-amber-700 border border-amber-200 rounded-md">
                  Employee Self-Service
                </span>
              </div>
              <p className="text-xs text-slate-500 mt-0.5">
                Submit ideas, process improvements, safety enhancements, or cost-saving solutions. Choose between identified or strictly anonymous submissions.
              </p>
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setShowSubmitModal(true)}
            className="px-4 py-2 text-xs font-bold text-white bg-amber-600 hover:bg-amber-700 rounded-xl transition-all shadow-xs flex items-center gap-2 cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>Submit New Suggestion</span>
          </button>
        </div>
      </div>

      {/* Sub-tabs: My Suggestions vs Anonymous Tracker */}
      <div className="flex border-b border-slate-200 bg-white rounded-xl p-1 shadow-2xs gap-1.5">
        <button
          type="button"
          onClick={() => setSubTab('my')}
          className={`flex-1 py-2.5 px-4 rounded-lg text-xs font-bold transition-all flex items-center justify-center gap-2 cursor-pointer ${
            subTab === 'my'
              ? 'bg-amber-600 text-white shadow-2xs'
              : 'text-slate-600 hover:text-slate-900 hover:bg-slate-50'
          }`}
        >
          <Lightbulb className="w-4 h-4" />
          <span>My Submitted Suggestions</span>
          {suggestions.length > 0 && (
            <span
              className={`px-2 py-0.5 text-[10px] font-bold rounded-full ${
                subTab === 'my' ? 'bg-white text-amber-800' : 'bg-slate-200 text-slate-700'
              }`}
            >
              {suggestions.length}
            </span>
          )}
        </button>

        <button
          type="button"
          onClick={() => setSubTab('track')}
          className={`flex-1 py-2.5 px-4 rounded-lg text-xs font-bold transition-all flex items-center justify-center gap-2 cursor-pointer ${
            subTab === 'track'
              ? 'bg-amber-600 text-white shadow-2xs'
              : 'text-slate-600 hover:text-slate-900 hover:bg-slate-50'
          }`}
        >
          <Lock className="w-4 h-4" />
          <span>Track Anonymous Suggestion</span>
        </button>
      </div>

      {/* SUB-TAB 1: MY SUBMISSIONS */}
      {subTab === 'my' && (
        <div className="space-y-4">
          {/* Filter Bar */}
          <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-xs flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2 flex-1 min-w-[260px]">
              <div className="relative flex-1 min-w-[200px]">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  placeholder="Search by title, ref # or keywords..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  className="w-full pl-9 pr-3 py-1.5 text-xs border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-amber-500"
                />
              </div>

              <select
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
                className="px-3 py-1.5 text-xs font-medium border border-slate-200 rounded-lg bg-white"
              >
                <option value="ALL">All Statuses</option>
                <option value="SUBMITTED">Submitted</option>
                <option value="ACKNOWLEDGED">Acknowledged</option>
                <option value="UNDER_REVIEW">Under Review</option>
                <option value="EVALUATION">Under Evaluation</option>
                <option value="APPROVED">Approved</option>
                <option value="IN_PROGRESS">In Progress</option>
                <option value="IMPLEMENTED">Implemented</option>
                <option value="REJECTED">Declined</option>
                <option value="ON_HOLD">On Hold</option>
              </select>

              <select
                value={categoryFilter}
                onChange={(e) => setCategoryFilter(e.target.value)}
                className="px-3 py-1.5 text-xs font-medium border border-slate-200 rounded-lg bg-white"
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
            </div>

            <button
              type="button"
              onClick={fetchMySuggestions}
              className="px-3 py-1.5 text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors flex items-center gap-1.5"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
              <span>Refresh</span>
            </button>
          </div>

          {/* List of Suggestions */}
          {loading ? (
            <div className="bg-white rounded-2xl border border-slate-200 p-12 text-center text-slate-400">
              <RefreshCw className="w-6 h-6 animate-spin mx-auto mb-2 text-amber-600" />
              <span>Loading your suggestions...</span>
            </div>
          ) : filteredSuggestions.length === 0 ? (
            <div className="bg-white rounded-2xl border border-slate-200 p-12 text-center space-y-3">
              <div className="w-12 h-12 bg-amber-50 text-amber-600 rounded-2xl flex items-center justify-center mx-auto">
                <Lightbulb className="w-6 h-6" />
              </div>
              <h3 className="text-base font-bold text-slate-800">No Suggestions Found</h3>
              <p className="text-xs text-slate-500 max-w-md mx-auto">
                You haven't submitted any identified suggestions yet, or none match your search criteria. Submit your continuous improvement ideas to help improve the organization!
              </p>
              <button
                type="button"
                onClick={() => setShowSubmitModal(true)}
                className="mt-2 px-4 py-2 text-xs font-bold text-white bg-amber-600 hover:bg-amber-700 rounded-xl transition-colors inline-flex items-center gap-1.5"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Submit Your First Suggestion</span>
              </button>
            </div>
          ) : (
            <div className="space-y-3.5">
              {filteredSuggestions.map((item) => {
                const isExpanded = expandedId === item.id;
                return (
                  <div
                    key={item.id}
                    className="bg-white rounded-2xl border border-slate-200 shadow-xs hover:border-slate-300 transition-all overflow-hidden"
                  >
                    {/* Header Row */}
                    <div className="p-5 flex flex-col md:flex-row md:items-center justify-between gap-4">
                      <div className="space-y-1.5 flex-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-mono text-xs font-bold text-amber-700 bg-amber-50 px-2 py-0.5 rounded border border-amber-200">
                            {item.refNumber}
                          </span>
                          <span className="text-xs font-medium text-slate-600 bg-slate-100 px-2.5 py-0.5 rounded-full border border-slate-200">
                            {formatCategory(item.category)}
                          </span>
                          {getStatusBadge(item.status)}
                          {item.reward && (
                            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-bold bg-amber-100 text-amber-900 border border-amber-300">
                              <Award className="w-3.5 h-3.5 text-amber-700" />
                              <span>Recognized & Rewarded</span>
                            </span>
                          )}
                        </div>

                        <h3 className="text-base font-bold text-slate-900">{item.title}</h3>

                        <div className="flex flex-wrap items-center gap-4 text-xs text-slate-500">
                          <span className="flex items-center gap-1">
                            <Calendar className="w-3.5 h-3.5 text-slate-400" />
                            <span>
                              Submitted on{' '}
                              {formatDate(item.createdAt)}
                            </span>
                          </span>

                          {item.targetDepartmentName && (
                            <span className="flex items-center gap-1">
                              <Building className="w-3.5 h-3.5 text-slate-400" />
                              <span>Target: {item.targetDepartmentName}</span>
                            </span>
                          )}

                          {item.assignedToDepartmentName && (
                            <span className="flex items-center gap-1">
                              <Layers className="w-3.5 h-3.5 text-slate-400" />
                              <span>Assigned to: {item.assignedToDepartmentName}</span>
                            </span>
                          )}
                        </div>
                      </div>

                      <div className="flex items-center gap-2 self-start md:self-center">
                        <button
                          type="button"
                          onClick={() => setExpandedId(isExpanded ? null : item.id)}
                          className="px-3 py-1.5 text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors flex items-center gap-1.5 cursor-pointer"
                        >
                          <span>{isExpanded ? 'Hide Details' : 'View Details & Feedback'}</span>
                          {isExpanded ? (
                            <ChevronUp className="w-3.5 h-3.5 text-slate-500" />
                          ) : (
                            <ChevronDown className="w-3.5 h-3.5 text-slate-500" />
                          )}
                        </button>
                      </div>
                    </div>

                    {/* Expanded Details Pane */}
                    {isExpanded && (
                      <div className="p-5 border-t border-slate-100 bg-slate-50/50 space-y-5">
                        {/* Summary description & proposals */}
                        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-xs">
                          <div className="md:col-span-3 p-3.5 bg-white rounded-xl border border-slate-200">
                            <span className="font-bold text-slate-800 block mb-1">
                              Detailed Description
                            </span>
                            <p className="text-slate-600 whitespace-pre-wrap leading-relaxed">
                              {item.description}
                            </p>
                          </div>

                          {item.problemIdentified && (
                            <div className="p-3.5 bg-white rounded-xl border border-slate-200">
                              <span className="font-bold text-slate-800 block mb-1">
                                Problem / Opportunity
                              </span>
                              <p className="text-slate-600 leading-relaxed">
                                {item.problemIdentified}
                              </p>
                            </div>
                          )}

                          {item.proposedSolution && (
                            <div className="p-3.5 bg-white rounded-xl border border-slate-200">
                              <span className="font-bold text-slate-800 block mb-1">
                                Proposed Solution
                              </span>
                              <p className="text-slate-600 leading-relaxed">
                                {item.proposedSolution}
                              </p>
                            </div>
                          )}

                          {item.expectedBenefits && (
                            <div className="p-3.5 bg-white rounded-xl border border-slate-200">
                              <span className="font-bold text-slate-800 block mb-1">
                                Expected Benefits
                              </span>
                              <p className="text-slate-600 leading-relaxed">
                                {item.expectedBenefits}
                              </p>
                            </div>
                          )}
                        </div>

                        {/* Implementation Progress (if in progress or implemented) */}
                        {(item.status === 'IN_PROGRESS' ||
                          item.status === 'IMPLEMENTED' ||
                          item.implementationStatus) && (
                          <div className="p-4 bg-emerald-50/70 border border-emerald-200 rounded-xl space-y-2">
                            <div className="flex items-center justify-between text-xs font-bold text-emerald-900">
                              <span className="flex items-center gap-1.5">
                                <TrendingUp className="w-4 h-4 text-emerald-700" />
                                <span>Implementation Milestone Status</span>
                              </span>
                              <span className="px-2 py-0.5 rounded text-[10px] bg-emerald-200 text-emerald-900">
                                {item.implementationStatus || item.status}
                              </span>
                            </div>
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs text-emerald-800">
                              <div>
                                <span className="font-semibold">Target Completion:</span>{' '}
                                {item.targetImplementationDate
                                  ? formatDate(item.targetImplementationDate)
                                  : 'Not specified'}
                              </div>
                              {item.actualImplementationDate && (
                                <div>
                                  <span className="font-semibold">Implemented On:</span>{' '}
                                  {formatDate(item.actualImplementationDate)}
                                </div>
                              )}
                            </div>
                            {item.implementationNotes && (
                              <p className="text-xs text-emerald-700 pt-1 border-t border-emerald-200/60">
                                <span className="font-semibold">Implementation Notes:</span>{' '}
                                {item.implementationNotes}
                              </p>
                            )}
                          </div>
                        )}

                        {/* Recognition & Reward Banner */}
                        {item.reward && (
                          <div className="p-4 bg-amber-50 border border-amber-200 rounded-xl flex items-start gap-3">
                            <div className="w-8 h-8 rounded-lg bg-amber-500 text-white flex items-center justify-center shrink-0">
                              <Award className="w-4 h-4" />
                            </div>
                            <div className="text-xs text-amber-900 space-y-1">
                              <div className="font-bold flex items-center gap-2">
                                <span>Recognition Awarded: {item.reward.rewardType}</span>
                                {item.reward.rewardAmount && (
                                  <span className="px-2 py-0.5 rounded bg-amber-200 font-mono">
                                    PKR {item.reward.rewardAmount.toLocaleString()}
                                  </span>
                                )}
                              </div>
                              {item.reward.remarks && (
                                <p className="text-amber-800 leading-relaxed">
                                  {item.reward.remarks}
                                </p>
                              )}
                              <div className="text-[11px] text-amber-700 font-medium">
                                Awarded on{' '}
                                {formatDate(item.reward.recognitionDate)}
                              </div>
                            </div>
                          </div>
                        )}

                        {/* Public HR Communications / Discussion Thread */}
                        <div className="space-y-3 pt-2 border-t border-slate-200">
                          <h4 className="text-xs font-bold text-slate-800 flex items-center gap-1.5">
                            <MessageSquare className="w-3.5 h-3.5 text-indigo-600" />
                            <span>HR Feedback & Discussion</span>
                          </h4>

                          {item.communications && item.communications.length > 0 ? (
                            <div className="space-y-2.5">
                              {item.communications.map((msg) => {
                                const isHR = msg.senderType === 'HR';
                                return (
                                  <div
                                    key={msg.id}
                                    className={`p-3.5 rounded-xl border text-xs max-w-[85%] ${
                                      isHR
                                        ? 'bg-indigo-50/80 border-indigo-200 text-indigo-900 ml-auto'
                                        : 'bg-white border-slate-200 text-slate-800 mr-auto'
                                    }`}
                                  >
                                    <div className="flex items-center justify-between text-[11px] font-semibold mb-1 opacity-75">
                                      <span>{isHR ? 'HR Team Response' : 'You (Submitter)'}</span>
                                      <span>
                                        {formatDateTime(msg.createdAt)}
                                      </span>
                                    </div>
                                    <p className="whitespace-pre-wrap leading-relaxed">
                                      {msg.messageText}
                                    </p>
                                  </div>
                                );
                              })}
                            </div>
                          ) : (
                            <div className="p-3 bg-white rounded-xl border border-slate-200 text-xs text-slate-500">
                              No HR feedback messages posted yet. You will be notified as soon as your suggestion is reviewed.
                            </div>
                          )}

                          {/* Reply box to send clarification to HR */}
                          <div className="flex items-center gap-2 pt-1">
                            <input
                              type="text"
                              placeholder="Write a reply or provide additional details to HR..."
                              value={replyTextMap[item.id] || ''}
                              onChange={(e) =>
                                setReplyTextMap((prev) => ({ ...prev, [item.id]: e.target.value }))
                              }
                              onKeyDown={(e) => {
                                if (e.key === 'Enter') {
                                  e.preventDefault();
                                  handleSendReply(item.id);
                                }
                              }}
                              className="flex-1 px-3.5 py-2 text-xs border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-indigo-500 bg-white"
                            />
                            <button
                              type="button"
                              onClick={() => handleSendReply(item.id)}
                              disabled={
                                !replyTextMap[item.id]?.trim() || isSendingReply === item.id
                              }
                              className="px-3.5 py-2 text-xs font-bold text-white bg-indigo-600 hover:bg-indigo-700 rounded-xl transition-colors disabled:opacity-50 flex items-center gap-1.5 cursor-pointer"
                            >
                              <Send className="w-3.5 h-3.5" />
                              <span>{isSendingReply === item.id ? 'Sending...' : 'Send'}</span>
                            </button>
                          </div>
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* SUB-TAB 2: TRACK ANONYMOUS SUGGESTION */}
      {subTab === 'track' && (
        <div className="space-y-6">
          {/* Tracker Card */}
          <div className="bg-white p-6 rounded-2xl border border-slate-200 shadow-xs max-w-2xl mx-auto space-y-5">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-slate-900 text-white flex items-center justify-center">
                <Lock className="w-5 h-5 text-amber-400" />
              </div>
              <div>
                <h3 className="text-base font-bold text-slate-900">
                  Confidential Anonymous Suggestion Lookup
                </h3>
                <p className="text-xs text-slate-500">
                  Enter your unique Reference Number and secret Tracking Token received during anonymous submission.
                </p>
              </div>
            </div>

            <div className="p-3.5 bg-amber-50 border border-amber-200 rounded-xl text-xs text-amber-900 flex items-start gap-2.5">
              <Shield className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
              <div className="space-y-0.5">
                <span className="font-bold">Strict Anonymity Guarantee:</span>
                <p className="text-[11px] text-amber-800">
                  Your identity, IP address, and employee account are never linked to anonymous suggestions in the database. Only holders of this secret Tracking Token can retrieve status updates.
                </p>
              </div>
            </div>

            {trackError && (
              <div className="p-3 bg-rose-50 border border-rose-200 rounded-xl text-xs text-rose-700 flex items-center gap-2">
                <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0" />
                <span>{trackError}</span>
              </div>
            )}

            <form onSubmit={handleTrackSubmit} className="space-y-4">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Suggestion Reference Number <span className="text-rose-500">*</span>
                </label>
                <input
                  type="text"
                  placeholder="e.g. SUG-2026-0001"
                  value={trackRefNumber}
                  onChange={(e) => setTrackRefNumber(e.target.value.toUpperCase())}
                  className="w-full px-3.5 py-2 text-xs font-mono border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-amber-500"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Secret Tracking Token <span className="text-rose-500">*</span>
                </label>
                <input
                  type="text"
                  placeholder="e.g. TRK-A1B2C3D4E5F6..."
                  value={trackToken}
                  onChange={(e) => setTrackToken(e.target.value)}
                  className="w-full px-3.5 py-2 text-xs font-mono border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-amber-500"
                />
              </div>

              <button
                type="submit"
                disabled={isTracking}
                className="w-full py-2.5 px-4 text-xs font-bold text-white bg-slate-900 hover:bg-slate-800 rounded-xl transition-all shadow-xs flex items-center justify-center gap-2 disabled:opacity-50 cursor-pointer"
              >
                <Search className={`w-3.5 h-3.5 ${isTracking ? 'animate-spin' : ''}`} />
                <span>{isTracking ? 'Verifying Token...' : 'Track Anonymous Suggestion'}</span>
              </button>
            </form>
          </div>

          {/* Tracked Result Display */}
          {trackedSuggestion && (
            <div className="bg-white rounded-2xl border border-slate-200 shadow-xs max-w-3xl mx-auto overflow-hidden animate-fade-in">
              <div className="p-6 bg-slate-900 text-white flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div>
                  <div className="flex items-center gap-2 mb-1">
                    <span className="font-mono text-xs font-bold text-amber-400 bg-amber-950/60 px-2.5 py-0.5 rounded border border-amber-800">
                      {trackedSuggestion.refNumber}
                    </span>
                    <span className="text-xs text-slate-300 bg-slate-800 px-2.5 py-0.5 rounded-full">
                      {formatCategory(trackedSuggestion.category)}
                    </span>
                  </div>
                  <h3 className="text-lg font-bold">{trackedSuggestion.title}</h3>
                </div>

                <div>{getStatusBadge(trackedSuggestion.status)}</div>
              </div>

              {/* Progress Stepper */}
              <div className="p-6 bg-slate-50 border-b border-slate-200">
                <div className="text-xs font-bold text-slate-700 mb-3">Workflow Lifecycle:</div>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs">
                  {[
                    { label: '1. Submitted', done: true },
                    {
                      label: '2. Review',
                      done: [
                        'ACKNOWLEDGED',
                        'UNDER_REVIEW',
                        'EVALUATION',
                        'APPROVED',
                        'IN_PROGRESS',
                        'IMPLEMENTED',
                      ].includes(trackedSuggestion.status),
                    },
                    {
                      label: '3. Decision',
                      done: ['APPROVED', 'IN_PROGRESS', 'IMPLEMENTED'].includes(
                        trackedSuggestion.status
                      ),
                    },
                    {
                      label: '4. Implementation',
                      done: trackedSuggestion.status === 'IMPLEMENTED',
                    },
                  ].map((step, idx) => (
                    <div
                      key={idx}
                      className={`p-2.5 rounded-xl border flex items-center gap-2 ${
                        step.done
                          ? 'bg-emerald-50 border-emerald-200 text-emerald-800 font-bold'
                          : 'bg-white border-slate-200 text-slate-400'
                      }`}
                    >
                      <CheckCircle2
                        className={`w-4 h-4 ${step.done ? 'text-emerald-600' : 'text-slate-300'}`}
                      />
                      <span>{step.label}</span>
                    </div>
                  ))}
                </div>
              </div>

              {/* Suggestion Details */}
              <div className="p-6 space-y-5">
                <div className="space-y-2">
                  <span className="text-xs font-bold text-slate-800 block">
                    Original Suggestion Description
                  </span>
                  <div className="p-3.5 bg-slate-50 rounded-xl border border-slate-200 text-xs text-slate-700 whitespace-pre-wrap leading-relaxed">
                    {trackedSuggestion.description}
                  </div>
                </div>

                {/* Implementation Info */}
                {(trackedSuggestion.status === 'IN_PROGRESS' ||
                  trackedSuggestion.status === 'IMPLEMENTED' ||
                  trackedSuggestion.implementationNotes) && (
                  <div className="p-4 bg-emerald-50 border border-emerald-200 rounded-xl space-y-1.5 text-xs text-emerald-900">
                    <span className="font-bold flex items-center gap-1.5">
                      <Sparkles className="w-4 h-4 text-emerald-700" />
                      <span>Implementation Update</span>
                    </span>
                    <p className="text-emerald-800">
                      {trackedSuggestion.implementationNotes ||
                        'This suggestion has been approved and is currently being implemented by the responsible department.'}
                    </p>
                  </div>
                )}

                {/* Discussion Thread */}
                <div className="space-y-3 pt-3 border-t border-slate-200">
                  <h4 className="text-xs font-bold text-slate-800 flex items-center gap-1.5">
                    <MessageSquare className="w-3.5 h-3.5 text-indigo-600" />
                    <span>Communication with HR Management</span>
                  </h4>

                  {trackedSuggestion.communications &&
                  trackedSuggestion.communications.length > 0 ? (
                    <div className="space-y-2.5">
                      {trackedSuggestion.communications.map((msg) => {
                        const isHR = msg.senderType === 'HR';
                        return (
                          <div
                            key={msg.id}
                            className={`p-3.5 rounded-xl border text-xs max-w-[85%] ${
                              isHR
                                ? 'bg-indigo-50 border-indigo-200 text-indigo-900 ml-auto'
                                : 'bg-slate-100 border-slate-200 text-slate-800 mr-auto'
                            }`}
                          >
                            <div className="flex items-center justify-between text-[11px] font-semibold mb-1 opacity-75">
                              <span>{isHR ? 'HR Team Response' : 'Anonymous Submitter'}</span>
                              <span>
                                {formatDateTime(msg.createdAt)}
                              </span>
                            </div>
                            <p className="whitespace-pre-wrap leading-relaxed">{msg.messageText}</p>
                          </div>
                        );
                      })}
                    </div>
                  ) : (
                    <div className="p-3 bg-slate-50 rounded-xl border border-slate-200 text-xs text-slate-500">
                      No communications recorded yet. Check back soon for management feedback.
                    </div>
                  )}

                  {/* Reply as Anonymous Submitter */}
                  <div className="flex items-center gap-2 pt-1">
                    <input
                      type="text"
                      placeholder="Write an anonymous response or provide clarification to HR..."
                      value={replyTextMap[trackedSuggestion.id] || ''}
                      onChange={(e) =>
                        setReplyTextMap((prev) => ({
                          ...prev,
                          [trackedSuggestion.id]: e.target.value,
                        }))
                      }
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          e.preventDefault();
                          handleSendReply(trackedSuggestion.id);
                        }
                      }}
                      className="flex-1 px-3.5 py-2 text-xs border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-indigo-500"
                    />
                    <button
                      type="button"
                      onClick={() => handleSendReply(trackedSuggestion.id)}
                      disabled={
                        !replyTextMap[trackedSuggestion.id]?.trim() ||
                        isSendingReply === trackedSuggestion.id
                      }
                      className="px-3.5 py-2 text-xs font-bold text-white bg-indigo-600 hover:bg-indigo-700 rounded-xl transition-colors disabled:opacity-50 flex items-center gap-1.5 cursor-pointer"
                    >
                      <Send className="w-3.5 h-3.5" />
                      <span>{isSendingReply === trackedSuggestion.id ? 'Sending...' : 'Send'}</span>
                    </button>
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>
      )}

      {/* Suggestion Submission Modal */}
      {showSubmitModal && (
        <SuggestionSubmitModal
          departments={departmentsList}
          onClose={() => setShowSubmitModal(false)}
          onSubmitSuccess={() => {
            fetchMySuggestions();
          }}
        />
      )}
    </div>
  );
};
