import React, { useState } from 'react';
import {
  X,
  Megaphone,
  Calendar,
  Clock,
  Download,
  AlertTriangle,
  AlertCircle,
  CheckCircle2,
  FileText,
  Building,
  User,
  ExternalLink,
  ShieldAlert,
  Sparkles,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext.tsx';
import { formatDate, formatDateTime } from '../../utils/dateUtils.ts';
import { formatStatusLabel } from '../../utils/uiLabels.ts';

export interface AnnouncementItem {
  id: string;
  companyId?: string | null;
  companyName?: string | null;
  title: string;
  category: string;
  description: string;
  descriptionUrdu?: string | null;
  language: 'EN' | 'UR' | 'BOTH';
  priority: 'NORMAL' | 'IMPORTANT' | 'URGENT';
  status: string;
  targetType: string;
  attachmentUrl?: string | null;
  attachmentName?: string | null;
  attachmentSize?: number | null;
  attachmentType?: string | null;
  acknowledgementRequired: boolean;
  publishedAt?: string | null;
  scheduledAt?: string | null;
  expiresAt?: string | null;
  version: number;
  creatorName?: string | null;
  createdAt: string;
  isRead?: boolean;
  readAt?: string | null;
  isAcknowledged?: boolean;
  acknowledgedAt?: string | null;
}

interface AnnouncementReaderModalProps {
  announcement: AnnouncementItem | null;
  isOpen: boolean;
  onClose: () => void;
  onAcknowledged?: (announcementId: string) => void;
}

export const AnnouncementReaderModal: React.FC<AnnouncementReaderModalProps> = ({
  announcement,
  isOpen,
  onClose,
  onAcknowledged,
}) => {
  const { authFetch } = useAuth();
  const [selectedLanguage, setSelectedLanguage] = useState<'EN' | 'UR'>('EN');
  const [acknowledgementChecked, setAcknowledgementChecked] = useState(false);
  const [acknowledgementNotes, setAcknowledgementNotes] = useState('');
  const [isSubmittingAck, setIsSubmittingAck] = useState(false);
  const [ackSuccess, setAckSuccess] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  if (!isOpen || !announcement) return null;

  const handleAcknowledge = async () => {
    if (!acknowledgementChecked) {
      setErrorMsg('Please tick the confirmation checkbox to confirm that you have read and understood this notice.');
      return;
    }

    try {
      setIsSubmittingAck(true);
      setErrorMsg(null);
      const res = await authFetch(`/api/announcements/${announcement.id}/acknowledge`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ notes: acknowledgementNotes }),
      });

      if (res.ok) {
        setAckSuccess(true);
        announcement.isAcknowledged = true;
        announcement.acknowledgedAt = new Date().toISOString();
        if (onAcknowledged) {
          onAcknowledged(announcement.id);
        }
      } else {
        const data = await res.json();
        setErrorMsg(data.error || 'Failed to submit acknowledgement.');
      }
    } catch (err: any) {
      setErrorMsg(err.message || 'Error communicating with server.');
    } finally {
      setIsSubmittingAck(false);
    }
  };

  const formatFileSize = (bytes?: number | null) => {
    if (!bytes) return '';
    if (bytes < 1024) return `${bytes} B`;
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
    return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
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

  const isUrgent = announcement.priority === 'URGENT';
  const isImportant = announcement.priority === 'IMPORTANT';

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs overflow-y-auto">
      <div className="bg-white w-full max-w-2xl rounded-2xl shadow-2xl border border-slate-200 overflow-hidden flex flex-col max-h-[90vh]">
        {/* Top Priority Banner if Urgent or Important */}
        {isUrgent && (
          <div className="bg-rose-600 text-white px-4 py-2 text-xs font-bold flex items-center gap-2">
            <ShieldAlert className="w-4 h-4 animate-pulse" />
            <span>URGENT OFFICIAL DIRECTIVE — Immediate Attention Required</span>
          </div>
        )}
        {isImportant && !isUrgent && (
          <div className="bg-amber-500 text-white px-4 py-2 text-xs font-bold flex items-center gap-2">
            <AlertTriangle className="w-4 h-4" />
            <span>IMPORTANT NOTICE — Please Review Carefully</span>
          </div>
        )}

        {/* Header */}
        <div className="p-6 border-b border-slate-200 flex items-start justify-between gap-4 bg-slate-50/50">
          <div className="space-y-2">
            <div className="flex flex-wrap items-center gap-2">
              <span className="px-2.5 py-0.5 text-[11px] font-bold rounded-md bg-indigo-50 text-indigo-700 border border-indigo-200">
                {getCategoryLabel(announcement.category)}
              </span>

              {isUrgent && (
                <span className="px-2.5 py-0.5 text-[11px] font-bold rounded-md bg-rose-100 text-rose-700 border border-rose-300">
                  Urgent
                </span>
              )}
              {isImportant && !isUrgent && (
                <span className="px-2.5 py-0.5 text-[11px] font-bold rounded-md bg-amber-100 text-amber-700 border border-amber-300">
                  Important
                </span>
              )}

              {announcement.acknowledgementRequired && (
                <span className="px-2.5 py-0.5 text-[11px] font-bold rounded-md bg-purple-50 text-purple-700 border border-purple-200 flex items-center gap-1">
                  <CheckCircle2 className="w-3 h-3" />
                  Acknowledgement Required
                </span>
              )}
            </div>

            <h2 className="text-lg font-bold text-slate-900 tracking-tight leading-snug">
              {announcement.title}
            </h2>

            <div className="flex flex-wrap items-center gap-y-1 gap-x-4 text-xs text-slate-500 pt-1">
              <span className="flex items-center gap-1">
                <Calendar className="w-3.5 h-3.5 text-slate-400" />
                Published:{' '}
                {announcement.publishedAt
                  ? formatDateTime(announcement.publishedAt)
                  : 'Pending'}
              </span>

              {announcement.expiresAt && (
                <span className="flex items-center gap-1 text-amber-700">
                  <Clock className="w-3.5 h-3.5 text-amber-500" />
                  Valid Until:{' '}
                  {formatDate(announcement.expiresAt)}
                </span>
              )}

              {announcement.companyName && (
                <span className="flex items-center gap-1">
                  <Building className="w-3.5 h-3.5 text-slate-400" />
                  {announcement.companyName}
                </span>
              )}
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="p-1.5 text-slate-400 hover:text-slate-600 hover:bg-slate-200/60 rounded-xl transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Modal Body */}
        <div className="p-6 space-y-6 overflow-y-auto flex-1">
          {/* Language Switcher for Bilingual Announcements */}
          {announcement.language === 'BOTH' && (
            <div className="flex items-center gap-2 border-b border-slate-200 pb-3">
              <span className="text-xs text-slate-500 font-medium">Select Language:</span>
              <button
                type="button"
                onClick={() => setSelectedLanguage('EN')}
                className={`px-3 py-1 text-xs rounded-lg font-bold transition-all ${
                  selectedLanguage === 'EN'
                    ? 'bg-indigo-600 text-white shadow-xs'
                    : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                }`}
              >
                English
              </button>
              <button
                type="button"
                onClick={() => setSelectedLanguage('UR')}
                className={`px-3 py-1 text-xs rounded-lg font-bold transition-all ${
                  selectedLanguage === 'UR'
                    ? 'bg-indigo-600 text-white shadow-xs'
                    : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                }`}
              >
                اردو (Urdu)
              </button>
            </div>
          )}

          {/* Announcement Message Content */}
          <div className="text-slate-800 text-sm leading-relaxed whitespace-pre-wrap">
            {selectedLanguage === 'UR' && announcement.descriptionUrdu ? (
              <div
                dir="rtl"
                className="text-right font-serif text-base leading-loose p-4 bg-amber-50/40 rounded-xl border border-amber-100 text-slate-900"
                style={{ fontFamily: "'Noto Nastaliq Urdu', 'Jameel Noori Nastaleeq', 'Urdu Typesetting', serif" }}
              >
                {announcement.descriptionUrdu}
              </div>
            ) : (
              <div className="p-4 bg-slate-50 rounded-xl border border-slate-200 text-slate-800">
                {announcement.description}
              </div>
            )}
          </div>

          {/* Attachment Download Box */}
          {announcement.attachmentUrl && (
            <div className="p-4 rounded-xl bg-indigo-50/70 border border-indigo-200 flex items-center justify-between gap-4">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-lg bg-indigo-600 text-white flex items-center justify-center shrink-0">
                  <FileText className="w-5 h-5" />
                </div>
                <div>
                  <div className="text-xs font-bold text-slate-900 truncate max-w-xs sm:max-w-md">
                    {announcement.attachmentName || 'Official Attachment Document'}
                  </div>
                  <div className="text-[11px] text-slate-500">
                    {formatFileSize(announcement.attachmentSize)} {announcement.attachmentType ? `• ${announcement.attachmentType}` : ''}
                  </div>
                </div>
              </div>

              <a
                href={announcement.attachmentUrl}
                target="_blank"
                rel="noopener noreferrer"
                download={announcement.attachmentName || 'announcement_attachment'}
                className="px-3 py-2 bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold rounded-lg flex items-center gap-1.5 transition-colors shrink-0 shadow-xs"
              >
                <Download className="w-4 h-4" />
                <span>Download</span>
              </a>
            </div>
          )}

          {/* Acknowledgement Status & Action Section */}
          {announcement.acknowledgementRequired && (
            <div className="border-t border-slate-200 pt-5 space-y-4">
              <h4 className="text-xs font-bold uppercase tracking-wider text-slate-500 flex items-center gap-1.5">
                <CheckCircle2 className="w-4 h-4 text-purple-600" />
                <span>Official Acknowledgement Status</span>
              </h4>

              {announcement.isAcknowledged || ackSuccess ? (
                <div className="p-4 bg-emerald-50 border border-emerald-200 rounded-xl flex items-center gap-3 text-emerald-800 text-xs">
                  <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0" />
                  <div>
                    <div className="font-bold">You have formally acknowledged this announcement.</div>
                    <div className="text-[11px] text-emerald-700 mt-0.5">
                      Acknowledged on{' '}
                      {announcement.acknowledgedAt
                        ? formatDateTime(announcement.acknowledgedAt)
                        : 'Just now'}
                    </div>
                  </div>
                </div>
              ) : (
                <div className="p-4 bg-purple-50/70 border border-purple-200 rounded-xl space-y-3">
                  <div className="text-xs text-purple-950 leading-relaxed font-medium">
                    This official announcement requires mandatory employee acknowledgement. Please confirm that you have reviewed the contents and instructions.
                  </div>

                  <label className="flex items-start gap-2.5 text-xs text-slate-800 cursor-pointer select-none">
                    <input
                      type="checkbox"
                      checked={acknowledgementChecked}
                      onChange={(e) => setAcknowledgementChecked(e.target.checked)}
                      className="mt-0.5 rounded text-purple-600 focus:ring-purple-500 w-4 h-4"
                    />
                    <span>
                      I hereby acknowledge that I have read, understood, and accept the information and directives set forth in this announcement.
                    </span>
                  </label>

                  <div>
                    <input
                      type="text"
                      placeholder="Optional remarks or acknowledgement notes (optional)..."
                      value={acknowledgementNotes}
                      onChange={(e) => setAcknowledgementNotes(e.target.value)}
                      className="w-full px-3 py-1.5 text-xs border border-purple-200 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-purple-500"
                    />
                  </div>

                  {errorMsg && (
                    <div className="text-xs text-rose-600 font-semibold flex items-center gap-1">
                      <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                      <span>{errorMsg}</span>
                    </div>
                  )}

                  <button
                    type="button"
                    onClick={handleAcknowledge}
                    disabled={isSubmittingAck}
                    className="w-full sm:w-auto px-4 py-2 bg-purple-600 hover:bg-purple-700 text-white text-xs font-bold rounded-lg transition-colors flex items-center justify-center gap-2 shadow-xs cursor-pointer disabled:opacity-50"
                  >
                    <CheckCircle2 className="w-4 h-4" />
                    <span>{isSubmittingAck ? 'Submitting...' : 'Confirm Acknowledgement'}</span>
                  </button>
                </div>
              )}
            </div>
          )}
        </div>

        {/* Modal Footer */}
        <div className="p-4 border-t border-slate-200 bg-slate-50 flex items-center justify-between text-xs text-slate-500">
          <div>
            Version {announcement.version} • Status: {formatStatusLabel(announcement.status)}
          </div>
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 bg-slate-200 hover:bg-slate-300 text-slate-800 font-semibold rounded-lg transition-colors cursor-pointer"
          >
            Close
          </button>
        </div>
      </div>
    </div>
  );
};
