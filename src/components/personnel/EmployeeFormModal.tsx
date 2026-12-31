import React, { useState, useEffect, useRef } from 'react';
import { Modal } from '../common/Modal.tsx';
import { EmployeeSearchSelect } from '../common/EmployeeSearchSelect.tsx';
import { EmployeeAvatar } from './EmployeeAvatar.tsx';
import { ACCEPT_PHOTO_INPUT, processProfilePhotoFile } from '../../utils/profilePhoto.ts';
import {
  Employee,
  Company,
  Location,
  Department,
  Section,
  Designation,
  JobPosition,
  Grade,
  CostCentre,
  Shift,
  EmploymentType,
  EmployeeCategory,
  EmploymentStatusType,
} from '../../types/hrms.ts';
import { useAuth } from '../../context/AuthContext.tsx';
import {
  User,
  Building2,
  MapPin,
  CreditCard,
  Phone,
  FileText,
  AlertCircle,
  CheckCircle2,
  Sparkles,
  Clock,
  Globe,
  Smartphone,
  Fingerprint,
  Camera,
  Trash2,
  Loader2,
  Lock,
} from 'lucide-react';
import { isEmployeeProfileLocked, isSuperAdminUser } from '../../utils/employeeProfileLock.ts';

interface EmployeeFormModalProps {
  isOpen: boolean;
  onClose: () => void;
  employeeToEdit?: Employee | null;
  companies: Company[];
  locations: Location[];
  departments: Department[];
  sections: Section[];
  designations: Designation[];
  positions: JobPosition[];
  grades: Grade[];
  costCentres: CostCentre[];
  shifts: Shift[];
  employmentTypes: EmploymentType[];
  categories: EmployeeCategory[];
  allEmployees: Employee[];
  selectedCompanyId?: string;
  onSave: (employeeData: any) => Promise<void>;
  onNavigateToEmploymentTypes?: () => void;
}

export const EmployeeFormModal: React.FC<EmployeeFormModalProps> = ({
  isOpen,
  onClose,
  employeeToEdit,
  companies,
  locations,
  departments,
  sections,
  designations,
  positions,
  grades,
  costCentres,
  shifts,
  employmentTypes,
  categories,
  allEmployees,
  selectedCompanyId,
  onSave,
  onNavigateToEmploymentTypes,
}) => {
  const { authFetch, currentUser } = useAuth();
  const isSuperAdmin = isSuperAdminUser(currentUser);
  const isLockedRecord = Boolean(employeeToEdit && isEmployeeProfileLocked(employeeToEdit));
  const [overrideReason, setOverrideReason] = useState('');
  const [activeTab, setActiveTab] = useState<'personal' | 'assignment' | 'contact' | 'bank'>('personal');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setOverrideReason('');
  }, [isOpen, employeeToEdit?.id]);
  const [photoBusy, setPhotoBusy] = useState(false);
  const [photoError, setPhotoError] = useState<string | null>(null);
  const photoInputRef = useRef<HTMLInputElement | null>(null);

  const [formData, setFormData] = useState({
    // Controlled Employee ID
    employeeId: '',
    
    // Personal Details
    firstName: '',
    middleName: '',
    lastName: '',
    fullName: '',
    fatherName: '',
    gender: 'Male' as 'Male' | 'Female' | 'Other',
    dateOfBirth: '',
    maritalStatus: 'Single' as 'Single' | 'Married' | 'Divorced' | 'Widowed',
    nationality: 'Pakistani',
    bloodGroup: 'B+',
    religion: 'Islam',
    personalEmail: '',
    officialEmail: '',
    mobileNumber: '',
    alternateMobileNumber: '',
    profilePhotoUrl: '',
    joiningDate: new Date().toISOString().split('T')[0],
    confirmationDate: '',
    lastWorkingDate: '',

    // Organizational Assignment
    companyId: selectedCompanyId || (companies[0]?.id || ''),
    locationId: '',
    departmentId: '',
    sectionId: '',
    designationId: '',
    positionId: '',
    gradeId: '',
    costCentreId: '',
    shiftId: '',
    employmentTypeId: '',
    employeeCategoryId: '',
    reportingToEmployeeId: '',
    employmentStatus: 'PROBATION' as EmploymentStatusType,
    status: 'ACTIVE' as 'ACTIVE' | 'INACTIVE',
    isOvertimeEligible: false,

    // Initial Address
    addressLine1: '',
    addressLine2: '',
    city: '',
    province: '',
    postalCode: '',
    addressType: 'Current',

    // Initial Emergency Contact
    emergencyContactName: '',
    emergencyRelationship: 'Next of Kin',
    emergencyMobile: '',

    // Initial Identity Document (CNIC)
    cnicNumber: '',
    cnicIssueDate: '',
    cnicExpiryDate: '',

    // Initial Bank & Disbursement Details
    salaryPaymentMethod: 'ONLINE_TRANSFER' as 'ONLINE_TRANSFER' | 'CASH' | 'CROSS_CHEQUE',
    bankName: '',
    branchName: '',
    accountTitle: '',
    accountNumber: '',
    iban: '',

    // Statutory Tax
    ntn: '',
    taxStatus: 'Filer',

    // Attendance & Punch permissions
    webInAllowed: true,
    webOutAllowed: true,
    mobileInAllowed: false,
    mobileOutAllowed: false,
    attendanceMachineId: '',
  });

  const [fetchedManagers, setFetchedManagers] = useState<Employee[]>([]);
  const [banksList, setBanksList] = useState<{ id: string; bankName: string; bankCode: string; shortName?: string | null }[]>([]);
  const [demographics, setDemographics] = useState<{
    religions: { id: string; name: string; isDefault?: boolean }[];
    nationalities: { id: string; name: string; code?: string | null; isDefault?: boolean }[];
    provinces: { id: string; name: string; code?: string | null; isDefault?: boolean }[];
    cities: { id: string; name: string; code?: string | null; provinceName?: string | null; isDefault?: boolean }[];
  }>({
    religions: [],
    nationalities: [],
    provinces: [],
    cities: [],
  });

  // Fetch full unfiltered employee directory, standardized banks, and demographics lookups
  useEffect(() => {
    if (!isOpen) return;
    authFetch('/api/employees?format=array')
      .then((res) => (res.ok ? res.json() : []))
      .then((data) => {
        const list = Array.isArray(data) ? data : data?.employees || [];
        if (list.length > 0) setFetchedManagers(list);
      })
      .catch(() => {});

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
  }, [isOpen]);

  const managerOptions = React.useMemo(() => {
    const byId = new Map<string, Employee>();
    [...allEmployees, ...fetchedManagers].forEach((emp) => {
      if (emp?.id) byId.set(emp.id, emp);
    });
    return Array.from(byId.values())
      .filter((e) => (!employeeToEdit || e.id !== employeeToEdit.id) && !isEmployeeProfileLocked(e))
      .sort((a, b) => (a.fullName || '').localeCompare(b.fullName || ''));
  }, [allEmployees, fetchedManagers, employeeToEdit]);

  // Fetch next ID on create mode
  const fetchNextId = async () => {
    try {
      const res = await authFetch('/api/employees/next-id');
      if (res.ok) {
        const data = await res.json();
        setFormData((prev) => ({ ...prev, employeeId: data.nextId }));
      }
    } catch (e) {
      console.error('Failed to get next ID:', e);
    }
  };

  useEffect(() => {
    if (isOpen) {
      setError(null);
      setPhotoError(null);
      setActiveTab('personal');
      if (employeeToEdit) {
        setFormData({
          employeeId: employeeToEdit.employeeId || '',
          firstName: employeeToEdit.firstName || '',
          middleName: '',
          lastName: employeeToEdit.lastName || '',
          fullName: employeeToEdit.fullName || '',
          fatherName: employeeToEdit.fatherName || '',
          gender: employeeToEdit.gender || 'Male',
          dateOfBirth: employeeToEdit.dateOfBirth || '',
          maritalStatus: employeeToEdit.maritalStatus || 'Single',
          nationality: employeeToEdit.nationality || 'Pakistani',
          bloodGroup: employeeToEdit.bloodGroup || '',
          religion: employeeToEdit.religion || '',
          personalEmail: employeeToEdit.personalEmail || '',
          officialEmail: employeeToEdit.officialEmail || '',
          mobileNumber: employeeToEdit.mobileNumber || '',
          alternateMobileNumber: employeeToEdit.alternateMobileNumber || '',
          profilePhotoUrl: employeeToEdit.profilePhotoUrl || '',
          joiningDate: employeeToEdit.joiningDate || new Date().toISOString().split('T')[0],
          confirmationDate: employeeToEdit.confirmationDate || '',
          lastWorkingDate: employeeToEdit.lastWorkingDate || '',

          companyId: employeeToEdit.companyId || selectedCompanyId || companies[0]?.id || '',
          locationId: employeeToEdit.locationId || '',
          departmentId: employeeToEdit.departmentId || '',
          sectionId: employeeToEdit.sectionId || '',
          designationId: employeeToEdit.designationId || '',
          positionId: employeeToEdit.positionId || '',
          gradeId: employeeToEdit.gradeId || '',
          costCentreId: employeeToEdit.costCentreId || '',
          shiftId: employeeToEdit.shiftId || '',
          employmentTypeId: employeeToEdit.employmentTypeId || '',
          employeeCategoryId: employeeToEdit.employeeCategoryId || '',
          reportingToEmployeeId: employeeToEdit.reportingToEmployeeId || '',
          employmentStatus: employeeToEdit.employmentStatus || 'PROBATION',
          status: (employeeToEdit.status === 'INACTIVE' ? 'INACTIVE' : 'ACTIVE') as 'ACTIVE' | 'INACTIVE',
          isOvertimeEligible: Boolean(employeeToEdit.isOvertimeEligible),
          webInAllowed: employeeToEdit.webInAllowed !== undefined ? Boolean(employeeToEdit.webInAllowed) : true,
          webOutAllowed: employeeToEdit.webOutAllowed !== undefined ? Boolean(employeeToEdit.webOutAllowed) : true,
          mobileInAllowed: employeeToEdit.mobileInAllowed !== undefined ? Boolean(employeeToEdit.mobileInAllowed) : false,
          mobileOutAllowed: employeeToEdit.mobileOutAllowed !== undefined ? Boolean(employeeToEdit.mobileOutAllowed) : false,
          attendanceMachineId: (employeeToEdit as any)?.attendanceMachineId || '',

          addressLine1: '',
          addressLine2: '',
          city: '',
          province: '',
          postalCode: '',
          addressType: 'Current',
          emergencyContactName: '',
          emergencyRelationship: 'Next of Kin',
          emergencyMobile: '',
          cnicNumber: (employeeToEdit as any)?.cnic || (employeeToEdit as any)?.cnicNumber || '',
          cnicIssueDate: '',
          cnicExpiryDate: '',
          salaryPaymentMethod: (employeeToEdit.salaryPaymentMethod as any) || 'ONLINE_TRANSFER',
          bankName: '',
          branchName: '',
          accountTitle: '',
          accountNumber: '',
          iban: '',
          ntn: '',
          taxStatus: 'Filer',
        });

        // Fetch full employee details including addresses, CNIC, bank accounts, and reporting line manager
        if (employeeToEdit.id) {
          authFetch(`/api/employees/${employeeToEdit.id}`)
            .then((res) => (res.ok ? res.json() : null))
            .then((prof) => {
              if (prof) {
                const primaryAddr = prof.addresses?.find((a: any) => a.isCurrent) || prof.addresses?.[0];
                const primaryBank = prof.bankAccounts?.find((b: any) => b.isPrimary) || prof.bankAccounts?.[0];
                const primaryEmg = prof.emergencyContacts?.find((e: any) => e.isPrimary) || prof.emergencyContacts?.[0];
                const cnicDoc = prof.identityDocuments?.find((d: any) => d.documentType === 'CNIC') || prof.identityDocuments?.[0];

                setFormData((prev) => ({
                  ...prev,
                  reportingToEmployeeId: prof.reportingToEmployeeId || prev.reportingToEmployeeId,
                  addressLine1: primaryAddr?.addressLine1 || prev.addressLine1,
                  addressLine2: primaryAddr?.addressLine2 || prev.addressLine2,
                  city: primaryAddr?.city || prev.city,
                  province: primaryAddr?.province || prev.province,
                  postalCode: primaryAddr?.postalCode || prev.postalCode,
                  addressType: primaryAddr?.addressType || prev.addressType,
                  emergencyContactName: primaryEmg?.contactName || prev.emergencyContactName,
                  emergencyRelationship: primaryEmg?.relationship || prev.emergencyRelationship,
                  emergencyMobile: primaryEmg?.mobile || prev.emergencyMobile,
                  cnicNumber: cnicDoc?.documentNumber || prev.cnicNumber,
                  cnicIssueDate: cnicDoc?.issueDate || prev.cnicIssueDate,
                  cnicExpiryDate: cnicDoc?.expiryDate || prev.cnicExpiryDate,
                  bankName: primaryBank?.bankName || prev.bankName,
                  branchName: primaryBank?.branchName || prev.branchName,
                  accountTitle: primaryBank?.accountTitle || prev.accountTitle,
                  accountNumber: primaryBank?.accountNumber || prev.accountNumber,
                  iban: primaryBank?.iban || prev.iban,
                  salaryPaymentMethod: (primaryBank?.paymentMethod || prof.salaryPaymentMethod || prev.salaryPaymentMethod) as any,
                  ntn: prof.taxInformation?.ntn || prev.ntn,
                  taxStatus: prof.taxInformation?.taxStatus || prev.taxStatus,
                }));
              }
            })
            .catch((e) => console.warn('Could not pre-load employee secondary profile:', e));
        }
      } else {
        const defaultCompanyId = selectedCompanyId || companies[0]?.id || '';
        const defaultLoc = locations.find((l) => !l.companyId || l.companyId === defaultCompanyId);
        const defaultDept = departments.find((d) => !d.companyId || d.companyId === defaultCompanyId);
        const defaultDesig = designations.find((d) => !d.companyId || d.companyId === defaultCompanyId);

        setFormData((prev) => ({
          ...prev,
          companyId: defaultCompanyId,
          locationId: defaultLoc?.id || '',
          departmentId: defaultDept?.id || '',
          designationId: defaultDesig?.id || '',
          firstName: '',
          middleName: '',
          lastName: '',
          fullName: '',
          fatherName: '',
          gender: 'Male',
          dateOfBirth: '1995-01-01',
          mobileNumber: '',
          salaryPaymentMethod: 'ONLINE_TRANSFER',
          joiningDate: new Date().toISOString().split('T')[0],
          lastWorkingDate: '',
          isOvertimeEligible: false,
          webInAllowed: true,
          webOutAllowed: true,
          mobileInAllowed: false,
          mobileOutAllowed: false,
          attendanceMachineId: '',
          profilePhotoUrl: '',
        }));

        fetchNextId();
      }
    }
  }, [isOpen, employeeToEdit, selectedCompanyId]);

  // Keep full name updated
  const handleNameChange = (field: 'firstName' | 'lastName', val: string) => {
    setFormData((prev) => {
      const updated = { ...prev, [field]: val };
      const f = (field === 'firstName' ? val : prev.firstName).trim();
      const rawL = (field === 'lastName' ? val : prev.lastName) || '';
      const l = rawL.trim();
      const hasLastName = l && l !== '.';
      const full = [f, hasLastName ? l : null].filter(Boolean).join(' ');
      return { ...updated, fullName: full };
    });
  };

  const filteredLocations = locations.filter((l) => !formData.companyId || !l.companyId || l.companyId === formData.companyId);
  const filteredDepartments = departments.filter((d) => !formData.companyId || !d.companyId || d.companyId === formData.companyId);
  const filteredSections = sections.filter((s) => (!formData.departmentId || s.departmentId === formData.departmentId) && (!formData.companyId || !s.companyId || s.companyId === formData.companyId));
  const filteredDesignations = designations.filter((d) => !formData.companyId || !d.companyId || d.companyId === formData.companyId);
  const filteredPositions = positions.filter((p) => !formData.companyId || !p.companyId || p.companyId === formData.companyId);
  const filteredGrades = grades.filter((g) => !formData.companyId || !g.companyId || g.companyId === formData.companyId);

  const handlePhotoFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      setPhotoBusy(true);
      setPhotoError(null);
      const dataUrl = await processProfilePhotoFile(file);
      setFormData((prev) => ({ ...prev, profilePhotoUrl: dataUrl }));
    } catch (err: any) {
      setPhotoError(err?.message || 'Failed to load photo.');
    } finally {
      setPhotoBusy(false);
    }
  };

  const handleRemovePhoto = () => {
    setPhotoError(null);
    setFormData((prev) => ({ ...prev, profilePhotoUrl: '' }));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    if (!formData.firstName.trim() || !formData.fatherName.trim()) {
      setError('First Name and Father Name are required.');
      setActiveTab('personal');
      return;
    }
    if (!formData.mobileNumber.trim()) {
      setError('Mobile Number is required.');
      setActiveTab('personal');
      return;
    }
    const targetCompanyId = formData.companyId || selectedCompanyId || companies[0]?.id || '';
    if (!targetCompanyId || !formData.locationId || !formData.departmentId || !formData.designationId) {
      setError('Company, Location, Department, and Designation are required.');
      setActiveTab('assignment');
      return;
    }

    const cleanLast = (formData.lastName || '').trim();
    const finalLastName = !cleanLast || cleanLast === '.' ? ' ' : formData.lastName;
    const finalFullName =
      formData.fullName && formData.fullName.trim() !== '.' && !formData.fullName.endsWith(' .')
        ? formData.fullName.trim()
        : [formData.firstName.trim(), cleanLast && cleanLast !== '.' ? cleanLast : null]
            .filter(Boolean)
            .join(' ');

    if (isLockedRecord) {
      if (!isSuperAdmin) {
        setError('This employee profile is inactive/separated and locked as read-only.');
        return;
      }
      if (overrideReason.trim().length < 5) {
        setError('Please enter a mandatory SUPER_ADMIN override reason (at least 5 characters) to save corrections.');
        return;
      }
    }

    const { salaryPaymentMethod: _unusedPayMethod, ...restFormData } = formData;
    const payload = {
      ...restFormData,
      middleName: null,
      lastName: finalLastName,
      fullName: finalFullName,
      companyId: targetCompanyId,
      sectionId: formData.sectionId || null,
      positionId: formData.positionId || null,
      gradeId: formData.gradeId || null,
      costCentreId: formData.costCentreId || null,
      shiftId: formData.shiftId || null,
      employmentTypeId: formData.employmentTypeId || null,
      employeeCategoryId: formData.employeeCategoryId || null,
      reportingToEmployeeId: formData.reportingToEmployeeId || null,
      ...(isLockedRecord ? { overrideReason: overrideReason.trim() } : {}),
    };

    try {
      setIsSubmitting(true);
      setError(null);
      await onSave(payload);
      onClose();
    } catch (err: any) {
      setError(err.message || 'Failed to save employee');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title={employeeToEdit ? `Edit Employee: ${employeeToEdit.fullName}` : 'Onboard New Employee'}
      subtitle={
        employeeToEdit
          ? `Modify core record for ${employeeToEdit.employeeId}`
          : 'Create central employee record with initial organizational assignment and credentials'
      }
      maxWidth="3xl"
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        {error && (
          <div className="p-3 bg-red-50 border border-red-200 rounded-lg flex items-center gap-2 text-sm text-red-700">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        {isLockedRecord && (
          <div
            className={`p-3.5 rounded-xl border text-xs space-y-2 ${
              isSuperAdmin
                ? 'bg-amber-50 border-amber-300 text-amber-900'
                : 'bg-slate-100 border-slate-300 text-slate-700'
            }`}
          >
            <div className="flex items-start gap-2 font-bold">
              <Lock className="w-4 h-4 shrink-0 mt-0.5" />
              <span>
                {isSuperAdmin
                  ? 'SUPER_ADMIN Audited Override Required (Inactive / Separated Profile)'
                  : 'Profile Locked — Read-Only (Inactive / Separated)'}
              </span>
            </div>
            {isSuperAdmin ? (
              <div className="space-y-1.5">
                <p className="text-[11px] text-amber-800">
                  Enter a mandatory reason for correcting this archived record (e.g., fixing a typo in Last Working Date or CNIC). This edit will be permanently recorded in the Audit Trail.
                </p>
                <input
                  type="text"
                  value={overrideReason}
                  onChange={(e) => setOverrideReason(e.target.value)}
                  placeholder="Mandatory correction reason (min 5 characters)..."
                  className="w-full px-3 py-2 text-xs bg-white border border-amber-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-amber-500 text-slate-900"
                />
              </div>
            ) : (
              <p className="text-[11px]">
                Only a SUPER_ADMIN can make audited corrections or rehire this employee.
              </p>
            )}
          </div>
        )}

        {/* Tab Headers */}
        <div className="flex flex-wrap border-b border-slate-200 gap-x-1 gap-y-1">
          <button
            type="button"
            onClick={() => setActiveTab('personal')}
            className={`flex items-center gap-1.5 py-2.5 px-3 text-[11px] font-semibold uppercase tracking-wider border-b-2 transition-colors whitespace-nowrap ${
              activeTab === 'personal'
                ? 'border-indigo-600 text-indigo-600'
                : 'border-transparent text-slate-500 hover:text-slate-700'
            }`}
          >
            <User className="w-3.5 h-3.5" />
            <span>1. Personal & Identity</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('assignment')}
            className={`flex items-center gap-1.5 py-2.5 px-3 text-[11px] font-semibold uppercase tracking-wider border-b-2 transition-colors whitespace-nowrap ${
              activeTab === 'assignment'
                ? 'border-indigo-600 text-indigo-600'
                : 'border-transparent text-slate-500 hover:text-slate-700'
            }`}
          >
            <Building2 className="w-3.5 h-3.5" />
            <span>2. Placement & Role</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('contact')}
            className={`flex items-center gap-1.5 py-2.5 px-3 text-[11px] font-semibold uppercase tracking-wider border-b-2 transition-colors whitespace-nowrap ${
              activeTab === 'contact'
                ? 'border-indigo-600 text-indigo-600'
                : 'border-transparent text-slate-500 hover:text-slate-700'
            }`}
          >
            <Phone className="w-3.5 h-3.5" />
            <span>3. Address & Emergency</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('bank')}
            className={`flex items-center gap-1.5 py-2.5 px-3 text-[11px] font-semibold uppercase tracking-wider border-b-2 transition-colors whitespace-nowrap ${
              activeTab === 'bank'
                ? 'border-indigo-600 text-indigo-600'
                : 'border-transparent text-slate-500 hover:text-slate-700'
            }`}
          >
            <CreditCard className="w-3.5 h-3.5" />
            <span>4. Bank & Tax</span>
          </button>
        </div>

        {/* TAB 1: PERSONAL & IDENTITY */}
        {activeTab === 'personal' && (
          <div className="space-y-4 pt-1">
            {/* Employee Photograph & Controlled Employee ID side-by-side */}
            <div className="grid grid-cols-1 md:grid-cols-12 gap-3 items-stretch">
              {/* Employee Profile Photo Uploader */}
              <div className="md:col-span-7 bg-white p-3 rounded-lg border border-slate-200 flex items-center justify-between gap-3 min-w-0">
                <div className="flex items-center gap-3 min-w-0">
                  <EmployeeAvatar
                    src={formData.profilePhotoUrl}
                    firstName={formData.firstName}
                    lastName={formData.lastName}
                    fullName={formData.fullName}
                    className="w-14 h-14 rounded-full bg-indigo-50 border-2 border-indigo-200 text-indigo-700 text-base font-bold shadow-xs shrink-0"
                  />
                  <div className="min-w-0">
                    <label className="block text-xs font-semibold uppercase tracking-wider text-slate-700 mb-0.5">
                      Employee Photograph
                    </label>
                    <p className="text-[11px] text-slate-500 leading-snug">
                      JPG, PNG, or WebP. Auto-resized for profile &amp; PDF exports.
                    </p>
                    {photoError && (
                      <p className="text-[11px] font-medium text-rose-600 mt-1 flex items-center gap-1">
                        <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                        <span>{photoError}</span>
                      </p>
                    )}
                  </div>
                </div>
                <div className="flex flex-col gap-1.5 shrink-0">
                  <input
                    ref={photoInputRef}
                    type="file"
                    accept={ACCEPT_PHOTO_INPUT}
                    onChange={handlePhotoFileChange}
                    className="hidden"
                  />
                  <button
                    type="button"
                    disabled={photoBusy}
                    onClick={() => photoInputRef.current?.click()}
                    className="inline-flex items-center justify-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-indigo-600 hover:bg-indigo-700 disabled:opacity-60 rounded-lg transition-colors cursor-pointer whitespace-nowrap"
                  >
                    {photoBusy ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Camera className="w-3.5 h-3.5" />}
                    <span>{formData.profilePhotoUrl ? 'Change' : 'Upload Photo'}</span>
                  </button>
                  {formData.profilePhotoUrl && (
                    <button
                      type="button"
                      disabled={photoBusy}
                      onClick={handleRemovePhoto}
                      className="inline-flex items-center justify-center gap-1 px-2.5 py-1 text-[11px] font-semibold text-rose-700 bg-rose-50 hover:bg-rose-100 border border-rose-200 rounded-lg transition-colors cursor-pointer whitespace-nowrap"
                      title="Remove employee photo"
                    >
                      <Trash2 className="w-3 h-3" />
                      <span>Remove</span>
                    </button>
                  )}
                </div>
              </div>

              {/* Controlled Employee ID bar */}
              <div className="md:col-span-5 bg-slate-50 p-3 rounded-lg border border-slate-200 flex flex-col justify-center gap-2 min-w-0">
                <div>
                  <label className="block text-xs font-semibold uppercase tracking-wider text-slate-700 mb-0.5">
                    Controlled Employee ID *
                  </label>
                  <p className="text-[11px] text-slate-500 leading-snug">
                    Unique enterprise code. Locked after creation.
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <input
                    type="text"
                    value={formData.employeeId}
                    onChange={(e) => setFormData({ ...formData, employeeId: e.target.value.toUpperCase() })}
                    disabled={Boolean(employeeToEdit)}
                    placeholder="EMP-0001"
                    className="flex-1 min-w-0 px-3 py-1.5 text-sm font-mono font-semibold bg-white border border-slate-300 rounded-lg uppercase text-indigo-900 disabled:bg-slate-100"
                    required
                  />
                  {!employeeToEdit && (
                    <button
                      type="button"
                      onClick={fetchNextId}
                      className="p-2 text-xs text-indigo-600 hover:bg-indigo-50 rounded border border-indigo-200 transition-colors shrink-0"
                      title="Generate next sequential ID"
                    >
                      <Sparkles className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold uppercase tracking-wider text-slate-600 mb-1">
                  First Name *
                </label>
                <input
                  type="text"
                  value={formData.firstName}
                  onChange={(e) => handleNameChange('firstName', e.target.value)}
                  placeholder="e.g. Zaheer"
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500"
                  required
                />
              </div>

              <div>
                <label className="block text-xs font-semibold uppercase tracking-wider text-slate-600 mb-1">
                  Last / Family Name
                </label>
                <input
                  type="text"
                  value={formData.lastName}
                  onChange={(e) => handleNameChange('lastName', e.target.value)}
                  placeholder="e.g. Khan"
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold uppercase tracking-wider text-slate-600 mb-1">
                  Full Name (Display) *
                </label>
                <input
                  type="text"
                  value={formData.fullName}
                  onChange={(e) => setFormData({ ...formData, fullName: e.target.value })}
                  placeholder="Auto-generated or custom formatted"
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500 bg-slate-50"
                  required
                />
              </div>

              <div>
                <label className="block text-xs font-semibold uppercase tracking-wider text-slate-600 mb-1">
                  Father's / Guardian's Name *
                </label>
                <input
                  type="text"
                  value={formData.fatherName}
                  onChange={(e) => setFormData({ ...formData, fatherName: e.target.value })}
                  placeholder="e.g. Muhammad Tariq Khan"
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500"
                  required
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
              <div>
                <label className="block text-xs font-semibold uppercase tracking-wider text-slate-600 mb-1">
                  Gender *
                </label>
                <select
                  value={formData.gender}
                  onChange={(e) => setFormData({ ...formData, gender: e.target.value as any })}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500 bg-white"
                  required
                >
                  <option value="Male">Male</option>
                  <option value="Female">Female</option>
                  <option value="Other">Other</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold uppercase tracking-wider text-slate-600 mb-1">
                  Date of Birth *
                </label>
                <input
                  type="date"
                  value={formData.dateOfBirth}
                  onChange={(e) => setFormData({ ...formData, dateOfBirth: e.target.value })}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500"
                  required
                />
              </div>

              <div>
                <label className="block text-xs font-semibold uppercase tracking-wider text-slate-600 mb-1">
                  Marital Status
                </label>
                <select
                  value={formData.maritalStatus}
                  onChange={(e) => setFormData({ ...formData, maritalStatus: e.target.value as any })}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500 bg-white"
                >
                  <option value="Single">Single</option>
                  <option value="Married">Married</option>
                  <option value="Divorced">Divorced</option>
                  <option value="Widowed">Widowed</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold uppercase tracking-wider text-slate-600 mb-1">
                  Blood Group
                </label>
                <select
                  value={formData.bloodGroup}
                  onChange={(e) => setFormData({ ...formData, bloodGroup: e.target.value })}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500 bg-white"
                >
                  <option value="">Unknown</option>
                  <option value="A+">A+</option>
                  <option value="A-">A-</option>
                  <option value="B+">B+</option>
                  <option value="B-">B-</option>
                  <option value="AB+">AB+</option>
                  <option value="AB-">AB-</option>
                  <option value="O+">O+</option>
                  <option value="O-">O-</option>
                </select>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="block text-xs font-semibold uppercase tracking-wider text-slate-600 mb-1">
                  Nationality *
                </label>
                <select
                  value={formData.nationality}
                  onChange={(e) => setFormData({ ...formData, nationality: e.target.value })}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500 bg-white"
                >
                  <option value="">-- Select Nationality --</option>
                  {demographics.nationalities.map((n) => (
                    <option key={n.id} value={n.name}>
                      {n.name} {n.code ? `(${n.code})` : ''}
                    </option>
                  ))}
                  {formData.nationality &&
                    !demographics.nationalities.some(
                      (n) => n.name.toLowerCase() === formData.nationality.toLowerCase()
                    ) && (
                      <option value={formData.nationality}>{formData.nationality} (Current on Profile)</option>
                    )}
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold uppercase tracking-wider text-slate-600 mb-1">
                  Religion *
                </label>
                <select
                  value={formData.religion}
                  onChange={(e) => setFormData({ ...formData, religion: e.target.value })}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500 bg-white"
                >
                  <option value="">-- Select Religion --</option>
                  {demographics.religions.map((r) => (
                    <option key={r.id} value={r.name}>
                      {r.name}
                    </option>
                  ))}
                  {formData.religion &&
                    !demographics.religions.some(
                      (r) => r.name.toLowerCase() === formData.religion.toLowerCase()
                    ) && (
                      <option value={formData.religion}>{formData.religion} (Current on Profile)</option>
                    )}
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold uppercase tracking-wider text-slate-600 mb-1">
                  CNIC / National Identity No.
                </label>
                <input
                  type="text"
                  value={formData.cnicNumber}
                  onChange={(e) => setFormData({ ...formData, cnicNumber: e.target.value })}
                  placeholder="42101-1234567-1"
                  className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold uppercase tracking-wider text-slate-600 mb-1">
                  Primary Mobile Number *
                </label>
                <input
                  type="text"
                  value={formData.mobileNumber}
                  onChange={(e) => setFormData({ ...formData, mobileNumber: e.target.value })}
                  placeholder="+92 300 1234567"
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500"
                  required
                />
              </div>

              <div>
                <label className="block text-xs font-semibold uppercase tracking-wider text-slate-600 mb-1">
                  Alternate Mobile / WhatsApp
                </label>
                <input
                  type="text"
                  value={formData.alternateMobileNumber}
                  onChange={(e) => setFormData({ ...formData, alternateMobileNumber: e.target.value })}
                  placeholder="+92 321 7654321"
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold uppercase tracking-wider text-slate-600 mb-1">
                  Personal Email
                </label>
                <input
                  type="email"
                  value={formData.personalEmail}
                  onChange={(e) => setFormData({ ...formData, personalEmail: e.target.value })}
                  placeholder="name@personal.com"
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold uppercase tracking-wider text-slate-600 mb-1">
                  Official Work Email
                </label>
                <input
                  type="email"
                  value={formData.officialEmail}
                  onChange={(e) => setFormData({ ...formData, officialEmail: e.target.value })}
                  placeholder="name@company.com"
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500"
                />
              </div>
            </div>
          </div>
        )}

        {/* TAB 2: PLACEMENT & ROLE */}
        {activeTab === 'assignment' && (
          <div className="space-y-4 pt-1">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold uppercase tracking-wider text-slate-600 mb-1">
                  Company / Legal Entity *
                </label>
                <select
                  value={formData.companyId}
                  onChange={(e) => setFormData({ ...formData, companyId: e.target.value })}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500 bg-white"
                  required
                >
                  {companies.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.companyName}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold uppercase tracking-wider text-slate-600 mb-1">
                  Location / Plant *
                </label>
                <select
                  value={formData.locationId}
                  onChange={(e) => setFormData({ ...formData, locationId: e.target.value })}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500 bg-white"
                  required
                >
                  <option value="">Select Location</option>
                  {filteredLocations.map((l) => (
                    <option key={l.id} value={l.id}>
                      {l.locationName}
                    </option>
                  ))}
                  {formData.locationId && !filteredLocations.some((l) => l.id === formData.locationId) && (
                    <option key={formData.locationId} value={formData.locationId}>
                      {locations.find((l) => l.id === formData.locationId)?.locationName || 'Current Location'}
                    </option>
                  )}
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold uppercase tracking-wider text-slate-600 mb-1">
                  Department *
                </label>
                <select
                  value={formData.departmentId}
                  onChange={(e) => setFormData({ ...formData, departmentId: e.target.value, sectionId: '' })}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500 bg-white"
                  required
                >
                  <option value="">Select Department</option>
                  {filteredDepartments.map((d) => (
                    <option key={d.id} value={d.id}>
                      {d.departmentName}
                    </option>
                  ))}
                  {formData.departmentId && !filteredDepartments.some((d) => d.id === formData.departmentId) && (
                    <option key={formData.departmentId} value={formData.departmentId}>
                      {departments.find((d) => d.id === formData.departmentId)?.departmentName || 'Current Department'}
                    </option>
                  )}
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold uppercase tracking-wider text-slate-600 mb-1">
                  Section / Sub-Department
                </label>
                <select
                  value={formData.sectionId}
                  onChange={(e) => setFormData({ ...formData, sectionId: e.target.value })}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500 bg-white"
                >
                  <option value="">None / General</option>
                  {filteredSections.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.sectionName}
                    </option>
                  ))}
                  {formData.sectionId && !filteredSections.some((s) => s.id === formData.sectionId) && (
                    <option key={formData.sectionId} value={formData.sectionId}>
                      {sections.find((s) => s.id === formData.sectionId)?.sectionName || 'Current Section'}
                    </option>
                  )}
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold uppercase tracking-wider text-slate-600 mb-1">
                  Designation *
                </label>
                <select
                  value={formData.designationId}
                  onChange={(e) => setFormData({ ...formData, designationId: e.target.value })}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500 bg-white"
                  required
                >
                  <option value="">Select Designation</option>
                  {filteredDesignations.map((d) => (
                    <option key={d.id} value={d.id}>
                      {d.designationName}
                    </option>
                  ))}
                  {formData.designationId && !filteredDesignations.some((d) => d.id === formData.designationId) && (
                    <option key={formData.designationId} value={formData.designationId}>
                      {designations.find((d) => d.id === formData.designationId)?.designationName || 'Current Designation'}
                    </option>
                  )}
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold uppercase tracking-wider text-slate-600 mb-1">
                  Job Position (Headcount Slot)
                </label>
                <select
                  value={formData.positionId}
                  onChange={(e) => setFormData({ ...formData, positionId: e.target.value })}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500 bg-white"
                >
                  <option value="">None / Unassigned</option>
                  {filteredPositions.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.positionTitle}
                    </option>
                  ))}
                  {formData.positionId && !filteredPositions.some((p) => p.id === formData.positionId) && (
                    <option key={formData.positionId} value={formData.positionId}>
                      {positions.find((p) => p.id === formData.positionId)?.positionTitle || 'Current Position'}
                    </option>
                  )}
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold uppercase tracking-wider text-slate-600 mb-1">
                  Grade & Level
                </label>
                <select
                  value={formData.gradeId}
                  onChange={(e) => setFormData({ ...formData, gradeId: e.target.value })}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500 bg-white"
                >
                  <option value="">Select Grade</option>
                  {filteredGrades.map((g) => (
                    <option key={g.id} value={g.id}>
                      {g.gradeName}
                    </option>
                  ))}
                  {formData.gradeId && !filteredGrades.some((g) => g.id === formData.gradeId) && (
                    <option key={formData.gradeId} value={formData.gradeId}>
                      {grades.find((g) => g.id === formData.gradeId)?.gradeName || 'Current Grade'}
                    </option>
                  )}
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold uppercase tracking-wider text-slate-600 mb-1">
                  Reporting Line Manager
                </label>
                <EmployeeSearchSelect
                  employees={[
                    ...managerOptions,
                    ...fetchedManagers.filter((m) => !managerOptions.some((o) => o.id === m.id)),
                  ]}
                  value={formData.reportingToEmployeeId}
                  onChange={(val) => setFormData({ ...formData, reportingToEmployeeId: val })}
                  placeholder="Search manager by ID or name..."
                  emptyLabel="None / Direct to Board"
                  allowClear
                />
              </div>

              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="block text-xs font-semibold uppercase tracking-wider text-slate-600">
                    Employment Type
                  </label>
                  {onNavigateToEmploymentTypes && (
                    <button
                      type="button"
                      onClick={() => {
                        onClose();
                        onNavigateToEmploymentTypes();
                      }}
                      className="text-[11px] font-semibold text-indigo-600 hover:text-indigo-800 hover:underline"
                    >
                      Manage →
                    </button>
                  )}
                </div>
                <select
                  value={formData.employmentTypeId}
                  onChange={(e) => setFormData({ ...formData, employmentTypeId: e.target.value })}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500 bg-white"
                >
                  <option value="">Select Employment Type</option>
                  {employmentTypes.map((et) => (
                    <option key={et.id} value={et.id}>
                      {et.typeName}
                    </option>
                  ))}
                </select>
                {employmentTypes.length === 0 && (
                  <p className="text-[11px] text-amber-700 mt-1">
                    No employment types configured yet.{' '}
                    {onNavigateToEmploymentTypes ? (
                      <button
                        type="button"
                        onClick={() => {
                          onClose();
                          onNavigateToEmploymentTypes();
                        }}
                        className="font-semibold underline hover:text-amber-900"
                      >
                        Add Employment Types
                      </button>
                    ) : (
                      'Add them under Employment Types Master.'
                    )}
                  </p>
                )}
              </div>

              <div>
                <label className="block text-xs font-semibold uppercase tracking-wider text-slate-600 mb-1">
                  Employee Category
                </label>
                <select
                  value={formData.employeeCategoryId}
                  onChange={(e) => setFormData({ ...formData, employeeCategoryId: e.target.value })}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500 bg-white"
                >
                  <option value="">Select Category</option>
                  {categories.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.categoryName}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold uppercase tracking-wider text-slate-600 mb-1">
                  Assigned Shift
                </label>
                <select
                  value={formData.shiftId}
                  onChange={(e) => setFormData({ ...formData, shiftId: e.target.value })}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500 bg-white"
                >
                  <option value="">Select Shift</option>
                  {shifts.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.shiftName} ({s.startTime} - {s.endTime})
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold uppercase tracking-wider text-slate-600 mb-1">
                  Cost Centre
                </label>
                <select
                  value={formData.costCentreId}
                  onChange={(e) => setFormData({ ...formData, costCentreId: e.target.value })}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500 bg-white"
                >
                  <option value="">Select Cost Centre</option>
                  {costCentres.map((cc) => (
                    <option key={cc.id} value={cc.id}>
                      {cc.costCentreName}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-2 border-t border-slate-200">
              <div>
                <label className="block text-xs font-semibold uppercase tracking-wider text-slate-600 mb-1">
                  Joining Date *
                </label>
                <input
                  type="date"
                  value={formData.joiningDate}
                  onChange={(e) => setFormData({ ...formData, joiningDate: e.target.value })}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500"
                  required
                />
              </div>

              <div>
                <label className="block text-xs font-semibold uppercase tracking-wider text-slate-600 mb-1">
                  Exit Date
                </label>
                <input
                  type="date"
                  value={formData.lastWorkingDate}
                  onChange={(e) => setFormData({ ...formData, lastWorkingDate: e.target.value })}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold uppercase tracking-wider text-slate-600 mb-1">
                  Employment Status
                </label>
                <select
                  value={formData.employmentStatus}
                  onChange={(e) => {
                    const nextEmpStatus = e.target.value as any;
                    const isSeparated = ['INACTIVE', 'RESIGNED', 'TERMINATED', 'DISMISSED', 'RETIRED', 'CONTRACT_EXPIRED', 'DECEASED', 'FORMER_EMPLOYEE'].includes(nextEmpStatus);
                    setFormData({
                      ...formData,
                      employmentStatus: nextEmpStatus,
                      status: isSeparated ? 'INACTIVE' : 'ACTIVE',
                    });
                  }}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500 bg-white"
                >
                  <option value="PROBATION">Probation</option>
                  <option value="CONFIRMED">Confirmed</option>
                  <option value="ACTIVE">Active</option>
                  <option value="NOTICE_PERIOD">Notice Period</option>
                  <option value="SUSPENDED">Suspended</option>
                  <option value="RESIGNED">Resigned</option>
                  <option value="TERMINATED">Terminated</option>
                  <option value="DISMISSED">Dismissed</option>
                  <option value="RETIRED">Retired</option>
                  <option value="CONTRACT_EXPIRED">Contract Expired</option>
                  <option value="DECEASED">Deceased</option>
                  <option value="FORMER_EMPLOYEE">Former Employee</option>
                  <option value="INACTIVE">Inactive</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold uppercase tracking-wider text-slate-600 mb-1">
                  Confirmation Date
                </label>
                <input
                  type="date"
                  value={formData.confirmationDate}
                  onChange={(e) => setFormData({ ...formData, confirmationDate: e.target.value })}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500"
                />
              </div>
            </div>

            {/* Overtime Entitlement Option */}
            <div className="p-3.5 bg-slate-50 border border-slate-200 rounded-xl flex items-center justify-between gap-4 mt-2">
              <div className="flex items-center gap-2.5">
                <Clock className="w-5 h-5 text-indigo-600 shrink-0" />
                <div className="flex items-center gap-2">
                  <label htmlFor="isOvertimeEligible" className="text-xs font-bold text-slate-900 cursor-pointer">
                    Overtime Entitled
                  </label>
                  <span className={`text-[10px] px-2 py-0.5 rounded-full font-bold uppercase tracking-wider ${
                    formData.isOvertimeEligible ? 'bg-emerald-100 text-emerald-800' : 'bg-slate-200 text-slate-700'
                  }`}>
                    {formData.isOvertimeEligible ? 'Entitled' : 'Not Entitled'}
                  </span>
                </div>
              </div>
              <label className="relative inline-flex items-center cursor-pointer shrink-0">
                <input
                  id="isOvertimeEligible"
                  type="checkbox"
                  checked={formData.isOvertimeEligible}
                  onChange={(e) => setFormData({ ...formData, isOvertimeEligible: e.target.checked })}
                  className="sr-only peer"
                />
                <div className="w-11 h-6 bg-slate-200 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-slate-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-indigo-600"></div>
              </label>
            </div>

            {/* Attendance & Punch Permissions (Web Browser & Mobile GPS) */}
            <div className="p-4 bg-slate-50 border border-slate-200 rounded-xl space-y-3 mt-3">
              <div className="flex items-center justify-between border-b border-slate-200 pb-2">
                <div className="flex items-center gap-2">
                  <Globe className="w-4 h-4 text-indigo-600" />
                  <h4 className="text-xs font-bold uppercase tracking-wider text-slate-800">
                    Attendance & Punch Rules (Web In / Web Out / Mobile)
                  </h4>
                </div>
                <span className="text-[10px] text-slate-400 font-medium">Punch Authorization Policy</span>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
                {/* Web In Allowed */}
                <div className="flex items-center justify-between p-3 bg-white border border-slate-200 rounded-xl shadow-2xs">
                  <div className="flex items-center gap-2">
                    <label htmlFor="webInAllowed" className="text-xs font-bold text-slate-900 cursor-pointer">
                      Web Check-In Allowed
                    </label>
                    <span className={`text-[10px] px-2 py-0.5 rounded-full font-bold uppercase tracking-wider ${
                      formData.webInAllowed ? 'bg-emerald-100 text-emerald-800' : 'bg-rose-100 text-rose-800'
                    }`}>
                      {formData.webInAllowed ? 'Allowed' : 'Blocked'}
                    </span>
                  </div>
                  <label className="relative inline-flex items-center cursor-pointer shrink-0 ml-2">
                    <input
                      id="webInAllowed"
                      type="checkbox"
                      checked={formData.webInAllowed}
                      onChange={(e) => setFormData({ ...formData, webInAllowed: e.target.checked })}
                      className="sr-only peer"
                    />
                    <div className="w-10 h-5 bg-slate-200 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-slate-300 after:border after:rounded-full after:h-4 after:w-4 after:transition-all peer-checked:bg-emerald-600"></div>
                  </label>
                </div>

                {/* Web Out Allowed */}
                <div className="flex items-center justify-between p-3 bg-white border border-slate-200 rounded-xl shadow-2xs">
                  <div className="flex items-center gap-2">
                    <label htmlFor="webOutAllowed" className="text-xs font-bold text-slate-900 cursor-pointer">
                      Web Check-Out Allowed
                    </label>
                    <span className={`text-[10px] px-2 py-0.5 rounded-full font-bold uppercase tracking-wider ${
                      formData.webOutAllowed ? 'bg-emerald-100 text-emerald-800' : 'bg-rose-100 text-rose-800'
                    }`}>
                      {formData.webOutAllowed ? 'Allowed' : 'Blocked'}
                    </span>
                  </div>
                  <label className="relative inline-flex items-center cursor-pointer shrink-0 ml-2">
                    <input
                      id="webOutAllowed"
                      type="checkbox"
                      checked={formData.webOutAllowed}
                      onChange={(e) => setFormData({ ...formData, webOutAllowed: e.target.checked })}
                      className="sr-only peer"
                    />
                    <div className="w-10 h-5 bg-slate-200 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-slate-300 after:border after:rounded-full after:h-4 after:w-4 after:transition-all peer-checked:bg-emerald-600"></div>
                  </label>
                </div>

                {/* Mobile GPS Punch Allowed */}
                <div className="flex items-center justify-between p-3 bg-white border border-slate-200 rounded-xl shadow-2xs">
                  <div className="flex items-center gap-2">
                    <label htmlFor="mobileInAllowed" className="text-xs font-bold text-slate-900 cursor-pointer">
                      Mobile GPS Punch Allowed
                    </label>
                    <span className={`text-[10px] px-2 py-0.5 rounded-full font-bold uppercase tracking-wider ${
                      formData.mobileInAllowed ? 'bg-emerald-100 text-emerald-800' : 'bg-slate-200 text-slate-700'
                    }`}>
                      {formData.mobileInAllowed ? 'Allowed' : 'Restricted'}
                    </span>
                  </div>
                  <label className="relative inline-flex items-center cursor-pointer shrink-0 ml-2">
                    <input
                      id="mobileInAllowed"
                      type="checkbox"
                      checked={formData.mobileInAllowed}
                      onChange={(e) => setFormData({ ...formData, mobileInAllowed: e.target.checked, mobileOutAllowed: e.target.checked })}
                      className="sr-only peer"
                    />
                    <div className="w-10 h-5 bg-slate-200 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-slate-300 after:border after:rounded-full after:h-4 after:w-4 after:transition-all peer-checked:bg-indigo-600"></div>
                  </label>
                </div>

                {/* Biometric Machine ID */}
                <div className="p-3 bg-white border border-slate-200 rounded-xl shadow-2xs">
                  <label htmlFor="attendanceMachineId" className="text-xs font-bold text-slate-900 block mb-1">
                    Biometric Machine / Device User ID
                  </label>
                  <input
                    id="attendanceMachineId"
                    type="text"
                    placeholder="e.g. 10029"
                    value={formData.attendanceMachineId}
                    onChange={(e) => setFormData({ ...formData, attendanceMachineId: e.target.value })}
                    className="w-full px-3 py-1.5 text-xs border border-slate-300 rounded-lg focus:ring-1 focus:ring-indigo-500 font-mono"
                  />
                  <span className="text-[10px] text-slate-400 mt-0.5 block">Used to pair hardware punches from ZKTeco/Hikvision</span>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* TAB 3: CONTACT & EMERGENCY */}
        {activeTab === 'contact' && (
          <div className="space-y-4 pt-1">
            <h4 className="text-xs font-semibold text-slate-700 uppercase tracking-wider flex items-center gap-1.5 border-b pb-1">
              <MapPin className="w-3.5 h-3.5 text-indigo-600" />
              <span>Primary Residential Address</span>
            </h4>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="sm:col-span-2">
                <label className="block text-xs font-semibold uppercase tracking-wider text-slate-600 mb-1">
                  Address Line 1
                </label>
                <input
                  type="text"
                  value={formData.addressLine1}
                  onChange={(e) => setFormData({ ...formData, addressLine1: e.target.value })}
                  placeholder="e.g. House # 14-B, Street 3, Block 6, PECHS"
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold uppercase tracking-wider text-slate-600 mb-1">
                  Province / State *
                </label>
                <select
                  value={formData.province}
                  onChange={(e) => setFormData({ ...formData, province: e.target.value })}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500 bg-white"
                >
                  <option value="">-- Select Province --</option>
                  {demographics.provinces.map((p) => (
                    <option key={p.id} value={p.name}>
                      {p.name}
                    </option>
                  ))}
                  {formData.province &&
                    !demographics.provinces.some(
                      (p) => p.name.toLowerCase() === formData.province.toLowerCase()
                    ) && (
                      <option value={formData.province}>{formData.province} (Current on Profile)</option>
                    )}
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold uppercase tracking-wider text-slate-600 mb-1">
                  City *
                </label>
                <select
                  value={formData.city}
                  onChange={(e) => {
                    const selectedCityName = e.target.value;
                    const matchedCity = demographics.cities.find(
                      (c) => c.name.toLowerCase() === selectedCityName.toLowerCase()
                    );
                    setFormData((prev) => ({
                      ...prev,
                      city: selectedCityName,
                      province: matchedCity?.provinceName || prev.province,
                    }));
                  }}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500 bg-white"
                >
                  <option value="">-- Select City --</option>
                  {(formData.province
                    ? demographics.cities.filter(
                        (c) =>
                          !c.provinceName ||
                          c.provinceName.toLowerCase() === formData.province.toLowerCase()
                      )
                    : demographics.cities
                  ).map((c) => (
                    <option key={c.id} value={c.name}>
                      {c.name} {c.provinceName ? `(${c.provinceName})` : ''}
                    </option>
                  ))}
                  {formData.city &&
                    !demographics.cities.some(
                      (c) => c.name.toLowerCase() === formData.city.toLowerCase()
                    ) && (
                      <option value={formData.city}>{formData.city} (Current on Profile)</option>
                    )}
                </select>
              </div>
            </div>

            <h4 className="text-xs font-semibold text-slate-700 uppercase tracking-wider flex items-center gap-1.5 border-b pb-1 pt-3">
              <Phone className="w-3.5 h-3.5 text-red-600" />
              <span>Primary Emergency Contact</span>
            </h4>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="block text-xs font-semibold uppercase tracking-wider text-slate-600 mb-1">
                  Emergency Contact Name
                </label>
                <input
                  type="text"
                  value={formData.emergencyContactName}
                  onChange={(e) => setFormData({ ...formData, emergencyContactName: e.target.value })}
                  placeholder="e.g. Fatima Khan"
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold uppercase tracking-wider text-slate-600 mb-1">
                  Relationship
                </label>
                <input
                  type="text"
                  value={formData.emergencyRelationship}
                  onChange={(e) => setFormData({ ...formData, emergencyRelationship: e.target.value })}
                  placeholder="e.g. Spouse / Father / Mother / Sibling"
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold uppercase tracking-wider text-slate-600 mb-1">
                  Emergency Phone Number
                </label>
                <input
                  type="text"
                  value={formData.emergencyMobile}
                  onChange={(e) => setFormData({ ...formData, emergencyMobile: e.target.value })}
                  placeholder="+92 333 1234567"
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500"
                />
              </div>
            </div>
          </div>
        )}

        {/* TAB 4: BANK & TAX */}
        {activeTab === 'bank' && (
          <div className="space-y-4 pt-1">
            <h4 className="text-xs font-semibold text-slate-700 uppercase tracking-wider flex items-center gap-1.5 border-b pb-1 pt-1">
              <CreditCard className="w-3.5 h-3.5 text-emerald-600" />
              <span>Salary Bank Account (Direct Deposit)</span>
            </h4>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold uppercase tracking-wider text-slate-600 mb-1">
                  Bank Name
                </label>
                <select
                  value={formData.bankName}
                  onChange={(e) => setFormData({ ...formData, bankName: e.target.value })}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500 bg-white"
                >
                  <option value="">-- Select Standardized Bank --</option>
                  {formData.bankName && !banksList.some((b) => b.bankName === formData.bankName) && (
                    <option value={formData.bankName}>
                      {formData.bankName} (Current on Profile)
                    </option>
                  )}
                  {banksList.map((b) => (
                    <option key={b.id} value={b.bankName}>
                      {b.bankName} {b.bankCode ? `(${b.bankCode})` : ''}
                    </option>
                  ))}
                </select>
                <span className="text-[10px] text-slate-400 mt-0.5 block">
                  Single controlled standard to prevent duplicate naming discrepancies.
                </span>
              </div>

              <div>
                <label className="block text-xs font-semibold uppercase tracking-wider text-slate-600 mb-1">
                  Branch Name & Code
                </label>
                <input
                  type="text"
                  value={formData.branchName}
                  onChange={(e) => setFormData({ ...formData, branchName: e.target.value })}
                  placeholder="e.g. Corporate Branch (0012)"
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold uppercase tracking-wider text-slate-600 mb-1">
                  Account Title
                </label>
                <input
                  type="text"
                  value={formData.accountTitle}
                  onChange={(e) => setFormData({ ...formData, accountTitle: e.target.value })}
                  placeholder="Exact name on bank record"
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold uppercase tracking-wider text-slate-600 mb-1">
                  Account Number
                </label>
                <input
                  type="text"
                  value={formData.accountNumber}
                  onChange={(e) => setFormData({ ...formData, accountNumber: e.target.value })}
                  placeholder="14-digit standard account number"
                  className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500"
                />
              </div>

              <div className="sm:col-span-2">
                <label className="block text-xs font-semibold uppercase tracking-wider text-slate-600 mb-1">
                  IBAN (International Bank Account Number)
                </label>
                <input
                  type="text"
                  value={formData.iban}
                  onChange={(e) => setFormData({ ...formData, iban: e.target.value.toUpperCase() })}
                  placeholder="PK36HABB0000001234567801"
                  className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500 uppercase"
                />
              </div>
            </div>

            <h4 className="text-xs font-semibold text-slate-700 uppercase tracking-wider flex items-center gap-1.5 border-b pb-1 pt-3">
              <FileText className="w-3.5 h-3.5 text-blue-600" />
              <span>Tax & Statutory Filings</span>
            </h4>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold uppercase tracking-wider text-slate-600 mb-1">
                  National Tax Number (NTN)
                </label>
                <input
                  type="text"
                  value={formData.ntn}
                  onChange={(e) => setFormData({ ...formData, ntn: e.target.value })}
                  placeholder="1234567-8"
                  className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold uppercase tracking-wider text-slate-600 mb-1">
                  FBR Tax Status
                </label>
                <select
                  value={formData.taxStatus}
                  onChange={(e) => setFormData({ ...formData, taxStatus: e.target.value })}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500 bg-white"
                >
                  <option value="Filer">Active Filer (Standard withholding rates)</option>
                  <option value="Non-Filer">Non-Filer (Double withholding penalty)</option>
                  <option value="Exempt">Statutory Tax Exempt</option>
                </select>
              </div>
            </div>
          </div>
        )}

        {/* Footer actions */}
        <div className="flex justify-between items-center pt-3 border-t border-slate-200">
          <div className="flex gap-1.5">
            {activeTab !== 'personal' && (
              <button
                type="button"
                onClick={() => {
                  if (activeTab === 'assignment') setActiveTab('personal');
                  if (activeTab === 'contact') setActiveTab('assignment');
                  if (activeTab === 'bank') setActiveTab('contact');
                }}
                className="px-3 py-1.5 text-xs text-slate-600 hover:bg-slate-100 rounded border border-slate-300"
              >
                Previous Step
              </button>
            )}
            {activeTab !== 'bank' && (
              <button
                type="button"
                onClick={() => {
                  if (activeTab === 'personal') setActiveTab('assignment');
                  if (activeTab === 'assignment') setActiveTab('contact');
                  if (activeTab === 'contact') setActiveTab('bank');
                }}
                className="px-3 py-1.5 text-xs text-indigo-600 hover:bg-indigo-50 rounded border border-indigo-200 font-medium"
              >
                Next Step
              </button>
            )}
          </div>

          <div className="flex gap-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-sm font-medium text-slate-600 hover:text-slate-800 hover:bg-slate-100 rounded-lg transition-colors"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={isSubmitting || (isLockedRecord && !isSuperAdmin)}
              className="flex items-center gap-2 px-5 py-2 text-sm font-medium text-white bg-indigo-600 hover:bg-indigo-700 rounded-lg transition-colors shadow-sm disabled:opacity-50"
            >
              <CheckCircle2 className="w-4 h-4" />
              <span>
                {isSubmitting
                  ? 'Saving...'
                  : isLockedRecord && isSuperAdmin
                  ? 'Save Audited Correction'
                  : employeeToEdit
                  ? 'Save Changes'
                  : 'Complete Onboarding'}
              </span>
            </button>
          </div>
        </div>
      </form>
    </Modal>
  );
};
