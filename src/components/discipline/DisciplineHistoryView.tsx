import React, { useState, useEffect } from 'react';
import { History, Search, User, Scale, AlertTriangle, FileText, CheckCircle2 } from 'lucide-react';
import { useAuth } from '../../context/AuthContext.tsx';
import { useCompany } from '../../context/CompanyContext.tsx';
import { EmployeeSearchSelect } from '../common/EmployeeSearchSelect.tsx';
import { formatDate } from '../../utils/dateUtils.ts';
import { formatStatusLabel } from '../../utils/uiLabels.ts';

export const DisciplineHistoryView: React.FC = () => {
  const { authFetch } = useAuth();
  const { selectedCompanyId } = useCompany();
  const [employeesList, setEmployeesList] = useState<any[]>([]);
  const [selectedEmpId, setSelectedEmpId] = useState('');
  const [historyData, setHistoryData] = useState<any | null>(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    fetchEmployees();
  }, [selectedCompanyId]);

  const fetchEmployees = async () => {
    try {
      const url = selectedCompanyId ? `/api/employees?companyId=${selectedCompanyId}` : '/api/employees';
      const res = await authFetch(url);
      if (res.ok) {
        const data = await res.json();
        setEmployeesList(Array.isArray(data) ? data : data.data || []);
      }
    } catch (err) {
      console.error(err);
    }
  };

  const handleSelectEmployee = async (empId: string) => {
    setSelectedEmpId(empId);
    if (!empId) {
      setHistoryData(null);
      return;
    }
    try {
      setLoading(true);
      const res = await authFetch(`/api/discipline/employee-history/${empId}`);
      if (res.ok) {
        const data = await res.json();
        setHistoryData(data.data);
      }
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="space-y-4">
      <div className="p-4 bg-slate-900 border border-slate-800 rounded-xl flex flex-col md:flex-row gap-4 items-center justify-between shadow-xs">
        <div>
          <h3 className="text-sm font-bold text-white flex items-center gap-2">
            <History className="w-4 h-4 text-indigo-400" />
            <span>Employee Disciplinary Record & History</span>
          </h3>
          <p className="text-xs text-slate-400">Complete 360-degree timeline of formal notices, hearings, warnings, and sanctions</p>
        </div>

        <div className="w-full md:w-80">
          <EmployeeSearchSelect
            employees={employeesList}
            value={selectedEmpId}
            onChange={(val) => handleSelectEmployee(val)}
            placeholder="Search employee by ID or name..."
            emptyLabel="-- Select Employee to View Dossier --"
            includeInactive
            theme="dark"
            size="sm"
          />
        </div>
      </div>

      {!selectedEmpId ? (
        <div className="p-12 text-center text-slate-500 text-xs bg-slate-900 border border-slate-800 rounded-xl">
          Please select an employee above to inspect their confidential disciplinary history.
        </div>
      ) : loading ? (
        <div className="p-12 text-center text-slate-500 text-xs bg-slate-900 border border-slate-800 rounded-xl">
          Loading employee records...
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          <div className="md:col-span-1 space-y-4">
            <div className="p-4 bg-slate-900 border border-slate-800 rounded-xl space-y-2">
              <h4 className="text-xs font-bold text-slate-300 uppercase">Disciplinary Snapshot</h4>
              <div className="space-y-1.5 text-xs text-slate-400">
                <div className="flex justify-between py-1 border-b border-slate-800">
                  <span>Total Cases:</span>
                  <span className="font-mono font-bold text-white">{historyData?.cases?.length || 0}</span>
                </div>
                <div className="flex justify-between py-1 border-b border-slate-800">
                  <span>Show Cause Notices:</span>
                  <span className="font-mono font-bold text-amber-400">{historyData?.notices?.length || 0}</span>
                </div>
                <div className="flex justify-between py-1 border-b border-slate-800">
                  <span>Active Warnings:</span>
                  <span className="font-mono font-bold text-orange-400">{historyData?.warnings?.filter((w: any) => w.status === 'ACTIVE').length || 0}</span>
                </div>
                <div className="flex justify-between py-1 border-b border-slate-800">
                  <span>Suspensions:</span>
                  <span className="font-mono font-bold text-red-400">{historyData?.suspensions?.length || 0}</span>
                </div>
                <div className="flex justify-between py-1">
                  <span>Appeals Lodged:</span>
                  <span className="font-mono font-bold text-pink-400">{historyData?.appeals?.length || 0}</span>
                </div>
              </div>
            </div>
          </div>

          <div className="md:col-span-2 space-y-4">
            {/* Cases list */}
            <div className="p-4 bg-slate-900 border border-slate-800 rounded-xl space-y-3">
              <h4 className="text-xs font-bold text-slate-300 uppercase">Disciplinary Cases</h4>
              {(!historyData?.cases || historyData.cases.length === 0) ? (
                <p className="text-xs text-slate-500 py-3">No disciplinary cases on record.</p>
              ) : (
                <div className="space-y-2">
                  {historyData.cases.map((c: any) => (
                    <div key={c.id} className="p-3 bg-slate-950 border border-slate-800 rounded-lg text-xs space-y-1">
                      <div className="flex items-center justify-between">
                        <span className="font-mono font-bold text-indigo-400">{c.caseNumber}</span>
                        <span className="text-slate-400 font-mono text-[11px]">{formatDate(c.incidentDate)}</span>
                      </div>
                      <p className="font-semibold text-white">{c.allegedViolation}</p>
                      <div className="flex items-center justify-between text-[11px] text-slate-500 pt-1">
                        <span>Stage: {formatStatusLabel(c.currentStage)}</span>
                        <span className="text-emerald-400 font-medium">Outcome: {c.finalDecision || 'In Progress'}</span>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Warnings list */}
            <div className="p-4 bg-slate-900 border border-slate-800 rounded-xl space-y-3">
              <h4 className="text-xs font-bold text-slate-300 uppercase">Warning Register</h4>
              {(!historyData?.warnings || historyData.warnings.length === 0) ? (
                <p className="text-xs text-slate-500 py-3">No warnings issued to this employee.</p>
              ) : (
                <div className="space-y-2">
                  {historyData.warnings.map((w: any) => (
                    <div key={w.id} className="p-3 bg-slate-950 border border-slate-800 rounded-lg text-xs space-y-1">
                      <div className="flex items-center justify-between font-mono">
                        <span className="text-orange-400 font-bold">{w.warningNumber} ({formatStatusLabel(w.warningType)})</span>
                        <span className="text-slate-500 text-[11px]">Valid until: {w.expiryDate ? formatDate(w.expiryDate) : 'N/A'}</span>
                      </div>
                      <p className="text-slate-300">{w.reason}</p>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
