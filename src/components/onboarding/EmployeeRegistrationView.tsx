import React, { useState, useEffect } from 'react';
import { useAuth } from '../../context/AuthContext.tsx';
import { useCompany } from '../../context/CompanyContext.tsx';
import { OnboardingRecord } from '../../types/onboarding.ts';
import { Modal } from '../common/Modal.tsx';
import { OnboardingDetailModal } from './OnboardingDetailModal.tsx';
import {
  UserCheck,
  CheckCircle2,
  AlertCircle,
  Building2,
  Briefcase,
  Calendar,
  Sparkles,
  ExternalLink,
  Search,
  ShieldCheck,
  CreditCard,
  Phone,
  Mail,
  MapPin,
} from 'lucide-react';

interface Props {
  onNavigateToEmployeeProfile?: (employeeId: string) => void;
}

export const EmployeeRegistrationView: React.FC<Props> = ({ onNavigateToEmployeeProfile }) => {
  const { authFetch } = useAuth();
  const { activeCompany } = useCompany();

  const [records, setRecords] = useState<OnboardingRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [selectedRecordId, setSelectedRecordId] = useState<string | null>(null);

  // Registration Form Modal
  const [registeringRecord, setRegisteringRecord] = useState<OnboardingRecord | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Form Fields
  const [officialEmail, setOfficialEmail] = useState('');
  const [personalEmail, setPersonalEmail] = useState('');
  const [gender, setGender] = useState('Male');
  const [dateOfBirth, setDateOfBirth] = useState('1995-01-01');
  const [maritalStatus, setMaritalStatus] = useState('Single');
  const [bloodGroup, setBloodGroup] = useState('O+');
  const [religion, setReligion] = useState('Islam');
  const [nationality, setNationality] = useState('Pakistani');
  const [probationMonths, setProbationMonths] = useState(3);
  const [bankName, setBankName] = useState('Habib Bank Limited (HBL)');
  const [banksList, setBanksList] = useState<{ id: string; bankName: string; bankCode: string; shortName?: string | null }[]>([]);
  const [demographics, setDemographics] = useState<{
    religions: { id: string; name: string; isDefault?: boolean }[];
    nationalities: { id: string; name: string; isDefault?: boolean }[];
    provinces: { id: string; name: string; isDefault?: boolean }[];
    cities: { id: string; name: string; provinceName?: string | null; isDefault?: boolean }[];
  }>({
    religions: [],
    nationalities: [],
    provinces: [],
    cities: [],
  });
  const [accountTitle, setAccountTitle] = useState('');
  const [accountNumber, setAccountNumber] = useState('');
  const [iban, setIban] = useState('');
  const [addressLine1, setAddressLine1] = useState('');
  const [city, setCity] = useState('Karachi');
  const [province, setProvince] = useState('Sindh');

  const fetchRecords = async () => {
    try {
      setLoading(true);
      const q = activeCompany ? `?companyId=${activeCompany.id}` : '';
      const res = await authFetch(`/api/onboarding/records${q}`);
      if (res.ok) {
        setRecords(await res.json());
      }
    } catch (err) {
      console.error('Error fetching records:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchRecords();
    authFetch('/api/banks')
      .then((res) => (res.ok ? res.json() : []))
      .then((data) => {
        if (Array.isArray(data) && data.length > 0) {
          setBanksList(data);
          const primary = data.find((b: any) => b.isPrimarySalaryBank);
          if (primary) setBankName(primary.bankName);
        }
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
          const defRel = data.religions?.find((r: any) => r.isDefault);
          if (defRel) setReligion(defRel.name);
          const defNat = data.nationalities?.find((n: any) => n.isDefault);
          if (defNat) setNationality(defNat.name);
          const defProv = data.provinces?.find((p: any) => p.isDefault);
          if (defProv) setProvince(defProv.name);
          const defCity = data.cities?.find((c: any) => c.isDefault);
          if (defCity) setCity(defCity.name);
        }
      })
      .catch(() => {});
  }, [activeCompany]);

  const openRegistrationModal = (rec: OnboardingRecord) => {
    setRegisteringRecord(rec);
    setErrorMsg(null);
    const cand = rec.candidate;
    const nameParts = (cand?.fullName || '').split(' ');
    const firstName = nameParts[0]?.toLowerCase() || 'employee';
    const lastName = nameParts[1]?.toLowerCase() || 'alpha';

    setOfficialEmail(`${firstName}.${lastName}@company.pk`);
    setPersonalEmail(cand?.email || '');
    setAccountTitle(cand?.fullName || '');
    setAddressLine1(cand?.city ? `${cand.city}, Pakistan` : 'Office / Residential Address');
    setCity(cand?.city || 'Karachi');
    setGender('Male');
    setDateOfBirth('1995-01-01');
    setMaritalStatus('Single');
    setBloodGroup('O+');
    setProbationMonths(3);
  };

  const handleRegisterEmployee = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!registeringRecord) return;
    setIsSubmitting(true);
    setErrorMsg(null);
    try {
      const res = await authFetch(`/api/onboarding/records/${registeringRecord.id}/register-employee`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          officialEmail,
          personalEmail,
          maritalStatus,
          bloodGroup,
          religion,
          nationality,
          dateOfBirth,
          gender,
          probationMonths,
          bankName,
          accountTitle,
          accountNumber,
          iban,
          addressLine1,
          city,
          province,
        }),
      });

      if (res.ok) {
        const result = await res.json();
        setRegisteringRecord(null);
        fetchRecords();
        if (result.employee?.id && onNavigateToEmployeeProfile) {
          if (window.confirm(`Successfully created ${result.employee.employeeId} in Employee Master! Do you want to view their profile now?`)) {
            onNavigateToEmployeeProfile(result.employee.id);
          }
        }
      } else {
        const err = await res.json();
        setErrorMsg(err.error || 'Failed to complete employee registration');
      }
    } catch (err: any) {
      setErrorMsg(err.message || 'Error communicating with server');
    } finally {
      setIsSubmitting(false);
    }
  };

  // Filter records that need registration (JOINED but employeeId is null) or already registered
  const pendingRegList = records.filter(
    (r) =>
      r.joiningStatus === 'JOINED' &&
      !r.employeeId &&
      (r.candidate?.fullName.toLowerCase().includes(search.toLowerCase()) ||
        r.onboardingNumber.toLowerCase().includes(search.toLowerCase()))
  );

  const registeredList = records.filter(
    (r) =>
      !!r.employeeId &&
      (r.candidate?.fullName.toLowerCase().includes(search.toLowerCase()) ||
        r.onboardingNumber.toLowerCase().includes(search.toLowerCase()) ||
        (r.employee?.employeeId && r.employee.employeeId.toLowerCase().includes(search.toLowerCase())))
  );

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-xs flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
        <div>
          <div className="flex items-center gap-2">
            <UserCheck className="w-5 h-5 text-emerald-600" />
            <h2 className="text-base font-bold text-slate-900">Employee Master Registration</h2>
          </div>
          <p className="text-xs text-slate-500 mt-1">
            Transform physically joined candidates into permanent/probationary Employee Master records with official sequential IDs (EMP-XXXX).
          </p>
        </div>

        <div className="flex items-center gap-2">
          <span className="text-xs font-semibold px-3 py-1.5 bg-emerald-50 text-emerald-800 rounded-lg border border-emerald-200">
            {pendingRegList.length} Awaiting Master Registration
          </span>
        </div>
      </div>

      {/* Search Bar */}
      <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-xs flex items-center gap-3">
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
          <input
            type="text"
            placeholder="Search by candidate name, onboarding ID, or assigned Employee ID..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="w-full pl-9 pr-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-xs focus:bg-white focus:outline-indigo-500"
          />
        </div>
      </div>

      {/* Section 1: Awaiting Registration */}
      <div className="space-y-3">
        <div className="flex items-center justify-between">
          <h3 className="text-xs font-bold text-slate-800 uppercase tracking-wider">
            1. Physically Joined Candidates Pending Master Registration ({pendingRegList.length})
          </h3>
          <span className="text-[11px] text-slate-500">
            Only physically confirmed joinings can be converted to employees.
          </span>
        </div>

        {loading ? (
          <div className="py-12 text-center text-slate-400 text-xs">Loading candidates...</div>
        ) : pendingRegList.length === 0 ? (
          <div className="p-6 text-center bg-slate-50 border border-dashed border-slate-200 rounded-xl text-xs text-slate-500">
            All physically reported candidates have been registered into the Employee Master.
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3.5">
            {pendingRegList.map((rec) => (
              <div
                key={rec.id}
                className="bg-white p-4 rounded-xl border border-emerald-200 shadow-xs flex flex-col justify-between space-y-3"
              >
                <div>
                  <div className="flex justify-between items-start">
                    <div>
                      <h4 className="font-bold text-slate-900 text-sm">{rec.candidate?.fullName}</h4>
                      <span className="font-mono text-[10px] text-indigo-700 font-semibold">
                        {rec.onboardingNumber}
                      </span>
                    </div>
                    <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-emerald-100 text-emerald-800">
                      Joined {rec.actualJoiningDate}
                    </span>
                  </div>

                  <div className="mt-2 text-xs text-slate-600 space-y-1">
                    <div>
                      <span className="text-slate-400">Position: </span>
                      <strong className="text-slate-800">{rec.designation?.designationName}</strong>
                    </div>
                    <div>
                      <span className="text-slate-400">Department: </span>
                      <span>{rec.department?.departmentName}</span>
                    </div>
                    <div>
                      <span className="text-slate-400">Location: </span>
                      <span>{rec.location?.locationName}</span>
                    </div>
                  </div>
                </div>

                <div className="pt-3 border-t border-slate-100 flex items-center justify-between">
                  <button
                    type="button"
                    onClick={() => setSelectedRecordId(rec.id)}
                    className="text-xs text-slate-500 hover:text-slate-800"
                  >
                    View Details
                  </button>

                  <button
                    type="button"
                    onClick={() => openRegistrationModal(rec)}
                    className="px-3.5 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg text-xs font-semibold flex items-center gap-1.5 shadow-xs"
                  >
                    <Sparkles className="w-3.5 h-3.5" />
                    <span>Register EMP-XXXX</span>
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Section 2: Recently Registered Employees */}
      <div className="space-y-3 pt-4 border-t border-slate-200">
        <h3 className="text-xs font-bold text-slate-800 uppercase tracking-wider">
          2. Registered Employees Converted from Onboarding ({registeredList.length})
        </h3>

        {registeredList.length === 0 ? (
          <div className="p-4 text-center text-slate-400 text-xs">No registered employees yet.</div>
        ) : (
          <div className="border border-slate-200 rounded-xl overflow-hidden bg-white">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 text-slate-600 text-[10px] uppercase border-b border-slate-200 font-semibold">
                <tr>
                  <th className="p-3">Employee ID</th>
                  <th className="p-3">Employee Name</th>
                  <th className="p-3">Designation & Department</th>
                  <th className="p-3">Joining Date</th>
                  <th className="p-3">Onboarding Ref</th>
                  <th className="p-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {registeredList.map((rec) => (
                  <tr key={rec.id} className="hover:bg-slate-50">
                    <td className="p-3 font-mono font-bold text-emerald-700">
                      {rec.employee?.employeeId}
                    </td>
                    <td className="p-3 font-bold text-slate-900">{rec.candidate?.fullName}</td>
                    <td className="p-3">
                      <div>{rec.designation?.designationName}</div>
                      <div className="text-[10px] text-slate-400">{rec.department?.departmentName}</div>
                    </td>
                    <td className="p-3 text-slate-700">{rec.actualJoiningDate || rec.expectedJoiningDate}</td>
                    <td className="p-3 font-mono text-[10px] text-indigo-700">{rec.onboardingNumber}</td>
                    <td className="p-3 text-right">
                      <button
                        type="button"
                        onClick={() => {
                          if (rec.employeeId && onNavigateToEmployeeProfile) {
                            onNavigateToEmployeeProfile(rec.employeeId);
                          }
                        }}
                        className="px-3 py-1 bg-indigo-50 hover:bg-indigo-100 text-indigo-700 rounded-lg text-xs font-semibold flex items-center gap-1 ml-auto"
                      >
                        <UserCheck className="w-3 h-3" />
                        <span>View Employee Profile</span>
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* REGISTRATION FORM MODAL */}
      <Modal
        isOpen={!!registeringRecord}
        onClose={() => setRegisteringRecord(null)}
        title="Register Employee Master (EMP-XXXX)"
        maxWidth="3xl"
      >
        {registeringRecord && (
          <form onSubmit={handleRegisterEmployee} className="space-y-4 text-xs">
            {errorMsg && (
              <div className="p-3 bg-rose-50 border border-rose-200 text-rose-700 rounded-lg flex items-center gap-2">
                <AlertCircle className="w-4 h-4 shrink-0 text-rose-500" />
                <span>{errorMsg}</span>
              </div>
            )}

            <div className="p-3.5 bg-linear-to-r from-emerald-50 to-teal-50 border border-emerald-200 rounded-xl text-emerald-950 flex items-start gap-2.5">
              <Sparkles className="w-4 h-4 text-emerald-700 shrink-0 mt-0.5" />
              <div className="leading-relaxed">
                <strong>Employee Master Conversion:</strong> This generates the next controlled employee sequential ID (e.g. <code>EMP-0004</code>), creates active assignment, and links this candidate profile permanently into the Single Source of Truth Employee Master.
              </div>
            </div>

            {/* Candidate summary */}
            <div className="p-3 bg-slate-50 border border-slate-200 rounded-lg grid grid-cols-2 md:grid-cols-4 gap-2 text-slate-600">
              <div>
                <span className="text-slate-400 block text-[10px]">Candidate:</span>
                <strong className="text-slate-900">{registeringRecord.candidate?.fullName}</strong>
              </div>
              <div>
                <span className="text-slate-400 block text-[10px]">Role:</span>
                <span className="font-semibold text-slate-800">{registeringRecord.designation?.designationName}</span>
              </div>
              <div>
                <span className="text-slate-400 block text-[10px]">Department:</span>
                <span>{registeringRecord.department?.departmentName}</span>
              </div>
              <div>
                <span className="text-slate-400 block text-[10px]">Joining Date:</span>
                <strong className="text-emerald-700">
                  {registeringRecord.actualJoiningDate || registeringRecord.expectedJoiningDate}
                </strong>
              </div>
            </div>

            {/* Form Sections */}
            <div className="space-y-3">
              <h4 className="font-bold text-slate-800 uppercase tracking-wider text-[11px]">
                A. Official Profile & Email Setup
              </h4>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Company Official Email *</label>
                  <input
                    type="email"
                    required
                    value={officialEmail}
                    onChange={(e) => setOfficialEmail(e.target.value)}
                    className="w-full p-2 bg-slate-50 border border-slate-200 rounded-lg text-xs focus:bg-white"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Personal Email</label>
                  <input
                    type="email"
                    value={personalEmail}
                    onChange={(e) => setPersonalEmail(e.target.value)}
                    className="w-full p-2 bg-slate-50 border border-slate-200 rounded-lg text-xs focus:bg-white"
                  />
                </div>
              </div>

              <h4 className="font-bold text-slate-800 uppercase tracking-wider text-[11px] pt-2">
                B. Personnel Details & Demographics
              </h4>
              <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Gender *</label>
                  <select
                    value={gender}
                    onChange={(e) => setGender(e.target.value)}
                    className="w-full p-2 bg-slate-50 border border-slate-200 rounded-lg text-xs focus:bg-white"
                  >
                    <option value="Male">Male</option>
                    <option value="Female">Female</option>
                    <option value="Other">Other</option>
                  </select>
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Date of Birth *</label>
                  <input
                    type="date"
                    required
                    value={dateOfBirth}
                    onChange={(e) => setDateOfBirth(e.target.value)}
                    className="w-full p-2 bg-slate-50 border border-slate-200 rounded-lg text-xs focus:bg-white"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Marital Status</label>
                  <select
                    value={maritalStatus}
                    onChange={(e) => setMaritalStatus(e.target.value)}
                    className="w-full p-2 bg-slate-50 border border-slate-200 rounded-lg text-xs focus:bg-white"
                  >
                    <option value="Single">Single</option>
                    <option value="Married">Married</option>
                    <option value="Divorced">Divorced</option>
                  </select>
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Blood Group</label>
                  <select
                    value={bloodGroup}
                    onChange={(e) => setBloodGroup(e.target.value)}
                    className="w-full p-2 bg-slate-50 border border-slate-200 rounded-lg text-xs focus:bg-white"
                  >
                    <option value="O+">O+</option>
                    <option value="A+">A+</option>
                    <option value="B+">B+</option>
                    <option value="AB+">AB+</option>
                    <option value="O-">O-</option>
                  </select>
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Religion</label>
                  <select
                    value={religion}
                    onChange={(e) => setReligion(e.target.value)}
                    className="w-full p-2 bg-slate-50 border border-slate-200 rounded-lg text-xs focus:bg-white"
                  >
                    {demographics.religions.map((r) => (
                      <option key={r.id} value={r.name}>
                        {r.name}
                      </option>
                    ))}
                    {!demographics.religions.some((r) => r.name.toLowerCase() === religion.toLowerCase()) && (
                      <option value={religion}>{religion}</option>
                    )}
                  </select>
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Nationality</label>
                  <select
                    value={nationality}
                    onChange={(e) => setNationality(e.target.value)}
                    className="w-full p-2 bg-slate-50 border border-slate-200 rounded-lg text-xs focus:bg-white"
                  >
                    {demographics.nationalities.map((n) => (
                      <option key={n.id} value={n.name}>
                        {n.name}
                      </option>
                    ))}
                    {!demographics.nationalities.some((n) => n.name.toLowerCase() === nationality.toLowerCase()) && (
                      <option value={nationality}>{nationality}</option>
                    )}
                  </select>
                </div>
              </div>

              <h4 className="font-bold text-slate-800 uppercase tracking-wider text-[11px] pt-2">
                C. Residential Address & Geographic Location
              </h4>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                <div className="md:col-span-1">
                  <label className="block font-semibold text-slate-700 mb-1">Residential Address *</label>
                  <input
                    type="text"
                    required
                    value={addressLine1}
                    onChange={(e) => setAddressLine1(e.target.value)}
                    className="w-full p-2 bg-slate-50 border border-slate-200 rounded-lg text-xs focus:bg-white"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Province / State *</label>
                  <select
                    value={province}
                    onChange={(e) => setProvince(e.target.value)}
                    className="w-full p-2 bg-slate-50 border border-slate-200 rounded-lg text-xs focus:bg-white"
                  >
                    {demographics.provinces.map((p) => (
                      <option key={p.id} value={p.name}>
                        {p.name}
                      </option>
                    ))}
                    {!demographics.provinces.some((p) => p.name.toLowerCase() === province.toLowerCase()) && (
                      <option value={province}>{province}</option>
                    )}
                  </select>
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">City *</label>
                  <select
                    value={city}
                    onChange={(e) => {
                      const selectedCity = e.target.value;
                      const matched = demographics.cities.find((c) => c.name.toLowerCase() === selectedCity.toLowerCase());
                      setCity(selectedCity);
                      if (matched?.provinceName) setProvince(matched.provinceName);
                    }}
                    className="w-full p-2 bg-slate-50 border border-slate-200 rounded-lg text-xs focus:bg-white"
                  >
                    {(province
                      ? demographics.cities.filter(
                          (c) => !c.provinceName || c.provinceName.toLowerCase() === province.toLowerCase()
                        )
                      : demographics.cities
                    ).map((c) => (
                      <option key={c.id} value={c.name}>
                        {c.name} {c.provinceName ? `(${c.provinceName})` : ''}
                      </option>
                    ))}
                    {!demographics.cities.some((c) => c.name.toLowerCase() === city.toLowerCase()) && (
                      <option value={city}>{city}</option>
                    )}
                  </select>
                </div>
              </div>

              <h4 className="font-bold text-slate-800 uppercase tracking-wider text-[11px] pt-2">
                D. Probation Period & Salary Banking Setup
              </h4>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Probation Period (Months) *</label>
                  <select
                    value={probationMonths}
                    onChange={(e) => setProbationMonths(Number(e.target.value))}
                    className="w-full p-2 bg-slate-50 border border-slate-200 rounded-lg text-xs focus:bg-white"
                  >
                    <option value={1}>1 Month</option>
                    <option value={3}>3 Months (Standard)</option>
                    <option value={6}>6 Months</option>
                  </select>
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Bank Name</label>
                  <select
                    value={bankName}
                    onChange={(e) => setBankName(e.target.value)}
                    className="w-full p-2 bg-slate-50 border border-slate-200 rounded-lg text-xs focus:bg-white"
                  >
                    <option value="">-- Select Bank --</option>
                    {banksList.map((b) => (
                      <option key={b.id} value={b.bankName}>
                        {b.bankName} {b.bankCode ? `(${b.bankCode})` : ''}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Account Title</label>
                  <input
                    type="text"
                    value={accountTitle}
                    onChange={(e) => setAccountTitle(e.target.value)}
                    className="w-full p-2 bg-slate-50 border border-slate-200 rounded-lg text-xs focus:bg-white"
                  />
                </div>
              </div>
            </div>

            <div className="pt-4 border-t border-slate-200 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setRegisteringRecord(null)}
                className="px-4 py-2 border border-slate-200 text-slate-700 rounded-lg font-semibold"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={isSubmitting}
                className="px-5 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg font-semibold shadow-xs disabled:opacity-50 flex items-center gap-1.5"
              >
                <Sparkles className="w-3.5 h-3.5" />
                <span>{isSubmitting ? 'Creating Employee Master...' : 'Confirm Registration & Generate EMP ID'}</span>
              </button>
            </div>
          </form>
        )}
      </Modal>

      {/* Detail Modal */}
      <OnboardingDetailModal
        onboardingId={selectedRecordId}
        isOpen={!!selectedRecordId}
        onClose={() => setSelectedRecordId(null)}
        onRefresh={fetchRecords}
        onNavigateToEmployee={onNavigateToEmployeeProfile}
      />
    </div>
  );
};
