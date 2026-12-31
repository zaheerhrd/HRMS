import React from 'react';
import { ShieldAlert, ArrowLeft, Lock, UserCheck } from 'lucide-react';
import { useAuth } from '../../context/AuthContext.tsx';
import { ActiveNavView } from '../layout/Sidebar.tsx';
import { getDefaultViewForUser } from '../../utils/rbacRules.ts';

interface AccessDeniedViewProps {
  attemptedView?: string;
  onNavigate?: (view: ActiveNavView) => void;
}

export const AccessDeniedView: React.FC<AccessDeniedViewProps> = ({ attemptedView, onNavigate }) => {
  const { currentUser } = useAuth();
  const defaultView = getDefaultViewForUser(currentUser);

  const roleNames = currentUser?.roles?.map((r) => r.roleName).join(', ') || 'Standard Employee';

  return (
    <div className="flex-1 flex items-center justify-center p-6 min-h-[70vh]">
      <div className="max-w-md w-full bg-white rounded-2xl shadow-xl border border-slate-200/80 p-8 text-center">
        <div className="w-16 h-16 rounded-2xl bg-amber-50 border border-amber-200/60 text-amber-600 flex items-center justify-center mx-auto mb-5 shadow-xs">
          <ShieldAlert className="w-8 h-8" />
        </div>

        <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-amber-100 text-amber-800 text-xs font-semibold uppercase tracking-wider mb-3">
          <Lock className="w-3 h-3" />
          Access Restricted
        </span>

        <h2 className="text-xl font-bold text-slate-900 mb-2">Module Access Not Authorized</h2>

        <p className="text-xs text-slate-600 leading-relaxed mb-5">
          Your assigned corporate role (<strong className="text-slate-800">{roleNames}</strong>) does not have permission to view or manage the requested module
          {attemptedView && (
            <code className="block mt-1.5 px-2 py-1 bg-slate-100 rounded text-slate-700 font-mono text-[11px] font-semibold">
              {attemptedView}
            </code>
          )}
        </p>

        <div className="p-3.5 bg-slate-50 border border-slate-200/60 rounded-xl text-left text-xs text-slate-500 mb-6 space-y-2">
          <div className="flex items-center gap-2 text-slate-700 font-medium">
            <UserCheck className="w-4 h-4 text-emerald-600 shrink-0" />
            <span>Active Account: {currentUser?.fullName || currentUser?.email}</span>
          </div>
          <p className="text-[11px] leading-normal">
            If you need access to this section for your operational duties, please contact your System Administrator or HR Operations to update your role permissions.
          </p>
        </div>

        {onNavigate && (
          <button
            onClick={() => onNavigate(defaultView)}
            className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-medium text-xs shadow-md transition-colors"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Return to Accessible Portal</span>
          </button>
        )}
      </div>
    </div>
  );
};
