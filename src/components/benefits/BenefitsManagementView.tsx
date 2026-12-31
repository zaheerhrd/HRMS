import React, { useState, useEffect, useMemo } from 'react';
import { useAuth } from '../../context/AuthContext';
import { useCompany } from '../../context/CompanyContext';
import { formatDate } from '../../utils/dateUtils';
import { filterAccessibleTabs } from '../../utils/rbacRules';
import {
  Wallet,
  ShieldCheck,
  HeartPulse,
  PiggyBank,
  Award,
  AlertCircle,
  FileText,
  DollarSign,
  TrendingUp,
  Fuel,
  Smartphone,
  Navigation,
  HeartHandshake,
  CheckCircle2,
  Settings,
  Users,
  Layers,
  History,
  BarChart3,
  CreditCard,
  Gift,
  RefreshCw,
  Plus,
} from 'lucide-react';
import {
  BenefitsDashboardStats,
  BenefitSubView,
  BenefitCategory,
  BenefitPolicy,
  EmployeeBenefitEligibility,
  EmployeeBenefitEnrolment,
  InsurancePolicy,
  EmployeeInsuranceEnrolment,
  InsuranceNominee,
  ProvidentFundPolicy,
  ProvidentFundEnrolment,
  ProvidentFundLedger,
  ProvidentFundWithdrawalRequest,
  GratuityPolicy,
  GratuityCalculation,
  IncentiveScheme,
  EmployeeIncentiveResult,
  BenefitClaim,
  TravelClaim,
  EmployeeBenefitHistoryItem,
} from '../../types/benefit';

// Subviews
import { BenefitsDashboardView } from './BenefitsDashboardView';
import { BenefitPoliciesView } from './BenefitPoliciesView';
import { BenefitEligibilityView } from './BenefitEligibilityView';
import { BenefitEnrolmentsView } from './BenefitEnrolmentsView';
import { MedicalBenefitsView } from './MedicalBenefitsView';
import { InsuranceManagementView } from './InsuranceManagementView';
import { LifeInsuranceView } from './LifeInsuranceView';
import { ProvidentFundView } from './ProvidentFundView';
import { GratuityManagementView } from './GratuityManagementView';
import { BonusManagementView } from './BonusManagementView';
import { IncentiveSchemesView } from './IncentiveSchemesView';
import { FuelAllowanceManagementView } from './FuelAllowanceManagementView.tsx';
import { MobileTravelAllowanceView } from './MobileTravelAllowanceView';
import { OtherBenefitsView } from './OtherBenefitsView';
import { BenefitClaimsView } from './BenefitClaimsView';
import { BenefitApprovalsView } from './BenefitApprovalsView';
import { BenefitPaymentsView } from './BenefitPaymentsView';
import { BenefitHistoryView } from './BenefitHistoryView';
import { BenefitReportsView } from './BenefitReportsView';
import { BenefitSettingsView } from './BenefitSettingsView';

// Modals
import { NewPolicyModal } from './NewPolicyModal';
import { NewClaimModal } from './NewClaimModal';
import { GratuityCalculatorModal } from './GratuityCalculatorModal';
import { ClaimDetailsModal } from './ClaimDetailsModal';
import { EnrolEmployeeModal } from './EnrolEmployeeModal';
import { NomineeModal } from './NomineeModal';

interface BenefitsManagementViewProps {
  initialSubView?: BenefitSubView;
}

export const BenefitsManagementView: React.FC<BenefitsManagementViewProps> = ({
  initialSubView = 'dashboard',
}) => {
  const { authFetch, currentUser, canAccessView } = useAuth();
  const { selectedCompanyId } = useCompany();
  const [currentSubView, setCurrentSubView] = useState<BenefitSubView>(initialSubView);
  const [loading, setLoading] = useState(true);

  // Data states
  const [stats, setStats] = useState<BenefitsDashboardStats | null>(null);
  const [categories, setCategories] = useState<BenefitCategory[]>([]);
  const [policies, setPolicies] = useState<BenefitPolicy[]>([]);
  const [eligibilityList, setEligibilityList] = useState<EmployeeBenefitEligibility[]>([]);
  const [enrolments, setEnrolments] = useState<EmployeeBenefitEnrolment[]>([]);
  const [insurancePolicies, setInsurancePolicies] = useState<InsurancePolicy[]>([]);
  const [insuranceEnrolments, setInsuranceEnrolments] = useState<EmployeeInsuranceEnrolment[]>([]);
  const [nominees, setNominees] = useState<InsuranceNominee[]>([]);
  const [pfEnrolments, setPfEnrolments] = useState<ProvidentFundEnrolment[]>([]);
  const [pfLedgers, setPfLedgers] = useState<ProvidentFundLedger[]>([]);
  const [pfWithdrawals, setPfWithdrawals] = useState<ProvidentFundWithdrawalRequest[]>([]);
  const [gratuityPolicies, setGratuityPolicies] = useState<GratuityPolicy[]>([]);
  const [gratuityCalculations, setGratuityCalculations] = useState<GratuityCalculation[]>([]);
  const [bonuses, setBonuses] = useState<any[]>([]);
  const [incentiveSchemes, setIncentiveSchemes] = useState<IncentiveScheme[]>([]);
  const [incentiveResults, setIncentiveResults] = useState<EmployeeIncentiveResult[]>([]);
  const [fuelData, setFuelData] = useState<any>(null);
  const [claims, setClaims] = useState<BenefitClaim[]>([]);
  const [travelClaims, setTravelClaims] = useState<TravelClaim[]>([]);
  const [history, setHistory] = useState<EmployeeBenefitHistoryItem[]>([]);
  const [employees, setEmployees] = useState<any[]>([]);

  // Modal Visibility States
  const [isNewPolicyOpen, setIsNewPolicyOpen] = useState(false);
  const [isNewClaimOpen, setIsNewClaimOpen] = useState(false);
  const [isGratuityCalcOpen, setIsGratuityCalcOpen] = useState(false);
  const [isEnrolOpen, setIsEnrolOpen] = useState(false);
  const [isNomineeOpen, setIsNomineeOpen] = useState(false);
  const [selectedClaimForTriage, setSelectedClaimForTriage] = useState<BenefitClaim | null>(null);

  // Sync initialSubView if changed from parent
  useEffect(() => {
    if (initialSubView) {
      setCurrentSubView(initialSubView);
    }
  }, [initialSubView]);

  // Master Data Fetcher
  const fetchAllBenefitData = async () => {
    try {
      setLoading(true);
      const compQ = selectedCompanyId ? `?companyId=${selectedCompanyId}` : '';

      const [
        statsRes,
        catRes,
        polRes,
        eligRes,
        enrRes,
        insPolRes,
        insEnrRes,
        nomRes,
        pfEnrRes,
        pfLedgRes,
        pfWdRes,
        gratPolRes,
        gratCalcRes,
        bonRes,
        incSchRes,
        incResRes,
        fuelRes,
        claimsRes,
        histRes,
        empRes,
      ] = await Promise.allSettled([
        authFetch('/api/benefits/dashboard-stats').then((r) => r.json()),
        authFetch('/api/benefits/categories').then((r) => r.json()),
        authFetch('/api/benefits/policies').then((r) => r.json()),
        authFetch('/api/benefits/eligibility').then((r) => r.json()),
        authFetch('/api/benefits/enrolments').then((r) => r.json()),
        authFetch('/api/benefits/insurance/policies').then((r) => r.json()),
        authFetch('/api/benefits/insurance/enrolments').then((r) => r.json()),
        authFetch('/api/benefits/insurance/nominees').then((r) => r.json()),
        authFetch('/api/benefits/provident-fund/enrolments').then((r) => r.json()),
        authFetch('/api/benefits/provident-fund/ledger').then((r) => r.json()),
        authFetch('/api/benefits/provident-fund/withdrawals').then((r) => r.json()),
        authFetch('/api/benefits/gratuity/policies').then((r) => r.json()),
        authFetch('/api/benefits/gratuity/calculations').then((r) => r.json()),
        authFetch('/api/benefits/bonuses').then((r) => r.json()),
        authFetch('/api/benefits/incentives/schemes').then((r) => r.json()),
        authFetch('/api/benefits/incentives/results').then((r) => r.json()),
        authFetch(`/api/benefits/fuel/overview${compQ}`).then((r) => r.json()),
        authFetch('/api/benefits/claims').then((r) => r.json()),
        authFetch('/api/benefits/history').then((r) => r.json()),
        authFetch('/api/employees?format=array').then((r) => r.json()),
      ]);

      if (statsRes.status === 'fulfilled' && statsRes.value && !statsRes.value.error) setStats(statsRes.value);
      if (catRes.status === 'fulfilled' && Array.isArray(catRes.value)) setCategories(catRes.value);
      if (polRes.status === 'fulfilled' && Array.isArray(polRes.value)) setPolicies(polRes.value);
      if (eligRes.status === 'fulfilled' && Array.isArray(eligRes.value)) setEligibilityList(eligRes.value);
      if (enrRes.status === 'fulfilled' && Array.isArray(enrRes.value)) setEnrolments(enrRes.value);
      if (insPolRes.status === 'fulfilled' && Array.isArray(insPolRes.value)) setInsurancePolicies(insPolRes.value);
      if (insEnrRes.status === 'fulfilled' && Array.isArray(insEnrRes.value)) setInsuranceEnrolments(insEnrRes.value);
      if (nomRes.status === 'fulfilled' && Array.isArray(nomRes.value)) setNominees(nomRes.value);
      if (pfEnrRes.status === 'fulfilled' && Array.isArray(pfEnrRes.value)) setPfEnrolments(pfEnrRes.value);
      if (pfLedgRes.status === 'fulfilled' && Array.isArray(pfLedgRes.value)) setPfLedgers(pfLedgRes.value);
      if (pfWdRes.status === 'fulfilled' && Array.isArray(pfWdRes.value)) setPfWithdrawals(pfWdRes.value);
      if (gratPolRes.status === 'fulfilled' && Array.isArray(gratPolRes.value)) setGratuityPolicies(gratPolRes.value);
      if (gratCalcRes.status === 'fulfilled' && Array.isArray(gratCalcRes.value)) setGratuityCalculations(gratCalcRes.value);
      if (bonRes.status === 'fulfilled' && Array.isArray(bonRes.value)) setBonuses(bonRes.value);
      if (incSchRes.status === 'fulfilled' && Array.isArray(incSchRes.value)) setIncentiveSchemes(incSchRes.value);
      if (incResRes.status === 'fulfilled' && Array.isArray(incResRes.value)) setIncentiveResults(incResRes.value);
      if (fuelRes.status === 'fulfilled' && fuelRes.value && !fuelRes.value.error) {
        setFuelData(fuelRes.value);
      } else {
        setFuelData({ rates: [], allocations: [], recentCalculations: [] });
      }
      if (claimsRes.status === 'fulfilled' && Array.isArray(claimsRes.value)) {
        setClaims(claimsRes.value);
        // Extract travel claims
        const trav = claimsRes.value
          .filter((c: any) => c.categoryCode === 'TRAVEL_ALLOWANCE')
          .map((c: any) => ({
            id: c.id,
            claimReference: c.claimReference,
            employeeId: c.employeeId,
            employeeName: c.employeeName,
            employeeCode: c.employeeCode,
            originCity: c.originCity || '—',
            destinationCity: c.destinationCity || c.serviceProvider || '—',
            travelPurpose: c.diagnosisOrReason || c.travelPurpose || 'Business Visit',
            travelMode: c.travelMode || 'Official Conveyance',
            departureDate: c.claimDate,
            returnDate: c.claimDate,
            distanceKm: Number(c.distanceKm || 0),
            totalClaimAmount: c.claimedAmount,
            approvedAmount: c.approvedAmount,
            status: c.status,
            createdAt: c.createdAt,
          }));
        setTravelClaims(trav);
      }
      if (histRes.status === 'fulfilled' && Array.isArray(histRes.value)) setHistory(histRes.value);
      if (empRes.status === 'fulfilled') {
        const empList = Array.isArray(empRes.value)
          ? empRes.value
          : empRes.value?.employees || empRes.value?.data || [];
        setEmployees(
          empList.map((e: any) => ({
            id: e.id,
            employeeCode: e.employeeCode || e.employeeId || '—',
            fullName: e.fullName || `${e.firstName || ''} ${e.lastName || ''}`.trim() || 'Employee',
            departmentName: e.departmentName || e.department?.name,
            basicSalary: Number(e.basicSalary || 0),
            dateOfJoining: (e.dateOfJoining || e.joiningDate) ? formatDate(e.dateOfJoining || e.joiningDate) : '—',
          }))
        );
      }
    } catch (error) {
      console.error('Error fetching benefit data:', error);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchAllBenefitData();
  }, [selectedCompanyId]);

  // Handlers
  const handleCreatePolicy = async (policyData: any) => {
    const res = await authFetch('/api/benefits/policies', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(policyData),
    });
    if (!res.ok) {
      const err = await res.json();
      throw new Error(err.error || 'Failed to create policy');
    }
    await fetchAllBenefitData();
  };

  const handleSubmitClaim = async (claimData: any) => {
    const res = await authFetch('/api/benefits/claims', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(claimData),
    });
    if (!res.ok) {
      const err = await res.json();
      throw new Error(err.error || 'Failed to submit claim');
    }
    await fetchAllBenefitData();
  };

  const handleTriageClaim = async (
    claim: BenefitClaim,
    action: 'APPROVE' | 'PARTIALLY_APPROVE' | 'REJECT',
    approvedAmount?: number,
    remarks?: string
  ) => {
    const res = await authFetch(`/api/benefits/claims/${claim.id}/triage`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        action,
        approvedAmount: approvedAmount !== undefined ? approvedAmount : claim.claimedAmount,
        triageRemarks: remarks || 'Reviewed by HR & Finance',
      }),
    });
    if (!res.ok) {
      const err = await res.json();
      throw new Error(err.error || 'Failed to triage claim');
    }
    await fetchAllBenefitData();
  };

  const handleSaveGratuityCalc = async (calcData: any) => {
    const res = await authFetch('/api/benefits/gratuity/calculations', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(calcData),
    });
    if (!res.ok) {
      const err = await res.json();
      throw new Error(err.error || 'Failed to save gratuity calculation');
    }
    await fetchAllBenefitData();
  };

  const handleEnrolEmployee = async (enrolmentData: any) => {
    const res = await authFetch('/api/benefits/enrolments', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(enrolmentData),
    });
    if (!res.ok) {
      const err = await res.json();
      throw new Error(err.error || 'Failed to enrol employee');
    }
    await fetchAllBenefitData();
  };

  const handleSaveNominee = async (nomineeData: any) => {
    const res = await authFetch('/api/benefits/insurance/nominees', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(nomineeData),
    });
    if (!res.ok) {
      const err = await res.json();
      throw new Error(err.error || 'Failed to save nominee');
    }
    await fetchAllBenefitData();
  };

  const handleRecalculateEligibility = async () => {
    setLoading(true);
    try {
      const res = await authFetch('/api/benefits/eligibility?recalculate=true');
      const data = await res.json();
      if (Array.isArray(data)) setEligibilityList(data);
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  // Nav Items list
  const navTabs: Array<{ id: BenefitSubView; label: string; icon: any; badge?: number }> = [
    { id: 'dashboard', label: 'Executive Overview', icon: Wallet },
    { id: 'policies', label: 'Policy Catalogue', icon: FileText, badge: policies.length },
    { id: 'eligibility', label: 'Eligibility Matrix', icon: ShieldCheck },
    { id: 'enrolments', label: 'Member Enrolments', icon: Users, badge: enrolments.length },
    { id: 'medical', label: 'Medical & Hospitals', icon: HeartPulse },
    { id: 'insurance', label: 'Group Health Insurance', icon: ShieldCheck },
    { id: 'life-insurance', label: 'Life & Nominees', icon: Award },
    { id: 'provident-fund', label: 'Provident Fund (8.33%)', icon: PiggyBank },
    { id: 'gratuity', label: 'Statutory Gratuity', icon: Award },
    { id: 'bonus', label: 'Bonus Batches', icon: Gift },
    { id: 'incentives', label: 'Production Incentives', icon: TrendingUp },
    { id: 'fuel', label: 'Fuel Allowance Management', icon: Fuel },
    { id: 'mobile', label: 'Mobile & Travel', icon: Smartphone },
    { id: 'welfare-other', label: 'Welfare & Grants', icon: HeartHandshake },
    { id: 'claims', label: 'Universal Claims', icon: Layers, badge: claims.length },
    { id: 'approvals', label: 'Pending Approvals', icon: AlertCircle, badge: stats?.pendingClaimsCount || 0 },
    { id: 'payments', label: 'Payroll Posting', icon: CreditCard },
    { id: 'history', label: 'Audit Trail', icon: History },
    { id: 'reports', label: 'Cost Analytics', icon: BarChart3 },
    { id: 'settings', label: 'Categories Config', icon: Settings },
  ];

  const visibleTabs = useMemo(
    () => filterAccessibleTabs(currentUser, navTabs, (tab) => `benefits-${tab.id}`),
    [currentUser, policies.length, enrolments.length, claims.length, stats?.pendingClaimsCount]
  );

  const resolvedSubView: BenefitSubView = useMemo(() => {
    if (canAccessView(`benefits-${currentSubView}`)) return currentSubView;
    return visibleTabs[0]?.id || currentSubView;
  }, [currentSubView, visibleTabs, canAccessView]);

  useEffect(() => {
    if (resolvedSubView !== currentSubView && canAccessView(`benefits-${resolvedSubView}`)) {
      setCurrentSubView(resolvedSubView);
    }
  }, [resolvedSubView, currentSubView, canAccessView]);

  return (
    <div className="space-y-6">
      {/* Top Main Header */}
      <div className="bg-white border-b border-slate-200 -mt-6 -mx-4 sm:-mx-6 lg:-mx-8 px-4 sm:px-6 lg:px-8 py-5 shadow-2xs">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="w-11 h-11 rounded-xl bg-gradient-to-tr from-indigo-600 to-indigo-700 text-white flex items-center justify-center shadow-md">
              <Wallet className="w-6 h-6" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h1 className="text-xl font-bold text-slate-800 tracking-tight">
                  HR Finance & Benefits Administration
                </h1>
              </div>
              <p className="text-xs text-slate-500 mt-0.5">
                Pakistan statutory gratuity (1968 Act), 8.33% provident fund trust, group insurance, and authoritative fuel allowance
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 flex-wrap">
            {canAccessView('benefits-claims') && (
              <button
                onClick={() => setIsNewClaimOpen(true)}
                className="px-3.5 py-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded-lg text-xs font-semibold shadow-xs flex items-center gap-1.5 transition-colors"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Submit Claim</span>
              </button>
            )}

            {canAccessView('benefits-gratuity') && (
              <button
                onClick={() => setIsGratuityCalcOpen(true)}
                className="px-3.5 py-2 bg-purple-50 hover:bg-purple-100 text-purple-700 border border-purple-200 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition-colors"
              >
                <Award className="w-3.5 h-3.5" />
                <span>Gratuity Simulator</span>
              </button>
            )}

            {canAccessView('benefits-enrolments') && (
              <button
                onClick={() => setIsEnrolOpen(true)}
                className="px-3.5 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition-colors"
              >
                <Users className="w-3.5 h-3.5" />
                <span>Enrol Member</span>
              </button>
            )}

            <button
              onClick={fetchAllBenefitData}
              disabled={loading}
              className="p-2 text-slate-500 hover:text-slate-700 hover:bg-slate-100 rounded-lg transition-colors border border-slate-200"
              title="Refresh All Data"
            >
              <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
            </button>
          </div>
        </div>

        {/* Tab Navigation Strip */}
        {visibleTabs.length > 0 && (
          <div className="flex items-center gap-1 overflow-x-auto pt-5 border-t border-slate-100 mt-4 no-scrollbar">
            {visibleTabs.map((tab) => {
              const Icon = tab.icon;
              const isActive = resolvedSubView === tab.id;
              return (
                <button
                  key={tab.id}
                  onClick={() => setCurrentSubView(tab.id)}
                  className={`px-3 py-1.5 text-xs font-semibold rounded-lg transition-all flex items-center gap-1.5 whitespace-nowrap shrink-0 ${
                    isActive
                      ? 'bg-indigo-600 text-white shadow-2xs'
                      : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                  }`}
                >
                  <Icon className={`w-3.5 h-3.5 ${isActive ? 'text-white' : 'text-slate-400'}`} />
                  <span>{tab.label}</span>
                  {tab.badge !== undefined && tab.badge > 0 && (
                    <span
                      className={`px-1.5 py-0.2 rounded-full text-3xs font-bold ${
                        isActive ? 'bg-white/20 text-white' : 'bg-slate-200 text-slate-700'
                      }`}
                    >
                      {tab.badge}
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        )}
      </div>

      {/* Main Content Render */}
      <div>
        {resolvedSubView === 'dashboard' && canAccessView('benefits-dashboard') && (
          <BenefitsDashboardView
            stats={stats}
            loading={loading}
            onNavigateSubView={(sub) => setCurrentSubView(sub)}
            onOpenNewClaim={() => setIsNewClaimOpen(true)}
            onOpenNewPolicy={() => setIsNewPolicyOpen(true)}
          />
        )}

        {resolvedSubView === 'policies' && canAccessView('benefits-policies') && (
          <BenefitPoliciesView
            policies={policies}
            onOpenNewPolicy={() => setIsNewPolicyOpen(true)}
          />
        )}

        {resolvedSubView === 'eligibility' && canAccessView('benefits-eligibility') && (
          <BenefitEligibilityView
            eligibilityList={eligibilityList}
            loading={loading}
            onRefresh={handleRecalculateEligibility}
            onEnrolClick={(item) => {
              setIsEnrolOpen(true);
            }}
          />
        )}

        {resolvedSubView === 'enrolments' && canAccessView('benefits-enrolments') && (
          <BenefitEnrolmentsView
            enrolments={enrolments}
            loading={loading}
            onOpenEnrolModal={() => setIsEnrolOpen(true)}
          />
        )}

        {resolvedSubView === 'medical' && canAccessView('benefits-medical') && (
          <MedicalBenefitsView
            claims={claims}
            loading={loading}
            onOpenNewClaim={() => setIsNewClaimOpen(true)}
            onViewClaimDetails={(claim) => setSelectedClaimForTriage(claim)}
          />
        )}

        {resolvedSubView === 'insurance' && canAccessView('benefits-insurance') && (
          <InsuranceManagementView
            policies={insurancePolicies}
            enrolments={insuranceEnrolments}
            loading={loading}
            onOpenEnrolModal={() => setIsEnrolOpen(true)}
          />
        )}

        {resolvedSubView === 'life-insurance' && canAccessView('benefits-life-insurance') && (
          <LifeInsuranceView
            nominees={nominees}
            loading={loading}
            onOpenNomineeModal={() => setIsNomineeOpen(true)}
          />
        )}

        {resolvedSubView === 'provident-fund' && canAccessView('benefits-provident-fund') && (
          <ProvidentFundView
            enrolments={pfEnrolments}
            ledgers={pfLedgers}
            withdrawals={pfWithdrawals}
            loading={loading}
            onRefresh={fetchAllBenefitData}
            onRequestWithdrawal={() => {
              alert('PF Advance / Loan Request workflow initiated for employee.');
            }}
          />
        )}

        {resolvedSubView === 'gratuity' && canAccessView('benefits-gratuity') && (
          <GratuityManagementView
            policies={gratuityPolicies}
            calculations={gratuityCalculations}
            loading={loading}
            onOpenCalculator={() => setIsGratuityCalcOpen(true)}
            onRefresh={fetchAllBenefitData}
          />
        )}

        {resolvedSubView === 'bonus' && canAccessView('benefits-bonus') && (
          <BonusManagementView
            bonuses={bonuses}
            loading={loading}
            onRefresh={fetchAllBenefitData}
          />
        )}

        {resolvedSubView === 'incentives' && canAccessView('benefits-incentives') && (
          <IncentiveSchemesView
            schemes={incentiveSchemes}
            results={incentiveResults}
            loading={loading}
            onRefresh={fetchAllBenefitData}
          />
        )}

        {resolvedSubView === 'fuel' && canAccessView('benefits-fuel') && (
          <FuelAllowanceManagementView />
        )}

        {(resolvedSubView === 'mobile' || resolvedSubView === 'travel') &&
          canAccessView(`benefits-${resolvedSubView}`) && (
          <MobileTravelAllowanceView
            travelClaims={travelClaims}
            loading={loading}
            onOpenNewTravelClaim={() => setIsNewClaimOpen(true)}
            onRefresh={fetchAllBenefitData}
          />
        )}

        {resolvedSubView === 'welfare-other' && canAccessView('benefits-welfare-other') && (
          <OtherBenefitsView
            claims={claims}
            loading={loading}
            onApplyWelfareGrant={() => setIsNewClaimOpen(true)}
          />
        )}

        {resolvedSubView === 'claims' && canAccessView('benefits-claims') && (
          <BenefitClaimsView
            claims={claims}
            loading={loading}
            onOpenNewClaim={() => setIsNewClaimOpen(true)}
            onSelectClaim={(claim) => setSelectedClaimForTriage(claim)}
          />
        )}

        {resolvedSubView === 'approvals' && canAccessView('benefits-approvals') && (
          <BenefitApprovalsView
            claims={claims}
            loading={loading}
            onTriageClaim={async (claim, action, amount, remarks) => {
              await handleTriageClaim(
                claim,
                action === 'APPROVE' ? 'APPROVE' : 'REJECT',
                amount,
                remarks
              );
            }}
            onSelectClaim={(claim) => setSelectedClaimForTriage(claim)}
          />
        )}

        {resolvedSubView === 'payments' && canAccessView('benefits-payments') && (
          <BenefitPaymentsView
            claims={claims}
            loading={loading}
            onRefresh={fetchAllBenefitData}
          />
        )}

        {resolvedSubView === 'history' && canAccessView('benefits-history') && (
          <BenefitHistoryView
            history={history}
            loading={loading}
            onRefresh={fetchAllBenefitData}
          />
        )}

        {resolvedSubView === 'reports' && canAccessView('benefits-reports') && (
          <BenefitReportsView
            stats={stats}
            categories={categories}
            loading={loading}
          />
        )}

        {resolvedSubView === 'settings' && canAccessView('benefits-settings') && (
          <BenefitSettingsView
            categories={categories}
            loading={loading}
            onRefresh={fetchAllBenefitData}
          />
        )}
      </div>

      {/* Modals */}
      <NewPolicyModal
        isOpen={isNewPolicyOpen}
        onClose={() => setIsNewPolicyOpen(false)}
        onSubmit={handleCreatePolicy}
      />

      <NewClaimModal
        isOpen={isNewClaimOpen}
        onClose={() => setIsNewClaimOpen(false)}
        employees={employees}
        onSubmit={handleSubmitClaim}
      />

      <GratuityCalculatorModal
        isOpen={isGratuityCalcOpen}
        onClose={() => setIsGratuityCalcOpen(false)}
        employees={employees}
        onSaveCalculation={handleSaveGratuityCalc}
      />

      <ClaimDetailsModal
        claim={selectedClaimForTriage}
        isOpen={Boolean(selectedClaimForTriage)}
        onClose={() => setSelectedClaimForTriage(null)}
        onTriage={handleTriageClaim}
      />

      <EnrolEmployeeModal
        isOpen={isEnrolOpen}
        onClose={() => setIsEnrolOpen(false)}
        employees={employees}
        policies={policies}
        onEnrol={handleEnrolEmployee}
      />

      <NomineeModal
        isOpen={isNomineeOpen}
        onClose={() => setIsNomineeOpen(false)}
        employees={employees}
        onSubmit={handleSaveNominee}
      />
    </div>
  );
};
