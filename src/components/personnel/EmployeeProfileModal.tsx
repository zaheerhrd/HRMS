import React, { useState, useEffect, useRef } from 'react';
import { Modal } from '../common/Modal.tsx';
import { EmployeeAvatar } from './EmployeeAvatar.tsx';
import { ACCEPT_PHOTO_INPUT, processProfilePhotoFile } from '../../utils/profilePhoto.ts';
import {
  Employee,
  EmployeeCompleteProfile,
  EmploymentStatusType,
} from '../../types/hrms.ts';
import { useAuth } from '../../context/AuthContext.tsx';
import { formatDate } from '../../utils/dateUtils.ts';
import { formatStatusLabel } from '../../utils/uiLabels.ts';
import { isEmployeeProfileLocked, isSuperAdminUser } from '../../utils/employeeProfileLock.ts';
import {
  User,
  Building2,
  MapPin,
  Briefcase,
  Phone,
  Mail,
  Calendar,
  CreditCard,
  GraduationCap,
  Award,
  Users2,
  FileText,
  Clock,
  Shield,
  CheckCircle2,
  AlertCircle,
  Plus,
  Trash2,
  History,
  TrendingUp,
  Tag,
  FileCheck,
  ExternalLink,
  ChevronRight,
  Sparkles,
  Banknote,
  RotateCcw,
  ArrowRightCircle,
  HeartHandshake,
  Scale,
  AlertTriangle,
  Printer,
  Globe,
  Smartphone,
  Camera,
  Loader2,
  Pencil,
  Check,
  X,
  Lock,
  Unlock,
  UserPlus,
} from 'lucide-react';
import { CrystalEmployeeDossierView } from '../reports/CrystalEmployeeDossierView.tsx';

interface EmployeeProfileModalProps {
  isOpen: boolean;
  onClose: () => void;
  employeeId: string | null;
  onOpenStatusChange: (emp: Employee) => void;
  onOpenAssignment: (emp: Employee) => void;
  onOpenEdit: (emp: Employee) => void;
  onRefreshList?: () => void;
}

export const EmployeeProfileModal: React.FC<EmployeeProfileModalProps> = ({
  isOpen,
  onClose,
  employeeId,
  onOpenStatusChange,
  onOpenAssignment,
  onOpenEdit,
  onRefreshList,
}) => {
  const { authFetch, currentUser } = useAuth();
  const isSuperAdmin = isSuperAdminUser(currentUser);
  const [profile, setProfile] = useState<EmployeeCompleteProfile | null>(null);
  const [showCrystalDossier, setShowCrystalDossier] = useState<boolean>(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [overrideUnlockReason, setOverrideUnlockReason] = useState<string | null>(null);
  const [showUnlockModal, setShowUnlockModal] = useState(false);
  const [unlockReasonDraft, setUnlockReasonDraft] = useState('');
  const [unlockError, setUnlockError] = useState<string | null>(null);
  const [showRehireModal, setShowRehireModal] = useState(false);
  const [rehireStatus, setRehireStatus] = useState<'PROBATION' | 'CONFIRMED' | 'ACTIVE'>('PROBATION');
  const [rehireDate, setRehireDate] = useState(() => new Date().toISOString().split('T')[0]);
  const [rehireReason, setRehireReason] = useState('');
  const [rehireRemarks, setRehireRemarks] = useState('');
  const [rehireError, setRehireError] = useState<string | null>(null);
  const [isRehiring, setIsRehiring] = useState(false);
  const [rehireSuccess, setRehireSuccess] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<
    'overview' | 'assignments' | 'personal' | 'contacts' | 'family' | 'education' | 'skills' | 'statutory' | 'documents' | 'loans' | 'history' | 'erHistory' | 'discipline'
  >('overview');

  // Loans tab state
  const [loanHistoryData, setLoanHistoryData] = useState<any>(null);
  const [loadingLoans, setLoadingLoans] = useState(false);

  // ER History tab state
  const [erHistoryData, setErHistoryData] = useState<any>(null);
  const [loadingErHistory, setLoadingErHistory] = useState(false);

  // Discipline tab state
  const [disciplineHistoryData, setDisciplineHistoryData] = useState<any>(null);
  const [loadingDisciplineHistory, setLoadingDisciplineHistory] = useState(false);

  // Sub-record add modals state
  const [showAddSubModal, setShowAddSubModal] = useState<string | null>(null);
  const [subFormData, setSubFormData] = useState<any>({});
  const [isSavingSub, setIsSavingSub] = useState(false);
  const [isTogglingOt, setIsTogglingOt] = useState(false);
  const [isUpdatingPhoto, setIsUpdatingPhoto] = useState(false);
  const [photoFeedback, setPhotoFeedback] = useState<{ type: 'success' | 'error'; message: string } | null>(null);
  const photoInputRef = useRef<HTMLInputElement | null>(null);
  const [isEditingEobi, setIsEditingEobi] = useState(false);
  const [eobiDraftNumber, setEobiDraftNumber] = useState('');
  const [eobiDraftStatus, setEobiDraftStatus] = useState('Registered');
  const [eobiDraftRegDate, setEobiDraftRegDate] = useState('');
  const [isSavingEobi, setIsSavingEobi] = useState(false);
  const [eobiFeedback, setEobiFeedback] = useState<{ type: 'success' | 'error'; message: string } | null>(null);
  const [showJdModal, setShowJdModal] = useState(false);
  const [banksList, setBanksList] = useState<{ id: string; bankName: string; bankCode: string; shortName?: string | null }[]>([]);
  const [demographics, setDemographics] = useState<{
    religions: { id: string; name: string }[];
    nationalities: { id: string; name: string }[];
    provinces: { id: string; name: string }[];
    cities: { id: string; name: string; provinceName?: string | null }[];
  }>({ religions: [], nationalities: [], provinces: [], cities: [] });

  const isProfileLocked = isEmployeeProfileLocked(profile);
  const isEffectivelyReadOnly = isProfileLocked && !overrideUnlockReason;
  const getOverrideHeaders = (): Record<string, string> =>
    overrideUnlockReason ? { 'X-Profile-Override-Reason': overrideUnlockReason } : {};

  const handleSaveProfilePhoto = async (photoValue: string | null) => {
    if (!profile || isEffectivelyReadOnly) return;
    try {
      setIsUpdatingPhoto(true);
      setPhotoFeedback(null);
      const res = await authFetch(`/api/employees/${profile.id}/photo`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json', ...getOverrideHeaders() },
        body: JSON.stringify({ profilePhotoUrl: photoValue }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setPhotoFeedback({ type: 'error', message: data?.error || 'Failed to update employee photo.' });
        return;
      }
      setProfile((prev) => (prev ? { ...prev, profilePhotoUrl: data.profilePhotoUrl || undefined } : prev));
      setPhotoFeedback({
        type: 'success',
        message: photoValue ? 'Employee photo updated.' : 'Employee photo removed.',
      });
      if (onRefreshList) onRefreshList();
      setTimeout(() => setPhotoFeedback((curr) => (curr?.type === 'success' ? null : curr)), 3500);
    } catch (e: any) {
      setPhotoFeedback({ type: 'error', message: e?.message || 'Error updating employee photo.' });
    } finally {
      setIsUpdatingPhoto(false);
    }
  };

  const handleProfilePhotoFileSelected = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file || !profile) return;
    try {
      setIsUpdatingPhoto(true);
      setPhotoFeedback(null);
      const dataUrl = await processProfilePhotoFile(file);
      await handleSaveProfilePhoto(dataUrl);
    } catch (err: any) {
      setPhotoFeedback({ type: 'error', message: err?.message || 'Invalid image file.' });
      setIsUpdatingPhoto(false);
    }
  };

  const handleToggleOvertime = async () => {
    if (!profile || isEffectivelyReadOnly) return;
    const nextVal = !profile.isOvertimeEligible;
    try {
      setIsTogglingOt(true);
      const res = await authFetch(`/api/employees/${profile.id}/overtime-eligibility`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json', ...getOverrideHeaders() },
        body: JSON.stringify({ isOvertimeEligible: nextVal }),
      });
      if (res.ok) {
        setProfile((prev) => (prev ? { ...prev, isOvertimeEligible: nextVal } : prev));
        if (onRefreshList) onRefreshList();
      } else {
        const err = await res.json();
        alert(err.error || 'Failed to update overtime entitlement');
      }
    } catch (e: any) {
      alert(e.message || 'Error updating overtime entitlement');
    } finally {
      setIsTogglingOt(false);
    }
  };

  const [isUpdatingPerm, setIsUpdatingPerm] = useState(false);

  const handleToggleAttendancePermission = async (permKey: 'webInAllowed' | 'webOutAllowed' | 'mobileInAllowed') => {
    if (!profile || isEffectivelyReadOnly) return;
    const currentAtt = profile.attendanceSettings || {
      webInAllowed: profile.webInAllowed !== undefined ? profile.webInAllowed : true,
      webOutAllowed: profile.webOutAllowed !== undefined ? profile.webOutAllowed : true,
      mobileInAllowed: profile.mobileInAllowed !== undefined ? profile.mobileInAllowed : false,
      mobileOutAllowed: profile.mobileOutAllowed !== undefined ? profile.mobileOutAllowed : false,
    };
    const currentVal = (currentAtt as any)[permKey] !== undefined ? Boolean((currentAtt as any)[permKey]) : (permKey === 'mobileInAllowed' ? false : true);
    const nextVal = !currentVal;

    try {
      setIsUpdatingPerm(true);
      const res = await authFetch(`/api/employees/${profile.id}/attendance-permissions`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json', ...getOverrideHeaders() },
        body: JSON.stringify({
          [permKey]: nextVal,
          ...(permKey === 'mobileInAllowed' ? { mobileOutAllowed: nextVal } : {}),
        }),
      });
      if (res.ok) {
        const json = await res.json();
        setProfile((prev) => (prev ? {
          ...prev,
          attendanceSettings: json.attendanceSettings,
          [permKey]: nextVal,
        } : prev));
        if (onRefreshList) onRefreshList();
      } else {
        const err = await res.json();
        alert(err.error || 'Failed to update attendance permission');
      }
    } catch (e: any) {
      alert(e.message || 'Error updating attendance permission');
    } finally {
      setIsUpdatingPerm(false);
    }
  };

  const fetchProfile = async () => {
    if (!employeeId) return;
    try {
      setLoading(true);
      setError(null);
      const res = await authFetch(`/api/employees/${employeeId}`);
      if (res.ok) {
        const data = await res.json();
        setProfile(data);
      } else {
        const err = await res.json();
        setError(err.error || 'Failed to fetch employee profile');
      }
    } catch (e: any) {
      setError(e.message || 'Error fetching employee details');
    } finally {
      setLoading(false);
    }
  };

  const fetchEmployeeLoans = async () => {
    if (!profile) return;
    try {
      setLoadingLoans(true);
      const res = await authFetch(`/api/loans/history/${profile.id}`);
      if (res.ok) {
        const data = await res.json();
        setLoanHistoryData(data);
      }
    } catch (e) {
      console.error('Error fetching employee loans:', e);
    } finally {
      setLoadingLoans(false);
    }
  };

  useEffect(() => {
    if (activeTab === 'loans' && profile) {
      fetchEmployeeLoans();
    }
  }, [activeTab, profile?.id]);

  const fetchEmployeeERHistory = async () => {
    if (!profile) return;
    try {
      setLoadingErHistory(true);
      const res = await authFetch(`/api/er/employees/${profile.id}/history`);
      if (res.ok) {
        const data = await res.json();
        setErHistoryData(data);
      }
    } catch (e) {
      console.error('Error fetching employee ER history:', e);
    } finally {
      setLoadingErHistory(false);
    }
  };

  useEffect(() => {
    if (activeTab === 'erHistory' && profile) {
      fetchEmployeeERHistory();
    }
  }, [activeTab, profile?.id]);

  const fetchEmployeeDisciplineHistory = async () => {
    if (!profile) return;
    try {
      setLoadingDisciplineHistory(true);
      const res = await authFetch(`/api/discipline/employee-history/${profile.id}`);
      if (res.ok) {
        const data = await res.json();
        setDisciplineHistoryData(data.data);
      }
    } catch (e) {
      console.error('Error fetching employee discipline history:', e);
    } finally {
      setLoadingDisciplineHistory(false);
    }
  };

  useEffect(() => {
    if (activeTab === 'discipline' && profile) {
      fetchEmployeeDisciplineHistory();
    }
  }, [activeTab, profile?.id]);

  useEffect(() => {
    if (isOpen && employeeId) {
      fetchProfile();
      setActiveTab('overview');
      setShowAddSubModal(null);
      authFetch('/api/banks')
        .then((res) => (res.ok ? res.json() : []))
        .then((data) => {
          if (Array.isArray(data)) setBanksList(data);
        })
        .catch(() => {});
      authFetch('/api/demographics/lookups')
        .then((res) => (res.ok ? res.json() : null))
        .then((data) => {
          if (data) {
            setDemographics({
              religions: data.religions || [],
              nationalities: data.nationalities || [],
              provinces: data.provinces || [],
              cities: data.cities || [],
            });
          }
        })
        .catch(() => {});
      setOverrideUnlockReason(null);
      setRehireSuccess(null);
      setShowUnlockModal(false);
      setShowRehireModal(false);
    }
  }, [isOpen, employeeId]);

  const handleConfirmRehire = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!profile) return;
    if (rehireReason.trim().length < 5) {
      setRehireError('Please provide a rehire reason (at least 5 characters).');
      return;
    }
    try {
      setIsRehiring(true);
      setRehireError(null);
      const res = await authFetch(`/api/employees/${profile.id}/rehire`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          newEmploymentStatus: rehireStatus,
          effectiveDate: rehireDate,
          reason: rehireReason.trim(),
          remarks: rehireRemarks.trim() || undefined,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setRehireError(data?.error || 'Failed to rehire employee.');
        return;
      }
      setShowRehireModal(false);
      setOverrideUnlockReason(null);
      setRehireReason('');
      setRehireRemarks('');
      setRehireSuccess(data?.message || 'Employee rehired and reactivated successfully.');
      await fetchProfile();
      if (onRefreshList) onRefreshList();
    } catch (err: any) {
      setRehireError(err?.message || 'Error rehiring employee.');
    } finally {
      setIsRehiring(false);
    }
  };

  const handleAddSubRecord = async (endpoint: string, payload: any) => {
    if (!profile || isEffectivelyReadOnly) return;
    try {
      setIsSavingSub(true);
      const res = await authFetch(`/api/employees/${profile.id}/${endpoint}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...getOverrideHeaders() },
        body: JSON.stringify(payload),
      });
      if (res.ok) {
        setShowAddSubModal(null);
        setSubFormData({});
        await fetchProfile();
        if (onRefreshList) onRefreshList();
      } else {
        const err = await res.json();
        alert(err.error || 'Failed to add record');
      }
    } catch (e: any) {
      alert(e.message || 'Error adding record');
    } finally {
      setIsSavingSub(false);
    }
  };

  const handleDeleteSubRecord = async (endpoint: string, subId: string) => {
    if (!profile || isEffectivelyReadOnly || !window.confirm('Are you sure you want to remove this record?')) return;
    try {
      const res = await authFetch(`/api/employees/${profile.id}/${endpoint}/${subId}`, {
        method: 'DELETE',
        headers: getOverrideHeaders(),
      });
      if (res.ok) {
        await fetchProfile();
      }
    } catch (e) {
      console.error(e);
    }
  };

  const getStatusBadge = (status: EmploymentStatusType) => {
    switch (status) {
      case 'CONFIRMED':
      case 'ACTIVE':
        return 'bg-emerald-100 text-emerald-800 border-emerald-200';
      case 'PROBATION':
        return 'bg-amber-100 text-amber-800 border-amber-200';
      case 'NOTICE_PERIOD':
        return 'bg-purple-100 text-purple-800 border-purple-200';
      case 'SUSPENDED':
      case 'TERMINATED':
      case 'DISMISSED':
        return 'bg-rose-100 text-rose-800 border-rose-200';
      case 'RESIGNED':
      case 'RETIRED':
      case 'CONTRACT_EXPIRED':
      case 'INACTIVE':
        return 'bg-slate-200 text-slate-800 border-slate-300';
      case 'ON_LEAVE':
        return 'bg-blue-100 text-blue-800 border-blue-200';
      default:
        return 'bg-slate-100 text-slate-800 border-slate-200';
    }
  };

  if (!isOpen) return null;

  return (
    <>
      <Modal
        isOpen={isOpen}
        onClose={onClose}
        title=""
        maxWidth="2xl"
      >
      {loading ? (
        <div className="py-16 text-center text-slate-500 flex flex-col items-center justify-center">
          <div className="w-8 h-8 border-4 border-indigo-600 border-t-transparent rounded-full animate-spin mb-3"></div>
          <p className="text-sm font-medium">Loading Employee 360 Dossier...</p>
        </div>
      ) : error || !profile ? (
        <div className="p-6 text-center">
          <AlertCircle className="w-10 h-10 text-red-500 mx-auto mb-2" />
          <p className="text-sm font-medium text-slate-800">{error || 'Employee not found'}</p>
          <button
            onClick={onClose}
            className="mt-4 px-4 py-2 text-sm bg-slate-100 hover:bg-slate-200 rounded-lg"
          >
            Close
          </button>
        </div>
      ) : (
        <div className="space-y-4">
          {/* HEADER HERO PROFILE CARD */}
          <div className="bg-gradient-to-r from-slate-900 via-indigo-950 to-slate-900 rounded-xl p-5 text-white shadow-md relative overflow-hidden">
            <div className="relative z-10 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
              <div className="flex items-center gap-4">
                <div className="relative group shrink-0">
                  <input
                    ref={photoInputRef}
                    type="file"
                    accept={ACCEPT_PHOTO_INPUT}
                    onChange={handleProfilePhotoFileSelected}
                    className="hidden"
                  />
                  <EmployeeAvatar
                    src={profile.profilePhotoUrl}
                    firstName={profile.firstName}
                    lastName={profile.lastName}
                    fullName={profile.fullName}
                    className="w-16 h-16 rounded-full bg-indigo-600/30 border-2 border-indigo-400/50 text-2xl font-bold text-white shadow-inner"
                  />
                  {!isEffectivelyReadOnly && (
                    <>
                      <button
                        type="button"
                        disabled={isUpdatingPhoto}
                        onClick={() => photoInputRef.current?.click()}
                        title={profile.profilePhotoUrl ? 'Change employee photo' : 'Upload employee photo'}
                        className="absolute -bottom-1 -right-1 w-7 h-7 rounded-full bg-indigo-600 hover:bg-indigo-500 text-white border-2 border-slate-900 flex items-center justify-center shadow-md transition-colors cursor-pointer disabled:opacity-60"
                      >
                        {isUpdatingPhoto ? (
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        ) : (
                          <Camera className="w-3.5 h-3.5" />
                        )}
                      </button>
                      {profile.profilePhotoUrl && !isUpdatingPhoto && (
                        <button
                          type="button"
                          onClick={() => handleSaveProfilePhoto(null)}
                          title="Remove employee photo"
                          className="absolute -top-1 -right-1 w-5 h-5 rounded-full bg-rose-600 hover:bg-rose-500 text-white border border-slate-900 flex items-center justify-center shadow-xs opacity-0 group-hover:opacity-100 focus:opacity-100 transition-opacity cursor-pointer"
                        >
                          <Trash2 className="w-2.5 h-2.5" />
                        </button>
                      )}
                    </>
                  )}
                </div>
                <div>
                  <div className="flex items-center gap-2 flex-wrap">
                    <h3 className="text-lg font-bold tracking-tight text-white">{profile.fullName}</h3>
                    <span className="font-mono text-xs px-2 py-0.5 rounded bg-white/10 text-indigo-200 font-semibold border border-white/10">
                      {profile.employeeId}
                    </span>
                    <span className={`text-[11px] font-semibold px-2 py-0.5 rounded-full border ${getStatusBadge(profile.employmentStatus)}`}>
                      {formatStatusLabel(profile.employmentStatus)}
                    </span>
                    {profile.status === 'INACTIVE' && profile.employmentStatus !== 'INACTIVE' && (
                      <span className="text-[11px] font-bold px-2 py-0.5 rounded-full border bg-rose-500/20 text-rose-200 border-rose-400/40">
                        Account Inactive
                      </span>
                    )}
                    {isEffectivelyReadOnly && (
                      <span className="text-[11px] font-bold px-2 py-0.5 rounded-full border bg-slate-700/80 text-slate-100 border-slate-500 flex items-center gap-1">
                        <Lock className="w-3 h-3" />
                        Read-Only
                      </span>
                    )}
                    <span
                      className={`text-[11px] font-semibold px-2 py-0.5 rounded-full border flex items-center gap-1 ${
                        profile.isOvertimeEligible
                          ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40'
                          : 'bg-slate-500/20 text-slate-300 border-slate-500/40'
                      }`}
                      title={
                        profile.isOvertimeEligible
                          ? 'Employee is entitled to overtime tracking & compensation'
                          : 'Employee is not entitled to overtime'
                      }
                    >
                      <span className={`w-1.5 h-1.5 rounded-full ${profile.isOvertimeEligible ? 'bg-emerald-400' : 'bg-slate-400'}`}></span>
                      {profile.isOvertimeEligible ? 'OT Entitled' : 'No Overtime'}
                    </span>
                  </div>
                  <p className="text-xs text-indigo-200 mt-0.5">
                    {profile.designationName || 'Designation Unassigned'} • {profile.departmentName || 'Department Unassigned'}
                  </p>
                  <p className="text-[11px] text-slate-400 mt-0.5 flex items-center gap-2">
                    <span>{profile.locationName || 'General Location'}</span>
                    <span>•</span>
                    <span>Joined: {formatDate(profile.joiningDate)}</span>
                    {profile.gradeName && (
                      <>
                        <span>•</span>
                        <span className="text-amber-300 font-medium">Grade {profile.gradeName}</span>
                      </>
                    )}
                  </p>
                </div>
              </div>

              {/* Action Buttons */}
              <div className="flex flex-wrap items-center gap-2">
                {!isEffectivelyReadOnly && (
                  <>
                    <button
                      type="button"
                      onClick={() => onOpenStatusChange(profile)}
                      className="px-3 py-1.5 text-xs font-medium bg-white/10 hover:bg-white/20 text-white rounded-lg border border-white/20 transition-colors flex items-center gap-1.5 shadow-xs"
                    >
                      <Clock className="w-3.5 h-3.5 text-amber-300" />
                      <span>Change Status</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => onOpenAssignment(profile)}
                      className="px-3 py-1.5 text-xs font-medium bg-indigo-600 hover:bg-indigo-500 text-white rounded-lg transition-colors flex items-center gap-1.5 shadow-xs"
                    >
                      <TrendingUp className="w-3.5 h-3.5 text-indigo-200" />
                      <span>Promote / Transfer</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => onOpenEdit(profile)}
                      className="px-3 py-1.5 text-xs font-medium bg-white/10 hover:bg-white/20 text-white rounded-lg border border-white/20 transition-colors"
                    >
                      Edit Master
                    </button>
                  </>
                )}

                <button
                  type="button"
                  onClick={() => setShowCrystalDossier(true)}
                  className="px-3 py-1.5 text-xs font-semibold bg-emerald-600 hover:bg-emerald-500 text-white rounded-lg transition-colors flex items-center gap-1.5 shadow-xs cursor-pointer"
                  title="Open Crystal Reports Printable Dossier Form"
                >
                  <Printer className="w-3.5 h-3.5" />
                  <span>Crystal Dossier</span>
                </button>
              </div>
            </div>
            {photoFeedback && (
              <div
                className={`relative z-10 mt-3 w-full rounded-lg px-3 py-1.5 text-xs font-medium flex items-center justify-between gap-2 ${
                  photoFeedback.type === 'success'
                    ? 'bg-emerald-500/20 text-emerald-200 border border-emerald-400/30'
                    : 'bg-rose-500/20 text-rose-200 border border-rose-400/30'
                }`}
              >
                <span>{photoFeedback.message}</span>
                <button
                  type="button"
                  onClick={() => setPhotoFeedback(null)}
                  className="text-white/80 hover:text-white underline text-[11px] cursor-pointer"
                >
                  Dismiss
                </button>
              </div>
            )}
          </div>

          {/* TAB BAR */}
          <div className="flex border-b border-slate-200 gap-1 overflow-x-auto text-xs font-semibold">
            {[
              { key: 'overview', label: 'Overview', icon: User },
              { key: 'assignments', label: `Career & Assignments (${profile.assignments?.length || 0})`, icon: TrendingUp },
              { key: 'personal', label: `Personal & Identity (${profile.identityDocuments?.length || 0})`, icon: Shield },
              { key: 'contacts', label: `Contacts & Addresses (${(profile.emergencyContacts?.length || 0) + (profile.addresses?.length || 0)})`, icon: MapPin },
              { key: 'family', label: `Family (${profile.family?.length || 0})`, icon: Users2 },
              { key: 'education', label: `Academics & Certs (${(profile.education?.length || 0) + (profile.qualifications?.length || 0)})`, icon: GraduationCap },
              { key: 'skills', label: `Skills & Past Jobs (${(profile.skills?.length || 0) + (profile.previousEmployment?.length || 0)})`, icon: Award },
              { key: 'statutory', label: 'Bank & Statutory Tax', icon: CreditCard },
              { key: 'documents', label: `Documents (${profile.documents?.length || 0})`, icon: FileText },
              { key: 'loans', label: 'Loans & Advances', icon: Banknote },
              { key: 'erHistory', label: 'Employee Relations', icon: HeartHandshake },
              { key: 'discipline', label: 'Disciplinary Record', icon: Scale },
              { key: 'history', label: `Lifecycle History (${profile.statusHistory?.length || 0})`, icon: History },
            ].map((tab) => {
              const Icon = tab.icon;
              const isActive = activeTab === tab.key;
              return (
                <button
                  key={tab.key}
                  onClick={() => setActiveTab(tab.key as any)}
                  className={`flex items-center gap-1.5 py-2.5 px-3 border-b-2 transition-colors whitespace-nowrap ${
                    isActive
                      ? 'border-indigo-600 text-indigo-600'
                      : 'border-transparent text-slate-500 hover:text-slate-700'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5" />
                  <span>{tab.label}</span>
                </button>
              );
            })}
          </div>

          {/* TAB 1: OVERVIEW */}
          {activeTab === 'overview' && (
            <div className="space-y-4 pt-1">
              {rehireSuccess && (
                <div className="p-3 bg-emerald-50 border border-emerald-200 rounded-xl text-xs font-medium text-emerald-800 flex items-center justify-between">
                  <span className="flex items-center gap-2">
                    <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                    {rehireSuccess}
                  </span>
                  <button type="button" onClick={() => setRehireSuccess(null)} className="text-emerald-700 hover:underline cursor-pointer">
                    Dismiss
                  </button>
                </div>
              )}

              {isProfileLocked && (
                <div
                  className={`p-3.5 rounded-xl border flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs ${
                    overrideUnlockReason
                      ? 'bg-amber-50 border-amber-300 text-amber-900'
                      : 'bg-slate-100 border-slate-300 text-slate-800'
                  }`}
                >
                  <div className="flex items-start gap-2.5">
                    {overrideUnlockReason ? (
                      <Unlock className="w-4 h-4 shrink-0 mt-0.5 text-amber-700" />
                    ) : (
                      <Lock className="w-4 h-4 shrink-0 mt-0.5 text-slate-600" />
                    )}
                    <div>
                      <div className="font-bold">
                        {overrideUnlockReason
                          ? 'SUPER_ADMIN Audited Override Active — Corrections Logged'
                          : 'This Profile Is Inactive / Separated (Read-Only)'}
                      </div>
                      <p className="text-[11px] opacity-85 mt-0.5">
                        {overrideUnlockReason
                          ? `Override reason: "${overrideUnlockReason}". Click Re-Lock when finished.`
                          : 'All profile details, attendance, payroll, settlement, and printable reports remain viewable. Editing is locked to protect historical integrity.'}
                      </p>
                    </div>
                  </div>
                  {isSuperAdmin && (
                    <div className="flex items-center gap-2 shrink-0 flex-wrap">
                      {overrideUnlockReason ? (
                        <button
                          type="button"
                          onClick={() => setOverrideUnlockReason(null)}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-[11px] font-semibold cursor-pointer"
                        >
                          <Lock className="w-3.5 h-3.5" />
                          <span>Re-Lock Profile</span>
                        </button>
                      ) : (
                        <>
                          <button
                            type="button"
                            onClick={() => {
                              setUnlockReasonDraft('');
                              setUnlockError(null);
                              setShowUnlockModal(true);
                            }}
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-amber-600 hover:bg-amber-700 text-white text-[11px] font-semibold cursor-pointer"
                          >
                            <Unlock className="w-3.5 h-3.5" />
                            <span>Unlock for Correction</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setRehireError(null);
                              setRehireDate(new Date().toISOString().split('T')[0]);
                              setRehireStatus('PROBATION');
                              setRehireReason('');
                              setRehireRemarks('');
                              setShowRehireModal(true);
                            }}
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-semibold cursor-pointer"
                          >
                            <UserPlus className="w-3.5 h-3.5" />
                            <span>Rehire / Reactivate</span>
                          </button>
                        </>
                      )}
                    </div>
                  )}
                </div>
              )}
              {(profile as any).separationCase && (() => {
                const sep = (profile as any).separationCase;
                const isFinalized =
                  sep.status === 'COMPLETED' ||
                  sep.currentStage === 'CLOSED' ||
                  sep.currentStage === 'SETTLEMENT_PAID' ||
                  sep.settlement?.status === 'PAYMENT_PROCESSED';
                const lwd =
                  sep.actualLastWorkingDate ||
                  sep.approvedLastWorkingDate ||
                  sep.proposedLastWorkingDate ||
                  profile.lastWorkingDate;
                return (
                  <div
                    className={`p-3.5 rounded-xl border flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs ${
                      isFinalized
                        ? 'bg-slate-100 border-slate-300 text-slate-800'
                        : 'bg-purple-50 border-purple-200 text-purple-900'
                    }`}
                  >
                    <div className="flex items-start gap-2.5">
                      <AlertCircle className={`w-4 h-4 shrink-0 mt-0.5 ${isFinalized ? 'text-slate-600' : 'text-purple-600'}`} />
                      <div>
                        <div className="font-bold flex items-center gap-2 flex-wrap">
                          <span>Separation Case: {sep.caseNumber}</span>
                          <span className="px-1.5 py-0.5 rounded text-[10px] font-bold bg-white/80 border border-current/20">
                            Method: {formatStatusLabel(sep.separationType)}
                          </span>
                          <span className="px-1.5 py-0.5 rounded text-[10px] font-bold bg-white/80 border border-current/20">
                            Stage: {formatStatusLabel(sep.currentStage)}
                          </span>
                        </div>
                        <p className="text-[11px] opacity-85 mt-0.5">
                          Last Working Date: <strong>{lwd ? formatDate(lwd) : '—'}</strong>
                          {' • '}
                          Final Settlement:{' '}
                          <strong>
                            {sep.settlement ? formatStatusLabel(sep.settlement.status) : 'Not Calculated'}
                          </strong>
                          {' • '}
                          Profile Status: <strong>{profile.status === 'INACTIVE' ? 'INACTIVE' : 'ACTIVE'}</strong>
                        </p>
                      </div>
                    </div>
                  </div>
                );
              })()}
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              {/* Primary Employment Summary */}
              <div className="bg-slate-50 p-4 rounded-xl border border-slate-200 space-y-3">
                <h4 className="text-xs font-semibold text-slate-800 uppercase tracking-wider flex items-center gap-1.5">
                  <Building2 className="w-4 h-4 text-indigo-600" />
                  <span>Current Assignment</span>
                </h4>
                <div className="text-xs space-y-1.5 text-slate-600">
                  <div className="flex justify-between">
                    <span className="text-slate-500">Company:</span>
                    <span className="font-semibold text-slate-800">{profile.companyName}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-500">Department:</span>
                    <span className="font-semibold text-slate-800">{profile.departmentName || 'Not Assigned'}</span>
                  </div>
                  {profile.sectionName && (
                    <div className="flex justify-between">
                      <span className="text-slate-500">Section:</span>
                      <span className="font-medium text-slate-700">{profile.sectionName}</span>
                    </div>
                  )}
                  <div className="flex justify-between">
                    <span className="text-slate-500">Designation:</span>
                    <span className="font-semibold text-indigo-900">{profile.designationName || 'Not Assigned'}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-500">Position Slot:</span>
                    <span className="font-medium text-slate-700">{profile.positionTitle || 'Unassigned'}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-500">Grade / Level:</span>
                    <span className="font-medium text-slate-700">{profile.gradeName || 'Standard'}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-500">Cost Centre:</span>
                    <span className="font-medium text-slate-700">{profile.costCentreName || 'Corporate'}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-500">Shift:</span>
                    <span className="font-medium text-slate-700">{profile.shiftName || 'Standard Office'}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-500">Employment Type:</span>
                    <span className="font-semibold text-slate-800">{profile.employmentTypeName || 'Permanent'}</span>
                  </div>
                  <div className="flex justify-between items-center pt-1 border-t border-slate-100">
                    <span className="text-slate-500">Job Description:</span>
                    {profile.jobDescription ? (
                      <button
                        type="button"
                        onClick={() => setShowJdModal(true)}
                        className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-indigo-700 bg-indigo-50 hover:bg-indigo-100 px-2 py-0.5 rounded border border-indigo-200 transition-colors shadow-2xs"
                        title="View official Job Description for this role"
                      >
                        <FileCheck className="w-3.5 h-3.5 text-indigo-600" />
                        <span>{profile.jobDescription.jdCode} (v{profile.jobDescription.version})</span>
                      </button>
                    ) : (
                      <span className="text-slate-400 text-[11px] italic">Designation JD Unassigned</span>
                    )}
                  </div>
                  <div className="pt-2 border-t border-slate-200">
                    <div className="flex items-center justify-between">
                      <div>
                        <span className="text-slate-600 font-semibold block">Overtime Entitled:</span>
                        <span className="text-[10px] text-slate-400">Controls OT tracking & pay</span>
                      </div>
                      <button
                        type="button"
                        onClick={handleToggleOvertime}
                        disabled={isTogglingOt || isEffectivelyReadOnly}
                        className={`px-2.5 py-1 text-xs font-semibold rounded-lg border transition-all flex items-center gap-1.5 shadow-xs ${
                          profile.isOvertimeEligible
                            ? 'bg-emerald-50 text-emerald-700 border-emerald-300 hover:bg-emerald-100'
                            : 'bg-slate-100 text-slate-600 border-slate-300 hover:bg-slate-200'
                        } ${isTogglingOt || isEffectivelyReadOnly ? 'opacity-60 cursor-not-allowed' : ''}`}
                        title={isEffectivelyReadOnly ? 'Profile is locked read-only' : 'Click to toggle overtime entitlement for this employee'}
                      >
                        <span className={`w-1.5 h-1.5 rounded-full ${profile.isOvertimeEligible ? 'bg-emerald-500' : 'bg-slate-400'}`}></span>
                        <span>{profile.isOvertimeEligible ? 'Yes (Entitled)' : 'No (Excluded)'}</span>
                      </button>
                    </div>
                  </div>

                  {/* Punch & Web Attendance Permissions */}
                  <div className="pt-3 border-t border-slate-200 space-y-2">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-bold text-slate-800 uppercase tracking-wider flex items-center gap-1.5">
                        <Globe className="w-3.5 h-3.5 text-indigo-600" />
                        <span>Attendance & Web Punch Rules</span>
                      </span>
                      <span className="text-[10px] text-slate-400 font-medium">Click to Toggle</span>
                    </div>

                    {/* Web In Allowed */}
                    <div className="flex items-center justify-between bg-white p-2.5 rounded-lg border border-slate-200">
                      <div>
                        <span className="text-xs font-semibold text-slate-800 block">Web Check-In Allowed:</span>
                      </div>
                      <button
                        type="button"
                        onClick={() => handleToggleAttendancePermission('webInAllowed')}
                        disabled={isUpdatingPerm || isEffectivelyReadOnly}
                        className={`px-2.5 py-1 text-xs font-semibold rounded-lg border transition-all flex items-center gap-1.5 shadow-xs ${
                          (profile.attendanceSettings?.webInAllowed ?? (profile.webInAllowed !== undefined ? profile.webInAllowed : true))
                            ? 'bg-emerald-50 text-emerald-700 border-emerald-300 hover:bg-emerald-100'
                            : 'bg-rose-50 text-rose-700 border-rose-300 hover:bg-rose-100'
                        } ${isUpdatingPerm || isEffectivelyReadOnly ? 'opacity-60 cursor-not-allowed' : 'cursor-pointer'}`}
                        title={isEffectivelyReadOnly ? 'Profile is locked read-only' : 'Click to toggle Web Check-In permission'}
                      >
                        <span className={`w-1.5 h-1.5 rounded-full ${(profile.attendanceSettings?.webInAllowed ?? (profile.webInAllowed !== undefined ? profile.webInAllowed : true)) ? 'bg-emerald-500' : 'bg-rose-500'}`}></span>
                        <span>{(profile.attendanceSettings?.webInAllowed ?? (profile.webInAllowed !== undefined ? profile.webInAllowed : true)) ? 'Allowed' : 'Blocked'}</span>
                      </button>
                    </div>

                    {/* Web Out Allowed */}
                    <div className="flex items-center justify-between bg-white p-2.5 rounded-lg border border-slate-200">
                      <div>
                        <span className="text-xs font-semibold text-slate-800 block">Web Check-Out Allowed:</span>
                      </div>
                      <button
                        type="button"
                        onClick={() => handleToggleAttendancePermission('webOutAllowed')}
                        disabled={isUpdatingPerm || isEffectivelyReadOnly}
                        className={`px-2.5 py-1 text-xs font-semibold rounded-lg border transition-all flex items-center gap-1.5 shadow-xs ${
                          (profile.attendanceSettings?.webOutAllowed ?? (profile.webOutAllowed !== undefined ? profile.webOutAllowed : true))
                            ? 'bg-emerald-50 text-emerald-700 border-emerald-300 hover:bg-emerald-100'
                            : 'bg-rose-50 text-rose-700 border-rose-300 hover:bg-rose-100'
                        } ${isUpdatingPerm || isEffectivelyReadOnly ? 'opacity-60 cursor-not-allowed' : 'cursor-pointer'}`}
                        title={isEffectivelyReadOnly ? 'Profile is locked read-only' : 'Click to toggle Web Check-Out permission'}
                      >
                        <span className={`w-1.5 h-1.5 rounded-full ${(profile.attendanceSettings?.webOutAllowed ?? (profile.webOutAllowed !== undefined ? profile.webOutAllowed : true)) ? 'bg-emerald-500' : 'bg-rose-500'}`}></span>
                        <span>{(profile.attendanceSettings?.webOutAllowed ?? (profile.webOutAllowed !== undefined ? profile.webOutAllowed : true)) ? 'Allowed' : 'Blocked'}</span>
                      </button>
                    </div>

                    {/* Mobile GPS Punch Allowed */}
                    <div className="flex items-center justify-between bg-white p-2.5 rounded-lg border border-slate-200">
                      <div>
                        <span className="text-xs font-semibold text-slate-800 block">Mobile GPS Punch Allowed:</span>
                        <span className="text-[10px] text-slate-400">Allow mobile punch with plant geofencing</span>
                      </div>
                      <button
                        type="button"
                        onClick={() => handleToggleAttendancePermission('mobileInAllowed')}
                        disabled={isUpdatingPerm || isEffectivelyReadOnly}
                        className={`px-2.5 py-1 text-xs font-semibold rounded-lg border transition-all flex items-center gap-1.5 shadow-xs ${
                          (profile.attendanceSettings?.mobileInAllowed ?? (profile.mobileInAllowed !== undefined ? profile.mobileInAllowed : false))
                            ? 'bg-emerald-50 text-emerald-700 border-emerald-300 hover:bg-emerald-100'
                            : 'bg-slate-100 text-slate-600 border-slate-300 hover:bg-slate-200'
                        } ${isUpdatingPerm || isEffectivelyReadOnly ? 'opacity-60 cursor-not-allowed' : 'cursor-pointer'}`}
                        title={isEffectivelyReadOnly ? 'Profile is locked read-only' : 'Click to toggle Mobile GPS Punch permission'}
                      >
                        <span className={`w-1.5 h-1.5 rounded-full ${(profile.attendanceSettings?.mobileInAllowed ?? (profile.mobileInAllowed !== undefined ? profile.mobileInAllowed : false)) ? 'bg-emerald-500' : 'bg-slate-400'}`}></span>
                        <span>{(profile.attendanceSettings?.mobileInAllowed ?? (profile.mobileInAllowed !== undefined ? profile.mobileInAllowed : false)) ? 'Allowed' : 'Restricted'}</span>
                      </button>
                    </div>

                    {/* Biometric Machine ID */}
                    <div className="flex items-center justify-between bg-white p-2.5 rounded-lg border border-slate-200">
                      <div>
                        <span className="text-xs font-semibold text-slate-800 block">Biometric Machine / Device User ID:</span>
                        <span className="text-[10px] text-slate-400">Used to pair hardware punches from ZKTeco/Hikvision</span>
                      </div>
                      <span className="px-2.5 py-1 text-xs font-mono font-bold rounded-lg bg-slate-100 text-slate-800 border border-slate-200">
                        {profile.attendanceSettings?.attendanceMachineId || profile.attendanceMachineId || 'N/A'}
                      </span>
                    </div>
                  </div>
                </div>
              </div>

              {/* Reporting Line, CNIC & Contact Overview */}
              <div className="bg-slate-50 p-4 rounded-xl border border-slate-200 space-y-3">
                <h4 className="text-xs font-semibold text-slate-800 uppercase tracking-wider flex items-center gap-1.5">
                  <Briefcase className="w-4 h-4 text-emerald-600" />
                  <span>Reporting Line & Identity</span>
                </h4>
                <div className="text-xs space-y-2">
                  <div className="p-3 bg-white rounded-lg border border-slate-200">
                    <span className="text-[11px] text-slate-500 block mb-0.5 font-medium">Reporting Line Manager:</span>
                    {profile.reportingManagerName ? (
                      <div>
                        <span className="font-semibold text-slate-900 block">{profile.reportingManagerName}</span>
                        <span className="text-[11px] font-mono text-indigo-600">
                          {profile.reportingManagerEmployeeId}
                        </span>
                      </div>
                    ) : (
                      <span className="text-slate-500 italic">Direct to Executive Board / CEO</span>
                    )}
                  </div>

                  {/* CNIC / Identity Quick View */}
                  {(() => {
                    const cnicDoc =
                      profile.identityDocuments?.find((d) => d.documentType === 'CNIC') ||
                      profile.identityDocuments?.[0];
                    return (
                      <div className="p-3 bg-white rounded-lg border border-slate-200 flex items-center justify-between gap-2">
                        <div>
                          <span className="text-[11px] text-slate-500 block font-medium">
                            {cnicDoc ? `${cnicDoc.documentType} / National ID:` : 'CNIC / National ID:'}
                          </span>
                          {cnicDoc ? (
                            <div>
                              <span className="font-mono font-bold text-slate-900 text-xs">{cnicDoc.documentNumber}</span>
                              {cnicDoc.expiryDate && (
                                <span className="text-[10px] text-slate-500 block">Exp: {formatDate(cnicDoc.expiryDate)}</span>
                              )}
                            </div>
                          ) : (
                            <span className="text-slate-400 italic text-[11px]">No CNIC recorded</span>
                          )}
                        </div>
                        {cnicDoc && (
                          <span className="px-1.5 py-0.5 text-[10px] rounded font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200">
                            {cnicDoc.verificationStatus || 'Verified'}
                          </span>
                        )}
                      </div>
                    );
                  })()}

                  <div className="p-3 bg-white rounded-lg border border-slate-200 space-y-1">
                    <span className="text-[11px] text-slate-500 block font-medium">Contact & Address Overview:</span>
                    <p className="flex items-center gap-1.5 text-slate-700">
                      <Phone className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                      <span>{profile.mobileNumber}</span>
                    </p>
                    {profile.officialEmail && (
                      <p className="flex items-center gap-1.5 text-slate-700 truncate">
                        <Mail className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                        <span className="truncate">{profile.officialEmail}</span>
                      </p>
                    )}
                    {profile.addresses && profile.addresses.length > 0 ? (
                      <div className="space-y-1 pt-1 border-t border-slate-100">
                        {(profile.addresses.filter((a) => a.isCurrent).length > 0
                          ? [
                              profile.addresses.find((a) => a.isCurrent)!,
                              ...profile.addresses.filter((a) => !a.isCurrent).slice(0, 1),
                            ]
                          : profile.addresses.slice(0, 2)
                        ).map((addr) => (
                          <p key={addr.id} className="flex items-start gap-1.5 text-slate-700 text-xs">
                            <MapPin className="w-3.5 h-3.5 text-indigo-500 shrink-0 mt-0.5" />
                            <span>
                              <span className="text-[10px] font-semibold text-slate-500 uppercase mr-1">
                                {addr.addressType}:
                              </span>
                              {addr.addressLine1}
                              {addr.city && addr.city !== 'Not Specified' ? `, ${addr.city}` : ''}
                              {addr.province ? `, ${addr.province}` : ''}
                            </span>
                          </p>
                        ))}
                      </div>
                    ) : (
                      <p className="flex items-center gap-1.5 text-slate-400 text-[11px] italic pt-1 border-t border-slate-100">
                        <MapPin className="w-3.5 h-3.5 text-slate-300 shrink-0" />
                        <span>No residential address recorded</span>
                      </p>
                    )}
                  </div>
                </div>
              </div>

              {/* Emergency Contact & Primary Bank Card */}
              <div className="bg-slate-50 p-4 rounded-xl border border-slate-200 space-y-3">
                <h4 className="text-xs font-semibold text-slate-800 uppercase tracking-wider flex items-center gap-1.5">
                  <Shield className="w-4 h-4 text-amber-600" />
                  <span>Emergency & Payroll Quick View</span>
                </h4>
                
                {/* Emergency contact */}
                {profile.emergencyContacts && profile.emergencyContacts.length > 0 ? (
                  <div className="p-3 bg-white rounded-lg border border-slate-200 text-xs">
                    <span className="text-[10px] uppercase font-bold text-red-600 tracking-wider block mb-1">
                      Emergency Contact (Primary)
                    </span>
                    <p className="font-semibold text-slate-900">{profile.emergencyContacts[0].contactName}</p>
                    <p className="text-slate-500 text-[11px]">{profile.emergencyContacts[0].relationship}</p>
                    <p className="font-mono text-slate-800 mt-1">{profile.emergencyContacts[0].mobile}</p>
                  </div>
                ) : (
                  <p className="text-xs text-slate-400 italic">No emergency contact registered</p>
                )}

                {/* Salary Bank Account */}
                <div className="p-3 bg-white rounded-lg border border-slate-200 text-xs space-y-1.5">
                  <span className="text-[10px] uppercase font-bold text-emerald-600 tracking-wider block">
                    Salary Bank Account
                  </span>

                  {profile.bankAccounts && profile.bankAccounts.length > 0 ? (
                    <div className="space-y-0.5">
                      <div className="flex items-center justify-between">
                        <p className="font-semibold text-slate-900">{profile.bankAccounts[0].bankName}</p>
                        {profile.bankAccounts[0].branchName && (
                          <span className="text-[10px] text-slate-500">
                            {profile.bankAccounts[0].branchName}
                          </span>
                        )}
                      </div>
                      {profile.bankAccounts[0].accountTitle && (
                        <p className="text-slate-600 text-[11px]">
                          Title: <span className="font-medium text-slate-800">{profile.bankAccounts[0].accountTitle}</span>
                        </p>
                      )}
                      <p className="font-mono text-slate-800 text-[11px] font-semibold">
                        Acc: {profile.bankAccounts[0].accountNumber}
                      </p>
                      {profile.bankAccounts[0].iban && (
                        <p className="font-mono text-[10px] text-slate-500 truncate">
                          IBAN: {profile.bankAccounts[0].iban}
                        </p>
                      )}
                    </div>
                  ) : (
                    <p className="text-[11px] text-slate-400 italic">
                      No bank account registered
                    </p>
                  )}
                </div>
              </div>
              </div>
            </div>
          )}

          {/* TAB 2: ASSIGNMENT HISTORY & TIMELINE */}
          {activeTab === 'assignments' && (
            <div className="space-y-4 pt-1">
              <div className="flex items-center justify-between">
                <div>
                  <h4 className="text-sm font-bold text-slate-800">Organizational Assignment & Career Progression</h4>
                  <p className="text-xs text-slate-500">
                    Complete chronological history of employee transfers, promotions, and organizational movements.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => onOpenAssignment(profile)}
                  className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-white bg-indigo-600 hover:bg-indigo-700 rounded-lg shadow-xs"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Record Promotion / Transfer</span>
                </button>
              </div>

              <div className="relative border-l-2 border-indigo-200 ml-4 pl-6 space-y-6">
                {profile.assignments && profile.assignments.length > 0 ? (
                  profile.assignments.map((asgn, idx) => (
                    <div key={asgn.id} className="relative">
                      {/* Timeline dot */}
                      <div
                        className={`absolute -left-[31px] top-1 w-4 h-4 rounded-full border-2 bg-white ${
                          asgn.isCurrent
                            ? 'border-emerald-600 bg-emerald-500 ring-4 ring-emerald-100'
                            : 'border-slate-400'
                        }`}
                      />

                      <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-xs space-y-2">
                        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-2">
                          <div className="flex items-center gap-2">
                            <span className="font-bold text-sm text-slate-900">{asgn.designationName}</span>
                            {asgn.isCurrent && (
                              <span className="px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider bg-emerald-100 text-emerald-800 rounded-full">
                                Current Role
                              </span>
                            )}
                            <span className="px-2 py-0.5 text-[10px] font-semibold bg-indigo-50 text-indigo-700 rounded">
                              {asgn.reason}
                            </span>
                          </div>
                          <span className="text-xs text-slate-500 font-mono">
                            Effective: {asgn.effectiveFrom} {asgn.effectiveTo ? `to ${asgn.effectiveTo}` : '(Present)'}
                          </span>
                        </div>

                        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs text-slate-600">
                          <div>
                            <span className="text-slate-400 block text-[10px] uppercase font-semibold">Department</span>
                            <span className="font-medium text-slate-800">{asgn.departmentName}</span>
                          </div>
                          <div>
                            <span className="text-slate-400 block text-[10px] uppercase font-semibold">Location / Plant</span>
                            <span className="font-medium text-slate-800">{asgn.locationName}</span>
                          </div>
                          <div>
                            <span className="text-slate-400 block text-[10px] uppercase font-semibold">Grade</span>
                            <span className="font-medium text-slate-800">{asgn.gradeName || '—'}</span>
                          </div>
                          <div>
                            <span className="text-slate-400 block text-[10px] uppercase font-semibold">Employment Type</span>
                            <span className="font-medium text-slate-800">{asgn.employmentTypeName || 'Permanent'}</span>
                          </div>
                        </div>

                        {asgn.notes && (
                          <p className="text-xs text-slate-500 bg-slate-50 p-2 rounded border border-slate-100 italic">
                            "{asgn.notes}"
                          </p>
                        )}
                      </div>
                    </div>
                  ))
                ) : (
                  <p className="text-xs text-slate-400 italic">No assignment history found</p>
                )}
              </div>
            </div>
          )}

          {/* TAB 3: PERSONAL & IDENTITY */}
          {activeTab === 'personal' && (
            <div className="space-y-4 pt-1">
              <div className="bg-slate-50 p-4 rounded-xl border border-slate-200">
                <h4 className="text-xs font-semibold text-slate-700 uppercase tracking-wider mb-3">
                  Personal Background
                </h4>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
                  <div>
                    <span className="text-slate-500 block">Father's Name</span>
                    <span className="font-semibold text-slate-800">{profile.fatherName}</span>
                  </div>
                  <div>
                    <span className="text-slate-500 block">Date of Birth</span>
                    <span className="font-semibold text-slate-800">{formatDate(profile.dateOfBirth)}</span>
                  </div>
                  <div>
                    <span className="text-slate-500 block">Gender</span>
                    <span className="font-semibold text-slate-800">{profile.gender}</span>
                  </div>
                  <div>
                    <span className="text-slate-500 block">Marital Status</span>
                    <span className="font-semibold text-slate-800">{profile.maritalStatus}</span>
                  </div>
                  <div>
                    <span className="text-slate-500 block">Nationality</span>
                    <span className="font-semibold text-slate-800">{profile.nationality}</span>
                  </div>
                  <div>
                    <span className="text-slate-500 block">Blood Group</span>
                    <span className="font-semibold text-slate-800">{profile.bloodGroup || 'Not Recorded'}</span>
                  </div>
                  <div>
                    <span className="text-slate-500 block">Religion</span>
                    <span className="font-semibold text-slate-800">{profile.religion || 'Not Recorded'}</span>
                  </div>
                  <div>
                    <span className="text-slate-500 block">Confirmation Date</span>
                    <span className="font-semibold text-slate-800">{profile.confirmationDate ? formatDate(profile.confirmationDate) : 'Pending'}</span>
                  </div>
                </div>
              </div>

              {/* National Identity Documents */}
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <h4 className="text-xs font-semibold text-slate-700 uppercase tracking-wider">
                    Government Identification Documents (CNIC / Passport / Smart Card)
                  </h4>
                  <button
                    type="button"
                    onClick={() => setShowAddSubModal('identity')}
                    className="flex items-center gap-1 text-xs text-indigo-600 hover:text-indigo-800 font-medium"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Add Identity Document</span>
                  </button>
                </div>

                {profile.identityDocuments && profile.identityDocuments.length > 0 ? (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    {profile.identityDocuments.map((doc) => (
                      <div key={doc.id} className="p-3 bg-white rounded-lg border border-slate-200 text-xs flex justify-between items-start">
                        <div>
                          <div className="flex items-center gap-2">
                            <span className="font-bold text-slate-800">{doc.documentType}</span>
                            <span className={`px-1.5 py-0.5 text-[10px] rounded font-semibold ${
                              doc.verificationStatus === 'Verified' ? 'bg-emerald-100 text-emerald-800' : 'bg-amber-100 text-amber-800'
                            }`}>
                              {doc.verificationStatus}
                            </span>
                          </div>
                          <p className="font-mono text-sm font-semibold text-indigo-950 mt-1">{doc.documentNumber}</p>
                          <p className="text-slate-500 text-[11px] mt-0.5">
                            Authority: {doc.issuingAuthority || 'NADRA'} • Expiry: {doc.expiryDate ? formatDate(doc.expiryDate) : 'Lifetime'}
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() => handleDeleteSubRecord('identity-documents', doc.id)}
                          className="text-slate-400 hover:text-red-600 p-1"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    ))}
                  </div>
                ) : (
                  <p className="text-xs text-slate-400 italic">No identity documents registered</p>
                )}
              </div>
            </div>
          )}

          {/* TAB 4: CONTACTS & ADDRESSES */}
          {activeTab === 'contacts' && (
            <div className="space-y-4 pt-1">
              {/* Emergency Contacts */}
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <h4 className="text-xs font-semibold text-slate-700 uppercase tracking-wider">
                    Emergency Contacts
                  </h4>
                  <button
                    type="button"
                    onClick={() => setShowAddSubModal('emergency')}
                    className="flex items-center gap-1 text-xs text-indigo-600 hover:text-indigo-800 font-medium"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Add Emergency Contact</span>
                  </button>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {profile.emergencyContacts && profile.emergencyContacts.length > 0 ? (
                    profile.emergencyContacts.map((c) => (
                      <div key={c.id} className="p-3 bg-white rounded-lg border border-slate-200 text-xs flex justify-between items-start">
                        <div>
                          <div className="flex items-center gap-2">
                            <span className="font-bold text-slate-800">{c.contactName}</span>
                            <span className="px-1.5 py-0.5 bg-slate-100 text-slate-600 rounded text-[10px]">
                              {c.relationship}
                            </span>
                            {c.isPrimary && (
                              <span className="px-1.5 py-0.5 bg-red-100 text-red-700 rounded text-[10px] font-bold">
                                Primary
                              </span>
                            )}
                          </div>
                          <p className="font-mono text-slate-800 mt-1">{c.mobile}</p>
                          {c.address && <p className="text-slate-500 text-[11px] mt-0.5">{c.address}</p>}
                        </div>
                        <button
                          type="button"
                          onClick={() => handleDeleteSubRecord('emergency-contacts', c.id)}
                          className="text-slate-400 hover:text-red-600 p-1"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    ))
                  ) : (
                    <p className="text-xs text-slate-400 italic">No emergency contacts registered</p>
                  )}
                </div>
              </div>

              {/* Addresses */}
              <div className="space-y-2 pt-2 border-t border-slate-200">
                <div className="flex items-center justify-between">
                  <h4 className="text-xs font-semibold text-slate-700 uppercase tracking-wider">
                    Physical Addresses (Current & Permanent)
                  </h4>
                  <button
                    type="button"
                    onClick={() => setShowAddSubModal('address')}
                    className="flex items-center gap-1 text-xs text-indigo-600 hover:text-indigo-800 font-medium"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Add Address</span>
                  </button>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {profile.addresses && profile.addresses.length > 0 ? (
                    profile.addresses.map((a) => (
                      <div key={a.id} className="p-3 bg-white rounded-lg border border-slate-200 text-xs flex justify-between items-start">
                        <div>
                          <div className="flex items-center gap-2">
                            <span className="font-bold text-slate-800">{a.addressType} Address</span>
                            {a.isCurrent && (
                              <span className="px-1.5 py-0.5 bg-emerald-100 text-emerald-700 rounded text-[10px]">
                                Current
                              </span>
                            )}
                          </div>
                          <p className="text-slate-700 mt-1">{a.addressLine1}</p>
                          {a.addressLine2 && <p className="text-slate-600">{a.addressLine2}</p>}
                          <p className="text-slate-500 text-[11px]">
                            {a.city}, {a.province}, {a.country} {a.postalCode ? `(${a.postalCode})` : ''}
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() => handleDeleteSubRecord('addresses', a.id)}
                          className="text-slate-400 hover:text-red-600 p-1"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    ))
                  ) : (
                    <p className="text-xs text-slate-400 italic">No addresses registered</p>
                  )}
                </div>
              </div>
            </div>
          )}

          {/* TAB 5: FAMILY & DEPENDENTS */}
          {activeTab === 'family' && (
            <div className="space-y-3 pt-1">
              <div className="flex items-center justify-between">
                <div>
                  <h4 className="text-sm font-bold text-slate-800">Family Members & Medical/Insurance Dependents</h4>
                  <p className="text-xs text-slate-500">
                    Registered dependents for healthcare, group life insurance, and statutory benefits.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setShowAddSubModal('family')}
                  className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-white bg-indigo-600 hover:bg-indigo-700 rounded-lg shadow-xs"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Add Family Member</span>
                </button>
              </div>

              <div className="overflow-x-auto border border-slate-200 rounded-xl">
                <table className="w-full text-xs text-left">
                  <thead className="bg-slate-50 text-slate-500 uppercase tracking-wider font-semibold border-b border-slate-200">
                    <tr>
                      <th className="px-3.5 py-2.5">Name</th>
                      <th className="px-3.5 py-2.5">Relationship</th>
                      <th className="px-3.5 py-2.5">Gender / DOB</th>
                      <th className="px-3.5 py-2.5">CNIC / B-Form</th>
                      <th className="px-3.5 py-2.5">Beneficiary</th>
                      <th className="px-3.5 py-2.5 text-right">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 bg-white">
                    {profile.family && profile.family.length > 0 ? (
                      profile.family.map((f) => (
                        <tr key={f.id} className="hover:bg-slate-50">
                          <td className="px-3.5 py-2.5 font-semibold text-slate-900">{f.name}</td>
                          <td className="px-3.5 py-2.5 text-slate-700">{f.relationship}</td>
                          <td className="px-3.5 py-2.5 text-slate-600">
                            {f.gender} {f.dateOfBirth ? `(${formatDate(f.dateOfBirth)})` : ''}
                          </td>
                          <td className="px-3.5 py-2.5 font-mono text-slate-700">{f.identityNumber || '—'}</td>
                          <td className="px-3.5 py-2.5">
                            {f.isBeneficiary ? (
                              <span className="px-2 py-0.5 bg-emerald-100 text-emerald-800 rounded font-semibold text-[10px]">
                                Yes (Insurance)
                              </span>
                            ) : (
                              <span className="text-slate-400 text-[10px]">No</span>
                            )}
                          </td>
                          <td className="px-3.5 py-2.5 text-right">
                            <button
                              type="button"
                              onClick={() => handleDeleteSubRecord('family', f.id)}
                              className="text-slate-400 hover:text-red-600 p-1"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </td>
                        </tr>
                      ))
                    ) : (
                      <tr>
                        <td colSpan={6} className="px-3.5 py-6 text-center text-slate-400 italic">
                          No family dependents registered
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* TAB 6: EDUCATION & QUALIFICATIONS */}
          {activeTab === 'education' && (
            <div className="space-y-4 pt-1">
              {/* Academics */}
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <h4 className="text-xs font-semibold text-slate-700 uppercase tracking-wider">
                    Academic Degrees & Educational Records
                  </h4>
                  <button
                    type="button"
                    onClick={() => setShowAddSubModal('education')}
                    className="flex items-center gap-1 text-xs text-indigo-600 hover:text-indigo-800 font-medium"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Add Education</span>
                  </button>
                </div>

                <div className="space-y-2">
                  {profile.education && profile.education.length > 0 ? (
                    profile.education.map((edu) => (
                      <div key={edu.id} className="p-3 bg-white rounded-lg border border-slate-200 text-xs flex justify-between items-start">
                        <div>
                          <div className="flex items-center gap-2">
                            <span className="font-bold text-slate-900">{edu.qualificationName}</span>
                            <span className="px-2 py-0.5 bg-indigo-50 text-indigo-700 rounded text-[10px] font-semibold">
                              {edu.degreeLevel}
                            </span>
                            <span className="text-slate-500 font-mono text-[11px]">Year {edu.completionYear}</span>
                          </div>
                          <p className="text-slate-700 mt-1">
                            {edu.institution} {edu.boardUniversity ? `• ${edu.boardUniversity}` : ''}
                          </p>
                          <p className="text-slate-500 text-[11px]">
                            Grade/Division: {edu.gradeDivision || edu.percentageCgpa || 'N/A'}
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() => handleDeleteSubRecord('education', edu.id)}
                          className="text-slate-400 hover:text-red-600 p-1"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    ))
                  ) : (
                    <p className="text-xs text-slate-400 italic">No academic degrees registered</p>
                  )}
                </div>
              </div>

              {/* Professional Certifications */}
              <div className="space-y-2 pt-2 border-t border-slate-200">
                <div className="flex items-center justify-between">
                  <h4 className="text-xs font-semibold text-slate-700 uppercase tracking-wider">
                    Professional Certifications & Licenses (SHRM, PMP, ACCA, etc.)
                  </h4>
                  <button
                    type="button"
                    onClick={() => setShowAddSubModal('qualification')}
                    className="flex items-center gap-1 text-xs text-indigo-600 hover:text-indigo-800 font-medium"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Add Certification</span>
                  </button>
                </div>

                <div className="space-y-2">
                  {profile.qualifications && profile.qualifications.length > 0 ? (
                    profile.qualifications.map((q) => (
                      <div key={q.id} className="p-3 bg-white rounded-lg border border-slate-200 text-xs flex justify-between items-start">
                        <div>
                          <div className="flex items-center gap-2">
                            <span className="font-bold text-slate-900">{q.qualificationTitle}</span>
                            <span className="px-2 py-0.5 bg-emerald-50 text-emerald-700 rounded text-[10px] font-semibold">
                              {q.issuingOrganization}
                            </span>
                          </div>
                          <p className="font-mono text-slate-600 mt-0.5 text-[11px]">
                            Lic/Cert #: {q.certificateNumber || 'Verified'} • Valid till: {q.expiryDate ? formatDate(q.expiryDate) : 'Lifetime'}
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() => handleDeleteSubRecord('qualifications', q.id)}
                          className="text-slate-400 hover:text-red-600 p-1"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    ))
                  ) : (
                    <p className="text-xs text-slate-400 italic">No professional certifications registered</p>
                  )}
                </div>
              </div>
            </div>
          )}

          {/* TAB 7: SKILLS & PAST JOBS */}
          {activeTab === 'skills' && (
            <div className="space-y-4 pt-1">
              {/* Skills */}
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <h4 className="text-xs font-semibold text-slate-700 uppercase tracking-wider">
                    Competencies & Skills
                  </h4>
                  <button
                    type="button"
                    onClick={() => setShowAddSubModal('skill')}
                    className="flex items-center gap-1 text-xs text-indigo-600 hover:text-indigo-800 font-medium"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Add Skill</span>
                  </button>
                </div>

                <div className="flex flex-wrap gap-2">
                  {profile.skills && profile.skills.length > 0 ? (
                    profile.skills.map((s) => (
                      <div
                        key={s.id}
                        className="px-3 py-1.5 bg-white border border-slate-200 rounded-lg text-xs flex items-center gap-2 shadow-2xs"
                      >
                        <div>
                          <span className="font-bold text-slate-800">{s.skillName}</span>
                          <span className="text-[10px] text-indigo-600 ml-1.5 font-medium">({s.skillLevel})</span>
                        </div>
                        <button
                          type="button"
                          onClick={() => handleDeleteSubRecord('skills', s.id)}
                          className="text-slate-300 hover:text-red-600"
                        >
                          <Trash2 className="w-3 h-3" />
                        </button>
                      </div>
                    ))
                  ) : (
                    <p className="text-xs text-slate-400 italic">No skills cataloged</p>
                  )}
                </div>
              </div>

              {/* Past Employment */}
              <div className="space-y-2 pt-2 border-t border-slate-200">
                <div className="flex items-center justify-between">
                  <h4 className="text-xs font-semibold text-slate-700 uppercase tracking-wider">
                    Previous Employment History
                  </h4>
                  <button
                    type="button"
                    onClick={() => setShowAddSubModal('prevEmployment')}
                    className="flex items-center gap-1 text-xs text-indigo-600 hover:text-indigo-800 font-medium"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Add Previous Employer</span>
                  </button>
                </div>

                <div className="space-y-2">
                  {profile.previousEmployment && profile.previousEmployment.length > 0 ? (
                    profile.previousEmployment.map((p) => (
                      <div key={p.id} className="p-3 bg-white rounded-lg border border-slate-200 text-xs flex justify-between items-start">
                        <div>
                          <div className="flex items-center gap-2">
                            <span className="font-bold text-slate-900">{p.employerName}</span>
                            <span className="text-slate-500">•</span>
                            <span className="font-semibold text-indigo-900">{p.designation}</span>
                          </div>
                          <p className="text-slate-500 font-mono text-[11px] mt-0.5">
                            {formatDate(p.joiningDate)} to {formatDate(p.leavingDate)}
                          </p>
                          {p.reasonForLeaving && (
                            <p className="text-slate-600 text-[11px] mt-0.5 italic">
                              Reason: {p.reasonForLeaving}
                            </p>
                          )}
                          {p.referenceContactName && (
                            <p className="text-slate-500 text-[10px]">
                              Ref: {p.referenceContactName} ({p.referenceContactPhone || '—'})
                            </p>
                          )}
                        </div>
                        <button
                          type="button"
                          onClick={() => handleDeleteSubRecord('previous-employment', p.id)}
                          className="text-slate-400 hover:text-red-600 p-1"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    ))
                  ) : (
                    <p className="text-xs text-slate-400 italic">No previous employment recorded</p>
                  )}
                </div>
              </div>
            </div>
          )}

          {/* TAB 8: BANK & STATUTORY */}
          {activeTab === 'statutory' && (
            <div className="space-y-4 pt-1">
              {/* Bank Accounts */}
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <h4 className="text-xs font-semibold text-slate-700 uppercase tracking-wider">
                    Bank Accounts for Salary Disbursal
                  </h4>
                  <button
                    type="button"
                    onClick={() => setShowAddSubModal('bank')}
                    className="flex items-center gap-1 text-xs text-indigo-600 hover:text-indigo-800 font-medium"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Add Bank Account</span>
                  </button>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {profile.bankAccounts && profile.bankAccounts.length > 0 ? (
                    profile.bankAccounts.map((b) => (
                      <div key={b.id} className="p-3 bg-white rounded-lg border border-slate-200 text-xs flex justify-between items-start">
                        <div>
                          <div className="flex items-center gap-2">
                            <span className="font-bold text-slate-900">{b.bankName}</span>
                            {b.isPrimary && (
                              <span className="px-1.5 py-0.5 bg-emerald-100 text-emerald-800 rounded text-[10px] font-bold">
                                Primary Salary
                              </span>
                            )}
                          </div>
                          <p className="text-slate-600 mt-1">Title: {b.accountTitle}</p>
                          <p className="font-mono text-slate-800 font-semibold text-sm">{b.accountNumber}</p>
                          {b.iban && <p className="font-mono text-slate-500 text-[10px]">{b.iban}</p>}
                        </div>
                        <button
                          type="button"
                          onClick={() => handleDeleteSubRecord('bank-accounts', b.id)}
                          className="text-slate-400 hover:text-red-600 p-1"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    ))
                  ) : (
                    <p className="text-xs text-slate-400 italic">No bank accounts registered</p>
                  )}
                </div>
              </div>

              {/* Statutory Tax, EOBI, PESSI */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-3 border-t border-slate-200">
                {/* Tax */}
                <div className="p-3 bg-slate-50 rounded-xl border border-slate-200 text-xs space-y-1.5">
                  <span className="text-[10px] uppercase font-bold text-slate-500 tracking-wider block">
                    Federal Board of Revenue (Tax)
                  </span>
                  <div className="flex justify-between">
                    <span className="text-slate-500">NTN:</span>
                    <span className="font-mono font-bold text-slate-800">{profile.taxInformation?.ntn || 'Not Registered'}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-500">Status:</span>
                    <span className="font-semibold text-emerald-700">{profile.taxInformation?.taxStatus || 'Filer'}</span>
                  </div>
                </div>

                {/* EOBI */}
                <div className="p-3 bg-slate-50 rounded-xl border border-slate-200 text-xs space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[10px] uppercase font-bold text-slate-500 tracking-wider block">
                      EOBI Pension Registration
                    </span>
                    {!isEditingEobi && !isEffectivelyReadOnly && (
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => {
                            setEobiDraftNumber(profile.eobi?.eobiRegistrationNumber || '');
                            setEobiDraftStatus(profile.eobi?.eobiStatus || 'Registered');
                            setEobiDraftRegDate(
                              profile.eobi?.registrationDate ? String(profile.eobi.registrationDate).slice(0, 10) : ''
                            );
                            setEobiFeedback(null);
                            setIsEditingEobi(true);
                          }}
                          className="inline-flex items-center gap-1 px-2 py-0.5 text-[10px] font-semibold bg-white border border-slate-300 hover:bg-indigo-50 hover:text-indigo-700 hover:border-indigo-300 text-slate-700 rounded transition-colors"
                        >
                          <Pencil className="w-2.5 h-2.5" />
                          {profile.eobi?.eobiRegistrationNumber ? 'Edit' : 'Add'}
                        </button>
                        {profile.eobi?.eobiRegistrationNumber && (
                          <button
                            type="button"
                            disabled={isSavingEobi}
                            title="Clear EOBI number"
                            onClick={async () => {
                              try {
                                setIsSavingEobi(true);
                                setEobiFeedback(null);
                                const res = await authFetch(`/api/employees/${profile.id}/eobi`, { method: 'DELETE', headers: getOverrideHeaders() });
                                if (!res.ok) {
                                  const err = await res.json().catch(() => ({}));
                                  setEobiFeedback({ type: 'error', message: err?.error || 'Failed to clear EOBI number.' });
                                  return;
                                }
                                setProfile((prev) => (prev ? { ...prev, eobi: undefined } : prev));
                                setEobiFeedback({ type: 'success', message: 'EOBI number cleared.' });
                                if (onRefreshList) onRefreshList();
                              } catch (e: any) {
                                setEobiFeedback({ type: 'error', message: e?.message || 'Error clearing EOBI number.' });
                              } finally {
                                setIsSavingEobi(false);
                              }
                            }}
                            className="p-1 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded transition-colors"
                          >
                            <Trash2 className="w-3 h-3" />
                          </button>
                        )}
                      </div>
                    )}
                  </div>

                  {eobiFeedback && (
                    <div
                      className={`text-[11px] px-2 py-1 rounded border ${
                        eobiFeedback.type === 'success'
                          ? 'bg-emerald-50 border-emerald-200 text-emerald-700'
                          : 'bg-rose-50 border-rose-200 text-rose-700'
                      }`}
                    >
                      {eobiFeedback.message}
                    </div>
                  )}

                  {isEditingEobi ? (
                    <div className="space-y-2 pt-1">
                      <div>
                        <label className="text-[10px] font-semibold text-slate-600 block mb-0.5">
                          EOBI Registration #
                        </label>
                        <input
                          type="text"
                          autoFocus
                          maxLength={60}
                          value={eobiDraftNumber}
                          onChange={(e) => setEobiDraftNumber(e.target.value)}
                          placeholder="e.g. 3500I516341"
                          className="w-full px-2 py-1 text-xs font-mono bg-white text-slate-900 border border-indigo-400 rounded focus:outline-none focus:ring-1 focus:ring-indigo-500"
                        />
                      </div>
                      <div className="grid grid-cols-2 gap-2">
                        <div>
                          <label className="text-[10px] font-semibold text-slate-600 block mb-0.5">Status</label>
                          <select
                            value={eobiDraftStatus}
                            onChange={(e) => setEobiDraftStatus(e.target.value)}
                            className="w-full px-2 py-1 text-xs bg-white text-slate-900 border border-slate-300 rounded"
                          >
                            <option value="Registered">Registered</option>
                            <option value="Exempt">Exempt</option>
                            <option value="Inactive">Inactive</option>
                            <option value="Pending">Pending</option>
                          </select>
                        </div>
                        <div>
                          <label className="text-[10px] font-semibold text-slate-600 block mb-0.5">Reg. Date</label>
                          <input
                            type="date"
                            value={eobiDraftRegDate}
                            onChange={(e) => setEobiDraftRegDate(e.target.value)}
                            className="w-full px-2 py-1 text-xs bg-white text-slate-900 border border-slate-300 rounded"
                          />
                        </div>
                      </div>
                      <div className="flex items-center justify-end gap-1.5 pt-1">
                        <button
                          type="button"
                          disabled={isSavingEobi}
                          onClick={() => {
                            setIsEditingEobi(false);
                            setEobiFeedback(null);
                          }}
                          className="inline-flex items-center gap-1 px-2 py-1 text-[11px] border border-slate-300 bg-white hover:bg-slate-100 text-slate-700 rounded"
                        >
                          <X className="w-3 h-3" /> Cancel
                        </button>
                        <button
                          type="button"
                          disabled={isSavingEobi}
                          onClick={async () => {
                            const cleaned = eobiDraftNumber.trim();
                            if (!cleaned) {
                              setEobiFeedback({ type: 'error', message: 'Please enter an EOBI registration number.' });
                              return;
                            }
                            try {
                              setIsSavingEobi(true);
                              setEobiFeedback(null);
                              const res = await authFetch(`/api/employees/${profile.id}/eobi`, {
                                method: 'POST',
                                headers: { 'Content-Type': 'application/json', ...getOverrideHeaders() },
                                body: JSON.stringify({
                                  eobiRegistrationNumber: cleaned,
                                  eobiStatus: eobiDraftStatus,
                                  registrationDate: eobiDraftRegDate || null,
                                }),
                              });
                              const data = await res.json().catch(() => ({}));
                              if (!res.ok) {
                                setEobiFeedback({ type: 'error', message: data?.error || 'Failed to save EOBI number.' });
                                return;
                              }
                              setProfile((prev) =>
                                prev
                                  ? {
                                      ...prev,
                                      eobi: data,
                                      eobiNumber: data.eobiRegistrationNumber || cleaned,
                                    }
                                  : prev
                              );
                              setIsEditingEobi(false);
                              setEobiFeedback({ type: 'success', message: 'EOBI registration saved.' });
                              if (onRefreshList) onRefreshList();
                              setTimeout(() => setEobiFeedback((curr) => (curr?.type === 'success' ? null : curr)), 3000);
                            } catch (e: any) {
                              setEobiFeedback({ type: 'error', message: e?.message || 'Error saving EOBI number.' });
                            } finally {
                              setIsSavingEobi(false);
                            }
                          }}
                          className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-semibold bg-indigo-600 hover:bg-indigo-700 disabled:bg-indigo-400 text-white rounded"
                        >
                          {isSavingEobi ? <Loader2 className="w-3 h-3 animate-spin" /> : <Check className="w-3 h-3" />}
                          Save
                        </button>
                      </div>
                    </div>
                  ) : (
                    <>
                      <div className="flex justify-between">
                        <span className="text-slate-500">EOBI No:</span>
                        <span className="font-mono font-bold text-slate-800">{profile.eobi?.eobiRegistrationNumber || 'Pending'}</span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-slate-500">Status:</span>
                        <span className="font-semibold text-slate-800">{profile.eobi?.eobiStatus || (profile.eobi?.eobiRegistrationNumber ? 'Registered' : 'Pending')}</span>
                      </div>
                      {profile.eobi?.registrationDate && (
                        <div className="flex justify-between">
                          <span className="text-slate-500">Reg. Date:</span>
                          <span className="font-mono text-slate-700">{String(profile.eobi.registrationDate).slice(0, 10)}</span>
                        </div>
                      )}
                    </>
                  )}
                </div>

                {/* PESSI */}
                <div className="p-3 bg-slate-50 rounded-xl border border-slate-200 text-xs space-y-1.5">
                  <span className="text-[10px] uppercase font-bold text-slate-500 tracking-wider block">
                    PESSI Social Security
                  </span>
                  <div className="flex justify-between">
                    <span className="text-slate-500">PESSI No:</span>
                    <span className="font-mono font-bold text-slate-800">{profile.pessi?.pessiRegistrationNumber || 'Exempt / NA'}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-500">Card Issued:</span>
                    <span className="font-semibold text-slate-800">{profile.pessi ? 'Issued' : 'N/A'}</span>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* TAB 9: DOCUMENTS */}
          {activeTab === 'documents' && (
            <div className="space-y-3 pt-1">
              <div className="flex items-center justify-between">
                <div>
                  <h4 className="text-sm font-bold text-slate-800">Employee Documents Repository</h4>
                  <p className="text-xs text-slate-500">
                    Archived appointment letters, contracts, CV, degrees, and legal compliance clearances.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setShowAddSubModal('document')}
                  className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-white bg-indigo-600 hover:bg-indigo-700 rounded-lg shadow-xs"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Upload / Archive Document</span>
                </button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {profile.documents && profile.documents.length > 0 ? (
                  profile.documents.map((d) => (
                    <div key={d.id} className="p-3 bg-white rounded-lg border border-slate-200 text-xs flex justify-between items-start">
                      <div>
                        <div className="flex items-center gap-2">
                          <span className="font-bold text-slate-900">{d.documentTitle}</span>
                          <span className="px-1.5 py-0.5 bg-slate-100 text-slate-700 rounded text-[10px]">
                            {d.documentType}
                          </span>
                        </div>
                        {d.documentNumber && (
                          <p className="font-mono text-slate-600 text-[11px] mt-0.5">Ref #: {d.documentNumber}</p>
                        )}
                        <p className="text-slate-400 text-[10px] mt-1">
                          Verified: {d.verificationStatus}
                        </p>
                      </div>
                      <div className="flex items-center gap-1 shrink-0">
                        {d.fileUrl && (
                          <a
                            href={d.fileUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="text-sky-600 hover:text-sky-800 p-1 rounded hover:bg-sky-50"
                            title="Open / Print Document"
                          >
                            <ExternalLink className="w-3.5 h-3.5" />
                          </a>
                        )}
                        <button
                          type="button"
                          onClick={() => handleDeleteSubRecord('documents', d.id)}
                          className="text-slate-400 hover:text-red-600 p-1"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  ))
                ) : (
                  <p className="text-xs text-slate-400 italic">No documents currently uploaded</p>
                )}
              </div>
            </div>
          )}

          {/* TAB 10: LOANS & ADVANCES LIFETIME HISTORY */}
          {activeTab === 'loans' && (
            <div className="space-y-4 pt-1">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <div>
                  <h4 className="text-sm font-bold text-slate-800 flex items-center gap-2">
                    <span>Employee Loans, Opening Balances & Lifetime Recoveries</span>
                    <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-emerald-100 text-emerald-800 border border-emerald-200">
                      Accounting Safeguard Active
                    </span>
                  </h4>
                  <p className="text-xs text-slate-500">
                    Comprehensive cross-fiscal-year record maintaining permanent distinction between original loan amount, historical recoveries, and opening positions.
                  </p>
                </div>
              </div>

              {loadingLoans ? (
                <div className="py-12 text-center text-slate-400">
                  <div className="inline-flex items-center gap-2 text-xs">
                    <div className="w-4 h-4 border-2 border-indigo-600 border-t-transparent rounded-full animate-spin" />
                    <span>Loading employee loan history...</span>
                  </div>
                </div>
              ) : !loanHistoryData || (loanHistoryData.loans?.length === 0 && loanHistoryData.openingBalances?.length === 0) ? (
                <div className="p-8 text-center bg-slate-50 rounded-xl border border-slate-200">
                  <Banknote className="w-8 h-8 text-slate-300 mx-auto mb-2" />
                  <p className="text-xs font-semibold text-slate-700">No active or historical loans registered</p>
                  <p className="text-[11px] text-slate-400 mt-0.5">
                    No loan applications or opening balance records found for this employee.
                  </p>
                </div>
              ) : (
                <div className="space-y-4">
                  {/* Active / Running Loans */}
                  <div className="space-y-2">
                    <h5 className="text-xs font-bold uppercase tracking-wider text-slate-600">
                      Active & Running Loans
                    </h5>
                    <div className="space-y-3">
                      {loanHistoryData.loans?.map((loan: any) => {
                        const orig = parseFloat(loan.approvedAmount || loan.disbursedAmount || '0');
                        const histRec = parseFloat(loan.historicalRecoveriesBeforeGoLive || '0');
                        const totRec = parseFloat(loan.totalRecovered || '0');
                        const outBal = parseFloat(loan.outstandingBalance || '0');
                        const monthlyInst = parseFloat(loan.installmentAmount || '0');

                        return (
                          <div
                            key={loan.id}
                            className="bg-white p-4 rounded-xl border border-slate-200 shadow-2xs space-y-3"
                          >
                            <div className="flex flex-wrap items-center justify-between gap-2 pb-2.5 border-b border-slate-100">
                              <div className="flex items-center gap-2.5">
                                <span className="font-mono font-bold text-indigo-700 text-xs">
                                  {loan.loanNumber}
                                </span>
                                <span className="px-2 py-0.5 rounded text-[10px] font-semibold bg-slate-100 text-slate-700">
                                  {loan.loanTypeName}
                                </span>
                                {loan.isHistorical && (
                                  <span className="px-2 py-0.5 rounded text-[10px] font-semibold bg-blue-100 text-blue-800">
                                    Pre-HRMS Historical
                                  </span>
                                )}
                              </div>
                              <span
                                className={`px-2 py-0.5 rounded-full text-[10px] font-semibold ${
                                  loan.loanStatus === 'ACTIVE'
                                    ? 'bg-emerald-100 text-emerald-800'
                                    : loan.loanStatus === 'SETTLED'
                                    ? 'bg-blue-100 text-blue-800'
                                    : 'bg-slate-100 text-slate-700'
                                }`}
                              >
                                {loan.loanStatus}
                              </span>
                            </div>

                            {/* 4 Core Financial Blocks */}
                            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
                              <div className="p-2.5 bg-slate-50 rounded-lg">
                                <span className="text-[10px] text-slate-400 block uppercase font-medium">
                                  Original Loan Amount
                                </span>
                                <span className="text-sm font-bold text-slate-900 font-mono">
                                  Rs. {orig.toLocaleString()}
                                </span>
                                <span className="text-[10px] text-emerald-600 block">Never replaced</span>
                              </div>

                              <div className="p-2.5 bg-slate-50 rounded-lg">
                                <span className="text-[10px] text-slate-400 block uppercase font-medium">
                                  Pre-Go-Live Recoveries
                                </span>
                                <span className="text-sm font-bold text-slate-700 font-mono">
                                  Rs. {histRec.toLocaleString()}
                                </span>
                                <span className="text-[10px] text-slate-400 block">Prior to HRMS</span>
                              </div>

                              <div className="p-2.5 bg-slate-50 rounded-lg">
                                <span className="text-[10px] text-slate-400 block uppercase font-medium">
                                  Total Lifetime Recovered
                                </span>
                                <span className="text-sm font-bold text-blue-700 font-mono">
                                  Rs. {totRec.toLocaleString()}
                                </span>
                                <span className="text-[10px] text-slate-400 block">All fiscal years</span>
                              </div>

                              <div className="p-2.5 bg-emerald-50 rounded-lg border border-emerald-100">
                                <span className="text-[10px] text-emerald-700 block uppercase font-medium">
                                  Current Outstanding
                                </span>
                                <span className="text-sm font-bold text-emerald-900 font-mono">
                                  Rs. {outBal.toLocaleString()}
                                </span>
                                <span className="text-[10px] text-emerald-600 block">
                                  {loan.remainingInstallments || 0} mo left
                                </span>
                              </div>
                            </div>

                            {/* Terms strip */}
                            <div className="flex flex-wrap items-center gap-4 text-[11px] text-slate-500 pt-1">
                              <span>
                                Monthly Deduction:{' '}
                                <strong className="text-slate-800 font-mono">
                                  Rs. {monthlyInst.toLocaleString()}
                                </strong>
                              </span>
                              <span>•</span>
                              <span>
                                Installments Paid:{' '}
                                <strong className="text-slate-800 font-mono">
                                  {loan.paidInstallments || 0} / {loan.totalInstallments || 0}
                                </strong>
                              </span>
                              <span>•</span>
                              <span>
                                Start / Disbursement Date:{' '}
                                <strong className="text-slate-800 font-mono">
                                  {loan.disbursementDate ? formatDate(loan.disbursementDate) : 'N/A'}
                                </strong>
                              </span>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>

                  {/* Fiscal Year Opening Balance Positions */}
                  {loanHistoryData.openingBalances && loanHistoryData.openingBalances.length > 0 && (
                    <div className="space-y-2">
                      <h5 className="text-xs font-bold uppercase tracking-wider text-slate-600 flex items-center gap-1.5">
                        <ArrowRightCircle className="w-3.5 h-3.5 text-emerald-600" />
                        <span>Fiscal Year Opening Positions (Carried Forward)</span>
                      </h5>
                      <div className="border border-slate-200 rounded-xl overflow-hidden">
                        <table className="w-full text-left text-xs">
                          <thead className="bg-slate-50 text-slate-600 font-semibold border-b border-slate-200 text-[10px] uppercase">
                            <tr>
                              <th className="py-2 px-3">Fiscal Year</th>
                              <th className="py-2 px-3">Opening Date</th>
                              <th className="py-2 px-3 text-right">Original Principal</th>
                              <th className="py-2 px-3 text-right">Pre-FY Recoveries</th>
                              <th className="py-2 px-3 text-right">Opening Outstanding</th>
                              <th className="py-2 px-3 text-right">FY Deductions</th>
                              <th className="py-2 px-3 text-right">Closing Balance</th>
                              <th className="py-2 px-3 text-center">Status</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-100 font-mono text-[11px]">
                            {loanHistoryData.openingBalances.map((ob: any) => (
                              <tr key={ob.id} className="hover:bg-slate-50">
                                <td className="py-2 px-3 font-sans font-semibold text-slate-800">
                                  {ob.fiscalYearCode}
                                </td>
                                <td className="py-2 px-3 text-slate-500">{formatDate(ob.openingBalanceDate)}</td>
                                <td className="py-2 px-3 text-right text-slate-900">
                                  Rs. {parseFloat(ob.originalLoanAmount).toLocaleString()}
                                </td>
                                <td className="py-2 px-3 text-right text-slate-600">
                                  Rs. {parseFloat(ob.totalRecoveredPrior).toLocaleString()}
                                </td>
                                <td className="py-2 px-3 text-right font-bold text-emerald-700">
                                  Rs. {parseFloat(ob.openingOutstandingBalance).toLocaleString()}
                                </td>
                                <td className="py-2 px-3 text-right text-amber-700">
                                  Rs. {parseFloat(ob.currentFyRecovered || '0').toLocaleString()}
                                </td>
                                <td className="py-2 px-3 text-right font-bold text-indigo-900">
                                  Rs. {parseFloat(ob.closingOutstandingBalance || ob.openingOutstandingBalance).toLocaleString()}
                                </td>
                                <td className="py-2 px-3 text-center font-sans">
                                  <span className="px-1.5 py-0.5 rounded text-[10px] font-semibold bg-emerald-100 text-emerald-800">
                                    {formatStatusLabel(ob.status)}
                                  </span>
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    </div>
                  )}

                  {/* Recovery Transactions History */}
                  {loanHistoryData.recoveries && loanHistoryData.recoveries.length > 0 && (
                    <div className="space-y-2">
                      <h5 className="text-xs font-bold uppercase tracking-wider text-slate-600 flex items-center gap-1.5">
                        <RotateCcw className="w-3.5 h-3.5 text-blue-600" />
                        <span>Monthly Recovery Deductions History</span>
                      </h5>
                      <div className="border border-slate-200 rounded-xl overflow-hidden max-h-56 overflow-y-auto">
                        <table className="w-full text-left text-xs">
                          <thead className="bg-slate-50 text-slate-600 font-semibold border-b border-slate-200 text-[10px] uppercase sticky top-0">
                            <tr>
                              <th className="py-2 px-3">Date</th>
                              <th className="py-2 px-3">Recovery Type</th>
                              <th className="py-2 px-3">Payroll Cycle</th>
                              <th className="py-2 px-3 text-right">Principal Deducted</th>
                              <th className="py-2 px-3 text-right">Total Recovered</th>
                              <th className="py-2 px-3">Ref / Remarks</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-100 font-mono text-[11px]">
                            {loanHistoryData.recoveries.map((rec: any) => (
                              <tr key={rec.id} className="hover:bg-slate-50">
                                <td className="py-2 px-3 text-slate-600">{formatDate(rec.recoveryDate)}</td>
                                <td className="py-2 px-3 font-sans">
                                  <span className="px-1.5 py-0.5 rounded text-[10px] bg-slate-100 text-slate-700">
                                    {formatStatusLabel(rec.recoveryType)}
                                  </span>
                                </td>
                                <td className="py-2 px-3 font-sans text-slate-700">
                                  {rec.payrollPeriodCode || '-'}
                                </td>
                                <td className="py-2 px-3 text-right text-emerald-700 font-bold">
                                  Rs. {parseFloat(rec.principalRecovered || '0').toLocaleString()}
                                </td>
                                <td className="py-2 px-3 text-right text-slate-900 font-bold">
                                  Rs. {parseFloat(rec.totalRecoveredAmount || rec.principalRecovered || '0').toLocaleString()}
                                </td>
                                <td className="py-2 px-3 font-sans text-slate-500 text-[10px]">
                                  {rec.paymentReference || rec.remarks || '-'}
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    </div>
                  )}
                </div>
              )}
            </div>
          )}

          {/* TAB 11: LIFECYCLE & STATUS HISTORY */}
          {activeTab === 'history' && (
            <div className="space-y-3 pt-1">
              <h4 className="text-sm font-bold text-slate-800">Employment Status Transitions & Audit Ledger</h4>
              <div className="border border-slate-200 rounded-xl overflow-hidden">
                <table className="w-full text-xs text-left">
                  <thead className="bg-slate-50 text-slate-500 uppercase tracking-wider font-semibold border-b border-slate-200">
                    <tr>
                      <th className="px-3.5 py-2.5">Date</th>
                      <th className="px-3.5 py-2.5">Previous Status</th>
                      <th className="px-3.5 py-2.5">New Status</th>
                      <th className="px-3.5 py-2.5">Reason for Transition</th>
                      <th className="px-3.5 py-2.5">Remarks</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 bg-white">
                    {profile.statusHistory && profile.statusHistory.length > 0 ? (
                      profile.statusHistory.map((h: any) => (
                        <tr key={h.id} className="hover:bg-slate-50">
                          <td className="px-3.5 py-2.5 font-mono text-slate-600">{formatDate(h.effectiveDate)}</td>
                          <td className="px-3.5 py-2.5 text-slate-500">{h.previousStatus ? formatStatusLabel(h.previousStatus) : '—'}</td>
                          <td className="px-3.5 py-2.5">
                            <span className="font-semibold text-slate-900">{formatStatusLabel(h.newStatus)}</span>
                          </td>
                          <td className="px-3.5 py-2.5 text-slate-800 font-medium">{h.changeReason}</td>
                          <td className="px-3.5 py-2.5 text-slate-500">{h.remarks || '—'}</td>
                        </tr>
                      ))
                    ) : (
                      <tr>
                        <td colSpan={5} className="px-3.5 py-6 text-center text-slate-400 italic">
                          No status changes recorded
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* TAB 12: EMPLOYEE RELATIONS & GRIEVANCES */}
          {activeTab === 'erHistory' && (
            <div className="space-y-4 pt-1">
              <div className="flex items-center justify-between">
                <div>
                  <h4 className="text-sm font-bold text-slate-800 flex items-center gap-2">
                    <HeartHandshake className="w-4 h-4 text-rose-600" />
                    <span>Employee Relations & Grievances Record</span>
                  </h4>
                  <p className="text-xs text-slate-500">
                    Confidential audit record of complaints, grievances, counselling sessions, and conflict mediations.
                  </p>
                </div>
                <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-slate-100 text-slate-600 border border-slate-200">
                  CONFIDENTIAL DOSSIER
                </span>
              </div>

              {loadingErHistory ? (
                <div className="py-12 text-center text-slate-400 text-xs flex flex-col items-center justify-center gap-2">
                  <div className="w-6 h-6 border-2 border-rose-500 border-t-transparent rounded-full animate-spin"></div>
                  <span>Loading Employee Relations history...</span>
                </div>
              ) : erHistoryData ? (
                <div className="space-y-4 text-xs">
                  {/* Cases Filed by Employee */}
                  <div className="border border-slate-200 rounded-xl overflow-hidden">
                    <div className="bg-slate-50 px-3.5 py-2.5 border-b border-slate-200 flex items-center justify-between">
                      <span className="font-bold text-slate-800">
                        Cases Lodged / Complainant ({erHistoryData.asComplainant?.length || 0})
                      </span>
                    </div>
                    {erHistoryData.asComplainant && erHistoryData.asComplainant.length > 0 ? (
                      <table className="w-full text-left">
                        <thead className="bg-slate-50/50 text-slate-500 text-[10px] uppercase font-semibold border-b border-slate-200">
                          <tr>
                            <th className="px-3.5 py-2">Case #</th>
                            <th className="px-3.5 py-2">Type</th>
                            <th className="px-3.5 py-2">Subject</th>
                            <th className="px-3.5 py-2">Status</th>
                            <th className="px-3.5 py-2">Filed Date</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100 bg-white">
                          {erHistoryData.asComplainant.map((c: any) => (
                            <tr key={c.id} className="hover:bg-slate-50">
                              <td className="px-3.5 py-2 font-mono font-medium text-slate-900">{c.caseNumber}</td>
                              <td className="px-3.5 py-2">
                                <span className="px-1.5 py-0.5 rounded text-[10px] font-medium bg-slate-100 text-slate-700">
                                  {formatStatusLabel(c.caseType)}
                                </span>
                              </td>
                              <td className="px-3.5 py-2 font-medium text-slate-800">{c.subject}</td>
                              <td className="px-3.5 py-2">
                                <span className={`px-2 py-0.5 rounded text-[10px] font-semibold ${
                                  c.status === 'RESOLVED' || c.status === 'CLOSED'
                                    ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                                    : 'bg-amber-50 text-amber-700 border border-amber-200'
                                }`}>
                                  {formatStatusLabel(c.status)}
                                </span>
                              </td>
                              <td className="px-3.5 py-2 font-mono text-slate-500">
                                {c.incidentDate ? formatDate(c.incidentDate) : c.createdAt ? formatDate(c.createdAt) : '—'}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    ) : (
                      <div className="p-4 text-center text-slate-400 italic">No complaints or grievances lodged by employee</div>
                    )}
                  </div>

                  {/* Cases where Employee is Respondent */}
                  <div className="border border-slate-200 rounded-xl overflow-hidden">
                    <div className="bg-slate-50 px-3.5 py-2.5 border-b border-slate-200 flex items-center justify-between">
                      <span className="font-bold text-slate-800">
                        Allegations / Respondent Cases ({erHistoryData.asRespondent?.length || 0})
                      </span>
                    </div>
                    {erHistoryData.asRespondent && erHistoryData.asRespondent.length > 0 ? (
                      <table className="w-full text-left">
                        <thead className="bg-slate-50/50 text-slate-500 text-[10px] uppercase font-semibold border-b border-slate-200">
                          <tr>
                            <th className="px-3.5 py-2">Case #</th>
                            <th className="px-3.5 py-2">Type</th>
                            <th className="px-3.5 py-2">Subject</th>
                            <th className="px-3.5 py-2">Status</th>
                            <th className="px-3.5 py-2">Discipline Referral</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100 bg-white">
                          {erHistoryData.asRespondent.map((c: any) => (
                            <tr key={c.id} className="hover:bg-slate-50">
                              <td className="px-3.5 py-2 font-mono font-medium text-slate-900">{c.caseNumber}</td>
                              <td className="px-3.5 py-2">
                                <span className="px-1.5 py-0.5 rounded text-[10px] font-medium bg-slate-100 text-slate-700">
                                  {formatStatusLabel(c.caseType)}
                                </span>
                              </td>
                              <td className="px-3.5 py-2 font-medium text-slate-800">{c.subject}</td>
                              <td className="px-3.5 py-2">
                                <span className="px-2 py-0.5 rounded text-[10px] font-semibold bg-slate-100 text-slate-700">
                                  {formatStatusLabel(c.status)}
                                </span>
                              </td>
                              <td className="px-3.5 py-2">
                                {c.isReferredToDiscipline ? (
                                  <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-rose-100 text-rose-800 border border-rose-200">
                                    REFERRED
                                  </span>
                                ) : (
                                  <span className="text-slate-400">None</span>
                                )}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    ) : (
                      <div className="p-4 text-center text-slate-400 italic">No formal allegations or respondent cases recorded</div>
                    )}
                  </div>

                  {/* Counselling Sessions */}
                  <div className="border border-slate-200 rounded-xl overflow-hidden">
                    <div className="bg-slate-50 px-3.5 py-2.5 border-b border-slate-200 flex items-center justify-between">
                      <span className="font-bold text-slate-800">
                        Counselling & Coaching Sessions ({erHistoryData.counsellingSessions?.length || 0})
                      </span>
                    </div>
                    {erHistoryData.counsellingSessions && erHistoryData.counsellingSessions.length > 0 ? (
                      <table className="w-full text-left">
                        <thead className="bg-slate-50/50 text-slate-500 text-[10px] uppercase font-semibold border-b border-slate-200">
                          <tr>
                            <th className="px-3.5 py-2">Date</th>
                            <th className="px-3.5 py-2">Counselling Type</th>
                            <th className="px-3.5 py-2">Reason</th>
                            <th className="px-3.5 py-2">Agreed Action Plan</th>
                            <th className="px-3.5 py-2">Follow-up</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100 bg-white">
                          {erHistoryData.counsellingSessions.map((cs: any) => (
                            <tr key={cs.id} className="hover:bg-slate-50">
                              <td className="px-3.5 py-2 font-mono text-slate-600">{formatDate(cs.sessionDate)}</td>
                              <td className="px-3.5 py-2 font-medium text-slate-800">{cs.counsellingType}</td>
                              <td className="px-3.5 py-2 text-slate-700">{cs.reason}</td>
                              <td className="px-3.5 py-2 text-slate-600">{cs.agreedActionPlan || '—'}</td>
                              <td className="px-3.5 py-2 font-mono text-slate-500">
                                {cs.followUpDate ? `${formatDate(cs.followUpDate)} (${formatStatusLabel(cs.followUpStatus)})` : '—'}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    ) : (
                      <div className="p-4 text-center text-slate-400 italic">No counselling records on file</div>
                    )}
                  </div>
                </div>
              ) : (
                <div className="p-6 text-center text-slate-400 italic border border-slate-200 rounded-xl">
                  No Employee Relations history found for this employee.
                </div>
              )}
            </div>
          )}

          {/* TAB: DISCIPLINARY RECORD (PHASE 14) */}
          {activeTab === 'discipline' && (
            <div className="space-y-4 pt-1 text-xs">
              <div className="flex items-center justify-between pb-2 border-b border-slate-200">
                <div>
                  <h4 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                    <Scale className="w-4 h-4 text-indigo-600" />
                    <span>Confidential Disciplinary Record & Timeline</span>
                  </h4>
                  <p className="text-[11px] text-slate-500">Formal inquiries, show cause notices, warnings, and sanctions under company policy</p>
                </div>
                {loadingDisciplineHistory && (
                  <span className="text-[11px] text-indigo-600 animate-pulse font-medium">Loading history...</span>
                )}
              </div>

              {disciplineHistoryData ? (
                <div className="space-y-4">
                  {/* Warnings Summary */}
                  <div className="border border-slate-200 rounded-xl overflow-hidden">
                    <div className="bg-orange-50 px-3.5 py-2.5 border-b border-orange-200 flex items-center justify-between">
                      <span className="font-bold text-orange-950 flex items-center gap-1.5">
                        <AlertTriangle className="w-4 h-4 text-orange-600" />
                        <span>Active & Past Warnings ({disciplineHistoryData.warnings?.length || 0})</span>
                      </span>
                    </div>
                    {disciplineHistoryData.warnings && disciplineHistoryData.warnings.length > 0 ? (
                      <table className="w-full text-left">
                        <thead className="bg-slate-50/50 text-slate-500 text-[10px] uppercase font-semibold border-b border-slate-200">
                          <tr>
                            <th className="px-3.5 py-2">Warning #</th>
                            <th className="px-3.5 py-2">Type</th>
                            <th className="px-3.5 py-2">Issued Date</th>
                            <th className="px-3.5 py-2">Valid Until</th>
                            <th className="px-3.5 py-2">Reason</th>
                            <th className="px-3.5 py-2">Status</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100 bg-white">
                          {disciplineHistoryData.warnings.map((w: any) => (
                            <tr key={w.id} className="hover:bg-slate-50">
                              <td className="px-3.5 py-2 font-mono font-bold text-orange-600">{w.warningNumber}</td>
                              <td className="px-3.5 py-2 font-medium text-slate-800">{formatStatusLabel(w.warningType)}</td>
                              <td className="px-3.5 py-2 font-mono text-slate-600">{formatDate(w.effectiveDate)}</td>
                              <td className="px-3.5 py-2 font-mono text-slate-600">{w.expiryDate ? formatDate(w.expiryDate) : 'N/A'}</td>
                              <td className="px-3.5 py-2 text-slate-700">{w.reason}</td>
                              <td className="px-3.5 py-2">
                                <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-emerald-100 text-emerald-800">
                                  {formatStatusLabel(w.status)}
                                </span>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    ) : (
                      <div className="p-4 text-center text-slate-400 italic">No formal warnings on record for this employee.</div>
                    )}
                  </div>

                  {/* Disciplinary Cases */}
                  <div className="border border-slate-200 rounded-xl overflow-hidden">
                    <div className="bg-slate-50 px-3.5 py-2.5 border-b border-slate-200 flex items-center justify-between">
                      <span className="font-bold text-slate-800 flex items-center gap-1.5">
                        <Scale className="w-4 h-4 text-indigo-600" />
                        <span>Disciplinary Cases ({disciplineHistoryData.cases?.length || 0})</span>
                      </span>
                    </div>
                    {disciplineHistoryData.cases && disciplineHistoryData.cases.length > 0 ? (
                      <table className="w-full text-left">
                        <thead className="bg-slate-50/50 text-slate-500 text-[10px] uppercase font-semibold border-b border-slate-200">
                          <tr>
                            <th className="px-3.5 py-2">Case #</th>
                            <th className="px-3.5 py-2">Incident Date</th>
                            <th className="px-3.5 py-2">Allegation</th>
                            <th className="px-3.5 py-2">Stage</th>
                            <th className="px-3.5 py-2">Status</th>
                            <th className="px-3.5 py-2">Outcome</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100 bg-white">
                          {disciplineHistoryData.cases.map((c: any) => (
                            <tr key={c.id} className="hover:bg-slate-50">
                              <td className="px-3.5 py-2 font-mono font-bold text-indigo-600">{c.caseNumber}</td>
                              <td className="px-3.5 py-2 font-mono text-slate-600">{formatDate(c.incidentDate)}</td>
                              <td className="px-3.5 py-2 font-medium text-slate-800">{c.allegedViolation}</td>
                              <td className="px-3.5 py-2">
                                <span className="px-1.5 py-0.5 rounded text-[10px] bg-slate-100 text-slate-700 font-medium">
                                  {formatStatusLabel(c.currentStage)}
                                </span>
                              </td>
                              <td className="px-3.5 py-2 text-[10px] text-slate-600">{formatStatusLabel(c.status)}</td>
                              <td className="px-3.5 py-2 font-semibold text-slate-800">{c.finalDecision || 'In Progress'}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    ) : (
                      <div className="p-4 text-center text-slate-400 italic">No formal disciplinary cases recorded.</div>
                    )}
                  </div>
                </div>
              ) : (
                <div className="p-6 text-center text-slate-400 italic border border-slate-200 rounded-xl">
                  No disciplinary records found for this employee.
                </div>
              )}
            </div>
          )}

          {/* SUB-RECORD CREATION DIALOG OVERLAYS */}
          {showAddSubModal && (
            <div className="p-4 bg-indigo-50/70 border border-indigo-200 rounded-xl space-y-3">
              <div className="flex items-center justify-between">
                <h5 className="text-xs font-bold uppercase tracking-wider text-indigo-950">
                  {showAddSubModal === 'family' && 'Add Dependent / Family Member'}
                  {showAddSubModal === 'emergency' && 'Add Emergency Contact'}
                  {showAddSubModal === 'identity' && 'Add Identity Document'}
                  {showAddSubModal === 'address' && 'Add Address'}
                  {showAddSubModal === 'education' && 'Add Academic Degree'}
                  {showAddSubModal === 'qualification' && 'Add Professional Certification'}
                  {showAddSubModal === 'skill' && 'Add Competency / Skill'}
                  {showAddSubModal === 'prevEmployment' && 'Add Previous Employer'}
                  {showAddSubModal === 'bank' && 'Add Bank Account'}
                  {showAddSubModal === 'document' && 'Add Document Archive'}
                </h5>
                <button
                  type="button"
                  onClick={() => setShowAddSubModal(null)}
                  className="text-xs text-slate-500 hover:text-slate-800"
                >
                  ✕ Close
                </button>
              </div>

              {/* Form fields based on modal type */}
              {showAddSubModal === 'family' && (
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 text-xs">
                  <input
                    type="text"
                    placeholder="Full Name *"
                    className="p-2 border rounded bg-white"
                    onChange={(e) => setSubFormData({ ...subFormData, name: e.target.value })}
                  />
                  <select
                    className="p-2 border rounded bg-white"
                    onChange={(e) => setSubFormData({ ...subFormData, relationship: e.target.value })}
                  >
                    <option value="">Select Relation *</option>
                    <option value="Spouse">Spouse</option>
                    <option value="Child">Child</option>
                    <option value="Father">Father</option>
                    <option value="Mother">Mother</option>
                    <option value="Sibling">Sibling</option>
                  </select>
                  <select
                    className="p-2 border rounded bg-white"
                    onChange={(e) => setSubFormData({ ...subFormData, gender: e.target.value })}
                  >
                    <option value="">Gender *</option>
                    <option value="Male">Male</option>
                    <option value="Female">Female</option>
                  </select>
                  <input
                    type="text"
                    placeholder="CNIC / B-Form Number"
                    className="p-2 border rounded bg-white font-mono"
                    onChange={(e) => setSubFormData({ ...subFormData, identityNumber: e.target.value })}
                  />
                  <label className="flex items-center gap-2 p-2 bg-white rounded border">
                    <input
                      type="checkbox"
                      onChange={(e) => setSubFormData({ ...subFormData, isBeneficiary: e.target.checked })}
                    />
                    <span>Insurance Beneficiary</span>
                  </label>
                  <button
                    type="button"
                    disabled={isSavingSub}
                    onClick={() => handleAddSubRecord('family', subFormData)}
                    className="px-4 py-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded font-medium disabled:opacity-50"
                  >
                    Save Family Member
                  </button>
                </div>
              )}

              {showAddSubModal === 'emergency' && (
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 text-xs">
                  <input
                    type="text"
                    placeholder="Contact Name *"
                    className="p-2 border rounded bg-white"
                    onChange={(e) => setSubFormData({ ...subFormData, contactName: e.target.value })}
                  />
                  <input
                    type="text"
                    placeholder="Relationship * (e.g. Spouse)"
                    className="p-2 border rounded bg-white"
                    onChange={(e) => setSubFormData({ ...subFormData, relationship: e.target.value })}
                  />
                  <input
                    type="text"
                    placeholder="Mobile Phone * (+92...)"
                    className="p-2 border rounded bg-white"
                    onChange={(e) => setSubFormData({ ...subFormData, mobile: e.target.value })}
                  />
                  <button
                    type="button"
                    disabled={isSavingSub}
                    onClick={() => handleAddSubRecord('emergency-contacts', subFormData)}
                    className="px-4 py-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded font-medium disabled:opacity-50"
                  >
                    Save Emergency Contact
                  </button>
                </div>
              )}

              {showAddSubModal === 'address' && (
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 text-xs">
                  <select
                    className="p-2 border rounded bg-white"
                    value={subFormData.addressType || 'Current'}
                    onChange={(e) => setSubFormData({ ...subFormData, addressType: e.target.value })}
                  >
                    <option value="Current">Current Address</option>
                    <option value="Permanent">Permanent Address</option>
                    <option value="Emergency">Emergency Address</option>
                  </select>
                  <input
                    type="text"
                    placeholder="Address Line 1 *"
                    className="p-2 border rounded bg-white sm:col-span-2"
                    onChange={(e) => setSubFormData({ ...subFormData, addressLine1: e.target.value })}
                  />
                  <select
                    className="p-2 border rounded bg-white"
                    value={subFormData.province || ''}
                    onChange={(e) => setSubFormData({ ...subFormData, province: e.target.value })}
                  >
                    <option value="">-- Select Province * --</option>
                    {demographics.provinces.map((p) => (
                      <option key={p.id} value={p.name}>
                        {p.name}
                      </option>
                    ))}
                  </select>
                  <select
                    className="p-2 border rounded bg-white"
                    value={subFormData.city || ''}
                    onChange={(e) => {
                      const selCity = e.target.value;
                      const matched = demographics.cities.find(
                        (c) => c.name.toLowerCase() === selCity.toLowerCase()
                      );
                      setSubFormData((prev: any) => ({
                        ...prev,
                        city: selCity,
                        province: matched?.provinceName || prev.province,
                      }));
                    }}
                  >
                    <option value="">-- Select City * --</option>
                    {(subFormData.province
                      ? demographics.cities.filter(
                          (c) =>
                            !c.provinceName ||
                            c.provinceName.toLowerCase() === subFormData.province.toLowerCase()
                        )
                      : demographics.cities
                    ).map((c) => (
                      <option key={c.id} value={c.name}>
                        {c.name} {c.provinceName ? `(${c.provinceName})` : ''}
                      </option>
                    ))}
                  </select>
                  <input
                    type="text"
                    placeholder="Postal Code (Optional)"
                    className="p-2 border rounded bg-white font-mono"
                    onChange={(e) => setSubFormData({ ...subFormData, postalCode: e.target.value })}
                  />
                  <div className="sm:col-span-3 flex justify-between items-center pt-2">
                    <label className="flex items-center gap-2">
                      <input
                        type="checkbox"
                        checked={subFormData.isCurrent !== false}
                        onChange={(e) => setSubFormData({ ...subFormData, isCurrent: e.target.checked })}
                      />
                      <span>Set as Active / Current Mailing Address</span>
                    </label>
                    <button
                      type="button"
                      disabled={isSavingSub || !subFormData.addressLine1 || !subFormData.city}
                      onClick={() => handleAddSubRecord('addresses', subFormData)}
                      className="px-4 py-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded font-medium disabled:opacity-50"
                    >
                      Save Address
                    </button>
                  </div>
                </div>
              )}

              {showAddSubModal === 'education' && (
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 text-xs">
                  <select
                    className="p-2 border rounded bg-white"
                    onChange={(e) => setSubFormData({ ...subFormData, degreeLevel: e.target.value })}
                  >
                    <option value="">Degree Level *</option>
                    <option value="Matric">Matric / O-Level</option>
                    <option value="Intermediate">Intermediate / A-Level</option>
                    <option value="Bachelor">Bachelor (14/16 Yrs)</option>
                    <option value="Master">Master (16/18 Yrs)</option>
                    <option value="PhD">Doctorate / PhD</option>
                  </select>
                  <input
                    type="text"
                    placeholder="Degree Title * (e.g. BS Computer Science)"
                    className="p-2 border rounded bg-white"
                    onChange={(e) => setSubFormData({ ...subFormData, qualificationName: e.target.value })}
                  />
                  <input
                    type="text"
                    placeholder="Institute / University *"
                    className="p-2 border rounded bg-white"
                    onChange={(e) => setSubFormData({ ...subFormData, institution: e.target.value })}
                  />
                  <input
                    type="number"
                    placeholder="Passing Year *"
                    className="p-2 border rounded bg-white"
                    onChange={(e) => setSubFormData({ ...subFormData, completionYear: e.target.value })}
                  />
                  <button
                    type="button"
                    disabled={isSavingSub}
                    onClick={() => handleAddSubRecord('education', subFormData)}
                    className="px-4 py-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded font-medium disabled:opacity-50"
                  >
                    Save Degree
                  </button>
                </div>
              )}

              {showAddSubModal === 'skill' && (
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 text-xs">
                  <input
                    type="text"
                    placeholder="Skill Name * (e.g. Labor Compliance)"
                    className="p-2 border rounded bg-white"
                    onChange={(e) => setSubFormData({ ...subFormData, skillName: e.target.value })}
                  />
                  <select
                    className="p-2 border rounded bg-white"
                    onChange={(e) => setSubFormData({ ...subFormData, skillCategory: e.target.value })}
                  >
                    <option value="Functional">Functional</option>
                    <option value="Technical">Technical</option>
                    <option value="Domain">Domain</option>
                    <option value="Soft Skill">Soft Skill</option>
                  </select>
                  <select
                    className="p-2 border rounded bg-white"
                    onChange={(e) => setSubFormData({ ...subFormData, skillLevel: e.target.value })}
                  >
                    <option value="Intermediate">Intermediate</option>
                    <option value="Beginner">Beginner</option>
                    <option value="Advanced">Advanced</option>
                    <option value="Expert">Expert</option>
                  </select>
                  <button
                    type="button"
                    disabled={isSavingSub}
                    onClick={() => handleAddSubRecord('skills', subFormData)}
                    className="px-4 py-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded font-medium disabled:opacity-50"
                  >
                    Save Skill
                  </button>
                </div>
              )}

              {showAddSubModal === 'bank' && (
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 text-xs">
                  <select
                    className="p-2 border rounded bg-white text-xs"
                    value={subFormData.bankName || ''}
                    onChange={(e) => setSubFormData({ ...subFormData, bankName: e.target.value })}
                  >
                    <option value="">-- Select Standardized Bank * --</option>
                    {banksList.map((b) => (
                      <option key={b.id} value={b.bankName}>
                        {b.bankName} {b.bankCode ? `(${b.bankCode})` : ''}
                      </option>
                    ))}
                  </select>
                  <input
                    type="text"
                    placeholder="Account Title *"
                    className="p-2 border rounded bg-white"
                    onChange={(e) => setSubFormData({ ...subFormData, accountTitle: e.target.value })}
                  />
                  <input
                    type="text"
                    placeholder="Account Number *"
                    className="p-2 border rounded bg-white font-mono"
                    onChange={(e) => setSubFormData({ ...subFormData, accountNumber: e.target.value })}
                  />
                  <input
                    type="text"
                    placeholder="IBAN Number"
                    className="p-2 border rounded bg-white font-mono uppercase"
                    onChange={(e) => setSubFormData({ ...subFormData, iban: e.target.value.toUpperCase() })}
                  />
                  <label className="flex items-center gap-2 p-2 bg-white rounded border">
                    <input
                      type="checkbox"
                      defaultChecked
                      onChange={(e) => setSubFormData({ ...subFormData, isPrimary: e.target.checked })}
                    />
                    <span>Primary Salary Account</span>
                  </label>
                  <button
                    type="button"
                    disabled={isSavingSub}
                    onClick={() => handleAddSubRecord('bank-accounts', subFormData)}
                    className="px-4 py-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded font-medium disabled:opacity-50"
                  >
                    Save Bank Account
                  </button>
                </div>
              )}

              {showAddSubModal === 'document' && (
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 text-xs">
                  <select
                    className="p-2 border rounded bg-white"
                    onChange={(e) => setSubFormData({ ...subFormData, documentType: e.target.value })}
                  >
                    <option value="">Document Type *</option>
                    <option value="Appointment Letter">Appointment Letter</option>
                    <option value="Contract Agreement">Contract Agreement</option>
                    <option value="Resume / CV">Resume / CV</option>
                    <option value="Degree Certificate">Degree Certificate</option>
                    <option value="Police Clearance">Police Clearance</option>
                    <option value="Medical Certificate">Medical Certificate</option>
                  </select>
                  <input
                    type="text"
                    placeholder="Document Title * (e.g. Signed Offer Letter 2026)"
                    className="p-2 border rounded bg-white"
                    onChange={(e) => setSubFormData({ ...subFormData, documentTitle: e.target.value })}
                  />
                  <input
                    type="text"
                    placeholder="Document Reference Number"
                    className="p-2 border rounded bg-white"
                    onChange={(e) => setSubFormData({ ...subFormData, documentNumber: e.target.value })}
                  />
                  <button
                    type="button"
                    disabled={isSavingSub}
                    onClick={() => handleAddSubRecord('documents', subFormData)}
                    className="px-4 py-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded font-medium disabled:opacity-50"
                  >
                    Archive Document
                  </button>
                </div>
              )}
            </div>
          )}

          {/* Modal Footer */}
          <div className="flex justify-end pt-3 border-t border-slate-200">
            <button
              type="button"
              onClick={onClose}
              className="px-5 py-2 text-sm font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors"
            >
              Close Dossier
            </button>
          </div>
        </div>
      )}
    </Modal>

    {/* JOB DESCRIPTION PREVIEW MODAL */}
    <Modal
      isOpen={showJdModal}
      onClose={() => setShowJdModal(false)}
      title={`Job Description: ${profile?.jobDescription?.jobTitle || profile?.designationName} (${profile?.jobDescription?.jdCode})`}
      maxWidth="3xl"
    >
      {profile?.jobDescription && (
        <div className="space-y-4 text-xs">
          <div className="flex flex-wrap items-center justify-between pb-3 border-b border-slate-200 gap-2">
            <div>
              <span className="text-base font-bold text-slate-900">{profile.jobDescription.jobTitle}</span>
              <span className="block text-slate-500">
                {profile.designationName} • {profile.departmentName}
              </span>
            </div>
            <div className="flex items-center gap-2">
              <span className="font-mono text-xs font-semibold px-2 py-0.5 rounded bg-indigo-50 text-indigo-700 border border-indigo-200">
                Code: {profile.jobDescription.jdCode}
              </span>
              <span className="font-mono text-xs font-semibold px-2 py-0.5 rounded bg-slate-100 text-slate-700 border border-slate-200">
                v{profile.jobDescription.version}
              </span>
            </div>
          </div>

          <div>
            <h4 className="font-bold text-slate-900 uppercase tracking-wider text-[11px] mb-1">Job Purpose</h4>
            <p className="p-3 bg-slate-50 rounded-lg border border-slate-200 text-slate-700 leading-relaxed">
              {profile.jobDescription.jobPurpose}
            </p>
          </div>

          <div>
            <h4 className="font-bold text-slate-900 uppercase tracking-wider text-[11px] mb-1">Key Responsibilities</h4>
            <p className="p-3 bg-slate-50 rounded-lg border border-slate-200 text-slate-700 leading-relaxed whitespace-pre-line">
              {profile.jobDescription.keyResponsibilities}
            </p>
          </div>

          {profile.jobDescription.keyPerformanceIndicators && (
            <div>
              <h4 className="font-bold text-slate-900 uppercase tracking-wider text-[11px] mb-1">Key Performance Indicators (KRAs / KPIs)</h4>
              <p className="p-3 bg-slate-50 rounded-lg border border-slate-200 text-slate-700 leading-relaxed whitespace-pre-line">
                {profile.jobDescription.keyPerformanceIndicators}
              </p>
            </div>
          )}

          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            <div className="p-3 bg-slate-50 rounded-lg border border-slate-200 space-y-1">
              <h5 className="font-bold text-slate-800">Qualification</h5>
              <p className="text-slate-600">{profile.jobDescription.requiredQualification}</p>
            </div>
            <div className="p-3 bg-slate-50 rounded-lg border border-slate-200 space-y-1">
              <h5 className="font-bold text-slate-800">Experience</h5>
              <p className="text-slate-600">{profile.jobDescription.requiredExperience}</p>
            </div>
            <div className="p-3 bg-slate-50 rounded-lg border border-slate-200 space-y-1">
              <h5 className="font-bold text-slate-800">Technical Skills</h5>
              <p className="text-slate-600">{profile.jobDescription.requiredSkills}</p>
            </div>
          </div>

          <div className="pt-3 border-t border-slate-200 flex justify-end">
            <button
              type="button"
              onClick={() => setShowJdModal(false)}
              className="px-4 py-2 border border-slate-200 text-slate-700 rounded-lg hover:bg-slate-50 font-semibold"
            >
              Close
            </button>
          </div>
        </div>
      )}
    </Modal>

      {/* Full-screen Crystal Reports Dossier Form Modal */}
      {showCrystalDossier && profile && (
        <div className="fixed inset-0 z-50 overflow-y-auto bg-slate-900/80 backdrop-blur-xs flex justify-center items-start">
          <div className="w-full">
            <CrystalEmployeeDossierView
              initialEmployeeId={profile.employeeId}
              onBack={() => setShowCrystalDossier(false)}
            />
          </div>
        </div>
      )}
      {/* SUPER_ADMIN Unlock for Correction Modal */}
      <Modal
        isOpen={showUnlockModal}
        onClose={() => setShowUnlockModal(false)}
        title="SUPER_ADMIN Override — Unlock Profile"
        subtitle={profile ? `${profile.fullName} (${profile.employeeId})` : undefined}
        maxWidth="md"
      >
        <div className="space-y-4 text-xs">
          <div className="p-3 bg-amber-50 border border-amber-200 rounded-xl text-amber-900">
            Unlocking lets you fix archived typos (such as a wrong Last Working Date, CNIC, or bank account). Every change will be permanently logged in the Audit Trail under your account and reason.
          </div>
          {unlockError && (
            <div className="p-2.5 bg-rose-50 border border-rose-200 rounded-lg text-rose-700 font-medium">
              {unlockError}
            </div>
          )}
          <div>
            <label className="block font-semibold text-slate-700 mb-1">
              Mandatory Override Reason *
            </label>
            <textarea
              rows={3}
              value={unlockReasonDraft}
              onChange={(e) => setUnlockReasonDraft(e.target.value)}
              placeholder="e.g., Correcting Last Working Date typo from 2027-07-19 to 2026-07-19"
              className="w-full px-3 py-2 border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-amber-500"
            />
          </div>
          <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
            <button
              type="button"
              onClick={() => setShowUnlockModal(false)}
              className="px-4 py-2 rounded-lg border border-slate-300 text-slate-700 hover:bg-slate-50 font-medium cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={() => {
                if (unlockReasonDraft.trim().length < 5) {
                  setUnlockError('Please enter at least 5 characters explaining the reason for this override.');
                  return;
                }
                setOverrideUnlockReason(unlockReasonDraft.trim());
                setShowUnlockModal(false);
                setUnlockError(null);
              }}
              className="px-4 py-2 rounded-lg bg-amber-600 hover:bg-amber-700 text-white font-semibold cursor-pointer"
            >
              Unlock for Correction
            </button>
          </div>
        </div>
      </Modal>

      {/* SUPER_ADMIN Rehire / Reactivate Modal */}
      <Modal
        isOpen={showRehireModal}
        onClose={() => !isRehiring && setShowRehireModal(false)}
        title="Rehire / Reactivate Employee"
        subtitle={profile ? `${profile.fullName} (${profile.employeeId})` : undefined}
        maxWidth="md"
      >
        <form onSubmit={handleConfirmRehire} className="space-y-4 text-xs">
          <div className="p-3 bg-emerald-50 border border-emerald-200 rounded-xl text-emerald-900">
            This reactivates the employee as <strong>ACTIVE</strong>, clears their previous Last Working Date, and records a <strong>REHIRE</strong> entry in Lifecycle History and the Audit Trail.
          </div>
          {rehireError && (
            <div className="p-2.5 bg-rose-50 border border-rose-200 rounded-lg text-rose-700 font-medium">
              {rehireError}
            </div>
          )}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block font-semibold text-slate-700 mb-1">New Employment Status *</label>
              <select
                value={rehireStatus}
                onChange={(e) => setRehireStatus(e.target.value as any)}
                className="w-full px-3 py-2 border border-slate-300 rounded-xl bg-white focus:outline-none focus:ring-2 focus:ring-emerald-500"
              >
                <option value="PROBATION">Probation</option>
                <option value="CONFIRMED">Confirmed</option>
                <option value="ACTIVE">Active</option>
              </select>
            </div>
            <div>
              <label className="block font-semibold text-slate-700 mb-1">Rejoin / Effective Date *</label>
              <input
                type="date"
                value={rehireDate}
                onChange={(e) => setRehireDate(e.target.value)}
                required
                className="w-full px-3 py-2 border border-slate-300 rounded-xl bg-white focus:outline-none focus:ring-2 focus:ring-emerald-500"
              />
            </div>
          </div>
          <div>
            <label className="block font-semibold text-slate-700 mb-1">Mandatory Rehire Reason *</label>
            <input
              type="text"
              value={rehireReason}
              onChange={(e) => setRehireReason(e.target.value)}
              placeholder="e.g., Rehired as Sales Executive per MD approval"
              required
              className="w-full px-3 py-2 border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-emerald-500"
            />
          </div>
          <div>
            <label className="block font-semibold text-slate-700 mb-1">Additional Remarks (Optional)</label>
            <textarea
              rows={2}
              value={rehireRemarks}
              onChange={(e) => setRehireRemarks(e.target.value)}
              className="w-full px-3 py-2 border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-emerald-500"
            />
          </div>
          <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
            <button
              type="button"
              disabled={isRehiring}
              onClick={() => setShowRehireModal(false)}
              className="px-4 py-2 rounded-lg border border-slate-300 text-slate-700 hover:bg-slate-50 font-medium cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={isRehiring}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-semibold cursor-pointer disabled:opacity-50"
            >
              {isRehiring && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
              <span>{isRehiring ? 'Reactivating...' : 'Confirm Rehire'}</span>
            </button>
          </div>
        </form>
      </Modal>
    </>
  );
};
