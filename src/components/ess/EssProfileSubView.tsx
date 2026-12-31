import React, { useState } from 'react';
import {
  User,
  Mail,
  Phone,
  MapPin,
  Building,
  Calendar,
  Briefcase,
  ShieldCheck,
  CreditCard,
  Heart,
  Clock,
  Edit3,
  CheckCircle2,
  AlertCircle,
  FileText,
  X,
  Send,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext.tsx';
import { useEss } from './EssContext.tsx';
import { formatDate } from '../../utils/dateUtils.ts';
import { formatStatusLabel } from '../../utils/uiLabels.ts';

export const EssProfileSubView: React.FC = () => {
  const { authFetch } = useAuth();
  const { currentEmployee, selectedEmployeeId, refreshProfile, language } = useEss();
  const [activeTab, setActiveTab] = useState<'personal' | 'employment' | 'statutory' | 'bank' | 'attendance'>('personal');
  const [isUpdateModalOpen, setIsUpdateModalOpen] = useState(false);
  const [updateField, setUpdateField] = useState('mobileNumber');
  const [requestedValue, setRequestedValue] = useState('');
  const [reason, setReason] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; message: string } | null>(null);

  const isUrdu = language === 'ur';

  const fieldOptions = [
    { value: 'mobileNumber', label: 'Mobile Number', current: currentEmployee?.mobileNumber },
    { value: 'personalEmail', label: 'Personal Email', current: currentEmployee?.personalEmail },
    { value: 'maritalStatus', label: 'Marital Status', current: currentEmployee?.maritalStatus },
    { value: 'residentialAddress', label: 'Residential Address', current: currentEmployee?.residentialAddress },
    { value: 'emergencyContact', label: 'Emergency Contact Phone', current: currentEmployee?.emergencyContact },
    { value: 'bankAccount', label: 'Bank Account Number', current: currentEmployee?.bankDetails?.accountNumber },
  ];

  const handleOpenUpdate = (fieldKey: string) => {
    setUpdateField(fieldKey);
    const match = fieldOptions.find((f) => f.value === fieldKey);
    setRequestedValue(match?.current || '');
    setReason('');
    setIsUpdateModalOpen(true);
  };

  const handleSubmitUpdate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!requestedValue.trim() || !reason.trim()) {
      setFeedback({ type: 'error', message: 'Please provide both requested value and a reason.' });
      return;
    }

    try {
      setSubmitting(true);
      setFeedback(null);
      const selectedOption = fieldOptions.find((f) => f.value === updateField);

      const res = await authFetch('/api/ess/profile-change-requests', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(selectedEmployeeId ? { 'x-ess-employee-id': selectedEmployeeId } : {}),
        },
        body: JSON.stringify({
          fieldName: updateField,
          fieldLabel: selectedOption?.label || updateField,
          requestedValue,
          reason,
        }),
      });

      if (res.ok) {
        setFeedback({
          type: 'success',
          message: 'Update request submitted to HR Operations for approval. You can track its status in Requests.',
        });
        setTimeout(() => {
          setIsUpdateModalOpen(false);
          setFeedback(null);
        }, 3000);
      } else {
        const err = await res.json();
        setFeedback({ type: 'error', message: err.error || 'Failed to submit update request.' });
      }
    } catch (err: any) {
      setFeedback({ type: 'error', message: err.message || 'Network error' });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Profile Header Card */}
      <div className="bg-white rounded-2xl border border-slate-200 p-6 shadow-xs flex flex-col md:flex-row md:items-center justify-between gap-6">
        <div className="flex items-center gap-5">
          <div className="w-20 h-20 rounded-2xl bg-gradient-to-tr from-indigo-600 to-sky-500 text-white font-black text-3xl flex items-center justify-center shadow-md">
            {currentEmployee?.firstName?.charAt(0) || 'E'}
          </div>
          <div>
            <div className="flex items-center gap-2.5 flex-wrap">
              <h2 className="text-xl font-bold text-slate-900">{currentEmployee?.fullName}</h2>
              <span className="px-2.5 py-0.5 rounded-full text-xs font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200">
                {formatStatusLabel(currentEmployee?.status || 'ACTIVE')}
              </span>
              <span className="px-2.5 py-0.5 rounded-full text-xs font-semibold bg-indigo-50 text-indigo-700 border border-indigo-200">
                {currentEmployee?.employeeId}
              </span>
            </div>
            <p className="text-sm text-slate-600 mt-1">
              {currentEmployee?.designationName} • {currentEmployee?.departmentName} • {currentEmployee?.companyName}
            </p>
            <p className="text-xs text-slate-400 mt-1 flex items-center gap-3 flex-wrap">
              <span className="flex items-center gap-1">
                <MapPin className="w-3 h-3 text-slate-400" />
                {currentEmployee?.locationName}
              </span>
              <span>•</span>
              <span className="flex items-center gap-1">
                <Clock className="w-3 h-3 text-slate-400" />
                Shift: {currentEmployee?.shiftName} ({currentEmployee?.shiftTimings})
              </span>
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={() => handleOpenUpdate('mobileNumber')}
          className="px-4 py-2.5 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl text-xs font-semibold shadow-xs transition-colors flex items-center justify-center gap-2 cursor-pointer self-start md:self-center"
        >
          <Edit3 className="w-3.5 h-3.5" />
          <span>{isUrdu ? 'معلومات کی تبدیلی کی درخواست' : 'Request Profile Update'}</span>
        </button>
      </div>

      {/* Navigation Tabs */}
      <div className="flex border-b border-slate-200 overflow-x-auto gap-2">
        <button
          onClick={() => setActiveTab('personal')}
          className={`px-4 py-2.5 text-xs font-semibold border-b-2 transition-colors cursor-pointer flex items-center gap-2 whitespace-nowrap ${
            activeTab === 'personal'
              ? 'border-indigo-600 text-indigo-600'
              : 'border-transparent text-slate-500 hover:text-slate-900'
          }`}
        >
          <User className="w-4 h-4" />
          <span>Personal Details</span>
        </button>
        <button
          onClick={() => setActiveTab('employment')}
          className={`px-4 py-2.5 text-xs font-semibold border-b-2 transition-colors cursor-pointer flex items-center gap-2 whitespace-nowrap ${
            activeTab === 'employment'
              ? 'border-indigo-600 text-indigo-600'
              : 'border-transparent text-slate-500 hover:text-slate-900'
          }`}
        >
          <Briefcase className="w-4 h-4" />
          <span>Employment & Hierarchy</span>
        </button>
        <button
          onClick={() => setActiveTab('statutory')}
          className={`px-4 py-2.5 text-xs font-semibold border-b-2 transition-colors cursor-pointer flex items-center gap-2 whitespace-nowrap ${
            activeTab === 'statutory'
              ? 'border-indigo-600 text-indigo-600'
              : 'border-transparent text-slate-500 hover:text-slate-900'
          }`}
        >
          <ShieldCheck className="w-4 h-4" />
          <span>Statutory & CNIC</span>
        </button>
        <button
          onClick={() => setActiveTab('bank')}
          className={`px-4 py-2.5 text-xs font-semibold border-b-2 transition-colors cursor-pointer flex items-center gap-2 whitespace-nowrap ${
            activeTab === 'bank'
              ? 'border-indigo-600 text-indigo-600'
              : 'border-transparent text-slate-500 hover:text-slate-900'
          }`}
        >
          <CreditCard className="w-4 h-4" />
          <span>Bank & Salary Account</span>
        </button>
        <button
          onClick={() => setActiveTab('attendance')}
          className={`px-4 py-2.5 text-xs font-semibold border-b-2 transition-colors cursor-pointer flex items-center gap-2 whitespace-nowrap ${
            activeTab === 'attendance'
              ? 'border-indigo-600 text-indigo-600'
              : 'border-transparent text-slate-500 hover:text-slate-900'
          }`}
        >
          <Clock className="w-4 h-4" />
          <span>Punch & Geofence Rules</span>
        </button>
      </div>

      {/* Tab Contents */}
      <div className="bg-white rounded-2xl border border-slate-200 p-6 shadow-xs">
        {activeTab === 'personal' && (
          <div className="space-y-6">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <h3 className="text-sm font-bold text-slate-900">Personal Information</h3>
              <span className="text-xs text-slate-400">Read-Only Official Master Records</span>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
              <div>
                <label className="text-xs text-slate-400 block">Full Name</label>
                <div className="text-sm font-semibold text-slate-900 mt-1">{currentEmployee?.fullName}</div>
              </div>
              <div>
                <label className="text-xs text-slate-400 block">Date of Birth</label>
                <div className="text-sm font-semibold text-slate-900 mt-1">{currentEmployee?.dateOfBirth ? formatDate(currentEmployee.dateOfBirth) : '01-01-1990'}</div>
              </div>
              <div>
                <label className="text-xs text-slate-400 block">Gender</label>
                <div className="text-sm font-semibold text-slate-900 mt-1">{currentEmployee?.gender || 'Male'}</div>
              </div>
              <div>
                <label className="text-xs text-slate-400 block">Marital Status</label>
                <div className="text-sm font-semibold text-slate-900 mt-1 flex items-center justify-between">
                  <span>{currentEmployee?.maritalStatus || 'Married'}</span>
                  <button
                    onClick={() => handleOpenUpdate('maritalStatus')}
                    className="text-indigo-600 hover:text-indigo-700 text-xs font-medium cursor-pointer"
                  >
                    Update
                  </button>
                </div>
              </div>
              <div>
                <label className="text-xs text-slate-400 block">Blood Group</label>
                <div className="text-sm font-semibold text-slate-900 mt-1">{currentEmployee?.bloodGroup || 'B+'}</div>
              </div>
              <div>
                <label className="text-xs text-slate-400 block">Official Email</label>
                <div className="text-sm font-semibold text-slate-900 mt-1">{currentEmployee?.officialEmail || 'Not specified'}</div>
              </div>
              <div>
                <label className="text-xs text-slate-400 block">Personal Email</label>
                <div className="text-sm font-semibold text-slate-900 mt-1 flex items-center justify-between">
                  <span>{currentEmployee?.personalEmail || 'Not specified'}</span>
                  <button
                    onClick={() => handleOpenUpdate('personalEmail')}
                    className="text-indigo-600 hover:text-indigo-700 text-xs font-medium cursor-pointer"
                  >
                    Update
                  </button>
                </div>
              </div>
              <div>
                <label className="text-xs text-slate-400 block">Mobile Number</label>
                <div className="text-sm font-semibold text-slate-900 mt-1 flex items-center justify-between">
                  <span>{currentEmployee?.mobileNumber || '+92 300 1234567'}</span>
                  <button
                    onClick={() => handleOpenUpdate('mobileNumber')}
                    className="text-indigo-600 hover:text-indigo-700 text-xs font-medium cursor-pointer"
                  >
                    Update
                  </button>
                </div>
              </div>
              <div>
                <label className="text-xs text-slate-400 block">Emergency Contact</label>
                <div className="text-sm font-semibold text-slate-900 mt-1 flex items-center justify-between">
                  <span>{currentEmployee?.emergencyContact || '+92 321 9876543'}</span>
                  <button
                    onClick={() => handleOpenUpdate('emergencyContact')}
                    className="text-indigo-600 hover:text-indigo-700 text-xs font-medium cursor-pointer"
                  >
                    Update
                  </button>
                </div>
              </div>
              <div className="md:col-span-2 lg:col-span-3">
                <label className="text-xs text-slate-400 block">Residential Address</label>
                <div className="text-sm font-semibold text-slate-900 mt-1 flex items-center justify-between">
                  <span>{currentEmployee?.residentialAddress || 'Gulshan-e-Iqbal, Karachi, Pakistan'}</span>
                  <button
                    onClick={() => handleOpenUpdate('residentialAddress')}
                    className="text-indigo-600 hover:text-indigo-700 text-xs font-medium cursor-pointer"
                  >
                    Update
                  </button>
                </div>
              </div>
            </div>
          </div>
        )}

        {activeTab === 'employment' && (
          <div className="space-y-6">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <h3 className="text-sm font-bold text-slate-900">Employment Details & Reporting Hierarchy</h3>
              <span className="text-xs text-slate-400">Authoritative HR Assignment</span>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
              <div>
                <label className="text-xs text-slate-400 block">Legal Entity / Company</label>
                <div className="text-sm font-semibold text-slate-900 mt-1">{currentEmployee?.companyName}</div>
              </div>
              <div>
                <label className="text-xs text-slate-400 block">Location / Factory Plant</label>
                <div className="text-sm font-semibold text-slate-900 mt-1">{currentEmployee?.locationName}</div>
              </div>
              <div>
                <label className="text-xs text-slate-400 block">Department</label>
                <div className="text-sm font-semibold text-slate-900 mt-1">{currentEmployee?.departmentName}</div>
              </div>
              <div>
                <label className="text-xs text-slate-400 block">Designation</label>
                <div className="text-sm font-semibold text-slate-900 mt-1">{currentEmployee?.designationName}</div>
              </div>
              <div>
                <label className="text-xs text-slate-400 block">Grade / Level</label>
                <div className="text-sm font-semibold text-slate-900 mt-1">{currentEmployee?.gradeName}</div>
              </div>
              <div>
                <label className="text-xs text-slate-400 block">Reporting Manager</label>
                <div className="text-sm font-semibold text-slate-900 mt-1 text-indigo-700">{currentEmployee?.reportingManager}</div>
              </div>
              <div>
                <label className="text-xs text-slate-400 block">Date of Joining</label>
                <div className="text-sm font-semibold text-slate-900 mt-1">{currentEmployee?.joiningDate ? formatDate(currentEmployee.joiningDate) : '01-01-2023'}</div>
              </div>
              <div>
                <label className="text-xs text-slate-400 block">Confirmation Status</label>
                <div className="text-sm font-semibold text-slate-900 mt-1">Confirmed</div>
              </div>
              <div>
                <label className="text-xs text-slate-400 block">Employment Type</label>
                <div className="text-sm font-semibold text-slate-900 mt-1">{currentEmployee?.employmentType || 'Permanent / Full Time'}</div>
              </div>
            </div>
          </div>
        )}

        {activeTab === 'statutory' && (
          <div className="space-y-6">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <h3 className="text-sm font-bold text-slate-900">Statutory Registrations & National Identity</h3>
              <span className="text-xs text-slate-400">Government Compliance</span>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
              <div>
                <label className="text-xs text-slate-400 block">CNIC Number</label>
                <div className="text-sm font-semibold text-slate-900 mt-1">{currentEmployee?.cnic || '42101-1234567-1'}</div>
              </div>
              <div>
                <label className="text-xs text-slate-400 block">CNIC Expiry Date</label>
                <div className="text-sm font-semibold text-slate-900 mt-1">{currentEmployee?.cnicExpiryDate ? formatDate(currentEmployee.cnicExpiryDate) : '12-12-2028'}</div>
              </div>
              <div>
                <label className="text-xs text-slate-400 block">EOBI Registration</label>
                <div className="text-sm font-semibold text-slate-900 mt-1">EOBI-KHI-894729</div>
              </div>
              <div>
                <label className="text-xs text-slate-400 block">PESSI / SESSI Number</label>
                <div className="text-sm font-semibold text-slate-900 mt-1">SESSI-782103</div>
              </div>
              <div>
                <label className="text-xs text-slate-400 block">National Tax Number (NTN)</label>
                <div className="text-sm font-semibold text-slate-900 mt-1">NTN-741920-1</div>
              </div>
              <div>
                <label className="text-xs text-slate-400 block">Statutory Compliance Status</label>
                <div className="text-sm font-semibold text-emerald-600 mt-1 flex items-center gap-1">
                  <CheckCircle2 className="w-4 h-4" />
                  <span>Fully Compliant & Verified</span>
                </div>
              </div>
            </div>
          </div>
        )}

        {activeTab === 'bank' && (
          <div className="space-y-6">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <h3 className="text-sm font-bold text-slate-900">Salary Bank Account Details</h3>
              <button
                onClick={() => handleOpenUpdate('bankAccount')}
                className="text-xs font-semibold text-indigo-600 hover:text-indigo-700 cursor-pointer"
              >
                Request Bank Update
              </button>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
              <div>
                <label className="text-xs text-slate-400 block">Bank Name</label>
                <div className="text-sm font-semibold text-slate-900 mt-1">{currentEmployee?.bankDetails?.bankName || 'Meezan Bank Limited'}</div>
              </div>
              <div>
                <label className="text-xs text-slate-400 block">Account Title</label>
                <div className="text-sm font-semibold text-slate-900 mt-1">{currentEmployee?.bankDetails?.accountTitle || currentEmployee?.fullName}</div>
              </div>
              <div>
                <label className="text-xs text-slate-400 block">Account Number</label>
                <div className="text-sm font-semibold text-slate-900 mt-1">{currentEmployee?.bankDetails?.accountNumber || '01020304050607'}</div>
              </div>
              <div>
                <label className="text-xs text-slate-400 block">IBAN Number</label>
                <div className="text-sm font-semibold text-slate-900 mt-1">{currentEmployee?.bankDetails?.iban || 'PK92MEZN0001020304050607'}</div>
              </div>
              <div>
                <label className="text-xs text-slate-400 block">Disbursement Mode</label>
                <div className="text-sm font-semibold text-slate-900 mt-1">Direct Bank Transfer / Batch</div>
              </div>
            </div>
          </div>
        )}

        {activeTab === 'attendance' && (
          <div className="space-y-6">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <h3 className="text-sm font-bold text-slate-900">Punch Permissions & Geofence Configuration</h3>
              <span className="text-xs text-slate-400">Security Policy</span>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              <div className="bg-slate-50 border border-slate-200 rounded-xl p-4 space-y-3">
                <h4 className="text-xs font-bold text-slate-800">Punch Permissions</h4>
                <div className="flex items-center justify-between text-xs">
                  <span className="text-slate-600">Web Browser Check-In Allowed:</span>
                  <span className="font-semibold text-emerald-600">
                    {currentEmployee?.attendancePermissions?.webInAllowed ? 'Yes (Authorized)' : 'No'}
                  </span>
                </div>
                <div className="flex items-center justify-between text-xs">
                  <span className="text-slate-600">Web Browser Check-Out Allowed:</span>
                  <span className="font-semibold text-emerald-600">
                    {currentEmployee?.attendancePermissions?.webOutAllowed ? 'Yes (Authorized)' : 'No'}
                  </span>
                </div>
                <div className="flex items-center justify-between text-xs">
                  <span className="text-slate-600">Mobile GPS Punch Allowed:</span>
                  <span className="font-semibold text-emerald-600">
                    {currentEmployee?.attendancePermissions?.mobileInAllowed ? 'Yes (Authorized)' : 'Restricted'}
                  </span>
                </div>
                <div className="flex items-center justify-between text-xs">
                  <span className="text-slate-600">Overtime Eligible:</span>
                  <span className="font-semibold text-indigo-600">
                    {currentEmployee?.attendancePermissions?.isOvertimeEligible ? 'Yes (Eligible)' : 'No'}
                  </span>
                </div>
              </div>

              <div className="bg-slate-50 border border-slate-200 rounded-xl p-4 space-y-3">
                <h4 className="text-xs font-bold text-slate-800">Plant Geofence Verification</h4>
                <div className="flex items-center justify-between text-xs">
                  <span className="text-slate-600">Assigned Plant:</span>
                  <span className="font-semibold text-slate-900">{currentEmployee?.locationName}</span>
                </div>
                <div className="flex items-center justify-between text-xs">
                  <span className="text-slate-600">Plant Coordinates:</span>
                  <span className="font-semibold text-slate-700">
                    {currentEmployee?.locationCoordinates?.latitude?.toFixed(4) || '24.8607'}° N,{' '}
                    {currentEmployee?.locationCoordinates?.longitude?.toFixed(4) || '67.0011'}° E
                  </span>
                </div>
                <div className="flex items-center justify-between text-xs">
                  <span className="text-slate-600">Allowed Geofence Radius:</span>
                  <span className="font-semibold text-indigo-600">
                    {currentEmployee?.locationCoordinates?.geofenceRadiusMeters || 500} meters
                  </span>
                </div>
                <div className="flex items-center justify-between text-xs">
                  <span className="text-slate-600">Assigned Shift Hours:</span>
                  <span className="font-semibold text-slate-900">
                    {currentEmployee?.shiftName} ({currentEmployee?.shiftTimings})
                  </span>
                </div>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Modal: Personal Information Update Request */}
      {isUpdateModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-lg w-full p-6 shadow-xl border border-slate-200 animate-in fade-in zoom-in-95">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <h3 className="text-base font-bold text-slate-900 flex items-center gap-2">
                <Edit3 className="w-4 h-4 text-indigo-600" />
                <span>Request Profile Information Update</span>
              </h3>
              <button
                onClick={() => setIsUpdateModalOpen(false)}
                className="text-slate-400 hover:text-slate-600 p-1 rounded-lg"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSubmitUpdate} className="space-y-4 mt-4">
              <div>
                <label className="text-xs font-semibold text-slate-700 block mb-1">Field to Update</label>
                <select
                  value={updateField}
                  onChange={(e) => {
                    setUpdateField(e.target.value);
                    const match = fieldOptions.find((f) => f.value === e.target.value);
                    setRequestedValue(match?.current || '');
                  }}
                  className="w-full text-xs px-3 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-indigo-500 bg-white"
                >
                  {fieldOptions.map((f) => (
                    <option key={f.value} value={f.value}>
                      {f.label}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="text-xs font-semibold text-slate-700 block mb-1">Current Value on Master</label>
                <input
                  type="text"
                  readOnly
                  value={fieldOptions.find((f) => f.value === updateField)?.current || 'N/A'}
                  className="w-full text-xs px-3 py-2 border border-slate-200 bg-slate-50 rounded-lg text-slate-500 cursor-not-allowed"
                />
              </div>

              <div>
                <label className="text-xs font-semibold text-slate-700 block mb-1">Requested New Value *</label>
                <input
                  type="text"
                  required
                  value={requestedValue}
                  onChange={(e) => setRequestedValue(e.target.value)}
                  placeholder="Enter the new requested value"
                  className="w-full text-xs px-3 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-indigo-500"
                />
              </div>

              <div>
                <label className="text-xs font-semibold text-slate-700 block mb-1">Reason for Change *</label>
                <textarea
                  required
                  rows={3}
                  value={reason}
                  onChange={(e) => setReason(e.target.value)}
                  placeholder="Please state why this information needs updating (e.g. Changed address, updated mobile number)..."
                  className="w-full text-xs px-3 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-indigo-500"
                />
              </div>

              {feedback && (
                <div
                  className={`p-3 rounded-lg text-xs font-medium flex items-center gap-2 ${
                    feedback.type === 'success'
                      ? 'bg-emerald-50 text-emerald-800 border border-emerald-200'
                      : 'bg-rose-50 text-rose-800 border border-rose-200'
                  }`}
                >
                  {feedback.type === 'success' ? <CheckCircle2 className="w-4 h-4 shrink-0" /> : <AlertCircle className="w-4 h-4 shrink-0" />}
                  <span>{feedback.message}</span>
                </div>
              )}

              <div className="pt-3 border-t border-slate-100 flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setIsUpdateModalOpen(false)}
                  className="px-4 py-2 border border-slate-300 hover:bg-slate-50 text-slate-700 rounded-lg text-xs font-semibold"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="px-4 py-2 bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 text-white rounded-lg text-xs font-semibold shadow-xs flex items-center gap-1.5"
                >
                  <Send className="w-3.5 h-3.5" />
                  <span>{submitting ? 'Submitting...' : 'Submit Request'}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
