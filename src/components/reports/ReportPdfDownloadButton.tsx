import React, { useState } from 'react';
import { FileDown, Loader2 } from 'lucide-react';
import { buildReportPdfFilename, exportElementToPDF } from '../../utils/pdfExport';

export interface ReportPdfDownloadButtonProps {
  targetId: string;
  title: string;
  filename?: string;
  filenameSuffix?: string | null;
  companyName?: string;
  orientation?: 'portrait' | 'landscape';
  fitToPage?: boolean;
  scale?: number;
  disabled?: boolean;
  variant?: 'light' | 'dark';
  label?: string;
  onExportPdf?: () => Promise<void>;
}

export const ReportPdfDownloadButton: React.FC<ReportPdfDownloadButtonProps> = ({
  targetId,
  title,
  filename,
  filenameSuffix,
  companyName = 'Continental Plastic Industries (Pvt) Ltd.',
  orientation = 'landscape',
  fitToPage = false,
  scale = 1.75,
  disabled = false,
  variant = 'light',
  label = 'Download PDF',
  onExportPdf,
}) => {
  const [exporting, setExporting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const handleDownload = async () => {
    setExporting(true);
    setErrorMsg(null);
    try {
      if (onExportPdf) {
        await onExportPdf();
        return;
      }
      const el = document.getElementById(targetId);
      if (!el) {
        setErrorMsg('Report sheet is not ready yet.');
        return;
      }
      await exportElementToPDF({
        element: el,
        title,
        filename: filename || buildReportPdfFilename(title, filenameSuffix),
        companyName,
        orientation,
        fitToPage,
        scale,
      });
    } catch (err: any) {
      console.error('[ReportPdfDownloadButton] Failed to export PDF:', err);
      setErrorMsg('PDF export failed. Please try Print A4.');
    } finally {
      setExporting(false);
    }
  };

  const styleClasses =
    variant === 'dark'
      ? 'bg-rose-600 hover:bg-rose-500 text-white border border-rose-500/40'
      : 'bg-rose-700 hover:bg-rose-800 text-white border border-rose-700';

  return (
    <div className="inline-flex flex-col items-end">
      <button
        type="button"
        onClick={handleDownload}
        disabled={disabled || exporting}
        title={errorMsg || 'Download formatted A4 PDF directly'}
        className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed ${styleClasses}`}
      >
        {exporting ? (
          <Loader2 className="w-3.5 h-3.5 animate-spin" />
        ) : (
          <FileDown className="w-3.5 h-3.5" />
        )}
        <span>{exporting ? 'Generating PDF...' : label}</span>
      </button>
      {errorMsg && (
        <span className="text-[10px] text-rose-400 mt-0.5 whitespace-nowrap">{errorMsg}</span>
      )}
    </div>
  );
};
