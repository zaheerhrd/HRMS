import React, { useState, useEffect } from 'react';
import { useAuth } from '../../context/AuthContext.tsx';
import { useCompany } from '../../context/CompanyContext.tsx';
import { CandidateSource, RecruitmentAgency, Vacancy } from '../../types/recruitment.ts';
import {
  Globe,
  Plus,
  Search,
  Building2,
  Users,
  CheckCircle,
  ExternalLink,
  Briefcase,
  Share2,
  AlertCircle,
  DollarSign,
  Phone,
  Mail,
} from 'lucide-react';
import { Modal } from '../common/Modal.tsx';
import { formatStatusLabel } from '../../utils/uiLabels.ts';

export const JobAdvertisementsView: React.FC = () => {
  const { authFetch } = useAuth();
  const { selectedCompanyId } = useCompany();

  const [activeTab, setActiveTab] = useState<'ads' | 'sources' | 'agencies'>('ads');

  const [vacancies, setVacancies] = useState<Vacancy[]>([]);
  const [sources, setSources] = useState<CandidateSource[]>([]);
  const [agencies, setAgencies] = useState<RecruitmentAgency[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Modals
  const [isSourceModalOpen, setIsSourceModalOpen] = useState(false);
  const [isAgencyModalOpen, setIsAgencyModalOpen] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);

  // Source form
  const [sourceData, setSourceData] = useState({
    sourceCode: '',
    sourceName: '',
    sourceType: 'Job Portal',
    description: '',
  });

  // Agency form
  const [agencyData, setAgencyData] = useState({
    agencyName: '',
    contactPerson: '',
    phone: '',
    email: '',
    address: '',
    commissionTerms: '8.33% of first annual salary',
    agreementReference: '',
  });

  const fetchData = async () => {
    try {
      setLoading(true);
      setError(null);
      const [vacRes, srcRes, agRes] = await Promise.all([
        authFetch('/api/recruitment/vacancies?status=OPEN'),
        authFetch('/api/recruitment/sources'),
        authFetch('/api/recruitment/agencies'),
      ]);

      if (vacRes.ok) setVacancies(await vacRes.json());
      if (srcRes.ok) setSources(await srcRes.json());
      if (agRes.ok) setAgencies(await agRes.json());
    } catch (e: any) {
      setError(e.message || 'Error loading recruitment channel data');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchData();
  }, [selectedCompanyId]);

  const handleCreateSource = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!sourceData.sourceCode || !sourceData.sourceName) return;

    try {
      setIsSubmitting(true);
      const res = await authFetch('/api/recruitment/sources', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(sourceData),
      });

      if (res.ok) {
        setIsSourceModalOpen(false);
        setSourceData({ sourceCode: '', sourceName: '', sourceType: 'Job Portal', description: '' });
        fetchData();
      } else {
        const err = await res.json();
        alert(err.error || 'Failed to create candidate source');
      }
    } catch (e: any) {
      alert(e.message || 'Error creating source');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleCreateAgency = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!agencyData.agencyName || !agencyData.contactPerson || !agencyData.email) return;

    try {
      setIsSubmitting(true);
      const res = await authFetch('/api/recruitment/agencies', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(agencyData),
      });

      if (res.ok) {
        setIsAgencyModalOpen(false);
        setAgencyData({
          agencyName: '',
          contactPerson: '',
          phone: '',
          email: '',
          address: '',
          commissionTerms: '8.33% of first annual salary',
          agreementReference: '',
        });
        fetchData();
      } else {
        const err = await res.json();
        alert(err.error || 'Failed to register agency');
      }
    } catch (e: any) {
      alert(e.message || 'Error registering agency');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="space-y-5">
      {/* Top Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h3 className="text-lg font-bold text-slate-900 tracking-tight flex items-center gap-2">
            <Globe className="w-5 h-5 text-indigo-600" />
            <span>Job Advertisements, Sources & Agencies</span>
          </h3>
          <p className="text-xs text-slate-500">
            Publishing channels, external recruitment consultancies, and configurable talent acquisition sources.
          </p>
        </div>

        {/* View Switcher */}
        <div className="flex items-center gap-2">
          <div className="bg-slate-100 p-0.5 rounded-lg border border-slate-200 flex items-center">
            <button
              type="button"
              onClick={() => setActiveTab('ads')}
              className={`px-3 py-1.5 rounded-md text-xs font-semibold transition-colors ${
                activeTab === 'ads'
                  ? 'bg-white text-indigo-700 shadow-2xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Active Postings ({vacancies.length})
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('sources')}
              className={`px-3 py-1.5 rounded-md text-xs font-semibold transition-colors ${
                activeTab === 'sources'
                  ? 'bg-white text-indigo-700 shadow-2xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Candidate Sources ({sources.length})
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('agencies')}
              className={`px-3 py-1.5 rounded-md text-xs font-semibold transition-colors ${
                activeTab === 'agencies'
                  ? 'bg-white text-indigo-700 shadow-2xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Recruitment Agencies ({agencies.length})
            </button>
          </div>
        </div>
      </div>

      {error && (
        <div className="p-3 bg-red-50 border border-red-200 rounded-xl text-xs text-red-700 flex items-center gap-2">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {/* TAB 1: ADVERTISEMENTS / OPEN POSTINGS */}
      {activeTab === 'ads' && (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {vacancies.length === 0 ? (
            <div className="col-span-full py-12 text-center text-slate-400 bg-white rounded-xl border border-slate-200">
              No open vacancies currently published for advertising.
            </div>
          ) : (
            vacancies.map((vac) => (
              <div
                key={vac.id}
                className="bg-white p-4 rounded-xl border border-slate-200 shadow-2xs space-y-3 flex flex-col justify-between"
              >
                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="font-mono text-xs font-bold text-indigo-700">{vac.vacancyCode}</span>
                    <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-100 text-emerald-800 border border-emerald-300">
                      OPEN
                    </span>
                  </div>
                  <h4 className="font-bold text-sm text-slate-900 leading-snug">{vac.vacancyTitle}</h4>
                  <div className="text-xs text-slate-500">
                    {vac.departmentName} • {vac.locationName}
                  </div>
                  <div className="flex items-center gap-3 text-xs text-slate-600 pt-1">
                    <span>Approved HC: <strong>{vac.approvedHeadcount}</strong></span>
                    <span>Target: <strong>{vac.targetClosureDate || 'Open'}</strong></span>
                  </div>
                </div>

                <div className="pt-3 border-t border-slate-100 space-y-2">
                  <span className="text-[10px] font-bold uppercase text-slate-400 block tracking-wider">
                    Published Channels:
                  </span>
                  <div className="flex flex-wrap gap-1">
                    {vac.postingChannels ? (
                      (() => {
                        try {
                          const channels: string[] = JSON.parse(vac.postingChannels);
                          return channels.map((ch) => (
                            <span key={ch} className="px-2 py-0.5 rounded text-[10px] font-semibold bg-slate-100 text-slate-700">
                              {ch}
                            </span>
                          ));
                        } catch (e) {
                          return <span className="text-[10px] text-slate-500">{vac.postingChannels}</span>;
                        }
                      })()
                    ) : (
                      <span className="text-[10px] text-slate-400">Company Portal Only</span>
                    )}
                  </div>
                </div>
              </div>
            ))
          )}
        </div>
      )}

      {/* TAB 2: CANDIDATE SOURCES */}
      {activeTab === 'sources' && (
        <div className="bg-white rounded-xl border border-slate-200 shadow-2xs overflow-hidden">
          <div className="p-3 border-b border-slate-200 bg-slate-50 flex items-center justify-between">
            <span className="text-xs font-bold text-slate-800">Configured Candidate Sources</span>
            <button
              type="button"
              onClick={() => setIsSourceModalOpen(true)}
              className="px-3 py-1 bg-indigo-600 hover:bg-indigo-700 text-white rounded-lg text-xs font-semibold shadow-2xs flex items-center gap-1"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Add Source</span>
            </button>
          </div>

          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50/50 text-slate-500 font-semibold uppercase tracking-wider border-b border-slate-100">
              <tr>
                <th className="py-2.5 px-4">Source Code</th>
                <th className="py-2.5 px-4">Source Name</th>
                <th className="py-2.5 px-4">Type</th>
                <th className="py-2.5 px-4">Description</th>
                <th className="py-2.5 px-4 text-center">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-slate-700">
              {sources.map((src) => (
                <tr key={src.id} className="hover:bg-slate-50/70">
                  <td className="py-3 px-4 font-mono font-bold text-indigo-700">{src.sourceCode}</td>
                  <td className="py-3 px-4 font-semibold text-slate-900">{src.sourceName}</td>
                  <td className="py-3 px-4 text-slate-600">{src.sourceType}</td>
                  <td className="py-3 px-4 text-slate-500">{src.description || '-'}</td>
                  <td className="py-3 px-4 text-center">
                    <span className="inline-block px-2 py-0.5 rounded text-xs font-semibold bg-emerald-100 text-emerald-800">
                      {formatStatusLabel(src.status)}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* TAB 3: RECRUITMENT AGENCIES */}
      {activeTab === 'agencies' && (
        <div className="bg-white rounded-xl border border-slate-200 shadow-2xs overflow-hidden">
          <div className="p-3 border-b border-slate-200 bg-slate-50 flex items-center justify-between">
            <span className="text-xs font-bold text-slate-800">External Recruitment Agencies & Headhunters</span>
            <button
              type="button"
              onClick={() => setIsAgencyModalOpen(true)}
              className="px-3 py-1 bg-indigo-600 hover:bg-indigo-700 text-white rounded-lg text-xs font-semibold shadow-2xs flex items-center gap-1"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Register Agency</span>
            </button>
          </div>

          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50/50 text-slate-500 font-semibold uppercase tracking-wider border-b border-slate-100">
              <tr>
                <th className="py-2.5 px-4">Agency Name</th>
                <th className="py-2.5 px-4">Contact Person</th>
                <th className="py-2.5 px-4">Contact Info</th>
                <th className="py-2.5 px-4">Commission Terms</th>
                <th className="py-2.5 px-4 text-center">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-slate-700">
              {agencies.length === 0 ? (
                <tr>
                  <td colSpan={5} className="py-8 text-center text-slate-400">
                    No external recruitment agencies registered yet.
                  </td>
                </tr>
              ) : (
                agencies.map((ag) => (
                  <tr key={ag.id} className="hover:bg-slate-50/70">
                    <td className="py-3 px-4 font-bold text-slate-900">{ag.agencyName}</td>
                    <td className="py-3 px-4 text-slate-800">{ag.contactPerson}</td>
                    <td className="py-3 px-4">
                      <div>{ag.email}</div>
                      <div className="text-[10px] text-slate-400 font-mono">{ag.phone}</div>
                    </td>
                    <td className="py-3 px-4 text-slate-600">{ag.commissionTerms || '-'}</td>
                    <td className="py-3 px-4 text-center">
                      <span className="inline-block px-2 py-0.5 rounded text-xs font-semibold bg-emerald-100 text-emerald-800">
                        {formatStatusLabel(ag.status)}
                      </span>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      )}

      {/* CREATE SOURCE MODAL */}
      <Modal
        isOpen={isSourceModalOpen}
        onClose={() => setIsSourceModalOpen(false)}
        title="Add Configurable Candidate Source"
      >
        <form onSubmit={handleCreateSource} className="space-y-4 text-xs">
          <div>
            <label className="block font-semibold text-slate-700 mb-1">Source Code *</label>
            <input
              type="text"
              required
              placeholder="e.g. SRC-LINKEDIN"
              value={sourceData.sourceCode}
              onChange={(e) => setSourceData({ ...sourceData, sourceCode: e.target.value })}
              className="w-full border border-slate-200 rounded-lg px-2.5 py-1.5 bg-slate-50 focus:bg-white font-mono"
            />
          </div>
          <div>
            <label className="block font-semibold text-slate-700 mb-1">Source Name *</label>
            <input
              type="text"
              required
              placeholder="e.g. LinkedIn Professional Network"
              value={sourceData.sourceName}
              onChange={(e) => setSourceData({ ...sourceData, sourceName: e.target.value })}
              className="w-full border border-slate-200 rounded-lg px-2.5 py-1.5 bg-slate-50 focus:bg-white"
            />
          </div>
          <div>
            <label className="block font-semibold text-slate-700 mb-1">Source Type *</label>
            <select
              value={sourceData.sourceType}
              onChange={(e) => setSourceData({ ...sourceData, sourceType: e.target.value })}
              className="w-full border border-slate-200 rounded-lg px-2.5 py-1.5 bg-slate-50 focus:bg-white"
            >
              <option value="Social Media">Social Media</option>
              <option value="Job Portal">Job Portal</option>
              <option value="Referral">Employee Referral</option>
              <option value="Agency">Recruitment Agency</option>
              <option value="Direct">Direct / Walk-In</option>
              <option value="Internal">Internal Job Board</option>
              <option value="Newspaper">Newspaper / Print</option>
            </select>
          </div>
          <div>
            <label className="block font-semibold text-slate-700 mb-1">Description</label>
            <textarea
              rows={2}
              value={sourceData.description}
              onChange={(e) => setSourceData({ ...sourceData, description: e.target.value })}
              className="w-full border border-slate-200 rounded-lg p-2 bg-slate-50 focus:bg-white text-xs"
            />
          </div>

          <div className="pt-3 border-t border-slate-200 flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setIsSourceModalOpen(false)}
              className="px-4 py-2 border border-slate-200 text-slate-700 rounded-lg hover:bg-slate-50 font-semibold"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={isSubmitting}
              className="px-5 py-2 bg-indigo-600 text-white rounded-lg hover:bg-indigo-700 font-semibold shadow-xs disabled:opacity-50"
            >
              {isSubmitting ? 'Saving...' : 'Save Source'}
            </button>
          </div>
        </form>
      </Modal>

      {/* CREATE AGENCY MODAL */}
      <Modal
        isOpen={isAgencyModalOpen}
        onClose={() => setIsAgencyModalOpen(false)}
        title="Register External Recruitment Agency"
      >
        <form onSubmit={handleCreateAgency} className="space-y-4 text-xs">
          <div>
            <label className="block font-semibold text-slate-700 mb-1">Agency Name *</label>
            <input
              type="text"
              required
              placeholder="e.g. Apex Talent Solutions"
              value={agencyData.agencyName}
              onChange={(e) => setAgencyData({ ...agencyData, agencyName: e.target.value })}
              className="w-full border border-slate-200 rounded-lg px-2.5 py-1.5 bg-slate-50 focus:bg-white"
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block font-semibold text-slate-700 mb-1">Contact Person *</label>
              <input
                type="text"
                required
                value={agencyData.contactPerson}
                onChange={(e) => setAgencyData({ ...agencyData, contactPerson: e.target.value })}
                className="w-full border border-slate-200 rounded-lg px-2.5 py-1.5 bg-slate-50 focus:bg-white"
              />
            </div>
            <div>
              <label className="block font-semibold text-slate-700 mb-1">Phone *</label>
              <input
                type="text"
                required
                placeholder="+92 21 34567890"
                value={agencyData.phone}
                onChange={(e) => setAgencyData({ ...agencyData, phone: e.target.value })}
                className="w-full border border-slate-200 rounded-lg px-2.5 py-1.5 bg-slate-50 focus:bg-white font-mono"
              />
            </div>
          </div>
          <div>
            <label className="block font-semibold text-slate-700 mb-1">Email *</label>
            <input
              type="email"
              required
              placeholder="consultant@agency.com"
              value={agencyData.email}
              onChange={(e) => setAgencyData({ ...agencyData, email: e.target.value })}
              className="w-full border border-slate-200 rounded-lg px-2.5 py-1.5 bg-slate-50 focus:bg-white"
            />
          </div>
          <div>
            <label className="block font-semibold text-slate-700 mb-1">Commercial Commission Terms</label>
            <input
              type="text"
              value={agencyData.commissionTerms}
              onChange={(e) => setAgencyData({ ...agencyData, commissionTerms: e.target.value })}
              className="w-full border border-slate-200 rounded-lg px-2.5 py-1.5 bg-slate-50 focus:bg-white"
            />
          </div>

          <div className="pt-3 border-t border-slate-200 flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setIsAgencyModalOpen(false)}
              className="px-4 py-2 border border-slate-200 text-slate-700 rounded-lg hover:bg-slate-50 font-semibold"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={isSubmitting}
              className="px-5 py-2 bg-indigo-600 text-white rounded-lg hover:bg-indigo-700 font-semibold shadow-xs disabled:opacity-50"
            >
              {isSubmitting ? 'Registering...' : 'Register Agency'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
};
