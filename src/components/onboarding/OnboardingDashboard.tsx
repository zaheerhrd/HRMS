import React, { useState, useEffect } from 'react';
import { useAuth } from '../../context/AuthContext.tsx';
import { useCompany } from '../../context/CompanyContext.tsx';
import { OnboardingStats, OnboardingRecord } from '../../types/onboarding.ts';
import { InitiateOnboardingModal } from './InitiateOnboardingModal.tsx';
import { OnboardingDetailModal } from './OnboardingDetailModal.tsx';
import {
  Users,
  UserCheck,
  Clock,
  Calendar,
  ShieldCheck,
  CheckCircle2,
  AlertCircle,
  TrendingUp,
  FileCheck2,
  Package,
  Layers,
  Sparkles,
  ArrowRight,
  ExternalLink,
  ChevronRight,
  Search,
} from 'lucide-react';
import { formatStatusLabel } from '../../utils/uiLabels.ts';

interface Props {
  onNavigateSubView: (sub: any) => void;
  onNavigateToEmployeeProfile?: (employeeId: string) => void;
}

export const OnboardingDashboard: React.FC<Props> = ({
  onNavigateSubView,
  onNavigateToEmployeeProfile,
}) => {
  const { authFetch } = useAuth();
  const { activeCompany } = useCompany();

  const [stats, setStats] = useState<OnboardingStats | null>(null);
  const [recentRecords, setRecentRecords] = useState<OnboardingRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [isInitiateOpen, setIsInitiateOpen] = useState(false);
  const [selectedRecordId, setSelectedRecordId] = useState<string | null>(null);

  const fetchDashboardData = async () => {
    try {
      setLoading(true);
      const q = activeCompany ? `?companyId=${activeCompany.id}` : '';
      const [statsRes, recordsRes] = await Promise.all([
        authFetch(`/api/onboarding/stats${q}`),
        authFetch(`/api/onboarding/records${q}`),
      ]);

      if (statsRes.ok) setStats(await statsRes.json());
      if (recordsRes.ok) setRecentRecords(await recordsRes.json());
    } catch (err) {
      console.error('Error fetching onboarding dashboard:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchDashboardData();
  }, [activeCompany]);

  return (
    <div className="space-y-6">
      {/* Top Banner & Quick Action */}
      <div className="bg-linear-to-r from-slate-900 via-indigo-950 to-slate-900 rounded-2xl p-6 text-white shadow-md border border-slate-800 flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
        <div>
          <div className="flex items-center gap-2">
            <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-indigo-500/20 text-indigo-300 border border-indigo-500/30 uppercase tracking-wider">
              Core Onboarding Module
            </span>
            <span className="text-xs text-slate-400">Accepted Offer → Permanent Employee</span>
          </div>
          <h2 className="text-xl font-bold mt-1 text-white">Employee Onboarding & Joining Management</h2>
          <p className="text-xs text-slate-300 mt-1 max-w-2xl leading-relaxed">
            Track candidates through joining verification, Employee Master ID assignment (EMP-XXXX),
            department allocation, physical assets, PPE, IT system access, and probation setup.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={() => onNavigateSubView('checklist')}
            className="px-3.5 py-2 bg-slate-800/80 hover:bg-slate-700/80 text-slate-200 border border-slate-700 rounded-xl text-xs font-semibold flex items-center gap-1.5 transition-colors"
          >
            <FileCheck2 className="w-3.5 h-3.5 text-indigo-400" />
            <span>25-Point Checklist</span>
          </button>
          <button
            type="button"
            onClick={() => setIsInitiateOpen(true)}
            className="px-4 py-2 bg-indigo-600 hover:bg-indigo-500 text-white rounded-xl text-xs font-semibold flex items-center gap-2 shadow-sm transition-all hover:shadow-indigo-500/20"
          >
            <Sparkles className="w-4 h-4" />
            <span>Initiate Onboarding</span>
          </button>
        </div>
      </div>

      {/* KPI Stat Cards Grid */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3.5">
        <div className="bg-white p-3.5 rounded-xl border border-slate-200 shadow-xs">
          <div className="flex justify-between items-start">
            <span className="text-[11px] font-semibold text-slate-500">Active Pipeline</span>
            <Users className="w-4 h-4 text-indigo-600" />
          </div>
          <div className="text-xl font-bold text-slate-900 mt-2">
            {loading ? '...' : stats?.activeOnboardings ?? 0}
          </div>
          <div className="text-[10px] text-slate-400 mt-0.5">
            Total: {stats?.totalOnboardings ?? 0}
          </div>
        </div>

        <div
          onClick={() => onNavigateSubView('pendingJoinings')}
          className="bg-white p-3.5 rounded-xl border border-slate-200 shadow-xs cursor-pointer hover:border-indigo-300 transition-colors"
        >
          <div className="flex justify-between items-start">
            <span className="text-[11px] font-semibold text-slate-500">Pending Joinings</span>
            <Clock className="w-4 h-4 text-amber-500" />
          </div>
          <div className="text-xl font-bold text-amber-600 mt-2">
            {loading ? '...' : stats?.pendingJoinings ?? 0}
          </div>
          <div className="text-[10px] text-slate-400 mt-0.5">Awaiting physical joining</div>
        </div>

        <div
          onClick={() => onNavigateSubView('registration')}
          className="bg-white p-3.5 rounded-xl border border-slate-200 shadow-xs cursor-pointer hover:border-indigo-300 transition-colors"
        >
          <div className="flex justify-between items-start">
            <span className="text-[11px] font-semibold text-slate-500">Registration Due</span>
            <UserCheck className="w-4 h-4 text-emerald-600" />
          </div>
          <div className="text-xl font-bold text-emerald-700 mt-2">
            {loading ? '...' : stats?.pendingRegistration ?? 0}
          </div>
          <div className="text-[10px] text-slate-400 mt-0.5">Needs EMP-XXXX creation</div>
        </div>

        <div
          onClick={() => onNavigateSubView('verification')}
          className="bg-white p-3.5 rounded-xl border border-slate-200 shadow-xs cursor-pointer hover:border-indigo-300 transition-colors"
        >
          <div className="flex justify-between items-start">
            <span className="text-[11px] font-semibold text-slate-500">Pending Docs</span>
            <ShieldCheck className="w-4 h-4 text-indigo-600" />
          </div>
          <div className="text-xl font-bold text-slate-900 mt-2">
            {loading ? '...' : stats?.pendingDocuments ?? 0}
          </div>
          <div className="text-[10px] text-slate-400 mt-0.5">Identity & credentials</div>
        </div>

        <div
          onClick={() => onNavigateSubView('probation')}
          className="bg-white p-3.5 rounded-xl border border-slate-200 shadow-xs cursor-pointer hover:border-indigo-300 transition-colors"
        >
          <div className="flex justify-between items-start">
            <span className="text-[11px] font-semibold text-slate-500">In Probation</span>
            <Calendar className="w-4 h-4 text-purple-600" />
          </div>
          <div className="text-xl font-bold text-purple-700 mt-2">
            {loading ? '...' : stats?.employeesInProbation ?? 0}
          </div>
          <div className="text-[10px] text-slate-400 mt-0.5">Under 90-day review</div>
        </div>

        <div
          onClick={() => onNavigateSubView('completed')}
          className="bg-white p-3.5 rounded-xl border border-slate-200 shadow-xs cursor-pointer hover:border-indigo-300 transition-colors"
        >
          <div className="flex justify-between items-start">
            <span className="text-[11px] font-semibold text-slate-500">Completed</span>
            <CheckCircle2 className="w-4 h-4 text-teal-600" />
          </div>
          <div className="text-xl font-bold text-teal-700 mt-2">
            {loading ? '...' : stats?.completedOnboardings ?? 0}
          </div>
          <div className="text-[10px] text-slate-400 mt-0.5">
            Success Rate: {stats?.avgCompletionRate ?? 0}%
          </div>
        </div>
      </div>

      {/* Controlled Workflow Pipeline Stepper */}
      <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-xs">
        <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-2 mb-4">
          <div>
            <h3 className="text-sm font-bold text-slate-900">Controlled Onboarding Pipeline Stages</h3>
            <p className="text-xs text-slate-500">
              Controlled lifecycle transitions preventing arbitrary progression without mandatory clearances.
            </p>
          </div>
          <span className="text-xs font-mono text-indigo-600 font-semibold bg-indigo-50 px-2.5 py-1 rounded-lg">
            Strict State Machine
          </span>
        </div>

        <div className="grid grid-cols-2 md:grid-cols-5 gap-3">
          {[
            {
              step: '1',
              title: 'Initiated & Pre-Joining',
              desc: 'Offer accepted, initial tasks and doc requirements provisioned',
              count: recentRecords.filter(r => ['INITIATED', 'PRE_JOINING'].includes(r.status)).length,
              color: 'border-indigo-200 bg-indigo-50/40 text-indigo-900',
            },
            {
              step: '2',
              title: 'Joining & Verification',
              desc: 'Physical arrival confirmed, CNIC, degree, and medical checks',
              count: recentRecords.filter(r => ['JOINING_PENDING', 'JOINED', 'DOCUMENT_VERIFICATION'].includes(r.status)).length,
              color: 'border-amber-200 bg-amber-50/40 text-amber-900',
            },
            {
              step: '3',
              title: 'Employee Registration',
              desc: 'EMP-XXXX generated in Employee Master with assignment',
              count: recentRecords.filter(r => r.status === 'REGISTRATION_PENDING').length,
              color: 'border-emerald-200 bg-emerald-50/40 text-emerald-900',
            },
            {
              step: '4',
              title: 'Allocations & Access',
              desc: 'Shift, reporting line, RFID ID Card, assets, uniform & email',
              count: recentRecords.filter(r => ['ALLOCATION_PENDING', 'TASKS_IN_PROGRESS'].includes(r.status)).length,
              color: 'border-sky-200 bg-sky-50/40 text-sky-900',
            },
            {
              step: '5',
              title: 'Probation & Completion',
              desc: 'Policy sign-off, orientation attended, confirmation milestone setup',
              count: recentRecords.filter(r => ['PROBATION_SETUP', 'COMPLETED'].includes(r.status)).length,
              color: 'border-teal-200 bg-teal-50/40 text-teal-900',
            },
          ].map((item, idx) => (
            <div key={idx} className={`p-3.5 rounded-xl border ${item.color} flex flex-col justify-between`}>
              <div>
                <div className="flex justify-between items-center mb-1">
                  <span className="text-[10px] font-bold uppercase tracking-wider opacity-70">
                    Stage {item.step}
                  </span>
                  <span className="font-mono font-bold text-xs px-2 py-0.5 rounded-full bg-white/80 shadow-2xs">
                    {item.count} Active
                  </span>
                </div>
                <h4 className="font-bold text-xs">{item.title}</h4>
                <p className="text-[11px] opacity-80 mt-1 leading-snug">{item.desc}</p>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Recent Onboarding Records & Action Table */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
        <div className="p-4 border-b border-slate-100 flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3">
          <div>
            <h3 className="text-sm font-bold text-slate-900">Active Onboarding Master Directory</h3>
            <p className="text-xs text-slate-500">
              Real-time records initiated from accepted recruitment offers.
            </p>
          </div>
          <button
            type="button"
            onClick={() => onNavigateSubView('pendingJoinings')}
            className="text-xs text-indigo-600 font-semibold hover:text-indigo-800 flex items-center gap-1"
          >
            <span>View All Records</span>
            <ChevronRight className="w-3.5 h-3.5" />
          </button>
        </div>

        {loading ? (
          <div className="py-16 text-center text-slate-400 text-xs">Loading onboarding records...</div>
        ) : recentRecords.length === 0 ? (
          <div className="py-12 text-center bg-slate-50/50">
            <Users className="w-8 h-8 text-slate-400 mx-auto mb-2" />
            <p className="text-sm font-semibold text-slate-700">No Onboarding Records Initiated</p>
            <p className="text-xs text-slate-500 mt-1 max-w-sm mx-auto">
              Candidates who have accepted job offers will appear here when onboarding is initiated.
            </p>
            <button
              type="button"
              onClick={() => setIsInitiateOpen(true)}
              className="mt-4 px-4 py-2 bg-indigo-600 text-white rounded-xl text-xs font-semibold hover:bg-indigo-500"
            >
              Initiate From Recruitment
            </button>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50/80 text-slate-600 text-[10px] uppercase border-b border-slate-200 font-semibold">
                <tr>
                  <th className="p-3.5">Candidate / Onboarding ID</th>
                  <th className="p-3.5">Designation & Department</th>
                  <th className="p-3.5">Expected Joining</th>
                  <th className="p-3.5">Joining Status</th>
                  <th className="p-3.5">Employee Master ID</th>
                  <th className="p-3.5">Workflow Stage</th>
                  <th className="p-3.5 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {recentRecords.slice(0, 10).map((r) => (
                  <tr key={r.id} className="hover:bg-slate-50/70 transition-colors">
                    <td className="p-3.5">
                      <div className="font-bold text-slate-900">{r.candidate?.fullName}</div>
                      <div className="flex items-center gap-1.5 mt-0.5 text-[11px] text-slate-500">
                        <span className="font-mono text-indigo-700 font-semibold">{r.onboardingNumber}</span>
                        <span>•</span>
                        <span>{r.candidate?.mobile}</span>
                      </div>
                    </td>
                    <td className="p-3.5">
                      <div className="font-semibold text-slate-800">{r.designation?.designationName}</div>
                      <div className="text-[11px] text-slate-500">{r.department?.departmentName}</div>
                    </td>
                    <td className="p-3.5">
                      <div className="font-medium text-slate-800">{r.expectedJoiningDate}</div>
                      {r.actualJoiningDate && (
                        <div className="text-[10px] text-emerald-700 font-semibold">
                          Joined: {r.actualJoiningDate}
                        </div>
                      )}
                    </td>
                    <td className="p-3.5">
                      <span
                        className={`inline-block px-2 py-0.5 rounded-full text-[10px] font-bold ${
                          r.joiningStatus === 'JOINED'
                            ? 'bg-emerald-100 text-emerald-800'
                            : r.joiningStatus === 'NO_SHOW'
                            ? 'bg-rose-100 text-rose-800'
                            : 'bg-amber-100 text-amber-800'
                        }`}
                      >
                        {r.joiningStatus}
                      </span>
                    </td>
                    <td className="p-3.5">
                      {r.employee ? (
                        <span className="font-mono text-emerald-700 font-bold bg-emerald-50 px-2 py-0.5 rounded border border-emerald-200">
                          {r.employee.employeeId}
                        </span>
                      ) : (
                        <span className="text-slate-400 italic text-[11px]">Not Registered</span>
                      )}
                    </td>
                    <td className="p-3.5">
                      <span className="font-bold text-[10px] px-2 py-0.5 rounded bg-slate-100 text-slate-700">
                        {formatStatusLabel(r.status)}
                      </span>
                    </td>
                    <td className="p-3.5 text-right">
                      <button
                        type="button"
                        onClick={() => setSelectedRecordId(r.id)}
                        className="px-3 py-1.5 bg-indigo-50 hover:bg-indigo-100 text-indigo-700 rounded-lg text-xs font-semibold transition-colors"
                      >
                        Manage Record
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Initiation Modal */}
      <InitiateOnboardingModal
        isOpen={isInitiateOpen}
        onClose={() => setIsInitiateOpen(false)}
        onSuccess={() => {
          fetchDashboardData();
        }}
      />

      {/* Detailed Manage Record Modal */}
      <OnboardingDetailModal
        onboardingId={selectedRecordId}
        isOpen={!!selectedRecordId}
        onClose={() => setSelectedRecordId(null)}
        onRefresh={() => {
          fetchDashboardData();
        }}
        onNavigateToEmployee={onNavigateToEmployeeProfile}
      />
    </div>
  );
};
