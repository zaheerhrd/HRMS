import React, { createContext, useContext, useEffect, useState } from 'react';
import { Company } from '../types/hrms.ts';
import { useAuth } from './AuthContext.tsx';

interface CompanyContextType {
  companies: Company[];
  selectedCompanyId: string; // '' means all companies or none
  selectedCompany: Company | null;
  activeCompany: Company | null;
  currentCompany: Company | null;
  canSwitchCompany: boolean;
  setSelectedCompanyId: (id: string) => void;
  refreshCompanies: () => Promise<void>;
  loading: boolean;
}

const CompanyContext = createContext<CompanyContextType | undefined>(undefined);

export const CompanyProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { authFetch, currentUser, hasRole } = useAuth();
  const [companies, setCompanies] = useState<Company[]>([]);
  const [selectedCompanyId, setSelectedCompanyIdInternal] = useState<string>('');
  const [loading, setLoading] = useState<boolean>(true);

  const isSuperAdmin = Boolean(
    currentUser?.isSuperAdmin || hasRole(['SUPER_ADMIN', 'SYS_ADMIN']) || currentUser?.dataScope === 'ALL'
  );
  const authCompanies = currentUser?.dataScopes?.authorizedCompanies || [];
  const canSwitchCompany = isSuperAdmin || authCompanies.length > 1;

  // Single assigned company ID for regular non-admin users
  const assignedCompanyId =
    currentUser?.companyId || (authCompanies.length === 1 ? authCompanies[0].id : '');

  const setSelectedCompanyId = (id: string) => {
    // Prevent non-admin users from switching away from their assigned company
    if (!canSwitchCompany && assignedCompanyId) {
      setSelectedCompanyIdInternal(assignedCompanyId);
      return;
    }
    setSelectedCompanyIdInternal(id);
  };

  const refreshCompanies = async () => {
    try {
      setLoading(true);
      const res = await authFetch('/api/companies');
      if (res.ok) {
        const data: Company[] = await res.json();
        setCompanies(data);
        if (data.length > 0) {
          setSelectedCompanyIdInternal((prev) => {
            if (!canSwitchCompany && assignedCompanyId) {
              return assignedCompanyId;
            }
            if (prev && data.some((c) => c.id === prev)) {
              return prev;
            }
            if (assignedCompanyId && data.some((c) => c.id === assignedCompanyId)) {
              return assignedCompanyId;
            }
            return data[0].id;
          });
        }
      }
    } catch (err) {
      console.error('Failed to load companies:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    refreshCompanies();
  }, []);

  // Lock selected company to assigned company if user lacks switching permissions
  useEffect(() => {
    if (currentUser && !canSwitchCompany && assignedCompanyId) {
      if (selectedCompanyId !== assignedCompanyId) {
        setSelectedCompanyIdInternal(assignedCompanyId);
      }
    }
  }, [currentUser, canSwitchCompany, assignedCompanyId, selectedCompanyId]);

  const selectedCompany = companies.find((c) => c.id === selectedCompanyId) || (companies.length > 0 ? companies[0] : null);

  return (
    <CompanyContext.Provider
      value={{
        companies,
        selectedCompanyId,
        selectedCompany,
        activeCompany: selectedCompany,
        currentCompany: selectedCompany,
        canSwitchCompany,
        setSelectedCompanyId,
        refreshCompanies,
        loading,
      }}
    >
      {children}
    </CompanyContext.Provider>
  );
};

export const useCompany = () => {
  const context = useContext(CompanyContext);
  if (!context) {
    throw new Error('useCompany must be used within a CompanyProvider');
  }
  return context;
};
