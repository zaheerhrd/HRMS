import React from 'react';
import {
  BarChart3,
  PieChart,
  Download,
  Building,
  DollarSign,
  ShieldCheck,
  TrendingUp,
  FileSpreadsheet,
  CheckCircle2,
  Printer,
} from 'lucide-react';
import { useCompany } from '../../context/CompanyContext.tsx';
import { exportTableToPDF, formatPKR, formatNumber } from '../../utils/pdfExport.ts';
import { BenefitsDashboardStats, BenefitCategory } from '../../types/benefit';
import { formatDate } from '../../utils/dateUtils.ts';

interface BenefitReportsViewProps {
  stats: BenefitsDashboardStats | null;
  categories: BenefitCategory[];
  loading: boolean;
}

export const BenefitReportsView: React.FC<BenefitReportsViewProps> = ({
  stats,
  categories,
  loading,
}) => {
  const { selectedCompany } = useCompany();

  if (loading || !stats) {
    return (
      <div className="flex items-center justify-center h-64">
        <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-indigo-600"></div>
      </div>
    );
  }

  const departmentSpendMock = [
    { department: 'Injection Moulding Plant', headcount: 82, monthlySpend: 845000, percentage: 38 },
    { department: 'Tool & Die Maintenance', headcount: 34, monthlySpend: 420000, percentage: 19 },
    { department: 'Quality Assurance & Lab', headcount: 22, monthlySpend: 285000, percentage: 13 },
    { department: 'Supply Chain & Logistics', headcount: 28, monthlySpend: 310000, percentage: 14 },
    { department: 'Executive, Finance & HR', headcount: 18, monthlySpend: 360000, percentage: 16 },
  ];

  const totalMonthlySpend = departmentSpendMock.reduce((acc, d) => acc + d.monthlySpend, 0);
  const totalHeadcount = departmentSpendMock.reduce((acc, d) => acc + d.headcount, 0);

  const handleExportPDF = async () => {
    const companyName = selectedCompany?.companyName || 'Enterprise Organization';
    const companyLegalName = selectedCompany?.legalName || selectedCompany?.companyName || 'Enterprise Organization';

    const dataRows = departmentSpendMock.map((d) => ({
      department: d.department,
      headcount: d.headcount,
      monthlySpendFmt: formatPKR(d.monthlySpend),
      percentage: `${d.percentage}%`,
      avgPerHead: formatPKR(Math.round(d.monthlySpend / d.headcount)),
    }));

    await exportTableToPDF({
      title: 'Executive HR Benefits & Compensation Analytics Statement',
      subtitle: 'Statutory Actuarial Liabilities (PF Trust, Gratuity) & Departmental Monthly Allocation',
      moduleName: 'Compensation & Benefits Management',
      companyName,
      companyLegalName,
      period: `Reporting Period: Calendar Year ${new Date().getFullYear()}`,
      confidentialityLabel: 'CONFIDENTIAL - EXECUTIVE COMPENSATION & ACTUARIAL AUDIT',
      summaryCards: [
        { label: 'Total Monthly Benefits', value: formatPKR(totalMonthlySpend), highlight: true },
        { label: 'PF Trust Liabilities', value: formatPKR(stats.totalProvidentFundLiability) },
        { label: 'Gratuity Accrued', value: formatPKR(stats.totalGratuityAccruedLiability) },
        { label: 'Active PF Members', value: `${stats.activeProvidentFundMembers} Staff` },
      ],
      filters: {
        Company: companyName,
        'Formula Basis (Gratuity)': '30 Days Basic Salary / Year',
        'Provident Fund Matching': '8.33% Matching Contribution',
        Generated: formatDate(new Date()),
      },
      columns: [
        { header: 'Department / Business Unit', dataKey: 'department', align: 'left', width: 150 },
        { header: 'Covered Staff', dataKey: 'headcount', align: 'center', width: 75 },
        { header: 'Monthly Allocation', dataKey: 'monthlySpendFmt', align: 'right', width: 110 },
        { header: 'Budget Share', dataKey: 'percentage', align: 'center', width: 80 },
        { header: 'Average per Head', dataKey: 'avgPerHead', align: 'right', width: 110 },
      ],
      data: dataRows,
      totalsRow: {
        department: 'TOTAL BENEFITS PORTFOLIO',
        headcount: totalHeadcount,
        monthlySpendFmt: formatPKR(totalMonthlySpend),
        percentage: '100%',
        avgPerHead: formatPKR(Math.round(totalMonthlySpend / totalHeadcount)),
      },
      filename: `Benefits_Compensation_Report_${companyName}_${new Date().toISOString().slice(0, 10)}.pdf`,
    });
  };

  const handlePrint = () => {
    window.print();
  };

  return (
    <div className="space-y-6">
      {/* Header Bar */}
      <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-xs flex flex-col sm:flex-row items-center justify-between gap-4">
        <div>
          <h3 className="font-bold text-sm text-slate-800">
            Executive HR Benefits & Compensation Analytics
          </h3>
          <p className="text-xs text-slate-500">
            Comprehensive financial reporting for CFO, Auditors, and FBR Statutory Filings
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            onClick={handleExportPDF}
            className="px-3.5 py-2 bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold rounded-lg flex items-center gap-1.5 transition-colors shadow-xs cursor-pointer"
          >
            <Download className="w-4 h-4" />
            <span>Download PDF</span>
          </button>
          <button
            onClick={handlePrint}
            className="px-3.5 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-semibold rounded-lg flex items-center gap-1.5 transition-colors cursor-pointer"
          >
            <Printer className="w-4 h-4" />
            <span>Print</span>
          </button>
        </div>
      </div>

      {/* Statutory Actuarial Summary */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-xs space-y-4">
          <div className="flex items-center justify-between">
            <h4 className="font-bold text-sm text-slate-800">Provident Fund Trust Liabilities</h4>
            <span className="px-2 py-0.5 rounded text-2xs font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200">
              Matching 8.33%
            </span>
          </div>

          <div className="bg-slate-50 p-4 rounded-xl space-y-2 text-xs">
            <div className="flex justify-between text-slate-600">
              <span>Total Active PF Members:</span>
              <span className="font-bold text-slate-800">{stats.activeProvidentFundMembers} Employees</span>
            </div>
            <div className="flex justify-between text-slate-600">
              <span>Total Fund Asset / Liability:</span>
              <span className="font-bold text-emerald-700">
                Rs. {stats.totalProvidentFundLiability.toLocaleString()}
              </span>
            </div>
            <div className="flex justify-between text-slate-600">
              <span>Trust Audit Status:</span>
              <span className="font-semibold text-emerald-600">Annual Actuarial Audit Compliant</span>
            </div>
          </div>
        </div>

        <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-xs space-y-4">
          <div className="flex items-center justify-between">
            <h4 className="font-bold text-sm text-slate-800">Gratuity Accrued Liability</h4>
            <span className="px-2 py-0.5 rounded text-2xs font-semibold bg-purple-50 text-purple-700 border border-purple-200">
              Standing Orders 1968
            </span>
          </div>

          <div className="bg-slate-50 p-4 rounded-xl space-y-2 text-xs">
            <div className="flex justify-between text-slate-600">
              <span>Formula Basis:</span>
              <span className="font-bold text-slate-800">30 Days Basic Salary / Year</span>
            </div>
            <div className="flex justify-between text-slate-600">
              <span>Total Balance Provision:</span>
              <span className="font-bold text-purple-700">
                Rs. {stats.totalGratuityAccruedLiability.toLocaleString()}
              </span>
            </div>
            <div className="flex justify-between text-slate-600">
              <span>Tax Exemption Ceiling:</span>
              <span className="font-semibold text-slate-800">Up to Rs. 200,000 / Final Settlement</span>
            </div>
          </div>
        </div>
      </div>

      {/* Departmental Spend Table */}
      <div className="bg-white rounded-xl border border-slate-200 shadow-xs p-5 space-y-4">
        <div className="flex items-center justify-between">
          <div>
            <h4 className="font-bold text-sm text-slate-800">Monthly Benefits Spend by Department</h4>
            <p className="text-xs text-slate-500">Includes medical, insurance premiums, fuel, and mobile benefits</p>
          </div>
          <div className="text-right">
            <span className="text-2xs text-slate-400">Total Monthly Allocation</span>
            <p className="text-base font-bold text-indigo-600">Rs. {totalMonthlySpend.toLocaleString()}</p>
          </div>
        </div>

        <div className="space-y-3">
          {departmentSpendMock.map((dept, idx) => (
            <div key={idx} className="space-y-1">
              <div className="flex justify-between text-xs text-slate-700 font-medium">
                <span>{dept.department} ({dept.headcount} staff)</span>
                <span>Rs. {dept.monthlySpend.toLocaleString()} ({dept.percentage}%)</span>
              </div>
              <div className="w-full bg-slate-100 rounded-full h-2">
                <div
                  className="bg-indigo-600 h-2 rounded-full"
                  style={{ width: `${dept.percentage}%` }}
                ></div>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Tax Classification Matrix */}
      <div className="bg-white rounded-xl border border-slate-200 shadow-xs p-5 space-y-4">
        <h4 className="font-bold text-sm text-slate-800">Tax Treatment & FBR Withholding Classification</h4>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div className="p-4 rounded-xl border border-emerald-200 bg-emerald-50/50 space-y-2">
            <h5 className="font-bold text-xs text-emerald-800">100% Tax Exempt Benefits</h5>
            <ul className="text-2xs text-emerald-900 space-y-1 list-disc pl-4">
              <li>Medical Hospitalization & Diagnostics (Clause 139)</li>
              <li>Emergency Funeral & Bereavement Aid</li>
              <li>Free Plant Bus Transport for factory workers</li>
              <li>Canteen Food Subsidy at plant cafeteria</li>
            </ul>
          </div>

          <div className="p-4 rounded-xl border border-indigo-200 bg-indigo-50/50 space-y-2">
            <h5 className="font-bold text-xs text-indigo-800">Partially Taxable / Formula Exempt</h5>
            <ul className="text-2xs text-indigo-900 space-y-1 list-disc pl-4">
              <li>Fuel Allowance: Prorated to actual official mileage</li>
              <li>Gratuity: Exempt up to Rs. 200,000 upon retirement</li>
              <li>Provident Fund: Employee & CPI 8.33% exempt under approved trust rules</li>
            </ul>
          </div>

          <div className="p-4 rounded-xl border border-amber-200 bg-amber-50/50 space-y-2">
            <h5 className="font-bold text-xs text-amber-800">Taxable Salary Component Additions</h5>
            <ul className="text-2xs text-amber-900 space-y-1 list-disc pl-4">
              <li>Annual Performance Bonus (Taxable at marginal slab)</li>
              <li>Production Output Yield Incentives</li>
              <li>Mobile fixed cash allowances</li>
            </ul>
          </div>
        </div>
      </div>
    </div>
  );
};
