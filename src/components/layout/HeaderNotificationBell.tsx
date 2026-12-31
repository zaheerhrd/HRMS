import React, { useState, useEffect, useRef } from 'react';
import {
  Bell,
  Check,
  CheckCheck,
  Clock,
  ExternalLink,
  Calendar,
  AlertCircle,
  FileText,
  Cake,
  Award,
  Sparkles,
  ShieldCheck,
  ChevronRight,
  Inbox,
  Megaphone,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext.tsx';
import type { ActiveNavView } from './Sidebar.tsx';
import { AnnouncementReaderModal, AnnouncementItem } from '../notifications/AnnouncementReaderModal.tsx';
import { formatDate } from '../../utils/dateUtils.ts';
import { formatStatusLabel } from '../../utils/uiLabels.ts';

interface InAppNotification {
  id: string;
  companyId?: string | null;
  title: string;
  message: string;
  type: string;
  category?: string;
  priority?: string;
  sourceModule?: string;
  actionUrl?: string | null;
  isRead: boolean;
  createdAt: string;
}

interface HeaderNotificationBellProps {
  onNavigate?: (view: ActiveNavView) => void;
}

export const HeaderNotificationBell: React.FC<HeaderNotificationBellProps> = ({ onNavigate }) => {
  const { authFetch, currentUser, hasRole } = useAuth();
  const [isOpen, setIsOpen] = useState(false);
  const [notifications, setNotifications] = useState<InAppNotification[]>([]);
  const [unreadCount, setUnreadCount] = useState<number>(0);
  const [announcements, setAnnouncements] = useState<AnnouncementItem[]>([]);
  const [unreadAnnouncementsCount, setUnreadAnnouncementsCount] = useState<number>(0);
  const [activeTab, setActiveTab] = useState<'all' | 'unread' | 'announcements'>('unread');
  const [loading, setLoading] = useState(false);
  const [readerModalItem, setReaderModalItem] = useState<AnnouncementItem | null>(null);
  const [isReaderOpen, setIsReaderOpen] = useState(false);
  const dropdownRef = useRef<HTMLDivElement>(null);

  // Close when clicking outside
  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target as Node)) {
        setIsOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const fetchNotifications = async () => {
    try {
      setLoading(true);
      const [notifRes, annRes] = await Promise.all([
        authFetch('/api/notifications?limit=20'),
        authFetch('/api/announcements?view=employee&limit=10'),
      ]);

      if (notifRes.ok) {
        const data = await notifRes.json();
        setNotifications(data.notifications || []);
        setUnreadCount(data.unreadCount || 0);
      }

      if (annRes.ok) {
        const annData = await annRes.json();
        setAnnouncements(annData.announcements || []);
        setUnreadAnnouncementsCount(annData.unreadCount || 0);
      }
    } catch (err) {
      console.warn('Failed to fetch in-app notifications and announcements:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchNotifications();
    const interval = setInterval(fetchNotifications, 30000); // Polling every 30s
    return () => clearInterval(interval);
  }, []);

  const handleMarkAsRead = async (id: string, e?: React.MouseEvent) => {
    if (e) e.stopPropagation();
    try {
      const res = await authFetch(`/api/notifications/${id}/read`, { method: 'PATCH' });
      if (res.ok) {
        setNotifications((prev) =>
          prev.map((n) => (n.id === id ? { ...n, isRead: true } : n))
        );
        setUnreadCount((prev) => Math.max(0, prev - 1));
      }
    } catch (err) {
      console.warn('Failed to mark notification as read:', err);
    }
  };

  const handleMarkAllAsRead = async () => {
    try {
      const res = await authFetch('/api/notifications/mark-all-read', { method: 'POST' });
      if (res.ok) {
        setNotifications((prev) => prev.map((n) => ({ ...n, isRead: true })));
        setUnreadCount(0);
      }
    } catch (err) {
      console.warn('Failed to mark all as read:', err);
    }
  };

  const handleItemClick = (notif: InAppNotification) => {
    if (!notif.isRead) {
      handleMarkAsRead(notif.id);
    }
    setIsOpen(false);

    if (notif.actionUrl) {
      // Map standard routes to views if applicable
      const url = notif.actionUrl.toLowerCase();
      if (url.includes('announcement') || notif.sourceModule === 'ANNOUNCEMENTS') {
        onNavigate?.('notifications-announcements');
      } else if (url.includes('poll') || notif.sourceModule === 'POLLS' || notif.sourceModule === 'notifications') {
        onNavigate?.('notifications-polls');
      } else if (url.includes('survey') || notif.sourceModule === 'SURVEYS') {
        onNavigate?.('notifications-surveys');
      } else if (url.includes('suggestion') || notif.sourceModule === 'SUGGESTIONS') {
        onNavigate?.('notifications-suggestions');
      } else if (url.includes('event') || notif.sourceModule === 'EVENTS') {
        onNavigate?.('notifications-events');
      } else if (url.includes('leave')) {
        onNavigate?.('leave-applications');
      } else if (url.includes('approval') && (currentUser?.isSuperAdmin || hasRole(['SUPER_ADMIN', 'SYS_ADMIN', 'HR_ADMIN', 'HR_MANAGER']))) {
        onNavigate?.('approvals');
      } else if ((url.includes('employee') || url.includes('personnel') || url.includes('document')) && (currentUser?.isSuperAdmin || hasRole(['SUPER_ADMIN', 'SYS_ADMIN', 'HR_ADMIN', 'HR_MANAGER']))) {
        onNavigate?.('employees');
      } else if (url.includes('attendance')) {
        onNavigate?.('attendance-daily');
      } else {
        onNavigate?.('notifications-inbox');
      }
    } else {
      onNavigate?.('notifications-inbox');
    }

  };

  const getCategoryIcon = (category?: string, priority?: string) => {
    switch (category) {
      case 'APPROVAL':
        return <ShieldCheck className="w-4 h-4 text-amber-600" />;
      case 'LEAVE':
        return <Calendar className="w-4 h-4 text-emerald-600" />;
      case 'ATTENDANCE':
        return <Clock className="w-4 h-4 text-blue-600" />;
      case 'GREETING':
        return <Cake className="w-4 h-4 text-pink-600" />;
      case 'REMINDER':
        return <AlertCircle className="w-4 h-4 text-indigo-600" />;
      default:
        return priority === 'URGENT' ? (
          <AlertCircle className="w-4 h-4 text-rose-600" />
        ) : (
          <Bell className="w-4 h-4 text-slate-500" />
        );
    }
  };

  const formatRelativeTime = (isoDate: string) => {
    try {
      const diffMs = Date.now() - new Date(isoDate).getTime();
      const mins = Math.floor(diffMs / 60000);
      if (mins < 1) return 'Just now';
      if (mins < 60) return `${mins}m ago`;
      const hours = Math.floor(mins / 60);
      if (hours < 24) return `${hours}h ago`;
      const days = Math.floor(hours / 24);
      if (days < 7) return `${days}d ago`;
      return formatDate(isoDate, '');
    } catch {
      return '';
    }
  };

  const displayedList = notifications.filter((n) =>
    activeTab === 'unread' ? !n.isRead : true
  );

  return (
    <div className="relative" ref={dropdownRef}>
      {/* Bell Trigger Button */}
      <button
        type="button"
        onClick={() => {
          setIsOpen(!isOpen);
          if (!isOpen) fetchNotifications();
        }}
        className="relative p-2 text-slate-600 hover:text-indigo-600 hover:bg-slate-100 rounded-lg transition-colors cursor-pointer"
        aria-label="Open notifications"
        title="In-App Notifications & Announcements"
      >
        <Bell className="w-5 h-5" />
        {(unreadCount + unreadAnnouncementsCount) > 0 && (
          <span className="absolute top-1 right-1 flex items-center justify-center min-w-[18px] h-[18px] px-1 text-[10px] font-bold text-white bg-rose-500 rounded-full shadow-xs animate-pulse">
            {(unreadCount + unreadAnnouncementsCount) > 99 ? '99+' : (unreadCount + unreadAnnouncementsCount)}
          </span>
        )}
      </button>

      {/* Popover Dropdown */}
      {isOpen && (
        <div className="absolute right-0 mt-2 w-80 sm:w-96 bg-white rounded-xl shadow-xl border border-slate-200 z-50 overflow-hidden animate-in fade-in slide-in-from-top-2 duration-150">
          {/* Header */}
          <div className="px-4 py-3 bg-slate-900 text-white flex items-center justify-between">
            <div className="flex items-center gap-2">
              <span className="font-bold text-sm tracking-tight">Notifications</span>
              {unreadCount > 0 ? (
                <span className="px-2 py-0.5 text-[10px] font-semibold bg-rose-500/90 text-white rounded-full">
                  {unreadCount} new
                </span>
              ) : (
                <span className="px-2 py-0.5 text-[10px] font-medium bg-slate-800 text-slate-400 rounded-full">
                  All caught up
                </span>
              )}
            </div>

            {unreadCount > 0 && (
              <button
                type="button"
                onClick={handleMarkAllAllRead => handleMarkAllAsRead()}
                className="text-xs text-indigo-300 hover:text-white flex items-center gap-1 font-medium transition-colors"
              >
                <CheckCheck className="w-3.5 h-3.5" />
                <span>Mark all read</span>
              </button>
            )}
          </div>

          {/* Tab Selector */}
          <div className="flex border-b border-slate-100 bg-slate-50/80 px-3 pt-2 text-xs font-semibold gap-1">
            <button
              type="button"
              onClick={() => setActiveTab('unread')}
              className={`pb-2 px-2 border-b-2 transition-colors ${
                activeTab === 'unread'
                  ? 'border-indigo-600 text-indigo-600 font-bold'
                  : 'border-transparent text-slate-500 hover:text-slate-800'
              }`}
            >
              Unread ({unreadCount})
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('all')}
              className={`pb-2 px-2 border-b-2 transition-colors ${
                activeTab === 'all'
                  ? 'border-indigo-600 text-indigo-600 font-bold'
                  : 'border-transparent text-slate-500 hover:text-slate-800'
              }`}
            >
              All ({notifications.length})
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('announcements')}
              className={`pb-2 px-2 border-b-2 transition-colors flex items-center gap-1 ${
                activeTab === 'announcements'
                  ? 'border-indigo-600 text-indigo-600 font-bold'
                  : 'border-transparent text-slate-500 hover:text-slate-800'
              }`}
            >
              <Megaphone className="w-3.5 h-3.5" />
              <span>Notices ({announcements.length})</span>
              {unreadAnnouncementsCount > 0 && (
                <span className="w-4 h-4 rounded-full bg-rose-500 text-white text-[9px] flex items-center justify-center font-bold">
                  {unreadAnnouncementsCount}
                </span>
              )}
            </button>
          </div>

          {/* List Area */}
          <div className="max-h-96 overflow-y-auto divide-y divide-slate-100">
            {activeTab === 'announcements' ? (
              announcements.length === 0 ? (
                <div className="py-12 px-4 text-center">
                  <div className="w-10 h-10 rounded-full bg-slate-100 text-slate-400 flex items-center justify-center mx-auto mb-2">
                    <Megaphone className="w-5 h-5" />
                  </div>
                  <p className="text-xs font-semibold text-slate-700">No active circulars</p>
                  <p className="text-[11px] text-slate-400 mt-0.5">There are no published company announcements.</p>
                </div>
              ) : (
                announcements.map((ann) => (
                  <div
                    key={ann.id}
                    onClick={() => {
                      setReaderModalItem(ann);
                      setIsReaderOpen(true);
                      setIsOpen(false);
                    }}
                    className={`p-3.5 transition-colors cursor-pointer flex gap-3 hover:bg-slate-50 relative group ${
                      !ann.isRead ? 'bg-indigo-50/30' : 'bg-white'
                    } ${ann.priority === 'URGENT' ? 'border-l-2 border-l-rose-500' : ''}`}
                  >
                    <div className="mt-0.5 shrink-0">
                      <div className="w-8 h-8 rounded-lg bg-indigo-50 text-indigo-600 flex items-center justify-center">
                        <Megaphone className="w-4 h-4" />
                      </div>
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="flex items-start justify-between gap-1">
                        <h4 className={`text-xs truncate ${!ann.isRead ? 'text-slate-900 font-bold' : 'text-slate-700'}`}>
                          {ann.title}
                        </h4>
                        <span className="text-[10px] text-slate-400 shrink-0">
                          {ann.publishedAt ? formatDate(ann.publishedAt) : ''}
                        </span>
                      </div>
                      <p className="text-xs text-slate-500 mt-0.5 line-clamp-1">{ann.description}</p>
                      <div className="flex items-center gap-2 mt-1.5">
                        <span className="text-[10px] font-semibold text-indigo-600 bg-indigo-50 px-1.5 py-0.5 rounded">
                          {formatStatusLabel(ann.category)}
                        </span>
                        {ann.priority === 'URGENT' && (
                          <span className="text-[10px] font-bold text-rose-700 bg-rose-100 px-1.5 py-0.5 rounded">
                            Urgent
                          </span>
                        )}
                        {ann.acknowledgementRequired && !ann.isAcknowledged && (
                          <span className="text-[10px] font-bold text-purple-700 bg-purple-100 px-1.5 py-0.5 rounded">
                            Signoff Required
                          </span>
                        )}
                      </div>
                    </div>
                  </div>
                ))
              )
            ) : displayedList.length === 0 ? (
              <div className="py-12 px-4 text-center">
                <div className="w-10 h-10 rounded-full bg-slate-100 text-slate-400 flex items-center justify-center mx-auto mb-2">
                  <Inbox className="w-5 h-5" />
                </div>
                <p className="text-xs font-semibold text-slate-700">No {activeTab} notifications</p>
                <p className="text-[11px] text-slate-400 mt-0.5">
                  {activeTab === 'unread'
                    ? "You're all caught up with your tasks and alerts."
                    : 'No notification records found.'}
                </p>
              </div>
            ) : (
              displayedList.map((notif) => (
                <div
                  key={notif.id}
                  onClick={() => handleItemClick(notif)}
                  className={`p-3.5 transition-colors cursor-pointer flex gap-3 hover:bg-slate-50 relative group ${
                    !notif.isRead ? 'bg-indigo-50/30' : 'bg-white'
                  }`}
                >
                  {/* Category Icon */}
                  <div className="mt-0.5 shrink-0">
                    <div className="w-8 h-8 rounded-lg bg-slate-100 flex items-center justify-center">
                      {getCategoryIcon(notif.category, notif.priority)}
                    </div>
                  </div>

                  {/* Content */}
                  <div className="flex-1 min-w-0">
                    <div className="flex items-start justify-between gap-1">
                      <h4 className={`text-xs font-semibold truncate ${!notif.isRead ? 'text-slate-900 font-bold' : 'text-slate-700'}`}>
                        {notif.title}
                      </h4>
                      <span className="text-[10px] text-slate-400 shrink-0 whitespace-nowrap">
                        {formatRelativeTime(notif.createdAt)}
                      </span>
                    </div>

                    <p className="text-xs text-slate-600 mt-0.5 line-clamp-2 leading-relaxed">
                      {notif.message}
                    </p>

                    <div className="flex items-center gap-2 mt-2">
                      {notif.category && (
                        <span className="inline-block text-[10px] font-medium px-1.5 py-0.5 rounded bg-slate-100 text-slate-600">
                          {formatStatusLabel(notif.category)}
                        </span>
                      )}
                      {notif.priority === 'URGENT' && (
                        <span className="inline-block text-[10px] font-bold px-1.5 py-0.5 rounded bg-rose-100 text-rose-700">
                          Urgent
                        </span>
                      )}
                      {notif.actionUrl && (
                        <span className="text-[11px] font-medium text-indigo-600 group-hover:underline flex items-center gap-0.5 ml-auto">
                          Take action <ExternalLink className="w-2.5 h-2.5" />
                        </span>
                      )}
                    </div>
                  </div>

                  {/* Unread dot / Mark read button */}
                  {!notif.isRead && (
                    <button
                      type="button"
                      onClick={(e) => handleMarkAsRead(notif.id, e)}
                      title="Mark as read"
                      className="shrink-0 self-center opacity-0 group-hover:opacity-100 p-1 hover:bg-slate-200 rounded text-slate-400 hover:text-slate-700 transition-opacity"
                    >
                      <Check className="w-3.5 h-3.5" />
                    </button>
                  )}
                  {!notif.isRead && (
                    <span className="w-2 h-2 rounded-full bg-indigo-600 shrink-0 self-center group-hover:hidden"></span>
                  )}
                </div>
              ))
            )}
          </div>

          {/* Footer */}
          <div className="p-2.5 bg-slate-50 border-t border-slate-100 flex items-center justify-between text-xs">
            <button
              type="button"
              onClick={() => {
                setIsOpen(false);
                onNavigate?.('notifications-inbox' as any);
              }}
              className="text-xs font-semibold text-indigo-600 hover:text-indigo-700 flex items-center gap-1 mx-auto transition-colors"
            >
              <span>View Full Notifications Inbox</span>
              <ChevronRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      )}

      {/* Live Announcement Reader Modal */}
      <AnnouncementReaderModal
        announcement={readerModalItem}
        isOpen={isReaderOpen}
        onClose={() => setIsReaderOpen(false)}
        onAcknowledged={(id) => {
          setAnnouncements((prev) =>
            prev.map((a) => (a.id === id ? { ...a, isAcknowledged: true } : a))
          );
          setUnreadAnnouncementsCount((prev) => Math.max(0, prev - 1));
        }}
      />
    </div>
  );
};
