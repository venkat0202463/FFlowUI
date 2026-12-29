import React, { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { Calendar, AlertCircle, CheckCircle2, Clock, Bug, Bookmark, CheckSquare, Zap } from 'lucide-react';
import api from '../services/api';
import type { Task, Project } from '../types';
import { useAuth } from '../context/AuthContext';
import TaskDetailModal from '../components/TaskDetailModal';
import { getTaskCode } from '../services/projectUtils';

const MyTasks = () => {
  const [tasks, setTasks] = useState<Task[]>([]);
  const [loading, setLoading] = useState(true);
  const [allProjects, setAllProjects] = useState<Project[]>([]);
  const [selectedStatus, setSelectedStatus] = useState<string>('all');
  const [selectedProject, setSelectedProject] = useState<string>('all');
  const [selectedPriority, setSelectedPriority] = useState<string>('all');
  const [selectedIssueType, setSelectedIssueType] = useState<string>('all');
  const [dueDateFilter, setDueDateFilter] = useState<string>('');
  const [activeTaskId, setActiveTaskId] = useState<number | null>(null);
  const [isDetailModalOpen, setIsDetailModalOpen] = useState(false);
  const [searchParams] = useSearchParams();
  const { user } = useAuth();

  const statusFilter = searchParams.get('status');
  const typeFilter = searchParams.get('filter');
  const issueTypeFilter = searchParams.get('issueType');
  const assigneeNameFilter = searchParams.get('assigneeName');
  const assigneeIdFilter = searchParams.get('assigneeId');

  const targetUserName = assigneeNameFilter || user?.name;

  const projectsList = allProjects.length > 0
    ? Array.from(
        new Set(
          allProjects
            .filter(p => {
              if (!targetUserName) return true;
              const isCreator = p.createdBy?.name === targetUserName;
              const isMember = p.teamMembers?.some(m => m.name === targetUserName);
              const hasTask = tasks.some(t => 
                t.project?.id === p.id && 
                (t.assignee?.name === targetUserName || t.coAssignee?.name === targetUserName)
              );
              return isCreator || isMember || hasTask;
            })
            .map(p => p.name)
            .filter(Boolean)
        )
      ) as string[]
    : Array.from(new Set(tasks.map(t => t.project?.name).filter(Boolean))) as string[];

  useEffect(() => {
    fetchMyTasks();
  }, [user, searchParams]);

  const fetchMyTasks = async () => {
    if (!user) return;
    try {
      const projectsRes = await api.get('/projects');
      setAllProjects(projectsRes.data);

      if (issueTypeFilter === 'EPIC' || issueTypeFilter === 'BUG' || assigneeNameFilter || assigneeIdFilter) {
        const endpoint = assigneeIdFilter ? `/tasks?assigneeId=${assigneeIdFilter}` : '/tasks';
        const tasksRes = await api.get(endpoint);
        const roleUpper = (user?.role || '').toUpperCase();
        if (assigneeNameFilter || assigneeIdFilter || roleUpper === 'ADMIN' || roleUpper === 'MANAGER' || roleUpper === 'ROLE_ADMIN' || roleUpper === 'ROLE_MANAGER') {
          setTasks(tasksRes.data);
        } else {
          const userProjectIds = new Set(projectsRes.data.map((p: any) => p.id));
          const relevantTasks = tasksRes.data.filter((t: any) => t.project && userProjectIds.has(t.project.id));
          setTasks(relevantTasks);
        }
      } else {
        const { data } = await api.get(`/stats/dashboard-tasks`);
        setTasks(data);
      }
    } catch (error) {
      console.error("Error fetching my tasks", error);
    } finally {
      setLoading(false);
    }
  };

  const filteredTasks = tasks.filter(task => {
    // Dropdown filters
    if (selectedProject !== 'all' && task.project?.name !== selectedProject) return false;

    if (selectedStatus !== 'all') {
      const tStatus = (task.status || 'TODO').toUpperCase().replace(/_|\s/g, '');
      const sStatus = selectedStatus.toUpperCase().replace(/_|\s/g, '');
      if (tStatus !== sStatus) return false;
    }

    if (selectedPriority !== 'all' && task.priority !== selectedPriority) return false;
    if (selectedIssueType !== 'all' && task.issueType !== selectedIssueType) return false;

    if (dueDateFilter) {
      if (!task.dueDate) return false;
      try {
        const taskDate = new Date(task.dueDate);
        const pad = (n: number) => n.toString().padStart(2, '0');
        const taskDateStr = `${taskDate.getFullYear()}-${pad(taskDate.getMonth() + 1)}-${pad(taskDate.getDate())}`;
        if (taskDateStr !== dueDateFilter) return false;
      } catch (e) {
        return false;
      }
    }

    // Helper to determine if status represents a completed task
    const isTaskDone = (st?: string) => {
      if (!st) return false;
      const normalized = st.toUpperCase().replace(/_/g, ' ').trim();
      return normalized === 'DONE' || normalized === 'COMPLETED' || normalized === 'CLOSED';
    };

    // Helper to determine if task is pending PM review / not approved yet
    const isPendingReview = (st?: string) => {
      if (!st) return false;
      const norm = st.toUpperCase().trim();
      return norm === 'PENDING PM REVIEW' || norm === 'AWAITING CLARIFICATION' || norm === 'REJECTED';
    };

    // Default view filters out Done and Pending Review status (keeping all approved open/active statuses like Backlog, To Do, In Progress, In Review, etc.)
    if (!statusFilter && !typeFilter && !issueTypeFilter && !assigneeNameFilter && !assigneeIdFilter) {
      if (isTaskDone(task.status) || isPendingReview(task.status)) return false;
    }

    // Case-insensitive status filter
    if (statusFilter && task.status?.toUpperCase() !== statusFilter.toUpperCase()) return false;

    if (typeFilter === 'overdue') {
      const todayStr = new Date().toISOString().split('T')[0];
      const dueDateStr = task.dueDate ? String(task.dueDate).split('T')[0] : '';
      const isOverdue = Boolean(dueDateStr && dueDateStr < todayStr && !isTaskDone(task.status) && !isPendingReview(task.status));
      if (!isOverdue) return false;
    }

    if (issueTypeFilter && issueTypeFilter !== 'BUG' && task.issueType?.toUpperCase() !== issueTypeFilter.toUpperCase()) return false;

    // Custom filter logic for Linked Issues (explicitly linked tasks)
    if (issueTypeFilter === 'BUG') {
      const isLinkedIssue = task.tags && task.tags.includes('_link');
      if (!isLinkedIssue) return false;
    }

    // For Epics, filter out completed or unapproved ones since the page is "Open Epics"
    if (issueTypeFilter === 'EPIC' && (isTaskDone(task.status) || isPendingReview(task.status))) return false;

    if (assigneeNameFilter || assigneeIdFilter) {
      const targetIdStr = assigneeIdFilter ? String(assigneeIdFilter).trim() : '';
      const targetName = (assigneeNameFilter || '').trim().toLowerCase();
      
      const taskAssigneeIdStr = task.assignee?.id != null ? String(task.assignee.id).trim() : '';
      const taskCoAssigneeIdStr = task.coAssignee?.id != null ? String(task.coAssignee.id).trim() : '';
      const taskAssigneeEmpIdStr = task.assignee?.empId ? String(task.assignee.empId).trim() : '';
      const taskCoAssigneeEmpIdStr = task.coAssignee?.empId ? String(task.coAssignee.empId).trim() : '';

      const idMatch = Boolean(targetIdStr && (
        taskAssigneeIdStr === targetIdStr || 
        taskCoAssigneeIdStr === targetIdStr ||
        taskAssigneeEmpIdStr === targetIdStr ||
        taskCoAssigneeEmpIdStr === targetIdStr
      ));

      const aName = (task.assignee?.name || task.assignee?.email || task.assignee?.empId || '').trim().toLowerCase();
      const caName = (task.coAssignee?.name || task.coAssignee?.email || task.coAssignee?.empId || '').trim().toLowerCase();
      const directName = ((task as any).assigneeName || '').trim().toLowerCase();

      const combinedText = `${aName} ${caName} ${directName}`.trim();
      const targetWords = targetName.split(/\s+/).filter(Boolean);
      
      const matchesWords = targetWords.length > 0 && targetWords.every(w => combinedText.includes(w));
      const matchesSubstring = targetName.length > 0 && (combinedText.includes(targetName) || (aName.length > 0 && targetName.includes(aName)));

      const nameMatch = matchesWords || matchesSubstring;

      if (!idMatch && !nameMatch) return false;
    }

    return true;
  });

  const getPageTitle = () => {
    if (assigneeNameFilter) return `${assigneeNameFilter}'s Tasks`;
    if (statusFilter === 'DONE') return 'Completed Tasks';
    if (typeFilter === 'overdue') return 'Overdue Issues';
    if (issueTypeFilter === 'EPIC') return 'Open Epics';
    if (issueTypeFilter === 'BUG') return 'Linked Issues';
    return 'Open Tasks';
  };

  const getPriorityColor = (priority?: string) => {
    switch ((priority || '').toUpperCase()) {
      case 'HIGH':
      case 'URGENT':
        return 'text-[#B42318] bg-[#FEE4E2] border border-[#FDA29B]/50';
      case 'MEDIUM':
        return 'text-[#2F4EB8] bg-[#EFF3FD] border border-[#5785E0]/30';
      case 'LOW':
        return 'text-[#2D5DA7] bg-[#EBF2FD] border border-[#A9C3F2]/60';
      default:
        return 'text-[#69666D] bg-[#F4F5F7] border border-[#E3E8F3]';
    }
  };

  const getPriorityDot = (priority?: string) => {
    switch ((priority || '').toUpperCase()) {
      case 'HIGH':
      case 'URGENT':
        return '#B42318';
      case 'MEDIUM':
        return '#5785E0';
      case 'LOW':
        return '#A9C3F2';
      default:
        return '#69666D';
    }
  };

  const getStatusIcon = (status?: string) => {
    const s = (status || '').toLowerCase().replace('_', ' ');
    if (s === 'done') return <CheckCircle2 size={14} className="text-[#006644]" />;
    if (s === 'in progress') return <Clock size={14} className="text-[#1F6FEB]" />;
    if (s === 'in review') return <Clock size={14} className="text-[#FF991F]" />;
    return <AlertCircle size={14} className="text-[#42526E]" />;
  };

  const formatStatus = (status?: string) => {
    if (!status || status.toUpperCase() === 'OVERDUE') return 'To Do';
    if (status.toUpperCase() === 'UAT') return 'UAT';
    // Convert enum-style (IN_PROGRESS) or already title-case (In Progress) to readable form
    return status
      .replace(/_/g, ' ')
      .toLowerCase()
      .replace(/\b\w/g, c => c.toUpperCase());
  };

  if (loading) return (
    <div className="flex items-center justify-center p-20">
      <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-[#1F6FEB]"></div>
    </div>
  );

  return (
    <div className="content-container">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-6 mb-6">
        <div className="space-y-1">
          <div className="flex items-center gap-3">
            <h1 className="section-title">{getPageTitle()}</h1>
            {(selectedProject !== 'all' || selectedStatus !== 'all' || selectedPriority !== 'all' || selectedIssueType !== 'all' || dueDateFilter !== '') && (
              <button
                onClick={() => {
                  setSelectedProject('all');
                  setSelectedStatus('all');
                  setSelectedPriority('all');
                  setSelectedIssueType('all');
                  setDueDateFilter('');
                }}
                className="text-xs font-bold text-[#1F6FEB] hover:underline transition-colors cursor-pointer bg-[#DEEBFF] px-2.5 py-1 rounded-[5px]"
              >
                Clear Filters
              </button>
            )}
          </div>
          <p className="section-subtitle">
            {assigneeNameFilter ? `Viewing tasks assigned to ${assigneeNameFilter}` :
              statusFilter === 'DONE' ? 'Your recently finished items.' :
              typeFilter === 'overdue' ? 'Items past their target date.' :
                issueTypeFilter === 'EPIC' ? 'High-level roadmap items in your projects.' :
                  issueTypeFilter === 'BUG' ? 'All linked issues and dependencies across your projects.' :
                    'All open tasks across all projects currently assigned to your node.'}
          </p>
        </div>
      </div>

      <div className="bg-white border border-[#DFE1E6] rounded-[9px] overflow-hidden shadow-xs">
        {/* Mobile Filter Bar */}
        <div className="md:hidden p-[12px] bg-[#F4F5F7] border-b border-[#DFE1E6] grid grid-cols-2 gap-2">
          <div>
            <label className="text-[10px] font-bold text-[#5E6C84] uppercase block mb-0.5">Type</label>
            <select
              value={selectedIssueType}
              onChange={(e) => setSelectedIssueType(e.target.value)}
              className="bg-white border border-[#DFE1E6] rounded-[4px] py-1 px-2 text-xs font-semibold text-[#42526E] outline-none w-full cursor-pointer"
            >
              <option value="all">All</option>
              <option value="TASK">Task</option>
              <option value="BUG">Bug</option>
              <option value="STORY">Story</option>
              <option value="EPIC">Epic</option>
            </select>
          </div>
          <div>
            <label className="text-[10px] font-bold text-[#5E6C84] uppercase block mb-0.5">Project</label>
            <select
              value={selectedProject}
              onChange={(e) => setSelectedProject(e.target.value)}
              className="bg-white border border-[#DFE1E6] rounded-[4px] py-1 px-2 text-xs font-semibold text-[#42526E] outline-none w-full cursor-pointer truncate"
            >
              <option value="all">All</option>
              {projectsList.map(proj => (
                <option key={proj} value={proj}>{proj}</option>
              ))}
            </select>
          </div>
          <div>
            <label className="text-[10px] font-bold text-[#5E6C84] uppercase block mb-0.5">Priority</label>
            <select
              value={selectedPriority}
              onChange={(e) => setSelectedPriority(e.target.value)}
              className="bg-white border border-[#DFE1E6] rounded-[4px] py-1 px-2 text-xs font-semibold text-[#42526E] outline-none w-full cursor-pointer"
            >
              <option value="all">All</option>
              <option value="HIGH">High</option>
              <option value="MEDIUM">Medium</option>
              <option value="LOW">Low</option>
            </select>
          </div>
          <div>
            <label className="text-[10px] font-bold text-[#5E6C84] uppercase block mb-0.5">Status</label>
            <select
              value={selectedStatus}
              onChange={(e) => setSelectedStatus(e.target.value)}
              className="bg-white border border-[#DFE1E6] rounded-[4px] py-1 px-2 text-xs font-semibold text-[#42526E] outline-none w-full cursor-pointer"
            >
              <option value="all">All</option>
              <option value="TODO">To Do</option>
              <option value="IN_PROGRESS">In Progress</option>
              <option value="IN_REVIEW">In Review</option>
              <option value="DONE">Done</option>
              <option value="UAT">UAT</option>
            </select>
          </div>
          <div className="col-span-2">
            <label className="text-[10px] font-bold text-[#5E6C84] uppercase block mb-0.5">Due Date</label>
            <input
              type="date"
              value={dueDateFilter}
              onChange={(e) => setDueDateFilter(e.target.value)}
              className="bg-white border border-[#DFE1E6] rounded-[4px] py-1 px-2 text-xs font-semibold text-[#42526E] outline-none w-full cursor-pointer"
            />
          </div>
        </div>

        {/* Mobile Task Cards */}
        <div className="md:hidden divide-y divide-[#DFE1E6]">
          {filteredTasks.map((task) => (
            <div
              key={task.id}
              onClick={() => {
                setActiveTaskId(task.id);
                setIsDetailModalOpen(true);
              }}
              className="p-[14px] hover:bg-[#F4F5F7] transition-colors cursor-pointer space-y-2"
            >
              <div className="flex items-start justify-between gap-2">
                <div className="flex items-center gap-2 min-w-0">
                  <div className="flex items-center justify-center w-5 h-5 shrink-0">
                    {task.parentTask || task.parentId ? (
                      <span className="text-[9px] font-bold bg-[#EFF3FD] text-[#2F4EB8] border border-[#D1E7FC] px-1 py-0.5 rounded-[4px]" title="Subtask">SUB</span>
                    ) : task.issueType === 'BUG' ? (
                      <Bug size={15} className="text-[#FF5630]" />
                    ) : task.issueType === 'STORY' ? (
                      <Bookmark size={15} className="text-[#36B37E]" />
                    ) : task.issueType === 'EPIC' ? (
                      <Zap size={15} className="text-[#6554C0]" />
                    ) : (
                      <CheckSquare size={15} className="text-[#4C9AFF]" />
                    )}
                  </div>
                  <span className="text-xs font-semibold text-[#5E6C84] whitespace-nowrap">
                    {getTaskCode(task.id, task.project?.name, task.projectSequence)}
                  </span>
                </div>
                <span className={`px-2 py-0.5 rounded-[4px] text-[10px] font-bold uppercase tracking-wider inline-flex items-center gap-1.5 shadow-2xs shrink-0 ${getPriorityColor(task.priority)}`}>
                  <span className="w-1.5 h-1.5 rounded-full shrink-0" style={{ backgroundColor: getPriorityDot(task.priority) }} />
                  <span>{task.priority || 'MEDIUM'}</span>
                </span>
              </div>

              {(task.parentTask || task.parentId) && (
                <span className="text-[10px] font-semibold text-[#5E6C84] flex items-center gap-1 truncate">
                  Subtask of <span className="bg-[#EBECF0] px-1 py-0.5 rounded-[4px] text-[#42526E] font-bold text-[9px]">{task.parentTask ? getTaskCode(task.parentTask.id, task.project?.name, task.parentTask.projectSequence) : `XH-${task.parentId}`}</span> {task.parentTask?.title || ''}
                </span>
              )}

              <p className="text-[13px] font-medium text-[#1F6FEB] leading-snug break-words">
                {task.title}
              </p>

              <div className="flex flex-wrap items-center justify-between gap-2 pt-1 text-xs">
                <Link
                  to={`/dashboard/project/${task.project?.id || task.projectId || ''}`}
                  className="text-[12px] text-[#42526E] hover:text-[#1F6FEB] hover:underline font-medium truncate max-w-[140px]"
                  onClick={(e) => e.stopPropagation()}
                >
                  {task.project?.name || (task as any).projectName || 'General'}
                </Link>
                <div className="flex items-center gap-3 shrink-0">
                  <div className="flex items-center gap-1">
                    {getStatusIcon(task.status)}
                    <span className="text-[11.5px] font-semibold text-[#42526E]">{formatStatus(task.status)}</span>
                  </div>
                  <div className="flex items-center gap-1 text-[11px] text-[#5E6C84]">
                    <Calendar size={12} className="shrink-0" />
                    <span>{task.dueDate ? new Date(task.dueDate).toLocaleDateString('en-US', { month: 'short', day: 'numeric' }) : '--'}</span>
                  </div>
                </div>
              </div>
            </div>
          ))}
        </div>

        {/* Desktop Table */}
        <div className="hidden md:block">
        <table className="w-full text-left border-collapse table-fixed">
          <thead>
            <tr className="bg-[#F4F5F7] border-b border-[#DFE1E6]">
              <th className="px-3 py-2 text-[11px] font-bold text-[#5E6C84] uppercase tracking-wider w-[55px] shrink-0">
                <div className="flex flex-col gap-1">
                  <span>Type</span>
                  <select
                    value={selectedIssueType}
                    onChange={(e) => setSelectedIssueType(e.target.value)}
                    className="mt-0.5 bg-white border border-[#DFE1E6] rounded-[4px] py-0.5 px-0.5 text-[10px] font-semibold text-[#42526E] outline-none w-full block normal-case cursor-pointer"
                  >
                    <option value="all">All</option>
                    <option value="TASK">Task</option>
                    <option value="BUG">Bug</option>
                    <option value="STORY">Story</option>
                    <option value="EPIC">Epic</option>
                  </select>
                </div>
              </th>
              <th className="px-3 py-2 text-[11px] font-bold text-[#5E6C84] uppercase tracking-wider w-[85px] whitespace-nowrap align-top pt-2.5">Key</th>
              <th className="px-3 py-2 text-[11px] font-bold text-[#5E6C84] uppercase tracking-wider align-top pt-2.5">Summary</th>
              <th className="px-3 py-2 text-[11px] font-bold text-[#5E6C84] uppercase tracking-wider w-[140px] whitespace-nowrap">
                <div className="flex flex-col gap-1">
                  <span>Project</span>
                  <select
                    value={selectedProject}
                    onChange={(e) => setSelectedProject(e.target.value)}
                    className="mt-0.5 bg-white border border-[#DFE1E6] rounded-[4px] py-0.5 px-1 text-[10px] font-semibold text-[#42526E] outline-none w-full block normal-case cursor-pointer truncate"
                  >
                    <option value="all">All</option>
                    {projectsList.map(proj => (
                      <option key={proj} value={proj}>{proj}</option>
                    ))}
                  </select>
                </div>
              </th>
              <th className="px-3 py-2 text-[11px] font-bold text-[#5E6C84] uppercase tracking-wider w-[105px] whitespace-nowrap">
                <div className="flex flex-col gap-1">
                  <span>Priority</span>
                  <select
                    value={selectedPriority}
                    onChange={(e) => setSelectedPriority(e.target.value)}
                    className="mt-0.5 bg-white border border-[#DFE1E6] rounded-[4px] py-0.5 px-1 text-[10px] font-semibold text-[#42526E] outline-none w-full block normal-case cursor-pointer"
                  >
                    <option value="all">All</option>
                    <option value="HIGH">High</option>
                    <option value="MEDIUM">Medium</option>
                    <option value="LOW">Low</option>
                  </select>
                </div>
              </th>
              <th className="px-3 py-2 text-[11px] font-bold text-[#5E6C84] uppercase tracking-wider w-[125px] whitespace-nowrap">
                <div className="flex flex-col gap-1">
                  <span>Status</span>
                  <select
                    value={selectedStatus}
                    onChange={(e) => setSelectedStatus(e.target.value)}
                    className="mt-0.5 bg-white border border-[#DFE1E6] rounded-[4px] py-0.5 px-1 text-[10px] font-semibold text-[#42526E] outline-none w-full block normal-case cursor-pointer"
                  >
                    <option value="all">All</option>
                    <option value="TODO">To Do</option>
                    <option value="IN_PROGRESS">In Progress</option>
                    <option value="IN_REVIEW">In Review</option>
                    <option value="DONE">Done</option>
                    <option value="UAT">UAT</option>
                  </select>
                </div>
              </th>
              <th className="px-3 py-2 text-[11px] font-bold text-[#5E6C84] uppercase tracking-wider w-[130px] whitespace-nowrap">
                <div className="flex flex-col gap-1">
                  <span>Due Date</span>
                  <input
                    type="date"
                    value={dueDateFilter}
                    onChange={(e) => setDueDateFilter(e.target.value)}
                    className="mt-0.5 bg-white border border-[#DFE1E6] rounded-[4px] py-0.5 px-1 text-[10px] font-semibold text-[#42526E] outline-none w-full block normal-case cursor-pointer"
                  />
                </div>
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#DFE1E6]">
            {filteredTasks.map((task) => (
              <tr
                key={task.id}
                className="hover:bg-[#F4F5F7] transition-colors group cursor-pointer"
                onClick={() => {
                  setActiveTaskId(task.id);
                  setIsDetailModalOpen(true);
                }}
              >
                 <td className="px-3 py-2.5">
                  <div className="flex items-center justify-center w-6 h-6">
                    {task.parentTask || task.parentId ? (
                      <span className="text-[9px] font-bold bg-[#EFF3FD] text-[#2F4EB8] border border-[#D1E7FC] px-1 py-0.5 rounded-[4px]" title="Subtask">SUB</span>
                    ) : task.issueType === 'BUG' ? (
                      <Bug size={16} className="text-[#FF5630]" />
                    ) : task.issueType === 'STORY' ? (
                      <Bookmark size={16} className="text-[#36B37E]" />
                    ) : task.issueType === 'EPIC' ? (
                      <Zap size={16} className="text-[#6554C0]" />
                    ) : (
                      <CheckSquare size={16} className="text-[#4C9AFF]" />
                    )}
                  </div>
                </td>
                <td className="px-3 py-2.5 whitespace-nowrap">
                  <span className="text-[12px] font-semibold text-[#5E6C84]">{getTaskCode(task.id, task.project?.name, task.projectSequence)}</span>
                </td>
                <td className="px-3 py-2.5 min-w-0">
                  <div className="flex flex-col gap-0.5 min-w-0">
                    {(task.parentTask || task.parentId) && (
                      <span className="text-[10px] font-semibold text-[#5E6C84] flex items-center gap-1 truncate">
                        Subtask of <span className="bg-[#EBECF0] px-1 py-0.5 rounded-[4px] text-[#42526E] font-bold text-[9px]">{task.parentTask ? getTaskCode(task.parentTask.id, task.project?.name, task.parentTask.projectSequence) : `XH-${task.parentId}`}</span> {task.parentTask?.title || ''}
                      </span>
                    )}
                    <span className="text-[13px] font-medium text-[#1F6FEB] hover:underline transition-colors truncate block" title={task.title}>
                      {task.title}
                    </span>
                  </div>
                </td>
                <td className="px-3 py-2.5 whitespace-nowrap truncate">
                  <Link
                    to={`/dashboard/project/${task.project?.id || task.projectId || ''}`}
                    className="text-[12px] text-[#42526E] hover:text-[#1F6FEB] hover:underline transition-colors font-medium truncate block"
                    onClick={(e) => e.stopPropagation()}
                    title={task.project?.name || (task as any).projectName || 'General'}
                  >
                    {task.project?.name || (task as any).projectName || 'General'}
                  </Link>
                </td>
                <td className="px-3 py-2.5 whitespace-nowrap">
                  <span className={`px-2 py-0.5 rounded-[4px] text-[10px] font-bold uppercase tracking-wider inline-flex items-center gap-1.5 shadow-2xs ${getPriorityColor(task.priority)}`}>
                    <span className="w-1.5 h-1.5 rounded-full shrink-0" style={{ backgroundColor: getPriorityDot(task.priority) }} />
                    <span>{task.priority || 'MEDIUM'}</span>
                  </span>
                </td>
                <td className="px-3 py-2.5 whitespace-nowrap">
                  <div className="flex items-center gap-1.5">
                    {getStatusIcon(task.status)}
                    <span className="text-[12px] font-semibold text-[#42526E] truncate">{formatStatus(task.status)}</span>
                  </div>
                </td>
                <td className="px-3 py-2.5 whitespace-nowrap">
                  <div className="flex items-center gap-1 text-[11px] text-[#5E6C84]">
                    <Calendar size={13} className="shrink-0" />
                    <span>{task.dueDate ? new Date(task.dueDate).toLocaleDateString('en-US', { month: 'short', day: 'numeric' }) : '--'}</span>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        </div>

        {filteredTasks.length === 0 && (
          <div className="py-20 text-center flex flex-col items-center">
            <CheckCircle2 size={48} className="text-[#36B37E] mb-4 opacity-20" />
            <h3 className="text-[18px] font-semibold text-[#2A262C]">All Clear</h3>
            <p className="text-[13px] text-[#69666D] mt-1">No tasks assigned to your node in this segment.</p>
          </div>
        )}
      </div>

      {isDetailModalOpen && activeTaskId && (
        <TaskDetailModal
          taskId={activeTaskId}
          projectId={tasks.find(t => t.id === activeTaskId)?.project?.id || 0}
          initialTask={tasks.find(t => t.id === activeTaskId) || null}
          isOpen={isDetailModalOpen}
          onClose={() => setIsDetailModalOpen(false)}
          onUpdate={fetchMyTasks}
          onDelete={fetchMyTasks}
        />
      )}
    </div>
  );
};

export default MyTasks;
