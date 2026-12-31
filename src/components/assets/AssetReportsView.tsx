import React, { useState, useEffect } from 'react';
import {
  FileText,
  Download,
  Filter,
  DollarSign,
  Package,
  Users,
  Wrench,
  Calendar,
  Printer,
  Search,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext.tsx';
import { useCompany } from '../../context/CompanyContext.tsx';
import { Asset, AssetCategory } from '../../types/asset.ts';

import { exportTableToPDF, formatPKR, formatNumber } from '../../utils/pdfExport.ts';
import { formatDate } from '../../utils/dateUtils.ts';
import { formatStatusLabel } from '../../utils/uiLabels.ts';

export const AssetReportsView: React.FC = () => {
  const { authFetch } = useAuth();
  const { selectedCompany } = useCompany();

  const [assets, setAssets] = useState<Asset[]>([]);
  const [categories, setCategories] = useState<AssetCategory[]>([]);
  const [loading, setLoading] = useState(true);
  const [reportType, setReportType] = useState<
    'inventory' | 'assignments' | 'valuation' | 'maintenance' | 'warranty'
  >('inventory');
  const [selectedCategory, setSelectedCategory] = useState<string>('ALL');
  const [selectedStatus, setSelectedStatus] = useState<string>('ALL');
  const [searchQuery, setSearchQuery] = useState('');

  const loadData = async () => {
    if (!selectedCompany) return;
    try {
      setLoading(true);
      const [assetsRes, catRes] = await Promise.all([
        authFetch(`/api/assets?companyId=${selectedCompany.id}`),
        authFetch(`/api/assets/categories?companyId=${selectedCompany.id}`),
      ]);

      if (assetsRes.ok) {
        const aData = await assetsRes.json();
        setAssets(aData);
      }
      if (catRes.ok) {
        const cData = await catRes.json();
        setCategories(cData);
      }
    } catch (err) {
      console.error('Error fetching asset report data:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, [selectedCompany]);

  const filteredAssets = assets.filter((asset) => {
    const matchesSearch =
      asset.assetCode.toLowerCase().includes(searchQuery.toLowerCase()) ||
      asset.assetName.toLowerCase().includes(searchQuery.toLowerCase()) ||
      (asset.currentCustodianName &&
        asset.currentCustodianName.toLowerCase().includes(searchQuery.toLowerCase())) ||
      (asset.serialNumber && asset.serialNumber.toLowerCase().includes(searchQuery.toLowerCase()));

    const matchesCat = selectedCategory === 'ALL' || asset.categoryId === selectedCategory;
    const matchesStatus = selectedStatus === 'ALL' || asset.status === selectedStatus;

    return matchesSearch && matchesCat && matchesStatus;
  });

  const totalValuation = filteredAssets.reduce(
    (sum, a) => sum + (parseFloat(String(a.purchaseCost || '0')) || 0),
    0
  );
  const assignedCount = filteredAssets.filter((a) => a.status === 'ASSIGNED').length;
  const availableCount = filteredAssets.filter((a) => a.status === 'AVAILABLE').length;

  const handleExportPDF = async () => {
    const reportTitles: Record<string, { title: string; subtitle: string }> = {
      inventory: {
        title: 'Master Company Asset Register & Inventory Audit',
        subtitle: 'Comprehensive Fixed Assets, IT Equipment & Plant Machinery Ledger',
      },
      assignments: {
        title: 'Asset Custody & Employee Allocation Matrix',
        subtitle: 'Active Hardware Assignments, Custodian Sign-offs & Return Status',
      },
      valuation: {
        title: 'Asset Capital Valuation & Procurement Ledger',
        subtitle: 'Purchase Costs, Historical Book Value & Departmental Capital Allocation',
      },
      maintenance: {
        title: 'Asset Condition, Damage & Maintenance Log',
        subtitle: 'Service Schedules, Condition Audits & Repair Cost Tracking',
      },
      warranty: {
        title: 'Asset Warranty & Hardware Lifecycle Register',
        subtitle: 'Vendor Coverage, Expiry Timelines & Replacement Projections',
      },
    };

    const currentMeta = reportTitles[reportType] || reportTitles.inventory;

    const dataRows = filteredAssets.map((a) => ({
      assetCode: a.assetCode,
      assetName: a.assetName,
      categoryName: a.categoryName || 'General',
      deviceType: (a.deviceType || '—').replace(/_/g, ' '),
      status: a.status,
      condition: a.condition,
      custodian: a.currentCustodianName || 'Unassigned',
      purchaseCost: formatPKR(a.purchaseCost),
      serialNumber: a.serialNumber || 'N/A',
      location: a.currentLocationName || 'Plant Store',
    }));

    await exportTableToPDF({
      title: currentMeta.title,
      subtitle: currentMeta.subtitle,
      moduleName: 'Fixed Assets & Facilities Management',
      companyName: selectedCompany?.companyName || 'Enterprise Organization',
      companyLegalName: selectedCompany?.legalName || selectedCompany?.companyName || 'Enterprise Organization',
      period: `Audit Year ${new Date().getFullYear()}`,
      confidentialityLabel: 'CONFIDENTIAL - CORPORATE FIXED ASSET REGISTER',
      summaryCards: [
        { label: 'Total Assets', value: filteredAssets.length },
        { label: 'Total Valuation', value: formatPKR(totalValuation), highlight: true },
        { label: 'Assigned to Staff', value: assignedCount },
        { label: 'Available in Store', value: availableCount },
      ],
      filters: {
        Company: selectedCompany?.name || 'All Entities',
        Category: selectedCategory,
        Status: selectedStatus,
        'Records Filtered': filteredAssets.length,
        Generated: formatDate(new Date()),
      },
      columns: [
        { header: 'Asset Code', dataKey: 'assetCode', align: 'left', width: 70 },
        { header: 'Asset Name', dataKey: 'assetName', align: 'left', width: 110 },
        { header: 'Category', dataKey: 'categoryName', align: 'left', width: 85 },
        { header: 'Type', dataKey: 'deviceType', align: 'center', width: 65 },
        { header: 'Status', dataKey: 'status', align: 'center', width: 65 },
        { header: 'Condition', dataKey: 'condition', align: 'center', width: 60 },
        { header: 'Custodian', dataKey: 'custodian', align: 'left', width: 100 },
        { header: 'Cost (PKR)', dataKey: 'purchaseCost', align: 'right', width: 80 },
        { header: 'Location', dataKey: 'location', align: 'left', width: 80 },
      ],
      data: dataRows,
      totalsRow: {
        assetCode: 'TOTAL CAPITAL ASSETS',
        assetName: `${filteredAssets.length} Assets Registered`,
        purchaseCost: formatPKR(totalValuation),
      },
      filename: `Asset_Register_${reportType}_${selectedCompany?.name || 'CPI'}_${new Date().toISOString().slice(0, 10)}.pdf`,
    });
  };

  const exportCSV = () => {
    const headers = [
      'Asset Code',
      'Asset Name',
      'Category',
      'Device Type',
      'Status',
      'Condition',
      'Assigned Employee',
      'Purchase Cost (PKR)',
      'Serial Number',
      'Location',
    ];

    const rows = filteredAssets.map((a) => [
      `"${a.assetCode}"`,
      `"${a.assetName}"`,
      `"${a.categoryName || ''}"`,
      `"${a.deviceType || ''}"`,
      `"${a.status}"`,
      `"${a.condition}"`,
      `"${a.currentCustodianName || 'Unassigned'}"`,
      `"${a.purchaseCost || '0'}"`,
      `"${a.serialNumber || 'N/A'}"`,
      `"${a.currentLocationName || ''}"`,
    ]);

    const csvContent =
      'data:text/csv;charset=utf-8,' + [headers.join(','), ...rows.map((e) => e.join(','))].join('\n');

    const encodedUri = encodeURI(csvContent);
    const link = document.createElement('a');
    link.setAttribute('href', encodedUri);
    link.setAttribute(
      'download',
      `Asset_Report_${reportType.toUpperCase()}_${new Date().toISOString().slice(0, 10)}.csv`
    );
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="bg-white border border-slate-200 rounded-2xl p-6 shadow-2xs">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h2 className="text-xl font-bold text-slate-900 flex items-center gap-2">
              <FileText className="w-5 h-5 text-indigo-600" />
              Asset & Property Reports
            </h2>
            <p className="text-xs text-slate-500 mt-1">
              Generate, audit, and export company property registers, custody matrices, and capital valuation statements.
            </p>
          </div>

          <div className="flex items-center gap-2.5">
            <button
              onClick={handleExportPDF}
              disabled={filteredAssets.length === 0}
              className="flex items-center gap-1.5 px-3.5 py-2 bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold rounded-xl shadow-xs transition-all cursor-pointer disabled:opacity-50"
            >
              <Download className="w-4 h-4" />
              Download PDF
            </button>
            <button
              onClick={exportCSV}
              disabled={filteredAssets.length === 0}
              className="flex items-center gap-1.5 px-3 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-semibold rounded-xl transition-all cursor-pointer disabled:opacity-50"
            >
              <FileText className="w-4 h-4" />
              Export CSV
            </button>
            <button
              onClick={() => window.print()}
              className="flex items-center gap-1.5 px-3 py-2 border border-slate-300 hover:bg-slate-50 text-slate-700 text-xs font-semibold rounded-xl transition-all cursor-pointer"
            >
              <Printer className="w-4 h-4" />
              Print
            </button>
          </div>
        </div>

        {/* Report Tabs */}
        <div className="flex items-center gap-2 mt-6 overflow-x-auto pb-1 border-b border-slate-100">
          {[
            { id: 'inventory', label: 'Master Asset Register', icon: Package },
            { id: 'assignments', label: 'Employee Custody Ledger', icon: Users },
            { id: 'valuation', label: 'Capital Valuation & Cost', icon: DollarSign },
            { id: 'maintenance', label: 'Maintenance & Damages', icon: Wrench },
            { id: 'warranty', label: 'Warranty & Life-Cycle', icon: Calendar },
          ].map((tab) => {
            const Icon = tab.icon;
            const active = reportType === tab.id;
            return (
              <button
                key={tab.id}
                onClick={() => setReportType(tab.id as any)}
                className={`flex items-center gap-2 px-3 py-2 text-xs font-semibold rounded-lg transition-colors cursor-pointer ${
                  active
                    ? 'bg-indigo-50 text-indigo-700 border-b-2 border-indigo-600 font-bold'
                    : 'text-slate-600 hover:text-slate-900 hover:bg-slate-50'
                }`}
              >
                <Icon className="w-4 h-4" />
                {tab.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Summary KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white border border-slate-200 rounded-2xl p-4 shadow-2xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-slate-500">Filtered Assets</span>
            <Package className="w-4 h-4 text-indigo-600" />
          </div>
          <p className="text-2xl font-bold text-slate-900 mt-2">{filteredAssets.length}</p>
          <span className="text-[11px] text-slate-500">Units in active dataset</span>
        </div>

        <div className="bg-white border border-slate-200 rounded-2xl p-4 shadow-2xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-slate-500">Total Capital Value</span>
            <DollarSign className="w-4 h-4 text-emerald-600" />
          </div>
          <p className="text-2xl font-bold text-slate-900 mt-2">
            PKR {totalValuation.toLocaleString()}
          </p>
          <span className="text-[11px] text-emerald-600 font-medium">Acquisition book value</span>
        </div>

        <div className="bg-white border border-slate-200 rounded-2xl p-4 shadow-2xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-slate-500">In Employee Custody</span>
            <Users className="w-4 h-4 text-blue-600" />
          </div>
          <p className="text-2xl font-bold text-slate-900 mt-2">{assignedCount}</p>
          <span className="text-[11px] text-blue-600 font-medium">
            {filteredAssets.length > 0
              ? `${Math.round((assignedCount / filteredAssets.length) * 100)}% utilization rate`
              : '0% utilization'}
          </span>
        </div>

        <div className="bg-white border border-slate-200 rounded-2xl p-4 shadow-2xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-slate-500">Available in Storage</span>
            <Package className="w-4 h-4 text-amber-600" />
          </div>
          <p className="text-2xl font-bold text-slate-900 mt-2">{availableCount}</p>
          <span className="text-[11px] text-slate-500">Ready for instant assignment</span>
        </div>
      </div>

      {/* Filter Toolbar */}
      <div className="bg-white border border-slate-200 rounded-2xl p-4 shadow-2xs flex flex-col md:flex-row items-center justify-between gap-4">
        <div className="relative w-full md:w-80">
          <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            placeholder="Search code, name, employee, serial..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="w-full pl-9 pr-3 py-2 text-xs border border-slate-200 rounded-xl focus:outline-hidden focus:ring-2 focus:ring-indigo-500"
          />
        </div>

        <div className="flex items-center gap-3 w-full md:w-auto">
          <div className="flex items-center gap-2">
            <Filter className="w-3.5 h-3.5 text-slate-400" />
            <select
              value={selectedCategory}
              onChange={(e) => setSelectedCategory(e.target.value)}
              className="text-xs border border-slate-200 rounded-xl px-2.5 py-2 text-slate-700 focus:outline-hidden focus:ring-2 focus:ring-indigo-500"
            >
              <option value="ALL">All Categories</option>
              {categories.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.categoryName}
                </option>
              ))}
            </select>
          </div>

          <select
            value={selectedStatus}
            onChange={(e) => setSelectedStatus(e.target.value)}
            className="text-xs border border-slate-200 rounded-xl px-2.5 py-2 text-slate-700 focus:outline-hidden focus:ring-2 focus:ring-indigo-500"
          >
            <option value="ALL">All Statuses</option>
            <option value="AVAILABLE">Available</option>
            <option value="ASSIGNED">Assigned</option>
            <option value="IN_REPAIR">In Repair</option>
            <option value="DAMAGED">Damaged</option>
            <option value="RETURNED">Returned</option>
          </select>
        </div>
      </div>

      {/* Report Table */}
      <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden shadow-2xs">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-slate-600 font-semibold uppercase tracking-wider text-[11px]">
                <th className="py-3 px-4">Asset Code</th>
                <th className="py-3 px-4">Asset Name & Model</th>
                <th className="py-3 px-4">Category</th>
                <th className="py-3 px-4">Current Custody</th>
                <th className="py-3 px-4">Status</th>
                <th className="py-3 px-4">Condition</th>
                <th className="py-3 px-4 text-right">Acquisition Cost</th>
                <th className="py-3 px-4">Serial / IMEI</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loading ? (
                <tr>
                  <td colSpan={8} className="py-8 text-center text-slate-400">
                    Loading asset report data...
                  </td>
                </tr>
              ) : filteredAssets.length === 0 ? (
                <tr>
                  <td colSpan={8} className="py-8 text-center text-slate-400">
                    No asset records match the specified filters.
                  </td>
                </tr>
              ) : (
                filteredAssets.map((asset) => (
                  <tr key={asset.id} className="hover:bg-slate-50 transition-colors">
                    <td className="py-3 px-4 font-mono font-bold text-indigo-700">
                      {asset.assetCode}
                    </td>
                    <td className="py-3 px-4 font-medium text-slate-900">
                      <div>{asset.assetName}</div>
                      {asset.model && (
                        <div className="text-[11px] text-slate-400 font-normal">
                          Model: {asset.model}
                        </div>
                      )}
                    </td>
                    <td className="py-3 px-4 text-slate-600">
                      <span className="px-2 py-0.5 rounded-full bg-slate-100 text-[10px] font-semibold text-slate-700">
                        {asset.categoryName || asset.deviceType}
                      </span>
                    </td>
                    <td className="py-3 px-4">
                      {asset.currentCustodianName ? (
                        <div>
                          <div className="font-semibold text-slate-800">
                            {asset.currentCustodianName}
                          </div>
                          {asset.currentCustodianCode && (
                            <div className="text-[10px] text-slate-400">
                              {asset.currentCustodianCode}
                            </div>
                          )}
                        </div>
                      ) : (
                        <span className="text-slate-400 italic">Unassigned (In Store)</span>
                      )}
                    </td>
                    <td className="py-3 px-4">
                      <span
                        className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                          asset.status === 'ASSIGNED'
                            ? 'bg-blue-50 text-blue-700'
                            : asset.status === 'AVAILABLE'
                            ? 'bg-emerald-50 text-emerald-700'
                            : asset.status === 'IN_REPAIR'
                            ? 'bg-amber-50 text-amber-700'
                            : 'bg-rose-50 text-rose-700'
                        }`}
                      >
                        {formatStatusLabel(asset.status)}
                      </span>
                    </td>
                    <td className="py-3 px-4 text-slate-600 font-medium">{asset.condition}</td>
                    <td className="py-3 px-4 text-right font-mono font-semibold text-slate-800">
                      PKR {parseFloat(String(asset.purchaseCost || '0')).toLocaleString()}
                    </td>
                    <td className="py-3 px-4 font-mono text-[11px] text-slate-500">
                      {asset.serialNumber || '—'}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
