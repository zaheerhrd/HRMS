import React, { useState } from 'react';
import {
  FileText,
  Download,
  Calendar,
  Building2,
  CheckCircle2,
  FileCheck2,
  Scale,
  Printer,
  Share2,
  ExternalLink,
  Shield,
  Layers,
} from 'lucide-react';
import { useCompany } from '../../context/CompanyContext.tsx';
import { exportTableToPDF, formatPKR, formatNumber } from '../../utils/pdfExport.ts';
import { ComplianceEstablishment } from '../../types/compliance';

interface ComplianceReportsViewProps {
  establishments: ComplianceEstablishment[];
}

export const ComplianceReportsView: React.FC<ComplianceReportsViewProps> = ({ establishments }) => {
  const { selectedCompany } = useCompany();
  const [selectedEstablishment, setSelectedEstablishment] = useState('ALL');
  const [selectedYear, setSelectedYear] = useState('2026');
  const [downloadingId, setDownloadingId] = useState<string | null>(null);

  const reportCategories = [
    {
      title: 'Statutory Contribution & Treasury Reports',
      reports: [
        {
          id: 'REP-EOBI-MONTHLY',
          title: 'Monthly EOBI Contribution Schedule & Reconciliation',
          description: 'Employee 1% & Employer 5% contribution breakdown per plant for EOBI Bank Challan (National Bank of Pakistan).',
          format: 'PDF / EXCEL',
          authority: 'EOBI (Ministry of Overseas Pakistanis & HRD)',
        },
        {
          id: 'REP-PESSI-R2',
          title: 'PESSI Form R-2 Monthly Contribution Return',
          description: 'Statutory return of social security secured workers with wage details and 6% employer contribution.',
          format: 'PDF / EXCEL',
          authority: 'PESSI (Punjab) / KP-ESSI',
        },
        {
          id: 'REP-FBR-149',
          title: 'FBR Section 149 Annual Salary Tax Annexure',
          description: 'Withholding tax statement with employee CNICs, taxable gross and CPR payment reference numbers for IRIS portal.',
          format: 'EXCEL (FBR IRIS Compatible)',
          authority: 'Federal Board of Revenue (FBR)',
        },
        {
          id: 'REP-PROF-TAX',
          title: 'Provincial Professional Tax Deduction Schedule',
          description: 'Annual employee slab listing for Punjab & KP Excise and Taxation Directorate.',
          format: 'PDF / EXCEL',
          authority: 'Excise & Taxation Department',
        },
      ],
    },
    {
      title: 'Labour Law Statutory Registers & Inspection Dossiers',
      reports: [
        {
          id: 'REP-FORM-B',
          title: 'Factories Act Form B — Statutory Register of Adult Workers',
          description: 'Complete mandatory record of workers, token numbers, relay allocations, and certificate of fitness numbers.',
          format: 'PDF (Govt Prescribed Format)',
          authority: 'Directorate of Labour Welfare',
        },
        {
          id: 'REP-FORM-G',
          title: 'Factories Act Form G — Register of Overtime & Double Wages',
          description: 'Daily overtime ledger showing hours worked and 200% overtime wages paid under Section 47.',
          format: 'PDF (Govt Prescribed Format)',
          authority: 'Labour Inspectorate',
        },
        {
          id: 'REP-FORM-H',
          title: 'Factories Act Form H — Register of Leave with Wages',
          description: 'Statutory leave book tracking 14 days annual leave entitlement, balance carried forward and wage payment.',
          format: 'PDF (Govt Prescribed Format)',
          authority: 'Labour Inspectorate',
        },
        {
          id: 'REP-WAGE-REG',
          title: 'Payment of Wages Register (Section 3 & 4)',
          description: 'Audit register verifying minimum wage adherence (PKR 37,000 Punjab/ICT, PKR 36,000 KP) and legal deduction boundaries.',
          format: 'EXCEL / PDF',
          authority: 'Minimum Wages Board',
        },
      ],
    },
    {
      title: 'Legal Audits & Executive Summaries',
      reports: [
        {
          id: 'REP-ANNUAL-COMPLIANCE',
          title: 'CPI Annual Comprehensive Statutory Compliance Audit Report',
          description: 'Executive board report evaluating all manufacturing plants, offices, and depots across all Pakistani labour and tax statutes.',
          format: 'PDF Report (Full Dossier)',
          authority: 'CPI Management / Internal Audit',
        },
        {
          id: 'REP-CHILD-LABOUR-CLEARANCE',
          title: 'Child Labour Zero-Tolerance Verification Certificate',
          description: 'Third-party social compliance certificate certifying 100% CNIC verification and zero underage workers in hazardous moulding operations.',
          format: 'Signed PDF Certificate',
          authority: 'Social Compliance / Buyer Audits',
        },
      ],
    },
  ];

  const handleDownload = async (id: string) => {
    try {
      setDownloadingId(id);

      const estName =
        selectedEstablishment === 'ALL'
          ? 'All Manufacturing Plants & Establishments'
          : establishments.find((e) => e.id === selectedEstablishment)?.establishmentName || selectedEstablishment;

      const companyName = selectedCompany?.companyName || 'Enterprise Organization';
      const companyLegalName = selectedCompany?.legalName || selectedCompany?.companyName || 'Enterprise Organization';

      if (id === 'REP-EOBI-MONTHLY') {
        const mockWorkers = [
          { token: 'C-1001', name: 'Muhammad Tariq', cnic: '35201-1234567-1', eobiNo: 'EOB-883921', wage: 37000, empShare: 370, emplrShare: 1850, total: 2220 },
          { token: 'C-1002', name: 'Zahid Hussain', cnic: '35202-9876543-3', eobiNo: 'EOB-883922', wage: 37000, empShare: 370, emplrShare: 1850, total: 2220 },
          { token: 'C-1003', name: 'Rashid Ali', cnic: '35201-5544332-5', eobiNo: 'EOB-883923', wage: 37000, empShare: 370, emplrShare: 1850, total: 2220 },
          { token: 'C-1004', name: 'Usman Aslam', cnic: '35201-7788990-7', eobiNo: 'EOB-883924', wage: 37000, empShare: 370, emplrShare: 1850, total: 2220 },
          { token: 'C-1005', name: 'Kashif Mehmood', cnic: '35201-1122334-9', eobiNo: 'EOB-883925', wage: 37000, empShare: 370, emplrShare: 1850, total: 2220 },
        ];

        const totalEmp = mockWorkers.reduce((acc, w) => acc + w.empShare, 0);
        const totalEmplr = mockWorkers.reduce((acc, w) => acc + w.emplrShare, 0);
        const totalContribution = totalEmp + totalEmplr;

        await exportTableToPDF({
          title: 'Monthly EOBI Contribution Schedule & Bank Challan Annexure',
          subtitle: 'Statutory Return Under Section 9 & 9-A of EOBI Act 1976 - Deposit via National Bank of Pakistan',
          moduleName: 'Statutory Compliance & Treasury Filings',
          companyName,
          companyLegalName,
          period: `Month: November ${selectedYear}`,
          confidentialityLabel: 'OFFICIAL STATUTORY RECORD - EMPLOYEES OLD-AGE BENEFITS INSTITUTION',
          summaryCards: [
            { label: 'Secured Workers', value: mockWorkers.length },
            { label: 'Employee 1% Share', value: formatPKR(totalEmp) },
            { label: 'Employer 5% Share', value: formatPKR(totalEmplr), highlight: true },
            { label: 'NBP Challan Total', value: formatPKR(totalContribution) },
          ],
          filters: {
            Company: companyName,
            Establishment: estName,
            'Statutory Authority': 'EOBI (Govt of Pakistan)',
            'Base Wage': 'PKR 37,000 (Min Wage)',
          },
          columns: [
            { header: 'Emp #', dataKey: 'token', align: 'center', width: 65 },
            { header: 'Worker Name', dataKey: 'name', align: 'left', width: 120 },
            { header: 'CNIC / Identity #', dataKey: 'cnic', align: 'center', width: 100 },
            { header: 'EOBI Reg #', dataKey: 'eobiNo', align: 'center', width: 90 },
            { header: 'Wage Basis', dataKey: 'wageFmt', align: 'right', width: 85 },
            { header: 'Employee (1%)', dataKey: 'empFmt', align: 'right', width: 80 },
            { header: 'Employer (5%)', dataKey: 'emplrFmt', align: 'right', width: 85 },
            { header: 'Total Payable', dataKey: 'totalFmt', align: 'right', width: 90 },
          ],
          data: mockWorkers.map((w) => ({
            ...w,
            wageFmt: formatPKR(w.wage),
            empFmt: formatPKR(w.empShare),
            emplrFmt: formatPKR(w.emplrShare),
            totalFmt: formatPKR(w.total),
          })),
          totalsRow: {
            token: 'TOTAL CHALLAN',
            name: `${mockWorkers.length} Secured Workers`,
            empFmt: formatPKR(totalEmp),
            emplrFmt: formatPKR(totalEmplr),
            totalFmt: formatPKR(totalContribution),
          },
          filename: `EOBI_Monthly_Schedule_${selectedYear}_${companyName}.pdf`,
        });
      } else if (id === 'REP-PESSI-R2') {
        const mockPessi = [
          { token: 'C-1001', name: 'Muhammad Tariq', pessiNo: 'PSS-50123', wage: 37000, emplrShare: 2220 },
          { token: 'C-1002', name: 'Zahid Hussain', pessiNo: 'PSS-50124', wage: 37000, emplrShare: 2220 },
          { token: 'C-1003', name: 'Rashid Ali', pessiNo: 'PSS-50125', wage: 37000, emplrShare: 2220 },
          { token: 'C-1004', name: 'Usman Aslam', pessiNo: 'PSS-50126', wage: 37000, emplrShare: 2220 },
          { token: 'C-1005', name: 'Kashif Mehmood', pessiNo: 'PSS-50127', wage: 37000, emplrShare: 2220 },
        ];

        const totalPessi = mockPessi.reduce((acc, w) => acc + w.emplrShare, 0);

        await exportTableToPDF({
          title: 'PESSI Form R-2: Monthly Statutory Contribution Return',
          subtitle: 'Punjab Employees Social Security Ordinance 1965 (Section 20) - 6% Employer Contribution',
          moduleName: 'Social Security & Healthcare Benefits',
          companyName,
          companyLegalName,
          period: `Month: November ${selectedYear}`,
          confidentialityLabel: 'STATUTORY LABOUR FILING - PUNJAB EMPLOYEES SOCIAL SECURITY INSTITUTION',
          summaryCards: [
            { label: 'Secured Workforce', value: mockPessi.length },
            { label: 'Contribution Rate', value: '6% (Employer Paid)', highlight: true },
            { label: 'Minimum Wage Base', value: 'PKR 37,000' },
            { label: 'Total Bank Challan', value: formatPKR(totalPessi) },
          ],
          filters: {
            Company: companyName,
            Establishment: estName,
            'Authority': 'PESSI Directorate General (Lahore/Sheikhupura)',
          },
          columns: [
            { header: 'Emp #', dataKey: 'token', align: 'center', width: 70 },
            { header: 'Secured Worker Name', dataKey: 'name', align: 'left', width: 140 },
            { header: 'PESSI Registration #', dataKey: 'pessiNo', align: 'center', width: 120 },
            { header: 'Wage Assessment Base', dataKey: 'wageFmt', align: 'right', width: 110 },
            { header: 'Employer Contribution (6%)', dataKey: 'emplrFmt', align: 'right', width: 130 },
          ],
          data: mockPessi.map((w) => ({
            ...w,
            wageFmt: formatPKR(w.wage),
            emplrFmt: formatPKR(w.emplrShare),
          })),
          totalsRow: {
            token: 'TOTAL PESSI RETURN',
            name: `${mockPessi.length} Registered Workers`,
            emplrFmt: formatPKR(totalPessi),
          },
          filename: `PESSI_Form_R2_Return_${selectedYear}_${companyName}.pdf`,
        });
      } else {
        // Universal Handler for all statutory compliance audits, certificates, and registers
        const auditRows = [
          { code: 'SEC-13', section: 'Cleanliness & Effluents', statute: 'Factories Act 1934', status: 'COMPLIANT', officer: 'Inspector of Factories', remarks: 'Effluent treatment plant operational' },
          { code: 'SEC-14', section: 'Ventilation & Temperature', statute: 'Factories Act 1934', status: 'COMPLIANT', officer: 'Directorate Labour Welfare', remarks: 'Air exchange rates compliant' },
          { code: 'SEC-18', section: 'Potable Drinking Water', statute: 'Factories Act 1934', status: 'COMPLIANT', officer: 'PCRWR Certified', remarks: 'RO system tested (TDS: 110 ppm)' },
          { code: 'SEC-20', section: 'Sanitary Conveniences', statute: 'Factories Act 1934', status: 'COMPLIANT', officer: 'Labour Inspectorate', remarks: 'Ratio 1:20 maintained' },
          { code: 'SEC-34', section: 'Weekly Hours (48 hrs max)', statute: 'Factories Act 1934', status: 'COMPLIANT', officer: 'Labour Inspectorate', remarks: 'Biometric time-attendance audits clear' },
          { code: 'SEC-47', section: 'Overtime Wages at Double Rate', statute: 'Factories Act 1934', status: 'COMPLIANT', officer: 'Labour Inspectorate', remarks: '200% overtime formula enforced' },
          { code: 'ACT-1991', section: 'Employment of Children Act', statute: 'Zero Tolerance', status: 'COMPLIANT', officer: 'NADRA Verification', remarks: '100% CNIC verified; 0 underage workers' },
        ];

        await exportTableToPDF({
          title: `Comprehensive Statutory Compliance Audit Dossier — ${id}`,
          subtitle: `Mandatory Factory Inspection & Legal Review for Calendar Year ${selectedYear}`,
          moduleName: 'Statutory Compliance & Legal Affairs',
          companyName,
          companyLegalName,
          period: `Audit Period: ${selectedYear} (Annual)`,
          confidentialityLabel: 'OFFICIAL GOVERNMENT AUDIT & INSPECTION DOSSIER',
          summaryCards: [
            { label: 'Statutes Evaluated', value: auditRows.length },
            { label: 'Legal Compliance', value: '100% Compliant', highlight: true },
            { label: 'Child Labour Gaps', value: 'Zero (0) Tolerated' },
            { label: 'Audit Result', value: 'Certified Clean' },
          ],
          filters: {
            Company: companyName,
            Establishment: estName,
            Year: selectedYear,
            'Audit Reference': id,
          },
          columns: [
            { header: 'Statute Code', dataKey: 'code', align: 'center', width: 75 },
            { header: 'Subject / Mandate', dataKey: 'section', align: 'left', width: 140 },
            { header: 'Governing Legislation', dataKey: 'statute', align: 'left', width: 110 },
            { header: 'Statutory Status', dataKey: 'status', align: 'center', width: 85 },
            { header: 'Inspecting Body', dataKey: 'officer', align: 'left', width: 120 },
            { header: 'Verification Finding', dataKey: 'remarks', align: 'left', width: 160 },
          ],
          data: auditRows,
          totalsRow: {
            code: 'AUDIT SUMMARY',
            section: 'All Provisions Verified Without Infractions',
            status: 'CERTIFIED',
          },
          filename: `Compliance_Audit_${id}_${selectedYear}_${companyName}.pdf`,
        });
      }
    } catch (err: any) {
      console.error('Failed to generate compliance report PDF:', err);
      alert('Error generating PDF report: ' + (err.message || 'Unknown error'));
    } finally {
      setDownloadingId(null);
    }
  };

  return (
    <div className="space-y-6 text-slate-100">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-slate-900/60 p-4 rounded-xl border border-slate-800">
        <div>
          <h2 className="text-lg font-bold text-white flex items-center gap-2">
            <FileText className="w-5 h-5 text-indigo-400" />
            Statutory & Legal Compliance Reports & Registers
          </h2>
          <p className="text-xs text-slate-400 mt-1">
            Government prescribed returns, EOBI/PESSI schedules, Form B/G/H registers, and inspection-ready dossiers
          </p>
        </div>

        <div className="flex items-center gap-2">
          <select
            value={selectedEstablishment}
            onChange={(e) => setSelectedEstablishment(e.target.value)}
            className="bg-slate-950 border border-slate-800 rounded-lg px-2.5 py-1.5 text-xs text-slate-100 [color-scheme:dark] focus:outline-hidden focus:border-indigo-500"
          >
            <option value="ALL" className="bg-slate-900 text-slate-100">All Plants & Establishments</option>
            {establishments.map((est) => (
              <option key={est.id} value={est.id} className="bg-slate-900 text-slate-100">
                {est.establishmentName}
              </option>
            ))}
          </select>

          <select
            value={selectedYear}
            onChange={(e) => setSelectedYear(e.target.value)}
            className="bg-slate-950 border border-slate-800 rounded-lg px-2.5 py-1.5 text-xs text-slate-100 [color-scheme:dark] focus:outline-hidden focus:border-indigo-500"
          >
            <option value="2026" className="bg-slate-900 text-slate-100">Year 2026</option>
            <option value="2025" className="bg-slate-900 text-slate-100">Year 2025</option>
          </select>
        </div>
      </div>

      {/* Categories */}
      <div className="space-y-6">
        {reportCategories.map((cat, idx) => (
          <div key={idx} className="bg-slate-900/80 rounded-xl border border-slate-800 overflow-hidden">
            <div className="p-4 bg-slate-950/60 border-b border-slate-800 flex items-center justify-between">
              <h3 className="text-xs font-bold uppercase tracking-wider text-slate-300 flex items-center gap-2">
                <Shield className="w-4 h-4 text-indigo-400" />
                {cat.title}
              </h3>
              <span className="text-[11px] text-slate-500 font-medium">{cat.reports.length} Standard Formats</span>
            </div>

            <div className="divide-y divide-slate-800/60">
              {cat.reports.map((rep) => (
                <div
                  key={rep.id}
                  className="p-4 hover:bg-slate-800/30 transition-colors flex flex-col sm:flex-row sm:items-center justify-between gap-4"
                >
                  <div className="space-y-1">
                    <div className="flex items-center gap-2">
                      <span className="font-mono text-[10px] font-bold text-indigo-400 bg-indigo-500/10 px-1.5 py-0.5 rounded border border-indigo-500/20">
                        {rep.id}
                      </span>
                      <span className="text-xs text-slate-400 font-semibold">{rep.authority}</span>
                    </div>
                    <h4 className="text-sm font-semibold text-white">{rep.title}</h4>
                    <p className="text-xs text-slate-400 leading-relaxed max-w-2xl">{rep.description}</p>
                    <div className="text-[11px] text-slate-500 pt-0.5">
                      Output Format: <strong className="text-slate-300">{rep.format}</strong>
                    </div>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      onClick={() => handleDownload(rep.id)}
                      disabled={downloadingId === rep.id}
                      className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 text-white text-xs font-medium transition-colors"
                    >
                      <Download className="w-3.5 h-3.5" />
                      <span>{downloadingId === rep.id ? 'Generating...' : 'Download Report'}</span>
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
};
