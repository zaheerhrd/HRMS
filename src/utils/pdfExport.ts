import jsPDF from 'jspdf';
import autoTable, { UserOptions } from 'jspdf-autotable';
import html2canvasPro from 'html2canvas-pro';
import { computeSafePageSlices, ElementVerticalBound } from './pdfPageBreaks';
import { formatDate, formatDateTime } from './dateUtils';
import { formatPaymentMethodLabel, formatSalarySlipDeductionLabel } from './uiLabels';

// Resilient html2canvas invocation across ESM/CJS bundles
function getHtml2Canvas(): any {
  if (typeof html2canvasPro === 'function') return html2canvasPro;
  if (typeof (html2canvasPro as any)?.default === 'function') return (html2canvasPro as any).default;
  if (typeof (html2canvasPro as any)?.html2canvas === 'function') return (html2canvasPro as any).html2canvas;
  if (typeof (window as any)?.html2canvas === 'function') return (window as any).html2canvas;
  return html2canvasPro;
}

// Resilient AutoTable invocation across ESM/CJS bundles
function applyAutoTable(doc: any, options: any): void {
  if (typeof autoTable === 'function') {
    autoTable(doc, options);
  } else if (typeof (autoTable as any)?.default === 'function') {
    (autoTable as any).default(doc, options);
  } else if (typeof doc.autoTable === 'function') {
    doc.autoTable(options);
  } else {
    throw new Error('AutoTable is not available');
  }
}

export interface PDFColumn {
  header: string;
  dataKey: string;
  width?: number; // relative width or explicit points
  align?: 'left' | 'center' | 'right';
}

export interface PDFSummaryCard {
  label: string;
  value: string | number;
  highlight?: boolean;
}

export interface PDFTableExportOptions {
  title: string;
  subtitle?: string;
  orientation?: 'portrait' | 'landscape' | 'auto';
  format?: 'a4' | 'a3' | 'letter';
  companyName?: string;
  companyLegalName?: string;
  moduleName?: string;
  period?: string;
  dateRange?: string;
  generatedBy?: string;
  confidentialityLabel?: string;
  filters?: Record<string, string | number | undefined | null | boolean>;
  summaryCards?: PDFSummaryCard[];
  columns: PDFColumn[];
  data: Record<string, any>[];
  totalsRow?: Record<string, any>;
  filename?: string;
  chartElement?: HTMLElement | null;
  chartElementId?: string;
}

export interface PDFElementExportOptions {
  title: string;
  filename?: string;
  orientation?: 'portrait' | 'landscape';
  companyName?: string;
  element: HTMLElement;
  scale?: number;
  fitToPage?: boolean;
}

/**
 * Format currency to PKR format (Rs. 150,000.00)
 */
export function formatPKR(val: number | string | null | undefined): string {
  if (val === null || val === undefined || val === '') return '—';
  const num = typeof val === 'number' ? val : Number(val);
  if (isNaN(num)) return String(val);
  return `Rs. ${num.toLocaleString('en-PK', { minimumFractionDigits: 0, maximumFractionDigits: 2 })}`;
}

/**
 * Convert numerical monetary amount to formal Rupee words using the International scale
 * (e.g., 403915 -> "Four Hundred Three Thousand Nine Hundred Fifteen Rupees Only")
 */
export function numberToWordsPKR(amount: number | string | null | undefined): string {
  if (amount === null || amount === undefined || amount === '') return 'Zero Rupees Only';
  const num = typeof amount === 'number' ? amount : Number(amount);
  if (isNaN(num) || num === 0) return 'Zero Rupees Only';

  const units = [
    '', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine',
    'Ten', 'Eleven', 'Twelve', 'Thirteen', 'Fourteen', 'Fifteen', 'Sixteen',
    'Seventeen', 'Eighteen', 'Nineteen',
  ];
  const tens = ['', '', 'Twenty', 'Thirty', 'Forty', 'Fifty', 'Sixty', 'Seventy', 'Eighty', 'Ninety'];

  function underThousand(n: number): string {
    const parts: string[] = [];
    const hundreds = Math.floor(n / 100);
    const rem = n % 100;
    if (hundreds > 0) parts.push(`${units[hundreds]} Hundred`);
    if (rem > 0) {
      if (rem < 20) {
        parts.push(units[rem]);
      } else {
        const t = Math.floor(rem / 10);
        const u = rem % 10;
        parts.push(u > 0 ? `${tens[t]}-${units[u]}` : tens[t]);
      }
    }
    return parts.join(' ');
  }

  function numToWords(n: number): string {
    if (n === 0) return '';
    const scales = ['', 'Thousand', 'Million', 'Billion', 'Trillion'];
    const groups: string[] = [];
    let rem = n;
    let scaleIdx = 0;
    while (rem > 0) {
      const chunk = rem % 1000;
      if (chunk > 0) {
        const chunkWords = underThousand(chunk);
        const scale = scales[scaleIdx];
        groups.unshift(scale ? `${chunkWords} ${scale}` : chunkWords);
      }
      rem = Math.floor(rem / 1000);
      scaleIdx += 1;
    }
    return groups.join(' ');
  }

  const totalPaisas = Math.round(Math.abs(num) * 100);
  const integerPart = Math.floor(totalPaisas / 100);
  const decimalPart = totalPaisas % 100;
  if (integerPart === 0 && decimalPart === 0) return 'Zero Rupees Only';

  let words = integerPart > 0 ? `${numToWords(integerPart)} Rupees` : '';
  if (decimalPart > 0) {
    words += `${words ? ' and ' : ''}${underThousand(decimalPart)} Paisas`;
  }
  return `${words} Only`;
}

/**
 * Format integer or decimal numbers with thousand separators
 */
export function formatNumber(val: number | string | null | undefined): string {
  if (val === null || val === undefined || val === '') return '—';
  const num = typeof val === 'number' ? val : Number(val);
  if (isNaN(num)) return String(val);
  return num.toLocaleString('en-PK');
}

/**
 * Clean and sanitize filenames for safe OS download
 */
export function sanitizeFilename(filename: string): string {
  return filename
    .replace(/[^a-zA-Z0-9_\-\.]/g, '_')
    .replace(/_{2,}/g, '_')
    .replace(/^_+|_+$/g, '');
}

/**
 * Core Professional PDF Table Export Engine
 * Generates vector-crisp, searchable, multi-page PDFs with company letterhead,
 * summaries, zebra tables, repeated headers, and two-pass page numbering.
 */
export async function exportTableToPDF(options: PDFTableExportOptions): Promise<void> {
  const {
    title,
    subtitle,
    columns,
    data = [],
    totalsRow,
    companyName = 'Continental Plastic Industries (Pvt) Ltd.',
    companyLegalName,
    moduleName = 'Human Resource Management System',
    period,
    dateRange,
    generatedBy = 'HR Administrator',
    confidentialityLabel = 'CONFIDENTIAL - FOR INTERNAL USE ONLY',
    filters = {},
    summaryCards = [],
    chartElement,
    chartElementId,
  } = options;

  const colCount = columns.length;
  const isSuperWide = colCount > 15;
  const isWide = colCount > 10;
  const isMedium = colCount > 6;

  // Auto-detect orientation: wide reports (> 6 columns) default to landscape
  const orientation: 'portrait' | 'landscape' =
    options.orientation && options.orientation !== 'auto'
      ? options.orientation
      : isMedium
      ? 'landscape'
      : 'portrait';

  const docFormat = options.format || (isSuperWide ? 'a3' : 'a4');

  const doc = new jsPDF({
    orientation,
    unit: 'pt',
    format: docFormat,
  });

  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const margin = isSuperWide ? 20 : (isWide ? 24 : 36);
  const contentWidth = pageWidth - margin * 2;

  let currentY = margin;

  // 1. Draw Company Header Banner
  doc.setFillColor(15, 23, 42); // slate-900
  doc.rect(margin, currentY, contentWidth, 48, 'F');

  // Decorative Accent bar
  doc.setFillColor(79, 70, 229); // indigo-600
  doc.rect(margin, currentY + 45, contentWidth, 3, 'F');

  // Company Name
  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(14);
  doc.text(companyName.toUpperCase(), margin + 14, currentY + 22);

  // Subtitle / Module
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(199, 210, 254); // indigo-200
  const headerSub = companyLegalName
    ? `${companyLegalName} • ${moduleName}`
    : `Enterprise HRMS Platform • ${moduleName}`;
  doc.text(headerSub, margin + 14, currentY + 36);

  // Confidentiality Badge (Top Right)
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.5);
  doc.setTextColor(244, 63, 94); // rose-500
  const confText = confidentialityLabel.toUpperCase();
  const confWidth = doc.getTextWidth(confText);
  doc.text(confText, pageWidth - margin - 14 - confWidth, currentY + 28);

  currentY += 60;

  // 2. Report Title & Subtitle Block
  doc.setTextColor(30, 41, 59); // slate-800
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(15);
  doc.text(title, margin, currentY);
  currentY += 15;

  if (subtitle) {
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9);
    doc.setTextColor(100, 116, 139); // slate-500
    doc.text(subtitle, margin, currentY);
    currentY += 14;
  }

  // 3. Metadata Grid (Period, Generated By, Timestamp, Total Rows)
  doc.setFillColor(248, 250, 252); // slate-50
  doc.setDrawColor(226, 232, 240); // slate-200
  doc.roundedRect(margin, currentY, contentWidth, 34, 4, 4, 'FD');

  doc.setFontSize(8);
  doc.setTextColor(71, 85, 105); // slate-600

  // Geometric Column Anchors preventing any column overlap
  const col1X = margin + 10;
  const col1Width = Math.min(contentWidth * 0.28, 190);
  const col2X = col1X + col1Width + 12;
  const col3Width = 160;
  const col3X = margin + contentWidth - col3Width - 8;
  const metaY1 = currentY + 14;
  const metaY2 = currentY + 26;

  // Column 1: Period / Date
  const maxCol1ValueWidth = col2X - (col1X + 66) - 8;
  const periodText = String(period || dateRange || 'All Active Records');
  const periodLines = doc.splitTextToSize(periodText, maxCol1ValueWidth);

  doc.setFont('helvetica', 'bold');
  doc.text('Period / Scope:', col1X, metaY1);
  doc.setFont('helvetica', 'normal');
  doc.text(periodLines[0] || periodText, col1X + 66, metaY1);

  doc.setFont('helvetica', 'bold');
  doc.text('Total Records:', col1X, metaY2);
  doc.setFont('helvetica', 'normal');
  doc.text(`${data.length} records matching criteria`, col1X + 66, metaY2);

  // Column 2: Applied Filters summary (strictly bounded before Column 3)
  const activeFilters = Object.entries(filters)
    .filter(([_, v]) => v !== undefined && v !== null && v !== '' && v !== 'ALL' && v !== false)
    .map(([k, v]) => `${k}: ${v}`)
    .slice(0, 3)
    .join(' • ') || 'None (All Records)';

  doc.setFont('helvetica', 'bold');
  doc.text('Applied Filters:', col2X, metaY1);
  doc.setFont('helvetica', 'normal');

  const filterTextStart = col2X + 64;
  const maxFilterWidth = Math.max(60, col3X - filterTextStart - 12);
  const filterLines = doc.splitTextToSize(activeFilters, maxFilterWidth);

  if (filterLines.length === 1) {
    doc.text(filterLines[0], filterTextStart, metaY1);
  } else if (filterLines.length >= 2) {
    doc.text(filterLines[0], filterTextStart, metaY1);
    let line2 = filterLines[1];
    if (filterLines.length > 2) {
      while (doc.getTextWidth(line2 + '...') > maxFilterWidth && line2.length > 3) {
        line2 = line2.slice(0, -1);
      }
      line2 = line2.trim() + '...';
    }
    doc.text(line2, filterTextStart, metaY2);
  }

  // Column 3: Generated By & Date (anchored safely to the right)
  const now = new Date();
  const timestampStr = formatDateTime(now);

  doc.setFont('helvetica', 'bold');
  doc.text('Generated On:', col3X, metaY1);
  doc.setFont('helvetica', 'normal');
  doc.text(timestampStr, col3X + 64, metaY1);

  doc.setFont('helvetica', 'bold');
  doc.text('Authorized By:', col3X, metaY2);
  doc.setFont('helvetica', 'normal');
  doc.text(generatedBy, col3X + 64, metaY2);

  currentY += 42;

  // 4. Summary KPI Cards Section (Optional)
  if (summaryCards && summaryCards.length > 0) {
    const cardGap = 8;
    const cardCount = summaryCards.length;
    const cardWidth = (contentWidth - cardGap * (cardCount - 1)) / cardCount;
    const cardHeight = 36;

    summaryCards.forEach((card, idx) => {
      const cardX = margin + idx * (cardWidth + cardGap);
      if (card.highlight) {
        doc.setFillColor(238, 242, 255); // indigo-50
        doc.setDrawColor(199, 210, 254); // indigo-200
      } else {
        doc.setFillColor(255, 255, 255);
        doc.setDrawColor(226, 232, 240);
      }
      doc.roundedRect(cardX, currentY, cardWidth, cardHeight, 3, 3, 'FD');

      doc.setFont('helvetica', 'normal');
      doc.setFontSize(7);
      doc.setTextColor(100, 116, 139);
      doc.text(card.label.toUpperCase(), cardX + 8, currentY + 12);

      doc.setFont('helvetica', 'bold');
      doc.setFontSize(10.5);
      doc.setTextColor(card.highlight ? 67 : 30, card.highlight ? 56 : 41, card.highlight ? 202 : 59);
      doc.text(String(card.value), cardX + 8, currentY + 28);
    });

    currentY += cardHeight + 12;
  }

  // 5. Optional Chart Element Capture via html2canvas
  let targetChartElem = chartElement;
  if (!targetChartElem && chartElementId) {
    targetChartElem = document.getElementById(chartElementId);
  }

  if (targetChartElem) {
    try {
      const h2c = getHtml2Canvas();
      if (typeof h2c === 'function') {
        const canvas = await h2c(targetChartElem, {
          scale: 2,
          useCORS: true,
          logging: false,
          backgroundColor: '#ffffff',
        });
        const chartImgData = canvas.toDataURL('image/png');
        const imgWidth = Math.min(contentWidth, 520);
        const imgHeight = (canvas.height * imgWidth) / canvas.width;

        if (currentY + imgHeight > pageHeight - 60) {
          doc.addPage();
          currentY = margin;
        }

        doc.addImage(chartImgData, 'PNG', margin, currentY, imgWidth, imgHeight);
        currentY += imgHeight + 14;
      }
    } catch (chartErr) {
      console.warn('Could not capture chart to PDF:', chartErr);
    }
  }

  // 6. Format Columns & Rows for AutoTable
  const tableHeaders = columns.map((c) => c.header);
  const columnStyles: Record<number, any> = {};

  const headFontSize = isSuperWide ? 6 : (isWide ? 7 : (isMedium ? 7.5 : 8));
  const bodyFontSize = isSuperWide ? 5.5 : (isWide ? 6.5 : (isMedium ? 7 : 7.5));
  const cellPadding = isSuperWide ? 1.8 : (isWide ? 2.5 : (isMedium ? 3.5 : 4.5));

  columns.forEach((col, idx) => {
    const keyLower = (col.dataKey || '').toLowerCase();
    const headerLower = (col.header || '').toLowerCase();
    const isSrNo = keyLower === 'srno' || keyLower === 'sr' || headerLower.startsWith('sr');
    const isNarrow = keyLower.includes('gender') || keyLower.includes('marital') || keyLower === 'grade' || keyLower === 'status';
    const isCompany = keyLower.includes('company') || headerLower.includes('company');
    const isName = keyLower.includes('name') || headerLower.includes('name');

    columnStyles[idx] = {
      halign: col.align || (isSrNo ? 'center' : 'left'),
      cellWidth: col.width || (isSrNo ? (isSuperWide ? 22 : 28) : (isNarrow ? (isSuperWide ? 28 : 36) : undefined)),
      minCellWidth: isCompany ? (isSuperWide ? 65 : 75) : (isName && !isSrNo ? 45 : undefined),
    };
  });

  const tableBody = data.map((row) =>
    columns.map((col) => {
      const val = row[col.dataKey];
      if (val === null || val === undefined) return '—';
      if (typeof val === 'boolean') return val ? 'Yes' : 'No';
      return String(val);
    })
  );

  // If a totals row is provided, push it as the final row with custom styling
  if (totalsRow) {
    const totalsFormattedRow = columns.map((col, idx) => {
      if (idx === 0) return isSuperWide ? 'TOTAL' : 'TOTAL / SUMMARY';
      const val = totalsRow[col.dataKey];
      if (val === null || val === undefined) return '';
      return String(val);
    });
    tableBody.push(totalsFormattedRow);
  }

  // 7. Render Vector AutoTable with Pagination & Repeated Headers
  applyAutoTable(doc, {
    startY: currentY,
    head: [tableHeaders],
    body: tableBody,
    margin: { left: margin, right: margin, top: margin, bottom: 44 },
    rowPageBreak: 'avoid',
    showHead: 'everyPage',
    showFoot: 'lastPage',
    theme: 'striped',
    headStyles: {
      fillColor: [30, 41, 59], // slate-800
      textColor: [255, 255, 255],
      fontStyle: 'bold',
      fontSize: headFontSize,
      cellPadding: cellPadding,
      halign: 'left',
      overflow: 'linebreak',
    },
    bodyStyles: {
      textColor: [51, 65, 85], // slate-700
      fontSize: bodyFontSize,
      cellPadding: cellPadding,
      overflow: 'linebreak',
    },
    alternateRowStyles: {
      fillColor: [248, 250, 252], // slate-50
    },
    columnStyles,
    didParseCell: (dataCell: any) => {
      // Highlight Totals row if present
      if (totalsRow && dataCell.row.index === tableBody.length - 1) {
        dataCell.cell.styles.fontStyle = 'bold';
        dataCell.cell.styles.fillColor = [226, 232, 240]; // slate-200
        dataCell.cell.styles.textColor = [15, 23, 42]; // slate-900
      }
    },
    didDrawPage: (dataHook: any) => {
      // Draw standard footer on every page
      const pNum = dataHook.pageNumber;
      doc.setFontSize(7.5);
      doc.setFont('helvetica', 'normal');
      doc.setTextColor(148, 163, 184); // slate-400

      const footerY = pageHeight - 20;

      // Top rule for footer
      doc.setDrawColor(226, 232, 240);
      doc.line(margin, footerY - 8, pageWidth - margin, footerY - 8);

      // Left: Company & Confidentiality
      doc.text(
        `${companyName} | ${confidentialityLabel}`,
        margin,
        footerY
      );

      // Center: Export Timestamp
      doc.text(
        `Generated: ${timestampStr}`,
        pageWidth / 2 - 40,
        footerY
      );

      // Right: Page Number placeholder (updated in second pass)
      doc.text(
        `Page ${pNum}`,
        pageWidth - margin - 35,
        footerY
      );
    },
  });

  // 8. Second Pass: Total Page Numbering ("Page X of Y")
  const totalPages = doc.getNumberOfPages();
  for (let i = 1; i <= totalPages; i++) {
    doc.setPage(i);
    const footerY = pageHeight - 20;
    // Overwrite page number area with exact "Page X of Y"
    doc.setFillColor(255, 255, 255);
    doc.rect(pageWidth - margin - 75, footerY - 7, 75, 10, 'F');
    doc.setFontSize(7.5);
    doc.setFont('helvetica', 'normal');
    doc.setTextColor(148, 163, 184);
    const pageStr = `Page ${i} of ${totalPages}`;
    const pStrWidth = doc.getTextWidth(pageStr);
    doc.text(pageStr, pageWidth - margin - pStrWidth, footerY);
  }

  // 9. Download the PDF file with sanitized name
  const finalFilename = sanitizeFilename(
    options.filename || `${title.replace(/\s+/g, '_')}_${now.toISOString().split('T')[0]}.pdf`
  );

  doc.save(finalFilename.endsWith('.pdf') ? finalFilename : `${finalFilename}.pdf`);
}

export function buildReportPdfFilename(prefix: string, suffix?: string | null): string {
  const cleanPart = (val: string) =>
    String(val || '')
      .trim()
      .replace(/[^A-Za-z0-9-]+/g, '_')
      .replace(/_+/g, '_')
      .replace(/^_|_$/g, '')
      .slice(0, 60);

  const base = cleanPart(prefix) || 'HRMS_Report';
  const tail = cleanPart(suffix || '');
  const stem = tail ? `${base}_${tail}` : base;
  return stem.toLowerCase().endsWith('.pdf') ? stem : `${stem}.pdf`;
}

/**
 * High-DPI Visual Element PDF Exporter (powered by html2canvas-pro)
 * Renders full DOM elements, dashboard charts, payslip vouchers, or certificates into PDF
 * preserving 100% of Tailwind v4 modern CSS, colors, badges, layout, and typography.
 */
export async function exportElementToPDF(options: PDFElementExportOptions): Promise<void> {
  const {
    element,
    title,
    filename,
    orientation = 'portrait',
    companyName = 'Continental Plastic Industries (Pvt) Ltd.',
    scale = 1.75,
    fitToPage = true,
  } = options;

  const h2c = getHtml2Canvas();
  if (typeof h2c !== 'function') {
    throw new Error('html2canvas engine is not available');
  }

  const isLandscape = orientation === 'landscape';
  const naturalScrollWidth = Math.max(element.scrollWidth || 0, element.offsetWidth || 0);
  const targetWidthPx = isLandscape
    ? Math.max(1180, naturalScrollWidth)
    : 794;

  const ATOMIC_SELECTOR = 'tr, p, li, h1, h2, h3, h4, .pdf-avoid-break, .avoid-break';
  const FORCED_BREAK_SELECTOR = '.pdf-page-break-before';
  const HEADING_SELECTOR = 'h1, h2, h3, h4, .pdf-heading';

  const preMeasureRect = element.getBoundingClientRect();
  const liveAtomicBounds: ElementVerticalBound[] = [];
  const liveForcedBreaks: number[] = [];
  const liveHeadingBounds: ElementVerticalBound[] = [];
  if (preMeasureRect.height > 0) {
    element.querySelectorAll(ATOMIC_SELECTOR).forEach((node) => {
      if (node instanceof HTMLElement && !node.classList.contains('print:hidden') && !node.classList.contains('no-print')) {
        const r = node.getBoundingClientRect();
        if (r.height > 0) {
          liveAtomicBounds.push({
            top: r.top - preMeasureRect.top,
            bottom: r.bottom - preMeasureRect.top,
          });
        }
      }
    });
    element.querySelectorAll(FORCED_BREAK_SELECTOR).forEach((node) => {
      if (node instanceof HTMLElement && !node.classList.contains('print:hidden') && !node.classList.contains('no-print')) {
        const offset = node.getBoundingClientRect().top - preMeasureRect.top;
        if (offset > 2) liveForcedBreaks.push(offset);
      }
    });
    element.querySelectorAll(HEADING_SELECTOR).forEach((node) => {
      if (node instanceof HTMLElement && !node.classList.contains('print:hidden') && !node.classList.contains('no-print')) {
        const r = node.getBoundingClientRect();
        if (r.height > 0) {
          liveHeadingBounds.push({
            top: r.top - preMeasureRect.top,
            bottom: r.bottom - preMeasureRect.top,
          });
        }
      }
    });
  }

  let clonedAtomicBounds: ElementVerticalBound[] = [];
  let clonedForcedBreaks: number[] = [];
  let clonedHeadingBounds: ElementVerticalBound[] = [];
  let clonedMeasureHeight = 0;

  const canvas = await h2c(element, {
    scale,
    useCORS: true,
    allowTaint: false,
    imageTimeout: 12000,
    logging: false,
    backgroundColor: '#ffffff',
    windowWidth: Math.max(1600, targetWidthPx + 150),
    ignoreElements: (el: Element) => {
      return (
        el.classList?.contains('print:hidden') ||
        el.classList?.contains('no-print') ||
        el.classList?.contains('no-pdf')
      );
    },
    onclone: (clonedDoc: Document) => {
      // Clean up outer shadows and borders on the cloned container for crisp document margins
      const clonedElem = (element.id ? clonedDoc.getElementById(element.id) : null) ||
        clonedDoc.getElementById('crystal-dossier-print-sheet') ||
        clonedDoc.querySelector('#crystal-dossier-print-sheet') ||
        (clonedDoc.body.querySelector('.min-h-screen > div') as HTMLElement);

      if (clonedElem instanceof HTMLElement) {
        clonedElem.style.boxShadow = 'none';
        clonedElem.style.border = 'none';
        clonedElem.style.borderRadius = '0px';
        clonedElem.style.margin = '0 auto';
        clonedElem.style.width = `${targetWidthPx}px`;
        clonedElem.style.maxWidth = `${targetWidthPx}px`;
      }

      // Unclip all horizontal scroll containers so NO columns or days are ever hidden/missing
      const scrollableContainers = clonedDoc.querySelectorAll('.overflow-x-auto, [class*="overflow-x"]');
      scrollableContainers.forEach((el) => {
        if (el instanceof HTMLElement) {
          el.style.overflow = 'visible';
          el.style.overflowX = 'visible';
          el.style.maxWidth = 'none';
          el.style.width = '100%';
        }
      });

      // Expand all table structures to their natural wide presentation
      const tables = clonedDoc.querySelectorAll('table');
      tables.forEach((tbl) => {
        if (tbl instanceof HTMLElement) {
          tbl.style.tableLayout = 'auto';
          tbl.style.width = '100%';
        }
      });

      // Guard all image elements against cross-origin canvas tainting
      const imgs = clonedDoc.querySelectorAll('img');
      imgs.forEach((img) => {
        try {
          if (!img.src || img.src.trim() === '' || img.src === window.location.href) {
            img.style.display = 'none';
          } else if (img.src.startsWith('data:')) {
            // Safe data URL
          } else if (img.src.startsWith(window.location.origin) || img.src.startsWith('/')) {
            // Safe relative/same-origin URL
          } else {
            // Remote image: try CORS mode, hide if unconfirmed
            img.crossOrigin = 'anonymous';
          }
        } catch {
          img.style.display = 'none';
        }
      });

      // Capture layout-accurate vertical bounds from the cloned document after reflow styles apply
      if (clonedElem instanceof HTMLElement) {
        const rootRect = clonedElem.getBoundingClientRect();
        if (rootRect.height > 0) {
          clonedMeasureHeight = rootRect.height;
          clonedAtomicBounds = [];
          clonedForcedBreaks = [];
          clonedHeadingBounds = [];
          clonedElem.querySelectorAll(ATOMIC_SELECTOR).forEach((node) => {
            if (node instanceof HTMLElement && !node.classList.contains('print:hidden') && !node.classList.contains('no-print')) {
              const r = node.getBoundingClientRect();
              if (r.height > 0) {
                clonedAtomicBounds.push({
                  top: r.top - rootRect.top,
                  bottom: r.bottom - rootRect.top,
                });
              }
            }
          });
          clonedElem.querySelectorAll(FORCED_BREAK_SELECTOR).forEach((node) => {
            if (node instanceof HTMLElement && !node.classList.contains('print:hidden') && !node.classList.contains('no-print')) {
              const offset = node.getBoundingClientRect().top - rootRect.top;
              if (offset > 2) clonedForcedBreaks.push(offset);
            }
          });
          clonedElem.querySelectorAll(HEADING_SELECTOR).forEach((node) => {
            if (node instanceof HTMLElement && !node.classList.contains('print:hidden') && !node.classList.contains('no-print')) {
              const r = node.getBoundingClientRect();
              if (r.height > 0) {
                clonedHeadingBounds.push({
                  top: r.top - rootRect.top,
                  bottom: r.bottom - rootRect.top,
                });
              }
            }
          });
        }
      }
    },
  });

  const doc = new jsPDF({
    orientation,
    unit: 'pt',
    format: 'a4',
  });

  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const margin = 20; // Clean professional margin on all four edges
  const footerReserve = 24; // Reserve space so bottom lines never touch the page footer

  const usableWidth = pageWidth - margin * 2;
  const usableHeight = pageHeight - margin * 2 - footerReserve;

  const renderRatio = usableWidth / canvas.width;
  const totalRenderHeight = canvas.height * renderRatio;
  const hasForcedBreaks = (clonedForcedBreaks.length > 0 ? clonedForcedBreaks : liveForcedBreaks).length > 0;

  if (!hasForcedBreaks && (fitToPage || totalRenderHeight <= usableHeight)) {
    // Single Page Proportional Fit
    let renderWidth = usableWidth;
    let renderHeight = totalRenderHeight;

    if (renderHeight > usableHeight) {
      renderHeight = usableHeight;
      renderWidth = usableHeight * (canvas.width / canvas.height);
    }

    const offsetX = margin + (usableWidth - renderWidth) / 2;
    const offsetY = fitToPage
      ? margin + (usableHeight - renderHeight) / 2
      : margin;

    // Use high-fidelity JPEG compression (0.90) to eliminate massive 100MB+ PNG bloat
    const imgData = canvas.toDataURL('image/jpeg', 0.90);
    doc.addImage(imgData, 'JPEG', offsetX, offsetY, renderWidth, renderHeight);

    if (!fitToPage) {
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(7);
      doc.setTextColor(148, 163, 184);
      const pageStr = `${companyName} • Page 1 of 1`;
      doc.text(pageStr, pageWidth - margin - doc.getTextWidth(pageStr), pageHeight - 10);
    }
  } else {
    // Row/Block-Boundary-Aware Multi-Page Canvas Slicing Engine
    const pageCanvasHeight = Math.floor(usableHeight / renderRatio);
    const activeBounds = clonedAtomicBounds.length > 0 && clonedMeasureHeight > 0
      ? clonedAtomicBounds
      : liveAtomicBounds;
    const activeForced = clonedForcedBreaks.length > 0 && clonedMeasureHeight > 0
      ? clonedForcedBreaks
      : liveForcedBreaks;
    const activeHeadings = clonedHeadingBounds.length > 0 && clonedMeasureHeight > 0
      ? clonedHeadingBounds
      : liveHeadingBounds;
    const refDomHeight = clonedMeasureHeight > 0
      ? clonedMeasureHeight
      : (preMeasureRect.height > 0 ? preMeasureRect.height : canvas.height / scale);
    const domToCanvasY = refDomHeight > 0 ? canvas.height / refDomHeight : scale;

    const scaledBounds: ElementVerticalBound[] = activeBounds.map((b) => ({
      top: b.top * domToCanvasY,
      bottom: b.bottom * domToCanvasY,
    }));
    const scaledForced = activeForced.map((y) => y * domToCanvasY);
    const scaledHeadings: ElementVerticalBound[] = activeHeadings.map((b) => ({
      top: b.top * domToCanvasY,
      bottom: b.bottom * domToCanvasY,
    }));

    const slices = computeSafePageSlices({
      totalHeightPx: canvas.height,
      pageHeightPx: pageCanvasHeight,
      atomicBounds: scaledBounds,
      forcedBreaksPx: scaledForced,
      headingBounds: scaledHeadings,
      safetyPaddingPx: Math.max(4, Math.round(scale * 2)),
    });

    slices.forEach((slice, pageIndex) => {
      if (pageIndex > 0) {
        doc.addPage();
      }

      const sliceCanvas = document.createElement('canvas');
      sliceCanvas.width = canvas.width;
      sliceCanvas.height = slice.height;

      const sCtx = sliceCanvas.getContext('2d');
      if (sCtx) {
        sCtx.fillStyle = '#ffffff';
        sCtx.fillRect(0, 0, sliceCanvas.width, slice.height);
        sCtx.drawImage(
          canvas,
          0,
          slice.startY,
          canvas.width,
          slice.height,
          0,
          0,
          canvas.width,
          slice.height
        );
      }

      const sliceImgData = sliceCanvas.toDataURL('image/jpeg', 0.90);
      const sliceRenderHeight = slice.height * renderRatio;

      doc.addImage(sliceImgData, 'JPEG', margin, margin, usableWidth, sliceRenderHeight);

      // Subtle margin footer with page number so multi-page Crystal exports are traceable
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(7);
      doc.setTextColor(148, 163, 184);
      const pageStr = `${companyName} • Page ${pageIndex + 1} of ${slices.length}`;
      doc.text(pageStr, pageWidth - margin - doc.getTextWidth(pageStr), pageHeight - 10);
    });
  }

  const finalFilename = sanitizeFilename(
    filename || `${title.replace(/\s+/g, '_')}_${new Date().toISOString().split('T')[0]}.pdf`
  );

  doc.save(finalFilename.endsWith('.pdf') ? finalFilename : `${finalFilename}.pdf`);
}

/**
 * Universal Unified PDF Export Helper
 */
export async function exportReportToPDF(options: PDFTableExportOptions): Promise<void> {
  return exportTableToPDF(options);
}

export interface PDFDossierExportOptions {
  profile: any;
  filename?: string;
  showBankDetails?: boolean;
  showSignatures?: boolean;
  companyName?: string;
}

/**
 * Native Vector PDF Generator for Crystal Reports Employee Dossier
 * 100% reliable, zero-rasterization, high-fidelity Crystal Report formatting with institutional sign-off bands.
 */
export function exportDossierToPDF(options: PDFDossierExportOptions): void {
  const {
    profile: p,
    filename,
    showBankDetails = true,
    showSignatures = true,
    companyName = p?.companyName || 'Continental Plastic Industries (Pvt) Ltd.',
  } = options;

  if (!p) return;

  const doc = new jsPDF({
    orientation: 'portrait',
    unit: 'pt',
    format: 'a4',
  });

  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const margin = 24;
  const contentWidth = pageWidth - margin * 2;
  let currentY = margin;

  const calculateTenure = (joiningDateStr?: string) => {
    if (!joiningDateStr) return 'N/A';
    const jDate = new Date(joiningDateStr);
    const now = new Date();
    if (isNaN(jDate.getTime())) return joiningDateStr;
    const diffMonths = (now.getFullYear() - jDate.getFullYear()) * 12 + (now.getMonth() - jDate.getMonth());
    const years = Math.floor(diffMonths / 12);
    const months = diffMonths % 12;
    if (years === 0) return `${months} Months`;
    return `${years} Years${months > 0 ? `, ${months} Mos` : ''}`;
  };

  const calculateAge = (dobStr?: string) => {
    if (!dobStr) return 'N/A';
    const bDate = new Date(dobStr);
    const now = new Date();
    if (isNaN(bDate.getTime())) return dobStr;
    let age = now.getFullYear() - bDate.getFullYear();
    const m = now.getMonth() - bDate.getMonth();
    if (m < 0 || (m === 0 && now.getDate() < bDate.getDate())) age--;
    return `${age} Yrs`;
  };

  const primaryCnic = p.identityDocuments?.find((d: any) => d.documentType === 'CNIC') || p.identityDocuments?.[0];
  const primaryBank = p.bankAccounts?.find((b: any) => b.isPrimary) || p.bankAccounts?.[0];
  const primaryTax = p.taxInfo?.[0];
  const primaryEobi = p.eobi?.[0];
  const primaryPessi = p.pessi?.[0];
  const currentAddress = p.addresses?.find((a: any) => a.addressType === 'Current' || a.isCurrent);
  const permanentAddress = p.addresses?.find((a: any) => a.addressType === 'Permanent');
  const emergencyContact = p.emergencyContacts?.find((e: any) => e.isPrimary) || p.emergencyContacts?.[0];

  // 1. Crystal Header Banner
  doc.setFillColor(15, 23, 42); // slate-900
  doc.rect(margin, currentY, contentWidth, 38, 'F');

  doc.setFillColor(79, 70, 229); // indigo-600 accent
  doc.rect(margin, currentY + 36, contentWidth, 2, 'F');

  // CPI Monogram
  doc.setFillColor(49, 46, 129); // indigo-900
  doc.roundedRect(margin + 6, currentY + 6, 26, 26, 3, 3, 'F');
  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10);
  doc.text('CPI', margin + 11, currentY + 23);

  // Corporate Name & Subtitle
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  doc.text(companyName.toUpperCase(), margin + 38, currentY + 16);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(6.5);
  doc.setTextColor(199, 210, 254);
  doc.text('ENTERPRISE HUMAN RESOURCE DIRECTORATE • PERSONNEL MASTER FOUNDATION', margin + 38, currentY + 27);

  // Document Control Box (Top Right)
  const docRefBoxW = 120;
  const docRefBoxX = pageWidth - margin - docRefBoxW - 6;
  doc.setFillColor(30, 41, 59);
  doc.roundedRect(docRefBoxX, currentY + 4, docRefBoxW, 30, 2, 2, 'F');

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(6);
  doc.setTextColor(244, 63, 94); // rose-400
  doc.text('STRICTLY CONFIDENTIAL', docRefBoxX + 6, currentY + 14);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(5.5);
  doc.setTextColor(226, 232, 240);
  doc.text('DOC FORM: HR-DOS-01 (v2.4)', docRefBoxX + 6, currentY + 22);
  doc.text(`DATE: ${formatDate(new Date())}`, docRefBoxX + 6, currentY + 29);

  currentY += 44;

  // Title Strip
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9.5);
  doc.setTextColor(15, 23, 42);
  doc.text('OFFICIAL EMPLOYEE DOSSIER & COMPREHENSIVE SERVICE RECORD', margin, currentY);
  currentY += 10;

  // 2. Hero Card & Biometric Photo Box
  const heroH = 78;
  doc.setFillColor(248, 250, 252);
  doc.setDrawColor(203, 213, 225);
  doc.roundedRect(margin, currentY, contentWidth, heroH, 3, 3, 'FD');

  // Photo Box (Left)
  const photoW = 48;
  const photoH = 66;
  const photoX = margin + 6;
  const photoY = currentY + 6;
  doc.setFillColor(255, 255, 255);
  doc.setDrawColor(203, 213, 225);
  doc.roundedRect(photoX, photoY, photoW, photoH, 2, 2, 'FD');

  let photoRendered = false;
  if (p.profilePhotoUrl && typeof p.profilePhotoUrl === 'string' && (p.profilePhotoUrl.startsWith('data:image') || p.profilePhotoUrl.startsWith('http'))) {
    try {
      doc.addImage(p.profilePhotoUrl, 'JPEG', photoX + 2, photoY + 2, photoW - 4, photoH - 4);
      photoRendered = true;
    } catch {
      // Fallback
    }
  }

  if (!photoRendered) {
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(6.5);
    doc.setTextColor(148, 163, 184);
    doc.text('AFFIX PHOTO', photoX + 4, photoY + 26);
    doc.setFontSize(6);
    doc.setTextColor(100, 116, 139);
    doc.text('35mm x 45mm', photoX + 5, photoY + 36);

    doc.setFillColor(238, 242, 255); // indigo-50
    doc.roundedRect(photoX + 4, photoY + 44, photoW - 8, 12, 2, 2, 'F');
    doc.setTextColor(67, 56, 202); // indigo-700
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(6.5);
    doc.text(p.employeeId || 'ID', photoX + 8, photoY + 52);
  }

  // Particulars Details (Right of Photo)
  const infoX = margin + 60;

  // Line 1: Employee Full Name
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(12);
  doc.setTextColor(15, 23, 42);
  const empName = (p.fullName || 'Employee Name').toUpperCase();
  doc.text(empName, infoX, currentY + 16);

  // Line 2: Badge Pills (Employee Code, Status, Overtime) - Rendered cleanly without overlapping!
  let badgeX = infoX;
  const badgeY = currentY + 23;

  // 1. Code Badge
  const codeText = p.employeeId || 'N/A';
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7);
  const codeW = doc.getTextWidth(codeText) + 12;
  doc.setFillColor(49, 46, 129); // indigo-900
  doc.roundedRect(badgeX, badgeY, codeW, 11, 2, 2, 'F');
  doc.setTextColor(255, 255, 255);
  doc.text(codeText, badgeX + 6, badgeY + 8);
  badgeX += codeW + 4;

  // 2. Status Badge
  const statusText = (p.employmentStatus || 'ACTIVE').toUpperCase();
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(6.5);
  const statusW = doc.getTextWidth(statusText) + 12;
  const isStatusGood = statusText === 'CONFIRMED' || statusText === 'ACTIVE';
  doc.setFillColor(isStatusGood ? 209 : 254, isStatusGood ? 250 : 243, isStatusGood ? 229 : 199);
  doc.roundedRect(badgeX, badgeY, statusW, 11, 2, 2, 'F');
  doc.setTextColor(isStatusGood ? 6 : 146, isStatusGood ? 95 : 64, isStatusGood ? 70 : 14);
  doc.text(statusText, badgeX + 6, badgeY + 8);
  badgeX += statusW + 4;

  // 3. Overtime Badge
  const otText = p.isOvertimeEligible ? 'Overtime Entitled' : 'No Overtime (Excluded)';
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(6.5);
  const otW = doc.getTextWidth(otText) + 12;
  doc.setFillColor(241, 245, 249);
  doc.roundedRect(badgeX, badgeY, otW, 11, 2, 2, 'F');
  doc.setTextColor(71, 85, 105);
  doc.text(otText, badgeX + 6, badgeY + 8);

  // Line 3: Designation & Department
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8);
  doc.setTextColor(49, 46, 129); // indigo-900
  const desigLine = `${p.designationName || 'Staff'} • ${p.departmentName || 'Department'}${p.sectionName ? ' (' + p.sectionName + ')' : ''}`;
  doc.text(desigLine, infoX, currentY + 45);

  // Line 4: Two-tier 4-column ledger (Location, Joining, Tenure, Grade)
  const ledgerY = currentY + 52;
  doc.setDrawColor(226, 232, 240);
  doc.line(infoX, ledgerY - 2, pageWidth - margin - 8, ledgerY - 2);

  const kpis = [
    { label: 'LOCATION / PLANT', val: p.locationName || 'Main Plant' },
    { label: 'JOINING DATE', val: formatDate(p.joiningDate, 'N/A') },
    { label: 'SERVICE TENURE', val: calculateTenure(p.joiningDate), highlight: true },
    { label: 'GRADE / LEVEL', val: p.gradeName || 'Standard' },
  ];

  const kpiW = (pageWidth - margin - 8 - infoX) / 4;
  kpis.forEach((kpi, idx) => {
    const kX = infoX + idx * kpiW;
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(5.5);
    doc.setTextColor(148, 163, 184);
    doc.text(kpi.label, kX, ledgerY + 7);

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7.5);
    doc.setTextColor(kpi.highlight ? 49 : 15, kpi.highlight ? 46 : 23, kpi.highlight ? 129 : 42);
    doc.text(kpi.val, kX, ledgerY + 17);
  });

  currentY += heroH + 6;

  // Helper Band Drawer with Two-Tier Cells (Labels on top, Values below)
  const drawBand = (bandNum: string, title: string, category: string, rows: Array<Array<{ label: string; value: string; bold?: boolean; isHighlight?: boolean }>>) => {
    const bandHeaderH = 12;
    const cellRowH = 18;
    const bandBodyH = rows.length * cellRowH + 4;
    const bandTotalH = bandHeaderH + bandBodyH;

    // Header bar
    doc.setFillColor(15, 23, 42); // slate-900
    doc.roundedRect(margin, currentY, contentWidth, bandHeaderH, 2, 2, 'F');

    // Bottom accent line
    doc.setFillColor(79, 70, 229);
    doc.rect(margin, currentY + bandHeaderH - 1.5, contentWidth, 1.5, 'F');

    // Title text
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7);
    doc.setTextColor(255, 255, 255);
    doc.text(`${bandNum}. ${title.toUpperCase()}`, margin + 8, currentY + 8.5);

    // Right category badge
    if (category) {
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(5.5);
      doc.setTextColor(199, 210, 254);
      doc.text(category.toUpperCase(), pageWidth - margin - 8 - doc.getTextWidth(category.toUpperCase()), currentY + 8.5);
    }

    // Body container
    doc.setFillColor(255, 255, 255);
    doc.setDrawColor(226, 232, 240);
    doc.roundedRect(margin, currentY + bandHeaderH, contentWidth, bandBodyH, 0, 0, 'FD');

    let rowY = currentY + bandHeaderH + 4;
    rows.forEach((r, rIdx) => {
      const colW = contentWidth / r.length;
      r.forEach((cell, cIdx) => {
        const cellX = margin + 8 + cIdx * colW;

        // Label (Top Line)
        doc.setFont('helvetica', 'normal');
        doc.setFontSize(5.5);
        doc.setTextColor(100, 116, 139);
        doc.text(cell.label.toUpperCase(), cellX, rowY + 5);

        // Value (Bottom Line)
        doc.setFont('helvetica', cell.bold ? 'bold' : 'normal');
        doc.setFontSize(7.5);
        doc.setTextColor(cell.isHighlight ? 49 : 15, cell.isHighlight ? 46 : 23, cell.isHighlight ? 129 : 42);

        let valText = cell.value || 'N/A';
        const maxValW = colW - 14;
        if (doc.getTextWidth(valText) > maxValW) {
          while (doc.getTextWidth(valText + '...') > maxValW && valText.length > 4) {
            valText = valText.substring(0, valText.length - 1);
          }
          valText += '...';
        }
        doc.text(valText, cellX, rowY + 14);
      });

      rowY += cellRowH;
      if (rIdx < rows.length - 1) {
        doc.setDrawColor(241, 245, 249);
        doc.line(margin + 6, rowY - 1, pageWidth - margin - 6, rowY - 1);
      }
    });

    currentY += bandTotalH + 4;
  };

  // Band 1: Placement & Reporting Line
  const attWebIn = (p.attendanceSettings?.webInAllowed ?? p.webInAllowed) === false ? 'Blocked' : 'Allowed';
  const attWebOut = (p.attendanceSettings?.webOutAllowed ?? p.webOutAllowed) === false ? 'Blocked' : 'Allowed';
  const attMobileGps = (p.attendanceSettings?.mobileInAllowed ?? p.mobileInAllowed) === true ? 'Allowed' : 'Restricted';
  const attMachineId = p.attendanceSettings?.attendanceMachineId || p.attendanceMachineId || 'N/A';

  drawBand('1', 'Current Career Placement & Organizational Hierarchy', 'Assignment Master', [
    [
      { label: 'Position Slot', value: p.positionTitle || 'Unassigned' },
      { label: 'Cost Centre', value: p.costCentreName || 'Corporate' },
      { label: 'Assigned Work Shift', value: p.shiftName || 'Standard Shift' },
    ],
    [
      { label: 'Employment Type', value: p.employmentTypeName || 'Permanent' },
      { label: 'Confirmation Date', value: p.confirmationDate || 'N/A' },
      { label: 'Reporting Line Manager', value: p.reportingManagerName ? `${p.reportingManagerName} (${p.reportingManagerEmployeeId || ''})` : 'Direct to Executive Board / CEO', bold: true, isHighlight: true },
    ],
    [
      { label: 'Web Check-In Allowed', value: attWebIn, bold: true },
      { label: 'Web Check-Out Allowed', value: attWebOut, bold: true },
      { label: 'Mobile GPS Punch Allowed', value: attMobileGps, bold: true },
      { label: 'Biometric Machine ID', value: String(attMachineId), bold: true, isHighlight: attMachineId !== 'N/A' },
    ],
  ]);

  // Band 2: Personal Profile & Demographics
  drawBand('2', 'Personal Demographics & Family Background', 'Biographical Ledger', [
    [
      { label: 'Father / Husband Name', value: p.fatherName || 'N/A', bold: true },
      { label: 'Date of Birth & Age', value: `${formatDate(p.dateOfBirth, 'N/A')} (${calculateAge(p.dateOfBirth)})` },
      { label: 'Gender & Marital Status', value: `${p.gender || 'N/A'} • ${p.maritalStatus || 'Single'}` },
      { label: 'Blood Group', value: p.bloodGroup || 'Not Specified', bold: true, isHighlight: !p.bloodGroup },
    ],
    [
      { label: 'Nationality', value: p.nationality || 'Pakistani' },
      { label: 'Religion', value: p.religion || 'Islam' },
      { label: 'Domicile / City', value: p.domicileCity || 'N/A' },
      { label: 'Identification Mark', value: p.identificationMark || 'None Recorded' },
    ],
  ]);

  // Band 3: Statutory & National Identity Documents
  drawBand('3', 'Statutory Compliance & National Identifiers', 'Regulatory Verification', [
    [
      { label: 'CNIC / National Identity Card', value: `${primaryCnic?.documentNumber || 'No CNIC Recorded'} [${primaryCnic?.verificationStatus || 'Verified'}]`, bold: true, isHighlight: true },
      { label: 'NTN / Federal Tax Number', value: primaryTax?.ntn || 'N/A' },
    ],
    [
      { label: 'EOBI Pension Registration', value: `${primaryEobi?.eobiRegistrationNumber || 'N/A'} (${primaryEobi?.eobiStatus || 'Active'})` },
      { label: 'PESSI Social Security Registration', value: `${primaryPessi?.pessiRegistrationNumber || 'N/A'} (${primaryPessi?.status || 'Active'})` },
    ],
  ]);

  // Band 4: Contact Information & Residential Addresses
  const curAddrStr = currentAddress
    ? `${currentAddress.addressLine1}${currentAddress.city ? ', ' + currentAddress.city : ''}${currentAddress.province ? ', ' + currentAddress.province : ''}`
    : 'No residential address recorded';
  const permAddrStr = permanentAddress
    ? `${permanentAddress.addressLine1}${permanentAddress.city ? ', ' + permanentAddress.city : ''}${permanentAddress.province ? ', ' + permanentAddress.province : ''}`
    : currentAddress ? 'Same as Current Address' : 'No permanent address recorded';

  drawBand('4', 'Contacts & Residential Addresses', 'Communications Registry', [
    [
      { label: 'Primary Mobile Number', value: p.mobileNumber || 'N/A', bold: true },
      { label: 'Official Corporate Email', value: p.officialEmail || 'N/A' },
      { label: 'Personal Email Address', value: p.personalEmail || 'N/A' },
    ],
    [
      { label: 'Current Residential Address', value: curAddrStr },
      { label: 'Permanent Domicile Address', value: permAddrStr },
    ],
  ]);

  // Band 5: Emergency Contact Details
  const emgName = emergencyContact?.contactName || 'No emergency contact registered';
  const emgRel = emergencyContact?.relationship || 'Next of Kin';
  const emgMob = emergencyContact?.mobile || 'N/A';
  drawBand('5', 'Primary Emergency Contact & Life Support', 'Safety Master', [
    [
      { label: 'Contact Person Name', value: emgName, bold: true },
      { label: 'Relationship to Employee', value: emgRel },
      { label: 'Emergency Contact Mobile', value: emgMob, bold: true, isHighlight: true },
    ],
  ]);

  // Band 6: Banking & Salary Disbursement
  if (showBankDetails) {
    const payMethodStr = p.salaryPaymentMethod === 'CASH' ? 'Cash in Hand' : p.salaryPaymentMethod === 'CROSS_CHEQUE' ? 'Cross Cheque' : 'Bank Transfer';
    drawBand('6', 'Banking Credentials & Payroll Disbursement', 'Treasury & Accounts', [
      [
        { label: 'Disbursement Method', value: payMethodStr, bold: true },
        { label: 'Primary Bank Title', value: primaryBank?.bankName || 'Askari Bank Limited' },
        { label: 'Account Title Name', value: primaryBank?.accountTitle || p.fullName || 'N/A' },
      ],
      [
        { label: 'Account Number', value: primaryBank?.accountNumber || '0000000000', bold: true },
        { label: 'Bank IBAN Identifier', value: primaryBank?.iban || 'N/A' },
        { label: 'Branch Code / Name', value: primaryBank?.branchCode || 'Main Corporate Branch' },
      ],
    ]);
  }

  // Band 7: Institutional Signatures & Attestation Boxes
  if (showSignatures) {
    const sigBoxW = (contentWidth - 18) / 4;
    const sigBoxH = 42;

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(6.5);
    doc.setTextColor(71, 85, 105);
    doc.text('7. INSTITUTIONAL ATTESTATION & FORMAL SIGN-OFF LEDGER', margin, currentY + 5);
    currentY += 8;

    const sigs = [
      { title: 'Employee Declaration', role: 'Attested & Verified', subtitle: 'Signature & Date' },
      { title: 'Prepared By', role: 'Personnel Operations', subtitle: 'HR Officer Signature' },
      { title: 'Verified By', role: 'HR Compliance / HOD', subtitle: 'Manager HR Signature' },
      { title: 'Final Approval', role: 'Institutional Authorization', subtitle: 'GM / Director Signature' },
    ];

    sigs.forEach((sig, idx) => {
      const boxX = margin + idx * (sigBoxW + 6);
      doc.setFillColor(248, 250, 252);
      doc.setDrawColor(203, 213, 225);
      doc.roundedRect(boxX, currentY, sigBoxW, sigBoxH, 2, 2, 'FD');

      doc.setFont('helvetica', 'bold');
      doc.setFontSize(6);
      doc.setTextColor(15, 23, 42);
      doc.text(sig.title.toUpperCase(), boxX + 6, currentY + 9);

      doc.setFont('helvetica', 'normal');
      doc.setFontSize(5);
      doc.setTextColor(100, 116, 139);
      doc.text(sig.role, boxX + 6, currentY + 17);

      doc.setDrawColor(148, 163, 184);
      doc.line(boxX + 6, currentY + sigBoxH - 11, boxX + sigBoxW - 6, currentY + sigBoxH - 11);

      doc.setFontSize(5);
      doc.text(sig.subtitle, boxX + 8, currentY + sigBoxH - 4);
    });

    currentY += sigBoxH + 6;
  }

  // Footer Line
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(6);
  doc.setTextColor(148, 163, 184);
  const footerLeft = `Ref: CPI-HR-DOS-${p.employeeId || 'RECORD'} • Generated: ${new Date().toLocaleString()}`;
  doc.text(footerLeft, margin, pageHeight - 12);

  const footerRight = `System: HRMS Enterprise Edition • Page 1 of 1`;
  doc.text(footerRight, pageWidth - margin - doc.getTextWidth(footerRight), pageHeight - 12);

  const outFilename = sanitizeFilename(
    filename || `Employee_Dossier_${p.employeeId || 'Record'}_${(p.fullName || 'Employee').replace(/\s+/g, '_')}.pdf`
  );

  doc.save(outFilename.endsWith('.pdf') ? outFilename : `${outFilename}.pdf`);
}

export interface PDFLoanRecoveryLedgerItem {
  id: string;
  itemType: 'LOAN' | 'ADVANCE' | string;
  instrumentName: string;
  referenceNumber: string;
  employeeCode: string;
  employeeName: string;
  departmentName: string;
  designationName: string;
  disbursementDate: string;
  disbursedAmount: number;
  paidInstallments: number;
  totalInstallments: number;
  totalRecovered: number;
  currentMonthDeduction: number;
  outstandingBalance: number;
  status: string;
}

export interface PDFLoanRecoveryLedgerOptions {
  companyName?: string;
  companyCode?: string;
  period?: string;
  scopeType?: string;
  statusFilter?: string;
  items: PDFLoanRecoveryLedgerItem[];
  summary: {
    totalAccounts: number;
    activeCount: number;
    settledCount: number;
    totalDisbursed: number;
    totalRecovered: number;
    totalOutstanding: number;
    totalCurrentMonthDeductions: number;
    recoveryRate: number;
  };
  showKpiBand?: boolean;
  showSignatures?: boolean;
  generatedBy?: string;
  filename?: string;
}

/**
 * Native Vector Landscape PDF Generator for HR-LON-02
 * Staff Loan & Salary Advance Recovery Ledger.
 * Guarantees crisp typography, repeated column headers across pages,
 * zero row-level horizontal slicing, and an intact 4-tier sign-off ledger.
 */
export function exportLoanRecoveryLedgerToPDF(options: PDFLoanRecoveryLedgerOptions): void {
  const {
    companyName = 'Continental Plastic Industries (Pvt) Ltd.',
    companyCode = 'CPI',
    period = new Date().toISOString().slice(0, 7),
    scopeType = 'ALL',
    statusFilter = 'ALL',
    items = [],
    summary,
    showKpiBand = true,
    showSignatures = true,
    generatedBy = 'HR Administrator',
    filename,
  } = options;

  const doc = new jsPDF({
    orientation: 'landscape',
    unit: 'pt',
    format: 'a4',
  });

  const pageWidth = doc.internal.pageSize.getWidth(); // 841.89 pt
  const pageHeight = doc.internal.pageSize.getHeight(); // 595.28 pt
  const margin = 20;
  const contentWidth = pageWidth - margin * 2; // 801.89 pt
  let currentY = margin;

  // 1. Corporate Letterhead & Document Control Header
  doc.setDrawColor(15, 23, 42);
  doc.setLineWidth(1.4);
  doc.line(margin, currentY + 44, pageWidth - margin, currentY + 44);
  doc.setLineWidth(0.5);

  // Monogram badge
  doc.setFillColor(30, 27, 75); // indigo-950
  doc.roundedRect(margin, currentY, 28, 28, 4, 4, 'F');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9.5);
  doc.setTextColor(255, 255, 255);
  doc.text((companyCode || 'CPI').slice(0, 4).toUpperCase(), margin + 5.5, currentY + 17.5);

  // Company Title + Subtitle
  doc.setTextColor(15, 23, 42);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11.5);
  doc.text(companyName.toUpperCase(), margin + 36, currentY + 10.5);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.2);
  doc.setTextColor(71, 85, 105);
  doc.text('ENTERPRISE HUMAN RESOURCE DIRECTORATE • TREASURY & PERSONNEL RECOVERY FOUNDATION', margin + 36, currentY + 20.5);

  const scopeLabel =
    scopeType === 'LOAN' ? 'STAFF LOANS ONLY' : scopeType === 'ADVANCE' ? 'SALARY ADVANCES ONLY' : 'ALL INSTRUMENTS';
  const statusLabel = statusFilter && statusFilter !== 'ALL' ? ` • STATUS: ${statusFilter}` : '';
  const ledgerTitle = 'OFFICIAL STAFF LOAN & SALARY ADVANCE RECOVERY LEDGER';
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.8);
  doc.setTextColor(30, 27, 75);
  doc.text(ledgerTitle, margin, currentY + 37);
  const titleW = doc.getTextWidth(ledgerTitle);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.2);
  doc.setTextColor(100, 116, 139);
  doc.text(`[SCOPE: ${scopeLabel}${statusLabel} • PERIOD: ${period || 'ACTIVE'}]`, margin + titleW + 8, currentY + 37);

  // Right Document Control Box
  const boxW = 164;
  const boxX = pageWidth - margin - boxW;
  doc.setFillColor(248, 250, 252);
  doc.setDrawColor(203, 213, 225);
  doc.roundedRect(boxX, currentY, boxW, 38, 3, 3, 'FD');

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(6.8);
  doc.setTextColor(100, 116, 139);
  doc.text('DOC FORM:', boxX + 8, currentY + 11);
  doc.setFont('helvetica', 'bold');
  doc.setTextColor(15, 23, 42);
  doc.text('HR-LON-02 (v2.4)', boxX + boxW - 8 - doc.getTextWidth('HR-LON-02 (v2.4)'), currentY + 11);

  doc.setFont('helvetica', 'normal');
  doc.setTextColor(100, 116, 139);
  doc.text('CLASSIFICATION:', boxX + 8, currentY + 21);
  doc.setFont('helvetica', 'bold');
  doc.setTextColor(190, 18, 60);
  doc.text('STRICTLY CONFIDENTIAL', boxX + boxW - 8 - doc.getTextWidth('STRICTLY CONFIDENTIAL'), currentY + 21);

  const generatedStr = formatDate(new Date());
  doc.setFont('helvetica', 'normal');
  doc.setTextColor(100, 116, 139);
  doc.text('GENERATED:', boxX + 8, currentY + 31);
  doc.setTextColor(51, 65, 85);
  doc.text(generatedStr, boxX + boxW - 8 - doc.getTextWidth(generatedStr), currentY + 31);

  currentY += 50;

  // 2. Executive KPI Summary Band
  if (showKpiBand) {
    const cards = [
      {
        label: 'TOTAL ACCOUNTS',
        value: `${summary.totalAccounts} Records`,
        sub: `${summary.activeCount} Active • ${summary.settledCount} Settled`,
        fill: [248, 250, 252] as [number, number, number],
        border: [226, 232, 240] as [number, number, number],
        valColor: [15, 23, 42] as [number, number, number],
      },
      {
        label: 'TOTAL DISBURSED',
        value: formatPKR(summary.totalDisbursed),
        sub: 'Cumulative Principal',
        fill: [248, 250, 252] as [number, number, number],
        border: [226, 232, 240] as [number, number, number],
        valColor: [15, 23, 42] as [number, number, number],
      },
      {
        label: 'TOTAL RECOVERED',
        value: formatPKR(summary.totalRecovered),
        sub: 'Payroll & Bank Receipts',
        fill: [236, 253, 245] as [number, number, number],
        border: [167, 243, 208] as [number, number, number],
        valColor: [6, 78, 59] as [number, number, number],
      },
      {
        label: 'NET OUTSTANDING',
        value: formatPKR(summary.totalOutstanding),
        sub: 'Active Corporate Asset',
        fill: [255, 241, 242] as [number, number, number],
        border: [254, 205, 211] as [number, number, number],
        valColor: [136, 19, 55] as [number, number, number],
      },
      {
        label: 'MONTHLY DEMAND',
        value: formatPKR(summary.totalCurrentMonthDeductions),
        sub: `Period: ${period || 'Current'}`,
        fill: [238, 242, 255] as [number, number, number],
        border: [199, 210, 254] as [number, number, number],
        valColor: [30, 27, 75] as [number, number, number],
      },
      {
        label: 'RECOVERY RATE',
        value: `${summary.recoveryRate}%`,
        sub: 'Principal Settled Ratio',
        fill: [248, 250, 252] as [number, number, number],
        border: [226, 232, 240] as [number, number, number],
        valColor: [15, 23, 42] as [number, number, number],
      },
    ];

    const gap = 7;
    const cardW = (contentWidth - gap * (cards.length - 1)) / cards.length;
    const cardH = 34;

    cards.forEach((c, idx) => {
      const cx = margin + idx * (cardW + gap);
      doc.setFillColor(...c.fill);
      doc.setDrawColor(...c.border);
      doc.roundedRect(cx, currentY, cardW, cardH, 3, 3, 'FD');

      doc.setFont('helvetica', 'bold');
      doc.setFontSize(6);
      doc.setTextColor(100, 116, 139);
      doc.text(c.label, cx + 7, currentY + 9);

      doc.setFont('helvetica', 'bold');
      doc.setFontSize(9.2);
      doc.setTextColor(...c.valColor);
      doc.text(c.value, cx + 7, currentY + 21);

      doc.setFont('helvetica', 'normal');
      doc.setFontSize(6);
      doc.setTextColor(100, 116, 139);
      doc.text(c.sub, cx + 7, currentY + 30);
    });

    currentY += cardH + 7;
  }

  // 3. Multi-Page Vector Audit Ledger Table (AutoTable never cuts rows across page breaks)
  const bodyRows: any[] = items.map((item, idx) => {
    const tag = item.itemType === 'LOAN' ? 'LOAN' : 'ADV';
    return [
      String(idx + 1),
      item.employeeCode || 'N/A',
      item.employeeName || 'Employee',
      `${item.designationName || 'Staff'}\n${item.departmentName || 'General'}`,
      `[${tag}] ${item.instrumentName || 'Instrument'}\n${item.referenceNumber || ''}`,
      formatDate(item.disbursementDate, '—'),
      formatPKR(item.disbursedAmount),
      `${item.paidInstallments || 0} / ${item.totalInstallments || 1}`,
      formatPKR(item.totalRecovered),
      formatPKR(item.currentMonthDeduction),
      formatPKR(item.outstandingBalance),
      (item.status || 'ACTIVE').toUpperCase(),
    ];
  });

  if (items.length > 0) {
    bodyRows.push([
      {
        content: `GRAND AUDIT LEDGER TOTALS (${summary.totalAccounts} ACCOUNTS):`,
        colSpan: 6,
        styles: { halign: 'right', fontStyle: 'bold' },
      },
      formatPKR(summary.totalDisbursed),
      `${summary.recoveryRate}% RECOVERED`,
      formatPKR(summary.totalRecovered),
      formatPKR(summary.totalCurrentMonthDeductions),
      formatPKR(summary.totalOutstanding),
      'AUDITED LEDGER',
    ]);
  } else {
    bodyRows.push([
      {
        content: 'No loan or advance records matching selected criteria.',
        colSpan: 12,
        styles: { halign: 'center' },
      },
    ]);
  }

  const nowStr = new Date().toLocaleString();

  applyAutoTable(doc, {
    startY: currentY,
    head: [[
      '#',
      'EMP CODE',
      'EMPLOYEE FULL NAME',
      'DEPARTMENT & ROLE',
      'INSTRUMENT & REF',
      'DISBURSED',
      'PRINCIPAL (PKR)',
      'INSTALLMENTS',
      'RECOVERED',
      'MO. DEMAND',
      'OUTSTANDING',
      'STATUS',
    ]],
    body: bodyRows,
    margin: { left: margin, right: margin, top: margin, bottom: 26 },
    rowPageBreak: 'avoid',
    showHead: 'everyPage',
    theme: 'grid',
    styles: {
      font: 'helvetica',
      fontSize: 7,
      cellPadding: { top: 2.8, right: 3.5, bottom: 2.8, left: 3.5 },
      lineColor: [226, 232, 240],
      lineWidth: 0.4,
      valign: 'middle',
      overflow: 'linebreak',
      textColor: [30, 41, 59],
    },
    headStyles: {
      fillColor: [15, 23, 42], // slate-900
      textColor: [255, 255, 255],
      fontStyle: 'bold',
      fontSize: 6.5,
      cellPadding: { top: 4.5, right: 3.5, bottom: 4.5, left: 3.5 },
      halign: 'left',
    },
    alternateRowStyles: {
      fillColor: [248, 250, 252],
    },
    columnStyles: {
      0: { cellWidth: 22, halign: 'center' }, // #
      1: { cellWidth: 50, halign: 'center', fontStyle: 'bold', textColor: [49, 46, 129] }, // Emp Code
      2: { cellWidth: 96, halign: 'left', fontStyle: 'bold', textColor: [15, 23, 42] }, // Employee Name
      3: { cellWidth: 99, halign: 'left' }, // Dept & Role
      4: { cellWidth: 101, halign: 'left' }, // Instrument & Ref
      5: { cellWidth: 54, halign: 'center' }, // Disbursed Date
      6: { cellWidth: 64, halign: 'right', fontStyle: 'bold' }, // Principal
      7: { cellWidth: 62, halign: 'center' }, // Installments
      8: { cellWidth: 62, halign: 'right', fontStyle: 'bold', textColor: [6, 95, 70] }, // Recovered
      9: { cellWidth: 62, halign: 'right', fontStyle: 'bold', textColor: [49, 46, 129] }, // Mo. Demand
      10: { cellWidth: 70, halign: 'right', fontStyle: 'bold', textColor: [159, 18, 57] }, // Outstanding
      11: { cellWidth: 59.89, halign: 'center', fontStyle: 'bold' }, // Status (sum = 801.89)
    },
    didParseCell: (dataCell: any) => {
      if (dataCell.section === 'head') {
        if (dataCell.column.index === 0 || dataCell.column.index === 5 || dataCell.column.index === 7 || dataCell.column.index === 11) {
          dataCell.cell.styles.halign = 'center';
        } else if (dataCell.column.index === 6 || dataCell.column.index === 8 || dataCell.column.index === 9 || dataCell.column.index === 10) {
          dataCell.cell.styles.halign = 'right';
        }
        if (dataCell.column.index === 8) dataCell.cell.styles.textColor = [110, 231, 183];
        if (dataCell.column.index === 9) dataCell.cell.styles.textColor = [199, 210, 254];
        if (dataCell.column.index === 10) dataCell.cell.styles.textColor = [253, 164, 175];
      }

      if (dataCell.section === 'body' && items.length > 0 && dataCell.row.index === bodyRows.length - 1) {
        dataCell.cell.styles.fillColor = [226, 232, 240];
        dataCell.cell.styles.textColor = [15, 23, 42];
        dataCell.cell.styles.fontStyle = 'bold';
        dataCell.cell.styles.fontSize = 7.4;
        if (dataCell.column.index === 8) dataCell.cell.styles.textColor = [6, 78, 59];
        if (dataCell.column.index === 9) dataCell.cell.styles.textColor = [30, 27, 75];
        if (dataCell.column.index === 10) dataCell.cell.styles.textColor = [136, 19, 55];
      }
    },
    didDrawPage: () => {
      const footerY = pageHeight - 13;
      doc.setDrawColor(226, 232, 240);
      doc.setLineWidth(0.5);
      doc.line(margin, footerY - 8, pageWidth - margin, footerY - 8);

      doc.setFont('helvetica', 'normal');
      doc.setFontSize(6.8);
      doc.setTextColor(148, 163, 184);
      doc.text('System: HRMS Enterprise Edition (Crystal Loan Ledger Engine)', margin, footerY);
      const refText = 'Ref: CPI-HR-LON-02';
      doc.text(refText, pageWidth / 2 - doc.getTextWidth(refText) / 2, footerY);
    },
  });

  // 4. Institutional Attestation & Formal Sign-Off Ledger (kept strictly intact together on final page)
  if (showSignatures) {
    const lastTableY = (doc as any).lastAutoTable?.finalY ?? currentY + 40;
    const sigSectionHeight = 64;
    let sigY = lastTableY + 10;

    if (sigY + sigSectionHeight > pageHeight - 24) {
      doc.addPage();
      sigY = margin + 4;
      const footerY = pageHeight - 13;
      doc.setDrawColor(226, 232, 240);
      doc.setLineWidth(0.5);
      doc.line(margin, footerY - 8, pageWidth - margin, footerY - 8);
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(6.8);
      doc.setTextColor(148, 163, 184);
      doc.text('System: HRMS Enterprise Edition (Crystal Loan Ledger Engine)', margin, footerY);
      const refText = 'Ref: CPI-HR-LON-02';
      doc.text(refText, pageWidth / 2 - doc.getTextWidth(refText) / 2, footerY);
    }

    doc.setDrawColor(15, 23, 42);
    doc.setLineWidth(1.2);
    doc.line(margin, sigY, pageWidth - margin, sigY);
    doc.setLineWidth(0.5);

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7);
    doc.setTextColor(71, 85, 105);
    doc.text('INSTITUTIONAL ATTESTATION & FORMAL FINANCIAL SIGN-OFF LEDGER', margin, sigY + 10);

    const rightTag = 'DOCUMENT FORM: HR-LON-02 • CLASSIFICATION: STRICTLY CONFIDENTIAL';
    doc.setFontSize(6.6);
    doc.text(rightTag, pageWidth - margin - doc.getTextWidth(rightTag), sigY + 10);

    const boxes = [
      { title: 'PREPARED BY', role: 'Staff Loans & Amortization Specialist', line: 'Loan Officer Signature & Date' },
      { title: 'CHECKED BY', role: 'Corporate Treasury & Disbursement Officer', line: 'Treasury Accountant Signature' },
      { title: 'VERIFIED BY', role: 'Manager Finance & Internal Audit', line: 'Finance Manager Signature' },
      { title: 'INSTITUTIONAL APPROVAL', role: 'Director / GM Operations', line: 'Executive Authority Signature' },
    ];

    const boxGap = 10;
    const sigBoxW = (contentWidth - boxGap * 3) / 4;
    const sigBoxH = 44;
    const boxStartY = sigY + 15;

    boxes.forEach((b, idx) => {
      const bx = margin + idx * (sigBoxW + boxGap);
      doc.setFillColor(248, 250, 252);
      doc.setDrawColor(203, 213, 225);
      doc.roundedRect(bx, boxStartY, sigBoxW, sigBoxH, 3, 3, 'FD');

      doc.setFont('helvetica', 'bold');
      doc.setFontSize(7);
      doc.setTextColor(30, 41, 59);
      doc.text(b.title, bx + 8, boxStartY + 10);

      doc.setFont('helvetica', 'normal');
      doc.setFontSize(6);
      doc.setTextColor(100, 116, 139);
      doc.text(b.role, bx + 8, boxStartY + 18);

      doc.setDrawColor(148, 163, 184);
      doc.line(bx + 8, boxStartY + sigBoxH - 12, bx + sigBoxW - 8, boxStartY + sigBoxH - 12);

      doc.setFontSize(6.2);
      doc.setTextColor(71, 85, 105);
      doc.text(b.line, bx + sigBoxW / 2 - doc.getTextWidth(b.line) / 2, boxStartY + sigBoxH - 4);
    });
  }

  // 5. Second Pass: Exact "Page X of Y" + Printed By Footer on every page
  const totalPages = doc.getNumberOfPages();
  for (let i = 1; i <= totalPages; i++) {
    doc.setPage(i);
    const footerY = pageHeight - 13;
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(6.8);
    doc.setTextColor(148, 163, 184);
    const rightStr = `Printed: ${nowStr} by ${generatedBy}   |   Page ${i} of ${totalPages}`;
    doc.text(rightStr, pageWidth - margin - doc.getTextWidth(rightStr), footerY);
  }

  const outFilename = sanitizeFilename(
    filename || `CPI_Loan_Advance_Recovery_Ledger_${period || new Date().toISOString().split('T')[0]}.pdf`
  );
  doc.save(outFilename.endsWith('.pdf') ? outFilename : `${outFilename}.pdf`);
}

export interface YearlyTaxPDFRow {
  serialNumber: number;
  employeeCode: string;
  fullName: string;
  station: string;
  department: string;
  group: string;
  designation: string;
  months: Record<
    'jul' | 'aug' | 'sep' | 'oct' | 'nov' | 'dec' | 'jan' | 'feb' | 'mar' | 'apr' | 'may' | 'jun',
    number
  >;
  totalTax: number;
}

export interface YearlyTaxPDFOptions {
  companyName: string;
  companyCode?: string;
  fiscalLabel: string;
  startDate: string;
  endDate: string;
  includeDraft: boolean;
  rows: YearlyTaxPDFRow[];
  grandTotals: YearlyTaxPDFRow['months'];
  grandTotalTax: number;
  showKpiBand?: boolean;
  showSignatures?: boolean;
  generatedBy?: string;
  filename?: string;
}

const YEARLY_TAX_PDF_MONTH_KEYS: Array<{
  key: keyof YearlyTaxPDFRow['months'];
  label: string;
}> = [
  { key: 'jul', label: 'July' },
  { key: 'aug', label: 'Aug' },
  { key: 'sep', label: 'Sep' },
  { key: 'oct', label: 'Oct' },
  { key: 'nov', label: 'Nov' },
  { key: 'dec', label: 'Dec' },
  { key: 'jan', label: 'Jan' },
  { key: 'feb', label: 'Feb' },
  { key: 'mar', label: 'March' },
  { key: 'apr', label: 'April' },
  { key: 'may', label: 'May' },
  { key: 'jun', label: 'June' },
];

function formatCrystalTaxAmt(val: number): string {
  const rounded = Math.round(Number(val || 0));
  if (rounded === 0) return '0';
  return rounded.toLocaleString('en-US');
}

/**
 * Native Vector PDF Generator for Employee Yearly Tax Report (HR-TAX-01)
 * Styled identically to project Crystal Reports (helvetica typography, corporate header badge, control box, KPI band, slate-900 ledger table & signature blocks).
 */
export function exportYearlyTaxToPDF(options: YearlyTaxPDFOptions): void {
  const {
    companyName,
    companyCode = 'CPI',
    fiscalLabel,
    startDate,
    endDate,
    includeDraft,
    rows,
    grandTotals,
    grandTotalTax,
    showKpiBand = true,
    showSignatures = true,
    generatedBy = 'HR Administrator',
    filename,
  } = options;

  const doc = new jsPDF({
    orientation: 'landscape',
    unit: 'pt',
    format: 'a4',
    compress: true,
  });

  const pageWidth = doc.internal.pageSize.getWidth(); // 841.89 pt
  const pageHeight = doc.internal.pageSize.getHeight(); // 595.28 pt
  const margin = 20;
  const contentWidth = pageWidth - margin * 2; // 801.89 pt

  let currentY = margin;

  // 1. Corporate Crystal Header Band
  doc.setDrawColor(15, 23, 42);
  doc.setLineWidth(1.6);
  doc.line(margin, currentY + 42, pageWidth - margin, currentY + 42);

  // Indigo corporate badge
  doc.setFillColor(30, 27, 75); // indigo-950
  doc.roundedRect(margin, currentY, 28, 28, 4, 4, 'F');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9.5);
  doc.setTextColor(255, 255, 255);
  doc.text((companyCode || 'CPI').slice(0, 4).toUpperCase(), margin + 5.5, currentY + 17.5);

  // Company Title + Directorate Subtitle
  doc.setTextColor(15, 23, 42);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11.5);
  doc.text((companyName || 'CONTINENTAL PLASTIC INDUSTRIES (PVT) LTD.').toUpperCase(), margin + 36, currentY + 10.5);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.2);
  doc.setTextColor(71, 85, 105);
  doc.text('ENTERPRISE HUMAN RESOURCE DIRECTORATE • TAXATION & STATUTORY PAYROLL FOUNDATION', margin + 36, currentY + 20.5);

  // Report Title + Scope
  const reportTitle = 'YEARLY TAX REPORT';
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.8);
  doc.setTextColor(30, 27, 75);
  doc.text(reportTitle, margin, currentY + 37);
  const titleW = doc.getTextWidth(reportTitle);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.2);
  doc.setTextColor(100, 116, 139);
  const scopeStr = `[FISCAL YEAR: ${fiscalLabel} • ${formatDate(startDate)} TO ${formatDate(endDate)}${includeDraft ? ' • INCL. DRAFT BATCHES' : ''}]`;
  doc.text(scopeStr, margin + titleW + 8, currentY + 37);

  // Right Document Control Box
  const boxW = 164;
  const boxX = pageWidth - margin - boxW;
  doc.setFillColor(248, 250, 252);
  doc.setDrawColor(203, 213, 225);
  doc.setLineWidth(0.5);
  doc.roundedRect(boxX, currentY, boxW, 38, 3, 3, 'FD');

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(6.8);
  doc.setTextColor(100, 116, 139);
  doc.text('DOC FORM:', boxX + 8, currentY + 11);
  doc.setFont('helvetica', 'bold');
  doc.setTextColor(15, 23, 42);
  doc.text('HR-TAX-01 (v1.0)', boxX + boxW - 8 - doc.getTextWidth('HR-TAX-01 (v1.0)'), currentY + 11);

  doc.setFont('helvetica', 'normal');
  doc.setTextColor(100, 116, 139);
  doc.text('CLASSIFICATION:', boxX + 8, currentY + 21);
  doc.setFont('helvetica', 'bold');
  doc.setTextColor(190, 18, 60);
  doc.text('STRICTLY CONFIDENTIAL', boxX + boxW - 8 - doc.getTextWidth('STRICTLY CONFIDENTIAL'), currentY + 21);

  const generatedStr = formatDate(new Date());
  doc.setFont('helvetica', 'normal');
  doc.setTextColor(100, 116, 139);
  doc.text('GENERATED:', boxX + 8, currentY + 31);
  doc.setTextColor(51, 65, 85);
  doc.text(generatedStr, boxX + boxW - 8 - doc.getTextWidth(generatedStr), currentY + 31);

  currentY += 50;

  // 2. Executive KPI Summary Band
  if (showKpiBand) {
    const taxableStaff = rows.filter((r) => r.totalTax > 0).length;
    const zeroTaxStaff = rows.length - taxableStaff;
    const cards = [
      {
        label: 'STAFF COVERED',
        value: `${rows.length} Employees`,
        sub: `${taxableStaff} Taxable • ${zeroTaxStaff} Zero-Tax`,
        fill: [248, 250, 252] as [number, number, number],
        border: [226, 232, 240] as [number, number, number],
        valColor: [15, 23, 42] as [number, number, number],
      },
      {
        label: 'FISCAL YEAR SPAN',
        value: fiscalLabel,
        sub: `${formatDate(startDate)} – ${formatDate(endDate)}`,
        fill: [248, 250, 252] as [number, number, number],
        border: [226, 232, 240] as [number, number, number],
        valColor: [15, 23, 42] as [number, number, number],
      },
      {
        label: 'PAYROLL SCOPE',
        value: includeDraft ? 'Finalized + Drafts' : 'Finalized Only',
        sub: '12 Months (July – June)',
        fill: [238, 242, 255] as [number, number, number],
        border: [199, 210, 254] as [number, number, number],
        valColor: [30, 27, 75] as [number, number, number],
      },
      {
        label: 'GRAND TOTAL TAX DEDUCTED',
        value: `PKR ${formatCrystalTaxAmt(grandTotalTax)}`,
        sub: 'Cumulative Fiscal Deduction',
        fill: [236, 253, 245] as [number, number, number],
        border: [167, 243, 208] as [number, number, number],
        valColor: [6, 78, 59] as [number, number, number],
      },
    ];

    const gap = 8;
    const cardW = (contentWidth - gap * (cards.length - 1)) / cards.length;
    const cardH = 34;

    cards.forEach((c, idx) => {
      const cx = margin + idx * (cardW + gap);
      doc.setFillColor(...c.fill);
      doc.setDrawColor(...c.border);
      doc.roundedRect(cx, currentY, cardW, cardH, 3, 3, 'FD');

      doc.setFont('helvetica', 'bold');
      doc.setFontSize(6);
      doc.setTextColor(100, 116, 139);
      doc.text(c.label, cx + 7, currentY + 9);

      doc.setFont('helvetica', 'bold');
      doc.setFontSize(9.2);
      doc.setTextColor(...c.valColor);
      doc.text(c.value, cx + 7, currentY + 21);

      doc.setFont('helvetica', 'normal');
      doc.setFontSize(6);
      doc.setTextColor(100, 116, 139);
      doc.text(c.sub, cx + 7, currentY + 30);
    });

    currentY += cardH + 8;
  }

  // 3. 17-Column Tax Ledger Table
  const bodyRows: any[] = [];
  if (rows.length > 0) {
    rows.forEach((r) => {
      const detailText = [
        `Station : ${r.station || '—'}`,
        `Department : ${r.department || '—'}`,
        `Group : ${r.group || '—'}`,
        `Designation : ${r.designation || '—'}`,
      ].join('\n');

      bodyRows.push([
        String(r.serialNumber),
        r.employeeCode || '—',
        r.fullName || '—',
        detailText,
        ...YEARLY_TAX_PDF_MONTH_KEYS.map((m) => formatCrystalTaxAmt(r.months[m.key])),
        formatCrystalTaxAmt(r.totalTax),
      ]);
    });

    bodyRows.push([
      {
        content: `GRAND TOTAL (${rows.length} STAFF):`,
        colSpan: 4,
        styles: { halign: 'left', fontStyle: 'bold' },
      },
      ...YEARLY_TAX_PDF_MONTH_KEYS.map((m) => formatCrystalTaxAmt(grandTotals[m.key])),
      formatCrystalTaxAmt(grandTotalTax),
    ]);
  } else {
    bodyRows.push([
      {
        content: 'No employee tax records found for the selected fiscal year and filters.',
        colSpan: 17,
        styles: { halign: 'center' },
      },
    ]);
  }

  const headerRow = [
    'S#',
    'CODE',
    'NAME',
    'DETAIL',
    ...YEARLY_TAX_PDF_MONTH_KEYS.map((m) => m.label.toUpperCase()),
    'TOTAL',
  ];

  // Width budget = 801.89 pt
  // Fixed info cols: 22 + 44 + 82 + 170 = 318 pt
  // 12 months * 36.5 pt = 438 pt
  // Total col = 45.89 pt -> Sum = 801.89 pt
  const colStyles: Record<number, any> = {
    0: { cellWidth: 22, halign: 'center' },
    1: { cellWidth: 44, halign: 'left', fontStyle: 'bold', textColor: [49, 46, 129] },
    2: { cellWidth: 82, halign: 'left', fontStyle: 'bold', textColor: [15, 23, 42] },
    3: { cellWidth: 170, halign: 'left', fontSize: 6.2 },
    16: { cellWidth: 45.89, halign: 'right', fontStyle: 'bold', textColor: [30, 27, 75] },
  };
  for (let i = 4; i <= 15; i++) {
    colStyles[i] = { cellWidth: 36.5, halign: 'right' };
  }

  applyAutoTable(doc, {
    startY: currentY,
    head: [headerRow],
    body: bodyRows,
    margin: { left: margin, right: margin, top: margin, bottom: 26 },
    rowPageBreak: 'avoid',
    showHead: 'everyPage',
    theme: 'grid',
    styles: {
      font: 'helvetica',
      fontSize: 6.8,
      cellPadding: { top: 2.8, right: 2.5, bottom: 2.8, left: 2.5 },
      lineColor: [226, 232, 240],
      lineWidth: 0.4,
      valign: 'top',
      overflow: 'linebreak',
      textColor: [30, 41, 59],
    },
    headStyles: {
      fillColor: [15, 23, 42], // slate-900
      textColor: [255, 255, 255],
      fontStyle: 'bold',
      fontSize: 6.4,
      cellPadding: { top: 4, right: 2.5, bottom: 4, left: 2.5 },
    },
    alternateRowStyles: {
      fillColor: [248, 250, 252],
    },
    columnStyles: colStyles,
    didParseCell: (dataCell: any) => {
      if (dataCell.section === 'head') {
        if (dataCell.column.index === 0) dataCell.cell.styles.halign = 'center';
        else if (dataCell.column.index >= 4) dataCell.cell.styles.halign = 'right';
        else dataCell.cell.styles.halign = 'left';
        if (dataCell.column.index === 16) dataCell.cell.styles.textColor = [110, 231, 183];
      }
      if (dataCell.section === 'body' && rows.length > 0 && dataCell.row.index === bodyRows.length - 1) {
        dataCell.cell.styles.fillColor = [226, 232, 240];
        dataCell.cell.styles.textColor = [15, 23, 42];
        dataCell.cell.styles.fontStyle = 'bold';
        dataCell.cell.styles.fontSize = 7.2;
        if (dataCell.column.index === 16) dataCell.cell.styles.textColor = [6, 78, 59];
      }
    },
    didDrawPage: () => {
      const footerY = pageHeight - 13;
      doc.setDrawColor(226, 232, 240);
      doc.setLineWidth(0.5);
      doc.line(margin, footerY - 8, pageWidth - margin, footerY - 8);

      doc.setFont('helvetica', 'normal');
      doc.setFontSize(6.8);
      doc.setTextColor(148, 163, 184);
      doc.text('System: HRMS Enterprise Edition (Crystal Yearly Tax Engine)', margin, footerY);
      const refText = 'Ref: CPI-HR-TAX-01';
      doc.text(refText, pageWidth / 2 - doc.getTextWidth(refText) / 2, footerY);
    },
  });

  // 4. Institutional Attestation & Formal Sign-Off Ledger
  if (showSignatures) {
    const lastTableY = (doc as any).lastAutoTable?.finalY ?? currentY + 40;
    const sigSectionHeight = 64;
    let sigY = lastTableY + 10;

    if (sigY + sigSectionHeight > pageHeight - 24) {
      doc.addPage();
      sigY = margin + 4;
      const footerY = pageHeight - 13;
      doc.setDrawColor(226, 232, 240);
      doc.setLineWidth(0.5);
      doc.line(margin, footerY - 8, pageWidth - margin, footerY - 8);
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(6.8);
      doc.setTextColor(148, 163, 184);
      doc.text('System: HRMS Enterprise Edition (Crystal Yearly Tax Engine)', margin, footerY);
      const refText = 'Ref: CPI-HR-TAX-01';
      doc.text(refText, pageWidth / 2 - doc.getTextWidth(refText) / 2, footerY);
    }

    doc.setDrawColor(15, 23, 42);
    doc.setLineWidth(1.2);
    doc.line(margin, sigY, pageWidth - margin, sigY);
    doc.setLineWidth(0.5);

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7);
    doc.setTextColor(71, 85, 105);
    doc.text('INSTITUTIONAL ATTESTATION & FORMAL TAX SIGN-OFF LEDGER', margin, sigY + 10);

    const rightTag = 'DOCUMENT FORM: HR-TAX-01 • CLASSIFICATION: STRICTLY CONFIDENTIAL';
    doc.setFontSize(6.6);
    doc.text(rightTag, pageWidth - margin - doc.getTextWidth(rightTag), sigY + 10);

    const boxes = [
      { title: 'PREPARED BY', role: 'HR Payroll & Tax Operations', line: 'Payroll Officer Signature & Date' },
      { title: 'CHECKED BY', role: 'Accounts & Statutory Tax Desk', line: 'Tax Accountant Signature' },
      { title: 'VERIFIED BY', role: 'HR & Internal Audit Control', line: 'Manager HR / Finance' },
      { title: 'INSTITUTIONAL APPROVAL', role: 'Director / GM Operations', line: 'Executive Authority Signature' },
    ];

    const boxGap = 10;
    const sigBoxW = (contentWidth - boxGap * 3) / 4;
    const sigBoxH = 44;
    const boxStartY = sigY + 15;

    boxes.forEach((b, idx) => {
      const bx = margin + idx * (sigBoxW + boxGap);
      doc.setFillColor(248, 250, 252);
      doc.setDrawColor(203, 213, 225);
      doc.roundedRect(bx, boxStartY, sigBoxW, sigBoxH, 3, 3, 'FD');

      doc.setFont('helvetica', 'bold');
      doc.setFontSize(7);
      doc.setTextColor(30, 41, 59);
      doc.text(b.title, bx + 8, boxStartY + 10);

      doc.setFont('helvetica', 'normal');
      doc.setFontSize(6);
      doc.setTextColor(100, 116, 139);
      doc.text(b.role, bx + 8, boxStartY + 18);

      doc.setDrawColor(148, 163, 184);
      doc.line(bx + 8, boxStartY + sigBoxH - 12, bx + sigBoxW - 8, boxStartY + sigBoxH - 12);

      doc.setFontSize(6.2);
      doc.setTextColor(71, 85, 105);
      doc.text(b.line, bx + sigBoxW / 2 - doc.getTextWidth(b.line) / 2, boxStartY + sigBoxH - 4);
    });
  }

  // 5. Second Pass: Exact "Page X of Y" + Printed By Footer on every page
  const printedAt = formatDateTime(new Date());
  const totalPages = doc.getNumberOfPages();
  for (let i = 1; i <= totalPages; i++) {
    doc.setPage(i);
    const footerY = pageHeight - 13;
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(6.8);
    doc.setTextColor(148, 163, 184);
    const rightStr = `Printed: ${printedAt} by ${generatedBy}   |   Page ${i} of ${totalPages}`;
    doc.text(rightStr, pageWidth - margin - doc.getTextWidth(rightStr), footerY);
  }

  const outFilename = sanitizeFilename(
    filename || `Employee_Yearly_Tax_Report_${fiscalLabel.replace(/\s+/g, '_')}.pdf`
  );
  doc.save(outFilename.endsWith('.pdf') ? outFilename : `${outFilename}.pdf`);
}

export interface EmployeeLoanLedgerPDFCell {
  amount: number;
  actualAmount: number;
  scheduledAmount: number;
  kind: 'NONE' | 'ACTUAL' | 'SCHEDULED' | 'MIXED' | 'DRAFT';
}

export interface EmployeeLoanLedgerPDFRow {
  serialNumber: number;
  employeeCode: string;
  fullName: string;
  department: string;
  designation: string;
  instrumentRefs: string[];
  totalSanctioned: number;
  totalRecoveredAllTime: number;
  currentOutstanding: number;
  fyTotalDeduction: number;
  months: Record<
    'jul' | 'aug' | 'sep' | 'oct' | 'nov' | 'dec' | 'jan' | 'feb' | 'mar' | 'apr' | 'may' | 'jun',
    EmployeeLoanLedgerPDFCell
  >;
}

export interface EmployeeLoanLedgerPDFOptions {
  companyName: string;
  companyCode?: string;
  fiscalLabel: string;
  startDate: string;
  endDate: string;
  deductionMode: 'ACTUAL_AND_SCHEDULED' | 'ACTUAL_ONLY';
  scopeType?: string;
  statusFilter?: string;
  rows: EmployeeLoanLedgerPDFRow[];
  grandTotals: {
    months: Record<
      'jul' | 'aug' | 'sep' | 'oct' | 'nov' | 'dec' | 'jan' | 'feb' | 'mar' | 'apr' | 'may' | 'jun',
      EmployeeLoanLedgerPDFCell
    >;
    totalSanctioned: number;
    totalRecoveredAllTime: number;
    currentOutstanding: number;
    fyTotalDeduction: number;
  };
  showKpiBand?: boolean;
  showSignatures?: boolean;
  generatedBy?: string;
  filename?: string;
}

/**
 * Native Vector PDF Generator for Employee Loan Ledger (HR-LON-03)
 * Renders monthly deductions per employee across the 12-month Fiscal Year (July - June).
 */
export function exportEmployeeLoanLedgerToPDF(options: EmployeeLoanLedgerPDFOptions): void {
  const {
    companyName,
    companyCode = 'CPI',
    fiscalLabel,
    startDate,
    endDate,
    deductionMode,
    scopeType = 'ALL',
    statusFilter = 'ALL',
    rows,
    grandTotals,
    showKpiBand = true,
    showSignatures = true,
    generatedBy = 'HR Administrator',
    filename,
  } = options;

  const doc = new jsPDF({
    orientation: 'landscape',
    unit: 'pt',
    format: 'a4',
    compress: true,
  });

  const pageWidth = doc.internal.pageSize.getWidth(); // 841.89 pt
  const pageHeight = doc.internal.pageSize.getHeight(); // 595.28 pt
  const margin = 16;
  const contentWidth = pageWidth - margin * 2; // 809.89 pt

  let currentY = margin;

  // 1. Corporate Crystal Header Band
  doc.setDrawColor(15, 23, 42);
  doc.setLineWidth(1.5);
  doc.line(margin, currentY + 42, pageWidth - margin, currentY + 42);

  doc.setFillColor(30, 27, 75);
  doc.roundedRect(margin, currentY, 28, 28, 4, 4, 'F');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9.5);
  doc.setTextColor(255, 255, 255);
  doc.text((companyCode || 'CPI').slice(0, 4).toUpperCase(), margin + 5.5, currentY + 17.5);

  doc.setTextColor(15, 23, 42);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11.5);
  doc.text((companyName || 'CONTINENTAL PLASTIC INDUSTRIES (PVT) LTD.').toUpperCase(), margin + 36, currentY + 10.5);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.2);
  doc.setTextColor(71, 85, 105);
  doc.text('ENTERPRISE HUMAN RESOURCE DIRECTORATE • EMPLOYEE LOAN & ADVANCE DEDUCTION LEDGER', margin + 36, currentY + 20.5);

  const reportTitle = 'EMPLOYEE LOAN LEDGER (MONTHLY DEDUCTIONS)';
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.6);
  doc.setTextColor(30, 27, 75);
  doc.text(reportTitle, margin, currentY + 37);
  const titleW = doc.getTextWidth(reportTitle);

  const modeTag = deductionMode === 'ACTUAL_ONLY' ? 'ACTUAL RECOVERED ONLY' : 'ACTUAL + SCHEDULED';
  const scopeTag = scopeType && scopeType !== 'ALL' ? ` • ${scopeType}` : '';
  const statusTag = statusFilter && statusFilter !== 'ALL' ? ` • ${statusFilter}` : '';
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7);
  doc.setTextColor(100, 116, 139);
  doc.text(
    `[${fiscalLabel} • ${formatDate(startDate)} TO ${formatDate(endDate)} • ${modeTag}${scopeTag}${statusTag}]`,
    margin + titleW + 8,
    currentY + 37
  );

  // Right Document Control Box
  const boxW = 164;
  const boxX = pageWidth - margin - boxW;
  doc.setFillColor(248, 250, 252);
  doc.setDrawColor(203, 213, 225);
  doc.setLineWidth(0.5);
  doc.roundedRect(boxX, currentY, boxW, 38, 3, 3, 'FD');

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(6.8);
  doc.setTextColor(100, 116, 139);
  doc.text('DOC FORM:', boxX + 8, currentY + 11);
  doc.setFont('helvetica', 'bold');
  doc.setTextColor(15, 23, 42);
  doc.text('HR-LON-03 (v1.0)', boxX + boxW - 8 - doc.getTextWidth('HR-LON-03 (v1.0)'), currentY + 11);

  doc.setFont('helvetica', 'normal');
  doc.setTextColor(100, 116, 139);
  doc.text('CLASSIFICATION:', boxX + 8, currentY + 21);
  doc.setFont('helvetica', 'bold');
  doc.setTextColor(190, 18, 60);
  doc.text('STRICTLY CONFIDENTIAL', boxX + boxW - 8 - doc.getTextWidth('STRICTLY CONFIDENTIAL'), currentY + 21);

  const generatedStr = formatDate(new Date());
  doc.setFont('helvetica', 'normal');
  doc.setTextColor(100, 116, 139);
  doc.text('GENERATED:', boxX + 8, currentY + 31);
  doc.setTextColor(51, 65, 85);
  doc.text(generatedStr, boxX + boxW - 8 - doc.getTextWidth(generatedStr), currentY + 31);

  currentY += 49;

  // 2. Executive KPI Summary Band
  if (showKpiBand) {
    const cards = [
      {
        label: 'EMPLOYEES WITH LOANS',
        value: `${rows.length} Staff`,
        sub: `${fiscalLabel} Schedule`,
        fill: [248, 250, 252] as [number, number, number],
        border: [226, 232, 240] as [number, number, number],
        valColor: [15, 23, 42] as [number, number, number],
      },
      {
        label: 'SANCTIONED PRINCIPAL',
        value: `PKR ${formatCrystalTaxAmt(grandTotals.totalSanctioned)}`,
        sub: 'Disbursed Loan & Advance Value',
        fill: [248, 250, 252] as [number, number, number],
        border: [226, 232, 240] as [number, number, number],
        valColor: [15, 23, 42] as [number, number, number],
      },
      {
        label: `${fiscalLabel} DEDUCTIONS`,
        value: `PKR ${formatCrystalTaxAmt(grandTotals.fyTotalDeduction)}`,
        sub: '12-Month Recovery Total',
        fill: [238, 242, 255] as [number, number, number],
        border: [199, 210, 254] as [number, number, number],
        valColor: [30, 27, 75] as [number, number, number],
      },
      {
        label: 'RECOVERED TO DATE',
        value: `PKR ${formatCrystalTaxAmt(grandTotals.totalRecoveredAllTime)}`,
        sub: 'Cumulative Collections',
        fill: [236, 253, 245] as [number, number, number],
        border: [167, 243, 208] as [number, number, number],
        valColor: [6, 78, 59] as [number, number, number],
      },
      {
        label: 'OUTSTANDING BALANCE',
        value: `PKR ${formatCrystalTaxAmt(grandTotals.currentOutstanding)}`,
        sub: 'Remaining Receivable',
        fill: [255, 241, 242] as [number, number, number],
        border: [254, 205, 211] as [number, number, number],
        valColor: [136, 19, 55] as [number, number, number],
      },
    ];

    const gap = 7;
    const cardW = (contentWidth - gap * (cards.length - 1)) / cards.length;
    const cardH = 33;

    cards.forEach((c, idx) => {
      const cx = margin + idx * (cardW + gap);
      doc.setFillColor(...c.fill);
      doc.setDrawColor(...c.border);
      doc.roundedRect(cx, currentY, cardW, cardH, 3, 3, 'FD');

      doc.setFont('helvetica', 'bold');
      doc.setFontSize(5.8);
      doc.setTextColor(100, 116, 139);
      doc.text(c.label, cx + 6, currentY + 9);

      doc.setFont('helvetica', 'bold');
      doc.setFontSize(8.8);
      doc.setTextColor(...c.valColor);
      doc.text(c.value, cx + 6, currentY + 20.5);

      doc.setFont('helvetica', 'normal');
      doc.setFontSize(5.8);
      doc.setTextColor(100, 116, 139);
      doc.text(c.sub, cx + 6, currentY + 29);
    });

    currentY += cardH + 8;
  }

  // 3. 19-Column Monthly Deduction Ledger Table
  const fmtAmt = (n: number) => (Math.round(n || 0) === 0 ? '—' : formatCrystalTaxAmt(n));
  const bodyRows: any[] = [];

  if (rows.length > 0) {
    rows.forEach((r) => {
      const refsLabel = r.instrumentRefs.length > 0 ? r.instrumentRefs.join(', ') : '—';
      bodyRows.push([
        String(r.serialNumber),
        r.employeeCode || '—',
        `${r.fullName || 'Employee'}\n${r.department || 'General'} • ${refsLabel}`,
        fmtAmt(r.totalSanctioned),
        ...YEARLY_TAX_PDF_MONTH_KEYS.map((m) => fmtAmt(r.months[m.key]?.amount || 0)),
        fmtAmt(r.fyTotalDeduction),
        fmtAmt(r.totalRecoveredAllTime),
        fmtAmt(r.currentOutstanding),
      ]);
    });

    bodyRows.push([
      {
        content: `GRAND TOTAL (${rows.length} EMPLOYEES):`,
        colSpan: 3,
        styles: { halign: 'left', fontStyle: 'bold' },
      },
      fmtAmt(grandTotals.totalSanctioned),
      ...YEARLY_TAX_PDF_MONTH_KEYS.map((m) => fmtAmt(grandTotals.months[m.key]?.amount || 0)),
      fmtAmt(grandTotals.fyTotalDeduction),
      fmtAmt(grandTotals.totalRecoveredAllTime),
      fmtAmt(grandTotals.currentOutstanding),
    ]);
  } else {
    bodyRows.push([
      {
        content: 'No employee loan or advance deductions match the selected criteria.',
        colSpan: 19,
        styles: { halign: 'center' },
      },
    ]);
  }

  const headerRow = [
    'S#',
    'CODE',
    'EMPLOYEE / DEPT / REFS',
    'PRINCIPAL',
    ...YEARLY_TAX_PDF_MONTH_KEYS.map((m) => m.label.slice(0, 3).toUpperCase()),
    'FY DED.',
    'RECOV.',
    'BALANCE',
  ];

  // Width budget = 809.89 pt
  // Fixed: 18 + 38 + 106 + 44 = 206 pt
  // 12 months * 37.5 pt = 450 pt
  // Totals: 49 + 52 + 52.89 = 153.89 pt -> Total = 809.89 pt
  const colStyles: Record<number, any> = {
    0: { cellWidth: 18, halign: 'center' },
    1: { cellWidth: 38, halign: 'left', fontStyle: 'bold', textColor: [49, 46, 129] },
    2: { cellWidth: 106, halign: 'left', fontSize: 6.1 },
    3: { cellWidth: 44, halign: 'right', fontStyle: 'bold' },
    16: { cellWidth: 49, halign: 'right', fontStyle: 'bold', textColor: [30, 27, 75] },
    17: { cellWidth: 52, halign: 'right', fontStyle: 'bold', textColor: [6, 95, 70] },
    18: { cellWidth: 52.89, halign: 'right', fontStyle: 'bold', textColor: [159, 18, 57] },
  };
  for (let i = 4; i <= 15; i++) {
    colStyles[i] = { cellWidth: 37.5, halign: 'right' };
  }

  applyAutoTable(doc, {
    startY: currentY,
    head: [headerRow],
    body: bodyRows,
    margin: { left: margin, right: margin, top: margin, bottom: 26 },
    rowPageBreak: 'avoid',
    showHead: 'everyPage',
    theme: 'grid',
    styles: {
      font: 'helvetica',
      fontSize: 6.4,
      cellPadding: { top: 2.5, right: 2, bottom: 2.5, left: 2 },
      lineColor: [226, 232, 240],
      lineWidth: 0.4,
      valign: 'middle',
      overflow: 'linebreak',
      textColor: [30, 41, 59],
    },
    headStyles: {
      fillColor: [15, 23, 42],
      textColor: [255, 255, 255],
      fontStyle: 'bold',
      fontSize: 6.1,
      cellPadding: { top: 3.8, right: 2, bottom: 3.8, left: 2 },
    },
    alternateRowStyles: {
      fillColor: [248, 250, 252],
    },
    columnStyles: colStyles,
    didParseCell: (dataCell: any) => {
      if (dataCell.section === 'head') {
        if (dataCell.column.index === 0) dataCell.cell.styles.halign = 'center';
        else if (dataCell.column.index >= 3) dataCell.cell.styles.halign = 'right';
        else dataCell.cell.styles.halign = 'left';
        if (dataCell.column.index === 16) dataCell.cell.styles.textColor = [199, 210, 254];
        if (dataCell.column.index === 17) dataCell.cell.styles.textColor = [110, 231, 183];
        if (dataCell.column.index === 18) dataCell.cell.styles.textColor = [253, 164, 175];
      }
      if (dataCell.section === 'body' && rows.length > 0 && dataCell.row.index === bodyRows.length - 1) {
        dataCell.cell.styles.fillColor = [226, 232, 240];
        dataCell.cell.styles.textColor = [15, 23, 42];
        dataCell.cell.styles.fontStyle = 'bold';
        dataCell.cell.styles.fontSize = 6.8;
        if (dataCell.column.index === 16) dataCell.cell.styles.textColor = [30, 27, 75];
        if (dataCell.column.index === 17) dataCell.cell.styles.textColor = [6, 78, 59];
        if (dataCell.column.index === 18) dataCell.cell.styles.textColor = [136, 19, 55];
      }
    },
    didDrawPage: () => {
      const footerY = pageHeight - 13;
      doc.setDrawColor(226, 232, 240);
      doc.setLineWidth(0.5);
      doc.line(margin, footerY - 8, pageWidth - margin, footerY - 8);
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(6.8);
      doc.setTextColor(148, 163, 184);
      doc.text('System: HRMS Enterprise Edition (Crystal Employee Loan Ledger)', margin, footerY);
      const refText = 'Ref: CPI-HR-LON-03';
      doc.text(refText, pageWidth / 2 - doc.getTextWidth(refText) / 2, footerY);
    },
  });

  // 4. Institutional Attestation & Formal Sign-Off Ledger
  if (showSignatures) {
    const lastTableY = (doc as any).lastAutoTable?.finalY ?? currentY + 40;
    const sigSectionHeight = 64;
    let sigY = lastTableY + 10;

    if (sigY + sigSectionHeight > pageHeight - 24) {
      doc.addPage();
      sigY = margin + 4;
      const footerY = pageHeight - 13;
      doc.setDrawColor(226, 232, 240);
      doc.setLineWidth(0.5);
      doc.line(margin, footerY - 8, pageWidth - margin, footerY - 8);
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(6.8);
      doc.setTextColor(148, 163, 184);
      doc.text('System: HRMS Enterprise Edition (Crystal Employee Loan Ledger)', margin, footerY);
      const refText = 'Ref: CPI-HR-LON-03';
      doc.text(refText, pageWidth / 2 - doc.getTextWidth(refText) / 2, footerY);
    }

    doc.setDrawColor(15, 23, 42);
    doc.setLineWidth(1.2);
    doc.line(margin, sigY, pageWidth - margin, sigY);
    doc.setLineWidth(0.5);

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7);
    doc.setTextColor(71, 85, 105);
    doc.text('INSTITUTIONAL ATTESTATION & FORMAL LOAN RECOVERY SIGN-OFF LEDGER', margin, sigY + 10);

    const rightTag = 'DOCUMENT FORM: HR-LON-03 • CLASSIFICATION: STRICTLY CONFIDENTIAL';
    doc.setFontSize(6.6);
    doc.text(rightTag, pageWidth - margin - doc.getTextWidth(rightTag), sigY + 10);

    const boxes = [
      { title: 'PREPARED BY', role: 'Payroll & Loan Recovery Desk', line: 'Loan Officer Signature & Date' },
      { title: 'CHECKED BY', role: 'Corporate Treasury & Accounts', line: 'Accounts Officer Signature' },
      { title: 'VERIFIED BY', role: 'HR & Internal Audit Control', line: 'Manager HR / Finance' },
      { title: 'INSTITUTIONAL APPROVAL', role: 'Director / GM Operations', line: 'Executive Authority Signature' },
    ];

    const boxGap = 10;
    const sigBoxW = (contentWidth - boxGap * 3) / 4;
    const sigBoxH = 44;
    const boxStartY = sigY + 15;

    boxes.forEach((b, idx) => {
      const bx = margin + idx * (sigBoxW + boxGap);
      doc.setFillColor(248, 250, 252);
      doc.setDrawColor(203, 213, 225);
      doc.roundedRect(bx, boxStartY, sigBoxW, sigBoxH, 3, 3, 'FD');

      doc.setFont('helvetica', 'bold');
      doc.setFontSize(7);
      doc.setTextColor(30, 41, 59);
      doc.text(b.title, bx + 8, boxStartY + 10);

      doc.setFont('helvetica', 'normal');
      doc.setFontSize(6);
      doc.setTextColor(100, 116, 139);
      doc.text(b.role, bx + 8, boxStartY + 18);

      doc.setDrawColor(148, 163, 184);
      doc.line(bx + 8, boxStartY + sigBoxH - 12, bx + sigBoxW - 8, boxStartY + sigBoxH - 12);

      doc.setFontSize(6.2);
      doc.setTextColor(71, 85, 105);
      doc.text(b.line, bx + sigBoxW / 2 - doc.getTextWidth(b.line) / 2, boxStartY + sigBoxH - 4);
    });
  }

  // 5. Second Pass: Page X of Y footer
  const printedAt = formatDateTime(new Date());
  const totalPages = doc.getNumberOfPages();
  for (let i = 1; i <= totalPages; i++) {
    doc.setPage(i);
    const footerY = pageHeight - 13;
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(6.8);
    doc.setTextColor(148, 163, 184);
    const rightStr = `Printed: ${printedAt} by ${generatedBy}   |   Page ${i} of ${totalPages}`;
    doc.text(rightStr, pageWidth - margin - doc.getTextWidth(rightStr), footerY);
  }

  const outFilename = sanitizeFilename(
    filename || `Employee_Loan_Ledger_${fiscalLabel.replace(/\s+/g, '_')}.pdf`
  );
  doc.save(outFilename.endsWith('.pdf') ? outFilename : `${outFilename}.pdf`);
}

export interface PDFSalarySlipExportOptions {
  slipDetail: any;
  fallbackCompanyName?: string;
  filename?: string;
}

/**
 * Native Vector PDF Generator for an Official Employee Salary Slip.
 * Produces a crisp single-page A4 payslip PDF with zero html2canvas/CSS quirks,
 * downloading reliably inside iframes and desktop browsers alike.
 */
export function exportSalarySlipToPDF(options: PDFSalarySlipExportOptions): void {
  const { slipDetail, fallbackCompanyName = 'Enterprise HRMS', filename } = options;
  if (!slipDetail?.slip) return;

  const slip = slipDetail.slip;
  const emp = slipDetail.employee || {};
  const company = slipDetail.company || {};
  const period = slipDetail.period || {};
  const result = slipDetail.result || {};
  const earnings: any[] = Array.isArray(slipDetail.earnings) ? slipDetail.earnings : [];
  const deductions: any[] = Array.isArray(slipDetail.deductions) ? slipDetail.deductions : [];

  const companyName = company.companyName || fallbackCompanyName;
  const companyAddress = company.address || 'Corporate Headquarters';
  const empName = emp.fullName || '—';
  const empCode = emp.employeeId || '—';
  const deptName = slip.departmentName || emp.departmentName || '—';
  const desigTitle = slip.designationTitle || emp.designationTitle || '—';
  const slipNumber = slip.slipNumber || 'SLIP';
  const salaryMonth = period.salaryMonth || slip.salaryMonth || '—';
  const issueDateStr = formatDate(slip.issueDate);
  const paymentMethod = slip.paymentMethod || 'ONLINE_TRANSFER';
  const netSalary = Number(slip.netSalary || 0);
  const grossEarnings = Number(slip.grossEarnings || 0);
  const totalDeductions = Number(slip.totalDeductions || 0);
  const cashPayment = Number(slip.cashPayment ?? result.cashSalaryPayable ?? 0);
  const bankPayment = Number(
    slip.bankTransferPayment ?? result.bankTransferPayable ?? (paymentMethod === 'CASH' ? 0 : netSalary)
  );
  const taxExempt = Number(slip.taxExemptAmount ?? result.approvedTaxExemptAmount ?? 0);
  const taxableIncome = Number(slip.taxableIncome ?? result.finalTaxableIncome ?? 0);

  const formatNum = (val: number) =>
    Math.abs(Math.round(val)).toLocaleString(undefined, { minimumFractionDigits: 0, maximumFractionDigits: 0 });
  const formatAmt = (val: number) => `Rs. ${formatNum(val)}`;

  const doc = new jsPDF({
    orientation: 'portrait',
    unit: 'pt',
    format: 'a4',
  });

  const pageWidth = doc.internal.pageSize.getWidth();
  const margin = 38;
  const contentWidth = pageWidth - margin * 2;
  const sheetTop = 36;
  const innerPad = 24;
  const innerX = margin + innerPad;
  const innerW = contentWidth - innerPad * 2;
  let y = sheetTop + innerPad;

  // Color palette — understated corporate monochrome/slate for crisp screen & laser print
  const inkPrimary: [number, number, number] = [15, 23, 42]; // slate-900
  const inkBody: [number, number, number] = [30, 41, 59]; // slate-800
  const inkMuted: [number, number, number] = [100, 116, 139]; // slate-500
  const ruleStrong: [number, number, number] = [15, 23, 42]; // slate-900
  const ruleMid: [number, number, number] = [148, 163, 184]; // slate-400
  const ruleLight: [number, number, number] = [203, 213, 225]; // slate-300
  const ruleHair: [number, number, number] = [226, 232, 240]; // slate-200
  const tintHeader: [number, number, number] = [248, 250, 252]; // slate-50
  const tintTotal: [number, number, number] = [241, 245, 249]; // slate-100

  // 1. Formal White Letterhead Header
  doc.setTextColor(...inkPrimary);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(15);
  doc.text(String(companyName), innerX, y + 14);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.2);
  doc.setTextColor(...inkMuted);
  const addrLines: string[] = doc.splitTextToSize(String(companyAddress), innerW - 185);
  const shownAddrLines = addrLines.slice(0, 2);
  shownAddrLines.forEach((line, idx) => {
    doc.text(line, innerX, y + 27 + idx * 10);
  });

  const subtitleY = shownAddrLines.length > 1 ? y + 50 : y + 42;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.5);
  doc.setTextColor(...inkBody);
  doc.text('SALARY SLIP  •  CONFIDENTIAL', innerX, subtitleY);

  // Right-aligned structured reference block
  const refBoxW = 172;
  const refBoxX = innerX + innerW - refBoxW;
  const refRows: Array<[string, string]> = [
    ['PAYSLIP NO.', String(slipNumber)],
    ['PAY PERIOD', String(salaryMonth)],
    ['ISSUE DATE', String(issueDateStr)],
  ];
  doc.setFillColor(...tintHeader);
  doc.setDrawColor(...ruleLight);
  doc.setLineWidth(0.6);
  doc.rect(refBoxX, y - 2, refBoxW, 48, 'FD');

  refRows.forEach(([label, val], idx) => {
    const ry = y + 11 + idx * 14;
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(6.5);
    doc.setTextColor(...inkMuted);
    doc.text(label, refBoxX + 8, ry);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7.8);
    doc.setTextColor(...inkPrimary);
    doc.text(val, refBoxX + refBoxW - 8 - doc.getTextWidth(val), ry);
  });

  y += shownAddrLines.length > 1 ? 62 : 56;

  // Classic executive double-rule divider under letterhead
  doc.setDrawColor(...ruleStrong);
  doc.setLineWidth(1.6);
  doc.line(innerX, y, innerX + innerW, y);
  doc.setDrawColor(...ruleMid);
  doc.setLineWidth(0.5);
  doc.line(innerX, y + 3, innerX + innerW, y + 3);
  y += 18;

  // 2. Employee Particulars Ledger (4-column bordered grid)
  const metaH = 44;
  doc.setFillColor(...tintHeader);
  doc.setDrawColor(...ruleLight);
  doc.setLineWidth(0.7);
  doc.rect(innerX, y, innerW, 18, 'FD');
  doc.setFillColor(255, 255, 255);
  doc.rect(innerX, y + 18, innerW, metaH - 18, 'FD');

  const metaCols = [
    { label: 'EMPLOYEE NAME', value: String(empName) },
    { label: 'EMPLOYEE CODE', value: String(empCode) },
    { label: 'DEPARTMENT', value: String(deptName) },
    { label: 'DESIGNATION', value: String(desigTitle) },
  ];
  const metaColW = innerW / 4;
  metaCols.forEach((col, idx) => {
    const cx = innerX + idx * metaColW;
    if (idx > 0) {
      doc.setDrawColor(...ruleHair);
      doc.setLineWidth(0.6);
      doc.line(cx, y, cx, y + metaH);
    }
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(6.4);
    doc.setTextColor(...inkMuted);
    doc.text(col.label, cx + 10, y + 12);

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8.8);
    doc.setTextColor(...inkPrimary);
    const valLines = doc.splitTextToSize(col.value, metaColW - 18);
    doc.text(valLines[0] || '—', cx + 10, y + 34);
  });

  y += metaH + 18;

  // 3. Unified Side-by-Side Earnings & Deductions Accounting Table
  const halfW = innerW / 2;
  const headerH = 24;
  const rowH = 23;
  const maxRows = Math.max(earnings.length, deductions.length, 1);
  const bodyH = maxRows * rowH;
  const totalH = 26;
  const tableH = headerH + bodyH + totalH;

  // Header band
  doc.setFillColor(...tintTotal);
  doc.setDrawColor(...ruleLight);
  doc.setLineWidth(0.75);
  doc.rect(innerX, y, innerW, headerH, 'FD');

  // Outer table border
  doc.setDrawColor(...ruleLight);
  doc.rect(innerX, y, innerW, tableH, 'D');

  // Header labels
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.6);
  doc.setTextColor(...inkPrimary);
  doc.text('EARNINGS', innerX + 10, y + 15);
  const amtHdr = 'AMOUNT (PKR)';
  doc.text(amtHdr, innerX + halfW - 10 - doc.getTextWidth(amtHdr), y + 15);

  doc.text('DEDUCTIONS', innerX + halfW + 10, y + 15);
  doc.text(amtHdr, innerX + innerW - 10 - doc.getTextWidth(amtHdr), y + 15);

  // Header bottom rule
  doc.setDrawColor(...ruleMid);
  doc.setLineWidth(0.8);
  doc.line(innerX, y + headerH, innerX + innerW, y + headerH);

  // Rows
  for (let i = 0; i < maxRows; i++) {
    const ry = y + headerH + i * rowH;
    const eItem = earnings[i];
    const dItem = deductions[i];

    if (eItem) {
      const label = String(eItem.componentName || 'Earning');
      const amtStr = formatNum(Number(eItem.amount || 0));
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(8.5);
      doc.setTextColor(...inkBody);
      const maxLabelW = halfW - doc.getTextWidth(amtStr) - 28;
      const lblLines = doc.splitTextToSize(label, Math.max(60, maxLabelW));
      doc.text(lblLines[0] || label, innerX + 10, ry + 15);

      doc.setFont('helvetica', 'bold');
      doc.setTextColor(...inkPrimary);
      doc.text(amtStr, innerX + halfW - 10 - doc.getTextWidth(amtStr), ry + 15);
    }

    if (dItem) {
      const label = formatSalarySlipDeductionLabel(dItem.componentName);
      // No minus sign on deductions — the column heading already identifies them as Deductions
      const amtStr = formatNum(Number(dItem.amount || 0));
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(8.5);
      doc.setTextColor(...inkBody);
      const maxLabelW = halfW - doc.getTextWidth(amtStr) - 28;
      const lblLines = doc.splitTextToSize(label, Math.max(60, maxLabelW));
      doc.text(lblLines[0] || label, innerX + halfW + 10, ry + 15);

      doc.setFont('helvetica', 'bold');
      doc.setTextColor(...inkPrimary);
      doc.text(amtStr, innerX + innerW - 10 - doc.getTextWidth(amtStr), ry + 15);
    }

    if (i < maxRows - 1) {
      doc.setDrawColor(...ruleHair);
      doc.setLineWidth(0.5);
      doc.line(innerX, ry + rowH, innerX + innerW, ry + rowH);
    }
  }

  // Totals row
  const totalY = y + headerH + bodyH;
  doc.setFillColor(...tintHeader);
  doc.rect(innerX, totalY, innerW, totalH, 'F');
  doc.setDrawColor(...ruleMid);
  doc.setLineWidth(0.8);
  doc.line(innerX, totalY, innerX + innerW, totalY);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.7);
  doc.setTextColor(...inkPrimary);
  doc.text('Total Earnings', innerX + 10, totalY + 16);
  const totalEarnStr = formatNum(grossEarnings);
  doc.text(totalEarnStr, innerX + halfW - 10 - doc.getTextWidth(totalEarnStr), totalY + 16);

  doc.text('Total Deductions', innerX + halfW + 10, totalY + 16);
  const totalDedStr = formatNum(totalDeductions);
  doc.text(totalDedStr, innerX + innerW - 10 - doc.getTextWidth(totalDedStr), totalY + 16);

  // Center vertical divider across the entire unified table
  doc.setDrawColor(...ruleLight);
  doc.setLineWidth(0.75);
  doc.line(innerX + halfW, y, innerX + halfW, y + tableH);

  // Re-stroke outer border crisp
  doc.rect(innerX, y, innerW, tableH, 'D');

  y += tableH + 18;

  // 4. Net Salary Payable Summary (restrained accounting box, ink-friendly)
  const netBoxH = 44;
  doc.setFillColor(...tintTotal);
  doc.setDrawColor(...ruleStrong);
  doc.setLineWidth(1.1);
  doc.rect(innerX, y, innerW, netBoxH, 'FD');

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9.5);
  doc.setTextColor(...inkPrimary);
  doc.text('NET SALARY PAYABLE', innerX + 14, y + 25);

  const netStr = formatAmt(netSalary);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(17);
  doc.setTextColor(...inkPrimary);
  doc.text(netStr, innerX + innerW - 14 - doc.getTextWidth(netStr), y + 28);

  y += netBoxH + 10;

  // Amount in words — measure bold prefix width BEFORE switching to italic to prevent overlap
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.6);
  doc.setTextColor(...inkMuted);
  const wordsPrefix = 'Amount in Words: ';
  const wordsPrefixW = doc.getTextWidth(wordsPrefix) + 4;
  doc.text(wordsPrefix, innerX + 2, y + 8);

  doc.setFont('helvetica', 'italic');
  doc.setTextColor(...inkBody);
  const wordsVal = numberToWordsPKR(netSalary);
  const wordsLines: string[] = doc.splitTextToSize(wordsVal, innerW - wordsPrefixW - 6);
  wordsLines.slice(0, 2).forEach((line, idx) => {
    doc.text(line, innerX + 2 + (idx === 0 ? wordsPrefixW : 0), y + 8 + idx * 10);
  });

  y += wordsLines.length > 1 ? 30 : 22;

  // 5. Disbursement Breakdown Table (clean white/slate, zero bright fills)
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.2);
  doc.setTextColor(...inkMuted);
  doc.text('DISBURSEMENT BREAKDOWN', innerX, y + 6);
  y += 12;

  if (paymentMethod === 'CROSS_CHEQUE') {
    doc.setFillColor(255, 255, 255);
    doc.setDrawColor(...ruleLight);
    doc.setLineWidth(0.7);
    doc.rect(innerX, y, innerW, 34, 'FD');

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8.2);
    doc.setTextColor(...inkPrimary);
    doc.text('Account Payee Cross Cheque', innerX + 12, y + 20);

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(10.5);
    doc.setTextColor(...inkPrimary);
    doc.text(netStr, innerX + innerW - 12 - doc.getTextWidth(netStr), y + 21);

    y += 48;
  } else {
    doc.setFillColor(255, 255, 255);
    doc.setDrawColor(...ruleLight);
    doc.setLineWidth(0.7);
    doc.rect(innerX, y, innerW, 34, 'FD');
    doc.line(innerX + halfW, y, innerX + halfW, y + 34);

    // Cash
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7.8);
    doc.setTextColor(...inkPrimary);
    doc.text('Cash Payment', innerX + 12, y + 20);
    const cashStr = formatAmt(cashPayment);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(10);
    doc.setTextColor(...inkPrimary);
    doc.text(cashStr, innerX + halfW - 12 - doc.getTextWidth(cashStr), y + 20.5);

    // Bank
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7.8);
    doc.setTextColor(...inkPrimary);
    doc.text('Online Bank Transfer', innerX + halfW + 12, y + 20);
    const bankStr = formatAmt(bankPayment);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(10);
    doc.setTextColor(...inkPrimary);
    doc.text(bankStr, innerX + innerW - 12 - doc.getTextWidth(bankStr), y + 20.5);

    y += 48;
  }

  // 6. Tax Basis & Reconciliation Disclosure
  doc.setFillColor(...tintHeader);
  doc.setDrawColor(...ruleHair);
  doc.setLineWidth(0.6);
  doc.rect(innerX, y, innerW, 42, 'FD');

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.4);
  doc.setTextColor(...inkBody);
  doc.text('Tax Calculation Basis & Statutory Exemption', innerX + 10, y + 15);
  const taxBasisStr =
    taxExempt > 0
      ? `${formatAmt(taxExempt)} Approved Exemption Applied`
      : 'Standard Fully Taxable Basis';
  doc.setTextColor(...inkPrimary);
  doc.text(taxBasisStr, innerX + innerW - 10 - doc.getTextWidth(taxBasisStr), y + 15);

  doc.setDrawColor(...ruleHair);
  doc.line(innerX + 10, y + 22, innerX + innerW - 10, y + 22);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.4);
  doc.setTextColor(...inkMuted);
  doc.text(`Final Taxable Basis: ${formatAmt(taxableIncome)}`, innerX + 10, y + 34);
  const reconStr = `Total Salary Paid Reconciliation: ${formatAmt(netSalary)} (Reconciled)`;
  doc.text(reconStr, innerX + innerW - 10 - doc.getTextWidth(reconStr), y + 34);

  y += 62;

  // 7. Footer Note
  doc.setDrawColor(...ruleLight);
  doc.setLineWidth(0.5);
  doc.line(innerX, y, innerX + innerW, y);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.1);
  doc.setTextColor(...inkMuted);
  const footerNote =
    'This is a computer-generated official salary slip issued by Enterprise HRMS and does not require a physical signature.';
  doc.text(footerNote, pageWidth / 2 - doc.getTextWidth(footerNote) / 2, y + 15);

  const sheetBottom = y + innerPad + 8;

  // Crisp single outer document frame enclosing everything cleanly
  doc.setDrawColor(...ruleLight);
  doc.setLineWidth(0.8);
  doc.rect(margin, sheetTop, contentWidth, sheetBottom - sheetTop, 'D');

  const safeCode = String(empCode || 'EMP').replace(/\s+/g, '_');
  const safeMonth = String(salaryMonth || 'PERIOD').replace(/\s+/g, '_');
  const outFilename = sanitizeFilename(filename || `Salary_Slip_${safeCode}_${safeMonth}.pdf`);
  doc.save(outFilename.endsWith('.pdf') ? outFilename : `${outFilename}.pdf`);
}



