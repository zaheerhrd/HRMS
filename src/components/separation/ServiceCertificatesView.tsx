import React, { useState, useEffect } from 'react';
import {
  Award,
  Printer,
  Calendar,
  Building2,
  CheckCircle2,
  Loader2,
  FileText,
  X,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext.tsx';
import type { SeparationCertificate } from '../../types/separation.ts';
import { formatDate } from '../../utils/dateUtils.ts';
import { formatStatusLabel } from '../../utils/uiLabels.ts';

export const ServiceCertificatesView: React.FC = () => {
  const { authFetch } = useAuth();
  const [certificates, setCertificates] = useState<SeparationCertificate[]>([]);
  const [loading, setLoading] = useState(false);
  const [selectedCert, setSelectedCert] = useState<SeparationCertificate | null>(null);

  useEffect(() => {
    fetchCertificates();
  }, []);

  const fetchCertificates = async () => {
    try {
      setLoading(true);
      const res = await authFetch('/api/separation/certificates');
      if (res.ok) {
        const json = await res.json();
        setCertificates(json.data || []);
      }
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="space-y-4 animate-in fade-in duration-150">
      <div className="flex items-center justify-between bg-white p-4 rounded-xl border border-slate-200 shadow-2xs">
        <div>
          <h3 className="font-bold text-slate-800 text-sm">Experience & Service Certificates Register</h3>
          <p className="text-xs text-slate-500">
            Official institutional service verification documents, relieving letters, and conduct certificates
          </p>
        </div>
      </div>

      <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden shadow-2xs">
        <table className="w-full text-left text-xs">
          <thead className="bg-slate-50 border-b border-slate-200 text-slate-500 font-semibold uppercase tracking-wider text-[11px]">
            <tr>
              <th className="py-3 px-4">Certificate #</th>
              <th className="py-3 px-4">Employee</th>
              <th className="py-3 px-4">Format</th>
              <th className="py-3 px-4">Issue Date</th>
              <th className="py-3 px-4">Verified Service Period</th>
              <th className="py-3 px-4">Status</th>
              <th className="py-3 px-4 text-right">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {loading ? (
              <tr>
                <td colSpan={7} className="py-12 text-center text-slate-400">
                  <Loader2 className="w-5 h-5 animate-spin mx-auto text-amber-600 mb-1" />
                  <span>Loading certificates...</span>
                </td>
              </tr>
            ) : certificates.length === 0 ? (
              <tr>
                <td colSpan={7} className="py-12 text-center text-slate-400">
                  No service certificates recorded yet. Open a separation case to generate certificates.
                </td>
              </tr>
            ) : (
              certificates.map((c) => {
                const joiningDate = c.dateOfJoining || c.verifiedJoiningDate;
                const leavingDate = c.dateOfLeaving || c.verifiedLastWorkingDate;
                return (
                <tr key={c.id} className="hover:bg-slate-50/80 transition-colors">
                  <td className="py-3 px-4 font-mono font-bold text-slate-900">
                    {c.certificateNumber}
                  </td>
                  <td className="py-3 px-4">
                    <div className="font-semibold text-slate-900">{c.employeeName || '—'}</div>
                    {(c.employeeCode || c.caseNumber) && (
                      <div className="text-[10px] text-slate-500 font-mono">
                        {[c.employeeCode, c.caseNumber].filter(Boolean).join(' • ')}
                      </div>
                    )}
                  </td>
                  <td className="py-3 px-4">
                    <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-amber-100 text-amber-900">
                      {formatStatusLabel(c.certificateType)}
                    </span>
                  </td>
                  <td className="py-3 px-4 text-slate-700">{formatDate(c.issueDate)}</td>
                  <td className="py-3 px-4 text-slate-600">
                    {formatDate(joiningDate)} to {formatDate(leavingDate)}
                  </td>
                  <td className="py-3 px-4">
                    <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-emerald-100 text-emerald-800">
                      {formatStatusLabel(c.status)}
                    </span>
                  </td>
                  <td className="py-3 px-4 text-right">
                    <button
                      type="button"
                      onClick={() => setSelectedCert(c)}
                      className="px-2.5 py-1 bg-slate-100 hover:bg-slate-200 text-slate-800 rounded-lg text-xs font-medium inline-flex items-center gap-1 cursor-pointer"
                    >
                      <Printer className="w-3.5 h-3.5" />
                      <span>View & Print</span>
                    </button>
                  </td>
                </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>

      {/* View & Print Modal */}
      {selectedCert && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-xs p-4 overflow-y-auto">
          <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 max-w-2xl w-full p-8 my-6 animate-in zoom-in-95 duration-150">
            <div className="flex justify-between items-start mb-6">
              <div>
                <span className="text-[10px] uppercase font-bold tracking-widest text-slate-400">
                  Certificate Ref: {selectedCert.certificateNumber}
                </span>
                <h2 className="text-lg font-bold text-slate-900 mt-1">Institutional Service Verification</h2>
              </div>
              <button onClick={() => setSelectedCert(null)} className="p-1 text-slate-400 hover:text-slate-600">
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="border-t-2 border-b-2 border-slate-900 py-6 my-4 text-xs space-y-4 text-justify leading-relaxed text-slate-800">
              <div className="text-center font-bold text-sm uppercase tracking-wider mb-4">
                TO WHOM IT MAY CONCERN
              </div>
              <p>
                This is to certify that <strong>{selectedCert.employeeName || 'the employee'}</strong>
                {selectedCert.employeeCode ? <> (Employee ID: <strong>{selectedCert.employeeCode}</strong>)</> : null}{' '}
                was formally employed with <strong>{selectedCert.companyName || 'our organization'}</strong>, performing duties as{' '}
                <strong>{selectedCert.designation || selectedCert.designationHeld || 'Officer'}</strong> within the{' '}
                <strong>{selectedCert.department || selectedCert.departmentName || 'General'}</strong> department.
              </p>
              <p>
                The verified service period commenced on{' '}
                <strong>{formatDate(selectedCert.dateOfJoining || selectedCert.verifiedJoiningDate)}</strong> and concluded on{' '}
                <strong>{formatDate(selectedCert.dateOfLeaving || selectedCert.verifiedLastWorkingDate)}</strong> upon completion of contractual handover and separation protocols.
              </p>
              <p>
                <strong>Conduct & Appraisal Statement:</strong> {selectedCert.conductStatement || 'Satisfactory, dedicated, and professional during their tenure.'}
              </p>
              <p>
                We wish them continued success in their future professional endeavors.
              </p>

              <div className="pt-10 flex justify-between items-end text-xs">
                <div>
                  <div className="font-bold text-slate-900">
                    {selectedCert.signatoryName || selectedCert.authorizedSignatoryName || 'Head of Human Resources'}
                  </div>
                  <div className="text-slate-500">
                    {selectedCert.signatoryTitle || selectedCert.authorizedSignatoryDesignation || 'Human Resources'}
                  </div>
                  <div className="text-[10px] text-slate-400">
                    {selectedCert.companyName || 'Human Resources Division'}
                  </div>
                </div>
                <div className="text-right text-[10px] text-slate-400 font-mono">
                  Issued: {formatDate(selectedCert.issueDate)}
                </div>
              </div>
            </div>

            <div className="flex justify-end gap-3 mt-6">
              <button
                type="button"
                onClick={() => setSelectedCert(null)}
                className="px-4 py-2 text-xs font-medium text-slate-700 hover:bg-slate-100 rounded-xl"
              >
                Close
              </button>
              <button
                type="button"
                onClick={() => window.print()}
                className="px-4 py-2 text-xs font-semibold text-white bg-slate-900 hover:bg-slate-800 rounded-xl flex items-center gap-2 cursor-pointer"
              >
                <Printer className="w-4 h-4" />
                <span>Print Document</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
