import React, { useState, useEffect } from 'react';
import {
  Vote,
  Search,
  Filter,
  RefreshCw,
  Clock,
  CheckCircle2,
  AlertCircle,
  Inbox,
  PieChart,
} from 'lucide-react';
import type { PollItem, PollCategory } from '../../types/poll.ts';
import { useAuth } from '../../context/AuthContext.tsx';
import { PollVotingCard } from './PollVotingCard.tsx';

export const PollsEmployeeListView: React.FC = () => {
  const { authFetch } = useAuth();
  const [polls, setPolls] = useState<PollItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [activeTab, setActiveTab] = useState<'active' | 'voted' | 'closed'>('active');
  const [selectedCategory, setSelectedCategory] = useState<string>('ALL');
  const [searchQuery, setSearchQuery] = useState('');

  const fetchMyPolls = async () => {
    try {
      setLoading(true);
      const res = await authFetch('/api/polls/my-polls');
      if (res.ok) {
        const data = await res.json();
        setPolls(data.polls || []);
      }
    } catch (err) {
      console.warn('Failed to load my polls:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchMyPolls();
  }, []);

  const filteredPolls = polls.filter((p) => {
    // Tab filter
    if (activeTab === 'active') {
      if (p.status !== 'ACTIVE' || p.hasVoted) return false;
    } else if (activeTab === 'voted') {
      if (!p.hasVoted || p.status === 'CLOSED') return false;
    } else if (activeTab === 'closed') {
      if (p.status !== 'CLOSED') return false;
    }

    // Category filter
    if (selectedCategory !== 'ALL' && p.category !== selectedCategory) return false;

    // Search query
    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase();
      const matchTitle = p.title.toLowerCase().includes(q);
      const matchDesc = p.description.toLowerCase().includes(q);
      if (!matchTitle && !matchDesc) return false;
    }

    return true;
  });

  const activeCount = polls.filter((p) => p.status === 'ACTIVE' && !p.hasVoted).length;
  const votedCount = polls.filter((p) => p.hasVoted && p.status !== 'CLOSED').length;
  const closedCount = polls.filter((p) => p.status === 'CLOSED').length;

  return (
    <div className="space-y-6">
      {/* Top Header & Search Bar */}
      <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-xs flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-indigo-600 text-white flex items-center justify-center shadow-xs">
              <Vote className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-lg font-bold text-slate-900 tracking-tight">Polls & Employee Voice</h2>
              <p className="text-xs text-slate-500">
                Participate in active workplace ballots, company polls, and see community results.
              </p>
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2">
          {/* Search Input */}
          <div className="relative">
            <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search polls..."
              className="text-xs pl-8 pr-3 py-1.5 rounded-lg border border-slate-200 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 w-48 sm:w-64"
            />
          </div>

          <button
            type="button"
            onClick={fetchMyPolls}
            className="p-1.5 text-slate-500 hover:text-slate-800 hover:bg-slate-100 rounded-lg transition-colors cursor-pointer"
            title="Refresh Polls"
          >
            <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
          </button>
        </div>
      </div>

      {/* Tabs & Category Filter */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-200 pb-2">
        <div className="flex items-center gap-2 text-xs font-semibold">
          {[
            { key: 'active', label: `Pending Votes (${activeCount})`, icon: Clock },
            { key: 'voted', label: `Voted / Active (${votedCount})`, icon: CheckCircle2 },
            { key: 'closed', label: `Closed Ballots (${closedCount})`, icon: PieChart },
          ].map((tab) => {
            const Icon = tab.icon;
            const isActive = activeTab === tab.key;
            return (
              <button
                key={tab.key}
                onClick={() => setActiveTab(tab.key as any)}
                className={`flex items-center gap-1.5 py-1.5 px-3 rounded-lg transition-all cursor-pointer ${
                  isActive
                    ? 'bg-indigo-600 text-white font-bold shadow-2xs'
                    : 'text-slate-600 hover:bg-slate-100'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                <span>{tab.label}</span>
              </button>
            );
          })}
        </div>

        {/* Category Filter */}
        <div className="flex items-center gap-2">
          <Filter className="w-3.5 h-3.5 text-slate-400" />
          <select
            value={selectedCategory}
            onChange={(e) => setSelectedCategory(e.target.value)}
            className="text-xs py-1 px-2.5 rounded-lg border border-slate-200 bg-white text-slate-700 focus:outline-none focus:ring-1 focus:ring-indigo-500"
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
        </div>
      </div>

      {/* Poll Cards Grid */}
      {loading ? (
        <div className="text-center py-16 text-slate-400 text-xs">
          <RefreshCw className="w-6 h-6 animate-spin mx-auto mb-2 text-indigo-500" />
          <span>Loading available polls...</span>
        </div>
      ) : filteredPolls.length === 0 ? (
        <div className="text-center py-16 bg-white rounded-2xl border border-slate-200 p-8 space-y-3">
          <div className="w-12 h-12 bg-slate-50 text-slate-400 rounded-2xl flex items-center justify-center mx-auto">
            <Inbox className="w-6 h-6" />
          </div>
          <h3 className="text-sm font-bold text-slate-800">No Polls Found</h3>
          <p className="text-xs text-slate-500 max-w-sm mx-auto">
            {activeTab === 'active'
              ? 'You are all caught up! There are no pending polls requiring your vote right now.'
              : 'No polls match your current filter selection.'}
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          {filteredPolls.map((poll) => (
            <PollVotingCard key={poll.id} poll={poll} onVoteSuccess={fetchMyPolls} />
          ))}
        </div>
      )}
    </div>
  );
};
