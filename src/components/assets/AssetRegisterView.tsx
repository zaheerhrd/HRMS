import React, { useState, useEffect } from 'react';
import {
  Package,
  Plus,
  Search,
  Filter,
  Eye,
  Edit2,
  Trash2,
  CheckCircle2,
  AlertTriangle,
  Wrench,
  Laptop,
  Smartphone,
  Car,
  Fuel,
  Shield,
  HardHat,
  Tag,
  Building2,
  MapPin,
  Calendar,
  X,
  RotateCcw,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext.tsx';
import { useCompany } from '../../context/CompanyContext.tsx';
import { Asset, AssetCategory, AssetStatus, AssetCondition, DeviceType } from '../../types/asset.ts';
import { Modal } from '../common/Modal.tsx';
import { formatStatusLabel } from '../../utils/uiLabels.ts';

export const AssetRegisterView: React.FC = () => {
  const { authFetch } = useAuth();
  const { selectedCompany } = useCompany();

  const [assetsList, setAssetsList] = useState<Asset[]>([]);
  const [categories, setCategories] = useState<AssetCategory[]>([]);
  const [locationsList, setLocationsList] = useState<any[]>([]);
  const [departmentsList, setDepartmentsList] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  // Filters
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedCategory, setSelectedCategory] = useState('');
  const [selectedDeviceType, setSelectedDeviceType] = useState('');
  const [selectedStatus, setSelectedStatus] = useState('');

  // Modals
  const [isNewModalOpen, setIsNewModalOpen] = useState(false);
  const [selectedAsset, setSelectedAsset] = useState<any | null>(null);

  // Form State
  const [formData, setFormData] = useState({
    assetCode: '',
    categoryId: '',
    assetName: '',
    deviceType: 'LAPTOP' as DeviceType,
    manufacturer: '',
    brand: '',
    model: '',
    serialNumber: '',
    identificationNumber: '',
    purchaseDate: new Date().toISOString().split('T')[0],
    purchaseCost: '',
    supplierVendor: '',
    warrantyEnd: '',
    condition: 'NEW' as AssetCondition,
    status: 'AVAILABLE' as AssetStatus,
    isQuantityBased: false,
    totalQuantity: 1,
    remarks: '',
    // Custom specs
    spec1: '', // e.g. Processor or Phone number or Reg number
    spec2: '', // e.g. RAM or SIM or Engine number
    spec3: '', // e.g. Storage or Carrier or Fuel type
  });

  const fetchData = async () => {
    if (!selectedCompany) return;
    try {
      setLoading(true);
      const compParam = `?companyId=${selectedCompany.id}`;
      const [astRes, catRes, locRes, deptRes] = await Promise.all([
        authFetch(`/api/assets${compParam}`),
        authFetch(`/api/assets/categories${compParam}`),
        authFetch(`/api/locations${compParam}`),
        authFetch(`/api/departments${compParam}`),
      ]);

      if (astRes.ok) setAssetsList(await astRes.json());
      if (catRes.ok) setCategories(await catRes.json());
      if (locRes.ok) setLocationsList(await locRes.json());
      if (deptRes.ok) setDepartmentsList(await deptRes.json());
    } catch (err) {
      console.error('Error fetching assets data:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchData();
  }, [selectedCompany]);

  const handleCreateAsset = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedCompany) return alert('Select a company');
    if (!formData.categoryId) return alert('Select an asset category');

    try {
      // Build specs object based on device type
      const specs: Record<string, any> = {};
      if (formData.deviceType === 'LAPTOP' || formData.deviceType === 'DESKTOP') {
        specs.processor = formData.spec1;
        specs.ram = formData.spec2;
        specs.storage = formData.spec3;
      } else if (formData.deviceType === 'MOBILE' || formData.deviceType === 'SIM') {
        specs.msisdn = formData.spec1;
        specs.simNumber = formData.spec2;
        specs.networkCarrier = formData.spec3;
      } else if (formData.deviceType === 'VEHICLE') {
        specs.registrationNumber = formData.spec1;
        specs.engineNumber = formData.spec2;
        specs.fuelType = formData.spec3;
      } else if (formData.deviceType === 'PPE' || formData.deviceType === 'UNIFORM') {
        specs.size = formData.spec1;
        specs.ppeType = formData.spec2;
      }

      const res = await authFetch('/api/assets', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          companyId: selectedCompany.id,
          ...formData,
          purchaseCost: formData.purchaseCost ? String(formData.purchaseCost) : '0.00',
          specifications: specs,
        }),
      });

      if (res.ok) {
        setIsNewModalOpen(false);
        fetchData();
      } else {
        const err = await res.json();
        alert(err.error || 'Failed to create asset');
      }
    } catch (err: any) {
      alert(err.message);
    }
  };

  const handleViewDetail = async (id: string) => {
    try {
      const res = await authFetch(`/api/assets/${id}`);
      if (res.ok) {
        setSelectedAsset(await res.json());
      }
    } catch (err) {
      console.error(err);
    }
  };

  const filteredAssets = assetsList.filter((a) => {
    const matchesSearch =
      searchTerm === '' ||
      a.assetCode.toLowerCase().includes(searchTerm.toLowerCase()) ||
      a.assetName.toLowerCase().includes(searchTerm.toLowerCase()) ||
      (a.serialNumber && a.serialNumber.toLowerCase().includes(searchTerm.toLowerCase())) ||
      (a.currentCustodianName && a.currentCustodianName.toLowerCase().includes(searchTerm.toLowerCase()));

    const matchesCategory = !selectedCategory || a.categoryId === selectedCategory;
    const matchesDevice = !selectedDeviceType || a.deviceType === selectedDeviceType;
    const matchesStatus = !selectedStatus || a.status === selectedStatus;

    return matchesSearch && matchesCategory && matchesDevice && matchesStatus;
  });

  const getDeviceIcon = (type?: string | null) => {
    switch (type) {
      case 'LAPTOP':
      case 'DESKTOP':
        return <Laptop className="w-4 h-4 text-blue-600" />;
      case 'MOBILE':
      case 'SIM':
        return <Smartphone className="w-4 h-4 text-emerald-600" />;
      case 'VEHICLE':
        return <Car className="w-4 h-4 text-purple-600" />;
      case 'FUEL_CARD':
        return <Fuel className="w-4 h-4 text-amber-600" />;
      case 'PPE':
        return <HardHat className="w-4 h-4 text-orange-600" />;
      case 'UNIFORM':
        return <Shield className="w-4 h-4 text-indigo-600" />;
      default:
        return <Package className="w-4 h-4 text-slate-500" />;
    }
  };

  const getStatusBadge = (status: AssetStatus) => {
    switch (status) {
      case 'AVAILABLE':
        return <span className="bg-emerald-100 text-emerald-800 px-2 py-0.5 rounded-full text-[10px] font-bold border border-emerald-200">AVAILABLE</span>;
      case 'ASSIGNED':
        return <span className="bg-indigo-100 text-indigo-800 px-2 py-0.5 rounded-full text-[10px] font-bold border border-indigo-200">ASSIGNED</span>;
      case 'IN_REPAIR':
        return <span className="bg-amber-100 text-amber-800 px-2 py-0.5 rounded-full text-[10px] font-bold border border-amber-200">IN REPAIR</span>;
      case 'DAMAGED':
        return <span className="bg-rose-100 text-rose-800 px-2 py-0.5 rounded-full text-[10px] font-bold border border-rose-200">DAMAGED</span>;
      case 'LOST':
        return <span className="bg-red-100 text-red-800 px-2 py-0.5 rounded-full text-[10px] font-bold border border-red-200">LOST</span>;
      default:
        return <span className="bg-slate-100 text-slate-700 px-2 py-0.5 rounded-full text-[10px] font-bold">{status}</span>;
    }
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-bold tracking-tight text-slate-900 flex items-center gap-2">
            <Package className="w-5 h-5 text-teal-600" />
            <span>Asset Master Register</span>
          </h2>
          <p className="text-xs text-slate-500 mt-1">
            Complete centralized inventory of hardware, communication, fleet, PPE, and technical equipment with strict tracking.
          </p>
        </div>

        <button
          onClick={() => {
            setFormData({
              assetCode: '',
              categoryId: categories[0]?.id || '',
              assetName: '',
              deviceType: 'LAPTOP',
              manufacturer: '',
              brand: '',
              model: '',
              serialNumber: '',
              identificationNumber: '',
              purchaseDate: new Date().toISOString().split('T')[0],
              purchaseCost: '',
              supplierVendor: '',
              warrantyEnd: '',
              condition: 'NEW',
              status: 'AVAILABLE',
              isQuantityBased: false,
              totalQuantity: 1,
              remarks: '',
              spec1: '',
              spec2: '',
              spec3: '',
            });
            setIsNewModalOpen(true);
          }}
          className="px-4 py-2 bg-teal-600 hover:bg-teal-500 text-white rounded-xl text-xs font-semibold shadow-xs flex items-center gap-1.5 transition-colors cursor-pointer"
        >
          <Plus className="w-4 h-4" />
          <span>Register New Asset</span>
        </button>
      </div>

      {/* Filter and Search Bar */}
      <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-2xs space-y-3">
        <div className="flex flex-col sm:flex-row items-center gap-3">
          <div className="relative flex-1 w-full">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
            <input
              type="text"
              placeholder="Search by asset code, name, serial number, or employee custodian..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="w-full pl-9 pr-3 py-1.5 bg-slate-50 border border-slate-200 rounded-xl text-xs text-slate-800 focus:outline-none focus:ring-2 focus:ring-teal-500/20"
            />
          </div>

          <select
            value={selectedCategory}
            onChange={(e) => setSelectedCategory(e.target.value)}
            className="w-full sm:w-48 px-3 py-1.5 bg-slate-50 border border-slate-200 rounded-xl text-xs text-slate-700"
          >
            <option value="">All Categories</option>
            {categories.map((c) => (
              <option key={c.id} value={c.id}>
                {c.categoryName}
              </option>
            ))}
          </select>

          <select
            value={selectedDeviceType}
            onChange={(e) => setSelectedDeviceType(e.target.value)}
            className="w-full sm:w-44 px-3 py-1.5 bg-slate-50 border border-slate-200 rounded-xl text-xs text-slate-700"
          >
            <option value="">All Types</option>
            <option value="LAPTOP">Laptop / PC</option>
            <option value="MOBILE">Mobile Phone</option>
            <option value="SIM">SIM Card</option>
            <option value="VEHICLE">Vehicle</option>
            <option value="FUEL_CARD">Fuel Card</option>
            <option value="PPE">PPE Equipment</option>
            <option value="UNIFORM">Uniform</option>
            <option value="TOOL">Tool / Machine</option>
          </select>

          <select
            value={selectedStatus}
            onChange={(e) => setSelectedStatus(e.target.value)}
            className="w-full sm:w-36 px-3 py-1.5 bg-slate-50 border border-slate-200 rounded-xl text-xs text-slate-700"
          >
            <option value="">All Statuses</option>
            <option value="AVAILABLE">AVAILABLE</option>
            <option value="ASSIGNED">ASSIGNED</option>
            <option value="IN_REPAIR">IN REPAIR</option>
            <option value="DAMAGED">DAMAGED</option>
            <option value="LOST">LOST</option>
          </select>
        </div>

        <div className="flex items-center justify-between text-xs text-slate-500 pt-1">
          <span>
            Showing <strong className="text-slate-900">{filteredAssets.length}</strong> of{' '}
            <strong className="text-slate-900">{assetsList.length}</strong> assets
          </span>
          {(searchTerm || selectedCategory || selectedDeviceType || selectedStatus) && (
            <button
              onClick={() => {
                setSearchTerm('');
                setSelectedCategory('');
                setSelectedDeviceType('');
                setSelectedStatus('');
              }}
              className="text-teal-600 hover:underline flex items-center gap-1 cursor-pointer font-medium"
            >
              <RotateCcw className="w-3 h-3" />
              <span>Clear filters</span>
            </button>
          )}
        </div>
      </div>

      {/* Asset Table */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-2xs overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs text-slate-600">
            <thead className="bg-slate-50 text-slate-700 uppercase tracking-wider font-semibold border-b border-slate-200 text-[11px]">
              <tr>
                <th className="px-4 py-3">Asset Code</th>
                <th className="px-4 py-3">Item Name & Brand</th>
                <th className="px-4 py-3">Category / Type</th>
                <th className="px-4 py-3">Serial / ID Number</th>
                <th className="px-4 py-3">Current Custodian</th>
                <th className="px-4 py-3">Condition</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 font-medium">
              {loading ? (
                <tr>
                  <td colSpan={8} className="text-center py-8 text-slate-400">
                    Loading asset inventory...
                  </td>
                </tr>
              ) : filteredAssets.length === 0 ? (
                <tr>
                  <td colSpan={8} className="text-center py-8 text-slate-400">
                    No assets found matching the criteria.
                  </td>
                </tr>
              ) : (
                filteredAssets.map((asset) => (
                  <tr key={asset.id} className="hover:bg-slate-50/80 transition-colors">
                    <td className="px-4 py-3 font-mono font-bold text-teal-700">{asset.assetCode}</td>
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-2">
                        {getDeviceIcon(asset.deviceType)}
                        <div>
                          <div className="font-bold text-slate-900">{asset.assetName}</div>
                          <div className="text-[10px] text-slate-400">
                            {asset.brand} {asset.model}
                          </div>
                        </div>
                      </div>
                    </td>
                    <td className="px-4 py-3">
                      <span className="bg-slate-100 text-slate-700 px-2 py-0.5 rounded text-[11px]">
                        {asset.categoryName}
                      </span>
                    </td>
                    <td className="px-4 py-3 font-mono text-[11px] text-slate-600">
                      {asset.serialNumber || asset.identificationNumber || '—'}
                    </td>
                    <td className="px-4 py-3">
                      {asset.currentCustodianName ? (
                        <div>
                          <div className="font-semibold text-slate-900">{asset.currentCustodianName}</div>
                          <div className="font-mono text-[10px] text-slate-400">
                            {asset.currentCustodianCode} • {asset.currentDepartmentName}
                          </div>
                        </div>
                      ) : (
                        <span className="text-slate-400 italic">In Company Store</span>
                      )}
                    </td>
                    <td className="px-4 py-3">
                      <span className="bg-slate-100 text-slate-700 px-2 py-0.5 rounded text-[10px] font-bold">
                        {asset.condition}
                      </span>
                    </td>
                    <td className="px-4 py-3">{getStatusBadge(asset.status)}</td>
                    <td className="px-4 py-3 text-right">
                      <button
                        onClick={() => handleViewDetail(asset.id)}
                        className="p-1.5 hover:bg-slate-100 text-slate-600 hover:text-teal-700 rounded-lg transition-colors cursor-pointer"
                        title="View Asset Details & History"
                      >
                        <Eye className="w-4 h-4" />
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* New Asset Modal */}
      <Modal
        isOpen={isNewModalOpen}
        onClose={() => setIsNewModalOpen(false)}
        title="Register New Company Asset"
        maxWidth="2xl"
      >
        <form onSubmit={handleCreateAsset} className="space-y-4 text-xs">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block font-semibold text-slate-700 mb-1">Asset Category *</label>
              <select
                value={formData.categoryId}
                onChange={(e) => {
                  const cat = categories.find((c) => c.id === e.target.value);
                  setFormData((prev) => ({
                    ...prev,
                    categoryId: e.target.value,
                    deviceType: (cat?.categoryCode.includes('LAP') ? 'LAPTOP' : cat?.categoryCode.includes('MOB') ? 'MOBILE' : cat?.categoryCode.includes('VEH') ? 'VEHICLE' : cat?.categoryCode.includes('PPE') ? 'PPE' : 'OTHER') as any,
                  }));
                }}
                required
                className="w-full px-3 py-1.5 bg-slate-50 border border-slate-200 rounded-lg text-slate-800"
              >
                <option value="">Select Category</option>
                {categories.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.categoryName} ({c.categoryCode})
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block font-semibold text-slate-700 mb-1">Device / Asset Type *</label>
              <select
                value={formData.deviceType}
                onChange={(e) => setFormData({ ...formData, deviceType: e.target.value as DeviceType })}
                className="w-full px-3 py-1.5 bg-slate-50 border border-slate-200 rounded-lg text-slate-800"
              >
                <option value="LAPTOP">Laptop / Computer</option>
                <option value="MOBILE">Mobile Phone</option>
                <option value="SIM">SIM Card</option>
                <option value="VEHICLE">Vehicle</option>
                <option value="FUEL_CARD">Fuel Card</option>
                <option value="PPE">Safety PPE</option>
                <option value="UNIFORM">Uniform</option>
                <option value="TOOL">Tools / Equipment</option>
                <option value="FURNITURE">Furniture</option>
                <option value="OTHER">Other Company Property</option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block font-semibold text-slate-700 mb-1">Asset Name / Title *</label>
              <input
                type="text"
                placeholder="e.g. Dell Latitude 5440 or Toyota Grande"
                value={formData.assetName}
                onChange={(e) => setFormData({ ...formData, assetName: e.target.value })}
                required
                className="w-full px-3 py-1.5 bg-slate-50 border border-slate-200 rounded-lg text-slate-800"
              />
            </div>

            <div>
              <label className="block font-semibold text-slate-700 mb-1">Asset Tag / Code (Optional)</label>
              <input
                type="text"
                placeholder="Leave blank for auto-generated AST-XXXX"
                value={formData.assetCode}
                onChange={(e) => setFormData({ ...formData, assetCode: e.target.value })}
                className="w-full px-3 py-1.5 bg-slate-50 border border-slate-200 rounded-lg text-slate-800"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block font-semibold text-slate-700 mb-1">Manufacturer</label>
              <input
                type="text"
                placeholder="e.g. Dell, Samsung, Toyota"
                value={formData.manufacturer}
                onChange={(e) => setFormData({ ...formData, manufacturer: e.target.value })}
                className="w-full px-3 py-1.5 bg-slate-50 border border-slate-200 rounded-lg text-slate-800"
              />
            </div>
            <div>
              <label className="block font-semibold text-slate-700 mb-1">Model</label>
              <input
                type="text"
                placeholder="e.g. 5440, Altis Grande, A54"
                value={formData.model}
                onChange={(e) => setFormData({ ...formData, model: e.target.value })}
                className="w-full px-3 py-1.5 bg-slate-50 border border-slate-200 rounded-lg text-slate-800"
              />
            </div>
            <div>
              <label className="block font-semibold text-slate-700 mb-1">Serial Number</label>
              <input
                type="text"
                placeholder="e.g. SN-892110 / IMEI / Reg #"
                value={formData.serialNumber}
                onChange={(e) => setFormData({ ...formData, serialNumber: e.target.value })}
                className="w-full px-3 py-1.5 bg-slate-50 border border-slate-200 rounded-lg text-slate-800"
              />
            </div>
          </div>

          {/* Conditional Specs Inputs */}
          <div className="p-3 bg-slate-50 rounded-xl border border-slate-200 space-y-2">
            <span className="text-[10px] font-bold text-slate-500 uppercase tracking-wider">
              {formatStatusLabel(formData.deviceType)} Specific Details
            </span>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="block text-[11px] text-slate-600 mb-1">
                  {formData.deviceType === 'LAPTOP' || formData.deviceType === 'DESKTOP'
                    ? 'Processor (CPU)'
                    : formData.deviceType === 'MOBILE' || formData.deviceType === 'SIM'
                    ? 'Phone Number (MSISDN)'
                    : formData.deviceType === 'VEHICLE'
                    ? 'Registration Number'
                    : 'Size / Spec 1'}
                </label>
                <input
                  type="text"
                  placeholder="e.g. Core i7 / 0300-1234567 / BCX-892"
                  value={formData.spec1}
                  onChange={(e) => setFormData({ ...formData, spec1: e.target.value })}
                  className="w-full px-2.5 py-1 bg-white border border-slate-200 rounded-lg text-xs"
                />
              </div>

              <div>
                <label className="block text-[11px] text-slate-600 mb-1">
                  {formData.deviceType === 'LAPTOP' || formData.deviceType === 'DESKTOP'
                    ? 'Installed RAM'
                    : formData.deviceType === 'MOBILE' || formData.deviceType === 'SIM'
                    ? 'SIM Card Number (ICCID)'
                    : formData.deviceType === 'VEHICLE'
                    ? 'Engine Number'
                    : 'Type / Spec 2'}
                </label>
                <input
                  type="text"
                  placeholder="e.g. 16GB / SIM-9821 / 2ZR-FE"
                  value={formData.spec2}
                  onChange={(e) => setFormData({ ...formData, spec2: e.target.value })}
                  className="w-full px-2.5 py-1 bg-white border border-slate-200 rounded-lg text-xs"
                />
              </div>

              <div>
                <label className="block text-[11px] text-slate-600 mb-1">
                  {formData.deviceType === 'LAPTOP' || formData.deviceType === 'DESKTOP'
                    ? 'Storage Drive'
                    : formData.deviceType === 'MOBILE' || formData.deviceType === 'SIM'
                    ? 'Carrier Network'
                    : formData.deviceType === 'VEHICLE'
                    ? 'Fuel Type (Petrol/Diesel)'
                    : 'Rating / Spec 3'}
                </label>
                <input
                  type="text"
                  placeholder="e.g. 512GB SSD / Jazz / Petrol"
                  value={formData.spec3}
                  onChange={(e) => setFormData({ ...formData, spec3: e.target.value })}
                  className="w-full px-2.5 py-1 bg-white border border-slate-200 rounded-lg text-xs"
                />
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block font-semibold text-slate-700 mb-1">Purchase Date</label>
              <input
                type="date"
                value={formData.purchaseDate}
                onChange={(e) => setFormData({ ...formData, purchaseDate: e.target.value })}
                className="w-full px-3 py-1.5 bg-slate-50 border border-slate-200 rounded-lg text-slate-800"
              />
            </div>
            <div>
              <label className="block font-semibold text-slate-700 mb-1">Purchase Cost (PKR)</label>
              <input
                type="number"
                placeholder="0.00"
                value={formData.purchaseCost}
                onChange={(e) => setFormData({ ...formData, purchaseCost: e.target.value })}
                className="w-full px-3 py-1.5 bg-slate-50 border border-slate-200 rounded-lg text-slate-800"
              />
            </div>
            <div>
              <label className="block font-semibold text-slate-700 mb-1">Warranty End Date</label>
              <input
                type="date"
                value={formData.warrantyEnd}
                onChange={(e) => setFormData({ ...formData, warrantyEnd: e.target.value })}
                className="w-full px-3 py-1.5 bg-slate-50 border border-slate-200 rounded-lg text-slate-800"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block font-semibold text-slate-700 mb-1">Initial Condition</label>
              <select
                value={formData.condition}
                onChange={(e) => setFormData({ ...formData, condition: e.target.value as AssetCondition })}
                className="w-full px-3 py-1.5 bg-slate-50 border border-slate-200 rounded-lg text-slate-800"
              >
                <option value="NEW">NEW</option>
                <option value="EXCELLENT">EXCELLENT</option>
                <option value="GOOD">GOOD</option>
                <option value="FAIR">FAIR</option>
              </select>
            </div>
            <div>
              <label className="block font-semibold text-slate-700 mb-1">Supplier / Vendor</label>
              <input
                type="text"
                placeholder="Vendor Name"
                value={formData.supplierVendor}
                onChange={(e) => setFormData({ ...formData, supplierVendor: e.target.value })}
                className="w-full px-3 py-1.5 bg-slate-50 border border-slate-200 rounded-lg text-slate-800"
              />
            </div>
          </div>

          <div className="flex justify-end gap-2 pt-3 border-t border-slate-200">
            <button
              type="button"
              onClick={() => setIsNewModalOpen(false)}
              className="px-4 py-2 border border-slate-200 text-slate-600 rounded-xl hover:bg-slate-50 cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-4 py-2 bg-teal-600 hover:bg-teal-500 text-white font-semibold rounded-xl cursor-pointer"
            >
              Save to Register
            </button>
          </div>
        </form>
      </Modal>

      {/* Asset Detail & Lifecycle Drawer/Modal */}
      {selectedAsset && (
        <Modal
          isOpen={Boolean(selectedAsset)}
          onClose={() => setSelectedAsset(null)}
          title={`Asset Profile: ${selectedAsset.assetName} (${selectedAsset.assetCode})`}
          maxWidth="3xl"
        >
          <div className="space-y-4 text-xs">
            {/* Quick Header */}
            <div className="p-4 bg-slate-50 rounded-xl border border-slate-200 grid grid-cols-2 sm:grid-cols-4 gap-3">
              <div>
                <span className="text-[10px] text-slate-400 font-bold uppercase">Asset Tag</span>
                <p className="font-mono font-bold text-teal-700 text-sm">{selectedAsset.assetCode}</p>
              </div>
              <div>
                <span className="text-[10px] text-slate-400 font-bold uppercase">Current Status</span>
                <div>{getStatusBadge(selectedAsset.status)}</div>
              </div>
              <div>
                <span className="text-[10px] text-slate-400 font-bold uppercase">Condition</span>
                <p className="font-bold text-slate-800">{selectedAsset.condition}</p>
              </div>
              <div>
                <span className="text-[10px] text-slate-400 font-bold uppercase">Purchase Cost</span>
                <p className="font-mono font-bold text-slate-900">
                  Rs. {Number(selectedAsset.purchaseCost || 0).toLocaleString()}
                </p>
              </div>
            </div>

            {/* Specifications Card */}
            {selectedAsset.specifications && Object.keys(selectedAsset.specifications).length > 0 && (
              <div className="p-3 bg-white rounded-xl border border-slate-200">
                <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block mb-2">
                  Technical Specifications & Attributes
                </span>
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                  {Object.entries(selectedAsset.specifications).map(([k, v]) => (
                    <div key={k} className="p-2 bg-slate-50 rounded-lg">
                      <span className="text-[10px] text-slate-400 uppercase font-semibold block">{k}</span>
                      <span className="font-mono font-medium text-slate-800 text-[11px]">{String(v)}</span>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Historical Assignments Timeline */}
            <div>
              <span className="text-[11px] font-bold text-slate-700 uppercase tracking-wider block mb-2">
                Custodian & Assignment History
              </span>
              <div className="border border-slate-200 rounded-xl overflow-hidden">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-50 text-slate-600 uppercase text-[10px] border-b border-slate-200">
                    <tr>
                      <th className="px-3 py-2">Assignment #</th>
                      <th className="px-3 py-2">Custodian</th>
                      <th className="px-3 py-2">Department</th>
                      <th className="px-3 py-2">Issued On</th>
                      <th className="px-3 py-2">Returned On</th>
                      <th className="px-3 py-2">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {selectedAsset.assignments && selectedAsset.assignments.length > 0 ? (
                      selectedAsset.assignments.map((asn: any) => (
                        <tr key={asn.id}>
                          <td className="px-3 py-2 font-mono font-semibold text-slate-800">{asn.assignmentNumber}</td>
                          <td className="px-3 py-2 font-semibold text-slate-900">{asn.employeeName}</td>
                          <td className="px-3 py-2 text-slate-600">{asn.departmentName || '—'}</td>
                          <td className="px-3 py-2 font-mono text-slate-600">{asn.assignedDate}</td>
                          <td className="px-3 py-2 font-mono text-slate-600">{asn.actualReturnDate || 'Active Custody'}</td>
                          <td className="px-3 py-2">
                            <span
                              className={`px-1.5 py-0.5 rounded text-[10px] font-bold ${
                                asn.status === 'ACTIVE'
                                  ? 'bg-emerald-100 text-emerald-800'
                                  : 'bg-slate-100 text-slate-600'
                              }`}
                            >
                              {formatStatusLabel(asn.status)}
                            </span>
                          </td>
                        </tr>
                      ))
                    ) : (
                      <tr>
                        <td colSpan={6} className="text-center py-4 text-slate-400">
                          No assignment records on file.
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        </Modal>
      )}
    </div>
  );
};
