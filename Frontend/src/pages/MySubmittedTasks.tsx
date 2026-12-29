import React, { useEffect, useState, useMemo } from 'react';
import {
  HelpCircle,
  Clock,
  CheckCircle2,
  XCircle,
  AlertCircle,
  RefreshCw,
  Eye,
  Edit3,
  MessageSquare,
  History,
  Search,
  Plus,
  Check,
  Tag
} from 'lucide-react';
import api from '../services/api';
import type { Task, User } from '../types';
import { useAuth } from '../context/AuthContext';
import { useNotifications } from '../context/NotificationContext';
import { getTaskCode } from '../services/projectUtils';
import TaskDetailModal from '../components/TaskDetailModal';
import CreateIssueModal from '../components/CreateIssueModal';
import { sanitizeRichHtml, handleOpenLink } from '../services/storageService';
import { getAvatarStyle, getInitials } from '../services/avatarUtils';

type SubmittedTab = 'PENDING' | 'APPROVED' | 'CLARIFY' | 'REJECTED';

interface TaskHistoryItem {
  id: number;
  taskId: number;
  changeType: string;
  fromValue: string;
  toValue: string;
  performedBy: string;
  comment?: string;
  createdAt: string;
}



const formatSubmissionDate = (dateString?: string) => {
  if (!dateString) return 'recently';
  try {
    const d = new Date(dateString);
    if (isNaN(d.getTime())) return dateString;
    return d.toLocaleDateString('en-US', {
      day: 'numeric',
      month: 'short',
      year: 'numeric'
    });
  } catch {
    return dateString;
  }
};

const formatRelativeTime = (dateString?: string) => {
  if (!dateString) return 'recently';
  try {
    const date = new Date(dateString);
    const now = new Date();
    const diffMs = now.getTime() - date.getTime();
    if (diffMs < 0) return 'just now';
    const diffMins = Math.floor(diffMs / (1000 * 60));
    const diffHours = Math.floor(diffMs / (1000 * 60 * 60));
    const diffDays = Math.floor(diffMs / (1000 * 60 * 60 * 24));
    if (diffMins < 1) return 'just now';
    if (diffMins < 60) return `${diffMins}m ago`;
    if (diffHours < 24) return `${diffHours}h ago`;
    return `${diffDays}d ago`;
  } catch {
    return 'recently';
  }
};

const MySubmittedTasks: React.FC = () => {
  const { user } = useAuth();
  const { addNotification } = useNotifications();
  const [tasks, setTasks] = useState<Task[]>([]);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState<SubmittedTab>('PENDING');
  const [selectedTask, setSelectedTask] = useState<Task | null>(null);
  const [historyList, setHistoryList] = useState<TaskHistoryItem[]>([]);
  const [loadingHistory, setLoadingHistory] = useState(false);
  const [searchTerm, setSearchTerm] = useState('');

  // Modals state
  const [isEditModalOpen, setIsEditModalOpen] = useState(false);
  const [isDetailModalOpen, setIsDetailModalOpen] = useState(false);
  const [isCreateModalOpen, setIsCreateModalOpen] = useState(false);

  useEffect(() => {
    fetchSubmittedTasks();
  }, [user]);

  const fetchSubmittedTasks = async () => {
    if (!user) return;
    setLoading(true);
    try {
      const res = await api.get(`/tasks?reporterId=${user.id}`);
      const taskList: Task[] = res.data || [];
      setTasks(taskList);

      if (selectedTask) {
        const updatedSelected = taskList.find((t: any) => t.id === selectedTask.id);
        if (updatedSelected) {
          setSelectedTask(updatedSelected);
          fetchHistory(updatedSelected.id);
        }
      }
    } catch (err) {
      console.error(err);
      addNotification('Error', 'Failed to fetch submitted tasks', 'error');
    } finally {
      setLoading(false);
    }
  };

  const fetchHistory = async (taskId: number) => {
    setLoadingHistory(true);
    try {
      const res = await api.get(`/tasks/${taskId}/history`);
      setHistoryList(res.data || []);
    } catch (err) {
      console.error(err);
    } finally {
      setLoadingHistory(false);
    }
  };

  const handleTaskClick = (task: Task) => {
    setSelectedTask(task);
    fetchHistory(task.id);
  };

  const handleWithdraw = async () => {
    if (!selectedTask) return;
    if (!window.confirm(`Are you sure you want to withdraw submission "${selectedTask.title}"?`)) return;
    try {
      await api.delete(`/tasks/${selectedTask.id}`);
      addNotification('Success', 'Submission withdrawn successfully', 'success');
      setSelectedTask(null);
      fetchSubmittedTasks();
    } catch (err) {
      console.error('Withdraw error', err);
      addNotification('Error', 'Failed to withdraw submission', 'error');
    }
  };

  const getSubmissionCategory = (status?: string): SubmittedTab => {
    const norm = (status || '').trim().toLowerCase();
    if (norm.includes('clarif')) return 'CLARIFY';
    if (norm.includes('reject')) return 'REJECTED';
    if (norm.includes('pending') || norm.includes('review') || norm === '') return 'PENDING';
    return 'APPROVED';
  };

  // Counts
  const pendingCount = useMemo(
    () => tasks.filter((t) => getSubmissionCategory(t.status) === 'PENDING').length,
    [tasks]
  );
  const approvedCount = useMemo(
    () => tasks.filter((t) => getSubmissionCategory(t.status) === 'APPROVED').length,
    [tasks]
  );
  const clarifyCount = useMemo(
    () => tasks.filter((t) => getSubmissionCategory(t.status) === 'CLARIFY').length,
    [tasks]
  );
  const rejectedCount = useMemo(
    () => tasks.filter((t) => getSubmissionCategory(t.status) === 'REJECTED').length,
    [tasks]
  );

  // Filtered tasks
  const filteredTasks = useMemo(() => {
    return tasks
      .filter((task) => {
        if (getSubmissionCategory(task.status) !== activeTab) {
          return false;
        }

        if (searchTerm.trim()) {
          const term = searchTerm.toLowerCase();
          const taskCode = getTaskCode(task.id, task.project?.name, task.projectSequence).toLowerCase();
          const projName = (task.project?.name || '').toLowerCase();
          const title = (task.title || '').toLowerCase();
          return title.includes(term) || taskCode.includes(term) || projName.includes(term);
        }

        return true;
      });
  }, [tasks, activeTab, searchTerm]);

  // Pre-select first task if none selected or if tab changed; clear if empty
  useEffect(() => {
    if (filteredTasks.length > 0) {
      if (!selectedTask || !filteredTasks.some((t) => t.id === selectedTask.id)) {
        setSelectedTask(filteredTasks[0]);
        fetchHistory(filteredTasks[0].id);
      }
    } else {
      setSelectedTask(null);
    }
  }, [filteredTasks]);

  const renderStatusPill = (status?: string) => {
    const category = getSubmissionCategory(status);
    if (category === 'CLARIFY') {
      return (
        <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-[4px] text-[11px] font-semibold bg-[#D1E7FC] text-[#233D96] shadow-2xs">
          <svg className="w-3 h-3 shrink-0" viewBox="0 0 16 16" fill="none">
            <circle cx="8" cy="8" r="6.2" stroke="#233D96" strokeWidth="2.2" />
            <circle cx="8" cy="8" r="2.2" fill="#233D96" />
          </svg>
          <span>Clarification needed</span>
        </span>
      );
    }
    if (category === 'APPROVED') {
      return (
        <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-[4px] text-[11px] font-bold bg-[#2A262C] text-white shadow-2xs">
          <span className="w-1.5 h-1.5 rounded-full bg-white shrink-0" />
          <span>Approved</span>
        </span>
      );
    }
    if (category === 'REJECTED') {
      return (
        <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-[4px] text-[11px] font-semibold bg-[#F8FAFE] text-[#B42318] border border-[#E3E8F3] shadow-2xs">
          <span className="w-1.5 h-1.5 rounded-full bg-[#B42318] shrink-0" />
          <span>Rejected</span>
        </span>
      );
    }
    return (
      <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-[4px] text-[11px] font-semibold bg-[#EFF3FD] text-[#233D96] shadow-2xs">
        <svg className="w-3 h-3 shrink-0" viewBox="0 0 16 16" fill="none">
          <circle cx="8" cy="8" r="6" stroke="#233D96" strokeWidth="1.8" />
          <path d="M8 2 A6 6 0 0 0 8 14 Z" fill="#233D96" />
        </svg>
        <span>Pending review</span>
      </span>
    );
  };

  const renderPriorityBadge = (p?: string) => {
    const norm = (p || 'MEDIUM').toUpperCase();
    if (norm === 'HIGH') {
      return (
        <span className="inline-flex items-center gap-1 text-xs font-semibold text-[#B42318]">
          <span>↑</span> High
        </span>
      );
    }
    if (norm === 'LOW') {
      return (
        <span className="inline-flex items-center gap-1 text-xs font-semibold text-[#69666D]">
          <span>↓</span> Low
        </span>
      );
    }
    return (
      <span className="inline-flex items-center gap-1 text-xs font-semibold text-[#3E60DA]">
        <span>→</span> Medium
      </span>
    );
  };

  const selectedCategory = selectedTask ? getSubmissionCategory(selectedTask.status) : null;
  const isClarify = selectedCategory === 'CLARIFY';
  const isRejected = selectedCategory === 'REJECTED';
  const isApproved = selectedCategory === 'APPROVED';
  const isPendingReview = selectedCategory === 'PENDING';

  return (
    <div className="w-full p-4 md:p-8 max-w-[1600px] mx-auto animate-in fade-in duration-300">
      {/* TOP HEADER SECTION matching Image 2 */}
      <div className="flex flex-col md:flex-row md:items-start justify-between gap-4 mb-6">
        <div>
          {/* Eyebrow: 11 / 700 / +1.4 */}
          <div className="eyebrow-label mb-1.5">
            <span className="eyebrow-square" />
            <span>My Submitted Tasks</span>
          </div>

          {/* Page Title: 32 / 500 / -1.2 */}
          <h1 className="page-title">
            Track every task <span className="text-[#3E60DA]">from submission to approval.</span>
          </h1>

          {/* Subtitle: 14 / 400 / 1.55 */}
          <p className="body-copy text-[#69666D] mt-1">
            Each submission waits for a project manager before it joins the backlog.
          </p>
        </div>

        {/* Action Button: + Create task */}
        <button
          onClick={() => setIsCreateModalOpen(true)}
          className="bg-[#2F4EB8] hover:bg-[#233D96] text-white px-4 py-2.5 rounded-[5px] text-sm font-semibold transition-all flex items-center gap-2 shadow-sm active:scale-95 shrink-0 self-start cursor-pointer"
        >
          <Plus size={16} /> Create task
        </button>
      </div>

      {/* 2-PANEL MAIN LAYOUT matching Image 2 */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* LEFT PANEL: Search, Tabs, Task List (5 of 12 cols) */}
        <div className="lg:col-span-5 min-w-0 bg-white border border-[#E3E8F3] rounded-[9px] overflow-hidden shadow-2xs">
          {/* Search Input matching Image 2 */}
          <div className="p-3.5 border-b border-[#E3E8F3] bg-white">
            <div className="relative">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-[#69666D] w-4 h-4 pointer-events-none" />
              <input
                type="text"
                placeholder="Search my submissions"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                className="w-full pl-9 pr-3 py-2 bg-white border border-[#E3E8F3] rounded-[4px] text-xs text-[#2A262C] placeholder-[#69666D] focus:outline-none focus:ring-2 focus:ring-[#3E60DA]/20 focus:border-[#3E60DA] transition-all"
              />
            </div>
          </div>

          {/* Tabs Row */}
          <div className="grid grid-cols-2 sm:flex border-b border-[#E3E8F3] bg-white">
            <button
              type="button"
              onClick={() => {
                setActiveTab('PENDING');
                setSelectedTask(null);
              }}
              title="Pending Review"
              className={`sm:flex-1 py-2.5 sm:py-3 px-2 text-xs font-semibold flex items-center justify-center gap-1.5 border-b-2 transition-all cursor-pointer whitespace-nowrap ${
                activeTab === 'PENDING'
                  ? 'border-[#3E60DA] text-[#3E60DA] bg-[#EFF3FD]/40 sm:bg-transparent'
                  : 'border-transparent text-[#69666D] hover:text-[#2A262C]'
              }`}
            >
              <Clock size={13} className={activeTab === 'PENDING' ? 'text-[#3E60DA]' : 'text-[#69666D]'} />
              <span>Pending</span>
              <span
                className={`px-1.5 py-0.5 rounded-[4px] text-[11px] font-bold tabular-nums ${
                  activeTab === 'PENDING' ? 'bg-[#EFF3FD] text-[#3E60DA]' : 'bg-[#F8FAFE] text-[#69666D]'
                }`}
              >
                {pendingCount}
              </span>
            </button>

            <button
              type="button"
              onClick={() => {
                setActiveTab('APPROVED');
                setSelectedTask(null);
              }}
              title="Approved"
              className={`sm:flex-1 py-2.5 sm:py-3 px-2 text-xs font-semibold flex items-center justify-center gap-1.5 border-b-2 transition-all cursor-pointer whitespace-nowrap ${
                activeTab === 'APPROVED'
                  ? 'border-[#3E60DA] text-[#3E60DA] bg-[#EFF3FD]/40 sm:bg-transparent'
                  : 'border-transparent text-[#69666D] hover:text-[#2A262C]'
              }`}
            >
              <CheckCircle2 size={13} className={activeTab === 'APPROVED' ? 'text-[#3E60DA]' : 'text-[#69666D]'} />
              <span>Approved</span>
              <span
                className={`px-1.5 py-0.5 rounded-[4px] text-[11px] font-bold tabular-nums ${
                  activeTab === 'APPROVED' ? 'bg-[#EFF3FD] text-[#3E60DA]' : 'bg-[#F8FAFE] text-[#69666D]'
                }`}
              >
                {approvedCount}
              </span>
            </button>

            <button
              type="button"
              onClick={() => {
                setActiveTab('CLARIFY');
                setSelectedTask(null);
              }}
              title="Clarification Needed"
              className={`sm:flex-1 py-2.5 sm:py-3 px-2 text-xs font-semibold flex items-center justify-center gap-1.5 border-b-2 transition-all cursor-pointer whitespace-nowrap ${
                activeTab === 'CLARIFY'
                  ? 'border-[#3E60DA] text-[#3E60DA] bg-[#EFF3FD]/40 sm:bg-transparent'
                  : 'border-transparent text-[#69666D] hover:text-[#2A262C]'
              }`}
            >
              <HelpCircle size={13} className={activeTab === 'CLARIFY' ? 'text-[#3E60DA]' : 'text-[#69666D]'} />
              <span>Clarify</span>
              <span
                className={`px-1.5 py-0.5 rounded-[4px] text-[11px] font-bold tabular-nums ${
                  activeTab === 'CLARIFY' ? 'bg-[#EFF3FD] text-[#3E60DA]' : 'bg-[#F8FAFE] text-[#69666D]'
                }`}
              >
                {clarifyCount}
              </span>
            </button>

            <button
              type="button"
              onClick={() => {
                setActiveTab('REJECTED');
                setSelectedTask(null);
              }}
              title="Rejected"
              className={`sm:flex-1 py-2.5 sm:py-3 px-2 text-xs font-semibold flex items-center justify-center gap-1.5 border-b-2 transition-all cursor-pointer whitespace-nowrap ${
                activeTab === 'REJECTED'
                  ? 'border-[#3E60DA] text-[#3E60DA] bg-[#EFF3FD]/40 sm:bg-transparent'
                  : 'border-transparent text-[#69666D] hover:text-[#2A262C]'
              }`}
            >
              <XCircle size={13} className={activeTab === 'REJECTED' ? 'text-[#B42318]' : 'text-[#69666D]'} />
              <span>Rejected</span>
              <span
                className={`px-1.5 py-0.5 rounded-[4px] text-[11px] font-bold tabular-nums ${
                  activeTab === 'REJECTED' ? 'bg-[#B42318]/10 text-[#B42318]' : 'bg-[#F8FAFE] text-[#69666D]'
                }`}
              >
                {rejectedCount}
              </span>
            </button>
          </div>

          {/* Task List Items matching Image 2 */}
          {loading ? (
            <div className="flex justify-center items-center py-20 bg-white">
              <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-[#3E60DA]"></div>
            </div>
          ) : (
            <div className="divide-y divide-[#E3E8F3] max-h-[560px] overflow-y-auto overflow-x-hidden custom-scrollbar">
              {filteredTasks.map((task) => {
                const taskCode = getTaskCode(task.id, task.project?.name, task.projectSequence);
                const isSelected = selectedTask?.id === task.id;

                return (
                  <div
                    key={task.id}
                    onClick={() => handleTaskClick(task)}
                    className={`p-[14px] sm:p-[16px] transition-all cursor-pointer relative overflow-hidden min-w-0 ${
                      isSelected
                        ? 'bg-[#EFF3FD]'
                        : 'hover:bg-[#F8FAFE]'
                    }`}
                  >
                    {/* Top Row: Task Key + Status Pill */}
                    <div className="flex items-center justify-between gap-2 mb-1 min-w-0">
                      <span className="text-xs font-bold text-[#3E60DA] shrink-0">{taskCode}</span>
                      <div className="shrink-0">{renderStatusPill(task.status)}</div>
                    </div>

                    {/* Middle: Title */}
                    <h4 className="text-[14px] font-semibold text-[#2A262C] tracking-[-0.1px] leading-snug truncate mb-1" title={task.title}>
                      {task.title}
                    </h4>

                    {/* Bottom: Project & Submitted time */}
                    <p className="text-xs font-normal text-[#69666D] flex flex-wrap items-center gap-x-1 gap-y-0.5 leading-snug" title={`${task.project?.name || 'Project'} · Submitted ${formatSubmissionDate(task.createdAt)}`}>
                      <span className="font-medium text-[#2A262C] truncate max-w-full">{task.project?.name || 'Project'}</span>
                      <span className="whitespace-nowrap">· Submitted {formatSubmissionDate(task.createdAt)}</span>
                    </p>
                  </div>
                );
              })}

              {filteredTasks.length === 0 && (
                <div className="py-20 text-center text-[#69666D]">
                  <CheckCircle2 className="w-12 h-12 text-[#E3E8F3] mx-auto mb-3" />
                  <p className="text-sm font-semibold text-[#2A262C]">No items found</p>
                  <p className="text-xs text-[#69666D] mt-1">There are no tasks reported by you in this tab.</p>
                </div>
              )}
            </div>
          )}

          {/* Left Panel Footer */}
          <div className="p-3.5 border-t border-[#E3E8F3] bg-[#F8FAFE] text-xs text-[#69666D]">
            Showing {filteredTasks.length} of {filteredTasks.length}{' '}
            {activeTab === 'REJECTED'
              ? 'rejected'
              : activeTab === 'CLARIFY'
              ? 'clarification'
              : activeTab.toLowerCase()}{' '}
            submissions
          </div>
        </div>

        {/* RIGHT PANEL: Detailed View matching Image 2 (7 of 12 cols) */}
        <div className="lg:col-span-7 min-w-0">
          {selectedTask ? (
            <div className="bg-white border border-[#E3E8F3] rounded-[9px] p-[16px] sm:p-6 shadow-2xs space-y-6 animate-in fade-in duration-200 overflow-hidden">
              {/* Header: Key + Status + Priority + Issue Type */}
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2 mb-2">
                  <span className="text-xs font-bold text-[#3E60DA]">
                    {getTaskCode(selectedTask.id, selectedTask.project?.name, selectedTask.projectSequence)}
                  </span>
                  {renderStatusPill(selectedTask.status)}
                  {renderPriorityBadge(selectedTask.priority)}
                  <span className="bg-[#E3E8F3] text-[#2A262C] text-[11px] font-bold uppercase tracking-[1.2px] px-2 py-0.5 rounded-[4px]">
                    {selectedTask.issueType || 'Task'}
                  </span>
                </div>

                {/* Main Task Title matching Image 2 */}
                <h2 className="text-[22px] font-semibold text-[#2A262C] tracking-[-0.5px] leading-snug break-words [overflow-wrap:anywhere]">
                  {selectedTask.title}
                </h2>
              </div>

              {/* Metadata Grid (3 cols x 2 rows) */}
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-y-4 gap-x-6 py-4 border-y border-[#E3E8F3]">
                {/* Row 1 */}
                <div className="min-w-0">
                  <p className="text-[11px] font-bold text-[#69666D] uppercase tracking-[1.2px]">PROJECT</p>
                  <p className="text-[13px] font-medium text-[#2A262C] mt-1 truncate" title={selectedTask.project?.name || '—'}>
                    {selectedTask.project?.name || '—'}
                  </p>
                </div>

                <div className="min-w-0">
                  <p className="text-[11px] font-bold text-[#69666D] uppercase tracking-[1.2px]">SPRINT</p>
                  <p className="text-[13px] font-medium text-[#2A262C] mt-1 truncate" title={selectedTask.sprint?.name || 'Backlog'}>
                    {selectedTask.sprint?.name || 'Backlog'}
                  </p>
                </div>

                <div>
                  <p className="text-[11px] font-bold text-[#69666D] uppercase tracking-[1.2px]">STORY POINTS</p>
                  <p className="text-[13px] font-medium text-[#2A262C] mt-1">
                    {selectedTask.storyPoints ?? '—'}
                  </p>
                </div>

                {/* Row 2 */}
                <div>
                  <p className="text-[11px] font-bold text-[#69666D] uppercase tracking-[1.2px]">ESTIMATE</p>
                  <p className="text-[13px] font-medium text-[#2A262C] mt-1">
                    {selectedTask.originalEstimate ||
                      (selectedTask.originalEstimateSeconds
                        ? `${Math.round(selectedTask.originalEstimateSeconds / 3600)}h`
                        : '—')}
                  </p>
                </div>

                <div>
                  <p className="text-[11px] font-bold text-[#69666D] uppercase tracking-[1.2px]">DUE DATE</p>
                  <p className="text-[13px] font-medium text-[#2A262C] mt-1">
                    {selectedTask.dueDate
                      ? new Date(selectedTask.dueDate).toLocaleDateString('en-US', {
                          day: 'numeric',
                          month: 'short',
                          year: 'numeric'
                        })
                      : 'No target'}
                  </p>
                </div>

                <div>
                  <p className="text-[11px] font-bold text-[#69666D] uppercase tracking-[1.2px]">REPORTER</p>
                  <div className="flex items-center gap-1.5 mt-1">
                    <span className={`w-5 h-5 rounded-full ${getAvatarStyle(selectedTask.reporter?.name || user?.name)} text-[9px] font-bold flex items-center justify-center`}>
                      {getInitials(selectedTask.reporter?.name || user?.name || 'U')}
                    </span>
                    <span className="text-[13px] font-medium text-[#2A262C] truncate">
                      {selectedTask.reporter?.name || user?.name || '—'}
                    </span>
                  </div>
                </div>
              </div>

              {/* Stepper: APPROVAL PROGRESS matching Image 2 */}
              <div className="pt-2">
                <p className="text-[11px] font-bold text-[#69666D] uppercase tracking-[1.2px] mb-4">
                  APPROVAL PROGRESS
                </p>

                <div className="relative flex items-start justify-between gap-1">
                  {/* Track line behind steps: Dynamic progress */}
                  <div className="absolute top-3 left-8 right-8 sm:left-10 sm:right-10 h-0.5 bg-[#E3E8F3] -z-0 overflow-hidden">
                    <div
                      className={`h-full transition-all duration-500 ${
                        isApproved
                          ? 'w-full bg-[#3E60DA]'
                          : isRejected
                          ? 'w-1/2 bg-[#B42318]'
                          : 'w-1/2 bg-[#3E60DA]'
                      }`}
                    />
                  </div>

                  {/* Step 1: Submitted - Always completed for submitted tasks */}
                  <div className="flex flex-col items-center text-center relative z-10 flex-1 min-w-0 px-1">
                    <div className="w-6 h-6 rounded-full bg-[#2A262C] text-white flex items-center justify-center text-xs font-bold shadow-2xs">
                      ✓
                    </div>
                    <span className="text-xs font-semibold text-[#2A262C] mt-2">Submitted</span>
                    <span className="text-[11px] text-[#69666D] mt-0.5">
                      {selectedTask.createdAt ? formatSubmissionDate(selectedTask.createdAt) : 'Submitted'}
                    </span>
                  </div>

                  {/* Step 2: PM review */}
                  <div className="flex flex-col items-center text-center relative z-10 flex-1 min-w-0 px-1">
                    {isApproved ? (
                      <div className="w-6 h-6 rounded-full bg-[#2A262C] text-white flex items-center justify-center text-xs font-bold shadow-2xs">
                        ✓
                      </div>
                    ) : isRejected ? (
                      <div className="w-6 h-6 rounded-full bg-[#B42318] text-white flex items-center justify-center text-xs font-bold shadow-2xs">
                        ✕
                      </div>
                    ) : isClarify ? (
                      <div className="w-6 h-6 rounded-full border-2 border-[#5785E0] bg-[#EFF3FD] flex items-center justify-center shadow-2xs text-[#233D96] text-[10px] font-bold">
                        ?
                      </div>
                    ) : (
                      <div className="w-6 h-6 rounded-full border-2 border-[#3E60DA] bg-white flex items-center justify-center shadow-2xs">
                        <span className="w-2 h-2 rounded-full bg-[#3E60DA]" />
                      </div>
                    )}
                    <span
                      className={`text-xs font-semibold mt-2 ${
                        isRejected
                          ? 'text-[#B42318]'
                          : isApproved
                          ? 'text-[#2A262C]'
                          : isClarify
                          ? 'text-[#233D96]'
                          : 'text-[#3E60DA]'
                      }`}
                    >
                      PM review
                    </span>
                    <span className="text-[11px] text-[#69666D] mt-0.5">
                      {isApproved
                        ? 'Reviewed'
                        : isRejected
                        ? 'Rejected by PM'
                        : isClarify
                        ? 'Clarification'
                        : 'Waiting for PM'}
                    </span>
                  </div>

                  {/* Step 3: Approved */}
                  <div className="flex flex-col items-center text-center relative z-10 flex-1 min-w-0 px-1">
                    {isApproved ? (
                      <div className="w-6 h-6 rounded-full bg-[#2A262C] text-white flex items-center justify-center text-xs font-bold shadow-2xs">
                        ✓
                      </div>
                    ) : (
                      <div className="w-6 h-6 rounded-full border-2 border-[#E3E8F3] bg-white flex items-center justify-center shadow-2xs" />
                    )}
                    <span
                      className={`text-xs font-semibold mt-2 ${
                        isApproved ? 'text-[#2A262C]' : 'text-[#69666D]'
                      }`}
                    >
                      Approved
                    </span>
                    <span className="text-[11px] text-[#69666D] mt-0.5">
                      {isApproved
                        ? 'Approved'
                        : isRejected
                        ? 'Not approved'
                        : 'Not started'}
                    </span>
                  </div>
                </div>
              </div>

              {/* PM Feedback Note if Rejected or Clarification Needed */}
              {isRejected && (
                <div className="p-3.5 bg-[#B42318]/10 border border-[#B42318]/20 rounded-[9px] text-xs text-[#B42318]">
                  <span className="font-bold block mb-1">PM Feedback / Rejection Note:</span>
                  <p className="leading-relaxed">
                    {historyList.find((h) => h.comment)?.comment ||
                      'This submission was reviewed and rejected by the Project Manager.'}
                  </p>
                </div>
              )}
              {isClarify && (
                <div className="p-3.5 bg-[#EFF3FD] border border-[#D1E7FC] rounded-[9px] text-xs text-[#233D96]">
                  <span className="font-bold block mb-1">Clarification Requested by PM:</span>
                  <p className="leading-relaxed">
                    {historyList.find((h) => h.comment)?.comment ||
                      'The Project Manager requested clarification before this task can be approved. Click "Edit task" to respond.'}
                  </p>
                </div>
              )}

              {/* Description Section matching Image 2 */}
              <div className="pt-2">
                <p className="text-[11px] font-bold text-[#69666D] uppercase tracking-[1.2px] mb-2">
                  DESCRIPTION
                </p>
                <div
                  className="text-xs text-[#2A262C] leading-relaxed max-h-48 overflow-y-auto custom-scrollbar break-words"
                  onClick={(e) => {
                    const anchor = (e.target as HTMLElement).closest('a');
                    if (anchor) {
                      e.preventDefault();
                      e.stopPropagation();
                      const href = anchor.getAttribute('href') || '';
                      const filename =
                        anchor.getAttribute('download') ||
                        anchor.getAttribute('data-filename') ||
                        anchor.textContent ||
                        '';
                      handleOpenLink(href, filename);
                    }
                  }}
                  dangerouslySetInnerHTML={{
                    __html: sanitizeRichHtml(
                      selectedTask.description ||
                        '<p class="text-[#69666D] ">No description provided.</p>'
                    )
                  }}
                />
              </div>

              {/* Task Approval History Section (restored from original functionality) */}
              <div className="space-y-3 pt-3 border-t border-[#E3E8F3]">
                <h4 className="text-[11px] font-bold text-[#69666D] uppercase tracking-[1.2px] flex items-center gap-2">
                  <History size={13} /> Task Approval History
                </h4>

                {loadingHistory ? (
                  <div className="flex justify-center items-center py-6">
                    <div className="animate-spin rounded-full h-5 w-5 border-b-2 border-[#3E60DA]"></div>
                  </div>
                ) : (
                  <div className="relative border-l-2 border-[#E3E8F3] pl-4 space-y-4 ml-2 text-xs">
                    {historyList
                      .filter(
                        (h) =>
                          h.changeType === 'STATUS_CHANGE' ||
                          h.changeType === 'CREATED' ||
                          h.changeType === 'ISSUE_TYPE_CHANGE'
                      )
                      .map((history) => {
                        const date = new Date(history.createdAt).toLocaleDateString(undefined, {
                          month: 'short',
                          day: 'numeric',
                          hour: '2-digit',
                          minute: '2-digit'
                        });

                        return (
                          <div key={history.id} className="relative space-y-1">
                            {/* Circle Node */}
                            <div
                              className={`absolute -left-[23px] top-1 w-3.5 h-3.5 rounded-full border-2 border-white flex items-center justify-center shadow-xs ${
                                history.changeType === 'CREATED'
                                  ? 'bg-[#3E60DA]'
                                  : history.toValue === 'Rejected'
                                  ? 'bg-[#B42318]'
                                  : history.toValue === 'Awaiting Clarification'
                                  ? 'bg-[#D1E7FC]'
                                  : history.toValue === 'Approved Awaiting Assignment'
                                  ? 'bg-[#2A262C]'
                                  : history.toValue === 'Ready for Development'
                                  ? 'bg-[#233D96]'
                                  : 'bg-[#69666D]'
                              }`}
                            />

                            <div className="flex flex-wrap justify-between items-baseline gap-1 sm:gap-2">
                              <span className="font-semibold text-xs text-[#2A262C]">
                                {history.changeType === 'CREATED'
                                  ? 'Submitted for PM Review'
                                  : history.changeType === 'ISSUE_TYPE_CHANGE'
                                  ? `Converted item type to ${history.toValue}`
                                  : `Moved to ${history.toValue}`}
                              </span>
                              <span className="text-[10px] text-[#69666D] whitespace-nowrap">{date}</span>
                            </div>

                            <p className="text-[11px] text-[#69666D] font-normal">
                              Performed By: {history.performedBy}
                            </p>

                            {history.comment && (
                              <div className="bg-[#F8FAFE] border border-[#E3E8F3] p-2.5 rounded-[9px] text-[11px] text-[#2A262C] mt-1 flex gap-1.5 items-start">
                                <MessageSquare size={12} className="text-[#69666D] shrink-0 mt-0.5" />
                                <div>
                                  <span className="font-bold text-[#69666D] block mb-0.5">
                                    PM Feedback:
                                  </span>
                                  "{history.comment}"
                                </div>
                              </div>
                            )}
                          </div>
                        );
                      })}

                    {historyList.filter(
                      (h) =>
                        h.changeType === 'STATUS_CHANGE' ||
                        h.changeType === 'CREATED' ||
                        h.changeType === 'ISSUE_TYPE_CHANGE'
                    ).length === 0 && (
                      <div className="text-xs text-[#69666D] py-2">No approval logs found</div>
                    )}
                  </div>
                )}
              </div>

              {/* Footer Actions matching Image 2 */}
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-5 border-t border-[#E3E8F3]">
                <span className="text-xs text-[#69666D]">
                  Last updated {formatSubmissionDate(selectedTask.updatedAt || selectedTask.createdAt)}
                </span>

                <div className="flex flex-wrap items-center gap-2.5 w-full sm:w-auto">
                  <button
                    type="button"
                    onClick={handleWithdraw}
                    className="flex-1 sm:flex-initial px-3.5 py-2 bg-white hover:bg-[#F8FAFE] border border-[#E3E8F3] text-[#3E60DA] font-semibold text-xs rounded-[5px] transition-colors shadow-2xs cursor-pointer text-center whitespace-nowrap"
                  >
                    Withdraw submission
                  </button>

                  {(user?.role === 'MANAGER' || user?.role === 'ADMIN') && (
                    <button
                      type="button"
                      onClick={() => setIsEditModalOpen(true)}
                      className="flex-1 sm:flex-initial px-4 py-2 bg-[#2F4EB8] hover:bg-[#233D96] text-white font-semibold text-xs rounded-[5px] transition-all shadow-sm active:scale-95 cursor-pointer text-center whitespace-nowrap"
                    >
                      Edit task
                    </button>
                  )}
                </div>
              </div>
            </div>
          ) : (
            <div className="bg-white border border-[#E3E8F3] border-dashed rounded-[9px] p-12 text-center text-[#69666D] h-96 flex flex-col justify-center items-center">
              <Eye className="w-12 h-12 text-[#E3E8F3] mb-4" />
              <p className="text-sm font-semibold text-[#2A262C]">Select a task</p>
              <p className="text-xs text-[#69666D] mt-1">
                Select any task from the list to view its description, PM reviews, and full approval history.
              </p>
            </div>
          )}
        </div>
      </div>

      {/* Task Details Modal */}
      {isDetailModalOpen && selectedTask && (
        <TaskDetailModal
          taskId={selectedTask.id}
          projectId={selectedTask.project?.id || 1}
          initialTask={selectedTask}
          isOpen={isDetailModalOpen}
          onClose={() => setIsDetailModalOpen(false)}
          onUpdate={fetchSubmittedTasks}
          onDelete={fetchSubmittedTasks}
        />
      )}

      {/* Task Edit Modal */}
      {isEditModalOpen && selectedTask && (
        <TaskDetailModal
          taskId={selectedTask.id}
          projectId={selectedTask.project?.id || 1}
          initialTask={selectedTask}
          isOpen={isEditModalOpen}
          onClose={() => {
            setIsEditModalOpen(false);
            fetchSubmittedTasks();
          }}
          onUpdate={() => {
            setIsEditModalOpen(false);
            fetchSubmittedTasks();
            addNotification('Success', 'Task updated successfully', 'success');
          }}
          onDelete={() => {
            setIsEditModalOpen(false);
            fetchSubmittedTasks();
          }}
        />
      )}

      {/* Create Task Modal */}
      <CreateIssueModal
        isOpen={isCreateModalOpen}
        onClose={() => setIsCreateModalOpen(false)}
        projectId={Number(tasks[0]?.project?.id || 1)}
        onSuccess={() => {
          fetchSubmittedTasks();
          setIsCreateModalOpen(false);
        }}
      />
    </div>
  );
};

export default MySubmittedTasks;
