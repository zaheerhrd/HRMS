import React from 'react';
import {
  ArrowLeft,
  Building2,
  Download,
  Filter,
  Loader2,
  AlertCircle,
  Printer,
  RefreshCw,
} from 'lucide-react';
import { ReportPdfDownloadButton } from './ReportPdfDownloadButton';
import { formatDateTime } from '../../utils/dateUtils';

export interface LeaveFilterOptionCompany {
  id: string;
  companyName: string;
  companyCode?: string;
}

export interface LeaveFilterOptionDepartment {
  id: string;
  departmentName: string;
}

export interface LeaveFilterOptionType {
  id: string;
  leaveCode: string;
  leaveName: string;
  paidOrUnpaid?: string;
}

export interface LeaveFilterOptionYear {
  id: string;
  yearCode: string;
  yearName: string;
  startDate?: string;
  endDate?: string;
  isCurrent?: boolean;
}

export interface LeaveKpiCard {
  label: string;
  value: string | number;
  tone?: 'slate' | 'emerald' | 'amber' | 'rose' | 'indigo' | 'blue';
}

const KPI_TONE_CLASS: Record<NonNullable<LeaveKpiCard['tone']>, string> = {
  slate: 'text-slate-900',
  emerald: 'text-emerald-700',
  amber: 'text-amber-700',
  rose: 'text-rose-700',
  indigo: 'text-indigo-700',
  blue: 'text-blue-700',
};

export interface CrystalLeaveReportShellProps {
  sheetId: string;
  formCode: string;
  title: string;
  subtitle: string;
  companyName: string;
  periodLabel: string;
  generatedAt?: string;
  generatedBy?: string;
  icon: React.ReactNode;
  pdfTitle: string;
  pdfFilenameSuffix: string;
  orientation?: 'portrait' | 'landscape';
  loading: boolean;
  hasData: boolean;
  error: string | null;
  onRefresh: () => void;
  onExportExcel: () => void;
  onExportPdf: () => Promise<void>;
  onBack?: () => void;
  filters?: React.ReactNode;
  kpis?: LeaveKpiCard[];
  showKpi?: boolean;
  showSignatures?: boolean;
  preparedBySubtitle?: string;
  children: React.ReactNode;
}

export const CrystalLeaveReportShell: React.FC<CrystalLeaveReportShellProps> = ({
  sheetId,
  formCode,
  title,
  subtitle,
  companyName,
  periodLabel,
  generatedAt,
  generatedBy = 'HR Officer',
  icon,
  pdfTitle,
  pdfFilenameSuffix,
  orientation = 'landscape',
  loading,
  hasData,
  error,
  onRefresh,
  onExportExcel,
  onExportPdf,
  onBack,
  filters,
  kpis = [],
  showKpi = true,
  showSignatures = true,
  preparedBySubtitle = 'HR / Leave Administration Officer',
  children,
}) => {
  return (
    <div className="min-h-screen bg-slate-100 text-slate-900">
      <div className="sticky top-0 z-20 bg-white border-b border-slate-200 px-4 py-3 print:hidden">
        <div className="max-w-[1440px] mx-auto flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            {onBack && (
              <button
                type="button"
                onClick={onBack}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-300 bg-white text-slate-700 text-xs font-medium hover:bg-slate-50 cursor-pointer"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                Back
              </button>
            )}
            <div className="flex items-center gap-2">
              {icon}
              <span className="text-sm font-semibold text-slate-900">{title}</span>
              <span className="text-[11px] font-mono px-1.5 py-0.5 rounded bg-slate-100 text-slate-600 border border-slate-200">
                {formCode}
              </span>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onRefresh}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-300 bg-white text-slate-700 text-xs font-medium hover:bg-slate-50 cursor-pointer"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
              Refresh
            </button>
            <button
              type="button"
              onClick={onExportExcel}
              disabled={!hasData}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-800 bg-slate-900 text-white text-xs font-medium hover:bg-slate-800 disabled:opacity-50 cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              Export Excel
            </button>
            <ReportPdfDownloadButton
              targetId={sheetId}
              title={pdfTitle}
              filenameSuffix={pdfFilenameSuffix}
              companyName={companyName}
              orientation={orientation}
              disabled={!hasData}
              onExportPdf={onExportPdf}
            />
            <button
              type="button"
              onClick={() => window.print()}
              disabled={!hasData}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-300 bg-white text-slate-700 text-xs font-medium hover:bg-slate-50 disabled:opacity-50 cursor-pointer"
            >
              <Printer className="w-3.5 h-3.5" />
              Print A4
            </button>
          </div>
        </div>

        {filters && (
          <div className="max-w-[1440px] mx-auto mt-3 pt-3 border-t border-slate-100 flex flex-wrap items-center gap-2 text-xs">
            <Filter className="w-3.5 h-3.5 text-slate-400 mr-1" />
            {filters}
          </div>
        )}
      </div>

      <div className="p-4 sm:p-6 print:p-0">
        {loading && !hasData ? (
          <div className="max-w-[1440px] mx-auto bg-white rounded-lg border border-slate-200 p-16 text-center">
            <Loader2 className="w-6 h-6 animate-spin text-slate-500 mx-auto mb-2" />
            <p className="text-sm text-slate-600">Generating {title}...</p>
          </div>
        ) : error ? (
          <div className="max-w-[1440px] mx-auto bg-white rounded-lg border border-red-200 p-10 text-center">
            <AlertCircle className="w-6 h-6 text-red-600 mx-auto mb-2" />
            <p className="text-sm text-red-700 font-medium">{error}</p>
          </div>
        ) : hasData ? (
          <div
            id={sheetId}
            className={`${orientation === 'portrait' ? 'max-w-[820px]' : 'max-w-[1400px]'} mx-auto bg-white border border-slate-300 shadow-sm print:shadow-none print:border-0 print:max-w-none print:w-full`}
          >
            <div className="px-6 py-4 border-b-2 border-slate-900 flex flex-wrap items-start justify-between gap-3">
              <div>
                <div className="flex items-center gap-1.5 text-[11px] text-slate-500 uppercase tracking-wider font-semibold">
                  <Building2 className="w-3.5 h-3.5" />
                  {companyName}
                </div>
                <h1 className="text-lg font-bold text-slate-900 tracking-tight mt-0.5">{title}</h1>
                <p className="text-xs text-slate-600 mt-0.5">
                  {subtitle} • {periodLabel}
                </p>
              </div>
              <div className="text-right text-[11px] text-slate-600 font-mono">
                <div className="font-bold text-slate-900">Form: {formCode}</div>
                {generatedAt && <div>Generated: {formatDateTime(generatedAt)}</div>}
                <div>By: {generatedBy}</div>
              </div>
            </div>

            {showKpi && kpis.length > 0 && (
              <div
                className="grid border-b border-slate-200 divide-x divide-slate-200 text-center"
                style={{ gridTemplateColumns: `repeat(${kpis.length}, minmax(0, 1fr))` }}
              >
                {kpis.map((kpi) => (
                  <div key={kpi.label} className="px-2 py-2.5">
                    <div className="text-[9.5px] uppercase tracking-wide text-slate-500 font-semibold">
                      {kpi.label}
                    </div>
                    <div
                      className={`text-sm font-bold font-mono mt-0.5 ${
                        KPI_TONE_CLASS[kpi.tone || 'slate']
                      }`}
                    >
                      {kpi.value}
                    </div>
                  </div>
                ))}
              </div>
            )}

            {children}

            {showSignatures && (
              <div className="px-6 pt-10 pb-5 border-t border-slate-300 grid grid-cols-3 gap-8 text-[11px] text-slate-700 pdf-avoid-break">
                <div className="border-t border-slate-400 pt-1.5">
                  <div className="font-semibold text-slate-900">Prepared By</div>
                  <div className="text-slate-500">{preparedBySubtitle}</div>
                </div>
                <div className="border-t border-slate-400 pt-1.5">
                  <div className="font-semibold text-slate-900">Verified By</div>
                  <div className="text-slate-500">Head of Department / Operations</div>
                </div>
                <div className="border-t border-slate-400 pt-1.5">
                  <div className="font-semibold text-slate-900">Approved By</div>
                  <div className="text-slate-500">Manager Human Resources</div>
                </div>
              </div>
            )}
          </div>
        ) : null}
      </div>

      <style>{`
        @media print {
          @page {
            size: A4 ${orientation};
            margin: 10mm;
          }
          body {
            background: white !important;
          }
          thead {
            display: table-header-group;
          }
          tfoot {
            display: table-footer-group;
          }
          tr, .pdf-avoid-break {
            break-inside: avoid !important;
            page-break-inside: avoid !important;
          }
        }
      `}</style>
    </div>
  );
};
