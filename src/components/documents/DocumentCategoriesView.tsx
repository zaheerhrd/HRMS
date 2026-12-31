import React, { useState } from 'react';
import {
  Folder,
  Shield,
  Clock,
  CheckCircle2,
  AlertCircle,
  FileText,
  Lock,
  Plus,
  ArrowRight,
} from 'lucide-react';
import { DocumentCategory } from '../../types/document';

interface DocumentCategoriesViewProps {
  categories: DocumentCategory[];
  onSelectCategory?: (categoryCode: string) => void;
}

export const DocumentCategoriesView: React.FC<DocumentCategoriesViewProps> = ({
  categories,
  onSelectCategory,
}) => {
  const [selectedGroup, setSelectedGroup] = useState<string>('ALL');

  const groups = ['ALL', ...Array.from(new Set(categories.map((c) => c.groupName)))];

  const filteredCategories = selectedGroup === 'ALL'
    ? categories
    : categories.filter((c) => c.groupName === selectedGroup);

  const getConfidentialityBadge = (level: string) => {
    switch (level) {
      case 'RESTRICTED':
        return 'bg-purple-50 text-purple-700 border-purple-200';
      case 'HIGHLY_CONFIDENTIAL':
        return 'bg-rose-50 text-rose-700 border-rose-200';
      case 'CONFIDENTIAL':
        return 'bg-amber-50 text-amber-700 border-amber-200';
      default:
        return 'bg-slate-50 text-slate-700 border-slate-200';
    }
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-xs flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 mb-1">
            <span className="px-2 py-0.5 rounded text-[10px] font-bold uppercase tracking-wider bg-sky-50 text-sky-800 border border-sky-200">
              Taxonomy & Classification
            </span>
            <span className="text-xs text-slate-500">Configurable Category Master</span>
          </div>
          <h2 className="text-lg font-bold text-slate-900">Document Categories & Archival Rules</h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Defines security classification, retention cycles, mandatory requirements, and allowed MIME types across all HR lifecycle documents.
          </p>
        </div>
      </div>

      {/* Group Filter Tabs */}
      <div className="flex items-center gap-2 overflow-x-auto pb-1 text-xs">
        {groups.map((grp) => (
          <button
            key={grp}
            onClick={() => setSelectedGroup(grp)}
            className={`px-3 py-1.5 rounded-lg font-medium whitespace-nowrap transition-colors ${
              selectedGroup === grp
                ? 'bg-sky-600 text-white font-semibold shadow-xs'
                : 'bg-white border border-slate-200 text-slate-600 hover:bg-slate-50'
            }`}
          >
            {grp === 'ALL' ? 'All Groups' : grp}
          </button>
        ))}
      </div>

      {/* Categories Cards */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {filteredCategories.map((cat) => (
          <div
            key={cat.categoryCode}
            className="bg-white rounded-xl border border-slate-200 p-5 shadow-xs hover:border-sky-300 transition-all flex flex-col justify-between"
          >
            <div>
              <div className="flex items-start justify-between gap-2 mb-2">
                <div className="flex items-center gap-2.5">
                  <div className="w-9 h-9 rounded-lg bg-sky-50 border border-sky-100 flex items-center justify-center text-sky-600 shrink-0">
                    <Folder className="w-5 h-5" />
                  </div>
                  <div>
                    <h3 className="font-bold text-slate-900 text-sm">{cat.categoryName}</h3>
                    <p className="text-[10px] font-mono text-slate-400">
                      CODE: {cat.categoryCode} • {cat.groupName}
                    </p>
                  </div>
                </div>

                <span
                  className={`text-[10px] font-bold uppercase px-2 py-0.5 rounded border ${getConfidentialityBadge(
                    cat.confidentialityDefault
                  )}`}
                >
                  {cat.confidentialityDefault.replace('_', ' ')}
                </span>
              </div>

              <p className="text-xs text-slate-600 mb-4 line-clamp-2">{cat.description}</p>

              {/* Badges / Rules */}
              <div className="flex flex-wrap items-center gap-2 text-[11px] mb-4">
                {cat.isMandatory ? (
                  <span className="px-2 py-0.5 rounded bg-rose-50 text-rose-700 border border-rose-200 font-semibold flex items-center gap-1">
                    <AlertCircle className="w-3 h-3" /> Mandatory
                  </span>
                ) : (
                  <span className="px-2 py-0.5 rounded bg-slate-100 text-slate-600 border border-slate-200">
                    Optional
                  </span>
                )}

                {cat.requiresExpiry ? (
                  <span className="px-2 py-0.5 rounded bg-amber-50 text-amber-700 border border-amber-200 font-medium flex items-center gap-1">
                    <Clock className="w-3 h-3" /> Expiry Tracked ({cat.defaultAlertDays}d alert)
                  </span>
                ) : (
                  <span className="px-2 py-0.5 rounded bg-slate-100 text-slate-500 border border-slate-200">
                    Permanent
                  </span>
                )}

                {cat.allowEmployeeUpload ? (
                  <span className="px-2 py-0.5 rounded bg-emerald-50 text-emerald-700 border border-emerald-200 font-medium">
                    ESS Upload Allowed
                  </span>
                ) : (
                  <span className="px-2 py-0.5 rounded bg-slate-100 text-slate-600 border border-slate-200 flex items-center gap-1">
                    <Lock className="w-3 h-3" /> HR Only
                  </span>
                )}

                <span className="px-2 py-0.5 rounded bg-slate-50 text-slate-500 border border-slate-200">
                  Max {cat.maxFileSizeMb} MB
                </span>
              </div>
            </div>

            <div className="pt-3 border-t border-slate-100 flex items-center justify-between text-xs">
              <span className="font-medium text-slate-600">
                Archived Documents: <strong className="text-slate-900">{cat.documentCount ?? 0}</strong>
              </span>

              {onSelectCategory && (
                <button
                  onClick={() => onSelectCategory(cat.categoryCode)}
                  className="text-sky-600 hover:text-sky-800 font-medium flex items-center gap-1"
                >
                  View Files <ArrowRight className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
};
