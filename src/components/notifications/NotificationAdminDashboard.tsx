import React, { useState, useEffect } from 'react';
import {
  Bell,
  Mail,
  Send,
  RefreshCw,
  CheckCircle2,
  AlertTriangle,
  Clock,
  Layers,
  Settings,
  Shield,
  FileText,
  RotateCcw,
  Sparkles,
  Search,
  ExternalLink,
  Edit,
  Eye,
  Globe,
  Cake,
  Calendar,
  Award,
  AlertCircle,
  MessageSquare,
  Megaphone,
  Smartphone,
  Check,
  X,
  Play,
  Save,
  Vote,
  ClipboardCheck,
  Lightbulb,
  CalendarCheck,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext.tsx';
import { useCompany } from '../../context/CompanyContext.tsx';
import { AnnouncementManagementTab } from './AnnouncementManagementTab.tsx';
import { PollManagementTab } from './PollManagementTab.tsx';
import { SurveyManagementTab } from './SurveyManagementTab.tsx';
import { SuggestionManagementTab } from './SuggestionManagementTab.tsx';
import { EventManagementTab } from './EventManagementTab.tsx';
import { formatStatusLabel } from '../../utils/uiLabels.ts';

interface Template {
  id: string;
  templateCode: string;
  templateName: string;
  category: string;
  sourceModule: string;
  eventType: string;
  channel: string;
  language: string;
  subject?: string;
  body: string;
  availableVariablesJson?: string;
  version: number;
  isActive: boolean;
  isMandatory: boolean;
}

interface DeliveryLog {
  id: string;
  channel: string;
  recipient: string;
  status: string;
  attemptCount: number;
  providerMessageId?: string;
  errorMessage?: string;
  sentAt?: string;
  createdAt: string;
}

interface EmailConfig {
  providerType: string;
  smtpHost: string;
  smtpPort: number;
  smtpSecure: boolean;
  smtpUsername: string;
  smtpPassword?: string;
  senderEmail: string;
  senderName: string;
  replyToEmail?: string;
  isActive: boolean;
  hasPassword?: boolean;
}

interface NotificationAdminDashboardProps {
  initialTab?: 'overview' | 'announcements' | 'polls' | 'surveys' | 'suggestions' | 'events' | 'audit' | 'templates' | 'email-config' | 'reminders' | 'roadmap';
}

export const NotificationAdminDashboard: React.FC<NotificationAdminDashboardProps> = ({ initialTab = 'overview' }) => {
  const { authFetch } = useAuth();
  const { selectedCompanyId } = useCompany();

  const [activeTab, setActiveTab] = useState<
    'overview' | 'announcements' | 'polls' | 'surveys' | 'suggestions' | 'events' | 'audit' | 'templates' | 'email-config' | 'reminders' | 'roadmap'
  >(initialTab);

  // Stats
  const [stats, setStats] = useState({
    totalGenerated: 0,
    inAppCount: 0,
    sentCount: 0,
    failedCount: 0,
    queuedCount: 0,
    channels: [] as { channel: string; count: number }[],
  });

  // Delivery Logs
  const [deliveryLogs, setDeliveryLogs] = useState<DeliveryLog[]>([]);
  const [selectedChannelFilter, setSelectedChannelFilter] = useState('ALL');
  const [selectedStatusFilter, setSelectedStatusFilter] = useState('ALL');
  const [retryingLogId, setRetryingLogId] = useState<string | null>(null);

  // Templates
  const [templates, setTemplates] = useState<Template[]>([]);
  const [templateLanguage, setTemplateLanguage] = useState<'EN' | 'UR'>('EN');
  const [selectedModuleFilter, setSelectedModuleFilter] = useState('ALL');
  const [previewModalTemplate, setPreviewModalTemplate] = useState<Template | null>(null);
  const [previewHtml, setPreviewHtml] = useState<string>('');
  const [previewLoading, setPreviewLoading] = useState(false);
  const [editTemplateModal, setEditTemplateModal] = useState<Template | null>(null);
  const [isSavingTemplate, setIsSavingTemplate] = useState(false);

  // Email Config
  const [emailConfig, setEmailConfig] = useState<EmailConfig>({
    providerType: 'SMTP',
    smtpHost: 'smtp.gmail.com',
    smtpPort: 587,
    smtpSecure: false,
    smtpUsername: '',
    smtpPassword: '',
    senderEmail: 'noreply@indushrms.com',
    senderName: 'Indus HRMS Notifications',
    replyToEmail: 'hr@indushrms.com',
    isActive: true,
  });
  const [isSavingConfig, setIsSavingConfig] = useState(false);
  const [configSuccessMsg, setConfigSuccessMsg] = useState<string | null>(null);

  // Test Email
  const [testEmailAddress, setTestEmailAddress] = useState('');
  const [isSendingTest, setIsSendingTest] = useState(false);
  const [testResult, setTestResult] = useState<{
    success: boolean;
    durationMs: number;
    message: string;
    details?: any;
  } | null>(null);

  // Reminders trigger
  const [isRunningReminders, setIsRunningReminders] = useState(false);
  const [remindersResult, setRemindersResult] = useState<any>(null);

  const [loading, setLoading] = useState(false);

  // Fetch Stats & Initial Data
  const loadStats = async () => {
    try {
      const res = await authFetch('/api/notifications/stats');
      if (res.ok) {
        const data = await res.json();
        setStats(data);
      }
    } catch (err) {
      console.warn('Failed to fetch stats:', err);
    }
  };

  const loadLogs = async () => {
    try {
      const q = new URLSearchParams();
      if (selectedChannelFilter !== 'ALL') q.set('channel', selectedChannelFilter);
      if (selectedStatusFilter !== 'ALL') q.set('status', selectedStatusFilter);
      const res = await authFetch(`/api/notifications/delivery-logs?${q.toString()}`);
      if (res.ok) {
        const data = await res.json();
        setDeliveryLogs(data.logs || []);
      }
    } catch (err) {
      console.warn('Failed to load delivery logs:', err);
    }
  };

  const loadTemplates = async () => {
    try {
      const res = await authFetch('/api/notifications/templates');
      if (res.ok) {
        const data = await res.json();
        setTemplates(data.templates || []);
      }
    } catch (err) {
      console.warn('Failed to load templates:', err);
    }
  };

  const loadEmailConfig = async () => {
    try {
      const compParam = selectedCompanyId ? `?companyId=${selectedCompanyId}` : '';
      const res = await authFetch(`/api/notifications/email-config${compParam}`);
      if (res.ok) {
        const data = await res.json();
        setEmailConfig({
          providerType: data.providerType || 'SMTP',
          smtpHost: data.smtpHost || '',
          smtpPort: data.smtpPort || 587,
          smtpSecure: Boolean(data.smtpSecure),
          smtpUsername: data.smtpUsername || '',
          smtpPassword: data.smtpPassword || '',
          senderEmail: data.senderEmail || 'noreply@indushrms.com',
          senderName: data.senderName || 'Indus HRMS Notifications',
          replyToEmail: data.replyToEmail || '',
          isActive: data.isActive !== undefined ? data.isActive : true,
          hasPassword: data.hasPassword,
        });
      }
    } catch (err) {
      console.warn('Failed to load email config:', err);
    }
  };

  useEffect(() => {
    loadStats();
    loadTemplates();
    loadEmailConfig();
    loadLogs();
  }, [selectedCompanyId]);

  useEffect(() => {
    if (activeTab === 'audit') {
      loadLogs();
    }
  }, [selectedChannelFilter, selectedStatusFilter, activeTab]);

  // Handle Save Email Config
  const handleSaveEmailConfig = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      setIsSavingConfig(true);
      setConfigSuccessMsg(null);
      const res = await authFetch('/api/notifications/email-config', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ...emailConfig,
          companyId: selectedCompanyId || null,
        }),
      });

      if (res.ok) {
        setConfigSuccessMsg('SMTP email configuration saved successfully.');
        setTimeout(() => setConfigSuccessMsg(null), 4000);
      }
    } catch (err: any) {
      alert(err.message || 'Failed to save configuration');
    } finally {
      setIsSavingConfig(false);
    }
  };

  // Handle Test Email
  const handleSendTestEmail = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!testEmailAddress || !testEmailAddress.includes('@')) {
      alert('Please enter a valid recipient email address.');
      return;
    }
    try {
      setIsSendingTest(true);
      setTestResult(null);
      const res = await authFetch('/api/notifications/email-config/test', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          targetEmail: testEmailAddress.trim(),
          config: {
            ...emailConfig,
            companyId: selectedCompanyId || null,
          },
        }),
      });
      const data = await res.json();
      setTestResult(data);
      loadStats();
    } catch (err: any) {
      setTestResult({
        success: false,
        durationMs: 0,
        message: err.message || 'Execution error during test dispatch',
      });
    } finally {
      setIsSendingTest(false);
    }
  };

  // Handle Manual Retry for failed log
  const handleRetryLog = async (logId: string) => {
    try {
      setRetryingLogId(logId);
      const res = await authFetch(`/api/notifications/delivery-logs/${logId}/retry`, {
        method: 'POST',
      });
      if (res.ok) {
        await loadLogs();
        await loadStats();
      }
    } catch (err: any) {
      alert(err.message || 'Retry failed');
    } finally {
      setRetryingLogId(null);
    }
  };

  // Handle Run Daily Reminders
  const handleRunDailyReminders = async () => {
    try {
      setIsRunningReminders(true);
      setRemindersResult(null);
      const res = await authFetch('/api/notifications/scheduler/run-daily', {
        method: 'POST',
      });
      if (res.ok) {
        const data = await res.json();
        setRemindersResult(data.results);
        await loadStats();
      }
    } catch (err: any) {
      alert(err.message || 'Failed to run daily reminders');
    } finally {
      setIsRunningReminders(false);
    }
  };

  // Handle Open Preview Modal
  const handleOpenPreview = async (tpl: Template) => {
    setPreviewModalTemplate(tpl);
    setPreviewLoading(true);
    try {
      const res = await authFetch('/api/notifications/templates/preview', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          templateCode: tpl.templateCode,
          language: tpl.language,
        }),
      });
      if (res.ok) {
        const data = await res.json();
        setPreviewHtml(data.htmlPreview);
      }
    } catch (err) {
      console.warn('Failed to load preview:', err);
    } finally {
      setPreviewLoading(false);
    }
  };

  // Handle Save Template Edit
  const handleSaveTemplate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editTemplateModal) return;
    try {
      setIsSavingTemplate(true);
      const res = await authFetch(`/api/notifications/templates/${editTemplateModal.id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          templateName: editTemplateModal.templateName,
          subject: editTemplateModal.subject,
          body: editTemplateModal.body,
          isActive: editTemplateModal.isActive,
          isMandatory: editTemplateModal.isMandatory,
        }),
      });

      if (res.ok) {
        setEditTemplateModal(null);
        await loadTemplates();
      }
    } catch (err: any) {
      alert(err.message || 'Failed to update template');
    } finally {
      setIsSavingTemplate(false);
    }
  };

  const filteredTemplates = templates.filter((t) => {
    const matchLang = t.language === templateLanguage;
    const matchModule = selectedModuleFilter === 'ALL' || t.sourceModule === selectedModuleFilter;
    return matchLang && matchModule;
  });

  return (
    <div className="space-y-6">
      {/* Top Header Card */}
      <div className="bg-white p-6 rounded-2xl border border-slate-200 shadow-xs flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-indigo-600 text-white flex items-center justify-center shadow-xs">
              <Layers className="w-5 h-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h1 className="text-xl font-bold text-slate-900 tracking-tight">
                  Notifications & Communication Center
                </h1>
                <span className="px-2 py-0.5 text-[10px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200 rounded-md">
                  Phase 1 Active
                </span>
              </div>
              <p className="text-xs text-slate-500 mt-0.5">
                Centralized Notification Outbox, Bilingual Templates (EN/UR), SMTP Email Delivery, and Automated Reminders.
              </p>
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => {
              loadStats();
              loadLogs();
              loadTemplates();
            }}
            className="px-3 py-1.5 text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors flex items-center gap-1.5"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            <span>Sync Stats</span>
          </button>
        </div>
      </div>

      {/* Metrics Bar */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3.5">
        <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-2xs">
          <div className="flex items-center justify-between text-slate-500 text-xs font-semibold">
            <span>Total Events</span>
            <Layers className="w-4 h-4 text-slate-400" />
          </div>
          <div className="text-2xl font-bold text-slate-900 mt-2">{stats.totalGenerated}</div>
          <div className="text-[11px] text-slate-400 mt-0.5">Transaction outbox events</div>
        </div>

        <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-2xs">
          <div className="flex items-center justify-between text-slate-500 text-xs font-semibold">
            <span>In-App Delivered</span>
            <Bell className="w-4 h-4 text-indigo-500" />
          </div>
          <div className="text-2xl font-bold text-indigo-600 mt-2">{stats.inAppCount}</div>
          <div className="text-[11px] text-indigo-500 font-medium mt-0.5">Header bell & inboxes</div>
        </div>

        <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-2xs">
          <div className="flex items-center justify-between text-slate-500 text-xs font-semibold">
            <span>Emails Sent</span>
            <Mail className="w-4 h-4 text-emerald-500" />
          </div>
          <div className="text-2xl font-bold text-emerald-600 mt-2">{stats.sentCount}</div>
          <div className="text-[11px] text-emerald-500 font-medium mt-0.5">SMTP delivered</div>
        </div>

        <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-2xs">
          <div className="flex items-center justify-between text-slate-500 text-xs font-semibold">
            <span>Queued Events</span>
            <Clock className="w-4 h-4 text-amber-500" />
          </div>
          <div className="text-2xl font-bold text-amber-600 mt-2">{stats.queuedCount}</div>
          <div className="text-[11px] text-amber-500 font-medium mt-0.5">In-flight / scheduled</div>
        </div>

        <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-2xs">
          <div className="flex items-center justify-between text-slate-500 text-xs font-semibold">
            <span>Failed Deliveries</span>
            <AlertTriangle className="w-4 h-4 text-rose-500" />
          </div>
          <div className="text-2xl font-bold text-rose-600 mt-2">{stats.failedCount}</div>
          <div className="text-[11px] text-rose-500 font-medium mt-0.5">Retry-eligible</div>
        </div>
      </div>

      {/* Main Tabs Navigation */}
      <div className="flex border-b border-slate-200 bg-white rounded-t-xl px-4 pt-2 gap-2 overflow-x-auto text-xs font-semibold">
        {[
          { key: 'overview', label: 'Overview & Status', icon: Layers },
          { key: 'announcements', label: 'Announcements & Notices', icon: Megaphone },
          { key: 'polls', label: 'Polls & Voting', icon: Vote },
          { key: 'surveys', label: 'Employee Surveys', icon: ClipboardCheck },
          { key: 'suggestions', label: 'Suggestion Box', icon: Lightbulb },
          { key: 'events', label: 'Events & Invitations', icon: CalendarCheck },
          { key: 'audit', label: `Delivery Logs (${deliveryLogs.length})`, icon: Clock },
          { key: 'templates', label: `Bilingual Templates (${templates.length})`, icon: Globe },
          { key: 'email-config', label: 'Email Configuration (SMTP)', icon: Mail },
          { key: 'reminders', label: 'Automated Reminders', icon: Cake },
          { key: 'roadmap', label: 'Phases 2-4 Roadmap', icon: Smartphone },
        ].map((tab) => {
          const Icon = tab.icon;
          const isActive = activeTab === tab.key;
          return (
            <button
              key={tab.key}
              onClick={() => setActiveTab(tab.key as any)}
              className={`flex items-center gap-1.5 py-3 px-3.5 border-b-2 transition-all whitespace-nowrap cursor-pointer ${
                isActive
                  ? 'border-indigo-600 text-indigo-600 font-bold'
                  : 'border-transparent text-slate-500 hover:text-slate-800'
              }`}
            >
              <Icon className="w-4 h-4" />
              <span>{tab.label}</span>
            </button>
          );
        })}
      </div>

      {/* TAB 1: OVERVIEW */}
      {activeTab === 'overview' && (
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          {/* Architecture Pipeline Summary */}
          <div className="md:col-span-2 bg-white p-6 rounded-2xl border border-slate-200 shadow-xs space-y-4">
            <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
              <Shield className="w-4 h-4 text-indigo-600" />
              <span>Central Notification Engine Architecture</span>
            </h3>

            <p className="text-xs text-slate-600 leading-relaxed">
              All HRMS business modules (Leave, Workflow Approvals, Attendance, Personnel, Documents) emit events
              into the centralized <span className="font-semibold text-slate-800">notification_events</span> outbox. The notification engine guarantees that business transactions never fail if external communication channels encounter temporary provider outages.
            </p>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-2">
              <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200">
                <div className="text-[11px] font-bold uppercase tracking-wider text-slate-400">Step 1</div>
                <div className="text-xs font-bold text-slate-800 mt-1">Business Event Emission</div>
                <div className="text-[11px] text-slate-500 mt-1">Idempotent event outbox prevents duplicates</div>
              </div>

              <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200">
                <div className="text-[11px] font-bold uppercase tracking-wider text-slate-400">Step 2</div>
                <div className="text-xs font-bold text-slate-800 mt-1">Recipient & Template</div>
                <div className="text-[11px] text-slate-500 mt-1">Resolves hierarchy, preferences & Urdu/English text</div>
              </div>

              <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200">
                <div className="text-[11px] font-bold uppercase tracking-wider text-slate-400">Step 3</div>
                <div className="text-xs font-bold text-slate-800 mt-1">Multi-Channel Delivery</div>
                <div className="text-[11px] text-slate-500 mt-1">Dispatches In-App & SMTP email with retry log</div>
              </div>
            </div>

            {/* Health & Channel Readiness */}
            <div className="pt-4 border-t border-slate-100">
              <h4 className="text-xs font-bold text-slate-800 mb-3">Channel Readiness & Operational Status</h4>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                <div className="p-3 rounded-lg border border-emerald-200 bg-emerald-50/50 flex items-center justify-between">
                  <div>
                    <span className="font-bold text-emerald-900 block">In-App Notifications</span>
                    <span className="text-[11px] text-emerald-700">Header bell, unread count & full inbox</span>
                  </div>
                  <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-emerald-200 text-emerald-900">
                    OPERATIONAL
                  </span>
                </div>

                <div className="p-3 rounded-lg border border-emerald-200 bg-emerald-50/50 flex items-center justify-between">
                  <div>
                    <span className="font-bold text-emerald-900 block">Email Delivery (SMTP)</span>
                    <span className="text-[11px] text-emerald-700">HTML email templates with plain text fallback</span>
                  </div>
                  <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-emerald-200 text-emerald-900">
                    OPERATIONAL
                  </span>
                </div>

                <div className="p-3 rounded-lg border border-slate-200 bg-slate-50 flex items-center justify-between opacity-75">
                  <div>
                    <span className="font-semibold text-slate-700 block">SMS Notifications</span>
                    <span className="text-[11px] text-slate-500">Phase 2 — Unified Adapter Contract</span>
                  </div>
                  <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-slate-200 text-slate-700">
                    PLANNED
                  </span>
                </div>

                <div className="p-3 rounded-lg border border-slate-200 bg-slate-50 flex items-center justify-between opacity-75">
                  <div>
                    <span className="font-semibold text-slate-700 block">WhatsApp Business Platform</span>
                    <span className="text-[11px] text-slate-500">Phase 3 — Cloud API Templates</span>
                  </div>
                  <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-slate-200 text-slate-700">
                    PLANNED
                  </span>
                </div>
              </div>
            </div>
          </div>

          {/* Quick Actions & Scheduler Trigger Card */}
          <div className="bg-white p-6 rounded-2xl border border-slate-200 shadow-xs space-y-4">
            <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
              <Clock className="w-4 h-4 text-indigo-600" />
              <span>Automated Daily Checks</span>
            </h3>

            <p className="text-xs text-slate-500 leading-relaxed">
              The automated notification scheduler evaluates birthdays, work anniversaries, probation end dates, and expiring CNICs/documents every morning in Asia/Karachi timezone.
            </p>

            <button
              type="button"
              onClick={handleRunDailyReminders}
              disabled={isRunningReminders}
              className="w-full py-2.5 px-4 text-xs font-bold text-white bg-indigo-600 hover:bg-indigo-700 rounded-xl transition-colors shadow-2xs flex items-center justify-center gap-2 disabled:opacity-50"
            >
              <Play className={`w-3.5 h-3.5 ${isRunningReminders ? 'animate-spin' : ''}`} />
              <span>{isRunningReminders ? 'Running Reminders...' : 'Run Daily Reminders Now'}</span>
            </button>

            {remindersResult && (
              <div className="p-3.5 bg-emerald-50 border border-emerald-200 rounded-xl text-xs text-emerald-800 space-y-1">
                <div className="font-bold flex items-center gap-1.5 text-emerald-900">
                  <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                  <span>Daily Reminders Executed ({remindersResult.date})</span>
                </div>
                <div className="text-[11px] text-emerald-700 pl-5 space-y-0.5">
                  <div>• Birthdays triggered: {remindersResult.birthdaysTriggered}</div>
                  <div>• Anniversaries triggered: {remindersResult.anniversariesTriggered}</div>
                  <div>• Probations notified: {remindersResult.probationsTriggered}</div>
                  <div>• Expiring documents: {remindersResult.documentsTriggered}</div>
                  <div>• Overdue approvals: {remindersResult.overdueApprovalsTriggered}</div>
                </div>
              </div>
            )}

            <div className="p-3.5 bg-slate-50 rounded-xl border border-slate-200 text-xs space-y-2">
              <span className="font-bold text-slate-700 block">SMTP Diagnostics Status</span>
              <div className="text-[11px] text-slate-600 flex justify-between">
                <span>Active Host:</span>
                <span className="font-mono">{emailConfig.smtpHost || 'Configured'}</span>
              </div>
              <div className="text-[11px] text-slate-600 flex justify-between">
                <span>Port / Security:</span>
                <span className="font-mono">{emailConfig.smtpPort} ({emailConfig.smtpSecure ? 'SSL' : 'TLS/StartTLS'})</span>
              </div>
              <div className="text-[11px] text-slate-600 flex justify-between">
                <span>Sender:</span>
                <span className="truncate max-w-[140px] font-mono">{emailConfig.senderEmail}</span>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* TAB: ANNOUNCEMENTS & NOTICES */}
      {activeTab === 'announcements' && <AnnouncementManagementTab />}

      {/* TAB: POLLS & VOTING */}
      {activeTab === 'polls' && <PollManagementTab />}

      {/* TAB: EMPLOYEE SURVEYS */}
      {activeTab === 'surveys' && <SurveyManagementTab />}

      {/* TAB: SUGGESTION BOX */}
      {activeTab === 'suggestions' && <SuggestionManagementTab />}

      {/* TAB: EVENTS & INVITATIONS */}
      {activeTab === 'events' && <EventManagementTab />}

      {/* TAB 2: DELIVERY AUDIT & RETRIES */}
      {activeTab === 'audit' && (
        <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
          {/* Filter Bar */}
          <div className="p-4 border-b border-slate-200 bg-slate-50 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <select
                value={selectedChannelFilter}
                onChange={(e) => setSelectedChannelFilter(e.target.value)}
                className="px-3 py-1.5 text-xs font-medium border border-slate-200 rounded-lg bg-white"
              >
                <option value="ALL">All Channels</option>
                <option value="IN_APP">In-App</option>
                <option value="EMAIL">Email</option>
                <option value="SMS">SMS</option>
                <option value="WHATSAPP">WhatsApp</option>
              </select>

              <select
                value={selectedStatusFilter}
                onChange={(e) => setSelectedStatusFilter(e.target.value)}
                className="px-3 py-1.5 text-xs font-medium border border-slate-200 rounded-lg bg-white"
              >
                <option value="ALL">All Statuses</option>
                <option value="SENT">Sent</option>
                <option value="DELIVERED">Delivered</option>
                <option value="FAILED">Failed</option>
                <option value="QUEUED">Queued</option>
              </select>
            </div>

            <button
              type="button"
              onClick={loadLogs}
              className="px-3 py-1.5 text-xs font-semibold text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 rounded-lg transition-colors flex items-center gap-1.5"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              <span>Refresh Logs</span>
            </button>
          </div>

          {/* Logs Table */}
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-100 text-slate-700 font-bold uppercase tracking-wider border-b border-slate-200">
                <tr>
                  <th className="px-4 py-3">Timestamp</th>
                  <th className="px-4 py-3">Channel</th>
                  <th className="px-4 py-3">Recipient</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3">Attempts</th>
                  <th className="px-4 py-3">Details / Error</th>
                  <th className="px-4 py-3 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {deliveryLogs.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="px-4 py-12 text-center text-slate-400">
                      No delivery logs recorded yet.
                    </td>
                  </tr>
                ) : (
                  deliveryLogs.map((log) => (
                    <tr key={log.id} className="hover:bg-slate-50/80 transition-colors">
                      <td className="px-4 py-3 font-mono text-slate-500 whitespace-nowrap">
                        {new Date(log.createdAt).toLocaleString('en-GB', {
                          day: 'numeric',
                          month: 'short',
                          hour: '2-digit',
                          minute: '2-digit',
                          second: '2-digit',
                        })}
                      </td>
                      <td className="px-4 py-3 font-semibold">
                        <span
                          className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                            log.channel === 'IN_APP'
                              ? 'bg-indigo-50 text-indigo-700'
                              : 'bg-emerald-50 text-emerald-700'
                          }`}
                        >
                          {log.channel}
                        </span>
                      </td>
                      <td className="px-4 py-3 font-medium text-slate-800 truncate max-w-[200px]">
                        {log.recipient}
                      </td>
                      <td className="px-4 py-3">
                        <span
                          className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                            log.status === 'SENT' || log.status === 'DELIVERED'
                              ? 'bg-emerald-100 text-emerald-800'
                              : log.status === 'FAILED'
                              ? 'bg-rose-100 text-rose-800'
                              : 'bg-amber-100 text-amber-800'
                          }`}
                        >
                          {formatStatusLabel(log.status)}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-slate-600 font-mono">{log.attemptCount} / 3</td>
                      <td className="px-4 py-3 text-slate-600 truncate max-w-[250px]" title={log.errorMessage || log.providerMessageId}>
                        {log.errorMessage ? (
                          <span className="text-rose-600">{log.errorMessage}</span>
                        ) : log.providerMessageId ? (
                          <span className="font-mono text-[11px] text-slate-500">{log.providerMessageId}</span>
                        ) : (
                          '—'
                        )}
                      </td>
                      <td className="px-4 py-3 text-right">
                        {log.status === 'FAILED' && (
                          <button
                            type="button"
                            onClick={() => handleRetryLog(log.id)}
                            disabled={retryingLogId === log.id}
                            className="px-2.5 py-1 text-[11px] font-semibold text-rose-700 hover:text-white bg-rose-50 hover:bg-rose-600 border border-rose-200 rounded transition-colors inline-flex items-center gap-1"
                          >
                            <RotateCcw className={`w-3 h-3 ${retryingLogId === log.id ? 'animate-spin' : ''}`} />
                            <span>Retry</span>
                          </button>
                        )}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* TAB 3: BILINGUAL TEMPLATES (EN / UR) */}
      {activeTab === 'templates' && (
        <div className="space-y-4">
          <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-xs flex flex-wrap items-center justify-between gap-3">
            {/* Language Toggle */}
            <div className="flex bg-slate-100 p-1 rounded-lg text-xs font-semibold">
              <button
                type="button"
                onClick={() => setTemplateLanguage('EN')}
                className={`px-3.5 py-1.5 rounded-md transition-all flex items-center gap-1.5 ${
                  templateLanguage === 'EN' ? 'bg-white text-slate-900 shadow-2xs font-bold' : 'text-slate-600'
                }`}
              >
                <span>🇬🇧 English Templates</span>
              </button>
              <button
                type="button"
                onClick={() => setTemplateLanguage('UR')}
                className={`px-3.5 py-1.5 rounded-md transition-all flex items-center gap-1.5 ${
                  templateLanguage === 'UR' ? 'bg-white text-slate-900 shadow-2xs font-bold' : 'text-slate-600'
                }`}
              >
                <span>🇵🇰 اردو ٹیمپلیٹس (Urdu)</span>
              </button>
            </div>

            {/* Module Filter */}
            <div className="flex items-center gap-2">
              <select
                value={selectedModuleFilter}
                onChange={(e) => setSelectedModuleFilter(e.target.value)}
                className="px-3 py-1.5 text-xs font-medium border border-slate-200 rounded-lg bg-white"
              >
                <option value="ALL">All HRMS Modules</option>
                <option value="LEAVE">Leave Management</option>
                <option value="WORKFLOW">Workflow & Approvals</option>
                <option value="ATTENDANCE">Attendance & Time</option>
                <option value="PERSONNEL">Personnel & Employment</option>
                <option value="DOCUMENTS">Documents & Expiries</option>
              </select>
            </div>
          </div>

          {/* Templates Grid */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {filteredTemplates.map((tpl) => (
              <div
                key={tpl.id}
                className="bg-white p-5 rounded-2xl border border-slate-200 shadow-xs hover:border-indigo-300 transition-all flex flex-col justify-between"
              >
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono text-[11px] font-bold text-indigo-700 bg-indigo-50 px-2 py-0.5 rounded">
                      {tpl.templateCode}
                    </span>
                    <div className="flex items-center gap-1.5">
                      {tpl.isMandatory && (
                        <span className="text-[10px] font-bold text-amber-700 bg-amber-50 border border-amber-200 px-1.5 py-0.2 rounded">
                          Mandatory
                        </span>
                      )}
                      <span className="text-[10px] text-slate-400 font-mono">v{tpl.version}</span>
                    </div>
                  </div>

                  <h3 className="text-sm font-bold text-slate-800 mt-2.5">{tpl.templateName}</h3>
                  <div className="text-xs font-semibold text-slate-600 mt-1 line-clamp-1">
                    Subject: {tpl.subject || '—'}
                  </div>

                  <div
                    className={`mt-2.5 p-3 rounded-lg bg-slate-50 border border-slate-100 text-xs text-slate-700 leading-relaxed line-clamp-3 whitespace-pre-line ${
                      tpl.language === 'UR' ? 'font-serif text-right text-sm' : ''
                    }`}
                  >
                    {tpl.body}
                  </div>
                </div>

                <div className="flex items-center justify-between pt-4 mt-4 border-t border-slate-100">
                  <div className="text-[11px] text-slate-400">
                    Category: <span className="font-medium text-slate-600">{formatStatusLabel(tpl.category)}</span>
                  </div>

                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => handleOpenPreview(tpl)}
                      className="px-2.5 py-1 text-xs font-semibold text-indigo-600 bg-indigo-50 hover:bg-indigo-100 rounded-lg transition-colors flex items-center gap-1"
                    >
                      <Eye className="w-3.5 h-3.5" />
                      <span>Preview</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => setEditTemplateModal(tpl)}
                      className="px-2.5 py-1 text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors flex items-center gap-1"
                    >
                      <Edit className="w-3.5 h-3.5" />
                      <span>Edit</span>
                    </button>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* TAB 4: EMAIL CONFIGURATION (SMTP) */}
      {activeTab === 'email-config' && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          {/* SMTP Configuration Form */}
          <div className="lg:col-span-2 bg-white p-6 rounded-2xl border border-slate-200 shadow-xs">
            <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2 mb-1">
              <Mail className="w-4 h-4 text-indigo-600" />
              <span>SMTP Provider Settings</span>
            </h3>
            <p className="text-xs text-slate-500 mb-5">
              Configure reliable corporate SMTP credentials for outbound notifications, employee announcements, and approval alerts.
            </p>

            {configSuccessMsg && (
              <div className="mb-4 p-3 bg-emerald-50 border border-emerald-200 text-emerald-800 rounded-xl text-xs font-medium flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                <span>{configSuccessMsg}</span>
              </div>
            )}

            <form onSubmit={handleSaveEmailConfig} className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div className="sm:col-span-2">
                  <label className="block text-xs font-semibold uppercase tracking-wider text-slate-600 mb-1">
                    SMTP Host / Server *
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. smtp.gmail.com or mail.company.com"
                    value={emailConfig.smtpHost}
                    onChange={(e) => setEmailConfig({ ...emailConfig, smtpHost: e.target.value })}
                    className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg focus:ring-2 focus:ring-indigo-500 font-mono"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold uppercase tracking-wider text-slate-600 mb-1">
                    SMTP Port *
                  </label>
                  <input
                    type="number"
                    required
                    placeholder="587"
                    value={emailConfig.smtpPort}
                    onChange={(e) => setEmailConfig({ ...emailConfig, smtpPort: parseInt(e.target.value, 10) || 587 })}
                    className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg focus:ring-2 focus:ring-indigo-500 font-mono"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold uppercase tracking-wider text-slate-600 mb-1">
                    SMTP Username / Login *
                  </label>
                  <input
                    type="text"
                    placeholder="notifications@indushrms.com"
                    value={emailConfig.smtpUsername}
                    onChange={(e) => setEmailConfig({ ...emailConfig, smtpUsername: e.target.value })}
                    className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg focus:ring-2 focus:ring-indigo-500 font-mono"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold uppercase tracking-wider text-slate-600 mb-1">
                    SMTP Password / App Secret
                  </label>
                  <input
                    type="password"
                    placeholder={emailConfig.hasPassword ? '•••••••••••• (Leave blank to keep existing)' : 'Enter password'}
                    value={emailConfig.smtpPassword || ''}
                    onChange={(e) => setEmailConfig({ ...emailConfig, smtpPassword: e.target.value })}
                    className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg focus:ring-2 focus:ring-indigo-500 font-mono"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold uppercase tracking-wider text-slate-600 mb-1">
                    Sender Email Address *
                  </label>
                  <input
                    type="email"
                    required
                    placeholder="noreply@indushrms.com"
                    value={emailConfig.senderEmail}
                    onChange={(e) => setEmailConfig({ ...emailConfig, senderEmail: e.target.value })}
                    className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg focus:ring-2 focus:ring-indigo-500"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold uppercase tracking-wider text-slate-600 mb-1">
                    Sender Display Name *
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="Indus HRMS Notifications"
                    value={emailConfig.senderName}
                    onChange={(e) => setEmailConfig({ ...emailConfig, senderName: e.target.value })}
                    className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg focus:ring-2 focus:ring-indigo-500"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 items-center">
                <div>
                  <label className="block text-xs font-semibold uppercase tracking-wider text-slate-600 mb-1">
                    Reply-To Email (Optional)
                  </label>
                  <input
                    type="email"
                    placeholder="hr@indushrms.com"
                    value={emailConfig.replyToEmail || ''}
                    onChange={(e) => setEmailConfig({ ...emailConfig, replyToEmail: e.target.value })}
                    className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg focus:ring-2 focus:ring-indigo-500"
                  />
                </div>

                <div className="pt-5">
                  <label className="flex items-center gap-2 cursor-pointer text-xs font-semibold text-slate-700">
                    <input
                      type="checkbox"
                      checked={emailConfig.smtpSecure}
                      onChange={(e) => setEmailConfig({ ...emailConfig, smtpSecure: e.target.checked })}
                      className="rounded text-indigo-600 focus:ring-indigo-500 w-4 h-4"
                    />
                    <span>Use SSL/TLS Security (Port 465)</span>
                  </label>
                </div>
              </div>

              <div className="pt-4 border-t border-slate-100 flex justify-end">
                <button
                  type="submit"
                  disabled={isSavingConfig}
                  className="px-5 py-2.5 text-xs font-bold text-white bg-indigo-600 hover:bg-indigo-700 rounded-xl transition-colors shadow-2xs flex items-center gap-2 disabled:opacity-50"
                >
                  <Save className="w-4 h-4" />
                  <span>{isSavingConfig ? 'Saving...' : 'Save Configuration'}</span>
                </button>
              </div>
            </form>
          </div>

          {/* Test Email Dispatch Panel */}
          <div className="bg-white p-6 rounded-2xl border border-slate-200 shadow-xs space-y-4">
            <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
              <Send className="w-4 h-4 text-emerald-600" />
              <span>Send Test Email</span>
            </h3>
            <p className="text-xs text-slate-500 leading-relaxed">
              Verify live SMTP connectivity, TLS handshake, and template delivery by sending a sample test notification.
            </p>

            <form onSubmit={handleSendTestEmail} className="space-y-3">
              <div>
                <label className="block text-xs font-semibold uppercase tracking-wider text-slate-600 mb-1">
                  Recipient Test Address *
                </label>
                <input
                  type="email"
                  required
                  placeholder="admin@company.com"
                  value={testEmailAddress}
                  onChange={(e) => setTestEmailAddress(e.target.value)}
                  className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg focus:ring-2 focus:ring-emerald-500"
                />
              </div>

              <button
                type="submit"
                disabled={isSendingTest}
                className="w-full py-2.5 px-4 text-xs font-bold text-white bg-emerald-600 hover:bg-emerald-700 rounded-xl transition-colors shadow-2xs flex items-center justify-center gap-2 disabled:opacity-50"
              >
                <Send className={`w-3.5 h-3.5 ${isSendingTest ? 'animate-spin' : ''}`} />
                <span>{isSendingTest ? 'Testing Connection...' : 'Send Test Notification'}</span>
              </button>
            </form>

            {testResult && (
              <div
                className={`p-3.5 rounded-xl border text-xs space-y-1 ${
                  testResult.success
                    ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                    : 'bg-rose-50 border-rose-200 text-rose-900'
                }`}
              >
                <div className="font-bold flex items-center gap-1.5">
                  {testResult.success ? (
                    <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                  ) : (
                    <AlertCircle className="w-4 h-4 text-rose-600" />
                  )}
                  <span>{testResult.success ? 'SMTP Handshake Verified' : 'SMTP Connection Failed'}</span>
                </div>
                <p className="text-[11px] leading-relaxed pl-5">{testResult.message}</p>
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 5: AUTOMATED REMINDERS */}
      {activeTab === 'reminders' && (
        <div className="space-y-6">
          <div className="bg-white p-6 rounded-2xl border border-slate-200 shadow-xs flex flex-col md:flex-row md:items-center justify-between gap-4">
            <div>
              <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                <Cake className="w-4 h-4 text-pink-600" />
                <span>Automated HR Milestone & Expiry Reminders</span>
              </h3>
              <p className="text-xs text-slate-500 mt-1">
                Scheduled daily jobs monitor verified employee records and trigger timely notifications without manual intervention.
              </p>
            </div>

            <button
              type="button"
              onClick={handleRunDailyReminders}
              disabled={isRunningReminders}
              className="px-4 py-2 text-xs font-bold text-white bg-indigo-600 hover:bg-indigo-700 rounded-xl transition-colors shadow-2xs flex items-center gap-2 self-start md:self-center disabled:opacity-50"
            >
              <Play className={`w-3.5 h-3.5 ${isRunningReminders ? 'animate-spin' : ''}`} />
              <span>{isRunningReminders ? 'Processing...' : 'Run Scheduled Check Now'}</span>
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {/* 1. Birthday */}
            <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-xs space-y-3">
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-lg bg-pink-50 text-pink-600 flex items-center justify-center">
                  <Cake className="w-4 h-4" />
                </div>
                <div>
                  <h4 className="text-xs font-bold text-slate-900">Birthday Greetings</h4>
                  <span className="text-[10px] text-slate-400">Verified Date of Birth</span>
                </div>
              </div>
              <p className="text-xs text-slate-600 leading-relaxed">
                Automated bilingual birthday greeting sent to employees on their birthday with optional copy to HR. Handles Feb 29 in non-leap years.
              </p>
              <div className="pt-2 border-t border-slate-100 text-[11px] font-semibold text-emerald-700 flex items-center gap-1">
                <Check className="w-3.5 h-3.5" />
                <span>Active • Idempotent Year Guard</span>
              </div>
            </div>

            {/* 2. Work Anniversary */}
            <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-xs space-y-3">
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-lg bg-amber-50 text-amber-600 flex items-center justify-center">
                  <Award className="w-4 h-4" />
                </div>
                <div>
                  <h4 className="text-xs font-bold text-slate-900">Work Anniversaries</h4>
                  <span className="text-[10px] text-slate-400">Verified Joining Date</span>
                </div>
              </div>
              <p className="text-xs text-slate-600 leading-relaxed">
                Celebrates 1-year, 5-year, 10-year, and annual milestones recognizing dedication and loyalty with customized corporate message.
              </p>
              <div className="pt-2 border-t border-slate-100 text-[11px] font-semibold text-emerald-700 flex items-center gap-1">
                <Check className="w-3.5 h-3.5" />
                <span>Active • Milestone Intervals</span>
              </div>
            </div>

            {/* 3. Probation Expiry */}
            <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-xs space-y-3">
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-lg bg-indigo-50 text-indigo-600 flex items-center justify-center">
                  <Clock className="w-4 h-4" />
                </div>
                <div>
                  <h4 className="text-xs font-bold text-slate-900">Probation Expiry Alerts</h4>
                  <span className="text-[10px] text-slate-400">30, 15, 7, 0 days window</span>
                </div>
              </div>
              <p className="text-xs text-slate-600 leading-relaxed">
                Notifies reporting managers and HR ahead of probation end dates to conduct mandatory appraisal without automatic confirmation.
              </p>
              <div className="pt-2 border-t border-slate-100 text-[11px] font-semibold text-emerald-700 flex items-center gap-1">
                <Check className="w-3.5 h-3.5" />
                <span>Active • Manager Resolution</span>
              </div>
            </div>

            {/* 4. Document Expiry */}
            <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-xs space-y-3">
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-lg bg-blue-50 text-blue-600 flex items-center justify-center">
                  <FileText className="w-4 h-4" />
                </div>
                <div>
                  <h4 className="text-xs font-bold text-slate-900">Document Expiry Alerts</h4>
                  <span className="text-[10px] text-slate-400">CNIC, Licences, Contracts</span>
                </div>
              </div>
              <p className="text-xs text-slate-600 leading-relaxed">
                Monitors valid verified digital documents and reminds employees to upload renewal copies before legal compliance lapses.
              </p>
              <div className="pt-2 border-t border-slate-100 text-[11px] font-semibold text-emerald-700 flex items-center gap-1">
                <Check className="w-3.5 h-3.5" />
                <span>Active • Document Digital Records</span>
              </div>
            </div>

            {/* 5. SLA Approval Reminders */}
            <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-xs space-y-3">
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-lg bg-rose-50 text-rose-600 flex items-center justify-center">
                  <AlertCircle className="w-4 h-4" />
                </div>
                <div>
                  <h4 className="text-xs font-bold text-slate-900">Overdue SLA Approvals</h4>
                  <span className="text-[10px] text-slate-400">Universal Workflow Engine</span>
                </div>
              </div>
              <p className="text-xs text-slate-600 leading-relaxed">
                Detects pending leave, loan, and requisition requests exceeding configured tier SLA windows and issues urgent approver alerts.
              </p>
              <div className="pt-2 border-t border-slate-100 text-[11px] font-semibold text-emerald-700 flex items-center gap-1">
                <Check className="w-3.5 h-3.5" />
                <span>Active • SLA Integration</span>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* TAB 6: ROADMAP (PHASES 2 - 4) */}
      {activeTab === 'roadmap' && (
        <div className="bg-white p-6 rounded-2xl border border-slate-200 shadow-xs space-y-6">
          <div>
            <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
              <Smartphone className="w-4 h-4 text-indigo-600" />
              <span>Multi-Channel Communication Roadmap & Adapter Contracts</span>
            </h3>
            <p className="text-xs text-slate-500 mt-1">
              Per architectural governance rules, all future communication channels reuse the same centralized event outbox, recipient resolution, and template engine.
            </p>
          </div>

          <div className="space-y-4">
            {/* Phase 2: SMS */}
            <div className="p-4 rounded-xl border border-slate-200 bg-slate-50 space-y-2">
              <div className="flex items-center justify-between">
                <span className="font-bold text-xs text-slate-900">Phase 2: SMS Notifications</span>
                <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-slate-200 text-slate-700">
                  INACTIVE / PREPARED CONTRACT
                </span>
              </div>
              <p className="text-xs text-slate-600 leading-relaxed">
                Supports verified Pakistani (+92) and international mobile formats from Employee Master. Unicode SMS templates for English and Urdu with character count validation.
              </p>
              <div className="font-mono text-[11px] text-slate-500 bg-white p-2.5 rounded border border-slate-200">
                interface SmsProviderAdapter &#123; sendSms(to: string, message: string, lang: 'EN'|'UR'): Promise&lt;SmsResult&gt;; &#125;
              </div>
            </div>

            {/* Phase 3: WhatsApp */}
            <div className="p-4 rounded-xl border border-slate-200 bg-slate-50 space-y-2">
              <div className="flex items-center justify-between">
                <span className="font-bold text-xs text-slate-900">Phase 3: WhatsApp Official Business Platform</span>
                <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-slate-200 text-slate-700">
                  INACTIVE / PREPARED CONTRACT
                </span>
              </div>
              <p className="text-xs text-slate-600 leading-relaxed">
                Connects to the official Meta Cloud API using pre-approved WhatsApp templates for leave confirmations, salary slip links, and attendance alerts with secure authentication.
              </p>
              <div className="font-mono text-[11px] text-slate-500 bg-white p-2.5 rounded border border-slate-200">
                interface WhatsAppCloudAdapter &#123; sendTemplate(phoneNumber: string, templateName: string, components: any[]): Promise&lt;WaResult&gt;; &#125;
              </div>
            </div>

            {/* Phase 4: Mobile Push */}
            <div className="p-4 rounded-xl border border-slate-200 bg-slate-50 space-y-2">
              <div className="flex items-center justify-between">
                <span className="font-bold text-xs text-slate-900">Phase 4: Mobile Push Notifications (Android Attendance App)</span>
                <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-slate-200 text-slate-700">
                  INACTIVE / PREPARED CONTRACT
                </span>
              </div>
              <p className="text-xs text-slate-600 leading-relaxed">
                Integrates with FCM / Push tokens registered by the company's future Android Attendance App. Delivers pre-shift reminders, punch confirmations, and urgent notices.
              </p>
              <div className="font-mono text-[11px] text-slate-500 bg-white p-2.5 rounded border border-slate-200">
                interface PushNotificationAdapter &#123; sendPush(deviceToken: string, title: string, body: string, data: any): Promise&lt;PushResult&gt;; &#125;
              </div>
            </div>
          </div>
        </div>
      )}

      {/* TEMPLATE PREVIEW MODAL */}
      {previewModalTemplate && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-2xs">
          <div className="bg-white rounded-2xl max-w-2xl w-full max-h-[90vh] flex flex-col shadow-2xl border border-slate-200 overflow-hidden">
            <div className="px-6 py-4 bg-slate-900 text-white flex items-center justify-between">
              <div>
                <h3 className="font-bold text-sm flex items-center gap-2">
                  <span>Template Preview</span>
                  <span className="font-mono text-xs text-indigo-300">({previewModalTemplate.templateCode})</span>
                </h3>
                <span className="text-xs text-slate-400">Language: {previewModalTemplate.language === 'UR' ? 'Urdu (اردو)' : 'English'}</span>
              </div>
              <button
                type="button"
                onClick={() => setPreviewModalTemplate(null)}
                className="text-slate-400 hover:text-white p-1 rounded transition-colors"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-6 overflow-y-auto flex-1 bg-slate-100">
              {previewLoading ? (
                <div className="py-12 text-center text-xs text-slate-500">
                  <RefreshCw className="w-5 h-5 animate-spin mx-auto text-indigo-600 mb-2" />
                  <span>Generating interpolated preview...</span>
                </div>
              ) : (
                <div
                  className="bg-white rounded-xl shadow-xs overflow-hidden border border-slate-200"
                  dangerouslySetInnerHTML={{ __html: previewHtml }}
                />
              )}
            </div>

            <div className="px-6 py-3 bg-white border-t border-slate-200 flex justify-end">
              <button
                type="button"
                onClick={() => setPreviewModalTemplate(null)}
                className="px-4 py-2 text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors"
              >
                Close Preview
              </button>
            </div>
          </div>
        </div>
      )}

      {/* TEMPLATE EDIT MODAL */}
      {editTemplateModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-2xs">
          <div className="bg-white rounded-2xl max-w-xl w-full shadow-2xl border border-slate-200 overflow-hidden">
            <div className="px-6 py-4 bg-slate-900 text-white flex items-center justify-between">
              <div>
                <h3 className="font-bold text-sm">Edit Notification Template</h3>
                <span className="text-xs text-indigo-300 font-mono">{editTemplateModal.templateCode} ({editTemplateModal.language})</span>
              </div>
              <button
                type="button"
                onClick={() => setEditTemplateModal(null)}
                className="text-slate-400 hover:text-white p-1 rounded"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSaveTemplate} className="p-6 space-y-4">
              <div>
                <label className="block text-xs font-semibold uppercase tracking-wider text-slate-600 mb-1">
                  Template Name *
                </label>
                <input
                  type="text"
                  required
                  value={editTemplateModal.templateName}
                  onChange={(e) => setEditTemplateModal({ ...editTemplateModal, templateName: e.target.value })}
                  className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg focus:ring-2 focus:ring-indigo-500 font-semibold"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold uppercase tracking-wider text-slate-600 mb-1">
                  Email Subject / Headline
                </label>
                <input
                  type="text"
                  value={editTemplateModal.subject || ''}
                  onChange={(e) => setEditTemplateModal({ ...editTemplateModal, subject: e.target.value })}
                  className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg focus:ring-2 focus:ring-indigo-500"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold uppercase tracking-wider text-slate-600 mb-1">
                  Message Body ({editTemplateModal.language === 'UR' ? 'اردو متن' : 'English Text'}) *
                </label>
                <textarea
                  required
                  rows={6}
                  value={editTemplateModal.body}
                  onChange={(e) => setEditTemplateModal({ ...editTemplateModal, body: e.target.value })}
                  className={`w-full px-3 py-2 text-xs border border-slate-300 rounded-lg focus:ring-2 focus:ring-indigo-500 leading-relaxed ${
                    editTemplateModal.language === 'UR' ? 'font-serif text-right text-sm' : ''
                  }`}
                />
              </div>

              <div className="flex items-center gap-4 pt-2">
                <label className="flex items-center gap-2 cursor-pointer text-xs font-semibold text-slate-700">
                  <input
                    type="checkbox"
                    checked={editTemplateModal.isActive}
                    onChange={(e) => setEditTemplateModal({ ...editTemplateModal, isActive: e.target.checked })}
                    className="rounded text-indigo-600 focus:ring-indigo-500 w-4 h-4"
                  />
                  <span>Active Template</span>
                </label>

                <label className="flex items-center gap-2 cursor-pointer text-xs font-semibold text-slate-700">
                  <input
                    type="checkbox"
                    checked={editTemplateModal.isMandatory}
                    onChange={(e) => setEditTemplateModal({ ...editTemplateModal, isMandatory: e.target.checked })}
                    className="rounded text-indigo-600 focus:ring-indigo-500 w-4 h-4"
                  />
                  <span>Mandatory Delivery (Cannot be opted out)</span>
                </label>
              </div>

              <div className="pt-4 border-t border-slate-100 flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setEditTemplateModal(null)}
                  className="px-4 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-100 rounded-lg transition-colors"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSavingTemplate}
                  className="px-4 py-2 text-xs font-bold text-white bg-indigo-600 hover:bg-indigo-700 rounded-lg transition-colors shadow-2xs disabled:opacity-50"
                >
                  {isSavingTemplate ? 'Saving...' : 'Save Template'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
