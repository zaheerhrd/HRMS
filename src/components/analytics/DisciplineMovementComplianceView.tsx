import React, { useState, useEffect } from 'react';
import {
  Scale,
  ArrowRightLeft,
  ShieldCheck,
  AlertTriangle,
  Clock,
  Building2,
  FileSpreadsheet,
  RefreshCw,
  CheckCircle2,
  Calendar,
  Lock,
} from 'lucide-react';
import {
  DisciplinaryAnalyticsSummary,
  MovementAnalyticsSummary,
  StatutoryComplianceSummary,
} from '../../types/analytics';
import { formatDate } from '../../utils/dateUtils';
import { formatStatusLabel } from '../../utils/uiLabels.ts';

interface DisciplineMovementComplianceViewProps {
  disciplinary: DisciplinaryAnalyticsSummary | null;
  movement: MovementAnalyticsSummary | null;
  statutory: StatutoryComplianceSummary | null;
  loading: boolean;
  onRefresh: () => void;
  onExport: () => void;
  initialTab?: 'discipline' | 'movement' | 'statutory';
  onTabChange?: (tab: 'discipline' | 'movement' | 'statutory') => void;
}

export const DisciplineMovementComplianceView: React.FC<DisciplineMovementComplianceViewProps> = ({
  disciplinary,
  movement,
  statutory,
  loading,
  onRefresh,
  onExport,
  initialTab = 'statutory',
  onTabChange,
}) => {
  const [activeTab, setActiveTab] = useState<'discipline' | 'movement' | 'statutory'>(initialTab);

  useEffect(() => {
    if (initialTab) {
      setActiveTab(initialTab);
    }
  }, [initialTab]);

  const handleTabSwitch = (tab: 'discipline' | 'movement' | 'statutory') => {
    setActiveTab(tab);
    onTabChange?.(tab);
  };

  if (loading || !disciplinary || !movement || !statutory) {
    return (
      <div className="flex flex-col items-center justify-center p-16 text-slate-500">
        <RefreshCw className="w-8 h-8 animate-spin text-blue-600 mb-3" />
        <p className="text-sm font-medium">Aggregating governance, movement, and statutory registers...</p>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Header Bar */}
      <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-sm flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h2 className="text-lg font-bold text-slate-900">Governance, Mobility & Statutory Compliance</h2>
          <p className="text-xs text-slate-500">
            Disciplinary cycle times, employee transfers & promotions, and provincial statutory register compliance.
          </p>
        </div>

        <div className="flex items-center gap-3">
          <div className="flex items-center bg-slate-100 p-0.5 rounded-lg border border-slate-200">
            <button
              onClick={() => handleTabSwitch('statutory')}
              className={`px-3 py-1.5 rounded-md text-xs font-semibold transition-colors ${
                activeTab === 'statutory' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Statutory Compliance
            </button>
            <button
              onClick={() => handleTabSwitch('movement')}
              className={`px-3 py-1.5 rounded-md text-xs font-semibold transition-colors ${
                activeTab === 'movement' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Employee Movement
            </button>
            <button
              onClick={() => handleTabSwitch('discipline')}
              className={`px-3 py-1.5 rounded-md text-xs font-semibold transition-colors ${
                activeTab === 'discipline' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Disciplinary Analytics
            </button>
          </div>

          <button
            onClick={onRefresh}
            className="p-2 border border-slate-200 rounded-lg text-slate-600 hover:bg-slate-50 transition-colors"
            title="Refresh"
          >
            <RefreshCw className="w-3.5 h-3.5" />
          </button>
          <button
            onClick={onExport}
            className="flex items-center gap-1.5 px-3 py-1.5 bg-blue-600 hover:bg-blue-700 text-white rounded-lg text-xs font-medium transition-colors shadow-sm"
          >
            <FileSpreadsheet className="w-3.5 h-3.5" />
            Export
          </button>
        </div>
      </div>

      {activeTab === 'statutory' && (
        <div className="space-y-6">
          {/* Statutory KPI Cards */}
          <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
            <div className="bg-emerald-50 p-4 rounded-xl border border-emerald-200 shadow-sm">
              <span className="text-xs font-medium text-emerald-800">Compliance Health</span>
              <div className="text-2xl font-bold text-emerald-900 mt-1">{statutory.overallScore}%</div>
              <div className="text-xs text-emerald-700 mt-0.5">{statutory.overallStatus}</div>
            </div>

            <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-sm">
              <span className="text-xs font-medium text-slate-500">Legal Register Acts</span>
              <div className="text-2xl font-bold text-slate-900 mt-1">{statutory.totalObligations} Obligations</div>
              <div className="text-xs text-slate-500 mt-0.5">{statutory.compliantCount} Verified Compliant</div>
            </div>

            <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-sm">
              <span className="text-xs font-medium text-slate-500">Overdue Obligations</span>
              <div
                className={`text-2xl font-bold mt-1 ${
                  statutory.overdueCount > 0 ? 'text-rose-600' : 'text-emerald-700'
                }`}
              >
                {statutory.overdueCount}
              </div>
              <div className="text-xs text-slate-500 mt-0.5">Urgent compliance items</div>
            </div>

            <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-sm">
              <span className="text-xs font-medium text-slate-500">Minimum Wage Audit</span>
              {(() => {
                const totalChecked =
                  statutory.minimumWageCompliance.compliantCount +
                  statutory.minimumWageCompliance.nonCompliantCount;
                if (totalChecked === 0) {
                  return <div className="text-2xl font-bold text-slate-500 mt-1">Pending Payroll</div>;
                }
                const pct = Math.round((statutory.minimumWageCompliance.compliantCount / totalChecked) * 100);
                return (
                  <div
                    className={`text-2xl font-bold mt-1 ${
                      statutory.minimumWageCompliance.nonCompliantCount === 0 ? 'text-emerald-700' : 'text-amber-700'
                    }`}
                  >
                    {pct}% Compliant
                  </div>
                );
              })()}
              <div className="text-xs text-slate-500 mt-0.5">
                Baseline: PKR {statutory.minimumWageCompliance.configuredMinWage.toLocaleString()}
              </div>
            </div>
          </div>

          {/* Statutory Bodies Status (EOBI, PESSI, FBR) */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-sm">
              <div className="flex items-center justify-between pb-2 border-b border-slate-100 mb-2">
                <span className="font-bold text-xs text-slate-900">EOBI Contribution Status</span>
                <span className="px-2 py-0.5 rounded text-[10px] font-semibold bg-emerald-100 text-emerald-800">
                  {formatStatusLabel(statutory.eobiStatus.status)}
                </span>
              </div>
              <div className="space-y-1.5 text-xs">
                <div className="flex justify-between text-slate-600">
                  <span>Last Filed Period:</span>
                  <span className="font-medium text-slate-900">{statutory.eobiStatus.lastFilingPeriod}</span>
                </div>
                <div className="flex justify-between text-slate-600">
                  <span>Insured Employees:</span>
                  <span className="font-medium text-slate-900">{statutory.eobiStatus.registeredEmployees}</span>
                </div>
                <div className="flex justify-between text-slate-600">
                  <span>Contribution Amount:</span>
                  <span className="font-bold text-slate-900">
                    PKR {statutory.eobiStatus.totalContributionAmount.toLocaleString()}
                  </span>
                </div>
              </div>
            </div>

            <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-sm">
              <div className="flex items-center justify-between pb-2 border-b border-slate-100 mb-2">
                <span className="font-bold text-xs text-slate-900">PESSI Social Security</span>
                <span className="px-2 py-0.5 rounded text-[10px] font-semibold bg-emerald-100 text-emerald-800">
                  {formatStatusLabel(statutory.pessiStatus.status)}
                </span>
              </div>
              <div className="space-y-1.5 text-xs">
                <div className="flex justify-between text-slate-600">
                  <span>Last Filed Period:</span>
                  <span className="font-medium text-slate-900">{statutory.pessiStatus.lastFilingPeriod}</span>
                </div>
                <div className="flex justify-between text-slate-600">
                  <span>Secured Workers:</span>
                  <span className="font-medium text-slate-900">{statutory.pessiStatus.registeredEmployees}</span>
                </div>
                <div className="flex justify-between text-slate-600">
                  <span>Contribution Amount:</span>
                  <span className="font-bold text-slate-900">
                    PKR {statutory.pessiStatus.totalContributionAmount.toLocaleString()}
                  </span>
                </div>
              </div>
            </div>

            <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-sm">
              <div className="flex items-center justify-between pb-2 border-b border-slate-100 mb-2">
                <span className="font-bold text-xs text-slate-900">FBR Income Tax Withholding</span>
                <span
                  className={`px-2 py-0.5 rounded text-[10px] font-semibold ${
                    statutory.taxStatus.withholdingFiled
                      ? 'bg-emerald-100 text-emerald-800'
                      : 'bg-amber-100 text-amber-800'
                  }`}
                >
                  {statutory.taxStatus.withholdingFiled ? 'UP_TO_DATE' : 'NOT_FILED'}
                </span>
              </div>
              <div className="space-y-1.5 text-xs">
                <div className="flex justify-between text-slate-600">
                  <span>Monthly Return Filed:</span>
                  <span
                    className={`font-medium ${
                      statutory.taxStatus.withholdingFiled ? 'text-emerald-700' : 'text-amber-700'
                    }`}
                  >
                    {statutory.taxStatus.withholdingFiled ? 'Yes (Section 149)' : 'Not Filed Yet'}
                  </span>
                </div>
                <div className="flex justify-between text-slate-600">
                  <span>Tax Deposited:</span>
                  <span className="font-bold text-slate-900">
                    PKR {statutory.taxStatus.totalWithheldAmount.toLocaleString()}
                  </span>
                </div>
                <div className="flex justify-between text-slate-600">
                  <span>Last CPR Filing Date:</span>
                  <span className="font-medium text-slate-900">{statutory.taxStatus.lastFilingDate}</span>
                </div>
              </div>
            </div>
          </div>

          {/* Upcoming Compliance Deadlines */}
          <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-sm">
            <h3 className="font-semibold text-sm text-slate-900 pb-3 border-b border-slate-100 mb-3 flex items-center gap-2">
              <Calendar className="w-4 h-4 text-blue-600" />
              Upcoming Statutory Calendar Milestones
            </h3>
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="bg-slate-50 text-slate-600 font-semibold border-b border-slate-200">
                    <th className="py-2.5 px-3">Statutory Obligation Title</th>
                    <th className="py-2.5 px-3">Regulatory Agency</th>
                    <th className="py-2.5 px-3">Due Date</th>
                    <th className="py-2.5 px-3 text-right">Days Remaining</th>
                    <th className="py-2.5 px-3 text-center">Filing Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {statutory.upcomingDeadlines.length === 0 ? (
                    <tr>
                      <td colSpan={5} className="py-6 px-3 text-center text-slate-400">
                        No upcoming statutory calendar milestones found.
                      </td>
                    </tr>
                  ) : (
                    statutory.upcomingDeadlines.map((dl, index) => (
                      <tr key={dl.id || `dl-${index}`} className="hover:bg-slate-50/50">
                        <td className="py-2.5 px-3 font-semibold text-slate-900">{dl.title}</td>
                        <td className="py-2.5 px-3 text-slate-600">{dl.agency}</td>
                        <td className="py-2.5 px-3 font-medium text-slate-800">{formatDate(dl.dueDate)}</td>
                        <td className="py-2.5 px-3 text-right font-bold text-blue-700">{dl.daysRemaining} days</td>
                        <td className="py-2.5 px-3 text-center">
                          <span className="px-2 py-0.5 rounded text-[10px] font-semibold bg-amber-100 text-amber-800">
                            {formatStatusLabel(dl.status)}
                          </span>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {activeTab === 'movement' && (
        <div className="space-y-6">
          {/* Movement KPI Cards */}
          <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
            <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-sm">
              <span className="text-xs font-medium text-slate-500">Total Career Movements</span>
              <div className="text-2xl font-bold text-slate-900 mt-1">{movement.totalMovements}</div>
              <div className="text-xs text-slate-500 mt-0.5">Logged movement requests</div>
            </div>

            <div className="bg-emerald-50 p-4 rounded-xl border border-emerald-200 shadow-sm">
              <span className="text-xs font-medium text-emerald-800">Promotions Approved</span>
              <div className="text-2xl font-bold text-emerald-900 mt-1">{movement.promotions}</div>
              <div className="text-xs text-emerald-700 mt-0.5">Career elevation events</div>
            </div>

            <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-sm">
              <span className="text-xs font-medium text-slate-500">Department Transfers</span>
              <div className="text-2xl font-bold text-slate-900 mt-1">{movement.departmentTransfers}</div>
              <div className="text-xs text-slate-500 mt-0.5">Internal redeployments</div>
            </div>

            <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-sm">
              <span className="text-xs font-medium text-slate-500">Location Transfers</span>
              <div className="text-2xl font-bold text-slate-900 mt-1">{movement.locationTransfers}</div>
              <div className="text-xs text-slate-500 mt-0.5">Plant-to-plant transfers</div>
            </div>
          </div>

          <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-sm">
            <h3 className="font-semibold text-sm text-slate-900 pb-3 border-b border-slate-100 mb-3 flex items-center gap-2">
              <ArrowRightLeft className="w-4 h-4 text-blue-600" />
              Movement Implementation Status
            </h3>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-xs">
              <div className="p-3 bg-slate-50 rounded-lg">
                <span className="text-slate-500">Pending Review</span>
                <span className="text-lg font-bold text-amber-700 block mt-1">
                  {movement.pendingMovements} Requests
                </span>
                <span className="text-[11px] text-slate-400">Awaiting management sign-off</span>
              </div>
              <div className="p-3 bg-slate-50 rounded-lg">
                <span className="text-slate-500">Approved Decisions</span>
                <span className="text-lg font-bold text-blue-700 block mt-1">
                  {movement.approvedMovements} Requests
                </span>
                <span className="text-[11px] text-slate-400">Formal endorsement complete</span>
              </div>
              <div className="p-3 bg-emerald-50 rounded-lg border border-emerald-100">
                <span className="text-emerald-800 font-semibold">Implemented in Assignments</span>
                <span className="text-lg font-bold text-emerald-900 block mt-1">
                  {movement.implementedMovements} Movements
                </span>
                <span className="text-[11px] text-emerald-700">Reflected in active roster</span>
              </div>
            </div>
          </div>
        </div>
      )}

      {activeTab === 'discipline' && (
        <div className="space-y-6">
          {/* Disciplinary KPI Cards */}
          <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
            <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-sm">
              <span className="text-xs font-medium text-slate-500">Total Disciplinary Matters</span>
              <div className="text-2xl font-bold text-slate-900 mt-1">{disciplinary.totalCases}</div>
              <div className="text-xs text-slate-500 mt-0.5">Logged incidents</div>
            </div>

            <div className="bg-amber-50 p-4 rounded-xl border border-amber-200 shadow-sm">
              <span className="text-xs font-medium text-amber-800">Open Investigations</span>
              <div className="text-2xl font-bold text-amber-900 mt-1">{disciplinary.openCases}</div>
              <div className="text-xs text-amber-700 mt-0.5">Inquiry in progress</div>
            </div>

            <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-sm">
              <span className="text-xs font-medium text-slate-500">Avg Resolution SLA</span>
              <div className="text-2xl font-bold text-slate-900 mt-1">{disciplinary.averageResolutionDays} Days</div>
              <div className="text-xs text-slate-500 mt-0.5">Target: &le; 14 Days</div>
            </div>

            <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-sm">
              <span className="text-xs font-medium text-slate-500">Warning Letters Issued</span>
              <div className="text-2xl font-bold text-slate-900 mt-1">{disciplinary.warningLettersIssued}</div>
              <div className="text-xs text-slate-500 mt-0.5">Written warnings on file</div>
            </div>
          </div>

          {/* Confidentiality Notice */}
          <div className="bg-slate-50 border border-slate-200 p-4 rounded-xl text-xs flex items-center gap-3 text-slate-600">
            <Lock className="w-4 h-4 text-slate-500 flex-shrink-0" />
            <span>
              Aggregate disciplinary metrics displayed in compliance with institutional confidentiality protocols. Individual employee responses, hearing minutes, and inquiry allegations remain permission-restricted to authorized HR Heads.
            </span>
          </div>

          {/* Misconduct Categories Breakdown */}
          <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-sm">
            <h3 className="font-semibold text-sm text-slate-900 pb-3 border-b border-slate-100 mb-3">
              Misconduct Category Analysis
            </h3>
            <div className="space-y-3 text-xs">
              {disciplinary.byMisconductCategory.length === 0 ? (
                <p className="text-slate-400 text-center py-4">No disciplinary cases recorded.</p>
              ) : (
                disciplinary.byMisconductCategory.map((cat, index) => (
                  <div key={cat.category || `disc-cat-${index}`} className="space-y-1">
                    <div className="flex items-center justify-between">
                      <span className="text-slate-800 font-medium">{formatStatusLabel(cat.category)}</span>
                      <span className="font-bold text-slate-900">
                        {cat.count} cases ({cat.percentage}%)
                      </span>
                    </div>
                    <div className="w-full bg-slate-100 rounded-full h-1.5">
                      <div
                        className="bg-rose-500 h-1.5 rounded-full"
                        style={{ width: `${cat.percentage}%` }}
                      />
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
