import React, { useState, useEffect } from 'react';
import { useParams, useNavigate, Link } from 'react-router-dom';
import {
  Plus,
  MoreHorizontal,
  ChevronDown,
  ChevronRight,
  Clock,
  Trash2,
  CheckCircle,
  Search,
  Layout,
  Settings,
  Edit2,
  X,
  Users,
  Zap,
  ArrowUp,
  ArrowDown,
  ArrowRight,
  Check,
  GripVertical
} from 'lucide-react';
import api from '../services/api';
import type { Task, Sprint, Project, User } from '../types';
import { useNotifications } from '../context/NotificationContext';
import { useAuth } from '../context/AuthContext';
import CreateIssueModal from '../components/CreateIssueModal';
import TaskDetailModal from '../components/TaskDetailModal';
import TeamMembersModal from '../components/TeamMembersModal';
import { getTaskCode } from '../services/projectUtils';

const Backlog = () => {
  const { id: projectId } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { addNotification } = useNotifications();
  const { user: authUser } = useAuth();

  const [project, setProject] = useState<Project | null>(null);
  const [tasks, setTasks] = useState<Task[]>([]);
  const [sprints, setSprints] = useState<Sprint[]>([]);
  const [allUsers, setAllUsers] = useState<User[]>([]);
  const [loading, setLoading] = useState(true);

  const isLead = authUser?.id === project?.createdBy?.id || authUser?.role === 'MANAGER' || authUser?.role === 'ADMIN';
  const isManagerOrAdmin = authUser?.role === 'MANAGER' || authUser?.role === 'ADMIN';

  // Search and Filter states - restored to match original filters (High, Medium, Low Priority & Team Members)
  const [searchQuery, setSearchQuery] = useState('');
  const [activeFilterId, setActiveFilterId] = useState<string | null>(null);
  const [openFilterMenuId, setOpenFilterMenuId] = useState<number | null>(null);

  // Modals & Active state
  const [isDetailModalOpen, setIsDetailModalOpen] = useState(false);
  const [isCreateModalOpen, setIsCreateModalOpen] = useState(false);
  const [createModalType, setCreateModalType] = useState<'TASK' | 'EPIC'>('TASK');
  const [activeTaskId, setActiveTaskId] = useState<number | null>(null);
  const [selectedSprintId, setSelectedSprintId] = useState<number | null>(null);

  // Collapse / Expand sections
  const [collapsedSprints, setCollapsedSprints] = useState<Set<number>>(new Set());
  const [collapsedBacklog, setCollapsedBacklog] = useState(false);
  const [expandedSprintIssues, setExpandedSprintIssues] = useState<Set<number>>(new Set());

  // Sprint editing
  const [openSprintMenuId, setOpenSprintMenuId] = useState<number | null>(null);
  const [editingSprintId, setEditingSprintId] = useState<number | null>(null);
  const [editingAction, setEditingAction] = useState<'EDIT' | 'DATES'>('EDIT');
  const [editSprintData, setEditSprintData] = useState({ name: '', startDate: '', endDate: '' });

  // Project settings & menus
  const [showHeaderMenu, setShowHeaderMenu] = useState(false);
  const [isEditProjectModalOpen, setIsEditProjectModalOpen] = useState(false);
  const [isBoardSettingsOpen, setIsBoardSettingsOpen] = useState(false);
  const [isTeamModalOpen, setIsTeamModalOpen] = useState(false);
  const [editProjectData, setEditProjectData] = useState({ name: '', description: '', deadline: '' });

  const fetchData = async () => {
    try {
      const [projRes, tasksRes, sprintsRes, usersRes] = await Promise.all([
        api.get(`/projects/${projectId}`),
        api.get(`/tasks?projectId=${projectId}`),
        api.get(`/projects/${projectId}/sprints`),
        api.get('/auth/users')
      ]);
      setProject(projRes.data);
      setTasks(Array.isArray(tasksRes.data) ? tasksRes.data : []);
      setSprints(Array.isArray(sprintsRes.data) ? sprintsRes.data : []);
      setAllUsers(Array.isArray(usersRes.data) ? usersRes.data : []);
    } catch (err) {
      console.error('Fetch error:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (projectId) fetchData();
    const handleClickOutside = () => {
      setOpenSprintMenuId(null);
      setOpenFilterMenuId(null);
      setShowHeaderMenu(false);
    };
    window.addEventListener('click', handleClickOutside);
    return () => window.removeEventListener('click', handleClickOutside);
  }, [projectId]);

  const toggleSprintCollapse = (sprintId: number) => {
    setCollapsedSprints(prev => {
      const next = new Set(prev);
      if (next.has(sprintId)) next.delete(sprintId);
      else next.add(sprintId);
      return next;
    });
  };

  const toggleExpandSprintIssues = (sprintId: number) => {
    setExpandedSprintIssues(prev => {
      const next = new Set(prev);
      if (next.has(sprintId)) next.delete(sprintId);
      else next.add(sprintId);
      return next;
    });
  };

  const moveToSprint = async (taskId: number, sprintId: number | null) => {
    try {
      const task = tasks.find(t => t.id === taskId);
      if (task && ['Pending PM Review', 'Awaiting Clarification', 'Approved Awaiting Assignment', 'Rejected'].includes(task.status || '')) {
        addNotification('Locked', 'This task is in the PM review phase and cannot be moved or assigned to a sprint cycle.', 'warning');
        return;
      }

      const cleanedTask = { ...task };
      delete cleanedTask.subTasks;
      delete cleanedTask.parentTask;
      delete cleanedTask.project;
      delete cleanedTask.assignee;
      delete cleanedTask.coAssignee;
      delete cleanedTask.reporter;
      delete cleanedTask.sprint;

      await api.put(`/tasks/${taskId}`, {
        projectId: Number(projectId),
        sprintId: sprintId,
        task: {
          ...cleanedTask,
          environment: sprintId ? 'SPRINT' : 'BACKLOG'
        },
        assigneeId: task?.assigneeId || task?.assignee?.id || null,
        coAssigneeId: task?.coAssigneeId || task?.coAssignee?.id || null,
        parentId: task?.parentId || task?.parentTask?.id || null,
        reporterId: task?.reporterId || task?.reporter?.id || null
      });
      fetchData();
    } catch {
      fetchData();
    }
  };

  const handleCreateSprint = async () => {
    if (project?.deadline) {
      const today = new Date();
      today.setHours(0, 0, 0, 0);
      const deadlineDate = new Date(`${project.deadline.split('T')[0]}T00:00:00`);
      const diffDays = Math.ceil((deadlineDate.getTime() - today.getTime()) / (1000 * 60 * 60 * 24));
      if (diffDays < 7) {
        addNotification(
          'Cannot Create Sprint',
          diffDays < 0
            ? 'Project deadline has already passed.'
            : `Project deadline is in ${diffDays} day${diffDays === 1 ? '' : 's'}. A sprint requires at least 7 days.`,
          'error'
        );
        return;
      }
    }
    try {
      const sprintCount = sprints.length;
      await api.post(`/projects/${projectId}/sprints`, {
        name: `Sprint ${sprintCount + 1}`,
        status: 'PLANNED',
        projectId: Number(projectId)
      });
      addNotification('Success', 'New sprint cycle initialized', 'success');
      fetchData();
    } catch {
      addNotification('Error', 'Failed to create sprint', 'error');
    }
  };

  const handleEditSprintSubmit = async () => {
    try {
      await api.put(`/projects/${projectId}/sprints/${editingSprintId}`, {
        name: editSprintData.name,
        startDate: editSprintData.startDate || null,
        endDate: editSprintData.endDate || null
      });
      addNotification('Success', 'Sprint updated', 'success');
      setEditingSprintId(null);
      fetchData();
    } catch {
      addNotification('Error', 'Failed to update sprint', 'error');
    }
  };

  const deleteSprint = async (sprintId: number) => {
    if (!window.confirm('Delete this cycle? Issues will return to backlog.')) return;
    try {
      await api.delete(`/projects/${projectId}/sprints/${sprintId}`);
      addNotification('Deleted', 'Cycle removed', 'info');
      fetchData();
    } catch {
      addNotification('Error', 'Failed to delete cycle', 'error');
    }
  };

  const startCycle = async (sprintId: number, isKanban: boolean) => {
    if (sprints.some(s => s.status?.toUpperCase() === 'ACTIVE')) {
      addNotification('Active Cycle Exists', 'Complete your current cycle before starting a new one.', 'warning');
      return;
    }
    try {
      await api.put(`/projects/${projectId}/sprints/${sprintId}`, {
        status: 'ACTIVE',
        name: sprints.find(s => s.id === sprintId)?.name
      });
      addNotification('Success', `${isKanban ? 'Kanban' : 'Sprint'} started`, 'success');
      navigate(isKanban ? `/dashboard/project/${projectId}` : `/dashboard/sprint-board/${projectId}`);
    } catch {
      addNotification('Error', `Failed to start ${isKanban ? 'kanban' : 'sprint'}`, 'error');
    }
  };

  const handleDeleteProject = async () => {
    if (!window.confirm(`Are you sure you want to delete "${project?.name}"? This action cannot be undone.`)) return;
    try {
      await api.delete(`/projects/${projectId}`);
      addNotification('Success', 'Project moved to trash', 'success');
      navigate('/dashboard/projects');
    } catch {
      addNotification('Error', 'Failed to delete project', 'error');
    }
  };

  const handleEditProjectSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editProjectData.name.trim()) {
      addNotification('Error', 'Project name is required', 'error');
      return;
    }
    if (editProjectData.name.trim().length > 80) {
      addNotification('Error', 'Project name cannot exceed 80 characters', 'error');
      return;
    }
    try {
      await api.put(`/projects/${projectId}`, {
        ...project,
        name: editProjectData.name,
        description: editProjectData.description,
        deadline: editProjectData.deadline
      });
      addNotification('Success', 'Project configuration updated', 'success');
      setIsEditProjectModalOpen(false);
      fetchData();
    } catch {
      addNotification('Error', 'Failed to update project', 'error');
    }
  };

  const toggleMember = async (userId: number) => {
    try {
      const isMember = project?.teamMembers?.some((m) => m.id === userId);
      if (!project) return;
      const updatedMembers = isMember
        ? (project.teamMembers || []).filter((m) => m.id !== userId)
        : [...(project.teamMembers || []), allUsers.find(u => u.id === userId)];

      await api.put(`/projects/${projectId}`, {
        ...project,
        teamMembers: updatedMembers
      });
      fetchData();
      addNotification('Project Updated', isMember ? 'Member removed' : 'Member added', 'success');
    } catch {
      addNotification('Error', 'Failed to update members', 'error');
    }
  };

  // User initials helper
  const getUserInitials = (name?: string) => {
    if (!name) return 'U';
    const parts = name.trim().split(/\s+/);
    if (parts.length >= 2) {
      return `${parts[0].charAt(0)}${parts[1].charAt(0)}`.toUpperCase();
    }
    return name.slice(0, 2).toUpperCase();
  };

  const getAvatarClass = (name?: string) => {
    if (!name) return 'bg-[#F8FAFE] text-[#69666D]';
    const palette = [
      'bg-[#EFF3FD] text-[#2F4EB8]',
      'bg-[#3E60DA] text-white',
      'bg-[#2F4EB8] text-white',
      'bg-[#A9C3F2] text-[#233D96]',
      'bg-[#D1E7FC] text-[#233D96]',
      'bg-[#2A262C] text-white',
      'bg-[#5785E0] text-white'
    ];
    let hash = 0;
    for (let i = 0; i < name.length; i++) hash = (hash << 5) - hash + name.charCodeAt(i);
    return palette[Math.abs(hash) % palette.length];
  };

  // Date range formatter
  const formatDateRange = (start?: string, end?: string) => {
    if (!start && !end) return null;
    const parseD = (dStr?: string) => {
      if (!dStr) return null;
      const d = new Date(dStr);
      return isNaN(d.getTime()) ? null : d;
    };
    const dStart = parseD(start);
    const dEnd = parseD(end);
    if (!dStart && !dEnd) return null;
    const opt = { day: 'numeric', month: 'short' } as const;
    if (dStart && dEnd) {
      return `${dStart.toLocaleDateString('en-GB', opt)} – ${dEnd.toLocaleDateString('en-GB', opt)}`;
    }
    return (dStart || dEnd)!.toLocaleDateString('en-GB', opt);
  };

  // Filter tasks based on Search query and original Priority Filters
  const filterTask = (t: Task) => {
    const statusUpper = (t.status || '').toUpperCase();
    if (
      statusUpper === 'REJECTED' ||
      statusUpper === 'PENDING PM REVIEW' ||
      statusUpper === 'AWAITING CLARIFICATION' ||
      statusUpper === 'APPROVED AWAITING ASSIGNMENT' ||
      statusUpper.includes('AWAITING ASSIGNMENT')
    ) {
      return false;
    }

    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase().trim();
      const code = getTaskCode(t.id, t.project?.name || project?.name, t.projectSequence).toLowerCase();
      const title = (t.title || '').toLowerCase();
      const parentEpic = tasks.find(p => p.id === (t.parentId || t.parentTask?.id));
      const epicTitle = (parentEpic?.title || '').toLowerCase();
      if (!title.includes(q) && !code.includes(q) && !epicTitle.includes(q)) {
        return false;
      }
    }

    const priorityUpper = (t.priority || '').toUpperCase();
    if (activeFilterId === 'high-priority') return priorityUpper === 'HIGH' || priorityUpper === 'URGENT';
    if (activeFilterId === 'medium-priority') return priorityUpper === 'MEDIUM';
    if (activeFilterId === 'low-priority') return priorityUpper === 'LOW';

    return true;
  };

  // Task tag / Epic tag resolver
  const getTaskTag = (task: Task) => {
    if (task.parentId || task.parentTask?.id) {
      const parent = tasks.find(t => t.id === (task.parentId || task.parentTask?.id));
      if (parent) return parent.title;
    }
    if (task.issueType === 'EPIC') return 'Epic';
    if (task.category) return task.category;
    return null;
  };

  // Status counters for sprint header badges
  const getSprintStatusCounts = (sprintTasks: Task[]) => {
    let todo = 0;
    let inProgress = 0;
    let inReview = 0;
    let uat = 0;
    let done = 0;

    sprintTasks.forEach(t => {
      const s = (t.status || '').toLowerCase().replace(/[^a-z0-9]/g, '');
      if (s === 'done' || s === 'completed' || s === 'closed' || s === 'resolved') {
        done++;
      } else if (s.includes('uat')) {
        uat++;
      } else if (s.includes('review') || s.includes('qa') || s.includes('test')) {
        inReview++;
      } else if (s.includes('progress') || s.includes('doing') || s.includes('dev')) {
        inProgress++;
      } else {
        todo++;
      }
    });

    return { todo, inProgress, inReview, uat, done };
  };

  const renderStatusPill = (normStatus: string, compact = false) => {
    const sizeCls = compact ? 'px-2 py-0.5 text-[11px]' : 'px-2.5 py-1 text-[12px] shrink-0 min-w-[102px]';
    if (normStatus === 'done' || normStatus === 'complete') {
      return (
        <span className={`inline-flex items-center gap-1.5 rounded-[6px] font-bold bg-[#EFF3FD] text-[#233D96] ${sizeCls}`}>
          <Check size={12} className="stroke-[3] shrink-0" />
          <span>Done</span>
        </span>
      );
    }
    if (normStatus.includes('uat')) {
      return (
        <span className={`inline-flex items-center gap-1.5 rounded-[6px] font-bold bg-[#A9C3F2] text-[#2A262C] ${sizeCls}`}>
          <span className="w-2 h-2 rotate-45 bg-[#2A262C] inline-block shrink-0" />
          <span>UAT</span>
        </span>
      );
    }
    if (normStatus.includes('review') || normStatus.includes('qa')) {
      return (
        <span className={`inline-flex items-center gap-1.5 rounded-[6px] font-bold bg-[#D1E7FC] text-[#233D96] ${sizeCls}`}>
          <div className="w-3.5 h-3.5 rounded-full border-[2.5px] border-[#233D96] shrink-0" />
          <span>In review</span>
        </span>
      );
    }
    if (normStatus.includes('progress') || normStatus.includes('doing')) {
      return (
        <span className={`inline-flex items-center gap-1.5 rounded-[6px] font-bold bg-[#EFF3FD] text-[#233D96] ${sizeCls}`}>
          <div className="w-3.5 h-3.5 rounded-full border border-[#233D96] relative overflow-hidden shrink-0 flex">
            <span className="w-1/2 h-full bg-[#233D96]" />
          </div>
          <span>In progress</span>
        </span>
      );
    }
    return (
      <span className={`inline-flex items-center gap-1.5 rounded-[6px] font-bold bg-[#F0F2F6] text-[#2A262C] ${sizeCls}`}>
        <div className="w-3.5 h-3.5 rounded-full border-2 border-[#2A262C] shrink-0" />
        <span>To do</span>
      </span>
    );
  };

  const renderPriorityBadge = (priority: string, compact = false) => {
    const minW = compact ? '' : 'shrink-0 min-w-[75px]';
    if (priority === 'high' || priority === 'urgent') {
      return (
        <span className={`inline-flex items-center gap-1 text-[12px] font-semibold text-[#B42318] ${minW}`}>
          <ArrowUp size={13} strokeWidth={2.5} />
          <span>High</span>
        </span>
      );
    }
    if (priority === 'low') {
      return (
        <span className={`inline-flex items-center gap-1 text-[12px] font-semibold text-[#69666D] ${minW}`}>
          <ArrowDown size={13} strokeWidth={2.5} />
          <span>Low</span>
        </span>
      );
    }
    return (
      <span className={`inline-flex items-center gap-1 text-[12px] font-semibold text-[#3E60DA] ${minW}`}>
        <ArrowRight size={13} strokeWidth={2.5} />
        <span>Medium</span>
      </span>
    );
  };

  const renderAssigneeAvatar = (assignee?: Task['assignee']) => (
    <div className="w-6 h-6 shrink-0 flex items-center justify-center">
      {assignee ? (
        <div
          className={`w-6 h-6 rounded-full flex items-center justify-center text-[10px] font-bold uppercase shadow-2xs ${getAvatarClass(
            assignee.name
          )}`}
          title={assignee.name}
        >
          {getUserInitials(assignee.name)}
        </div>
      ) : (
        <span className="text-[#69666D] text-[13px] font-medium">-</span>
      )}
    </div>
  );

  // Render individual task row matching Image 2
  const renderIssueRow = (task: Task) => {
    const isReviewState = ['Pending PM Review', 'Awaiting Clarification', 'Approved Awaiting Assignment', 'Rejected'].includes(task.status || '');
    const taskCode = getTaskCode(task.id, task.project?.name || project?.name, task.projectSequence);
    const tag = getTaskTag(task);

    const normStatus = (task.status || 'To do').toLowerCase().replace(/[^a-z0-9]/g, '');
    const priority = (task.priority || 'Medium').toLowerCase();

    return (
      <div
        key={task.id}
        className={`group border-b border-[#E3E8F3] last:border-b-0 transition-colors ${
          isReviewState ? 'bg-[#F8FAFE]/60 opacity-80 cursor-default' : 'bg-white hover:bg-[#F8FAFE] cursor-pointer'
        }`}
        onClick={() => {
          setActiveTaskId(task.id);
          setIsDetailModalOpen(true);
        }}
        onDragStart={(e) => {
          if (isReviewState) {
            e.preventDefault();
            return;
          }
          e.dataTransfer.setData('taskId', task.id.toString());
        }}
        draggable={!isReviewState}
      >
        {/* Mobile Card Row */}
        <div className="md:hidden px-[14px] py-3 space-y-2">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              <input
                type="checkbox"
                className="w-4 h-4 rounded border-[#E3E8F3] text-[#2F4EB8] focus:ring-0 focus:ring-offset-0 cursor-pointer shrink-0"
                onClick={e => e.stopPropagation()}
              />
              <span className="text-[12px] font-bold text-[#3E60DA] uppercase shrink-0">
                {taskCode}
              </span>
              {tag && (
                <span className="text-[11px] font-semibold text-[#2F4EB8] bg-[#EFF3FD] px-2 py-0.5 rounded-[5px] border border-[#E3E8F3] truncate max-w-[130px]">
                  {tag}
                </span>
              )}
            </div>
            <div className="flex items-center gap-2 shrink-0">
              {task.storyPoints !== undefined && task.storyPoints !== null && (
                <span className="text-[11px] font-semibold text-[#69666D] bg-[#F8FAFE] border border-[#E3E8F3] px-1.5 py-0.5 rounded-[4px]">
                  {task.storyPoints} pts
                </span>
              )}
              {renderAssigneeAvatar(task.assignee)}
            </div>
          </div>

          <div className="text-[13px] font-normal text-[#2A262C] leading-snug line-clamp-2 [overflow-wrap:anywhere] pl-6">
            {task.title}
          </div>

          <div className="flex items-center justify-between gap-2 pl-6 pt-0.5">
            {renderStatusPill(normStatus, true)}
            {renderPriorityBadge(priority, true)}
          </div>
        </div>

        {/* Desktop Single-line Row */}
        <div className="hidden md:flex items-center gap-3 px-4 py-2.5">
          {/* Drag Handle */}
          <div className="text-[#69666D] opacity-0 group-hover:opacity-100 cursor-grab shrink-0 transition-opacity">
            <GripVertical size={14} />
          </div>

          {/* Checkbox */}
          <input
            type="checkbox"
            className="w-4 h-4 rounded border-[#E3E8F3] text-[#2F4EB8] focus:ring-0 focus:ring-offset-0 cursor-pointer"
            onClick={e => e.stopPropagation()}
          />

          {/* Issue Key */}
          <span className="text-[12px] font-bold text-[#3E60DA] hover:underline uppercase shrink-0 min-w-[72px]">
            {taskCode}
          </span>

          {/* Issue Summary */}
          <span className="text-[13px] font-normal text-[#2A262C] truncate flex-1 min-w-[150px]">
            {task.title}
          </span>

          {/* Tag / Epic Badge */}
          {tag && (
            <span className="text-[11px] font-semibold text-[#2F4EB8] bg-[#EFF3FD] px-2.5 py-0.5 rounded-[6px] shrink-0 border border-[#E3E8F3] max-w-[140px] truncate">
              {tag}
            </span>
          )}

          {renderStatusPill(normStatus)}

          {/* Story Points */}
          <span className="text-[12px] font-medium text-[#69666D] w-6 text-center shrink-0">
            {task.storyPoints ?? '-'}
          </span>

          {renderAssigneeAvatar(task.assignee)}

          {renderPriorityBadge(priority)}
        </div>
      </div>
    );
  };

  // Render Sprint Container
  const renderSprintCluster = (sprint: Sprint) => {
    const isCollapsed = collapsedSprints.has(sprint.id);
    const isExpandedIssues = expandedSprintIssues.has(sprint.id);

    const sprintTasksAll = tasks.filter(t => {
      const statusUpper = (t.status || '').toUpperCase();
      if (
        statusUpper === 'REJECTED' ||
        statusUpper === 'PENDING PM REVIEW' ||
        statusUpper === 'AWAITING CLARIFICATION' ||
        statusUpper === 'APPROVED AWAITING ASSIGNMENT' ||
        statusUpper.includes('AWAITING ASSIGNMENT')
      ) return false;
      return (t.sprintId === sprint.id || (t.sprint && t.sprint.id === sprint.id));
    });
    const sprintTasks = sprintTasksAll.filter(filterTask);
    const totalSP = sprintTasksAll.reduce((sum, t) => sum + (t.storyPoints || 0), 0);
    const isActive = sprint.status?.toUpperCase() === 'ACTIVE';
    const dateRangeText = formatDateRange(sprint.startDate, sprint.endDate);
    const statusCounts = getSprintStatusCounts(sprintTasksAll);

    // Limit displayed items to 5 initially if > 5 and not expanded
    const displayedSprintTasks = isExpandedIssues ? sprintTasks : sprintTasks.slice(0, 5);
    const hiddenCount = sprintTasks.length - 5;

    return (
      <div
        key={sprint.id}
        className="mb-8 border border-[#E3E8F3] rounded-[9px] bg-white shadow-2xs overflow-visible transition-all"
        onDragOver={e => e.preventDefault()}
        onDrop={e => {
          const taskId = Number(e.dataTransfer.getData('taskId'));
          moveToSprint(taskId, sprint.id);
        }}
      >
        {/* Sprint Header */}
        <div className="flex flex-wrap items-center justify-between gap-3 px-[14px] sm:px-5 py-[14px] sm:py-3.5 bg-white">
          <div className="flex items-center gap-2 sm:gap-3 flex-wrap min-w-0">
            {/* Collapse toggle */}
            <button
              onClick={() => toggleSprintCollapse(sprint.id)}
              className="text-[#2A262C] hover:text-[#2F4EB8] transition-colors p-0.5"
            >
              {isCollapsed ? <ChevronRight size={16} strokeWidth={2.5} /> : <ChevronDown size={16} strokeWidth={2.5} />}
            </button>

            {/* Title */}
            <h3 className="text-[14px] font-semibold text-[#2A262C] tracking-tight">
              {sprint.name}
            </h3>

            {/* Badge */}
            {isActive ? (
              <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-[6px] text-[11px] font-semibold bg-[#EFF3FD] text-[#2F4EB8] border border-[#E3E8F3]">
                <span className="w-2 h-2 rounded-full bg-[#2F4EB8] inline-block shrink-0" />
                Active
              </span>
            ) : (
              <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-[6px] text-[11px] font-semibold bg-[#F0F2F6] text-[#2A262C]">
                <span className="w-2.5 h-2.5 rounded-full border-2 border-[#2A262C] inline-block shrink-0" />
                Planned
              </span>
            )}

            {/* Date range & Issues count metadata */}
            <span className="text-[12px] text-[#69666D]">
              {dateRangeText ? `${dateRangeText} · ` : ''}{sprintTasksAll.length} {sprintTasksAll.length === 1 ? 'issue' : 'issues'}
              {isActive && totalSP > 0 ? ` · ${totalSP} points` : ''}
            </span>

            {/* Status breakdown pills for active sprint */}
            {isActive && sprintTasksAll.length > 0 && (
              <div className="flex items-center gap-1.5 ml-1">
                {statusCounts.done > 0 && (
                  <span className="px-2 py-0.5 text-[11px] font-bold rounded-full bg-[#EFF3FD] text-[#233D96]">
                    {statusCounts.done}
                  </span>
                )}
                {statusCounts.inProgress > 0 && (
                  <span className="px-2 py-0.5 text-[11px] font-bold rounded-full bg-[#EFF3FD] text-[#2F4EB8]">
                    {statusCounts.inProgress}
                  </span>
                )}
                {statusCounts.todo > 0 && (
                  <span className="px-2 py-0.5 text-[11px] font-bold rounded-full bg-[#F0F2F6] text-[#69666D]">
                    {statusCounts.todo}
                  </span>
                )}
              </div>
            )}
          </div>

          {/* Action buttons on the right */}
          <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto">
            {isActive ? (
              <>
                <button
                  onClick={() => {
                    setEditingAction('DATES');
                    setEditingSprintId(sprint.id);
                    setEditSprintData({
                      name: sprint.name || '',
                      startDate: sprint.startDate || '',
                      endDate: sprint.endDate || ''
                    });
                  }}
                  className="text-[12px] font-semibold text-[#2F4EB8] hover:text-[#233D96] px-2 sm:px-2.5 py-1.5 rounded-[5px] hover:bg-[#F8FAFE] transition-colors flex items-center gap-1 whitespace-nowrap"
                >
                  <Clock size={12} />
                  <span>{dateRangeText || 'Add dates'}</span>
                </button>

                {isManagerOrAdmin && (
                  <button
                    onClick={() => {
                      setEditingAction('EDIT');
                      setEditingSprintId(sprint.id);
                      setEditSprintData({
                        name: sprint.name || '',
                        startDate: sprint.startDate || '',
                        endDate: sprint.endDate || ''
                      });
                    }}
                    className="text-[12px] font-semibold text-[#2A262C] bg-white border border-[#E3E8F3] hover:bg-[#F8FAFE] px-3 py-1.5 rounded-[5px] shadow-2xs transition-colors whitespace-nowrap"
                  >
                    Edit sprint
                  </button>
                )}

                <button
                  onClick={() => navigate(`/dashboard/sprint-board/${projectId}`)}
                  className="bg-[#233D96] hover:bg-[#2F4EB8] text-white text-[12px] font-semibold px-3 sm:px-3.5 py-1.5 rounded-[5px] shadow-xs transition-colors whitespace-nowrap"
                >
                  View board
                </button>
              </>
            ) : (
              <button
                onClick={() => startCycle(sprint.id, (sprint.name || '').toLowerCase().includes('kanban'))}
                className="bg-white hover:bg-[#F8FAFE] border border-[#E3E8F3] hover:border-[#2F4EB8] text-[#2F4EB8] text-[12px] font-semibold px-3 sm:px-3.5 py-1.5 rounded-[5px] shadow-2xs transition-colors whitespace-nowrap"
              >
                {(sprint.name || '').toLowerCase().includes('kanban') ? 'Start kanban' : 'Start sprint'}
              </button>
            )}

            {/* Menu Options */}
            <div className="relative ml-auto sm:ml-0 shrink-0">
              <button
                onClick={(e) => {
                  e.stopPropagation();
                  setOpenSprintMenuId(openSprintMenuId === sprint.id ? null : sprint.id);
                }}
                className="p-1.5 hover:bg-[#F8FAFE] rounded text-[#69666D] hover:text-[#2A262C] transition-colors"
              >
                <MoreHorizontal size={16} />
              </button>
              {openSprintMenuId === sprint.id && (
                <div className="absolute right-0 top-full mt-1 w-44 bg-white border border-[#E3E8F3] rounded-[9px] shadow-xl py-1 z-50 animate-in fade-in zoom-in-95 duration-100">
                  {isManagerOrAdmin && (
                    <button
                      onClick={() => {
                        setEditingAction('EDIT');
                        setEditingSprintId(sprint.id);
                        setEditSprintData({
                          name: sprint.name || '',
                          startDate: sprint.startDate || '',
                          endDate: sprint.endDate || ''
                        });
                        setOpenSprintMenuId(null);
                      }}
                      className="w-full text-left px-4 py-2 text-xs text-[#2A262C] flex items-center gap-2 hover:bg-[#F8FAFE] transition-colors"
                    >
                      <Edit2 size={13} /> Edit sprint
                    </button>
                  )}
                  <button
                    onClick={() => {
                      setEditingAction('DATES');
                      setEditingSprintId(sprint.id);
                      setEditSprintData({
                        name: sprint.name || '',
                        startDate: sprint.startDate || '',
                        endDate: sprint.endDate || ''
                      });
                      setOpenSprintMenuId(null);
                    }}
                    className="w-full text-left px-4 py-2 text-xs text-[#2A262C] flex items-center gap-2 hover:bg-[#F8FAFE] transition-colors"
                  >
                    <Clock size={13} /> Edit dates
                  </button>
                  <button
                    onClick={() => deleteSprint(sprint.id)}
                    className="w-full text-left px-4 py-2 text-xs text-[#B42318] flex items-center gap-2 hover:bg-red-50 transition-colors border-t border-[#E3E8F3]"
                  >
                    <Trash2 size={13} /> Delete cycle
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Sprint Body */}
        {!isCollapsed && (
          <div>
            {sprintTasks.length > 0 ? (
              <div className="border-t border-[#E3E8F3]">
                {displayedSprintTasks.map(renderIssueRow)}
                {hiddenCount > 0 && !isExpandedIssues && (
                  <button
                    onClick={() => toggleExpandSprintIssues(sprint.id)}
                    className="w-full py-2.5 px-5 text-left text-xs font-semibold text-[#69666D] hover:text-[#3E60DA] border-t border-[#E3E8F3] bg-[#F8FAFE] transition-colors"
                  >
                    {hiddenCount} more issues in this sprint · <span className="underline">Show all</span>
                  </button>
                )}
                {isExpandedIssues && hiddenCount > 0 && (
                  <button
                    onClick={() => toggleExpandSprintIssues(sprint.id)}
                    className="w-full py-2.5 px-5 text-left text-xs font-semibold text-[#69666D] hover:text-[#3E60DA] border-t border-[#E3E8F3] bg-[#F8FAFE] transition-colors"
                  >
                    Show less
                  </button>
                )}
              </div>
            ) : (
              <div className="px-4 pb-3.5 pt-0.5">
                <div
                  style={{ border: '1.5px dashed #5785E0', backgroundColor: '#EFF3FD' }}
                  className="py-3 px-4 rounded-[5px] text-center text-[13px] font-medium text-[#2F4EB8] hover:bg-[#EFF3FD]/80 cursor-pointer transition-colors flex items-center justify-center gap-2 min-h-[46px]"
                  onClick={() => {
                    setSelectedSprintId(sprint.id);
                    setCreateModalType('TASK');
                    setIsCreateModalOpen(true);
                  }}
                >
                  <Plus size={15} strokeWidth={2.2} className="text-[#2F4EB8] shrink-0" />
                  <span>Drag tasks from the backlog to plan {sprint.name}.</span>
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    );
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center min-h-[60vh] bg-white">
        <div className="w-8 h-8 border-3 border-[#2563EB] border-t-transparent rounded-full animate-spin"></div>
      </div>
    );
  }

  if (project?.projectType === 'KANBAN') {
    return (
      <div className="flex flex-col items-center justify-center h-full bg-white p-20 text-center">
        <Layout size={64} className="text-[#2563EB] mb-6 opacity-20" />
        <h2 className="text-[22px] font-semibold text-[#2A262C] mb-2">Backlog Restricted</h2>
        <p className="text-[#64748B] mb-8 max-w-md">Kanban projects use a continuous flow model. Please use the board to manage your work.</p>
        <Link to={`/dashboard/project/${projectId}`} className="bg-[#2563EB] text-white px-5 py-2.5 rounded-lg text-sm font-semibold hover:bg-[#1D4ED8] transition-colors">
          Go to Board
        </Link>
      </div>
    );
  }

  const backlogTasksAll = tasks.filter(task => {
    const statusUpper = (task.status || '').toUpperCase();
    if (
      statusUpper === 'REJECTED' ||
      statusUpper === 'PENDING PM REVIEW' ||
      statusUpper === 'AWAITING CLARIFICATION' ||
      statusUpper === 'APPROVED AWAITING ASSIGNMENT' ||
      statusUpper.includes('AWAITING ASSIGNMENT')
    ) return false;
    return !task.sprintId && (!task.sprint || !task.sprint.id);
  });
  const backlogTasks = backlogTasksAll.filter(filterTask);
  const backlogTotalSP = backlogTasksAll.reduce((sum, t) => sum + (t.storyPoints || 0), 0);

  return (
    <div className="flex flex-col min-h-full md:h-full bg-white font-sans text-sm md:overflow-y-auto custom-scrollbar-wide">
      <div className="p-[16px] md:p-8 max-w-[1600px] w-full mx-auto">
        {/* Breadcrumb */}
        <div className="flex items-center gap-2 text-[13px] text-[#69666D] mb-2 flex-wrap">
          <Link to="/dashboard/projects" className="hover:text-[#2A262C] hover:underline transition-colors truncate max-w-[180px] sm:max-w-none">
            {project?.name || 'Projects'}
          </Link>
          <span className="text-[#E3E8F3]">/</span>
          <span className="text-[#2A262C] font-medium">Backlog</span>
        </div>

        {/* Small Uppercase Eyebrow */}
        <div className="flex items-center gap-2 mb-2">
          <span className="w-2 h-2 rounded-[1px] bg-[#3E60DA] inline-block shrink-0"></span>
          <span className="text-[11px] font-bold text-[#2A262C] uppercase tracking-[1.4px]">
            BACKLOG AND SPRINT PLANNING
          </span>
        </div>

        {/* Main Title & Action Buttons Header Row */}
        <div className="flex flex-wrap items-center justify-between gap-4 mb-6">
          <h1 className="text-[26px] sm:text-3xl md:text-[32px] font-medium text-[#2A262C] tracking-tight">
            Plan the next sprint, <span className="text-[#3E60DA]">one drag at a time.</span>
          </h1>

          <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto">
            <button
              onClick={() => {
                setSelectedSprintId(null);
                setCreateModalType('EPIC');
                setIsCreateModalOpen(true);
              }}
              className="bg-white border border-[#E3E8F3] hover:bg-[#F8FAFE] text-[#2A262C] text-[13px] font-semibold px-3 sm:px-4 py-2 rounded-[5px] transition-colors shadow-2xs whitespace-nowrap flex-1 sm:flex-initial text-center"
            >
              Create epic
            </button>

            {isManagerOrAdmin && (
              <button
                onClick={handleCreateSprint}
                className="bg-white border border-[#E3E8F3] hover:bg-[#F8FAFE] text-[#2A262C] text-[13px] font-semibold px-3 sm:px-4 py-2 rounded-[5px] transition-colors shadow-2xs whitespace-nowrap flex-1 sm:flex-initial text-center"
              >
                Create sprint
              </button>
            )}

            <button
              onClick={() => {
                setSelectedSprintId(null);
                setCreateModalType('TASK');
                setIsCreateModalOpen(true);
              }}
              className="bg-[#2F4EB8] hover:bg-[#233D96] text-white text-[13px] font-semibold px-3.5 sm:px-4 py-2 rounded-[5px] transition-colors flex items-center justify-center gap-1.5 shadow-xs whitespace-nowrap flex-1 sm:flex-initial"
            >
              <Plus size={16} /> Create task
            </button>

            {/* More Menu for project settings */}
            <div className="relative shrink-0">
              <button
                onClick={(e) => {
                  e.stopPropagation();
                  setShowHeaderMenu(!showHeaderMenu);
                }}
                className={`p-2 rounded-[5px] hover:bg-[#F8FAFE] text-[#69666D] transition-colors ${
                  showHeaderMenu ? 'bg-[#EFF3FD] text-[#2F4EB8]' : ''
                }`}
              >
                <MoreHorizontal size={18} />
              </button>
              {showHeaderMenu && (
                <div className="absolute right-0 mt-2 w-56 bg-white border border-[#E3E8F3] rounded-[9px] shadow-2xl py-2 z-[100] animate-in fade-in zoom-in-95 duration-150">
                  <div className="px-4 py-1.5 border-b border-[#E3E8F3] mb-1">
                    <p className="text-[10px] font-bold text-[#69666D] uppercase tracking-widest">Project Actions</p>
                  </div>
                  {isLead && (
                    <button
                      onClick={() => {
                        setIsBoardSettingsOpen(true);
                        setShowHeaderMenu(false);
                      }}
                      className="w-full text-left px-4 py-2 text-sm text-[#2A262C] hover:bg-[#F8FAFE] flex items-center gap-2.5"
                    >
                      <Settings size={14} className="text-[#69666D]" /> Board settings
                    </button>
                  )}
                  {isLead && (
                    <button
                      onClick={() => {
                        setEditProjectData({
                          name: project?.name || '',
                          description: project?.description || '',
                          deadline: project?.deadline || ''
                        });
                        setIsEditProjectModalOpen(true);
                        setShowHeaderMenu(false);
                      }}
                      className="w-full text-left px-4 py-2 text-sm text-[#2A262C] hover:bg-[#F8FAFE] flex items-center gap-2.5"
                    >
                      <Edit2 size={14} className="text-[#69666D]" /> Edit project
                    </button>
                  )}
                  <button
                    onClick={() => navigate(`/dashboard/project/${projectId}`)}
                    className="w-full text-left px-4 py-2 text-sm text-[#2A262C] hover:bg-[#F8FAFE] flex items-center gap-2.5"
                  >
                    <Layout size={14} className="text-[#69666D]" /> View workflow
                  </button>
                  {isLead && (
                    <>
                      <div className="my-1 border-t border-[#E3E8F3]" />
                      <button
                        onClick={handleDeleteProject}
                        className="w-full text-left px-4 py-2 text-sm text-[#B42318] hover:bg-red-50 flex items-center gap-2.5 font-medium"
                      >
                        <Trash2 size={14} /> Move to trash
                      </button>
                    </>
                  )}
                </div>
              )}
            </div>
          </div>
        </div>


        {/* Sprint Clusters (Active first, then Planned) */}
        {sprints
          .filter(s => s.status?.toUpperCase() !== 'COMPLETED')
          .sort((a, b) => (a.status?.toUpperCase() === 'ACTIVE' ? -1 : 1))
          .map(renderSprintCluster)}

        {/* Backlog Section */}
        <div
          className="mt-6 border border-[#E3E8F3] rounded-[9px] bg-white shadow-2xs overflow-hidden transition-all"
          onDragOver={e => e.preventDefault()}
          onDrop={e => {
            const taskId = Number(e.dataTransfer.getData('taskId'));
            moveToSprint(taskId, null);
          }}
        >
          {/* Backlog Header */}
          <div className="flex flex-wrap items-center justify-between gap-2.5 px-[14px] sm:px-5 py-[14px] sm:py-3.5 bg-white">
            <div className="flex items-center gap-2 sm:gap-3 flex-wrap min-w-0">
              <button
                onClick={() => setCollapsedBacklog(!collapsedBacklog)}
                className="text-[#2A262C] hover:text-[#2F4EB8] transition-colors p-0.5"
              >
                {collapsedBacklog ? <ChevronRight size={16} strokeWidth={2.5} /> : <ChevronDown size={16} strokeWidth={2.5} />}
              </button>
              <h3 className="text-[14px] font-semibold text-[#2A262C] tracking-tight">
                Backlog
              </h3>
              <span className="text-[12px] text-[#69666D]">
                {backlogTasksAll.length} {backlogTasksAll.length === 1 ? 'issue' : 'issues'} · {backlogTotalSP} points
              </span>
            </div>

            <button
              onClick={() => {
                setSelectedSprintId(null);
                setCreateModalType('TASK');
                setIsCreateModalOpen(true);
              }}
              className="text-[12px] font-semibold text-[#2F4EB8] bg-white border border-[#E3E8F3] hover:border-[#2F4EB8] hover:bg-[#F8FAFE] px-3 sm:px-3.5 py-1.5 rounded-[5px] shadow-2xs transition-colors whitespace-nowrap shrink-0"
            >
              + Create task
            </button>
          </div>

          {/* Backlog Items List */}
          {!collapsedBacklog && (
            <div>
              {backlogTasks.length > 0 ? (
                <div className="border-t border-[#E3E8F3]">
                  {backlogTasks.map(renderIssueRow)}
                </div>
              ) : (
                <div className="px-4 pb-3.5 pt-0.5">
                  <div
                    style={{ border: '1.5px dashed #5785E0', backgroundColor: '#EFF3FD' }}
                    className="py-3 px-4 rounded-[5px] text-center text-[13px] font-medium text-[#2F4EB8] hover:bg-[#EFF3FD]/80 cursor-pointer transition-colors flex items-center justify-center gap-2 min-h-[46px]"
                    onClick={() => {
                      setSelectedSprintId(null);
                      setCreateModalType('TASK');
                      setIsCreateModalOpen(true);
                    }}
                  >
                    <Plus size={15} strokeWidth={2.2} className="text-[#2F4EB8] shrink-0" />
                    <span>Drag tasks here or click to create a backlog task.</span>
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      </div>

      {/* Edit Sprint / Dates Modal */}
      {editingSprintId && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center bg-[#2A262C]/40 backdrop-blur-xs p-[12px] sm:p-4" onClick={() => setEditingSprintId(null)}>
          <div className="bg-white rounded-[11px] shadow-2xl w-full max-w-[420px] p-[18px] sm:p-6 border border-[#E3E8F3]" onClick={e => e.stopPropagation()}>
            <h3 className="text-base font-semibold text-[#2A262C] mb-5">
              {editingAction === 'DATES' ? 'Set Sprint Lifecycle Dates' : 'Edit Sprint Configuration'}
            </h3>
            <div className="space-y-4">
              {editingAction === 'EDIT' && (
                <div>
                  <label className="block text-xs font-bold text-[#69666D] mb-1">Sprint name *</label>
                  <input
                    type="text"
                    value={editSprintData.name}
                    onChange={e => setEditSprintData({ ...editSprintData, name: e.target.value })}
                    className="w-full px-3 py-2 text-sm border border-[#E3E8F3] rounded-lg focus:border-[#3E60DA] focus:outline-none text-[#2A262C]"
                  />
                </div>
              )}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-[#69666D] mb-1">Start date</label>
                  <input
                    type="date"
                    value={editSprintData.startDate}
                    onChange={e => setEditSprintData({ ...editSprintData, startDate: e.target.value })}
                    className="w-full px-3 py-2 text-sm border border-[#E3E8F3] rounded-lg focus:border-[#3E60DA] focus:outline-none text-[#2A262C]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-[#69666D] mb-1">End date</label>
                  <input
                    type="date"
                    value={editSprintData.endDate}
                    onChange={e => setEditSprintData({ ...editSprintData, endDate: e.target.value })}
                    className="w-full px-3 py-2 text-sm border border-[#E3E8F3] rounded-lg focus:border-[#3E60DA] focus:outline-none text-[#2A262C]"
                  />
                </div>
              </div>
            </div>
            <div className="flex justify-end gap-2 mt-6">
              <button
                onClick={() => setEditingSprintId(null)}
                className="px-4 py-2 text-sm font-semibold text-[#69666D] hover:bg-[#F8FAFE] rounded-lg transition-colors cursor-pointer"
              >
                Cancel
              </button>
              <button
                onClick={handleEditSprintSubmit}
                className="bg-[#2F4EB8] hover:bg-[#233D96] text-white px-5 py-2 text-sm font-semibold rounded-lg shadow-xs transition-colors cursor-pointer"
              >
                Save
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Create Issue Modal */}
      <CreateIssueModal
        isOpen={isCreateModalOpen}
        onClose={() => setIsCreateModalOpen(false)}
        projectId={Number(projectId)}
        initialSprintId={selectedSprintId}
        initialStatus={selectedSprintId ? 'To Do' : 'Backlog'}
        initialIssueType={createModalType}
        onSuccess={(task, shouldView) => {
          fetchData();
          if (shouldView) {
            setActiveTaskId(task.id);
            setIsDetailModalOpen(true);
          }
        }}
      />

      {/* Task Detail Modal */}
      {isDetailModalOpen && activeTaskId && (
        <TaskDetailModal
          taskId={activeTaskId}
          projectId={Number(projectId)}
          initialTask={tasks.find(t => t.id === activeTaskId) || null}
          initialUsers={allUsers}
          initialSprints={sprints}
          initialAllTasks={tasks}
          isOpen={isDetailModalOpen}
          onClose={() => setIsDetailModalOpen(false)}
          onUpdate={fetchData}
          onDelete={fetchData}
        />
      )}

      {/* Team Members Modal */}
      {isTeamModalOpen && project && (
        <TeamMembersModal
          isOpen={isTeamModalOpen}
          onClose={() => setIsTeamModalOpen(false)}
          members={project.teamMembers || []}
          projectName={project.name}
        />
      )}

      {/* Edit Project Modal */}
      {isEditProjectModalOpen && (
        <div className="fixed inset-0 bg-[#2A262C]/40 backdrop-blur-xs flex items-center justify-center z-[2000] p-4">
          <div className="bg-white rounded-[11px] max-w-md w-full shadow-2xl overflow-hidden animate-in fade-in zoom-in-95 duration-200 border border-[#E3E8F3]">
            <div className="px-6 py-4 border-b border-[#E3E8F3] flex items-center justify-between">
              <h2 className="text-lg font-semibold text-[#2A262C]">Edit Project</h2>
              <button onClick={() => setIsEditProjectModalOpen(false)} className="p-1 hover:bg-[#F8FAFE] rounded text-[#69666D] transition-colors cursor-pointer">
                <X size={18} />
              </button>
            </div>
            <form onSubmit={handleEditProjectSubmit} className="p-6 space-y-4">
              <div className="space-y-1">
                <div className="flex items-center justify-between">
                  <label className="text-xs font-bold text-[#69666D]">Project name</label>
                  <span className="text-[11px] text-[#69666D] font-medium">
                    {(editProjectData.name || '').length}/80
                  </span>
                </div>
                <input
                  type="text"
                  maxLength={80}
                  className="w-full bg-white border border-[#E3E8F3] focus:border-[#3E60DA] rounded-[4px] py-2 px-3 text-sm outline-none transition-all text-[#2A262C]"
                  value={editProjectData.name}
                  onChange={e => setEditProjectData({ ...editProjectData, name: e.target.value.slice(0, 80) })}
                  required
                />
              </div>
              <div className="space-y-1">
                <label className="text-xs font-bold text-[#69666D]">Description</label>
                <textarea
                  className="w-full bg-white border border-[#E3E8F3] focus:border-[#3E60DA] rounded-[4px] py-2 px-3 text-sm outline-none transition-all h-24 resize-none text-[#2A262C]"
                  value={editProjectData.description}
                  onChange={e => setEditProjectData({ ...editProjectData, description: e.target.value })}
                />
              </div>
              <div className="space-y-1">
                <label className="text-xs font-bold text-[#69666D]">Target Deadline</label>
                <input
                  type="date"
                  className="w-full bg-white border border-[#E3E8F3] focus:border-[#3E60DA] rounded-[4px] py-2 px-3 text-sm outline-none transition-all text-[#2A262C]"
                  value={editProjectData.deadline}
                  onChange={e => setEditProjectData({ ...editProjectData, deadline: e.target.value })}
                />
              </div>
              <div className="flex items-center justify-end gap-2 pt-4 border-t border-[#E3E8F3]">
                <button
                  type="button"
                  onClick={() => setIsEditProjectModalOpen(false)}
                  className="px-4 py-2 text-sm font-semibold text-[#69666D] hover:bg-[#F8FAFE] rounded-[5px] transition-colors cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="bg-[#2F4EB8] text-white px-5 py-2 rounded-[5px] text-sm font-semibold hover:bg-[#233D96] transition-all shadow-xs cursor-pointer"
                >
                  Save Changes
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Board Settings Modal */}
      {isBoardSettingsOpen && (
        <div className="fixed inset-0 bg-[#2A262C]/40 backdrop-blur-xs flex items-center justify-center z-[2000] p-[12px] sm:p-4">
          <div className="bg-white rounded-[11px] max-w-2xl w-full shadow-2xl overflow-hidden animate-in fade-in zoom-in-95 duration-200 border border-[#E3E8F3]">
            <div className="px-[16px] sm:px-6 py-[14px] sm:py-4 border-b border-[#E3E8F3] flex items-center justify-between bg-[#F8FAFE]">
              <div className="flex items-center gap-3 min-w-0">
                <Settings size={20} className="text-[#2F4EB8] shrink-0" />
                <h2 className="text-base font-semibold text-[#2A262C] truncate">Board Settings & Access</h2>
              </div>
              <button onClick={() => setIsBoardSettingsOpen(false)} className="p-1 hover:bg-[#F8FAFE] rounded text-[#69666D] transition-colors cursor-pointer shrink-0">
                <X size={18} />
              </button>
            </div>
            <div className="p-[16px] sm:p-6 overflow-y-auto max-h-[70vh] custom-scrollbar-wide">
              <div className="mb-6">
                <h3 className="text-[11px] font-bold text-[#69666D] uppercase tracking-[1.2px] mb-3 flex items-center gap-2">
                  <Users size={14} /> Team Access Management
                </h3>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  {allUsers.filter(u => u.id !== project?.createdBy?.id).map(u => {
                    const isMember = project?.teamMembers?.some((m) => m.id === u.id);
                    return (
                      <button
                        key={u.id}
                        onClick={() => toggleMember(u.id)}
                        className={`flex items-center justify-between p-3 rounded-lg border transition-all text-left cursor-pointer ${
                          isMember
                            ? 'border-[#3E60DA] bg-[#EFF3FD]'
                            : 'border-[#E3E8F3] bg-white hover:border-[#69666D]'
                        }`}
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          <div className={`w-7 h-7 rounded-full flex items-center justify-center text-[10px] font-bold text-white uppercase shrink-0 ${
                            isMember ? 'bg-[#2F4EB8]' : 'bg-[#69666D]'
                          }`}>
                            {u.name.charAt(0)}
                          </div>
                          <div className="truncate">
                            <p className={`text-xs font-bold truncate ${isMember ? 'text-[#2F4EB8]' : 'text-[#2A262C]'}`}>
                              {u.name}
                            </p>
                            <p className="text-[10px] text-[#69666D] truncate">{u.role}</p>
                          </div>
                        </div>
                        {isMember ? (
                          <CheckCircle size={16} className="text-[#2F4EB8] shrink-0" />
                        ) : (
                          <Plus size={14} className="text-[#69666D] shrink-0" />
                        )}
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
            <div className="px-6 py-3.5 bg-[#F8FAFE] border-t border-[#E3E8F3] flex justify-end">
              <button
                onClick={() => setIsBoardSettingsOpen(false)}
                className="bg-[#2F4EB8] text-white px-5 py-2 rounded-lg text-sm font-semibold hover:bg-[#233D96] transition-all shadow-xs cursor-pointer"
              >
                Done
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default Backlog;
