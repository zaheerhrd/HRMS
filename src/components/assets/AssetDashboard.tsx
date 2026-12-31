import React, { useState, useEffect } from 'react';
import {
  Package,
  CheckCircle2,
  Users,
  Wrench,
  AlertTriangle,
  RotateCcw,
  ShieldCheck,
  DollarSign,
  Plus,
  ArrowRightLeft,
  Search,
  Filter,
  RefreshCw,
  ExternalLink,
  Laptop,
  Smartphone,
  Car,
  Fuel,
  Shield,
  HardHat,
  ChevronRight,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext.tsx';
import { useCompany } from '../../context/CompanyContext.tsx';
import { AssetDashboardStats, AssetSubView } from '../../types/asset.ts';
import { formatStatusLabel } from '../../utils/uiLabels.ts';

interface AssetDashboardProps {
  onNavigateSubView: (view: AssetSubView) => void;
}

export const AssetDashboard: React.FC<AssetDashboardProps> = ({ onNavigateSubView }) => {
  const { authFetch } = useAuth();
  const { selectedCompany } = useCompany();

  const [stats, setStats] = useState<AssetDashboardStats | null>(null);
  const [loading, setLoading] = useState(true);

  const fetchStats = async () => {
    if (!selectedCompany) return;
    try {
      setLoading(true);
      const res = await authFetch(`/api/assets/stats?companyId=${selectedCompany.id}`);
      if (res.ok) {
        const data = await res.json();
        setStats(data);
      }
    } catch (err) {
      console.error('Error fetching asset stats:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchStats();
  }, [selectedCompany]);

  return (
    <div className="space-y-6">
      {/* Top Banner */}
      <div className="bg-linear-to-r from-teal-900 via-slate-900 to-indigo-950 rounded-2xl p-6 text-white border border-teal-800/40 shadow-xl flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 mb-2">
            <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider bg-teal-500/20 text-teal-300 border border-teal-500/30">
              ENTERPRISE HRMS • ASSETS
            </span>
            <span className="text-xs text-teal-200/80">Asset & Property Lifecycle Management</span>
          </div>
          <h1 className="text-2xl font-bold tracking-tight">Employee Assets & Company Property</h1>
          <p className="text-sm text-slate-300 max-w-2xl mt-1">
            Centralized registry tracking company hardware, vehicles, communication devices, fuel allocations, PPE, and uniforms from issuance to exit clearance.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            onClick={() => onNavigateSubView('register')}
            className="px-4 py-2 bg-white text-slate-900 hover:bg-slate-100 rounded-xl text-xs font-bold shadow-md flex items-center gap-1.5 transition-all cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>New Asset</span>
          </button>
        </div>
      </div>

      {/* KPI Stats Grid */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
        <div
          onClick={() => onNavigateSubView('register')}
          className="bg-white p-4 rounded-xl border border-slate-200 hover:border-teal-400 hover:shadow-md transition-all cursor-pointer"
        >
          <div className="flex items-center justify-between text-slate-500 mb-2">
            <span className="text-[11px] font-semibold uppercase tracking-wider">Total Assets</span>
            <Package className="w-4 h-4 text-teal-600" />
          </div>
          <div className="text-2xl font-black text-slate-900">{stats?.totalAssets ?? 0}</div>
          <div className="text-[11px] text-slate-400 mt-1">Inventory in registry</div>
        </div>

        <div
          onClick={() => onNavigateSubView('assignments')}
          className="bg-white p-4 rounded-xl border border-slate-200 hover:border-indigo-400 hover:shadow-md transition-all cursor-pointer"
        >
          <div className="flex items-center justify-between text-slate-500 mb-2">
            <span className="text-[11px] font-semibold uppercase tracking-wider">Assigned</span>
            <Users className="w-4 h-4 text-indigo-600" />
          </div>
          <div className="text-2xl font-black text-indigo-700">{stats?.assignedAssets ?? 0}</div>
          <div className="text-[11px] text-slate-400 mt-1">In employee custody</div>
        </div>

        <div
          onClick={() => onNavigateSubView('register')}
          className="bg-white p-4 rounded-xl border border-slate-200 hover:border-emerald-400 hover:shadow-md transition-all cursor-pointer"
        >
          <div className="flex items-center justify-between text-slate-500 mb-2">
            <span className="text-[11px] font-semibold uppercase tracking-wider">Available</span>
            <CheckCircle2 className="w-4 h-4 text-emerald-600" />
          </div>
          <div className="text-2xl font-black text-emerald-700">{stats?.availableAssets ?? 0}</div>
          <div className="text-[11px] text-slate-400 mt-1">Ready in company store</div>
        </div>

        <div
          onClick={() => onNavigateSubView('repairs')}
          className="bg-white p-4 rounded-xl border border-slate-200 hover:border-amber-400 hover:shadow-md transition-all cursor-pointer"
        >
          <div className="flex items-center justify-between text-slate-500 mb-2">
            <span className="text-[11px] font-semibold uppercase tracking-wider">In Repair</span>
            <Wrench className="w-4 h-4 text-amber-600" />
          </div>
          <div className="text-2xl font-black text-amber-600">{stats?.inRepairAssets ?? 0}</div>
          <div className="text-[11px] text-slate-400 mt-1">Under maintenance</div>
        </div>

        <div
          onClick={() => onNavigateSubView('damage-loss')}
          className="bg-white p-4 rounded-xl border border-slate-200 hover:border-rose-400 hover:shadow-md transition-all cursor-pointer"
        >
          <div className="flex items-center justify-between text-slate-500 mb-2">
            <span className="text-[11px] font-semibold uppercase tracking-wider">Damaged / Lost</span>
            <AlertTriangle className="w-4 h-4 text-rose-600" />
          </div>
          <div className="text-2xl font-black text-rose-700">
            {(stats?.damagedAssets ?? 0) + (stats?.lostAssets ?? 0)}
          </div>
          <div className="text-[11px] text-slate-400 mt-1">{stats?.pendingDamageLossCases ?? 0} pending cases</div>
        </div>

        <div
          onClick={() => onNavigateSubView('clearance')}
          className="bg-white p-4 rounded-xl border border-slate-200 hover:border-purple-400 hover:shadow-md transition-all cursor-pointer"
        >
          <div className="flex items-center justify-between text-slate-500 mb-2">
            <span className="text-[11px] font-semibold uppercase tracking-wider">Exit Clearance</span>
            <ShieldCheck className="w-4 h-4 text-purple-600" />
          </div>
          <div className="text-2xl font-black text-purple-700">{stats?.pendingClearanceCases ?? 0}</div>
          <div className="text-[11px] text-slate-400 mt-1">Separation audits</div>
        </div>
      </div>

      {/* Categories & High-Level Breakdown */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Category breakdown */}
        <div className="lg:col-span-2 bg-white rounded-2xl border border-slate-200 p-5 shadow-xs">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h2 className="text-base font-bold text-slate-900">Asset Distribution by Category</h2>
              <p className="text-xs text-slate-500">Breakdown of company property by category and purchase value</p>
            </div>
            <button
              onClick={() => onNavigateSubView('categories')}
              className="text-xs text-teal-600 font-semibold hover:underline flex items-center gap-1 cursor-pointer"
            >
              <span>Manage Categories</span>
              <ChevronRight className="w-3.5 h-3.5" />
            </button>
          </div>

          <div className="space-y-3">
            {stats?.byCategory && stats.byCategory.length > 0 ? (
              stats.byCategory.map((cat) => {
                const total = stats.totalAssets || 1;
                const pct = Math.round((cat.count / total) * 100);
                return (
                  <div key={cat.category} className="space-y-1">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-semibold text-slate-800">{formatStatusLabel(cat.category)}</span>
                      <div className="flex items-center gap-3">
                        <span className="text-slate-500 font-mono">
                          Rs. {Number(cat.value).toLocaleString()}
                        </span>
                        <span className="font-bold text-slate-900 bg-slate-100 px-2 py-0.5 rounded-full text-[11px]">
                          {cat.count} items ({pct}%)
                        </span>
                      </div>
                    </div>
                    <div className="w-full bg-slate-100 h-2 rounded-full overflow-hidden">
                      <div className="bg-teal-500 h-full rounded-full transition-all" style={{ width: `${pct}%` }} />
                    </div>
                  </div>
                );
              })
            ) : (
              <div className="text-center py-8 text-slate-400 text-xs">
                No category data available. Register assets to see distribution.
              </div>
            )}
          </div>
        </div>

        {/* Quick Lifecycle Actions */}
        <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-xs space-y-4">
          <div>
            <h2 className="text-base font-bold text-slate-900">Asset Lifecycle Actions</h2>
            <p className="text-xs text-slate-500">Initiate controlled transactions</p>
          </div>

          <div className="grid grid-cols-1 gap-2.5">
            <button
              onClick={() => onNavigateSubView('assignments')}
              className="flex items-center justify-between p-3 rounded-xl border border-slate-200 hover:border-indigo-400 hover:bg-indigo-50/50 transition-all text-left cursor-pointer group"
            >
              <div className="flex items-center gap-3">
                <div className="p-2 bg-indigo-100 text-indigo-700 rounded-lg group-hover:scale-105 transition-transform">
                  <Users className="w-4 h-4" />
                </div>
                <div>
                  <div className="text-xs font-bold text-slate-900">Issue / Assign Asset</div>
                  <div className="text-[11px] text-slate-500">Allocate laptop, phone, vehicle or PPE</div>
                </div>
              </div>
              <ChevronRight className="w-4 h-4 text-slate-400 group-hover:text-indigo-600 transition-colors" />
            </button>

            <button
              onClick={() => onNavigateSubView('transfers')}
              className="flex items-center justify-between p-3 rounded-xl border border-slate-200 hover:border-teal-400 hover:bg-teal-50/50 transition-all text-left cursor-pointer group"
            >
              <div className="flex items-center gap-3">
                <div className="p-2 bg-teal-100 text-teal-700 rounded-lg group-hover:scale-105 transition-transform">
                  <ArrowRightLeft className="w-4 h-4" />
                </div>
                <div>
                  <div className="text-xs font-bold text-slate-900">Asset Transfer</div>
                  <div className="text-[11px] text-slate-500">Custodian, department, or plant move</div>
                </div>
              </div>
              <ChevronRight className="w-4 h-4 text-slate-400 group-hover:text-teal-600 transition-colors" />
            </button>

            <button
              onClick={() => onNavigateSubView('returns')}
              className="flex items-center justify-between p-3 rounded-xl border border-slate-200 hover:border-emerald-400 hover:bg-emerald-50/50 transition-all text-left cursor-pointer group"
            >
              <div className="flex items-center gap-3">
                <div className="p-2 bg-emerald-100 text-emerald-700 rounded-lg group-hover:scale-105 transition-transform">
                  <RotateCcw className="w-4 h-4" />
                </div>
                <div>
                  <div className="text-xs font-bold text-slate-900">Process Asset Return</div>
                  <div className="text-[11px] text-slate-500">Condition inspection and return to store</div>
                </div>
              </div>
              <ChevronRight className="w-4 h-4 text-slate-400 group-hover:text-emerald-600 transition-colors" />
            </button>

            <button
              onClick={() => onNavigateSubView('damage-loss')}
              className="flex items-center justify-between p-3 rounded-xl border border-slate-200 hover:border-rose-400 hover:bg-rose-50/50 transition-all text-left cursor-pointer group"
            >
              <div className="flex items-center gap-3">
                <div className="p-2 bg-rose-100 text-rose-700 rounded-lg group-hover:scale-105 transition-transform">
                  <AlertTriangle className="w-4 h-4" />
                </div>
                <div>
                  <div className="text-xs font-bold text-slate-900">Report Damage / Loss</div>
                  <div className="text-[11px] text-slate-500">Investigation & approved recovery</div>
                </div>
              </div>
              <ChevronRight className="w-4 h-4 text-slate-400 group-hover:text-rose-600 transition-colors" />
            </button>

            <button
              onClick={() => onNavigateSubView('clearance')}
              className="flex items-center justify-between p-3 rounded-xl border border-slate-200 hover:border-purple-400 hover:bg-purple-50/50 transition-all text-left cursor-pointer group"
            >
              <div className="flex items-center gap-3">
                <div className="p-2 bg-purple-100 text-purple-700 rounded-lg group-hover:scale-105 transition-transform">
                  <ShieldCheck className="w-4 h-4" />
                </div>
                <div>
                  <div className="text-xs font-bold text-slate-900">Exit Asset Clearance</div>
                  <div className="text-[11px] text-slate-500">Separation sign-off verification</div>
                </div>
              </div>
              <ChevronRight className="w-4 h-4 text-slate-400 group-hover:text-purple-600 transition-colors" />
            </button>
          </div>
        </div>
      </div>

      {/* Recent Assignments Table */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
        <div className="p-5 border-b border-slate-100 flex items-center justify-between">
          <div>
            <h2 className="text-base font-bold text-slate-900">Recent Asset Assignments</h2>
            <p className="text-xs text-slate-500">Active company property issued to personnel</p>
          </div>
          <button
            onClick={() => onNavigateSubView('assignments')}
            className="text-xs text-teal-600 font-semibold hover:underline flex items-center gap-1 cursor-pointer"
          >
            <span>View All Assignments</span>
            <ChevronRight className="w-3.5 h-3.5" />
          </button>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs text-slate-600">
            <thead className="bg-slate-50 text-slate-700 uppercase tracking-wider font-semibold border-b border-slate-200 text-[11px]">
              <tr>
                <th className="px-4 py-3">Assignment #</th>
                <th className="px-4 py-3">Asset Item</th>
                <th className="px-4 py-3">Assigned To</th>
                <th className="px-4 py-3">Department</th>
                <th className="px-4 py-3">Assigned Date</th>
                <th className="px-4 py-3">Condition</th>
                <th className="px-4 py-3">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 font-medium">
              {stats?.recentAssignments && stats.recentAssignments.length > 0 ? (
                stats.recentAssignments.map((asn) => (
                  <tr key={asn.id} className="hover:bg-slate-50/80 transition-colors">
                    <td className="px-4 py-3 font-mono font-semibold text-slate-900">
                      {asn.assignmentNumber}
                    </td>
                    <td className="px-4 py-3">
                      <div className="font-bold text-slate-900">{asn.assetName}</div>
                      <div className="font-mono text-[10px] text-teal-600">{asn.assetCode}</div>
                    </td>
                    <td className="px-4 py-3">
                      <div className="font-semibold text-slate-800">{asn.employeeName}</div>
                      <div className="font-mono text-[10px] text-slate-400">{asn.employeeCode}</div>
                    </td>
                    <td className="px-4 py-3 text-slate-600">{asn.departmentName || '—'}</td>
                    <td className="px-4 py-3 font-mono text-slate-600">{asn.assignedDate}</td>
                    <td className="px-4 py-3">
                      <span className="bg-slate-100 text-slate-700 px-2 py-0.5 rounded text-[10px] font-bold">
                        {asn.conditionAtIssue}
                      </span>
                    </td>
                    <td className="px-4 py-3">
                      <span className="bg-emerald-100 text-emerald-800 px-2 py-0.5 rounded-full text-[10px] font-bold border border-emerald-200">
                        {formatStatusLabel(asn.status)}
                      </span>
                    </td>
                  </tr>
                ))
              ) : (
                <tr>
                  <td colSpan={7} className="text-center py-8 text-slate-400">
                    No recent asset assignments found.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
