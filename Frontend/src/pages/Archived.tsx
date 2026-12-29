import { useState, useEffect, useMemo } from 'react';
import { useParams, Link } from 'react-router-dom';
import {
  CheckCircle,
  ChevronRight,
  ChevronDown,
  Archive,
  Download,
  Check
} from 'lucide-react';
import api from '../services/api';
import type { Task, Sprint, Project } from '../types';
import { useNotifications } from '../context/NotificationContext';
import TaskDetailModal from '../components/TaskDetailModal';
import { getTaskCode } from '../services/projectUtils';
import { getAvatarStyle } from '../services/avatarUtils';

const Archived = () => {
  const { id: projectId } = useParams<{ id: string }>();
  const { addNotification } = useNotifications();

  const [project, setProject] = useState<Project | null>(null);
  const [tasks, setTasks] = useState<Task[]>([]);
  const [sprints, setSprints] = useState<Sprint[]>([]);
  const [selectedSprintId, setSelectedSprintId] = useState<string>('');
  const [loading, setLoading] = useState(true);
  const [expandedEpicIds, setExpandedEpicIds] = useState<Set<number>>(new Set());
  const [activeTaskId, setActiveTaskId] = useState<number | null>(null);
  const [isDetailModalOpen, setIsDetailModalOpen] = useState(false);

  useEffect(() => {
    if (projectId) fetchData();
  }, [projectId]);

  const fetchData = async () => {
    try {
      const [projRes, tasksRes, sprintsRes] = await Promise.all([
        api.get(`/projects/${projectId}`),
        api.get(`/tasks?projectId=${projectId}`),
        api.get(`/projects/${projectId}/sprints`)
      ]);
      setProject(projRes.data);
      setTasks(Array.isArray(tasksRes.data) ? tasksRes.data : []);
      const loadedSprints = Array.isArray(sprintsRes.data) ? sprintsRes.data : [];
      setSprints(loadedSprints);

      const sprint1 = loadedSprints.find(s => s.name?.trim().toLowerCase() === 'sprint 1') ||
        loadedSprints.find(s => s.status?.toUpperCase() === 'COMPLETED') ||
        loadedSprints[0];
      if (sprint1) {
        setSelectedSprintId(sprint1.id.toString());
      }
    } catch (err) {
      console.error('Fetch error:', err);
      addNotification('Error', 'Failed to load archived data', 'error');
    } finally {
      setLoading(false);
    }
  };

  const completedSprints = useMemo(() => {
    return sprints.filter(s => s.status?.toUpperCase() === 'COMPLETED');
  }, [sprints]);

  const displayedSprints = useMemo(() => {
    if (!selectedSprintId || selectedSprintId === 'ALL') {
      return completedSprints;
    }
    return sprints.filter(s => s.id.toString() === selectedSprintId);
  }, [selectedSprintId, completedSprints, sprints]);

  const archivedEpics = useMemo(() => {
    return tasks.filter(t => t.issueType === 'EPIC' && t.status?.toUpperCase() === 'DONE');
  }, [tasks]);

  const inFlightEpicsCount = useMemo(() => {
    return tasks.filter(t => t.issueType === 'EPIC' && t.status?.toUpperCase() !== 'DONE').length;
  }, [tasks]);

  // Aggregate stats across all completed sprints
  const aggregateStats = useMemo(() => {
    let totalPlanned = 0;
    let totalDelivered = 0;
    let totalClosed = 0;
    let totalMoved = 0;

    completedSprints.forEach(s => {
      const sTasks = tasks.filter(t => t.sprintId === s.id || (t.sprint && t.sprint.id === s.id));
      sTasks.forEach(t => {
        const isDone = t.status && (t.status.toUpperCase() === 'DONE' || t.status.toUpperCase() === 'COMPLETED');
        const sp = t.storyPoints || 0;
        totalPlanned += sp;
        if (isDone) {
          totalDelivered += sp;
          totalClosed += 1;
        } else {
          totalMoved += 1;
        }
      });
    });

    return {
      planned: totalPlanned,
      delivered: totalDelivered,
      closed: totalClosed,
      moved: totalMoved,
    };
  }, [completedSprints, tasks]);

  // Sprint metric calculation
  const getSprintMetrics = (sprint: Sprint) => {
    const sprintTasks = tasks.filter(t => t.sprintId === sprint.id || (t.sprint && t.sprint.id === sprint.id));
    const doneTasks = sprintTasks.filter(t => t.status && (t.status.toUpperCase() === 'DONE' || t.status.toUpperCase() === 'COMPLETED'));
    const planned = sprintTasks.reduce((sum, t) => sum + (t.storyPoints || 0), 0);
    const delivered = doneTasks.reduce((sum, t) => sum + (t.storyPoints || 0), 0);

    let avgDays = 0;
    if (doneTasks.length > 0) {
      const totalDays = doneTasks.reduce((acc, t) => {
        if (t.createdAt && t.updatedAt) {
          const diff = Math.max(0.5, (new Date(t.updatedAt).getTime() - new Date(t.createdAt).getTime()) / (1000 * 60 * 60 * 24));
          return acc + diff;
        }
        return acc + 3.5;
      }, 0);
      avgDays = +(totalDays / doneTasks.length).toFixed(1);
    }

    return {
      tasks: sprintTasks,
      doneCount: doneTasks.length,
      planned,
      delivered,
      avgCycleTime: avgDays > 0 ? `${avgDays} d` : '0 d',
    };
  };

  const formatSprintDateRange = (startDate?: string, endDate?: string) => {
    if (!startDate || !endDate) return 'Completed timeframe';
    try {
      const start = new Date(startDate);
      const end = new Date(endDate);
      const startStr = start.toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });
      const endStr = end.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
      return `${startStr} – ${endStr}`;
    } catch {
      return `${startDate} – ${endDate}`;
    }
  };

  const handleExportHistory = () => {
    const previousTitle = document.title;
    try {
      const safeProjectName = (project?.name || 'project').trim().replace(/\s+/g, '-');
      document.title = `${safeProjectName}-archive-history`;
      setTimeout(() => {
        window.print();
        document.title = previousTitle;
      }, 60);
    } catch (err) {
      document.title = previousTitle;
      console.error('Export error', err);
      addNotification('Export Failed', 'Failed to export sprint PDF', 'error');
    }
  };

  const getAvatarClass = (name?: string) => {
    return getAvatarStyle(name);
  };

  const getUserInitials = (name?: string) => {
    if (!name) return 'U';
    const parts = name.trim().split(/\s+/);
    if (parts.length >= 2) {
      return `${parts[0].charAt(0)}${parts[1].charAt(0)}`.toUpperCase();
    }
    return name.slice(0, 2).toUpperCase();
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center min-h-screen bg-white">
        <div className="w-8 h-8 border-3 border-[#2F4EB8] border-t-transparent rounded-full animate-spin" />
      </div>
    );
  }

  return (
    <div className="w-full p-[16px] md:p-8 max-w-[1600px] mx-auto animate-in fade-in duration-300 font-sans bg-white min-h-full">
      {/* Print-Only Report Header */}
      <div className="hidden print:flex items-center justify-between mb-6 pb-3 border-b border-[#E3E8F3]">
        <div>
          <div className="text-[10px] font-bold text-[#3E60DA] uppercase tracking-wider">
            {project?.name || 'Project'} · Project Archive
          </div>
          <div className="text-xs text-[#69666D] mt-0.5">
            Generated on {new Date().toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })}
          </div>
        </div>
        <span className="text-[11px] font-bold text-[#233D96] uppercase tracking-wider">
          ScalozFlow
        </span>
      </div>

      {/* Top Header matching Image 2 */}
      <div className="flex flex-col md:flex-row md:items-start justify-between gap-4 mb-6">
        <div className="min-w-0">
          {/* Breadcrumb */}
          <div className="flex items-center gap-2 text-xs text-[#69666D] mb-2 font-medium flex-wrap no-print">
            <Link to={`/dashboard/project-details/${projectId}`} className="hover:text-[#2A262C] transition-colors truncate max-w-[180px] sm:max-w-none">
              {project?.name || 'Projects'}
            </Link>
            <span className="text-[#E3E8F3]">/</span>
            <span className="font-semibold text-[#2A262C]">Archived</span>
          </div>

          {/* Tag: ■ PROJECT ARCHIVE */}
          <div className="flex items-center gap-2 text-[11px] font-bold tracking-[1.4px] text-[#69666D] uppercase mb-1">
            <span className="w-2.5 h-2.5 bg-[#3E60DA] rounded-[2px] shrink-0" />
            <span>PROJECT ARCHIVE</span>
          </div>

          {/* Title matching Scaloz Flow Typography Standard */}
          <h1 className="text-[26px] sm:text-[32px] font-medium text-[#2A262C] tracking-[-0.8px] sm:tracking-[-1.2px] leading-[1.2]">
            Every finished cycle, <span className="text-[#3E60DA]">on record.</span>
          </h1>

          {/* Subtitle */}
          <p className="text-[13px] md:text-sm text-[#69666D] mt-1.5 font-normal leading-[1.65]">
            Completed sprints and strategic epics stay here for review and audit.
          </p>
        </div>

        {/* Action Button: Export history */}
        <div className="flex items-center gap-2.5 shrink-0 self-start no-print">
          <button
            type="button"
            onClick={handleExportHistory}
            title="Export archive history as PDF"
            className="bg-white hover:bg-[#F8FAFE] border border-[#E3E8F3] text-[#2A262C] px-4 py-2 rounded-lg text-xs font-semibold transition-all flex items-center gap-2 shadow-2xs cursor-pointer active:scale-95"
          >
            <Download size={14} className="text-[#69666D]" />
            <span>Export history</span>
          </button>
        </div>
      </div>

      {/* 4 KPI Summary Cards Grid matching Scaloz Flow Standard */}
      <div className="grid grid-cols-2 lg:grid-cols-4 print:grid-cols-4 gap-3 sm:gap-3.5 mb-6 sm:mb-8">
        {/* 1. CYCLES COMPLETED */}
        <div className="bg-white border border-[#E3E8F3] rounded-[9px] p-[14px] sm:p-4 shadow-2xs hover:border-[#A9C3F2] transition-all min-w-0 overflow-hidden">
          <div className="text-[10px] sm:text-[11px] font-bold text-[#69666D] uppercase tracking-[0.5px] sm:tracking-[1.2px] mb-1.5 truncate">
            CYCLES COMPLETED
          </div>
          <div className="text-[24px] sm:text-[28px] font-medium tracking-[-0.8px] text-[#2A262C] leading-none">
            {completedSprints.length}
          </div>
          <div className="text-[11px] text-[#69666D] mt-2 font-normal leading-relaxed truncate">
            {completedSprints.length > 0
              ? `${completedSprints[0].name}${completedSprints[0].startDate ? ` · ${formatSprintDateRange(completedSprints[0].startDate, completedSprints[0].endDate)}` : ''}`
              : 'None completed yet'}
          </div>
        </div>

        {/* 2. POINTS DELIVERED */}
        <div className="bg-white border border-[#E3E8F3] rounded-[9px] p-[14px] sm:p-4 shadow-2xs hover:border-[#A9C3F2] transition-all min-w-0 overflow-hidden">
          <div className="text-[10px] sm:text-[11px] font-bold text-[#69666D] uppercase tracking-[0.5px] sm:tracking-[1.2px] mb-1.5 truncate">
            POINTS DELIVERED
          </div>
          <div className="text-[24px] sm:text-[28px] font-medium tracking-[-0.8px] text-[#2A262C] leading-none">
            {aggregateStats.delivered}
          </div>
          <div className="text-[11px] text-[#69666D] mt-2 font-normal leading-relaxed truncate">
            Of {aggregateStats.planned} planned
          </div>
        </div>

        {/* 3. WORK ITEMS CLOSED */}
        <div className="bg-white border border-[#E3E8F3] rounded-[9px] p-[14px] sm:p-4 shadow-2xs hover:border-[#A9C3F2] transition-all min-w-0 overflow-hidden">
          <div className="text-[10px] sm:text-[11px] font-bold text-[#69666D] uppercase tracking-[0.5px] sm:tracking-[1.2px] mb-1.5 truncate">
            WORK ITEMS CLOSED
          </div>
          <div className="text-[24px] sm:text-[28px] font-medium tracking-[-0.8px] text-[#2A262C] leading-none">
            {aggregateStats.closed}
          </div>
          <div className="text-[11px] text-[#69666D] mt-2 font-normal leading-relaxed truncate">
            {aggregateStats.moved > 0 ? `${aggregateStats.moved} moved to next sprint` : `${aggregateStats.closed} tasks closed`}
          </div>
        </div>

        {/* 4. ARCHIVED EPICS */}
        <div className="bg-white border border-[#E3E8F3] rounded-[9px] p-[14px] sm:p-4 shadow-2xs hover:border-[#A9C3F2] transition-all min-w-0 overflow-hidden">
          <div className="text-[10px] sm:text-[11px] font-bold text-[#69666D] uppercase tracking-[0.5px] sm:tracking-[1.2px] mb-1.5 truncate">
            ARCHIVED EPICS
          </div>
          <div className="text-[24px] sm:text-[28px] font-medium tracking-[-0.8px] text-[#2A262C] leading-none">
            {archivedEpics.length}
          </div>
          <div className="text-[11px] text-[#69666D] mt-2 font-normal leading-relaxed truncate">
            {archivedEpics.length > 0 ? `${archivedEpics.length} fully closed` : 'None fully closed yet'}
          </div>
        </div>
      </div>

      {/* Two Columns Grid matching Image 2 */}
      <div className="grid grid-cols-1 lg:grid-cols-12 print:grid-cols-1 gap-6 items-start">
        {/* Left Column: Cycle History (8 cols) */}
        <div className="lg:col-span-8 print:col-span-1 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-1">
            <div className="flex items-center gap-3">
              <h2 className="text-base font-semibold text-[#2A262C] tracking-[-0.2px]">Cycle history</h2>
              <span className="text-xs text-[#69666D] font-normal">Newest first</span>
            </div>

            {/* Sprint Selector Dropdown */}
            {sprints.length > 0 && (
              <div className="flex flex-col sm:flex-row sm:items-center gap-1.5 sm:gap-2 w-full sm:w-auto no-print">
                <span className="text-xs font-medium text-[#69666D] shrink-0">Filter Sprint:</span>
                <div className="relative w-full sm:w-auto">
                  <select
                    value={selectedSprintId}
                    onChange={e => setSelectedSprintId(e.target.value)}
                    className="w-full sm:w-auto appearance-none bg-white border border-[#E3E8F3] hover:border-[#CBD5E1] text-[#2A262C] text-xs font-semibold rounded-lg pl-3 pr-8 py-1.5 outline-none focus:border-[#2F4EB8] focus:ring-1 focus:ring-[#2F4EB8] transition-all shadow-2xs cursor-pointer"
                  >
                    <option value="ALL">All Completed Sprints ({completedSprints.length})</option>
                    {sprints.map(s => (
                      <option key={s.id} value={s.id.toString()}>
                        {s.name} {s.status?.toUpperCase() === 'COMPLETED' ? '(Completed)' : `(${s.status ? s.status.charAt(0).toUpperCase() + s.status.slice(1).toLowerCase() : 'Active'})`}
                      </option>
                    ))}
                  </select>
                  <ChevronDown size={14} className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[#69666D] pointer-events-none" />
                </div>
              </div>
            )}
          </div>

          {displayedSprints.length > 0 ? (
            displayedSprints.map(sprint => {
              const metrics = getSprintMetrics(sprint);

              return (
                <div
                  key={sprint.id}
                  className="bg-white border border-[#E3E8F3] rounded-[9px] p-[16px] sm:p-6 shadow-2xs space-y-4 sm:space-y-5 hover:border-[#A9C3F2] transition-all min-w-0 break-inside-avoid"
                >
                  {/* Top Header of Sprint Card */}
                  <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-2.5 sm:gap-4">
                    <div className="flex items-start gap-3 min-w-0">
                      <Check size={20} strokeWidth={2.5} className="text-[#2F4EB8] shrink-0 mt-0.5" />
                      <div className="min-w-0">
                        <h3 className="text-base font-semibold text-[#2A262C]">{sprint.name}</h3>
                        <div className="text-xs text-[#69666D] mt-0.5 font-normal break-words">
                          {formatSprintDateRange(sprint.startDate, sprint.endDate)} · {sprint.status?.toUpperCase() === 'COMPLETED' ? `Closed by ${project?.createdBy?.name || 'Project Lead'}` : `Status: ${sprint.status || 'Active'}`}
                        </div>
                      </div>
                    </div>
                    {sprint.status?.toUpperCase() === 'ACTIVE' ? (
                      <div className="flex items-center gap-1.5 bg-[#2F4EB8] text-white px-3 py-1 rounded-[6px] text-xs font-semibold shrink-0 self-start shadow-2xs">
                        <span className="w-1.5 h-1.5 rounded-full bg-white animate-pulse" />
                        In Progress
                      </div>
                    ) : (
                      <div className="flex items-center gap-1.5 bg-[#2A262C] text-white px-3 py-1 rounded-[6px] text-xs font-semibold shrink-0 self-start">
                        <span className="w-1.5 h-1.5 rounded-full bg-white" />
                        {sprint.status?.toUpperCase() === 'COMPLETED' ? 'Completed' : sprint.status || 'Archived'}
                      </div>
                    )}
                  </div>

                  {/* 4 Mini KPI cards matching Image 2 */}
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 sm:gap-3">
                    <div className="bg-[#F8FAFE] border border-[#E3E8F3] rounded-[9px] p-[12px] sm:p-3.5 shadow-2xs min-w-0 overflow-hidden">
                      <div className="text-[10px] sm:text-[11px] font-bold text-[#69666D] uppercase tracking-[0.5px] sm:tracking-[1.2px] mb-1 truncate">PLANNED</div>
                      <div className="text-[19px] sm:text-[22px] font-medium tracking-[-0.7px] text-[#2A262C] leading-none">{metrics.planned} pts</div>
                    </div>
                    <div className="bg-[#F8FAFE] border border-[#E3E8F3] rounded-[9px] p-[12px] sm:p-3.5 shadow-2xs min-w-0 overflow-hidden">
                      <div className="text-[10px] sm:text-[11px] font-bold text-[#69666D] uppercase tracking-[0.5px] sm:tracking-[1.2px] mb-1 truncate">DELIVERED</div>
                      <div className="text-[19px] sm:text-[22px] font-medium tracking-[-0.7px] text-[#2A262C] leading-none">{metrics.delivered} pts</div>
                    </div>
                    <div className="bg-[#F8FAFE] border border-[#E3E8F3] rounded-[9px] p-[12px] sm:p-3.5 shadow-2xs min-w-0 overflow-hidden">
                      <div className="text-[10px] sm:text-[11px] font-bold text-[#69666D] uppercase tracking-[0.5px] sm:tracking-[1.2px] mb-1 truncate">TASKS DONE</div>
                      <div className="text-[19px] sm:text-[22px] font-medium tracking-[-0.7px] text-[#2A262C] leading-none">
                        {metrics.doneCount} of {metrics.tasks.length}
                      </div>
                    </div>
                    <div className="bg-[#F8FAFE] border border-[#E3E8F3] rounded-[9px] p-[12px] sm:p-3.5 shadow-2xs min-w-0 overflow-hidden">
                      <div className="text-[10px] sm:text-[11px] font-bold text-[#69666D] uppercase tracking-[0.5px] sm:tracking-[1.2px] mb-1 truncate">AVG CYCLE TIME</div>
                      <div className="text-[19px] sm:text-[22px] font-medium tracking-[-0.7px] text-[#2A262C] leading-none">{metrics.avgCycleTime}</div>
                    </div>
                  </div>

                  {/* Closed Work Sample */}
                  <div>
                    <div className="text-[11px] font-bold text-[#69666D] uppercase tracking-[1.2px] mb-2">
                      CLOSED WORK (SAMPLE)
                    </div>
                    <div className="divide-y divide-[#E3E8F3]">
                      {metrics.tasks.length > 0 ? (
                        metrics.tasks.map(task => {
                          const isDone = task.status && (task.status.toUpperCase() === 'DONE' || task.status.toUpperCase() === 'COMPLETED');
                          const initials = getUserInitials(task.assignee?.name);
                          const avatarClass = getAvatarClass(task.assignee?.name);

                          return (
                            <div
                              key={task.id}
                              onClick={() => {
                                setActiveTaskId(task.id);
                                setIsDetailModalOpen(true);
                              }}
                              className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 py-2.5 px-2.5 sm:px-3 hover:bg-[#F8FAFE] rounded-lg transition-colors cursor-pointer group"
                            >
                              <div className="flex items-center gap-2.5 min-w-0 flex-1">
                                <span className="text-xs font-bold text-[#2F4EB8] hover:text-[#233D96] w-auto sm:w-24 shrink-0 group-hover:underline">
                                  {getTaskCode(task.id, task.project?.name || project?.name, task.projectSequence)}
                                </span>
                                <span className="text-xs font-medium text-[#2A262C] flex-1 truncate print:whitespace-normal print:overflow-visible min-w-0 sm:pr-4">
                                  {task.title}
                                </span>
                              </div>
                              <div className="flex items-center justify-between sm:justify-end gap-2 sm:gap-4 shrink-0">
                                <div className={`w-6 h-6 rounded-full flex items-center justify-center text-[10px] font-bold shrink-0 uppercase shadow-2xs ${avatarClass}`}>
                                  {initials}
                                </div>
                                {isDone ? (
                                  <span className="inline-flex items-center gap-1.5 bg-[#2A262C] text-white text-[11px] font-semibold px-2.5 py-0.5 rounded-[6px] shrink-0">
                                    <span className="w-1.5 h-1.5 rounded-full bg-white" />
                                    Done
                                  </span>
                                ) : (
                                  <span className="inline-flex items-center text-[#69666D] bg-[#F8FAFE] border border-[#E3E8F3] text-[11px] font-medium px-2.5 py-0.5 rounded-[6px] shrink-0">
                                    Moved to next sprint
                                  </span>
                                )}
                              </div>
                            </div>
                          );
                        })
                      ) : (
                        <div className="py-6 text-center text-xs text-[#69666D]">
                          No tasks recorded in this cycle.
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              );
            })
          ) : (
            <div className="bg-white border border-[#E3E8F3] rounded-[9px] p-12 text-center shadow-2xs space-y-3">
              <Archive size={28} className="text-[#2F4EB8] mx-auto" />
              <h3 className="text-base font-semibold text-[#2A262C] tracking-[-0.2px]">No completed cycles found</h3>
              <p className="text-xs text-[#69666D] max-w-sm mx-auto">
                When sprints or iteration intervals are completed, their summary metrics and closed work samples will appear here.
              </p>
            </div>
          )}
        </div>

        {/* Right Column: Strategic Epics (4 cols) */}
        <div className="lg:col-span-4 print:col-span-1 space-y-4 print:mt-4">
          <div className="flex items-center justify-between pb-1">
            <h2 className="text-base font-semibold text-[#2A262C] tracking-[-0.2px]">Strategic epics</h2>
            <span className="text-[11px] font-semibold text-[#69666D] bg-[#F8FAFE] border border-[#E3E8F3] px-2.5 py-0.5 rounded-[6px]">
              {archivedEpics.length} archived
            </span>
          </div>

          {archivedEpics.length === 0 ? (
            /* Empty State matching Image 2 */
            <div
              style={{ border: '1.5px dashed #5785E0' }}
              className="bg-[#EFF3FD]/30 rounded-[9px] p-[20px] sm:p-8 min-h-[260px] sm:min-h-[420px] flex flex-col items-center justify-center text-center space-y-4 shadow-2xs"
            >
              <Archive size={28} className="text-[#2F4EB8]" />
              <div className="space-y-1.5 max-w-xs">
                <h3 className="text-base font-semibold text-[#2A262C] tracking-[-0.2px]">No archived epics yet.</h3>
                <p className="text-xs text-[#69666D] leading-relaxed">
                  An epic moves here once all of its tasks are done and the project manager closes it.{' '}
                  {inFlightEpicsCount > 0
                    ? `${inFlightEpicsCount} epic${inFlightEpicsCount === 1 ? '' : 's'} ${inFlightEpicsCount === 1 ? 'is' : 'are'} still in flight.`
                    : 'Three epics are still in flight.'}
                </p>
              </div>
              <Link
                to={`/dashboard/roadmap/${projectId}`}
                className="text-xs font-semibold text-[#2F4EB8] hover:text-[#233D96] hover:underline inline-flex items-center gap-1 pt-1 no-print"
              >
                View roadmap
              </Link>
            </div>
          ) : (
            <div className="space-y-3">
              {archivedEpics.map(epic => {
                const children = tasks.filter(t => t.parentId === epic.id || (t.parentTask && t.parentTask.id === epic.id));
                const isExpanded = expandedEpicIds.has(epic.id);
                const epicColor = (epic as any).epicColor || '#3E60DA';

                return (
                  <div
                    key={epic.id}
                    className="bg-white border border-[#E3E8F3] rounded-[9px] overflow-hidden shadow-2xs hover:border-[#A9C3F2] transition-all"
                  >
                    <div
                      onClick={() => {
                        const next = new Set(expandedEpicIds);
                        if (next.has(epic.id)) next.delete(epic.id);
                        else next.add(epic.id);
                        setExpandedEpicIds(next);
                      }}
                      className="p-[14px] sm:p-4 cursor-pointer hover:bg-[#F8FAFE] flex items-center justify-between gap-3"
                    >
                      <div className="flex items-center gap-3 min-w-0 flex-1">
                        <div className="w-2.5 h-7 rounded-sm shrink-0" style={{ backgroundColor: epicColor }} />
                        <div className="min-w-0 flex-1">
                          <h3 className="text-sm font-semibold text-[#2A262C] hover:text-[#2F4EB8] transition-colors truncate">
                            {epic.title}
                          </h3>
                          <div className="flex flex-wrap items-center gap-2 mt-0.5">
                            <span className="text-[11px] font-bold text-[#69666D] uppercase tracking-[1.2px]">
                              {children.length} Components
                            </span>
                            <span className="text-[10px] font-bold text-[#2F4EB8] bg-[#EFF3FD] border border-[#E3E8F3] px-1.5 py-0.5 rounded-[6px] flex items-center gap-1">
                              <CheckCircle size={10} /> Fulfilled
                            </span>
                          </div>
                        </div>
                      </div>
                      <ChevronRight
                        size={16}
                        className={`text-[#69666D] shrink-0 transition-transform ${isExpanded ? 'rotate-90' : ''}`}
                      />
                    </div>
                    {isExpanded && (
                      <div className="border-t border-[#E3E8F3] bg-[#F8FAFE] p-2 space-y-1">
                        {children.map(child => (
                          <div
                            key={child.id}
                            onClick={() => {
                              setActiveTaskId(child.id);
                              setIsDetailModalOpen(true);
                            }}
                            className="flex items-center justify-between gap-2 px-3 py-2 bg-white rounded-lg border border-[#E3E8F3] hover:border-[#A9C3F2] cursor-pointer text-xs"
                          >
                            <span className="font-bold text-[#2F4EB8] shrink-0">
                              {getTaskCode(child.id, project?.name, child.projectSequence)}
                            </span>
                            <span className="font-medium text-[#2A262C] flex-1 truncate min-w-0 mx-1 sm:mx-3">
                              {child.title}
                            </span>
                            <span className="text-[10px] font-semibold text-white bg-[#2A262C] px-2 py-0.5 rounded-[6px] shrink-0">
                              Done
                            </span>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {/* Task Detail Modal */}
      {isDetailModalOpen && activeTaskId && (
        <TaskDetailModal
          taskId={activeTaskId}
          projectId={Number(projectId)}
          initialTask={tasks.find(t => t.id === activeTaskId) || null}
          initialSprints={sprints}
          initialAllTasks={tasks}
          isOpen={isDetailModalOpen}
          onClose={() => setIsDetailModalOpen(false)}
          onUpdate={fetchData}
          onDelete={fetchData}
        />
      )}
    </div>
  );
};

export default Archived;
