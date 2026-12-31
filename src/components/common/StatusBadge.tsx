import React from 'react';
import { formatStatusLabel } from '../../utils/uiLabels.ts';

interface StatusBadgeProps {
  status: string;
}

export const StatusBadge: React.FC<StatusBadgeProps> = ({ status }) => {
  const getBadgeStyle = () => {
    switch (status?.toUpperCase()) {
      case 'ACTIVE':
        return 'bg-emerald-50 text-emerald-700 border-emerald-200';
      case 'INACTIVE':
        return 'bg-slate-100 text-slate-600 border-slate-200';
      case 'VACANT':
        return 'bg-amber-50 text-amber-700 border-amber-200';
      case 'FILLED':
        return 'bg-blue-50 text-blue-700 border-blue-200';
      case 'FROZEN':
        return 'bg-indigo-50 text-indigo-700 border-indigo-200';
      case 'ABOLISHED':
        return 'bg-rose-50 text-rose-700 border-rose-200';
      case 'SUSPENDED':
        return 'bg-red-50 text-red-700 border-red-200';
      default:
        return 'bg-slate-50 text-slate-700 border-slate-200';
    }
  };

  return (
    <span
      className={`inline-flex items-center px-2 py-0.5 rounded text-xs font-semibold border ${getBadgeStyle()}`}
    >
      <span className="w-1.5 h-1.5 rounded-full mr-1.5 bg-current opacity-70" />
      {formatStatusLabel(status)}
    </span>
  );
};
