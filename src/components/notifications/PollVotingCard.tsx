import React, { useState } from 'react';
import {
  Vote,
  CheckCircle2,
  Clock,
  Lock,
  Eye,
  MessageSquare,
  AlertCircle,
  BarChart3,
  Send,
  HelpCircle,
  Shield,
  Layers,
} from 'lucide-react';
import type { PollItem } from '../../types/poll.ts';
import { useAuth } from '../../context/AuthContext.tsx';
import { formatDate } from '../../utils/dateUtils.ts';

interface PollVotingCardProps {
  poll: PollItem;
  onVoteSuccess: () => void;
}

export const PollVotingCard: React.FC<PollVotingCardProps> = ({ poll, onVoteSuccess }) => {
  const { authFetch } = useAuth();
  const [selectedOptionIds, setSelectedOptionIds] = useState<string[]>(poll.userSelectedOptionIds || []);
  const [commentText, setCommentText] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const [showLiveResults, setShowLiveResults] = useState(false);

  const isClosed = poll.status === 'CLOSED';
  const isCancelled = poll.status === 'CANCELLED';
  const hasVoted = Boolean(poll.hasVoted);

  // Toggle selection
  const handleOptionToggle = (optionId: string) => {
    if (hasVoted || isClosed || isCancelled) return;

    if (poll.allowMultiple) {
      if (selectedOptionIds.includes(optionId)) {
        setSelectedOptionIds(selectedOptionIds.filter((id) => id !== optionId));
      } else {
        setSelectedOptionIds([...selectedOptionIds, optionId]);
      }
    } else {
      setSelectedOptionIds([optionId]);
    }
    setErrorMessage(null);
  };

  // Submit vote
  const handleSubmitVote = async (e: React.FormEvent) => {
    e.preventDefault();
    if (selectedOptionIds.length === 0) {
      setErrorMessage('Please select an option before submitting.');
      return;
    }

    try {
      setIsSubmitting(true);
      setErrorMessage(null);
      const res = await authFetch(`/api/polls/${poll.id}/vote`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          optionIds: selectedOptionIds,
          comment: poll.allowComments && commentText.trim() ? commentText.trim() : undefined,
        }),
      });

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Failed to submit vote');
      }

      setSuccessMessage(data.message || 'Vote cast successfully!');
      setTimeout(() => {
        onVoteSuccess();
      }, 1200);
    } catch (err: any) {
      setErrorMessage(err.message || 'Failed to record vote');
    } finally {
      setIsSubmitting(false);
    }
  };

  const getCategoryBadge = (cat: string) => {
    const formatted = cat.replace(/_/g, ' ');
    return (
      <span className="px-2 py-0.5 text-[10px] font-bold bg-indigo-50 text-indigo-700 border border-indigo-200 rounded-md uppercase tracking-wider">
        {formatted}
      </span>
    );
  };

  const calculateRemainingTime = () => {
    const now = new Date().getTime();
    const close = new Date(poll.closingDate).getTime();
    const diff = close - now;
    if (diff <= 0) return 'Closed';

    const days = Math.floor(diff / (1000 * 60 * 60 * 24));
    const hours = Math.floor((diff % (1000 * 60 * 60 * 24)) / (1000 * 60 * 60));
    if (days > 0) return `${days}d ${hours}h remaining`;
    return `${hours}h remaining`;
  };

  return (
    <div className="bg-white rounded-2xl border border-slate-200 shadow-xs hover:shadow-md transition-all overflow-hidden flex flex-col">
      {/* Top Banner Header */}
      <div className="p-5 pb-4 border-b border-slate-100 space-y-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            {getCategoryBadge(poll.category)}
            {poll.isAnonymous ? (
              <span className="inline-flex items-center gap-1 px-2 py-0.5 text-[10px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200 rounded-md">
                <Lock className="w-3 h-3" /> Anonymous
              </span>
            ) : (
              <span className="inline-flex items-center gap-1 px-2 py-0.5 text-[10px] font-bold bg-amber-50 text-amber-700 border border-amber-200 rounded-md">
                <Eye className="w-3 h-3" /> Identifiable
              </span>
            )}
            {poll.allowMultiple && (
              <span className="px-2 py-0.5 text-[10px] font-bold bg-purple-50 text-purple-700 border border-purple-200 rounded-md">
                Multi-choice
              </span>
            )}
          </div>

          <div className="flex items-center gap-1.5 text-xs text-slate-500 font-medium">
            <Clock className="w-3.5 h-3.5 text-slate-400" />
            <span>{isClosed ? 'Poll Ended' : calculateRemainingTime()}</span>
          </div>
        </div>

        <h3 className="text-base font-bold text-slate-900 leading-snug">{poll.title}</h3>
        <p className="text-xs text-slate-600 leading-relaxed whitespace-pre-line">{poll.description}</p>
      </div>

      {/* Main Body */}
      <div className="p-5 flex-1 space-y-4">
        {/* Voting Form or Results */}
        {!hasVoted && !isClosed && !isCancelled ? (
          <form onSubmit={handleSubmitVote} className="space-y-3">
            <div className="text-xs font-semibold text-slate-700">
              {poll.allowMultiple ? 'Select one or more options:' : 'Select an option:'}
            </div>

            <div className="space-y-2">
              {poll.options.map((option) => {
                const isSelected = selectedOptionIds.includes(option.id || '');
                return (
                  <button
                    key={option.id}
                    type="button"
                    onClick={() => handleOptionToggle(option.id || '')}
                    className={`w-full text-left p-3 rounded-xl border text-xs font-medium transition-all flex items-center justify-between cursor-pointer ${
                      isSelected
                        ? 'border-indigo-600 bg-indigo-50/60 text-indigo-900 shadow-2xs ring-1 ring-indigo-500/30'
                        : 'border-slate-200 hover:border-slate-300 hover:bg-slate-50 text-slate-800'
                    }`}
                  >
                    <div className="flex items-center gap-3">
                      <div
                        className={`w-4 h-4 rounded-${
                          poll.allowMultiple ? 'md' : 'full'
                        } border flex items-center justify-center transition-all ${
                          isSelected ? 'border-indigo-600 bg-indigo-600 text-white' : 'border-slate-300 bg-white'
                        }`}
                      >
                        {isSelected && <div className="w-1.5 h-1.5 bg-white rounded-full" />}
                      </div>
                      <span>{option.optionText}</span>
                    </div>
                  </button>
                );
              })}
            </div>

            {/* Optional Comment Input */}
            {poll.allowComments && (
              <div className="pt-2">
                <label className="block text-[11px] font-semibold text-slate-600 mb-1 flex items-center gap-1">
                  <MessageSquare className="w-3 h-3 text-slate-400" />
                  <span>Your Feedback / Comments (Optional):</span>
                </label>
                <textarea
                  rows={2}
                  value={commentText}
                  onChange={(e) => setCommentText(e.target.value)}
                  placeholder="Share constructive feedback or rationale for your vote..."
                  className="w-full text-xs p-2.5 rounded-xl border border-slate-200 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
                />
              </div>
            )}

            {errorMessage && (
              <div className="p-3 bg-rose-50 border border-rose-200 rounded-xl text-rose-700 text-xs flex items-center gap-2">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>{errorMessage}</span>
              </div>
            )}

            {successMessage && (
              <div className="p-3 bg-emerald-50 border border-emerald-200 rounded-xl text-emerald-700 text-xs flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 shrink-0" />
                <span>{successMessage}</span>
              </div>
            )}

            <div className="pt-2 flex items-center justify-between">
              <span className="text-[11px] text-slate-400">
                {poll.isAnonymous ? 'Your identity will not be attached.' : 'Your vote will be verified.'}
              </span>
              <button
                type="submit"
                disabled={isSubmitting || selectedOptionIds.length === 0}
                className="px-4 py-2 text-xs font-bold text-white bg-indigo-600 hover:bg-indigo-700 rounded-xl shadow-xs transition-colors flex items-center gap-1.5 disabled:opacity-50 cursor-pointer"
              >
                <Send className="w-3.5 h-3.5" />
                <span>{isSubmitting ? 'Casting Vote...' : 'Submit Vote'}</span>
              </button>
            </div>
          </form>
        ) : (
          /* Results / Voted State */
          <div className="space-y-4">
            {hasVoted && (
              <div className="p-3 bg-emerald-50 border border-emerald-200 rounded-xl text-emerald-800 text-xs flex items-center justify-between">
                <div className="flex items-center gap-2 font-medium">
                  <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                  <span>You have cast your vote in this poll.</span>
                </div>
                {poll.votedAt && (
                  <span className="text-[10px] text-emerald-600 font-mono">
                    {new Date(poll.votedAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                  </span>
                )}
              </div>
            )}

            {isClosed && (
              <div className="p-3 bg-slate-100 border border-slate-200 rounded-xl text-slate-700 text-xs flex items-center gap-2">
                <Clock className="w-4 h-4 text-slate-500" />
                <span>Voting has concluded. Final results are displayed below.</span>
              </div>
            )}

            {/* Live Progress Bar Results */}
            {poll.showResultsToEmployees || isClosed || showLiveResults ? (
              <div className="space-y-3">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-bold text-slate-800">Current Standings:</span>
                  <span className="text-slate-500 font-mono text-[11px]">
                    {poll.totalVotesCount} votes cast ({poll.turnoutPercentage || 0}% turnout)
                  </span>
                </div>

                <div className="space-y-2.5">
                  {poll.options.map((opt) => {
                    const isMyChoice = poll.userSelectedOptionIds?.includes(opt.id || '');
                    const pct = opt.percentage || 0;
                    return (
                      <div key={opt.id} className="space-y-1">
                        <div className="flex items-center justify-between text-xs">
                          <span className="font-medium text-slate-800 flex items-center gap-1.5">
                            {opt.optionText}
                            {isMyChoice && (
                              <span className="text-[10px] font-bold text-indigo-600 bg-indigo-50 px-1.5 py-0.2 rounded">
                                (Your choice)
                              </span>
                            )}
                          </span>
                          <span className="font-bold text-slate-900 font-mono text-xs">
                            {pct}% <span className="text-[10px] text-slate-400 font-normal">({opt.voteCount} votes)</span>
                          </span>
                        </div>
                        {/* Progress Bar */}
                        <div className="w-full h-2.5 bg-slate-100 rounded-full overflow-hidden">
                          <div
                            className={`h-full rounded-full transition-all duration-500 ${
                              isMyChoice ? 'bg-indigo-600' : 'bg-slate-400'
                            }`}
                            style={{ width: `${pct}%` }}
                          />
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            ) : (
              <div className="text-center py-4 text-xs text-slate-500 bg-slate-50 rounded-xl border border-dashed border-slate-200">
                <BarChart3 className="w-6 h-6 text-slate-400 mx-auto mb-1.5" />
                <p className="font-semibold text-slate-700">Results Hidden by Creator</p>
                <p className="text-[11px] text-slate-400 mt-0.5">
                  The poll creator has opted to keep results private until official closure.
                </p>
              </div>
            )}
          </div>
        )}
      </div>

      {/* Footer Meta */}
      <div className="px-5 py-3 bg-slate-50 border-t border-slate-100 flex items-center justify-between text-[11px] text-slate-400">
        <span>Closes: {formatDate(poll.closingDate)}</span>
        <span>Eligible: {poll.totalEligibleCount} staff</span>
      </div>
    </div>
  );
};
