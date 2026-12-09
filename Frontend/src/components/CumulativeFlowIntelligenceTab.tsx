import React, { useState, useEffect, useMemo, useRef } from 'react';
import {
  Activity,
  AlertTriangle,
  ArrowRight,
  BarChart2,
  Calendar,
  CheckCircle,
  ChevronRight,
  Clock,
  Filter,
  Flame,
  HelpCircle,
  Hourglass,
  Info,
  Layers,
  LineChart,
  RefreshCw,
  TrendingDown,
  TrendingUp,
  Users,
  Zap,
  ShieldAlert,
  SlidersHorizontal,
  Sparkles,
  ChevronDown,
  ChevronUp,
  AreaChart,
  BarChart3,
  PieChart,
  Triangle,
  LayoutGrid,
  Table as TableIcon
} from 'lucide-react';
import type { Task, Sprint, Project, User } from '../types';
import { getTaskCode } from '../services/projectUtils';
import api from '../services/api';

const CFD_CHART_OPTIONS = [
  {
    id: 'AREA',
    label: 'Area',
    icon: <AreaChart size={14} className="text-[#1F6FEB]" />
  },
  {
    id: 'LINE',
    label: 'Line',
    icon: <TrendingUp size={14} className="text-[#1F6FEB]" />
  },
  {
    id: 'BAR',
    label: 'Bar',
    icon: <BarChart3 size={14} className="text-[#1F6FEB]" />
  },
  {
    id: 'PIE',
    label: 'Pie',
    icon: <PieChart size={14} className="text-[#00C7E5]" />
  },
  {
    id: 'DONUT',
    label: 'Donut',
    icon: (
      <svg className="w-3.5 h-3.5 text-[#1F6FEB]" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round">
        <circle cx="12" cy="12" r="7" strokeDasharray="34" strokeDashoffset="9" />
      </svg>
    )
  },
  {
    id: 'FUNNEL',
    label: 'Funnel',
    icon: <Filter size={14} className="text-[#1F6FEB]" />
  },
  {
    id: 'PYRAMID',
    label: 'Pyramid',
    icon: <Triangle size={14} className="text-[#00C7E5]" />
  },
  {
    id: 'COUNT',
    label: 'Count',
    icon: <LayoutGrid size={14} className="text-[#6B778C]" />
  },
  {
    id: 'TABLE',
    label: 'Table',
    icon: <TableIcon size={14} className="text-[#1F6FEB]" />
  }
] as const;

export interface CumulativeFlowIntelligenceTabProps {
  projectId: number;
  selectedSprintId: number | 'all';
  sprints: Sprint[];
  sprintTasksMap: Record<number, Task[]>;
  tasks: Task[];
  project: Project | null;
  users: User[];
  selectedMember?: string;
  onSelectTask?: (taskId: number) => void;
}

interface CFDSnapshotTask {
  id: number;
  title: string;
  code?: string;
  stage: 'TODO' | 'WIP' | 'IN_REVIEW' | 'UAT' | 'DONE';
  sp: number;
}

interface CFDSnapshot {
  date: string;
  label: string;
  sprintName?: string;
  timestamp: number;
  todoCount: number;
  wipCount: number;
  reviewCount: number;
  uatCount: number;
  doneCount: number;
  totalCount: number;
  todoSP: number;
  wipSP: number;
  reviewSP: number;
  uatSP: number;
  doneSP: number;
  totalSP: number;
  tasks?: CFDSnapshotTask[];
}

interface WeeklyThroughputItem {
  weekKey: string;
  weekLabel: string;
  startDateLabel?: string;
  startDate: string;
  endDate: string;
  tasksCompleted: number;
  spCompleted: number;
  tasksCreated?: number;
  spCreated?: number;
  isCurrentWeek?: boolean;
}

/**
 * Normalizes task status into one of 5 canonical CFD stages.
 * Strictly excludes PM intake/approval states ('Pending PM Review', 'Approved Awaiting Assignment', etc.)
 * from the development 'IN_REVIEW' stage, mapping them to 'TODO' (Backlog / Intake).
 */
export function getCFDStage(rawStatus?: string): 'TODO' | 'WIP' | 'IN_REVIEW' | 'UAT' | 'DONE' | null {
  if (!rawStatus) return 'TODO';
  const s = rawStatus.trim().toUpperCase();

  // 1. Exclude PM intake/pre-development statuses & rejected from active sprint CFD
  // (These only belong in the PM Review Queue, not on the active Sprint Board)
  if (
    s === 'PENDING PM REVIEW' ||
    s.includes('PM REVIEW') ||
    s === 'AWAITING CLARIFICATION' ||
    s === 'APPROVED AWAITING ASSIGNMENT' ||
    s.includes('AWAITING ASSIGNMENT') ||
    s === 'REJECTED'
  ) {
    return null;
  }

  // 2. Done / Completed
  if (s === 'DONE' || s === 'COMPLETED' || s === 'RESOLVED' || s === 'CLOSED') {
    return 'DONE';
  }

  // 3. UAT / QA / Testing
  if (
    s === 'UAT' ||
    s === 'IN UAT' ||
    s === 'IN_UAT' ||
    s === 'QA' ||
    s === 'IN QA' ||
    s === 'IN_QA' ||
    s === 'TESTING' ||
    s === 'IN TESTING' ||
    s === 'IN_TESTING' ||
    s.includes('TESTING') ||
    s.includes('UAT') ||
    s.includes('QA')
  ) {
    return 'UAT';
  }

  // 4. In Review (Code Review / Peer Review) - strictly for active development review
  if (
    s === 'IN REVIEW' ||
    s === 'IN_REVIEW' ||
    s === 'UNDER REVIEW' ||
    s === 'CODE REVIEW' ||
    s === 'PEER REVIEW' ||
    s === 'REVIEW' ||
    s.includes('CODE REVIEW') ||
    s.includes('PEER REVIEW')
  ) {
    return 'IN_REVIEW';
  }

  // 5. In Progress / Active WIP
  if (
    s === 'IN PROGRESS' ||
    s === 'IN_PROGRESS' ||
    s === 'ACTIVE' ||
    s === 'DEV' ||
    s === 'IN DEV' ||
    s === 'IN_DEV' ||
    s === 'DOING' ||
    s === 'WIP' ||
    s.includes('PROGRESS')
  ) {
    return 'WIP';
  }

  // 6. To Do (Default)
  return 'TODO';
}

export const CumulativeFlowIntelligenceTab: React.FC<CumulativeFlowIntelligenceTabProps> = ({
  projectId,
  selectedSprintId,
  sprints,
  sprintTasksMap,
  tasks,
  project,
  users,
  selectedMember = 'all',
  onSelectTask
}) => {
  // View & Mode Controls
  const [metricMode, setMetricMode] = useState<'COUNT' | 'SP'>('COUNT');
  const [timeRange, setTimeRange] = useState<'SPRINT' | '14D' | '30D' | '60D' | 'ALL' | 'CUSTOM'>('SPRINT');
  const [selectedCfdSprintId, setSelectedCfdSprintId] = useState<number | 'all' | null>(null);
  const [isSprintDropdownOpen, setIsSprintDropdownOpen] = useState(false);
  const sprintDropdownRef = useRef<HTMLDivElement>(null);
  const [customStartDate, setCustomStartDate] = useState<string>('');
  const [customEndDate, setCustomEndDate] = useState<string>('');
  const [showDatePicker, setShowDatePicker] = useState<boolean>(false);
  const [chartStyle, setChartStyle] = useState<'STEPPED' | 'SMOOTH' | 'COLUMNS'>('COLUMNS');
  const [chartMode, setChartMode] = useState<'AREA' | 'LINE' | 'BAR' | 'PIE' | 'DONUT' | 'FUNNEL' | 'PYRAMID' | 'COUNT' | 'TABLE'>('BAR');
  const [isChartTypeDropdownOpen, setIsChartTypeDropdownOpen] = useState(false);
  const chartTypeDropdownRef = useRef<HTMLDivElement>(null);
  const [hoveredIndex, setHoveredIndex] = useState<number | null>(null);
  const [showBottleneckDrillDown, setShowBottleneckDrillDown] = useState(false);

  // Close dropdown on outside click
  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (chartTypeDropdownRef.current && !chartTypeDropdownRef.current.contains(event.target as Node)) {
        setIsChartTypeDropdownOpen(false);
      }
      if (sprintDropdownRef.current && !sprintDropdownRef.current.contains(event.target as Node)) {
        setIsSprintDropdownOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
    };
  }, []);

  // 8.3 Throughput Customizable Range & Dates
  const [throughputRange, setThroughputRange] = useState<'2W' | '4W' | '6W' | '8W' | '12W' | 'CUSTOM'>('6W');
  const [throughputStartDate, setThroughputStartDate] = useState<string>('');
  const [throughputEndDate, setThroughputEndDate] = useState<string>('');
  const [showThroughputDatePicker, setShowThroughputDatePicker] = useState<boolean>(false);

  // Active Sprint
  const currentSprint = useMemo(() => {
    const sId = selectedCfdSprintId !== null ? selectedCfdSprintId : selectedSprintId;
    if (sId === 'all') {
      return sprints.find(s => s.status?.toUpperCase() === 'ACTIVE') || sprints[0] || null;
    }
    return sprints.find(s => s.id === sId) || sprints.find(s => s.status?.toUpperCase() === 'ACTIVE') || sprints[0] || null;
  }, [sprints, selectedSprintId, selectedCfdSprintId]);

  // Pre-fill initial date range values
  useEffect(() => {
    const now = new Date();
    const curYear = now.getFullYear();
    const curMonth = String(now.getMonth() + 1).padStart(2, '0');
    const curDay = String(now.getDate()).padStart(2, '0');
    const todayStr = `${curYear}-${curMonth}-${curDay}`;

    if (!customEndDate) {
      setCustomEndDate(todayStr);
    }
    if (!throughputEndDate) {
      setThroughputEndDate(todayStr);
    }
    if (!throughputStartDate) {
      const past6W = new Date(now.getTime() - 42 * 86400000);
      const sYear = past6W.getFullYear();
      const sMonth = String(past6W.getMonth() + 1).padStart(2, '0');
      const sDay = String(past6W.getDate()).padStart(2, '0');
      setThroughputStartDate(`${sYear}-${sMonth}-${sDay}`);
    }
    if (!customStartDate) {
      if (currentSprint?.startDate) {
        const sd = new Date(currentSprint.startDate);
        const sYear = sd.getFullYear();
        const sMonth = String(sd.getMonth() + 1).padStart(2, '0');
        const sDay = String(sd.getDate()).padStart(2, '0');
        setCustomStartDate(`${sYear}-${sMonth}-${sDay}`);
      } else {
        const past30 = new Date(now.getTime() - 30 * 86400000);
        const pYear = past30.getFullYear();
        const pMonth = String(past30.getMonth() + 1).padStart(2, '0');
        const pDay = String(past30.getDate()).padStart(2, '0');
        setCustomStartDate(`${pYear}-${pMonth}-${pDay}`);
      }
    }
  }, [currentSprint]);

  // Tasks in scope - combine sprintTasksMap when viewing historical ranges or multiple sprints
  const activeTasks = useMemo(() => {
    const filterBoardTasks = (taskList: Task[]) => {
      return (taskList || []).filter(t => getCFDStage(t.status) !== null);
    };

    const isMultiSprint = sprints && sprints.length > 1 && (selectedCfdSprintId === 'all' || (timeRange === 'SPRINT' && selectedCfdSprintId === null));
    if (timeRange === 'CUSTOM' || timeRange === 'ALL' || timeRange === '60D' || selectedCfdSprintId === 'all' || isMultiSprint) {
      const allMapped = Object.values(sprintTasksMap || {}).flat();
      if (allMapped.length > 0) {
        const taskMap = new Map<number, Task>();
        (tasks || []).forEach(t => taskMap.set(t.id, t));
        allMapped.forEach(t => taskMap.set(t.id, t));
        return filterBoardTasks(Array.from(taskMap.values()));
      }
    }
    if ((timeRange === 'SPRINT' || selectedCfdSprintId !== null) && selectedCfdSprintId !== 'all' && currentSprint?.id) {
      if (sprintTasksMap && sprintTasksMap[currentSprint.id] && sprintTasksMap[currentSprint.id].length > 0) {
        return filterBoardTasks(sprintTasksMap[currentSprint.id]);
      }
      const filtered = (tasks || []).filter(t => t.sprint?.id === currentSprint.id);
      if (filtered.length > 0) return filterBoardTasks(filtered);
    }
    return filterBoardTasks(tasks || []);
  }, [tasks, sprintTasksMap, timeRange, currentSprint, selectedCfdSprintId, sprints]);

  // -------------------------------------------------------------
  // 1. TIMELINE & CFD SNAPSHOT GENERATION
  // -------------------------------------------------------------
  const cfdData = useMemo(() => {
    if (!activeTasks || activeTasks.length === 0) {
      return [];
    }

    // If multiple sprints exist and viewing multiple sprints side-by-side (Sprint 1, Sprint 2, ...):
    const isMultiSprintView = sprints && sprints.length > 1 && (
      selectedCfdSprintId === 'all' ||
      timeRange === 'ALL' ||
      (timeRange === 'SPRINT' && selectedCfdSprintId === null)
    );

    if (isMultiSprintView) {
      // Keep active and completed sprints, or any sprint that has tasks
      const candidateSprints = sprints.filter(s =>
        s.status?.toUpperCase() !== 'PLANNED' ||
        (sprintTasksMap && sprintTasksMap[s.id] && sprintTasksMap[s.id].length > 0) ||
        (tasks || []).some(t => t.sprint?.id === s.id || (t as any).sprintId === s.id)
      );
      const sprintsToShow = candidateSprints.length >= 2 ? candidateSprints : sprints;

      // Chronological sort: Sprint 1 (left) -> Sprint 2 (right)
      const sortedSprints = [...sprintsToShow].sort((a, b) => {
        const aName = (a.name || (a as any).sprintName || '').trim();
        const bName = (b.name || (b as any).sprintName || '').trim();
        if (aName && bName) {
          const matchA = aName.match(/\d+/);
          const matchB = bName.match(/\d+/);
          if (matchA && matchB) {
            const numA = parseInt(matchA[0], 10);
            const numB = parseInt(matchB[0], 10);
            if (numA !== numB) return numA - numB;
          }
          const cmp = aName.localeCompare(bName, undefined, { numeric: true });
          if (cmp !== 0) return cmp;
        }
        if (a.id !== b.id) return a.id - b.id;
        return 0;
      });

      const sprintPoints: CFDSnapshot[] = sortedSprints.map((sprint, sprintIdx) => {
        // Resolve tasks for this specific sprint (excluding review-queue & rejected tasks)
        const rawSTasks = (sprintTasksMap && sprintTasksMap[sprint.id] && sprintTasksMap[sprint.id].length > 0)
          ? sprintTasksMap[sprint.id]
          : (tasks || []).filter(t => t.sprint?.id === sprint.id || (t as any).sprintId === sprint.id);
        const sTasks = (rawSTasks || []).filter(t => getCFDStage(t.status) !== null);

        let todoCount = 0;
        let wipCount = 0;
        let reviewCount = 0;
        let uatCount = 0;
        let doneCount = 0;
        let todoSP = 0;
        let wipSP = 0;
        let reviewSP = 0;
        let uatSP = 0;
        let doneSP = 0;
        const snapshotTasks: CFDSnapshotTask[] = [];

        sTasks.forEach(task => {
          const stage = getCFDStage(task.status);
          if (!stage) return;
          const sp = task.storyPoints || 0;

          if (stage === 'DONE') {
            doneCount++;
            doneSP += sp;
          } else if (stage === 'UAT') {
            uatCount++;
            uatSP += sp;
          } else if (stage === 'IN_REVIEW') {
            reviewCount++;
            reviewSP += sp;
          } else if (stage === 'WIP') {
            wipCount++;
            wipSP += sp;
          } else if (stage === 'TODO') {
            todoCount++;
            todoSP += sp;
          }

          snapshotTasks.push({
            id: task.id,
            title: task.title,
            code: getTaskCode(task.id, task.project?.name || project?.name, task.projectSequence),
            stage,
            sp
          });
        });

        // Date label for this sprint
        let dateLabel = '';
        if (sprint.startDate) {
          const sd = new Date(sprint.startDate);
          if (!isNaN(sd.getTime())) {
            dateLabel = `${sd.getMonth() + 1}/${sd.getDate()}`;
          }
        }
        if (!dateLabel) {
          const nowD = new Date();
          dateLabel = `${nowD.getMonth() + 1}/${nowD.getDate()}`;
        }

        const sprintTime = sprint.startDate ? new Date(sprint.startDate).getTime() : Date.now();
        const resolvedSprintName = (sprint.name || (sprint as any).sprintName || (sprint as any).title || '').trim() || (sprintIdx === 0 ? 'Sprint 1' : `Sprint ${sprintIdx + 1}`);

        return {
          date: sprint.startDate || new Date().toISOString().split('T')[0],
          label: dateLabel,
          sprintName: resolvedSprintName,
          timestamp: sprintTime,
          todoCount,
          wipCount,
          reviewCount,
          uatCount,
          doneCount,
          totalCount: todoCount + wipCount + reviewCount + uatCount + doneCount,
          todoSP,
          wipSP,
          reviewSP,
          uatSP,
          doneSP,
          totalSP: todoSP + wipSP + reviewSP + uatSP + doneSP,
          tasks: snapshotTasks
        };
      });

      return sprintPoints;
    }

    const now = new Date();
    let startDate: Date;
    let endDate: Date;

    const taskDates = activeTasks
      .flatMap(t => [
        t.createdAt ? new Date(t.createdAt).getTime() : NaN,
        t.completedAt ? new Date(t.completedAt).getTime() : NaN,
        t.updatedAt ? new Date(t.updatedAt).getTime() : NaN
      ])
      .filter(t => !isNaN(t));
    const maxTaskDate = taskDates.length > 0 ? Math.max(...taskDates) : now.getTime();
    const minTaskDate = taskDates.length > 0 ? Math.min(...taskDates) : now.getTime() - 14 * 86400000;

    if (timeRange === 'CUSTOM' && customStartDate) {
      const parts = customStartDate.split('-').map(Number);
      if (parts.length === 3 && !isNaN(parts[0]) && !isNaN(parts[1]) && !isNaN(parts[2])) {
        startDate = new Date(parts[0], parts[1] - 1, parts[2], 0, 0, 0, 0);
      } else {
        startDate = new Date(customStartDate);
      }

      if (customEndDate) {
        const endParts = customEndDate.split('-').map(Number);
        if (endParts.length === 3 && !isNaN(endParts[0]) && !isNaN(endParts[1]) && !isNaN(endParts[2])) {
          endDate = new Date(endParts[0], endParts[1] - 1, endParts[2], 23, 59, 59, 999);
        } else {
          endDate = new Date(customEndDate);
        }
      } else {
        endDate = new Date(now);
      }
    } else if (timeRange === '14D') {
      startDate = new Date(now.getTime() - 14 * 86400000);
      endDate = new Date(now);
    } else if (timeRange === '30D') {
      startDate = new Date(now.getTime() - 30 * 86400000);
      endDate = new Date(now);
    } else if (timeRange === '60D') {
      startDate = new Date(now.getTime() - 60 * 86400000);
      endDate = new Date(now);
    } else if (timeRange === 'SPRINT' && selectedCfdSprintId !== 'all' && currentSprint?.startDate) {
      startDate = new Date(currentSprint.startDate);
      const sprintEnd = currentSprint.endDate ? new Date(currentSprint.endDate) : new Date(startDate.getTime() + 14 * 86400000);
      // For active sprints, cap at today so we don't display future days or artificial tomorrow dates
      if (currentSprint.status?.toUpperCase() === 'ACTIVE' && sprintEnd.getTime() > now.getTime()) {
        endDate = new Date(now);
      } else {
        endDate = sprintEnd;
      }
    } else {
      // All sprints / Full scope: span from earliest sprint or task date to today
      const sprintStartDates = (sprints || []).map(s => s.startDate ? new Date(s.startDate).getTime() : NaN).filter(t => !isNaN(t));
      const earliestSprintStart = sprintStartDates.length > 0 ? Math.min(...sprintStartDates) : minTaskDate;
      startDate = new Date(Math.min(earliestSprintStart, minTaskDate));
      endDate = new Date(now);
    }

    // Never project into the future beyond today (unless explicitly requested via customEndDate)
    const todayEnd = new Date(now);
    todayEnd.setHours(23, 59, 59, 999);
    if (!(timeRange === 'CUSTOM' && customEndDate) && endDate.getTime() > todayEnd.getTime()) {
      endDate = new Date(todayEnd);
    }

    // Ensure valid timeline
    if (isNaN(startDate.getTime()) || isNaN(endDate.getTime()) || startDate >= endDate) {
      startDate = new Date(now.getTime() - 14 * 86400000);
      endDate = new Date(todayEnd);
    }

    // Normalize startDate to midnight and endDate to end-of-day
    startDate.setHours(0, 0, 0, 0);
    endDate.setHours(23, 59, 59, 999);

    // Generate daily points
    const points: CFDSnapshot[] = [];
    const diffDays = Math.max(1, Math.ceil((endDate.getTime() - startDate.getTime()) / 86400000));
    const stepDays = diffDays > 120 ? 4 : diffDays > 60 ? 2 : 1;

    let dayCursor = new Date(startDate);
    dayCursor.setHours(0, 0, 0, 0);

    const endMs = endDate.getTime();
    let index = 0;

    while (dayCursor.getTime() <= endMs) {
      const curYear = dayCursor.getFullYear();
      const curMonth = String(dayCursor.getMonth() + 1).padStart(2, '0');
      const curDay = String(dayCursor.getDate()).padStart(2, '0');
      const isoDate = `${curYear}-${curMonth}-${curDay}`;
      const monthDay = `${dayCursor.getMonth() + 1}/${dayCursor.getDate()}`;

      // End-of-day timestamp for this daily cumulative snapshot
      const dayEndOfDay = new Date(dayCursor);
      dayEndOfDay.setHours(23, 59, 59, 999);
      const snapshotTime = dayEndOfDay.getTime();

      let todoCount = 0;
      let wipCount = 0;
      let reviewCount = 0;
      let uatCount = 0;
      let doneCount = 0;
      let todoSP = 0;
      let wipSP = 0;
      let reviewSP = 0;
      let uatSP = 0;
      let doneSP = 0;
      const snapshotTasks: CFDSnapshotTask[] = [];

      activeTasks.forEach(task => {
        const taskCreated = task.createdAt ? new Date(task.createdAt).getTime() : startDate.getTime();
        const statusUpper = (task.status || '').toUpperCase().trim();
        const isDone = statusUpper === 'DONE' || statusUpper === 'COMPLETED' || statusUpper === 'RESOLVED' || statusUpper === 'CLOSED';

        let taskCompleted = Infinity;
        if (task.completedAt) {
          taskCompleted = new Date(task.completedAt).getTime();
        } else if (isDone) {
          taskCompleted = task.updatedAt ? new Date(task.updatedAt).getTime() : taskCreated;
        }

        const sp = task.storyPoints || 0;

        // Only evaluate if task existed on or before this snapshot date
        if (taskCreated <= snapshotTime) {
          const isDoneByNow = taskCompleted <= snapshotTime;
          let stage: 'TODO' | 'WIP' | 'IN_REVIEW' | 'UAT' | 'DONE';

          if (isDoneByNow) {
            stage = 'DONE';
            doneCount++;
            doneSP += sp;
          } else {
            const rawStage = getCFDStage(task.status);
            if (!rawStage) return;
            stage = rawStage;
            if (stage === 'DONE') stage = 'TODO'; // was not done yet as of snapshot date
            if (stage === 'UAT') {
              uatCount++;
              uatSP += sp;
            } else if (stage === 'IN_REVIEW') {
              reviewCount++;
              reviewSP += sp;
            } else if (stage === 'WIP') {
              wipCount++;
              wipSP += sp;
            } else if (stage === 'TODO') {
              todoCount++;
              todoSP += sp;
            }
          }

          snapshotTasks.push({
            id: task.id,
            title: task.title,
            code: getTaskCode(task.id, task.project?.name || project?.name, task.projectSequence),
            stage,
            sp
          });
        }
      });

      points.push({
        date: isoDate,
        label: monthDay,
        timestamp: snapshotTime,
        todoCount,
        wipCount,
        reviewCount,
        uatCount,
        doneCount,
        totalCount: todoCount + wipCount + reviewCount + uatCount + doneCount,
        todoSP,
        wipSP,
        reviewSP,
        uatSP,
        doneSP,
        totalSP: todoSP + wipSP + reviewSP + uatSP + doneSP,
        tasks: snapshotTasks
      });

      // Next step
      dayCursor = new Date(dayCursor.getTime() + stepDays * 86400000);
      index++;
      if (index > 300) break; // generous safety guard for multi-month custom ranges
    }

    return points;
  }, [activeTasks, currentSprint, timeRange, customStartDate, customEndDate, project, sprints, sprintTasksMap, selectedCfdSprintId]);

  // -------------------------------------------------------------
  // 8.1 WIP MONITORING CALCULATIONS
  // -------------------------------------------------------------
  const wipMetrics = useMemo(() => {
    // Current in-progress tasks
    const currentWIPTasks = activeTasks.filter(t => {
      const stage = getCFDStage(t.status);
      return stage === 'WIP' || stage === 'IN_REVIEW' || stage === 'UAT';
    });

    const currentWIP = currentWIPTasks.length;
    const currentWIPSP = currentWIPTasks.reduce((sum, t) => sum + (t.storyPoints || 0), 0);

    // Calculate Average WIP and Maximum WIP from CFD history points
    const wipCounts = cfdData.map(p => (metricMode === 'COUNT' ? p.wipCount + p.reviewCount + p.uatCount : p.wipSP + p.reviewSP + p.uatSP));
    const maxWIP = wipCounts.length > 0 ? Math.max(...wipCounts, currentWIP) : currentWIP;
    const avgWIP = wipCounts.length > 0
      ? Math.round((wipCounts.reduce((sum, v) => sum + v, 0) / wipCounts.length) * 10) / 10
      : currentWIP;

    // WIP Trend: Compare recent 3 snapshots with initial/prior snapshots
    let wipTrendDirection: 'ACCUMULATING' | 'STABLE' | 'DRAINING' = 'STABLE';
    let wipTrendPercent = 0;

    if (cfdData.length >= 4) {
      const recentWindow = cfdData.slice(-3);
      const priorWindow = cfdData.slice(0, Math.max(1, Math.floor(cfdData.length / 2)));
      const recentAvg = recentWindow.reduce((sum, p) => sum + (metricMode === 'COUNT' ? p.wipCount + p.reviewCount + p.uatCount : p.wipSP + p.reviewSP + p.uatSP), 0) / recentWindow.length;
      const priorAvg = priorWindow.reduce((sum, p) => sum + (metricMode === 'COUNT' ? p.wipCount + p.reviewCount + p.uatCount : p.wipSP + p.reviewSP + p.uatSP), 0) / priorWindow.length;

      const diff = recentAvg - priorAvg;
      wipTrendPercent = priorAvg > 0 ? Math.round((diff / priorAvg) * 100) : (recentAvg > 0 ? 100 : 0);

      if (wipTrendPercent > 15) {
        wipTrendDirection = 'ACCUMULATING';
      } else if (wipTrendPercent < -15) {
        wipTrendDirection = 'DRAINING';
      } else {
        wipTrendDirection = 'STABLE';
      }
    }

    // Recommended WIP capacity based on team size
    const activeAssignees = new Set(activeTasks.map(t => t.assigneeId || t.assignee?.id).filter(Boolean));
    const teamCapacity = Math.max(2, activeAssignees.size || users.length || 3);
    const recommendedWIPLimit = teamCapacity * 2; // ~2 WIP per person guideline

    return {
      currentWIP,
      currentWIPSP,
      currentWIPTasks,
      avgWIP,
      maxWIP,
      wipTrendDirection,
      wipTrendPercent,
      recommendedWIPLimit,
      isWIPExcessive: currentWIP > recommendedWIPLimit
    };
  }, [activeTasks, cfdData, metricMode, users]);

  // -------------------------------------------------------------
  // 8.2 BOTTLENECK DETECTION ENGINE
  // -------------------------------------------------------------
  const bottleneckData = useMemo(() => {
    // Condition: If In Progress area continues increasing while Done remains relatively flat
    if (cfdData.length < 3) {
      return {
        hasBottleneck: false,
        wipGrowthPct: 0,
        doneGrowthPct: 0,
        agingInFlightTasks: []
      };
    }

    const midIdx = Math.floor(cfdData.length / 2);
    const priorPoint = cfdData[midIdx];
    const latestPoint = cfdData[cfdData.length - 1];

    const priorWip = metricMode === 'COUNT' ? priorPoint.wipCount + priorPoint.reviewCount + priorPoint.uatCount : priorPoint.wipSP + priorPoint.reviewSP + priorPoint.uatSP;
    const latestWip = metricMode === 'COUNT' ? latestPoint.wipCount + latestPoint.reviewCount + latestPoint.uatCount : latestPoint.wipSP + latestPoint.reviewSP + latestPoint.uatSP;

    const priorDone = metricMode === 'COUNT' ? priorPoint.doneCount : priorPoint.doneSP;
    const latestDone = metricMode === 'COUNT' ? latestPoint.doneCount : latestPoint.doneSP;

    const wipDelta = latestWip - priorWip;
    const doneDelta = latestDone - priorDone;

    const wipGrowthPct = priorWip > 0 ? (wipDelta / priorWip) * 100 : (latestWip > 0 ? 100 : 0);
    const doneGrowthPct = priorDone > 0 ? (doneDelta / priorDone) * 100 : (latestDone > 0 ? 100 : 0);

    // Bottleneck trigger: WIP is expanding while Done has flatlined or growing much slower
    const isWipExpanding = wipDelta > 0 && wipGrowthPct >= 10;
    const isDoneFlat = doneDelta <= 1 || doneGrowthPct <= 8;
    const isAccumulating = (isWipExpanding && isDoneFlat) || (latestWip >= 3 && doneDelta === 0 && wipDelta >= 0);

    // Aging in-progress items that may be stalled
    const nowMs = Date.now();
    const agingInFlightTasks = wipMetrics.currentWIPTasks
      .map(t => {
        const createdMs = t.createdAt ? new Date(t.createdAt).getTime() : nowMs;
        const updatedMs = t.updatedAt ? new Date(t.updatedAt).getTime() : createdMs;
        const daysInFlight = Math.max(1, Math.round((nowMs - createdMs) / 86400000));
        const daysSinceUpdate = Math.round((nowMs - updatedMs) / 86400000);
        return {
          task: t,
          daysInFlight,
          daysSinceUpdate,
          isHighAging: daysInFlight > 7 || daysSinceUpdate >= 3
        };
      })
      .sort((a, b) => b.daysInFlight - a.daysInFlight);

    return {
      hasBottleneck: isAccumulating,
      wipGrowthPct: Math.round(wipGrowthPct),
      doneGrowthPct: Math.round(doneGrowthPct),
      agingInFlightTasks
    };
  }, [cfdData, metricMode, wipMetrics.currentWIPTasks]);

  // -------------------------------------------------------------
  // 8.3 THROUGHPUT & WEEKLY VELOCITY INTELLIGENCE
  // -------------------------------------------------------------
  const throughputMetrics = useMemo(() => {
    // Sourced tasks pool across project and sprint maps for full history
    const allMapped = Object.values(sprintTasksMap || {}).flat();
    const taskMap = new Map<number, Task>();
    (tasks || []).forEach(t => taskMap.set(t.id, t));
    allMapped.forEach(t => taskMap.set(t.id, t));
    const allAvailableTasks = Array.from(taskMap.values());

    // Basic CFD / activeTasks done items (used by CFD legend)
    const activeDoneTasks = activeTasks.filter(t => t.status?.toUpperCase() === 'DONE' || t.status?.toUpperCase() === 'COMPLETED');
    const doneCount = activeDoneTasks.length;
    const totalCount = activeTasks.length;
    const doneSP = activeDoneTasks.reduce((acc, t) => acc + (t.storyPoints || 0), 0);
    const totalSP = activeTasks.reduce((acc, t) => acc + (t.storyPoints || 0), 0);
    const throughputPercentage = totalCount > 0 ? Math.round((doneCount / totalCount) * 100) : 0;
    const spThroughputPercentage = totalSP > 0 ? Math.round((doneSP / totalSP) * 100) : 0;

    // All done tasks across project for weekly velocity calculations
    const allDoneTasks = allAvailableTasks.filter(t => t.status?.toUpperCase() === 'DONE' || t.status?.toUpperCase() === 'COMPLETED');

    const today = new Date();
    const currentDay = today.getDay();
    const diffToMonday = (currentDay + 6) % 7; // 0 for Monday, ..., 6 for Sunday
    const currentMonday = new Date(today.getFullYear(), today.getMonth(), today.getDate() - diffToMonday, 0, 0, 0, 0);

    // Determine number of weeks or custom date bounds
    let weeksCount = 6;
    if (throughputRange === '2W') weeksCount = 2;
    else if (throughputRange === '4W') weeksCount = 4;
    else if (throughputRange === '6W') weeksCount = 6;
    else if (throughputRange === '8W') weeksCount = 8;
    else if (throughputRange === '12W') weeksCount = 12;

    if (throughputRange === 'CUSTOM' && throughputStartDate && throughputEndDate) {
      const sParts = throughputStartDate.split('-').map(Number);
      const eParts = throughputEndDate.split('-').map(Number);
      if (sParts.length === 3 && eParts.length === 3) {
        const sDate = new Date(sParts[0], sParts[1] - 1, sParts[2], 0, 0, 0, 0);
        const eDate = new Date(eParts[0], eParts[1] - 1, eParts[2], 23, 59, 59, 999);
        const diffMs = Math.max(86400000, eDate.getTime() - sDate.getTime());
        weeksCount = Math.max(1, Math.ceil(diffMs / (7 * 86400000)));
      }
    }

    // Build chronological array of weeks: index 0 (oldest) to index weeksCount - 1 (most recent / current)
    const weeklyList: WeeklyThroughputItem[] = [];
    for (let i = weeksCount - 1; i >= 0; i--) {
      const monday = new Date(currentMonday.getTime() - i * 7 * 86400000);
      monday.setHours(0, 0, 0, 0);

      const sunday = new Date(monday.getTime() + 6 * 86400000);
      sunday.setHours(23, 59, 59, 999);

      const weekKey = `${monday.getFullYear()}-${String(monday.getMonth() + 1).padStart(2, '0')}-${String(monday.getDate()).padStart(2, '0')}`;
      const weekLabel = `${monday.getMonth() + 1}/${monday.getDate()} - ${sunday.getMonth() + 1}/${sunday.getDate()}`;
      const startDateLabel = `${monday.getMonth() + 1}/${monday.getDate()}`;

      weeklyList.push({
        weekKey,
        weekLabel,
        startDateLabel,
        startDate: monday.toISOString(),
        endDate: sunday.toISOString(),
        tasksCompleted: 0,
        spCompleted: 0,
        tasksCreated: 0,
        spCreated: 0,
        isCurrentWeek: i === 0
      });
    }

    // Populate weeks with actual created tasks
    allAvailableTasks.forEach(t => {
      const sp = t.storyPoints || 0;
      if (t.createdAt) {
        const createMs = new Date(t.createdAt).getTime();
        weeklyList.forEach(w => {
          const startMs = new Date(w.startDate).getTime();
          const endMs = new Date(w.endDate).getTime();
          if (createMs >= startMs && createMs <= endMs) {
            w.tasksCreated = (w.tasksCreated || 0) + 1;
            w.spCreated = (w.spCreated || 0) + sp;
          }
        });
      }
    });

    // Populate weeks with actual completed tasks
    allDoneTasks.forEach(t => {
      const finishDate = t.completedAt ? new Date(t.completedAt) : (t.updatedAt ? new Date(t.updatedAt) : null);
      if (!finishDate) return;

      const finishMs = finishDate.getTime();
      weeklyList.forEach(w => {
        const startMs = new Date(w.startDate).getTime();
        const endMs = new Date(w.endDate).getTime();
        if (finishMs >= startMs && finishMs <= endMs) {
          w.tasksCompleted += 1;
          w.spCompleted += (t.storyPoints || 0);
        }
      });
    });

    const totalPeriodTasks = weeklyList.reduce((acc, w) => acc + w.tasksCompleted, 0);
    const totalPeriodSP = weeklyList.reduce((acc, w) => acc + w.spCompleted, 0);
    const totalCreatedTasks = weeklyList.reduce((acc, w) => acc + (w.tasksCreated || 0), 0);
    const totalCreatedSP = weeklyList.reduce((acc, w) => acc + (w.spCreated || 0), 0);

    const activeWeeks = weeklyList.filter(w => w.tasksCompleted > 0 || w.spCompleted > 0 || (w.tasksCreated || 0) > 0);
    const activeWeeksCount = Math.max(1, activeWeeks.length);
    const avgTasksPerWeek = Math.round((totalPeriodTasks / activeWeeksCount) * 10) / 10;
    const avgSPPerWeek = Math.round((totalPeriodSP / activeWeeksCount) * 10) / 10;

    // Current active week item (last week in the sequence)
    const currentWeekItem = weeklyList[weeklyList.length - 1];
    const prevWeekItem = weeklyList.length > 1 ? weeklyList[weeklyList.length - 2] : null;

    // Throughput Trend
    let throughputTrend: 'ACCELERATING' | 'STEADY' | 'DECELERATING' = 'STEADY';
    let throughputTrendPercent = 0;

    if (prevWeekItem && prevWeekItem.tasksCompleted > 0) {
      const delta = (currentWeekItem?.tasksCompleted || 0) - prevWeekItem.tasksCompleted;
      throughputTrendPercent = Math.round((delta / prevWeekItem.tasksCompleted) * 100);
      if (throughputTrendPercent > 10) throughputTrend = 'ACCELERATING';
      else if (throughputTrendPercent < -10) throughputTrend = 'DECELERATING';
      else throughputTrend = 'STEADY';
    } else if ((currentWeekItem?.tasksCompleted || 0) > 0) {
      throughputTrend = 'ACCELERATING';
      throughputTrendPercent = 100;
    } else {
      const lastActiveWeek = [...weeklyList].reverse().find(w => w.tasksCompleted > 0);
      if (lastActiveWeek) {
        throughputTrend = 'STEADY';
        throughputTrendPercent = 0;
      }
    }

    const rangeLabel = throughputRange === 'CUSTOM'
      ? `${throughputStartDate || 'Start'} to ${throughputEndDate || 'Today'}`
      : `Last ${weeksCount} Weeks`;

    return {
      doneCount,
      totalCount,
      doneSP,
      totalSP,
      throughputPercentage,
      spThroughputPercentage,
      weeklyList,
      totalPeriodTasks,
      totalPeriodSP,
      totalCreatedTasks,
      totalCreatedSP,
      avgTasksPerWeek,
      avgSPPerWeek,
      currentWeekTasks: currentWeekItem?.tasksCompleted || 0,
      currentWeekSP: currentWeekItem?.spCompleted || 0,
      throughputTrend,
      throughputTrendPercent,
      weeksCount,
      rangeLabel
    };
  }, [activeTasks, tasks, sprintTasksMap, throughputRange, throughputStartDate, throughputEndDate]);

  // -------------------------------------------------------------
  // 4. SVG CHART RENDERER (STACKED AREA CURVES)
  // -------------------------------------------------------------
  const chartWidth = 840;
  const chartHeight = 205;
  const padding = { top: 12, right: 25, bottom: 25, left: 45 };
  const innerWidth = chartWidth - padding.left - padding.right;
  const innerHeight = chartHeight - padding.top - padding.bottom;

  const maxVal = useMemo(() => {
    if (cfdData.length === 0) return 10;
    const cfdMax = Math.max(
      ...cfdData.map(d => (metricMode === 'COUNT' ? d.totalCount : d.totalSP)),
      1
    );
    return Math.max(5, Math.ceil(cfdMax * 1.2));
  }, [cfdData, metricMode]);

  const getY = (val: number) => {
    const clamped = Math.max(0, Math.min(maxVal, val));
    return padding.top + innerHeight - (clamped / maxVal) * innerHeight;
  };

  const getX = (index: number) => {
    if (cfdData.length <= 1) return padding.left + innerWidth / 2;
    if (cfdData.length <= 4) {
      // Group bars comfortably in the center with a balanced, decreased gap
      const spread = Math.min(innerWidth * 0.35, (cfdData.length - 1) * 130);
      const startX = padding.left + (innerWidth - spread) / 2;
      return startX + (index / (cfdData.length - 1)) * spread;
    }
    const sideMargin = Math.min(25, innerWidth * 0.05);
    return padding.left + sideMargin + (index / (cfdData.length - 1)) * (innerWidth - 2 * sideMargin);
  };

  // Stacked Area Paths (Stepped & Strictly Monotone Spline)
  const svgPaths = useMemo(() => {
    if (cfdData.length === 0) {
      return {
        donePath: '',
        uatPath: '',
        reviewPath: '',
        wipPath: '',
        todoPath: '',
        doneLine: '',
        uatLine: '',
        reviewLine: '',
        wipLine: '',
        todoLine: ''
      };
    }

    const n = cfdData.length;

    // Layer 1: Done (0 to Done)
    const donePts = cfdData.map((d, i) => ({
      x: getX(i),
      y: getY(metricMode === 'COUNT' ? d.doneCount : d.doneSP)
    }));

    // Layer 2: UAT (Done to Done + UAT)
    const uatPts = cfdData.map((d, i) => ({
      x: getX(i),
      y: getY(metricMode === 'COUNT' ? d.doneCount + d.uatCount : d.doneSP + d.uatSP)
    }));

    // Layer 3: Review (Done + UAT to Done + UAT + Review)
    const reviewPts = cfdData.map((d, i) => ({
      x: getX(i),
      y: getY(metricMode === 'COUNT' ? d.doneCount + d.uatCount + d.reviewCount : d.doneSP + d.uatSP + d.reviewSP)
    }));

    // Layer 4: WIP / In Progress (Done + UAT + Review to Done + UAT + Review + WIP)
    const wipPts = cfdData.map((d, i) => ({
      x: getX(i),
      y: getY(metricMode === 'COUNT' ? d.doneCount + d.uatCount + d.reviewCount + d.wipCount : d.doneSP + d.uatSP + d.reviewSP + d.wipSP)
    }));

    // Layer 5: Total (0 to Total Scope)
    const totalPts = cfdData.map((d, i) => ({
      x: getX(i),
      y: getY(metricMode === 'COUNT' ? d.totalCount : d.totalSP)
    }));

    const bottomY = padding.top + innerHeight;

    if (chartStyle === 'STEPPED') {
      // Clean Jira Stepped CFD with zero gaps/overshoots
      const buildStepPath = (top: { x: number; y: number }[], bot?: { x: number; y: number }[]) => {
        if (top.length === 0) return '';
        let p = `M ${top[0].x.toFixed(1)} ${top[0].y.toFixed(1)}`;
        for (let i = 1; i < top.length; i++) {
          p += ` H ${top[i].x.toFixed(1)} V ${top[i].y.toFixed(1)}`;
        }
        if (bot && bot.length > 0) {
          p += ` V ${bot[bot.length - 1].y.toFixed(1)}`;
          for (let i = bot.length - 2; i >= 0; i--) {
            p += ` H ${bot[i + 1].x.toFixed(1)} V ${bot[i].y.toFixed(1)}`;
          }
          p += ` H ${bot[0].x.toFixed(1)}`;
        } else {
          p += ` V ${bottomY.toFixed(1)} H ${top[0].x.toFixed(1)}`;
        }
        p += ' Z';
        return p;
      };

      const buildStepLine = (pts: { x: number; y: number }[]) => {
        if (pts.length === 0) return '';
        let p = `M ${pts[0].x.toFixed(1)} ${pts[0].y.toFixed(1)}`;
        for (let i = 1; i < pts.length; i++) {
          p += ` H ${pts[i].x.toFixed(1)} V ${pts[i].y.toFixed(1)}`;
        }
        return p;
      };

      return {
        donePath: buildStepPath(donePts),
        uatPath: buildStepPath(uatPts, donePts),
        reviewPath: buildStepPath(reviewPts, uatPts),
        wipPath: buildStepPath(wipPts, reviewPts),
        todoPath: buildStepPath(totalPts, wipPts),
        doneLine: buildStepLine(donePts),
        uatLine: buildStepLine(uatPts),
        reviewLine: buildStepLine(reviewPts),
        wipLine: buildStepLine(wipPts),
        todoLine: buildStepLine(totalPts)
      };
    }

    // Monotone Hermite Spline (Fritsch-Carlson algorithm)
    const computeMonotoneTangents = (pts: { x: number; y: number }[]) => {
      const len = pts.length;
      if (len <= 1) return { m: [0], dxs: [0] };
      const deltas: number[] = [];
      const dxs: number[] = [];
      for (let i = 0; i < len - 1; i++) {
        const dx = Math.max(0.1, pts[i + 1].x - pts[i].x);
        dxs.push(dx);
        deltas.push((pts[i + 1].y - pts[i].y) / dx);
      }
      const m: number[] = new Array(len);
      m[0] = deltas[0];
      m[len - 1] = deltas[len - 2] || 0;
      for (let i = 1; i < len - 1; i++) {
        if (deltas[i - 1] * deltas[i] <= 0) {
          m[i] = 0;
        } else {
          m[i] = (2 * deltas[i - 1] * deltas[i]) / (deltas[i - 1] + deltas[i]);
        }
      }
      return { m, dxs };
    };

    const getSplineSegments = (pts: { x: number; y: number }[]) => {
      const { m, dxs } = computeMonotoneTangents(pts);
      const segs: { p0: { x: number; y: number }; cp1: { x: number; y: number }; cp2: { x: number; y: number }; p1: { x: number; y: number } }[] = [];
      for (let i = 0; i < pts.length - 1; i++) {
        const dx = dxs[i];
        const cp1x = pts[i].x + dx / 3;
        const cp1y = Math.min(bottomY, Math.max(padding.top, pts[i].y + (m[i] * dx) / 3));
        const cp2x = pts[i + 1].x - dx / 3;
        const cp2y = Math.min(bottomY, Math.max(padding.top, pts[i + 1].y - (m[i + 1] * dx) / 3));
        segs.push({
          p0: pts[i],
          cp1: { x: cp1x, y: cp1y },
          cp2: { x: cp2x, y: cp2y },
          p1: pts[i + 1]
        });
      }
      return segs;
    };

    const topSegs = {
      done: getSplineSegments(donePts),
      uat: getSplineSegments(uatPts),
      review: getSplineSegments(reviewPts),
      wip: getSplineSegments(wipPts),
      todo: getSplineSegments(totalPts)
    };

    const buildMonotonePath = (
      segsTop: ReturnType<typeof getSplineSegments>,
      top: { x: number; y: number }[],
      segsBot?: ReturnType<typeof getSplineSegments>,
      bot?: { x: number; y: number }[]
    ) => {
      if (top.length === 0) return '';
      let p = `M ${top[0].x.toFixed(1)} ${top[0].y.toFixed(1)}`;
      for (let i = 0; i < segsTop.length; i++) {
        const s = segsTop[i];
        p += ` C ${s.cp1.x.toFixed(1)} ${s.cp1.y.toFixed(1)}, ${s.cp2.x.toFixed(1)} ${s.cp2.y.toFixed(1)}, ${s.p1.x.toFixed(1)} ${s.p1.y.toFixed(1)}`;
      }
      if (segsBot && bot && bot.length > 0) {
        p += ` L ${bot[bot.length - 1].x.toFixed(1)} ${bot[bot.length - 1].y.toFixed(1)}`;
        // Trace back along botSegs in reverse for 100% pixel-perfect boundary matching
        for (let i = segsBot.length - 1; i >= 0; i--) {
          const s = segsBot[i];
          p += ` C ${s.cp2.x.toFixed(1)} ${s.cp2.y.toFixed(1)}, ${s.cp1.x.toFixed(1)} ${s.cp1.y.toFixed(1)}, ${s.p0.x.toFixed(1)} ${s.p0.y.toFixed(1)}`;
        }
      } else {
        p += ` L ${top[top.length - 1].x.toFixed(1)} ${bottomY.toFixed(1)}`;
        p += ` L ${top[0].x.toFixed(1)} ${bottomY.toFixed(1)}`;
      }
      p += ' Z';
      return p;
    };

    const buildMonotoneLine = (segs: ReturnType<typeof getSplineSegments>, pts: { x: number; y: number }[]) => {
      if (pts.length === 0) return '';
      let p = `M ${pts[0].x.toFixed(1)} ${pts[0].y.toFixed(1)}`;
      for (let i = 0; i < segs.length; i++) {
        const s = segs[i];
        p += ` C ${s.cp1.x.toFixed(1)} ${s.cp1.y.toFixed(1)}, ${s.cp2.x.toFixed(1)} ${s.cp2.y.toFixed(1)}, ${s.p1.x.toFixed(1)} ${s.p1.y.toFixed(1)}`;
      }
      return p;
    };

    return {
      donePath: buildMonotonePath(topSegs.done, donePts),
      uatPath: buildMonotonePath(topSegs.uat, uatPts, topSegs.done, donePts),
      reviewPath: buildMonotonePath(topSegs.review, reviewPts, topSegs.uat, uatPts),
      wipPath: buildMonotonePath(topSegs.wip, wipPts, topSegs.review, reviewPts),
      todoPath: buildMonotonePath(topSegs.todo, totalPts, topSegs.wip, wipPts),
      doneLine: buildMonotoneLine(topSegs.done, donePts),
      uatLine: buildMonotoneLine(topSegs.uat, uatPts),
      reviewLine: buildMonotoneLine(topSegs.review, reviewPts),
      wipLine: buildMonotoneLine(topSegs.wip, wipPts),
      todoLine: buildMonotoneLine(topSegs.todo, totalPts)
    };
  }, [cfdData, maxVal, metricMode, chartStyle]);

  // Horizontal Grid Ticks
  const yTicks = useMemo(() => {
    const count = 5;
    const ticks: number[] = [];
    for (let i = 0; i <= count; i++) {
      ticks.push(Math.round((maxVal / count) * i));
    }
    return Array.from(new Set(ticks)).sort((a, b) => a - b);
  }, [maxVal]);

  const activeHoverPoint = hoveredIndex !== null && cfdData[hoveredIndex] ? cfdData[hoveredIndex] : null;

  return (
    <div className="space-y-8 font-sans">



      {/* ------------------------------------------------------------- */}
      {/* MAIN CUMULATIVE FLOW DIAGRAM (CFD)                            */}
      {/* ------------------------------------------------------------- */}
      <div className="bg-white p-[16px] sm:p-5 pb-3.5 rounded-[9px] border border-[#E3E8F3] shadow-2xs min-w-0">
        {/* Header with Title & Controls */}
        <div className="flex items-center justify-between mb-4 flex-wrap gap-3 sm:gap-4">
          <div className="min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <h3 className="text-sm font-semibold text-[#2A262C]">
                Cumulative Flow Diagram (CFD)
              </h3>
              {selectedMember !== 'all' && (
                <span className="bg-[#EFF3FD] text-[#2F4EB8] text-[11px] font-bold px-2 py-0.5 rounded-full border border-[#D1E7FC]">
                  👤 {selectedMember}
                </span>
              )}
            </div>
            <p className="text-xs text-[#69666D] mt-0.5">
              Distribution of work across To Do, In Progress (WIP), In Review, UAT, and Done stages over time
            </p>
          </div>

          <div className="flex items-center gap-2.5 flex-wrap w-full sm:w-auto">
            {/* Metric Mode Toggle */}
            <div className="grid grid-cols-2 sm:inline-flex items-center p-0.5 rounded-lg border border-[#E3E8F3] bg-[#F8FAFE] w-full sm:w-auto">
              <button
                type="button"
                onClick={() => setMetricMode('COUNT')}
                className={`px-2.5 py-1 text-xs font-bold rounded-md transition-all cursor-pointer whitespace-nowrap text-center ${metricMode === 'COUNT'
                  ? 'bg-white text-[#2F4EB8] shadow-2xs'
                  : 'text-[#69666D] hover:text-[#2A262C]'
                  }`}
              >
                Work Items
              </button>
              <button
                type="button"
                onClick={() => setMetricMode('SP')}
                className={`px-2.5 py-1 text-xs font-bold rounded-md transition-all cursor-pointer whitespace-nowrap text-center ${metricMode === 'SP'
                  ? 'bg-white text-[#2F4EB8] shadow-2xs'
                  : 'text-[#69666D] hover:text-[#2A262C]'
                  }`}
              >
                Story Points
              </button>
            </div>

            {/* Sprint Selector (Sprint 1, Sprint 2, ..., Sprint N or All Sprints) */}
            <div className="relative w-full sm:w-auto min-w-0" ref={sprintDropdownRef}>
              <button
                type="button"
                onClick={() => setIsSprintDropdownOpen(!isSprintDropdownOpen)}
                className="h-8 w-full sm:w-auto px-3 rounded-lg border border-[#E3E8F3] bg-white hover:bg-[#F8FAFE] text-xs font-semibold text-[#2A262C] flex items-center justify-between sm:justify-start gap-2 shadow-2xs transition-all cursor-pointer min-w-0"
                title="Choose Sprint"
              >
                <span className="truncate">
                  {selectedCfdSprintId === 'all' || (selectedCfdSprintId === null && sprints.length > 1)
                    ? (sprints.length > 1
                      ? (sprints.length <= 3
                        ? `Sprints (${sprints.map(s => s.name).join(' + ')})`
                        : `All Sprints (${sprints.length} Sprints)`)
                      : 'All Sprints')
                    : (sprints.find(s => s.id === selectedCfdSprintId)?.name || (timeRange === 'SPRINT' && currentSprint ? currentSprint.name : 'Sprint'))}
                </span>
                <ChevronDown
                  size={12}
                  className={`text-[#69666D] shrink-0 transition-transform duration-150 ${
                    isSprintDropdownOpen ? 'rotate-180 text-[#2F4EB8]' : ''
                  }`}
                />
              </button>

              {/* Sprints Popover Menu */}
              {isSprintDropdownOpen && (
                <>
                  <div
                    className="fixed inset-0 z-30"
                    onClick={() => setIsSprintDropdownOpen(false)}
                  />
                  <div className="absolute left-0 top-full mt-1.5 z-40 w-64 max-w-[calc(100vw-3rem)] bg-white rounded-lg shadow-xl border border-[#E3E8F3] py-1 text-xs animate-in fade-in slide-in-from-top-1 duration-150">
                    <div className="px-3 py-1.5 border-b border-[#E3E8F3] flex items-center justify-between">
                      <span className="text-[10px] font-bold text-[#69666D] uppercase tracking-wider">
                        Select Sprint ({sprints.length})
                      </span>
                      <span className="text-[10px] font-semibold text-[#2F4EB8]">CFD</span>
                    </div>

                    <div className="max-h-64 overflow-y-auto divide-y divide-[#F1F3F9]">
                      {/* Option to view ALL sprints together (Sprint 1, Sprint 2, ..., Sprint N) */}
                      <button
                        type="button"
                        onClick={() => {
                          setSelectedCfdSprintId('all');
                          setTimeRange('ALL');
                          setIsSprintDropdownOpen(false);
                        }}
                        className={`w-full px-3 py-2 text-left flex items-center justify-between hover:bg-[#EFF3FD] transition-colors cursor-pointer ${selectedCfdSprintId === 'all' || (selectedCfdSprintId === null && sprints.length > 1)
                          ? 'bg-[#EFF3FD]/80 font-bold text-[#2F4EB8]'
                          : 'text-[#2A262C]'
                          }`}
                      >
                        <div className="flex flex-col min-w-0 pr-2">
                          <span className="truncate text-[12px] font-bold">
                            {sprints.length > 1 ? `All Sprints (${sprints.map(s => s.name).join(' + ')})` : 'All Sprints'}
                          </span>
                          <span className="text-[10px] text-[#69666D]">
                            Plot all sprints together across the timeline
                          </span>
                        </div>
                        <div className="flex items-center gap-1.5 shrink-0">
                          <span className="text-[9px] font-bold px-1.5 py-0.5 rounded-full bg-[#EFF3FD] text-[#2F4EB8] border border-[#D1E7FC]">
                            All
                          </span>
                          {(selectedCfdSprintId === 'all' || (selectedCfdSprintId === null && sprints.length > 1)) && (
                            <CheckCircle size={13} className="text-[#2F4EB8]" />
                          )}
                        </div>
                      </button>

                      {/* Individual Sprints */}
                      {sprints.length > 0 ? (
                        sprints.map(sprint => {
                          const isSelected = selectedCfdSprintId === sprint.id;
                          const isActive = sprint.status?.toUpperCase() === 'ACTIVE';
                          const isCompleted = sprint.status?.toUpperCase() === 'COMPLETED' || sprint.status?.toUpperCase() === 'CLOSED';

                          return (
                            <button
                              key={sprint.id}
                              type="button"
                              onClick={() => {
                                setSelectedCfdSprintId(sprint.id);
                                setTimeRange('SPRINT');
                                setIsSprintDropdownOpen(false);
                              }}
                              className={`w-full px-3 py-2 text-left flex items-center justify-between hover:bg-[#EFF3FD] transition-colors cursor-pointer ${isSelected ? 'bg-[#EFF3FD]/70 font-semibold text-[#2F4EB8]' : 'text-[#2A262C]'
                                }`}
                            >
                              <div className="flex flex-col min-w-0 pr-2">
                                <span className="truncate text-[12px]">{sprint.name}</span>
                                {sprint.startDate && sprint.endDate && (
                                  <span className="text-[10px] text-[#69666D] truncate">
                                    {sprint.startDate} – {sprint.endDate}
                                  </span>
                                )}
                              </div>

                              <div className="flex items-center gap-1.5 shrink-0">
                                {isActive && (
                                  <span className="text-[9px] font-bold px-1.5 py-0.5 rounded-full bg-[#EFF3FD] text-[#2F4EB8] border border-[#D1E7FC]">
                                    Active
                                  </span>
                                )}
                                {isCompleted && (
                                  <span className="text-[9px] font-bold px-1.5 py-0.5 rounded-full bg-[#EFF3FD] text-[#233D96] border border-[#D1E7FC]">
                                    Done
                                  </span>
                                )}
                                {isSelected && <CheckCircle size={13} className="text-[#2F4EB8]" />}
                              </div>
                            </button>
                          );
                        })
                      ) : (
                        <div className="p-3 text-center text-[11px] text-[#69666D]">
                          No sprints found for this project.
                        </div>
                      )}
                    </div>
                  </div>
                </>
              )}
            </div>

            {/* Chart Type Dropdown (Area, Line, Bar, Pie, Donut, Funnel, Pyramid, Count, Table) */}
            <div className="relative" ref={chartTypeDropdownRef}>
              {(() => {
                const activeOption = CFD_CHART_OPTIONS.find(o => o.id === chartMode) || CFD_CHART_OPTIONS[0];
                return (
                  <button
                    type="button"
                    onClick={() => setIsChartTypeDropdownOpen(!isChartTypeDropdownOpen)}
                    className="h-8 px-3 rounded-lg border border-[#E3E8F3] bg-white hover:bg-[#F8FAFE] text-xs font-semibold text-[#2A262C] flex items-center gap-2 shadow-2xs transition-all cursor-pointer"
                  >
                    <span className="shrink-0">{activeOption.icon}</span>
                    <span>{activeOption.label}</span>
                    {isChartTypeDropdownOpen ? (
                      <ChevronUp size={13} className="text-[#69666D]" />
                    ) : (
                      <ChevronDown size={13} className="text-[#69666D]" />
                    )}
                  </button>
                );
              })()}

              {/* Dropdown Menu */}
              {isChartTypeDropdownOpen && (
                <div className="absolute left-0 sm:left-auto sm:right-0 top-full mt-1.5 w-36 bg-white rounded-[9px] border border-[#E3E8F3] shadow-xl py-1 z-50 animate-in fade-in zoom-in-95 duration-100">
                  {CFD_CHART_OPTIONS.map(opt => {
                    const isSelected = chartMode === opt.id;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => {
                          setChartMode(opt.id);
                          if (opt.id === 'BAR') {
                            setChartStyle('COLUMNS');
                          } else if (opt.id === 'AREA' || opt.id === 'LINE') {
                            if (chartStyle === 'COLUMNS') setChartStyle('SMOOTH');
                          }
                          setIsChartTypeDropdownOpen(false);
                        }}
                        className={`w-[calc(100%-8px)] mx-1 px-2.5 py-1.5 rounded-lg text-xs flex items-center gap-2.5 transition-colors cursor-pointer text-left ${isSelected
                          ? 'bg-[#EFF3FD] text-[#2F4EB8] font-bold'
                          : 'text-[#2A262C] hover:bg-[#F8FAFE] font-medium'
                          }`}
                      >
                        <span className="shrink-0">{opt.icon}</span>
                        <span>{opt.label}</span>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>

            {/* When Area or Line is selected, offer Flow (Smooth) vs Stepped toggle */}
            {(chartMode === 'AREA' || chartMode === 'LINE') && (
              <div className="inline-flex items-center p-0.5 rounded-lg border border-[#E3E8F3] bg-[#F8FAFE]">
                <button
                  type="button"
                  onClick={() => setChartStyle('SMOOTH')}
                  className={`px-2.5 py-1 text-[11px] font-bold rounded-md transition-all flex items-center gap-1 cursor-pointer ${chartStyle === 'SMOOTH'
                    ? 'bg-white text-[#2F4EB8] shadow-2xs'
                    : 'text-[#69666D] hover:text-[#2A262C]'
                    }`}
                  title="Modern Translucent Flow"
                >
                  <LineChart size={12} />
                  <span>Flow</span>
                </button>
                <button
                  type="button"
                  onClick={() => setChartStyle('STEPPED')}
                  className={`px-2.5 py-1 text-[11px] font-bold rounded-md transition-all flex items-center gap-1 cursor-pointer ${chartStyle === 'STEPPED'
                    ? 'bg-white text-[#2F4EB8] shadow-2xs'
                    : 'text-[#69666D] hover:text-[#2A262C]'
                    }`}
                  title="Classic Jira Stepped Flow"
                >
                  <Activity size={12} />
                  <span>Stepped</span>
                </button>
              </div>
            )}
          </div>
        </div>


        {/* Active Custom Range Indicator */}
        {timeRange === 'CUSTOM' && customStartDate && (
          <div className="mb-4 px-3 py-1.5 bg-[#EFF3FD] border border-[#D1E7FC] rounded-lg flex items-center justify-between text-xs animate-in fade-in">
            <span className="text-[#2F4EB8] font-bold flex items-center gap-1.5">
              <Calendar size={13} />
              Historical Range: <b>{customStartDate}</b> → <b>{customEndDate || 'Today'}</b> ({cfdData.length} daily snapshots)
            </span>
            <button
              type="button"
              onClick={() => {
                setCustomStartDate('');
                setCustomEndDate('');
                setTimeRange('SPRINT');
              }}
              className="text-[#2F4EB8] hover:underline font-bold text-[11px] cursor-pointer"
            >
              Reset to Sprint
            </button>
          </div>
        )}

        {/* Visualization Area: Area / Line / Bar or Other Views */}
        {(chartMode === 'AREA' || chartMode === 'LINE' || chartMode === 'BAR') ? (
          <div className="relative w-full overflow-hidden">
            <svg
              viewBox={`0 0 ${chartWidth} ${chartHeight}`}
              className="w-full h-auto overflow-visible select-none"
              onMouseLeave={() => setHoveredIndex(null)}
            >
              <defs>
                <linearGradient id="cfdDoneGradient" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#233D96" stopOpacity="0.45" />
                  <stop offset="100%" stopColor="#233D96" stopOpacity="0.10" />
                </linearGradient>
                <linearGradient id="cfdUatGradient" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#3E60DA" stopOpacity="0.45" />
                  <stop offset="100%" stopColor="#3E60DA" stopOpacity="0.10" />
                </linearGradient>
                <linearGradient id="cfdReviewGradient" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#5785E0" stopOpacity="0.45" />
                  <stop offset="100%" stopColor="#5785E0" stopOpacity="0.10" />
                </linearGradient>
                <linearGradient id="cfdWipGradient" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#2F4EB8" stopOpacity="0.45" />
                  <stop offset="100%" stopColor="#2F4EB8" stopOpacity="0.10" />
                </linearGradient>
                <linearGradient id="cfdTodoGradient" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#A9C3F2" stopOpacity="0.55" />
                  <stop offset="100%" stopColor="#D1E7FC" stopOpacity="0.15" />
                </linearGradient>
                <filter id="cfdLineGlowHoverBlue" x="-20%" y="-20%" width="140%" height="140%">
                  <feDropShadow dx="0" dy="1" stdDeviation="2" floodColor="#233D96" floodOpacity="0.35" />
                </filter>
                <filter id="cfdLineGlowUatPurple" x="-20%" y="-20%" width="140%" height="140%">
                  <feDropShadow dx="0" dy="1" stdDeviation="2" floodColor="#3E60DA" floodOpacity="0.35" />
                </filter>
                <filter id="cfdLineGlowReviewAmber" x="-20%" y="-20%" width="140%" height="140%">
                  <feDropShadow dx="0" dy="1" stdDeviation="2" floodColor="#5785E0" floodOpacity="0.35" />
                </filter>
                <filter id="cfdLineGlowActionBlue" x="-20%" y="-20%" width="140%" height="140%">
                  <feDropShadow dx="0" dy="1" stdDeviation="2" floodColor="#2F4EB8" floodOpacity="0.35" />
                </filter>
                <filter id="cfdLineGlowPeriwinkle" x="-20%" y="-20%" width="140%" height="140%">
                  <feDropShadow dx="0" dy="1" stdDeviation="2" floodColor="#A9C3F2" floodOpacity="0.35" />
                </filter>
              </defs>

              {/* Horizontal Grid Lines */}
              {yTicks.map(tVal => {
                const y = getY(tVal);
                return (
                  <g key={tVal}>
                    <line
                      x1={padding.left}
                      y1={y}
                      x2={chartWidth - padding.right}
                      y2={y}
                      stroke="#E3E8F3"
                      strokeWidth="1"
                      strokeDasharray="3,3"
                    />
                    <text
                      x={padding.left - 10}
                      y={y + 3.5}
                      textAnchor="end"
                      className="text-[10px] font-bold fill-[#69666D]"
                    >
                      {tVal} {tVal === maxVal ? (metricMode === 'COUNT' ? 'tasks' : 'SP') : ''}
                    </text>
                  </g>
                );
              })}

              {/* X-Axis Baseline */}
              <line
                x1={padding.left}
                y1={padding.top + innerHeight}
                x2={chartWidth - padding.right}
                y2={padding.top + innerHeight}
                stroke="#E3E8F3"
                strokeWidth="1.5"
              />

              {/* CFD Stacked Layers / Columns */}
              {(chartMode === 'BAR' || chartStyle === 'COLUMNS') ? (
                <g>
                  {cfdData.map((d, i) => {
                    const x = getX(i);
                    const colW = cfdData.length <= 4 ? 34 : Math.max(4, Math.min(24, (innerWidth / (cfdData.length || 1)) * 0.7));
                    const doneVal = metricMode === 'COUNT' ? d.doneCount : d.doneSP;
                    const uatVal = metricMode === 'COUNT' ? d.uatCount : d.uatSP;
                    const reviewVal = metricMode === 'COUNT' ? d.reviewCount : d.reviewSP;
                    const wipVal = metricMode === 'COUNT' ? d.wipCount : d.wipSP;
                    const todoVal = metricMode === 'COUNT' ? d.todoCount : d.todoSP;

                    const yDone = getY(doneVal);
                    const yUat = getY(doneVal + uatVal);
                    const yReview = getY(doneVal + uatVal + reviewVal);
                    const yWip = getY(doneVal + uatVal + reviewVal + wipVal);
                    const yTodo = getY(doneVal + uatVal + reviewVal + wipVal + todoVal);

                    const hDone = padding.top + innerHeight - yDone;
                    const hUat = yDone - yUat;
                    const hReview = yUat - yReview;
                    const hWip = yReview - yWip;
                    const hTodo = yWip - yTodo;

                    return (
                      <g key={i}>
                        {/* Done bar - Hover Blue #233D96 */}
                        {hDone > 0 && (
                          <rect
                            x={x - colW / 2}
                            y={yDone}
                            width={colW}
                            height={hDone}
                            fill="#233D96"
                            rx={uatVal === 0 && reviewVal === 0 && wipVal === 0 && todoVal === 0 ? 2 : 0}
                          />
                        )}
                        {/* UAT bar - Brand blue #3E60DA */}
                        {hUat > 0 && (
                          <rect
                            x={x - colW / 2}
                            y={yUat}
                            width={colW}
                            height={hUat}
                            fill="#3E60DA"
                            rx={reviewVal === 0 && wipVal === 0 && todoVal === 0 ? 2 : 0}
                          />
                        )}
                        {/* In Review bar - Mid blue #5785E0 */}
                        {hReview > 0 && (
                          <rect
                            x={x - colW / 2}
                            y={yReview}
                            width={colW}
                            height={hReview}
                            fill="#5785E0"
                            rx={wipVal === 0 && todoVal === 0 ? 2 : 0}
                          />
                        )}
                        {/* WIP bar - Action Blue #2F4EB8 */}
                        {hWip > 0 && (
                          <rect
                            x={x - colW / 2}
                            y={yWip}
                            width={colW}
                            height={hWip}
                            fill="#2F4EB8"
                            rx={todoVal === 0 ? 2 : 0}
                          />
                        )}
                        {/* To Do bar - Periwinkle / Pale Sky #A9C3F2 */}
                        {hTodo > 0 && (
                          <rect
                            x={x - colW / 2}
                            y={yTodo}
                            width={colW}
                            height={hTodo}
                            fill="#A9C3F2"
                            rx={2}
                          />
                        )}
                      </g>
                    );
                  })}
                </g>
              ) : (
                <g>
                  {/* Layer 5: To Do (Only in AREA mode) */}
                  {chartMode !== 'LINE' && svgPaths.todoPath && (
                    <path
                      d={svgPaths.todoPath}
                      fill="url(#cfdTodoGradient)"
                      className="transition-all duration-300"
                    />
                  )}

                  {/* Layer 4: WIP / In Progress (Only in AREA mode) */}
                  {chartMode !== 'LINE' && svgPaths.wipPath && (
                    <path
                      d={svgPaths.wipPath}
                      fill="url(#cfdWipGradient)"
                      className="transition-all duration-300"
                    />
                  )}

                  {/* Layer 3: In Review (Only in AREA mode) */}
                  {chartMode !== 'LINE' && svgPaths.reviewPath && (
                    <path
                      d={svgPaths.reviewPath}
                      fill="url(#cfdReviewGradient)"
                      className="transition-all duration-300"
                    />
                  )}

                  {/* Layer 2: UAT (Only in AREA mode) */}
                  {chartMode !== 'LINE' && svgPaths.uatPath && (
                    <path
                      d={svgPaths.uatPath}
                      fill="url(#cfdUatGradient)"
                      className="transition-all duration-300"
                    />
                  )}

                  {/* Layer 1: Done (Only in AREA mode) */}
                  {chartMode !== 'LINE' && svgPaths.donePath && (
                    <path
                      d={svgPaths.donePath}
                      fill="url(#cfdDoneGradient)"
                      className="transition-all duration-300"
                    />
                  )}

                  {/* Crisp Boundary Accent Lines with Glow */}
                  {svgPaths.todoLine && (
                    <path
                      d={svgPaths.todoLine}
                      fill="none"
                      stroke="#A9C3F2"
                      strokeWidth="2.5"
                      strokeDasharray="5,4"
                      filter="url(#cfdLineGlowPeriwinkle)"
                      opacity="0.95"
                    />
                  )}
                  {svgPaths.wipLine && (
                    <path
                      d={svgPaths.wipLine}
                      fill="none"
                      stroke="#2F4EB8"
                      strokeWidth="2.5"
                      filter="url(#cfdLineGlowActionBlue)"
                      opacity="0.95"
                    />
                  )}
                  {svgPaths.reviewLine && (
                    <path
                      d={svgPaths.reviewLine}
                      fill="none"
                      stroke="#5785E0"
                      strokeWidth="2.5"
                      filter="url(#cfdLineGlowReviewAmber)"
                      opacity="0.95"
                    />
                  )}
                  {svgPaths.uatLine && (
                    <path
                      d={svgPaths.uatLine}
                      fill="none"
                      stroke="#3E60DA"
                      strokeWidth="2.5"
                      filter="url(#cfdLineGlowUatPurple)"
                      opacity="0.95"
                    />
                  )}
                  {svgPaths.doneLine && (
                    <path
                      d={svgPaths.doneLine}
                      fill="none"
                      stroke="#233D96"
                      strokeWidth="2.5"
                      filter="url(#cfdLineGlowHoverBlue)"
                      opacity="0.98"
                    />
                  )}

                  {/* Milestone Point Markers */}
                  {cfdData.map((d, i) => {
                    const x = getX(i);
                    const doneVal = metricMode === 'COUNT' ? d.doneCount : d.doneSP;
                    const uatVal = metricMode === 'COUNT' ? d.uatCount : d.uatSP;
                    const reviewVal = metricMode === 'COUNT' ? d.reviewCount : d.reviewSP;
                    const wipVal = metricMode === 'COUNT' ? d.wipCount : d.wipSP;
                    const totalVal = metricMode === 'COUNT' ? d.totalCount : d.totalSP;
                    const prev = i > 0 ? cfdData[i - 1] : null;
                    const isChange = !prev || d.doneCount !== prev.doneCount || d.uatCount !== prev.uatCount || d.reviewCount !== prev.reviewCount || d.wipCount !== prev.wipCount || d.todoCount !== prev.todoCount || i === cfdData.length - 1;

                    if (!isChange) return null;

                    return (
                      <g key={`marker-${i}`} pointerEvents="none">
                        {doneVal > 0 && (
                          <circle cx={x} cy={getY(doneVal)} r="3" fill="#FFFFFF" stroke="#233D96" strokeWidth="2" />
                        )}
                        {uatVal > 0 && (
                          <circle cx={x} cy={getY(doneVal + uatVal)} r="3" fill="#FFFFFF" stroke="#3E60DA" strokeWidth="2" />
                        )}
                        {reviewVal > 0 && (
                          <circle cx={x} cy={getY(doneVal + uatVal + reviewVal)} r="3" fill="#FFFFFF" stroke="#5785E0" strokeWidth="2" />
                        )}
                        {wipVal > 0 && (
                          <circle cx={x} cy={getY(doneVal + uatVal + reviewVal + wipVal)} r="3" fill="#FFFFFF" stroke="#2F4EB8" strokeWidth="2" />
                        )}
                        {totalVal > 0 && (
                          <circle cx={x} cy={getY(totalVal)} r="3" fill="#FFFFFF" stroke="#A9C3F2" strokeWidth="2" />
                        )}
                      </g>
                    );
                  })}
                </g>
              )}

              {/* X-Axis Date & Sprint Labels with Intelligent Spacing */}
              {cfdData.map((d, i) => {
                const x = getX(i);
                const isFirst = i === 0;
                const isLast = i === cfdData.length - 1;
                const step = Math.max(1, Math.ceil(cfdData.length / 8));
                const isStep = i % step === 0;

                // Collision avoidance (always show all labels when few points like 2 sprints exist)
                if (cfdData.length > 4) {
                  if (!isFirst && !isLast && !isStep) return null;
                  if (!isLast && Math.abs(x - getX(cfdData.length - 1)) < 35) return null;
                }

                // Sprint detection for this date tick
                let sprintLabel = d.sprintName;
                if (!sprintLabel) {
                  if (cfdData.length === 2) {
                    sprintLabel = i === 0 ? 'Sprint 1' : 'Sprint 2';
                  } else if (sprints && sprints.length > i && sprints[i]) {
                    sprintLabel = sprints[i].name || (sprints[i] as any).sprintName || `Sprint ${i + 1}`;
                  } else if (currentSprint?.name) {
                    sprintLabel = currentSprint.name;
                  }
                }

                return (
                  <g key={`${d.date}-${d.sprintName || i}`}>
                    <line
                      x1={x}
                      y1={padding.top + innerHeight}
                      x2={x}
                      y2={padding.top + innerHeight + 4}
                      stroke="#94A3B8"
                      strokeWidth="1"
                    />
                    {sprintLabel ? (
                      <text
                        x={x}
                        y={padding.top + innerHeight + 14}
                        textAnchor="middle"
                        className="text-[10px] font-bold fill-[#2F4EB8]"
                      >
                        {sprintLabel}
                      </text>
                    ) : timeRange !== 'SPRINT' ? (
                      <text
                        x={x}
                        y={padding.top + innerHeight + 14}
                        textAnchor="middle"
                        className="text-[9.5px] font-bold fill-[#2A262C]"
                      >
                        {d.label}
                      </text>
                    ) : null}
                  </g>
                );
              })}

              {/* Interactive Hover Hit Zones */}
              {cfdData.map((d, i) => {
                const x = getX(i);
                const w = innerWidth / (cfdData.length || 1);
                return (
                  <rect
                    key={i}
                    x={x - w / 2}
                    y={padding.top}
                    width={w}
                    height={innerHeight}
                    fill="transparent"
                    className="cursor-crosshair"
                    onMouseEnter={() => setHoveredIndex(i)}
                  />
                );
              })}

              {/* Active Vertical Crosshair & Floating Tooltip */}
              {hoveredIndex !== null && activeHoverPoint && (
                <g pointerEvents="none">
                  <line
                    x1={getX(hoveredIndex)}
                    y1={padding.top}
                    x2={getX(hoveredIndex)}
                    y2={padding.top + innerHeight}
                    stroke="#172B4D"
                    strokeWidth="1.5"
                    strokeDasharray="3,3"
                  />
                  <circle
                    cx={getX(hoveredIndex)}
                    cy={getY(metricMode === 'COUNT' ? activeHoverPoint.doneCount : activeHoverPoint.doneSP)}
                    r="4"
                    fill="#233D96"
                    stroke="#FFFFFF"
                    strokeWidth="2"
                  />
                  <circle
                    cx={getX(hoveredIndex)}
                    cy={getY(metricMode === 'COUNT' ? activeHoverPoint.doneCount + activeHoverPoint.uatCount : activeHoverPoint.doneSP + activeHoverPoint.uatSP)}
                    r="4"
                    fill="#3E60DA"
                    stroke="#FFFFFF"
                    strokeWidth="2"
                  />
                  <circle
                    cx={getX(hoveredIndex)}
                    cy={getY(metricMode === 'COUNT' ? activeHoverPoint.doneCount + activeHoverPoint.uatCount + activeHoverPoint.reviewCount : activeHoverPoint.doneSP + activeHoverPoint.uatSP + activeHoverPoint.reviewSP)}
                    r="4"
                    fill="#5785E0"
                    stroke="#FFFFFF"
                    strokeWidth="2"
                  />
                  <circle
                    cx={getX(hoveredIndex)}
                    cy={getY(metricMode === 'COUNT' ? activeHoverPoint.doneCount + activeHoverPoint.uatCount + activeHoverPoint.reviewCount + activeHoverPoint.wipCount : activeHoverPoint.doneSP + activeHoverPoint.uatSP + activeHoverPoint.reviewSP + activeHoverPoint.wipSP)}
                    r="4"
                    fill="#2F4EB8"
                    stroke="#FFFFFF"
                    strokeWidth="2"
                  />
                  <circle
                    cx={getX(hoveredIndex)}
                    cy={getY(metricMode === 'COUNT' ? activeHoverPoint.totalCount : activeHoverPoint.totalSP)}
                    r="4"
                    fill="#A9C3F2"
                    stroke="#FFFFFF"
                    strokeWidth="2"
                  />
                </g>
              )}
            </svg>

            {/* Interactive Floating Tooltip HTML Card */}
            {hoveredIndex !== null && activeHoverPoint && (() => {
              const xRatio = getX(hoveredIndex) / chartWidth;
              const isRightSide = xRatio > 0.65;
              return (
                <div
                  className="absolute z-20 pointer-events-none bg-white p-3 rounded-lg shadow-xl border border-[#DFE1E6] text-xs space-y-1.5 transition-all duration-75 animate-in fade-in"
                  style={{
                    left: `${xRatio * 100}%`,
                    top: '15px',
                    transform: isRightSide ? 'translateX(calc(-100% - 14px))' : 'translateX(14px)'
                  }}
                >
                  <div className="font-bold text-[#172B4D] border-b border-[#EBECF0] pb-1 flex items-center justify-between gap-4">
                    <span className="flex items-center gap-1.5">
                      <span className="text-[#2F4EB8] font-bold">{activeHoverPoint.sprintName || (hoveredIndex === 0 ? 'Sprint 1' : `Sprint ${hoveredIndex + 1}`)}:</span>
                      <span>{activeHoverPoint.date}</span>
                    </span>
                    <span className="text-[10px] text-[#5E6C84]">Scope: {activeHoverPoint.totalCount} tasks ({activeHoverPoint.totalSP} SP)</span>
                  </div>
                  <div className="flex items-center justify-between gap-4">
                    <span className="flex items-center gap-1.5 text-[#6B778C] font-semibold">
                      <span className="w-2 h-2 rounded-full bg-[#A9C3F2]"></span> To Do:
                    </span>
                    <b className="text-[#172B4D]">{metricMode === 'COUNT' ? `${activeHoverPoint.todoCount} tasks` : `${activeHoverPoint.todoSP} SP`}</b>
                  </div>
                  <div className="flex items-center justify-between gap-4">
                    <span className="flex items-center gap-1.5 text-[#2F4EB8] font-semibold">
                      <span className="w-2 h-2 rounded-full bg-[#2F4EB8]"></span> In Progress (WIP):
                    </span>
                    <b className="text-[#172B4D]">{metricMode === 'COUNT' ? `${activeHoverPoint.wipCount} tasks` : `${activeHoverPoint.wipSP} SP`}</b>
                  </div>
                  <div className="flex items-center justify-between gap-4">
                    <span className="flex items-center gap-1.5 text-[#5785E0] font-semibold">
                      <span className="w-2 h-2 rounded-full bg-[#5785E0]"></span> In Review:
                    </span>
                    <b className="text-[#172B4D]">{metricMode === 'COUNT' ? `${activeHoverPoint.reviewCount} tasks` : `${activeHoverPoint.reviewSP} SP`}</b>
                  </div>
                  <div className="flex items-center justify-between gap-4">
                    <span className="flex items-center gap-1.5 text-[#3E60DA] font-semibold">
                      <span className="w-2 h-2 rounded-full bg-[#3E60DA]"></span> UAT:
                    </span>
                    <b className="text-[#172B4D]">{metricMode === 'COUNT' ? `${activeHoverPoint.uatCount} tasks` : `${activeHoverPoint.uatSP} SP`}</b>
                  </div>
                  <div className="flex items-center justify-between gap-4">
                    <span className="flex items-center gap-1.5 text-[#233D96] font-semibold">
                      <span className="w-2 h-2 rounded-full bg-[#233D96]"></span> Done:
                    </span>
                    <b className="text-[#172B4D]">{metricMode === 'COUNT' ? `${activeHoverPoint.doneCount} tasks` : `${activeHoverPoint.doneSP} SP`}</b>
                  </div>
                </div>
              );
            })()}
          </div>
        ) : (() => {
          const latestPoint = cfdData.length > 0 ? cfdData[cfdData.length - 1] : null;
          const doneVal = latestPoint
            ? (metricMode === 'COUNT' ? latestPoint.doneCount : latestPoint.doneSP)
            : (metricMode === 'COUNT' ? throughputMetrics.doneCount : throughputMetrics.doneSP);
          const uatVal = latestPoint
            ? (metricMode === 'COUNT' ? latestPoint.uatCount : latestPoint.uatSP)
            : 0;
          const reviewVal = latestPoint
            ? (metricMode === 'COUNT' ? latestPoint.reviewCount : latestPoint.reviewSP)
            : 0;
          const wipVal = latestPoint
            ? (metricMode === 'COUNT' ? latestPoint.wipCount : latestPoint.wipSP)
            : (metricMode === 'COUNT' ? wipMetrics.currentWIP : wipMetrics.currentWIPSP);
          const rawTotalTasks = metricMode === 'COUNT' ? activeTasks.length : activeTasks.reduce((s, t) => s + (t.storyPoints || 0), 0);
          const todoVal = latestPoint
            ? (metricMode === 'COUNT' ? latestPoint.todoCount : latestPoint.todoSP)
            : Math.max(0, rawTotalTasks - doneVal - uatVal - reviewVal - wipVal);
          const rawTotal = doneVal + uatVal + reviewVal + wipVal + todoVal;
          const totalVal = Math.max(rawTotal, 1);
          const unitLabel = metricMode === 'COUNT' ? 'tasks' : 'SP';
          const completionPct = rawTotal > 0 ? Math.round((doneVal / rawTotal) * 100) : 0;
          const uatPct = rawTotal > 0 ? Math.round((uatVal / rawTotal) * 100) : 0;
          const reviewPct = rawTotal > 0 ? Math.round((reviewVal / rawTotal) * 100) : 0;
          const wipPct = rawTotal > 0 ? Math.round((wipVal / rawTotal) * 100) : 0;
          const todoPct = rawTotal > 0 ? Math.round((todoVal / rawTotal) * 100) : 0;

          /* 1. DONUT VIEW */
          if (chartMode === 'DONUT') {
            const donutSlices = [
              { label: 'Done', val: doneVal, color: '#233D96' },
              { label: 'UAT', val: uatVal, color: '#3E60DA' },
              { label: 'In Review', val: reviewVal, color: '#5785E0' },
              { label: 'In Progress (WIP)', val: wipVal, color: '#2F4EB8' },
              { label: 'To Do', val: todoVal, color: '#A9C3F2' }
            ].filter(s => s.val > 0);

            const displaySlices = donutSlices.length > 0
              ? donutSlices
              : [{ label: 'Empty', val: 1, color: '#94A3B8' }];

            const radius = 54;
            const circumference = 2 * Math.PI * radius;
            let cumulativeRatio = 0;

            return (
              <div className="w-full py-2">
                <div className="flex flex-col md:flex-row items-center justify-between gap-6 px-4 py-2">
                  {/* Donut Chart Ring */}
                  <div className="relative w-44 h-44 flex items-center justify-center shrink-0">
                    <svg className="w-full h-full -rotate-90 overflow-visible" viewBox="0 0 140 140">
                      <circle
                        cx="70"
                        cy="70"
                        r={radius}
                        fill="transparent"
                        stroke="#F1F5F9"
                        strokeWidth="14"
                      />
                      {displaySlices.map((slice, idx) => {
                        const ratio = slice.val / totalVal;
                        const sliceLength = ratio * circumference;
                        const dashLength = Math.max(0, sliceLength - (displaySlices.length > 1 ? 2.5 : 0));
                        const strokeDasharray = `${dashLength} ${circumference}`;
                        const strokeDashoffset = -cumulativeRatio * circumference;
                        cumulativeRatio += ratio;

                        return (
                          <circle
                            key={`cfd-donut-${idx}`}
                            cx="70"
                            cy="70"
                            r={radius}
                            fill="transparent"
                            stroke={slice.color}
                            strokeWidth="14"
                            strokeDasharray={strokeDasharray}
                            strokeDashoffset={strokeDashoffset}
                            strokeLinecap="round"
                            className="transition-all duration-700 ease-out"
                          />
                        );
                      })}
                    </svg>

                    {/* Center Stats */}
                    <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none text-center">
                      <span className="text-[10px] font-bold text-[#6B778C] uppercase tracking-wider">
                        COMPLETED
                      </span>
                      <span className="text-2xl font-medium tracking-[-0.7px] text-[#2A262C] leading-none mt-0.5">
                        {completionPct}%
                      </span>
                      <span className="text-[10px] font-semibold text-[#5E6C84] mt-0.5">
                        {doneVal} / {rawTotal} {unitLabel}
                      </span>
                    </div>
                  </div>

                  {/* Right Breakdown Grid */}
                  <div className="flex-1 w-full space-y-3">
                    <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2.5">
                      <div className="bg-[#F8FAFC] border border-[#DFE1E6] rounded-lg p-2.5">
                        <div className="flex items-center justify-between mb-1">
                          <span className="text-[10px] font-bold text-[#6B778C] uppercase">Done</span>
                          <span className="w-2 h-2 rounded-full bg-[#233D96]"></span>
                        </div>
                        <div className="text-base font-medium tracking-[-0.5px] text-[#233D96]">{doneVal} {unitLabel}</div>
                        <div className="text-[10px] text-[#5E6C84] mt-0.5">
                          {rawTotal > 0 ? `${completionPct}% completed` : '0%'}
                        </div>
                      </div>

                      <div className="bg-[#F8FAFC] border border-[#DFE1E6] rounded-lg p-2.5">
                        <div className="flex items-center justify-between mb-1">
                          <span className="text-[10px] font-bold text-[#6B778C] uppercase">UAT</span>
                          <span className="w-2 h-2 rounded-full bg-[#3E60DA]"></span>
                        </div>
                        <div className="text-base font-medium tracking-[-0.5px] text-[#3E60DA]">{uatVal} {unitLabel}</div>
                        <div className="text-[10px] text-[#5E6C84] mt-0.5">
                          {rawTotal > 0 ? `${uatPct}% in UAT` : '0%'}
                        </div>
                      </div>

                      <div className="bg-[#F8FAFC] border border-[#DFE1E6] rounded-lg p-2.5">
                        <div className="flex items-center justify-between mb-1">
                          <span className="text-[10px] font-bold text-[#6B778C] uppercase">In Review</span>
                          <span className="w-2 h-2 rounded-full bg-[#5785E0]"></span>
                        </div>
                        <div className="text-base font-medium tracking-[-0.5px] text-[#5785E0]">{reviewVal} {unitLabel}</div>
                        <div className="text-[10px] text-[#5E6C84] mt-0.5">
                          {rawTotal > 0 ? `${reviewPct}% review` : '0%'}
                        </div>
                      </div>

                      <div className="bg-[#F8FAFC] border border-[#DFE1E6] rounded-lg p-2.5">
                        <div className="flex items-center justify-between mb-1">
                          <span className="text-[10px] font-bold text-[#6B778C] uppercase">In Progress</span>
                          <span className="w-2 h-2 rounded-full bg-[#2F4EB8]"></span>
                        </div>
                        <div className="text-base font-medium tracking-[-0.5px] text-[#2F4EB8]">{wipVal} {unitLabel}</div>
                        <div className="text-[10px] text-[#5E6C84] mt-0.5">
                          {rawTotal > 0 ? `${wipPct}% active WIP` : '0%'}
                        </div>
                      </div>

                      <div className="bg-[#F8FAFC] border border-[#DFE1E6] rounded-lg p-2.5">
                        <div className="flex items-center justify-between mb-1">
                          <span className="text-[10px] font-bold text-[#6B778C] uppercase">To Do</span>
                          <span className="w-2 h-2 rounded-full bg-[#A9C3F2]"></span>
                        </div>
                        <div className="text-base font-medium tracking-[-0.5px] text-[#5E6C84]">{todoVal} {unitLabel}</div>
                        <div className="text-[10px] text-[#5E6C84] mt-0.5">
                          {rawTotal > 0 ? `${todoPct}% backlog` : '0%'}
                        </div>
                      </div>
                    </div>

                    {/* Progress Bar Strip */}
                    <div className="space-y-1">
                      <div className="flex items-center justify-between text-[11px] font-bold text-[#172B4D]">
                        <span>Cumulative Work Distribution</span>
                        <span>{doneVal} of {rawTotal} {unitLabel} Done ({completionPct}%)</span>
                      </div>
                      <div className="h-2 w-full bg-[#F1F5F9] rounded-full overflow-hidden flex">
                        <div
                          style={{ width: `${(doneVal / totalVal) * 100}%` }}
                          className="h-full bg-[#233D96] transition-all duration-500"
                          title={`Done: ${doneVal}`}
                        />
                        <div
                          style={{ width: `${(uatVal / totalVal) * 100}%` }}
                          className="h-full bg-[#3E60DA] transition-all duration-500"
                          title={`UAT: ${uatVal}`}
                        />
                        <div
                          style={{ width: `${(reviewVal / totalVal) * 100}%` }}
                          className="h-full bg-[#5785E0] transition-all duration-500"
                          title={`In Review: ${reviewVal}`}
                        />
                        <div
                          style={{ width: `${(wipVal / totalVal) * 100}%` }}
                          className="h-full bg-[#2F4EB8] transition-all duration-500"
                          title={`WIP: ${wipVal}`}
                        />
                        <div
                          style={{ width: `${(todoVal / totalVal) * 100}%` }}
                          className="h-full bg-[#A9C3F2] transition-all duration-500"
                          title={`To Do: ${todoVal}`}
                        />
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            );
          }

          /* 2. PIE VIEW */
          if (chartMode === 'PIE') {
            const pieSlices = [
              { label: 'Done', val: doneVal, color: '#233D96' },
              { label: 'UAT', val: uatVal, color: '#3E60DA' },
              { label: 'In Review', val: reviewVal, color: '#5785E0' },
              { label: 'In Progress (WIP)', val: wipVal, color: '#2F4EB8' },
              { label: 'To Do', val: todoVal, color: '#A9C3F2' }
            ].filter(s => s.val > 0);

            const displaySlices = pieSlices.length > 0
              ? pieSlices
              : [{ label: 'Empty', val: 1, color: '#94A3B8' }];

            const cx = 70;
            const cy = 70;
            const r = 58;
            let cumulativeAngle = -90;
            const totalSliceSum = displaySlices.reduce((s, x) => s + x.val, 0) || 1;

            return (
              <div className="w-full py-2">
                <div className="flex flex-col md:flex-row items-center justify-between gap-6 px-4 py-2">
                  {/* Solid Pie Chart */}
                  <div className="relative w-44 h-44 flex items-center justify-center shrink-0">
                    <svg className="w-full h-full overflow-visible" viewBox="0 0 140 140">
                      {displaySlices.length === 1 ? (
                        <circle cx={cx} cy={cy} r={r} fill={displaySlices[0].color} stroke="#FFFFFF" strokeWidth="2" />
                      ) : (
                        displaySlices.map((slice, idx) => {
                          const sliceAngle = (slice.val / totalSliceSum) * 360;
                          const startAngleRad = (cumulativeAngle * Math.PI) / 180;
                          const endAngleRad = ((cumulativeAngle + sliceAngle) * Math.PI) / 180;
                          cumulativeAngle += sliceAngle;

                          const x1 = cx + r * Math.cos(startAngleRad);
                          const y1 = cy + r * Math.sin(startAngleRad);
                          const x2 = cx + r * Math.cos(endAngleRad);
                          const y2 = cy + r * Math.sin(endAngleRad);
                          const largeArcFlag = sliceAngle > 180 ? 1 : 0;

                          return (
                            <path
                              key={`cfd-pie-${idx}`}
                              d={`M ${cx} ${cy} L ${x1} ${y1} A ${r} ${r} 0 ${largeArcFlag} 1 ${x2} ${y2} Z`}
                              fill={slice.color}
                              stroke="#FFFFFF"
                              strokeWidth="2"
                              className="transition-all duration-500 hover:opacity-90"
                            />
                          );
                        })
                      )}
                    </svg>
                  </div>

                  {/* Right Breakdown Grid */}
                  <div className="flex-1 w-full space-y-3">
                    <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2.5">
                      <div className="bg-[#F8FAFC] border border-[#DFE1E6] rounded-lg p-2.5">
                        <div className="flex items-center justify-between mb-1">
                          <span className="text-[10px] font-bold text-[#6B778C] uppercase">Done</span>
                          <span className="w-2 h-2 rounded-full bg-[#233D96]"></span>
                        </div>
                        <div className="text-base font-medium tracking-[-0.5px] text-[#233D96]">{doneVal} {unitLabel}</div>
                        <div className="text-[10px] text-[#5E6C84] mt-0.5">
                          {rawTotal > 0 ? `${completionPct}% completed` : '0%'}
                        </div>
                      </div>

                      <div className="bg-[#F8FAFC] border border-[#DFE1E6] rounded-lg p-2.5">
                        <div className="flex items-center justify-between mb-1">
                          <span className="text-[10px] font-bold text-[#6B778C] uppercase">UAT</span>
                          <span className="w-2 h-2 rounded-full bg-[#3E60DA]"></span>
                        </div>
                        <div className="text-base font-medium tracking-[-0.5px] text-[#3E60DA]">{uatVal} {unitLabel}</div>
                        <div className="text-[10px] text-[#5E6C84] mt-0.5">
                          {rawTotal > 0 ? `${uatPct}% in UAT` : '0%'}
                        </div>
                      </div>

                      <div className="bg-[#F8FAFC] border border-[#DFE1E6] rounded-lg p-2.5">
                        <div className="flex items-center justify-between mb-1">
                          <span className="text-[10px] font-bold text-[#6B778C] uppercase">In Review</span>
                          <span className="w-2 h-2 rounded-full bg-[#5785E0]"></span>
                        </div>
                        <div className="text-base font-medium tracking-[-0.5px] text-[#5785E0]">{reviewVal} {unitLabel}</div>
                        <div className="text-[10px] text-[#5E6C84] mt-0.5">
                          {rawTotal > 0 ? `${reviewPct}% review` : '0%'}
                        </div>
                      </div>

                      <div className="bg-[#F8FAFC] border border-[#DFE1E6] rounded-lg p-2.5">
                        <div className="flex items-center justify-between mb-1">
                          <span className="text-[10px] font-bold text-[#6B778C] uppercase">In Progress</span>
                          <span className="w-2 h-2 rounded-full bg-[#2F4EB8]"></span>
                        </div>
                        <div className="text-base font-medium tracking-[-0.5px] text-[#2F4EB8]">{wipVal} {unitLabel}</div>
                        <div className="text-[10px] text-[#5E6C84] mt-0.5">
                          {rawTotal > 0 ? `${wipPct}% active WIP` : '0%'}
                        </div>
                      </div>

                      <div className="bg-[#F8FAFC] border border-[#DFE1E6] rounded-lg p-2.5">
                        <div className="flex items-center justify-between mb-1">
                          <span className="text-[10px] font-bold text-[#6B778C] uppercase">To Do</span>
                          <span className="w-2 h-2 rounded-full bg-[#A9C3F2]"></span>
                        </div>
                        <div className="text-base font-medium tracking-[-0.5px] text-[#5E6C84]">{todoVal} {unitLabel}</div>
                        <div className="text-[10px] text-[#5E6C84] mt-0.5">
                          {rawTotal > 0 ? `${todoPct}% backlog` : '0%'}
                        </div>
                      </div>
                    </div>

                    {/* Progress Bar Strip */}
                    <div className="space-y-1">
                      <div className="flex items-center justify-between text-[11px] font-bold text-[#172B4D]">
                        <span>Delivery Trajectory</span>
                        <span>{doneVal} of {rawTotal} {unitLabel} Done ({completionPct}%)</span>
                      </div>
                      <div className="h-2 w-full bg-[#F1F5F9] rounded-full overflow-hidden flex">
                        <div
                          style={{ width: `${(doneVal / totalVal) * 100}%` }}
                          className="h-full bg-[#233D96] transition-all duration-500"
                          title={`Done: ${doneVal}`}
                        />
                        <div
                          style={{ width: `${(uatVal / totalVal) * 100}%` }}
                          className="h-full bg-[#3E60DA] transition-all duration-500"
                          title={`UAT: ${uatVal}`}
                        />
                        <div
                          style={{ width: `${(reviewVal / totalVal) * 100}%` }}
                          className="h-full bg-[#5785E0] transition-all duration-500"
                          title={`In Review: ${reviewVal}`}
                        />
                        <div
                          style={{ width: `${(wipVal / totalVal) * 100}%` }}
                          className="h-full bg-[#2F4EB8] transition-all duration-500"
                          title={`WIP: ${wipVal}`}
                        />
                        <div
                          style={{ width: `${(todoVal / totalVal) * 100}%` }}
                          className="h-full bg-[#A9C3F2] transition-all duration-500"
                          title={`To Do: ${todoVal}`}
                        />
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            );
          }

          /* 3. FUNNEL VIEW */
          if (chartMode === 'FUNNEL') {
            const inFlightVal = doneVal + wipVal;
            const inFlightPct = rawTotal > 0 ? Math.round((inFlightVal / rawTotal) * 100) : 0;

            return (
              <div className="w-full py-3 px-2">
                <div className="space-y-3">
                  {/* Step 1: Total Scope */}
                  <div className="flex items-center gap-3">
                    <div className="w-32 text-right shrink-0">
                      <span className="text-xs font-bold text-[#172B4D]">1. Total Scope</span>
                      <p className="text-[10px] text-[#6B778C]">Total Backlog + WIP + Done</p>
                    </div>
                    <div className="flex-1 bg-amber-50/80 border border-amber-200 rounded-lg p-2.5 relative flex items-center justify-between shadow-2xs">
                      <div className="flex items-center gap-2">
                        <span className="w-2.5 h-2.5 rounded-full bg-[#F59E0B]"></span>
                        <span className="text-xs font-bold text-[#172B4D]">{rawTotal} {unitLabel}</span>
                      </div>
                      <span className="text-xs font-semibold text-[#D97706] bg-white px-2 py-0.5 rounded border border-amber-200">100%</span>
                    </div>
                  </div>

                  {/* Step 2: In Flight (WIP + Done) */}
                  <div className="flex items-center gap-3">
                    <div className="w-32 text-right shrink-0">
                      <span className="text-xs font-bold text-[#172B4D]">2. Active & Done</span>
                      <p className="text-[10px] text-[#6B778C]">Committed + Completed</p>
                    </div>
                    <div className="flex-1">
                      <div
                        style={{ width: `${Math.min(100, Math.max(30, inFlightPct))}%` }}
                        className="bg-blue-50 border border-blue-200 rounded-lg p-2.5 flex items-center justify-between shadow-2xs transition-all duration-500"
                      >
                        <div className="flex items-center gap-2">
                          <span className="w-2.5 h-2.5 rounded-full bg-[#3B82F6]"></span>
                          <span className="text-xs font-bold text-[#172B4D]">{inFlightVal} {unitLabel} Active</span>
                        </div>
                        <span className="text-xs font-semibold text-[#2563EB] bg-white px-2 py-0.5 rounded border border-blue-200">
                          {inFlightPct}%
                        </span>
                      </div>
                    </div>
                  </div>

                  {/* Step 3: Done */}
                  <div className="flex items-center gap-3">
                    <div className="w-32 text-right shrink-0">
                      <span className="text-xs font-bold text-[#172B4D]">3. Delivered</span>
                      <p className="text-[10px] text-[#6B778C]">Shipped & Closed</p>
                    </div>
                    <div className="flex-1">
                      <div
                        style={{ width: `${Math.min(100, Math.max(20, completionPct))}%` }}
                        className="bg-emerald-50 border border-emerald-200 rounded-lg p-2.5 flex items-center justify-between shadow-2xs transition-all duration-500"
                      >
                        <div className="flex items-center gap-2">
                          <span className="w-2.5 h-2.5 rounded-full bg-[#10B981]"></span>
                          <span className="text-xs font-bold text-[#10B981]">{doneVal} {unitLabel} Done</span>
                        </div>
                        <span className="text-xs font-semibold text-[#10B981] bg-white px-2 py-0.5 rounded border border-emerald-200">{completionPct}%</span>
                      </div>
                    </div>
                  </div>
                </div>

                {/* Summary row */}
                <div className="mt-4 pt-3 border-t border-[#F4F5F7] grid grid-cols-3 gap-3 text-center">
                  <div className="bg-[#FAFBFC] rounded-lg p-2 border border-[#DFE1E6]">
                    <span className="text-[10px] font-bold text-[#6B778C] uppercase">Total Scope</span>
                    <p className="text-sm font-semibold text-[#172B4D]">{rawTotal} {unitLabel}</p>
                  </div>
                  <div className="bg-[#FAFBFC] rounded-lg p-2 border border-[#DFE1E6]">
                    <span className="text-[10px] font-bold text-[#6B778C] uppercase">Active WIP</span>
                    <p className="text-sm font-semibold text-[#2563EB]">{wipVal} {unitLabel} ({wipPct}%)</p>
                  </div>
                  <div className="bg-[#FAFBFC] rounded-lg p-2 border border-[#DFE1E6]">
                    <span className="text-[10px] font-bold text-[#6B778C] uppercase">Delivered</span>
                    <p className="text-sm font-semibold text-[#10B981]">{doneVal} {unitLabel} ({completionPct}%)</p>
                  </div>
                </div>
              </div>
            );
          }

          /* 4. PYRAMID VIEW */
          if (chartMode === 'PYRAMID') {
            return (
              <div className="w-full py-3 px-4">
                <div className="flex flex-col items-center space-y-2 max-w-lg mx-auto">
                  {/* Top Tier: Done (Apex) */}
                  <div className="w-[50%] bg-[#EFF3FD] border-2 border-[#2F4EB8] rounded-t-xl p-3 text-center shadow-xs transition-all">
                    <span className="text-[10px] font-bold uppercase tracking-wider text-[#2F4EB8]">Done & Delivered (Apex)</span>
                    <p className="text-lg font-medium tracking-[-0.5px] text-[#2A262C]">{doneVal} {unitLabel}</p>
                    <span className="text-[10px] font-bold text-white bg-[#2A262C] px-2 py-0.5 rounded-full inline-block mt-0.5">
                      {completionPct}% of Scope
                    </span>
                  </div>

                  {/* Mid Tier: WIP */}
                  <div className="w-[75%] bg-[#F8FAFE] border-2 border-[#A9C3F2] rounded-md p-3 text-center shadow-xs transition-all">
                    <span className="text-[10px] font-bold uppercase tracking-wider text-[#2F4EB8]">In Progress (WIP)</span>
                    <p className="text-lg font-medium tracking-[-0.5px] text-[#2F4EB8]">{wipVal} {unitLabel}</p>
                    <span className="text-[10px] font-bold text-[#2F4EB8] bg-[#EFF3FD] px-2 py-0.5 rounded-full inline-block mt-0.5">
                      {wipPct}% in Progress
                    </span>
                  </div>

                  {/* Base Tier: Total Scope */}
                  <div className="w-full bg-[#F8FAFE] border-2 border-[#E3E8F3] rounded-b-xl p-3 text-center shadow-xs transition-all">
                    <span className="text-[10px] font-bold uppercase tracking-wider text-[#69666D]">Total Work Scope Base (To Do + WIP + Done)</span>
                    <p className="text-lg font-medium tracking-[-0.5px] text-[#2A262C]">{rawTotal} {unitLabel}</p>
                    <span className="text-[10px] font-bold text-[#4A464C] bg-[#F1F0F2] px-2 py-0.5 rounded-full inline-block mt-0.5">
                      {todoVal} {unitLabel} Backlog Remaining
                    </span>
                  </div>
                </div>
              </div>
            );
          }

          /* 5. COUNT VIEW */
          if (chartMode === 'COUNT') {
            return (
              <div className="w-full py-3 px-2">
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                  <div className="bg-[#F8FAFC] border border-[#E3E8F3] rounded-[9px] p-3.5 shadow-2xs hover:border-emerald-300 transition-all">
                    <div className="flex items-center justify-between mb-1.5">
                      <span className="text-[11px] font-bold text-[#69666D] uppercase tracking-[1.2px]">Done</span>
                      <span className="w-2.5 h-2.5 rounded-full bg-[#10B981]"></span>
                    </div>
                    <div className="text-[26px] font-medium tracking-[-0.8px] text-[#10B981] leading-none">{doneVal} <span className="text-xs font-normal text-[#69666D]">{unitLabel}</span></div>
                    <p className="text-[11px] text-[#69666D] mt-1 font-normal leading-relaxed">{completionPct}% completion rate</p>
                  </div>

                  <div className="bg-[#F8FAFC] border border-[#E3E8F3] rounded-[9px] p-3.5 shadow-2xs hover:border-blue-300 transition-all">
                    <div className="flex items-center justify-between mb-1.5">
                      <span className="text-[11px] font-bold text-[#69666D] uppercase tracking-[1.2px]">In Progress</span>
                      <span className="w-2.5 h-2.5 rounded-full bg-[#3B82F6]"></span>
                    </div>
                    <div className="text-[26px] font-medium tracking-[-0.8px] text-[#2563EB] leading-none">{wipVal} <span className="text-xs font-normal text-[#69666D]">{unitLabel}</span></div>
                    <p className="text-[11px] text-[#69666D] mt-1 font-normal leading-relaxed">{wipMetrics.wipTrendDirection.toLowerCase()} WIP trend</p>
                  </div>

                  <div className="bg-[#F8FAFC] border border-[#E3E8F3] rounded-[9px] p-3.5 shadow-2xs hover:border-amber-300 transition-all">
                    <div className="flex items-center justify-between mb-1.5">
                      <span className="text-[11px] font-bold text-[#69666D] uppercase tracking-[1.2px]">To Do Backlog</span>
                      <span className="w-2.5 h-2.5 rounded-full bg-[#F59E0B]"></span>
                    </div>
                    <div className="text-[26px] font-medium tracking-[-0.8px] text-[#D97706] leading-none">{todoVal} <span className="text-xs font-normal text-[#69666D]">{unitLabel}</span></div>
                    <p className="text-[11px] text-[#69666D] mt-1 font-normal leading-relaxed">{todoPct}% awaiting start</p>
                  </div>

                  <div className="bg-[#F8FAFC] border border-[#E3E8F3] rounded-[9px] p-3.5 shadow-2xs hover:border-slate-300 transition-all">
                    <div className="flex items-center justify-between mb-1.5">
                      <span className="text-[11px] font-bold text-[#69666D] uppercase tracking-[1.2px]">Total Scope</span>
                      <span className="w-2.5 h-2.5 rounded-full bg-[#64748B]"></span>
                    </div>
                    <div className="text-[26px] font-medium tracking-[-0.8px] text-[#2A262C] leading-none">{rawTotal} <span className="text-xs font-normal text-[#69666D]">{unitLabel}</span></div>
                    <p className="text-[11px] text-[#69666D] mt-1 font-normal leading-relaxed">Across {cfdData.length} daily snapshots</p>
                  </div>
                </div>

                {/* Progress Bar & Pace */}
                <div className="mt-4 pt-3 border-t border-[#F4F5F7]">
                  <div className="flex items-center justify-between text-xs font-bold text-[#172B4D] mb-1.5">
                    <span>Overall Flow Distribution</span>
                    <span className="text-[#10B981] font-semibold">{doneVal} / {rawTotal} {unitLabel} Done ({completionPct}%)</span>
                  </div>
                  <div className="h-2.5 w-full bg-[#F1F5F9] rounded-full overflow-hidden flex">
                    <div
                      style={{ width: `${(doneVal / totalVal) * 100}%` }}
                      className="h-full bg-[#10B981] transition-all duration-500"
                    />
                    <div
                      style={{ width: `${(wipVal / totalVal) * 100}%` }}
                      className="h-full bg-[#3B82F6] transition-all duration-500"
                    />
                    <div
                      style={{ width: `${(todoVal / totalVal) * 100}%` }}
                      className="h-full bg-[#F59E0B] transition-all duration-500"
                    />
                  </div>
                </div>
              </div>
            );
          }

          /* 6. TABLE VIEW */
          if (chartMode === 'TABLE') {
            return (
              <div className="w-full py-2">
                <div className="overflow-x-auto max-h-72 overflow-y-auto rounded-lg border border-[#DFE1E6]">
                  <table className="w-full text-left border-collapse text-xs">
                    <thead className="bg-[#FAFBFC] sticky top-0 border-b border-[#DFE1E6] z-10">
                      <tr>
                        <th className="py-2.5 px-3 font-bold text-[#172B4D] whitespace-nowrap">Snapshot Date</th>
                        <th className="py-2.5 px-3 font-bold text-[#172B4D] whitespace-nowrap min-w-[220px]">Task Name</th>
                        <th className="py-2.5 px-3 font-bold text-[#69666D] text-right whitespace-nowrap">To Do ({unitLabel})</th>
                        <th className="py-2.5 px-3 font-bold text-[#2F4EB8] text-right whitespace-nowrap">In Progress ({unitLabel})</th>
                        <th className="py-2.5 px-3 font-bold text-[#5785E0] text-right whitespace-nowrap">In Review ({unitLabel})</th>
                        <th className="py-2.5 px-3 font-bold text-[#3E60DA] text-right whitespace-nowrap">UAT ({unitLabel})</th>
                        <th className="py-2.5 px-3 font-bold text-[#233D96] text-right whitespace-nowrap">Done ({unitLabel})</th>
                        <th className="py-2.5 px-3 font-bold text-[#172B4D] text-right whitespace-nowrap">Total Scope</th>
                        <th className="py-2.5 px-3 font-bold text-[#172B4D] text-right whitespace-nowrap">% Completed</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#F4F5F7]">
                      {cfdData.map((d, idx) => {
                        const dDone = metricMode === 'COUNT' ? d.doneCount : d.doneSP;
                        const dUat = metricMode === 'COUNT' ? d.uatCount : d.uatSP;
                        const dReview = metricMode === 'COUNT' ? d.reviewCount : d.reviewSP;
                        const dWip = metricMode === 'COUNT' ? d.wipCount : d.wipSP;
                        const dTodo = metricMode === 'COUNT' ? d.todoCount : d.todoSP;
                        const dTotal = metricMode === 'COUNT' ? d.totalCount : d.totalSP;
                        const dPct = dTotal > 0 ? Math.round((dDone / dTotal) * 100) : 0;
                        const isLatest = idx === cfdData.length - 1;
                        const snapshotTasks = d.tasks || [];

                        return (
                          <tr key={d.date} className={`hover:bg-blue-50/40 transition-colors ${isLatest ? 'bg-blue-50/20 font-bold' : ''}`}>
                            <td className="py-2.5 px-3 text-[#172B4D] whitespace-nowrap align-top">
                              <div className="flex items-center gap-1.5">
                                <span className="font-semibold">{d.date}</span>
                                {isLatest && (
                                  <span className="text-[9px] bg-[#EFF3FD] text-[#2F4EB8] border border-[#D1E7FC] px-1.5 py-0.5 rounded font-bold">Latest</span>
                                )}
                              </div>
                            </td>
                            <td className="py-2.5 px-3 text-[#172B4D] align-top">
                              {snapshotTasks.length === 0 ? (
                                <span className="text-[#94A3B8] text-[11px]">No active tasks</span>
                              ) : (
                                <div className="space-y-1">
                                  {snapshotTasks.map(t => (
                                    <div
                                      key={t.id}
                                      onClick={() => onSelectTask && onSelectTask(t.id)}
                                      className={`flex items-center gap-1.5 text-xs ${onSelectTask ? 'cursor-pointer hover:text-[#2F4EB8]' : ''}`}
                                      title={`${t.code ? t.code + ': ' : ''}${t.title} (${t.stage === 'DONE' ? 'Done' : t.stage === 'UAT' ? 'UAT' : t.stage === 'IN_REVIEW' ? 'In Review' : t.stage === 'WIP' ? 'In Progress' : 'To Do'}${t.sp ? `, ${t.sp} SP` : ''})`}
                                    >
                                      <span
                                        className={`w-2 h-2 rounded-full shrink-0 ${t.stage === 'DONE'
                                          ? 'bg-[#233D96]'
                                          : t.stage === 'UAT'
                                            ? 'bg-[#3E60DA]'
                                            : t.stage === 'IN_REVIEW'
                                              ? 'bg-[#5785E0]'
                                              : t.stage === 'WIP'
                                                ? 'bg-[#2F4EB8]'
                                                : 'bg-[#A9C3F2]'
                                          }`}
                                      />
                                      <span className="font-semibold text-[#172B4D] hover:underline">
                                        {t.code ? <span className="text-[#5E6C84] font-bold mr-1">{t.code}:</span> : null}
                                        {t.title}
                                      </span>
                                      {t.sp > 0 && (
                                        <span className="text-[10px] text-[#5E6C84] shrink-0 font-normal">
                                          ({t.sp} SP)
                                        </span>
                                      )}
                                    </div>
                                  ))}
                                </div>
                              )}
                            </td>
                            <td className="py-2.5 px-3 text-right font-medium text-[#69666D] align-top">{dTodo}</td>
                            <td className="py-2.5 px-3 text-right font-medium text-[#2F4EB8] align-top">{dWip}</td>
                            <td className="py-2.5 px-3 text-right font-medium text-[#5785E0] align-top">{dReview}</td>
                            <td className="py-2.5 px-3 text-right font-medium text-[#3E60DA] align-top">{dUat}</td>
                            <td className="py-2.5 px-3 text-right font-bold text-[#233D96] align-top">{dDone}</td>
                            <td className="py-2.5 px-3 text-right font-bold text-[#2A262C] align-top">{dTotal}</td>
                            <td className="py-2.5 px-3 text-right align-top">
                              <span className={`inline-block px-1.5 py-0.5 rounded text-[10px] font-bold ${dPct === 100 ? 'bg-[#2A262C] text-white' : 'bg-[#EFF3FD] text-[#2F4EB8]'}`}>
                                {dPct}%
                              </span>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>
            );
          }

          return null;
        })()}

        {/* Legend (Down of the graph) */}
        <div className="flex items-center justify-center mt-1 flex-wrap gap-4">

          {(() => {
            // Stable overall metrics for the legend: does not fluctuate or jitter when cursor moves over the chart
            let doneSummaryCount = 0;
            let doneSummarySP = 0;
            let uatSummaryCount = 0;
            let uatSummarySP = 0;
            let reviewSummaryCount = 0;
            let reviewSummarySP = 0;
            let wipSummaryCount = 0;
            let wipSummarySP = 0;
            let todoSummaryCount = 0;
            let todoSummarySP = 0;

            activeTasks.forEach(t => {
              const stage = getCFDStage(t.status);
              if (!stage) return;
              const sp = t.storyPoints || 0;
              if (stage === 'DONE') {
                doneSummaryCount++;
                doneSummarySP += sp;
              } else if (stage === 'UAT') {
                uatSummaryCount++;
                uatSummarySP += sp;
              } else if (stage === 'IN_REVIEW') {
                reviewSummaryCount++;
                reviewSummarySP += sp;
              } else if (stage === 'WIP') {
                wipSummaryCount++;
                wipSummarySP += sp;
              } else if (stage === 'TODO') {
                todoSummaryCount++;
                todoSummarySP += sp;
              }
            });

            return (
              <div className="flex items-center justify-center gap-x-3 gap-y-2 sm:gap-6 flex-wrap px-1 sm:px-4">
                <div className="flex items-center gap-1.5 sm:gap-2">
                  <span className="w-2.5 h-2.5 rounded-full bg-[#A9C3F2] shadow-2xs shrink-0"></span>
                  <span className="text-[11px] sm:text-xs font-bold text-[#2A262C]">To Do</span>
                  <span className="text-[10.5px] sm:text-[11px] text-[#69666D]">
                    ({todoSummaryCount} items)
                  </span>
                </div>
                <div className="flex items-center gap-1.5 sm:gap-2">
                  <span className="w-2.5 h-2.5 rounded-full bg-[#2F4EB8] shadow-2xs shrink-0"></span>
                  <span className="text-[11px] sm:text-xs font-bold text-[#2A262C]">In Progress (WIP)</span>
                  <span className="text-[10.5px] sm:text-[11px] text-[#69666D]">
                    ({wipSummaryCount} items / {wipSummarySP} SP)
                  </span>
                </div>
                <div className="flex items-center gap-1.5 sm:gap-2">
                  <span className="w-2.5 h-2.5 rounded-full bg-[#5785E0] shadow-2xs shrink-0"></span>
                  <span className="text-[11px] sm:text-xs font-bold text-[#2A262C]">In Review</span>
                  <span className="text-[10.5px] sm:text-[11px] text-[#69666D]">
                    ({reviewSummaryCount} items / {reviewSummarySP} SP)
                  </span>
                </div>
                <div className="flex items-center gap-1.5 sm:gap-2">
                  <span className="w-2.5 h-2.5 rounded-full bg-[#3E60DA] shadow-2xs shrink-0"></span>
                  <span className="text-[11px] sm:text-xs font-bold text-[#2A262C]">UAT</span>
                  <span className="text-[10.5px] sm:text-[11px] text-[#69666D]">
                    ({uatSummaryCount} items / {uatSummarySP} SP)
                  </span>
                </div>
                <div className="flex items-center gap-1.5 sm:gap-2">
                  <span className="w-2.5 h-2.5 rounded-full bg-[#233D96] shadow-2xs shrink-0"></span>
                  <span className="text-[11px] sm:text-xs font-bold text-[#2A262C]">Done</span>
                  <span className="text-[10.5px] sm:text-[11px] text-[#69666D]">
                    ({doneSummaryCount} items / {doneSummarySP} SP)
                  </span>
                </div>
              </div>
            );
          })()}
        </div>
      </div>

      {/* ------------------------------------------------------------- */}
      {/* 8.3 THROUGHPUT INTELLIGENCE                                    */}
      {/* ------------------------------------------------------------- */}
      <div className="bg-white p-[16px] sm:p-5 rounded-[9px] border border-[#E3E8F3] shadow-2xs space-y-4 min-w-0">
        {/* Header with Title and Week/Date Range Customizer */}
        <div className="flex items-center justify-between mb-4 flex-wrap gap-3 sm:gap-4 border-b border-[#E3E8F3] pb-3">
          <div className="min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <h3 className="text-sm font-semibold text-[#2A262C] uppercase tracking-wider">
                Throughput & Delivery Velocity
              </h3>
              <span className="text-[10px] font-bold uppercase px-2 py-0.5 rounded-[4px] bg-[#EFF3FD] text-[#2F4EB8] border border-[#D1E7FC] whitespace-nowrap shrink-0">
                Output Rate
              </span>
            </div>
            <p className="text-xs text-[#69666D] mt-0.5">
              Weekly throughput and delivery velocity tracking with customizable timeline analysis
            </p>
          </div>

          <div className="flex items-center gap-3 flex-wrap">

            {/* Calendar Popover for Custom Dates (See Before Days) */}
            <div className="relative">
              <button
                type="button"
                onClick={() => setShowThroughputDatePicker(!showThroughputDatePicker)}
                className={`px-3 py-1.5 rounded-lg border transition-all flex items-center gap-1.5 cursor-pointer text-xs font-semibold shadow-2xs ${showThroughputDatePicker || throughputRange === 'CUSTOM'
                  ? 'bg-[#EFF3FD] border-[#2F4EB8] text-[#2F4EB8]'
                  : 'bg-white border-[#E3E8F3] text-[#2A262C] hover:bg-[#F8FAFE]'
                  }`}
                title="Customize Dates & Weeks (See Before Days)"
              >
                <Calendar size={14} className="text-[#69666D]" />
                <span className="text-xs">Customize Dates</span>
              </button>

              {showThroughputDatePicker && (
                <>
                  <div className="fixed inset-0 z-30" onClick={() => setShowThroughputDatePicker(false)} />
                  <div className="absolute left-0 sm:left-auto sm:right-0 top-full mt-2 z-40 w-72 max-w-[calc(100vw-3rem)] bg-white rounded-[9px] shadow-xl border border-slate-200 p-4 text-xs space-y-3 animate-in fade-in slide-in-from-top-1 duration-150">
                    <div className="flex items-center justify-between border-b border-slate-100 pb-2">
                      <span className="font-bold text-slate-800 flex items-center gap-1.5">
                        <Calendar size={14} className="text-indigo-600" />
                        Customize Dates & Weeks
                      </span>
                      <button
                        type="button"
                        onClick={() => setShowThroughputDatePicker(false)}
                        className="text-slate-400 hover:text-slate-700 text-xs font-bold px-1 cursor-pointer"
                      >
                        ✕
                      </button>
                    </div>

                    {/* Quick Historical Jumps */}
                    <div>
                      <span className="text-[10px] font-bold text-slate-500 uppercase tracking-wider block mb-1.5">
                        Quick Historical Jumps
                      </span>
                      <div className="grid grid-cols-2 gap-1.5">
                        <button
                          type="button"
                          onClick={() => {
                            const now = new Date();
                            const d = new Date(now.getTime() - 28 * 86400000);
                            setThroughputStartDate(d.toISOString().split('T')[0]);
                            setThroughputEndDate(now.toISOString().split('T')[0]);
                            setThroughputRange('CUSTOM');
                            setShowThroughputDatePicker(false);
                          }}
                          className="px-2 py-1.5 rounded-lg bg-slate-50 hover:bg-indigo-50 hover:text-indigo-700 border border-slate-200 font-bold text-[11px] text-left transition-colors cursor-pointer"
                        >
                          ← Past 4 Weeks
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            const now = new Date();
                            const d = new Date(now.getTime() - 56 * 86400000);
                            setThroughputStartDate(d.toISOString().split('T')[0]);
                            setThroughputEndDate(now.toISOString().split('T')[0]);
                            setThroughputRange('CUSTOM');
                            setShowThroughputDatePicker(false);
                          }}
                          className="px-2 py-1.5 rounded-lg bg-slate-50 hover:bg-indigo-50 hover:text-indigo-700 border border-slate-200 font-bold text-[11px] text-left transition-colors cursor-pointer"
                        >
                          ← Past 8 Weeks
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            const now = new Date();
                            const d = new Date(now.getTime() - 84 * 86400000);
                            setThroughputStartDate(d.toISOString().split('T')[0]);
                            setThroughputEndDate(now.toISOString().split('T')[0]);
                            setThroughputRange('CUSTOM');
                            setShowThroughputDatePicker(false);
                          }}
                          className="px-2 py-1.5 rounded-lg bg-slate-50 hover:bg-indigo-50 hover:text-indigo-700 border border-slate-200 font-bold text-[11px] text-left transition-colors cursor-pointer"
                        >
                          ← Past 12 Weeks
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            const now = new Date();
                            const d = new Date(now.getTime() - 90 * 86400000);
                            setThroughputStartDate(d.toISOString().split('T')[0]);
                            setThroughputEndDate(now.toISOString().split('T')[0]);
                            setThroughputRange('CUSTOM');
                            setShowThroughputDatePicker(false);
                          }}
                          className="px-2 py-1.5 rounded-lg bg-slate-50 hover:bg-indigo-50 hover:text-indigo-700 border border-slate-200 font-bold text-[11px] text-left transition-colors cursor-pointer"
                        >
                          ← Past 90 Days
                        </button>
                      </div>
                    </div>

                    {/* Date Inputs */}
                    <div className="space-y-2 pt-1 border-t border-slate-100">
                      <div>
                        <label className="text-[10px] font-bold text-slate-500 uppercase tracking-wider block mb-1">
                          From (See Before Days)
                        </label>
                        <input
                          type="date"
                          value={throughputStartDate}
                          onChange={e => setThroughputStartDate(e.target.value)}
                          className="w-full px-2.5 py-1.5 text-xs rounded border border-slate-200 bg-white focus:outline-none focus:border-indigo-600 font-medium"
                        />
                      </div>
                      <div>
                        <label className="text-[10px] font-bold text-slate-500 uppercase tracking-wider block mb-1">
                          To Date
                        </label>
                        <input
                          type="date"
                          value={throughputEndDate}
                          onChange={e => setThroughputEndDate(e.target.value)}
                          className="w-full px-2.5 py-1.5 text-xs rounded border border-slate-200 bg-white focus:outline-none focus:border-indigo-600 font-medium"
                        />
                      </div>
                    </div>

                    {/* Footer Actions */}
                    <div className="flex items-center justify-between pt-2 border-t border-slate-100">
                      <button
                        type="button"
                        onClick={() => {
                          setThroughputRange('6W');
                          setShowThroughputDatePicker(false);
                        }}
                        className="text-[11px] font-bold text-slate-500 hover:text-slate-800 cursor-pointer"
                      >
                        Reset (6W)
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          if (throughputStartDate && throughputEndDate) {
                            setThroughputRange('CUSTOM');
                            setShowThroughputDatePicker(false);
                          }
                        }}
                        className="px-3 py-1 bg-indigo-600 hover:bg-indigo-700 text-white font-bold rounded-md text-xs shadow-2xs cursor-pointer"
                      >
                        Apply Range
                      </button>
                    </div>
                  </div>
                </>
              )}
            </div>

            {/* Throughput Trend Pill */}
            <div className="flex items-center gap-1.5">
              <span className="px-2.5 py-1 text-xs font-bold rounded-lg flex items-center gap-1.5 shadow-2xs bg-[#EFF3FD] text-[#2F4EB8] border border-[#D1E7FC]">
                {throughputMetrics.throughputTrend === 'ACCELERATING' && <TrendingUp size={13} className="text-[#2F4EB8]" />}
                {throughputMetrics.throughputTrend === 'DECELERATING' && <TrendingDown size={13} className="text-[#2F4EB8]" />}
                {throughputMetrics.throughputTrend === 'STEADY' && <Activity size={13} className="text-[#2F4EB8]" />}
                <span>{throughputMetrics.throughputTrend}</span>
                {throughputMetrics.throughputTrendPercent !== 0 && (
                  <span className="text-[10.5px]">({throughputMetrics.throughputTrendPercent > 0 ? `+${throughputMetrics.throughputTrendPercent}%` : `${throughputMetrics.throughputTrendPercent}%`})</span>
                )}
              </span>
            </div>
          </div>
        </div>

        {/* ONLY The 2 Core Cards: Tasks Completed Per Week & Story Points Completed Per Week */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {/* 1. Tasks Completed Per Week */}
          <div className="p-[14px] sm:p-4 rounded-[9px] border border-[#E3E8F3] bg-white shadow-2xs flex flex-col justify-between hover:border-[#3E60DA] transition-all min-w-0">
            <div>
              <div className="flex items-center justify-between flex-wrap gap-2 mb-3">
                <span className="text-[#2A262C] font-bold uppercase tracking-wider text-xs flex items-center gap-2">
                  <BarChart2 size={15} className="text-[#2F4EB8] shrink-0" />
                  Tasks Completed Per Week
                </span>
                <span className="px-2 py-0.5 rounded-[4px] text-[10px] font-bold bg-[#EFF3FD] text-[#2F4EB8] border border-[#D1E7FC] whitespace-nowrap shrink-0">
                  {throughputMetrics.rangeLabel}
                </span>
              </div>

              {/* Completed by Week Bar Chart */}
              <div className="pt-2 overflow-x-auto custom-scrollbar">
                {(() => {
                  const list = throughputMetrics.weeklyList;
                  const n = Math.max(1, list.length);
                  const chartLeft = 28;
                  const chartRight = Math.max(485, chartLeft + n * 40);
                  const svgWidth = chartRight + 15;
                  const chartTop = 15;
                  const chartBottom = 115;
                  const chartHeight = chartBottom - chartTop;
                  const maxVal = Math.max(1, ...list.map(w => w.tasksCompleted));
                  const yMax = Math.max(4, Math.ceil(maxVal * 1.25));
                  const getY = (val: number) => chartBottom - (Math.min(val, yMax) / yMax) * chartHeight;
                  const slotW = (chartRight - chartLeft) / n;
                  const barW = Math.min(30, Math.max(8, slotW * 0.45));
                  const ticks = [Math.round(yMax * 0.33), Math.round(yMax * 0.66), yMax];

                  return (
                    <svg
                      viewBox={`0 0 ${svgWidth} 155`}
                      className="w-full h-44 overflow-visible"
                      style={{ minWidth: n > 10 ? `${svgWidth}px` : '100%' }}
                    >
                      {/* Light horizontal grid lines & Y-axis labels */}
                      {ticks.map(t => {
                        const y = getY(t);
                        return (
                          <g key={`task-grid-${t}`}>
                            <line
                              x1={chartLeft}
                              y1={y}
                              x2={chartRight}
                              y2={y}
                              stroke="#E3E8F3"
                              strokeWidth="1"
                            />
                            <text
                              x={chartLeft - 8}
                              y={y + 3.5}
                              textAnchor="end"
                              className="text-[10px] font-medium fill-[#69666D]"
                            >
                              {t}
                            </text>
                          </g>
                        );
                      })}

                      {/* Zero tick label */}
                      <text
                        x={chartLeft - 8}
                        y={chartBottom + 3.5}
                        textAnchor="end"
                        className="text-[10px] font-medium fill-[#69666D]"
                      >
                        0
                      </text>

                      {/* Baseline */}
                      <line
                        x1={chartLeft}
                        y1={chartBottom}
                        x2={chartRight}
                        y2={chartBottom}
                        stroke="#E3E8F3"
                        strokeWidth="1"
                      />

                      {/* Bars & X-axis Weeks */}
                      {list.map((w, i) => {
                        const centerX = chartLeft + (i + 0.5) * slotW;
                        const completedVal = w.tasksCompleted || 0;
                        const completedH = (completedVal / yMax) * chartHeight;
                        const x = centerX - barW / 2;
                        const y = chartBottom - completedH;

                        const weekTitle = n <= 6
                          ? `Week ${i + 1}${w.isCurrentWeek ? ' (Now)' : ''}`
                          : `W${i + 1}${n <= 8 && w.isCurrentWeek ? ' (Now)' : ''}`;
                        const dateSub = n <= 6
                          ? w.weekLabel
                          : (w.isCurrentWeek ? 'Now' : (w.startDateLabel || w.weekLabel));

                        return (
                          <g key={w.weekKey}>
                            <title>{`${w.isCurrentWeek ? `Week ${i + 1} (Current Week)` : `Week ${i + 1}`}: ${w.weekLabel}\nTasks Completed: ${completedVal}`}</title>
                            {/* Completed Bar (Navy Blue #233D96) */}
                            {completedVal > 0 ? (
                              <>
                                <rect
                                  x={x}
                                  y={y}
                                  width={barW}
                                  height={completedH}
                                  rx="2"
                                  fill="#233D96"
                                />
                                <text
                                  x={centerX}
                                  y={y - 4}
                                  textAnchor="middle"
                                  className="text-[10px] font-bold fill-[#2A262C]"
                                >
                                  {completedVal}
                                </text>
                              </>
                            ) : (
                              <circle cx={centerX} cy={chartBottom - 1.5} r="1.5" fill="#E3E8F3" />
                            )}

                            {/* Week Label */}
                            <text
                              x={centerX}
                              y={chartBottom + 16}
                              textAnchor="middle"
                              className={`text-[9.5px] font-bold ${w.isCurrentWeek ? 'fill-[#2F4EB8]' : 'fill-[#69666D]'}`}
                            >
                              {weekTitle}
                            </text>
                            <text
                              x={centerX}
                              y={chartBottom + 27}
                              textAnchor="middle"
                              className={`text-[8.5px] ${w.isCurrentWeek ? 'font-bold fill-[#2F4EB8]' : 'font-medium fill-[#69666D]'}`}
                            >
                              {dateSub}
                            </text>
                          </g>
                        );
                      })}
                    </svg>
                  );
                })()}
              </div>
            </div>

            <div className="flex items-center justify-between flex-wrap gap-2 text-xs text-[#69666D] mt-4 pt-3 border-t border-[#E3E8F3]">
              <span className="font-medium">Weekly Cadence:</span>
              <span className="px-2.5 py-0.5 rounded-md text-xs font-bold bg-[#EFF3FD] text-[#2A262C] border border-[#D1E7FC] flex items-center gap-1.5 whitespace-nowrap shrink-0">
                <span className="w-1.5 h-1.5 rounded-full bg-[#2F4EB8]" />
                Stable Flow
              </span>
            </div>
          </div>

          {/* 2. Story Points Completed Per Week */}
          <div className="p-[14px] sm:p-4 rounded-[9px] border border-[#E3E8F3] bg-white shadow-2xs flex flex-col justify-between hover:border-[#3E60DA] transition-all min-w-0">
            <div>
              <div className="flex items-center justify-between flex-wrap gap-2 mb-3">
                <span className="text-[#2A262C] font-bold uppercase tracking-wider text-xs flex items-center gap-2">
                  <Zap size={15} className="text-[#2F4EB8] shrink-0" />
                  Story Points Completed Per Week
                </span>
                <span className="px-2 py-0.5 rounded-[4px] text-[10px] font-bold bg-[#EFF3FD] text-[#2F4EB8] border border-[#D1E7FC] whitespace-nowrap shrink-0">
                  Velocity
                </span>
              </div>

              {/* Completed by Week Bar Chart */}
              <div className="pt-2 overflow-x-auto custom-scrollbar">
                {(() => {
                  const list = throughputMetrics.weeklyList;
                  const n = Math.max(1, list.length);
                  const chartLeft = 28;
                  const chartRight = Math.max(485, chartLeft + n * 40);
                  const svgWidth = chartRight + 15;
                  const chartTop = 15;
                  const chartBottom = 115;
                  const chartHeight = chartBottom - chartTop;
                  const maxVal = Math.max(1, ...list.map(w => w.spCompleted));
                  const yMax = Math.max(5, Math.ceil(maxVal * 1.25));
                  const getY = (val: number) => chartBottom - (Math.min(val, yMax) / yMax) * chartHeight;
                  const slotW = (chartRight - chartLeft) / n;
                  const barW = Math.min(30, Math.max(8, slotW * 0.45));
                  const ticks = [Math.round(yMax * 0.33), Math.round(yMax * 0.66), yMax];

                  return (
                    <svg
                      viewBox={`0 0 ${svgWidth} 155`}
                      className="w-full h-44 overflow-visible"
                      style={{ minWidth: n > 10 ? `${svgWidth}px` : '100%' }}
                    >
                      {/* Light horizontal grid lines & Y-axis labels */}
                      {ticks.map(t => {
                        const y = getY(t);
                        return (
                          <g key={`sp-grid-${t}`}>
                            <line
                              x1={chartLeft}
                              y1={y}
                              x2={chartRight}
                              y2={y}
                              stroke="#E3E8F3"
                              strokeWidth="1"
                            />
                            <text
                              x={chartLeft - 8}
                              y={y + 3.5}
                              textAnchor="end"
                              className="text-[10px] font-medium fill-[#69666D]"
                            >
                              {t}
                            </text>
                          </g>
                        );
                      })}

                      {/* Zero tick label */}
                      <text
                        x={chartLeft - 8}
                        y={chartBottom + 3.5}
                        textAnchor="end"
                        className="text-[10px] font-medium fill-[#69666D]"
                      >
                        0
                      </text>

                      {/* Baseline */}
                      <line
                        x1={chartLeft}
                        y1={chartBottom}
                        x2={chartRight}
                        y2={chartBottom}
                        stroke="#E3E8F3"
                        strokeWidth="1"
                      />

                      {/* Bars & X-axis Weeks */}
                      {list.map((w, i) => {
                        const centerX = chartLeft + (i + 0.5) * slotW;
                        const completedVal = w.spCompleted || 0;
                        const completedH = (completedVal / yMax) * chartHeight;
                        const x = centerX - barW / 2;
                        const y = chartBottom - completedH;

                        const weekTitle = n <= 6
                          ? `Week ${i + 1}${w.isCurrentWeek ? ' (Now)' : ''}`
                          : `W${i + 1}${n <= 8 && w.isCurrentWeek ? ' (Now)' : ''}`;
                        const dateSub = n <= 6
                          ? w.weekLabel
                          : (w.isCurrentWeek ? 'Now' : (w.startDateLabel || w.weekLabel));
                        const spLabel = slotW < 34 ? `${completedVal}` : `${completedVal} SP`;

                        return (
                          <g key={w.weekKey}>
                            <title>{`${w.isCurrentWeek ? `Week ${i + 1} (Current Week)` : `Week ${i + 1}`}: ${w.weekLabel}\nStory Points Completed: ${completedVal} SP`}</title>
                            {/* Completed Bar (Navy Blue #233D96) */}
                            {completedVal > 0 ? (
                              <>
                                <rect
                                  x={x}
                                  y={y}
                                  width={barW}
                                  height={completedH}
                                  rx="2"
                                  fill="#233D96"
                                />
                                <text
                                  x={centerX}
                                  y={y - 4}
                                  textAnchor="middle"
                                  className="text-[10px] font-bold fill-[#2A262C]"
                                >
                                  {spLabel}
                                </text>
                              </>
                            ) : (
                              <circle cx={centerX} cy={chartBottom - 1.5} r="1.5" fill="#E3E8F3" />
                            )}

                            {/* Week Label */}
                            <text
                              x={centerX}
                              y={chartBottom + 16}
                              textAnchor="middle"
                              className={`text-[9.5px] font-bold ${w.isCurrentWeek ? 'fill-[#2F4EB8]' : 'fill-[#69666D]'}`}
                            >
                              {weekTitle}
                            </text>
                            <text
                              x={centerX}
                              y={chartBottom + 27}
                              textAnchor="middle"
                              className={`text-[8.5px] ${w.isCurrentWeek ? 'font-bold fill-[#2F4EB8]' : 'font-medium fill-[#69666D]'}`}
                            >
                              {dateSub}
                            </text>
                          </g>
                        );
                      })}
                    </svg>
                  );
                })()}
              </div>
            </div>

            <div className="flex items-center justify-between flex-wrap gap-2 text-xs text-[#69666D] mt-4 pt-3 border-t border-[#E3E8F3]">
              <span className="font-medium">Delivery Velocity:</span>
              <span className="px-2.5 py-0.5 rounded-md text-xs font-bold bg-[#EFF3FD] text-[#2F4EB8] border border-[#D1E7FC] flex items-center gap-1.5 whitespace-nowrap shrink-0">
                <TrendingUp size={12} className="text-[#2F4EB8]" />
                {throughputMetrics.avgSPPerWeek > 0 ? `${throughputMetrics.avgSPPerWeek} SP Velocity` : 'Initial Baseline'}
              </span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

export default CumulativeFlowIntelligenceTab;
