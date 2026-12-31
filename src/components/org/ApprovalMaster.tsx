import React, { useState, useEffect } from 'react';
import {
  ApprovalWorkflow,
  ApprovalLevel,
  Location,
  Department,
  Role,
  JobPosition,
  EmployeeCategory,
  Grade,
} from '../../types/hrms.ts';
import { useAuth } from '../../context/AuthContext.tsx';
import { useCompany } from '../../context/CompanyContext.tsx';
import { DataTable, Column } from '../common/DataTable.tsx';
import { Modal } from '../common/Modal.tsx';
import { ConfirmModal } from '../common/ConfirmModal.tsx';
import { EmployeeSearchSelect } from '../common/EmployeeSearchSelect.tsx';
import { isEmployeeProfileLocked } from '../../utils/employeeProfileLock.ts';
import { formatStatusLabel, formatModuleLabel } from '../../utils/uiLabels.ts';
import {
  UserCheck,
  Plus,
  Trash2,
  ArrowRight,
  Shield,
  Clock,
  AlertTriangle,
  CheckCircle2,
  XCircle,
  RotateCcw,
  Eye,
  Filter,
  Search,
  Building2,
  DollarSign,
  Layers,
  ArrowUp,
  ArrowDown,
  Users,
  Send,
  Info,
  Sparkles,
  Play,
  Copy,
  ExternalLink,
} from 'lucide-react';

interface CentralPendingItem {
  id: string;
  rawId: string;
  module: 'Leave' | 'Loans' | 'Attendance' | 'Overtime' | 'Recruitment' | 'Movement' | 'Separation' | 'General';
  requestType: string;
  referenceNumber: string;
  employeeId: string;
  employeeName: string;
  employeeCode?: string;
  departmentName?: string;
  submissionDate: string;
  currentLevelOrder: number;
  currentLevelName: string;
  slaHours: number;
  slaBreached: boolean;
  hoursElapsed: number;
  amount?: number | null;
  summary: string;
  status: string;
  canReturn?: boolean;
  canReassign?: boolean;
  isDelegated?: boolean;
  delegatedBy?: string;
}

interface RouteSimulationResult {
  workflow: any;
  steps: {
    levelOrder: number;
    levelName: string;
    approverType: string;
    approvalMode: string;
    completionRule: string;
    slaHours: number;
    autoEscalate: boolean;
    escalateAfterHours?: number | null;
    escalateToType?: string | null;
    resolvedApprovers: {
      userId: string;
      name: string;
      email?: string | null;
      roleTitle?: string | null;
      levelOrder: number;
      levelName: string;
      approverType: string;
      slaHours: number;
      isDelegated?: boolean;
      delegatedByName?: string | null;
      delegationReason?: string | null;
    }[];
  }[];
}

const MODULE_OPTIONS = [
  { id: 'Leave', label: 'Leave Management', subTypes: ['All Leaves', 'Annual Leave', 'Casual Leave', 'Sick Leave', 'Maternity / Paternity', 'Leave Encashment', 'Leave Cancellation'] },
  { id: 'Loans', label: 'Loans & Advances', subTypes: ['All Loans', 'Emergency Loan', 'Salary Advance', 'House Building Loan', 'Vehicle Loan', 'Installment Revision', 'Deduction Suspension'] },
  { id: 'Attendance', label: 'Attendance & Regularization', subTypes: ['Attendance Regularization', 'Missing Punch Correction', 'Overtime Approval', 'Manual Attendance Adjustment'] },
  { id: 'Recruitment', label: 'Recruitment & Manpower', subTypes: ['Manpower Requisition', 'Job Offer Approval', 'Position Replacement'] },
  { id: 'Payroll', label: 'Payroll & Compensation', subTypes: ['Payroll Batch Finalization', 'Salary Revision', 'Off-Cycle Bonus', 'Severance Settlement'] },
  { id: 'Movement', label: 'Employee Movement', subTypes: ['Inter-Department Transfer', 'Inter-Branch / Plant Transfer', 'Promotions & Grade Change', 'Demotion', 'Temporary Duty / Deputation'] },
  { id: 'Separation', label: 'Separation & Exit', subTypes: ['Resignation Acceptance', 'Departmental Clearance Signoff', 'Full & Final Settlement Approval'] },
  { id: 'General', label: 'General & HR Services', subTypes: ['Employment Verification', 'Experience Certificate', 'Personal Info Update Request', 'Grievance Review'] },
];

export const ApprovalMaster: React.FC = () => {
  const { authFetch } = useAuth();
  const { companies, selectedCompanyId } = useCompany();

  // Active top-level tab
  const [activeTab, setActiveTab] = useState<'workflows' | 'pending_queue'>('workflows');

  // Master Data
  const [workflows, setWorkflows] = useState<ApprovalWorkflow[]>([]);
  const [locations, setLocations] = useState<Location[]>([]);
  const [departments, setDepartments] = useState<Department[]>([]);
  const [roles, setRoles] = useState<Role[]>([]);
  const [positions, setPositions] = useState<JobPosition[]>([]);
  const [categories, setCategories] = useState<EmployeeCategory[]>([]);
  const [grades, setGrades] = useState<Grade[]>([]);
  const [userList, setUserList] = useState<{ id: string; name: string; email: string }[]>([]);
  const [sampleEmployees, setSampleEmployees] = useState<{ id: string; name: string; code: string; dept: string }[]>([]);

  const [loading, setLoading] = useState(false);
  const [selectedModuleFilter, setSelectedModuleFilter] = useState<string>('ALL');

  // Workflow Modal state
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [modalMode, setModalMode] = useState<'create' | 'edit' | 'view'>('create');
  const [selectedRecord, setSelectedRecord] = useState<ApprovalWorkflow | null>(null);

  // Form State
  const [formData, setFormData] = useState({
    companyId: selectedCompanyId || (companies[0]?.id ?? ''),
    locationId: '',
    departmentId: '',
    employeeCategoryId: '',
    gradeId: '',
    requestType: 'Leave',
    module: 'LEAVE',
    subRequestType: 'All Leaves',
    minAmount: '',
    maxAmount: '',
    priority: 100,
    workflowName: '',
    description: '',
    status: 'ACTIVE' as ApprovalWorkflow['status'],
    levels: [
      {
        levelOrder: 1,
        levelName: 'Direct Line Manager Review',
        approverType: 'Direct Supervisor' as ApprovalLevel['approverType'],
        positionId: '',
        roleId: '',
        userId: '',
        slaHours: 24,
        autoEscalate: true,
        approvalMode: 'SEQUENTIAL' as 'SEQUENTIAL' | 'PARALLEL',
        completionRule: 'ALL' as 'ALL' | 'ANY',
        escalateToType: 'Department Head',
        escalateToUserId: '',
        escalateToRoleId: '',
        escalateAfterHours: 24,
        reminderHours: 12,
        canReturnForCorrection: true,
        canReassign: true,
        preventSelfApproval: true,
      },
      {
        levelOrder: 2,
        levelName: 'Department Head Endorsement',
        approverType: 'Department Head' as ApprovalLevel['approverType'],
        positionId: '',
        roleId: '',
        userId: '',
        slaHours: 48,
        autoEscalate: false,
        approvalMode: 'SEQUENTIAL' as 'SEQUENTIAL' | 'PARALLEL',
        completionRule: 'ALL' as 'ALL' | 'ANY',
        escalateToType: 'HR Authority',
        escalateToUserId: '',
        escalateToRoleId: '',
        escalateAfterHours: 24,
        reminderHours: 12,
        canReturnForCorrection: true,
        canReassign: true,
        preventSelfApproval: true,
      },
    ],
  });

  const [formError, setFormError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  // Simulation Drawer / Modal state
  const [isSimulationOpen, setIsSimulationOpen] = useState(false);
  const [simEmployeeId, setSimEmployeeId] = useState('');
  const [simRequestType, setSimRequestType] = useState('Leave');
  const [simAmount, setSimAmount] = useState('');
  const [simulating, setSimulating] = useState(false);
  const [simulationResult, setSimulationResult] = useState<RouteSimulationResult | null>(null);

  // Central Pending Queue state
  const [pendingItems, setPendingItems] = useState<CentralPendingItem[]>([]);
  const [pendingLoading, setPendingLoading] = useState(false);
  const [queueSubFilter, setQueueSubFilter] = useState<'my' | 'delegated' | 'escalated' | 'all'>('my');
  const [queueModuleFilter, setQueueModuleFilter] = useState<string>('ALL');
  const [queueSearch, setQueueSearch] = useState<string>('');

  // Action Dialog state (Approve / Reject / Return / Reassign)
  const [actionItem, setActionItem] = useState<CentralPendingItem | null>(null);
  const [actionType, setActionType] = useState<'APPROVE' | 'REJECT' | 'RETURN' | 'REASSIGN' | null>(null);
  const [actionRemarks, setActionRemarks] = useState('');
  const [reassignTargetUserId, setReassignTargetUserId] = useState('');
  const [actionSubmitting, setActionSubmitting] = useState(false);
  const [actionError, setActionError] = useState('');

  // Fetch Workflows
  const fetchWorkflows = async () => {
    try {
      setLoading(true);
      const url = selectedCompanyId
        ? `/api/approval-workflows?companyId=${selectedCompanyId}`
        : '/api/approval-workflows';
      const res = await authFetch(url);
      if (res.ok) {
        const data = await res.json();
        setWorkflows(data);
      }
    } catch (err) {
      console.error('Error fetching workflows:', err);
    } finally {
      setLoading(false);
    }
  };

  // Fetch Dependencies
  const fetchDependencies = async () => {
    try {
      const q = selectedCompanyId ? `?companyId=${selectedCompanyId}` : '';
      const [lRes, dRes, rRes, pRes, cRes, gRes, uRes, eRes] = await Promise.all([
        authFetch(`/api/locations${q}`),
        authFetch(`/api/departments${q}`),
        authFetch('/api/roles'),
        authFetch(`/api/positions${q}`),
        authFetch('/api/categories'),
        authFetch('/api/grades'),
        authFetch('/api/users'),
        authFetch('/api/employees?limit=25&activeOnly=true'),
      ]);

      if (lRes.ok) setLocations(await lRes.json());
      if (dRes.ok) setDepartments(await dRes.json());
      if (rRes.ok) setRoles(await rRes.json());
      if (pRes.ok) setPositions(await pRes.json());
      if (cRes.ok) setCategories(await cRes.json());
      if (gRes.ok) setGrades(await gRes.json());

      if (uRes.ok) {
        const uData = await uRes.json();
        setUserList(
          uData.map((u: any) => ({
            id: u.id,
            name: `${u.firstName} ${u.lastName || ''}`.trim() || u.email,
            email: u.email,
          }))
        );
      }

      if (eRes.ok) {
        const eData = await eRes.json();
        const emps = (Array.isArray(eData) ? eData : eData.employees || []).filter(
          (e: any) => !isEmployeeProfileLocked(e)
        );
        setSampleEmployees(
          emps.map((e: any) => ({
            id: e.id,
            name: `${e.firstName} ${e.lastName || ''}`.trim(),
            code: e.employeeNumber || '',
            dept: e.departmentName || '',
          }))
        );
        setSimEmployeeId((prev) =>
          prev && emps.some((e: any) => e.id === prev) ? prev : emps[0]?.id || ''
        );
      }
    } catch (err) {
      console.error('Error fetching approval dependencies:', err);
    }
  };

  // Fetch Central Pending Approvals
  const fetchPendingQueue = async () => {
    try {
      setPendingLoading(true);
      const q = selectedCompanyId ? `&companyId=${selectedCompanyId}` : '';
      const res = await authFetch(`/api/approvals/central-queue?scope=${queueSubFilter}${q}`);
      if (res.ok) {
        const items = await res.json();
        setPendingItems(items);
      }
    } catch (err) {
      console.error('Error fetching central pending queue:', err);
    } finally {
      setPendingLoading(false);
    }
  };

  useEffect(() => {
    fetchWorkflows();
    fetchDependencies();
    fetchPendingQueue();
    if (selectedCompanyId) {
      setFormData((prev) => ({ ...prev, companyId: selectedCompanyId }));
    }
  }, [selectedCompanyId]);

  useEffect(() => {
    if (activeTab === 'pending_queue') {
      fetchPendingQueue();
    }
  }, [activeTab, queueSubFilter, selectedCompanyId]);

  const resetForm = () => {
    setFormData({
      companyId: selectedCompanyId || (companies[0]?.id ?? ''),
      locationId: '',
      departmentId: '',
      employeeCategoryId: '',
      gradeId: '',
      requestType: 'Leave',
      module: 'LEAVE',
      subRequestType: 'All Leaves',
      minAmount: '',
      maxAmount: '',
      priority: 100,
      workflowName: '',
      description: '',
      status: 'ACTIVE',
      levels: [
        {
          levelOrder: 1,
          levelName: 'Direct Line Manager Review',
          approverType: 'Direct Supervisor',
          positionId: '',
          roleId: '',
          userId: '',
          slaHours: 24,
          autoEscalate: true,
          approvalMode: 'SEQUENTIAL',
          completionRule: 'ALL',
          escalateToType: 'Department Head',
          escalateToUserId: '',
          escalateToRoleId: '',
          escalateAfterHours: 24,
          reminderHours: 12,
          canReturnForCorrection: true,
          canReassign: true,
          preventSelfApproval: true,
        },
        {
          levelOrder: 2,
          levelName: 'Department Head Endorsement',
          approverType: 'Department Head',
          positionId: '',
          roleId: '',
          userId: '',
          slaHours: 48,
          autoEscalate: false,
          approvalMode: 'SEQUENTIAL',
          completionRule: 'ALL',
          escalateToType: 'HR Authority',
          escalateToUserId: '',
          escalateToRoleId: '',
          escalateAfterHours: 24,
          reminderHours: 12,
          canReturnForCorrection: true,
          canReassign: true,
          preventSelfApproval: true,
        },
      ],
    });
    setFormError('');
  };

  const handleAddNew = () => {
    resetForm();
    setSelectedRecord(null);
    setModalMode('create');
    setIsModalOpen(true);
  };

  const handleEdit = (wf: ApprovalWorkflow) => {
    resetForm();
    setSelectedRecord(wf);
    setFormData({
      companyId: wf.companyId,
      locationId: wf.locationId || '',
      departmentId: wf.departmentId || '',
      employeeCategoryId: wf.employeeCategoryId || '',
      gradeId: wf.gradeId || '',
      requestType: wf.requestType,
      module: wf.module || wf.requestType.toUpperCase(),
      subRequestType: wf.subRequestType || wf.requestType,
      minAmount: wf.minAmount ? String(wf.minAmount) : '',
      maxAmount: wf.maxAmount ? String(wf.maxAmount) : '',
      priority: wf.priority || 100,
      workflowName: wf.workflowName,
      description: wf.description || '',
      status: wf.status,
      levels: wf.levels?.length
        ? wf.levels.map((l) => ({
            levelOrder: l.levelOrder,
            levelName: l.levelName,
            approverType: l.approverType,
            positionId: l.positionId || '',
            roleId: l.roleId || '',
            userId: l.userId || '',
            slaHours: l.slaHours,
            autoEscalate: Boolean(l.autoEscalate),
            approvalMode: l.approvalMode || 'SEQUENTIAL',
            completionRule: l.completionRule || 'ALL',
            escalateToType: l.escalateToType || 'Next Level',
            escalateToUserId: l.escalateToUserId || '',
            escalateToRoleId: l.escalateToRoleId || '',
            escalateAfterHours: l.escalateAfterHours || 24,
            reminderHours: l.reminderHours || 12,
            canReturnForCorrection: l.canReturnForCorrection !== false,
            canReassign: l.canReassign !== false,
            preventSelfApproval: l.preventSelfApproval !== false,
          }))
        : [
            {
              levelOrder: 1,
              levelName: 'Direct Line Manager Review',
              approverType: 'Direct Supervisor',
              positionId: '',
              roleId: '',
              userId: '',
              slaHours: 48,
              autoEscalate: false,
              approvalMode: 'SEQUENTIAL',
              completionRule: 'ALL',
              escalateToType: 'Next Level',
              escalateToUserId: '',
              escalateToRoleId: '',
              escalateAfterHours: 24,
              reminderHours: 12,
              canReturnForCorrection: true,
              canReassign: true,
              preventSelfApproval: true,
            },
          ],
    });
    setModalMode('edit');
    setIsModalOpen(true);
  };

  const handleView = (wf: ApprovalWorkflow) => {
    handleEdit(wf);
    setModalMode('view');
  };

  const handleDuplicate = (wf: ApprovalWorkflow) => {
    handleEdit(wf);
    setSelectedRecord(null);
    setFormData((prev) => ({
      ...prev,
      workflowName: `${wf.workflowName} (Clone)`,
    }));
    setModalMode('create');
  };

  const addLevel = () => {
    const nextOrder = formData.levels.length + 1;
    setFormData({
      ...formData,
      levels: [
        ...formData.levels,
        {
          levelOrder: nextOrder,
          levelName: `Approval Level ${nextOrder}`,
          approverType: 'Specific Role',
          positionId: '',
          roleId: roles[0]?.id || '',
          userId: '',
          slaHours: 48,
          autoEscalate: false,
          approvalMode: 'SEQUENTIAL',
          completionRule: 'ALL',
          escalateToType: 'Department Head',
          escalateToUserId: '',
          escalateToRoleId: '',
          escalateAfterHours: 24,
          reminderHours: 12,
          canReturnForCorrection: true,
          canReassign: true,
          preventSelfApproval: true,
        },
      ],
    });
  };

  const removeLevel = (index: number) => {
    if (formData.levels.length <= 1) return;
    const newLevels = formData.levels.filter((_, i) => i !== index);
    setFormData({
      ...formData,
      levels: newLevels.map((lvl, i) => ({ ...lvl, levelOrder: i + 1 })),
    });
  };

  const moveLevel = (index: number, direction: 'up' | 'down') => {
    const targetIdx = direction === 'up' ? index - 1 : index + 1;
    if (targetIdx < 0 || targetIdx >= formData.levels.length) return;

    const copy = [...formData.levels];
    const temp = copy[index];
    copy[index] = copy[targetIdx];
    copy[targetIdx] = temp;

    setFormData({
      ...formData,
      levels: copy.map((lvl, i) => ({ ...lvl, levelOrder: i + 1 })),
    });
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError('');

    if (!formData.companyId || !formData.requestType || !formData.workflowName.trim()) {
      setFormError('Please fill in Company, Request Type, and Workflow Name.');
      return;
    }

    try {
      setSubmitting(true);
      let res;
      if (modalMode === 'create') {
        res = await authFetch('/api/approval-workflows', {
          method: 'POST',
          body: JSON.stringify(formData),
        });
      } else if (modalMode === 'edit' && selectedRecord) {
        res = await authFetch(`/api/approval-workflows/${selectedRecord.id}`, {
          method: 'PUT',
          body: JSON.stringify(formData),
        });
      }

      if (res && res.ok) {
        await fetchWorkflows();
        setIsModalOpen(false);
      } else if (res) {
        const err = await res.json();
        setFormError(err.error || 'Operation failed');
      }
    } catch (err: any) {
      setFormError(err.message || 'An unexpected error occurred');
    } finally {
      setSubmitting(false);
    }
  };

  // Run Route Simulation
  const runRouteSimulation = async () => {
    try {
      setSimulating(true);
      const res = await authFetch('/api/approval-workflows/preview-route', {
        method: 'POST',
        body: JSON.stringify({
          companyId: selectedCompanyId || companies[0]?.id,
          employeeId: simEmployeeId,
          requestType: simRequestType,
          amount: simAmount ? Number(simAmount) : undefined,
        }),
      });

      if (res.ok) {
        const data = await res.json();
        setSimulationResult(data);
      }
    } catch (err) {
      console.error('Simulation error:', err);
    } finally {
      setSimulating(false);
    }
  };

  // Execute Action on Pending Queue
  const executeAction = async () => {
    if (!actionItem || !actionType) return;
    setActionError('');

    if (actionType === 'REJECT' && !actionRemarks.trim()) {
      setActionError('Rejection remarks are mandatory.');
      return;
    }

    if (actionType === 'REASSIGN' && !reassignTargetUserId) {
      setActionError('Please select a target user to reassign.');
      return;
    }

    try {
      setActionSubmitting(true);
      const res = await authFetch('/api/approvals/action', {
        method: 'POST',
        body: JSON.stringify({
          module: actionItem.module,
          requestId: actionItem.rawId,
          action: actionType,
          remarks: actionRemarks.trim(),
          reassignToUserId: reassignTargetUserId || undefined,
        }),
      });

      if (res.ok) {
        setActionItem(null);
        setActionType(null);
        setActionRemarks('');
        setReassignTargetUserId('');
        await fetchPendingQueue();
      } else {
        const err = await res.json();
        setActionError(err.error || 'Failed to process approval action');
      }
    } catch (err: any) {
      setActionError(err.message || 'Action error occurred');
    } finally {
      setActionSubmitting(false);
    }
  };

  // Filter workflows by module
  const filteredWorkflows = workflows.filter((w) => {
    if (selectedModuleFilter === 'ALL') return true;
    const mod = (w.module || w.requestType || '').toUpperCase();
    return mod.includes(selectedModuleFilter.toUpperCase());
  });

  // Filter pending queue
  const filteredPendingItems = pendingItems.filter((item) => {
    if (queueModuleFilter !== 'ALL' && item.module.toUpperCase() !== queueModuleFilter.toUpperCase()) {
      return false;
    }
    if (queueSearch.trim()) {
      const q = queueSearch.toLowerCase();
      const matchName = item.employeeName.toLowerCase().includes(q);
      const matchRef = item.referenceNumber.toLowerCase().includes(q);
      const matchDept = (item.departmentName || '').toLowerCase().includes(q);
      const matchSummary = item.summary.toLowerCase().includes(q);
      if (!matchName && !matchRef && !matchDept && !matchSummary) return false;
    }
    return true;
  });

  const columns: Column<ApprovalWorkflow>[] = [
    {
      key: 'workflowName',
      header: 'Workflow Name & Scope',
      render: (w) => (
        <div className="space-y-1">
          <div className="font-bold text-slate-900 text-sm flex items-center gap-2">
            {w.workflowName}
            {w.isDefault && (
              <span className="px-1.5 py-0.5 rounded text-[10px] font-semibold bg-emerald-100 text-emerald-800">
                Default
              </span>
            )}
          </div>
          <div className="flex items-center gap-2 flex-wrap text-xs text-slate-500">
            <span className="inline-flex items-center gap-1">
              <Building2 className="w-3 h-3 text-slate-400" />
              {w.companyName || 'All Companies'}
            </span>
            {w.departmentName && (
              <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 bg-slate-100 rounded text-slate-700">
                Dept: {w.departmentName}
              </span>
            )}
            {w.locationName && (
              <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 bg-slate-100 rounded text-slate-700">
                Loc: {w.locationName}
              </span>
            )}
            {w.employeeCategoryName && (
              <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 bg-slate-100 rounded text-slate-700">
                Category: {w.employeeCategoryName}
              </span>
            )}
            {(w.minAmount || w.maxAmount) && (
              <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 bg-amber-50 text-amber-700 rounded font-mono">
                <DollarSign className="w-3 h-3" />
                PKR {w.minAmount ? Number(w.minAmount).toLocaleString() : '0'} – {w.maxAmount ? Number(w.maxAmount).toLocaleString() : '∞'}
              </span>
            )}
          </div>
        </div>
      ),
    },
    {
      key: 'requestType',
      header: 'Module / Type',
      render: (w) => (
        <div>
          <span className="inline-flex px-2.5 py-1 rounded-md text-xs font-semibold bg-indigo-50 text-indigo-700 border border-indigo-100">
            {w.module || w.requestType}
          </span>
          {w.subRequestType && w.subRequestType !== w.requestType && (
            <div className="text-[11px] text-slate-500 mt-0.5 truncate max-w-[140px]">
              {w.subRequestType}
            </div>
          )}
        </div>
      ),
      width: '150px',
    },
    {
      key: 'levels',
      header: 'Approval Sequence & Execution Tiers',
      render: (w) => (
        <div className="flex items-center gap-1.5 flex-wrap">
          {w.levels?.map((lvl, idx) => (
            <React.Fragment key={idx}>
              <div
                className="inline-flex items-center gap-1.5 text-[11px] font-medium bg-slate-100 hover:bg-slate-200 text-slate-800 px-2.5 py-1 rounded-md border border-slate-200 transition-colors shadow-2xs"
                title={`${lvl.levelName} (${lvl.approverType}) - SLA: ${lvl.slaHours}h${lvl.autoEscalate ? ', Auto-Escalation' : ''}`}
              >
                <span className="w-4 h-4 rounded-full bg-indigo-600 text-white flex items-center justify-center text-[10px] font-bold">
                  {lvl.levelOrder}
                </span>
                <span className="font-semibold">{lvl.approverType}</span>
                <span className="text-[10px] text-slate-500 font-mono flex items-center gap-0.5">
                  <Clock className="w-2.5 h-2.5 text-slate-400" />
                  {lvl.slaHours}h
                </span>
                {lvl.autoEscalate && (
                  <span className="w-1.5 h-1.5 rounded-full bg-amber-500" title="Auto-Escalate enabled" />
                )}
              </div>
              {idx < (w.levels?.length || 0) - 1 && (
                <ArrowRight className="w-3.5 h-3.5 text-slate-400 shrink-0" />
              )}
            </React.Fragment>
          ))}
        </div>
      ),
    },
    {
      key: 'priority',
      header: 'Precedence',
      render: (w) => (
        <div className="text-xs font-mono font-medium text-slate-600">
          Pri: {w.priority ?? 100}
          <div className="text-[10px] text-slate-400">v{w.version ?? 1}</div>
        </div>
      ),
      width: '90px',
    },
    {
      key: 'status',
      header: 'Status',
      render: (w) => (
        <span
          className={`inline-flex items-center px-2 py-0.5 rounded text-xs font-semibold ${
            w.status === 'ACTIVE'
              ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
              : 'bg-slate-100 text-slate-600 border border-slate-200'
          }`}
        >
          {formatStatusLabel(w.status)}
        </span>
      ),
      width: '100px',
    },
    {
      key: 'actions',
      header: 'Simulate',
      render: (w) => (
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            setSimRequestType(w.requestType);
            setIsSimulationOpen(true);
            runRouteSimulation();
          }}
          className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium text-indigo-700 bg-indigo-50 hover:bg-indigo-100 rounded border border-indigo-200 transition-colors"
          title="Simulate route for an employee"
        >
          <Play className="w-3 h-3 text-indigo-600" />
          Test Route
        </button>
      ),
      width: '110px',
    },
  ];

  return (
    <div className="space-y-6">
      {/* Top Header & Tab Navigation */}
      <div className="bg-white border border-slate-200 rounded-xl p-5 shadow-xs">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div>
            <div className="flex items-center gap-2">
              <div className="p-2 bg-indigo-50 text-indigo-600 rounded-lg">
                <Shield className="w-5 h-5" />
              </div>
              <div>
                <h1 className="text-xl font-bold text-slate-900">
                  Centralized Workflow & Approval Hierarchy Engine
                </h1>
                <p className="text-xs text-slate-500 mt-0.5">
                  Universal governance framework: Configure multi-tier matrices with dynamic reporting hierarchies, SLA escalations, and centralized pending approval routing.
                </p>
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => {
                setIsSimulationOpen(true);
                runRouteSimulation();
              }}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors border border-slate-300"
            >
              <Sparkles className="w-4 h-4 text-indigo-600" />
              Simulate Approval Route
            </button>
            <button
              type="button"
              onClick={handleAddNew}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-indigo-600 hover:bg-indigo-700 rounded-lg transition-colors shadow-xs"
            >
              <Plus className="w-4 h-4" />
              Configure Approval Hierarchy
            </button>
          </div>
        </div>

        {/* Tab Toggle */}
        <div className="flex items-center gap-2 mt-5 border-t border-slate-100 pt-4">
          <button
            type="button"
            onClick={() => setActiveTab('workflows')}
            className={`inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold rounded-lg transition-all ${
              activeTab === 'workflows'
                ? 'bg-indigo-600 text-white shadow-xs'
                : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
            }`}
          >
            <Layers className="w-4 h-4" />
            Configured Hierarchies & Matrix ({workflows.length})
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('pending_queue')}
            className={`inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold rounded-lg transition-all ${
              activeTab === 'pending_queue'
                ? 'bg-indigo-600 text-white shadow-xs'
                : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
            }`}
          >
            <Clock className="w-4 h-4" />
            Central Pending Approvals Queue
            {pendingItems.length > 0 && (
              <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                activeTab === 'pending_queue' ? 'bg-white text-indigo-700' : 'bg-indigo-600 text-white'
              }`}>
                {pendingItems.length}
              </span>
            )}
          </button>
        </div>
      </div>

      {/* TAB 1: WORKFLOW DEFINITIONS & MATRIX */}
      {activeTab === 'workflows' && (
        <div className="space-y-4">
          {/* Module Filter Chips */}
          <div className="flex items-center gap-1.5 overflow-x-auto pb-1 text-xs">
            <span className="text-slate-500 font-semibold text-[11px] uppercase tracking-wider mr-1">
              Filter Module:
            </span>
            <button
              type="button"
              onClick={() => setSelectedModuleFilter('ALL')}
              className={`px-3 py-1 rounded-full font-medium transition-all ${
                selectedModuleFilter === 'ALL'
                  ? 'bg-slate-900 text-white font-semibold shadow-2xs'
                  : 'bg-white border border-slate-200 text-slate-600 hover:bg-slate-100'
              }`}
            >
              All Modules ({workflows.length})
            </button>
            {MODULE_OPTIONS.map((m) => {
              const count = workflows.filter(
                (w) => (w.module || w.requestType || '').toUpperCase() === m.id.toUpperCase()
              ).length;
              return (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => setSelectedModuleFilter(m.id)}
                  className={`px-3 py-1 rounded-full font-medium transition-all flex items-center gap-1.5 ${
                    selectedModuleFilter === m.id
                      ? 'bg-indigo-600 text-white font-semibold shadow-2xs'
                      : 'bg-white border border-slate-200 text-slate-600 hover:bg-slate-100'
                  }`}
                >
                  {m.label}
                  <span className={`text-[10px] px-1.5 py-0.2 rounded-full ${
                    selectedModuleFilter === m.id ? 'bg-white/20 text-white' : 'bg-slate-100 text-slate-600'
                  }`}>
                    {count}
                  </span>
                </button>
              );
            })}
          </div>

          <DataTable
            title="Active Workflow Hierarchies"
            subtitle="Deterministic approval paths mapped against organizational matrices, transaction limits, and supervisory reporting trees."
            data={filteredWorkflows}
            columns={columns}
            onAddNew={handleAddNew}
            addNewLabel="Define Approval Flow"
            onView={handleView}
            onEdit={handleEdit}
            loading={loading}
            onRefresh={fetchWorkflows}
            searchPlaceholder="Search by workflow name, department, or module..."
          />
        </div>
      )}

      {/* TAB 2: CENTRAL PENDING APPROVALS QUEUE */}
      {activeTab === 'pending_queue' && (
        <div className="space-y-4">
          {/* Sub-Filters & Controls */}
          <div className="bg-white border border-slate-200 rounded-xl p-4 shadow-xs flex flex-col md:flex-row md:items-center justify-between gap-3">
            <div className="flex items-center gap-2 flex-wrap text-xs">
              <span className="font-semibold text-slate-600">Scope:</span>
              <button
                type="button"
                onClick={() => setQueueSubFilter('my')}
                className={`px-3 py-1.5 rounded-lg font-medium transition-colors ${
                  queueSubFilter === 'my'
                    ? 'bg-indigo-600 text-white'
                    : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                }`}
              >
                My Pending Action
              </button>
              <button
                type="button"
                onClick={() => setQueueSubFilter('delegated')}
                className={`px-3 py-1.5 rounded-lg font-medium transition-colors ${
                  queueSubFilter === 'delegated'
                    ? 'bg-indigo-600 text-white'
                    : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                }`}
              >
                Delegated to Me
              </button>
              <button
                type="button"
                onClick={() => setQueueSubFilter('escalated')}
                className={`px-3 py-1.5 rounded-lg font-medium transition-colors flex items-center gap-1 ${
                  queueSubFilter === 'escalated'
                    ? 'bg-rose-600 text-white'
                    : 'bg-rose-50 text-rose-700 hover:bg-rose-100 border border-rose-200'
                }`}
              >
                <AlertTriangle className="w-3.5 h-3.5" />
                Escalated / SLA Breached
              </button>
              <button
                type="button"
                onClick={() => setQueueSubFilter('all')}
                className={`px-3 py-1.5 rounded-lg font-medium transition-colors ${
                  queueSubFilter === 'all'
                    ? 'bg-indigo-600 text-white'
                    : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                }`}
              >
                All Department Requests
              </button>
            </div>

            <div className="flex items-center gap-2">
              <div className="relative">
                <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                <input
                  type="text"
                  placeholder="Search employee, reference..."
                  value={queueSearch}
                  onChange={(e) => setQueueSearch(e.target.value)}
                  className="pl-8 pr-3 py-1.5 text-xs border border-slate-300 rounded-lg focus:ring-2 focus:ring-indigo-500 w-52"
                />
              </div>

              <select
                value={queueModuleFilter}
                onChange={(e) => setQueueModuleFilter(e.target.value)}
                className="text-xs px-2.5 py-1.5 border border-slate-300 rounded-lg focus:ring-2 focus:ring-indigo-500"
              >
                <option value="ALL">All Modules</option>
                <option value="LEAVE">Leave</option>
                <option value="LOANS">Loans & Advances</option>
                <option value="ATTENDANCE">Attendance</option>
                <option value="RECRUITMENT">Recruitment</option>
                <option value="MOVEMENT">Movement</option>
                <option value="SEPARATION">Separation & Exit</option>
              </select>

              <button
                type="button"
                onClick={fetchPendingQueue}
                className="p-1.5 text-slate-500 hover:text-slate-800 rounded-lg border border-slate-300 hover:bg-slate-100"
                title="Refresh Queue"
              >
                <RotateCcw className="w-4 h-4" />
              </button>
            </div>
          </div>

          {/* Pending Items List */}
          {pendingLoading ? (
            <div className="p-12 text-center text-slate-400 text-sm bg-white rounded-xl border border-slate-200">
              Loading pending approvals...
            </div>
          ) : filteredPendingItems.length === 0 ? (
            <div className="p-12 text-center text-slate-500 bg-white rounded-xl border border-slate-200 space-y-2">
              <CheckCircle2 className="w-10 h-10 text-emerald-500 mx-auto opacity-70" />
              <div className="font-semibold text-slate-800">Approvals Queue is Clear</div>
              <p className="text-xs text-slate-400 max-w-md mx-auto">
                No items are currently awaiting your review under the "{queueSubFilter}" filter scope.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-3">
              {filteredPendingItems.map((item) => (
                <div
                  key={item.id}
                  className={`bg-white border rounded-xl p-4 shadow-2xs hover:border-indigo-300 transition-all ${
                    item.slaBreached ? 'border-rose-300 bg-rose-50/20' : 'border-slate-200'
                  }`}
                >
                  <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
                    <div className="space-y-1.5 flex-1">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="px-2 py-0.5 rounded text-xs font-bold bg-indigo-50 text-indigo-700 border border-indigo-100">
                          {formatModuleLabel(item.module)}
                        </span>
                        <span className="font-mono text-xs font-semibold text-slate-700">
                          {item.referenceNumber}
                        </span>
                        {item.isDelegated && (
                          <span className="px-2 py-0.5 rounded text-[10px] font-semibold bg-purple-100 text-purple-800 border border-purple-200">
                            Delegated Authority
                          </span>
                        )}
                        {item.slaBreached ? (
                          <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-rose-100 text-rose-800 border border-rose-200 flex items-center gap-1">
                            <AlertTriangle className="w-3 h-3 text-rose-600" />
                            SLA Breached ({item.hoursElapsed}h / {item.slaHours}h)
                          </span>
                        ) : (
                          <span className="px-2 py-0.5 rounded text-[10px] font-medium bg-slate-100 text-slate-600 flex items-center gap-1">
                            <Clock className="w-3 h-3 text-slate-400" />
                            SLA: {item.hoursElapsed}h / {item.slaHours}h
                          </span>
                        )}
                      </div>

                      <div className="flex items-center gap-2 text-sm font-bold text-slate-900">
                        <span>{item.employeeName}</span>
                        {item.employeeCode && (
                          <span className="text-xs font-mono font-normal text-slate-400">
                            ({item.employeeCode})
                          </span>
                        )}
                        <span className="text-xs font-normal text-slate-500">• {item.departmentName}</span>
                      </div>

                      <p className="text-xs text-slate-600 bg-slate-50 p-2 rounded-lg border border-slate-100">
                        {item.summary}
                      </p>

                      <div className="text-[11px] text-slate-400 flex items-center gap-3">
                        <span>Submitted: {new Date(item.submissionDate).toLocaleString()}</span>
                        <span>Tier: {item.currentLevelName} (Level {item.currentLevelOrder})</span>
                      </div>
                    </div>

                    {/* Action Buttons */}
                    <div className="flex items-center gap-2 shrink-0 self-end md:self-center">
                      <button
                        type="button"
                        onClick={() => {
                          setActionItem(item);
                          setActionType('APPROVE');
                          setActionRemarks('');
                          setActionError('');
                        }}
                        className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold text-emerald-700 bg-emerald-50 hover:bg-emerald-100 rounded-lg border border-emerald-200 transition-colors shadow-2xs"
                      >
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        Approve
                      </button>

                      <button
                        type="button"
                        onClick={() => {
                          setActionItem(item);
                          setActionType('REJECT');
                          setActionRemarks('');
                          setActionError('');
                        }}
                        className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold text-rose-700 bg-rose-50 hover:bg-rose-100 rounded-lg border border-rose-200 transition-colors shadow-2xs"
                      >
                        <XCircle className="w-3.5 h-3.5" />
                        Reject
                      </button>

                      {item.canReturn && (
                        <button
                          type="button"
                          onClick={() => {
                            setActionItem(item);
                            setActionType('RETURN');
                            setActionRemarks('');
                            setActionError('');
                          }}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-amber-700 bg-amber-50 hover:bg-amber-100 rounded-lg border border-amber-200 transition-colors"
                          title="Return for Correction"
                        >
                          <RotateCcw className="w-3 h-3" />
                          Return
                        </button>
                      )}

                      {item.canReassign && (
                        <button
                          type="button"
                          onClick={() => {
                            setActionItem(item);
                            setActionType('REASSIGN');
                            setActionRemarks('');
                            setActionError('');
                          }}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg border border-slate-300 transition-colors"
                          title="Reassign to another user"
                        >
                          <Send className="w-3 h-3" />
                          Reassign
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* MODAL 1: CONFIGURE APPROVAL HIERARCHY (Add / Edit / View) */}
      <Modal
        isOpen={isModalOpen}
        onClose={() => setIsModalOpen(false)}
        title={
          modalMode === 'create'
            ? 'Configure Approval Hierarchy'
            : modalMode === 'edit'
            ? `Edit Approval Flow: ${selectedRecord?.workflowName}`
            : `Approval Flow Details: ${selectedRecord?.workflowName}`
        }
        subtitle="Universal approval framework configured once and reused across HRMS modules."
        maxWidth="4xl"
      >
        <form onSubmit={handleSubmit} className="space-y-6">
          {formError && (
            <div className="p-3 bg-rose-50 border border-rose-200 text-rose-700 rounded-lg text-xs font-medium">
              {formError}
            </div>
          )}

          {/* Section 1: Scope & Identification */}
          <div className="space-y-3">
            <h3 className="text-xs font-bold text-slate-800 uppercase tracking-wider flex items-center gap-1.5">
              <Shield className="w-3.5 h-3.5 text-indigo-600" />
              1. Basic Scope & Identification
            </h3>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-3 bg-slate-50 p-3.5 rounded-xl border border-slate-200">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Company Scope <span className="text-rose-500">*</span>
                </label>
                <select
                  disabled={modalMode !== 'create'}
                  value={formData.companyId}
                  onChange={(e) => setFormData({ ...formData, companyId: e.target.value })}
                  className="w-full text-xs px-2.5 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-indigo-500 disabled:bg-slate-100"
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
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Module / Request Type <span className="text-rose-500">*</span>
                </label>
                <select
                  disabled={modalMode === 'view'}
                  value={formData.requestType}
                  onChange={(e) => {
                    const selectedMod = e.target.value;
                    const matchedMod = MODULE_OPTIONS.find((m) => m.id === selectedMod);
                    setFormData({
                      ...formData,
                      requestType: selectedMod,
                      module: selectedMod.toUpperCase(),
                      subRequestType: matchedMod?.subTypes[0] || selectedMod,
                    });
                  }}
                  className="w-full text-xs px-2.5 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-indigo-500 disabled:bg-slate-100"
                >
                  {MODULE_OPTIONS.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.label} ({m.id})
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Sub-Request Category
                </label>
                <select
                  disabled={modalMode === 'view'}
                  value={formData.subRequestType}
                  onChange={(e) => setFormData({ ...formData, subRequestType: e.target.value })}
                  className="w-full text-xs px-2.5 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-indigo-500 disabled:bg-slate-100"
                >
                  {MODULE_OPTIONS.find((m) => m.id === formData.requestType)?.subTypes.map((st) => (
                    <option key={st} value={st}>
                      {st}
                    </option>
                  )) || <option value="All">All Categories</option>}
                </select>
              </div>

              <div className="md:col-span-2">
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Workflow Name <span className="text-rose-500">*</span>
                </label>
                <input
                  type="text"
                  disabled={modalMode === 'view'}
                  value={formData.workflowName}
                  onChange={(e) => setFormData({ ...formData, workflowName: e.target.value })}
                  placeholder="e.g. Standard Multi-Tier Loan Sanction Protocol"
                  className="w-full text-xs px-2.5 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-indigo-500 disabled:bg-slate-100"
                  required
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Rule Precedence (Priority)
                </label>
                <input
                  type="number"
                  disabled={modalMode === 'view'}
                  value={formData.priority}
                  onChange={(e) => setFormData({ ...formData, priority: Number(e.target.value) })}
                  className="w-full text-xs px-2.5 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-indigo-500 disabled:bg-slate-100 font-mono"
                  placeholder="Higher = higher priority (e.g. 100)"
                />
              </div>

              <div className="md:col-span-3">
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Description / Business Purpose
                </label>
                <input
                  type="text"
                  disabled={modalMode === 'view'}
                  value={formData.description}
                  onChange={(e) => setFormData({ ...formData, description: e.target.value })}
                  placeholder="e.g. Mandatory 3-tier sequence for financial disbursements exceeding PKR 50,000."
                  className="w-full text-xs px-2.5 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-indigo-500 disabled:bg-slate-100"
                />
              </div>
            </div>
          </div>

          {/* Section 2: Approval Matrix Conditions */}
          <div className="space-y-3">
            <h3 className="text-xs font-bold text-slate-800 uppercase tracking-wider flex items-center gap-1.5">
              <Filter className="w-3.5 h-3.5 text-indigo-600" />
              2. Approval Matrix & Applicability Conditions (Optional Filters)
            </h3>

            <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-3 bg-slate-50 p-3.5 rounded-xl border border-slate-200 text-xs">
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Target Department</label>
                <select
                  disabled={modalMode === 'view'}
                  value={formData.departmentId}
                  onChange={(e) => setFormData({ ...formData, departmentId: e.target.value })}
                  className="w-full text-xs px-2 py-1.5 border border-slate-300 rounded-lg disabled:bg-slate-100"
                >
                  <option value="">All Departments (Global)</option>
                  {departments.map((d) => (
                    <option key={d.id} value={d.id}>
                      {d.departmentName}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">Target Location</label>
                <select
                  disabled={modalMode === 'view'}
                  value={formData.locationId}
                  onChange={(e) => setFormData({ ...formData, locationId: e.target.value })}
                  className="w-full text-xs px-2 py-1.5 border border-slate-300 rounded-lg disabled:bg-slate-100"
                >
                  <option value="">All Locations (Global)</option>
                  {locations.map((l) => (
                    <option key={l.id} value={l.id}>
                      {l.locationName}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">Employee Category</label>
                <select
                  disabled={modalMode === 'view'}
                  value={formData.employeeCategoryId}
                  onChange={(e) => setFormData({ ...formData, employeeCategoryId: e.target.value })}
                  className="w-full text-xs px-2 py-1.5 border border-slate-300 rounded-lg disabled:bg-slate-100"
                >
                  <option value="">All Categories</option>
                  {categories.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.categoryName}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">Grade Threshold</label>
                <select
                  disabled={modalMode === 'view'}
                  value={formData.gradeId}
                  onChange={(e) => setFormData({ ...formData, gradeId: e.target.value })}
                  className="w-full text-xs px-2 py-1.5 border border-slate-300 rounded-lg disabled:bg-slate-100"
                >
                  <option value="">All Grades</option>
                  {grades.map((g) => (
                    <option key={g.id} value={g.id}>
                      {g.gradeName}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">Min Amount (PKR)</label>
                <input
                  type="number"
                  disabled={modalMode === 'view'}
                  value={formData.minAmount}
                  onChange={(e) => setFormData({ ...formData, minAmount: e.target.value })}
                  placeholder="e.g. 0"
                  className="w-full text-xs px-2 py-1.5 border border-slate-300 rounded-lg font-mono disabled:bg-slate-100"
                />
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">Max Amount (PKR)</label>
                <input
                  type="number"
                  disabled={modalMode === 'view'}
                  value={formData.maxAmount}
                  onChange={(e) => setFormData({ ...formData, maxAmount: e.target.value })}
                  placeholder="e.g. 100000"
                  className="w-full text-xs px-2 py-1.5 border border-slate-300 rounded-lg font-mono disabled:bg-slate-100"
                />
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">Workflow Status</label>
                <select
                  disabled={modalMode === 'view'}
                  value={formData.status}
                  onChange={(e) => setFormData({ ...formData, status: e.target.value as any })}
                  className="w-full text-xs px-2 py-1.5 border border-slate-300 rounded-lg disabled:bg-slate-100"
                >
                  <option value="ACTIVE">ACTIVE</option>
                  <option value="INACTIVE">INACTIVE</option>
                </select>
              </div>
            </div>
          </div>

          {/* Section 3: Approval Tiers & Escalation Sequence */}
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-xs font-bold text-slate-800 uppercase tracking-wider flex items-center gap-1.5">
                <Users className="w-3.5 h-3.5 text-indigo-600" />
                3. Approval Tiers & Escalation Sequence ({formData.levels.length} Tiers)
              </h3>
              {modalMode !== 'view' && (
                <button
                  type="button"
                  onClick={addLevel}
                  className="inline-flex items-center gap-1 text-xs font-semibold text-indigo-600 hover:text-indigo-800 bg-indigo-50 hover:bg-indigo-100 px-2.5 py-1 rounded-md transition-colors"
                >
                  <Plus className="w-3.5 h-3.5" />
                  Add Tier
                </button>
              )}
            </div>

            <div className="space-y-3">
              {formData.levels.map((lvl, index) => (
                <div
                  key={index}
                  className="p-3.5 bg-white border border-slate-200 rounded-xl shadow-2xs space-y-3 text-xs"
                >
                  <div className="flex items-center justify-between border-b border-slate-100 pb-2">
                    <div className="flex items-center gap-2">
                      <span className="w-6 h-6 rounded-full bg-indigo-600 text-white flex items-center justify-center font-bold text-xs">
                        {lvl.levelOrder}
                      </span>
                      <span className="font-bold text-slate-800 text-sm">{lvl.levelName}</span>
                    </div>

                    {modalMode !== 'view' && (
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => moveLevel(index, 'up')}
                          disabled={index === 0}
                          className="p-1 text-slate-400 hover:text-slate-700 disabled:opacity-30 rounded"
                          title="Move Up"
                        >
                          <ArrowUp className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => moveLevel(index, 'down')}
                          disabled={index === formData.levels.length - 1}
                          className="p-1 text-slate-400 hover:text-slate-700 disabled:opacity-30 rounded"
                          title="Move Down"
                        >
                          <ArrowDown className="w-3.5 h-3.5" />
                        </button>
                        {formData.levels.length > 1 && (
                          <button
                            type="button"
                            onClick={() => removeLevel(index)}
                            className="p-1 text-slate-400 hover:text-rose-600 rounded ml-1"
                            title="Remove Tier"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    )}
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-2.5">
                    <div>
                      <label className="block text-[10px] font-semibold text-slate-500 mb-0.5">
                        Tier Display Name
                      </label>
                      <input
                        type="text"
                        disabled={modalMode === 'view'}
                        value={lvl.levelName}
                        onChange={(e) => {
                          const updated = [...formData.levels];
                          updated[index].levelName = e.target.value;
                          setFormData({ ...formData, levels: updated });
                        }}
                        className="w-full px-2 py-1.5 border border-slate-300 rounded text-xs"
                        required
                      />
                    </div>

                    <div>
                      <label className="block text-[10px] font-semibold text-slate-500 mb-0.5">
                        Approver Resolution Method
                      </label>
                      <select
                        disabled={modalMode === 'view'}
                        value={lvl.approverType}
                        onChange={(e) => {
                          const updated = [...formData.levels];
                          updated[index].approverType = e.target.value as any;
                          setFormData({ ...formData, levels: updated });
                        }}
                        className="w-full px-2 py-1.5 border border-slate-300 rounded text-xs"
                      >
                        <option value="Direct Supervisor">Direct Supervisor (From Reporting Tree)</option>
                        <option value="Department Head">Department Head (HOD)</option>
                        <option value="Location Head">Location / Plant Head</option>
                        <option value="Specific Role">Specific Role (e.g. HR Admin, Finance)</option>
                        <option value="Specific Position">Specific Job Position</option>
                        <option value="Specific User">Specific User</option>
                        <option value="HR Authority">Designated HR Authority</option>
                        <option value="Finance Authority">Designated Finance Authority</option>
                      </select>
                    </div>

                    {lvl.approverType === 'Specific Role' && (
                      <div>
                        <label className="block text-[10px] font-semibold text-slate-500 mb-0.5">
                          Assigned Role
                        </label>
                        <select
                          disabled={modalMode === 'view'}
                          value={lvl.roleId}
                          onChange={(e) => {
                            const updated = [...formData.levels];
                            updated[index].roleId = e.target.value;
                            setFormData({ ...formData, levels: updated });
                          }}
                          className="w-full px-2 py-1.5 border border-slate-300 rounded text-xs"
                        >
                          <option value="">Select Role</option>
                          {roles.map((r) => (
                            <option key={r.id} value={r.id}>
                              {r.roleName}
                            </option>
                          ))}
                        </select>
                      </div>
                    )}

                    {lvl.approverType === 'Specific Position' && (
                      <div>
                        <label className="block text-[10px] font-semibold text-slate-500 mb-0.5">
                          Assigned Job Position
                        </label>
                        <select
                          disabled={modalMode === 'view'}
                          value={lvl.positionId}
                          onChange={(e) => {
                            const updated = [...formData.levels];
                            updated[index].positionId = e.target.value;
                            setFormData({ ...formData, levels: updated });
                          }}
                          className="w-full px-2 py-1.5 border border-slate-300 rounded text-xs"
                        >
                          <option value="">Select Position</option>
                          {positions.map((p) => (
                            <option key={p.id} value={p.id}>
                              {p.positionTitle}
                            </option>
                          ))}
                        </select>
                      </div>
                    )}

                    {lvl.approverType === 'Specific User' && (
                      <div>
                        <label className="block text-[10px] font-semibold text-slate-500 mb-0.5">
                          Assigned User
                        </label>
                        <select
                          disabled={modalMode === 'view'}
                          value={lvl.userId}
                          onChange={(e) => {
                            const updated = [...formData.levels];
                            updated[index].userId = e.target.value;
                            setFormData({ ...formData, levels: updated });
                          }}
                          className="w-full px-2 py-1.5 border border-slate-300 rounded text-xs"
                        >
                          <option value="">Select User</option>
                          {userList.map((u) => (
                            <option key={u.id} value={u.id}>
                              {u.name} ({u.email})
                            </option>
                          ))}
                        </select>
                      </div>
                    )}

                    <div>
                      <label className="block text-[10px] font-semibold text-slate-500 mb-0.5">
                        SLA Window (Hours)
                      </label>
                      <input
                        type="number"
                        min={1}
                        max={168}
                        disabled={modalMode === 'view'}
                        value={lvl.slaHours}
                        onChange={(e) => {
                          const updated = [...formData.levels];
                          updated[index].slaHours = Number(e.target.value);
                          setFormData({ ...formData, levels: updated });
                        }}
                        className="w-full px-2 py-1.5 border border-slate-300 rounded text-xs font-mono"
                      />
                    </div>

                    <div>
                      <label className="block text-[10px] font-semibold text-slate-500 mb-0.5">
                        Approval Mode
                      </label>
                      <select
                        disabled={modalMode === 'view'}
                        value={lvl.approvalMode}
                        onChange={(e) => {
                          const updated = [...formData.levels];
                          updated[index].approvalMode = e.target.value as any;
                          setFormData({ ...formData, levels: updated });
                        }}
                        className="w-full px-2 py-1.5 border border-slate-300 rounded text-xs"
                      >
                        <option value="SEQUENTIAL">Sequential (Tier-by-Tier)</option>
                        <option value="PARALLEL">Parallel (Concurrent)</option>
                      </select>
                    </div>

                    <div>
                      <label className="block text-[10px] font-semibold text-slate-500 mb-0.5">
                        Completion Consensus
                      </label>
                      <select
                        disabled={modalMode === 'view'}
                        value={lvl.completionRule}
                        onChange={(e) => {
                          const updated = [...formData.levels];
                          updated[index].completionRule = e.target.value as any;
                          setFormData({ ...formData, levels: updated });
                        }}
                        className="w-full px-2 py-1.5 border border-slate-300 rounded text-xs"
                      >
                        <option value="ALL">All Approvers Must Sign</option>
                        <option value="ANY">Any Single Signoff Suffices</option>
                      </select>
                    </div>

                    <div>
                      <label className="block text-[10px] font-semibold text-slate-500 mb-0.5">
                        Escalate Beyond SLA To
                      </label>
                      <select
                        disabled={modalMode === 'view'}
                        value={lvl.escalateToType}
                        onChange={(e) => {
                          const updated = [...formData.levels];
                          updated[index].escalateToType = e.target.value;
                          setFormData({ ...formData, levels: updated });
                        }}
                        className="w-full px-2 py-1.5 border border-slate-300 rounded text-xs"
                      >
                        <option value="Next Level">Next Level</option>
                        <option value="Department Head">Department Head</option>
                        <option value="HR Authority">HR Authority</option>
                        <option value="Specific Role">Specific Role</option>
                      </select>
                    </div>
                  </div>

                  {/* Governance checkboxes */}
                  <div className="flex items-center gap-4 pt-1 border-t border-slate-100 flex-wrap text-[11px] text-slate-600">
                    <label className="flex items-center gap-1.5 cursor-pointer">
                      <input
                        type="checkbox"
                        disabled={modalMode === 'view'}
                        checked={lvl.autoEscalate}
                        onChange={(e) => {
                          const updated = [...formData.levels];
                          updated[index].autoEscalate = e.target.checked;
                          setFormData({ ...formData, levels: updated });
                        }}
                        className="rounded text-indigo-600 focus:ring-indigo-500"
                      />
                      <span>Auto-Escalate on SLA Breach</span>
                    </label>

                    <label className="flex items-center gap-1.5 cursor-pointer">
                      <input
                        type="checkbox"
                        disabled={modalMode === 'view'}
                        checked={lvl.preventSelfApproval}
                        onChange={(e) => {
                          const updated = [...formData.levels];
                          updated[index].preventSelfApproval = e.target.checked;
                          setFormData({ ...formData, levels: updated });
                        }}
                        className="rounded text-indigo-600 focus:ring-indigo-500"
                      />
                      <span className="font-semibold text-indigo-900">Prevent Self-Approval Safeguard</span>
                    </label>

                    <label className="flex items-center gap-1.5 cursor-pointer">
                      <input
                        type="checkbox"
                        disabled={modalMode === 'view'}
                        checked={lvl.canReturnForCorrection}
                        onChange={(e) => {
                          const updated = [...formData.levels];
                          updated[index].canReturnForCorrection = e.target.checked;
                          setFormData({ ...formData, levels: updated });
                        }}
                        className="rounded text-indigo-600 focus:ring-indigo-500"
                      />
                      <span>Can Return for Correction</span>
                    </label>

                    <label className="flex items-center gap-1.5 cursor-pointer">
                      <input
                        type="checkbox"
                        disabled={modalMode === 'view'}
                        checked={lvl.canReassign}
                        onChange={(e) => {
                          const updated = [...formData.levels];
                          updated[index].canReassign = e.target.checked;
                          setFormData({ ...formData, levels: updated });
                        }}
                        className="rounded text-indigo-600 focus:ring-indigo-500"
                      />
                      <span>Can Reassign</span>
                    </label>
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="pt-4 border-t border-slate-200 flex justify-between items-center">
            <button
              type="button"
              onClick={() => {
                setIsSimulationOpen(true);
                runRouteSimulation();
              }}
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-indigo-600 hover:text-indigo-800"
            >
              <Play className="w-3.5 h-3.5" />
              Test this Route with Sample Employee
            </button>

            <div className="flex gap-3">
              <button
                type="button"
                onClick={() => setIsModalOpen(false)}
                className="px-4 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 transition-colors"
              >
                {modalMode === 'view' ? 'Close' : 'Cancel'}
              </button>
              {modalMode !== 'view' && (
                <button
                  type="submit"
                  disabled={submitting}
                  className="px-4 py-2 text-xs font-medium text-white bg-indigo-600 rounded-lg hover:bg-indigo-700 transition-colors shadow-xs disabled:opacity-50"
                >
                  {submitting ? 'Saving...' : modalMode === 'create' ? 'Save Workflow' : 'Update Workflow'}
                </button>
              )}
            </div>
          </div>
        </form>
      </Modal>

      {/* MODAL 2: ROUTE SIMULATION & PREVIEW */}
      <Modal
        isOpen={isSimulationOpen}
        onClose={() => setIsSimulationOpen(false)}
        title="Approval Route Simulator & Hierarchy Preview"
        subtitle="Test dynamic approver resolution, reporting tree traversal, and matrix matching before deployment."
        maxWidth="3xl"
      >
        <div className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 bg-slate-50 p-3.5 rounded-xl border border-slate-200 text-xs">
            <div>
              <label className="block font-semibold text-slate-700 mb-1">Select Employee</label>
              <EmployeeSearchSelect
                employees={sampleEmployees.map((e) => ({
                  id: e.id,
                  fullName: e.name,
                  employeeId: e.code,
                  departmentName: e.dept,
                }))}
                value={simEmployeeId}
                onChange={(val) => setSimEmployeeId(val)}
                placeholder="Search employee by ID or name..."
                emptyLabel="Select Employee"
                size="sm"
              />
            </div>

            <div>
              <label className="block font-semibold text-slate-700 mb-1">Request Module</label>
              <select
                value={simRequestType}
                onChange={(e) => setSimRequestType(e.target.value)}
                className="w-full text-xs px-2 py-1.5 border border-slate-300 rounded-lg"
              >
                {MODULE_OPTIONS.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.label}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block font-semibold text-slate-700 mb-1">Amount Threshold (PKR)</label>
              <div className="flex gap-2">
                <input
                  type="number"
                  placeholder="e.g. 50000"
                  value={simAmount}
                  onChange={(e) => setSimAmount(e.target.value)}
                  className="w-full text-xs px-2 py-1.5 border border-slate-300 rounded-lg font-mono"
                />
                <button
                  type="button"
                  onClick={runRouteSimulation}
                  disabled={simulating}
                  className="px-3 py-1.5 text-xs font-semibold text-white bg-indigo-600 hover:bg-indigo-700 rounded-lg shrink-0 disabled:opacity-50"
                >
                  {simulating ? 'Evaluating...' : 'Simulate'}
                </button>
              </div>
            </div>
          </div>

          {simulationResult && (
            <div className="space-y-3">
              <div className="p-3 bg-indigo-50 border border-indigo-200 rounded-xl flex items-center justify-between text-xs">
                <div>
                  <span className="font-semibold text-indigo-900">Matched Workflow Rule:</span>{' '}
                  <span className="font-bold text-indigo-700">
                    {simulationResult.workflow?.workflowName || 'Default Universal Sequence'}
                  </span>
                </div>
                <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-indigo-600 text-white">
                  {simulationResult.steps.length} Tiers Resolved
                </span>
              </div>

              <div className="space-y-2.5">
                {simulationResult.steps.map((step, idx) => (
                  <div
                    key={idx}
                    className="p-3.5 bg-white border border-slate-200 rounded-xl shadow-2xs space-y-2 text-xs"
                  >
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        <span className="w-5 h-5 rounded-full bg-indigo-600 text-white flex items-center justify-center font-bold text-xs">
                          {step.levelOrder}
                        </span>
                        <span className="font-bold text-slate-800">{step.levelName}</span>
                        <span className="text-[11px] text-slate-400">({step.approverType})</span>
                      </div>
                      <span className="text-[11px] font-mono text-slate-500 flex items-center gap-1">
                        <Clock className="w-3 h-3 text-slate-400" />
                        SLA: {step.slaHours} hours
                      </span>
                    </div>

                    <div className="pl-7 space-y-1">
                      <div className="text-[11px] font-semibold text-slate-600">Resolved Signoff Authority:</div>
                      {step.resolvedApprovers.length === 0 ? (
                        <div className="p-2 bg-amber-50 text-amber-800 rounded border border-amber-200 text-[11px]">
                          ⚠️ No specific user matched this criterion. System will fallback to Department Head / Admin.
                        </div>
                      ) : (
                        <div className="flex flex-wrap gap-2">
                          {step.resolvedApprovers.map((appr, aIdx) => (
                            <div
                              key={aIdx}
                              className={`px-2.5 py-1 rounded-md border text-xs flex items-center gap-1.5 ${
                                appr.isDelegated
                                  ? 'bg-purple-50 border-purple-200 text-purple-900'
                                  : 'bg-slate-50 border-slate-200 text-slate-800'
                              }`}
                            >
                              <UserCheck className="w-3.5 h-3.5 text-indigo-600" />
                              <span className="font-bold">{appr.name}</span>
                              {appr.roleTitle && (
                                <span className="text-[10px] text-slate-500 font-normal">
                                  ({appr.roleTitle})
                                </span>
                              )}
                              {appr.isDelegated && (
                                <span className="text-[9px] bg-purple-200 text-purple-900 px-1 py-0.2 rounded font-semibold">
                                  Delegate
                                </span>
                              )}
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </Modal>

      {/* MODAL 3: APPROVAL ACTION EXECUTION (Approve / Reject / Return / Reassign) */}
      <Modal
        isOpen={Boolean(actionItem && actionType)}
        onClose={() => {
          setActionItem(null);
          setActionType(null);
        }}
        title={
          actionType === 'APPROVE'
            ? `Approve ${formatModuleLabel(actionItem?.module)} Request`
            : actionType === 'REJECT'
            ? `Reject ${formatModuleLabel(actionItem?.module)} Request`
            : actionType === 'RETURN'
            ? `Return ${formatModuleLabel(actionItem?.module)} Request for Correction`
            : `Reassign ${formatModuleLabel(actionItem?.module)} Request`
        }
        subtitle={`Reference: ${actionItem?.referenceNumber} • Employee: ${actionItem?.employeeName}`}
        maxWidth="md"
      >
        <div className="space-y-4">
          {actionError && (
            <div className="p-3 bg-rose-50 border border-rose-200 text-rose-700 rounded-lg text-xs font-medium">
              {actionError}
            </div>
          )}

          <div className="p-3 bg-slate-50 rounded-lg border border-slate-200 text-xs text-slate-700">
            <span className="font-semibold block mb-0.5">Request Summary:</span>
            {actionItem?.summary}
          </div>

          {actionType === 'REASSIGN' && (
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Reassign to Colleague / Authority <span className="text-rose-500">*</span>
              </label>
              <select
                value={reassignTargetUserId}
                onChange={(e) => setReassignTargetUserId(e.target.value)}
                className="w-full text-xs px-2.5 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-indigo-500"
                required
              >
                <option value="">Select Target User</option>
                {userList.map((u) => (
                  <option key={u.id} value={u.id}>
                    {u.name} ({u.email})
                  </option>
                ))}
              </select>
            </div>
          )}

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Remarks & Decision Comments {actionType === 'REJECT' && <span className="text-rose-500">*</span>}
            </label>
            <textarea
              rows={3}
              value={actionRemarks}
              onChange={(e) => setActionRemarks(e.target.value)}
              placeholder={
                actionType === 'APPROVE'
                  ? 'Optional approval comments...'
                  : actionType === 'REJECT'
                  ? 'Mandatory reason for rejection...'
                  : actionType === 'RETURN'
                  ? 'Specify required corrections or documents needed...'
                  : 'Reason for reassignment...'
              }
              className="w-full text-xs px-2.5 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-indigo-500"
              required={actionType === 'REJECT'}
            />
          </div>

          <div className="flex justify-end gap-3 pt-2">
            <button
              type="button"
              onClick={() => {
                setActionItem(null);
                setActionType(null);
              }}
              className="px-4 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 transition-colors"
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={actionSubmitting}
              onClick={executeAction}
              className={`px-4 py-2 text-xs font-semibold text-white rounded-lg transition-colors shadow-xs disabled:opacity-50 ${
                actionType === 'APPROVE'
                  ? 'bg-emerald-600 hover:bg-emerald-700'
                  : actionType === 'REJECT'
                  ? 'bg-rose-600 hover:bg-rose-700'
                  : actionType === 'RETURN'
                  ? 'bg-amber-600 hover:bg-amber-700'
                  : 'bg-indigo-600 hover:bg-indigo-700'
              }`}
            >
              {actionSubmitting
                ? 'Processing...'
                : actionType === 'APPROVE'
                ? 'Confirm Approval'
                : actionType === 'REJECT'
                ? 'Confirm Rejection'
                : actionType === 'RETURN'
                ? 'Return Request'
                : 'Confirm Reassignment'}
            </button>
          </div>
        </div>
      </Modal>
    </div>
  );
};
