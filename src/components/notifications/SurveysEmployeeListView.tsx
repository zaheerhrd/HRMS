import React, { useState, useEffect } from 'react';
import {
  ClipboardCheck,
  Search,
  Filter,
  RefreshCw,
  Clock,
  CheckCircle2,
  AlertCircle,
  Inbox,
  Shield,
  Lock,
  ArrowRight,
  Eye,
  FileText,
  Calendar,
  Sparkles,
  Layers,
} from 'lucide-react';
import type { SurveyItem, SurveyCategory } from '../../types/survey.ts';
import { useAuth } from '../../context/AuthContext.tsx';
import { SurveyTakingModal } from './SurveyTakingModal.tsx';
import { formatDate } from '../../utils/dateUtils.ts';
import { formatStatusLabel } from '../../utils/uiLabels.ts';

export const SurveysEmployeeListView: React.FC = () => {
  const { authFetch } = useAuth();
  const [surveys, setSurveys] = useState<SurveyItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [activeTab, setActiveTab] = useState<'pending' | 'in_progress' | 'completed' | 'closed'>('pending');
  const [selectedCategory, setSelectedCategory] = useState<string>('ALL');
  const [searchQuery, setSearchQuery] = useState('');
  const [activeSurveyTakingId, setActiveSurveyTakingId] = useState<string | null>(null);

  const fetchMySurveys = async () => {
    try {
      setLoading(true);
      const res = await authFetch('/api/surveys/my-surveys');
      if (res.ok) {
        const data = await res.json();
        setSurveys(data.surveys || []);
      }
    } catch (err) {
      console.warn('Failed to load my surveys:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchMySurveys();
  }, []);

  const filteredSurveys = surveys.filter((s) => {
    // Tab filter
    if (activeTab === 'pending') {
      if (s.status !== 'ACTIVE' || s.recipientStatus === 'COMPLETED') return false;
    } else if (activeTab === 'in_progress') {
      if (s.recipientStatus !== 'IN_PROGRESS' || s.status === 'CLOSED') return false;
    } else if (activeTab === 'completed') {
      if (s.recipientStatus !== 'COMPLETED') return false;
    } else if (activeTab === 'closed') {
      if (s.status !== 'CLOSED' && s.status !== 'ARCHIVED') return false;
    }

    // Category filter
    if (selectedCategory !== 'ALL' && s.category !== selectedCategory) return false;

    // Search query
    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase();
      const matchTitle = s.title.toLowerCase().includes(q);
      const matchDesc = s.description.toLowerCase().includes(q);
      if (!matchTitle && !matchDesc) return false;
    }

    return true;
  });

  const pendingCount = surveys.filter((s) => s.status === 'ACTIVE' && s.recipientStatus !== 'COMPLETED').length;
  const inProgressCount = surveys.filter((s) => s.recipientStatus === 'IN_PROGRESS' && s.status === 'ACTIVE').length;
  const completedCount = surveys.filter((s) => s.recipientStatus === 'COMPLETED').length;
  const closedCount = surveys.filter((s) => s.status === 'CLOSED' || s.status === 'ARCHIVED').length;

  return (
    <div className="space-y-4">
      {/* Search and Filters Bar */}
      <div className="flex flex-col sm:flex-row items-center justify-between gap-3 bg-white p-3.5 rounded-xl border border-slate-200 shadow-2xs">
        <div className="flex items-center gap-2 w-full sm:w-auto">
          <div className="relative w-full sm:w-64">
            <Search className="w-4 h-4 absolute left-3 top-2.5 text-slate-400" />
            <input
              type="text"
              placeholder="Search surveys..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full text-xs pl-9 pr-3 py-2 bg-slate-50 border border-slate-200 rounded-lg focus:outline-hidden focus:ring-2 focus:ring-indigo-500"
            />
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <Filter className="w-3.5 h-3.5 text-slate-400" />
            <select
              value={selectedCategory}
              onChange={(e) => setSelectedCategory(e.target.value)}
              className="text-xs py-2 px-2.5 bg-slate-50 border border-slate-200 rounded-lg focus:outline-hidden focus:ring-2 focus:ring-indigo-500 text-slate-700 font-medium"
            >
              <option value="ALL">All Categories</option>
              <option value="EMPLOYEE_SATISFACTION">Employee Satisfaction</option>
              <option value="WORKPLACE_ENVIRONMENT">Workplace Environment</option>
              <option value="MANAGEMENT_FEEDBACK">Management Feedback</option>
              <option value="SUPERVISOR_HOD_FEEDBACK">Supervisor / HOD Feedback</option>
              <option value="HR_SERVICES_FEEDBACK">HR Services Feedback</option>
              <option value="EMPLOYEE_ENGAGEMENT">Employee Engagement</option>
              <option value="HEALTH_SAFETY">Health & Safety</option>
              <option value="TRAINING_NEEDS">Training Needs Assessment</option>
              <option value="POLICY_FEEDBACK">Policy Feedback</option>
              <option value="WELFARE_FACILITIES">Welfare & Facilities</option>
              <option value="GENERAL_FEEDBACK">General Feedback</option>
              <option value="OTHER">Other</option>
            </select>
          </div>
        </div>

        <div className="flex items-center gap-2 w-full sm:w-auto justify-between sm:justify-end">
          {/* Sub-tabs */}
          <div className="flex bg-slate-100 p-1 rounded-lg text-xs font-semibold">
            <button
              onClick={() => setActiveTab('pending')}
              className={`px-3 py-1.5 rounded-md transition-all cursor-pointer ${
                activeTab === 'pending'
                  ? 'bg-white text-indigo-600 shadow-2xs font-bold'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Pending ({pendingCount})
            </button>
            <button
              onClick={() => setActiveTab('in_progress')}
              className={`px-3 py-1.5 rounded-md transition-all cursor-pointer ${
                activeTab === 'in_progress'
                  ? 'bg-white text-amber-600 shadow-2xs font-bold'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              In Progress ({inProgressCount})
            </button>
            <button
              onClick={() => setActiveTab('completed')}
              className={`px-3 py-1.5 rounded-md transition-all cursor-pointer ${
                activeTab === 'completed'
                  ? 'bg-white text-emerald-600 shadow-2xs font-bold'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Completed ({completedCount})
            </button>
            <button
              onClick={() => setActiveTab('closed')}
              className={`px-3 py-1.5 rounded-md transition-all cursor-pointer ${
                activeTab === 'closed'
                  ? 'bg-white text-slate-800 shadow-2xs font-bold'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Closed ({closedCount})
            </button>
          </div>

          <button
            onClick={fetchMySurveys}
            disabled={loading}
            className="p-2 text-slate-500 hover:text-slate-800 hover:bg-slate-100 rounded-lg transition-colors cursor-pointer shrink-0"
            title="Refresh"
          >
            <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
          </button>
        </div>
      </div>

      {/* Survey List */}
      {loading && surveys.length === 0 ? (
        <div className="bg-white p-12 rounded-xl border border-slate-200 text-center flex flex-col items-center justify-center gap-3">
          <div className="w-8 h-8 border-3 border-indigo-600 border-t-transparent rounded-full animate-spin" />
          <p className="text-sm font-semibold text-slate-600">Loading your feedback surveys...</p>
        </div>
      ) : filteredSurveys.length === 0 ? (
        <div className="bg-white p-12 rounded-xl border border-slate-200 text-center flex flex-col items-center justify-center gap-3">
          <Inbox className="w-10 h-10 text-slate-300" />
          <div className="text-sm font-bold text-slate-700">No surveys found</div>
          <p className="text-xs text-slate-400 max-w-sm">
            {activeTab === 'pending'
              ? 'You are completely caught up! No active surveys requiring your participation right now.'
              : activeTab === 'in_progress'
              ? 'No draft surveys in progress.'
              : activeTab === 'completed'
              ? 'You have not submitted any surveys yet.'
              : 'No closed surveys in your record.'}
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {filteredSurveys.map((survey) => {
            const isCompleted = survey.recipientStatus === 'COMPLETED';
            const isInProgress = survey.recipientStatus === 'IN_PROGRESS';
            const isClosed = survey.status === 'CLOSED' || survey.status === 'ARCHIVED';

            return (
              <div
                key={survey.id}
                className="bg-white rounded-xl border border-slate-200 shadow-2xs hover:shadow-md transition-all p-5 flex flex-col justify-between gap-4"
              >
                <div className="space-y-2.5">
                  <div className="flex items-center justify-between gap-2 flex-wrap">
                    <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-indigo-50 text-indigo-700 border border-indigo-200/60">
                      {formatStatusLabel(survey.category)}
                    </span>
                    <div className="flex items-center gap-1.5">
                      {survey.isAnonymous ? (
                        <span className="flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-semibold bg-emerald-50 text-emerald-700">
                          <Shield className="w-3 h-3" /> Anonymous
                        </span>
                      ) : (
                        <span className="flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-semibold bg-amber-50 text-amber-700">
                          <Lock className="w-3 h-3" /> Identified
                        </span>
                      )}
                      {survey.isMandatory && (
                        <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-rose-50 text-rose-700">
                          Required
                        </span>
                      )}
                    </div>
                  </div>

                  <h3 className="text-base font-bold text-slate-900 leading-snug">{survey.title}</h3>

                  {survey.description && (
                    <p className="text-xs text-slate-600 line-clamp-2">{survey.description}</p>
                  )}

                  <div className="flex items-center gap-3 text-[11px] text-slate-400 pt-1 flex-wrap">
                    <span className="flex items-center gap-1">
                      <Clock className="w-3.5 h-3.5 text-slate-400" />
                      Closes: {formatDate(survey.closingDate)}
                    </span>
                    {survey.estimatedMinutes && (
                      <span>• ~{survey.estimatedMinutes} mins</span>
                    )}
                    {survey.questionsCount !== undefined && (
                      <span>• {survey.questionsCount} questions</span>
                    )}
                  </div>
                </div>

                {/* Card Action Footer */}
                <div className="pt-3 border-t border-slate-100 flex items-center justify-between gap-2">
                  <div className="text-xs font-semibold">
                    {isCompleted ? (
                      <span className="flex items-center gap-1 text-emerald-600">
                        <CheckCircle2 className="w-4 h-4" /> Submitted
                      </span>
                    ) : isInProgress ? (
                      <span className="flex items-center gap-1 text-amber-600">
                        <Clock className="w-4 h-4" /> In Progress (Draft)
                      </span>
                    ) : isClosed ? (
                      <span className="text-slate-400">Closed</span>
                    ) : (
                      <span className="text-indigo-600 font-bold">Pending Response</span>
                    )}
                  </div>

                  {!isClosed && !isCompleted && (
                    <button
                      onClick={() => setActiveSurveyTakingId(survey.id)}
                      className="flex items-center gap-1.5 px-4 py-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl text-xs font-bold transition-all cursor-pointer shadow-2xs hover:shadow-xs"
                    >
                      <span>{isInProgress ? 'Continue Survey' : 'Start Survey'}</span>
                      <ArrowRight className="w-3.5 h-3.5" />
                    </button>
                  )}

                  {isCompleted && (
                    <span className="text-xs font-medium text-slate-400 italic">
                      Response recorded
                    </span>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Survey Taking Modal */}
      {activeSurveyTakingId && (
        <SurveyTakingModal
          surveyId={activeSurveyTakingId}
          onClose={() => setActiveSurveyTakingId(null)}
          onSubmitSuccess={() => {
            setActiveSurveyTakingId(null);
            fetchMySurveys();
          }}
        />
      )}
    </div>
  );
};
