import React, { createContext, useContext, useEffect, useState, useCallback } from 'react';
import {
  hasUserPermission,
  hasUserRole,
  canUserAccessModule,
  canUserAccessView,
  getDefaultViewForUser,
} from '../utils/rbacRules.ts';
import { trackedFetch } from '../utils/uiLabels.ts';

export interface AuthRole {
  id: string;
  roleCode: string;
  roleName: string;
  isSystemRole: boolean;
}

export interface AuthPermission {
  permissionCode: string;
  permissionName: string;
  module: string;
  category: string;
  sourceRole?: string;
}

export interface AuthUser {
  id: string;
  email: string;
  fullName: string;
  firstName: string;
  lastName: string;
  companyId: string | null;
  companyName: string | null;
  locationId: string | null;
  locationName: string | null;
  departmentId: string | null;
  departmentName: string | null;
  isSuperAdmin: boolean;
  employeeId?: string | null;
  dataScope: string;
  forcePasswordChange: boolean;
  roles: AuthRole[];
  effectivePermissions: AuthPermission[];
  dataScopes?: {
    globalScope: string;
    authorizedCompanies: { id: string; code: string; name: string }[];
    authorizedLocations: { id: string; code: string; name: string }[];
    authorizedDepartments: { id: string; code: string; name: string }[];
  } | null;
  confidentialAccess?: {
    canViewSalary: boolean;
    canViewMedical: boolean;
    canViewDisciplinary: boolean;
    canManageBackups: boolean;
    canRestoreDatabase: boolean;
  } | null;
}

interface AuthContextType {
  currentUser: AuthUser | null;
  // Backward compatibility alias for existing views
  user: AuthUser | null;
  dbUser: AuthUser | null;
  roles: string[];
  isAuthenticated: boolean;
  isLoading: boolean;
  networkError: string | null;
  login: (email: string, password: string) => Promise<{ success: boolean; error?: string; remainingMinutes?: number }>;
  logout: () => Promise<void>;
  refreshUser: () => Promise<void>;
  changePassword: (currentPassword: string, newPassword: string) => Promise<{ success: boolean; error?: string }>;
  authFetch: (url: string, options?: RequestInit) => Promise<Response>;
  hasPermission: (permissionCode: string | string[]) => boolean;
  hasRole: (roleCode: string | string[]) => boolean;
  canAccessModule: (moduleKey: string) => boolean;
  canAccessView: (view: string) => boolean;
  getDefaultView: () => string;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [currentUser, setCurrentUser] = useState<AuthUser | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [networkError, setNetworkError] = useState<string | null>(null);

  const refreshUser = useCallback(async (): Promise<void> => {
    try {
      setNetworkError(null);
      const res = await fetch('/api/auth/me', {
        method: 'GET',
        headers: {
          'Accept': 'application/json',
        },
        credentials: 'include',
      });

      if (res.ok) {
        const data = await res.json();
        if (data.success && data.user) {
          setCurrentUser(data.user);
        } else {
          setCurrentUser(null);
        }
      } else if (res.status === 401 || res.status === 403) {
        setCurrentUser(null);
      } else {
        // Non-auth server error
        console.warn('[AuthContext] Unexpected status from /api/auth/me:', res.status);
      }
    } catch (err: any) {
      console.error('[AuthContext] Failed to verify session:', err);
      setNetworkError('Unable to connect to the HRMS authentication server.');
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    refreshUser();
  }, [refreshUser]);

  const login = async (email: string, password: string): Promise<{ success: boolean; error?: string; remainingMinutes?: number }> => {
    try {
      setNetworkError(null);
      const res = await fetch('/api/auth/login', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Accept': 'application/json',
        },
        credentials: 'include',
        body: JSON.stringify({ email, password }),
      });

      const data = await res.json();

      if (res.ok && data.success && data.user) {
        setCurrentUser(data.user);
        return { success: true };
      }

      return {
        success: false,
        error: data.error || 'Invalid email or password.',
        remainingMinutes: data.remainingMinutes,
      };
    } catch (err: any) {
      console.error('[AuthContext] Login request failed:', err);
      return {
        success: false,
        error: 'Unable to connect to the server. Please check your network connection.',
      };
    }
  };

  const logout = async (): Promise<void> => {
    try {
      await fetch('/api/auth/logout', {
        method: 'POST',
        headers: {
          'Accept': 'application/json',
        },
        credentials: 'include',
      });
    } catch (err) {
      console.error('[AuthContext] Logout error:', err);
    } finally {
      setCurrentUser(null);
    }
  };

  const changePassword = async (currentPassword: string, newPassword: string): Promise<{ success: boolean; error?: string }> => {
    try {
      const res = await fetch('/api/auth/change-password', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Accept': 'application/json',
        },
        credentials: 'include',
        body: JSON.stringify({ currentPassword, newPassword }),
      });

      const data = await res.json();
      if (res.ok && data.success) {
        // Update local forcePasswordChange flag
        if (currentUser) {
          setCurrentUser({ ...currentUser, forcePasswordChange: false });
        }
        return { success: true };
      }
      return { success: false, error: data.error || 'Failed to update password.' };
    } catch (err: any) {
      return { success: false, error: err.message || 'Network error updating password.' };
    }
  };

  const authFetch = async (url: string, options: RequestInit = {}): Promise<Response> => {
    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
      'Accept': 'application/json',
      ...(options.headers as Record<string, string> || {}),
    };

    const res = await trackedFetch(url, {
      ...options,
      headers,
      credentials: 'include',
    });

    // If session expired or revoked, automatically update auth state
    if (res.status === 401 && !url.includes('/api/auth/login')) {
      setCurrentUser(null);
    }

    return res;
  };

  const hasPermission = (permissionCode: string | string[]): boolean => {
    return hasUserPermission(currentUser, permissionCode);
  };

  const hasRole = (roleCode: string | string[]): boolean => {
    return hasUserRole(currentUser, roleCode);
  };

  const canAccessModule = (moduleKey: string): boolean => {
    return canUserAccessModule(currentUser, moduleKey);
  };

  const canAccessView = (view: string): boolean => {
    return canUserAccessView(currentUser, view);
  };

  const getDefaultView = (): string => {
    return getDefaultViewForUser(currentUser);
  };

  const roleCodes = currentUser?.roles.map((r) => r.roleCode) || [];

  return (
    <AuthContext.Provider
      value={{
        currentUser,
        user: currentUser,
        dbUser: currentUser,
        roles: roleCodes,
        isAuthenticated: Boolean(currentUser),
        isLoading,
        networkError,
        login,
        logout,
        refreshUser,
        changePassword,
        authFetch,
        hasPermission,
        hasRole,
        canAccessModule,
        canAccessView,
        getDefaultView,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
};
