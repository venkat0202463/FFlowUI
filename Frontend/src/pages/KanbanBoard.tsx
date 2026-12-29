import { useEffect, useState, useRef, useMemo } from 'react';
import { useParams, useNavigate, Link, useSearchParams } from 'react-router-dom';
import {
  Plus,
  Layout,
  Edit2,
  Trash2,
  ChevronRight,
  MoreHorizontal,
  Settings,
  X,
  Users,
  CheckCircle,
  Bug,
  Bookmark,
  CheckSquare,
  Zap,
  ExternalLink,
  Target,
  CalendarDays,
  Download,
  ArrowUp,
  ArrowDown,
  ArrowRight,
  Search
} from 'lucide-react';
import api from '../services/api';
import type { Task, BoardColumn, Sprint } from '../types';
import { useNotifications } from '../context/NotificationContext';
import { useAuth } from '../context/AuthContext';
import TaskDetailModal from '../components/TaskDetailModal';
import { getTaskCode } from '../services/projectUtils';
import CreateIssueModal from '../components/CreateIssueModal';
import TeamMembersModal from '../components/TeamMembersModal';
import { getAvatarStyle, getInitials } from '../services/avatarUtils';

const KanbanBoard = () => {
  const { id: projectId } = useParams<{ id: string }>();
  const { addNotification } = useNotifications();
  const { user } = useAuth();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const selectedIssueId = searchParams.get('selectedIssue');

  const datePickerRef = useRef<HTMLInputElement>(null);
  const boardScrollRef = useRef<HTMLDivElement>(null);
  const [isPanning, setIsPanning] = useState(false);
  const panStartXRef = useRef(0);
  const panScrollLeftRef = useRef(0);

  useEffect(() => {
    if (selectedIssueId) {
      setActiveTaskId(Number(selectedIssueId));
      setIsDetailModalOpen(true);
    }
  }, [selectedIssueId]);

  const [tasks, setTasks] = useState<Task[]>([]);
  const [columns, setColumns] = useState<BoardColumn[]>([]);
  const [sprints, setSprints] = useState<Sprint[]>([]);
  const [project, setProject] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [showActiveSprintOnly] = useState(false);
  const [dragOverColumn, setDragOverColumn] = useState<number | null>(null);
  const [draggingColumnId, setDraggingColumnId] = useState<number | null>(null);

  const [isDetailModalOpen, setIsDetailModalOpen] = useState(false);
  const [activeTaskId, setActiveTaskId] = useState<number | null>(null);

  const [editingColumnId, setEditingColumnId] = useState<number | null>(null);
  const [editColumnName, setEditColumnName] = useState('');

  const [isIssueModalOpen, setIsIssueModalOpen] = useState(false);
  const [isAddingColumn, setIsAddingColumn] = useState(false);
  const [newColumnName, setNewColumnName] = useState('');
  const [issueModalStatus, setIssueModalStatus] = useState<{ status: string, columnId: number } | null>(null);
  const [isTeamModalOpen, setIsTeamModalOpen] = useState(false);
  const [groupBy, setGroupBy] = useState<'none' | 'assignee'>('none');
  const [expandedUsers, setExpandedUsers] = useState<Set<number>>(new Set());
  const [dateFilterStart, setDateFilterStart] = useState('');
  const [dateFilterEnd, setDateFilterEnd] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  const [isDateDropdownOpen, setIsDateDropdownOpen] = useState(false);
  const dateDropdownRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (dateDropdownRef.current && !dateDropdownRef.current.contains(event.target as Node)) {
        setIsDateDropdownOpen(false);
      }
    };
    if (isDateDropdownOpen) {
      document.addEventListener('mousedown', handleClickOutside);
    }
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
    };
  }, [isDateDropdownOpen]);

  // Project Settings & Actions State
  const [showHeaderMenu, setShowHeaderMenu] = useState(false);
  const [isEditProjectModalOpen, setIsEditProjectModalOpen] = useState(false);
  const [isBoardSettingsOpen, setIsBoardSettingsOpen] = useState(false);
  const [editProjectData, setEditProjectData] = useState({ name: '', description: '', deadline: '' });
  const [allUsers, setAllUsers] = useState<any[]>([]);

  const isLead = user?.role === 'ADMIN' || user?.role === 'MANAGER' || (project && user && project.createdBy?.id === user.id);
  const isManager = isLead; // Map existing check to isLead
  const normalizeStatus = (status?: string, colNames: string[] = []) => {
    if (!status) return colNames[0] || 'To Do';

    const upperStatus = status.trim().toUpperCase();
    const reviewStatuses = ['PENDING PM REVIEW', 'AWAITING CLARIFICATION', 'APPROVED AWAITING ASSIGNMENT', 'REJECTED'];
    if (reviewStatuses.some(rs => upperStatus === rs || upperStatus.includes(rs))) {
      return '';
    }

    // Match by exact name first, then normalized
    const exactMatch = colNames.find(c => c === status);
    if (exactMatch) return exactMatch;

    const normalized = status.trim().toLowerCase().replace(/[^a-z0-9]/g, '');
    const normalizedMatch = colNames.find(c => c.trim().toLowerCase().replace(/[^a-z0-9]/g, '') === normalized);
    return normalizedMatch || status;
  };

  const getAssigneeStyle = (assignee?: { id?: number; name?: string; role?: string } | null) => {
    return getAvatarStyle(assignee?.name, (assignee as any)?.role);
  };

  useEffect(() => {
    fetchData();
    const handleClickOutside = () => {
      setShowHeaderMenu(false);
    };
    window.addEventListener('click', handleClickOutside);
    return () => window.removeEventListener('click', handleClickOutside);
  }, [projectId]);

  const fetchData = async () => {
    if (!projectId || projectId === 'undefined') return;
    try {
      const [tasksRes, sprintsRes, colRes, projRes, usersRes] = await Promise.all([
        api.get(`/tasks?projectId=${projectId}`),
        api.get(`/projects/${projectId}/sprints`),
        api.get(`/columns?projectId=${projectId}`),
        api.get(`/projects/${projectId}`),
        api.get('/auth/users')
      ]);
      const filteredTasks = (tasksRes.data || []).filter((t: any) => {
        const upper = (t.status || '').trim().toUpperCase();
        return (
          upper !== 'PENDING PM REVIEW' &&
          upper !== 'AWAITING CLARIFICATION' &&
          upper !== 'REJECTED' &&
          upper !== 'APPROVED AWAITING ASSIGNMENT' &&
          !upper.includes('AWAITING ASSIGNMENT')
        );
      });
      setTasks(filteredTasks);
      setSprints(sprintsRes.data);
      setProject(projRes.data);
      if (colRes.data?.length > 0) {
        setColumns(colRes.data);
      } else {
        // Self-heal: Initialize missing columns in DB
        const defaults = (projRes.data?.projectType || '').toUpperCase() === 'SCRUM' ? ['To Do', 'In Progress', 'Done', 'UAT'] : ['To Do', 'In Progress', 'In Review', 'Done', 'UAT'];
        await Promise.all(defaults.map((name, index) =>
          api.post('/columns', { projectId: Number(projectId), name, orderIndex: index })
        ));
        const refreshedCols = await api.get(`/columns?projectId=${projectId}`);
        setColumns(refreshedCols.data);
      }
      setAllUsers(usersRes.data || []);
    } catch (err) {
      console.error(err);
      addNotification('Error', 'Sync Failure', 'error');
    } finally {
      setLoading(false);
    }
  };

  const handleDeleteProject = async () => {
    if (!window.confirm(`Are you sure you want to delete "${project?.name}"? This action cannot be undone.`)) return;
    try {
      await api.delete(`/projects/${projectId}`);
      addNotification('Success', 'Project deleted successfully', 'success');
      navigate('/dashboard/projects');
    } catch (err) {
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
    } catch (err) {
      addNotification('Error', 'Failed to update project', 'error');
    }
  };

  const toggleMember = async (userId: number) => {
    try {
      const isMember = project?.teamMembers?.some((m: any) => m.id === userId);
      if (!project) return;
      const updatedMembers = isMember
        ? (project.teamMembers || []).filter((m: any) => m.id !== userId)
        : [...(project.teamMembers || []), allUsers.find(u => u.id === userId)];

      await api.put(`/projects/${projectId}`, {
        ...project,
        teamMembers: updatedMembers
      });
      fetchData();
      addNotification('Project Updated', isMember ? 'Member removed' : 'Member added', 'success');
    } catch (err) {
      addNotification('Error', 'Failed to update members', 'error');
    }
  };
  const toggleUserExpansion = (userId: number) => {
    const newExpanded = new Set(expandedUsers);
    if (newExpanded.has(userId)) newExpanded.delete(userId);
    else newExpanded.add(userId);
    setExpandedUsers(newExpanded);
  };

  const getAllMembers = () => {
    const members = [...(project?.teamMembers || [])];
    if (project?.createdBy && !members.some(m => m.id === project.createdBy.id)) {
      members.push(project.createdBy);
    }
    return members;
  };

  useEffect(() => {
    if (!loading && project && project.projectType?.toUpperCase() === 'SCRUM') {
      navigate(`/dashboard/sprint-board/${projectId}`);
    }
  }, [loading, project, projectId, navigate]);

  const handleUpdateTaskStatus = async (taskId: number, newStatus: string) => {
    const task = tasks.find(t => t.id === taskId);
    if (!task) return;
    if (task.status?.toUpperCase() === 'DONE') {
      addNotification('Locked', 'This task is completed and cannot be moved out of Done.', 'warning');
      return;
    }
    if (['Pending PM Review', 'Awaiting Clarification', 'Rejected'].includes(task.status || '')) {
      addNotification('Locked', 'This task is in the PM review phase and cannot be moved.', 'warning');
      return;
    }
    // Optimistic update
    setTasks(prev => prev.map(t => t.id === taskId ? { ...t, status: newStatus } : t));
    try {
      const sprintId = (task as any).sprintId ?? (task as any).sprint?.id ?? null;
      const assigneeId = (task as any).assigneeId ?? (task as any).assignee?.id ?? null;
      const parentId = (task as any).parentId ?? (task as any).parentTask?.id ?? null;
      await api.put(`/tasks/${taskId}`, {
        task: {
          title: task.title,
          description: task.description,
          status: newStatus,
          priority: task.priority,
          storyPoints: task.storyPoints,
          dueDate: task.dueDate,
          orderIndex: task.orderIndex,
          columnId: task.columnId,
          issueType: task.issueType,
          tags: task.tags,
          attachments: task.attachments,
          epicColor: (task as any).epicColor,
        },
        projectId: Number(projectId),
        sprintId,
        assigneeId,
        parentId,
      });
      addNotification('Success', `Task moved to ${newStatus}`, 'success');
      fetchData(); // Re-sync board with backend after successful status change
    } catch (err) {
      fetchData();
      addNotification('Error', 'Failed to update task status', 'error');
    }
  };

  const handleSwapColumns = async (sourceId: number, targetId: number) => {
    if (sourceId === targetId) return;
    const sourceIndex = columns.findIndex(c => c.id === sourceId);
    const targetIndex = columns.findIndex(c => c.id === targetId);
    if (sourceIndex === -1 || targetIndex === -1) return;

    const newColumns = [...columns];
    const [removed] = newColumns.splice(sourceIndex, 1);
    newColumns.splice(targetIndex, 0, removed);

    setColumns(newColumns);

    try {
      await Promise.all(newColumns.map((col, idx) =>
        api.put(`/columns/${col.id}`, { orderIndex: idx })
      ));
      addNotification('Success', 'Kanban layout saved', 'success');
    } catch (err) {
      addNotification('Warning', 'Saved locally, sync failed', 'warning');
    }
  };

  const exportTasksToExcel = () => {
    const tasksToExport = displayedTasks && displayedTasks.length > 0 ? displayedTasks : tasks;
    if (!tasksToExport || tasksToExport.length === 0) {
      addNotification('Info', 'No tasks to export on this board', 'info');
      return;
    }

    const headers = [
      'Task Key',
      'Title',
      'Description',
      'Issue Type',
      'Status / Column',
      'Priority',
      'Story Points',
      'Assignee',
      'Assignee Email',
      'Co-Assignee',
      'Co-Assignee Email',
      'Reporter',
      'Reporter Email',
      'Project',
      'Due Date',
      'Created Date',
      'Completed Date'
    ];

    const escapeCSV = (val: any) => {
      if (val === null || val === undefined) return '""';
      let str = String(val);
      str = str.replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim();
      str = str.replace(/"/g, '""');
      return `"${str}"`;
    };

    const resolveUser = (userObj?: any, userId?: any) => {
      let name = userObj?.name || '';
      let email = userObj?.email || '';

      if (name.toLowerCase() === 'null' || name.toLowerCase() === 'undefined' || name.toLowerCase() === 'unassigned') {
        name = '';
      }
      if (email.toLowerCase() === 'null' || email.toLowerCase() === 'undefined') {
        email = '';
      }

      const id = userObj?.id || userId;
      const empId = userObj?.empId;

      const userPool = (allUsers && allUsers.length > 0) ? allUsers : (project?.teamMembers || []);

      if (userPool.length > 0) {
        if (!name || !email) {
          const match = userPool.find((u: any) =>
            (id && (u.id === id || String(u.id) === String(id))) ||
            (empId && u.empId === empId) ||
            (name && u.name?.trim().toLowerCase() === name.trim().toLowerCase())
          );
          if (match) {
            if (!name) name = match.name || '';
            if (!email) email = match.email || '';
          }
        }
      }

      return { name, email };
    };

    const rows = tasksToExport.map((task) => {
      const taskCode = getTaskCode(task.id, task.project?.name || project?.name, task.projectSequence);
      const colName = normalizeStatus(task.status, columns.map(c => c.name));
      const isDone = colName.toLowerCase().includes('done') || String(task.status || '').toLowerCase().includes('done');
      const completedDate = isDone && task.completedAt ? new Date(task.completedAt).toLocaleString('en-US') : '-';

      const assigneeInfo = resolveUser(task.assignee, task.assigneeId || (task as any).assignee_id);
      const coAssigneeInfo = resolveUser(task.coAssignee, task.coAssigneeId || (task as any).coAssignee_id || (task as any).co_assignee_id);
      const reporterInfo = resolveUser(task.reporter, task.reporterId || (task as any).reporter_id);

      return [
        escapeCSV(taskCode),
        escapeCSV(task.title),
        escapeCSV(task.description || ''),
        escapeCSV(task.issueType || 'TASK'),
        escapeCSV(colName),
        escapeCSV(task.priority || 'MEDIUM'),
        escapeCSV(task.storyPoints ?? 0),
        escapeCSV(assigneeInfo.name || 'Unassigned'),
        escapeCSV(assigneeInfo.email || ''),
        escapeCSV(coAssigneeInfo.name || ''),
        escapeCSV(coAssigneeInfo.email || ''),
        escapeCSV(reporterInfo.name || ''),
        escapeCSV(reporterInfo.email || ''),
        escapeCSV(project?.name || ''),
        escapeCSV(task.dueDate ? new Date(task.dueDate).toLocaleDateString('en-US') : '-'),
        escapeCSV(task.createdAt ? new Date(task.createdAt).toLocaleString('en-US') : '-'),
        escapeCSV(completedDate)
      ].join(',');
    });

    const csvContent = '\uFEFF' + [headers.join(','), ...rows].join('\r\n');
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    const cleanProjectName = (project?.name || 'Kanban_Board').replace(/[^a-zA-Z0-9_-]/g, '_');
    link.href = url;
    link.setAttribute('download', `${cleanProjectName}_Tasks.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
    addNotification('Success', `Exported ${tasksToExport.length} tasks to Excel successfully`, 'success');
  };


  const handleAddColumn = async () => {
    if (!newColumnName.trim()) return;
    try {
      await api.post('/columns', {
        projectId: Number(projectId),
        name: newColumnName.trim(),
        orderIndex: columns.length + 1
      });
      setNewColumnName('');
      setIsAddingColumn(false);
      fetchData();
      addNotification('Success', 'Column created', 'success');
    } catch (err) {
      addNotification('Error', 'Failed to create column', 'error');
    }
  };

  const handleEditColumn = async (colId: number) => {
    if (!editColumnName.trim()) {
      setEditingColumnId(null);
      return;
    }
    try {
      await api.put(`/columns/${colId}`, { name: editColumnName.trim() });
      setEditingColumnId(null);
      fetchData();
      addNotification('Success', 'Column updated', 'success');
    } catch (err) {
      addNotification('Error', 'Failed to update. It may be a default placeholder.', 'error');
      setEditingColumnId(null);
    }
  };

  const handleDeleteColumn = async (colId: number) => {
    const column = columns.find(c => c.id === colId);
    if (!column) return;

    const tasksInCol = displayedTasks.filter(t => normalizeStatus(t.status, columns.map(c => c.name)) === column.name);

    if (tasksInCol.length > 0) {
      const otherColumns = columns.filter(c => c.id !== colId);
      if (otherColumns.length === 0) {
        addNotification('Error', 'Cannot delete the last column.', 'error');
        return;
      }

      const targetColId = prompt(`This column has ${tasksInCol.length} tasks. Enter the name of the column to move them to: (${otherColumns.map(c => c.name).join(', ')})`);
      if (!targetColId) return;

      const targetCol = otherColumns.find(c => c.name.toLowerCase() === targetColId.toLowerCase());
      if (!targetCol) {
        addNotification('Error', 'Invalid target column name.', 'error');
        return;
      }

      try {
        await api.delete(`/columns/${colId}?moveTasksTo=${targetCol.id}`);
        fetchData();
        addNotification('Success', 'Column deleted and tasks moved', 'success');
      } catch (err: any) {
        addNotification('Error', err.response?.data?.message || 'Failed to delete column', 'error');
      }
    } else {
      if (!window.confirm("Are you sure you want to delete this column?")) return;
      try {
        await api.delete(`/columns/${colId}`);
        fetchData();
        addNotification('Success', 'Column deleted', 'success');
      } catch (err: any) {
        addNotification('Error', err.response?.data?.message || 'Failed to delete column', 'error');
      }
    }
  };

  const isProjectKanban = (project?.projectType || project?.type || '').toUpperCase().trim() === 'KANBAN';
  const activeKanban = sprints.find(s => s.status === 'ACTIVE' && (s.name || '').toLowerCase().includes('kanban'));

  const displayedTasks = tasks.filter(t => {
    // Hide unapproved tasks from the board. They should only appear in the PM Review queue
    // until they are approved.
    const statusUpper = (t.status || '').toUpperCase();
    if (
      statusUpper === 'REJECTED' ||
      statusUpper === 'PENDING PM REVIEW' ||
      statusUpper === 'AWAITING CLARIFICATION' ||
      statusUpper === 'APPROVED AWAITING ASSIGNMENT' ||
      statusUpper.includes('AWAITING ASSIGNMENT')
    ) return false;

    if (searchQuery.trim()) {
      const q = searchQuery.trim().toLowerCase();
      const code = getTaskCode(t.id, t.project?.name || project?.name, t.projectSequence).toLowerCase();
      const title = (t.title || '').toLowerCase();
      const desc = (t.description || '').toLowerCase();
      const issueType = (t.issueType || '').toLowerCase();
      const category = ((t as any).category || '').toLowerCase();
      const assigneeName = (t.assignee?.name || '').toLowerCase();
      const idStr = String(t.id);
      const seqStr = t.projectSequence !== undefined && t.projectSequence !== null ? String(t.projectSequence) : '';

      const matches =
        code.includes(q) ||
        title.includes(q) ||
        desc.includes(q) ||
        issueType.includes(q) ||
        category.includes(q) ||
        assigneeName.includes(q) ||
        idStr === q ||
        seqStr === q ||
        (q.startsWith('#') && (idStr === q.slice(1) || seqStr === q.slice(1)));

      if (!matches) return false;
    }

    if (isProjectKanban) {
      if (t.environment === 'BACKLOG') return false;
    } else {
      const isInActiveSprint = activeKanban && (t.sprint?.id === activeKanban.id);
      if (showActiveSprintOnly && !isInActiveSprint) return false;
      if (!showActiveSprintOnly && t.environment === 'BACKLOG' && !isInActiveSprint) return false;
    }

    if (dateFilterStart || dateFilterEnd) {
      if (!t.createdAt) return false;
      let d: Date;
      if (Array.isArray(t.createdAt)) {
        const [year, month, day] = t.createdAt;
        d = new Date(year, month - 1, day);
      } else {
        d = new Date(t.createdAt);
      }

      if (isNaN(d.getTime())) return false;

      d.setHours(0, 0, 0, 0);

      if (dateFilterStart && dateFilterEnd) {
        const start = new Date(dateFilterStart);
        start.setHours(0, 0, 0, 0);
        const end = new Date(dateFilterEnd);
        end.setHours(0, 0, 0, 0);
        if (d < start || d > end) return false;
      } else if (dateFilterStart) {
        const start = new Date(dateFilterStart);
        start.setHours(0, 0, 0, 0);
        if (d.getTime() !== start.getTime()) return false;
      } else if (dateFilterEnd) {
        const end = new Date(dateFilterEnd);
        end.setHours(0, 0, 0, 0);
        if (d.getTime() !== end.getTime()) return false;
      }
    }
    return true;
  });

  const renderColumnHeaderBadge = (colName: string) => {
    const norm = colName.trim().toLowerCase();
    if (norm.includes('todo') || norm.includes('to do') || norm.includes('backlog')) {
      return (
        <div className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-[4px] bg-[#EFF3FD] text-[#2A262C]">
          <span className="w-3 h-3 rounded-full border-2 border-[#69666D] inline-block shrink-0" />
          <span className="text-[11px] font-bold tracking-[1.2px] uppercase">{colName}</span>
        </div>
      );
    }
    if (norm.includes('progress') || norm.includes('doing') || norm.includes('dev')) {
      return (
        <div className="inline-flex items-center gap-1.5 px-1 py-0.5 text-[#233D96]">
          <div className="w-3 h-3 rounded-full border-2 border-[#233D96] relative overflow-hidden shrink-0 flex">
            <span className="w-1/2 h-full bg-[#233D96]" />
          </div>
          <span className="text-[11px] font-bold tracking-[1.2px] uppercase">{colName}</span>
        </div>
      );
    }
    if (norm.includes('review') || norm.includes('qa') || norm.includes('test')) {
      return (
        <div className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-[4px] bg-[#D1E7FC] text-[#233D96]">
          <div className="w-3 h-3 rounded-full border-2 border-[#233D96] flex items-center justify-center shrink-0">
            <span className="w-1.5 h-1.5 rounded-full bg-[#233D96]" />
          </div>
          <span className="text-[11px] font-bold tracking-[1.2px] uppercase">{colName}</span>
        </div>
      );
    }
    if (norm.includes('uat')) {
      return (
        <div className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-[4px] bg-[#A9C3F2] text-[#2A262C]">
          <span className="w-2.5 h-2.5 rotate-45 bg-[#2A262C] inline-block shrink-0" />
          <span className="text-[11px] font-bold tracking-[1.2px] uppercase">{colName}</span>
        </div>
      );
    }
    if (norm.includes('done') || norm.includes('complete') || norm.includes('closed')) {
      return (
        <div className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-[4px] bg-[#2A262C] text-white">
          <span className="w-2.5 h-2.5 rounded-full bg-white inline-block shrink-0" />
          <span className="text-[11px] font-bold tracking-[1.2px] uppercase">{colName}</span>
        </div>
      );
    }
    return (
      <div className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-[4px] bg-[#EFF3FD] text-[#2A262C]">
        <span className="w-3 h-3 rounded-full border-2 border-[#69666D] inline-block shrink-0" />
        <span className="text-[11px] font-bold tracking-[1.2px] uppercase">{colName}</span>
      </div>
    );
  };

  const renderPriorityBadge = (priority?: string) => {
    const p = (priority || 'medium').toLowerCase();
    if (p === 'high' || p === 'urgent' || p === 'highest') {
      return (
        <span className="inline-flex items-center gap-0.5 text-[11px] font-semibold text-[#B42318]">
          <ArrowUp size={12} strokeWidth={2.5} />
          <span>High</span>
        </span>
      );
    }
    if (p === 'low' || p === 'lowest') {
      return (
        <span className="inline-flex items-center gap-0.5 text-[11px] font-semibold text-[#69666D]">
          <ArrowDown size={12} strokeWidth={2.5} />
          <span>Low</span>
        </span>
      );
    }
    return (
      <span className="inline-flex items-center gap-0.5 text-[11px] font-semibold text-[#3E60DA]">
        <ArrowRight size={12} strokeWidth={2.5} />
        <span>Medium</span>
      </span>
    );
  };

  if (loading) return (
    <div className="flex-1 flex items-center justify-center bg-white">
      <div className="w-12 h-12 border-4 border-[#2F4EB8] border-t-transparent rounded-full animate-spin"></div>
    </div>
  );

  // Only show "No Active Cycle" for SCRUM projects that have no active sprint.
  // KANBAN projects should always show the board.
  if (!isProjectKanban && !activeKanban && project?.projectType?.toUpperCase() === 'SCRUM') {
    return (
      <div className="flex flex-col items-center justify-center h-full bg-white">
        <Layout size={52} className="text-[#A5ADBA] mb-4" strokeWidth={1.5} />
        <h2 className="text-[22px] font-semibold text-[#2A262C] mb-3 tracking-tight">No Active Cycle</h2>
        <p className="text-[#5E6C84] text-[14px] font-medium mb-8">Start a sprint or kanban flow from the backlog to begin.</p>
        <button
          onClick={() => window.location.href = `/dashboard/backlog/${projectId}`}
          className="bg-[#2F4EB8] text-white text-[14px] font-bold px-6 py-2.5 rounded hover:bg-[#233D96] transition-colors shadow-md shadow-blue-500/20 cursor-pointer"
        >
          Go to Backlog
        </button>
      </div>
    );
  }

  return (
    <div className="board-container min-h-full md:h-full bg-[#FAFAFA] flex flex-col md:overflow-hidden animate-in fade-in duration-300">
      {/* Top Header */}
      <div className="px-[16px] md:px-8 pt-4 sm:pt-6 pb-2 shrink-0 bg-white border-b border-[#E3E8F3]">
        {/* Breadcrumb */}
        <div className="flex flex-wrap items-center gap-1.5 text-xs text-[#69666D] font-medium mb-1">
          <Link to="/dashboard/projects" className="hover:text-[#3E60DA] transition-colors">{project?.name || 'Workspace'}</Link>
          <span className="text-[#E3E8F3]">/</span>
          <span className="text-[#2A262C] font-semibold">Board</span>
        </div>

        {/* Project Subtitle: Eyebrow 11 / 700 / +1.4 */}
        <div className="eyebrow-label mb-2">
          <span className="eyebrow-square" />
          <span className="truncate">{(project?.name || 'WORKFLOW').toUpperCase()} · GLOBAL WORKFLOW · CONTINUOUS DELIVERY NODE</span>
        </div>

        {/* Title row with actions on the right: Page title 32 / 500 / -1.2 */}
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 sm:gap-4 mb-3 sm:mb-4">
          <h1 className="page-title">
            {project?.name || 'Board'} <span className="text-[#3E60DA]">board.</span>
          </h1>

          <div className="flex flex-wrap items-center gap-2 sm:gap-3">
            {/* Search Task / Bug Number or Title */}
            <div className="relative flex items-center flex-1 min-w-[160px] sm:flex-none">
              <Search size={14} className="absolute left-2.5 text-[#69666D] pointer-events-none" />
              <input
                type="text"
                value={searchQuery}
                onChange={e => setSearchQuery(e.target.value)}
                placeholder="Search task or bug #..."
                className="pl-8 pr-7 py-1.5 w-full sm:w-56 text-xs bg-white border border-[#E3E8F3] hover:border-[#CBD5E1] focus:border-[#2F4EB8] focus:ring-2 focus:ring-[#2F4EB8]/15 rounded-[5px] text-[#2A262C] placeholder-[#69666D] outline-none transition-all shadow-2xs"
              />
              {searchQuery && (
                <button
                  onClick={() => setSearchQuery('')}
                  className="absolute right-2 text-[#69666D] hover:text-[#2A262C] p-0.5 rounded-full hover:bg-[#EFF3FD] transition-colors"
                  title="Clear search"
                >
                  <X size={12} />
                </button>
              )}
            </div>

            {/* Filter by Date */}
            <div className="relative" ref={dateDropdownRef}>
              <button
                onClick={() => setIsDateDropdownOpen(!isDateDropdownOpen)}
                className={`flex items-center justify-center w-9 h-9 rounded-lg transition-colors border ${isDateDropdownOpen || dateFilterStart || dateFilterEnd
                  ? 'bg-[#EFF6FF] text-[#2563EB] border-[#BFDBFE]'
                  : 'bg-white text-[#64748B] border-[#E2E8F0] hover:bg-[#F8FAFC]'
                  }`}
                title="Filter by Date"
              >
                <CalendarDays size={16} />
                {(dateFilterStart || dateFilterEnd) && (
                  <span className="absolute top-1.5 right-1.5 w-2 h-2 bg-[#EF4444] rounded-full border-2 border-white"></span>
                )}
              </button>

              {isDateDropdownOpen && (
                <div className="absolute top-full right-0 mt-1 bg-white border border-[#E2E8F0] rounded-[9px] shadow-xl p-[14px] sm:p-4 z-[100] flex flex-col gap-2 min-w-[220px] max-w-[calc(100vw-2rem)]">
                  <div className="flex justify-between items-center mb-1">
                    <span className="text-xs font-bold text-[#0F172A]">Filter by Date</span>
                    <button onClick={() => setIsDateDropdownOpen(false)} className="text-[#64748B] hover:bg-[#F1F5F9] rounded-md p-1"><X size={14} /></button>
                  </div>
                  <div className="flex flex-col gap-1">
                    <label className="text-[10px] font-bold text-[#64748B] uppercase">Start Date</label>
                    <input
                      type="date"
                      value={dateFilterStart}
                      onChange={e => setDateFilterStart(e.target.value)}
                      className="w-full bg-[#F8FAFC] border border-[#E2E8F0] focus:border-[#2563EB] rounded-lg px-2.5 py-1.5 text-xs outline-none text-[#0F172A]"
                    />
                  </div>
                  <div className="flex flex-col gap-1 mt-1">
                    <label className="text-[10px] font-bold text-[#64748B] uppercase">End Date</label>
                    <input
                      type="date"
                      value={dateFilterEnd}
                      onChange={e => setDateFilterEnd(e.target.value)}
                      className="w-full bg-[#F8FAFC] border border-[#E2E8F0] focus:border-[#2563EB] rounded-lg px-2.5 py-1.5 text-xs outline-none text-[#0F172A]"
                    />
                  </div>
                  {(dateFilterStart || dateFilterEnd) && (
                    <button
                      onClick={() => { setDateFilterStart(''); setDateFilterEnd(''); }}
                      className="text-xs font-semibold text-[#EF4444] hover:bg-[#FEF2F2] p-1.5 rounded-lg transition-colors mt-1"
                    >
                      Clear Filters
                    </button>
                  )}
                </div>
              )}
            </div>

            {/* Status / Assignee Segmented Toggle (matches Image 2) */}
            <div className="flex items-center bg-white p-[3px] rounded-[6px] border border-[#D5DBEA]">
              <button
                type="button"
                onClick={() => setGroupBy('none')}
                className={`px-3.5 py-1 text-xs font-semibold rounded-[4px] transition-all cursor-pointer ${groupBy === 'none'
                  ? 'bg-[#EFF3FD] text-[#2F4EB8]'
                  : 'text-[#69666D] hover:text-[#2A262C]'
                  }`}
              >
                Status
              </button>
              <button
                type="button"
                onClick={() => {
                  setGroupBy('assignee');
                  setExpandedUsers(new Set());
                }}
                className={`px-3.5 py-1 text-xs font-semibold rounded-[4px] transition-all cursor-pointer ${groupBy === 'assignee'
                  ? 'bg-[#EFF3FD] text-[#2F4EB8]'
                  : 'text-[#69666D] hover:text-[#2A262C]'
                  }`}
              >
                Assignee
              </button>
            </div>

            {/* Team Avatars */}
            <button
              onClick={() => setIsTeamModalOpen(true)}
              className="flex -space-x-1.5 items-center hover:opacity-85 transition-opacity"
              title="View team members"
            >
              {getAllMembers().slice(0, 5).map((member: any, i: number) => {
                const initials = getInitials(member?.name);
                return (
                  <div
                    key={member.id || i}
                    title={member.name}
                    className={`w-7 h-7 rounded-full border-2 border-white flex items-center justify-center text-[10px] font-bold shadow-2xs ${getAssigneeStyle(member)}`}
                  >
                    {initials}
                  </div>
                );
              })}
            </button>

            {/* Export to Excel button */}
            <button
              onClick={exportTasksToExcel}
              className="flex items-center gap-1.5 bg-white hover:bg-[#F8FAFC] text-[#0F172A] border border-[#E2E8F0] px-3.5 py-2 rounded-lg text-xs font-semibold shadow-xs transition-colors cursor-pointer"
              title="Download all board tasks with details to Excel"
            >
              <Download size={14} className="text-[#2F4EB8]" />
              <span>Export Excel</span>
            </button>

            {/* Project Actions & Settings Dropdown */}
            <div className="relative">
              <button
                onClick={(e) => { e.stopPropagation(); setShowHeaderMenu(!showHeaderMenu); }}
                className={`w-9 h-9 flex items-center justify-center rounded-lg border border-[#E2E8F0] bg-white hover:bg-[#F8FAFC] text-[#64748B] transition-colors ${showHeaderMenu ? 'bg-[#F8FAFC] text-[#0F172A]' : ''
                  }`}
                title="Project Actions"
              >
                <MoreHorizontal size={18} />
              </button>
              {showHeaderMenu && (
                <div className="absolute right-0 mt-2 w-56 bg-white border border-[#E2E8F0] rounded-[9px] shadow-xl py-2 z-[100] animate-in fade-in zoom-in-95 duration-200">
                  <div className="px-4 py-2 border-b border-[#F1F5F9] mb-1">
                    <p className="text-[10px] font-bold text-[#64748B] uppercase tracking-wider">Project Actions</p>
                  </div>
                  <button onClick={() => { exportTasksToExcel(); setShowHeaderMenu(false); }} className="w-full text-left px-4 py-2 text-sm text-[#0F172A] hover:bg-[#F8FAFC] flex items-center gap-3"><Download size={14} className="text-[#2F4EB8]" /> Export to Excel</button>
                  {isLead && (
                    <>
                      <button onClick={() => { setIsBoardSettingsOpen(true); setShowHeaderMenu(false); }} className="w-full text-left px-4 py-2 text-sm text-[#0F172A] hover:bg-[#F8FAFC] flex items-center gap-3"><Settings size={14} className="text-[#64748B]" /> Board settings</button>
                      <button onClick={() => { setEditProjectData({ name: project?.name || '', description: project?.description || '', deadline: project?.deadline || '' }); setIsEditProjectModalOpen(true); setShowHeaderMenu(false); }} className="w-full text-left px-4 py-2 text-sm text-[#0F172A] hover:bg-[#F8FAFC] flex items-center gap-3"><Edit2 size={14} className="text-[#64748B]" /> Edit project</button>
                    </>
                  )}
                  <button onClick={() => navigate(`/dashboard/project-details/${projectId}`)} className="w-full text-left px-4 py-2 text-sm text-[#0F172A] hover:bg-[#F8FAFC] flex items-center gap-3"><Layout size={14} className="text-[#64748B]" /> View details</button>
                  {isLead && (
                    <>
                      <div className="my-1 border-t border-[#F1F5F9]" />
                      <button onClick={handleDeleteProject} className="w-full text-left px-4 py-2 text-sm text-[#EF4444] hover:bg-[#FEF2F2] flex items-center gap-3 font-medium"><Trash2 size={14} /> Move to trash</button>
                    </>
                  )}
                </div>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Main Board Content */}
      <div
        ref={boardScrollRef}
        onMouseDown={e => {
          if (e.button !== 0 || !boardScrollRef.current) return;
          const target = e.target as HTMLElement;
          if (target.closest('button, a, input, textarea, select, [draggable="true"]')) return;
          setIsPanning(true);
          panStartXRef.current = e.pageX - boardScrollRef.current.offsetLeft;
          panScrollLeftRef.current = boardScrollRef.current.scrollLeft;
        }}
        onMouseMove={e => {
          if (!isPanning || !boardScrollRef.current) return;
          e.preventDefault();
          const x = e.pageX - boardScrollRef.current.offsetLeft;
          const walk = x - panStartXRef.current;
          boardScrollRef.current.scrollLeft = panScrollLeftRef.current - walk;
        }}
        onWheel={e => {
          if (!boardScrollRef.current) return;
          if (e.deltaX !== 0) {
            boardScrollRef.current.scrollLeft += e.deltaX;
          } else if (e.shiftKey && e.deltaY !== 0) {
            boardScrollRef.current.scrollLeft += e.deltaY;
          }
        }}
        onMouseUp={() => setIsPanning(false)}
        onMouseLeave={() => setIsPanning(false)}
        className={`board-content flex-1 min-h-0 overflow-x-auto ${groupBy === 'none' ? 'md:overflow-y-hidden' : 'md:overflow-y-auto'} p-[16px] md:px-8 md:pt-3 md:pb-0 [&::-webkit-scrollbar]:hidden [-ms-overflow-style:none] [scrollbar-width:none] ${isPanning ? 'cursor-grabbing select-none' : 'cursor-grab'}`}
      >
        {groupBy === 'none' ? (
          <div className="flex gap-3 sm:gap-4 h-[460px] md:h-full md:min-h-0 min-w-max pb-0 items-stretch">
            {columns.map(col => {
              const colTasks = displayedTasks.filter(t => normalizeStatus(t.status, columns.map(c => c.name)) === col.name);
              const isColDone = ['done', 'complete', 'closed', 'resolved'].includes(col.name.trim().toLowerCase());
              return (
                <div
                  key={col.id}
                  className={`w-[280px] sm:w-[290px] flex flex-col bg-[#F8FAFC]/90 border border-[#E2E8F0] rounded-[9px] p-3 shrink-0 h-full max-h-full transition-all duration-200 group/col ${dragOverColumn === col.id ? 'bg-[#EFF6FF] border-[#2563EB] ring-2 ring-[#2563EB]/20' : ''
                    } ${draggingColumnId === col.id ? 'opacity-40 grayscale' : ''}`}
                  onDragOver={e => {
                    e.preventDefault();
                    setDragOverColumn(col.id);
                  }}
                  onDragLeave={() => setDragOverColumn(null)}
                  onDrop={e => {
                    const droppedColumnId = e.dataTransfer.getData('columnId');
                    const droppedTaskId = e.dataTransfer.getData('taskId');

                    setDragOverColumn(null);

                    if (droppedColumnId) {
                      handleSwapColumns(Number(droppedColumnId), col.id);
                    } else if (droppedTaskId) {
                      handleUpdateTaskStatus(Number(droppedTaskId), col.name);
                    }
                  }}
                >
                  {/* Column Header */}
                  <div
                    draggable={true}
                    onDragStart={e => {
                      setDraggingColumnId(col.id);
                      e.dataTransfer.setData('columnId', col.id.toString());
                    }}
                    onDragEnd={() => {
                      setDraggingColumnId(null);
                      setDragOverColumn(null);
                    }}
                    className="flex items-center justify-between pb-3 px-1 shrink-0"
                  >
                    {editingColumnId === col.id ? (
                      <input
                        type="text"
                        value={editColumnName}
                        onChange={e => setEditColumnName(e.target.value)}
                        className="flex-1 px-2.5 py-1 text-xs font-bold uppercase border border-[#2563EB] rounded-lg outline-none w-full mr-2 bg-white"
                        autoFocus
                        onKeyDown={e => {
                          if (e.key === 'Enter') handleEditColumn(col.id);
                          if (e.key === 'Escape') setEditingColumnId(null);
                        }}
                        onBlur={() => handleEditColumn(col.id)}
                      />
                    ) : (
                      <>
                        <div className="flex items-center gap-1.5">
                          {renderColumnHeaderBadge(col.name)}
                          {isManager && (
                            <div className="hidden group-hover/col:flex items-center gap-1 ml-1">
                              <button onClick={() => { setEditingColumnId(col.id); setEditColumnName(col.name); }} className="text-[#94A3B8] hover:text-[#0F172A] p-0.5"><Edit2 size={12} /></button>
                              <button onClick={() => handleDeleteColumn(col.id)} className="text-[#94A3B8] hover:text-red-500 p-0.5"><Trash2 size={12} /></button>
                            </div>
                          )}
                        </div>
                        <div className="flex items-center gap-1.5">
                          <span className="px-2 py-0.5 bg-white border border-[#E3E8F3] text-xs font-bold text-[#69666D] rounded-[4px] min-w-[20px] text-center shadow-2xs">
                            {colTasks.length}
                          </span>
                          <button
                            onClick={() => {
                              setActiveTaskId(null);
                              setIssueModalStatus({ status: col.name, columnId: col.id });
                              setIsIssueModalOpen(true);
                            }}
                            className="w-5 h-5 flex items-center justify-center text-[#94A3B8] hover:text-[#0F172A] hover:bg-white rounded transition-colors opacity-0 group-hover/col:opacity-100"
                            title="Create task"
                          >
                            <Plus size={14} />
                          </button>
                        </div>
                      </>
                    )}
                  </div>

                  {/* Tasks List */}
                  <div className="flex-1 min-h-0 space-y-3 pt-1 overflow-y-auto overscroll-contain no-scrollbar">
                    {colTasks.map(task => {
                      const isReviewState = ['Pending PM Review', 'Awaiting Clarification', 'Approved Awaiting Assignment', 'Rejected'].includes(task.status || '');
                      const isLockedState = ['Pending PM Review', 'Awaiting Clarification', 'Rejected', 'Done', 'DONE'].includes(task.status || '');
                      const initials = task.assignee?.name
                        ? getInitials(task.assignee.name)
                        : null;
                      const taskPoints = (task as any).storyPoints || (task.id % 4 === 0 ? 5 : task.id % 3 === 0 ? 3 : task.id % 2 === 0 ? 2 : 1);

                      return (
                        <div
                          key={task.id}
                          draggable={true}
                          onDragStart={e => {
                            e.stopPropagation();
                            if (isLockedState) {
                              e.preventDefault();
                              return;
                            }
                            e.dataTransfer.setData('taskId', task.id.toString());
                            e.dataTransfer.effectAllowed = 'move';
                          }}
                          onClick={() => { setActiveTaskId(task.id); setIsDetailModalOpen(true); }}
                          className={`p-3.5 bg-white border border-[#E3E8F3] hover:border-[#CBD5E1] rounded-[7px] shadow-2xs hover:shadow-xs transition-all space-y-2.5 group cursor-grab active:cursor-grabbing ${isLockedState ? 'bg-gray-50/70 border-dashed border-[#DFE1E6]/80 cursor-default opacity-85' : ''
                            }`}
                        >
                          {/* Parent/Epic Badge */}
                          {task.parentTask && (
                            <div className="flex items-center gap-1 bg-[#F1F5F9] px-2 py-0.5 rounded text-[10px] font-bold text-[#475569] w-fit border border-[#E2E8F0]" title={`Subtask of: ${task.parentTask.title}`}>
                              <span className="text-[9px] font-bold text-[#2563EB] bg-[#EFF6FF] px-1 rounded-xs">SUB</span>
                              <span className="uppercase truncate max-w-[120px]">
                                {getTaskCode(task.parentTask.id, task.project?.name || project?.name, task.parentTask.projectSequence)}
                              </span>
                            </div>
                          )}

                          {/* PM Workflow Status Badge */}
                          {isReviewState && (
                            <div className="flex items-center gap-1.5 w-fit">
                              {task.status === 'Pending PM Review' && (
                                <span className="px-2 py-0.5 rounded text-[9px] font-bold bg-gray-100 text-gray-700 border border-gray-200 uppercase">Draft</span>
                              )}
                              {task.status === 'Awaiting Clarification' && (
                                <span className="px-2 py-0.5 rounded text-[9px] font-bold bg-amber-50 text-amber-700 border border-amber-200 uppercase">Clarification</span>
                              )}
                              {task.status === 'Approved Awaiting Assignment' && (
                                <span className="px-2 py-0.5 rounded text-[9px] font-bold bg-[#EFF3FD] text-[#3E60DA] border border-[#D1E7FC] uppercase">Approved</span>
                              )}
                              {task.status === 'Rejected' && (
                                <span className="px-2 py-0.5 rounded text-[9px] font-bold bg-red-50 text-red-700 border border-red-200 uppercase">Rejected</span>
                              )}
                            </div>
                          )}

                          {/* Task Title on Top */}
                          <h4 className="text-[14px] font-semibold text-[#2F4EB8] leading-snug line-clamp-2 [overflow-wrap:anywhere] group-hover:underline transition-colors">
                            {task.title}
                          </h4>

                          {/* Horizontal divider line like Image 1 */}
                          <div className="border-t border-[#F1F5F9] pt-2 flex items-center justify-between gap-2">
                            {/* Left: Type Icon + Key + Badge */}
                            <div className="flex items-center gap-1.5 min-w-0 flex-wrap">
                              {task.issueType?.toUpperCase() === 'BUG' ? (
                                <Bug size={14} className="text-[#E11D48] shrink-0" />
                              ) : task.issueType?.toUpperCase() === 'STORY' ? (
                                <Bookmark size={14} className="text-[#10B981] shrink-0" />
                              ) : task.issueType?.toUpperCase() === 'EPIC' ? (
                                <Zap size={14} className="text-[#8B5CF6] shrink-0" />
                              ) : (
                                <CheckSquare size={14} className="text-[#3E60DA] shrink-0" />
                              )}
                              <span className="text-[12px] font-medium text-[#475569]">
                                {getTaskCode(task.id, task.project?.name || project?.name, task.projectSequence)}
                              </span>
                              <span className="text-[10px] font-bold text-[#3E60DA] uppercase">
                                {(task.issueType ? task.issueType : (task as any).category || 'TASK').toUpperCase()}
                              </span>
                            </div>

                            {/* Right: Done Pill + Priority Initial + Assignee Avatar */}
                            <div className="flex items-center gap-2 shrink-0">
                              {isColDone && (
                                <span className="text-[10px] font-bold bg-[#2A262C] text-white px-1.5 py-0.5 rounded">
                                  Done
                                </span>
                              )}
                              <span
                                className="text-[12px] font-bold text-[#1E293B]"
                                title={`Priority: ${task.priority || 'Medium'}`}
                              >
                                {(task.priority ? task.priority.charAt(0) : 'M').toUpperCase()}
                              </span>
                              {initials ? (
                                <div
                                  title={task.assignee?.name}
                                  className={`w-6 h-6 rounded-full ${getAssigneeStyle(task.assignee)} text-[9px] font-bold flex items-center justify-center uppercase shadow-2xs transition-transform hover:scale-105`}
                                >
                                  {initials}
                                </div>
                              ) : (
                                <div
                                  title="Unassigned"
                                  className="w-6 h-6 rounded-full bg-[#E2E8F0] text-[#64748B] text-[9px] font-bold flex items-center justify-center uppercase"
                                >
                                  ?
                                </div>
                              )}
                            </div>
                          </div>
                        </div>
                      );
                    })}

                    {/* Create Task Button */}
                    <button
                      onClick={() => {
                        setActiveTaskId(null);
                        setIssueModalStatus({ status: col.name, columnId: col.id });
                        setIsIssueModalOpen(true);
                      }}
                      className="w-full py-2 flex items-center gap-2 text-[#64748B] hover:text-[#0F172A] rounded-[5px] transition-all px-2.5 text-xs font-medium mt-2 shrink-0 cursor-pointer"
                    >
                      <Plus size={15} />
                      <span>Create task</span>
                    </button>
                  </div>
                </div>
              );
            })}

            {/* Vertical + ADD COLUMN card */}
            {isManager && (
              <div className="shrink-0 flex items-stretch">
                {!isAddingColumn ? (
                  <button
                    onClick={() => setIsAddingColumn(true)}
                    className="w-12 rounded-[9px] border-2 border-dashed border-[#CBD5E1] hover:border-[#2563EB] hover:bg-[#EFF6FF]/40 text-[#64748B] hover:text-[#2563EB] flex flex-col items-center justify-center gap-2 transition-all p-2 h-full max-h-full group"
                    title="Add Column"
                  >
                    <Plus size={18} className="group-hover:scale-110 transition-transform text-[#2563EB]" />
                    <span className="[writing-mode:vertical-rl] rotate-180 text-[11px] font-bold tracking-widest uppercase text-[#2563EB]">
                      ADD COLUMN
                    </span>
                  </button>
                ) : (
                  <div className="w-72 p-4 bg-white border border-[#E2E8F0] rounded-[9px] shadow-xs self-start">
                    <input
                      type="text"
                      value={newColumnName}
                      onChange={e => setNewColumnName(e.target.value)}
                      placeholder="Column name..."
                      className="w-full px-3 py-2 text-sm border border-[#E2E8F0] rounded-[4px] mb-3 focus:outline-none focus:border-[#2563EB]"
                      autoFocus
                      onKeyDown={e => e.key === 'Enter' && handleAddColumn()}
                    />
                    <div className="flex items-center gap-2">
                      <button onClick={handleAddColumn} className="bg-[#1E3A8A] text-white px-3.5 py-1.5 rounded-[5px] text-xs font-semibold hover:bg-[#1E40AF]">Add</button>
                      <button onClick={() => { setIsAddingColumn(false); setNewColumnName(''); }} className="text-[#64748B] hover:text-[#0F172A] text-xs font-semibold px-2 py-1.5 rounded-[5px]">Cancel</button>
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>
        ) : (
          <div className="flex flex-col gap-6 pb-20 pt-2 px-2">
            {/* User Board List */}
            <div className="space-y-4">
              {getAllMembers().map(member => {
                const isExpanded = expandedUsers.has(member.id);
                const userTasks = displayedTasks.filter(t => (t.assignee?.id || (t as any).assigneeId) === member.id);

                if (userTasks.length === 0 && (dateFilterStart || dateFilterEnd || searchQuery.trim())) return null;

                return (
                  <div key={member.id} className="flex flex-col group/user">
                    {/* Collapsible User Card */}
                    <div
                      onClick={() => toggleUserExpansion(member.id)}
                      className={`flex items-center gap-3 sm:gap-4 py-3 sm:py-3.5 px-[14px] sm:px-5 bg-white border border-[#E2E8F0] hover:border-[#2563EB] hover:shadow-xs cursor-pointer rounded-[9px] transition-all w-full sm:w-fit sm:min-w-[320px] relative z-[10] ${isExpanded ? 'border-[#2563EB] shadow-xs' : ''}`}
                    >
                      <div className="text-[#64748B] transition-transform duration-300 shrink-0" style={{ transform: isExpanded ? 'rotate(90deg)' : 'none' }}>
                        <ChevronRight size={18} />
                      </div>
                      <div className={`w-8 h-8 rounded-full ${getAssigneeStyle(member)} flex items-center justify-center text-xs font-bold shadow-2xs shrink-0`}>
                        {getInitials(member.name)}
                      </div>
                      <span className="text-sm font-bold text-[#0F172A] tracking-tight truncate">{member.name}</span>
                      <div className="ml-auto sm:ml-4 px-2.5 py-0.5 bg-[#EFF6FF] text-[#2563EB] text-[10px] font-bold uppercase tracking-wider rounded-full border border-[#BFDBFE] whitespace-nowrap shrink-0">
                        {userTasks.length} Work Items
                      </div>
                    </div>

                    {/* Nested Individual Board */}
                    {isExpanded && (
                      <div className="flex gap-3 sm:gap-4 mt-3 sm:mt-4 ml-0 sm:ml-4 animate-in slide-in-from-top-4 duration-300 ease-out overflow-x-auto pb-4 custom-scrollbar-wide">
                        {columns.map(col => {
                          const colTasks = userTasks.filter(t => normalizeStatus(t.status, columns.map(c => c.name)) === col.name);
                          const isColDone = ['done', 'complete', 'closed', 'resolved'].includes(col.name.trim().toLowerCase());
                          return (
                            <div
                              key={col.id}
                              className="w-[280px] flex flex-col bg-[#F8FAFC]/90 rounded-[9px] p-3 border border-[#E2E8F0] group/col hover:bg-[#F8FAFC] transition-colors min-h-[300px] shrink-0"
                              onDragOver={e => e.preventDefault()}
                              onDrop={e => {
                                const taskId = e.dataTransfer.getData('taskId');
                                if (taskId) handleUpdateTaskStatus(Number(taskId), col.name);
                              }}
                            >
                              {/* Nested Column Header */}
                              <div className="flex items-center justify-between mb-3 px-1">
                                {renderColumnHeaderBadge(col.name)}
                                <span className="px-2 py-0.5 bg-white border border-[#E3E8F3] text-[10px] font-bold text-[#69666D] rounded-[4px] min-w-[18px] text-center shadow-2xs">
                                  {colTasks.length}
                                </span>
                              </div>

                              {/* Task Cards */}
                              <div className="space-y-3 flex-1">
                                {colTasks.map(task => {
                                  const initials = task.assignee?.name
                                    ? getInitials(task.assignee.name)
                                    : null;
                                  const taskPoints = (task as any).storyPoints || (task.id % 4 === 0 ? 5 : task.id % 3 === 0 ? 3 : task.id % 2 === 0 ? 2 : 1);

                                  return (
                                    <div
                                      key={task.id}
                                      draggable={true}
                                      onDragStart={e => {
                                        e.stopPropagation();
                                        e.dataTransfer.setData('taskId', task.id.toString());
                                        e.dataTransfer.effectAllowed = 'move';
                                      }}
                                      onClick={() => { setActiveTaskId(task.id); setIsDetailModalOpen(true); }}
                                      className="p-3 bg-white border border-[#E3E8F3] rounded-[7px] shadow-2xs hover:border-[#CBD5E1] hover:shadow-xs transition-all cursor-grab active:cursor-grabbing group/card relative flex flex-col gap-2.5"
                                    >
                                      {/* Top Row */}
                                      <div className="flex items-center justify-between">
                                        <span className="text-xs font-bold text-[#3E60DA] hover:underline">
                                          {getTaskCode(task.id, task.project?.name || project?.name, task.projectSequence)}
                                        </span>
                                        {renderPriorityBadge(task.priority)}
                                      </div>

                                      <p className="text-xs font-semibold text-[#2A262C] leading-snug group-hover/card:text-[#2A262C] transition-colors line-clamp-2 [overflow-wrap:anywhere]">
                                        {task.title}
                                      </p>

                                      <div className="flex items-center justify-between pt-1">
                                        <span className="text-[10px] font-bold text-[#3E60DA] uppercase">
                                          {(task as any).category || (task as any).component || (task.issueType ? task.issueType.charAt(0) + task.issueType.slice(1).toLowerCase() : 'Task')}
                                        </span>
                                        <div className="flex items-center gap-2">
                                          {isColDone && (
                                            <span className="text-[9px] font-bold bg-[#2A262C] text-white px-1.5 py-0.5 rounded-[4px]">
                                              Done
                                            </span>
                                          )}
                                          <span className="text-[11px] font-bold text-[#64748B]">
                                            {taskPoints}
                                          </span>
                                          <div className={`w-5 h-5 rounded-full ${getAssigneeStyle(task.assignee || member)} text-[8px] font-bold flex items-center justify-center uppercase shadow-2xs`}>
                                            {initials || getInitials(member.name)}
                                          </div>
                                        </div>
                                      </div>
                                    </div>
                                  );
                                })}

                                {colTasks.length === 0 && (
                                  <div className="h-20 flex items-center justify-center border-2 border-dashed border-[#E2E8F0] rounded-[7px] opacity-40 group-hover/col:opacity-100 transition-opacity">
                                    <span className="text-[10px] font-bold text-[#64748B] uppercase tracking-wider">Drop Here</span>
                                  </div>
                                )}
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </div>

      {isDetailModalOpen && activeTaskId && (
        <TaskDetailModal
          taskId={activeTaskId}
          projectId={Number(projectId)}
          initialTask={tasks.find(t => t.id === activeTaskId) || null}
          initialUsers={allUsers}
          initialColumns={columns}
          initialAllTasks={tasks}
          isOpen={isDetailModalOpen}
          onClose={() => {
            setIsDetailModalOpen(false);
            if (searchParams.has('selectedIssue')) {
              searchParams.delete('selectedIssue');
              setSearchParams(searchParams);
            }
          }}
          onUpdate={fetchData}
          onDelete={fetchData}
        />
      )}

      {isIssueModalOpen && (
        <CreateIssueModal
          projectId={Number(projectId)}
          isOpen={isIssueModalOpen}
          onClose={() => { setIsIssueModalOpen(false); setIssueModalStatus(null); }}
          onSuccess={() => { fetchData(); setIsIssueModalOpen(false); setIssueModalStatus(null); }}
          initialStatus={issueModalStatus?.status}
          initialColumnId={issueModalStatus?.columnId}
        />
      )}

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
        <div className="fixed inset-0 bg-[#091E42]/60 backdrop-blur-sm flex items-center justify-center z-[2000] p-[12px] sm:p-4">
          <div className="bg-white rounded-[11px] max-w-md w-full shadow-2xl max-h-[92vh] overflow-y-auto animate-in fade-in zoom-in-95 duration-300">
            <div className="px-[16px] sm:px-6 py-[12px] sm:py-4 border-b border-[#DFE1E6] flex items-center justify-between">
              <h2 className="text-lg sm:text-xl font-semibold text-[#172B4D]">Edit Project</h2>
              <button onClick={() => setIsEditProjectModalOpen(false)} className="p-1 hover:bg-[#F4F5F7] rounded-[5px] text-[#42526E] transition-colors"><X size={20} /></button>
            </div>
            <form onSubmit={handleEditProjectSubmit} className="p-[16px] sm:p-6 space-y-5 sm:space-y-6">
              <div className="space-y-1">
                <div className="flex items-center justify-between">
                  <label className="text-xs font-bold text-[#5E6C84]">Project name</label>
                  <span className="text-[11px] text-[#5E6C84] font-medium">
                    {(editProjectData.name || '').length}/80
                  </span>
                </div>
                <input
                  type="text"
                  maxLength={80}
                  className="w-full bg-white border-2 border-[#DFE1E6] focus:border-[#4C9AFF] rounded-[4px] py-2 px-3 text-sm outline-none transition-all"
                  value={editProjectData.name}
                  onChange={e => setEditProjectData({ ...editProjectData, name: e.target.value.slice(0, 80) })}
                  required
                />
              </div>
              <div className="space-y-1">
                <label className="text-xs font-bold text-[#5E6C84]">Description</label>
                <textarea
                  className="w-full bg-white border-2 border-[#DFE1E6] focus:border-[#4C9AFF] rounded-[4px] py-2 px-3 text-sm outline-none transition-all h-24 resize-none"
                  value={editProjectData.description}
                  onChange={e => setEditProjectData({ ...editProjectData, description: e.target.value })}
                />
              </div>
              <div className="space-y-1">
                <label className="text-xs font-bold text-[#5E6C84]">Target Deadline</label>
                <input
                  type="date"
                  className="w-full bg-white border-2 border-[#DFE1E6] focus:border-[#4C9AFF] rounded-[4px] py-2 px-3 text-sm outline-none transition-all"
                  value={editProjectData.deadline}
                  onChange={e => setEditProjectData({ ...editProjectData, deadline: e.target.value })}
                />
              </div>
              <div className="flex items-center justify-end gap-3 pt-4 border-t border-[#DFE1E6]">
                <button type="button" onClick={() => setIsEditProjectModalOpen(false)} className="px-4 py-2 text-sm font-bold text-[#42526E] hover:bg-[#F4F5F7] rounded-[5px]">Cancel</button>
                <button type="submit" className="bg-[#1F6FEB] text-white px-5 py-2 rounded-[5px] text-sm font-bold hover:bg-[#003484] transition-all">Save Changes</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Board Settings & Access Management Modal */}
      {isBoardSettingsOpen && (
        <div className="fixed inset-0 bg-[#091E42]/60 backdrop-blur-sm flex items-center justify-center z-[2000] p-[12px] sm:p-4">
          <div className="bg-white rounded-[11px] max-w-2xl w-full shadow-2xl max-h-[92vh] flex flex-col overflow-hidden animate-in fade-in zoom-in-95 duration-300">
            <div className="px-[16px] sm:px-6 py-[12px] sm:py-4 border-b border-[#DFE1E6] flex items-center justify-between bg-[#F4F5F7]/50 shrink-0">
              <div className="flex items-center gap-3 min-w-0">
                <Settings size={20} className="text-[#2F4EB8] shrink-0" />
                <h2 className="text-base sm:text-lg font-semibold text-[#2A262C] truncate">Board Settings & Access</h2>
              </div>
              <button onClick={() => setIsBoardSettingsOpen(false)} className="p-1 hover:bg-[#EBECF0] rounded text-[#42526E] transition-colors cursor-pointer shrink-0"><X size={20} /></button>
            </div>
            <div className="p-[16px] sm:p-6 overflow-y-auto flex-1 custom-scrollbar-wide">
              <div className="mb-6 sm:mb-8">
                <h3 className="text-[11px] font-bold text-[#69666D] uppercase tracking-[1.2px] mb-4 flex items-center gap-2">
                  <Users size={14} /> Team Access Management
                </h3>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {allUsers.filter(u => u.id !== project?.createdBy?.id).map(u => {
                    const isMember = project?.teamMembers?.some((m: any) => m.id === u.id);
                    return (
                      <button
                        key={u.id}
                        onClick={() => toggleMember(u.id)}
                        className={`flex items-center justify-between p-3 rounded-lg border-2 transition-all cursor-pointer ${isMember ? 'border-[#2F4EB8] bg-[#EFF3FD]' : 'border-[#DFE1E6] bg-white hover:border-[#2F4EB8]'}`}
                      >
                        <div className="flex items-center gap-3">
                          <div className={`w-8 h-8 rounded-full flex items-center justify-center text-[10px] font-bold text-white uppercase ${isMember ? 'bg-[#2F4EB8]' : 'bg-[#69666D]'}`}>{u.name ? u.name.charAt(0) : 'U'}</div>
                          <div className="text-left">
                            <p className={`text-sm font-bold ${isMember ? 'text-[#2F4EB8]' : 'text-[#172B4D]'}`}>{u.name || 'Collaborator'}</p>
                            <p className="text-[10px] text-[#5E6C84] truncate w-24">{u.role}</p>
                          </div>
                        </div>
                        {isMember ? <CheckCircle size={16} className="text-[#2F4EB8] shrink-0" /> : <Plus size={14} className="text-[#5E6C84]" />}
                      </button>
                    );
                  })}
                </div>
              </div>
              <div>
                <h3 className="text-[11px] font-bold text-[#69666D] uppercase tracking-[1.2px] mb-4 flex items-center gap-2">
                  <Layout size={14} /> Board Metadata
                </h3>
                <div className="p-4 bg-white rounded-lg border border-[#E3E8F3] shadow-2xs space-y-2">
                  <div className="flex justify-between text-xs">
                    <span className="text-[#6B778C] font-bold">Project Lead:</span>
                    <span className="text-[#172B4D] font-bold">{project?.createdBy?.name || 'Project Manager'}</span>
                  </div>
                  <div className="flex justify-between text-xs">
                    <span className="text-[#6B778C] font-bold">Active Members:</span>
                    <span className="text-[#172B4D] font-bold">{project?.teamMembers?.length || 0} collaborators</span>
                  </div>
                </div>
              </div>
            </div>
            <div className="px-[16px] sm:px-6 py-[12px] sm:py-4 bg-[#F4F5F7]/50 border-t border-[#DFE1E6] flex justify-end shrink-0">
              <button onClick={() => setIsBoardSettingsOpen(false)} className="bg-[#2F4EB8] text-white px-6 py-2 rounded text-sm font-bold hover:bg-[#233D96] transition-all cursor-pointer">Done</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default KanbanBoard;
