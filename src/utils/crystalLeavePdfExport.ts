import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import { formatDateTime } from './dateUtils';

export type CrystalLeaveTone = 'slate' | 'emerald' | 'amber' | 'rose' | 'indigo' | 'blue';

export interface CrystalLeavePdfColumn {
  header: string;
  dataKey: string;
  /** Preferred relative or explicit width weight (auto-scaled cleanly to fit contentWidth). */
  width?: number;
  align?: 'left' | 'center' | 'right';
  /** Render Approved/Pending/Rejected values with subtle matching text color. */
  isStatus?: boolean;
  /** Bold key numeric or identifier text. */
  bold?: boolean;
}

export interface CrystalLeavePdfKpi {
  label: string;
  value: string | number;
  tone?: CrystalLeaveTone;
}

export interface CrystalLeavePdfFooterCell {
  content: string | number;
  colSpan?: number;
  align?: 'left' | 'center' | 'right';
}

export interface CrystalLeavePdfOptions {
  formCode: string;
  title: string;
  subtitle: string;
  companyName: string;
  periodLabel: string;
  generatedAt?: string;
  generatedBy?: string;
  filtersText?: string;
  kpis?: CrystalLeavePdfKpi[];
  showKpi?: boolean;
  showSignatures?: boolean;
  columns: CrystalLeavePdfColumn[];
  rows: Record<string, any>[];
  footerRow?: CrystalLeavePdfFooterCell[];
  filename: string;
  orientation?: 'landscape' | 'portrait';
  format?: 'a4' | 'a3';
  preparedBySubtitle?: string;
}

const TONE_RGB: Record<CrystalLeaveTone, [number, number, number]> = {
  slate: [15, 23, 42],
  emerald: [4, 120, 87],
  amber: [180, 83, 9],
  rose: [190, 18, 60],
  indigo: [67, 56, 202],
  blue: [29, 78, 216],
};

function applyAutoTable(doc: any, options: any): void {
  if (typeof autoTable === 'function') {
    autoTable(doc, options);
  } else if (typeof (autoTable as any)?.default === 'function') {
    (autoTable as any).default(doc, options);
  } else if (typeof doc.autoTable === 'function') {
    doc.autoTable(options);
  } else {
    throw new Error('AutoTable plugin is unavailable.');
  }
}

/**
 * Scales preferred column widths proportionally so their sum fits strictly inside contentWidth.
 * Prevents jspdf-autotable overflow warnings and guarantees zero right-edge clipping.
 */
export function scaleColumnsToWidth(
  columns: Array<{ width?: number }>,
  contentWidth: number
): number[] {
  if (columns.length === 0) return [];
  const raw = columns.map((c) => (typeof c.width === 'number' && c.width > 0 ? c.width : 64));
  const total = raw.reduce((acc, w) => acc + w, 0);
  if (total <= 0) return columns.map(() => contentWidth / columns.length);
  const factor = contentWidth / total;
  const scaled = raw.map((w) => Math.floor(w * factor * 100) / 100);
  // Adjust rounding remainder on the widest column so the table fills cleanly with no overflow
  const sumScaled = scaled.reduce((acc, w) => acc + w, 0);
  const remainder = Math.max(0, Math.round((contentWidth - sumScaled) * 100) / 100);
  if (remainder > 0) {
    let maxIdx = 0;
    for (let i = 1; i < scaled.length; i++) {
      if (scaled[i] > scaled[maxIdx]) maxIdx = i;
    }
    scaled[maxIdx] = Math.round((scaled[maxIdx] + remainder) * 100) / 100;
  }
  return scaled;
}

function getStatusStyle(value: string): { text: [number, number, number]; fill?: [number, number, number] } | null {
  const s = value.trim().toLowerCase();
  if (!s) return null;
  if (s.includes('approved') || s.includes('success') || s.includes('completed')) return { text: [4, 120, 87], fill: [236, 253, 245] };
  if (s.includes('pending') || s.includes('submitted') || s.includes('partial') || s.includes('extended')) return { text: [180, 83, 9], fill: [255, 251, 235] };
  if (s.includes('reject') || s.includes('failed') || s.includes('critical') || s.includes('error')) return { text: [185, 28, 28], fill: [254, 242, 242] };
  if (s.includes('cancel') || s.includes('withdraw')) return { text: [71, 85, 105], fill: [241, 245, 249] };
  return null;
}

/**
 * Generates a clean, bright, institutional A4/A3 vector PDF matching the live Crystal Reports view.
 * No heavy black banner; crisp white header, bordered KPI strip, repeating table header, proper colSpan totals,
 * non-splitting rows, institutional signatures, and "Page X of Y" footer on every page.
 */
export async function exportCrystalLeaveReportToPDF(options: CrystalLeavePdfOptions): Promise<void> {
  const {
    formCode,
    title,
    subtitle,
    companyName,
    periodLabel,
    generatedAt,
    generatedBy = 'HR Officer',
    filtersText,
    kpis = [],
    showKpi = true,
    showSignatures = true,
    columns,
    rows,
    footerRow,
    filename,
    orientation = 'landscape',
    format = 'a4',
    preparedBySubtitle = 'HR / Leave Administration Officer',
  } = options;

  const doc = new jsPDF({
    orientation,
    unit: 'pt',
    format,
  });

  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const marginX = format === 'a3' ? 22 : 26;
  const marginTop = 24;
  const marginBottom = 34;
  const contentWidth = pageWidth - marginX * 2;
  const isDense = columns.length > 13;
  const isUltraDense = columns.length > 22;

  // 1. Clean White Institutional Header (matches live screen)
  let y = marginTop;

  // Left column: Company + Title + Subtitle + optional filter scope
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8);
  doc.setTextColor(100, 116, 139); // slate-500
  doc.text((companyName || 'CONSOLIDATED OPERATING ENTITIES').toUpperCase(), marginX, y + 8);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(14.5);
  doc.setTextColor(15, 23, 42); // slate-900
  doc.text(title, marginX, y + 25);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.2);
  doc.setTextColor(71, 85, 105); // slate-600
  doc.text(`${subtitle}  •  ${periodLabel}`, marginX, y + 38);

  let headerBottomY = y + 46;
  if (filtersText && filtersText.trim()) {
    doc.setFontSize(7.4);
    doc.setTextColor(100, 116, 139);
    const wrapped = doc.splitTextToSize(`Filters: ${filtersText.trim()}`, contentWidth * 0.68);
    doc.text(wrapped, marginX, y + 49);
    headerBottomY = Math.max(headerBottomY, y + 49 + (wrapped.length - 1) * 9 + 6);
  }

  // Right column: Form code + Generated (dd-mm-yyyy hh:mm AM/PM) + By
  const rightX = pageWidth - marginX;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.5);
  doc.setTextColor(15, 23, 42);
  doc.text(`Form: ${formCode}`, rightX, y + 9, { align: 'right' });

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.6);
  doc.setTextColor(71, 85, 105);
  const genLabel = formatDateTime(generatedAt || new Date());
  doc.text(`Generated: ${genLabel}`, rightX, y + 21, { align: 'right' });
  doc.text(`By: ${generatedBy}`, rightX, y + 32, { align: 'right' });

  // Crisp slate-900 bottom rule under header
  doc.setDrawColor(15, 23, 42);
  doc.setLineWidth(1.4);
  doc.line(marginX, headerBottomY, rightX, headerBottomY);
  y = headerBottomY;

  // 2. Clean Bordered KPI Strip (matches live grid divider strip)
  if (showKpi && kpis.length > 0) {
    const stripHeight = 36;
    doc.setDrawColor(203, 213, 225); // slate-300
    doc.setLineWidth(0.6);
    doc.setFillColor(255, 255, 255);
    doc.rect(marginX, y, contentWidth, stripHeight, 'FD');

    const colW = contentWidth / kpis.length;
    kpis.forEach((kpi, idx) => {
      const cellX = marginX + idx * colW;
      if (idx > 0) {
        doc.setDrawColor(226, 232, 240); // slate-200
        doc.setLineWidth(0.5);
        doc.line(cellX, y, cellX, y + stripHeight);
      }
      const centerX = cellX + colW / 2;

      doc.setFont('helvetica', 'bold');
      doc.setFontSize(6.2);
      doc.setTextColor(100, 116, 139);
      doc.text(String(kpi.label).toUpperCase(), centerX, y + 13, { align: 'center' });

      const rgb = TONE_RGB[kpi.tone || 'slate'];
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(10.5);
      doc.setTextColor(rgb[0], rgb[1], rgb[2]);
      doc.text(String(kpi.value), centerX, y + 27, { align: 'center' });
    });

    y += stripHeight;
  }

  // 3. Vector AutoTable with exact proportional widths, non-splitting rows, repeating header, proper colSpan footer
  const colWidths = scaleColumnsToWidth(columns, contentWidth);
  const columnStyles: Record<number, any> = {};
  columns.forEach((col, idx) => {
    columnStyles[idx] = {
      cellWidth: colWidths[idx],
      halign: col.align || 'left',
      fontStyle: col.bold ? 'bold' : 'normal',
    };
  });

  const headRow = columns.map((c) => ({
    content: c.header.toUpperCase(),
    styles: {
      halign: c.align || 'left',
    },
  }));

  const bodyRows = rows.map((row) => {
    if (row._rowKind === 'groupHeader') {
      return [
        {
          content: String(row._rowLabel ?? ''),
          colSpan: columns.length,
          styles: {
            halign: 'left',
            fontStyle: 'bold',
            fontSize: isUltraDense ? 5.2 : isDense ? 6.0 : 6.9,
            fillColor: [226, 232, 240],
            textColor: [15, 23, 42],
            cellPadding: { top: 4.5, right: 6, bottom: 4.5, left: 6 },
            lineColor: [148, 163, 184],
            lineWidth: { top: 0.9, right: 0.45, bottom: 0.6, left: 0.45 },
          },
        },
      ];
    }
    if (row._rowKind === 'groupSubtotal') {
      return [
        {
          content: String(row._rowLabel ?? ''),
          colSpan: columns.length,
          styles: {
            halign: 'left',
            fontStyle: 'bold',
            fontSize: isUltraDense ? 4.8 : isDense ? 5.6 : 6.3,
            fillColor: [241, 245, 249],
            textColor: [51, 65, 85],
            cellPadding: { top: 3.5, right: 6, bottom: 3.5, left: 6 },
            lineColor: [203, 213, 225],
            lineWidth: { top: 0.5, right: 0.45, bottom: 0.8, left: 0.45 },
          },
        },
      ];
    }
    return columns.map((col) => {
      const val = row[col.dataKey];
      if (val === null || val === undefined || val === '') return '—';
      if (typeof val === 'boolean') return val ? 'Yes' : 'No';
      return String(val);
    });
  });

  const footMatrix =
    footerRow && footerRow.length > 0
      ? [
          footerRow.map((cell) => ({
            content: String(cell.content ?? ''),
            colSpan: cell.colSpan || 1,
            styles: {
              halign: cell.align || 'left',
              fontStyle: 'bold',
              fillColor: [241, 245, 249], // slate-100
              textColor: [15, 23, 42],
              lineColor: [203, 213, 225],
              lineWidth: 0.5,
            },
          })),
        ]
      : undefined;

  applyAutoTable(doc, {
    startY: y,
    tableWidth: contentWidth,
    head: [headRow],
    body: bodyRows,
    foot: footMatrix,
    margin: { left: marginX, right: marginX, top: marginTop, bottom: marginBottom },
    rowPageBreak: 'avoid',
    showHead: 'everyPage',
    showFoot: 'lastPage',
    theme: 'grid',
    styles: {
      font: 'helvetica',
      lineColor: [226, 232, 240], // slate-200
      lineWidth: 0.45,
      overflow: 'linebreak',
      valign: 'middle',
    },
    headStyles: {
      fillColor: [15, 23, 42], // slim slate-900 table column bar (matches live report)
      textColor: [255, 255, 255],
      fontStyle: 'bold',
      fontSize: isUltraDense ? 4.6 : isDense ? 5.5 : 6.1,
      cellPadding: isUltraDense
        ? { top: 3, right: 1.5, bottom: 3, left: 1.5 }
        : isDense
        ? { top: 4, right: 3.5, bottom: 4, left: 3 }
        : { top: 5, right: 5, bottom: 5, left: 4.5 },
      lineColor: [51, 65, 85],
      lineWidth: 0.45,
    },
    bodyStyles: {
      textColor: [30, 41, 59], // slate-800
      fontSize: isUltraDense ? 4.8 : isDense ? 5.6 : 6.7,
      cellPadding: isUltraDense
        ? { top: 2.4, right: 1.5, bottom: 2.4, left: 1.5 }
        : isDense
        ? { top: 3.2, right: 3.5, bottom: 3.2, left: 3 }
        : { top: 4, right: 5, bottom: 4, left: 4.5 },
    },
    alternateRowStyles: {
      fillColor: [248, 250, 252], // slate-50
    },
    footStyles: {
      fillColor: [241, 245, 249],
      textColor: [15, 23, 42],
      fontSize: isUltraDense ? 4.7 : isDense ? 5.4 : 6.4,
      cellPadding: isUltraDense
        ? { top: 3, right: 1.5, bottom: 3, left: 1.5 }
        : isDense
        ? { top: 4, right: 3.5, bottom: 4, left: 3 }
        : { top: 5, right: 5, bottom: 5, left: 4.5 },
      lineColor: [15, 23, 42],
      lineWidth: 0.6,
    },
    columnStyles,
    didParseCell: (dataCell: any) => {
      if (dataCell.section === 'body') {
        const rawRow = rows[dataCell.row.index];
        if (rawRow?._rowKind === 'groupHeader' || rawRow?._rowKind === 'groupSubtotal') {
          return;
        }
        const col = columns[dataCell.column.index];
        if (col?.isStatus) {
          const st = getStatusStyle(String(dataCell.cell.raw ?? ''));
          if (st) {
            dataCell.cell.styles.textColor = st.text;
            dataCell.cell.styles.fontStyle = 'bold';
            if (st.fill) dataCell.cell.styles.fillColor = st.fill;
          }
        }
      }
      if (dataCell.section === 'foot') {
        dataCell.cell.styles.lineWidth = { top: 1.1, right: 0.45, bottom: 0.7, left: 0.45 };
        dataCell.cell.styles.lineColor = [15, 23, 42];
      }
    },
  });

  // 4. Institutional Sign-off Block (never split or pushed into footer)
  if (showSignatures) {
    const finalY: number = (doc as any).lastAutoTable?.finalY ?? y + 40;
    const blockHeight = 56;
    let sigY = finalY + 34;

    if (sigY + blockHeight - 16 > pageHeight - marginBottom) {
      doc.addPage();
      sigY = marginTop + 36;
    }

    const gap = 36;
    const lineW = (contentWidth - gap * 2) / 3;
    const signers = [
      { role: 'Prepared By', desc: preparedBySubtitle },
      { role: 'Verified By', desc: 'Head of Department / Operations' },
      { role: 'Approved By', desc: 'Manager Human Resources' },
    ];

    signers.forEach((s, idx) => {
      const sx = marginX + idx * (lineW + gap);
      doc.setDrawColor(148, 163, 184); // slate-400
      doc.setLineWidth(0.7);
      doc.line(sx, sigY, sx + lineW, sigY);

      doc.setFont('helvetica', 'bold');
      doc.setFontSize(8);
      doc.setTextColor(15, 23, 42);
      doc.text(s.role, sx, sigY + 12);

      doc.setFont('helvetica', 'normal');
      doc.setFontSize(7.2);
      doc.setTextColor(100, 116, 139);
      doc.text(s.desc, sx, sigY + 22);
    });
  }

  // 5. Stamp crisp footer + exact "Page X of Y" on every page
  const totalPages = doc.getNumberOfPages();
  for (let p = 1; p <= totalPages; p++) {
    doc.setPage(p);
    const footerY = pageHeight - 16;

    doc.setDrawColor(226, 232, 240);
    doc.setLineWidth(0.5);
    doc.line(marginX, footerY - 10, rightX, footerY - 10);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(6.8);
    doc.setTextColor(100, 116, 139);
    doc.text(`${formCode}  •  ${title}  •  ${companyName}`, marginX, footerY);
    doc.text(`Page ${p} of ${totalPages}`, rightX, footerY, { align: 'right' });
  }

  doc.save(filename.endsWith('.pdf') ? filename : `${filename}.pdf`);
}
