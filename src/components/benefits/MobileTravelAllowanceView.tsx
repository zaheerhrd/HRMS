import React, { useState } from 'react';
import {
  Smartphone,
  Navigation,
  Plus,
  Search,
  Filter,
  DollarSign,
  MapPin,
  Car,
  Calendar,
  CheckCircle2,
  Clock,
  Layers,
  FileText,
  AlertCircle,
} from 'lucide-react';
import { TravelClaim } from '../../types/benefit';
import { formatStatusLabel } from '../../utils/uiLabels.ts';

interface MobilePolicyGrade {
  grade: string;
  designationLevel: string;
  monthlyCeiling: number;
  dataLimitGb: string;
  roamingAllowed: boolean;
}

const MOBILE_GRADE_POLICY: MobilePolicyGrade[] = [
  { grade: 'Grade 17-18', designationLevel: 'C-Suite & General Managers', monthlyCeiling: 8000, dataLimitGb: 'Unlimited 5G', roamingAllowed: true },
  { grade: 'Grade 15-16', designationLevel: 'Department Heads & Sr Managers', monthlyCeiling: 5000, dataLimitGb: '50 GB Corporate', roamingAllowed: true },
  { grade: 'Grade 13-14', designationLevel: 'Assistant Managers & Sales Execs', monthlyCeiling: 3500, dataLimitGb: '30 GB Corporate', roamingAllowed: false },
  { grade: 'Grade 10-12', designationLevel: 'Plant Supervisors & Field Techs', monthlyCeiling: 2000, dataLimitGb: '15 GB Voice/Data', roamingAllowed: false },
];

const PER_DIEM_RATES = [
  { cityTier: 'Tier 1 (Karachi & Islamabad)', perDiemFood: 2500, maxHotelPerNight: 12000, localConveyanceDaily: 1500 },
  { cityTier: 'Tier 2 (Faisalabad, Multan, Peshawar)', perDiemFood: 1800, maxHotelPerNight: 8000, localConveyanceDaily: 1000 },
  { cityTier: 'Tier 3 (Other Cities & Industrial Estates)', perDiemFood: 1400, maxHotelPerNight: 5000, localConveyanceDaily: 800 },
];

interface MobileTravelAllowanceViewProps {
  travelClaims: TravelClaim[];
  loading: boolean;
  onOpenNewTravelClaim: () => void;
  onRefresh: () => void;
}

export const MobileTravelAllowanceView: React.FC<MobileTravelAllowanceViewProps> = ({
  travelClaims,
  loading,
  onOpenNewTravelClaim,
  onRefresh,
}) => {
  const [activeTab, setActiveTab] = useState<'mobile' | 'travel-claims' | 'per-diem'>('travel-claims');
  const [searchTerm, setSearchTerm] = useState('');

  const filteredClaims = travelClaims.filter((c) => {
    return (
      c.claimReference?.toLowerCase().includes(searchTerm.toLowerCase()) ||
      c.employeeName?.toLowerCase().includes(searchTerm.toLowerCase()) ||
      c.destinationCity?.toLowerCase().includes(searchTerm.toLowerCase()) ||
      c.travelPurpose?.toLowerCase().includes(searchTerm.toLowerCase())
    );
  });

  const totalTravelClaimed = travelClaims.reduce((acc, c) => acc + (c.totalClaimAmount || 0), 0);
  const totalTravelApproved = travelClaims.reduce((acc, c) => acc + (c.approvedAmount || 0), 0);

  return (
    <div className="space-y-6">
      {/* Top Banner */}
      <div className="bg-gradient-to-r from-teal-800 via-cyan-900 to-slate-900 text-white p-6 rounded-2xl shadow-md flex flex-col md:flex-row items-start md:items-center justify-between gap-6">
        <div className="space-y-2 max-w-2xl">
          <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-2xs font-semibold bg-teal-500/30 text-teal-200 border border-teal-400/30">
            <Navigation className="w-3.5 h-3.5 text-teal-300" />
            <span>CPI Mobility & Domestic Travel Entitlements</span>
          </div>
          <h2 className="text-xl font-bold tracking-tight">
            Mobile Allowance, Per Diem & Outstation Conveyance
          </h2>
          <p className="text-xs text-teal-100 leading-relaxed">
            Grade-based telecommunication packages and business travel allowances. Local conveyance is reimbursed per kilometer (Car: Rs. 18/km, Motorbike: Rs. 8/km). Outstation claims require travel authorization and receipt verification.
          </p>
        </div>

        <button
          onClick={onOpenNewTravelClaim}
          className="px-4 py-2.5 bg-teal-500 hover:bg-teal-600 text-white text-xs font-semibold rounded-xl shadow-sm transition-all flex items-center gap-2 whitespace-nowrap"
        >
          <Plus className="w-4 h-4" />
          <span>Submit Travel Claim</span>
        </button>
      </div>

      {/* Tabs */}
      <div className="flex border-b border-slate-200 bg-white px-4 pt-2 rounded-t-xl">
        <button
          onClick={() => setActiveTab('travel-claims')}
          className={`px-4 py-2.5 text-xs font-semibold border-b-2 -mb-px transition-colors flex items-center gap-2 ${
            activeTab === 'travel-claims'
              ? 'border-teal-600 text-teal-600'
              : 'border-transparent text-slate-500 hover:text-slate-700'
          }`}
        >
          <Navigation className="w-3.5 h-3.5" />
          <span>Travel & Conveyance Claims</span>
          <span className="ml-1 px-1.5 py-0.2 rounded-full text-2xs bg-teal-50 text-teal-700 font-bold">
            {travelClaims.length}
          </span>
        </button>

        <button
          onClick={() => setActiveTab('mobile')}
          className={`px-4 py-2.5 text-xs font-semibold border-b-2 -mb-px transition-colors flex items-center gap-2 ${
            activeTab === 'mobile'
              ? 'border-teal-600 text-teal-600'
              : 'border-transparent text-slate-500 hover:text-slate-700'
          }`}
        >
          <Smartphone className="w-3.5 h-3.5" />
          <span>Mobile Allowance Grade Matrix</span>
          <span className="ml-1 px-1.5 py-0.2 rounded-full text-2xs bg-slate-100 text-slate-600 font-bold">
            {MOBILE_GRADE_POLICY.length}
          </span>
        </button>

        <button
          onClick={() => setActiveTab('per-diem')}
          className={`px-4 py-2.5 text-xs font-semibold border-b-2 -mb-px transition-colors flex items-center gap-2 ${
            activeTab === 'per-diem'
              ? 'border-teal-600 text-teal-600'
              : 'border-transparent text-slate-500 hover:text-slate-700'
          }`}
        >
          <MapPin className="w-3.5 h-3.5" />
          <span>Official Per Diem & Hotel Tariffs</span>
        </button>
      </div>

      {/* Tab 1: Travel Claims */}
      {activeTab === 'travel-claims' && (
        <div className="space-y-4">
          <div className="flex flex-col sm:flex-row items-center justify-between gap-4 bg-white p-4 rounded-xl border border-slate-200 shadow-xs">
            <div className="relative flex-1 w-full max-w-md">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
              <input
                type="text"
                placeholder="Search by claim #, employee, destination, purpose..."
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                className="w-full pl-9 pr-4 py-2 border border-slate-200 rounded-lg text-xs focus:outline-hidden focus:ring-2 focus:ring-teal-500"
              />
            </div>
            <div className="text-xs text-slate-500 font-medium">
              Approved conveyance claims are posted to the next monthly payroll run
            </div>
          </div>

          <div className="bg-white rounded-xl border border-slate-200 shadow-xs overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-200 text-slate-600 text-2xs uppercase tracking-wider font-semibold">
                    <th className="py-3 px-4">Claim #</th>
                    <th className="py-3 px-4">Employee</th>
                    <th className="py-3 px-4">Destination & Mode</th>
                    <th className="py-3 px-4">Dates / Duration</th>
                    <th className="py-3 px-4 text-right">Distance (KM)</th>
                    <th className="py-3 px-4 text-right">Total Claim</th>
                    <th className="py-3 px-4 text-right">Approved Amount</th>
                    <th className="py-3 px-4">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-xs">
                  {filteredClaims.length === 0 ? (
                    <tr>
                      <td colSpan={8} className="py-8 text-center text-slate-400">
                        No travel or conveyance claims submitted.
                      </td>
                    </tr>
                  ) : (
                    filteredClaims.map((claim) => (
                      <tr key={claim.id} className="hover:bg-slate-50/80 transition-colors">
                        <td className="py-3 px-4 font-mono font-semibold text-slate-800">
                          {claim.claimReference}
                        </td>
                        <td className="py-3 px-4">
                          <div className="font-semibold text-slate-800">{claim.employeeName}</div>
                          <div className="text-2xs text-slate-500">{claim.employeeCode}</div>
                        </td>
                        <td className="py-3 px-4">
                          <div className="font-medium text-slate-800">
                            {claim.originCity || 'Lahore'} → {claim.destinationCity}
                          </div>
                          <div className="text-2xs text-slate-500">
                            Mode: {claim.travelMode || 'Car (Personal)'}
                          </div>
                        </td>
                        <td className="py-3 px-4">
                          <div className="text-slate-700">{claim.departureDate}</div>
                          <div className="text-2xs text-slate-400">to {claim.returnDate}</div>
                        </td>
                        <td className="py-3 px-4 text-right font-medium text-slate-700">
                          {claim.distanceKm ? `${claim.distanceKm} km` : '—'}
                        </td>
                        <td className="py-3 px-4 text-right font-bold text-slate-800">
                          Rs. {(claim.totalClaimAmount || 0).toLocaleString()}
                        </td>
                        <td className="py-3 px-4 text-right font-bold text-teal-600">
                          {claim.approvedAmount ? `Rs. ${claim.approvedAmount.toLocaleString()}` : '—'}
                        </td>
                        <td className="py-3 px-4">
                          <span
                            className={`inline-flex items-center px-2 py-0.5 rounded-full text-2xs font-semibold border ${
                              claim.status === 'APPROVED' || claim.status === 'PAID'
                                ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                                : claim.status === 'SUBMITTED'
                                ? 'bg-amber-50 text-amber-700 border-amber-200'
                                : 'bg-slate-50 text-slate-700 border-slate-200'
                            }`}
                          >
                            {formatStatusLabel(claim.status)}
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

      {/* Tab 2: Mobile Allowance Matrix */}
      {activeTab === 'mobile' && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {MOBILE_GRADE_POLICY.map((item, idx) => (
            <div
              key={idx}
              className="bg-white p-5 rounded-xl border border-slate-200 shadow-xs space-y-4"
            >
              <div className="flex items-start justify-between">
                <div>
                  <span className="px-2 py-0.5 rounded text-2xs font-bold bg-teal-50 text-teal-800 border border-teal-200">
                    {item.grade}
                  </span>
                  <h4 className="font-bold text-sm text-slate-800 mt-1">{item.designationLevel}</h4>
                </div>
                <div className="text-right">
                  <span className="text-xs text-slate-400">Monthly Allowance</span>
                  <p className="text-xl font-bold text-teal-600">Rs. {item.monthlyCeiling.toLocaleString()}</p>
                </div>
              </div>

              <div className="bg-slate-50 p-3 rounded-lg border border-slate-100 text-xs space-y-1.5">
                <div className="flex justify-between text-slate-600">
                  <span>Data Package:</span>
                  <span className="font-semibold text-slate-800">{item.dataLimitGb}</span>
                </div>
                <div className="flex justify-between text-slate-600">
                  <span>National Roaming:</span>
                  <span className="font-semibold text-emerald-600">
                    {item.roamingAllowed ? 'Authorized' : 'Domestic Only'}
                  </span>
                </div>
                <div className="flex justify-between text-slate-600">
                  <span>Tax Treatment:</span>
                  <span className="font-medium text-slate-600">Disbursed with Salary Component (Exempt up to Official Usage)</span>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Tab 3: Per Diem Rates */}
      {activeTab === 'per-diem' && (
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {PER_DIEM_RATES.map((tier, idx) => (
            <div
              key={idx}
              className="bg-white p-5 rounded-xl border border-slate-200 shadow-xs space-y-4"
            >
              <h4 className="font-bold text-sm text-slate-800 border-b border-slate-100 pb-2">
                {tier.cityTier}
              </h4>
              <div className="space-y-2 text-xs">
                <div className="flex justify-between text-slate-600">
                  <span>Daily Meal Allowance:</span>
                  <span className="font-bold text-slate-800">Rs. {tier.perDiemFood}/day</span>
                </div>
                <div className="flex justify-between text-slate-600">
                  <span>Hotel Stay Ceiling:</span>
                  <span className="font-bold text-teal-600">Rs. {tier.maxHotelPerNight}/night</span>
                </div>
                <div className="flex justify-between text-slate-600">
                  <span>Daily Local Conveyance:</span>
                  <span className="font-bold text-slate-800">Rs. {tier.localConveyanceDaily}/day</span>
                </div>
              </div>
              <p className="text-2xs text-slate-400 pt-2 border-t border-slate-100">
                Receipts required for hotel lodging. Food per diem is fixed per day.
              </p>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
