import React, { createContext, useContext, useState, useEffect, useCallback } from 'react';
import { useAuth } from '../../context/AuthContext.tsx';

export type MssSubView =
  | 'dashboard'
  | 'availability-calendar'
  | 'team'
  | 'attendance'
  | 'leaves'
  | 'regularizations'
  | 'overtimes'
  | 'requests'
  | 'performance'
  | 'requisitions'
  | 'training'
  | 'discipline'
  | 'reports'
  | 'history'
  | 'delegations';

export interface ManagerInfo {
  id: string;
  employeeId: string;
  fullName: string;
  officialEmail?: string;
  mobileNumber?: string;
  departmentId?: string;
  departmentName?: string;
  designationName?: string;
  locationName?: string;
  companyId?: string;
  companyName?: string;
}

export interface ManagerScopeData {
  teamCount: number;
  directReportsCount: number;
  hodDepartmentsCount: number;
  delegatedManagersCount: number;
  teamEmployeeIds: string[];
}

export interface ManagerListItem {
  id: string;
  employeeId: string;
  fullName: string;
  departmentName?: string;
  designationName?: string;
  locationName?: string;
  directReportCount: number;
  isHod: boolean;
  hodDepartments?: string[];
  roleLabel: string;
}

interface MssContextType {
  activeSubView: MssSubView;
  setActiveSubView: (view: MssSubView) => void;
  activeManagerId: string;
  setActiveManagerId: (id: string) => void;
  canSwitchManager: boolean;
  managerProfile: ManagerInfo | null;
  managerScope: ManagerScopeData | null;
  managersList: ManagerListItem[];
  loading: boolean;
  error: string | null;
  refreshScope: () => Promise<void>;
  mssFetch: (url: string, options?: RequestInit) => Promise<Response>;
}

const MssContext = createContext<MssContextType | undefined>(undefined);

export const MssProvider: React.FC<{
  children: React.ReactNode;
  initialSubView?: MssSubView;
  onSubViewChange?: (view: MssSubView) => void;
}> = ({ children, initialSubView = 'dashboard', onSubViewChange }) => {
  const { authFetch, currentUser, hasRole } = useAuth();
  const canSwitchManager = Boolean(
    currentUser?.isSuperAdmin || hasRole(['SUPER_ADMIN', 'SYS_ADMIN'])
  );

  const [activeSubView, setActiveSubViewInternal] = useState<MssSubView>(initialSubView);
  const [activeManagerId, setActiveManagerIdInternal] = useState<string>('');
  const [managerProfile, setManagerProfile] = useState<ManagerInfo | null>(null);
  const [managerScope, setManagerScope] = useState<ManagerScopeData | null>(null);
  const [managersList, setManagersList] = useState<ManagerListItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const setActiveManagerId = (id: string) => {
    if (!canSwitchManager) return;
    setActiveManagerIdInternal(id);
  };

  const setActiveSubView = (view: MssSubView) => {
    setActiveSubViewInternal(view);
    if (onSubViewChange) onSubViewChange(view);
  };

  useEffect(() => {
    if (initialSubView && initialSubView !== activeSubView) {
      setActiveSubViewInternal(initialSubView);
    }
  }, [initialSubView]);

  // Wrapper around authFetch that attaches the active manager persona header
  const mssFetch = useCallback(
    (url: string, options: RequestInit = {}) => {
      const headers = new Headers(options.headers || {});
      if (canSwitchManager && activeManagerId) {
        headers.set('x-mss-manager-id', activeManagerId);
      }
      return authFetch(url, { ...options, headers });
    },
    [authFetch, activeManagerId, canSwitchManager]
  );

  // Load managers list for the persona switcher (SUPER_ADMIN / SYS_ADMIN only)
  const fetchManagersList = useCallback(async () => {
    if (!canSwitchManager) {
      setManagersList([]);
      return;
    }
    try {
      const res = await authFetch('/api/mss/managers-list');
      if (res.ok) {
        const data = await res.json();
        const list = Array.isArray(data) ? data : [];
        setManagersList(list);
        // If no activeManagerId set yet, pick the first manager with reports or HOD
        if (!activeManagerId && list.length > 0) {
          const defaultMgr = list.find((m: ManagerListItem) => m.directReportCount > 0 || m.isHod) || list[0];
          setActiveManagerIdInternal(defaultMgr.id);
        }
      }
    } catch (e: any) {
      console.warn('Could not fetch managers list:', e);
    }
  }, [authFetch, activeManagerId, canSwitchManager]);

  // Load current manager scope
  const refreshScope = useCallback(async () => {
    try {
      setLoading(true);
      setError(null);
      const targetManagerId = canSwitchManager ? activeManagerId : null;
      const url = targetManagerId ? `/api/mss/profile?asManagerId=${targetManagerId}` : '/api/mss/profile';
      const res = await mssFetch(url);
      if (res.ok) {
        const data = await res.json();
        setManagerProfile(data.manager);
        setManagerScope(data.scope);
      } else {
        const err = await res.json();
        setError(err.error || 'Failed to load manager scope');
      }
    } catch (e: any) {
      setError(e.message || 'Error loading manager scope');
    } finally {
      setLoading(false);
    }
  }, [mssFetch, activeManagerId, canSwitchManager]);

  useEffect(() => {
    fetchManagersList();
  }, [fetchManagersList]);

  useEffect(() => {
    if (!canSwitchManager) {
      refreshScope();
    } else if (activeManagerId) {
      refreshScope();
    }
  }, [activeManagerId, refreshScope, canSwitchManager]);

  return (
    <MssContext.Provider
      value={{
        activeSubView,
        setActiveSubView,
        activeManagerId,
        setActiveManagerId,
        canSwitchManager,
        managerProfile,
        managerScope,
        managersList,
        loading,
        error,
        refreshScope,
        mssFetch,
      }}
    >
      {children}
    </MssContext.Provider>
  );
};

export const useMss = () => {
  const context = useContext(MssContext);
  if (!context) {
    throw new Error('useMss must be used within an MssProvider');
  }
  return context;
};
