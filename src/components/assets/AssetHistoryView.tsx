import React, { useState, useEffect } from 'react';
import {
  History,
  Search,
  Package,
  Users,
  RotateCcw,
  ArrowRightLeft,
  Wrench,
  AlertTriangle,
  Calendar,
  ChevronRight,
  Shield,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext.tsx';
import { useCompany } from '../../context/CompanyContext.tsx';
import { Asset } from '../../types/asset.ts';
import { formatStatusLabel } from '../../utils/uiLabels.ts';

export const AssetHistoryView: React.FC = () => {
  const { authFetch } = useAuth();
  const { selectedCompany } = useCompany();

  const [assetsList, setAssetsList] = useState<Asset[]>([]);
  const [selectedAssetId, setSelectedAssetId] = useState<string>('');
  const [assetDetail, setAssetDetail] = useState<any | null>(null);
  const [loading, setLoading] = useState(false);
  const [searchFilter, setSearchFilter] = useState('');

  const fetchAssets = async () => {
    if (!selectedCompany) return;
    try {
      const res = await authFetch(`/api/assets?companyId=${selectedCompany.id}`);
      if (res.ok) {
        const data = await res.json();
        setAssetsList(data);
        if (data.length > 0 && !selectedAssetId) {
          setSelectedAssetId(data[0].id);
        }
      }
    } catch (err) {
      console.error(err);
    }
  };

  const fetchAssetHistory = async (id: string) => {
    try {
      setLoading(true);
      const res = await authFetch(`/api/assets/${id}`);
      if (res.ok) {
        setAssetDetail(await res.json());
      }
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchAssets();
  }, [selectedCompany]);

  useEffect(() => {
    if (selectedAssetId) {
      fetchAssetHistory(selectedAssetId);
    }
  }, [selectedAssetId]);

  const filteredAssets = assetsList.filter(
    (a) =>
      a.assetCode.toLowerCase().includes(searchFilter.toLowerCase()) ||
      a.assetName.toLowerCase().includes(searchFilter.toLowerCase()) ||
      (a.serialNumber && a.serialNumber.toLowerCase().includes(searchFilter.toLowerCase()))
  );

  return (
    <div className="space-y-6">
      {/* Header */}
      <div>
        <h2 className="text-xl font-bold tracking-tight text-slate-900 flex items-center gap-2">
          <History className="w-5 h-5 text-teal-600" />
          <span>Asset Lifecycle & Custody Audit Trail</span>
        </h2>
        <p className="text-xs text-slate-500 mt-1">
          Traceable historical ledger answering who held each piece of company property, when, for how long, and in what physical condition.
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Left Side: Asset Selector */}
        <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-xs space-y-3">
          <div className="relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
            <input
              type="text"
              placeholder="Filter by tag, name, serial..."
              value={searchFilter}
              onChange={(e) => setSearchFilter(e.target.value)}
              className="w-full pl-9 pr-3 py-1.5 bg-slate-50 border border-slate-200 rounded-xl text-xs text-slate-800"
            />
          </div>

          <div className="space-y-1.5 max-h-[520px] overflow-y-auto custom-scrollbar">
            {filteredAssets.map((ast) => (
              <button
                key={ast.id}
                onClick={() => setSelectedAssetId(ast.id)}
                className={`w-full p-3 rounded-xl border text-left transition-all cursor-pointer ${
                  selectedAssetId === ast.id
                    ? 'bg-teal-50/60 border-teal-500 shadow-xs'
                    : 'bg-white border-slate-150 hover:bg-slate-50'
                }`}
              >
                <div className="flex items-center justify-between">
                  <span className="font-mono text-[11px] font-bold text-teal-700">{ast.assetCode}</span>
                  <span className="text-[10px] bg-slate-100 text-slate-700 px-1.5 py-0.2 rounded font-bold">
                    {formatStatusLabel(ast.status)}
                  </span>
                </div>
                <div className="font-bold text-slate-900 text-xs mt-1 truncate">{ast.assetName}</div>
                <div className="text-[11px] text-slate-500 mt-0.5 truncate">
                  {ast.currentCustodianName ? `Held by: ${ast.currentCustodianName}` : 'In Company Store'}
                </div>
              </button>
            ))}
          </div>
        </div>

        {/* Right Side: Timeline and Historical Records */}
        <div className="lg:col-span-2 bg-white rounded-2xl border border-slate-200 p-6 shadow-xs space-y-6">
          {assetDetail ? (
            <>
              {/* Asset Snapshot Header */}
              <div className="p-4 bg-slate-50 rounded-xl border border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <div className="flex items-center gap-2">
                    <span className="font-mono text-xs font-bold text-teal-700 bg-teal-100/60 px-2 py-0.5 rounded">
                      {assetDetail.assetCode}
                    </span>
                    <span className="text-xs text-slate-500 font-semibold">{assetDetail.categoryName}</span>
                  </div>
                  <h3 className="text-lg font-bold text-slate-900 mt-1">{assetDetail.assetName}</h3>
                  <div className="text-xs text-slate-500">
                    Serial: {assetDetail.serialNumber || 'N/A'} • Manufacturer: {assetDetail.manufacturer || 'N/A'}
                  </div>
                </div>

                <div className="text-right">
                  <div className="text-xs text-slate-400 font-semibold uppercase">Current Custodian</div>
                  <div className="font-bold text-slate-900 text-sm">
                    {assetDetail.currentCustodianName || 'Company Store'}
                  </div>
                  <div className="text-[11px] text-teal-700 font-medium">Status: {formatStatusLabel(assetDetail.status)}</div>
                </div>
              </div>

              {/* Chronological Timeline */}
              <div>
                <h4 className="text-xs font-bold uppercase tracking-wider text-slate-500 mb-4">
                  Chronological Lifecycle History
                </h4>

                <div className="relative border-l-2 border-slate-200 ml-4 space-y-6 pl-6">
                  {/* Purchase Event */}
                  <div className="relative">
                    <div className="absolute -left-[31px] top-0 w-4 h-4 rounded-full bg-teal-600 border-2 border-white" />
                    <div>
                      <span className="text-[10px] font-mono font-bold text-teal-700 bg-teal-50 px-2 py-0.5 rounded">
                        {assetDetail.purchaseDate || 'Initial Purchase'}
                      </span>
                      <h5 className="font-bold text-slate-900 text-xs mt-1">Acquired & Registered in Inventory</h5>
                      <p className="text-[11px] text-slate-500">
                        Purchased from {assetDetail.supplierVendor || 'Authorized Vendor'} for Rs.{' '}
                        {Number(assetDetail.purchaseCost || 0).toLocaleString()}.
                      </p>
                    </div>
                  </div>

                  {/* Assignment Events */}
                  {assetDetail.assignments && assetDetail.assignments.length > 0 ? (
                    assetDetail.assignments.map((asn: any) => (
                      <div key={asn.id} className="relative">
                        <div
                          className={`absolute -left-[31px] top-0 w-4 h-4 rounded-full border-2 border-white ${
                            asn.status === 'ACTIVE' ? 'bg-indigo-600' : 'bg-slate-400'
                          }`}
                        />
                        <div>
                          <span className="text-[10px] font-mono font-bold text-slate-700 bg-slate-100 px-2 py-0.5 rounded">
                            {asn.assignedDate}
                          </span>
                          <h5 className="font-bold text-slate-900 text-xs mt-1">
                            Issued to {asn.employeeName} ({asn.employeeCode})
                          </h5>
                          <p className="text-[11px] text-slate-600">
                            Issued condition: <strong className="text-slate-800">{asn.conditionAtIssue}</strong>. Status:{' '}
                            <strong className="text-indigo-700">{formatStatusLabel(asn.status)}</strong>.
                            {asn.actualReturnDate && ` Returned to company store on ${asn.actualReturnDate}.`}
                          </p>
                        </div>
                      </div>
                    ))
                  ) : null}

                  {/* Repair Events */}
                  {assetDetail.repairs && assetDetail.repairs.length > 0 ? (
                    assetDetail.repairs.map((rep: any) => (
                      <div key={rep.id} className="relative">
                        <div className="absolute -left-[31px] top-0 w-4 h-4 rounded-full bg-amber-500 border-2 border-white" />
                        <div>
                          <span className="text-[10px] font-mono font-bold text-amber-800 bg-amber-50 px-2 py-0.5 rounded">
                            {rep.reportedDate}
                          </span>
                          <h5 className="font-bold text-slate-900 text-xs mt-1">
                            Repair Ticket #{rep.repairNumber} — {formatStatusLabel(rep.status)}
                          </h5>
                          <p className="text-[11px] text-slate-600">
                            {rep.problemDescription} (Cost: Rs. {Number(rep.estimatedCost || 0).toLocaleString()})
                          </p>
                        </div>
                      </div>
                    ))
                  ) : null}
                </div>
              </div>
            </>
          ) : (
            <div className="text-center py-16 text-slate-400 text-xs">
              Select an asset from the list to view its complete historical lifecycle.
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
