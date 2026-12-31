import React, { useState, useEffect } from 'react';
import {
  Vote,
  Plus,
  RefreshCw,
  Search,
  Filter,
  CheckCircle2,
  Clock,
  AlertTriangle,
  AlertCircle,
  FileText,
  Calendar,
  Building,
  Users,
  Edit,
  Trash2,
  Eye,
  Download,
  Lock,
  Send,
  X,
  ArrowUp,
  ArrowDown,
  MessageSquare,
  BarChart3,
  Bell,
  Layers,
  ChevronRight,
  Shield,
  Check,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext.tsx';
import { useCompany } from '../../context/CompanyContext.tsx';
import { formatDate } from '../../utils/dateUtils.ts';
import type {
  PollCategory,
  PollItem,
  PollOption,
  PollStats,
  PollStatus,
  PollTargetType,
  PollVoterRow,
} from '../../types/poll.ts';
import { formatStatusLabel } from '../../utils/uiLabels.ts';

export const PollManagementTab: React.FC = () => {
  const { authFetch } = useAuth();
  const { selectedCompanyId, companies } = useCompany();

  // State
  const [polls, setPolls] = useState<PollItem[]>([]);
  const [stats, setStats] = useState<PollStats>({
    totalPolls: 0,
    draftCount: 0,
    scheduledCount: 0,
    activeCount: 0,
    closedCount: 0,
    cancelledCount: 0,
    totalEligibleParticipants: 0,
    totalVotesCast: 0,
    overallParticipationRate: 0,
  });

  const [loading, setLoading] = useState(false);
  const [selectedStatusFilter, setSelectedStatusFilter] = useState<string>('ALL');
  const [selectedCategoryFilter, setSelectedCategoryFilter] = useState<string>('ALL');
  const [searchQuery, setSearchQuery] = useState<string>('');

  // Masters for targeting
  const [departmentsList, setDepartmentsList] = useState<{ id: string; departmentName: string }[]>([]);
  const [locationsList, setLocationsList] = useState<{ id: string; locationName: string }[]>([]);
  const [designationsList, setDesignationsList] = useState<{ id: string; designationName: string }[]>([]);

  // Create / Edit Modal State
  const [isEditorOpen, setIsEditorOpen] = useState(false);
  const [editingPollId, setEditingPollId] = useState<string | null>(null);
  const [formTitle, setFormTitle] = useState('');
  const [formDescription, setFormDescription] = useState('');
  const [formCategory, setFormCategory] = useState<PollCategory>('GENERAL');
  const [formOptions, setFormOptions] = useState<string[]>(['Yes, Agree', 'No, Disagree']);
  const [formStartDate, setFormStartDate] = useState('');
  const [formClosingDate, setFormClosingDate] = useState('');
  const [formAllowMultiple, setFormAllowMultiple] = useState(false);
  const [formIsAnonymous, setFormIsAnonymous] = useState(true);
  const [formShowResults, setFormShowResults] = useState(true);
  const [formAllowComments, setFormAllowComments] = useState(false);

  // Targeting fields
  const [formTargetType, setFormTargetType] = useState<PollTargetType>('ALL');
  const [selectedTargetCompanies, setSelectedTargetCompanies] = useState<string[]>([]);
  const [selectedTargetLocations, setSelectedTargetLocations] = useState<string[]>([]);
  const [selectedTargetDepartments, setSelectedTargetDepartments] = useState<string[]>([]);
  const [selectedTargetDesignations, setSelectedTargetDesignations] = useState<string[]>([]);

  const [isSaving, setIsSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  // Results & Analytics Modal State
  const [selectedPollForResults, setSelectedPollForResults] = useState<PollItem | null>(null);
  const [votersReport, setVotersReport] = useState<{ anonymous: boolean; voters: PollVoterRow[] } | null>(null);
  const [loadingVoters, setLoadingVoters] = useState(false);
  const [resultsActiveTab, setResultsActiveTab] = useState<'chart' | 'voters' | 'comments'>('chart');
  const [detailedPollData, setDetailedPollData] = useState<any | null>(null);

  // Cancel Modal State
  const [cancelModalPollId, setCancelModalPollId] = useState<string | null>(null);
  const [cancelReason, setCancelReason] = useState('');

  // Toast / Status Message
  const [toastMsg, setToastMsg] = useState<{ text: string; type: 'success' | 'error' } | null>(null);

  const showToast = (text: string, type: 'success' | 'error' = 'success') => {
    setToastMsg({ text, type });
    setTimeout(() => setToastMsg(null), 4000);
  };

  // Load masters for targeting
  useEffect(() => {
    const fetchMasters = async () => {
      try {
        const [deptRes, locRes, desRes] = await Promise.all([
          authFetch('/api/departments'),
          authFetch('/api/locations'),
          authFetch('/api/designations'),
        ]);
        if (deptRes.ok) setDepartmentsList(await deptRes.json());
        if (locRes.ok) setLocationsList(await locRes.json());
        if (desRes.ok) setDesignationsList(await desRes.json());
      } catch (err) {
        console.warn('Failed to load masters for targeting:', err);
      }
    };
    fetchMasters();
  }, []);

  // Fetch polls and stats
  const loadPolls = async () => {
    try {
      setLoading(true);
      const q = new URLSearchParams();
      if (selectedCompanyId && selectedCompanyId !== 'ALL') q.set('companyId', selectedCompanyId);
      if (selectedStatusFilter !== 'ALL') q.set('status', selectedStatusFilter);
      if (selectedCategoryFilter !== 'ALL') q.set('category', selectedCategoryFilter);
      if (searchQuery.trim()) q.set('search', searchQuery.trim());

      const [pollsRes, statsRes] = await Promise.all([
        authFetch(`/api/polls?${q.toString()}`),
        authFetch(`/api/polls/stats${selectedCompanyId ? `?companyId=${selectedCompanyId}` : ''}`),
      ]);

      if (pollsRes.ok) {
        const data = await pollsRes.json();
        setPolls(data.polls || []);
      }
      if (statsRes.ok) {
        setStats(await statsRes.json());
      }
    } catch (err) {
      console.warn('Failed to load polls:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadPolls();
  }, [selectedCompanyId, selectedStatusFilter, selectedCategoryFilter]);

  // Open editor for new poll
  const handleOpenNewPoll = () => {
    setEditingPollId(null);
    setFormTitle('');
    setFormDescription('');
    setFormCategory('GENERAL');
    setFormOptions(['Strongly Agree', 'Agree', 'Neutral', 'Disagree']);

    const now = new Date();
    const nextWeek = new Date(now.getTime() + 7 * 24 * 60 * 60 * 1000);
    // Format YYYY-MM-DDTHH:mm for datetime-local
    setFormStartDate(now.toISOString().slice(0, 16));
    setFormClosingDate(nextWeek.toISOString().slice(0, 16));

    setFormAllowMultiple(false);
    setFormIsAnonymous(true);
    setFormShowResults(true);
    setFormAllowComments(false);

    setFormTargetType('ALL');
    setSelectedTargetCompanies(selectedCompanyId && selectedCompanyId !== 'ALL' ? [selectedCompanyId] : []);
    setSelectedTargetLocations([]);
    setSelectedTargetDepartments([]);
    setSelectedTargetDesignations([]);

    setFormError(null);
    setIsEditorOpen(true);
  };

  // Open editor for editing
  const handleOpenEditPoll = (p: PollItem) => {
    setEditingPollId(p.id);
    setFormTitle(p.title);
    setFormDescription(p.description);
    setFormCategory(p.category);
    setFormOptions(p.options.map((o) => o.optionText));
    setFormStartDate(new Date(p.startDate).toISOString().slice(0, 16));
    setFormClosingDate(new Date(p.closingDate).toISOString().slice(0, 16));
    setFormAllowMultiple(p.allowMultiple);
    setFormIsAnonymous(p.isAnonymous);
    setFormShowResults(p.showResultsToEmployees);
    setFormAllowComments(p.allowComments);

    setFormTargetType(p.targetType);
    setSelectedTargetCompanies(p.targetCompanies || []);
    setSelectedTargetLocations(p.targetLocations || []);
    setSelectedTargetDepartments(p.targetDepartments || []);
    setSelectedTargetDesignations(p.targetDesignations || []);

    setFormError(null);
    setIsEditorOpen(true);
  };

  // Option management in editor
  const handleAddOption = () => {
    setFormOptions([...formOptions, '']);
  };

  const handleRemoveOption = (index: number) => {
    if (formOptions.length <= 2) {
      alert('A poll requires at least 2 answer options.');
      return;
    }
    const updated = formOptions.filter((_, idx) => idx !== index);
    setFormOptions(updated);
  };

  const handleOptionChange = (text: string, index: number) => {
    const updated = [...formOptions];
    updated[index] = text;
    setFormOptions(updated);
  };

  const handleMoveOption = (index: number, direction: 'UP' | 'DOWN') => {
    if ((direction === 'UP' && index === 0) || (direction === 'DOWN' && index === formOptions.length - 1)) {
      return;
    }
    const targetIdx = direction === 'UP' ? index - 1 : index + 1;
    const updated = [...formOptions];
    const temp = updated[index];
    updated[index] = updated[targetIdx];
    updated[targetIdx] = temp;
    setFormOptions(updated);
  };

  // Save or Publish Poll
  const handleSavePoll = async (targetStatus: PollStatus) => {
    if (!formTitle.trim()) {
      setFormError('Please enter a poll title.');
      return;
    }
    if (!formDescription.trim()) {
      setFormError('Please enter the question or description.');
      return;
    }
    const cleanOptions = formOptions.map((o) => o.trim()).filter(Boolean);
    if (cleanOptions.length < 2) {
      setFormError('Please provide at least 2 valid answer options.');
      return;
    }
    if (!formClosingDate) {
      setFormError('Please set a valid closing date and time.');
      return;
    }

    try {
      setIsSaving(true);
      setFormError(null);

      const payload = {
        companyId: selectedCompanyId && selectedCompanyId !== 'ALL' ? selectedCompanyId : null,
        title: formTitle.trim(),
        description: formDescription.trim(),
        category: formCategory,
        options: cleanOptions,
        startDate: formStartDate || new Date().toISOString(),
        closingDate: formClosingDate,
        allowMultiple: formAllowMultiple,
        isAnonymous: formIsAnonymous,
        showResultsToEmployees: formShowResults,
        allowComments: formAllowComments,
        targetType: formTargetType,
        targetCompanies: selectedTargetCompanies,
        targetLocations: selectedTargetLocations,
        targetDepartments: selectedTargetDepartments,
        targetDesignations: selectedTargetDesignations,
        status: targetStatus,
      };

      const url = editingPollId ? `/api/polls/${editingPollId}` : '/api/polls';
      const method = editingPollId ? 'PUT' : 'POST';

      const res = await authFetch(url, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Failed to save poll');
      }

      showToast(editingPollId ? 'Poll updated successfully' : 'Poll created successfully');
      setIsEditorOpen(false);
      loadPolls();
    } catch (err: any) {
      setFormError(err.message || 'Error saving poll');
    } finally {
      setIsSaving(false);
    }
  };

  // Publish immediate
  const handlePublishNow = async (pollId: string) => {
    try {
      const res = await authFetch(`/api/polls/${pollId}/publish`, { method: 'POST' });
      if (res.ok) {
        showToast('Poll published and broadcast to eligible voters.');
        loadPolls();
      } else {
        const data = await res.json();
        alert(data.error || 'Failed to publish poll');
      }
    } catch (err: any) {
      alert(err.message || 'Failed to publish poll');
    }
  };

  // Close poll
  const handleClosePoll = async (pollId: string) => {
    if (!confirm('Are you sure you want to close this poll? No further votes will be accepted.')) return;
    try {
      const res = await authFetch(`/api/polls/${pollId}/close`, { method: 'POST' });
      if (res.ok) {
        showToast('Poll has been formally closed.');
        loadPolls();
      }
    } catch (err: any) {
      alert(err.message || 'Failed to close poll');
    }
  };

  // Cancel poll
  const handleConfirmCancel = async () => {
    if (!cancelModalPollId) return;
    try {
      const res = await authFetch(`/api/polls/${cancelModalPollId}/cancel`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ reason: cancelReason || 'Cancelled by HR administrator' }),
      });
      if (res.ok) {
        showToast('Poll cancelled.');
        setCancelModalPollId(null);
        setCancelReason('');
        loadPolls();
      }
    } catch (err: any) {
      alert(err.message || 'Failed to cancel poll');
    }
  };

  // Send reminder
  const handleSendReminder = async (pollId: string) => {
    try {
      const res = await authFetch(`/api/polls/${pollId}/remind`, { method: 'POST' });
      if (res.ok) {
        showToast('Reminder notification sent to pending eligible voters.');
      }
    } catch (err: any) {
      alert(err.message || 'Failed to send reminders');
    }
  };

  // Open results modal
  const handleOpenResults = async (p: PollItem) => {
    setSelectedPollForResults(p);
    setResultsActiveTab('chart');
    setVotersReport(null);
    try {
      const [detailRes, voterRes] = await Promise.all([
        authFetch(`/api/polls/${p.id}`),
        p.isAnonymous ? Promise.resolve(null) : authFetch(`/api/polls/${p.id}/voters`),
      ]);
      if (detailRes.ok) {
        setDetailedPollData(await detailRes.json());
      }
      if (voterRes && voterRes.ok) {
        setVotersReport(await voterRes.json());
      }
    } catch (err) {
      console.warn('Failed to load full results data:', err);
    }
  };

  // Export to Excel
  const handleExportExcel = async (pollId: string, title: string) => {
    try {
      const res = await authFetch(`/api/polls/${pollId}/export`);
      if (res.ok) {
        const blob = await res.blob();
        const url = window.URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `Poll_Results_${title.replace(/[^a-zA-Z0-9]/g, '_')}.xlsx`;
        document.body.appendChild(a);
        a.click();
        a.remove();
        showToast('Excel report downloaded successfully.');
      } else {
        alert('Failed to generate Excel report');
      }
    } catch (err: any) {
      alert(err.message || 'Export failed');
    }
  };

  const getStatusBadge = (status: PollStatus) => {
    switch (status) {
      case 'ACTIVE':
        return 'bg-emerald-50 text-emerald-700 border-emerald-200';
      case 'SCHEDULED':
        return 'bg-blue-50 text-blue-700 border-blue-200';
      case 'DRAFT':
        return 'bg-slate-100 text-slate-700 border-slate-200';
      case 'CLOSED':
        return 'bg-purple-50 text-purple-700 border-purple-200';
      case 'CANCELLED':
        return 'bg-rose-50 text-rose-700 border-rose-200';
      default:
        return 'bg-slate-50 text-slate-600 border-slate-200';
    }
  };

  return (
    <div className="space-y-6">
      {/* Toast Notification */}
      {toastMsg && (
        <div
          className={`fixed bottom-5 right-5 z-50 p-4 rounded-xl shadow-lg border text-xs font-semibold flex items-center gap-2 ${
            toastMsg.type === 'success' ? 'bg-emerald-600 text-white border-emerald-700' : 'bg-rose-600 text-white'
          }`}
        >
          <CheckCircle2 className="w-4 h-4" />
          <span>{toastMsg.text}</span>
        </div>
      )}

      {/* Top Banner & Quick Metrics */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3.5">
        <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-2xs">
          <div className="text-[11px] font-semibold text-slate-500 uppercase">Total Polls</div>
          <div className="text-2xl font-bold text-slate-900 mt-1 font-mono">{stats.totalPolls}</div>
          <div className="text-[10px] text-slate-400 mt-0.5">Across all categories</div>
        </div>

        <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-2xs">
          <div className="text-[11px] font-semibold text-emerald-700 uppercase">Active Now</div>
          <div className="text-2xl font-bold text-emerald-700 mt-1 font-mono">{stats.activeCount}</div>
          <div className="text-[10px] text-emerald-600 mt-0.5">Accepting votes</div>
        </div>

        <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-2xs">
          <div className="text-[11px] font-semibold text-blue-700 uppercase">Scheduled</div>
          <div className="text-2xl font-bold text-blue-700 mt-1 font-mono">{stats.scheduledCount}</div>
          <div className="text-[10px] text-blue-500 mt-0.5">Activates automatically</div>
        </div>

        <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-2xs">
          <div className="text-[11px] font-semibold text-slate-600 uppercase">Drafts</div>
          <div className="text-2xl font-bold text-slate-700 mt-1 font-mono">{stats.draftCount}</div>
          <div className="text-[10px] text-slate-400 mt-0.5">Work in progress</div>
        </div>

        <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-2xs">
          <div className="text-[11px] font-semibold text-purple-700 uppercase">Total Votes Cast</div>
          <div className="text-2xl font-bold text-purple-700 mt-1 font-mono">{stats.totalVotesCast}</div>
          <div className="text-[10px] text-purple-500 mt-0.5">{stats.totalEligibleParticipants} eligible</div>
        </div>

        <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-2xs">
          <div className="text-[11px] font-semibold text-indigo-700 uppercase">Participation Rate</div>
          <div className="text-2xl font-bold text-indigo-700 mt-1 font-mono">{stats.overallParticipationRate}%</div>
          <div className="text-[10px] text-indigo-500 mt-0.5">Workforce engagement</div>
        </div>
      </div>

      {/* Control Actions & Filter Bar */}
      <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-xs flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2.5">
          {/* Status Filter */}
          <select
            value={selectedStatusFilter}
            onChange={(e) => setSelectedStatusFilter(e.target.value)}
            className="text-xs py-1.5 px-3 rounded-lg border border-slate-200 bg-white text-slate-700 font-medium focus:ring-1 focus:ring-indigo-500"
          >
            <option value="ALL">All Statuses</option>
            <option value="ACTIVE">Active</option>
            <option value="SCHEDULED">Scheduled</option>
            <option value="DRAFT">Draft</option>
            <option value="CLOSED">Closed</option>
            <option value="CANCELLED">Cancelled</option>
          </select>

          {/* Category Filter */}
          <select
            value={selectedCategoryFilter}
            onChange={(e) => setSelectedCategoryFilter(e.target.value)}
            className="text-xs py-1.5 px-3 rounded-lg border border-slate-200 bg-white text-slate-700 font-medium focus:ring-1 focus:ring-indigo-500"
          >
            <option value="ALL">All Categories</option>
            <option value="WORKPLACE_ENVIRONMENT">Workplace Environment</option>
            <option value="CANTEEN_FOOD">Canteen & Food</option>
            <option value="POLICIES_BENEFITS">Policies & Benefits</option>
            <option value="SPORTS_EVENTS">Sports & Events</option>
            <option value="TRAINING_DEVELOPMENT">Training & Development</option>
            <option value="EMPLOYEE_WELLBEING">Employee Wellbeing</option>
            <option value="OPERATIONAL_IMPROVEMENT">Operational Improvement</option>
            <option value="GENERAL">General</option>
          </select>

          {/* Search Bar */}
          <div className="relative">
            <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && loadPolls()}
              placeholder="Search polls..."
              className="text-xs pl-8 pr-3 py-1.5 rounded-lg border border-slate-200 focus:outline-none focus:ring-1 focus:ring-indigo-500 w-44 sm:w-56"
            />
          </div>

          <button
            type="button"
            onClick={loadPolls}
            className="p-1.5 text-slate-500 hover:text-slate-800 hover:bg-slate-100 rounded-lg transition-colors cursor-pointer"
            title="Refresh"
          >
            <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
          </button>
        </div>

        {/* Create Poll Button */}
        <button
          type="button"
          onClick={handleOpenNewPoll}
          className="px-4 py-2 text-xs font-bold text-white bg-indigo-600 hover:bg-indigo-700 rounded-xl shadow-xs transition-colors flex items-center gap-1.5 cursor-pointer"
        >
          <Plus className="w-4 h-4" />
          <span>Create New Poll</span>
        </button>
      </div>

      {/* Polls Master Table */}
      <div className="bg-white rounded-xl border border-slate-200 shadow-2xs overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 text-slate-500 uppercase font-semibold border-b border-slate-200 tracking-wider">
              <tr>
                <th className="px-4 py-3">Poll Title & Category</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3">Audience & Target</th>
                <th className="px-4 py-3">Schedule Window</th>
                <th className="px-4 py-3">Turnout & Votes</th>
                <th className="px-4 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loading ? (
                <tr>
                  <td colSpan={6} className="text-center py-12 text-slate-400">
                    <RefreshCw className="w-5 h-5 animate-spin mx-auto mb-2 text-indigo-500" />
                    <span>Loading polls...</span>
                  </td>
                </tr>
              ) : polls.length === 0 ? (
                <tr>
                  <td colSpan={6} className="text-center py-12 text-slate-400">
                    <Vote className="w-8 h-8 text-slate-300 mx-auto mb-2" />
                    <p className="font-semibold text-slate-700">No polls found</p>
                    <p className="text-[11px] text-slate-400 mt-0.5">Click "Create New Poll" to publish a ballot.</p>
                  </td>
                </tr>
              ) : (
                polls.map((p) => {
                  return (
                    <tr key={p.id} className="hover:bg-slate-50/80 transition-colors">
                      <td className="px-4 py-3.5 max-w-xs">
                        <div className="font-bold text-slate-900 truncate">{p.title}</div>
                        <div className="flex items-center gap-1.5 mt-1">
                          <span className="text-[10px] font-semibold text-indigo-700 bg-indigo-50 px-1.5 py-0.2 rounded border border-indigo-100 uppercase">
                            {formatStatusLabel(p.category)}
                          </span>
                          {p.isAnonymous ? (
                            <span className="inline-flex items-center gap-0.5 text-[10px] font-semibold text-emerald-700 bg-emerald-50 px-1.5 py-0.2 rounded border border-emerald-100">
                              <Lock className="w-2.5 h-2.5" /> Anonymous
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-0.5 text-[10px] font-semibold text-amber-700 bg-amber-50 px-1.5 py-0.2 rounded border border-amber-100">
                              <Eye className="w-2.5 h-2.5" /> Named
                            </span>
                          )}
                          {p.allowMultiple && (
                            <span className="text-[10px] font-semibold text-purple-700 bg-purple-50 px-1.5 py-0.2 rounded border border-purple-100">
                              Multi
                            </span>
                          )}
                        </div>
                      </td>

                      <td className="px-4 py-3.5">
                        <span
                          className={`inline-flex items-center px-2 py-0.5 rounded text-[10px] font-bold border ${getStatusBadge(
                            p.status
                          )}`}
                        >
                          {formatStatusLabel(p.status)}
                        </span>
                      </td>

                      <td className="px-4 py-3.5 text-slate-600">
                        <div className="font-medium">
                          {p.targetType === 'ALL'
                            ? 'All Employees'
                            : p.targetType === 'MANAGEMENT'
                            ? 'Management Staff'
                            : 'Custom Target'}
                        </div>
                        <div className="text-[10px] text-slate-400 mt-0.5">{p.companyName || 'Multi-Company'}</div>
                      </td>

                      <td className="px-4 py-3.5 text-slate-600">
                        <div className="flex items-center gap-1 text-[11px]">
                          <span className="font-medium">{formatDate(p.startDate)}</span>
                          <span className="text-slate-400">→</span>
                          <span className="font-medium">{formatDate(p.closingDate)}</span>
                        </div>
                        <div className="text-[10px] text-slate-400 mt-0.5 font-mono">
                          Closes: {new Date(p.closingDate).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                        </div>
                      </td>

                      <td className="px-4 py-3.5">
                        <div className="flex items-center justify-between text-[11px] mb-1">
                          <span className="font-bold text-slate-800">
                            {p.totalVotesCount} / {p.totalEligibleCount}
                          </span>
                          <span className="font-mono text-indigo-600 font-bold">{p.turnoutPercentage || 0}%</span>
                        </div>
                        <div className="w-28 h-2 bg-slate-100 rounded-full overflow-hidden">
                          <div
                            className="h-full bg-indigo-600 rounded-full"
                            style={{ width: `${Math.min(100, p.turnoutPercentage || 0)}%` }}
                          />
                        </div>
                      </td>

                      <td className="px-4 py-3.5 text-right">
                        <div className="flex items-center justify-end gap-1">
                          {/* View Results Button */}
                          <button
                            type="button"
                            onClick={() => handleOpenResults(p)}
                            className="p-1.5 text-slate-600 hover:text-indigo-600 hover:bg-slate-100 rounded-lg transition-colors cursor-pointer"
                            title="View Results & Analytics"
                          >
                            <BarChart3 className="w-4 h-4" />
                          </button>

                          {/* Export Excel */}
                          <button
                            type="button"
                            onClick={() => handleExportExcel(p.id, p.title)}
                            className="p-1.5 text-slate-600 hover:text-emerald-600 hover:bg-slate-100 rounded-lg transition-colors cursor-pointer"
                            title="Export Results (Excel)"
                          >
                            <Download className="w-4 h-4" />
                          </button>

                          {/* Publish Now (for draft/scheduled) */}
                          {(p.status === 'DRAFT' || p.status === 'SCHEDULED') && (
                            <button
                              type="button"
                              onClick={() => handlePublishNow(p.id)}
                              className="p-1.5 text-emerald-600 hover:text-emerald-800 hover:bg-emerald-50 rounded-lg transition-colors cursor-pointer"
                              title="Publish Immediately"
                            >
                              <Send className="w-4 h-4" />
                            </button>
                          )}

                          {/* Edit (for draft/scheduled) */}
                          {(p.status === 'DRAFT' || p.status === 'SCHEDULED') && (
                            <button
                              type="button"
                              onClick={() => handleOpenEditPoll(p)}
                              className="p-1.5 text-slate-600 hover:text-blue-600 hover:bg-slate-100 rounded-lg transition-colors cursor-pointer"
                              title="Edit Poll"
                            >
                              <Edit className="w-4 h-4" />
                            </button>
                          )}

                          {/* Send Reminder (for active) */}
                          {p.status === 'ACTIVE' && (
                            <button
                              type="button"
                              onClick={() => handleSendReminder(p.id)}
                              className="p-1.5 text-amber-600 hover:text-amber-800 hover:bg-amber-50 rounded-lg transition-colors cursor-pointer"
                              title="Send Reminder to Pending Voters"
                            >
                              <Bell className="w-4 h-4" />
                            </button>
                          )}

                          {/* Close Poll (for active) */}
                          {p.status === 'ACTIVE' && (
                            <button
                              type="button"
                              onClick={() => handleClosePoll(p.id)}
                              className="p-1.5 text-purple-600 hover:text-purple-800 hover:bg-purple-50 rounded-lg transition-colors cursor-pointer"
                              title="Close Poll Now"
                            >
                              <Check className="w-4 h-4" />
                            </button>
                          )}

                          {/* Cancel Poll (if active or scheduled) */}
                          {(p.status === 'ACTIVE' || p.status === 'SCHEDULED') && (
                            <button
                              type="button"
                              onClick={() => setCancelModalPollId(p.id)}
                              className="p-1.5 text-rose-600 hover:text-rose-800 hover:bg-rose-50 rounded-lg transition-colors cursor-pointer"
                              title="Cancel Poll"
                            >
                              <X className="w-4 h-4" />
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

      {/* CREATE / EDIT POLL MODAL */}
      {isEditorOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 backdrop-blur-xs p-4">
          <div className="bg-white rounded-2xl shadow-2xl max-w-3xl w-full p-6 space-y-5 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-xl bg-indigo-600 text-white flex items-center justify-center">
                  <Vote className="w-4 h-4" />
                </div>
                <h3 className="text-base font-bold text-slate-900">
                  {editingPollId ? 'Edit Poll' : 'Create New Poll / Ballot'}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setIsEditorOpen(false)}
                className="p-1.5 text-slate-400 hover:text-slate-700 hover:bg-slate-100 rounded-lg"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {formError && (
              <div className="p-3 bg-rose-50 border border-rose-200 rounded-xl text-rose-700 text-xs flex items-center gap-2">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>{formError}</span>
              </div>
            )}

            <div className="space-y-4 text-xs">
              {/* Poll Title */}
              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  Poll Title <span className="text-rose-500">*</span>
                </label>
                <input
                  type="text"
                  value={formTitle}
                  onChange={(e) => setFormTitle(e.target.value)}
                  placeholder="e.g. Canteen Lunch Menu Preferences Q1 2027"
                  className="w-full p-2.5 rounded-xl border border-slate-200 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 text-xs"
                />
              </div>

              {/* Question / Description */}
              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  Question / Background Description <span className="text-rose-500">*</span>
                </label>
                <textarea
                  rows={3}
                  value={formDescription}
                  onChange={(e) => setFormDescription(e.target.value)}
                  placeholder="Clearly state the question or proposal being voted on..."
                  className="w-full p-2.5 rounded-xl border border-slate-200 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 text-xs"
                />
              </div>

              {/* Category & Timing Row */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Category</label>
                  <select
                    value={formCategory}
                    onChange={(e) => setFormCategory(e.target.value as any)}
                    className="w-full p-2.5 rounded-xl border border-slate-200 bg-white text-xs focus:ring-1 focus:ring-indigo-500"
                  >
                    <option value="WORKPLACE_ENVIRONMENT">Workplace Environment</option>
                    <option value="CANTEEN_FOOD">Canteen & Food</option>
                    <option value="POLICIES_BENEFITS">Policies & Benefits</option>
                    <option value="SPORTS_EVENTS">Sports & Events</option>
                    <option value="TRAINING_DEVELOPMENT">Training & Development</option>
                    <option value="EMPLOYEE_WELLBEING">Employee Wellbeing</option>
                    <option value="OPERATIONAL_IMPROVEMENT">Operational Improvement</option>
                    <option value="GENERAL">General</option>
                  </select>
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Start Date & Time</label>
                  <input
                    type="datetime-local"
                    value={formStartDate}
                    onChange={(e) => setFormStartDate(e.target.value)}
                    className="w-full p-2 rounded-xl border border-slate-200 text-xs focus:ring-1 focus:ring-indigo-500"
                  />
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    Closing Date & Time <span className="text-rose-500">*</span>
                  </label>
                  <input
                    type="datetime-local"
                    value={formClosingDate}
                    onChange={(e) => setFormClosingDate(e.target.value)}
                    className="w-full p-2 rounded-xl border border-slate-200 text-xs focus:ring-1 focus:ring-indigo-500"
                  />
                </div>
              </div>

              {/* Answer Options Builder */}
              <div className="p-4 bg-slate-50 rounded-xl border border-slate-200 space-y-3">
                <div className="flex items-center justify-between">
                  <div>
                    <h4 className="font-bold text-slate-900 text-xs">Answer Options (Minimum 2)</h4>
                    <p className="text-[11px] text-slate-500">
                      Add, remove, or rearrange options before publishing.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={handleAddOption}
                    className="px-2.5 py-1 text-[11px] font-bold text-indigo-600 bg-indigo-50 hover:bg-indigo-100 rounded-lg flex items-center gap-1 cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" /> Add Option
                  </button>
                </div>

                <div className="space-y-2">
                  {formOptions.map((opt, idx) => (
                    <div key={idx} className="flex items-center gap-2">
                      <span className="w-6 text-center text-slate-400 font-mono text-[11px]">{idx + 1}.</span>
                      <input
                        type="text"
                        value={opt}
                        onChange={(e) => handleOptionChange(e.target.value, idx)}
                        placeholder={`Option ${idx + 1}`}
                        className="flex-1 p-2 rounded-lg border border-slate-200 bg-white text-xs focus:ring-1 focus:ring-indigo-500"
                      />
                      <button
                        type="button"
                        onClick={() => handleMoveOption(idx, 'UP')}
                        disabled={idx === 0}
                        className="p-1.5 text-slate-400 hover:text-slate-700 disabled:opacity-30 cursor-pointer"
                        title="Move Up"
                      >
                        <ArrowUp className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleMoveOption(idx, 'DOWN')}
                        disabled={idx === formOptions.length - 1}
                        className="p-1.5 text-slate-400 hover:text-slate-700 disabled:opacity-30 cursor-pointer"
                        title="Move Down"
                      >
                        <ArrowDown className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleRemoveOption(idx)}
                        disabled={formOptions.length <= 2}
                        className="p-1.5 text-rose-500 hover:text-rose-700 disabled:opacity-30 cursor-pointer"
                        title="Remove Option"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ))}
                </div>
              </div>

              {/* Behavior & Anonymity Switches */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 p-3 bg-slate-50 rounded-xl border border-slate-200">
                <label className="flex items-center gap-2.5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={formIsAnonymous}
                    onChange={(e) => setFormIsAnonymous(e.target.checked)}
                    className="w-4 h-4 text-indigo-600 rounded border-slate-300 focus:ring-indigo-500"
                  />
                  <div>
                    <span className="font-bold text-slate-800 block text-xs">Anonymous Voting</span>
                    <span className="text-[10px] text-slate-500">
                      Voter identity is permanently detached from answers.
                    </span>
                  </div>
                </label>

                <label className="flex items-center gap-2.5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={formAllowMultiple}
                    onChange={(e) => setFormAllowMultiple(e.target.checked)}
                    className="w-4 h-4 text-indigo-600 rounded border-slate-300 focus:ring-indigo-500"
                  />
                  <div>
                    <span className="font-bold text-slate-800 block text-xs">Allow Multiple Choices</span>
                    <span className="text-[10px] text-slate-500">Employees can pick more than one option.</span>
                  </div>
                </label>

                <label className="flex items-center gap-2.5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={formShowResults}
                    onChange={(e) => setFormShowResults(e.target.checked)}
                    className="w-4 h-4 text-indigo-600 rounded border-slate-300 focus:ring-indigo-500"
                  />
                  <div>
                    <span className="font-bold text-slate-800 block text-xs">Show Results to Employees</span>
                    <span className="text-[10px] text-slate-500">Employees can see live % breakdown after voting.</span>
                  </div>
                </label>

                <label className="flex items-center gap-2.5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={formAllowComments}
                    onChange={(e) => setFormAllowComments(e.target.checked)}
                    className="w-4 h-4 text-indigo-600 rounded border-slate-300 focus:ring-indigo-500"
                  />
                  <div>
                    <span className="font-bold text-slate-800 block text-xs">Allow Feedback Comments</span>
                    <span className="text-[10px] text-slate-500">Employees can leave qualitative text feedback.</span>
                  </div>
                </label>
              </div>

              {/* Recipient Audience Selection */}
              <div className="space-y-3">
                <label className="block font-semibold text-slate-700">Target Recipient Audience</label>
                <div className="grid grid-cols-3 gap-2">
                  {[
                    { key: 'ALL', label: 'All Active Employees' },
                    { key: 'MANAGEMENT', label: 'Management Staff Only' },
                    { key: 'CUSTOM', label: 'Custom Targeted Audience' },
                  ].map((aud) => (
                    <button
                      key={aud.key}
                      type="button"
                      onClick={() => setFormTargetType(aud.key as any)}
                      className={`py-2 px-3 rounded-xl border text-xs font-semibold transition-all cursor-pointer ${
                        formTargetType === aud.key
                          ? 'border-indigo-600 bg-indigo-50 text-indigo-900 shadow-2xs'
                          : 'border-slate-200 text-slate-600 hover:bg-slate-50'
                      }`}
                    >
                      {aud.label}
                    </button>
                  ))}
                </div>

                {/* Custom Filters (if CUSTOM) */}
                {formTargetType === 'CUSTOM' && (
                  <div className="p-3 bg-indigo-50/40 rounded-xl border border-indigo-100 space-y-3">
                    <div className="text-[11px] font-bold text-indigo-900">Filter Eligible Recipients:</div>
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                      <div>
                        <label className="block text-[10px] font-semibold text-slate-600 mb-1">Company</label>
                        <select
                          multiple
                          value={selectedTargetCompanies}
                          onChange={(e) =>
                            setSelectedTargetCompanies(Array.from(e.target.selectedOptions, (o) => o.value))
                          }
                          className="w-full text-xs p-1.5 rounded-lg border border-slate-200 bg-white h-20"
                        >
                          {companies.map((c) => (
                            <option key={c.id} value={c.id}>
                              {c.companyName}
                            </option>
                          ))}
                        </select>
                      </div>

                      <div>
                        <label className="block text-[10px] font-semibold text-slate-600 mb-1">Location / Plant</label>
                        <select
                          multiple
                          value={selectedTargetLocations}
                          onChange={(e) =>
                            setSelectedTargetLocations(Array.from(e.target.selectedOptions, (o) => o.value))
                          }
                          className="w-full text-xs p-1.5 rounded-lg border border-slate-200 bg-white h-20"
                        >
                          {locationsList.map((l) => (
                            <option key={l.id} value={l.id}>
                              {l.locationName}
                            </option>
                          ))}
                        </select>
                      </div>

                      <div>
                        <label className="block text-[10px] font-semibold text-slate-600 mb-1">Department</label>
                        <select
                          multiple
                          value={selectedTargetDepartments}
                          onChange={(e) =>
                            setSelectedTargetDepartments(Array.from(e.target.selectedOptions, (o) => o.value))
                          }
                          className="w-full text-xs p-1.5 rounded-lg border border-slate-200 bg-white h-20"
                        >
                          {departmentsList.map((d) => (
                            <option key={d.id} value={d.id}>
                              {d.departmentName}
                            </option>
                          ))}
                        </select>
                      </div>
                    </div>
                  </div>
                )}
              </div>
            </div>

            {/* Modal Actions */}
            <div className="pt-4 border-t border-slate-100 flex items-center justify-between">
              <button
                type="button"
                onClick={() => setIsEditorOpen(false)}
                className="px-4 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-100 rounded-xl"
              >
                Cancel
              </button>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={isSaving}
                  onClick={() => handleSavePoll('DRAFT')}
                  className="px-4 py-2 text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-xl cursor-pointer"
                >
                  Save as Draft
                </button>
                <button
                  type="button"
                  disabled={isSaving}
                  onClick={() => handleSavePoll('ACTIVE')}
                  className="px-4 py-2 text-xs font-bold text-white bg-indigo-600 hover:bg-indigo-700 rounded-xl shadow-xs flex items-center gap-1.5 cursor-pointer"
                >
                  <Send className="w-3.5 h-3.5" />
                  <span>{editingPollId ? 'Update & Publish' : 'Publish Immediately'}</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* RESULTS & ANALYTICS MODAL */}
      {selectedPollForResults && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 backdrop-blur-xs p-4">
          <div className="bg-white rounded-2xl shadow-2xl max-w-3xl w-full p-6 space-y-5 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <div>
                <div className="flex items-center gap-2">
                  <span className="text-[10px] font-bold text-indigo-700 bg-indigo-50 px-2 py-0.5 rounded border border-indigo-200 uppercase">
                    {formatStatusLabel(selectedPollForResults.category)}
                  </span>
                  <span
                    className={`text-[10px] font-bold px-2 py-0.5 rounded border ${getStatusBadge(
                      selectedPollForResults.status
                    )}`}
                  >
                    {formatStatusLabel(selectedPollForResults.status)}
                  </span>
                  {selectedPollForResults.isAnonymous && (
                    <span className="inline-flex items-center gap-1 text-[10px] font-bold text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded border border-emerald-200">
                      <Lock className="w-3 h-3" /> Anonymous
                    </span>
                  )}
                </div>
                <h3 className="text-base font-bold text-slate-900 mt-1">{selectedPollForResults.title}</h3>
              </div>
              <button
                type="button"
                onClick={() => setSelectedPollForResults(null)}
                className="p-1.5 text-slate-400 hover:text-slate-700 hover:bg-slate-100 rounded-lg cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Turnout Stats Card */}
            <div className="grid grid-cols-3 gap-3 p-3 bg-slate-50 rounded-xl border border-slate-200 text-center">
              <div>
                <div className="text-[10px] font-bold text-slate-500 uppercase">Total Eligible</div>
                <div className="text-lg font-bold text-slate-900 font-mono mt-0.5">
                  {selectedPollForResults.totalEligibleCount}
                </div>
              </div>
              <div>
                <div className="text-[10px] font-bold text-indigo-700 uppercase">Votes Cast</div>
                <div className="text-lg font-bold text-indigo-700 font-mono mt-0.5">
                  {selectedPollForResults.totalVotesCount}
                </div>
              </div>
              <div>
                <div className="text-[10px] font-bold text-emerald-700 uppercase">Turnout Rate</div>
                <div className="text-lg font-bold text-emerald-700 font-mono mt-0.5">
                  {selectedPollForResults.turnoutPercentage || 0}%
                </div>
              </div>
            </div>

            {/* Results Modal Tabs */}
            <div className="flex border-b border-slate-200 gap-3 text-xs font-semibold">
              <button
                type="button"
                onClick={() => setResultsActiveTab('chart')}
                className={`py-2 px-3 border-b-2 cursor-pointer ${
                  resultsActiveTab === 'chart'
                    ? 'border-indigo-600 text-indigo-600 font-bold'
                    : 'border-transparent text-slate-500 hover:text-slate-800'
                }`}
              >
                Option Breakdown
              </button>
              <button
                type="button"
                onClick={() => setResultsActiveTab('voters')}
                className={`py-2 px-3 border-b-2 cursor-pointer ${
                  resultsActiveTab === 'voters'
                    ? 'border-indigo-600 text-indigo-600 font-bold'
                    : 'border-transparent text-slate-500 hover:text-slate-800'
                }`}
              >
                Voter Audit Ledger {selectedPollForResults.isAnonymous ? '(Anonymous)' : ''}
              </button>
              {selectedPollForResults.allowComments && (
                <button
                  type="button"
                  onClick={() => setResultsActiveTab('comments')}
                  className={`py-2 px-3 border-b-2 cursor-pointer ${
                    resultsActiveTab === 'comments'
                      ? 'border-indigo-600 text-indigo-600 font-bold'
                      : 'border-transparent text-slate-500 hover:text-slate-800'
                  }`}
                >
                  Comments & Feedback
                </button>
              )}
            </div>

            {/* TAB 1: OPTION BREAKDOWN BARS */}
            {resultsActiveTab === 'chart' && (
              <div className="space-y-3.5 py-1">
                {selectedPollForResults.options.map((opt) => (
                  <div key={opt.id} className="space-y-1">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-semibold text-slate-800">{opt.optionText}</span>
                      <span className="font-mono font-bold text-slate-900">
                        {opt.voteCount} votes ({opt.percentage || 0}%)
                      </span>
                    </div>
                    <div className="w-full h-3 bg-slate-100 rounded-full overflow-hidden">
                      <div
                        className="h-full bg-linear-to-r from-indigo-500 to-indigo-600 rounded-full transition-all duration-500"
                        style={{ width: `${opt.percentage || 0}%` }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            )}

            {/* TAB 2: VOTER AUDIT LEDGER */}
            {resultsActiveTab === 'voters' && (
              <div>
                {selectedPollForResults.isAnonymous ? (
                  <div className="p-6 text-center bg-emerald-50/60 rounded-xl border border-emerald-200 space-y-2">
                    <div className="w-10 h-10 rounded-full bg-emerald-100 text-emerald-700 flex items-center justify-center mx-auto">
                      <Lock className="w-5 h-5" />
                    </div>
                    <h4 className="text-sm font-bold text-emerald-900">Zero-Knowledge Anonymous Voting Guaranteed</h4>
                    <p className="text-xs text-emerald-700 max-w-md mx-auto leading-relaxed">
                      This poll was configured with <strong>Anonymous Voting enabled</strong>. Voter identities are
                      strictly separated from answers in the database. No administrator or user can view individual
                      choices.
                    </p>
                  </div>
                ) : (
                  <div className="border border-slate-200 rounded-xl overflow-hidden max-h-60 overflow-y-auto">
                    <table className="w-full text-left text-xs">
                      <thead className="bg-slate-50 text-slate-500 font-semibold border-b border-slate-200">
                        <tr>
                          <th className="px-3 py-2">Code</th>
                          <th className="px-3 py-2">Employee Name</th>
                          <th className="px-3 py-2">Department</th>
                          <th className="px-3 py-2">Selected Option</th>
                          <th className="px-3 py-2">Timestamp</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {!votersReport || votersReport.voters.length === 0 ? (
                          <tr>
                            <td colSpan={5} className="text-center py-6 text-slate-400">
                              No votes cast yet.
                            </td>
                          </tr>
                        ) : (
                          votersReport.voters.map((v) => (
                            <tr key={v.voteId} className="hover:bg-slate-50">
                              <td className="px-3 py-2 font-mono text-[11px] text-slate-500">{v.employeeCode}</td>
                              <td className="px-3 py-2 font-medium text-slate-900">{v.fullName}</td>
                              <td className="px-3 py-2 text-slate-600">{v.departmentName || '—'}</td>
                              <td className="px-3 py-2 font-semibold text-indigo-700">{v.optionText}</td>
                              <td className="px-3 py-2 text-slate-400 font-mono text-[10px]">
                                {new Date(v.votedAt).toLocaleString()}
                              </td>
                            </tr>
                          ))
                        )}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            )}

            {/* TAB 3: COMMENTS & FEEDBACK */}
            {resultsActiveTab === 'comments' && (
              <div className="space-y-2.5 max-h-60 overflow-y-auto">
                {!detailedPollData?.comments || detailedPollData.comments.length === 0 ? (
                  <div className="text-center py-6 text-slate-400 text-xs">No comments submitted for this poll.</div>
                ) : (
                  detailedPollData.comments.map((c: any) => (
                    <div key={c.id} className="p-3 bg-slate-50 rounded-xl border border-slate-200 text-xs space-y-1">
                      <div className="flex items-center justify-between text-[11px]">
                        <span className="font-bold text-slate-700">{c.employeeName}</span>
                        <span className="text-slate-400 font-mono">{formatDate(c.createdAt)}</span>
                      </div>
                      <p className="text-slate-600">{c.commentText}</p>
                    </div>
                  ))
                )}
              </div>
            )}

            {/* Footer Buttons */}
            <div className="pt-4 border-t border-slate-100 flex items-center justify-between">
              <button
                type="button"
                onClick={() => handleExportExcel(selectedPollForResults.id, selectedPollForResults.title)}
                className="px-3 py-1.5 text-xs font-bold text-emerald-700 bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 rounded-xl flex items-center gap-1.5 cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Export to Excel</span>
              </button>

              <button
                type="button"
                onClick={() => setSelectedPollForResults(null)}
                className="px-4 py-2 text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-xl cursor-pointer"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}

      {/* CANCEL REASON MODAL */}
      {cancelModalPollId && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 backdrop-blur-xs p-4">
          <div className="bg-white rounded-2xl shadow-2xl max-w-md w-full p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-slate-900">Cancel Poll</h3>
              <button onClick={() => setCancelModalPollId(null)}>
                <X className="w-4 h-4 text-slate-400" />
              </button>
            </div>
            <p className="text-xs text-slate-500">
              Please provide an administrative reason for cancelling this poll. It will be frozen and archived.
            </p>
            <textarea
              rows={3}
              value={cancelReason}
              onChange={(e) => setCancelReason(e.target.value)}
              placeholder="e.g. Question criteria revised by HR director..."
              className="w-full text-xs p-2.5 rounded-xl border border-slate-200 focus:outline-none focus:ring-1 focus:ring-rose-500"
            />
            <div className="flex justify-end gap-2 pt-2">
              <button
                onClick={() => setCancelModalPollId(null)}
                className="px-3 py-1.5 text-xs text-slate-600 hover:bg-slate-100 rounded-lg"
              >
                Go Back
              </button>
              <button
                onClick={handleConfirmCancel}
                className="px-3.5 py-1.5 text-xs font-bold text-white bg-rose-600 hover:bg-rose-700 rounded-lg shadow-xs"
              >
                Confirm Cancellation
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
