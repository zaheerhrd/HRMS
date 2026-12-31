import React, { useState, useRef } from 'react';
import {
  UploadCloud,
  FileText,
  Image as ImageIcon,
  FileSpreadsheet,
  File,
  X,
  ExternalLink,
  Loader2,
  AlertCircle,
  CheckCircle2,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext.tsx';

export interface AttachedFile {
  name: string;
  url: string;
  size?: number;
  type?: string;
  uploadedAt?: string;
}

interface DocumentAttachmentFieldProps {
  label?: string;
  helperText?: string;
  moduleName?: string;
  multiple?: boolean;
  required?: boolean;
  disabled?: boolean;
  compact?: boolean;
  accept?: string;
  maxSizeBytes?: number;
  value?: AttachedFile | AttachedFile[] | string | null;
  onChange: (value: any) => void;
}

export const DocumentAttachmentField: React.FC<DocumentAttachmentFieldProps> = ({
  label = 'Supporting Documents',
  helperText = 'Attach medical certificate, payment slip, receipts, or official approval (Max 20MB: PDF, JPG, PNG, DOCX, XLSX)',
  moduleName = 'general',
  multiple = false,
  required = false,
  disabled = false,
  compact = false,
  accept = '.pdf,.png,.jpg,.jpeg,.webp,.doc,.docx,.xls,.xlsx,.csv,.txt',
  maxSizeBytes = 20 * 1024 * 1024, // 20MB
  value,
  onChange,
}) => {
  const { authFetch } = useAuth();
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [uploadProgressText, setUploadProgressText] = useState('');
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  // Normalize value into an array of AttachedFile
  const files: AttachedFile[] = React.useMemo(() => {
    if (!value) return [];
    if (Array.isArray(value)) {
      return value.map((item) => {
        if (typeof item === 'string') {
          return { name: item.split('/').pop() || 'Attachment', url: item };
        }
        return item;
      });
    }
    if (typeof value === 'string') {
      return [{ name: value.split('/').pop() || 'Attachment', url: value }];
    }
    return [value];
  }, [value]);

  const formatFileSize = (bytes?: number) => {
    if (!bytes || bytes <= 0) return '';
    if (bytes < 1024) return `${bytes} B`;
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
    return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  };

  const getFileIcon = (fileName?: string) => {
    if (!fileName) return <File className="w-5 h-5 text-slate-500" />;
    const ext = fileName.split('.').pop()?.toLowerCase();
    if (ext === 'pdf') {
      return <FileText className="w-5 h-5 text-rose-600" />;
    }
    if (['jpg', 'jpeg', 'png', 'webp', 'svg'].includes(ext || '')) {
      return <ImageIcon className="w-5 h-5 text-sky-600" />;
    }
    if (['xls', 'xlsx', 'csv'].includes(ext || '')) {
      return <FileSpreadsheet className="w-5 h-5 text-emerald-600" />;
    }
    return <File className="w-5 h-5 text-indigo-600" />;
  };

  const readFileAsBase64 = (file: File): Promise<string> => {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(reader.result as string);
      reader.onerror = (err) => reject(err);
      reader.readAsDataURL(file);
    });
  };

  const handleFiles = async (selectedFiles: FileList | File[]) => {
    if (disabled || uploading || selectedFiles.length === 0) return;
    setErrorMessage(null);

    const filesToUpload = Array.from(selectedFiles);

    // Validation checks
    for (const file of filesToUpload) {
      if (file.size > maxSizeBytes) {
        setErrorMessage(
          `"${file.name}" exceeds the allowed limit of ${(maxSizeBytes / (1024 * 1024)).toFixed(0)}MB.`
        );
        return;
      }
    }

    try {
      setUploading(true);
      const newlyUploaded: AttachedFile[] = [];

      for (let i = 0; i < filesToUpload.length; i++) {
        const file = filesToUpload[i];
        setUploadProgressText(`Uploading ${file.name} (${i + 1}/${filesToUpload.length})...`);

        const base64Data = await readFileAsBase64(file);

        const response = await authFetch('/api/attachments/upload', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            fileName: file.name,
            fileData: base64Data,
            fileType: file.type,
            module: moduleName,
          }),
        });

        if (!response.ok) {
          const errJson = await response.json().catch(() => ({}));
          throw new Error(errJson.error || `Upload failed for ${file.name}`);
        }

        const resData = await response.json();
        newlyUploaded.push({
          name: resData.originalName || file.name,
          url: resData.fileUrl,
          size: resData.fileSize || file.size,
          type: resData.fileType || file.type,
          uploadedAt: resData.uploadedAt,
        });

        if (!multiple) {
          break; // Stop if single-file mode
        }
      }

      if (multiple) {
        const updated = [...files, ...newlyUploaded];
        onChange(updated);
      } else {
        onChange(newlyUploaded[0]);
      }
    } catch (err: any) {
      console.error('[DocumentAttachmentField] Upload error:', err);
      setErrorMessage(err.message || 'File upload failed. Please try again.');
    } finally {
      setUploading(false);
      setUploadProgressText('');
      if (fileInputRef.current) {
        fileInputRef.current.value = '';
      }
    }
  };

  const handleRemove = async (indexToRemove: number) => {
    if (disabled) return;
    const targetFile = files[indexToRemove];

    if (multiple) {
      const updated = files.filter((_, idx) => idx !== indexToRemove);
      onChange(updated);
    } else {
      onChange(null);
    }

    // Attempt server deletion silently
    if (targetFile?.url?.startsWith('/api/attachments/file/')) {
      try {
        await authFetch(targetFile.url, { method: 'DELETE' });
      } catch {
        // Ignore deletion error
      }
    }
  };

  const onDragOver = (e: React.DragEvent) => {
    e.preventDefault();
    if (!disabled && !uploading) setIsDragging(true);
  };

  const onDragLeave = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(false);
  };

  const onDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(false);
    if (!disabled && !uploading && e.dataTransfer.files) {
      handleFiles(e.dataTransfer.files);
    }
  };

  return (
    <div className="space-y-2">
      {/* Field Label & Helper */}
      {(label || helperText) && (
        <div className="flex items-center justify-between">
          {label && (
            <label className="block text-xs font-semibold text-slate-700">
              {label} {required && <span className="text-rose-500">*</span>}
            </label>
          )}
          {multiple && files.length > 0 && (
            <span className="text-[11px] font-medium text-slate-500">
              {files.length} attached
            </span>
          )}
        </div>
      )}

      {/* Hidden native input */}
      <input
        ref={fileInputRef}
        type="file"
        accept={accept}
        multiple={multiple}
        disabled={disabled || uploading}
        className="hidden"
        onChange={(e) => {
          if (e.target.files) handleFiles(e.target.files);
        }}
      />

      {/* Error Alert */}
      {errorMessage && (
        <div className="p-2.5 bg-rose-50 border border-rose-200 rounded-lg text-rose-700 text-xs flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0 text-rose-600" />
            <span>{errorMessage}</span>
          </div>
          <button
            type="button"
            onClick={() => setErrorMessage(null)}
            className="text-rose-400 hover:text-rose-600"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Drop Zone (shown if empty or multiple allowed) */}
      {(!files.length || multiple) && (
        <div
          onDragOver={onDragOver}
          onDragLeave={onDragLeave}
          onDrop={onDrop}
          onClick={() => {
            if (!disabled && !uploading) fileInputRef.current?.click();
          }}
          className={`border-2 border-dashed rounded-xl transition-all cursor-pointer select-none ${
            compact ? 'p-3' : 'p-4 sm:p-5'
          } ${
            isDragging
              ? 'border-indigo-500 bg-indigo-50/70 scale-[0.99]'
              : 'border-slate-300 hover:border-indigo-400 hover:bg-slate-50/80 bg-white'
          } ${disabled ? 'opacity-50 cursor-not-allowed' : ''}`}
        >
          <div className="flex flex-col items-center justify-center text-center gap-2">
            {uploading ? (
              <div className="flex items-center gap-2 text-indigo-600 text-xs font-semibold py-2">
                <Loader2 className="w-5 h-5 animate-spin" />
                <span>{uploadProgressText || 'Uploading attachment...'}</span>
              </div>
            ) : (
              <>
                <div className="p-2.5 rounded-full bg-indigo-50 text-indigo-600 border border-indigo-100">
                  <UploadCloud className="w-5 h-5" />
                </div>
                <div>
                  <div className="text-xs font-bold text-slate-800">
                    <span className="text-indigo-600 hover:underline">Click to browse</span> or drag and drop file here
                  </div>
                  {helperText && (
                    <p className="text-[11px] text-slate-400 mt-0.5">{helperText}</p>
                  )}
                </div>
              </>
            )}
          </div>
        </div>
      )}

      {/* Attached Files List */}
      {files.length > 0 && (
        <div className="space-y-2 mt-2">
          {files.map((file, idx) => (
            <div
              key={idx}
              className="flex items-center justify-between p-2.5 bg-slate-50 hover:bg-slate-100/80 border border-slate-200 rounded-xl transition-colors text-xs"
            >
              <div className="flex items-center gap-3 min-w-0 pr-2">
                <div className="p-2 bg-white rounded-lg border border-slate-200/80 shrink-0">
                  {getFileIcon(file.name)}
                </div>
                <div className="min-w-0">
                  <div className="font-semibold text-slate-800 truncate" title={file.name}>
                    {file.name}
                  </div>
                  <div className="flex items-center gap-2 text-[10px] text-slate-400 mt-0.5">
                    {file.size && <span>{formatFileSize(file.size)}</span>}
                    {file.size && <span>•</span>}
                    <span className="text-emerald-600 font-medium flex items-center gap-0.5">
                      <CheckCircle2 className="w-3 h-3" /> Ready
                    </span>
                  </div>
                </div>
              </div>

              <div className="flex items-center gap-1 shrink-0">
                {file.url && (
                  <a
                    href={file.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="p-1.5 text-slate-500 hover:text-indigo-600 hover:bg-white rounded-lg transition border border-transparent hover:border-slate-200"
                    title="View / Download Document"
                  >
                    <ExternalLink className="w-4 h-4" />
                  </a>
                )}
                {!disabled && (
                  <button
                    type="button"
                    onClick={() => handleRemove(idx)}
                    className="p-1.5 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded-lg transition"
                    title="Remove Attachment"
                  >
                    <X className="w-4 h-4" />
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};

/**
 * Reusable viewer component for attached files across Detail Modals, Approvals & Lists.
 */
export const DocumentAttachmentViewer: React.FC<{
  documents?: AttachedFile | AttachedFile[] | string | null;
  label?: string;
  documentName?: string;
}> = ({ documents, label = 'Attached Documents', documentName }) => {
  const normalized: AttachedFile[] = React.useMemo(() => {
    if (!documents) return [];
    if (Array.isArray(documents)) {
      return documents.map((item) => {
        if (typeof item === 'string') {
          return { name: item.split('/').pop() || 'Attachment', url: item };
        }
        return item;
      });
    }
    if (typeof documents === 'string') {
      return [{ name: documentName || documents.split('/').pop() || 'Attachment', url: documents }];
    }
    return [{ ...documents, name: documentName || documents.name }];
  }, [documents, documentName]);

  if (normalized.length === 0) return null;

  return (
    <div className="space-y-1.5">
      {label && <span className="text-xs font-semibold text-slate-600 block">{label}:</span>}
      <div className="flex flex-wrap gap-2">
        {normalized.map((doc, idx) => (
          <a
            key={idx}
            href={doc.url}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-2 px-3 py-1.5 bg-indigo-50 hover:bg-indigo-100 text-indigo-700 border border-indigo-200 rounded-lg text-xs font-medium transition group"
            title="Click to view or download document"
          >
            <FileText className="w-4 h-4 text-indigo-600 shrink-0" />
            <span className="truncate max-w-xs">{doc.name || 'View Attachment'}</span>
            <ExternalLink className="w-3.5 h-3.5 opacity-60 group-hover:opacity-100 shrink-0" />
          </a>
        ))}
      </div>
    </div>
  );
};
