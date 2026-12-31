import React, { useState, useEffect } from 'react';
import {
  Megaphone,
  CheckCircle2,
  AlertCircle,
  AlertTriangle,
  Clock,
  Calendar,
  Search,
  Filter,
  RefreshCw,
  FileText,
  Building,
  Check,
  ChevronRight,
  ShieldAlert,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext.tsx';
import { AnnouncementReaderModal, AnnouncementItem } from './AnnouncementReaderModal.tsx';
import { formatDate } from '../../utils/dateUtils.ts';

interface AnnouncementEmployeeListProps {
  onUnreadCountChange?: (unreadCount: number) => void;
}

export const AnnouncementEmployeeList: React.FC<AnnouncementEmployeeListProps> = ({
  onUnreadCountChange,
}) => {
  const { authFetch } = useAuth();
  const [announcements, setAnnouncements] = useState<AnnouncementItem[]>([]);
  const [unreadCount, setUnreadCount] = useState<number>(0);
  const [pendingAckCount, setPendingAckCount] = useState<number>(0);
  const [selectedCategory, setSelectedCategory] = useState<string>('ALL');
  const [selectedPriority, setSelectedPriority] = useState<string>('ALL');
  const [selectedFilter, setSelectedFilter] = useState<'ALL' | 'UNREAD' | 'PENDING_ACK'>('ALL');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [loading, setLoading] = useState(false);

  // Active modal
  const [activeAnnouncement, setActiveAnnouncement] = useState<AnnouncementItem | null>(null);
  const [isModalOpen, setIsModalOpen] = useState(false);

  const fetchAnnouncements = async () => {
    try {
      setLoading(true);
      const params = new URLSearchParams();
      params.set('view', 'employee');
      params.set('limit', '50');

      if (selectedCategory !== 'ALL') params.set('category', selectedCategory);
      if (selectedPriority !== 'ALL') params.set('priority', selectedPriority);
      if (searchQuery.trim()) params.set('search', searchQuery.trim());

      const res = await authFetch(`/api/announcements?${params.toString()}`);
      if (res.ok) {
        const data = await res.json();
        setAnnouncements(data.announcements || []);
        setUnreadCount(data.unreadCount || 0);
        setPendingAckCount(data.pendingAckCount || 0);

        if (onUnreadCountChange) {
          onUnreadCountChange(data.unreadCount || 0);
        }
      }
    } catch (err) {
      console.warn('Failed to fetch announcements:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchAnnouncements();
  }, [selectedCategory, selectedPriority]);

  const handleOpenAnnouncement = async (item: AnnouncementItem) => {
    setActiveAnnouncement(item);
    setIsModalOpen(true);

    // Auto mark as read if not yet read
    if (!item.isRead) {
      try {
        await authFetch(`/api/announcements/${item.id}/read`, { method: 'POST' });
        setAnnouncements((prev) =>
          prev.map((a) => (a.id === item.id ? { ...a, isRead: true, readAt: new Date().toISOString() } : a))
        );
        setUnreadCount((prev) => Math.max(0, prev - 1));
      } catch (err) {
        console.warn('Failed to mark announcement as read:', err);
      }
    }
  };

  const handleAcknowledged = (announcementId: string) => {
    setAnnouncements((prev) =>
      prev.map((a) =>
        a.id === announcementId
          ? { ...a, isAcknowledged: true, acknowledgedAt: new Date().toISOString() }
          : a
      )
    );
    setPendingAckCount((prev) => Math.max(0, prev - 1));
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
      SAFETY_EMERGENCY: 'Safety & Security',
      MANAGEMENT_NOTICE: 'Management Notice',
      FACILITY_CLOSURE: 'Facility & Office Closure',
      COMPANY_EVENTS: 'Company Events',
      OTHER: 'Other Notice',
    };
    return map[cat] || cat;
  };

  // Client-side quick filter
  const filteredAnnouncements = announcements.filter((item) => {
    if (selectedFilter === 'UNREAD') return !item.isRead;
    if (selectedFilter === 'PENDING_ACK') return item.acknowledgementRequired && !item.isAcknowledged;
    return true;
  });

  return (
    <div className="space-y-6">
      {/* Top Highlights Banner */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-2xs flex items-center justify-between">
          <div>
            <div className="text-xs font-semibold text-slate-500">Active Circulars</div>
            <div className="text-2xl font-bold text-slate-900 mt-1">{announcements.length}</div>
          </div>
          <div className="w-10 h-10 rounded-xl bg-indigo-50 text-indigo-600 flex items-center justify-center">
            <Megaphone className="w-5 h-5" />
          </div>
        </div>

        <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-2xs flex items-center justify-between">
          <div>
            <div className="text-xs font-semibold text-slate-500">Unread Circulars</div>
            <div className={`text-2xl font-bold mt-1 ${unreadCount > 0 ? 'text-rose-600' : 'text-slate-900'}`}>
              {unreadCount}
            </div>
          </div>
          <div className="w-10 h-10 rounded-xl bg-rose-50 text-rose-600 flex items-center justify-center">
            <AlertCircle className="w-5 h-5" />
          </div>
        </div>

        <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-2xs flex items-center justify-between">
          <div>
            <div className="text-xs font-semibold text-slate-500">Pending Acknowledgements</div>
            <div className={`text-2xl font-bold mt-1 ${pendingAckCount > 0 ? 'text-purple-600' : 'text-slate-900'}`}>
              {pendingAckCount}
            </div>
          </div>
          <div className="w-10 h-10 rounded-xl bg-purple-50 text-purple-600 flex items-center justify-center">
            <CheckCircle2 className="w-5 h-5" />
          </div>
        </div>
      </div>

      {/* Filter and Search Bar */}
      <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-xs flex flex-col md:flex-row items-center justify-between gap-3">
        {/* Quick View Filter */}
        <div className="flex bg-slate-100 p-1 rounded-lg text-xs font-semibold w-full md:w-auto">
          <button
            type="button"
            onClick={() => setSelectedFilter('ALL')}
            className={`px-3 py-1.5 rounded-md transition-all ${
              selectedFilter === 'ALL'
                ? 'bg-white text-slate-900 shadow-2xs font-bold'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            All Announcements
          </button>

          <button
            type="button"
            onClick={() => setSelectedFilter('UNREAD')}
            className={`px-3 py-1.5 rounded-md transition-all flex items-center gap-1.5 ${
              selectedFilter === 'UNREAD'
                ? 'bg-white text-slate-900 shadow-2xs font-bold'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <span>Unread</span>
            {unreadCount > 0 && (
              <span className="w-4 h-4 rounded-full bg-rose-500 text-white text-[9px] flex items-center justify-center font-bold">
                {unreadCount}
              </span>
            )}
          </button>

          <button
            type="button"
            onClick={() => setSelectedFilter('PENDING_ACK')}
            className={`px-3 py-1.5 rounded-md transition-all flex items-center gap-1.5 ${
              selectedFilter === 'PENDING_ACK'
                ? 'bg-white text-slate-900 shadow-2xs font-bold'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <span>Requires Action</span>
            {pendingAckCount > 0 && (
              <span className="w-4 h-4 rounded-full bg-purple-600 text-white text-[9px] flex items-center justify-center font-bold">
                {pendingAckCount}
              </span>
            )}
          </button>
        </div>

        {/* Category & Priority Selectors */}
        <div className="flex flex-wrap items-center gap-2 w-full md:w-auto">
          <select
            value={selectedCategory}
            onChange={(e) => setSelectedCategory(e.target.value)}
            className="px-3 py-1.5 text-xs font-semibold bg-slate-50 border border-slate-200 rounded-lg text-slate-700 focus:outline-none focus:ring-2 focus:ring-indigo-500"
          >
            <option value="ALL">All Categories</option>
            <option value="PUBLIC_HOLIDAYS">Public Holidays & Eid</option>
            <option value="ATTENDANCE_HOURS">Attendance & Working Hours</option>
            <option value="HR_POLICIES">HR Policies & Procedures</option>
            <option value="FACILITY_CLOSURE">Facility & Office Closures</option>
            <option value="TRAINING_MEETINGS">Training & Meetings</option>
            <option value="SAFETY_EMERGENCY">Safety & Emergency Notices</option>
            <option value="COMPANY_EVENTS">Company Events</option>
            <option value="GENERAL">General Circulars</option>
          </select>

          <select
            value={selectedPriority}
            onChange={(e) => setSelectedPriority(e.target.value)}
            className="px-3 py-1.5 text-xs font-semibold bg-slate-50 border border-slate-200 rounded-lg text-slate-700 focus:outline-none focus:ring-2 focus:ring-indigo-500"
          >
            <option value="ALL">All Priorities</option>
            <option value="URGENT">Urgent Priority</option>
            <option value="IMPORTANT">Important Priority</option>
            <option value="NORMAL">Normal Priority</option>
          </select>

          <button
            type="button"
            onClick={fetchAnnouncements}
            disabled={loading}
            className="p-1.5 text-slate-500 hover:text-indigo-600 hover:bg-slate-100 rounded-lg border border-slate-200 transition-colors cursor-pointer"
            title="Refresh announcements"
          >
            <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin text-indigo-600' : ''}`} />
          </button>
        </div>
      </div>

      {/* Announcements List */}
      <div className="space-y-3">
        {loading && announcements.length === 0 ? (
          <div className="bg-white p-12 rounded-2xl border border-slate-200 text-center text-slate-400 text-xs">
            <RefreshCw className="w-6 h-6 animate-spin mx-auto text-indigo-600 mb-2" />
            Loading official announcements...
          </div>
        ) : filteredAnnouncements.length === 0 ? (
          <div className="bg-white p-12 rounded-2xl border border-slate-200 text-center text-slate-500 text-xs space-y-2">
            <div className="w-12 h-12 rounded-2xl bg-slate-100 text-slate-400 flex items-center justify-center mx-auto">
              <Megaphone className="w-6 h-6" />
            </div>
            <div className="font-bold text-slate-700 text-sm">No announcements found</div>
            <p className="text-slate-400 max-w-sm mx-auto">
              {selectedFilter === 'UNREAD'
                ? 'You are all caught up! There are no unread announcements.'
                : selectedFilter === 'PENDING_ACK'
                ? 'All mandatory notices have been acknowledged.'
                : 'No announcements match the selected filter criteria.'}
            </p>
          </div>
        ) : (
          filteredAnnouncements.map((item) => {
            const isUrgent = item.priority === 'URGENT';
            const isImportant = item.priority === 'IMPORTANT';

            return (
              <div
                key={item.id}
                onClick={() => handleOpenAnnouncement(item)}
                className={`p-5 rounded-2xl border transition-all cursor-pointer bg-white hover:shadow-md flex flex-col md:flex-row md:items-center justify-between gap-4 ${
                  !item.isRead
                    ? 'border-indigo-300 ring-1 ring-indigo-100'
                    : 'border-slate-200'
                } ${
                  isUrgent
                    ? 'border-l-4 border-l-rose-500 bg-rose-50/10'
                    : isImportant
                    ? 'border-l-4 border-l-amber-500 bg-amber-50/10'
                    : ''
                }`}
              >
                <div className="space-y-2 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="px-2 py-0.5 text-[11px] font-bold rounded-md bg-indigo-50 text-indigo-700 border border-indigo-200">
                      {getCategoryLabel(item.category)}
                    </span>

                    {isUrgent && (
                      <span className="px-2 py-0.5 text-[11px] font-bold rounded-md bg-rose-100 text-rose-700 border border-rose-300 flex items-center gap-1">
                        <ShieldAlert className="w-3 h-3" />
                        Urgent
                      </span>
                    )}

                    {isImportant && !isUrgent && (
                      <span className="px-2 py-0.5 text-[11px] font-bold rounded-md bg-amber-100 text-amber-700 border border-amber-300 flex items-center gap-1">
                        <AlertTriangle className="w-3 h-3" />
                        Important
                      </span>
                    )}

                    {item.acknowledgementRequired && (
                      <span
                        className={`px-2 py-0.5 text-[11px] font-bold rounded-md border flex items-center gap-1 ${
                          item.isAcknowledged
                            ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                            : 'bg-purple-50 text-purple-700 border-purple-200 animate-pulse'
                        }`}
                      >
                        <CheckCircle2 className="w-3 h-3" />
                        {item.isAcknowledged ? 'Acknowledged' : 'Acknowledgement Required'}
                      </span>
                    )}

                    {!item.isRead && (
                      <span className="px-2 py-0.5 text-[11px] font-bold rounded-md bg-rose-500 text-white">
                        NEW
                      </span>
                    )}
                  </div>

                  <h3 className="text-sm font-bold text-slate-900 hover:text-indigo-600 transition-colors">
                    {item.title}
                  </h3>

                  <p className="text-xs text-slate-500 line-clamp-2 leading-relaxed">
                    {item.description}
                  </p>

                  <div className="flex flex-wrap items-center gap-y-1 gap-x-4 text-[11px] text-slate-400 pt-1">
                    <span className="flex items-center gap-1">
                      <Calendar className="w-3 h-3 text-slate-400" />
                      {item.publishedAt
                        ? formatDate(item.publishedAt)
                        : 'Draft'}
                    </span>

                    {item.expiresAt && (
                      <span className="flex items-center gap-1 text-amber-700">
                        <Clock className="w-3 h-3 text-amber-500" />
                        Expires:{' '}
                        {formatDate(item.expiresAt)}
                      </span>
                    )}

                    {item.attachmentUrl && (
                      <span className="flex items-center gap-1 text-indigo-600 font-semibold">
                        <FileText className="w-3 h-3" />
                        Attachment available
                      </span>
                    )}
                  </div>
                </div>

                <div className="flex items-center gap-2 self-end md:self-center shrink-0">
                  <span className="text-xs font-semibold text-indigo-600 flex items-center gap-1">
                    <span>Read Details</span>
                    <ChevronRight className="w-4 h-4" />
                  </span>
                </div>
              </div>
            );
          })
        )}
      </div>

      {/* Reader Modal */}
      <AnnouncementReaderModal
        announcement={activeAnnouncement}
        isOpen={isModalOpen}
        onClose={() => setIsModalOpen(false)}
        onAcknowledged={handleAcknowledged}
      />
    </div>
  );
};
