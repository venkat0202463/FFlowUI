import React, { useEffect, useState, useMemo } from 'react';
import {
  Check,
  X,
  MessageSquare,
  RefreshCw,
  UserPlus,
  Search,
  Bookmark,
  Bug,
  CheckSquare,
  Zap,
  Clock,
  HelpCircle,
  Loader2,
  User,
  XCircle,
  Download,
  ChevronDown,
  UserCheck
} from 'lucide-react';
import api from '../services/api';
import type { Task, User as UserType } from '../types';
import { useNotifications } from '../context/NotificationContext';
import { getTaskCode } from '../services/projectUtils';
import TaskDetailModal from '../components/TaskDetailModal';
import { getAvatarStyle, getInitials } from '../services/avatarUtils';

type PMTab = 'PENDING' | 'APPROVED' | 'CLARIFICATION' | 'REJECTED';

interface ReviewCounts {
  pendingPMReview: number;
  rejected: number;
  awaitingClarification: number;
  approvedAwaitingAssignment: number;
}

const formatWaitingTime = (dateStr?: string | Date): string => {
  if (!dateStr) return '2 hours';
  const created = new Date(dateStr).getTime();
  const now = Date.now();
  const diffMs = Math.max(0, now - created);
  const diffHours = Math.floor(diffMs / (1000 * 60 * 60));
  if (diffHours < 1) return 'Just now';
  if (diffHours < 24) return `${diffHours} ${diffHours === 1 ? 'hour' : 'hours'}`;
  const diffDays = Math.floor(diffHours / 24);
  return `${diffDays} ${diffDays === 1 ? 'day' : 'days'}`;
};

const getOldestPendingWait = (pendingTasks: Task[]): string => {
  if (!pendingTasks || pendingTasks.length === 0) return '0 waiting';
  let oldestTime = Date.now();
  pendingTasks.forEach(t => {
    const time = new Date(t.createdAt || Date.now()).getTime();
    if (time < oldestTime) oldestTime = time;
  });
  const diffHours = Math.floor((Date.now() - oldestTime) / (1000 * 60 * 60));
  if (diffHours >= 24) {
    const days = Math.floor(diffHours / 24);
    return `Oldest waiting ${days} ${days === 1 ? 'day' : 'days'}`;
  }
  return `Oldest waiting ${Math.max(1, diffHours)} ${diffHours === 1 ? 'hour' : 'hours'}`;
};



const PmReviewQueue: React.FC = () => {
  const { addNotification } = useNotifications();
  const [tasks, setTasks] = useState<Task[]>([]);
  const [counts, setCounts] = useState<ReviewCounts>({
    pendingPMReview: 0,
    rejected: 0,
    awaitingClarification: 0,
    approvedAwaitingAssignment: 0
  });
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState<PMTab>('PENDING');

  // Search & Filters
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedProject, setSelectedProject] = useState<string>('all');
  const [selectedPriority, setSelectedPriority] = useState<string>('all');

  // Pagination
  const [currentPage, setCurrentPage] = useState(1);
  const pageSize = 10;

  // Modal States
  const [commentModal, setCommentModal] = useState<{
    isOpen: boolean;
    taskId: number | null;
    action: 'APPROVE' | 'REJECT' | 'CLARIFY' | null;
    comment: string;
  }>({
    isOpen: false,
    taskId: null,
    action: null,
    comment: ''
  });

  const [convertModal, setConvertModal] = useState<{
    isOpen: boolean;
    taskId: number | null;
    currentType: string;
    newType: string;
  }>({
    isOpen: false,
    taskId: null,
    currentType: 'TASK',
    newType: 'TASK'
  });

  const [assignModal, setAssignModal] = useState<{
    isOpen: boolean;
    taskId: number | null;
    taskTitle: string;
    taskCode?: string;
    assigneeId: string;
    coAssigneeId: string;
    assigneeSearch: string;
    coAssigneeSearch: string;
  }>({
    isOpen: false,
    taskId: null,
    taskTitle: '',
    taskCode: '',
    assigneeId: '',
    coAssigneeId: '',
    assigneeSearch: '',
    coAssigneeSearch: ''
  });

  const [allUsers, setAllUsers] = useState<UserType[]>([]);
  const [projectsList, setProjectsList] = useState<string[]>([]);
  const [showAssigneeDropdown, setShowAssigneeDropdown] = useState(false);
  const [showCoAssigneeDropdown, setShowCoAssigneeDropdown] = useState(false);
  const [assigneeFocusedIndex, setAssigneeFocusedIndex] = useState(-1);
  const [coAssigneeFocusedIndex, setCoAssigneeFocusedIndex] = useState(-1);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [activeTaskId, setActiveTaskId] = useState<number | null>(null);
  const [isDetailModalOpen, setIsDetailModalOpen] = useState(false);

  useEffect(() => {
    fetchQueueData();
    fetchUsers();
  }, []);

  const fetchQueueData = async () => {
    setLoading(true);
    try {
      const [tasksRes, countsRes, projectsRes] = await Promise.all([
        api.get('/tasks/review-queue'),
        api.get('/stats/review-counts'),
        api.get('/projects')
      ]);

      const queueTasks: Task[] = tasksRes.data || [];
      const allProjects: any[] = projectsRes.data || [];
      const projectMap = new Map<number, any>(allProjects.map(p => [p.id, p]));

      // Attach project object/name if missing or unpopulated on task
      const enrichedTasks = queueTasks.map(task => {
        const pid = task.project?.id || (task as any).projectId;
        if ((!task.project || !task.project.name || task.project.name === 'Unknown') && pid) {
          const foundProj = projectMap.get(pid);
          if (foundProj) {
            return {
              ...task,
              project: foundProj
            };
          }
        }
        return task;
      });

      setTasks(enrichedTasks);
      setCounts(countsRes.data || {
        pendingPMReview: 0,
        rejected: 0,
        awaitingClarification: 0,
        approvedAwaitingAssignment: 0
      });

      const projectNamesFromApi = allProjects.map(p => p.name).filter(Boolean);
      const projectNamesFromTasks = enrichedTasks.map((t: any) => t.project?.name).filter(Boolean);
      const combinedProjects = Array.from(new Set([...projectNamesFromApi, ...projectNamesFromTasks])).sort();
      setProjectsList(combinedProjects);
    } catch (err) {
      console.error(err);
      addNotification('Error', 'Failed to fetch PM review queue data', 'error');
    } finally {
      setLoading(false);
    }
  };

  const fetchUsers = async () => {
    try {
      const res = await api.get('/auth/users');
      setAllUsers(res.data || []);
    } catch (err) {
      console.error(err);
    }
  };

  const getStatusString = (tab: PMTab) => {
    switch (tab) {
      case 'PENDING': return 'Pending PM Review';
      case 'CLARIFICATION': return 'Awaiting Clarification';
      case 'REJECTED': return 'Rejected';
      case 'APPROVED': return 'Approved Awaiting Assignment';
    }
  };

  const handleActionClick = (taskId: number, action: 'APPROVE' | 'REJECT' | 'CLARIFY') => {
    setCommentModal({
      isOpen: true,
      taskId,
      action,
      comment: ''
    });
  };

  const handleCommentSubmit = async () => {
    const { taskId, action, comment } = commentModal;
    if (!taskId || !action) return;

    setIsSubmitting(true);
    try {
      let endpoint = '';
      let successMsg = '';
      if (action === 'APPROVE') {
        endpoint = `/tasks/${taskId}/approve`;
        successMsg = 'Task approved successfully';
      } else if (action === 'REJECT') {
        endpoint = `/tasks/${taskId}/reject`;
        successMsg = 'Task rejected';
      } else if (action === 'CLARIFY') {
        endpoint = `/tasks/${taskId}/request-clarification`;
        successMsg = 'Clarification requested';
      }

      await api.post(endpoint, { comment });
      addNotification('Success', successMsg, 'success');
      setCommentModal({ isOpen: false, taskId: null, action: null, comment: '' });
      fetchQueueData();
    } catch (err) {
      console.error(err);
      addNotification('Error', 'Action failed', 'error');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleConvertClick = (taskId: number, currentType: string) => {
    setConvertModal({
      isOpen: true,
      taskId,
      currentType,
      newType: currentType
    });
  };

  const handleConvertSubmit = async () => {
    const { taskId, newType } = convertModal;
    if (!taskId) return;

    try {
      await api.post(`/tasks/${taskId}/convert`, { newType });
      addNotification('Success', `Task type converted to ${newType}`, 'success');
      setConvertModal({ isOpen: false, taskId: null, currentType: 'TASK', newType: 'TASK' });
      fetchQueueData();
    } catch (err) {
      console.error(err);
      addNotification('Error', 'Failed to convert work item type', 'error');
    }
  };

  const handleAssignClick = (task: Task) => {
    setAssignModal({
      isOpen: true,
      taskId: task.id,
      taskTitle: task.title,
      taskCode: getTaskCode(task.id, task.project?.name, task.projectSequence),
      assigneeId: task.assignee ? String(task.assignee.id) : '',
      coAssigneeId: task.coAssignee ? String(task.coAssignee.id) : '',
      assigneeSearch: task.assignee ? task.assignee.name : '',
      coAssigneeSearch: task.coAssignee ? task.coAssignee.name : ''
    });
    setAssigneeFocusedIndex(-1);
    setCoAssigneeFocusedIndex(-1);
  };

  const handleAssignSubmit = async () => {
    const { taskId, assigneeId, coAssigneeId } = assignModal;
    if (!taskId) return;
    if (!assigneeId) {
      addNotification('Warning', 'Please select a primary assignee', 'warning');
      return;
    }

    try {
      await api.post(`/tasks/${taskId}/assign-developer`, {
        assigneeId: Number(assigneeId),
        coAssigneeId: coAssigneeId ? Number(coAssigneeId) : null
      });
      addNotification('Success', 'Task assigned to developer & moved to board', 'success');
      setAssignModal({
        isOpen: false,
        taskId: null,
        taskTitle: '',
        assigneeId: '',
        coAssigneeId: '',
        assigneeSearch: '',
        coAssigneeSearch: ''
      });
      fetchQueueData();
    } catch (err) {
      console.error(err);
      addNotification('Error', 'Failed to assign task', 'error');
    }
  };

  const handleExportQueue = () => {
    try {
      const dataStr = 'data:text/json;charset=utf-8,' + encodeURIComponent(JSON.stringify(displayedTasks, null, 2));
      const downloadAnchor = document.createElement('a');
      downloadAnchor.setAttribute('href', dataStr);
      downloadAnchor.setAttribute('download', `pm_review_queue_${activeTab.toLowerCase()}_${new Date().toISOString().split('T')[0]}.json`);
      document.body.appendChild(downloadAnchor);
      downloadAnchor.click();
      downloadAnchor.remove();
      addNotification('Success', 'Queue exported successfully', 'success');
    } catch (e) {
      addNotification('Error', 'Failed to export queue', 'error');
    }
  };

  // Filter Tasks
  const displayedTasks = useMemo(() => {
    return tasks.filter(task => {
      // Tab Filter
      const targetStatus = getStatusString(activeTab);
      if (task.status !== targetStatus) return false;

      // Search term
      if (searchTerm) {
        const taskCode = getTaskCode(task.id, task.project?.name, task.projectSequence).toLowerCase();
        const projName = (task.project?.name || '').toLowerCase();
        const titleMatch = task.title.toLowerCase().includes(searchTerm.toLowerCase());
        const idMatch = taskCode.includes(searchTerm.toLowerCase());
        const projMatch = projName.includes(searchTerm.toLowerCase());
        const reporterMatch = task.reporter?.name?.toLowerCase().includes(searchTerm.toLowerCase());
        if (!titleMatch && !idMatch && !projMatch && !reporterMatch) return false;
      }

      // Project Filter
      if (selectedProject !== 'all' && task.project?.name !== selectedProject) return false;

      // Priority Filter
      if (selectedPriority !== 'all' && task.priority !== selectedPriority) return false;

      return true;
    });
  }, [tasks, activeTab, searchTerm, selectedProject, selectedPriority]);

  // Paginated tasks
  const paginatedTasks = useMemo(() => {
    const startIndex = (currentPage - 1) * pageSize;
    return displayedTasks.slice(startIndex, startIndex + pageSize);
  }, [displayedTasks, currentPage]);

  const totalPages = Math.max(1, Math.ceil(displayedTasks.length / pageSize));

  // Oldest pending calculation
  const oldestPendingText = useMemo(() => {
    const pending = tasks.filter(t => t.status === 'Pending PM Review');
    return getOldestPendingWait(pending);
  }, [tasks]);

  const totalSubmissionsCount = useMemo(() => {
    return (counts.pendingPMReview || 0) + (counts.approvedAwaitingAssignment || 0) + (counts.awaitingClarification || 0) + (counts.rejected || 0);
  }, [counts]);

  const renderPriority = (priority?: string) => {
    const p = (priority || 'MEDIUM').toUpperCase();
    if (p === 'HIGH') {
      return <span className="text-[#B42318] font-semibold text-sm inline-flex items-center gap-1">↑ High</span>;
    }
    if (p === 'LOW') {
      return <span className="text-[#69666D] font-semibold text-sm inline-flex items-center gap-1">↓ Low</span>;
    }
    return <span className="text-[#3E60DA] font-semibold text-sm inline-flex items-center gap-1">→ Medium</span>;
  };

  const getIssueTypeIcon = (type?: string) => {
    switch (type) {
      case 'BUG': return <Bug size={14} className="text-red-500 shrink-0" />;
      case 'STORY': return <Bookmark size={14} className="text-blue-500 shrink-0" />;
      case 'EPIC': return <Zap size={14} className="text-purple-500 shrink-0" />;
      default: return <CheckSquare size={14} className="text-blue-500 shrink-0" />;
    }
  };

  const filteredAssignees = allUsers.filter(u =>
    u.name.toLowerCase().includes(assignModal.assigneeSearch.toLowerCase()) ||
    u.email.toLowerCase().includes(assignModal.assigneeSearch.toLowerCase())
  );

  const filteredCoAssignees = allUsers.filter(u =>
    u.name.toLowerCase().includes(assignModal.coAssigneeSearch.toLowerCase()) ||
    u.email.toLowerCase().includes(assignModal.coAssigneeSearch.toLowerCase())
  );

  const renderDecisionActions = (task: Task, isMobileCard = false) => {
    if (activeTab === 'PENDING') {
      return (
        <>
          <button
            onClick={() => handleActionClick(task.id, 'APPROVE')}
            className={`${isMobileCard ? 'flex-1 text-center justify-center' : ''} px-3.5 py-1.5 bg-[#233D96] hover:bg-[#2F4EB8] text-white rounded-[5px] text-xs font-semibold shadow-xs transition-all cursor-pointer`}
          >
            Approve
          </button>
          <button
            onClick={() => handleActionClick(task.id, 'CLARIFY')}
            className={`${isMobileCard ? 'flex-1 text-center justify-center' : ''} px-3.5 py-1.5 bg-white border border-[#E3E8F3] hover:border-[#3E60DA] text-[#233D96] hover:bg-[#F8FAFE] rounded-[5px] text-xs font-semibold transition-all cursor-pointer`}
          >
            Clarify
          </button>
          <button
            onClick={() => handleActionClick(task.id, 'REJECT')}
            className="p-1.5 text-[#69666D] hover:text-[#B42318] hover:bg-[#B42318]/10 rounded-[5px] border border-[#E3E8F3] sm:border-transparent transition-colors cursor-pointer shrink-0"
            title="Reject"
          >
            <X size={14} />
          </button>
        </>
      );
    }

    if (activeTab === 'APPROVED') {
      return (
        <button
          onClick={() => handleAssignClick(task)}
          className={`${isMobileCard ? 'w-full justify-center' : ''} px-3.5 py-1.5 bg-[#2F4EB8] hover:bg-[#233D96] text-white rounded-[5px] text-xs font-semibold shadow-xs transition-all flex items-center gap-1.5 cursor-pointer`}
        >
          <UserPlus size={13} /> Assign Developer
        </button>
      );
    }

    if (activeTab === 'CLARIFICATION') {
      return (
        <button
          onClick={() => handleActionClick(task.id, 'APPROVE')}
          className={`${isMobileCard ? 'w-full text-center justify-center' : ''} px-3.5 py-1.5 bg-white border border-[#E3E8F3] hover:border-[#3E60DA] text-[#233D96] hover:bg-[#F8FAFE] rounded-[5px] text-xs font-semibold transition-colors cursor-pointer`}
        >
          View / Approve
        </button>
      );
    }

    return (
      <span className="text-xs text-[#B42318] font-semibold bg-[#B42318]/10 border border-[#B42318]/20 px-2.5 py-1 rounded-[4px]">
        Rejected
      </span>
    );
  };

  return (
    <div className="p-[16px] md:p-8 max-w-[1600px] mx-auto w-full font-sans bg-[#F8FAFE]/60 min-h-screen space-y-5 sm:space-y-6">
      {/* Top Header */}
      <div className="flex flex-col md:flex-row md:items-start justify-between gap-4">
        <div className="space-y-1">
          {/* Eyebrow Label: 11 / 700 / +1.4 */}
          <div className="eyebrow-label mb-1.5">
            <span className="eyebrow-square" />
            <span>PROJECT MANAGER APPROVALS</span>
          </div>
          {/* Page Title: 32 / 500 / -1.2 */}
          <h1 className="page-title">
            Review every submission <span className="text-[#3E60DA]">before it ships.</span>
          </h1>
          {/* Subtitle: 14 / 400 / 1.55 */}
          <p className="body-copy text-[#69666D]">
            Approve, ask for clarification or reject. Approved work moves on to developer assignment.
          </p>
        </div>

        <div className="flex items-center gap-2.5 shrink-0 self-start md:self-auto">
          <button
            onClick={handleExportQueue}
            className="px-4 py-2 bg-white border border-[#E3E8F3] hover:bg-[#F8FAFE] text-[#2A262C] hover:text-[#233D96] rounded-[5px] text-xs font-semibold transition-all shadow-2xs flex items-center gap-2 cursor-pointer"
          >
            <Download size={14} className="text-[#69666D]" />
            Export queue
          </button>
          <button
            onClick={fetchQueueData}
            title="Refresh queue"
            className="p-2 bg-white border border-[#E3E8F3] hover:bg-[#F8FAFE] text-[#69666D] hover:text-[#2A262C] rounded-[5px] text-xs transition-all shadow-2xs cursor-pointer"
          >
            <RefreshCw size={15} className={loading ? 'animate-spin text-[#3E60DA]' : ''} />
          </button>
        </div>
      </div>

      {/* 4 Metric KPI Cards matching Image 2 */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        {/* Card 1: Pending */}
        <div
          onClick={() => { setActiveTab('PENDING'); setCurrentPage(1); }}
          className="p-[14px] sm:p-[20px] rounded-[9px] border border-[#E3E8F3] hover:border-[#3E60DA] bg-white shadow-2xs cursor-pointer transition-all duration-150 flex flex-col justify-between min-w-0 overflow-hidden"
        >
          <div className="flex items-start justify-between gap-1.5 min-w-0">
            <span className="min-w-0 text-[10px] sm:text-[11px] font-bold text-[#69666D] uppercase tracking-[0.5px] sm:tracking-[1.2px] leading-tight">
              PENDING APPROVALS
            </span>
            <div className="text-[#3E60DA] flex items-center justify-center shrink-0">
              <Clock size={15} className="sm:w-4 sm:h-4" />
            </div>
          </div>
          <div className="mt-2">
            <span className="text-[24px] sm:text-[32px] font-medium tracking-[-0.8px] sm:tracking-[-1px] text-[#2A262C] leading-none block">
              {counts.pendingPMReview}
            </span>
            <span className="text-[11px] text-[#69666D] font-normal mt-1.5 block leading-snug">
              {oldestPendingText}
            </span>
          </div>
        </div>

        {/* Card 2: Approved Awaiting Assign */}
        <div
          onClick={() => { setActiveTab('APPROVED'); setCurrentPage(1); }}
          className="p-[14px] sm:p-[20px] rounded-[9px] border border-[#E3E8F3] hover:border-[#3E60DA] bg-white shadow-2xs cursor-pointer transition-all duration-150 flex flex-col justify-between min-w-0 overflow-hidden"
        >
          <div className="flex items-start justify-between gap-1.5 min-w-0">
            <span className="min-w-0 text-[10px] sm:text-[11px] font-bold text-[#69666D] uppercase tracking-[0.5px] sm:tracking-[1.2px] leading-tight">
              APPROVED, AWAITING ASSIGNMENT
            </span>
            <div className="text-[#3E60DA] flex items-center justify-center shrink-0">
              <User size={15} className="sm:w-4 sm:h-4" />
            </div>
          </div>
          <div className="mt-2">
            <span className="text-[24px] sm:text-[32px] font-medium tracking-[-0.8px] sm:tracking-[-1px] text-[#2A262C] leading-none block">
              {counts.approvedAwaitingAssignment}
            </span>
            <span className="text-[11px] text-[#69666D] font-normal mt-1.5 block leading-snug">
              Pick a developer for each
            </span>
          </div>
        </div>

        {/* Card 3: Awaiting Clarification */}
        <div
          onClick={() => { setActiveTab('CLARIFICATION'); setCurrentPage(1); }}
          className="p-[14px] sm:p-[20px] rounded-[9px] border border-[#E3E8F3] hover:border-[#3E60DA] bg-white shadow-2xs cursor-pointer transition-all duration-150 flex flex-col justify-between min-w-0 overflow-hidden"
        >
          <div className="flex items-start justify-between gap-1.5 min-w-0">
            <span className="min-w-0 text-[10px] sm:text-[11px] font-bold text-[#69666D] uppercase tracking-[0.5px] sm:tracking-[1.2px] leading-tight">
              AWAITING CLARIFICATION
            </span>
            <div className="text-[#3E60DA] flex items-center justify-center shrink-0">
              <HelpCircle size={15} className="sm:w-4 sm:h-4" />
            </div>
          </div>
          <div className="mt-2">
            <span className="text-[24px] sm:text-[32px] font-medium tracking-[-0.8px] sm:tracking-[-1px] text-[#2A262C] leading-none block">
              {counts.awaitingClarification}
            </span>
            <span className="text-[11px] text-[#69666D] font-normal mt-1.5 block leading-snug">
              Replies due from submitters
            </span>
          </div>
        </div>

        {/* Card 4: Rejected This Month */}
        <div
          onClick={() => { setActiveTab('REJECTED'); setCurrentPage(1); }}
          className="p-[14px] sm:p-[20px] rounded-[9px] border border-[#E3E8F3] hover:border-[#3E60DA] bg-white shadow-2xs cursor-pointer transition-all duration-150 flex flex-col justify-between min-w-0 overflow-hidden"
        >
          <div className="flex items-start justify-between gap-1.5 min-w-0">
            <span className="min-w-0 text-[10px] sm:text-[11px] font-bold text-[#69666D] uppercase tracking-[0.5px] sm:tracking-[1.2px] leading-tight">
              REJECTED TASKS
            </span>
            <div className="text-[#3E60DA] flex items-center justify-center shrink-0">
              <XCircle size={15} className="sm:w-4 sm:h-4" />
            </div>
          </div>
          <div className="mt-2">
            <span className="text-[24px] sm:text-[32px] font-medium tracking-[-0.8px] sm:tracking-[-1px] text-[#2A262C] leading-none block">
              {counts.rejected}
            </span>
            <span className="text-[11px] text-[#69666D] font-normal mt-1.5 block leading-snug">
              Out of {totalSubmissionsCount} submissions
            </span>
          </div>
        </div>
      </div>

      {/* Main Table Container Card */}
      <div className="bg-white border border-[#E3E8F3] rounded-[9px] shadow-2xs overflow-hidden">
        {/* Top Tab Bar inside Card matching Image 2 */}
        <div className="flex items-center gap-5 sm:gap-8 px-[16px] sm:px-6 border-b border-[#E3E8F3] bg-white overflow-x-auto custom-scrollbar">
          {(
            [
              { key: 'PENDING', label: 'Pending PM Approvals', count: counts.pendingPMReview },
              { key: 'APPROVED', label: 'Approved Awaiting Assignment', count: counts.approvedAwaitingAssignment },
              { key: 'CLARIFICATION', label: 'Awaiting Clarification', count: counts.awaitingClarification },
              { key: 'REJECTED', label: 'Rejected Tasks', count: counts.rejected }
            ] as const
          ).map(tab => (
            <button
              key={tab.key}
              onClick={() => { setActiveTab(tab.key); setCurrentPage(1); }}
              className={`py-3 sm:py-4 border-b-2 text-xs sm:text-sm font-semibold transition-all flex items-center gap-2 whitespace-nowrap cursor-pointer ${activeTab === tab.key
                ? 'border-[#3E60DA] text-[#3E60DA]'
                : 'border-transparent text-[#69666D] hover:text-[#2A262C]'
                }`}
            >
              <span>{tab.label}</span>
              <span
                className={`px-2 py-0.5 rounded-[6px] text-xs font-semibold ${activeTab === tab.key
                  ? 'bg-[#EFF3FD] text-[#3E60DA]'
                  : 'bg-[#F8FAFE] text-[#69666D] border border-[#E3E8F3]'
                  }`}
              >
                {tab.count}
              </span>
            </button>
          ))}
        </div>

        {/* Filter Row matching Image 2 */}
        <div className="px-[16px] sm:px-6 py-[14px] sm:py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 sm:gap-4 border-b border-[#E3E8F3] bg-white">
          <div className="flex flex-col sm:flex-row sm:flex-wrap items-stretch sm:items-center gap-2.5 sm:gap-3 flex-1">
            {/* Search input */}
            <div className="relative w-full sm:flex-1 sm:min-w-[240px] sm:max-w-sm">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-[#69666D] w-4 h-4" />
              <input
                type="text"
                placeholder="Search by key or summary"
                className="w-full pl-9 pr-3.5 py-2 border border-[#E3E8F3] hover:border-[#3E60DA] focus:border-[#3E60DA] rounded-[4px] text-xs sm:text-sm text-[#2A262C] placeholder-[#69666D] outline-none transition-colors h-9.5 bg-white"
                value={searchTerm}
                onChange={e => { setSearchTerm(e.target.value); setCurrentPage(1); }}
              />
            </div>

            <div className="grid grid-cols-2 sm:flex items-center gap-2.5">
              {/* Project dropdown */}
              <div className="relative">
                <select
                  className="w-full sm:w-auto appearance-none bg-white border border-[#E3E8F3] hover:border-[#3E60DA] focus:border-[#3E60DA] rounded-[4px] pl-3 pr-8 py-2 text-xs sm:text-sm text-[#2A262C] font-medium outline-none transition-colors h-9.5 cursor-pointer truncate"
                  value={selectedProject}
                  onChange={e => { setSelectedProject(e.target.value); setCurrentPage(1); }}
                >
                  <option value="all">All projects</option>
                  {projectsList.map(p => (
                    <option key={p} value={p}>{p.length > 25 ? `${p.slice(0, 25)}...` : p}</option>
                  ))}
                </select>
                <ChevronDown size={14} className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[#69666D] pointer-events-none" />
              </div>

              {/* Priority dropdown */}
              <div className="relative">
                <select
                  className="w-full sm:w-auto appearance-none bg-white border border-[#E3E8F3] hover:border-[#3E60DA] focus:border-[#3E60DA] rounded-[4px] pl-3 pr-8 py-2 text-xs sm:text-sm text-[#2A262C] font-medium outline-none transition-colors h-9.5 cursor-pointer"
                  value={selectedPriority}
                  onChange={e => { setSelectedPriority(e.target.value); setCurrentPage(1); }}
                >
                  <option value="all">Any priority</option>
                  <option value="HIGH">High</option>
                  <option value="MEDIUM">Medium</option>
                  <option value="LOW">Low</option>
                </select>
                <ChevronDown size={14} className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[#69666D] pointer-events-none" />
              </div>
            </div>
          </div>

          <div className="text-xs text-[#69666D] font-medium shrink-0">
            {displayedTasks.length} {displayedTasks.length === 1 ? 'submission' : 'submissions'} · Oldest first
          </div>
        </div>

        {/* Table Content */}
        {loading ? (
          <div className="flex items-center justify-center py-24 bg-white">
            <Loader2 className="w-8 h-8 text-[#2563EB] animate-spin" />
          </div>
        ) : (
          <>
          {/* Mobile Card List (< md) */}
          <div className="md:hidden divide-y divide-[#E3E8F3] bg-white">
            {paginatedTasks.length > 0 ? (
              paginatedTasks.map(task => {
                const taskCode = getTaskCode(task.id, task.project?.name, task.projectSequence);
                const waitingTime = formatWaitingTime(task.createdAt);
                const reporterName = task.reporter?.name || 'Unreported';
                const initials = getInitials(reporterName);
                const avatarStyle = getAvatarStyle(reporterName);
                const fullProjectName = task.project?.name || 'Unknown';

                return (
                  <div key={task.id} className="p-[14px] space-y-2.5 hover:bg-[#F8FAFE] transition-colors">
                    <div className="flex items-center justify-between gap-2">
                      <button
                        onClick={() => {
                          setActiveTaskId(task.id);
                          setIsDetailModalOpen(true);
                        }}
                        className="font-semibold text-xs text-[#3E60DA] hover:underline cursor-pointer"
                      >
                        {taskCode}
                      </button>
                      <div className="flex items-center gap-2.5">
                        {renderPriority(task.priority)}
                        <span className="text-[11px] text-[#69666D] whitespace-nowrap">{waitingTime}</span>
                      </div>
                    </div>

                    <button
                      onClick={() => {
                        setActiveTaskId(task.id);
                        setIsDetailModalOpen(true);
                      }}
                      className="block w-full text-left font-semibold text-sm text-[#2A262C] hover:text-[#3E60DA] leading-snug line-clamp-2 cursor-pointer"
                    >
                      {task.title}
                    </button>

                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[#69666D]">
                      <div className="flex items-center gap-2 min-w-0">
                        <div className={`w-6 h-6 rounded-full ${avatarStyle} flex items-center justify-center text-[10px] font-bold uppercase shrink-0`}>
                          {initials}
                        </div>
                        <span className="font-medium text-[#2A262C] truncate">{reporterName}</span>
                        <span>·</span>
                        <span className="truncate max-w-[120px]">{fullProjectName}</span>
                      </div>
                      <span className="text-[11px] font-medium text-[#2A262C] shrink-0">
                        {task.storyPoints !== undefined && task.storyPoints !== null ? `${task.storyPoints} pts` : '—'}
                      </span>
                    </div>

                    <div className="flex items-center gap-2 pt-1">
                      {renderDecisionActions(task, true)}
                    </div>
                  </div>
                );
              })
            ) : (
              <div className="py-14 px-4 text-center">
                <CheckSquare className="w-10 h-10 text-[#69666D]/40 mx-auto mb-3" />
                <h4 className="text-sm font-semibold text-[#2A262C]">All caught up!</h4>
                <p className="text-xs text-[#69666D] mt-1">No tasks in this category matching your filters.</p>
              </div>
            )}
          </div>

          {/* Desktop Table (md+) */}
          <div className="hidden md:block overflow-x-auto custom-scrollbar">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-[#E3E8F3] bg-white text-[11px] font-bold text-[#69666D] uppercase tracking-wider">
                  <th className="py-3.5 pl-6 pr-4 whitespace-nowrap">KEY</th>
                  <th className="py-3.5 px-4 max-w-[200px]">TASK</th>
                  <th className="py-3.5 px-4 min-w-[130px] whitespace-nowrap">PROJECT</th>
                  <th className="py-3.5 px-4 min-w-[150px] whitespace-nowrap">SUBMITTED BY</th>
                  <th className="py-3.5 px-4 min-w-[90px] whitespace-nowrap">PRIORITY</th>
                  <th className="py-3.5 px-4 whitespace-nowrap">POINTS</th>
                  <th className="py-3.5 px-4 min-w-[90px] whitespace-nowrap">WAITING</th>
                  <th className="py-3.5 pl-4 pr-6 text-right min-w-[180px] whitespace-nowrap">DECISION</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E3E8F3] bg-white">
                {paginatedTasks.map(task => {
                  const taskCode = getTaskCode(task.id, task.project?.name, task.projectSequence);
                  const waitingTime = formatWaitingTime(task.createdAt);
                  const reporterName = task.reporter?.name || 'Unreported';
                  const initials = getInitials(reporterName);
                  const avatarStyle = getAvatarStyle(reporterName);
                  const displayTitle = task.title && task.title.length > 6 ? `${task.title.slice(0, 6)}...` : task.title;
                  const fullProjectName = task.project?.name || 'Unknown';
                  const displayProjectName = fullProjectName.length > 5 ? `${fullProjectName.slice(0, 5)}...` : fullProjectName;

                  return (
                    <tr
                      key={task.id}
                      className="hover:bg-[#F8FAFE] transition-colors group"
                    >
                      {/* Key */}
                      <td className="py-3.5 pl-6 pr-4">
                        <button
                          onClick={() => {
                            setActiveTaskId(task.id);
                            setIsDetailModalOpen(true);
                          }}
                          className="font-semibold text-xs text-[#3E60DA] hover:underline cursor-pointer text-left whitespace-nowrap"
                        >
                          {taskCode}
                        </button>
                      </td>

                      {/* Task matching Image 2 */}
                      <td className="py-3.5 px-4 max-w-[200px]">
                        <button
                          onClick={() => {
                            setActiveTaskId(task.id);
                            setIsDetailModalOpen(true);
                          }}
                          title={task.title}
                          className="font-semibold text-sm text-[#2A262C] hover:text-[#3E60DA] text-left transition-colors truncate block max-w-full cursor-pointer"
                        >
                          {displayTitle}
                        </button>
                      </td>

                      {/* Project */}
                      <td className="py-3.5 px-4 text-sm text-[#2A262C] whitespace-nowrap font-normal" title={fullProjectName}>
                        {displayProjectName}
                      </td>

                      {/* Submitted By */}
                      <td className="py-3.5 px-4 whitespace-nowrap">
                        <div className="flex items-center gap-2.5">
                          <div className={`w-7 h-7 rounded-full ${avatarStyle} flex items-center justify-center text-[11px] font-bold uppercase shrink-0`}>
                            {initials}
                          </div>
                          <span className="text-sm font-medium text-[#2A262C]">
                            {reporterName}
                          </span>
                        </div>
                      </td>

                      {/* Priority */}
                      <td className="py-3.5 px-4 whitespace-nowrap">
                        {renderPriority(task.priority)}
                      </td>

                      {/* Points */}
                      <td className="py-3.5 px-4 text-sm text-[#2A262C] font-medium whitespace-nowrap">
                        {task.storyPoints !== undefined && task.storyPoints !== null ? task.storyPoints : '—'}
                      </td>

                      {/* Waiting */}
                      <td className="py-3.5 px-4 text-sm text-[#69666D] whitespace-nowrap">
                        {waitingTime}
                      </td>

                      {/* Actions / Decision matching Image 2 */}
                      <td className="py-3.5 pl-4 pr-6 text-right whitespace-nowrap">
                        <div className="flex items-center justify-end gap-2">
                          {renderDecisionActions(task)}
                        </div>
                      </td>
                    </tr>
                  );
                })}

                {displayedTasks.length === 0 && (
                  <tr>
                    <td colSpan={8} className="py-20 text-center">
                      <div className="flex flex-col items-center justify-center">
                        <CheckSquare className="w-10 h-10 text-[#69666D]/40 mb-3" />
                        <h4 className="text-sm font-semibold text-[#2A262C]">All caught up!</h4>
                        <p className="text-xs text-[#69666D] mt-1">No tasks in this category matching your filters.</p>
                      </div>
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
          </>
        )}

        {/* Pagination Footer matching Image 2 */}
        {displayedTasks.length > 0 && (
          <div className="px-[16px] sm:px-6 py-3.5 border-t border-[#E3E8F3] flex flex-wrap items-center justify-between gap-2 bg-white text-xs text-[#69666D]">
            <div>
              Showing {Math.min(1 + (currentPage - 1) * pageSize, displayedTasks.length)}–
              {Math.min(currentPage * pageSize, displayedTasks.length)} of {displayedTasks.length}
            </div>
            <div className="flex items-center gap-2">
              <button
                disabled={currentPage <= 1}
                onClick={() => setCurrentPage(prev => Math.max(1, prev - 1))}
                className="px-3 py-1.5 border border-[#E3E8F3] hover:bg-[#F8FAFE] rounded-[5px] text-xs font-semibold text-[#2A262C] disabled:opacity-40 disabled:pointer-events-none transition-colors cursor-pointer"
              >
                Previous
              </button>
              <button
                disabled={currentPage >= totalPages}
                onClick={() => setCurrentPage(prev => Math.min(totalPages, prev + 1))}
                className="px-3 py-1.5 border border-[#E3E8F3] hover:bg-[#F8FAFE] rounded-[5px] text-xs font-semibold text-[#2A262C] disabled:opacity-40 disabled:pointer-events-none transition-colors cursor-pointer"
              >
                Next
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Modal 1: Approve/Reject/Request Clarification Comment Modal */}
      {commentModal.isOpen && (
        <div className="fixed inset-0 bg-black/50 z-[9999] flex items-center justify-center p-[12px] sm:p-4">
          <div className="bg-white rounded-[11px] shadow-2xl w-full max-w-md overflow-hidden animate-in zoom-in-95 duration-150 border border-[#E3E8F3]">
            <div className="px-[16px] sm:px-6 py-[14px] sm:py-4 border-b border-[#E3E8F3] flex justify-between items-center bg-white">
              <h3 className="text-sm font-bold text-[#2A262C] uppercase tracking-wider">
                {commentModal.action === 'APPROVE' && 'Approve Task Request'}
                {commentModal.action === 'REJECT' && 'Reject Task Request'}
                {commentModal.action === 'CLARIFY' && 'Request Task Clarification'}
              </h3>
              <button
                onClick={() => setCommentModal({ isOpen: false, taskId: null, action: null, comment: '' })}
                className="text-[#69666D] hover:text-[#2A262C] transition-colors cursor-pointer"
              >
                <X size={18} />
              </button>
            </div>
            <div className="p-[16px] sm:p-6 space-y-4">
              <p className="text-sm text-[#69666D]">
                {commentModal.action === 'APPROVE' && 'Provide optional notes for the developer or submitter.'}
                {commentModal.action === 'REJECT' && 'Please provide a clear reason for rejecting this work item.'}
                {commentModal.action === 'CLARIFY' && 'What specific questions or information do you need from the submitter?'}
              </p>
              <textarea
                className="w-full h-32 p-3 border border-[#E3E8F3] rounded-[4px] text-sm text-[#2A262C] placeholder:text-[#69666D] outline-none transition-all resize-none focus:border-[#3E60DA] bg-white"
                placeholder="Type your comment or instructions here..."
                value={commentModal.comment}
                onChange={e => setCommentModal({ ...commentModal, comment: e.target.value })}
              />
            </div>
            <div className="px-[16px] sm:px-6 py-3 sm:py-3.5 bg-[#F8FAFE] border-t border-[#E3E8F3] flex justify-end gap-2.5">
              <button
                onClick={() => setCommentModal({ isOpen: false, taskId: null, action: null, comment: '' })}
                className="px-4 py-2 border border-[#E3E8F3] text-[#2A262C] text-sm font-semibold rounded-[5px] hover:bg-white transition-colors cursor-pointer"
              >
                Cancel
              </button>
              <button
                onClick={handleCommentSubmit}
                disabled={isSubmitting || (commentModal.action === 'REJECT' && !commentModal.comment.trim())}
                className="px-4 py-2 text-white text-sm font-semibold rounded-[5px] shadow-xs transition-colors flex items-center gap-2 cursor-pointer disabled:opacity-50 bg-[#2F4EB8] hover:bg-[#233D96]"
              >
                {isSubmitting && <Loader2 size={14} className="animate-spin" />}
                Confirm
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal 2: Convert Work Item Type Modal */}
      {convertModal.isOpen && (
        <div className="fixed inset-0 bg-black/50 z-[9999] flex items-center justify-center p-[12px] sm:p-4">
          <div className="bg-white rounded-[11px] shadow-2xl w-full max-w-sm overflow-hidden animate-in zoom-in-95 duration-150 border border-[#E3E8F3]">
            <div className="px-[16px] sm:px-6 py-[14px] sm:py-4 border-b border-[#E3E8F3] flex justify-between items-center bg-white">
              <h3 className="text-sm font-bold text-[#2A262C] uppercase tracking-wider">
                Convert Work Item Type
              </h3>
              <button
                onClick={() => setConvertModal({ isOpen: false, taskId: null, currentType: 'TASK', newType: 'TASK' })}
                className="text-[#69666D] hover:text-[#2A262C] transition-colors cursor-pointer"
              >
                <X size={18} />
              </button>
            </div>
            <div className="p-[16px] sm:p-6 space-y-4">
              <label className="text-xs font-semibold text-[#69666D] block">
                Select New Type:
              </label>
              <div className="space-y-2">
                {[
                  { value: 'STORY', label: 'Story', icon: Bookmark, color: 'text-[#3E60DA]' },
                  { value: 'TASK', label: 'Task', icon: CheckSquare, color: 'text-[#3E60DA]' },
                  { value: 'BUG', label: 'Bug', icon: Bug, color: 'text-[#B42318]' },
                  { value: 'EPIC', label: 'Epic', icon: Zap, color: 'text-[#233D96]' }
                ].map(type => (
                  <button
                    key={type.value}
                    onClick={() => setConvertModal({ ...convertModal, newType: type.value })}
                    className={`w-full flex items-center gap-3 p-3 rounded-[5px] border text-sm font-medium transition-all cursor-pointer ${convertModal.newType === type.value
                      ? 'border-[#3E60DA] bg-[#EFF3FD] text-[#233D96] shadow-xs'
                      : 'border-[#E3E8F3] hover:bg-[#F8FAFE] text-[#2A262C]'
                      }`}
                  >
                    <type.icon size={16} className={type.color} />
                    <span>{type.label}</span>
                    {convertModal.newType === type.value && <Check size={16} className="ml-auto text-[#3E60DA]" />}
                  </button>
                ))}
              </div>
            </div>
            <div className="px-[16px] sm:px-6 py-3 sm:py-3.5 bg-[#F8FAFE] border-t border-[#E3E8F3] flex justify-end gap-2.5">
              <button
                onClick={() => setConvertModal({ isOpen: false, taskId: null, currentType: 'TASK', newType: 'TASK' })}
                className="px-4 py-2 border border-[#E3E8F3] text-[#2A262C] text-sm font-semibold rounded-[5px] hover:bg-white transition-colors cursor-pointer"
              >
                Cancel
              </button>
              <button
                onClick={handleConvertSubmit}
                className="px-4 py-2 bg-[#2F4EB8] hover:bg-[#233D96] text-white text-sm font-semibold rounded-[5px] shadow-xs transition-colors cursor-pointer"
              >
                Convert
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal 3: Developer Assignment Modal */}
      {assignModal.isOpen && (
        <div className="fixed inset-0 bg-black/50 z-[9999] flex items-center justify-center p-[12px] sm:p-4 animate-in fade-in duration-150">
          <div className="bg-white rounded-[11px] shadow-2xl w-full max-w-md overflow-visible animate-in zoom-in-95 duration-150 border border-[#E3E8F3]">
            {/* Header */}
            <div className="px-[16px] sm:px-6 py-[16px] sm:py-5 border-b border-[#E3E8F3] flex justify-between items-start gap-2 bg-white rounded-t-[11px]">
              <div>
                <div className="flex items-center gap-2 mb-1.5">
                  <span className="px-2 py-0.5 rounded-[4px] text-[11px] font-bold bg-[#EFF3FD] text-[#2F4EB8] border border-[#E3E8F3] uppercase tracking-wide">
                    {assignModal.taskCode}
                  </span>
                  <span className="text-[11px] font-semibold text-[#69666D]">Assign Developer</span>
                </div>
                <h3 className="text-base font-bold text-[#2A262C] line-clamp-1">{assignModal.taskTitle}</h3>
                <p className="text-xs text-[#69666D] mt-0.5">
                  Select a developer to transition this task onto the active board.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setAssignModal({ ...assignModal, isOpen: false })}
                className="text-[#69666D] hover:text-[#2A262C] p-1.5 rounded-[5px] hover:bg-[#F8FAFE] transition-colors cursor-pointer"
              >
                <X size={18} />
              </button>
            </div>

            {/* Form */}
            <div className="p-[16px] sm:p-6 space-y-4">
              {/* Primary Assignee */}
              <div className="space-y-1.5 relative">
                <label className="text-xs font-semibold text-[#2A262C] flex items-center justify-between">
                  <span>
                    Primary Developer <span className="text-[#B42318]">*</span>
                  </span>
                  <span className="text-[11px] text-[#69666D] font-normal">Required</span>
                </label>
                <div className="relative">
                  <Search size={14} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-[#69666D] pointer-events-none" />
                  <input
                    type="text"
                    placeholder="Search developer..."
                    value={assignModal.assigneeSearch}
                    onFocus={() => setShowAssigneeDropdown(true)}
                    onChange={e => {
                      setAssignModal({ ...assignModal, assigneeSearch: e.target.value });
                      setShowAssigneeDropdown(true);
                      setAssigneeFocusedIndex(-1);
                    }}
                    onKeyDown={e => {
                      if (!showAssigneeDropdown) return;
                      if (e.key === 'ArrowDown') {
                        e.preventDefault();
                        setAssigneeFocusedIndex(prev => (prev < filteredAssignees.length - 1 ? prev + 1 : prev));
                      } else if (e.key === 'ArrowUp') {
                        e.preventDefault();
                        setAssigneeFocusedIndex(prev => (prev > 0 ? prev - 1 : prev));
                      } else if (e.key === 'Enter' && assigneeFocusedIndex >= 0) {
                        e.preventDefault();
                        const sel = filteredAssignees[assigneeFocusedIndex];
                        if (sel) {
                          setAssignModal({ ...assignModal, assigneeId: String(sel.id), assigneeSearch: sel.name });
                          setShowAssigneeDropdown(false);
                        }
                      }
                    }}
                    className="w-full pl-9 pr-3.5 py-2.5 bg-white border border-[#E3E8F3] rounded-[4px] text-sm text-[#2A262C] placeholder:text-[#69666D] focus:border-[#3E60DA] outline-none transition-all"
                  />
                  {showAssigneeDropdown && (
                    <div className="absolute top-full left-0 w-full mt-1.5 bg-white border border-[#E3E8F3] rounded-[9px] shadow-xl max-h-52 overflow-y-auto z-50 py-1.5 divide-y divide-[#E3E8F3]">
                      {filteredAssignees.length === 0 ? (
                        <div className="px-3.5 py-3 text-xs text-[#69666D] text-center">No developers found</div>
                      ) : (
                        filteredAssignees.map((u, i) => (
                          <div
                            key={u.id}
                            onClick={() => {
                              setAssignModal({ ...assignModal, assigneeId: String(u.id), assigneeSearch: u.name });
                              setShowAssigneeDropdown(false);
                            }}
                            className={`px-3.5 py-2.5 text-sm cursor-pointer flex items-center justify-between transition-colors ${i === assigneeFocusedIndex ? 'bg-[#EFF3FD] text-[#233D96]' : 'hover:bg-[#F8FAFE] text-[#2A262C]'
                              }`}
                          >
                            <div className="flex items-center gap-2.5">
                              <div className={`w-7 h-7 rounded-full ${getAvatarStyle(u.name)} flex items-center justify-center text-xs font-bold shrink-0 uppercase`}>
                                {u.name ? u.name.charAt(0) : 'U'}
                              </div>
                              <div>
                                <div className="font-semibold text-xs text-[#2A262C]">{u.name}</div>
                                <div className="text-[11px] text-[#69666D]">{u.email}</div>
                              </div>
                            </div>
                            {String(u.id) === assignModal.assigneeId && <Check size={14} className="text-[#3E60DA] shrink-0" />}
                          </div>
                        ))
                      )}
                    </div>
                  )}
                </div>
              </div>

              {/* Co-Assignee */}
              <div className="space-y-1.5 relative">
                <label className="text-xs font-semibold text-[#2A262C] flex items-center justify-between">
                  <span>Co-Assignee</span>
                  <span className="text-[11px] text-[#69666D] font-normal">Optional</span>
                </label>
                <div className="relative">
                  <Search size={14} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-[#69666D] pointer-events-none" />
                  <input
                    type="text"
                    placeholder="Search co-assignee..."
                    value={assignModal.coAssigneeSearch}
                    onFocus={() => setShowCoAssigneeDropdown(true)}
                    onChange={e => {
                      setAssignModal({ ...assignModal, coAssigneeSearch: e.target.value });
                      setShowCoAssigneeDropdown(true);
                      setCoAssigneeFocusedIndex(-1);
                    }}
                    onKeyDown={e => {
                      if (!showCoAssigneeDropdown) return;
                      if (e.key === 'ArrowDown') {
                        e.preventDefault();
                        setCoAssigneeFocusedIndex(prev => (prev < filteredCoAssignees.length - 1 ? prev + 1 : prev));
                      } else if (e.key === 'ArrowUp') {
                        e.preventDefault();
                        setCoAssigneeFocusedIndex(prev => (prev > 0 ? prev - 1 : prev));
                      } else if (e.key === 'Enter' && coAssigneeFocusedIndex >= 0) {
                        e.preventDefault();
                        const sel = filteredCoAssignees[coAssigneeFocusedIndex];
                        if (sel) {
                          setAssignModal({ ...assignModal, coAssigneeId: String(sel.id), coAssigneeSearch: sel.name });
                          setShowCoAssigneeDropdown(false);
                        }
                      }
                    }}
                    className="w-full pl-9 pr-3.5 py-2.5 bg-white border border-[#E3E8F3] rounded-[4px] text-sm text-[#2A262C] placeholder:text-[#69666D] focus:border-[#3E60DA] outline-none transition-all"
                  />
                  {showCoAssigneeDropdown && (
                    <div className="absolute top-full left-0 w-full mt-1.5 bg-white border border-[#E3E8F3] rounded-[9px] shadow-xl max-h-52 overflow-y-auto z-50 py-1.5 divide-y divide-[#E3E8F3]">
                      <div
                        onClick={() => {
                          setAssignModal({ ...assignModal, coAssigneeId: '', coAssigneeSearch: '' });
                          setShowCoAssigneeDropdown(false);
                        }}
                        className="px-3.5 py-2 text-xs font-semibold text-[#B42318] hover:bg-[#B42318]/10 cursor-pointer flex items-center gap-1.5"
                      >
                        <X size={13} /> Clear co-assignee
                      </div>
                      {filteredCoAssignees.length === 0 ? (
                        <div className="px-3.5 py-3 text-xs text-[#69666D] text-center">No developers found</div>
                      ) : (
                        filteredCoAssignees.map((u, i) => (
                          <div
                            key={u.id}
                            onClick={() => {
                              setAssignModal({ ...assignModal, coAssigneeId: String(u.id), coAssigneeSearch: u.name });
                              setShowCoAssigneeDropdown(false);
                            }}
                            className={`px-3.5 py-2.5 text-sm cursor-pointer flex items-center justify-between transition-colors ${i === coAssigneeFocusedIndex ? 'bg-[#EFF3FD] text-[#233D96]' : 'hover:bg-[#F8FAFE] text-[#2A262C]'
                              }`}
                          >
                            <div className="flex items-center gap-2.5">
                              <div className={`w-7 h-7 rounded-full ${getAvatarStyle(u.name)} flex items-center justify-center text-xs font-bold shrink-0 uppercase`}>
                                {u.name ? u.name.charAt(0) : 'U'}
                              </div>
                              <div>
                                <div className="font-semibold text-xs text-[#2A262C]">{u.name}</div>
                                <div className="text-[11px] text-[#69666D]">{u.email}</div>
                              </div>
                            </div>
                            {String(u.id) === assignModal.coAssigneeId && <Check size={14} className="text-[#3E60DA] shrink-0" />}
                          </div>
                        ))
                      )}
                    </div>
                  )}
                </div>
              </div>
            </div>

            {/* Footer */}
            <div className="px-[16px] sm:px-6 py-[14px] sm:py-4 bg-[#F8FAFE] border-t border-[#E3E8F3] flex flex-wrap justify-end gap-2.5 rounded-b-[11px]">
              <button
                type="button"
                onClick={() => setAssignModal({ ...assignModal, isOpen: false })}
                className="px-4 py-2 border border-[#E3E8F3] text-[#2A262C] text-sm font-semibold rounded-[5px] hover:bg-white transition-colors cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleAssignSubmit}
                disabled={!assignModal.assigneeId}
                className="px-4 sm:px-5 py-2 sm:py-2.5 bg-[#2F4EB8] hover:bg-[#233D96] text-white text-xs sm:text-sm font-semibold rounded-[5px] shadow-xs transition-all flex items-center gap-2 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed whitespace-nowrap"
              >
                <UserCheck size={15} />
                <span>Assign & Move to Board</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Task Detail Modal */}
      {isDetailModalOpen && activeTaskId && (
        <TaskDetailModal
          taskId={activeTaskId}
          projectId={tasks.find(t => t.id === activeTaskId)?.project?.id || 0}
          isOpen={isDetailModalOpen}
          onClose={() => {
            setIsDetailModalOpen(false);
            setActiveTaskId(null);
            fetchQueueData();
          }}
          onUpdate={() => fetchQueueData()}
          onDelete={() => {
            setIsDetailModalOpen(false);
            setActiveTaskId(null);
            fetchQueueData();
          }}
        />
      )}
    </div>
  );
};

export default PmReviewQueue;
