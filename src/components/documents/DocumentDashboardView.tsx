import React, { useState, useEffect } from 'react';
import {
  FileText,
  Upload,
  Sparkles,
  AlertTriangle,
  Clock,
  CheckCircle2,
  Shield,
  FileCheck,
  Search,
  ArrowRight,
  TrendingUp,
  AlertCircle,
  Eye,
  RefreshCw,
  Calendar,
} from 'lucide-react';
import { DocumentDashboardStats, EmployeeDocument, DocumentCategory } from '../../types/document';
import { DocumentPreviewModal } from './DocumentPreviewModal';
import { formatDate } from '../../utils/dateUtils.ts';

interface DocumentDashboardViewProps {
  onNavigate: (view: any) => void;
  onOpenUpload: () => void;
  onOpenGenerateLetter: () => void;
}

export const DocumentDashboardView: React.FC<DocumentDashboardViewProps> = ({
  onNavigate,
  onOpenUpload,
  onOpenGenerateLetter,
}) => {
  const [stats, setStats] = useState<DocumentDashboardStats | null>(null);
  const [loading, setLoading] = useState(true);
  const [previewDoc, setPreviewDoc] = useState<EmployeeDocument | null>(null);

  const fetchStats = () => {
    setLoading(true);
    fetch('/api/documents/dashboard-stats')
      .then((res) => res.json())
      .then((data) => {
        setStats(data);
      })
      .catch((err) => console.error('Error fetching dashboard stats:', err))
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    fetchStats();
  }, []);

  if (loading && !stats) {
    return (
      <div className="p-8 flex items-center justify-center min-h-[400px]">
        <div className="flex flex-col items-center gap-3 text-slate-500">
          <RefreshCw className="w-8 h-8 animate-spin text-sky-600" />
          <p className="text-xs font-medium">Loading Document Repository Analytics...</p>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {/* Card 1 */}
        <div
          onClick={() => onNavigate('register')}
          className="bg-white rounded-xl border border-slate-200 p-5 shadow-xs hover:border-sky-300 hover:shadow-sm cursor-pointer transition-all"
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-slate-500">
              Archived Documents
            </span>
            <div className="w-9 h-9 rounded-lg bg-sky-50 text-sky-600 flex items-center justify-center border border-sky-100">
              <FileText className="w-5 h-5" />
            </div>
          </div>
          <div className="mt-3 flex items-baseline gap-2">
            <span className="text-2xl font-bold text-slate-900">{stats?.totalDocuments || 0}</span>
            <span className="text-xs font-medium text-emerald-600 flex items-center gap-0.5">
              +{stats?.uploadedThisMonth || 0} this month
            </span>
          </div>
          <p className="text-xs text-slate-400 mt-1 flex items-center justify-between">
            <span>{stats?.verifiedDocuments || 0} Verified</span>
            <span className="text-sky-600 font-medium">View all &rarr;</span>
          </p>
        </div>

        {/* Card 2 */}
        <div
          onClick={() => onNavigate('verification')}
          className="bg-white rounded-xl border border-slate-200 p-5 shadow-xs hover:border-amber-300 hover:shadow-sm cursor-pointer transition-all"
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-slate-500">
              Pending Verification
            </span>
            <div className="w-9 h-9 rounded-lg bg-amber-50 text-amber-600 flex items-center justify-center border border-amber-100">
              <Clock className="w-5 h-5" />
            </div>
          </div>
          <div className="mt-3 flex items-baseline gap-2">
            <span className="text-2xl font-bold text-slate-900">{stats?.pendingVerification || 0}</span>
            <span className="text-xs text-slate-500">documents awaiting HR review</span>
          </div>
          <p className="text-xs text-slate-400 mt-1 flex items-center justify-between">
            <span>Includes ESS uploads</span>
            <span className="text-amber-600 font-medium">Open queue &rarr;</span>
          </p>
        </div>

        {/* Card 3 */}
        <div
          onClick={() => onNavigate('expiry')}
          className="bg-white rounded-xl border border-slate-200 p-5 shadow-xs hover:border-rose-300 hover:shadow-sm cursor-pointer transition-all"
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-slate-500">
              Expiring & Expired
            </span>
            <div className="w-9 h-9 rounded-lg bg-rose-50 text-rose-600 flex items-center justify-center border border-rose-100">
              <AlertTriangle className="w-5 h-5" />
            </div>
          </div>
          <div className="mt-3 flex items-baseline gap-2">
            <span className="text-2xl font-bold text-slate-900">
              {(stats?.expiringIn30Days || 0) + (stats?.expiredDocuments || 0)}
            </span>
            <span className="text-xs font-medium text-rose-600">
              {stats?.expiredDocuments || 0} expired
            </span>
          </div>
          <p className="text-xs text-slate-400 mt-1 flex items-center justify-between">
            <span>{stats?.expiringIn30Days || 0} within 30 days</span>
            <span className="text-rose-600 font-medium">Monitor alerts &rarr;</span>
          </p>
        </div>

        {/* Card 4 */}
        <div
          onClick={() => onNavigate('reports')}
          className="bg-white rounded-xl border border-slate-200 p-5 shadow-xs hover:border-indigo-300 hover:shadow-sm cursor-pointer transition-all"
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-slate-500">
              Missing Mandatory Docs
            </span>
            <div className="w-9 h-9 rounded-lg bg-indigo-50 text-indigo-600 flex items-center justify-center border border-indigo-100">
              <Shield className="w-5 h-5" />
            </div>
          </div>
          <div className="mt-3 flex items-baseline gap-2">
            <span className="text-2xl font-bold text-slate-900">
              {(stats?.missingMandatoryCnicCount || 0) + (stats?.missingContractsCount || 0)}
            </span>
            <span className="text-xs text-slate-500">compliance gaps</span>
          </div>
          <p className="text-xs text-slate-400 mt-1 flex items-center justify-between">
            <span>{stats?.missingMandatoryCnicCount || 0} CNIC • {stats?.missingContractsCount || 0} Contract</span>
            <span className="text-indigo-600 font-medium">Audit report &rarr;</span>
          </p>
        </div>
      </div>

      {/* Middle Row: Expiry Horizon & Category Distribution */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Expiry Horizon Widget */}
        <div className="bg-white rounded-xl border border-slate-200 p-5 shadow-xs">
          <div className="flex items-center justify-between mb-4">
            <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
              <Calendar className="w-4 h-4 text-sky-600" />
              Document Expiry Horizon
            </h3>
            <button
              onClick={() => onNavigate('expiry')}
              className="text-xs text-sky-600 hover:text-sky-800 font-medium"
            >
              Details
            </button>
          </div>

          <div className="space-y-3">
            <div className="p-3 rounded-lg border border-rose-200 bg-rose-50/60 flex items-center justify-between">
              <div>
                <p className="text-xs font-bold text-rose-900">Already Expired</p>
                <p className="text-[11px] text-rose-700">Immediate renewal or re-issuance required</p>
              </div>
              <span className="text-lg font-bold text-rose-700">{stats?.expiredDocuments || 0}</span>
            </div>

            <div className="p-3 rounded-lg border border-amber-200 bg-amber-50/60 flex items-center justify-between">
              <div>
                <p className="text-xs font-bold text-amber-900">Expiring in &le; 30 Days</p>
                <p className="text-[11px] text-amber-700">High priority alert & renewal trigger</p>
              </div>
              <span className="text-lg font-bold text-amber-700">{stats?.expiringIn30Days || 0}</span>
            </div>

            <div className="p-3 rounded-lg border border-yellow-200 bg-yellow-50/50 flex items-center justify-between">
              <div>
                <p className="text-xs font-bold text-yellow-900">Expiring in 31 - 60 Days</p>
                <p className="text-[11px] text-yellow-700">Pre-expiry notification cycle</p>
              </div>
              <span className="text-lg font-bold text-yellow-700">
                {Math.max(0, (stats?.expiringIn60Days || 0) - (stats?.expiringIn30Days || 0))}
              </span>
            </div>

            <div className="p-3 rounded-lg border border-slate-200 bg-slate-50/50 flex items-center justify-between">
              <div>
                <p className="text-xs font-bold text-slate-800">Expiring in 61 - 90 Days</p>
                <p className="text-[11px] text-slate-500">Upcoming milestone reminder</p>
              </div>
              <span className="text-lg font-bold text-slate-700">
                {Math.max(0, (stats?.expiringIn90Days || 0) - (stats?.expiringIn60Days || 0))}
              </span>
            </div>
          </div>
        </div>

        {/* Category Breakdown (2 cols) */}
        <div className="bg-white rounded-xl border border-slate-200 p-5 shadow-xs lg:col-span-2">
          <div className="flex items-center justify-between mb-4">
            <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
              <Shield className="w-4 h-4 text-sky-600" />
              Document Categories Breakdown
            </h3>
            <button
              onClick={() => onNavigate('categories')}
              className="text-xs text-sky-600 hover:text-sky-800 font-medium"
            >
              Manage Categories
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {stats?.categoriesSummary?.map((cat) => (
              <div
                key={cat.categoryCode}
                onClick={() => onNavigate('register')}
                className="p-3 rounded-lg border border-slate-100 hover:border-slate-300 bg-slate-50/50 hover:bg-slate-50 transition-colors flex items-center justify-between cursor-pointer"
              >
                <div>
                  <span className="text-xs font-semibold text-slate-900 block truncate max-w-[200px]">
                    {cat.categoryName}
                  </span>
                  <span className="text-[10px] font-mono text-slate-400">{cat.categoryCode}</span>
                </div>
                <div className="flex items-center gap-2">
                  <span className="px-2 py-0.5 rounded text-xs font-bold bg-white border border-slate-200 text-slate-800 shadow-2xs">
                    {cat.count}
                  </span>
                  <ArrowRight className="w-3.5 h-3.5 text-slate-400" />
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Bottom Row: Recent Uploads & Urgent Alerts */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Recent Uploads */}
        <div className="bg-white rounded-xl border border-slate-200 p-5 shadow-xs">
          <div className="flex items-center justify-between mb-4">
            <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
              <FileCheck className="w-4 h-4 text-emerald-600" />
              Recent Digital Records
            </h3>
            <button
              onClick={() => onNavigate('register')}
              className="text-xs text-sky-600 hover:text-sky-800 font-medium"
            >
              View Repository
            </button>
          </div>

          <div className="divide-y divide-slate-100">
            {stats?.recentUploads && stats.recentUploads.length > 0 ? (
              stats.recentUploads.map((doc) => (
                <div
                  key={doc.id}
                  className="py-3 flex items-center justify-between hover:bg-slate-50/80 px-2 rounded-lg transition-colors"
                >
                  <div className="flex items-center gap-3">
                    <div className="w-8 h-8 rounded-lg bg-sky-50 text-sky-600 flex items-center justify-center border border-sky-100 shrink-0">
                      <FileText className="w-4 h-4" />
                    </div>
                    <div>
                      <p className="text-xs font-semibold text-slate-900 truncate max-w-[240px]">
                        {doc.documentTitle}
                      </p>
                      <p className="text-[11px] text-slate-500">
                        {doc.employeeName} ({doc.employeeCode}) • {doc.documentType}
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center gap-2">
                    <span
                      className={`text-[10px] px-2 py-0.5 rounded font-medium border ${
                        doc.verificationStatus === 'VERIFIED'
                          ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                          : 'bg-amber-50 text-amber-700 border-amber-200'
                      }`}
                    >
                      {doc.verificationStatus}
                    </span>
                    <button
                      onClick={() => setPreviewDoc(doc)}
                      className="p-1.5 text-slate-400 hover:text-sky-600 hover:bg-sky-50 rounded transition-colors"
                      title="Preview Document"
                    >
                      <Eye className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              ))
            ) : (
              <p className="text-xs text-slate-400 py-6 text-center">No recent uploads recorded.</p>
            )}
          </div>
        </div>

        {/* Urgent Alerts Stream */}
        <div className="bg-white rounded-xl border border-slate-200 p-5 shadow-xs">
          <div className="flex items-center justify-between mb-4">
            <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
              <AlertCircle className="w-4 h-4 text-rose-600" />
              Urgent Expiry & Compliance Alerts
            </h3>
            <button
              onClick={() => onNavigate('expiry')}
              className="text-xs text-sky-600 hover:text-sky-800 font-medium"
            >
              All Alerts
            </button>
          </div>

          <div className="space-y-2.5">
            {stats?.urgentAlerts && stats.urgentAlerts.length > 0 ? (
              stats.urgentAlerts.slice(0, 5).map((alert) => (
                <div
                  key={alert.id}
                  className="p-3 rounded-lg border border-slate-200 bg-slate-50/60 hover:bg-white transition-colors flex items-center justify-between"
                >
                  <div className="flex items-start gap-2.5">
                    <div className="w-2 h-2 rounded-full bg-rose-500 mt-1.5 shrink-0" />
                    <div>
                      <p className="text-xs font-semibold text-slate-900">
                        {alert.documentTitle || alert.documentType}
                      </p>
                      <p className="text-[11px] text-slate-500">
                        {alert.employeeName} ({alert.employeeCode}) • Expires: {formatDate(alert.expiryDate)}
                      </p>
                    </div>
                  </div>

                  <span className="text-[11px] font-mono px-2 py-0.5 rounded bg-rose-100 text-rose-800 border border-rose-200 font-semibold">
                    {alert.alertDaysThreshold}d alert
                  </span>
                </div>
              ))
            ) : (
              <p className="text-xs text-slate-400 py-6 text-center">No pending expiry alerts.</p>
            )}
          </div>
        </div>
      </div>

      {/* Preview Modal */}
      {previewDoc && (
        <DocumentPreviewModal
          document={previewDoc}
          onClose={() => setPreviewDoc(null)}
          onVerify={() => onNavigate('verification')}
        />
      )}
    </div>
  );
};
