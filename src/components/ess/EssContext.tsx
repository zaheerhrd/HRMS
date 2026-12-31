import React, { createContext, useContext, useState, useEffect } from 'react';
import { useAuth } from '../../context/AuthContext.tsx';

export type EssSubView =
  | 'dashboard'
  | 'profile'
  | 'attendance'
  | 'leave'
  | 'regularization'
  | 'overtime'
  | 'salary-slips'
  | 'documents'
  | 'profile-change'
  | 'loans'
  | 'claims'
  | 'grievances'
  | 'training'
  | 'hr-requests'
  | 'all-requests'
  | 'manager'
  | 'admin-dashboard';

export interface EssEmployee {
  id: string;
  employeeId: string;
  firstName: string;
  lastName: string;
  fullName: string;
  gender?: string;
  dateOfBirth?: string;
  cnic?: string;
  cnicExpiryDate?: string | null;
  maritalStatus?: string;
  bloodGroup?: string;
  officialEmail?: string;
  personalEmail?: string;
  mobileNumber?: string;
  joiningDate?: string;
  confirmationDate?: string;
  employmentType?: string;
  employmentCategory?: string;
  status: string;
  companyName: string;
  companyCode: string;
  departmentName: string;
  designationName: string;
  gradeName?: string;
  locationName: string;
  locationCoordinates?: {
    latitude: number;
    longitude: number;
    geofenceRadiusMeters: number;
  };
  shiftName: string;
  shiftTimings: string;
  reportingManager: string;
  residentialAddress?: string;
  emergencyContact?: string;
  bankDetails?: {
    bankName: string;
    accountTitle: string;
    accountNumber: string;
    iban?: string;
  } | null;
  attendancePermissions: {
    webInAllowed: boolean;
    webOutAllowed: boolean;
    mobileInAllowed: boolean;
    mobileOutAllowed: boolean;
    isOvertimeEligible: boolean;
  };
  preferences: {
    preferredLanguage: 'en' | 'ur';
    emailNotifications: boolean;
    smsNotifications: boolean;
    whatsappNotifications: boolean;
  };
}

export interface EssEmployeeOption {
  id: string;
  employeeId: string;
  fullName: string;
  departmentName: string;
  designationName: string;
  status: string;
}

interface EssContextType {
  currentEmployee: EssEmployee | null;
  availableEmployees: EssEmployeeOption[];
  selectedEmployeeId: string | null;
  setSelectedEmployeeId: (id: string) => void;
  activeSubView: EssSubView;
  setActiveSubView: (view: EssSubView) => void;
  language: 'en' | 'ur';
  setLanguage: (lang: 'en' | 'ur') => void;
  loading: boolean;
  error: string | null;
  refreshProfile: () => Promise<void>;
  notificationsCount: number;
  fetchNotificationsCount: () => Promise<void>;
}

const EssContext = createContext<EssContextType | undefined>(undefined);

export const EssProvider: React.FC<{
  children: React.ReactNode;
  initialSubView?: EssSubView;
  onNavigateSubView?: (view: EssSubView) => void;
}> = ({ children, initialSubView = 'dashboard', onNavigateSubView }) => {
  const { authFetch, currentUser, hasRole } = useAuth();
  const canSwitchEmployee = currentUser?.isSuperAdmin || hasRole(['SUPER_ADMIN', 'SYS_ADMIN']);

  const [currentEmployee, setCurrentEmployee] = useState<EssEmployee | null>(null);
  const [availableEmployees, setAvailableEmployees] = useState<EssEmployeeOption[]>([]);
  const [selectedEmployeeId, setSelectedEmployeeIdInternal] = useState<string | null>(null);
  const [activeSubView, setActiveSubViewInternal] = useState<EssSubView>(initialSubView);
  const [language, setLanguage] = useState<'en' | 'ur'>('en');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notificationsCount, setNotificationsCount] = useState(0);

  const setSelectedEmployeeId = (id: string | null) => {
    if (!canSwitchEmployee) return;
    setSelectedEmployeeIdInternal(id);
  };

  const setActiveSubView = (view: EssSubView) => {
    setActiveSubViewInternal(view);
    if (onNavigateSubView) {
      onNavigateSubView(view);
    }
  };

  useEffect(() => {
    if (initialSubView && initialSubView !== activeSubView) {
      setActiveSubViewInternal(initialSubView);
    }
  }, [initialSubView]);

  // Load available employees for switcher (only for Super Admins / Sys Admins)
  const loadEmployeesList = async () => {
    if (!canSwitchEmployee) {
      setAvailableEmployees([]);
      return;
    }
    try {
      const res = await authFetch('/api/ess/employees-list');
      if (res.ok) {
        const data = await res.json();
        setAvailableEmployees(Array.isArray(data) ? data : []);
      }
    } catch (err) {
      console.error('Failed to load ESS employees list:', err);
    }
  };

  // Load employee profile
  const fetchProfile = async (empId?: string | null) => {
    try {
      setLoading(true);
      setError(null);
      const targetEmpId = canSwitchEmployee ? empId : null;
      const url = targetEmpId ? `/api/ess/me?asEmployeeId=${targetEmpId}` : '/api/ess/me';
      const res = await authFetch(url);
      if (res.ok) {
        const data = await res.json();
        setCurrentEmployee(data.employee);
        if (data.employee?.preferences?.preferredLanguage) {
          setLanguage(data.employee.preferences.preferredLanguage);
        }
      } else {
        const err = await res.json();
        setError(err.error || 'Failed to load employee profile');
      }
    } catch (err: any) {
      setError(err.message || 'Network error fetching profile');
    } finally {
      setLoading(false);
    }
  };

  const fetchNotificationsCount = async () => {
    try {
      const targetEmpId = canSwitchEmployee ? selectedEmployeeId : null;
      const url = targetEmpId
        ? `/api/ess/notifications?asEmployeeId=${targetEmpId}`
        : '/api/ess/notifications';
      const res = await authFetch(url);
      if (res.ok) {
        const data = await res.json();
        const unread = (data.notifications || []).filter((n: any) => !n.isRead).length;
        setNotificationsCount(unread);
      }
    } catch (err) {
      console.error('Failed to fetch notifications count:', err);
    }
  };

  useEffect(() => {
    loadEmployeesList();
  }, []);

  useEffect(() => {
    fetchProfile(selectedEmployeeId);
    fetchNotificationsCount();
  }, [selectedEmployeeId]);

  const refreshProfile = async () => {
    await fetchProfile(selectedEmployeeId);
    await fetchNotificationsCount();
  };

  return (
    <EssContext.Provider
      value={{
        currentEmployee,
        availableEmployees,
        selectedEmployeeId,
        setSelectedEmployeeId,
        activeSubView,
        setActiveSubView,
        language,
        setLanguage,
        loading,
        error,
        refreshProfile,
        notificationsCount,
        fetchNotificationsCount,
      }}
    >
      {children}
    </EssContext.Provider>
  );
};

export const useEss = () => {
  const context = useContext(EssContext);
  if (!context) {
    throw new Error('useEss must be used within an EssProvider');
  }
  return context;
};
