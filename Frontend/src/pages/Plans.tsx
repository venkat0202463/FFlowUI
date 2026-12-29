import React, { useState, useEffect, useMemo, useRef } from 'react';
import {
  Plus,
  ChevronRight,
  ChevronDown,
  Search,
  Zap,
  Check,
  CheckSquare,
  Bug,
  Bookmark,
  Layers,
  ArrowUp,
  ArrowRight,
  ArrowDown,
  X
} from 'lucide-react';
import api from '../services/api';
import type { Project, Task, User } from '../types';
import CreateIssueModal from '../components/CreateIssueModal';
import TaskDetailModal from '../components/TaskDetailModal';
import { getTaskCode } from '../services/projectUtils';
import { getAvatarStyle, getInitials } from '../services/avatarUtils';

interface WorkspacePlan {
  id: string;
  name: string;
  description: string;
  projectIds: number[];
  startDate: string;
  targetDate: string;
  status: 'ACTIVE' | 'PLANNING' | 'COMPLETED';
}

const DEFAULT_PLANS: WorkspacePlan[] = [
  {
    id: 'plan-1',
    name: 'Q4 Enterprise Product Roadmap',
    description: 'Track projects, epics, and tasks with clear ownership, milestones, and timelines.',
    projectIds: [],
    startDate: '2026-10-01',
    targetDate: '2026-12-31',
    status: 'ACTIVE'
  }
];

const getAvatarBg = (name?: string, role?: string) => {
  return getAvatarStyle(name, role);
};

const formatShortDate = (dateStr?: string | null) => {
  if (!dateStr) return '—';
  try {
    const d = new Date(dateStr);
    if (isNaN(d.getTime())) return '—';
    return d.toLocaleDateString('en-US', { day: 'numeric', month: 'short' });
  } catch {
    return '—';
  }
};

const TIMELINE_MONTHS = [
  'Jan 2026', 'Feb 2026', 'Mar 2026', 'Apr 2026', 'May 2026', 'Jun 2026',
  'Jul 2026', 'Aug 2026', 'Sep 2026', 'Oct 2026', 'Nov 2026', 'Dec 2026',
  'Jan 2027', 'Feb 2027', 'Mar 2027',
];
const TIMELINE_START = new Date('2026-01-01T00:00:00').getTime();
const TIMELINE_END = new Date('2027-03-31T23:59:59').getTime();
const TOTAL_TIMELINE_MS = TIMELINE_END - TIMELINE_START;
const TODAY_MS = Date.now();
const TODAY_PERCENT = Math.min(100, Math.max(0, ((TODAY_MS - TIMELINE_START) / TOTAL_TIMELINE_MS) * 100));

const getTimelineBar = (
  startStr?: string | null,
  dueStr?: string | null
) => {
  const now = Date.now();
  const start = startStr ? new Date(startStr).getTime() : now;
  const due = dueStr ? new Date(dueStr).getTime() : start + 14 * 86400000;

  const validStart = isNaN(start) ? now : start;
  const validDue = isNaN(due) ? validStart + 14 * 86400000 : due;

  const clampedStart = Math.max(TIMELINE_START, Math.min(validStart, TIMELINE_END));
  const clampedDue = Math.max(clampedStart + 86400000, Math.min(validDue, TIMELINE_END));

  const left = ((clampedStart - TIMELINE_START) / TOTAL_TIMELINE_MS) * 100;
  const width = Math.max(4, ((clampedDue - clampedStart) / TOTAL_TIMELINE_MS) * 100);

  return {
    left: `${Math.min(96, Math.max(0, left))}%`,
    width: `${Math.min(100 - left, Math.max(4, width))}%`
  };
};

const getProjectCode = (proj: Project) => {
  if ((proj as any).key) return String((proj as any).key).toUpperCase();
  const words = (proj.name || 'PRJ').trim().split(/\s+/);
  if (words.length >= 3) {
    return (words[0][0] + words[1][0] + words[2][0]).toUpperCase();
  }
  return (proj.name || 'PRJ').slice(0, 3).toUpperCase();
};

const Plans: React.FC = () => {
  const [projects, setProjects] = useState<Project[]>([]);
  const [tasks, setTasks] = useState<Task[]>([]);
  const [users, setUsers] = useState<User[]>([]);
  const [loading, setLoading] = useState(true);
  const [viewMode, setViewMode] = useState<'table' | 'timeline'>('timeline');
  const timelineScrollRef = React.useRef<HTMLDivElement>(null);

  // Local Storage for Plans
  const [plans, setPlans] = useState<WorkspacePlan[]>(() => {
    const saved = localStorage.getItem('workspace-plans');
    return saved ? JSON.parse(saved) : DEFAULT_PLANS;
  });
  const [selectedPlanId, setSelectedPlanId] = useState<string>(plans[0]?.id || '');

  // Hierarchical Row Expansion State
  const [expandedProjects, setExpandedProjects] = useState<Record<number, boolean>>({});
  const [expandedEpics, setExpandedEpics] = useState<Record<number, boolean>>({});

  // Modals & Issue Detail state
  const [isCreateModalOpen, setIsCreateModalOpen] = useState(false);
  const [selectedProjectIdForCreate, setSelectedProjectIdForCreate] = useState<number | null>(null);
  const [isDetailModalOpen, setIsDetailModalOpen] = useState(false);
  const [activeTaskId, setActiveTaskId] = useState<number | null>(null);

  // Toolbar & Filter States
  const [searchTerm, setSearchTerm] = useState('');
  const [issueTypeFilter, setIssueTypeFilter] = useState<'ALL' | 'EPIC' | 'TASK' | 'STORY' | 'BUG'>('ALL');
  const [statusFilter, setStatusFilter] = useState<string>('ALL');
  const [assigneeFilter, setAssigneeFilter] = useState<string>('ALL');

  const [visibleFields, setVisibleFields] = useState<Record<string, boolean>>({
    status: true,
    assignee: true,
    startDate: true,
    dueDate: true,
    priority: true
  });

  const [showFieldsDropdown, setShowFieldsDropdown] = useState(false);
  const [customFieldName, setCustomFieldName] = useState('');
  const [showTypeDropdown, setShowTypeDropdown] = useState(false);
  const [showStatusDropdown, setShowStatusDropdown] = useState(false);
  const [showAssigneeDropdown, setShowAssigneeDropdown] = useState(false);

  // Bulk Selection States
  const [selectedTaskIds, setSelectedTaskIds] = useState<number[]>([]);
  const [openDropdown, setOpenDropdown] = useState<'status' | 'priority' | 'assignee' | null>(null);

  const toolbarRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      const target = event.target as HTMLElement;
      if (!target.closest('.dropdown-container')) {
        setShowFieldsDropdown(false);
        setShowTypeDropdown(false);
        setShowStatusDropdown(false);
        setShowAssigneeDropdown(false);
      }
      if (!target.closest('.bulk-dropdown-container')) {
        setOpenDropdown(null);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const cleanTaskForPayload = (task: any) => {
    const cleaned = { ...task };
    delete cleaned.subTasks;
    delete cleaned.parentTask;
    delete cleaned.project;
    delete cleaned.assignee;
    delete cleaned.coAssignee;
    delete cleaned.reporter;
    delete cleaned.sprint;
    return cleaned;
  };

  const handleToggleTaskSelection = (taskId: number) => {
    setSelectedTaskIds((prev) =>
      prev.includes(taskId) ? prev.filter((id) => id !== taskId) : [...prev, taskId]
    );
  };

  const handleToggleProjectSelection = (taskIds: number[], checked: boolean) => {
    if (checked) {
      setSelectedTaskIds((prev) => Array.from(new Set([...prev, ...taskIds])));
    } else {
      setSelectedTaskIds((prev) => prev.filter((id) => !taskIds.includes(id)));
    }
  };

  const handleToggleAllSelection = (checked: boolean) => {
    if (checked) {
      setSelectedTaskIds(tasks.map((t) => t.id));
    } else {
      setSelectedTaskIds([]);
    }
  };

  const handleBulkStatusUpdate = async (newStatus: string) => {
    try {
      setLoading(true);
      const updatePromises = selectedTaskIds.map((id) => {
        const originalTask = tasks.find((t) => t.id === id);
        if (!originalTask) return Promise.resolve();
        const cleanedTask = cleanTaskForPayload(originalTask);
        cleanedTask.status = newStatus;
        return api.put(`/tasks/${id}`, {
          task: cleanedTask,
          projectId: originalTask.projectId || originalTask.project?.id || null,
          assigneeId: originalTask.assigneeId || originalTask.assignee?.id || null,
          sprintId: originalTask.sprintId || originalTask.sprint?.id || null,
          parentId: originalTask.parentId || originalTask.parentTask?.id || null,
          coAssigneeId: originalTask.coAssigneeId || originalTask.coAssignee?.id || null,
          reporterId: originalTask.reporterId || originalTask.reporter?.id || null
        });
      });
      await Promise.all(updatePromises);
      setSelectedTaskIds([]);
      setOpenDropdown(null);
      await fetchData();
    } catch (err) {
      console.error('Failed to bulk update status:', err);
    } finally {
      setLoading(false);
    }
  };

  const handleBulkPriorityUpdate = async (newPriority: string) => {
    try {
      setLoading(true);
      const updatePromises = selectedTaskIds.map((id) => {
        const originalTask = tasks.find((t) => t.id === id);
        if (!originalTask) return Promise.resolve();
        const cleanedTask = cleanTaskForPayload(originalTask);
        cleanedTask.priority = newPriority;
        return api.put(`/tasks/${id}`, {
          task: cleanedTask,
          projectId: originalTask.projectId || originalTask.project?.id || null,
          assigneeId: originalTask.assigneeId || originalTask.assignee?.id || null,
          sprintId: originalTask.sprintId || originalTask.sprint?.id || null,
          parentId: originalTask.parentId || originalTask.parentTask?.id || null,
          coAssigneeId: originalTask.coAssigneeId || originalTask.coAssignee?.id || null,
          reporterId: originalTask.reporterId || originalTask.reporter?.id || null
        });
      });
      await Promise.all(updatePromises);
      setSelectedTaskIds([]);
      setOpenDropdown(null);
      await fetchData();
    } catch (err) {
      console.error('Failed to bulk update priority:', err);
    } finally {
      setLoading(false);
    }
  };

  const handleBulkDelete = async () => {
    if (!window.confirm(`Are you sure you want to delete these ${selectedTaskIds.length} tasks?`)) return;
    try {
      setLoading(true);
      const deletePromises = selectedTaskIds.map((id) => api.delete(`/tasks/${id}`));
      await Promise.all(deletePromises);
      setSelectedTaskIds([]);
      await fetchData();
    } catch (err) {
      console.error('Failed to bulk delete tasks:', err);
    } finally {
      setLoading(false);
    }
  };

  const handleBulkAssigneeUpdate = async (newAssigneeId: number | null) => {
    try {
      setLoading(true);
      const updatePromises = selectedTaskIds.map((id) => {
        const originalTask = tasks.find((t) => t.id === id);
        if (!originalTask) return Promise.resolve();
        const cleanedTask = cleanTaskForPayload(originalTask);
        return api.put(`/tasks/${id}`, {
          task: cleanedTask,
          projectId: originalTask.projectId || originalTask.project?.id || null,
          assigneeId: newAssigneeId,
          sprintId: originalTask.sprintId || originalTask.sprint?.id || null,
          parentId: originalTask.parentId || originalTask.parentTask?.id || null,
          coAssigneeId: originalTask.coAssigneeId || originalTask.coAssignee?.id || null,
          reporterId: originalTask.reporterId || originalTask.reporter?.id || null
        });
      });
      await Promise.all(updatePromises);
      setSelectedTaskIds([]);
      setOpenDropdown(null);
      await fetchData();
    } catch (err) {
      console.error('Failed to bulk update assignee:', err);
    } finally {
      setLoading(false);
    }
  };

  const fetchData = async () => {
    try {
      const [projRes, tasksRes, usersRes] = await Promise.all([
        api.get('/projects'),
        api.get('/tasks'),
        api.get('/auth/users')
      ]);

      const fetchedProjects = projRes.data || [];
      const rawTasks: Task[] = tasksRes.data || [];

      // In Plans module, only display tasks after manager approval
      const approvedTasks = rawTasks.filter((t: Task) => {
        if (!t.status) return true;
        const upper = t.status.trim().toUpperCase();
        return (
          upper !== 'PENDING PM REVIEW' &&
          upper !== 'AWAITING CLARIFICATION' &&
          upper !== 'REJECTED'
        );
      });

      setProjects(fetchedProjects);
      setTasks(approvedTasks);
      setUsers(usersRes.data || []);

      // Auto-include all projects in plans
      setPlans((prevPlans) => {
        const updated = prevPlans.map((p) => {
          const missingIds = fetchedProjects
            .map((proj: Project) => proj.id)
            .filter((id: number) => !p.projectIds.includes(id));
          if (missingIds.length > 0) {
            return { ...p, projectIds: [...p.projectIds, ...missingIds] };
          }
          return p;
        });
        return updated;
      });

      // Keep collapsed by default; only expand when user clicks on dropdown chevron
      setExpandedProjects({});
      setExpandedEpics({});
    } catch (err) {
      console.error('Error fetching plans data:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchData();
  }, []);

  useEffect(() => {
    localStorage.setItem('workspace-plans', JSON.stringify(plans));
  }, [plans]);

  const selectedPlan = useMemo(() => {
    return plans.find((p) => p.id === selectedPlanId) || plans[0] || null;
  }, [plans, selectedPlanId]);

  const isSearchActive = Boolean(searchTerm.trim());

  // Filter tasks matching toolbar selections
  const filteredTasks = useMemo(() => {
    const term = searchTerm.trim().toLowerCase();

    const matchesFiltersDirectly = (t: Task) => {
      // Type Filter
      if (issueTypeFilter !== 'ALL') {
        const type = (t.issueType || 'TASK').toUpperCase();
        if (type !== issueTypeFilter) return false;
      }

      // Status Filter
      if (statusFilter !== 'ALL') {
        const norm = (t.status || '').toUpperCase();
        if (statusFilter === 'DONE' && !norm.includes('DONE')) return false;
        if (statusFilter === 'IN_PROGRESS' && !norm.includes('PROGRESS')) return false;
        if (statusFilter === 'IN_REVIEW' && !norm.includes('REVIEW')) return false;
        if (statusFilter === 'UAT' && !norm.includes('UAT')) return false;
        if (statusFilter === 'TODO' && (norm.includes('PROGRESS') || norm.includes('DONE') || norm.includes('REVIEW'))) return false;
      }

      // Assignee Filter
      if (assigneeFilter !== 'ALL') {
        if (String(t.assigneeId || t.assignee?.id) !== assigneeFilter) return false;
      }

      // Search Filter
      if (term) {
        const associatedProject = projects.find(
          (p) => p.id === (t.projectId || (t.project && t.project.id))
        );
        const projName = (associatedProject?.name || t.project?.name || '').toLowerCase();
        const projCode = associatedProject ? getProjectCode(associatedProject).toLowerCase() : '';
        const code = getTaskCode(t.id, associatedProject?.name || t.project?.name, t.projectSequence).toLowerCase();
        const title = (t.title || '').toLowerCase();
        const assignee = (t.assignee?.name || '').toLowerCase();
        const status = (t.status || '').toLowerCase();
        const priority = (t.priority || '').toLowerCase();
        const issueType = (t.issueType || '').toLowerCase();
        const desc = (t.description || '').toLowerCase();

        const match =
          title.includes(term) ||
          code.includes(term) ||
          projName.includes(term) ||
          projCode.includes(term) ||
          assignee.includes(term) ||
          status.includes(term) ||
          priority.includes(term) ||
          issueType.includes(term) ||
          desc.includes(term);

        if (!match) return false;
      }

      return true;
    };

    const directlyMatchedTasks = tasks.filter(matchesFiltersDirectly);
    const directlyMatchedIds = new Set(directlyMatchedTasks.map((t) => t.id));

    // Also include parent epics if any of their child tasks matched
    const parentEpicIdsToInclude = new Set<number>();
    directlyMatchedTasks.forEach((t) => {
      const parentId = t.parentId || t.parentTask?.id;
      if (parentId) {
        parentEpicIdsToInclude.add(parentId);
      }
    });

    return tasks.filter((t) => directlyMatchedIds.has(t.id) || parentEpicIdsToInclude.has(t.id));
  }, [tasks, projects, issueTypeFilter, statusFilter, assigneeFilter, searchTerm]);

  const basePlanProjects = useMemo(() => {
    if (!selectedPlan) return projects;
    const filtered = projects.filter((p) => selectedPlan.projectIds.includes(p.id));
    return filtered.length > 0 ? filtered : projects;
  }, [projects, selectedPlan]);

  const planProjects = useMemo(() => {
    const term = searchTerm.trim().toLowerCase();
    const hasTypeFilter = issueTypeFilter !== 'ALL';
    const hasStatusFilter = statusFilter !== 'ALL';
    const hasAssigneeFilter = assigneeFilter !== 'ALL';
    const hasAnyFilter = Boolean(term || hasTypeFilter || hasStatusFilter || hasAssigneeFilter);

    if (!hasAnyFilter) {
      return basePlanProjects;
    }

    return basePlanProjects.filter((proj) => {
      // Direct project match check
      const isProjectDirectMatch = term
        ? (proj.name || '').toLowerCase().includes(term) ||
          getProjectCode(proj).toLowerCase().includes(term) ||
          (proj.createdBy?.name || '').toLowerCase().includes(term) ||
          String((proj as any).key || '').toLowerCase().includes(term) ||
          String((proj as any).description || '').toLowerCase().includes(term)
        : false;

      // Project tasks that match active filters
      const projTasks = filteredTasks.filter(
        (t) => t.projectId === proj.id || (t.project && t.project.id === proj.id)
      );

      if (term) {
        // If searching:
        // Project comes if project itself matches, or if any tasks inside it match
        if (isProjectDirectMatch) {
          // If dropdown filters are also set, only show if project has tasks matching those filters
          if (hasTypeFilter || hasStatusFilter || hasAssigneeFilter) {
            return projTasks.length > 0;
          }
          return true;
        }
        return projTasks.length > 0;
      }

      // If no search query, but dropdown filters are active:
      return projTasks.length > 0;
    });
  }, [basePlanProjects, filteredTasks, searchTerm, issueTypeFilter, statusFilter, assigneeFilter]);

  const toggleProjectExpand = (projectId: number) => {
    setExpandedProjects((prev) => {
      const current = prev[projectId] !== undefined ? prev[projectId] : isSearchActive;
      return {
        ...prev,
        [projectId]: !current
      };
    });
  };

  const toggleEpicExpand = (epicId: number) => {
    setExpandedEpics((prev) => {
      const current = prev[epicId] !== undefined ? prev[epicId] : isSearchActive;
      return {
        ...prev,
        [epicId]: !current
      };
    });
  };

  const openTaskDetail = (taskId: number) => {
    setActiveTaskId(taskId);
    setIsDetailModalOpen(true);
  };

  const handleCreateWorkItemClick = (projectId?: number) => {
    setSelectedProjectIdForCreate(projectId || planProjects[0]?.id || 1);
    setIsCreateModalOpen(true);
  };

  // Render Status Pill matching Image 1 & Image 2
  const renderStatusPill = (status?: string) => {
    const norm = (status || 'TO DO').toUpperCase();

    if (norm.includes('DONE') || norm.includes('COMPLET')) {
      return (
        <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-[4px] text-[11px] font-bold bg-[#2A262C] text-white shadow-2xs">
          <span className="w-1.5 h-1.5 rounded-full bg-white shrink-0" />
          <span>Done</span>
        </span>
      );
    }

    if (norm.includes('PROGRESS')) {
      return (
        <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-[4px] text-[11px] font-semibold bg-[#EFF3FD] text-[#233D96] shadow-2xs">
          <svg className="w-3 h-3 shrink-0" viewBox="0 0 16 16" fill="none">
            <circle cx="8" cy="8" r="6" stroke="#233D96" strokeWidth="1.8" />
            <path d="M8 2 A6 6 0 0 0 8 14 Z" fill="#233D96" />
          </svg>
          <span>In progress</span>
        </span>
      );
    }

    if (norm.includes('REVIEW')) {
      return (
        <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-[4px] text-[11px] font-semibold bg-[#D1E7FC] text-[#233D96] shadow-2xs">
          <svg className="w-3 h-3 shrink-0" viewBox="0 0 16 16" fill="none">
            <circle cx="8" cy="8" r="6.2" stroke="#233D96" strokeWidth="2.2" />
            <circle cx="8" cy="8" r="2.2" fill="#233D96" />
          </svg>
          <span>In review</span>
        </span>
      );
    }

    if (norm.includes('UAT')) {
      return (
        <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-[4px] text-[11px] font-semibold bg-[#A9C3F2] text-[#2A262C] shadow-2xs">
          <svg className="w-2.5 h-2.5 shrink-0" viewBox="0 0 12 12" fill="#2A262C">
            <path d="M6 1 L11 6 L6 11 L1 6 Z" />
          </svg>
          <span>UAT</span>
        </span>
      );
    }

    return (
      <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-[4px] text-[11px] font-semibold bg-[#E3E8F3] text-[#2A262C] shadow-2xs">
        <svg className="w-3 h-3 shrink-0" viewBox="0 0 16 16" fill="none">
          <circle cx="8" cy="8" r="6" stroke="#2A262C" strokeWidth="1.8" />
        </svg>
        <span>To do</span>
      </span>
    );
  };

  // Render Priority Badge matching Image 2
  const renderPriority = (priority?: string) => {
    const norm = (priority || 'MEDIUM').toUpperCase();
    if (norm === 'HIGH') {
      return (
        <span className="inline-flex items-center gap-1 text-xs font-semibold text-[#B42318]">
          <ArrowUp size={12} strokeWidth={2.5} />
          <span>High</span>
        </span>
      );
    }
    if (norm === 'LOW') {
      return (
        <span className="inline-flex items-center gap-1 text-xs font-semibold text-[#69666D]">
          <ArrowDown size={12} strokeWidth={2.5} />
          <span>Low</span>
        </span>
      );
    }
    return (
      <span className="inline-flex items-center gap-1 text-xs font-semibold text-[#3E60DA]">
        <ArrowRight size={12} strokeWidth={2.5} />
        <span>Medium</span>
      </span>
    );
  };



  const builtInFields = ['status', 'assignee', 'startDate', 'dueDate', 'priority'];
  const customFields = Object.keys(visibleFields).filter((f) => !builtInFields.includes(f) && visibleFields[f]);

  // Unified CSS Grid column definition to guarantee 100% straight vertical alignment
  const gridTemplate = useMemo(() => {
    const frCols = ['minmax(180px, 2.5fr)'];
    if (visibleFields.status) frCols.push('minmax(110px, 1fr)');
    if (visibleFields.assignee) frCols.push('minmax(130px, 1.3fr)');
    if (visibleFields.startDate) frCols.push('minmax(95px, 0.9fr)');
    if (visibleFields.dueDate) frCols.push('minmax(95px, 0.9fr)');
    if (visibleFields.priority) frCols.push('minmax(95px, 0.9fr)');
    customFields.forEach(() => frCols.push('minmax(95px, 0.9fr)'));
    if (viewMode === 'timeline') frCols.push('minmax(1500px, 4.5fr)');
    return frCols.join(' ');
  }, [visibleFields, viewMode]);

  return (
    <div className="w-full p-4 md:p-8 max-w-[1600px] mx-auto animate-in fade-in duration-300">
      {/* TOP HEADER SECTION matching Image 2 */}
      <div className="flex flex-col md:flex-row md:items-start justify-between gap-4 mb-6">
        <div>
          {/* Eyebrow: 11 / 700 / +1.4 */}
          <div className="eyebrow-label mb-1.5">
            <span className="eyebrow-square" />
            <span>Enterprise Portfolio Plans</span>
          </div>

          {/* Page Title: 32 / 500 / -1.2 */}
          <h1 className="page-title">
            Plan your entire portfolio, <span className="text-[#3E60DA]">all in one view.</span>
          </h1>

          {/* Subtitle: 14 / 400 / 1.55 */}
          <p className="body-copy text-[#69666D] mt-1">
            Track projects, epics, and tasks with clear ownership, milestones, and timelines.
          </p>
        </div>

        {/* Top Right Action Buttons matching Image 2 */}
        <div className="grid grid-cols-2 sm:flex sm:items-center gap-2.5 shrink-0 w-full sm:w-auto self-start">
          {/* + Add Fields Dropdown Button */}
          <div className="relative dropdown-container">
            <button
              type="button"
              onClick={() => setShowFieldsDropdown((prev) => !prev)}
              className="w-full sm:w-auto justify-center bg-white hover:bg-[#F8FAFE] border border-[#E3E8F3] text-[#2A262C] px-3.5 py-2 rounded-[5px] text-xs font-semibold transition-all flex items-center gap-1.5 shadow-2xs cursor-pointer whitespace-nowrap"
            >
              <Plus size={14} className="shrink-0" />
              <span>Add Fields</span>
            </button>

            {showFieldsDropdown && (
              <div className="absolute left-0 sm:left-auto sm:right-0 top-[calc(100%+6px)] bg-white border border-[#E3E8F3] rounded-[9px] shadow-xl py-2 w-48 z-40 animate-in fade-in slide-in-from-top-1 duration-150 text-xs">
                <div className="px-3 py-1 text-[10px] font-bold text-[#69666D] uppercase tracking-wider">
                  Toggle Columns
                </div>
                {Object.keys(visibleFields).map((field) => (
                  <label
                    key={field}
                    className="flex items-center gap-2 px-3 py-1.5 hover:bg-[#F8FAFE] cursor-pointer text-[#2A262C] font-medium"
                  >
                    <input
                      type="checkbox"
                      checked={visibleFields[field]}
                      onChange={() =>
                        setVisibleFields((prev) => ({ ...prev, [field]: !prev[field] }))
                      }
                      className="rounded border-[#E3E8F3] text-[#3E60DA] focus:ring-0"
                    />
                    <span className="capitalize">{field.replace(/([A-Z])/g, ' $1')}</span>
                  </label>
                ))}
                <div className="mt-1.5 pt-1.5 px-2.5 border-t border-[#E3E8F3] flex items-center gap-1.5">
                  <input
                    type="text"
                    value={customFieldName}
                    onChange={(e) => setCustomFieldName(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' && customFieldName.trim()) {
                        e.preventDefault();
                        const key = customFieldName.trim();
                        setVisibleFields((prev) => ({ ...prev, [key]: true }));
                        setCustomFieldName('');
                      }
                    }}
                    placeholder="New field name..."
                    className="w-full px-2 py-1 text-[11px] border border-[#E3E8F3] rounded focus:outline-none focus:border-[#3E60DA]"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      if (!customFieldName.trim()) return;
                      const key = customFieldName.trim();
                      setVisibleFields((prev) => ({ ...prev, [key]: true }));
                      setCustomFieldName('');
                    }}
                    className="px-2 py-1 bg-[#2F4EB8] text-white text-[11px] font-semibold rounded hover:bg-[#233D96] shrink-0"
                  >
                    Add
                  </button>
                </div>
              </div>
            )}
          </div>

          {/* + Create work Button matching Image 2 */}
          <button
            type="button"
            onClick={() => handleCreateWorkItemClick()}
            className="w-full sm:w-auto justify-center bg-[#2F4EB8] hover:bg-[#233D96] text-white px-4 py-2 rounded-[5px] text-xs font-semibold transition-all flex items-center gap-1.5 shadow-sm active:scale-95 cursor-pointer whitespace-nowrap"
          >
            <Plus size={14} className="shrink-0" />
            <span>Create work</span>
          </button>
        </div>
      </div>

      {/* FILTER TOOLBAR matching Image 2 */}
      <div
        ref={toolbarRef}
        className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 mb-4 text-xs"
      >
        {/* Left Side: Search + Dropdown Filters */}
        <div className="flex flex-col sm:flex-row sm:flex-wrap items-stretch sm:items-center gap-2.5 w-full lg:w-auto">
          {/* Search plans input */}
          <div className="relative w-full sm:w-56">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-[#69666D] w-3.5 h-3.5 pointer-events-none" />
            <input
              type="text"
              placeholder="Search plans"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="w-full pl-8 pr-8 py-1.5 bg-white border border-[#E3E8F3] rounded-[4px] text-xs text-[#2A262C] placeholder-[#69666D] focus:outline-none focus:ring-2 focus:ring-[#3E60DA]/20 focus:border-[#3E60DA] transition-all"
            />
            {searchTerm && (
              <button
                type="button"
                onClick={() => setSearchTerm('')}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[#69666D] hover:text-[#2A262C] p-0.5 rounded cursor-pointer transition-colors"
                title="Clear search"
              >
                <X size={13} />
              </button>
            )}
          </div>

          <div className="grid grid-cols-2 sm:flex sm:flex-wrap items-center gap-2 sm:gap-2.5">
          {/* Type Dropdown */}
          <div className="relative dropdown-container">
            <button
              type="button"
              onClick={() => {
                setShowTypeDropdown((prev) => !prev);
                setShowStatusDropdown(false);
                setShowAssigneeDropdown(false);
              }}
              className="w-full sm:w-auto justify-between sm:justify-start px-3 py-1.5 bg-white border border-[#E3E8F3] rounded-[5px] font-medium text-[#2A262C] hover:bg-[#F8FAFE] flex items-center gap-1.5 shadow-2xs cursor-pointer"
            >
              <span className="truncate">Type: {issueTypeFilter === 'ALL' ? 'All work' : issueTypeFilter}</span>
              <ChevronDown size={13} className="text-[#69666D] shrink-0" />
            </button>
            {showTypeDropdown && (
              <div className="absolute left-0 top-[calc(100%+4px)] bg-white border border-[#E3E8F3] rounded-[9px] shadow-lg py-1 w-36 z-30 animate-in fade-in duration-150">
                {(['ALL', 'EPIC', 'TASK', 'STORY', 'BUG'] as const).map((type) => (
                  <button
                    key={type}
                    type="button"
                    onClick={() => {
                      setIssueTypeFilter(type);
                      setShowTypeDropdown(false);
                    }}
                    className={`w-full text-left px-3 py-1.5 hover:bg-[#F8FAFE] ${
                      issueTypeFilter === type ? 'font-bold text-[#3E60DA] bg-[#EFF3FD]' : 'text-[#2A262C]'
                    }`}
                  >
                    {type === 'ALL' ? 'All work' : type}
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Status Dropdown */}
          <div className="relative dropdown-container">
            <button
              type="button"
              onClick={() => {
                setShowStatusDropdown((prev) => !prev);
                setShowTypeDropdown(false);
                setShowAssigneeDropdown(false);
              }}
              className="w-full sm:w-auto justify-between sm:justify-start px-3 py-1.5 bg-white border border-[#E3E8F3] rounded-[5px] font-medium text-[#2A262C] hover:bg-[#F8FAFE] flex items-center gap-1.5 shadow-2xs cursor-pointer"
            >
              <span className="truncate">Status: {statusFilter === 'ALL' ? 'Any' : statusFilter.replace('_', ' ')}</span>
              <ChevronDown size={13} className="text-[#69666D] shrink-0" />
            </button>
            {showStatusDropdown && (
              <div className="absolute right-0 sm:right-auto sm:left-0 top-[calc(100%+4px)] bg-white border border-[#E3E8F3] rounded-[9px] shadow-lg py-1 w-36 z-30 animate-in fade-in duration-150">
                {['ALL', 'TODO', 'IN_PROGRESS', 'IN_REVIEW', 'DONE', 'UAT'].map((st) => (
                  <button
                    key={st}
                    type="button"
                    onClick={() => {
                      setStatusFilter(st);
                      setShowStatusDropdown(false);
                    }}
                    className={`w-full text-left px-3 py-1.5 hover:bg-[#F8FAFE] ${
                      statusFilter === st ? 'font-bold text-[#3E60DA] bg-[#EFF3FD]' : 'text-[#2A262C]'
                    }`}
                  >
                    {st === 'ALL' ? 'Any' : st.replace('_', ' ')}
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Assignee Dropdown */}
          <div className="relative dropdown-container col-span-2 sm:col-span-1">
            <button
              type="button"
              onClick={() => {
                setShowAssigneeDropdown((prev) => !prev);
                setShowTypeDropdown(false);
                setShowStatusDropdown(false);
              }}
              className="w-full sm:w-auto justify-between sm:justify-start px-3 py-1.5 bg-white border border-[#E3E8F3] rounded-[5px] font-medium text-[#2A262C] hover:bg-[#F8FAFE] flex items-center gap-1.5 shadow-2xs cursor-pointer"
            >
              <span className="truncate">
                Assignee:{' '}
                {assigneeFilter === 'ALL'
                  ? 'Anyone'
                  : users.find((u) => String(u.id) === assigneeFilter)?.name || 'Anyone'}
              </span>
              <ChevronDown size={13} className="text-[#69666D] shrink-0" />
            </button>
            {showAssigneeDropdown && (
              <div className="absolute left-0 top-[calc(100%+4px)] bg-white border border-[#E3E8F3] rounded-[9px] shadow-lg py-1 w-44 z-30 animate-in fade-in duration-150 max-h-48 overflow-y-auto custom-scrollbar">
                <button
                  type="button"
                  onClick={() => {
                    setAssigneeFilter('ALL');
                    setShowAssigneeDropdown(false);
                  }}
                  className={`w-full text-left px-3 py-1.5 hover:bg-[#F8FAFE] ${
                    assigneeFilter === 'ALL' ? 'font-bold text-[#3E60DA] bg-[#EFF3FD]' : 'text-[#2A262C]'
                  }`}
                >
                  Anyone
                </button>
                {(() => {
                  const expandedProjIds = Object.keys(expandedProjects)
                    .filter((id) => expandedProjects[Number(id)])
                    .map(Number);
                  let filteredUsers = users;
                  if (expandedProjIds.length > 0) {
                    const memberIds = new Set<number>();
                    projects.forEach((p) => {
                      if (expandedProjIds.includes(p.id)) {
                        if (p.createdBy?.id) memberIds.add(p.createdBy.id);
                        p.teamMembers?.forEach((m: any) => {
                          if (m.id) memberIds.add(m.id);
                        });
                      }
                    });
                    tasks.forEach((t) => {
                      const pid = t.project?.id;
                      if (pid && expandedProjIds.includes(pid) && t.assignee?.id) {
                        memberIds.add(t.assignee.id);
                      }
                    });
                    filteredUsers = users.filter((u) => memberIds.has(u.id));
                  }
                  return filteredUsers.map((u) => (
                    <button
                      key={u.id}
                      type="button"
                      onClick={() => {
                        setAssigneeFilter(String(u.id));
                        setShowAssigneeDropdown(false);
                      }}
                      className={`w-full text-left px-3 py-1.5 hover:bg-[#F8FAFE] truncate ${
                        assigneeFilter === String(u.id)
                          ? 'font-bold text-[#3E60DA] bg-[#EFF3FD]'
                          : 'text-[#2A262C]'
                      }`}
                    >
                      {u.name}
                    </button>
                  ));
                })()}
              </div>
            )}
          </div>
          </div>
        </div>

        {/* Right Side: View Switcher matching Image 1: Table | Table + timeline */}
        <div className="grid grid-cols-2 sm:inline-flex w-full sm:w-auto bg-white p-1 rounded-[6px] text-xs font-medium gap-1 border border-[#D5DBEA] shadow-2xs">
          <button
            type="button"
            onClick={() => setViewMode('table')}
            className={`px-3.5 py-1.5 rounded-[5px] transition-all cursor-pointer text-center whitespace-nowrap ${
              viewMode === 'table'
                ? 'bg-[#EFF3FD] text-[#2F4EB8] font-semibold'
                : 'text-[#69666D] hover:text-[#2A262C]'
            }`}
          >
            Table
          </button>
          <button
            type="button"
            onClick={() => setViewMode('timeline')}
            className={`px-3.5 py-1.5 rounded-[5px] transition-all cursor-pointer text-center whitespace-nowrap ${
              viewMode === 'timeline'
                ? 'bg-[#EFF3FD] text-[#2F4EB8] font-semibold'
                : 'text-[#69666D] hover:text-[#2A262C]'
            }`}
          >
            Table + timeline
          </button>
        </div>
      </div>

      {/* MAIN PLANS TREE TABLE */}
      <div ref={timelineScrollRef} className="bg-white border border-[#E3E8F3] rounded-[9px] shadow-2xs overflow-x-scroll overflow-y-auto max-h-[calc(100vh-260px)]">
        {/* TABLE HEADERS ROW */}
        <div
          style={{ display: 'grid', gridTemplateColumns: gridTemplate }}
          className="items-center border-b border-[#E3E8F3] bg-[#F8FAFE] text-[11px] font-bold text-[#69666D] uppercase tracking-[1.2px] py-1.5 px-4 select-none min-w-fit"
        >
          {/* Work Column */}
          <div>WORK</div>

          {/* Status Column */}
          {visibleFields.status && <div>STATUS</div>}

          {/* Assignee Column */}
          {visibleFields.assignee && <div>ASSIGNEE</div>}

          {/* Start Column */}
          {visibleFields.startDate && <div>START</div>}

          {/* Due Column */}
          {visibleFields.dueDate && <div>DUE</div>}

          {/* Priority Column */}
          {visibleFields.priority && <div>PRIORITY</div>}
          {customFields.map((f) => (
            <div key={f} className="uppercase truncate">{f}</div>
          ))}

          {/* Timeline Column Header */}
          {viewMode === 'timeline' && (
            <div className="relative h-full flex items-end border-l border-[#E3E8F3] px-1 pt-4 pb-1 select-none">
              <div
                style={{ gridTemplateColumns: `repeat(${TIMELINE_MONTHS.length}, minmax(0, 1fr))` }}
                className="grid w-full text-center text-[10px] font-bold text-[#69666D] relative z-20"
              >
                {TIMELINE_MONTHS.map((m) => (
                  <div key={m} className="border-r border-[#E3E8F3]/60 py-0.5">{m}</div>
                ))}
              </div>
              <div
                style={{ left: `${TODAY_PERCENT}%` }}
                className="absolute top-0 bottom-0 w-0.5 z-10 pointer-events-none"
                title="Today"
              >
                <span className="absolute top-0 left-1/2 -translate-x-1/2 text-[8px] font-bold bg-[#EF4444] text-white px-1.5 py-[2px] rounded-[3px] leading-none whitespace-nowrap shadow-2xs">
                  Today
                </span>
                <span className="absolute top-3.5 bottom-0 left-0 w-0.5 bg-[#EF4444]" />
              </div>
            </div>
          )}
        </div>

        {/* TREE HIERARCHY ROWS */}
        {loading ? (
          <div className="flex justify-center items-center py-24">
            <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-[#3E60DA]"></div>
          </div>
        ) : planProjects.length === 0 ? (
          <div className="py-20 text-center text-[#69666D]">
            <Layers className="w-12 h-12 text-[#E3E8F3] mx-auto mb-3" />
            <p className="text-sm font-semibold text-[#2A262C]">
              {searchTerm.trim() ? 'No matching projects or work found' : 'No projects found'}
            </p>
            <p className="text-xs text-[#69666D] mt-1 max-w-sm mx-auto">
              {searchTerm.trim()
                ? `No plans, projects, or tasks match "${searchTerm.trim()}". Try checking for spelling or adjusting filters.`
                : 'Create your first project to view portfolio plans.'}
            </p>
            {searchTerm.trim() && (
              <button
                type="button"
                onClick={() => setSearchTerm('')}
                className="mt-3 px-3 py-1.5 bg-[#EFF3FD] text-[#2F4EB8] hover:bg-[#3E60DA] hover:text-white rounded-[5px] text-xs font-semibold transition-all cursor-pointer inline-flex items-center gap-1.5"
              >
                <X size={12} />
                <span>Clear search</span>
              </button>
            )}
          </div>
        ) : (
          <div className="divide-y divide-[#E3E8F3]">
            {planProjects.map((proj) => {
              const isProjectExpanded =
                expandedProjects[proj.id] !== undefined
                  ? expandedProjects[proj.id]
                  : isSearchActive;
              const projTasks = filteredTasks.filter(
                (t) => t.projectId === proj.id || (t.project && t.project.id === proj.id)
              );

              // Determine project dominant priority based on highest task count
              const priorityCounts = { HIGH: 0, MEDIUM: 0, LOW: 0 };
              projTasks.forEach((t) => {
                const p = (t.priority || 'MEDIUM').toUpperCase();
                if (p === 'HIGH' || p === 'URGENT') priorityCounts.HIGH++;
                else if (p === 'LOW') priorityCounts.LOW++;
                else priorityCounts.MEDIUM++;
              });

              let dominantProjectPriority: string | null = null;
              if (projTasks.length > 0) {
                let maxCount = -1;
                (['HIGH', 'MEDIUM', 'LOW'] as const).forEach((p) => {
                  if (priorityCounts[p] > maxCount) {
                    maxCount = priorityCounts[p];
                    dominantProjectPriority = p;
                  }
                });
              }

              // Extract epics and direct child tasks
              const epics = projTasks.filter((t) => (t.issueType || '').toUpperCase() === 'EPIC');
              const directTasks = projTasks.filter(
                (t) =>
                  (t.issueType || '').toUpperCase() !== 'EPIC' &&
                  (!t.parentId || !epics.some((e) => e.id === t.parentId))
              );

              // Project date range
              const startDates = projTasks
                .map((t) => (t.createdAt ? new Date(t.createdAt).getTime() : NaN))
                .filter((n) => !isNaN(n));
              const dueDates = projTasks
                .map((t) => (t.dueDate ? new Date(t.dueDate).getTime() : NaN))
                .filter((n) => !isNaN(n));

              const earliestStart = startDates.length > 0 ? new Date(Math.min(...startDates)).toISOString() : null;
              const latestDue = dueDates.length > 0 ? new Date(Math.max(...dueDates)).toISOString() : null;

              return (
                <div key={proj.id} className="flex flex-col">
                  {/* LEVEL 1: PROJECT ROW */}
                  <div
                    style={{ display: 'grid', gridTemplateColumns: gridTemplate }}
                    className="items-center py-3 px-4 hover:bg-[#F8FAFE] transition-colors select-none group border-b border-[#E3E8F3] min-w-fit"
                  >
                    {/* WORK (Project title with pill code) */}
                    <div className="flex items-center gap-2 overflow-hidden pr-2">
                      <button
                        type="button"
                        onClick={() => toggleProjectExpand(proj.id)}
                        className="p-0.5 hover:bg-[#E3E8F3] rounded text-[#69666D] cursor-pointer shrink-0 transition-transform"
                      >
                        {isProjectExpanded ? <ChevronDown size={14} /> : <ChevronRight size={14} />}
                      </button>

                      {/* Project Tag: e.g. ATL in solid dark blue */}
                      <span className="bg-[#233D96] text-white text-[10px] font-bold px-1.5 py-0.5 rounded-[4px] shrink-0 tracking-wide">
                        {getProjectCode(proj)}
                      </span>

                      {/* Project Name */}
                      <span className="font-semibold text-sm text-[#2A262C] max-w-[180px] truncate" title={proj.name}>
                        {proj.name}
                      </span>
                    </div>

                    {/* STATUS */}
                    {visibleFields.status && (
                      <div className="flex items-center">
                        {renderStatusPill(projTasks.length > 0 ? 'IN_PROGRESS' : 'TO_DO')}
                      </div>
                    )}

                    {/* ASSIGNEE (Project Lead) */}
                    {visibleFields.assignee && (
                      <div className="flex items-center gap-1.5 overflow-hidden">
                        <span
                          className={`w-5 h-5 rounded-full text-[9px] font-bold flex items-center justify-center shrink-0 ${getAvatarBg(
                            proj.createdBy?.name || 'Project Lead'
                          )}`}
                        >
                          {getInitials(proj.createdBy?.name || 'PL')}
                        </span>
                        <span className="text-xs text-[#2A262C] font-medium truncate">
                          {proj.createdBy?.name || 'Project Lead'}
                        </span>
                      </div>
                    )}

                    {/* START */}
                    {visibleFields.startDate && (
                      <div className="text-xs text-[#69666D] font-medium">
                        {formatShortDate(earliestStart)}
                      </div>
                    )}

                    {/* DUE */}
                    {visibleFields.dueDate && (
                      <div className="text-xs text-[#69666D] font-medium">
                        {formatShortDate(latestDue)}
                      </div>
                    )}

                    {/* PRIORITY */}
                    {visibleFields.priority && (
                      <div className="flex items-center">
                        {dominantProjectPriority ? (
                          renderPriority(dominantProjectPriority)
                        ) : (
                          <span className="text-xs text-[#69666D]">—</span>
                        )}
                      </div>
                    )}

                    {/* TIMELINE BAR (Project) */}
                    {viewMode === 'timeline' && (
                      <div className="relative h-8 flex items-center border-l border-[#E3E8F3] px-1 overflow-hidden select-none">
                        <div className="grid grid-cols-5 absolute inset-0 pointer-events-none">
                          {TIMELINE_MONTHS.map((_, idx) => (
                            <div key={idx} className="border-r border-[#E3E8F3]/40 h-full" />
                          ))}
                        </div>
                        <div
                          style={{ left: `${TODAY_PERCENT}%` }}
                          className="absolute top-0 bottom-0 w-0.5 bg-[#EF4444]/40 z-10 pointer-events-none"
                        />
                        <div
                          style={getTimelineBar(earliestStart, latestDue)}
                          className="absolute h-5 bg-[#233D96] rounded-[4px] text-white text-[10px] font-bold px-2 flex items-center truncate shadow-2xs z-20 group-hover:brightness-110 transition-all cursor-pointer"
                          title={`${proj.name} (${formatShortDate(earliestStart)} - ${formatShortDate(latestDue)})`}
                        >
                          <span className="truncate">{proj.name}</span>
                        </div>
                      </div>
                    )}
                  </div>

                  {/* LEVEL 2 & 3: EPICS & TASKS under Project */}
                  {isProjectExpanded && (
                    <div className="divide-y divide-[#E3E8F3] bg-[#F8FAFE]/50">
                      {/* Render Epics */}
                      {epics.map((epic) => {
                        const isEpicExpanded =
                          expandedEpics[epic.id] !== undefined
                            ? expandedEpics[epic.id]
                            : isSearchActive;
                        const epicChildTasks = projTasks.filter(
                          (t) => t.parentId === epic.id || (t.parentTask && t.parentTask.id === epic.id)
                        );

                        return (
                          <React.Fragment key={epic.id}>
                            {/* EPIC ROW */}
                            <div
                              style={{ display: 'grid', gridTemplateColumns: gridTemplate }}
                              className="items-center py-2.5 px-4 hover:bg-[#EFF3FD]/60 transition-colors select-none min-w-fit"
                            >
                              {/* WORK (Indented with lightning icon) */}
                              <div className="flex items-center gap-2 pl-6 pr-2 overflow-hidden">
                                <button
                                  type="button"
                                  onClick={() => toggleEpicExpand(epic.id)}
                                  className="p-0.5 hover:bg-[#E3E8F3] rounded text-[#69666D] cursor-pointer shrink-0"
                                >
                                  {isEpicExpanded ? <ChevronDown size={13} /> : <ChevronRight size={13} />}
                                </button>
                                <Zap size={14} className="text-[#3E60DA] shrink-0" />
                                <span
                                  onClick={() => openTaskDetail(epic.id)}
                                  title={epic.title}
                                  className="font-semibold text-xs text-[#2A262C] max-w-[150px] truncate hover:text-[#3E60DA] cursor-pointer"
                                >
                                  {epic.title}
                                </span>
                              </div>

                              {/* STATUS */}
                              {visibleFields.status && (
                                <div className="flex items-center">{renderStatusPill(epic.status)}</div>
                              )}

                              {/* ASSIGNEE */}
                              {visibleFields.assignee && (
                                <div className="flex items-center gap-1.5 overflow-hidden">
                                  <span
                                    className={`w-5 h-5 rounded-full text-[9px] font-bold flex items-center justify-center shrink-0 ${getAvatarBg(
                                      epic.assignee?.name || proj.createdBy?.name || 'Unassigned'
                                    )}`}
                                  >
                                    {getInitials(epic.assignee?.name || proj.createdBy?.name || 'UN')}
                                  </span>
                                  <span className="text-xs text-[#2A262C] font-medium truncate">
                                    {epic.assignee?.name || proj.createdBy?.name || 'Unassigned'}
                                  </span>
                                </div>
                              )}

                              {/* START */}
                              {visibleFields.startDate && (
                                <div className="text-xs text-[#69666D] font-medium">
                                  {formatShortDate(epic.createdAt)}
                                </div>
                              )}

                              {/* DUE */}
                              {visibleFields.dueDate && (
                                <div className="text-xs text-[#69666D] font-medium">
                                  {formatShortDate(epic.dueDate)}
                                </div>
                              )}

                              {/* PRIORITY */}
                              {visibleFields.priority && (
                                <div className="flex items-center">
                                  {renderPriority(epic.priority || 'HIGH')}
                                </div>
                              )}

                              {/* TIMELINE BAR (Epic) */}
                              {viewMode === 'timeline' && (
                                <div className="relative h-7 flex items-center border-l border-[#E3E8F3] px-1 overflow-hidden select-none">
                                  <div className="grid grid-cols-5 absolute inset-0 pointer-events-none">
                                    {TIMELINE_MONTHS.map((_, idx) => (
                                      <div key={idx} className="border-r border-[#E3E8F3]/40 h-full" />
                                    ))}
                                  </div>
                                  <div
                                    style={{ left: `${TODAY_PERCENT}%` }}
                                    className="absolute top-0 bottom-0 w-0.5 bg-[#EF4444]/40 z-10 pointer-events-none"
                                  />
                                  <div
                                    style={getTimelineBar(epic.createdAt, epic.dueDate)}
                                    className="absolute h-4.5 bg-[#3E60DA] rounded-[4px] text-white text-[9px] font-bold px-1.5 flex items-center truncate shadow-2xs z-20 group-hover:brightness-110 transition-all cursor-pointer"
                                    title={`${epic.title} (${formatShortDate(epic.createdAt)} - ${formatShortDate(epic.dueDate)})`}
                                  >
                                    <Zap size={10} className="mr-1 shrink-0" />
                                    <span className="truncate">{epic.title}</span>
                                  </div>
                                </div>
                              )}
                            </div>

                            {/* CHILD TASKS UNDER THIS EPIC */}
                            {isEpicExpanded &&
                              epicChildTasks.map((task) => {
                                const taskCode = getTaskCode(
                                  task.id,
                                  task.project?.name || proj.name,
                                  task.projectSequence
                                );

                                return (
                                  <div
                                    key={task.id}
                                    style={{ display: 'grid', gridTemplateColumns: gridTemplate }}
                                    className="items-center py-2 px-4 hover:bg-[#EFF3FD]/60 transition-colors select-none text-xs min-w-fit"
                                  >
                                    {/* WORK (Indented further with task key) */}
                                    <div className="flex items-center gap-2 pl-14 pr-2 overflow-hidden">
                                      <span className="font-bold text-xs text-[#3E60DA] shrink-0">
                                        {taskCode}
                                      </span>
                                      <span
                                        onClick={() => openTaskDetail(task.id)}
                                        title={task.title}
                                        className="text-xs text-[#2A262C] font-medium max-w-[140px] truncate hover:text-[#3E60DA] cursor-pointer"
                                      >
                                        {task.title}
                                      </span>
                                    </div>

                                    {/* STATUS */}
                                    {visibleFields.status && (
                                      <div className="flex items-center">{renderStatusPill(task.status)}</div>
                                    )}

                                    {/* ASSIGNEE */}
                                    {visibleFields.assignee && (
                                      <div className="flex items-center gap-1.5 overflow-hidden">
                                        <span
                                          className={`w-5 h-5 rounded-full text-[9px] font-bold flex items-center justify-center shrink-0 ${getAvatarBg(
                                            task.assignee?.name || 'Unassigned'
                                          )}`}
                                        >
                                          {getInitials(task.assignee?.name || 'UN')}
                                        </span>
                                        <span className="text-xs text-[#2A262C] font-medium truncate">
                                          {task.assignee?.name || 'Unassigned'}
                                        </span>
                                      </div>
                                    )}

                                    {/* START */}
                                    {visibleFields.startDate && (
                                      <div className="text-xs text-[#69666D] font-medium">
                                        {formatShortDate(task.createdAt)}
                                      </div>
                                    )}

                                    {/* DUE */}
                                    {visibleFields.dueDate && (
                                      <div className="text-xs text-[#69666D] font-medium">
                                        {formatShortDate(task.dueDate)}
                                      </div>
                                    )}

                                    {/* PRIORITY */}
                                    {visibleFields.priority && (
                                      <div className="flex items-center">
                                        {renderPriority(task.priority)}
                                      </div>
                                    )}

                                    {/* TIMELINE BAR (Task) */}
                                    {viewMode === 'timeline' && (
                                      <div className="relative h-6 flex items-center border-l border-[#E3E8F3] px-1 overflow-hidden select-none">
                                        <div className="grid grid-cols-5 absolute inset-0 pointer-events-none">
                                          {TIMELINE_MONTHS.map((_, idx) => (
                                            <div key={idx} className="border-r border-[#E3E8F3]/40 h-full" />
                                          ))}
                                        </div>
                                        <div
                                          style={{ left: `${TODAY_PERCENT}%` }}
                                          className="absolute top-0 bottom-0 w-0.5 bg-[#EF4444]/40 z-10 pointer-events-none"
                                        />
                                        <div
                                          style={getTimelineBar(task.createdAt, task.dueDate)}
                                          className="absolute h-4 bg-[#A9C3F2] border border-[#3E60DA] text-[#2A262C] rounded-[3px] text-[9px] font-semibold px-1.5 flex items-center truncate shadow-2xs z-20 group-hover:brightness-105 transition-all cursor-pointer"
                                          title={`${task.title} (${formatShortDate(task.createdAt)} - ${formatShortDate(task.dueDate)})`}
                                        >
                                          <span className="truncate">{task.title}</span>
                                        </div>
                                      </div>
                                    )}
                                  </div>
                                );
                              })}
                          </React.Fragment>
                        );
                      })}

                      {/* Render Direct Tasks without Epics */}
                      {directTasks.map((task) => {
                        const taskCode = getTaskCode(
                          task.id,
                          task.project?.name || proj.name,
                          task.projectSequence
                        );

                        return (
                          <div
                            key={task.id}
                            style={{ display: 'grid', gridTemplateColumns: gridTemplate }}
                            className="items-center py-2 px-4 hover:bg-[#EFF3FD]/60 transition-colors select-none text-xs min-w-fit"
                          >
                            {/* WORK */}
                            <div className="flex items-center gap-2 pl-9 pr-2 overflow-hidden">
                              <span className="font-bold text-xs text-[#3E60DA] shrink-0">
                                {taskCode}
                              </span>
                              <span
                                onClick={() => openTaskDetail(task.id)}
                                title={task.title}
                                className="text-xs text-[#2A262C] font-medium max-w-[140px] truncate hover:text-[#3E60DA] cursor-pointer"
                              >
                                {task.title}
                              </span>
                            </div>

                            {/* STATUS */}
                            {visibleFields.status && (
                              <div className="flex items-center">{renderStatusPill(task.status)}</div>
                            )}

                            {/* ASSIGNEE */}
                            {visibleFields.assignee && (
                              <div className="flex items-center gap-1.5 overflow-hidden">
                                <span
                                  className={`w-5 h-5 rounded-full text-[9px] font-bold flex items-center justify-center shrink-0 ${getAvatarBg(
                                    task.assignee?.name || 'Unassigned'
                                  )}`}
                                >
                                  {getInitials(task.assignee?.name || 'UN')}
                                </span>
                                <span className="text-xs text-[#2A262C] font-medium truncate">
                                  {task.assignee?.name || 'Unassigned'}
                                </span>
                              </div>
                            )}

                            {/* START */}
                            {visibleFields.startDate && (
                              <div className="text-xs text-[#69666D] font-medium">
                                {formatShortDate(task.createdAt)}
                              </div>
                            )}

                            {/* DUE */}
                            {visibleFields.dueDate && (
                              <div className="text-xs text-[#69666D] font-medium">
                                {formatShortDate(task.dueDate)}
                              </div>
                            )}

                            {/* PRIORITY */}
                            {visibleFields.priority && (
                              <div className="flex items-center">
                                {renderPriority(task.priority)}
                              </div>
                            )}

                            {/* TIMELINE BAR (Direct Task) */}
                            {viewMode === 'timeline' && (
                              <div className="relative h-6 flex items-center border-l border-[#E3E8F3] px-1 overflow-hidden select-none">
                                <div className="grid grid-cols-5 absolute inset-0 pointer-events-none">
                                  {TIMELINE_MONTHS.map((_, idx) => (
                                    <div key={idx} className="border-r border-[#E3E8F3]/40 h-full" />
                                  ))}
                                </div>
                                <div
                                  style={{ left: `${TODAY_PERCENT}%` }}
                                  className="absolute top-0 bottom-0 w-0.5 bg-[#EF4444]/40 z-10 pointer-events-none"
                                />
                                <div
                                  style={getTimelineBar(task.createdAt, task.dueDate)}
                                  className="absolute h-4 bg-[#A9C3F2] border border-[#3E60DA] text-[#2A262C] rounded-[3px] text-[9px] font-semibold px-1.5 flex items-center truncate shadow-2xs z-20 group-hover:brightness-105 transition-all cursor-pointer"
                                  title={`${task.title} (${formatShortDate(task.createdAt)} - ${formatShortDate(task.dueDate)})`}
                                >
                                  <span className="truncate">{task.title}</span>
                                </div>
                              </div>
                            )}
                          </div>
                        );
                      })}

                      {projTasks.length === 0 && (
                        <div className="py-3.5 pl-12 text-xs text-[#69666D]">
                          No work items found under this project.
                        </div>
                      )}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* CREATE WORK ITEM MODAL */}
      {isCreateModalOpen && (
        <CreateIssueModal
          isOpen={isCreateModalOpen}
          onClose={() => {
            setIsCreateModalOpen(false);
            setSelectedProjectIdForCreate(null);
          }}
          projectId={selectedProjectIdForCreate || planProjects[0]?.id || 1}
          onSuccess={() => {
            fetchData();
            setIsCreateModalOpen(false);
            setSelectedProjectIdForCreate(null);
          }}
        />
      )}

      {/* TASK DETAIL VIEW MODAL */}
      {isDetailModalOpen && activeTaskId && (
        <TaskDetailModal
          taskId={activeTaskId}
          projectId={tasks.find((t) => t.id === activeTaskId)?.projectId || 1}
          initialTask={tasks.find((t) => t.id === activeTaskId) || null}
          initialAllTasks={tasks}
          isOpen={isDetailModalOpen}
          onClose={() => {
            setIsDetailModalOpen(false);
            setActiveTaskId(null);
          }}
          onUpdate={fetchData}
          onDelete={fetchData}
        />
      )}

      {/* BULK ACTION FLOATING BAR */}
      {selectedTaskIds.length > 0 && (
        <div className="fixed bottom-4 sm:bottom-6 left-1/2 transform -translate-x-1/2 bg-[#2A262C] text-white w-[calc(100vw-24px)] sm:w-auto max-w-[95vw] px-3.5 sm:px-6 py-3 sm:py-3.5 rounded-[9px] shadow-2xl flex flex-wrap items-center justify-center gap-2.5 sm:gap-6 z-50 border border-white/10 backdrop-blur-md animate-in slide-in-from-bottom-4 duration-300">
          <div className="flex items-center gap-2">
            <span className="bg-[#3E60DA] text-white text-[11px] font-bold px-2.5 py-0.5 rounded-[4px] uppercase">
              {selectedTaskIds.length} Selected
            </span>
          </div>

          <div className="hidden sm:block h-4 w-px bg-white/20"></div>

          <div className="flex flex-wrap items-center justify-center gap-2 sm:gap-4">
            {/* Status Dropdown */}
            <div className="relative group bulk-dropdown-container">
              <button
                type="button"
                onClick={() => setOpenDropdown((prev) => (prev === 'status' ? null : 'status'))}
                className="flex items-center gap-1 text-xs font-bold text-white/90 hover:text-white hover:bg-white/10 px-3 py-1.5 rounded-[5px] transition-all cursor-pointer"
              >
                Update Status
              </button>
              <div
                className={`absolute bottom-[calc(100%+8px)] left-0 bg-white text-[#2A262C] border border-[#E3E8F3] rounded-[9px] shadow-xl py-1 w-36 ${
                  openDropdown === 'status' ? 'block' : 'hidden'
                } text-xs font-medium z-[60]`}
              >
                {['TO DO', 'IN PROGRESS', 'IN REVIEW', 'DONE', 'UAT'].map((status) => (
                  <button
                    key={status}
                    type="button"
                    onClick={() => handleBulkStatusUpdate(status)}
                    className="w-full text-left px-3 py-1.5 hover:bg-[#F8FAFE]"
                  >
                    {status}
                  </button>
                ))}
              </div>
            </div>

            {/* Priority Dropdown */}
            <div className="relative group bulk-dropdown-container">
              <button
                type="button"
                onClick={() => setOpenDropdown((prev) => (prev === 'priority' ? null : 'priority'))}
                className="flex items-center gap-1 text-xs font-bold text-white/90 hover:text-white hover:bg-white/10 px-3 py-1.5 rounded-[5px] transition-all cursor-pointer"
              >
                Update Priority
              </button>
              <div
                className={`absolute bottom-[calc(100%+8px)] left-0 bg-white text-[#2A262C] border border-[#E3E8F3] rounded-[9px] shadow-xl py-1 w-36 ${
                  openDropdown === 'priority' ? 'block' : 'hidden'
                } text-xs font-medium z-[60]`}
              >
                {['LOW', 'MEDIUM', 'HIGH'].map((priority) => (
                  <button
                    key={priority}
                    type="button"
                    onClick={() => handleBulkPriorityUpdate(priority)}
                    className="w-full text-left px-3 py-1.5 hover:bg-[#F8FAFE] uppercase"
                  >
                    {priority}
                  </button>
                ))}
              </div>
            </div>

            {/* Assignee Dropdown */}
            <div className="relative group bulk-dropdown-container">
              <button
                type="button"
                onClick={() => setOpenDropdown((prev) => (prev === 'assignee' ? null : 'assignee'))}
                className="flex items-center gap-1 text-xs font-bold text-white/90 hover:text-white hover:bg-white/10 px-3 py-1.5 rounded-[5px] transition-all cursor-pointer"
              >
                Update Assignee
              </button>
              <div
                className={`absolute bottom-[calc(100%+8px)] left-0 bg-white text-[#2A262C] border border-[#E3E8F3] rounded-[9px] shadow-xl py-1 w-44 ${
                  openDropdown === 'assignee' ? 'block' : 'hidden'
                } text-xs font-medium z-[60] max-h-48 overflow-y-auto custom-scrollbar`}
              >
                <button
                  type="button"
                  onClick={() => handleBulkAssigneeUpdate(null)}
                  className="w-full text-left px-3 py-1.5 hover:bg-[#F8FAFE] font-bold text-[#B42318]"
                >
                  Unassigned
                </button>
                {users.map((u) => (
                  <button
                    key={u.id}
                    type="button"
                    onClick={() => handleBulkAssigneeUpdate(u.id)}
                    className="w-full text-left px-3 py-1.5 hover:bg-[#F8FAFE] truncate"
                  >
                    {u.name}
                  </button>
                ))}
              </div>
            </div>

            {/* Delete Button */}
            <button
              type="button"
              onClick={handleBulkDelete}
              className="text-xs font-bold text-[#B42318] hover:bg-[#B42318]/20 px-3 py-1.5 rounded-[5px] transition-all cursor-pointer"
            >
              Delete Selected
            </button>
          </div>

          <div className="hidden sm:block h-4 w-px bg-white/20"></div>

          {/* Cancel */}
          <button
            type="button"
            onClick={() => setSelectedTaskIds([])}
            className="text-xs font-bold text-white/60 hover:text-white hover:bg-white/10 px-2.5 py-1 rounded-[5px] transition-all cursor-pointer"
          >
            Cancel
          </button>
        </div>
      )}
    </div>
  );
};

export default Plans;
