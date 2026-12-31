import React, { useState, useEffect } from 'react';
import {
  Bell,
  Check,
  CheckCheck,
  Clock,
  ExternalLink,
  Search,
  Filter,
  RefreshCw,
  Calendar,
  AlertCircle,
  FileText,
  Cake,
  Award,
  Sparkles,
  ShieldCheck,
  Inbox,
  ChevronRight,
  TrendingUp,
  Megaphone,
  Vote,
  ClipboardCheck,
  Lightbulb,
  CalendarCheck,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext.tsx';
import type { ActiveNavView } from '../layout/Sidebar.tsx';
import { AnnouncementEmployeeList } from './AnnouncementEmployeeList.tsx';
import { PollsEmployeeListView } from './PollsEmployeeListView.tsx';
import { SurveysEmployeeListView } from './SurveysEmployeeListView.tsx';
import { SuggestionsEmployeeView } from './SuggestionsEmployeeView.tsx';
import { EventsEmployeeView } from './EventsEmployeeView.tsx';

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

interface NotificationInboxViewProps {
  onNavigate?: (view: ActiveNavView) => void;
  initialTab?: 'notifications' | 'announcements' | 'polls' | 'surveys' | 'suggestions' | 'events';
}

export const NotificationInboxView: React.FC<NotificationInboxViewProps> = ({ onNavigate, initialTab = 'notifications' }) => {
  const { authFetch, currentUser, hasRole } = useAuth();
  const [mainTab, setMainTab] = useState<'notifications' | 'announcements' | 'polls' | 'surveys' | 'suggestions' | 'events'>(initialTab);
  const [announcementUnreadCount, setAnnouncementUnreadCount] = useState<number>(0);
  const [activePollsCount, setActivePollsCount] = useState<number>(0);
  const [notifications, setNotifications] = useState<InAppNotification[]>([]);
  const [unreadCount, setUnreadCount] = useState<number>(0);
  const [activeTab, setActiveTab] = useState<'all' | 'unread' | 'read'>('all');
  const [selectedCategory, setSelectedCategory] = useState<string>('ALL');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [loading, setLoading] = useState(false);

  const fetchNotifications = async () => {
    try {
      setLoading(true);
      const params = new URLSearchParams();
      params.set('limit', '100');
      if (activeTab !== 'all') params.set('filter', activeTab);
      if (selectedCategory !== 'ALL') params.set('category', selectedCategory);
      if (searchQuery.trim()) params.set('search', searchQuery.trim());

      const res = await authFetch(`/api/notifications?${params.toString()}`);
      if (res.ok) {
        const data = await res.json();
        setNotifications(data.notifications || []);
        setUnreadCount(data.unreadCount || 0);
      }
    } catch (err) {
      console.warn('Failed to fetch notifications:', err);
    } finally {
      setLoading(false);
    }
  };

  const fetchAnnouncementCount = async () => {
    try {
      const res = await authFetch('/api/announcements?limit=1');
      if (res.ok) {
        const data = await res.json();
        setAnnouncementUnreadCount(data.unreadCount || 0);
      }
    } catch (err) {
      console.warn('Failed to fetch announcements count:', err);
    }
  };

  const fetchPollsCount = async () => {
    try {
      const res = await authFetch('/api/polls/my-polls');
      if (res.ok) {
        const data = await res.json();
        const polls = data.polls || [];
        const unvoted = polls.filter((p: any) => p.status === 'ACTIVE' && !p.hasVoted && !p.isClosed).length;
        setActivePollsCount(unvoted);
      }
    } catch (err) {
      console.warn('Failed to fetch polls count:', err);
    }
  };

  useEffect(() => {
    fetchNotifications();
    fetchAnnouncementCount();
    fetchPollsCount();
  }, [activeTab, selectedCategory]);

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    fetchNotifications();
  };

  const handleMarkAsRead = async (id: string) => {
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

  const handleNavigateToAction = (notif: InAppNotification) => {
    if (!notif.isRead) {
      handleMarkAsRead(notif.id);
    }
    if (notif.actionUrl) {
      const url = notif.actionUrl.toLowerCase();
      if (url.includes('announcement') || notif.sourceModule === 'ANNOUNCEMENTS') {
        setMainTab('announcements');
      } else if (url.includes('poll') || notif.sourceModule === 'POLLS' || notif.sourceModule === 'notifications') {
        setMainTab('polls');
      } else if (url.includes('survey') || notif.sourceModule === 'SURVEYS') {
        setMainTab('surveys');
      } else if (url.includes('suggestion') || notif.sourceModule === 'SUGGESTIONS') {
        setMainTab('suggestions');
      } else if (url.includes('event') || notif.sourceModule === 'EVENTS') {
        setMainTab('events');
      } else if (url.includes('leave')) {
        onNavigate?.('leave-applications');
      } else if (url.includes('attendance')) {
        onNavigate?.('attendance-daily');
      } else if (url.includes('approval') && (currentUser?.isSuperAdmin || hasRole(['SUPER_ADMIN', 'SYS_ADMIN', 'HR_ADMIN', 'HR_MANAGER']))) {
        onNavigate?.('approvals');
      } else if ((url.includes('employee') || url.includes('personnel')) && (currentUser?.isSuperAdmin || hasRole(['SUPER_ADMIN', 'SYS_ADMIN', 'HR_ADMIN', 'HR_MANAGER']))) {
        onNavigate?.('employees');
      }
    }
  };

  const getCategoryBadge = (category?: string, priority?: string) => {
    let bg = 'bg-slate-100 text-slate-700 border-slate-200';
    let icon = <Bell className="w-3.5 h-3.5" />;

    switch (category) {
      case 'APPROVAL':
        bg = 'bg-amber-50 text-amber-700 border-amber-200';
        icon = <ShieldCheck className="w-3.5 h-3.5 text-amber-600" />;
        break;
      case 'LEAVE':
        bg = 'bg-emerald-50 text-emerald-700 border-emerald-200';
        icon = <Calendar className="w-3.5 h-3.5 text-emerald-600" />;
        break;
      case 'ATTENDANCE':
        bg = 'bg-blue-50 text-blue-700 border-blue-200';
        icon = <Clock className="w-3.5 h-3.5 text-blue-600" />;
        break;
      case 'GREETING':
        bg = 'bg-pink-50 text-pink-700 border-pink-200';
        icon = <Cake className="w-3.5 h-3.5 text-pink-600" />;
        break;
      case 'REMINDER':
        bg = 'bg-indigo-50 text-indigo-700 border-indigo-200';
        icon = <AlertCircle className="w-3.5 h-3.5 text-indigo-600" />;
        break;
    }

    return (
      <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded text-xs font-semibold border ${bg}`}>
        {icon}
        <span>{category || 'GENERAL'}</span>
      </span>
    );
  };

  return (
    <div className="space-y-6">
      {/* Top Communication Center Segmented Navigation */}
      <div className="flex border-b border-slate-200 bg-white rounded-2xl p-1.5 shadow-xs gap-2">
        <button
          type="button"
          onClick={() => setMainTab('notifications')}
          className={`flex-1 py-3 px-4 rounded-xl text-xs font-bold transition-all flex items-center justify-center gap-2 cursor-pointer ${
            mainTab === 'notifications'
              ? 'bg-indigo-600 text-white shadow-xs'
              : 'text-slate-600 hover:text-slate-900 hover:bg-slate-50'
          }`}
        >
          <Bell className="w-4 h-4" />
          <span>System Notifications</span>
          {unreadCount > 0 && (
            <span
              className={`px-2 py-0.5 text-[10px] font-bold rounded-full ${
                mainTab === 'notifications' ? 'bg-white text-indigo-700' : 'bg-rose-500 text-white'
              }`}
            >
              {unreadCount}
            </span>
          )}
        </button>

        <button
          type="button"
          onClick={() => setMainTab('announcements')}
          className={`flex-1 py-3 px-4 rounded-xl text-xs font-bold transition-all flex items-center justify-center gap-2 cursor-pointer ${
            mainTab === 'announcements'
              ? 'bg-indigo-600 text-white shadow-xs'
              : 'text-slate-600 hover:text-slate-900 hover:bg-slate-50'
          }`}
        >
          <Megaphone className="w-4 h-4" />
          <span>Announcements & Notices</span>
          {announcementUnreadCount > 0 && (
            <span
              className={`px-2 py-0.5 text-[10px] font-bold rounded-full ${
                mainTab === 'announcements' ? 'bg-white text-indigo-700' : 'bg-rose-500 text-white'
              }`}
            >
              {announcementUnreadCount}
            </span>
          )}
        </button>

        <button
          type="button"
          onClick={() => setMainTab('polls')}
          className={`flex-1 py-3 px-4 rounded-xl text-xs font-bold transition-all flex items-center justify-center gap-2 cursor-pointer ${
            mainTab === 'polls'
              ? 'bg-indigo-600 text-white shadow-xs'
              : 'text-slate-600 hover:text-slate-900 hover:bg-slate-50'
          }`}
        >
          <Vote className="w-4 h-4" />
          <span>Polls & Voting</span>
          {activePollsCount > 0 && (
            <span
              className={`px-2 py-0.5 text-[10px] font-bold rounded-full ${
                mainTab === 'polls' ? 'bg-white text-indigo-700' : 'bg-emerald-500 text-white'
              }`}
            >
              {activePollsCount}
            </span>
          )}
        </button>

        <button
          type="button"
          onClick={() => setMainTab('surveys')}
          className={`flex-1 py-3 px-4 rounded-xl text-xs font-bold transition-all flex items-center justify-center gap-2 cursor-pointer ${
            mainTab === 'surveys'
              ? 'bg-indigo-600 text-white shadow-xs'
              : 'text-slate-600 hover:text-slate-900 hover:bg-slate-50'
          }`}
        >
          <ClipboardCheck className="w-4 h-4" />
          <span>Employee Surveys</span>
        </button>

        <button
          type="button"
          onClick={() => setMainTab('suggestions')}
          className={`flex-1 py-3 px-4 rounded-xl text-xs font-bold transition-all flex items-center justify-center gap-2 cursor-pointer ${
            mainTab === 'suggestions'
              ? 'bg-indigo-600 text-white shadow-xs'
              : 'text-slate-600 hover:text-slate-900 hover:bg-slate-50'
          }`}
        >
          <Lightbulb className="w-4 h-4" />
          <span>Suggestion Box</span>
        </button>

        <button
          type="button"
          onClick={() => setMainTab('events')}
          className={`flex-1 py-3 px-4 rounded-xl text-xs font-bold transition-all flex items-center justify-center gap-2 cursor-pointer ${
            mainTab === 'events'
              ? 'bg-indigo-600 text-white shadow-xs'
              : 'text-slate-600 hover:text-slate-900 hover:bg-slate-50'
          }`}
        >
          <CalendarCheck className="w-4 h-4" />
          <span>Events & Invitations</span>
        </button>
      </div>

      {mainTab === 'announcements' ? (
        <AnnouncementEmployeeList onUnreadCountChange={setAnnouncementUnreadCount} />
      ) : mainTab === 'polls' ? (
        <PollsEmployeeListView />
      ) : mainTab === 'surveys' ? (
        <SurveysEmployeeListView />
      ) : mainTab === 'suggestions' ? (
        <SuggestionsEmployeeView />
      ) : mainTab === 'events' ? (
        <EventsEmployeeView />
      ) : (
        <div className="space-y-6">
          {/* Header Banner */}
          <div className="bg-white p-6 rounded-2xl border border-slate-200 shadow-xs flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-indigo-50 text-indigo-600 flex items-center justify-center">
              <Bell className="w-5 h-5" />
            </div>
            <div>
              <h1 className="text-xl font-bold text-slate-900 tracking-tight flex items-center gap-2">
                Notifications Inbox
                {unreadCount > 0 && (
                  <span className="px-2.5 py-0.5 text-xs font-bold bg-rose-500 text-white rounded-full">
                    {unreadCount} unread
                  </span>
                )}
              </h1>
              <p className="text-xs text-slate-500 mt-0.5">
                Centralized personal activity feed, approval requests, attendance alerts, and HR reminders.
              </p>
            </div>
          </div>
        </div>

        {/* Global Action Buttons */}
        <div className="flex items-center gap-2 self-start md:self-center">
          {unreadCount > 0 && (
            <button
              type="button"
              onClick={handleMarkAllAsRead}
              className="px-3.5 py-2 text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-xl transition-colors flex items-center gap-1.5"
            >
              <CheckCheck className="w-4 h-4 text-slate-600" />
              <span>Mark All as Read</span>
            </button>
          )}

          <button
            type="button"
            onClick={fetchNotifications}
            disabled={loading}
            className="p-2 text-slate-600 hover:text-indigo-600 hover:bg-slate-100 rounded-xl transition-colors border border-slate-200"
            title="Refresh inbox"
          >
            <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin text-indigo-600' : ''}`} />
          </button>
        </div>
      </div>

      {/* Filter & Search Bar */}
      <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-xs flex flex-col md:flex-row items-center justify-between gap-3">
        {/* Status Tabs */}
        <div className="flex bg-slate-100 p-1 rounded-lg text-xs font-semibold w-full md:w-auto">
          <button
            type="button"
            onClick={() => setActiveTab('all')}
            className={`px-3 py-1.5 rounded-md transition-all ${
              activeTab === 'all' ? 'bg-white text-slate-900 shadow-2xs font-bold' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            All
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('unread')}
            className={`px-3 py-1.5 rounded-md transition-all flex items-center gap-1.5 ${
              activeTab === 'unread' ? 'bg-white text-slate-900 shadow-2xs font-bold' : 'text-slate-600 hover:text-slate-900'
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
            onClick={() => setActiveTab('read')}
            className={`px-3 py-1.5 rounded-md transition-all ${
              activeTab === 'read' ? 'bg-white text-slate-900 shadow-2xs font-bold' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Read
          </button>
        </div>

        {/* Category & Search Form */}
        <div className="flex flex-col sm:flex-row items-center gap-2 w-full md:w-auto">
          <select
            value={selectedCategory}
            onChange={(e) => setSelectedCategory(e.target.value)}
            className="w-full sm:w-44 px-3 py-1.5 text-xs font-medium border border-slate-200 rounded-lg bg-white text-slate-700 focus:ring-2 focus:ring-indigo-500"
          >
            <option value="ALL">All Categories</option>
            <option value="APPROVAL">Approvals</option>
            <option value="LEAVE">Leave Management</option>
            <option value="ATTENDANCE">Attendance & Time</option>
            <option value="REMINDER">Reminders & Expiries</option>
            <option value="GREETING">Birthdays & Anniversaries</option>
            <option value="GENERAL">General Notifications</option>
          </select>

          <form onSubmit={handleSearchSubmit} className="relative w-full sm:w-60">
            <Search className="w-3.5 h-3.5 absolute left-3 top-2.5 text-slate-400" />
            <input
              type="text"
              placeholder="Search notifications..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full pl-9 pr-3 py-1.5 text-xs border border-slate-200 rounded-lg focus:ring-2 focus:ring-indigo-500 bg-white"
            />
          </form>
        </div>
      </div>

      {/* Notifications List Card */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
        {loading && notifications.length === 0 ? (
          <div className="py-16 text-center text-slate-500 text-xs">
            <RefreshCw className="w-6 h-6 animate-spin mx-auto text-indigo-600 mb-2" />
            <span>Loading notifications...</span>
          </div>
        ) : notifications.length === 0 ? (
          <div className="py-20 px-4 text-center">
            <div className="w-14 h-14 rounded-2xl bg-indigo-50 text-indigo-500 flex items-center justify-center mx-auto mb-3">
              <Inbox className="w-7 h-7" />
            </div>
            <h3 className="text-sm font-bold text-slate-800">No notifications found</h3>
            <p className="text-xs text-slate-500 mt-1 max-w-sm mx-auto">
              {activeTab === 'unread'
                ? "You have completed all pending approvals and acknowledged recent alerts."
                : 'There are no notification logs matching your current filters.'}
            </p>
          </div>
        ) : (
          <div className="divide-y divide-slate-100">
            {notifications.map((notif) => (
              <div
                key={notif.id}
                className={`p-4 sm:p-5 transition-colors flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 ${
                  !notif.isRead ? 'bg-indigo-50/20 hover:bg-indigo-50/40' : 'bg-white hover:bg-slate-50/80'
                }`}
              >
                {/* Left side details */}
                <div className="flex items-start gap-3.5 flex-1 min-w-0">
                  <div className="mt-1 shrink-0">
                    <span
                      className={`block w-2.5 h-2.5 rounded-full ${
                        !notif.isRead ? 'bg-indigo-600 ring-4 ring-indigo-100' : 'bg-transparent'
                      }`}
                    />
                  </div>

                  <div className="space-y-1.5 flex-1 min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      {getCategoryBadge(notif.category, notif.priority)}
                      {notif.sourceModule && (
                        <span className="text-[10px] font-semibold text-slate-500 bg-slate-100 px-1.5 py-0.5 rounded">
                          {notif.sourceModule}
                        </span>
                      )}
                      {notif.priority === 'URGENT' && (
                        <span className="text-[10px] font-bold text-rose-700 bg-rose-50 border border-rose-200 px-1.5 py-0.5 rounded">
                          Urgent Priority
                        </span>
                      )}
                      <span className="text-xs text-slate-400 flex items-center gap-1 ml-auto">
                        <Clock className="w-3 h-3" />
                        {new Date(notif.createdAt).toLocaleString('en-GB', {
                          day: 'numeric',
                          month: 'short',
                          year: 'numeric',
                          hour: '2-digit',
                          minute: '2-digit',
                        })}
                      </span>
                    </div>

                    <h3 className={`text-sm ${!notif.isRead ? 'font-bold text-slate-900' : 'font-semibold text-slate-800'}`}>
                      {notif.title}
                    </h3>

                    <p className="text-xs text-slate-600 leading-relaxed whitespace-pre-line max-w-3xl">
                      {notif.message}
                    </p>
                  </div>
                </div>

                {/* Right side actions */}
                <div className="flex items-center gap-2 shrink-0 self-end sm:self-center">
                  {!notif.isRead && (
                    <button
                      type="button"
                      onClick={() => handleMarkAsRead(notif.id)}
                      className="px-2.5 py-1.5 text-xs font-medium text-slate-600 hover:text-slate-900 hover:bg-slate-100 rounded-lg transition-colors border border-slate-200 flex items-center gap-1"
                      title="Mark as read"
                    >
                      <Check className="w-3.5 h-3.5 text-slate-500" />
                      <span>Mark Read</span>
                    </button>
                  )}

                  {notif.actionUrl && (
                    <button
                      type="button"
                      onClick={() => handleNavigateToAction(notif)}
                      className="px-3 py-1.5 text-xs font-semibold text-white bg-indigo-600 hover:bg-indigo-700 rounded-lg transition-colors shadow-2xs flex items-center gap-1.5"
                    >
                      <span>Take Action</span>
                      <ExternalLink className="w-3 h-3" />
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
      </div>
    )}
  </div>
);
};
