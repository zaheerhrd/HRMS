import React, { useState, useEffect } from 'react';
import {
  UploadCloud,
  FileSpreadsheet,
  Download,
  CheckCircle2,
  AlertCircle,
  AlertTriangle,
  History,
  RotateCcw,
  RefreshCw,
  Search,
  Filter,
  Users,
  Building2,
  Clock,
  Calendar,
  DollarSign,
  ArrowRight,
  ArrowLeft,
  ChevronRight,
  ShieldCheck,
  FileCheck,
  X,
  Eye,
  Info,
  Database,
} from 'lucide-react';
import { SqlDumpImportPanel } from '../SqlDumpImportPanel.tsx';
import * as XLSX from '../../../utils/excelAdapter.ts';
import { useAuth } from '../../../context/AuthContext.tsx';
import { useCompany } from '../../../context/CompanyContext.tsx';
import {
  BulkImportType,
  BulkImportModule,
  ImportMode,
  BulkImportTemplate,
  ValidationResponse,
  ColumnMappingItem,
  BulkImportBatch,
} from '../../../types/bulkImport.ts';
import { formatDate } from '../../../utils/dateUtils.ts';
import { formatModuleLabel, formatStatusLabel } from '../../../utils/uiLabels.ts';

export const BulkDataImportView: React.FC = () => {
  const { authFetch, dbUser } = useAuth();
  const { selectedCompanyId, companies } = useCompany();
  const [targetCompanyId, setTargetCompanyId] = useState<string>(selectedCompanyId || 'ALL');
  const [historyCompanyFilter, setHistoryCompanyFilter] = useState<string>('ALL');

  useEffect(() => {
    if (selectedCompanyId && targetCompanyId === 'ALL') {
      setTargetCompanyId(selectedCompanyId);
    }
  }, [selectedCompanyId]);

  // Navigation tab
  const [activeTab, setActiveTab] = useState<'import' | 'history' | 'sql-import'>('import');

  // Templates
  const [templates, setTemplates] = useState<BulkImportTemplate[]>([]);
  const [selectedType, setSelectedType] = useState<BulkImportType>('EMPLOYEE_MASTER');
  const [selectedModuleFilter, setSelectedModuleFilter] = useState<string>('ALL');

  // Wizard Step (1: Select, 2: Upload, 3: Mapping, 4: Preview/Validate, 5: Result)
  const [currentStep, setCurrentStep] = useState<number>(1);

  // File & Mapping State
  const [uploadedFile, setUploadedFile] = useState<File | null>(null);
  const [parsedRows, setParsedRows] = useState<Record<string, any>[]>([]);
  const [fileHeaders, setFileHeaders] = useState<string[]>([]);
  const [columnMappings, setColumnMappings] = useState<ColumnMappingItem[]>([]);
  const [importMode, setImportMode] = useState<ImportMode>('INSERT_ONLY');

  // Validation State
  const [validating, setValidating] = useState<boolean>(false);
  const [validationResult, setValidationResult] = useState<ValidationResponse | null>(null);
  const [validationViewTab, setValidationViewTab] = useState<'all' | 'errors' | 'diffs'>('all');

  // Execution State
  const [importing, setImporting] = useState<boolean>(false);
  const [executionResult, setExecutionResult] = useState<any | null>(null);
  const [showConfirmModal, setShowConfirmModal] = useState<boolean>(false);

  // History State
  const [historyBatches, setHistoryBatches] = useState<BulkImportBatch[]>([]);
  const [historyLoading, setHistoryLoading] = useState<boolean>(false);
  const [historySearch, setHistorySearch] = useState<string>('');
  const [selectedBatchDetails, setSelectedBatchDetails] = useState<{
    batch: BulkImportBatch;
    errors: any[];
    records: any[];
  } | null>(null);
  const [rollbackNotes, setRollbackNotes] = useState<string>('');
  const [rollingBack, setRollingBack] = useState<boolean>(false);
  const [showRollbackModal, setShowRollbackModal] = useState<boolean>(false);
  const [toast, setToast] = useState<{ type: 'success' | 'error' | 'info'; message: string } | null>(null);

  const showToast = (message: string, type: 'success' | 'error' | 'info' = 'info') => {
    setToast({ type, message });
    setTimeout(() => {
      setToast((curr) => (curr?.message === message ? null : curr));
    }, 5000);
  };

  // Load templates on mount
  useEffect(() => {
    fetchTemplates();
  }, []);

  // Load history when tab is opened or company filter changes
  useEffect(() => {
    if (activeTab === 'history') {
      fetchHistory();
    }
  }, [activeTab, historyCompanyFilter]);

  const fetchTemplates = async () => {
    try {
      const res = await authFetch('/api/bulk-import/templates');
      if (res.ok) {
        const data = await res.json();
        setTemplates(data);
        let preselectType: string | null = null;
        try {
          preselectType = sessionStorage.getItem('bulk_import_preselect_type');
          if (preselectType) {
            sessionStorage.removeItem('bulk_import_preselect_type');
          }
        } catch {
          preselectType = null;
        }
        const preselectTmpl = preselectType
          ? data.find((t: any) => t.importType === preselectType)
          : null;
        if (preselectTmpl) {
          setSelectedType(preselectTmpl.importType);
          setSelectedModuleFilter(preselectTmpl.module || 'ALL');
          if (preselectTmpl.supportedModes?.length > 0) {
            setImportMode(preselectTmpl.supportedModes[0]);
          }
          setCurrentStep(2);
        } else {
          const currentTmpl = data.find((t: any) => t.importType === selectedType) || data[0];
          if (currentTmpl?.supportedModes?.length > 0) {
            setImportMode(currentTmpl.supportedModes[0]);
          }
        }
      }
    } catch (err) {
      console.error('Failed to load import templates:', err);
    }
  };

  const fetchHistory = async () => {
    try {
      setHistoryLoading(true);
      const compParam = historyCompanyFilter && historyCompanyFilter !== 'ALL' ? `?companyId=${historyCompanyFilter}` : '';
      const res = await authFetch(`/api/bulk-import/batches${compParam}`);
      if (res.ok) {
        const data = await res.json();
        setHistoryBatches(data);
      }
    } catch (err) {
      console.error('Failed to load history:', err);
    } finally {
      setHistoryLoading(false);
    }
  };

  const activeTemplate = templates.find((t) => t.importType === selectedType) || templates[0];

  // Handle template selection
  const handleSelectTemplate = (type: BulkImportType) => {
    setSelectedType(type);
    const tmpl = templates.find((t) => t.importType === type);
    if (tmpl && tmpl.supportedModes.length > 0) {
      setImportMode(tmpl.supportedModes[0]);
    }
    // Reset file and wizard steps
    setUploadedFile(null);
    setParsedRows([]);
    setFileHeaders([]);
    setColumnMappings([]);
    setValidationResult(null);
    setExecutionResult(null);
    setCurrentStep(2);
  };

  // Download template helper
  const handleDownloadTemplate = async (format: 'xlsx' | 'csv') => {
    try {
      const res = await authFetch(`/api/bulk-import/templates/${selectedType}/download?format=${format}`);
      if (!res.ok) {
        showToast('Failed to download template', 'error');
        return;
      }
      const blob = await res.blob();
      const url = window.URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `${selectedType.toLowerCase()}_template.${format}`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      window.URL.revokeObjectURL(url);
      showToast(`Template (${format.toUpperCase()}) downloaded successfully`, 'success');
    } catch (err: any) {
      showToast(err.message || 'Download failed', 'error');
    }
  };

  // File upload parser (supports .xlsx and .csv)
  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setUploadedFile(file);
    const reader = new FileReader();

    reader.onload = async (event) => {
      try {
        const buffer = event.target?.result as ArrayBuffer;
        const lowerName = file.name.toLowerCase();
        const isCsv = lowerName.endsWith('.csv');
        if (lowerName.endsWith('.xls')) {
          showToast('Legacy .xls format is not supported. Please save the file as .xlsx or .csv and upload again.', 'error');
          return;
        }
        // For CSV, parse literally so DD-MM-YYYY text is never coerced into US dates.
        // For Excel (.xlsx), ExcelJS preserves date objects, serials, and number formats cleanly.
        const workbook = await XLSX.readWorkbook(buffer, {
          type: 'array',
          raw: isCsv,
          cellNF: !isCsv,
          cellDates: false,
          isCsv,
        });
        const firstSheetName = workbook.SheetNames[0];
        const sheet = workbook.Sheets[firstSheetName];

        if (!sheet || !sheet['!ref']) {
          showToast('The uploaded file appears to be empty. Please verify the content.', 'error');
          return;
        }

        const is1904 = Boolean(workbook.Workbook?.WBProps?.date1904);
        const excelEpoch = is1904 ? Date.UTC(1904, 0, 1) : Date.UTC(1899, 11, 30);

        const excelSerialToDmy = (serial: number): string => {
          const wholeDays = Math.floor(serial);
          const pDate = new Date(excelEpoch + wholeDays * 86400000);
          const y = pDate.getUTCFullYear();
          const m = String(pDate.getUTCMonth() + 1).padStart(2, '0');
          const d = String(pDate.getUTCDate()).padStart(2, '0');
          return `${d}-${m}-${y}`;
        };

        const dateObjToDmy = (dt: Date): string => {
          const y = dt.getUTCFullYear();
          const m = String(dt.getUTCMonth() + 1).padStart(2, '0');
          const d = String(dt.getUTCDate()).padStart(2, '0');
          return `${d}-${m}-${y}`;
        };

        const serialToHhmm = (serial: number): string => {
          const totalMins = Math.round((serial - Math.floor(serial)) * 1440) % 1440;
          const hh = String(Math.floor(totalMins / 60)).padStart(2, '0');
          const mm = String(totalMins % 60).padStart(2, '0');
          return `${hh}:${mm}`;
        };

        // Match template-declared date columns in case a custom header lacks the word "date"
        const templateDateKeys = new Set(
          (activeTemplate?.columns || [])
            .filter((c) => c.type === 'date')
            .flatMap((c) => [c.key, c.name, ...(c.aliases || [])])
            .map((s) => String(s || '').toLowerCase().replace(/[\s_(*)-]/g, ''))
            .filter(Boolean)
        );

        const normalizeHeaderKey = (val: unknown): string =>
          String(val || '').toLowerCase().replace(/[\s_(*)-]/g, '');

        const headerLooksLikeTime = (val: unknown): boolean => {
          if (typeof val !== 'string') return false;
          const norm = normalizeHeaderKey(val);
          return (norm.includes('time') || norm.includes('punch')) && !norm.includes('date');
        };

        const headerLooksLikeDate = (val: unknown): boolean => {
          if (typeof val !== 'string') return false;
          const norm = normalizeHeaderKey(val);
          if (!norm || headerLooksLikeTime(val)) return false;
          return (
            templateDateKeys.has(norm) ||
            norm.includes('date') ||
            norm.includes('dob') ||
            norm.includes('doj') ||
            norm.includes('expiry') ||
            norm.includes('leavefrom') ||
            norm.includes('leaveto') ||
            norm.includes('effectivefrom') ||
            norm.includes('effectiveto') ||
            norm.includes('ddmmyyyy') ||
            norm.includes('yyyymmdd') ||
            norm.includes('startdate') ||
            norm.includes('enddate') ||
            norm === 'from' ||
            norm === 'to' ||
            norm === 'start' ||
            norm === 'end'
          );
        };

        // Rewrite Excel date/time cells directly on the worksheet BEFORE sheet_to_json runs.
        // This guarantees SheetJS can never format a date serial as US "m/d/yy" (e.g. 12-Aug -> 8/12/26),
        // even when row 1 is a blank/title row or headers use short labels like "From" / "To".
        const range = XLSX.utils.decode_range(sheet['!ref']);
        const dateColIndices = new Set<number>();
        const timeColIndices = new Set<number>();
        const headerScanEnd = Math.min(range.e.r, range.s.r + 3);

        for (let r = range.s.r; r <= headerScanEnd; r++) {
          for (let c = range.s.c; c <= range.e.c; c++) {
            const cell = sheet[XLSX.utils.encode_cell({ r, c })];
            // Only inspect string header cells — Date.prototype.toString() contains "(Coordinated Universal Time)"
            // which would falsely match the time-column check on data rows within the scan window.
            if (!cell || typeof cell.v !== 'string') continue;
            if (headerLooksLikeDate(cell.v)) {
              dateColIndices.add(c);
            } else if (headerLooksLikeTime(cell.v) && !dateColIndices.has(c)) {
              timeColIndices.add(c);
            }
          }
        }
        for (const c of dateColIndices) {
          timeColIndices.delete(c);
        }

        if (!isCsv) {
          for (let r = range.s.r; r <= range.e.r; r++) {
            for (let c = range.s.c; c <= range.e.c; c++) {
              const addr = XLSX.utils.encode_cell({ r, c });
              const cell = sheet[addr];
              if (!cell) continue;

              if (cell.t === 'd' && cell.v instanceof Date && !isNaN(cell.v.getTime())) {
                const isTimeFmt = XLSX.isTimeOnlyFormat(cell.z);
                const isKnownDateCol = dateColIndices.has(c);
                const isKnownTimeCol = timeColIndices.has(c);
                // Never flip a known date column into "00:00" / HH:mm, even if Excel attached a time-only numFmt.
                const treatAsTime =
                  isKnownTimeCol ||
                  (!isKnownDateCol && (isTimeFmt || cell.v.getUTCFullYear() < 1920));
                const formatted = treatAsTime
                  ? `${String(cell.v.getUTCHours()).padStart(2, '0')}:${String(cell.v.getUTCMinutes()).padStart(2, '0')}`
                  : dateObjToDmy(cell.v);
                sheet[addr] = { t: 's', v: formatted, w: formatted };
              } else if (cell.t === 'n' && Number.isFinite(cell.v)) {
                const fmtStr = cell.z != null ? String(cell.z).trim() : '';
                const isFmtDate =
                  fmtStr !== '' &&
                  fmtStr.toLowerCase() !== 'general' &&
                  fmtStr !== '@' &&
                  XLSX.SSF.is_date(cell.z as any);

                if (
                  cell.v >= 25000 &&
                  cell.v <= 75000 &&
                  (isFmtDate || dateColIndices.has(c)) &&
                  !timeColIndices.has(c)
                ) {
                  const dmy = excelSerialToDmy(cell.v);
                  sheet[addr] = { t: 's', v: dmy, w: dmy };
                } else if (
                  cell.v >= 0 &&
                  cell.v < 1 &&
                  (isFmtDate || timeColIndices.has(c)) &&
                  !dateColIndices.has(c)
                ) {
                  const hhmm = serialToHhmm(cell.v);
                  sheet[addr] = { t: 's', v: hhmm, w: hhmm };
                }
              }
            }
          }
        }

        // Now sheet_to_json preserves leading zeros on IDs/CNIC/phones while all date/time cells
        // are already locked in as exact DD-MM-YYYY / HH:mm strings.
        const rawJson: any[] = XLSX.utils.sheet_to_json(sheet, {
          defval: '',
          raw: false,
        });

        if (!rawJson || rawJson.length === 0) {
          showToast('The uploaded file appears to be empty. Please verify the content.', 'error');
          return;
        }

        // Sanitize string representations for consistent DD-MM-YYYY and HH:mm display
        const sanitizedRaw = rawJson.map((row) => {
          const cleanRow: Record<string, any> = {};
          for (const [k, v] of Object.entries(row)) {
            const isTimeCol = headerLooksLikeTime(k);
            const isDateCol = headerLooksLikeDate(k);

            if (typeof v === 'string') {
              const trimmed = v.trim();
              if (isTimeCol && trimmed.includes('T')) {
                const matchIso = trimmed.match(/T(\d{1,2}:\d{2})/i);
                cleanRow[k] = matchIso ? matchIso[1] : trimmed;
              } else if (isDateCol) {
                // Normalize any YYYY-MM-DD input to DD-MM-YYYY for consistent UI display
                const ymd = trimmed.match(/^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})/);
                if (ymd) {
                  cleanRow[k] = `${ymd[3].padStart(2, '0')}-${ymd[2].padStart(2, '0')}-${ymd[1]}`;
                } else {
                  cleanRow[k] = trimmed.replace(/[/.]/g, '-');
                }
              } else {
                cleanRow[k] = trimmed;
              }
            } else {
              cleanRow[k] = v;
            }
          }
          return cleanRow;
        });

        // Detect file headers from first row
        const headers = Object.keys(sanitizedRaw[0] || {});
        setFileHeaders(headers);

        // Filter out instruction rows and secondary display header rows (e.g. containing '(*)' or '[TEXT]')
        const filteredData = sanitizedRaw.filter((r) => {
          const values = Object.values(r).map((v) => String(v || '').trim());
          if (values.some((v) => v.startsWith('[') && v.includes(']'))) return false;
          if (values.some((v) => v.includes('(*)'))) return false;
          return values.some((v) => v !== '');
        });

        if (filteredData.length === 0) {
          showToast('No valid data rows found in the uploaded file.', 'error');
          return;
        }

        setParsedRows(filteredData);

        // Auto-match column mappings based on aliases, exact keys, and display names
        autoMatchColumns(headers);

        setCurrentStep(3); // Proceed to column mapping
      } catch (err) {
        console.error('Error parsing file:', err);
        showToast('Could not parse the selected file. Ensure it is a valid .xlsx or .csv file.', 'error');
      }
    };

    reader.readAsArrayBuffer(file);
  };

  // Column auto-matching engine
  const autoMatchColumns = (headers: string[]) => {
    if (!activeTemplate) return;

    const findCol = (key: string) => activeTemplate.columns.find((c) => c.key === key);

    const initialMappings: ColumnMappingItem[] = headers.map((header) => {
      const cleanHeader = header
        .replace(/\(\*\)/g, '')
        .replace(/\*/g, '')
        .replace(/[/_.-]+/g, ' ')
        .replace(/\s+/g, ' ')
        .trim()
        .toLowerCase();
      const rawLower = header.trim().toLowerCase();

      // 1. Exact match on key or display name
      const exactCol = activeTemplate.columns.find(
        (c) =>
          c.key.toLowerCase() === rawLower ||
          c.key.toLowerCase().replace(/_/g, ' ') === cleanHeader ||
          c.name.toLowerCase() === rawLower ||
          c.name.replace(/\(\*\)/g, '').replace(/\*/g, '').replace(/[/_.-]+/g, ' ').replace(/\s+/g, ' ').trim().toLowerCase() === cleanHeader
      );
      if (exactCol) {
        return {
          uploadedColumn: header,
          hrmsField: exactCol.key,
          confidence: 'EXACT',
          matched: true,
        };
      }

      // 2. Exact match on defined aliases
      const exactAliasCol = activeTemplate.columns.find((c) =>
        c.aliases?.some((a) => {
          const cleanAlias = a.toLowerCase().replace(/[/_.-]+/g, ' ').replace(/\s+/g, ' ').trim();
          return a.toLowerCase().trim() === rawLower || cleanAlias === cleanHeader;
        })
      );
      if (exactAliasCol) {
        return {
          uploadedColumn: header,
          hrmsField: exactAliasCol.key,
          confidence: 'EXACT',
          matched: true,
        };
      }

      // 3. Domain-specific smart heuristics for common user headers (most specific first)
      if (
        cleanHeader.includes('reporting') ||
        cleanHeader.includes('line manager') ||
        cleanHeader.includes('reports to') ||
        cleanHeader === 'manager' ||
        cleanHeader.includes('manager id') ||
        cleanHeader.includes('manager name') ||
        cleanHeader.includes('supervisor') ||
        cleanHeader === 'hod'
      ) {
        const mgrCol = findCol('reporting_manager_emp_id');
        if (mgrCol) return { uploadedColumn: header, hrmsField: mgrCol.key, confidence: 'FUZZY', matched: true };
      }

      if (cleanHeader.includes('cnic') || cleanHeader === 'nic' || cleanHeader.includes('national id') || cleanHeader.includes('identity card')) {
        if (cleanHeader.includes('expir') || cleanHeader.includes('valid')) {
          const expCol = findCol('cnic_expiry');
          if (expCol) return { uploadedColumn: header, hrmsField: expCol.key, confidence: 'FUZZY', matched: true };
        }
        const cnicCol = findCol('cnic');
        if (cnicCol) return { uploadedColumn: header, hrmsField: cnicCol.key, confidence: 'FUZZY', matched: true };
      }

      if (cleanHeader.includes('emergency') && cleanHeader.includes('address')) {
        const emgAddrCol = findCol('emergency_contact_address');
        if (emgAddrCol) return { uploadedColumn: header, hrmsField: emgAddrCol.key, confidence: 'FUZZY', matched: true };
      }

      if (cleanHeader.includes('permanent') && (cleanHeader.includes('address') || cleanHeader.includes('resid'))) {
        const permCol = findCol('permanent_address');
        if (permCol) return { uploadedColumn: header, hrmsField: permCol.key, confidence: 'FUZZY', matched: true };
      }

      if (
        cleanHeader === 'address' ||
        cleanHeader === 'addresses' ||
        cleanHeader.includes('current address') ||
        cleanHeader.includes('residence') ||
        cleanHeader.includes('residential address') ||
        cleanHeader.includes('home address') ||
        cleanHeader.includes('present address') ||
        cleanHeader.includes('mailing address') ||
        cleanHeader.includes('postal address') ||
        cleanHeader.includes('employee address') ||
        cleanHeader.includes('street address')
      ) {
        const addrCol = findCol('address');
        if (addrCol) return { uploadedColumn: header, hrmsField: addrCol.key, confidence: 'FUZZY', matched: true };
      }

      if (cleanHeader.includes('iban')) {
        const ibanCol = findCol('iban');
        if (ibanCol) return { uploadedColumn: header, hrmsField: ibanCol.key, confidence: 'FUZZY', matched: true };
      }

      if (cleanHeader.includes('account') && (cleanHeader.includes('title') || cleanHeader.includes('holder'))) {
        const titleCol = findCol('account_title');
        if (titleCol) return { uploadedColumn: header, hrmsField: titleCol.key, confidence: 'FUZZY', matched: true };
      }

      if (
        (cleanHeader.includes('account') || cleanHeader.includes('a c') || cleanHeader.includes('acc ')) &&
        (cleanHeader.includes('num') || cleanHeader.includes('no') || cleanHeader === 'bank account' || cleanHeader.includes('a c'))
      ) {
        const accCol = findCol('account_number');
        if (accCol) return { uploadedColumn: header, hrmsField: accCol.key, confidence: 'FUZZY', matched: true };
      }

      if (cleanHeader.includes('branch') && cleanHeader.includes('code')) {
        const bCodeCol = findCol('branch_code');
        if (bCodeCol) return { uploadedColumn: header, hrmsField: bCodeCol.key, confidence: 'FUZZY', matched: true };
      }

      if (cleanHeader.includes('branch')) {
        const branchCol = findCol('branch_name');
        if (branchCol) return { uploadedColumn: header, hrmsField: branchCol.key, confidence: 'FUZZY', matched: true };
      }

      if (
        (cleanHeader.includes('bank') && (cleanHeader.includes('name') || cleanHeader === 'bank' || cleanHeader.includes('detail') || cleanHeader.includes('info'))) ||
        cleanHeader === 'bank details' ||
        cleanHeader === 'bank detail'
      ) {
        const bankCol = findCol('bank_name');
        if (bankCol) return { uploadedColumn: header, hrmsField: bankCol.key, confidence: 'FUZZY', matched: true };
      }

      // 4. General substring alias match scored by specificity (longest alias first)
      let bestColKey = '';
      let bestScore = 0;
      for (const c of activeTemplate.columns) {
        for (const a of c.aliases || []) {
          const cleanAlias = a.toLowerCase().replace(/[/_.-]+/g, ' ').replace(/\s+/g, ' ').trim();
          if (cleanAlias.length > 2 && (cleanHeader.includes(cleanAlias) || cleanAlias.includes(cleanHeader))) {
            const score = Math.min(cleanAlias.length, cleanHeader.length) * 10 + cleanAlias.length;
            if (score > bestScore) {
              bestScore = score;
              bestColKey = c.key;
            }
          }
        }
      }
      if (bestColKey) {
        return {
          uploadedColumn: header,
          hrmsField: bestColKey,
          confidence: 'FUZZY',
          matched: true,
        };
      }

      return {
        uploadedColumn: header,
        hrmsField: '',
        confidence: 'NONE',
        matched: false,
      };
    });

    setColumnMappings(initialMappings);
  };

  const handleUpdateMapping = (uploadedColumn: string, targetField: string) => {
    setColumnMappings((prev) =>
      prev.map((m) =>
        m.uploadedColumn === uploadedColumn
          ? {
              ...m,
              hrmsField: targetField,
              matched: Boolean(targetField),
              confidence: 'MANUAL',
            }
          : m
      )
    );
  };

  // Stage 1: Validate payload
  const handleRunValidation = async () => {
    if (!uploadedFile || parsedRows.length === 0) return;

    try {
      setValidating(true);
      const res = await authFetch('/api/bulk-import/validate', {
        method: 'POST',
        body: JSON.stringify({
          importType: selectedType,
          importMode,
          companyId: targetCompanyId === 'ALL' ? null : targetCompanyId,
          columnMappings,
          rawRows: parsedRows,
          fileName: uploadedFile.name,
          fileSize: uploadedFile.size,
        }),
      });

      if (res.ok) {
        const data: ValidationResponse = await res.json();
        setValidationResult(data);
        setCurrentStep(4); // Move to Preview / Review
      } else {
        const err = await res.json();
        showToast(err.error || 'Validation failed', 'error');
      }
    } catch (err: any) {
      console.error(err);
      showToast(err.message || 'Error occurred during validation', 'error');
    } finally {
      setValidating(false);
    }
  };

  // Stage 2: Confirm & Execute Import
  const handleExecuteImport = async () => {
    if (!validationResult) return;

    try {
      setImporting(true);
      setShowConfirmModal(false);

      const res = await authFetch('/api/bulk-import/execute', {
        method: 'POST',
        body: JSON.stringify({
          importType: selectedType,
          importMode,
          companyId: targetCompanyId === 'ALL' ? null : targetCompanyId,
          fileName: uploadedFile?.name || 'import.csv',
          fileSize: uploadedFile?.size || 0,
          templateVersion: validationResult.templateVersion,
          columnMappings,
          validRows: validationResult.rows,
        }),
      });

      if (res.ok) {
        const result = await res.json();
        setExecutionResult(result);
        setCurrentStep(5); // Move to Results
        if (result.failedRows > 0 && result.importedRows === 0) {
          showToast(`Import finished with ${result.failedRows} failed row(s). Review the error details below.`, 'error');
        } else if (result.failedRows > 0) {
          showToast(`Imported ${result.importedRows} row(s), with ${result.failedRows} failed.`, 'info');
        } else {
          showToast('Bulk import batch executed successfully', 'success');
        }
      } else {
        const err = await res.json();
        showToast(err.error || 'Import execution failed', 'error');
      }
    } catch (err: any) {
      console.error(err);
      showToast(err.message || 'Execution error', 'error');
    } finally {
      setImporting(false);
    }
  };

  // Rollback execution
  const handleExecuteRollback = async () => {
    if (!selectedBatchDetails) return;

    try {
      setRollingBack(true);
      const res = await authFetch(`/api/bulk-import/batches/${selectedBatchDetails.batch.id}/rollback`, {
        method: 'POST',
        body: JSON.stringify({ notes: rollbackNotes || 'Administrative batch reversal' }),
      });

      if (res.ok) {
        showToast('Batch rollback successfully completed.', 'success');
        setShowRollbackModal(false);
        setSelectedBatchDetails(null);
        fetchHistory();
      } else {
        const err = await res.json();
        showToast(err.error || 'Rollback failed', 'error');
      }
    } catch (err: any) {
      console.error(err);
      showToast(err.message || 'Rollback failure', 'error');
    } finally {
      setRollingBack(false);
    }
  };

  // Open Batch Detail drawer
  const handleViewBatchDetails = async (batchId: string) => {
    try {
      const res = await authFetch(`/api/bulk-import/batches/${batchId}`);
      if (res.ok) {
        const data = await res.json();
        setSelectedBatchDetails(data);
      }
    } catch (err) {
      console.error('Failed to load batch details:', err);
    }
  };

  // Filter templates by module
  const filteredTemplates = templates.filter((t) =>
    selectedModuleFilter === 'ALL' ? true : t.module === selectedModuleFilter
  );

  return (
    <div className="space-y-6">
      {/* Toast Notification Banner */}
      {toast && (
        <div
          className={`flex items-center justify-between p-4 rounded-xl border shadow-xs transition-all ${
            toast.type === 'success'
              ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
              : toast.type === 'error'
              ? 'bg-rose-50 border-rose-200 text-rose-800'
              : 'bg-indigo-50 border-indigo-200 text-indigo-800'
          }`}
        >
          <div className="flex items-center gap-3">
            {toast.type === 'success' ? (
              <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0" />
            ) : toast.type === 'error' ? (
              <AlertCircle className="w-5 h-5 text-rose-600 shrink-0" />
            ) : (
              <Info className="w-5 h-5 text-indigo-600 shrink-0" />
            )}
            <span className="text-sm font-medium">{toast.message}</span>
          </div>
          <button
            onClick={() => setToast(null)}
            className="text-slate-400 hover:text-slate-600 p-1 rounded hover:bg-black/5"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Top Header */}
      <div className="bg-white rounded-xl border border-slate-200 p-6 shadow-xs">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div>
            <div className="flex items-center gap-2 text-indigo-600 font-semibold text-xs tracking-wider uppercase">
              <UploadCloud className="w-4 h-4" />
              <span>Central Administration</span>
            </div>
            <h1 className="text-xl font-bold text-slate-900 mt-1">Bulk Data Import & Migration Framework</h1>
            <p className="text-xs text-slate-500 mt-0.5">
              Single-source-of-truth framework to validate, preview, and ingest large enterprise data sets into the HRMS.
            </p>
          </div>

          {/* Navigation Pill */}
          <div className="flex items-center bg-slate-100 p-1 rounded-lg">
            <button
              onClick={() => setActiveTab('import')}
              className={`flex items-center gap-2 px-4 py-2 rounded-md text-xs font-semibold transition-all ${
                activeTab === 'import'
                  ? 'bg-white text-indigo-700 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <UploadCloud className="w-3.5 h-3.5" />
              <span>New Data Import</span>
            </button>
            <button
              onClick={() => setActiveTab('history')}
              className={`flex items-center gap-2 px-4 py-2 rounded-md text-xs font-semibold transition-all ${
                activeTab === 'history'
                  ? 'bg-white text-indigo-700 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <History className="w-3.5 h-3.5" />
              <span>Import History & Audit</span>
            </button>
            {dbUser?.isSuperAdmin && (
              <button
                onClick={() => setActiveTab('sql-import')}
                className={`flex items-center gap-2 px-4 py-2 rounded-md text-xs font-semibold transition-all ${
                  activeTab === 'sql-import'
                    ? 'bg-white text-indigo-700 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <Database className="w-3.5 h-3.5" />
                <span>SQL Database Dump</span>
              </button>
            )}
          </div>
        </div>
      </div>

      {/* SUPER ADMIN SQL DUMP IMPORT */}
      {activeTab === 'sql-import' && dbUser?.isSuperAdmin && <SqlDumpImportPanel />}

      {/* TAB 1: NEW DATA IMPORT WIZARD */}
      {activeTab === 'import' && (
        <div className="space-y-6">
          {/* Progress Bar / Steps indicator */}
          <div className="bg-white rounded-xl border border-slate-200 p-4 shadow-xs">
            <div className="flex items-center justify-between max-w-4xl mx-auto">
              {[
                { num: 1, label: 'Select Type' },
                { num: 2, label: 'Template & File' },
                { num: 3, label: 'Map Columns' },
                { num: 4, label: 'Validate & Preview' },
                { num: 5, label: 'Results' },
              ].map((step, idx) => {
                const isActive = currentStep === step.num;
                const isCompleted = currentStep > step.num;
                return (
                  <React.Fragment key={step.num}>
                    <div className="flex items-center gap-2">
                      <div
                        className={`w-7 h-7 rounded-full flex items-center justify-center text-xs font-bold transition-all ${
                          isCompleted
                            ? 'bg-emerald-600 text-white'
                            : isActive
                            ? 'bg-indigo-600 text-white ring-4 ring-indigo-100'
                            : 'bg-slate-100 text-slate-400'
                        }`}
                      >
                        {isCompleted ? <CheckCircle2 className="w-4 h-4" /> : step.num}
                      </div>
                      <span
                        className={`text-xs font-medium hidden sm:inline ${
                          isActive ? 'text-indigo-600 font-semibold' : isCompleted ? 'text-slate-700' : 'text-slate-400'
                        }`}
                      >
                        {step.label}
                      </span>
                    </div>
                    {idx < 4 && (
                      <div
                        className={`flex-1 h-0.5 mx-2 hidden sm:block ${
                          currentStep > idx + 1 ? 'bg-emerald-500' : 'bg-slate-200'
                        }`}
                      />
                    )}
                  </React.Fragment>
                );
              })}
            </div>
          </div>

          {/* STEP 1: SELECT IMPORT TYPE */}
          {currentStep === 1 && (
            <div className="bg-white rounded-xl border border-slate-200 p-6 shadow-xs space-y-6">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-slate-100">
                <div>
                  <h2 className="text-base font-bold text-slate-900">Step 1: Choose Import Target Module</h2>
                  <p className="text-xs text-slate-500">
                    Select the data domain you want to import. Each module adheres to strict validation standards.
                  </p>
                </div>

                {/* Module filter tabs */}
                <div className="flex flex-wrap gap-1 bg-slate-100 p-1 rounded-lg">
                  {['ALL', 'EMPLOYEE', 'ATTENDANCE', 'SHIFTS', 'LEAVE', 'ORGANIZATION', 'PAYROLL', 'LOANS'].map((mod) => (
                    <button
                      key={mod}
                      onClick={() => setSelectedModuleFilter(mod)}
                      className={`px-2.5 py-1 text-xs font-semibold rounded-md transition-colors ${
                        selectedModuleFilter === mod
                          ? 'bg-white text-indigo-700 shadow-2xs'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      {mod}
                    </button>
                  ))}
                </div>
              </div>

              {/* Target Legal Entity / Company Selector */}
              <div className="bg-indigo-50/70 border border-indigo-200/80 rounded-xl p-4 flex flex-col md:flex-row md:items-center justify-between gap-3 shadow-2xs">
                <div className="flex items-start gap-3">
                  <div className="w-9 h-9 rounded-xl bg-indigo-600 flex items-center justify-center text-white shrink-0 shadow-xs">
                    <Building2 className="w-5 h-5" />
                  </div>
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="text-xs font-bold text-slate-900 uppercase tracking-wider">
                        Target Legal Entity / Company Scope
                      </span>
                      <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-indigo-100 text-indigo-700">
                        Multi-Company Ready
                      </span>
                    </div>
                    <p className="text-[11px] text-slate-600 mt-0.5">
                      Select which legal entity this import targets. Choose <strong>Auto-Detect / All Entities</strong> if your spreadsheet contains records for multiple companies or specifies entity names per row.
                    </p>
                  </div>
                </div>
                <div className="w-full md:w-80">
                  <select
                    value={targetCompanyId}
                    onChange={(e) => setTargetCompanyId(e.target.value)}
                    className="w-full text-xs font-semibold bg-white border border-slate-300 rounded-lg px-3 py-2 text-slate-800 shadow-2xs focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500 cursor-pointer"
                  >
                    <option value="ALL">🌐 Auto-Detect / All Legal Entities (from records)</option>
                    {companies.map((c) => (
                      <option key={c.id} value={c.id}>
                        🏢 {c.companyName} ({c.companyCode})
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {/* Grid of Import Types */}
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                {filteredTemplates.map((tmpl) => {
                  const isSelected = selectedType === tmpl.importType;
                  return (
                    <div
                      key={tmpl.importType}
                      onClick={() => handleSelectTemplate(tmpl.importType)}
                      className={`p-4 rounded-xl border transition-all cursor-pointer hover:border-indigo-400 hover:shadow-xs ${
                        isSelected
                          ? 'border-indigo-600 bg-indigo-50/40 ring-2 ring-indigo-500/20'
                          : 'border-slate-200 bg-white'
                      }`}
                    >
                      <div className="flex items-start justify-between">
                        <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-slate-100 text-slate-700 tracking-wide">
                          {formatModuleLabel(tmpl.module)}
                        </span>
                        <span className="text-[10px] text-slate-400 font-mono">{tmpl.templateVersion}</span>
                      </div>
                      <h3 className="font-semibold text-slate-900 text-sm mt-2">{tmpl.title}</h3>
                      <p className="text-xs text-slate-500 mt-1 line-clamp-2">{tmpl.description}</p>

                      <div className="mt-4 pt-3 border-t border-slate-100 flex items-center justify-between text-xs text-slate-600">
                        <span>{tmpl.columns?.length || 0} columns</span>
                        <span className="text-indigo-600 font-semibold flex items-center gap-1">
                          Select <ArrowRight className="w-3 h-3" />
                        </span>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* STEP 2: DOWNLOAD TEMPLATE & UPLOAD FILE */}
          {currentStep === 2 && activeTemplate && (
            <div className="bg-white rounded-xl border border-slate-200 p-6 shadow-xs space-y-6">
              <div className="flex items-center justify-between pb-4 border-b border-slate-100">
                <div>
                  <div className="flex items-center gap-2">
                    <button
                      onClick={() => setCurrentStep(1)}
                      className="text-xs text-indigo-600 hover:underline flex items-center gap-1 font-semibold"
                    >
                      <ArrowLeft className="w-3.5 h-3.5" /> Back to types
                    </button>
                    <span className="text-slate-300">|</span>
                    <span className="text-xs font-semibold text-slate-600 tracking-wide">
                      {formatModuleLabel(activeTemplate.module)}
                    </span>
                  </div>
                  <h2 className="text-base font-bold text-slate-900 mt-1">
                    Step 2: Download Template & Upload Your Data
                  </h2>
                  <p className="text-xs text-slate-500">Target Type: {activeTemplate.title}</p>
                </div>

                {/* Template Version badge */}
                <div className="text-right">
                  <div className="text-xs font-semibold text-slate-700">
                    Template: <span className="font-mono text-indigo-600">{activeTemplate.templateVersion}</span>
                  </div>
                  <div className="text-[11px] text-slate-400">Date: {activeTemplate.versionDate}</div>
                </div>
              </div>

              {/* Target Company Confirmation Badge */}
              <div className="flex flex-col sm:flex-row sm:items-center justify-between p-3.5 bg-indigo-50/50 border border-indigo-200/60 rounded-xl text-xs gap-2">
                <div className="flex items-center gap-2.5">
                  <Building2 className="w-4 h-4 text-indigo-600 shrink-0" />
                  <span className="text-slate-600">Target Entity Scope:</span>
                  <span className="font-bold text-slate-900">
                    {targetCompanyId === 'ALL'
                      ? '🌐 Auto-Detect / All Legal Entities (from records or file)'
                      : `🏢 ${companies.find((c) => c.id === targetCompanyId)?.companyName || 'Specific Entity'} (${companies.find((c) => c.id === targetCompanyId)?.companyCode || ''})`}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => setCurrentStep(1)}
                  className="text-xs text-indigo-600 hover:underline font-semibold text-left sm:text-right"
                >
                  Change Entity Scope
                </button>
              </div>

              {/* Template Download Hero Box */}
              <div className="bg-slate-50 border border-slate-200 rounded-xl p-5 flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
                <div className="space-y-1">
                  <div className="flex items-center gap-2 text-slate-900 font-semibold text-sm">
                    <FileSpreadsheet className="w-4 h-4 text-emerald-600" />
                    <span>Download Official Column Template</span>
                  </div>
                  <p className="text-xs text-slate-600 max-w-xl">
                    Pre-configured with all required and optional columns, formatting rules, examples, and field
                    guidelines for <strong>{activeTemplate.title}</strong>.
                  </p>
                </div>
                <div className="flex items-center gap-2 w-full md:w-auto">
                  <button
                    onClick={() => handleDownloadTemplate('xlsx')}
                    className="flex-1 md:flex-initial flex items-center justify-center gap-2 px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold rounded-lg shadow-2xs transition-colors"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>Download Excel (.xlsx)</span>
                  </button>
                  <button
                    onClick={() => handleDownloadTemplate('csv')}
                    className="flex-1 md:flex-initial flex items-center justify-center gap-2 px-3 py-2 bg-white hover:bg-slate-100 text-slate-700 border border-slate-300 text-xs font-semibold rounded-lg shadow-2xs transition-colors"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>CSV (.csv)</span>
                  </button>
                </div>
              </div>

              {activeTemplate.importType === 'LEAVE_APPLICATIONS' && (
                <div className="p-4 bg-blue-50 border border-blue-200 rounded-xl text-xs text-blue-900 flex items-start gap-3">
                  <Info className="w-4 h-4 text-blue-600 shrink-0 mt-0.5" />
                  <div className="space-y-1">
                    <p className="font-semibold text-blue-950">How Bulk Leave Applications Work</p>
                    <p className="text-blue-800 leading-relaxed">
                      Each row creates a real dated leave application. The Excel template includes live{' '}
                      <strong>Ref - Leave Types</strong> and <strong>Ref - Leave Years</strong> sheets. Use{' '}
                      <strong>DD-MM-YYYY</strong> dates (or standard Excel date cells). Overlapping dates—both inside the
                      same file and against existing active requests—are automatically blocked (complementary{' '}
                      <code>FIRST_HALF</code> + <code>SECOND_HALF</code> on a single day are permitted). Rows with{' '}
                      <strong>APPROVED</strong> status (default) calculate working days using holidays, weekly offs, and
                      sandwich rules, deduct leave balances, mark Daily Attendance as <strong>ON_LEAVE</strong> /{' '}
                      <strong>HALF_DAY</strong> for payroll (skipping locked dates), and can be fully reversed from Import
                      History.
                    </p>
                  </div>
                </div>
              )}

              {/* Supported Columns Guide Preview */}
              <div className="space-y-2">
                <h3 className="text-xs font-semibold text-slate-700 uppercase tracking-wider">
                  Supported Fields & Requirements ({activeTemplate.columns.length} columns)
                </h3>
                <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-2 max-h-48 overflow-y-auto p-1 bg-slate-50/50 rounded-lg border border-slate-100">
                  {activeTemplate.columns.map((c) => (
                    <div key={c.key} className="p-2 bg-white rounded border border-slate-200 text-xs">
                      <div className="flex items-center justify-between">
                        <span className="font-semibold text-slate-800 truncate">{c.name}</span>
                        {c.required && <span className="text-[10px] text-rose-500 font-bold">*</span>}
                      </div>
                      <div className="text-[10px] text-slate-400 font-mono mt-0.5 truncate">{c.key}</div>
                      <div className="text-[10px] text-slate-500 mt-1 truncate">Type: {c.type}</div>
                    </div>
                  ))}
                </div>
              </div>

              {/* Upload Dropzone */}
              <div className="border-2 border-dashed border-indigo-200 hover:border-indigo-400 rounded-xl p-8 text-center bg-indigo-50/10 transition-colors">
                <UploadCloud className="w-10 h-10 text-indigo-500 mx-auto mb-3" />
                <h4 className="text-sm font-semibold text-slate-900">Choose or Drag & Drop your data file</h4>
                <p className="text-xs text-slate-500 mt-1">Supports Excel Workbook (.xlsx) or Comma-Separated Values (.csv)</p>

                <div className="mt-4 flex justify-center">
                  <label className="cursor-pointer bg-indigo-600 hover:bg-indigo-700 text-white px-5 py-2 rounded-lg text-xs font-semibold shadow-xs transition-colors inline-flex items-center gap-2">
                    <FileSpreadsheet className="w-4 h-4" />
                    <span>Select File from Computer</span>
                    <input
                      type="file"
                      accept=".xlsx, .xls, .csv"
                      onChange={handleFileUpload}
                      className="hidden"
                    />
                  </label>
                </div>
              </div>
            </div>
          )}

          {/* STEP 3: COLUMN MAPPING & MODE SELECTION */}
          {currentStep === 3 && (
            <div className="bg-white rounded-xl border border-slate-200 p-6 shadow-xs space-y-6">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-slate-100">
                <div>
                  <button
                    onClick={() => setCurrentStep(2)}
                    className="text-xs text-indigo-600 hover:underline flex items-center gap-1 font-semibold mb-1"
                  >
                    <ArrowLeft className="w-3.5 h-3.5" /> Back to file
                  </button>
                  <h2 className="text-base font-bold text-slate-900">Step 3: Column Mapping & Ingestion Rules</h2>
                  <p className="text-xs text-slate-500">
                    File: <span className="font-mono font-semibold text-slate-700">{uploadedFile?.name}</span> •{' '}
                    {parsedRows.length} rows detected
                  </p>
                </div>

                {/* Import Mode Selector */}
                <div className="bg-slate-50 border border-slate-200 p-2 rounded-lg">
                  <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                    Select Ingestion Mode:
                  </label>
                  <select
                    value={importMode}
                    onChange={(e) => setImportMode(e.target.value as ImportMode)}
                    className="text-xs font-semibold bg-white border border-slate-300 rounded px-2.5 py-1.5 focus:ring-2 focus:ring-indigo-500 text-slate-800"
                  >
                    {(activeTemplate?.supportedModes?.length
                      ? activeTemplate.supportedModes
                      : (['INSERT_ONLY', 'UPSERT', 'UPDATE_ONLY', 'TRANSACTION_IMPORT'] as ImportMode[])
                    ).map((mode) => (
                      <option key={mode} value={mode}>
                        {mode === 'INSERT_ONLY' && 'INSERT ONLY (Reject/Skip existing records)'}
                        {mode === 'UPSERT' && 'UPSERT (Create new + Update existing records)'}
                        {mode === 'UPDATE_ONLY' && 'UPDATE ONLY (Only update existing records)'}
                        {mode === 'TRANSACTION_IMPORT' && 'TRANSACTION IMPORT (Append audit records)'}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {/* Unmapped column alert */}
              {columnMappings.some((m) => !m.matched) && (
                <div className="p-3 bg-amber-50 border border-amber-200 rounded-lg text-xs text-amber-900 flex items-start gap-2">
                  <AlertCircle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                  <div>
                    <span className="font-semibold">
                      {columnMappings.filter((m) => !m.matched).length} column(s) are currently unmapped
                    </span>{' '}
                    ({columnMappings.filter((m) => !m.matched).map((m) => m.uploadedColumn).join(', ')}). Map them below if you want fields like CNIC, Address, Bank Details, or Reporting Line Manager saved to employee profiles.
                  </div>
                </div>
              )}

              {/* Column Mapping Table */}
              <div className="overflow-x-auto border border-slate-200 rounded-lg">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-50 border-b border-slate-200 text-slate-600 font-semibold">
                    <tr>
                      <th className="px-4 py-3">Uploaded File Column</th>
                      <th className="px-4 py-3">Sample Value</th>
                      <th className="px-4 py-3">Map to HRMS Field</th>
                      <th className="px-4 py-3">Match Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200">
                    {columnMappings.map((m) => {
                      const sampleVal = String(parsedRows[0]?.[m.uploadedColumn] || '—');
                      return (
                        <tr key={m.uploadedColumn} className="hover:bg-slate-50/60">
                          <td className="px-4 py-2.5 font-semibold text-slate-800 font-mono">
                            {m.uploadedColumn}
                          </td>
                          <td className="px-4 py-2.5 text-slate-500 font-mono truncate max-w-xs">{sampleVal}</td>
                          <td className="px-4 py-2.5">
                            <select
                              value={m.hrmsField}
                              onChange={(e) => handleUpdateMapping(m.uploadedColumn, e.target.value)}
                              className={`w-full max-w-xs text-xs px-2.5 py-1.5 border rounded-md font-medium ${
                                m.matched ? 'border-slate-300 text-slate-800 bg-white' : 'border-amber-300 bg-amber-50 text-amber-900'
                              }`}
                            >
                              <option value="">-- Do Not Import / Ignore --</option>
                              {activeTemplate?.columns.map((c) => (
                                <option key={c.key} value={c.key}>
                                  {c.name} {c.required ? '(*)' : ''}
                                </option>
                              ))}
                            </select>
                          </td>
                          <td className="px-4 py-2.5">
                            {m.matched ? (
                              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-semibold bg-emerald-100 text-emerald-800">
                                <CheckCircle2 className="w-3 h-3 text-emerald-600" /> Matched ({m.confidence})
                              </span>
                            ) : (
                              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-semibold bg-slate-100 text-slate-600">
                                Unmapped
                              </span>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>

              {/* Action Buttons */}
              <div className="flex items-center justify-between pt-4 border-t border-slate-100">
                <button
                  onClick={() => setCurrentStep(2)}
                  className="px-4 py-2 border border-slate-300 rounded-lg text-xs font-semibold text-slate-700 hover:bg-slate-50"
                >
                  Back
                </button>
                <button
                  onClick={handleRunValidation}
                  disabled={validating}
                  className="px-5 py-2.5 bg-indigo-600 hover:bg-indigo-700 text-white rounded-lg text-xs font-semibold shadow-xs flex items-center gap-2 disabled:opacity-50"
                >
                  {validating ? (
                    <>
                      <RefreshCw className="w-4 h-4 animate-spin" />
                      <span>Validating Data...</span>
                    </>
                  ) : (
                    <>
                      <span>Stage 1: Run Comprehensive Validation</span>
                      <ArrowRight className="w-4 h-4" />
                    </>
                  )}
                </button>
              </div>
            </div>
          )}

          {/* STEP 4: VALIDATION PREVIEW & REVIEWS */}
          {currentStep === 4 && validationResult && (
            <div className="bg-white rounded-xl border border-slate-200 p-6 shadow-xs space-y-6">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-slate-100">
                <div>
                  <button
                    onClick={() => setCurrentStep(3)}
                    className="text-xs text-indigo-600 hover:underline flex items-center gap-1 font-semibold mb-1"
                  >
                    <ArrowLeft className="w-3.5 h-3.5" /> Back to mapping
                  </button>
                  <h2 className="text-base font-bold text-slate-900">Step 4: Validation Summary & Audit Preview</h2>
                  <p className="text-xs text-slate-500">
                    Carefully review errors, warnings, and record status before executing production import.
                  </p>
                </div>

                <div className="flex items-center gap-2">
                  {validationResult.isValid ? (
                    <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold bg-emerald-100 text-emerald-800">
                      <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                      <span>Ready For Import</span>
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold bg-rose-100 text-rose-800">
                      <AlertCircle className="w-4 h-4 text-rose-600" />
                      <span>{validationResult.summary.errorRows} Row Errors Detected</span>
                    </span>
                  )}
                </div>
              </div>

              {/* Metric Summary Cards */}
              <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-3">
                <div className="p-3 bg-slate-50 rounded-lg border border-slate-200 text-center">
                  <div className="text-[11px] text-slate-500 uppercase font-semibold">Total Rows</div>
                  <div className="text-lg font-bold text-slate-900 mt-1 font-mono">
                    {validationResult.summary.totalRows}
                  </div>
                </div>
                <div className="p-3 bg-emerald-50 rounded-lg border border-emerald-200 text-center">
                  <div className="text-[11px] text-emerald-700 uppercase font-semibold">Valid Rows</div>
                  <div className="text-lg font-bold text-emerald-700 mt-1 font-mono">
                    {validationResult.summary.validRows}
                  </div>
                </div>
                <div className="p-3 bg-blue-50 rounded-lg border border-blue-200 text-center">
                  <div className="text-[11px] text-blue-700 uppercase font-semibold">New Records</div>
                  <div className="text-lg font-bold text-blue-700 mt-1 font-mono">
                    {validationResult.summary.newRecords}
                  </div>
                </div>
                <div className="p-3 bg-indigo-50 rounded-lg border border-indigo-200 text-center">
                  <div className="text-[11px] text-indigo-700 uppercase font-semibold">Existing</div>
                  <div className="text-lg font-bold text-indigo-700 mt-1 font-mono">
                    {validationResult.summary.existingRecords}
                  </div>
                </div>
                <div className="p-3 bg-amber-50 rounded-lg border border-amber-200 text-center">
                  <div className="text-[11px] text-amber-700 uppercase font-semibold">Warnings</div>
                  <div className="text-lg font-bold text-amber-700 mt-1 font-mono">
                    {validationResult.summary.warningRows}
                  </div>
                </div>
                <div className="p-3 bg-rose-50 rounded-lg border border-rose-200 text-center">
                  <div className="text-[11px] text-rose-700 uppercase font-semibold">Errors</div>
                  <div className="text-lg font-bold text-rose-700 mt-1 font-mono">
                    {validationResult.summary.errorRows}
                  </div>
                </div>
                <div className="p-3 bg-purple-50 rounded-lg border border-purple-200 text-center">
                  <div className="text-[11px] text-purple-700 uppercase font-semibold">Duplicates</div>
                  <div className="text-lg font-bold text-purple-700 mt-1 font-mono">
                    {validationResult.summary.duplicateRows}
                  </div>
                </div>
              </div>

              {/* Sub-view switcher */}
              <div className="flex items-center gap-2 border-b border-slate-200 pb-2">
                <button
                  onClick={() => setValidationViewTab('all')}
                  className={`px-3 py-1.5 text-xs font-semibold rounded-md ${
                    validationViewTab === 'all'
                      ? 'bg-slate-900 text-white'
                      : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
                  }`}
                >
                  All Rows ({validationResult.rows.length})
                </button>
                <button
                  onClick={() => setValidationViewTab('errors')}
                  className={`px-3 py-1.5 text-xs font-semibold rounded-md flex items-center gap-1.5 ${
                    validationViewTab === 'errors'
                      ? 'bg-rose-600 text-white'
                      : 'text-rose-700 hover:bg-rose-50'
                  }`}
                >
                  <AlertCircle className="w-3.5 h-3.5" />
                  <span>Problematic Rows ({validationResult.summary.errorRows})</span>
                </button>
                <button
                  onClick={() => setValidationViewTab('diffs')}
                  className={`px-3 py-1.5 text-xs font-semibold rounded-md flex items-center gap-1.5 ${
                    validationViewTab === 'diffs'
                      ? 'bg-indigo-600 text-white'
                      : 'text-indigo-700 hover:bg-indigo-50'
                  }`}
                >
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  <span>Updates & Diff View</span>
                </button>
              </div>

              {/* Rows Table */}
              <div className="overflow-x-auto border border-slate-200 rounded-lg max-h-[380px] overflow-y-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-50 border-b border-slate-200 text-slate-600 font-semibold sticky top-0 z-10">
                    <tr>
                      <th className="px-3 py-2.5 w-16">Row #</th>
                      <th className="px-3 py-2.5 w-28">Status</th>
                      <th className="px-3 py-2.5">Key / Reference</th>
                      <th className="px-3 py-2.5">Validation Details</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200">
                    {validationResult.rows
                      .filter((r) => {
                        if (validationViewTab === 'errors') return r.errors.length > 0;
                        if (validationViewTab === 'diffs') return r.differences && r.differences.length > 0;
                        return true;
                      })
                      .slice(0, 300)
                      .map((row) => {
                        const statusColors: Record<string, string> = {
                          NEW: 'bg-blue-100 text-blue-800 border-blue-200',
                          EXISTING: 'bg-indigo-100 text-indigo-800 border-indigo-200',
                          DUPLICATE: 'bg-purple-100 text-purple-800 border-purple-200',
                          INVALID: 'bg-rose-100 text-rose-800 border-rose-200',
                        };

                        const primaryKeyVal =
                          (row.data.employee_id && row.data.from_date
                            ? `${row.data.employee_id}${row.data.leave_type_code ? ` • ${row.data.leave_type_code}` : ''} • ${formatDate(row.data.from_date)} → ${formatDate(row.data.to_date || row.data.from_date)}`
                            : null) ||
                          (row.data.employee_id && row.data.attendance_date ? `${row.data.employee_id} • ${formatDate(row.data.attendance_date)}` : null) ||
                          row.data.employee_id ||
                          row.data.shift_code ||
                          row.data.department_code ||
                          row.data.designation_code ||
                          row.data.grade_code ||
                          row.data.leave_type_code ||
                          row.data.position_code ||
                          row.data.section_code ||
                          row.data.cost_centre_code ||
                          row.data.category_code ||
                          row.data.structure_code ||
                          '—';

                        return (
                          <tr key={row.rowNumber} className="hover:bg-slate-50/60">
                            <td className="px-3 py-2 font-mono font-bold text-slate-700">{row.rowNumber}</td>
                            <td className="px-3 py-2">
                              <span
                                className={`inline-flex px-2 py-0.5 rounded text-[10px] font-bold border ${
                                  statusColors[row.status] || 'bg-slate-100 text-slate-700'
                                }`}
                              >
                                {formatStatusLabel(row.status)}
                              </span>
                            </td>
                            <td className="px-3 py-2 font-mono font-semibold text-slate-800">{primaryKeyVal}</td>
                            <td className="px-3 py-2">
                              {row.errors.length > 0 ? (
                                <div className="space-y-0.5 text-rose-600 font-medium">
                                  {row.errors.map((e, ei) => (
                                    <div key={ei} className="flex items-center gap-1">
                                      <AlertCircle className="w-3 h-3 shrink-0" />
                                      <span>
                                        [{e.field}]: {e.message}
                                      </span>
                                    </div>
                                  ))}
                                </div>
                              ) : row.warnings.length > 0 ? (
                                <div className="space-y-0.5 text-amber-600">
                                  {row.warnings.map((w, wi) => (
                                    <div key={wi} className="flex items-center gap-1">
                                      <AlertTriangle className="w-3 h-3 shrink-0" />
                                      <span>{w.message}</span>
                                    </div>
                                  ))}
                                </div>
                              ) : (
                                <span className="text-emerald-600 font-medium flex items-center gap-1">
                                  <CheckCircle2 className="w-3 h-3" /> Valid record
                                </span>
                              )}
                            </td>
                          </tr>
                        );
                      })}
                  </tbody>
                </table>
              </div>

              {/* Footer Execution Bar */}
              <div className="flex flex-col sm:flex-row items-center justify-between gap-4 pt-4 border-t border-slate-100">
                <button
                  onClick={() => setCurrentStep(3)}
                  className="px-4 py-2 border border-slate-300 rounded-lg text-xs font-semibold text-slate-700 hover:bg-slate-50"
                >
                  Adjust Column Mapping
                </button>

                <div className="flex items-center gap-3">
                  <button
                    onClick={() => setShowConfirmModal(true)}
                    disabled={validationResult.summary.validRows === 0 || importing}
                    className="px-6 py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg text-xs font-bold shadow-xs flex items-center gap-2 disabled:opacity-50"
                  >
                    <CheckCircle2 className="w-4 h-4" />
                    <span>Confirm & Execute Import ({validationResult.summary.validRows} rows)</span>
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* STEP 5: FINAL RESULT */}
          {currentStep === 5 && executionResult && (
            <div className="bg-white rounded-xl border border-slate-200 p-8 shadow-xs text-center space-y-6 max-w-2xl mx-auto">
              <div className={`w-16 h-16 ${executionResult.importedRows > 0 ? 'bg-emerald-100 text-emerald-600' : 'bg-amber-100 text-amber-600'} rounded-full flex items-center justify-center mx-auto`}>
                {executionResult.importedRows > 0 ? <FileCheck className="w-8 h-8" /> : <AlertTriangle className="w-8 h-8" />}
              </div>

              <div>
                <span className="text-[11px] font-mono px-2.5 py-1 bg-slate-100 text-slate-700 rounded font-bold uppercase tracking-wider">
                  Batch: {executionResult.batchNumber}
                </span>
                <h2 className="text-xl font-bold text-slate-900 mt-3">
                  {executionResult.importedRows > 0
                    ? 'Bulk Data Import Processed Successfully'
                    : executionResult.skippedRows > 0
                    ? 'Import Completed: Records Were Skipped'
                    : 'Import Finished with Failures'}
                </h2>
                <p className="text-xs text-slate-500 mt-1">
                  Import type: <strong>{activeTemplate?.title}</strong> • Mode:{' '}
                  <strong>{executionResult.importMode}</strong>
                </p>
              </div>

              {/* Result Metrics */}
              <div className="grid grid-cols-3 gap-3 p-4 bg-slate-50 rounded-xl border border-slate-200 text-center">
                <div>
                  <div className="text-[11px] text-slate-500 uppercase font-semibold">Imported</div>
                  <div className="text-xl font-extrabold text-emerald-600 mt-1 font-mono">
                    {executionResult.importedRows}
                  </div>
                </div>
                <div>
                  <div className="text-[11px] text-slate-500 uppercase font-semibold">Skipped</div>
                  <div className="text-xl font-extrabold text-slate-600 mt-1 font-mono">
                    {executionResult.skippedRows}
                  </div>
                </div>
                <div>
                  <div className="text-[11px] text-slate-500 uppercase font-semibold">Failed</div>
                  <div className="text-xl font-extrabold text-rose-600 mt-1 font-mono">
                    {executionResult.failedRows}
                  </div>
                </div>
              </div>

              {executionResult.skippedRows > 0 && (
                <div className="bg-amber-50 border border-amber-200 rounded-lg p-3 text-left">
                  <div className="flex items-center gap-2 text-xs font-semibold text-amber-900 mb-1">
                    <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0" />
                    <span>Why were {executionResult.skippedRows} record(s) skipped?</span>
                  </div>
                  <p className="text-[11px] text-amber-800 leading-relaxed">
                    {executionResult.importMode === 'INSERT_ONLY'
                      ? 'The import mode is set to "INSERT ONLY". Any records that already exist in the database or have matching unique identifiers were skipped to prevent overwriting existing data. To update pre-existing records, please use "UPSERT" or "TRANSACTION IMPORT" mode.'
                      : 'Records were skipped because they already exist in the system, were identical duplicates within the file, or were flagged during ingestion.'}
                  </p>
                </div>
              )}

              {executionResult.failedRows > 0 && (
                <div className="bg-rose-50 border border-rose-200 rounded-lg p-4 text-left space-y-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2 text-xs font-bold text-rose-900">
                      <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
                      <span>Why did {executionResult.failedRows} record(s) fail?</span>
                    </div>
                    <div className="flex items-center gap-2">
                      {executionResult.id && (
                        <>
                          <button
                            type="button"
                            onClick={() => handleViewBatchDetails(executionResult.id)}
                            className="text-[11px] font-semibold text-rose-800 hover:text-rose-950 underline"
                          >
                            Inspect Full Error Log
                          </button>
                          <a
                            href={`/api/bulk-import/batches/${executionResult.id}/errors/download`}
                            className="text-[11px] font-semibold text-indigo-700 hover:text-indigo-900 inline-flex items-center gap-1 underline"
                          >
                            <Download className="w-3 h-3" /> Error CSV
                          </a>
                        </>
                      )}
                    </div>
                  </div>

                  {Array.isArray(executionResult.errorSummary) && executionResult.errorSummary.length > 0 ? (
                    <div className="space-y-1.5 max-h-48 overflow-y-auto pr-1">
                      {executionResult.errorSummary.map((item: any, idx: number) => (
                        <div
                          key={idx}
                          className="bg-white/90 border border-rose-200 rounded-md px-3 py-2 text-[11px] text-slate-800"
                        >
                          <div className="flex items-center justify-between gap-2 mb-0.5">
                            <span className="font-bold text-rose-700">
                              {item.count} row{item.count === 1 ? '' : 's'}
                            </span>
                            {Array.isArray(item.sampleRows) && item.sampleRows.length > 0 && (
                              <span className="text-[10px] font-mono text-slate-500">
                                Row{item.sampleRows.length === 1 ? '' : 's'}: {item.sampleRows.join(', ')}
                                {item.count > item.sampleRows.length ? '…' : ''}
                              </span>
                            )}
                          </div>
                          <div className="font-mono text-[11px] text-rose-900 break-words leading-snug">
                            {item.message}
                          </div>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <p className="text-[11px] text-rose-800 leading-relaxed">
                      Click <strong>Inspect Full Error Log</strong> or <strong>View in Import History & Ledger</strong> to view the exact database error for each failed row.
                    </p>
                  )}
                </div>
              )}

              <div className="flex flex-col sm:flex-row items-center justify-center gap-3 pt-4">
                <button
                  onClick={() => {
                    setCurrentStep(1);
                    setValidationResult(null);
                    setExecutionResult(null);
                  }}
                  className="w-full sm:w-auto px-5 py-2.5 bg-indigo-600 hover:bg-indigo-700 text-white rounded-lg text-xs font-semibold shadow-xs"
                >
                  Start Another Import
                </button>
                <button
                  onClick={() => {
                    setActiveTab('history');
                  }}
                  className="w-full sm:w-auto px-5 py-2.5 bg-white border border-slate-300 hover:bg-slate-50 text-slate-700 rounded-lg text-xs font-semibold"
                >
                  View in Import History & Ledger
                </button>
              </div>
            </div>
          )}
        </div>
      )}

      {/* TAB 2: IMPORT HISTORY & AUDIT */}
      {activeTab === 'history' && (
        <div className="bg-white rounded-xl border border-slate-200 p-6 shadow-xs space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-slate-100">
            <div>
              <h2 className="text-base font-bold text-slate-900">Import Batches History & Audit Log</h2>
              <p className="text-xs text-slate-500">
                Traceable ledger of all historical bulk uploads with rollback capability and error reports.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <select
                value={historyCompanyFilter}
                onChange={(e) => setHistoryCompanyFilter(e.target.value)}
                className="text-xs font-semibold border border-slate-300 rounded-lg px-2.5 py-1.5 bg-white text-slate-700 shadow-2xs focus:ring-2 focus:ring-indigo-500 cursor-pointer"
              >
                <option value="ALL">🌐 All Legal Entities</option>
                {companies.map((c) => (
                  <option key={c.id} value={c.id}>
                    🏢 {c.companyName} ({c.companyCode})
                  </option>
                ))}
              </select>
              <div className="relative">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  placeholder="Search batches..."
                  value={historySearch}
                  onChange={(e) => setHistorySearch(e.target.value)}
                  className="text-xs pl-8 pr-3 py-1.5 border border-slate-300 rounded-lg focus:ring-2 focus:ring-indigo-500 w-44"
                />
              </div>
              <button
                onClick={fetchHistory}
                className="p-1.5 border border-slate-300 rounded-lg hover:bg-slate-50 text-slate-600 cursor-pointer"
              >
                <RefreshCw className="w-4 h-4" />
              </button>
            </div>
          </div>

          {/* History Batches Table */}
          <div className="overflow-x-auto border border-slate-200 rounded-lg">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 border-b border-slate-200 text-slate-600 font-semibold">
                <tr>
                  <th className="px-4 py-3">Batch Number</th>
                  <th className="px-4 py-3">Legal Entity</th>
                  <th className="px-4 py-3">Import Type</th>
                  <th className="px-4 py-3">Source File</th>
                  <th className="px-4 py-3">Mode</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3">Imported / Total</th>
                  <th className="px-4 py-3">User & Date</th>
                  <th className="px-4 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {historyLoading ? (
                  <tr>
                    <td colSpan={9} className="px-4 py-8 text-center text-slate-400">
                      Loading import history...
                    </td>
                  </tr>
                ) : historyBatches.length === 0 ? (
                  <tr>
                    <td colSpan={9} className="px-4 py-8 text-center text-slate-400">
                      No import batches recorded yet.
                    </td>
                  </tr>
                ) : (
                  historyBatches
                    .filter((b) =>
                      historySearch
                        ? b.batchNumber.toLowerCase().includes(historySearch.toLowerCase()) ||
                          b.fileName.toLowerCase().includes(historySearch.toLowerCase()) ||
                          b.importType.toLowerCase().includes(historySearch.toLowerCase())
                        : true
                    )
                    .map((b) => {
                      const isRolledBack = b.isRolledBack;
                      const statusColor = isRolledBack
                        ? 'bg-slate-100 text-slate-600'
                        : b.status === 'COMPLETED'
                        ? 'bg-emerald-100 text-emerald-800'
                        : b.status === 'COMPLETED_WITH_ERRORS'
                        ? 'bg-amber-100 text-amber-800'
                        : 'bg-rose-100 text-rose-800';

                      return (
                        <tr key={b.id} className="hover:bg-slate-50/60">
                          <td className="px-4 py-3 font-mono font-bold text-indigo-700">{b.batchNumber}</td>
                          <td className="px-4 py-3 font-semibold text-slate-800">
                            {b.companyName || (b.companyId ? companies.find(c => c.id === b.companyId)?.companyName : '🌐 Multi-Entity / Auto')}
                          </td>
                          <td className="px-4 py-3 font-semibold text-slate-800">{b.importType}</td>
                          <td className="px-4 py-3 text-slate-600 font-mono text-[11px] truncate max-w-xs">
                            {b.fileName}
                          </td>
                          <td className="px-4 py-3 text-slate-600 text-[11px]">{b.importMode}</td>
                          <td className="px-4 py-3">
                            <span className={`inline-flex px-2 py-0.5 rounded text-[10px] font-bold ${statusColor}`}>
                              {formatStatusLabel(b.status)}
                            </span>
                          </td>
                          <td className="px-4 py-3 font-mono">
                            <span className="text-emerald-700 font-bold">{b.importedRows}</span> / {b.totalRows}
                          </td>
                          <td className="px-4 py-3 text-slate-500 text-[11px]">
                            <div>{b.uploadedByName || 'Admin'}</div>
                            <div>{formatDate(b.createdAt)}</div>
                          </td>
                          <td className="px-4 py-3 text-right">
                            <button
                              onClick={() => handleViewBatchDetails(b.id)}
                              className="px-2.5 py-1 text-xs text-indigo-600 hover:bg-indigo-50 rounded font-semibold inline-flex items-center gap-1"
                            >
                              <Eye className="w-3.5 h-3.5" /> Details
                            </button>
                          </td>
                        </tr>
                      );
                    })
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* CONFIRMATION SAFETY MODAL */}
      {showConfirmModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 backdrop-blur-xs p-4">
          <div className="bg-white rounded-xl shadow-xl max-w-md w-full p-6 space-y-4">
            <div className="flex items-center gap-3 text-amber-600">
              <div className="p-2 bg-amber-100 rounded-lg">
                <AlertTriangle className="w-6 h-6" />
              </div>
              <div>
                <h3 className="font-bold text-slate-900 text-sm">Confirm Production Import</h3>
                <p className="text-xs text-slate-500">This action will modify HRMS records.</p>
              </div>
            </div>

            <div className="p-3 bg-slate-50 rounded-lg border border-slate-200 text-xs text-slate-700 space-y-1">
              <div>
                • Target Module: <strong>{activeTemplate?.title}</strong>
              </div>
              <div>
                • Valid Rows to Ingest: <strong>{validationResult?.summary.validRows}</strong>
              </div>
              <div>
                • Mode: <strong>{importMode}</strong>
              </div>
              <div>• All changes will be recorded in the audit log and can be traced.</div>
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                onClick={() => setShowConfirmModal(false)}
                className="px-4 py-2 border border-slate-300 text-slate-700 text-xs font-semibold rounded-lg hover:bg-slate-50"
              >
                Cancel
              </button>
              <button
                onClick={handleExecuteImport}
                className="px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold rounded-lg shadow-xs"
              >
                Proceed with Import
              </button>
            </div>
          </div>
        </div>
      )}

      {/* BATCH DETAILS & ROLLBACK MODAL */}
      {selectedBatchDetails && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 backdrop-blur-xs p-4">
          <div className="bg-white rounded-xl shadow-2xl max-w-3xl w-full p-6 space-y-4 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <div>
                <span className="text-xs font-mono font-bold text-indigo-600">
                  {selectedBatchDetails.batch.batchNumber}
                </span>
                <h3 className="text-base font-bold text-slate-900">
                  Batch Details: {selectedBatchDetails.batch.importType}
                </h3>
              </div>
              <button
                onClick={() => setSelectedBatchDetails(null)}
                className="p-1 hover:bg-slate-100 rounded-lg text-slate-500"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Batch Status & Stats */}
            <div className="grid grid-cols-4 gap-3 text-center">
              <div className="p-2.5 bg-slate-50 rounded-lg border border-slate-200">
                <div className="text-[10px] text-slate-500 font-semibold uppercase">Total</div>
                <div className="text-sm font-bold text-slate-900 font-mono mt-0.5">
                  {selectedBatchDetails.batch.totalRows}
                </div>
              </div>
              <div className="p-2.5 bg-emerald-50 rounded-lg border border-emerald-200">
                <div className="text-[10px] text-emerald-700 font-semibold uppercase">Imported</div>
                <div className="text-sm font-bold text-emerald-700 font-mono mt-0.5">
                  {selectedBatchDetails.batch.importedRows}
                </div>
              </div>
              <div className="p-2.5 bg-slate-50 rounded-lg border border-slate-200">
                <div className="text-[10px] text-slate-500 font-semibold uppercase">Skipped</div>
                <div className="text-sm font-bold text-slate-700 font-mono mt-0.5">
                  {selectedBatchDetails.batch.skippedRows}
                </div>
              </div>
              <div className="p-2.5 bg-rose-50 rounded-lg border border-rose-200">
                <div className="text-[10px] text-rose-700 font-semibold uppercase">Failed</div>
                <div className="text-sm font-bold text-rose-700 font-mono mt-0.5">
                  {selectedBatchDetails.batch.failedRows}
                </div>
              </div>
            </div>

            {/* Error Report if any */}
            {selectedBatchDetails.errors.length > 0 && (
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <h4 className="text-xs font-bold text-rose-700 uppercase tracking-wider">
                    Error Log ({selectedBatchDetails.errors.length})
                  </h4>
                  <a
                    href={`/api/bulk-import/batches/${selectedBatchDetails.batch.id}/errors/download`}
                    className="text-xs text-indigo-600 hover:underline inline-flex items-center gap-1 font-semibold"
                  >
                    <Download className="w-3.5 h-3.5" /> Download Error CSV
                  </a>
                </div>
                <div className="max-h-40 overflow-y-auto border border-rose-200 rounded-lg p-2 bg-rose-50/30 text-xs">
                  {selectedBatchDetails.errors.map((err, i) => (
                    <div key={i} className="py-1 border-b border-rose-100 last:border-0 text-slate-700 font-mono">
                      Row {err.rowNumber} [{err.field || 'General'}]:{' '}
                      <span className="text-rose-600 font-medium">{err.message}</span>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Rollback Section */}
            <div className="p-4 bg-slate-50 rounded-lg border border-slate-200 space-y-3">
              <div className="flex items-center justify-between">
                <div>
                  <h4 className="text-xs font-bold text-slate-900">Batch Traceability & Rollback</h4>
                  <p className="text-[11px] text-slate-500">
                    Reverses records created by this batch while preserving auditability.
                  </p>
                </div>
                {selectedBatchDetails.batch.isRolledBack ? (
                  <span className="px-2.5 py-1 bg-slate-200 text-slate-700 rounded text-[11px] font-bold">
                    Already Rolled Back
                  </span>
                ) : (
                  <button
                    onClick={() => setShowRollbackModal(true)}
                    className="px-3 py-1.5 bg-rose-600 hover:bg-rose-700 text-white rounded text-xs font-semibold inline-flex items-center gap-1.5 shadow-2xs"
                  >
                    <RotateCcw className="w-3.5 h-3.5" /> Reverse / Rollback Batch
                  </button>
                )}
              </div>
            </div>

            <div className="flex justify-end pt-2">
              <button
                onClick={() => setSelectedBatchDetails(null)}
                className="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-lg text-xs font-semibold"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}

      {/* CONFIRM ROLLBACK MODAL */}
      {showRollbackModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 backdrop-blur-xs p-4">
          <div className="bg-white rounded-xl shadow-xl max-w-md w-full p-6 space-y-4">
            <div className="flex items-center gap-3 text-rose-600">
              <div className="p-2 bg-rose-100 rounded-lg">
                <RotateCcw className="w-6 h-6" />
              </div>
              <div>
                <h3 className="font-bold text-slate-900 text-sm">Confirm Batch Rollback</h3>
                <p className="text-xs text-slate-500">This action reverses imported records for this batch.</p>
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Reason / Rollback Justification <span className="text-rose-500">*</span>
              </label>
              <textarea
                rows={2}
                value={rollbackNotes}
                onChange={(e) => setRollbackNotes(e.target.value)}
                placeholder="e.g. Incorrect file uploaded by branch coordinator..."
                className="w-full text-xs p-2.5 border border-slate-300 rounded-lg focus:ring-2 focus:ring-rose-500"
                required
              />
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                onClick={() => setShowRollbackModal(false)}
                className="px-4 py-2 border border-slate-300 text-slate-700 text-xs font-semibold rounded-lg hover:bg-slate-50"
              >
                Cancel
              </button>
              <button
                onClick={handleExecuteRollback}
                disabled={rollingBack}
                className="px-4 py-2 bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold rounded-lg shadow-xs disabled:opacity-50"
              >
                {rollingBack ? 'Reversing Records...' : 'Confirm Rollback'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
