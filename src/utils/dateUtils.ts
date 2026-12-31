/**
 * Pakistan / Standard HRMS Date Formatting and Normalization Utility
 *
 * Primary Display Format: DD-MM-YYYY (e.g. 27-11-2026)
 * Primary DateTime Display: DD-MM-YYYY HH:mm (e.g. 27-11-2026 09:30 AM)
 */

/**
 * Formats any date string, Date object, or timestamp into Pakistan standard DD-MM-YYYY.
 * e.g., '2026-11-27' -> '27-11-2026'
 * e.g., '2026-11-27T08:30:00Z' -> '27-11-2026'
 */
export function formatDate(date: string | Date | null | undefined, fallback = '-'): string {
  if (!date) return fallback;

  if (typeof date === 'string') {
    const clean = date.trim();
    if (!clean) return fallback;

    // Already in DD-MM-YYYY format
    if (/^\d{2}-\d{2}-\d{4}$/.test(clean)) {
      return clean;
    }

    // DD/MM/YYYY or DD.MM.YYYY
    const dmyMatch = clean.match(/^(\d{1,2})[-/.](\d{1,2})[-/.](\d{4})/);
    if (dmyMatch && parseInt(dmyMatch[1], 10) > 12) {
      const d = dmyMatch[1].padStart(2, '0');
      const m = dmyMatch[2].padStart(2, '0');
      const y = dmyMatch[3];
      return `${d}-${m}-${y}`;
    }

    // YYYY-MM-DD or YYYY-MM-DDTHH:mm:ss
    const ymdMatch = clean.match(/^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})/);
    if (ymdMatch) {
      const y = ymdMatch[1];
      const m = ymdMatch[2].padStart(2, '0');
      const d = ymdMatch[3].padStart(2, '0');
      return `${d}-${m}-${y}`;
    }

    // Match DD-MM-YYYY fallback
    if (dmyMatch) {
      const d = dmyMatch[1].padStart(2, '0');
      const m = dmyMatch[2].padStart(2, '0');
      const y = dmyMatch[3];
      return `${d}-${m}-${y}`;
    }
  }

  const d = date instanceof Date ? date : new Date(date);
  if (isNaN(d.getTime())) return String(date || fallback);

  const day = String(d.getDate()).padStart(2, '0');
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const year = d.getFullYear();
  return `${day}-${month}-${year}`;
}

export function formatDateRange(
  startDate: string | Date | null | undefined,
  endDate: string | Date | null | undefined,
  separator = ' to '
): string {
  const s = formatDate(startDate);
  const e = formatDate(endDate);
  if (s === '-' && e === '-') return '-';
  return `${s}${separator}${e}`;
}

/**
 * Formats any datetime into DD-MM-YYYY HH:mm AM/PM.
 */
export function formatDateTime(date: string | Date | null | undefined): string {
  if (!date) return '-';
  const d = date instanceof Date ? date : new Date(date);
  if (isNaN(d.getTime())) return String(date || '-');

  const day = String(d.getDate()).padStart(2, '0');
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const year = d.getFullYear();
  let hours = d.getHours();
  const minutes = String(d.getMinutes()).padStart(2, '0');
  const ampm = hours >= 12 ? 'PM' : 'AM';
  hours = hours % 12 || 12;
  const hh = String(hours).padStart(2, '0');

  return `${day}-${month}-${year} ${hh}:${minutes} ${ampm}`;
}

/**
 * Returns today's date formatted as DD-MM-YYYY (e.g. 27-11-2026).
 */
export function getTodayDate(): string {
  const d = new Date();
  const day = String(d.getDate()).padStart(2, '0');
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const year = d.getFullYear();
  return `${day}-${month}-${year}`;
}

/**
 * Normalizes flexible user input dates (DD-MM-YYYY, DD/MM/YYYY, DD.MM.YYYY, Excel serial)
 * into standard database format: YYYY-MM-DD.
 */
export function parseDateToDb(dateStr: any): string {
  if (!dateStr) return '';
  if (dateStr instanceof Date) {
    const y = dateStr.getFullYear();
    const m = String(dateStr.getMonth() + 1).padStart(2, '0');
    const d = String(dateStr.getDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
  }
  const clean = String(dateStr).trim();
  if (!clean) return '';

  // 1. Excel serial number (e.g. 45840 -> 2025-07-01)
  if (/^\d{5}$/.test(clean)) {
    const serial = parseInt(clean, 10);
    if (serial >= 25000 && serial <= 75000) {
      const excelEpoch = new Date(Date.UTC(1899, 11, 30));
      const parsedDate = new Date(excelEpoch.getTime() + serial * 86400000);
      const y = parsedDate.getUTCFullYear();
      const m = String(parsedDate.getUTCMonth() + 1).padStart(2, '0');
      const d = String(parsedDate.getUTCDate()).padStart(2, '0');
      return `${y}-${m}-${d}`;
    }
  }

  // 2. Matches DD-MM-YYYY, DD/MM/YYYY, DD.MM.YYYY (Pakistan Standard)
  const dmyMatch = clean.match(/^(\d{1,2})[-/.\s](\d{1,2})[-/.\s](\d{2,4})/);
  if (dmyMatch) {
    let part1 = parseInt(dmyMatch[1], 10);
    let part2 = parseInt(dmyMatch[2], 10);
    let year = dmyMatch[3];
    if (year.length === 2) year = `20${year}`;

    let day = String(part1).padStart(2, '0');
    let month = String(part2).padStart(2, '0');

    // If month > 12 and day <= 12, it was MM/DD/YYYY
    if (part1 <= 12 && part2 > 12) {
      month = String(part1).padStart(2, '0');
      day = String(part2).padStart(2, '0');
    }

    return `${year}-${month}-${day}`;
  }

  // 3. Matches YYYY-MM-DD, YYYY/MM/DD, YYYY.MM.DD
  const ymdMatch = clean.match(/^(\d{4})[-/.\s](\d{1,2})[-/.\s](\d{1,2})/);
  if (ymdMatch) {
    const year = ymdMatch[1];
    const month = ymdMatch[2].padStart(2, '0');
    const day = ymdMatch[3].padStart(2, '0');
    return `${year}-${month}-${day}`;
  }

  const d = new Date(clean);
  if (!isNaN(d.getTime())) {
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return `${y}-${m}-${day}`;
  }

  return clean;
}
