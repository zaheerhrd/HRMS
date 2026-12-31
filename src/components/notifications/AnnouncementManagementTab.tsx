import React, { useState, useEffect } from 'react';
import {
  Megaphone,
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
  Upload,
  Check,
  X,
  History,
  Send,
  Archive,
  ChevronRight,
  ShieldAlert,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext.tsx';
import { useCompany } from '../../context/CompanyContext.tsx';
import { AnnouncementItem, AnnouncementReaderModal } from './AnnouncementReaderModal.tsx';
import { formatDate } from '../../utils/dateUtils.ts';
import { formatStatusLabel } from '../../utils/uiLabels.ts';

interface KpiData {
  totalAnnouncements: number;
  draftCount: number;
  scheduledCount: number;
  publishedCount: number;
  expiredCount?: number;
  archivedCount: number;
  urgentCount: number;
  importantCount: number;
  totalRecipients: number;
  totalRead: number;
  totalAcknowledged: number;
  pendingAcknowledgements: number;
}

interface AcknowledgementRow {
  id: string;
  employeeId: string;
  employeeCode: string;
  fullName: string;
  email?: string;
  companyName?: string;
  departmentName?: string;
  designationName?: string;
  locationName?: string;
  isRead: boolean;
  readAt?: string | null;
  isAcknowledged: boolean;
  acknowledgedAt?: string | null;
  acknowledgementNotes?: string | null;
}

interface RevisionItem {
  id: string;
  version: number;
  title: string;
  description: string;
  changeSummary?: string | null;
  changedBy?: string | null;
  changerName?: string | null;
  createdAt: string;
}

export const AnnouncementManagementTab: React.FC = () => {
  const { authFetch } = useAuth();
  const { selectedCompanyId } = useCompany();

  // State
  const [announcements, setAnnouncements] = useState<AnnouncementItem[]>([]);
  const [kpis, setKpis] = useState<KpiData>({
    totalAnnouncements: 0,
    draftCount: 0,
    scheduledCount: 0,
    publishedCount: 0,
    archivedCount: 0,
    urgentCount: 0,
    importantCount: 0,
    totalRecipients: 0,
    totalRead: 0,
    totalAcknowledged: 0,
    pendingAcknowledgements: 0,
  });

  const [loading, setLoading] = useState(false);
  const [selectedStatusFilter, setSelectedStatusFilter] = useState<string>('ALL');
  const [selectedCategoryFilter, setSelectedCategoryFilter] = useState<string>('ALL');
  const [selectedPriorityFilter, setSelectedPriorityFilter] = useState<string>('ALL');
  const [searchQuery, setSearchQuery] = useState<string>('');

  // Organization Master Options for Targeting
  const [companiesList, setCompaniesList] = useState<{ id: string; companyName: string }[]>([]);
  const [departmentsList, setDepartmentsList] = useState<{ id: string; departmentName: string }[]>([]);
  const [locationsList, setLocationsList] = useState<{ id: string; locationName: string }[]>([]);
  const [designationsList, setDesignationsList] = useState<{ id: string; designationName: string }[]>([]);
  const [employeesList, setEmployeesList] = useState<{ id: string; fullName: string; employeeId: string; departmentName?: string }[]>([]);

  // Create / Edit Modal State
  const [isEditorOpen, setIsEditorOpen] = useState(false);
  const [editingAnnouncementId, setEditingAnnouncementId] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);
  const [editorError, setEditorError] = useState<string | null>(null);

  // Form Fields
  const [formTitle, setFormTitle] = useState('');
  const [formCategory, setFormCategory] = useState('PUBLIC_HOLIDAYS');
  const [formPriority, setFormPriority] = useState<'NORMAL' | 'IMPORTANT' | 'URGENT'>('NORMAL');
  const [formLanguage, setFormLanguage] = useState<'EN' | 'UR' | 'BOTH'>('EN');
  const [formDescription, setFormDescription] = useState('');
  const [formDescriptionUrdu, setFormDescriptionUrdu] = useState('');
  const [formPublishedAt, setFormPublishedAt] = useState('');
  const [formScheduledAt, setFormScheduledAt] = useState('');
  const [formExpiresAt, setFormExpiresAt] = useState('');
  const [formAcknowledgementRequired, setFormAcknowledgementRequired] = useState(false);
  const [formStatus, setFormStatus] = useState<'DRAFT' | 'SCHEDULED' | 'PUBLISHED'>('PUBLISHED');
  const [formChangeSummary, setFormChangeSummary] = useState('');

  // Targeting Fields
  const [formTargetType, setFormTargetType] = useState<'ALL' | 'MANAGEMENT' | 'CUSTOM'>('ALL');
  const [selectedTargetCompanies, setSelectedTargetCompanies] = useState<string[]>([]);
  const [selectedTargetLocations, setSelectedTargetLocations] = useState<string[]>([]);
  const [selectedTargetDepartments, setSelectedTargetDepartments] = useState<string[]>([]);
  const [selectedTargetDesignations, setSelectedTargetDesignations] = useState<string[]>([]);
  const [selectedTargetEmployees, setSelectedTargetEmployees] = useState<string[]>([]);

  // Attachment
  const [formAttachmentUrl, setFormAttachmentUrl] = useState<string | null>(null);
  const [formAttachmentName, setFormAttachmentName] = useState<string | null>(null);
  const [formAttachmentSize, setFormAttachmentSize] = useState<number | null>(null);
  const [formAttachmentType, setFormAttachmentType] = useState<string | null>(null);
  const [isUploadingFile, setIsUploadingFile] = useState(false);
  const [isSendingReminder, setIsSendingReminder] = useState(false);

  // Acknowledgement Report Modal State
  const [isReportOpen, setIsReportOpen] = useState(false);
  const [reportAnnouncement, setReportAnnouncement] = useState<AnnouncementItem | null>(null);
  const [reportRows, setReportRows] = useState<AcknowledgementRow[]>([]);
  const [reportSummary, setReportSummary] = useState({
    totalTargeted: 0,
    totalRead: 0,
    totalAcknowledged: 0,
    pendingAcknowledgement: 0,
    readRatePercent: 0,
    ackRatePercent: 0,
  });
  const [reportFilterStatus, setReportFilterStatus] = useState('ALL');
  const [reportSearch, setReportSearch] = useState('');
  const [loadingReport, setLoadingReport] = useState(false);

  // Revision History Modal State
  const [isHistoryOpen, setIsHistoryOpen] = useState(false);
  const [historyAnnouncement, setHistoryAnnouncement] = useState<AnnouncementItem | null>(null);
  const [revisionsList, setRevisionsList] = useState<RevisionItem[]>([]);

  // Preview Reader Modal State
  const [previewItem, setPreviewItem] = useState<AnnouncementItem | null>(null);
  const [isPreviewOpen, setIsPreviewOpen] = useState(false);

  // Fetch announcements list and KPI metrics
  const loadAnnouncements = async () => {
    try {
      setLoading(true);
      const q = new URLSearchParams();
      q.set('view', 'admin');
      q.set('limit', '100');
      if (selectedStatusFilter !== 'ALL') q.set('status', selectedStatusFilter);
      if (selectedCategoryFilter !== 'ALL') q.set('category', selectedCategoryFilter);
      if (selectedPriorityFilter !== 'ALL') q.set('priority', selectedPriorityFilter);
      if (searchQuery.trim()) q.set('search', searchQuery.trim());
      if (selectedCompanyId && selectedCompanyId !== 'ALL') q.set('companyId', selectedCompanyId);

      const res = await authFetch(`/api/announcements?${q.toString()}`);
      if (res.ok) {
        const data = await res.json();
        setAnnouncements(data.announcements || []);
      }
    } catch (err) {
      console.warn('Failed to load announcements:', err);
    } finally {
      setLoading(false);
    }
  };

  const loadKpis = async () => {
    try {
      const q = selectedCompanyId && selectedCompanyId !== 'ALL' ? `?companyId=${selectedCompanyId}` : '';
      const res = await authFetch(`/api/announcements/kpis${q}`);
      if (res.ok) {
        const data = await res.json();
        setKpis(data);
      }
    } catch (err) {
      console.warn('Failed to load KPIs:', err);
    }
  };

  // Load organization targeting master data
  const loadTargetingMasters = async () => {
    try {
      const [compRes, deptRes, locRes, desigRes, empRes] = await Promise.all([
        authFetch('/api/companies'),
        authFetch('/api/departments'),
        authFetch('/api/locations'),
        authFetch('/api/designations'),
        authFetch('/api/employees?status=ACTIVE&limit=500'),
      ]);

      if (compRes.ok) {
        const data = await compRes.json();
        setCompaniesList(data.companies || data || []);
      }
      if (deptRes.ok) {
        const data = await deptRes.json();
        setDepartmentsList(data.departments || data || []);
      }
      if (locRes.ok) {
        const data = await locRes.json();
        setLocationsList(data.locations || data || []);
      }
      if (desigRes.ok) {
        const data = await desigRes.json();
        setDesignationsList(data.designations || data || []);
      }
      if (empRes && empRes.ok) {
        const data = await empRes.json();
        setEmployeesList(data.employees || data || []);
      }
    } catch (err) {
      console.warn('Failed to load targeting masters:', err);
    }
  };

  useEffect(() => {
    loadAnnouncements();
    loadKpis();
    loadTargetingMasters();
  }, [selectedStatusFilter, selectedCategoryFilter, selectedPriorityFilter, selectedCompanyId]);

  // Handle open creation modal
  const handleOpenCreateModal = () => {
    setEditingAnnouncementId(null);
    setFormTitle('');
    setFormCategory('PUBLIC_HOLIDAYS');
    setFormPriority('NORMAL');
    setFormLanguage('EN');
    setFormDescription('');
    setFormDescriptionUrdu('');
    setFormPublishedAt(new Date().toISOString().slice(0, 16));
    setFormScheduledAt('');
    setFormExpiresAt('');
    setFormAcknowledgementRequired(false);
    setFormStatus('PUBLISHED');
    setFormChangeSummary('');
    setFormTargetType('ALL');
    setSelectedTargetCompanies([]);
    setSelectedTargetLocations([]);
    setSelectedTargetDepartments([]);
    setSelectedTargetDesignations([]);
    setSelectedTargetEmployees([]);
    setFormAttachmentUrl(null);
    setFormAttachmentName(null);
    setFormAttachmentSize(null);
    setFormAttachmentType(null);
    setEditorError(null);
    setIsEditorOpen(true);
  };

  // Handle open edit modal
  const handleOpenEditModal = (item: AnnouncementItem) => {
    setEditingAnnouncementId(item.id);
    setFormTitle(item.title);
    setFormCategory(item.category);
    setFormPriority(item.priority);
    setFormLanguage(item.language);
    setFormDescription(item.description);
    setFormDescriptionUrdu(item.descriptionUrdu || '');
    setFormPublishedAt(item.publishedAt ? new Date(item.publishedAt).toISOString().slice(0, 16) : '');
    setFormScheduledAt(item.scheduledAt ? new Date(item.scheduledAt).toISOString().slice(0, 16) : '');
    setFormExpiresAt(item.expiresAt ? new Date(item.expiresAt).toISOString().slice(0, 16) : '');
    setFormAcknowledgementRequired(item.acknowledgementRequired);
    setFormStatus(item.status as any);
    setFormChangeSummary('');
    setFormTargetType(item.targetType as any);

    // Parse target criteria
    setSelectedTargetCompanies((item as any).targetCompanies ? JSON.parse((item as any).targetCompanies) : []);
    setSelectedTargetLocations((item as any).targetLocations ? JSON.parse((item as any).targetLocations) : []);
    setSelectedTargetDepartments((item as any).targetDepartments ? JSON.parse((item as any).targetDepartments) : []);
    setSelectedTargetDesignations((item as any).targetDesignations ? JSON.parse((item as any).targetDesignations) : []);

    if ((item as any).targetEmployeeIds) {
      try {
        setSelectedTargetEmployees(
          Array.isArray((item as any).targetEmployeeIds)
            ? (item as any).targetEmployeeIds
            : JSON.parse((item as any).targetEmployeeIds)
        );
      } catch {
        setSelectedTargetEmployees([]);
      }
    } else {
      setSelectedTargetEmployees([]);
    }

    setFormAttachmentUrl(item.attachmentUrl || null);
    setFormAttachmentName(item.attachmentName || null);
    setFormAttachmentSize(item.attachmentSize || null);
    setFormAttachmentType(item.attachmentType || null);
    setEditorError(null);
    setIsEditorOpen(true);
  };

  // Attachment upload handler
  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (file.size > 15 * 1024 * 1024) {
      setEditorError('File size exceeds the 15MB maximum allowed limit.');
      return;
    }

    try {
      setIsUploadingFile(true);
      setEditorError(null);

      const reader = new FileReader();
      reader.onload = async () => {
        const base64Data = reader.result as string;
        const res = await authFetch('/api/announcements/upload-attachment', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            fileName: file.name,
            fileType: file.type,
            fileData: base64Data,
          }),
        });

        if (res.ok) {
          const data = await res.json();
          setFormAttachmentUrl(data.attachmentUrl);
          setFormAttachmentName(data.attachmentName);
          setFormAttachmentSize(data.attachmentSize);
          setFormAttachmentType(data.attachmentType);
        } else {
          const errData = await res.json();
          setEditorError(errData.error || 'Failed to upload attachment.');
        }
        setIsUploadingFile(false);
      };
      reader.readAsDataURL(file);
    } catch (err: any) {
      setEditorError(err.message || 'File read error.');
      setIsUploadingFile(false);
    }
  };

  // Save Announcement
  const handleSaveAnnouncement = async () => {
    if (!formTitle.trim()) {
      setEditorError('Please enter an announcement title.');
      return;
    }
    if (!formDescription.trim()) {
      setEditorError('Please enter the full announcement message.');
      return;
    }

    try {
      setIsSaving(true);
      setEditorError(null);

      const payload = {
        companyId: selectedCompanyId && selectedCompanyId !== 'ALL' ? selectedCompanyId : null,
        title: formTitle.trim(),
        category: formCategory,
        priority: formPriority,
        language: formLanguage,
        description: formDescription.trim(),
        descriptionUrdu: formDescriptionUrdu.trim() || null,
        status: formStatus,
        targetType: formTargetType,
        targetCompanies: formTargetType === 'CUSTOM' ? selectedTargetCompanies : null,
        targetLocations: formTargetType === 'CUSTOM' ? selectedTargetLocations : null,
        targetDepartments: formTargetType === 'CUSTOM' ? selectedTargetDepartments : null,
        targetDesignations: formTargetType === 'CUSTOM' ? selectedTargetDesignations : null,
        targetEmployeeIds: formTargetType === 'CUSTOM' && selectedTargetEmployees.length > 0 ? selectedTargetEmployees : null,
        attachmentUrl: formAttachmentUrl,
        attachmentName: formAttachmentName,
        attachmentSize: formAttachmentSize,
        attachmentType: formAttachmentType,
        acknowledgementRequired: formAcknowledgementRequired,
        publishedAt: formStatus === 'PUBLISHED' ? (formPublishedAt ? new Date(formPublishedAt).toISOString() : new Date().toISOString()) : null,
        scheduledAt: formStatus === 'SCHEDULED' && formScheduledAt ? new Date(formScheduledAt).toISOString() : null,
        expiresAt: formExpiresAt ? new Date(formExpiresAt).toISOString() : null,
        changeSummary: formChangeSummary.trim() || undefined,
      };

      const url = editingAnnouncementId ? `/api/announcements/${editingAnnouncementId}` : '/api/announcements';
      const method = editingAnnouncementId ? 'PUT' : 'POST';

      const res = await authFetch(url, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });

      if (res.ok) {
        setIsEditorOpen(false);
        await loadAnnouncements();
        await loadKpis();
      } else {
        const data = await res.json();
        setEditorError(data.error || 'Failed to save announcement.');
      }
    } catch (err: any) {
      setEditorError(err.message || 'Network error.');
    } finally {
      setIsSaving(false);
    }
  };

  // Change Status (Publish / Archive)
  const handleChangeStatus = async (id: string, newStatus: string) => {
    try {
      const res = await authFetch(`/api/announcements/${id}/status`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status: newStatus }),
      });
      if (res.ok) {
        await loadAnnouncements();
        await loadKpis();
      }
    } catch (err) {
      console.warn('Failed to update status:', err);
    }
  };

  // Delete Announcement
  const handleDeleteAnnouncement = async (id: string) => {
    if (!window.confirm('Are you sure you want to delete this announcement record?')) return;
    try {
      const res = await authFetch(`/api/announcements/${id}`, { method: 'DELETE' });
      if (res.ok) {
        await loadAnnouncements();
        await loadKpis();
      }
    } catch (err) {
      console.warn('Failed to delete announcement:', err);
    }
  };

  // Open Acknowledgement Report
  const handleOpenReport = async (item: AnnouncementItem) => {
    setReportAnnouncement(item);
    setIsReportOpen(true);
    setLoadingReport(true);
    try {
      const q = new URLSearchParams();
      if (reportFilterStatus !== 'ALL') q.set('status', reportFilterStatus);
      if (reportSearch.trim()) q.set('search', reportSearch.trim());

      const res = await authFetch(`/api/announcements/${item.id}/acknowledgements?${q.toString()}`);
      if (res.ok) {
        const data = await res.json();
        setReportRows(data.report || []);
        setReportSummary(data.summary || {});
      }
    } catch (err) {
      console.warn('Failed to load report:', err);
    } finally {
      setLoadingReport(false);
    }
  };

  // Export report to CSV
  const handleExportCsv = () => {
    if (!reportRows || reportRows.length === 0) return;
    const headers = ['Employee ID', 'Full Name', 'Department', 'Designation', 'Location', 'Read Status', 'Read Timestamp', 'Acknowledgement Status', 'Acknowledged Timestamp', 'Notes'];
    const rows = reportRows.map((r) => [
      r.employeeCode,
      `"${r.fullName.replace(/"/g, '""')}"`,
      `"${r.departmentName || ''}"`,
      `"${r.designationName || ''}"`,
      `"${r.locationName || ''}"`,
      r.isRead ? 'Read' : 'Unread',
      r.readAt ? new Date(r.readAt).toISOString() : '',
      r.isAcknowledged ? 'Acknowledged' : 'Pending',
      r.acknowledgedAt ? new Date(r.acknowledgedAt).toISOString() : '',
      `"${(r.acknowledgementNotes || '').replace(/"/g, '""')}"`,
    ]);

    const csvContent = 'data:text/csv;charset=utf-8,' + [headers.join(','), ...rows.map((e) => e.join(','))].join('\n');
    const encodedUri = encodeURI(csvContent);
    const link = document.createElement('a');
    link.setAttribute('href', encodedUri);
    link.setAttribute('download', `Acknowledgement_Report_${reportAnnouncement?.title.replace(/[^a-zA-Z0-9]/g, '_')}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  // Export report to Excel (.xlsx)
  const handleExportExcel = async () => {
    if (!reportAnnouncement) return;
    try {
      const res = await authFetch(`/api/announcements/${reportAnnouncement.id}/export`);
      if (res.ok) {
        const blob = await res.blob();
        const url = window.URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `Announcement_Report_${reportAnnouncement.title.replace(/[^a-zA-Z0-9]/g, '_')}.xlsx`;
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        window.URL.revokeObjectURL(url);
      }
    } catch (err) {
      console.error('Failed to export Excel report:', err);
    }
  };

  // Send reminder notifications to employees with pending acknowledgements
  const handleSendReminders = async () => {
    if (!reportAnnouncement) return;
    try {
      setIsSendingReminder(true);
      const res = await authFetch(`/api/announcements/${reportAnnouncement.id}/remind`, { method: 'POST' });
      if (res.ok) {
        alert('Reminders successfully dispatched to pending recipients.');
      }
    } catch (err) {
      console.error('Failed to send reminders:', err);
    } finally {
      setIsSendingReminder(false);
    }
  };

  // Withdraw published announcement
  const handleWithdrawAnnouncement = async (id: string) => {
    if (!window.confirm('Are you sure you want to withdraw this announcement? It will be archived and removed from active employee circulation.')) {
      return;
    }
    try {
      const res = await authFetch(`/api/announcements/${id}/withdraw`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ reason: 'Withdrawn by HR Administrator' }),
      });
      if (res.ok) {
        await loadAnnouncements();
        await loadKpis();
      }
    } catch (err) {
      console.error('Failed to withdraw announcement:', err);
    }
  };

  // Open Revision History
  const handleOpenHistory = async (item: AnnouncementItem) => {
    setHistoryAnnouncement(item);
    setIsHistoryOpen(true);
    try {
      const res = await authFetch(`/api/announcements/${item.id}`);
      if (res.ok) {
        const data = await res.json();
        setRevisionsList(data.revisions || []);
      }
    } catch (err) {
      console.warn('Failed to load revisions:', err);
    }
  };

  const getCategoryLabel = (cat: string) => {
    const map: Record<string, string> = {
      GENERAL: 'General Announcement / Circular',
      PUBLIC_HOLIDAYS: 'Holiday / Leave Notice',
      HR_POLICIES: 'Policy Update & SOP',
      ATTENDANCE_HOURS: 'Attendance Rules',
      PAYROLL_SALARY: 'Payroll / Salary Information',
      HR_INSTRUCTIONS: 'HR Instructions & Guidelines',
      TRAINING_MEETINGS: 'Training & Events',
      SAFETY_EMERGENCY: 'Safety & Security Notice',
      MANAGEMENT_NOTICE: 'Management Notice',
      FACILITY_CLOSURE: 'Facility & Office Closure',
      COMPANY_EVENTS: 'Company Events & Activities',
      OTHER: 'Other Notice',
    };
    return map[cat] || cat;
  };

  const formatFileSize = (bytes?: number | null) => {
    if (!bytes) return '';
    if (bytes < 1024) return `${bytes} B`;
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
    return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  };

  return (
    <div className="space-y-6">
      {/* Top HR KPI Dashboard Cards */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
        <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-2xs">
          <div className="text-[11px] font-bold text-slate-500 uppercase tracking-wider">Total Notices</div>
          <div className="text-2xl font-bold text-slate-900 mt-1">{kpis.totalAnnouncements}</div>
          <div className="text-[11px] text-slate-400 mt-0.5">
            {kpis.publishedCount} Published • {kpis.draftCount} Drafts
          </div>
        </div>

        <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-2xs">
          <div className="text-[11px] font-bold text-indigo-600 uppercase tracking-wider">Published Circulars</div>
          <div className="text-2xl font-bold text-indigo-600 mt-1">{kpis.publishedCount}</div>
          <div className="text-[11px] text-slate-400 mt-0.5">{kpis.scheduledCount} Scheduled</div>
        </div>

        <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-2xs">
          <div className="text-[11px] font-bold text-slate-500 uppercase tracking-wider">Total Recipients</div>
          <div className="text-2xl font-bold text-slate-900 mt-1">{kpis.totalRecipients}</div>
          <div className="text-[11px] text-emerald-600 font-medium mt-0.5">
            {kpis.totalRead} Read ({kpis.totalRecipients > 0 ? Math.round((kpis.totalRead / kpis.totalRecipients) * 100) : 0}%)
          </div>
        </div>

        <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-2xs">
          <div className="text-[11px] font-bold text-emerald-600 uppercase tracking-wider">Acknowledged</div>
          <div className="text-2xl font-bold text-emerald-600 mt-1">{kpis.totalAcknowledged}</div>
          <div className="text-[11px] text-slate-400 mt-0.5">Notices confirmed</div>
        </div>

        <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-2xs">
          <div className="text-[11px] font-bold text-purple-600 uppercase tracking-wider">Pending Acks</div>
          <div className="text-2xl font-bold text-purple-600 mt-1">{kpis.pendingAcknowledgements}</div>
          <div className="text-[11px] text-purple-500 font-medium mt-0.5">Awaiting signoff</div>
        </div>

        <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-2xs">
          <div className="text-[11px] font-bold text-amber-600 uppercase tracking-wider">Expired / Archived</div>
          <div className="text-2xl font-bold text-amber-600 mt-1">{kpis.expiredCount || 0}</div>
          <div className="text-[11px] text-slate-400 mt-0.5">{kpis.archivedCount} Archived</div>
        </div>
      </div>

      {/* Action Header & Filter Bar */}
      <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-xs flex flex-col md:flex-row items-center justify-between gap-4">
        {/* Search & Category Filter */}
        <div className="flex flex-wrap items-center gap-2 w-full md:w-auto">
          <div className="relative w-full sm:w-64">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
            <input
              type="text"
              placeholder="Search announcements..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && loadAnnouncements()}
              className="w-full pl-9 pr-3 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-lg text-slate-800 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-indigo-500"
            />
          </div>

          <select
            value={selectedStatusFilter}
            onChange={(e) => setSelectedStatusFilter(e.target.value)}
            className="px-3 py-1.5 text-xs font-semibold bg-slate-50 border border-slate-200 rounded-lg text-slate-700 focus:outline-none focus:ring-2 focus:ring-indigo-500"
          >
            <option value="ALL">All Statuses</option>
            <option value="PUBLISHED">Published</option>
            <option value="DRAFT">Drafts</option>
            <option value="SCHEDULED">Scheduled</option>
            <option value="EXPIRED">Expired</option>
            <option value="ARCHIVED">Archived</option>
          </select>

          <select
            value={selectedCategoryFilter}
            onChange={(e) => setSelectedCategoryFilter(e.target.value)}
            className="px-3 py-1.5 text-xs font-semibold bg-slate-50 border border-slate-200 rounded-lg text-slate-700 focus:outline-none focus:ring-2 focus:ring-indigo-500"
          >
            <option value="ALL">All Categories</option>
            <option value="GENERAL">General Announcement / Circular</option>
            <option value="PUBLIC_HOLIDAYS">Holiday / Leave Notice</option>
            <option value="HR_POLICIES">Policy Update & SOP</option>
            <option value="ATTENDANCE_HOURS">Attendance Rules</option>
            <option value="PAYROLL_SALARY">Payroll / Salary Information</option>
            <option value="HR_INSTRUCTIONS">HR Instructions & Guidelines</option>
            <option value="TRAINING_MEETINGS">Training & Events</option>
            <option value="SAFETY_EMERGENCY">Safety & Security</option>
            <option value="MANAGEMENT_NOTICE">Management Notice</option>
            <option value="FACILITY_CLOSURE">Facility & Office Closure</option>
            <option value="COMPANY_EVENTS">Company Events</option>
            <option value="OTHER">Other Notice</option>
          </select>

          <button
            type="button"
            onClick={() => {
              loadAnnouncements();
              loadKpis();
            }}
            disabled={loading}
            className="p-1.5 text-slate-500 hover:text-indigo-600 hover:bg-slate-100 rounded-lg border border-slate-200 transition-colors cursor-pointer"
            title="Refresh list"
          >
            <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin text-indigo-600' : ''}`} />
          </button>
        </div>

        {/* Create Button */}
        <div className="flex items-center gap-2 w-full md:w-auto justify-end">
          <button
            type="button"
            onClick={handleOpenCreateModal}
            className="px-4 py-2 bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold rounded-xl transition-all shadow-xs flex items-center gap-1.5 cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>Create Announcement</span>
          </button>
        </div>
      </div>

      {/* Announcements Table */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-slate-500 font-bold uppercase tracking-wider">
                <th className="py-3 px-4">Announcement Title & Category</th>
                <th className="py-3 px-4">Priority / Language</th>
                <th className="py-3 px-4">Audience Target</th>
                <th className="py-3 px-4">Schedule / Status</th>
                <th className="py-3 px-4">Read & Ack Metrics</th>
                <th className="py-3 px-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loading && announcements.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-12 text-center text-slate-400">
                    <RefreshCw className="w-5 h-5 animate-spin mx-auto text-indigo-600 mb-1" />
                    Loading announcements records...
                  </td>
                </tr>
              ) : announcements.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-12 text-center text-slate-400">
                    No announcements found matching the filter criteria.
                  </td>
                </tr>
              ) : (
                announcements.map((item) => {
                  const isUrgent = item.priority === 'URGENT';
                  const isImportant = item.priority === 'IMPORTANT';
                  const stats = (item as any).stats || { totalRecipients: 0, readCount: 0, ackCount: 0 };
                  const ackRate = stats.totalRecipients > 0 ? Math.round((stats.ackCount / stats.totalRecipients) * 100) : 0;

                  return (
                    <tr key={item.id} className="hover:bg-slate-50/80 transition-colors">
                      {/* Title & Category */}
                      <td className="py-3.5 px-4 max-w-xs">
                        <div className="flex items-center gap-2">
                          <span className="font-bold text-slate-900 line-clamp-1">{item.title}</span>
                          {item.version > 1 && (
                            <span className="px-1.5 py-0.2 text-[10px] bg-slate-100 text-slate-600 rounded font-semibold shrink-0">
                              v{item.version}
                            </span>
                          )}
                        </div>
                        <div className="flex items-center gap-2 text-[11px] text-slate-500 mt-1">
                          <span className="font-medium text-indigo-600">{getCategoryLabel(item.category)}</span>
                          {item.attachmentUrl && (
                            <span className="text-slate-400 flex items-center gap-0.5">
                              • <FileText className="w-3 h-3 text-indigo-500" /> Attachment
                            </span>
                          )}
                        </div>
                      </td>

                      {/* Priority / Language */}
                      <td className="py-3.5 px-4">
                        <div className="flex flex-col gap-1 items-start">
                          {isUrgent && (
                            <span className="px-2 py-0.5 text-[10px] font-bold rounded bg-rose-100 text-rose-700 border border-rose-300 flex items-center gap-1">
                              <ShieldAlert className="w-3 h-3" /> Urgent
                            </span>
                          )}
                          {isImportant && !isUrgent && (
                            <span className="px-2 py-0.5 text-[10px] font-bold rounded bg-amber-100 text-amber-700 border border-amber-300">
                              Important
                            </span>
                          )}
                          {!isUrgent && !isImportant && (
                            <span className="px-2 py-0.5 text-[10px] font-semibold rounded bg-slate-100 text-slate-600">
                              Normal
                            </span>
                          )}

                          <span className="text-[10px] text-slate-400">
                            {item.language === 'BOTH' ? 'Bilingual (EN + UR)' : item.language === 'UR' ? 'Urdu Only' : 'English Only'}
                          </span>
                        </div>
                      </td>

                      {/* Audience */}
                      <td className="py-3.5 px-4">
                        <span className="px-2 py-0.5 text-[11px] font-semibold rounded-md bg-slate-100 text-slate-700 border border-slate-200">
                          {item.targetType === 'ALL'
                            ? 'All Employees'
                            : item.targetType === 'MANAGEMENT'
                            ? 'Management Users'
                            : 'Custom Target Scope'}
                        </span>
                        {item.companyName && (
                          <div className="text-[10px] text-slate-400 mt-0.5 flex items-center gap-1">
                            <Building className="w-3 h-3" />
                            {item.companyName}
                          </div>
                        )}
                      </td>

                      {/* Schedule / Status */}
                      <td className="py-3.5 px-4">
                        <div>
                          <span
                            className={`px-2 py-0.5 text-[10px] font-bold rounded-full ${
                              item.status === 'PUBLISHED'
                                ? 'bg-emerald-100 text-emerald-700'
                                : item.status === 'SCHEDULED'
                                ? 'bg-amber-100 text-amber-700'
                                : item.status === 'DRAFT'
                                ? 'bg-slate-200 text-slate-700'
                                : 'bg-slate-100 text-slate-500'
                            }`}
                          >
                            {formatStatusLabel(item.status)}
                          </span>
                        </div>

                        <div className="text-[11px] text-slate-400 mt-1">
                          {item.publishedAt
                            ? formatDate(item.publishedAt)
                            : item.scheduledAt
                            ? `Scheduled: ${formatDate(item.scheduledAt)}`
                            : 'Unscheduled draft'}
                        </div>
                      </td>

                      {/* Read & Ack Metrics */}
                      <td className="py-3.5 px-4">
                        <div className="space-y-1">
                          <div className="flex items-center justify-between text-[11px] text-slate-600">
                            <span>Reads:</span>
                            <span className="font-bold text-slate-800">
                              {stats.readCount} / {stats.totalRecipients}
                            </span>
                          </div>

                          {item.acknowledgementRequired ? (
                            <div className="flex items-center justify-between text-[11px] text-purple-700">
                              <span>Acks:</span>
                              <span className="font-bold">
                                {stats.ackCount} / {stats.totalRecipients} ({ackRate}%)
                              </span>
                            </div>
                          ) : (
                            <span className="text-[10px] text-slate-400">No ack required</span>
                          )}
                        </div>
                      </td>

                      {/* Actions */}
                      <td className="py-3.5 px-4 text-right">
                        <div className="flex items-center justify-end gap-1.5">
                          {/* Preview Reader */}
                          <button
                            type="button"
                            onClick={() => {
                              setPreviewItem(item);
                              setIsPreviewOpen(true);
                            }}
                            className="p-1.5 text-slate-500 hover:text-indigo-600 hover:bg-slate-100 rounded-lg transition-colors cursor-pointer"
                            title="Preview announcement"
                          >
                            <Eye className="w-4 h-4" />
                          </button>

                          {/* Acknowledgement Report */}
                          {item.acknowledgementRequired && (
                            <button
                              type="button"
                              onClick={() => handleOpenReport(item)}
                              className="p-1.5 text-purple-600 hover:text-purple-700 hover:bg-purple-50 rounded-lg transition-colors cursor-pointer"
                              title="View employee acknowledgement report"
                            >
                              <CheckCircle2 className="w-4 h-4" />
                            </button>
                          )}

                          {/* Edit */}
                          <button
                            type="button"
                            onClick={() => handleOpenEditModal(item)}
                            className="p-1.5 text-slate-500 hover:text-indigo-600 hover:bg-slate-100 rounded-lg transition-colors cursor-pointer"
                            title="Edit announcement"
                          >
                            <Edit className="w-4 h-4" />
                          </button>

                          {/* Revisions */}
                          <button
                            type="button"
                            onClick={() => handleOpenHistory(item)}
                            className="p-1.5 text-slate-400 hover:text-slate-700 hover:bg-slate-100 rounded-lg transition-colors cursor-pointer"
                            title="View revision history"
                          >
                            <History className="w-4 h-4" />
                          </button>

                          {/* Status Actions */}
                          {item.status === 'DRAFT' && (
                            <button
                              type="button"
                              onClick={() => handleChangeStatus(item.id, 'PUBLISHED')}
                              className="px-2 py-1 bg-emerald-600 hover:bg-emerald-700 text-white font-bold rounded text-[10px] transition-colors"
                            >
                              Publish
                            </button>
                          )}

                          {item.status === 'PUBLISHED' && (
                            <>
                              <button
                                type="button"
                                onClick={() => handleWithdrawAnnouncement(item.id)}
                                className="p-1.5 text-rose-500 hover:text-rose-700 hover:bg-rose-50 rounded-lg transition-colors cursor-pointer"
                                title="Withdraw notice from circulation"
                              >
                                <ShieldAlert className="w-4 h-4" />
                              </button>
                              <button
                                type="button"
                                onClick={() => handleChangeStatus(item.id, 'ARCHIVED')}
                                className="p-1.5 text-slate-400 hover:text-slate-600 hover:bg-slate-100 rounded-lg transition-colors cursor-pointer"
                                title="Archive announcement"
                              >
                                <Archive className="w-4 h-4" />
                              </button>
                            </>
                          )}

                          {/* Delete draft */}
                          {item.status === 'DRAFT' && (
                            <button
                              type="button"
                              onClick={() => handleDeleteAnnouncement(item.id)}
                              className="p-1.5 text-rose-500 hover:text-rose-700 hover:bg-rose-50 rounded-lg transition-colors"
                              title="Delete draft"
                            >
                              <Trash2 className="w-4 h-4" />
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

      {/* CREATE & EDIT MODAL */}
      {isEditorOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs overflow-y-auto">
          <div className="bg-white w-full max-w-3xl rounded-2xl shadow-2xl border border-slate-200 overflow-hidden flex flex-col max-h-[92vh]">
            <div className="p-5 border-b border-slate-200 flex items-center justify-between bg-slate-50">
              <div className="flex items-center gap-2">
                <div className="w-8 h-8 rounded-lg bg-indigo-600 text-white flex items-center justify-center">
                  <Megaphone className="w-4 h-4" />
                </div>
                <h3 className="text-base font-bold text-slate-900">
                  {editingAnnouncementId ? 'Edit Announcement & Publish Revision' : 'Create Official Announcement'}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setIsEditorOpen(false)}
                className="p-1 text-slate-400 hover:text-slate-600 rounded-lg"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-6 space-y-4 overflow-y-auto flex-1 text-xs">
              {editorError && (
                <div className="p-3 bg-rose-50 border border-rose-200 rounded-xl text-rose-700 flex items-center gap-2">
                  <AlertCircle className="w-4 h-4 shrink-0" />
                  <span>{editorError}</span>
                </div>
              )}

              {/* Title */}
              <div>
                <label className="block font-bold text-slate-700 mb-1">Announcement Title *</label>
                <input
                  type="text"
                  placeholder="e.g., Public Holidays — Eid-ul-Fitr 2026 Facility & Office Schedule"
                  value={formTitle}
                  onChange={(e) => setFormTitle(e.target.value)}
                  className="w-full px-3 py-2 border border-slate-200 rounded-lg text-xs bg-slate-50 focus:bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500 font-semibold"
                />
              </div>

              {/* Category, Priority & Language */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Category *</label>
                  <select
                    value={formCategory}
                    onChange={(e) => setFormCategory(e.target.value)}
                    className="w-full px-3 py-2 border border-slate-200 rounded-lg text-xs bg-slate-50 focus:bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500 font-semibold"
                  >
                    <option value="GENERAL">General Announcement / Circular</option>
                    <option value="PUBLIC_HOLIDAYS">Holiday / Leave Notice</option>
                    <option value="HR_POLICIES">Policy Update & SOP</option>
                    <option value="ATTENDANCE_HOURS">Attendance Rules</option>
                    <option value="PAYROLL_SALARY">Payroll / Salary Information</option>
                    <option value="HR_INSTRUCTIONS">HR Instructions & Guidelines</option>
                    <option value="TRAINING_MEETINGS">Training & Events</option>
                    <option value="SAFETY_EMERGENCY">Safety & Security</option>
                    <option value="MANAGEMENT_NOTICE">Management Notice</option>
                    <option value="FACILITY_CLOSURE">Facility & Office Closures</option>
                    <option value="COMPANY_EVENTS">Company Events</option>
                    <option value="OTHER">Other Notice</option>
                  </select>
                </div>

                <div>
                  <label className="block font-bold text-slate-700 mb-1">Priority Level *</label>
                  <select
                    value={formPriority}
                    onChange={(e) => setFormPriority(e.target.value as any)}
                    className="w-full px-3 py-2 border border-slate-200 rounded-lg text-xs bg-slate-50 focus:bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500 font-semibold"
                  >
                    <option value="NORMAL">Normal Priority</option>
                    <option value="IMPORTANT">Important Priority</option>
                    <option value="URGENT">Urgent Priority (High Emphasis)</option>
                  </select>
                </div>

                <div>
                  <label className="block font-bold text-slate-700 mb-1">Language Mode *</label>
                  <select
                    value={formLanguage}
                    onChange={(e) => setFormLanguage(e.target.value as any)}
                    className="w-full px-3 py-2 border border-slate-200 rounded-lg text-xs bg-slate-50 focus:bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500 font-semibold"
                  >
                    <option value="EN">English Only</option>
                    <option value="UR">Urdu Only</option>
                    <option value="BOTH">Bilingual (English & Urdu)</option>
                  </select>
                </div>
              </div>

              {/* English Description */}
              {(formLanguage === 'EN' || formLanguage === 'BOTH') && (
                <div>
                  <label className="block font-bold text-slate-700 mb-1">
                    Announcement Message (English) *
                  </label>
                  <textarea
                    rows={4}
                    placeholder="Provide full announcement text, directives, instructions, or operational guidelines..."
                    value={formDescription}
                    onChange={(e) => setFormDescription(e.target.value)}
                    className="w-full px-3 py-2 border border-slate-200 rounded-lg text-xs bg-slate-50 focus:bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500 font-normal leading-relaxed"
                  />
                </div>
              )}

              {/* Urdu Description */}
              {(formLanguage === 'UR' || formLanguage === 'BOTH') && (
                <div>
                  <label className="block font-bold text-slate-700 mb-1">
                    اعلان کا متن (Urdu Announcement Message)
                  </label>
                  <textarea
                    dir="rtl"
                    rows={4}
                    placeholder="یہاں اردو میں اعلان کا مکمل متن درج کریں..."
                    value={formDescriptionUrdu}
                    onChange={(e) => setFormDescriptionUrdu(e.target.value)}
                    className="w-full px-3 py-2 border border-slate-200 rounded-lg text-xs bg-amber-50/30 focus:bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500 font-serif leading-loose"
                    style={{ fontFamily: "'Noto Nastaliq Urdu', 'Jameel Noori Nastaleeq', 'Urdu Typesetting', serif" }}
                  />
                </div>
              )}

              {/* Dates & Acknowledgement */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Publication Date & Time</label>
                  <input
                    type="datetime-local"
                    value={formPublishedAt}
                    onChange={(e) => setFormPublishedAt(e.target.value)}
                    className="w-full px-3 py-2 border border-slate-200 rounded-lg text-xs bg-slate-50 focus:bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
                  />
                </div>

                <div>
                  <label className="block font-bold text-slate-700 mb-1">Expiry Date & Time (Optional)</label>
                  <input
                    type="datetime-local"
                    value={formExpiresAt}
                    onChange={(e) => setFormExpiresAt(e.target.value)}
                    className="w-full px-3 py-2 border border-slate-200 rounded-lg text-xs bg-slate-50 focus:bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
                  />
                </div>

                <div>
                  <label className="block font-bold text-slate-700 mb-1">Acknowledgement Setting</label>
                  <div className="pt-2">
                    <label className="flex items-center gap-2 cursor-pointer select-none">
                      <input
                        type="checkbox"
                        checked={formAcknowledgementRequired}
                        onChange={(e) => setFormAcknowledgementRequired(e.target.checked)}
                        className="rounded text-purple-600 focus:ring-purple-500 w-4 h-4"
                      />
                      <span className="font-bold text-slate-800">Require Acknowledgement</span>
                    </label>
                  </div>
                </div>
              </div>

              {/* Target Audience Scope */}
              <div className="p-4 rounded-xl border border-slate-200 bg-slate-50/50 space-y-3">
                <label className="block font-bold text-slate-800">Target Recipient Audience</label>
                <div className="flex flex-wrap items-center gap-4 text-xs">
                  <label className="flex items-center gap-1.5 cursor-pointer">
                    <input
                      type="radio"
                      name="targetType"
                      value="ALL"
                      checked={formTargetType === 'ALL'}
                      onChange={() => setFormTargetType('ALL')}
                      className="text-indigo-600"
                    />
                    <span>All Employees (Entire Organization)</span>
                  </label>

                  <label className="flex items-center gap-1.5 cursor-pointer">
                    <input
                      type="radio"
                      name="targetType"
                      value="MANAGEMENT"
                      checked={formTargetType === 'MANAGEMENT'}
                      onChange={() => setFormTargetType('MANAGEMENT')}
                      className="text-indigo-600"
                    />
                    <span>Management Users Only</span>
                  </label>

                  <label className="flex items-center gap-1.5 cursor-pointer">
                    <input
                      type="radio"
                      name="targetType"
                      value="CUSTOM"
                      checked={formTargetType === 'CUSTOM'}
                      onChange={() => setFormTargetType('CUSTOM')}
                      className="text-indigo-600"
                    />
                    <span>Custom Groups (Companies, Plants, Depts, Designations)</span>
                  </label>
                </div>

                {/* Custom Filters if CUSTOM */}
                {formTargetType === 'CUSTOM' && (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2">
                    <div>
                      <label className="block text-[11px] font-bold text-slate-600 mb-1">Target Companies</label>
                      <select
                        multiple
                        value={selectedTargetCompanies}
                        onChange={(e) =>
                          setSelectedTargetCompanies(Array.from(e.target.selectedOptions, (option) => option.value))
                        }
                        className="w-full px-2 py-1.5 border border-slate-200 rounded-lg text-xs bg-white focus:outline-none h-20"
                      >
                        {companiesList.map((c) => (
                          <option key={c.id} value={c.id}>
                            {c.companyName}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div>
                      <label className="block text-[11px] font-bold text-slate-600 mb-1">Target Locations / Plants</label>
                      <select
                        multiple
                        value={selectedTargetLocations}
                        onChange={(e) =>
                          setSelectedTargetLocations(Array.from(e.target.selectedOptions, (option) => option.value))
                        }
                        className="w-full px-2 py-1.5 border border-slate-200 rounded-lg text-xs bg-white focus:outline-none h-20"
                      >
                        {locationsList.map((l) => (
                          <option key={l.id} value={l.id}>
                            {l.locationName}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div>
                      <label className="block text-[11px] font-bold text-slate-600 mb-1">Target Departments</label>
                      <select
                        multiple
                        value={selectedTargetDepartments}
                        onChange={(e) =>
                          setSelectedTargetDepartments(Array.from(e.target.selectedOptions, (option) => option.value))
                        }
                        className="w-full px-2 py-1.5 border border-slate-200 rounded-lg text-xs bg-white focus:outline-none h-20"
                      >
                        {departmentsList.map((d) => (
                          <option key={d.id} value={d.id}>
                            {d.departmentName}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div>
                      <label className="block text-[11px] font-bold text-slate-600 mb-1">Target Designations</label>
                      <select
                        multiple
                        value={selectedTargetDesignations}
                        onChange={(e) =>
                          setSelectedTargetDesignations(Array.from(e.target.selectedOptions, (option) => option.value))
                        }
                        className="w-full px-2 py-1.5 border border-slate-200 rounded-lg text-xs bg-white focus:outline-none h-20"
                      >
                        {designationsList.map((dg) => (
                          <option key={dg.id} value={dg.id}>
                            {dg.designationName}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div className="col-span-1 sm:col-span-2">
                      <label className="block text-[11px] font-bold text-slate-600 mb-1">
                        Selected Specific Employees (Optional individual target list)
                      </label>
                      <select
                        multiple
                        value={selectedTargetEmployees}
                        onChange={(e) =>
                          setSelectedTargetEmployees(Array.from(e.target.selectedOptions, (option) => option.value))
                        }
                        className="w-full px-2 py-1.5 border border-slate-200 rounded-lg text-xs bg-white focus:outline-none h-24"
                      >
                        {employeesList.map((emp) => (
                          <option key={emp.id} value={emp.id}>
                            {emp.employeeId} - {emp.fullName} ({emp.departmentName || 'General'})
                          </option>
                        ))}
                      </select>
                      <span className="text-[10px] text-slate-400 mt-0.5 block">
                        Hold Ctrl (or Cmd on Mac) to select multiple specific employees.
                      </span>
                    </div>
                  </div>
                )}
              </div>

              {/* Attachment File Picker */}
              <div className="p-4 rounded-xl border border-slate-200 bg-slate-50/50 space-y-2">
                <label className="block font-bold text-slate-800">Official Attachment (PDF, Image, or Doc)</label>
                {formAttachmentUrl ? (
                  <div className="flex items-center justify-between p-3 bg-white border border-slate-200 rounded-xl">
                    <div className="flex items-center gap-2">
                      <FileText className="w-5 h-5 text-indigo-600" />
                      <div>
                        <div className="font-bold text-slate-900">{formAttachmentName}</div>
                        <div className="text-[10px] text-slate-500">
                          {formatFileSize(formAttachmentSize)} • {formAttachmentType}
                        </div>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setFormAttachmentUrl(null);
                        setFormAttachmentName(null);
                        setFormAttachmentSize(null);
                        setFormAttachmentType(null);
                      }}
                      className="p-1 text-slate-400 hover:text-rose-600 rounded"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>
                ) : (
                  <div className="flex items-center gap-3">
                    <label className="px-3 py-2 bg-white hover:bg-slate-100 text-slate-700 border border-slate-200 rounded-lg font-bold flex items-center gap-1.5 cursor-pointer transition-colors shadow-2xs">
                      <Upload className="w-4 h-4 text-indigo-600" />
                      <span>{isUploadingFile ? 'Uploading...' : 'Choose File to Upload'}</span>
                      <input
                        type="file"
                        onChange={handleFileUpload}
                        disabled={isUploadingFile}
                        className="hidden"
                        accept=".pdf,.png,.jpg,.jpeg,.doc,.docx,.xls,.xlsx"
                      />
                    </label>
                    <span className="text-[11px] text-slate-400">PDF, PNG, JPG, DOC up to 15MB</span>
                  </div>
                )}
              </div>

              {/* Publication Status Selection */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2">
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Publication Action *</label>
                  <select
                    value={formStatus}
                    onChange={(e) => setFormStatus(e.target.value as any)}
                    className="w-full px-3 py-2 border border-slate-200 rounded-lg text-xs bg-slate-50 focus:bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500 font-semibold"
                  >
                    <option value="PUBLISHED">Publish Immediately to Target Audience</option>
                    <option value="SCHEDULED">Schedule for Future Publication</option>
                    <option value="DRAFT">Save as Draft (Unpublished)</option>
                  </select>
                </div>

                {formStatus === 'SCHEDULED' && (
                  <div>
                    <label className="block font-bold text-slate-700 mb-1">Scheduled Release Date & Time *</label>
                    <input
                      type="datetime-local"
                      value={formScheduledAt}
                      onChange={(e) => setFormScheduledAt(e.target.value)}
                      className="w-full px-3 py-2 border border-slate-200 rounded-lg text-xs bg-slate-50 focus:bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
                    />
                  </div>
                )}
              </div>

              {/* Revision Change Summary if editing */}
              {editingAnnouncementId && (
                <div>
                  <label className="block font-bold text-slate-700 mb-1">
                    Revision Summary / Reason for Change (Material Edit)
                  </label>
                  <input
                    type="text"
                    placeholder="e.g., Updated factory closure hours per government notification"
                    value={formChangeSummary}
                    onChange={(e) => setFormChangeSummary(e.target.value)}
                    className="w-full px-3 py-2 border border-slate-200 rounded-lg text-xs bg-slate-50 focus:bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
                  />
                </div>
              )}
            </div>

            <div className="p-4 border-t border-slate-200 bg-slate-50 flex items-center justify-between">
              <button
                type="button"
                onClick={() => setIsEditorOpen(false)}
                className="px-4 py-2 bg-slate-200 hover:bg-slate-300 text-slate-800 text-xs font-semibold rounded-lg transition-colors cursor-pointer"
              >
                Cancel
              </button>

              <button
                type="button"
                onClick={handleSaveAnnouncement}
                disabled={isSaving}
                className="px-5 py-2 bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold rounded-lg transition-colors flex items-center gap-1.5 shadow-xs cursor-pointer disabled:opacity-50"
              >
                <Check className="w-4 h-4" />
                <span>{isSaving ? 'Saving...' : editingAnnouncementId ? 'Save & Update Revision' : 'Save & Publish Announcement'}</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ACKNOWLEDGEMENT REPORT MODAL */}
      {isReportOpen && reportAnnouncement && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs overflow-y-auto">
          <div className="bg-white w-full max-w-4xl rounded-2xl shadow-2xl border border-slate-200 overflow-hidden flex flex-col max-h-[92vh]">
            <div className="p-5 border-b border-slate-200 flex items-center justify-between bg-slate-50">
              <div>
                <h3 className="text-base font-bold text-slate-900 flex items-center gap-2">
                  <CheckCircle2 className="w-5 h-5 text-purple-600" />
                  <span>Employee Acknowledgement & Read Audit Report</span>
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">{reportAnnouncement.title}</p>
              </div>
              <button
                type="button"
                onClick={() => setIsReportOpen(false)}
                className="p-1 text-slate-400 hover:text-slate-600 rounded-lg"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Summary KPI Strip */}
            <div className="p-4 bg-purple-50/50 border-b border-purple-100 grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
              <div className="bg-white p-3 rounded-xl border border-purple-100">
                <div className="text-slate-500 font-semibold">Total Targeted</div>
                <div className="text-xl font-bold text-slate-900 mt-0.5">{reportSummary.totalTargeted}</div>
              </div>
              <div className="bg-white p-3 rounded-xl border border-purple-100">
                <div className="text-slate-500 font-semibold">Total Read</div>
                <div className="text-xl font-bold text-emerald-600 mt-0.5">
                  {reportSummary.totalRead} ({reportSummary.readRatePercent}%)
                </div>
              </div>
              <div className="bg-white p-3 rounded-xl border border-purple-100">
                <div className="text-slate-500 font-semibold">Acknowledged</div>
                <div className="text-xl font-bold text-purple-700 mt-0.5">
                  {reportSummary.totalAcknowledged} ({reportSummary.ackRatePercent}%)
                </div>
              </div>
              <div className="bg-white p-3 rounded-xl border border-purple-100">
                <div className="text-slate-500 font-semibold">Pending Ack</div>
                <div className="text-xl font-bold text-rose-600 mt-0.5">{reportSummary.pendingAcknowledgement}</div>
              </div>
            </div>

            {/* Filter Bar */}
            <div className="p-4 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3 text-xs">
              <div className="flex items-center gap-2">
                <input
                  type="text"
                  placeholder="Filter by employee name or code..."
                  value={reportSearch}
                  onChange={(e) => setReportSearch(e.target.value)}
                  className="px-3 py-1.5 bg-slate-50 border border-slate-200 rounded-lg text-xs w-56 focus:outline-none"
                />

                <select
                  value={reportFilterStatus}
                  onChange={(e) => setReportFilterStatus(e.target.value)}
                  className="px-3 py-1.5 bg-slate-50 border border-slate-200 rounded-lg text-xs focus:outline-none"
                >
                  <option value="ALL">All Statuses</option>
                  <option value="ACKNOWLEDGED">Acknowledged</option>
                  <option value="PENDING">Pending Acknowledgement</option>
                  <option value="READ">Read</option>
                  <option value="UNREAD">Unread</option>
                </select>
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={handleExportExcel}
                  className="px-3 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg font-bold flex items-center gap-1.5 transition-colors cursor-pointer shadow-xs text-xs"
                  title="Export formatted Excel spreadsheet"
                >
                  <Download className="w-4 h-4 text-emerald-100" />
                  <span>Export Excel</span>
                </button>

                <button
                  type="button"
                  onClick={handleExportCsv}
                  className="px-3 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-lg font-bold flex items-center gap-1.5 transition-colors cursor-pointer text-xs"
                  title="Export raw CSV data"
                >
                  <FileText className="w-4 h-4 text-slate-500" />
                  <span>Export CSV</span>
                </button>

                {reportSummary.pendingAcknowledgement > 0 && (
                  <button
                    type="button"
                    onClick={handleSendReminders}
                    disabled={isSendingReminder}
                    className="px-3 py-1.5 bg-purple-600 hover:bg-purple-700 text-white rounded-lg font-bold flex items-center gap-1.5 transition-colors cursor-pointer text-xs shadow-xs disabled:opacity-50"
                    title="Send immediate in-app reminder to pending employees"
                  >
                    <Send className="w-4 h-4 text-purple-200" />
                    <span>{isSendingReminder ? 'Sending...' : 'Remind Pending'}</span>
                  </button>
                )}
              </div>
            </div>

            {/* Table */}
            <div className="p-4 overflow-y-auto flex-1">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-200 text-slate-500 font-bold uppercase">
                    <th className="py-2.5 px-3">Employee</th>
                    <th className="py-2.5 px-3">Department & Location</th>
                    <th className="py-2.5 px-3">Read Status</th>
                    <th className="py-2.5 px-3">Acknowledgement</th>
                    <th className="py-2.5 px-3">Remarks / Notes</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {loadingReport ? (
                    <tr>
                      <td colSpan={5} className="py-8 text-center text-slate-400">
                        Loading acknowledgement data...
                      </td>
                    </tr>
                  ) : reportRows.length === 0 ? (
                    <tr>
                      <td colSpan={5} className="py-8 text-center text-slate-400">
                        No employee records found.
                      </td>
                    </tr>
                  ) : (
                    reportRows
                      .filter((r) => {
                        if (reportFilterStatus === 'ACKNOWLEDGED') return r.isAcknowledged;
                        if (reportFilterStatus === 'PENDING') return !r.isAcknowledged;
                        if (reportFilterStatus === 'READ') return r.isRead;
                        if (reportFilterStatus === 'UNREAD') return !r.isRead;
                        return true;
                      })
                      .filter((r) => {
                        if (!reportSearch.trim()) return true;
                        const term = reportSearch.toLowerCase();
                        return (
                          r.fullName.toLowerCase().includes(term) ||
                          r.employeeCode.toLowerCase().includes(term)
                        );
                      })
                      .map((row) => (
                        <tr key={row.id} className="hover:bg-slate-50">
                          <td className="py-2.5 px-3">
                            <div className="font-bold text-slate-900">{row.fullName}</div>
                            <div className="text-[10px] text-slate-400 font-mono">{row.employeeCode}</div>
                          </td>
                          <td className="py-2.5 px-3">
                            <div>{row.departmentName || '—'}</div>
                            <div className="text-[10px] text-slate-400">{row.locationName || row.companyName}</div>
                          </td>
                          <td className="py-2.5 px-3">
                            {row.isRead ? (
                              <span className="text-emerald-600 font-semibold flex items-center gap-1">
                                <Check className="w-3.5 h-3.5" />
                                {row.readAt ? formatDate(row.readAt) : 'Read'}
                              </span>
                            ) : (
                              <span className="text-slate-400">Unread</span>
                            )}
                          </td>
                          <td className="py-2.5 px-3">
                            {row.isAcknowledged ? (
                              <span className="px-2 py-0.5 rounded bg-emerald-100 text-emerald-800 font-bold text-[10px]">
                                Acknowledged • {row.acknowledgedAt ? formatDate(row.acknowledgedAt) : ''}
                              </span>
                            ) : (
                              <span className="px-2 py-0.5 rounded bg-rose-100 text-rose-800 font-bold text-[10px]">
                                Pending
                              </span>
                            )}
                          </td>
                          <td className="py-2.5 px-3 text-slate-500 italic max-w-xs truncate">
                            {row.acknowledgementNotes || '—'}
                          </td>
                        </tr>
                      ))
                  )}
                </tbody>
              </table>
            </div>

            <div className="p-4 border-t border-slate-200 bg-slate-50 flex justify-end">
              <button
                type="button"
                onClick={() => setIsReportOpen(false)}
                className="px-4 py-2 bg-slate-200 hover:bg-slate-300 text-slate-800 text-xs font-semibold rounded-lg transition-colors cursor-pointer"
              >
                Close Report
              </button>
            </div>
          </div>
        </div>
      )}

      {/* REVISION HISTORY MODAL */}
      {isHistoryOpen && historyAnnouncement && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs overflow-y-auto">
          <div className="bg-white w-full max-w-2xl rounded-2xl shadow-2xl border border-slate-200 overflow-hidden flex flex-col max-h-[85vh]">
            <div className="p-5 border-b border-slate-200 flex items-center justify-between bg-slate-50">
              <div>
                <h3 className="text-base font-bold text-slate-900 flex items-center gap-2">
                  <History className="w-5 h-5 text-indigo-600" />
                  <span>Announcement Revision Audit History</span>
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">{historyAnnouncement.title}</p>
              </div>
              <button
                type="button"
                onClick={() => setIsHistoryOpen(false)}
                className="p-1 text-slate-400 hover:text-slate-600 rounded-lg"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-6 overflow-y-auto space-y-4 flex-1 text-xs">
              <div className="p-3 bg-indigo-50/50 border border-indigo-200 rounded-xl">
                <div className="font-bold text-indigo-900">Current Version: v{historyAnnouncement.version}</div>
                <div className="text-indigo-700 text-[11px] mt-0.5">
                  Published: {historyAnnouncement.publishedAt ? new Date(historyAnnouncement.publishedAt).toLocaleString() : 'Draft'}
                </div>
              </div>

              {revisionsList.length === 0 ? (
                <div className="py-8 text-center text-slate-400">
                  No historical snapshots recorded yet. This announcement is at its initial revision (v1).
                </div>
              ) : (
                <div className="space-y-3">
                  {revisionsList.map((rev) => (
                    <div key={rev.id} className="p-4 border border-slate-200 rounded-xl space-y-2 bg-slate-50/50">
                      <div className="flex items-center justify-between font-bold text-slate-900">
                        <span className="text-xs">Version {rev.version}</span>
                        <span className="text-[11px] text-slate-400 font-normal">
                          {new Date(rev.createdAt).toLocaleString()}
                        </span>
                      </div>
                      <div className="font-semibold text-slate-800">{rev.title}</div>
                      <p className="text-slate-600 line-clamp-3 text-xs leading-relaxed">{rev.description}</p>
                      {rev.changeSummary && (
                        <div className="text-[11px] text-indigo-700 bg-indigo-50 px-2.5 py-1 rounded-md">
                          Note: {rev.changeSummary}
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="p-4 border-t border-slate-200 bg-slate-50 flex justify-end">
              <button
                type="button"
                onClick={() => setIsHistoryOpen(false)}
                className="px-4 py-2 bg-slate-200 hover:bg-slate-300 text-slate-800 text-xs font-semibold rounded-lg transition-colors cursor-pointer"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Reader Preview Modal */}
      <AnnouncementReaderModal
        announcement={previewItem}
        isOpen={isPreviewOpen}
        onClose={() => setIsPreviewOpen(false)}
      />
    </div>
  );
};
