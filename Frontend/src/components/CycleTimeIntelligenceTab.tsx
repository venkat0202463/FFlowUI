import React, { useState, useEffect, useMemo } from 'react';
import {
  Clock,
  TrendingUp,
  TrendingDown,
  AlertTriangle,
  AlertCircle,
  CheckCircle2,
  Hourglass,
  Layers,
  ArrowRight,
  Filter,
  RefreshCw,
  Info,
  ExternalLink,
  ChevronRight,
  ShieldAlert,
  Zap,
  BarChart2,
  PieChart,
  Search,
  X
} from 'lucide-react';
import type { Task, Sprint, Project, User } from '../types';
import api from '../services/api';
import { getTaskCode } from '../services/projectUtils';
import {
  type TaskHistoryItem,
  type CycleStage,
  computeTaskStageBreakdown,
  calculateCycleTimePercentiles,
  identifyAgingTasks,
  isTaskCompleted,
  isTaskBlocked
} from '../services/cycleTimeCalculations';

interface CycleTimeIntelligenceTabProps {
  projectId: number;
  selectedSprintId: number | 'all';
  sprints: Sprint[];
  sprintTasksMap: Record<number, Task[]>;
  tasks: Task[];
  project: Project | null;
  users: User[];
  onSelectTask?: (taskId: number) => void;
}

export const CycleTimeIntelligenceTab: React.FC<CycleTimeIntelligenceTabProps> = ({
  projectId,
  selectedSprintId,
  sprints,
  sprintTasksMap,
  tasks,
  project,
  users,
  onSelectTask
}) => {
  // History cache for tasks
  const [taskHistories, setTaskHistories] = useState<Record<number, TaskHistoryItem[]>>({});
  const [loadingHistory, setLoadingHistory] = useState(false);
  const [historyLoadedCount, setHistoryLoadedCount] = useState(0);

  // User configurable expected SLA threshold in days (defaults to dynamic P85)
  const [customExpectedDays, setCustomExpectedDays] = useState<number | null>(null);

  // Filter tabs for aging work
  const [agingFilter, setAgingFilter] = useState<'ALL' | 'INVESTIGATE' | 'BLOCKED' | 'DEV' | 'REVIEW' | 'QA'>('ALL');
  const [selectedStageCard, setSelectedStageCard] = useState<'TODO' | 'IN_PROGRESS' | 'REVIEW' | 'UAT' | 'DONE' | null>(null);
  const [stageModalSearchQuery, setStageModalSearchQuery] = useState('');

  // Fetch status histories for completed and in-flight tasks
  useEffect(() => {
    let isMounted = true;
    const fetchHistories = async () => {
      if (!tasks || tasks.length === 0) return;
      setLoadingHistory(true);

      const tasksToFetch = tasks.slice(0, 40); // Priority fetch
      const historiesMap: Record<number, TaskHistoryItem[]> = { ...taskHistories };
      let loaded = 0;

      // Batch fetch in chunks of 5 to avoid flooding
      const chunkSize = 5;
      for (let i = 0; i < tasksToFetch.length; i += chunkSize) {
        if (!isMounted) break;
        const chunk = tasksToFetch.slice(i, i + chunkSize);
        await Promise.all(
          chunk.map(async (t) => {
            if (historiesMap[t.id]) {
              loaded++;
              return;
            }
            try {
              const res = await api.get(`/tasks/${t.id}/history`);
              if (res.data && Array.isArray(res.data)) {
                historiesMap[t.id] = res.data;
              } else {
                historiesMap[t.id] = [];
              }
            } catch {
              historiesMap[t.id] = [];
            }
            loaded++;
          })
        );
        if (isMounted) {
          setHistoryLoadedCount(loaded);
          setTaskHistories({ ...historiesMap });
        }
      }

      if (isMounted) {
        setLoadingHistory(false);
      }
    };

    fetchHistories();
    return () => {
      isMounted = false;
    };
  }, [tasks]);

  const isKanban = project?.projectType?.toUpperCase() === 'KANBAN' || sprints.length === 0;

  // Completed tasks in current scope
  const completedTasks = useMemo(() => {
    return tasks.filter(t => isTaskCompleted(t));
  }, [tasks]);

  // Stage breakdowns for completed tasks
  const completedBreakdowns = useMemo(() => {
    return completedTasks.map(t => ({
      task: t,
      breakdown: computeTaskStageBreakdown(t, taskHistories[t.id])
    }));
  }, [completedTasks, taskHistories]);

  // Breakdowns for all tasks in scope (completed + active/in-flight)
  const allTaskBreakdowns = useMemo(() => {
    return (tasks || []).map(t => ({
      task: t,
      breakdown: computeTaskStageBreakdown(t, taskHistories[t.id])
    }));
  }, [tasks, taskHistories]);

  // Filter tasks specific to the currently selected stage card
  const currentStageBreakdowns = useMemo(() => {
    if (!selectedStageCard) return [];
    switch (selectedStageCard) {
      case 'TODO': {
        const list = allTaskBreakdowns.filter(t => {
          const s = (t.task.status || '').toUpperCase();
          const isCurrent = s.includes('TO DO') || s === 'TODO' || s === 'BACKLOG';
          return isCurrent || t.breakdown.todoDays > 0;
        });
        return list.sort((a, b) => {
          const aCur = (a.task.status || '').toUpperCase().includes('TO DO') || (a.task.status || '').toUpperCase() === 'TODO';
          const bCur = (b.task.status || '').toUpperCase().includes('TO DO') || (b.task.status || '').toUpperCase() === 'TODO';
          if (aCur && !bCur) return -1;
          if (!aCur && bCur) return 1;
          return b.breakdown.todoDays - a.breakdown.todoDays;
        });
      }
      case 'IN_PROGRESS': {
        const list = allTaskBreakdowns.filter(t => {
          const s = (t.task.status || '').toUpperCase();
          const isCurrent = s.includes('PROGRESS');
          return isCurrent || t.breakdown.inProgressDays > 0;
        });
        return list.sort((a, b) => {
          const aCur = (a.task.status || '').toUpperCase().includes('PROGRESS');
          const bCur = (b.task.status || '').toUpperCase().includes('PROGRESS');
          if (aCur && !bCur) return -1;
          if (!aCur && bCur) return 1;
          return b.breakdown.inProgressDays - a.breakdown.inProgressDays;
        });
      }
      case 'REVIEW': {
        const list = allTaskBreakdowns.filter(t => {
          const s = (t.task.status || '').toUpperCase();
          const isCurrent = s.includes('REVIEW');
          return isCurrent || t.breakdown.reviewDays > 0;
        });
        return list.sort((a, b) => {
          const aCur = (a.task.status || '').toUpperCase().includes('REVIEW');
          const bCur = (b.task.status || '').toUpperCase().includes('REVIEW');
          if (aCur && !bCur) return -1;
          if (!aCur && bCur) return 1;
          return b.breakdown.reviewDays - a.breakdown.reviewDays;
        });
      }
      case 'UAT': {
        const list = allTaskBreakdowns.filter(t => {
          const s = (t.task.status || '').toUpperCase();
          const isCurrent = s.includes('UAT') || s.includes('QA');
          return isCurrent || t.breakdown.qaDays > 0;
        });
        return list.sort((a, b) => {
          const aCur = (a.task.status || '').toUpperCase().includes('UAT') || (a.task.status || '').toUpperCase().includes('QA');
          const bCur = (b.task.status || '').toUpperCase().includes('UAT') || (b.task.status || '').toUpperCase() === 'QA';
          if (aCur && !bCur) return -1;
          if (!aCur && bCur) return 1;
          return b.breakdown.qaDays - a.breakdown.qaDays;
        });
      }
      case 'DONE':
        return allTaskBreakdowns.filter(t => isTaskCompleted(t.task));
      default:
        return [];
    }
  }, [allTaskBreakdowns, selectedStageCard]);

  // Search filter for stage breakdown modal tasks
  const filteredStageBreakdowns = useMemo(() => {
    if (!stageModalSearchQuery.trim()) return currentStageBreakdowns;
    const q = stageModalSearchQuery.toLowerCase().trim();
    return currentStageBreakdowns.filter(({ task }) => {
      const taskCode = getTaskCode(task.id, task.project?.name || project?.name, task.projectSequence).toLowerCase();
      const title = (task.title || '').toLowerCase();
      const assignee = (task.assignee?.name || '').toLowerCase();
      return taskCode.includes(q) || title.includes(q) || assignee.includes(q);
    });
  }, [currentStageBreakdowns, stageModalSearchQuery, project?.name]);


  // Array of cycle time days
  const cycleTimes = useMemo(() => {
    return completedBreakdowns.map(item => item.breakdown.totalCycleDays);
  }, [completedBreakdowns]);

  // Percentiles (7.2)
  const percentiles = useMemo(() => {
    return calculateCycleTimePercentiles(cycleTimes);
  }, [cycleTimes]);

  // Expected SLA threshold: either custom set or derived from P85 (defaulting to 5 days if low or no data)
  const effectiveExpectedDays = useMemo(() => {
    if (customExpectedDays !== null && customExpectedDays > 0) {
      return customExpectedDays;
    }
    if (percentiles.p85 > 0) {
      return Math.max(3, Math.ceil(percentiles.p85));
    }
    return 5; // Default reference as in user prompt: "Expected: <5 days"
  }, [customExpectedDays, percentiles.p85]);

  // Aggregate Stage Totals (7.1)
  const stageAggregates = useMemo(() => {
    const totalTasks = allTaskBreakdowns.length || completedBreakdowns.length;
    if (totalTasks === 0) {
      return {
        todoAvg: 0,
        inProgAvg: 0,
        reviewAvg: 0,
        qaAvg: 0,
        blockedAvg: 0,
        doneAvg: 0,
        activeAvg: 0,
        waitingAvg: 0,
        totalCycleAvg: 0,
        flowEfficiency: 100,
        bottleneck: null as null | { stage: CycleStage; avgDays: number; pct: number; hint: string }
      };
    }

    const todoTasks = allTaskBreakdowns.filter(t => (t.task.status || '').toUpperCase().includes('TO DO') || (t.task.status || '').toUpperCase() === 'TODO' || t.breakdown.todoDays > 0);
    const inProgTasks = allTaskBreakdowns.filter(t => (t.task.status || '').toUpperCase().includes('PROGRESS') || t.breakdown.inProgressDays > 0);
    const reviewTasks = allTaskBreakdowns.filter(t => (t.task.status || '').toUpperCase().includes('REVIEW') || t.breakdown.reviewDays > 0);
    const qaTasks = allTaskBreakdowns.filter(t => (t.task.status || '').toUpperCase().includes('UAT') || (t.task.status || '').toUpperCase().includes('QA') || t.breakdown.qaDays > 0);
    const blockedTasks = allTaskBreakdowns.filter(t => t.breakdown.blockedDays > 0);
    const doneTasks = allTaskBreakdowns.filter(t => isTaskCompleted(t.task));

    const todoAvg = todoTasks.length > 0 ? parseFloat((todoTasks.reduce((s, x) => s + x.breakdown.todoDays, 0) / todoTasks.length).toFixed(1)) : 0;
    const inProgAvg = inProgTasks.length > 0 ? parseFloat((inProgTasks.reduce((s, x) => s + x.breakdown.inProgressDays, 0) / inProgTasks.length).toFixed(1)) : 0;
    const reviewAvg = reviewTasks.length > 0 ? parseFloat((reviewTasks.reduce((s, x) => s + x.breakdown.reviewDays, 0) / reviewTasks.length).toFixed(1)) : 0;
    const qaAvg = qaTasks.length > 0 ? parseFloat((qaTasks.reduce((s, x) => s + x.breakdown.qaDays, 0) / qaTasks.length).toFixed(1)) : 0;
    const blockedAvg = blockedTasks.length > 0 ? parseFloat((blockedTasks.reduce((s, x) => s + x.breakdown.blockedDays, 0) / blockedTasks.length).toFixed(1)) : 0;
    const doneAvg = doneTasks.length > 0 ? parseFloat((doneTasks.reduce((s, x) => s + x.breakdown.totalCycleDays, 0) / doneTasks.length).toFixed(1)) : 0;

    const activeAvg = parseFloat((inProgAvg + reviewAvg + qaAvg).toFixed(1));
    const waitingAvg = parseFloat((todoAvg + blockedAvg).toFixed(1));
    const totalCycleAvg = parseFloat((activeAvg + waitingAvg).toFixed(1)) || 0.1;

    const flowEfficiency = Math.min(100, Math.round((activeAvg / (activeAvg + waitingAvg || 1)) * 100));

    // Find bottleneck stage (stage with largest non-zero average duration)
    const stages: { stage: CycleStage; avgDays: number; hint: string }[] = [
      { stage: 'To Do', avgDays: todoAvg, hint: 'Tasks linger in the backlog before work begins. Consider reducing WIP or starting pull triggers.' },
      { stage: 'In Progress', avgDays: inProgAvg, hint: 'Execution time is high. Consider slicing stories smaller or pairing on complex tasks.' },
      { stage: 'Review', avgDays: reviewAvg, hint: 'Pull requests / peer reviews take long to approve. Schedule daily review blocks.' },
      { stage: 'QA', avgDays: qaAvg, hint: 'UAT latency is high. Verify user acceptance testing workflows and sign-offs.' },
      { stage: 'Blocked', avgDays: blockedAvg, hint: 'External dependencies or blockers impede velocity. Escalate blockers proactively.' }
    ];

    stages.sort((a, b) => b.avgDays - a.avgDays);
    const dominant = stages[0];
    const pct = totalCycleAvg > 0 ? Math.round((dominant.avgDays / totalCycleAvg) * 100) : 0;

    return {
      todoAvg,
      inProgAvg,
      reviewAvg,
      qaAvg,
      blockedAvg,
      doneAvg,
      activeAvg,
      waitingAvg,
      totalCycleAvg,
      flowEfficiency,
      bottleneck: dominant.avgDays > 0 ? { ...dominant, pct } : null
    };
  }, [allTaskBreakdowns, completedBreakdowns]);

  // Sorted breakdowns for Task Breakdown Table (Active tasks first, then completed by cycle time)
  const displayTableBreakdowns = useMemo(() => {
    return [...allTaskBreakdowns].sort((a, b) => {
      const aDone = isTaskCompleted(a.task);
      const bDone = isTaskCompleted(b.task);
      if (!aDone && bDone) return -1;
      if (aDone && !bDone) return 1;
      return b.breakdown.totalCycleDays - a.breakdown.totalCycleDays;
    });
  }, [allTaskBreakdowns]);

  // Aging Work (7.3)
  const agingTasks = useMemo(() => {
    return identifyAgingTasks(tasks, effectiveExpectedDays, taskHistories);
  }, [tasks, effectiveExpectedDays, taskHistories]);

  const filteredAgingTasks = useMemo(() => {
    return agingTasks.filter(item => {
      if (agingFilter === 'INVESTIGATE') return item.requiresInvestigation;
      if (agingFilter === 'BLOCKED') return item.isBlocked;
      if (agingFilter === 'DEV') return item.currentStage === 'In Progress';
      if (agingFilter === 'REVIEW') return item.currentStage === 'Review';
      if (agingFilter === 'QA') return item.currentStage === 'QA';
      return true;
    });
  }, [agingTasks, agingFilter]);

  const agingSummary = useMemo(() => {
    const totalOpen = agingTasks.length;
    const requiringInvestigation = agingTasks.filter(t => t.requiresInvestigation).length;
    const blockedCount = agingTasks.filter(t => t.isBlocked).length;
    const avgAge = totalOpen > 0
      ? parseFloat((agingTasks.reduce((acc, t) => acc + t.daysOpen, 0) / totalOpen).toFixed(1))
      : 0;
    const maxAge = totalOpen > 0
      ? Math.max(...agingTasks.map(t => t.daysOpen))
      : 0;

    return {
      totalOpen,
      requiringInvestigation,
      blockedCount,
      avgAge,
      maxAge
    };
  }, [agingTasks]);

  // Trend data for Line Chart (Scrum sprint trend or Kanban weekly trend)
  const cycleTimeTrendData = useMemo(() => {
    if (isKanban) {
      const weeks: { label: string; start: number; end: number; times: number[] }[] = [];
      const now = new Date();
      for (let i = 5; i >= 0; i--) {
        const start = new Date(now);
        start.setDate(now.getDate() - (i + 1) * 7);
        const end = new Date(now);
        end.setDate(now.getDate() - i * 7);

        let label = `${i} wks ago`;
        if (i === 0) label = 'This Week';
        else if (i === 1) label = '1 wk ago';

        weeks.push({
          label,
          start: start.getTime(),
          end: end.getTime(),
          times: []
        });
      }

      completedBreakdowns.forEach(({ task, breakdown }) => {
        const completionTime = task.completedAt
          ? new Date(task.completedAt).getTime()
          : (task.updatedAt ? new Date(task.updatedAt).getTime() : 0);
        if (!completionTime) return;

        for (const w of weeks) {
          if (completionTime >= w.start && completionTime < w.end) {
            w.times.push(breakdown.totalCycleDays);
            break;
          }
        }
      });

      return weeks.map(w => {
        const avg = w.times.length > 0 ? w.times.reduce((a, b) => a + b, 0) / w.times.length : 0;
        return {
          name: w.label,
          value: parseFloat(avg.toFixed(1))
        };
      });
    } else {
      // Scrum sprints
      const completedSprints = sprints.filter(s => s.status?.toUpperCase() === 'COMPLETED').slice(-6);
      if (completedSprints.length === 0 && sprints.length > 0) {
        return sprints.slice(-5).map(s => {
          const sTasks = sprintTasksMap[s.id] || [];
          const done = sTasks.filter(isTaskCompleted);
          const times = done.map(t => {
            const b = computeTaskStageBreakdown(t, taskHistories[t.id]);
            return b.totalCycleDays;
          });
          const avg = times.length > 0 ? times.reduce((a, b) => a + b, 0) / times.length : 0;
          return { name: s.name, value: parseFloat(avg.toFixed(1)) };
        });
      }

      return completedSprints.map(s => {
        const sprintTasks = sprintTasksMap[s.id] || [];
        const doneTasks = sprintTasks.filter(isTaskCompleted);
        let avg = 0;
        if (doneTasks.length > 0) {
          const times = doneTasks.map(t => computeTaskStageBreakdown(t, taskHistories[t.id]).totalCycleDays);
          avg = times.reduce((a, b) => a + b, 0) / times.length;
        }
        return {
          name: s.name,
          value: parseFloat(avg.toFixed(1))
        };
      });
    }
  }, [isKanban, sprints, sprintTasksMap, completedBreakdowns, taskHistories]);

  // Distribution buckets (retained & polished)
  const cycleTimeDistribution = useMemo(() => {
    const buckets = {
      '0-1 Day': 0,
      '1-2 Days': 0,
      '2-3 Days': 0,
      '3-5 Days': 0,
      '5-8 Days': 0,
      '> 8 Days': 0
    };

    cycleTimes.forEach(d => {
      if (d <= 1) buckets['0-1 Day']++;
      else if (d <= 2) buckets['1-2 Days']++;
      else if (d <= 3) buckets['2-3 Days']++;
      else if (d <= 5) buckets['3-5 Days']++;
      else if (d <= 8) buckets['5-8 Days']++;
      else buckets['> 8 Days']++;
    });

    return Object.entries(buckets).map(([bucket, count]) => ({
      bucket,
      count
    }));
  }, [cycleTimes]);

  // Priority cycle time breakdown (High, Medium, Low)
  const priorityAnalytics = useMemo(() => {
    const priorityDefs: {
      key: string;
      label: string;
      color: string;
      bgColor: string;
      barColor: string;
    }[] = [
        { key: 'HIGH', label: 'High', color: '#5785E0', bgColor: 'bg-[#EFF3FD] text-[#5785E0] border-[#D1E7FC]', barColor: 'bg-[#5785E0]' },
        { key: 'MEDIUM', label: 'Medium', color: '#2F4EB8', bgColor: 'bg-[#EFF3FD] text-[#2F4EB8] border-[#D1E7FC]', barColor: 'bg-[#2F4EB8]' },
        { key: 'LOW', label: 'Low', color: '#2A262C', bgColor: 'bg-[#EFF3FD] text-[#2A262C] border-[#D1E7FC]', barColor: 'bg-[#2A262C]' }
      ];

    const map: Record<string, { days: number[]; tasks: Task[] }> = {
      HIGH: { days: [], tasks: [] },
      MEDIUM: { days: [], tasks: [] },
      LOW: { days: [], tasks: [] }
    };

    completedBreakdowns.forEach(({ task, breakdown }) => {
      const p = (task.priority || 'MEDIUM').toUpperCase();
      const norm = (p === 'CRITICAL' || p === 'URGENT' || p === 'HIGH') ? 'HIGH' : (p === 'LOW' ? 'LOW' : 'MEDIUM');
      map[norm].days.push(breakdown.totalCycleDays);
      map[norm].tasks.push(task);
    });

    const items = priorityDefs.map(def => {
      const list = map[def.key].days;
      const count = list.length;
      const sum = list.reduce((a, b) => a + b, 0);
      const avg = count > 0 ? parseFloat((sum / count).toFixed(1)) : 0;
      const sorted = [...list].sort((a, b) => a - b);
      const median = count > 0
        ? (count % 2 === 1 ? sorted[Math.floor(count / 2)] : parseFloat(((sorted[count / 2 - 1] + sorted[count / 2]) / 2).toFixed(1)))
        : 0;

      return {
        ...def,
        count,
        daysList: list,
        avgDays: avg,
        medianDays: median,
        tasks: map[def.key].tasks
      };
    });

    const maxAvg = Math.max(1, ...items.map(i => i.avgDays));

    return {
      items,
      maxAvg
    };
  }, [completedBreakdowns]);

  const renderStageTaskStatusBadge = (task: Task) => {
    if (isTaskCompleted(task)) return null;
    const upper = (task.status || '').toUpperCase();
    const cls = upper.includes('PROGRESS')
      ? 'bg-[#EFF3FD] text-[#2F4EB8] border-[#D1E7FC]'
      : upper.includes('REVIEW')
        ? 'bg-[#EFF3FD] text-[#5785E0] border-[#D1E7FC]'
        : upper.includes('UAT') || upper.includes('QA')
          ? 'bg-[#EFF3FD] text-[#A9C3F2] border-[#D1E7FC]'
          : 'bg-[#F8FAFE] text-[#69666D] border-[#E3E8F3]';
    return (
      <span className={`text-[9.5px] font-bold px-1.5 py-0.5 rounded-[4px] border shrink-0 ${cls}`}>
        {task.status || 'Active'}
      </span>
    );
  };

  return (
    <div className="space-y-6 sm:space-y-8 animate-in fade-in duration-300">



      {/* 7.1 SEPARATE WAITING TIME AND ACTIVE TIME */}
      <div className="bg-white p-[16px] sm:p-5 rounded-[9px] border border-[#E3E8F3] shadow-2xs space-y-5 sm:space-y-6 min-w-0">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-[#E3E8F3] pb-3">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h3 className="text-sm font-semibold text-[#2A262C]">Time Spent by Stage</h3>
              <span className="text-[10px] font-bold uppercase px-2 py-0.5 rounded-[4px] bg-[#EFF3FD] text-[#2F4EB8] border border-[#D1E7FC] whitespace-nowrap shrink-0">
                Stage Breakdown
              </span>
            </div>
            <p className="text-[11px] text-[#69666D] mt-0.5 font-normal leading-relaxed">
              Average duration tasks spend in each stage: To Do, In Progress, Review, UAT, and Done.
            </p>
          </div>
        </div>

        {/* 5 Stage Breakdown View */}
        <div className="grid grid-cols-2 lg:grid-cols-5 gap-2.5 sm:gap-3">
          {[
            {
              key: 'TODO' as const,
              title: '1. To Do Time',
              badge: 'Waiting',
              badgeCls: 'bg-[#F8FAFE] text-[#69666D] border-[#E3E8F3]',
              value: `${stageAggregates.todoAvg}d`,
              subtitle: `${stageAggregates.totalCycleAvg > 0 ? Math.round((stageAggregates.todoAvg / stageAggregates.totalCycleAvg) * 100) : 0}% of cycle`,
              barColor: 'bg-[#2F4EB8]',
              barWidth: `${Math.min(100, (stageAggregates.todoAvg / (stageAggregates.totalCycleAvg || 1)) * 100)}%`,
              footer: 'Queue / Ready to start',
              clickable: true
            },
            {
              key: 'IN_PROGRESS' as const,
              title: '2. In Progress',
              badge: 'Active',
              badgeCls: 'bg-[#EFF3FD] text-[#2F4EB8] border-[#D1E7FC]',
              value: `${stageAggregates.inProgAvg}d`,
              subtitle: `${stageAggregates.totalCycleAvg > 0 ? Math.round((stageAggregates.inProgAvg / stageAggregates.totalCycleAvg) * 100) : 0}% of cycle`,
              barColor: 'bg-[#2F4EB8]',
              barWidth: `${Math.min(100, (stageAggregates.inProgAvg / (stageAggregates.totalCycleAvg || 1)) * 100)}%`,
              footer: 'Active development',
              clickable: true
            },
            {
              key: 'REVIEW' as const,
              title: '3. Review Time',
              badge: 'Active',
              badgeCls: 'bg-[#EFF3FD] text-[#2F4EB8] border-[#D1E7FC]',
              value: `${stageAggregates.reviewAvg}d`,
              subtitle: `${stageAggregates.totalCycleAvg > 0 ? Math.round((stageAggregates.reviewAvg / stageAggregates.totalCycleAvg) * 100) : 0}% of cycle`,
              barColor: 'bg-[#5785E0]',
              barWidth: `${Math.min(100, (stageAggregates.reviewAvg / (stageAggregates.totalCycleAvg || 1)) * 100)}%`,
              footer: 'PR / Code approval',
              clickable: true
            },
            {
              key: 'UAT' as const,
              title: '4. UAT Time',
              badge: 'Active',
              badgeCls: 'bg-[#EFF3FD] text-[#2F4EB8] border-[#D1E7FC]',
              value: `${stageAggregates.qaAvg}d`,
              subtitle: `${stageAggregates.totalCycleAvg > 0 ? Math.round((stageAggregates.qaAvg / stageAggregates.totalCycleAvg) * 100) : 0}% of cycle`,
              barColor: 'bg-[#A9C3F2]',
              barWidth: `${Math.min(100, (stageAggregates.qaAvg / (stageAggregates.totalCycleAvg || 1)) * 100)}%`,
              footer: 'UAT / Testing',
              clickable: true
            },
            {
              key: 'DONE' as const,
              title: '5. Done',
              badge: 'Resolved',
              badgeCls: 'bg-[#EFF3FD] text-[#2F4EB8] border-[#D1E7FC]',
              value: String(completedBreakdowns.length),
              subtitle: 'Tasks delivered',
              barColor: 'bg-[#2A262C]',
              barWidth: '100%',
              footer: 'Target delivered',
              clickable: false,
              extraCls: 'col-span-2 lg:col-span-1'
            }
          ].map(card => {
            const isSelected = card.clickable && selectedStageCard === card.key;
            return (
              <div
                key={card.key}
                onClick={card.clickable ? () => setSelectedStageCard(prev => prev === card.key ? null : card.key) : undefined}
                className={`p-[12px] sm:p-3.5 rounded-[9px] border transition-all flex flex-col justify-between group select-none min-w-0 overflow-hidden ${card.extraCls || ''} ${card.clickable ? 'cursor-pointer' : ''
                  } ${isSelected
                    ? 'bg-white border-[#3E60DA] ring-2 ring-[#3E60DA]/20 shadow-md'
                    : `bg-white border-[#E3E8F3] ${card.clickable ? 'hover:border-[#3E60DA]' : ''} shadow-2xs`
                  }`}
              >
                <div>
                  <div className="flex flex-wrap items-center justify-between gap-1 mb-1.5">
                    <span className="text-[10px] sm:text-[11px] font-bold text-[#69666D] uppercase tracking-[0.5px] sm:tracking-[1.2px]">
                      {card.title}
                    </span>
                    <span className={`text-[9px] sm:text-[10px] font-bold px-1.5 py-0.5 rounded-[4px] border uppercase tracking-[0.5px] shrink-0 ${card.badgeCls}`}>
                      {card.badge}
                    </span>
                  </div>
                  <div className="text-[22px] sm:text-[26px] font-medium tracking-[-0.8px] text-[#2A262C] leading-none">
                    {card.value}
                  </div>
                  <p className="text-[11px] text-[#69666D] mt-1 font-normal leading-relaxed">
                    {card.subtitle}
                  </p>
                </div>
                <div className="mt-3">
                  <div className="h-1.5 w-full bg-[#EFF3FD] rounded-full overflow-hidden">
                    <div
                      className={`h-full rounded-full ${card.barColor}`}
                      style={{ width: card.barWidth }}
                    />
                  </div>
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-0.5 sm:gap-1 mt-2 pt-1 border-t border-[#E3E8F3] min-w-0">
                    <span className="text-[10.5px] sm:text-[11px] text-[#69666D] font-normal truncate min-w-0" title={card.footer}>
                      {card.footer}
                    </span>
                    {card.clickable && (
                      <span className="text-[11px] font-bold text-[#2F4EB8] hover:text-[#233D96] transition-colors whitespace-nowrap shrink-0">
                        View tasks &rarr;
                      </span>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* 7.2 TASK BREAKDOWN TABLE CARD */}
      <div className="bg-white p-[16px] sm:p-5 rounded-[9px] border border-[#E3E8F3] shadow-2xs space-y-4 min-w-0">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-[#E3E8F3] pb-3">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h3 className="text-sm font-semibold text-[#2A262C]">Task Breakdown Table</h3>
              <span className="text-[10px] font-bold uppercase px-2 py-0.5 rounded-[4px] bg-[#EFF3FD] text-[#2F4EB8] border border-[#D1E7FC] whitespace-nowrap shrink-0">
                {displayTableBreakdowns.length} Tasks
              </span>
            </div>
            <p className="text-[11px] text-[#69666D] mt-0.5 font-normal leading-relaxed">
              Detailed time breakdown per task across each stage and overall flow efficiency.
            </p>
          </div>
        </div>

        {/* Mobile Task Breakdown Cards */}
        <div className="md:hidden border border-[#E3E8F3] rounded-lg divide-y divide-[#E3E8F3] overflow-hidden">
          {displayTableBreakdowns.length === 0 ? (
            <div className="py-8 px-4 text-center text-xs text-[#69666D]">
              No tasks found in the active scope.
            </div>
          ) : (
            displayTableBreakdowns.slice(0, 25).map(({ task, breakdown }) => (
              <div
                key={task.id}
                onClick={() => onSelectTask?.(task.id)}
                className="p-[12px] bg-white hover:bg-[#F8FAFE] cursor-pointer transition-colors space-y-2"
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5 min-w-0">
                    <span className="font-mono font-bold text-xs text-[#2F4EB8] shrink-0">
                      {getTaskCode(task.id, task.project?.name || project?.name, task.projectSequence)}
                    </span>
                    {renderStageTaskStatusBadge(task)}
                  </div>
                  <span className="text-[11px] text-[#69666D] truncate">
                    {task.assignee?.name || 'Unassigned'}
                  </span>
                </div>

                <div className="text-xs font-semibold text-[#2A262C] line-clamp-2 [overflow-wrap:anywhere]">
                  {task.title}
                </div>

                <div className="grid grid-cols-3 gap-1.5 text-[10.5px] pt-0.5">
                  <div className="bg-[#F8FAFE] border border-[#E3E8F3] rounded px-2 py-1 text-center">
                    <span className="text-[#69666D] block text-[9.5px] uppercase font-bold">To Do</span>
                    <span className={breakdown.todoDays > 0 ? 'text-[#2F4EB8] font-bold' : 'text-[#2A262C] font-medium'}>{breakdown.todoDays}d</span>
                  </div>
                  <div className="bg-[#F8FAFE] border border-[#E3E8F3] rounded px-2 py-1 text-center">
                    <span className="text-[#69666D] block text-[9.5px] uppercase font-bold">In Prog</span>
                    <span className={breakdown.inProgressDays > 0 ? 'text-[#2F4EB8] font-bold' : 'text-[#2A262C] font-medium'}>{breakdown.inProgressDays}d</span>
                  </div>
                  <div className="bg-[#F8FAFE] border border-[#E3E8F3] rounded px-2 py-1 text-center">
                    <span className="text-[#69666D] block text-[9.5px] uppercase font-bold">Rev / UAT</span>
                    <span className="text-[#2A262C] font-medium">{breakdown.reviewDays}d / {breakdown.qaDays}d</span>
                  </div>
                </div>

                <div className="flex items-center justify-between text-[11px] pt-1 border-t border-[#E3E8F3]/70">
                  <span className="text-[#69666D]">
                    Cycle Time: <strong className="text-[#2A262C]">{breakdown.totalCycleDays}d</strong>
                  </span>
                  <span className="text-[#69666D]">
                    Flow Efficiency: <strong className={breakdown.flowEfficiency > 0 ? 'text-[#2F4EB8]' : 'text-[#2A262C]'}>{breakdown.flowEfficiency}%</strong>
                  </span>
                </div>
              </div>
            ))
          )}
        </div>

        {/* Table breakdown per task (Desktop) */}
        <div className="hidden md:block overflow-x-auto border border-[#E3E8F3] rounded-lg">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="bg-[#F8FAFE] border-b border-[#E3E8F3] text-[#69666D] font-bold uppercase tracking-wider text-[10px]">
                <th className="py-2.5 px-3">Task</th>
                <th className="py-2.5 px-3">Assignee</th>
                <th className="py-2.5 px-3 text-center">To Do</th>
                <th className="py-2.5 px-3 text-center">In Progress</th>
                <th className="py-2.5 px-3 text-center">Review</th>
                <th className="py-2.5 px-3 text-center">UAT</th>
                <th className="py-2.5 px-3 text-right">Cycle Time</th>
                <th className="py-2.5 px-3 text-center">Flow Efficiency</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E3E8F3] bg-white">
              {displayTableBreakdowns.length === 0 ? (
                <tr>
                  <td colSpan={9} className="py-8 text-center text-[#69666D]">
                    No tasks found in the active scope.
                  </td>
                </tr>
              ) : (
                displayTableBreakdowns.slice(0, 25).map(({ task, breakdown }) => (
                  <tr
                    key={task.id}
                    onClick={() => onSelectTask?.(task.id)}
                    className="hover:bg-[#F8FAFE] cursor-pointer transition-colors group"
                  >
                    <td className="py-2.5 px-3 font-medium text-[#2A262C]">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <span className="font-mono font-bold text-[#2F4EB8]">
                          {getTaskCode(task.id, task.project?.name || project?.name, task.projectSequence)}
                        </span>
                        <span className="truncate max-w-[180px] text-xs font-semibold text-[#2A262C]" title={task.title}>{task.title}</span>
                        {renderStageTaskStatusBadge(task)}
                      </div>
                    </td>
                    <td className="py-2.5 px-3 text-xs font-medium text-[#2A262C]">
                      {task.assignee?.name || 'Unassigned'}
                    </td>
                    <td className={`py-2.5 px-3 text-center text-xs font-medium ${breakdown.todoDays > 0 ? 'text-[#2F4EB8] font-bold' : 'text-[#2A262C]'}`}>{breakdown.todoDays}d</td>
                    <td className={`py-2.5 px-3 text-center text-xs font-medium ${breakdown.inProgressDays > 0 ? 'text-[#2F4EB8] font-bold' : 'text-[#2A262C]'}`}>{breakdown.inProgressDays}d</td>
                    <td className={`py-2.5 px-3 text-center text-xs text-[#2A262C]`}>{breakdown.reviewDays}d</td>
                    <td className="py-2.5 px-3 text-center text-xs text-[#2A262C]">{breakdown.qaDays}d</td>
                    <td className="py-2.5 px-3 text-right font-semibold text-xs text-[#2A262C]">
                      {breakdown.totalCycleDays}d
                    </td>
                    <td className={`py-2.5 px-3 text-center text-xs font-semibold ${breakdown.flowEfficiency > 0 ? 'text-[#2F4EB8]' : 'text-[#2A262C]'}`}>
                      {breakdown.flowEfficiency}%
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>


      {/* Bottom Row - Distribution & Breakdown */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 sm:gap-6">
    {/* Card 1: Cycle Time Distribution */}
    <div className="bg-white p-[16px] sm:p-5 rounded-[9px] border border-[#E3E8F3] shadow-2xs flex flex-col justify-between min-w-0">
      <div>
        <h3 className="text-sm font-semibold text-[#2A262C]">Cycle Time Distribution</h3>
        <p className="text-[11px] text-[#69666D] mt-0.5 font-normal leading-relaxed">Breakdown of task delivery speeds across duration buckets</p>
      </div>
      <div className="flex items-end justify-between gap-1 h-56 px-0 sm:px-2 pt-8 pb-2 overflow-x-auto">
        {cycleTimeDistribution.map((d, i) => {
          const maxCount = Math.max(...cycleTimeDistribution.map(x => x.count), 1);
          const barHeightPx = d.count > 0 ? Math.max(12, Math.round((d.count / maxCount) * 120)) : 2;
          return (
            <div key={i} className="flex-1 min-w-[44px] flex flex-col items-center gap-2 group justify-end">
              <span className="text-[11px] font-bold text-[#2A262C]">{d.count}</span>
              <div className="w-7 sm:w-8 h-32 flex items-end justify-center relative">
                <svg width="32" height="128" className="w-7 sm:w-8 h-32 overflow-visible">
                  <rect
                    x="2"
                    y={128 - barHeightPx}
                    width="28"
                    height={barHeightPx}
                    fill={d.count > 0 ? '#233D96' : '#EFF3FD'}
                    rx="2"
                    className="transition-all duration-300 hover:fill-[#2F4EB8]"
                  />
                </svg>
                <div className="absolute -top-10 left-1/2 -translate-x-1/2 bg-[#2A262C] text-white text-[9px] px-2 py-1 rounded opacity-0 group-hover:opacity-100 transition-opacity pointer-events-none whitespace-nowrap z-20">
                  {d.count} tasks in {d.bucket}
                </div>
              </div>
              <span className="text-[8.5px] sm:text-[9.5px] font-bold text-[#69666D] mt-2 whitespace-nowrap uppercase tracking-wider">{d.bucket}</span>
            </div>
          );
        })}
      </div>
    </div >

  {/* Card 2: Cycle Time by Priority */ }
  < div className = "bg-white p-[16px] sm:p-5 rounded-[9px] border border-[#E3E8F3] shadow-2xs flex flex-col justify-between min-w-0" >
      <div>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-sm font-semibold text-[#2A262C]">Cycle Time by Priority</h3>
          <span className="text-[10px] font-bold uppercase px-2 py-0.5 rounded-[4px] bg-[#EFF3FD] text-[#2F4EB8] border border-[#D1E7FC] whitespace-nowrap shrink-0">
            Priority Breakdown
          </span>
        </div>
        <p className="text-[11px] text-[#69666D] mt-0.5 font-normal leading-relaxed">Average turnaround comparison across task priority levels</p>
      </div>

      <div className="space-y-4 my-auto py-4">
        {priorityAnalytics.items.map(p => {
          const barPercent = priorityAnalytics.maxAvg > 0 && p.count > 0
            ? Math.min(100, Math.max(10, (p.avgDays / priorityAnalytics.maxAvg) * 100))
            : 0;

          return (
            <div key={p.key} className="space-y-1.5">
              <div className="flex items-center justify-between text-xs">
                <div className="flex items-center gap-2">
                  <span className="w-2 h-2 rounded-full" style={{ backgroundColor: p.color }} />
                  <span className="font-bold text-[#2A262C]">{p.label} Priority</span>
                  <span className="text-[10px] text-[#69666D] font-medium">
                    ({p.count} {p.count === 1 ? 'task' : 'tasks'})
                  </span>
                </div>
                <div className="flex items-center gap-2">
                  {p.count > 0 ? (
                    <span className="font-semibold text-[#2A262C] text-xs">
                      {p.avgDays}d avg
                    </span>
                  ) : (
                    <span className="text-[10px] text-[#69666D]">No resolved tasks</span>
                  )}
                </div>
              </div>

              {/* Comparison Bar */}
              <div className="h-1.5 w-full rounded-full overflow-hidden bg-[#EFF3FD]">
                <svg className="w-full h-1.5 rounded-full" style={{ height: '6px', display: 'block' }}>
                  <rect x="0" y="0" width="100%" height="6" fill="#EFF3FD" rx="3" />
                  {barPercent > 0 && (
                    <rect
                      x="0"
                      y="0"
                      width={`${barPercent}%`}
                      height="6"
                      fill={p.color}
                      rx="3"
                      className="transition-all duration-500"
                    />
                  )}
                </svg>
              </div>
            </div>
          );
        })}
      </div>

      <div className="pt-3 border-t border-[#E3E8F3] flex items-center justify-end text-[10px]">
        <span className="font-bold text-[#2F4EB8]">Higher urgency tasks should resolve fastest</span>
      </div>
    </div >
  </div >

  {/* Modal Dialog for clicked Stage Card */ }
{
  selectedStageCard && (
    <div
      className="fixed inset-0 z-50 bg-[#091E42]/60 backdrop-blur-xs flex items-center justify-center p-[12px] sm:p-4 animate-fadeIn"
      onClick={() => {
        setSelectedStageCard(null);
        setStageModalSearchQuery('');
      }}
    >
      <div
        className="bg-white rounded-[11px] border border-[#DFE1E6] shadow-2xl ring-1 ring-black/5 w-full max-w-lg overflow-hidden flex flex-col max-h-[85dvh] sm:max-h-[85vh] transition-all"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Modal Header */}
        <div className="flex items-center justify-between px-[16px] sm:px-6 py-[14px] sm:py-4 gap-2 border-b border-[#EBECF0] bg-[#FAFBFC]">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h3 className="text-base font-semibold text-[#2A262C]">
                {selectedStageCard === 'TODO' && '1. To Do Stage'}
                {selectedStageCard === 'IN_PROGRESS' && '2. In Progress Stage'}
                {selectedStageCard === 'REVIEW' && '3. Review Stage'}
                {selectedStageCard === 'UAT' && '4. UAT Stage'}
                {selectedStageCard === 'DONE' && '5. Delivered Tasks'}
              </h3>
              <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${selectedStageCard === 'TODO' ? 'bg-[#F1F0F2] text-[#4A464C] border border-[#E3E8F3]' :
                selectedStageCard === 'IN_PROGRESS' ? 'bg-[#EFF3FD] text-[#233D96] border border-[#D1E7FC]' :
                  selectedStageCard === 'REVIEW' ? 'bg-[#D1E7FC] text-[#1A2E75] border border-[#D1E7FC]' :
                    selectedStageCard === 'UAT' ? 'bg-[#A9C3F2] text-[#2A262C] border border-[#A9C3F2]' :
                      'bg-[#2A262C] text-white border border-[#2A262C]'
                }`}>
                Avg:{' '}
                {selectedStageCard === 'TODO' ? `${stageAggregates.todoAvg}d` :
                  selectedStageCard === 'IN_PROGRESS' ? `${stageAggregates.inProgAvg}d` :
                    selectedStageCard === 'REVIEW' ? `${stageAggregates.reviewAvg}d` :
                      selectedStageCard === 'UAT' ? `${stageAggregates.qaAvg}d` :
                        `${stageAggregates.totalCycleAvg}d`}
              </span>
            </div>
            <p className="text-[11px] text-[#5E6C84] mt-0.5">
              {selectedStageCard === 'TODO' && 'Days each task spent waiting in backlog before work began'}
              {selectedStageCard === 'IN_PROGRESS' && 'Days each task spent in active development'}
              {selectedStageCard === 'REVIEW' && 'Days each task spent in PR / code review'}
              {selectedStageCard === 'UAT' && 'Days each task spent in User Acceptance Testing'}
              {selectedStageCard === 'DONE' && 'All completed tasks delivered'}
            </p>
          </div>

          <button
            onClick={() => {
              setSelectedStageCard(null);
              setStageModalSearchQuery('');
            }}
            className="w-8 h-8 flex items-center justify-center rounded-lg text-[#5E6C84] hover:text-[#172B4D] hover:bg-[#EBECF0] text-sm font-bold transition-colors cursor-pointer"
            title="Close"
          >
            <X size={16} />
          </button>
        </div>

        {/* Modal Search Bar */}
        <div className="px-[14px] sm:px-5 py-2.5 border-b border-[#EBECF0] bg-[#FAFBFC]">
          <div className="relative flex items-center">
            <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-[#6B778C] pointer-events-none" />
            <input
              type="text"
              placeholder="Search by task key, title, or assignee..."
              value={stageModalSearchQuery}
              onChange={(e) => setStageModalSearchQuery(e.target.value)}
              className="w-full pl-9 pr-8 py-2 text-xs bg-white border border-[#DFE1E6] rounded-lg text-[#172B4D] placeholder-[#6B778C] focus:outline-none focus:border-[#1F6FEB] focus:ring-2 focus:ring-blue-100 transition-all"
              autoFocus
            />
            {stageModalSearchQuery && (
              <button
                type="button"
                onClick={() => setStageModalSearchQuery('')}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[#6B778C] hover:text-[#172B4D] p-1 rounded cursor-pointer"
                title="Clear search"
              >
                <X size={12} />
              </button>
            )}
          </div>
        </div>

        {/* Modal Body: Task List */}
        <div className="p-[12px] sm:p-4 overflow-y-auto divide-y divide-slate-100">
          {filteredStageBreakdowns.length === 0 ? (
            <div className="py-8 text-center text-xs text-[#5E6C84]">
              {stageModalSearchQuery ? (
                <div className="flex flex-col items-center gap-1.5">
                  <span>No tasks matching "{stageModalSearchQuery}"</span>
                  <button
                    type="button"
                    onClick={() => setStageModalSearchQuery('')}
                    className="text-[11px] font-bold text-[#1F6FEB] hover:underline cursor-pointer"
                  >
                    Clear search
                  </button>
                </div>
              ) : (
                'No tasks currently found in this stage.'
              )}
            </div>
          ) : (
            filteredStageBreakdowns.map(({ task, breakdown }) => {
              const stageDays =
                selectedStageCard === 'TODO' ? breakdown.todoDays :
                  selectedStageCard === 'IN_PROGRESS' ? breakdown.inProgressDays :
                    selectedStageCard === 'REVIEW' ? breakdown.reviewDays :
                      selectedStageCard === 'UAT' ? breakdown.qaDays :
                        breakdown.totalCycleDays;

              const isDone = isTaskCompleted(task);

              return (
                <div
                  key={task.id}
                  onClick={() => {
                    setSelectedStageCard(null);
                    setStageModalSearchQuery('');
                    onSelectTask?.(task.id);
                  }}
                  className="py-3 px-3 rounded-[9px] hover:bg-[#F4F5F7] transition-all cursor-pointer flex items-center justify-between group"
                >
                  <div className="flex items-center gap-3 min-w-0 pr-3">
                    <span className="font-mono font-bold text-xs text-[#1F6FEB] bg-blue-50 px-2 py-0.5 rounded border border-blue-100 shrink-0">
                      {getTaskCode(task.id, task.project?.name || project?.name, task.projectSequence)}
                    </span>
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <span className="text-xs font-semibold text-[#172B4D] truncate group-hover:text-[#1F6FEB] transition-colors" title={task.title}>
                          {task.title}
                        </span>
                        {isDone ? (
                          <span className="text-[9.5px] font-bold px-1.5 py-0.2 rounded border shrink-0 bg-[#2A262C] text-white border-[#2A262C]">
                            Done
                          </span>
                        ) : (
                          <span className={`text-[9.5px] font-bold px-1.5 py-0.2 rounded border shrink-0 ${(task.status || '').toUpperCase().includes('PROGRESS')
                            ? 'bg-[#EFF3FD] text-[#233D96] border-[#D1E7FC]'
                            : (task.status || '').toUpperCase().includes('REVIEW')
                              ? 'bg-[#D1E7FC] text-[#1A2E75] border-[#D1E7FC]'
                              : 'bg-[#F1F0F2] text-[#4A464C] border-[#E3E8F3]'
                            }`}>
                            {task.status || 'Active'}
                          </span>
                        )}
                      </div>
                      <span className="text-[11px] text-[#5E6C84]">
                        Assignee: {task.assignee?.name || 'Unassigned'}
                      </span>
                    </div>
                  </div>

                  <div className="shrink-0 text-right">
                    <span className={`inline-block px-3 py-1 rounded-lg font-semibold text-xs ${selectedStageCard === 'TODO' ? 'bg-[#F1F0F2] text-[#4A464C] border border-[#E3E8F3]' :
                      selectedStageCard === 'IN_PROGRESS' ? 'bg-[#EFF3FD] text-[#233D96] border border-[#D1E7FC]' :
                        selectedStageCard === 'REVIEW' ? 'bg-[#D1E7FC] text-[#1A2E75] border border-[#D1E7FC]' :
                          selectedStageCard === 'UAT' ? 'bg-[#A9C3F2] text-[#2A262C] border border-[#A9C3F2]' :
                            'bg-[#2A262C] text-white border border-[#2A262C]'
                      }`}>
                      {stageDays}d
                    </span>
                  </div>
                </div>
              );
            })
          )}
        </div>

        {/* Modal Footer */}
        <div className="px-[16px] sm:px-6 py-3 bg-[#FAFBFC] border-t border-slate-100 flex flex-wrap items-center justify-between gap-2 text-xs text-[#5E6C84]">
          <span>
            {stageModalSearchQuery
              ? `${filteredStageBreakdowns.length} of ${currentStageBreakdowns.length} tasks matching`
              : `${currentStageBreakdowns.length} ${currentStageBreakdowns.length === 1 ? 'task' : 'tasks'} ${selectedStageCard === 'IN_PROGRESS' ? 'in active development' :
                selectedStageCard === 'TODO' ? 'with backlog waiting time' :
                  selectedStageCard === 'DONE' ? 'delivered' : 'in stage'
              }`}
          </span>
          <button
            onClick={() => {
              setSelectedStageCard(null);
              setStageModalSearchQuery('');
            }}
            className="px-4 py-1.5 bg-[#2F4EB8] hover:bg-[#233D96] text-white font-bold rounded-lg text-xs transition-colors shadow-sm cursor-pointer"
          >
            Close
          </button>
        </div>
      </div>
    </div>
  )
}
    </div >
  );
};
