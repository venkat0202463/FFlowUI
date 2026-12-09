import { useState, useEffect, useMemo, useRef } from 'react';
import { useParams, Link, useLocation } from 'react-router-dom';
import {
  Clock,
  ChevronDown,
  ChevronUp,
  ChevronRight,
  Flame,
  Zap,
  Users,
  Activity,
  AlertCircle,
  TrendingUp,
  TrendingDown,
  Minus,
  Layers,
  FileText,
  Printer,
  AlertTriangle,
  CheckCircle,
  Info,
  HelpCircle,
  ShieldAlert,
  ArrowUpRight,
  ArrowDownRight,
  History,
  GitCommit,
  RefreshCw,
  Filter,
  Sparkles,
  Lightbulb,
  BarChart3,
  PieChart,
  ArrowRight,
  X,
  AreaChart,
  LayoutGrid,
  Table as TableIcon,
  Triangle,
  Calendar
} from 'lucide-react';
import api from '../services/api';
import burndownService from '../services/burndownService';
import type {
  Task,
  Sprint,
  User,
  Project,
  BurndownResponse,
  BurndownDailyPoint,
  SprintScopeChange,
  BurndownAlert,
  BurndownSummary
} from '../types';
import { getTaskCode } from '../services/projectUtils';
import { calculateKPIOverview, type KPICardData } from '../services/kpiCalculations';
import { KPIDrillDownModal } from '../components/KPIDrillDownModal';
import TaskDetailModal from '../components/TaskDetailModal';
import VelocityAnalyticsTab from '../components/VelocityAnalyticsTab';
import ResourceWorkloadAnalytics from '../components/ResourceWorkloadAnalytics';
import { CycleTimeIntelligenceTab } from '../components/CycleTimeIntelligenceTab';
import { CumulativeFlowIntelligenceTab } from '../components/CumulativeFlowIntelligenceTab';

const CREATED_VS_COMPLETED_CHART_OPTIONS = [
  {
    id: 'AREA',
    label: 'Area',
    icon: <AreaChart size={14} className="text-[#2F4EB8]" />
  },
  {
    id: 'LINE',
    label: 'Line',
    icon: <TrendingUp size={14} className="text-[#2F4EB8]" />
  },
  {
    id: 'BAR',
    label: 'Bar',
    icon: <BarChart3 size={14} className="text-[#2F4EB8]" />
  },
  {
    id: 'PIE',
    label: 'Pie',
    icon: <PieChart size={14} className="text-[#2F4EB8]" />
  },
  {
    id: 'DONUT',
    label: 'Donut',
    icon: (
      <svg className="w-3.5 h-3.5 text-[#2F4EB8]" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round">
        <circle cx="12" cy="12" r="7" strokeDasharray="34" strokeDashoffset="9" />
      </svg>
    )
  },
  {
    id: 'FUNNEL',
    label: 'Funnel',
    icon: <Filter size={14} className="text-[#2F4EB8]" />
  },
  {
    id: 'PYRAMID',
    label: 'Pyramid',
    icon: <Triangle size={14} className="text-[#2F4EB8]" />
  },
  {
    id: 'COUNT',
    label: 'Count',
    icon: <LayoutGrid size={14} className="text-[#69666D]" />
  },
  {
    id: 'TABLE',
    label: 'Table',
    icon: <TableIcon size={14} className="text-[#2F4EB8]" />
  }
] as const;

const DONUT_BAR_OPTIONS = [
  {
    id: 'DONUT',
    label: 'Donut',
    icon: (
      <svg className="w-3 h-3 text-[#2F4EB8]" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round">
        <circle cx="12" cy="12" r="7" strokeDasharray="34" strokeDashoffset="9" />
      </svg>
    )
  },
  {
    id: 'BAR',
    label: 'Bars',
    icon: <BarChart3 size={12} className="text-[#2F4EB8]" />
  }
] as const;

const Insights = () => {
  const { id: projectId } = useParams<{ id: string }>();
  const location = useLocation();
  const searchParams = new URLSearchParams(location.search);
  const initialTab = (searchParams.get('tab') as 'Burndown' | 'Velocity' | 'Workload' | 'Cycle Time' | 'Cumulative Flow' | 'Time Tracking') || 'Burndown';

  const [tasks, setTasks] = useState<Task[]>([]);
  const [sprints, setSprints] = useState<Sprint[]>([]);
  const [users, setUsers] = useState<User[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedSprintId, setSelectedSprintId] = useState<number | 'all'>('all');
  const [activeTab, setActiveTab] = useState<'Burndown' | 'Velocity' | 'Workload' | 'Cycle Time' | 'Cumulative Flow' | 'Time Tracking'>(initialTab);
  const [selectedMember, setSelectedMember] = useState<string>('all');
  const [isPrintingAll, setIsPrintingAll] = useState(false);
  const [isExportDropdownOpen, setIsExportDropdownOpen] = useState(false);
  const exportDropdownRef = useRef<HTMLDivElement>(null);

  // Close dropdown on click outside
  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (exportDropdownRef.current && !exportDropdownRef.current.contains(event.target as Node)) {
        setIsExportDropdownOpen(false);
      }
      if (chartTypeDropdownRef.current && !chartTypeDropdownRef.current.contains(event.target as Node)) {
        setIsChartTypeDropdownOpen(false);
      }
      if (taskStatusDropdownRef.current && !taskStatusDropdownRef.current.contains(event.target as Node)) {
        setIsTaskStatusDropdownOpen(false);
      }
      if (priorityDropdownRef.current && !priorityDropdownRef.current.contains(event.target as Node)) {
        setIsPriorityDropdownOpen(false);
      }
      if (typeDropdownRef.current && !typeDropdownRef.current.contains(event.target as Node)) {
        setIsTypeDropdownOpen(false);
      }
      if (effortChartDropdownRef.current && !effortChartDropdownRef.current.contains(event.target as Node)) {
        setIsEffortChartDropdownOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  // Drill-down Modal State
  const [selectedKPIForDrillDown, setSelectedKPIForDrillDown] = useState<KPICardData | null>(null);
  const [isKPIDrillDownOpen, setIsKPIDrillDownOpen] = useState(false);
  const [activeTaskIdForDetail, setActiveTaskIdForDetail] = useState<number | null>(null);
  const [isTaskDetailOpen, setIsTaskDetailOpen] = useState(false);

  // Update active tab if the URL search params change
  useEffect(() => {
    const tabFromUrl = searchParams.get('tab') as 'Burndown' | 'Velocity' | 'Workload' | 'Cycle Time' | 'Cumulative Flow' | 'Time Tracking';
    if (tabFromUrl) {
      setActiveTab(tabFromUrl);
    }
  }, [location.search]);
  const [sprintTasksMap, setSprintTasksMap] = useState<Record<number, Task[]>>({});
  const [project, setProject] = useState<Project | null>(null);

  // Burndown Analytics State
  const [burndownResponse, setBurndownResponse] = useState<BurndownResponse | null>(null);
  const [burndownLoading, setBurndownLoading] = useState(false);
  const [hoveredPointIndex, setHoveredPointIndex] = useState<number | null>(null);
  const [scopeFilter, setScopeFilter] = useState<'ALL' | 'ADDED' | 'ESTIMATION' | 'STATUS'>('ALL');
  const [alertFilter, setAlertFilter] = useState<'ALL' | 'CRITICAL' | 'WARNING' | 'INFO'>('ALL');
  const [showSciTooltip, setShowSciTooltip] = useState(false);
  const [showNetSciTooltip, setShowNetSciTooltip] = useState(false);
  const [createdVsCompletedMode, setCreatedVsCompletedMode] = useState<'AREA' | 'LINE' | 'BAR' | 'PIE' | 'DONUT' | 'FUNNEL' | 'PYRAMID' | 'COUNT' | 'TABLE'>('BAR');
  const [isChartTypeDropdownOpen, setIsChartTypeDropdownOpen] = useState(false);
  const chartTypeDropdownRef = useRef<HTMLDivElement>(null);
  const [createdVsCompletedTimeRange, setCreatedVsCompletedTimeRange] = useState<'SPRINT' | '14D' | '30D' | '60D' | 'ALL' | 'CUSTOM'>('SPRINT');
  const [createdVsCompletedStartDate, setCreatedVsCompletedStartDate] = useState<string>('');
  const [createdVsCompletedEndDate, setCreatedVsCompletedEndDate] = useState<string>('');
  const [showCreatedVsCompletedDatePicker, setShowCreatedVsCompletedDatePicker] = useState<boolean>(false);
  const [taskStatusChartMode, setTaskStatusChartMode] = useState<'AREA' | 'LINE' | 'BAR' | 'PIE' | 'DONUT' | 'FUNNEL' | 'PYRAMID' | 'COUNT' | 'TABLE'>('DONUT');
  const [isTaskStatusDropdownOpen, setIsTaskStatusDropdownOpen] = useState(false);
  const taskStatusDropdownRef = useRef<HTMLDivElement>(null);
  const [curveStyle, setCurveStyle] = useState<'SMOOTH' | 'LINEAR'>('SMOOTH');
  const [showAllSprints, setShowAllSprints] = useState(false);
  const [showAllScopeChanges, setShowAllScopeChanges] = useState(false);
  const [priorityViewMode, setPriorityViewMode] = useState<'DONUT' | 'BAR'>('DONUT');
  const [isPriorityDropdownOpen, setIsPriorityDropdownOpen] = useState(false);
  const priorityDropdownRef = useRef<HTMLDivElement>(null);
  const [typeViewMode, setTypeViewMode] = useState<'DONUT' | 'BAR'>('DONUT');
  const [isTypeDropdownOpen, setIsTypeDropdownOpen] = useState(false);
  const typeDropdownRef = useRef<HTMLDivElement>(null);
  const [priorityBarSubMode, setPriorityBarSubMode] = useState<'OVERALL' | 'SPRINT'>('OVERALL');
  const [typeBarSubMode, setTypeBarSubMode] = useState<'OVERALL' | 'SPRINT'>('OVERALL');
  const [hoveredPriorityBarIdx, setHoveredPriorityBarIdx] = useState<number | null>(null);
  const [hoveredTypeBarIdx, setHoveredTypeBarIdx] = useState<number | null>(null);
  const [hoveredEffortWeekIdx, setHoveredEffortWeekIdx] = useState<number | null>(null);
  const [effortChartMode, setEffortChartMode] = useState<'AREA' | 'LINE' | 'BAR' | 'PIE' | 'DONUT' | 'FUNNEL' | 'PYRAMID' | 'COUNT' | 'TABLE'>('BAR');
  const [isEffortChartDropdownOpen, setIsEffortChartDropdownOpen] = useState(false);
  const effortChartDropdownRef = useRef<HTMLDivElement>(null);
  const [effortTimeRange, setEffortTimeRange] = useState<'6W' | '8W' | '12W' | 'SPRINT' | 'CUSTOM'>('6W');
  const [effortStartDate, setEffortStartDate] = useState<string>('');
  const [effortEndDate, setEffortEndDate] = useState<string>('');
  const [showEffortDatePicker, setShowEffortDatePicker] = useState<boolean>(false);
  const [showAllWorkItems, setShowAllWorkItems] = useState(false);
  const [showAllTeamMembers, setShowAllTeamMembers] = useState(false);
  const [effortMetricFilters, setEffortMetricFilters] = useState<{
    estimated: boolean;
    logged: boolean;
    remaining: boolean;
  }>({
    estimated: true,
    logged: true,
    remaining: true
  });

  const fetchBurndownData = async (sprintId: number) => {
    setBurndownLoading(true);
    try {
      const data = await burndownService.getBurndown(sprintId);
      setBurndownResponse(data);
    } catch (err) {
      console.error('Failed to fetch burndown data:', err);
    } finally {
      setBurndownLoading(false);
    }
  };

  const fetchAllSprintsBurndown = async () => {
    if (!sprints || sprints.length === 0) {
      return;
    }

    setBurndownLoading(true);
    try {
      const results = await Promise.all(
        sprints.map(s => burndownService.getBurndown(s.id).catch(() => null))
      );
      const validResults = results.filter((r): r is BurndownResponse => r !== null && !!r.summary);

      if (validResults.length === 0) {
        return;
      }

      if (validResults.length === 1) {
        setBurndownResponse({
          ...validResults[0],
          summary: {
            ...validResults[0].summary,
            sprintName: `All Sprints (${validResults[0].summary.sprintName || 'Sprint 1'})`
          }
        });
        return;
      }

      // Aggregate multiple sprints
      const allScopeChanges = validResults.flatMap(r => r.scopeChanges || []);
      allScopeChanges.sort((a, b) => new Date(b.changedAt || 0).getTime() - new Date(a.changedAt || 0).getTime());

      const allAnomalies = validResults.flatMap(r => r.anomalies || []);

      const totalInitial = validResults.reduce((sum, r) => sum + (r.summary.initialCommitment || 0), 0);
      const totalCurrent = validResults.reduce((sum, r) => sum + (r.summary.currentScope || 0), 0);
      const totalAdded = validResults.reduce((sum, r) => sum + (r.summary.addedPoints || 0), 0);
      const totalRemoved = validResults.reduce((sum, r) => sum + (r.summary.removedPoints || 0), 0);
      const totalCompleted = validResults.reduce((sum, r) => sum + (r.summary.completedPoints || 0), 0);
      const totalRemaining = validResults.reduce((sum, r) => sum + (r.summary.remainingPoints || 0), 0);
      const avgSci = validResults.length > 0
        ? validResults.reduce((sum, r) => sum + (r.summary.scopeCreepIndex || 0), 0) / validResults.length
        : 0;
      const totalAlerts = validResults.reduce((sum, r) => sum + (r.summary.activeAlertsCount || 0), 0);

      const aggregatedSummary: BurndownSummary = {
        sprintId: 0,
        sprintName: 'All Sprints',
        status: 'ACTIVE',
        initialCommitment: totalInitial,
        currentScope: totalCurrent,
        addedPoints: totalAdded,
        removedPoints: totalRemoved,
        completedPoints: totalCompleted,
        remainingPoints: totalRemaining,
        scopeCreepIndex: parseFloat(avgSci.toFixed(1)),
        completionPercentage: totalCurrent > 0 ? (totalCompleted / totalCurrent) * 100 : 0,
        activeAlertsCount: totalAlerts
      };

      const aggregatedDailyPoints: BurndownDailyPoint[] = validResults.map((r, idx) => ({
        dayIndex: idx,
        date: r.summary.startDate || '',
        dayLabel: r.summary.sprintName || `Sprint ${idx + 1}`,
        idealRemaining: r.summary.initialCommitment || 0,
        actualRemaining: r.summary.remainingPoints || 0,
        originalCommitment: r.summary.initialCommitment || 0,
        currentScope: r.summary.currentScope || 0,
        completedPoints: r.summary.completedPoints || 0,
        addedPoints: r.summary.addedPoints || 0,
        removedPoints: r.summary.removedPoints || 0,
        dailyCreated: r.summary.currentScope || 0,
        dailyCompleted: r.summary.completedPoints || 0,
        events: []
      }));

      setBurndownResponse({
        summary: aggregatedSummary,
        dailyPoints: aggregatedDailyPoints,
        scopeChanges: allScopeChanges,
        anomalies: allAnomalies
      });
    } catch (err) {
      console.error('Failed to aggregate all sprints burndown:', err);
    } finally {
      setBurndownLoading(false);
    }
  };

  useEffect(() => {
    if (selectedSprintId && selectedSprintId !== 'all') {
      fetchBurndownData(Number(selectedSprintId));
    } else if (selectedSprintId === 'all') {
      fetchAllSprintsBurndown();
    }
  }, [selectedSprintId, sprints]);


  const exportCurrentPDF = () => {
    setIsPrintingAll(false);
    setTimeout(() => {
      window.print();
    }, 60);
  };

  const exportAllPDF = () => {
    setIsPrintingAll(true);
    setTimeout(() => {
      window.print();
      setTimeout(() => {
        setIsPrintingAll(false);
      }, 1500);
    }, 400);
  };

  useEffect(() => {
    fetchData();
    const interval = setInterval(() => {
      // Background refresh without showing global loader
      fetchData(true);
    }, 60000);
    return () => clearInterval(interval);
  }, [projectId]);

  const fetchData = async (background = false) => {
    if (!background) setLoading(true);
    try {
      let activeProjId = projectId ? Number(projectId) : null;
      if (!activeProjId) {
        const stored = localStorage.getItem('lastProjectId') || localStorage.getItem('currentProjectId');
        if (stored && !isNaN(Number(stored))) {
          activeProjId = Number(stored);
        }
      }

      if (!activeProjId) {
        const projsRes = await api.get('/projects');
        const projList: Project[] = projsRes.data || [];
        if (projList.length > 0) {
          activeProjId = projList[0].id;
        }
      }

      if (!activeProjId) {
        setLoading(false);
        return;
      }

      localStorage.setItem('lastProjectId', String(activeProjId));

      const [tasksRes, sprintsRes, usersRes, projectRes] = await Promise.all([
        api.get(`/tasks?projectId=${activeProjId}`),
        api.get(`/projects/${activeProjId}/sprints`),
        api.get(`/auth/users?projectId=${activeProjId}`),
        api.get(`/projects/${activeProjId}`)
      ]);

      const fetchedSprints: Sprint[] = sprintsRes.data || [];
      setSprints(fetchedSprints);
      setUsers(usersRes.data || []);
      setProject(projectRes.data || null);

      // Fetch tasks per sprint for accurate velocity data
      const nonPlanned = fetchedSprints.filter(s => s.status?.toUpperCase() !== 'PLANNED');
      const perSprintResults = await Promise.all(
        nonPlanned.map(s => api.get(`/tasks?sprintId=${s.id}`))
      );
      const newSprintTasksMap: Record<number, Task[]> = {};
      nonPlanned.forEach((s, idx) => {
        newSprintTasksMap[s.id] = perSprintResults[idx].data || [];
      });
      setSprintTasksMap(newSprintTasksMap);

      const activeSprint = fetchedSprints.find(s => s.status === 'ACTIVE');
      if (activeSprint) {
        setSelectedSprintId(activeSprint.id);
        setTasks(newSprintTasksMap[activeSprint.id] || []);
      } else {
        setTasks(tasksRes.data || []);
      }

      const isKanban = projectRes.data?.projectType?.toUpperCase() === 'KANBAN' || fetchedSprints.length === 0;
      if (isKanban && !searchParams.get('tab')) {
        setActiveTab('Cycle Time');
      }
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  const handleSprintChange = async (sprintId: number | 'all') => {
    setSelectedSprintId(sprintId);
    setLoading(true);
    try {
      const activeProjId = projectId || project?.id || localStorage.getItem('lastProjectId') || 1;
      if (sprintId === 'all') {
        const res = await api.get(`/tasks?projectId=${activeProjId}`);
        setTasks(res.data || []);
      } else {
        const res = await api.get(`/tasks?sprintId=${sprintId}`);
        setTasks(res.data || []);
      }
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  const currentSprint = useMemo(() =>
    sprints.find(s => s.id === selectedSprintId) || null
    , [sprints, selectedSprintId]);

  // Filter data by selected team member
  const displayTasks = useMemo(() => {
    if (selectedMember === 'all') return tasks;
    const target = selectedMember.trim().toLowerCase();
    return tasks.filter(t => {
      const a = t.assignee;
      const aName = typeof t.assignee === 'string' ? t.assignee : a?.name;
      const co = t.coAssignee;
      const coName = typeof t.coAssignee === 'string' ? t.coAssignee : co?.name;
      return (
        String(t.assigneeId) === selectedMember ||
        (a && String(a.id) === selectedMember) ||
        (aName && aName.trim().toLowerCase() === target) ||
        (a?.empId && a.empId.trim().toLowerCase() === target) ||
        (a?.email && a.email.trim().toLowerCase() === target) ||
        String(t.coAssigneeId) === selectedMember ||
        (co && String(co.id) === selectedMember) ||
        (coName && coName.trim().toLowerCase() === target) ||
        (co?.empId && co.empId.trim().toLowerCase() === target) ||
        (co?.email && co.email.trim().toLowerCase() === target)
      );
    });
  }, [tasks, selectedMember]);

  const displayUsers = useMemo(() => {
    if (selectedMember === 'all') return users;
    const target = selectedMember.trim().toLowerCase();
    const filtered = users.filter(u =>
      String(u.id) === selectedMember ||
      (u.name && u.name.trim().toLowerCase() === target) ||
      (u.empId && u.empId.trim().toLowerCase() === target) ||
      (u.email && u.email.trim().toLowerCase() === target)
    );
    return filtered.length > 0 ? filtered : users;
  }, [users, selectedMember]);

  const displaySprintTasksMap = useMemo(() => {
    if (selectedMember === 'all') return sprintTasksMap;
    const target = selectedMember.trim().toLowerCase();
    const map: Record<number, Task[]> = {};
    Object.entries(sprintTasksMap).forEach(([sprintId, sTasks]) => {
      map[Number(sprintId)] = (sTasks || []).filter(t => {
        const a = t.assignee;
        const aName = typeof t.assignee === 'string' ? t.assignee : a?.name;
        const co = t.coAssignee;
        const coName = typeof t.coAssignee === 'string' ? t.coAssignee : co?.name;
        return (
          String(t.assigneeId) === selectedMember ||
          (a && String(a.id) === selectedMember) ||
          (aName && aName.trim().toLowerCase() === target) ||
          (a?.empId && a.empId.trim().toLowerCase() === target) ||
          (a?.email && a.email.trim().toLowerCase() === target) ||
          String(t.coAssigneeId) === selectedMember ||
          (co && String(co.id) === selectedMember) ||
          (coName && coName.trim().toLowerCase() === target) ||
          (co?.empId && co.empId.trim().toLowerCase() === target) ||
          (co?.email && co.email.trim().toLowerCase() === target)
        );
      });
    });
    return map;
  }, [sprintTasksMap, selectedMember]);

  // Centralized 10 KPIs calculation
  const kpiOverview = useMemo(() => {
    return calculateKPIOverview(
      displayTasks,
      sprints,
      selectedSprintId,
      displayUsers,
      project,
      displaySprintTasksMap,
      burndownResponse?.summary,
      burndownResponse?.scopeChanges
    );
  }, [displayTasks, sprints, selectedSprintId, displayUsers, project, displaySprintTasksMap, burndownResponse]);

  const handleOpenKPIDrillDown = (kpi: KPICardData) => {
    setSelectedKPIForDrillDown(kpi);
    setIsKPIDrillDownOpen(true);
  };

  const handleSelectTaskFromDrillDown = (taskId: number) => {
    setActiveTaskIdForDetail(taskId);
    setIsTaskDetailOpen(true);
  };

  // Dynamic Stat Calculations (preserved for other legacy references)
  const stats = useMemo(() => {
    const totalPoints = displayTasks.reduce((sum, t) => sum + (t.storyPoints || 0), 0);
    const completedPoints = displayTasks.filter(t => t.status?.toUpperCase() === 'DONE' || t.status?.toUpperCase() === 'COMPLETED').reduce((sum, t) => sum + (t.storyPoints || 0), 0);
    const remainingPoints = totalPoints - completedPoints;
    const completionRate = totalPoints > 0 ? Math.round((completedPoints / totalPoints) * 100) : 0;

    // Scope change (tasks added in last 3 days)
    const scopeChange = displayTasks.filter(t => {
      if (!t.createdAt) return false;
      const created = new Date(t.createdAt);
      const threeDaysAgo = new Date();
      threeDaysAgo.setDate(threeDaysAgo.getDate() - 3);
      return created > threeDaysAgo;
    }).length;

    return {
      totalPoints,
      completedPoints,
      remainingPoints,
      scopeChange,
      completionRate
    };
  }, [displayTasks]);



  const priorityBreakdown = useMemo(() => {
    const counts = { HIGH: 0, MEDIUM: 0, LOW: 0 };
    displayTasks.forEach(t => {
      const p = (t.priority?.toUpperCase() || 'MEDIUM') as keyof typeof counts;
      if (counts[p] !== undefined) counts[p]++;
    });
    return counts;
  }, [displayTasks]);

  const typeSplit = useMemo(() => {
    const counts: Record<string, number> = {};
    displayTasks.forEach(t => {
      const type = t.issueType?.toUpperCase() || 'TASK';
      counts[type] = (counts[type] || 0) + 1;
    });
    return counts;
  }, [displayTasks]);

  const priorityTrendData = useMemo(() => {
    if (selectedSprintId === 'all' && sprints.length > 1) {
      return sprints.map(s => {
        const sTasks = displaySprintTasksMap[s.id] || displayTasks.filter(t => t.sprintId === s.id);
        const high = sTasks.filter(t => t.priority?.toUpperCase() === 'HIGH').length;
        const medium = sTasks.filter(t => t.priority?.toUpperCase() === 'MEDIUM').length;
        const low = sTasks.filter(t => t.priority?.toUpperCase() === 'LOW' || !t.priority).length;
        return {
          label: s.name.length > 8 ? `S${s.id}` : s.name,
          fullLabel: s.name,
          HIGH: high,
          MEDIUM: medium,
          LOW: low
        };
      });
    }

    const numPoints = 6;
    const sorted = [...displayTasks].sort((a, b) => {
      const ta = a.createdAt ? new Date(a.createdAt).getTime() : 0;
      const tb = b.createdAt ? new Date(b.createdAt).getTime() : 0;
      return ta - tb;
    });

    const totalHigh = sorted.filter(t => t.priority?.toUpperCase() === 'HIGH').length;
    const totalMedium = sorted.filter(t => t.priority?.toUpperCase() === 'MEDIUM').length;
    const totalLow = sorted.filter(t => t.priority?.toUpperCase() === 'LOW' || !t.priority).length;

    const points: { label: string; fullLabel: string; HIGH: number; MEDIUM: number; LOW: number }[] = [];
    for (let i = 0; i < numPoints; i++) {
      const step = (i + 1) / numPoints;
      points.push({
        label: `D${i + 1}`,
        fullLabel: `Day ${i + 1}`,
        HIGH: Math.round(totalHigh * step),
        MEDIUM: Math.round(totalMedium * step),
        LOW: Math.round(totalLow * step)
      });
    }
    return points;
  }, [displayTasks, sprints, displaySprintTasksMap, selectedSprintId]);

  const typeTrendData = useMemo(() => {
    const activeTypes = ['TASK', 'BUG', 'STORY', 'IMPROVEMENT', 'EPIC', 'FEATURE'];

    if (selectedSprintId === 'all' && sprints.length > 1) {
      return sprints.map(s => {
        const sTasks = displaySprintTasksMap[s.id] || displayTasks.filter(t => t.sprintId === s.id);
        const row: { label: string; fullLabel: string;[key: string]: any } = {
          label: s.name.length > 8 ? `S${s.id}` : s.name,
          fullLabel: s.name
        };
        activeTypes.forEach(typeKey => {
          row[typeKey] = sTasks.filter(t => (t.issueType?.toUpperCase() || 'TASK') === typeKey).length;
        });
        return row;
      });
    }

    const numPoints = 6;
    const sorted = [...displayTasks].sort((a, b) => {
      const ta = a.createdAt ? new Date(a.createdAt).getTime() : 0;
      const tb = b.createdAt ? new Date(b.createdAt).getTime() : 0;
      return ta - tb;
    });

    const typeTotals: Record<string, number> = {};
    activeTypes.forEach(typeKey => {
      typeTotals[typeKey] = sorted.filter(t => (t.issueType?.toUpperCase() || 'TASK') === typeKey).length;
    });

    const points: { label: string; fullLabel: string;[key: string]: any }[] = [];
    for (let i = 0; i < numPoints; i++) {
      const step = (i + 1) / numPoints;
      const row: { label: string; fullLabel: string;[key: string]: any } = {
        label: `D${i + 1}`,
        fullLabel: `Day ${i + 1}`
      };
      activeTypes.forEach(typeKey => {
        row[typeKey] = Math.round((typeTotals[typeKey] || 0) * step);
      });
      points.push(row);
    }
    return points;
  }, [displayTasks, sprints, displaySprintTasksMap, selectedSprintId]);

  const formatSecondsToHours = (seconds?: number) => {
    if (!seconds || seconds <= 0) return '0h';
    const hrs = seconds / 3600;
    if (hrs % 1 === 0) return `${hrs}h`;
    return `${hrs.toFixed(1)}h`;
  };

  const timeTrackingData = useMemo(() => {
    const userTimeMap: Record<string, { name: string; estimated: number; logged: number }> = {};

    displayUsers.forEach(u => {
      userTimeMap[u.empId || u.name] = { name: u.name, estimated: 0, logged: 0 };
    });

    let totalEstimatedSecs = 0;
    let totalLoggedSecs = 0;
    let totalRemainingSecs = 0;

    displayTasks.forEach(t => {
      const est = t.originalEstimateSeconds || 0;
      const spent = t.timeSpentSeconds || 0;
      const rem = t.remainingEstimateSeconds || 0;

      totalEstimatedSecs += est;
      totalLoggedSecs += spent;
      totalRemainingSecs += rem;

      const userName = t.assignee?.name || (typeof t.assignee === 'string' ? t.assignee : 'Unassigned');
      const userKey = t.assignee?.empId || userName;

      if (!userTimeMap[userKey]) {
        userTimeMap[userKey] = { name: userName, estimated: 0, logged: 0 };
      }
      userTimeMap[userKey].estimated += Math.round(est / 3600);
      userTimeMap[userKey].logged += Math.round(spent / 3600);
    });

    const chartData = Object.values(userTimeMap)
      .filter(d => d.estimated > 0 || d.logged > 0)
      .sort((a, b) => b.logged - a.logged || b.estimated - a.estimated);

    return {
      totalEstimatedHrs: Math.round(totalEstimatedSecs / 3600),
      totalLoggedHrs: Math.round(totalLoggedSecs / 3600),
      totalRemainingHrs: Math.round(Math.max(0, totalEstimatedSecs - totalLoggedSecs) / 3600),
      chartData,
      tasksWithTime: displayTasks.filter(t => (t.originalEstimateSeconds || 0) > 0 || (t.timeSpentSeconds || 0) > 0)
    };
  }, [displayTasks, displayUsers]);

  const sprintHistory = useMemo(() => {
    const activeOrCompleted = sprints.filter(s => s.status?.toUpperCase() !== 'PLANNED');
    return activeOrCompleted.map(s => {
      const sprintTasks = displaySprintTasksMap[s.id] || [];
      const pts = sprintTasks.reduce((sum, t) => sum + (t.storyPoints || 0), 0);
      const doneTasks = sprintTasks.filter(t => {
        const status = t.status?.toUpperCase();
        return status === 'DONE' || status === 'COMPLETED';
      });
      const donePts = doneTasks.reduce((sum, t) => sum + (t.storyPoints || 0), 0);
      return {
        name: s.name,
        points: pts,
        donePoints: donePts,
        status: s.status,
        startDate: s.startDate || 'N/A',
        endDate: s.endDate || 'N/A'
      };
    });
  }, [sprints, displaySprintTasksMap]);

  const burndownData = useMemo(() => {
    // If a specific team member is selected, calculate client-side burndown for their tasks
    if (selectedMember !== 'all') {
      const total = displayTasks.reduce((sum, t) => sum + (t.storyPoints || 0), 0);
      const doneTasks = displayTasks.filter(t => t.status?.toUpperCase() === 'DONE' || t.status?.toUpperCase() === 'COMPLETED');
      const doneTotal = doneTasks.reduce((sum, t) => sum + (t.storyPoints || 0), 0);

      if (currentSprint) {
        const start = new Date(currentSprint.startDate || new Date());
        const end = new Date(currentSprint.endDate || new Date());
        const totalDays = Math.ceil((end.getTime() - start.getTime()) / (1000 * 60 * 60 * 24)) || 10;
        const days = Array.from({ length: totalDays + 1 }, (_, i) => `D${i}`);
        const ideal = days.map((_, i) => Math.max(0, total - (total / totalDays) * i));
        const actual = new Array(totalDays + 1).fill(total);
        const doneTasksWithDate = displayTasks.filter(t => (t.status?.toUpperCase() === 'DONE' || t.status?.toUpperCase() === 'COMPLETED') && (t.updatedAt || t.createdAt));
        doneTasksWithDate.forEach(t => {
          const updateDate = new Date(t.updatedAt || t.createdAt!);
          const dayIndex = Math.floor((updateDate.getTime() - start.getTime()) / (1000 * 60 * 60 * 24));
          if (dayIndex >= 0 && dayIndex <= totalDays) {
            for (let i = dayIndex; i <= totalDays; i++) {
              actual[i] -= (t.storyPoints || 0);
            }
          }
        });
        const todayIndex = Math.floor((new Date().getTime() - start.getTime()) / (1000 * 60 * 60 * 24));
        const clippedActual = actual.map((v, i) => i <= todayIndex ? Math.max(0, v) : null);
        return { ideal, actual: clippedActual, days, totalPoints: total };
      }

      if (sprints.length > 0) {
        const days = sprints.map(s => s.name);
        const ideal = sprints.map((_, i) => Math.max(0, total - (total / Math.max(1, sprints.length)) * i));
        const actual = sprints.map(s => {
          const sTasks = displaySprintTasksMap[s.id] || displayTasks.filter(t => t.sprintId === s.id);
          const sTotal = sTasks.reduce((sum, t) => sum + (t.storyPoints || 0), 0);
          const sDone = sTasks.filter(t => t.status?.toUpperCase() === 'DONE' || t.status?.toUpperCase() === 'COMPLETED').reduce((sum, t) => sum + (t.storyPoints || 0), 0);
          return Math.max(0, sTotal - sDone);
        });
        return { ideal, actual, days, totalPoints: total };
      }

      return { ideal: [total], actual: [Math.max(0, total - doneTotal)], days: ['All Tasks'], totalPoints: total };
    }

    // Default: If backend burndown analytics is loaded, use it
    if (burndownResponse && burndownResponse.dailyPoints && burndownResponse.dailyPoints.length > 0) {
      const days = burndownResponse.dailyPoints.map(p => p.dayLabel);
      const ideal = burndownResponse.dailyPoints.map(p => p.idealRemaining);
      const actual = burndownResponse.dailyPoints.map(p => p.actualRemaining);
      const totalPoints = burndownResponse.summary?.currentScope || burndownResponse.summary?.initialCommitment || 0;
      return { ideal, actual, days, totalPoints };
    }

    // Fallback if no sprint selected or awaiting API response
    if (!currentSprint) {
      const total = displayTasks.reduce((sum, t) => sum + (t.storyPoints || 0), 0);
      const doneTasks = displayTasks.filter(t => t.status?.toUpperCase() === 'DONE' || t.status?.toUpperCase() === 'COMPLETED');
      const doneTotal = doneTasks.reduce((sum, t) => sum + (t.storyPoints || 0), 0);

      if (sprints.length > 0) {
        const days = sprints.map(s => s.name);
        const ideal = sprints.map((_, i) => Math.max(0, total - (total / Math.max(1, sprints.length)) * i));
        const actual = sprints.map(s => {
          const sTasks = displaySprintTasksMap[s.id] || displayTasks.filter(t => t.sprintId === s.id);
          const sTotal = sTasks.reduce((sum, t) => sum + (t.storyPoints || 0), 0);
          const sDone = sTasks.filter(t => t.status?.toUpperCase() === 'DONE' || t.status?.toUpperCase() === 'COMPLETED').reduce((sum, t) => sum + (t.storyPoints || 0), 0);
          return Math.max(0, sTotal - sDone);
        });
        return { ideal, actual, days, totalPoints: total };
      }

      return { ideal: [total], actual: [Math.max(0, total - doneTotal)], days: ['All Tasks'], totalPoints: total };
    }

    const start = new Date(currentSprint.startDate || new Date());
    const end = new Date(currentSprint.endDate || new Date());
    const totalDays = Math.ceil((end.getTime() - start.getTime()) / (1000 * 60 * 60 * 24)) || 10;

    const days = Array.from({ length: totalDays + 1 }, (_, i) => `D${i}`);
    const totalPoints = displayTasks.reduce((sum, t) => sum + (t.storyPoints || 0), 0);

    const ideal = days.map((_, i) => totalPoints - (totalPoints / totalDays) * i);

    // Calculate actual burn
    const actual = new Array(totalDays + 1).fill(totalPoints);
    const doneTasks = displayTasks.filter(t => (t.status?.toUpperCase() === 'DONE' || t.status?.toUpperCase() === 'COMPLETED') && (t.updatedAt || t.createdAt));

    doneTasks.forEach(t => {
      const updateDate = new Date(t.updatedAt || t.createdAt!);
      const dayIndex = Math.floor((updateDate.getTime() - start.getTime()) / (1000 * 60 * 60 * 24));
      if (dayIndex >= 0 && dayIndex <= totalDays) {
        for (let i = dayIndex; i <= totalDays; i++) {
          actual[i] -= (t.storyPoints || 0);
        }
      }
    });

    // Don't show future actual points
    const todayIndex = Math.floor((new Date().getTime() - start.getTime()) / (1000 * 60 * 60 * 24));
    const clippedActual = actual.map((v, i) => i <= todayIndex ? v : null);

    return { ideal, actual: clippedActual, days, totalPoints };
  }, [displayTasks, currentSprint, burndownResponse, selectedMember, sprints, displaySprintTasksMap]);

  const workloadData = useMemo(() => {
    return displayUsers.map(u => {
      const userTasks = displayTasks.filter(t =>
        (t.assigneeId === u.id) || (t.assignee?.id === u.id)
      );
      const completedTasks = userTasks.filter(t => t.status?.toUpperCase() === 'DONE' || t.status?.toUpperCase() === 'COMPLETED');
      const activeTasks = userTasks.filter(t => t.status?.toUpperCase() !== 'DONE' && t.status?.toUpperCase() !== 'COMPLETED');

      const completedPoints = completedTasks.reduce((sum, t) => sum + (t.storyPoints || 0), 0);
      const activePoints = activeTasks.reduce((sum, t) => sum + (t.storyPoints || 0), 0);
      const totalPoints = completedPoints + activePoints;

      return {
        name: u.name,
        completedPoints,
        activePoints,
        totalPoints,
        activeCount: activeTasks.length,
        completedCount: completedTasks.length,
        totalCount: userTasks.length
      };
    });
  }, [displayTasks, displayUsers]);

  const completedTasks = useMemo(() => {
    return displayTasks.filter(t => t.status?.toUpperCase() === 'DONE' || t.status?.toUpperCase() === 'COMPLETED');
  }, [displayTasks]);

  const taskCycleTimes = useMemo(() => {
    return completedTasks.map(t => {
      let days = 0;
      if (t.createdAt) {
        const created = new Date(t.createdAt).getTime();
        const end = t.completedAt ? new Date(t.completedAt).getTime() : (t.updatedAt ? new Date(t.updatedAt).getTime() : 0);
        if (end && end >= created) {
          const diff = (end - created) / (1000 * 60 * 60 * 24);
          days = Math.max(0.1, diff);
        } else {
          days = 0.1;
        }
      }
      return {
        task: t,
        days: parseFloat(days.toFixed(1))
      };
    });
  }, [completedTasks]);



  const cycleTimeTrendData = useMemo(() => {
    const isKanban = project?.projectType?.toUpperCase() === 'KANBAN' || sprints.length === 0;

    if (isKanban) {
      // Generate weekly trend for Kanban projects (last 6 weeks)
      const weeks: {
        label: string;
        start: number;
        end: number;
        times: number[];
      }[] = [];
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
          times: [] as number[]
        });
      }

      taskCycleTimes.forEach(({ task, days }) => {
        const completionTime = task.updatedAt ? new Date(task.updatedAt).getTime() : (task.createdAt ? new Date(task.createdAt).getTime() : 0);
        if (!completionTime) return;

        for (const w of weeks) {
          if (completionTime >= w.start && completionTime < w.end) {
            w.times.push(days);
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
      // Scrum project: Sprint-based trend (only completed sprints)
      const completedSprints = sprints.filter(s => s.status?.toUpperCase() === 'COMPLETED').slice(-6);

      if (completedSprints.length === 0) {
        return [];
      }

      return completedSprints.map((s) => {
        const sprintTasks = displaySprintTasksMap[s.id] || [];
        const doneTasks = sprintTasks.filter(t => t.status?.toUpperCase() === 'DONE' || t.status?.toUpperCase() === 'COMPLETED');

        let avg = 0;
        if (doneTasks.length > 0) {
          const times = doneTasks.map(t => {
            let days = 0.1;
            if (t.createdAt) {
              const created = new Date(t.createdAt).getTime();
              const end = t.completedAt ? new Date(t.completedAt).getTime() : (t.updatedAt ? new Date(t.updatedAt).getTime() : 0);
              if (end && end >= created) {
                days = Math.max(0.1, (end - created) / (1000 * 60 * 60 * 24));
              }
            }
            return days;
          });
          avg = times.reduce((a, b) => a + b, 0) / times.length;
        }

        return {
          name: s.name,
          value: parseFloat(avg.toFixed(1))
        };
      });
    }
  }, [project, sprints, displaySprintTasksMap, taskCycleTimes]);

  const cycleTimeDistribution = useMemo(() => {
    const buckets = {
      '0-1 Day': 0,
      '1-2 Days': 0,
      '2-3 Days': 0,
      '3-5 Days': 0,
      '5-8 Days': 0,
      '> 8 Days': 0
    };

    taskCycleTimes.forEach(t => {
      const d = t.days;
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
  }, [taskCycleTimes]);

  const cycleTimeBreakdown = useMemo(() => {
    const buckets = {
      '0-2 Days': 0,
      '2-5 Days': 0,
      '5-8 Days': 0,
      '> 8 Days': 0
    };

    taskCycleTimes.forEach(t => {
      const d = t.days;
      if (d <= 2) buckets['0-2 Days']++;
      else if (d <= 5) buckets['2-5 Days']++;
      else if (d <= 8) buckets['5-8 Days']++;
      else buckets['> 8 Days']++;
    });

    const total = Object.values(buckets).reduce((a, b) => a + b, 0);

    return {
      total,
      segments: [
        { label: '0-2 Days', count: buckets['0-2 Days'], color: '#36B37E', pct: total > 0 ? Math.round((buckets['0-2 Days'] / total) * 100) : 0 },
        { label: '2-5 Days', count: buckets['2-5 Days'], color: '#1F6FEB', pct: total > 0 ? Math.round((buckets['2-5 Days'] / total) * 100) : 0 },
        { label: '5-8 Days', count: buckets['5-8 Days'], color: '#FFAB00', pct: total > 0 ? Math.round((buckets['5-8 Days'] / total) * 100) : 0 },
        { label: '> 8 Days', count: buckets['> 8 Days'], color: '#FF5630', pct: total > 0 ? Math.round((buckets['> 8 Days'] / total) * 100) : 0 }
      ]
    };
  }, [taskCycleTimes]);

  if (loading) return (
    <div className="flex flex-col items-center justify-center h-full space-y-4">
      <div className="w-12 h-12 border-4 border-[#1F6FEB] border-t-transparent rounded-full animate-spin"></div>
      <p className="text-sm font-bold text-[#5E6C84] uppercase tracking-widest animate-pulse">Compiling Analytics...</p>
    </div>
  );

  // --- TAB RENDER HELPERS ---
  const renderBurndownContent = () => {
    const summary: BurndownSummary = (selectedMember !== 'all' || !burndownResponse?.summary) ? {
      sprintId: typeof selectedSprintId === 'number' ? selectedSprintId : 0,
      sprintName: currentSprint?.name || 'Current Sprint',
      status: currentSprint?.status || 'ACTIVE',
      startDate: currentSprint?.startDate,
      endDate: currentSprint?.endDate,
      initialCommitment: stats.totalPoints,
      currentScope: stats.totalPoints,
      addedPoints: 0,
      removedPoints: 0,
      completedPoints: stats.completedPoints,
      remainingPoints: stats.remainingPoints,
      scopeCreepIndex: 0.0,
      completionPercentage: stats.completionRate,
      activeAlertsCount: 0
    } : burndownResponse.summary;

    const rawDailyPoints: BurndownDailyPoint[] = (selectedMember === 'all' && burndownResponse?.dailyPoints && burndownResponse.dailyPoints.length > 0)
      ? burndownResponse.dailyPoints
      : burndownData.days.map((dayLabel, idx) => ({
        dayIndex: idx,
        date: '',
        dayLabel,
        idealRemaining: burndownData.ideal[idx] ?? 0,
        actualRemaining: burndownData.actual[idx] ?? null,
        originalCommitment: summary.initialCommitment,
        currentScope: summary.currentScope,
        completedPoints: Math.max(0, summary.currentScope - (burndownData.actual[idx] ?? summary.currentScope)),
        addedPoints: 0,
        removedPoints: 0,
        dailyCreated: 0,
        dailyCompleted: idx === 0 ? 0 : Math.max(0, (burndownData.actual[idx - 1] ?? summary.currentScope) - (burndownData.actual[idx] ?? summary.currentScope)),
        events: []
      }));

    // Explicit day-by-day calculations for exact created vs completed story points
    const baseDailyPoints = rawDailyPoints.map((d, i) => {
      const prevD = i > 0 ? rawDailyPoints[i - 1] : null;

      // Exact story points created on this day (tracks added scope / tasks created)
      const createdDaily = (d.dailyCreated !== undefined && d.dailyCreated !== null)
        ? d.dailyCreated
        : (d.addedPoints !== undefined && d.removedPoints !== undefined
          ? Math.max(0, (d.addedPoints || 0) - (d.removedPoints || 0))
          : (d.addedPoints > 0
            ? d.addedPoints
            : (i > 0 && prevD ? Math.max(0, (d.currentScope || 0) - (prevD.currentScope || 0)) : 0)));

      // Exact story points completed on this day
      const completedDaily = (d.dailyCompleted !== undefined && d.dailyCompleted !== null)
        ? d.dailyCompleted
        : (prevD && prevD.completedPoints !== null
          ? Math.max(0, (d.completedPoints ?? 0) - (prevD.completedPoints ?? 0))
          : (d.completedPoints ?? 0));

      const cumulativeScope = d.currentScope || summary.currentScope;
      const cumulativeCompleted = d.completedPoints ?? 0;

      // Active value plotted on the chart: exact story points created and completed on each day
      const createdVal = createdDaily;
      const completedVal = completedDaily;

      return {
        ...d,
        createdDaily,
        completedDaily,
        cumulativeScope,
        cumulativeCompleted,
        createdVal,
        completedVal
      };
    });

    // Handle timeframe filtering & before dates for Story Points: Created vs Completed
    const basePointsByDate = new Map<string, typeof baseDailyPoints[0]>();
    baseDailyPoints.forEach(p => {
      if (p.date) {
        basePointsByDate.set(p.date, p);
      }
    });

    let dailyPointsData = baseDailyPoints;

    if (createdVsCompletedTimeRange !== 'SPRINT') {
      const now = new Date();
      let rangeStart: Date;
      let rangeEnd: Date = new Date(now);

      if (createdVsCompletedTimeRange === '14D') {
        rangeStart = new Date(now.getTime() - 14 * 86400000);
      } else if (createdVsCompletedTimeRange === '30D') {
        rangeStart = new Date(now.getTime() - 30 * 86400000);
      } else if (createdVsCompletedTimeRange === '60D') {
        rangeStart = new Date(now.getTime() - 60 * 86400000);
      } else if (createdVsCompletedTimeRange === 'ALL') {
        const taskDates = tasks
          .map(t => t.createdAt ? new Date(t.createdAt).getTime() : 0)
          .filter(Boolean);
        const minDate = taskDates.length > 0
          ? Math.min(...taskDates)
          : (currentSprint?.startDate ? new Date(currentSprint.startDate).getTime() : now.getTime() - 30 * 86400000);
        rangeStart = new Date(minDate);
      } else if (createdVsCompletedTimeRange === 'CUSTOM' && createdVsCompletedStartDate) {
        const parts = createdVsCompletedStartDate.split('-').map(Number);
        rangeStart = new Date(parts[0], parts[1] - 1, parts[2], 0, 0, 0, 0);
        if (createdVsCompletedEndDate) {
          const endParts = createdVsCompletedEndDate.split('-').map(Number);
          rangeEnd = new Date(endParts[0], endParts[1] - 1, endParts[2], 23, 59, 59, 999);
        }
      } else {
        rangeStart = new Date(now.getTime() - 14 * 86400000);
      }

      rangeStart.setHours(0, 0, 0, 0);
      rangeEnd.setHours(23, 59, 59, 999);

      const computedRangePoints: typeof baseDailyPoints = [];
      let cursor = new Date(rangeStart);
      let dayIdx = 0;
      const sprintStartMs = currentSprint?.startDate ? new Date(currentSprint.startDate).getTime() : rangeStart.getTime();

      while (cursor <= rangeEnd && dayIdx < 250) {
        const y = cursor.getFullYear();
        const m = String(cursor.getMonth() + 1).padStart(2, '0');
        const day = String(cursor.getDate()).padStart(2, '0');
        const iso = `${y}-${m}-${day}`;

        if (basePointsByDate.has(iso)) {
          const existing = basePointsByDate.get(iso)!;
          computedRangePoints.push({
            ...existing,
            dayIndex: dayIdx
          });
        } else {
          // Historical before days - compute task creation & completions for this date
          let createdDaily = 0;
          let completedDaily = 0;

          tasks.forEach(t => {
            const sp = t.storyPoints || 0;
            if (t.createdAt && t.createdAt.startsWith(iso)) {
              createdDaily += sp;
            }
            const isDone = (t.status || '').toUpperCase() === 'DONE' || (t.status || '').toUpperCase() === 'COMPLETED';
            const completedDateStr = t.completedAt || (isDone ? t.updatedAt : null);
            if (isDone && completedDateStr && completedDateStr.startsWith(iso)) {
              completedDaily += sp;
            }
          });

          const diffDays = Math.round((cursor.getTime() - sprintStartMs) / 86400000);
          const dayLabel = `D${diffDays}`;

          computedRangePoints.push({
            dayIndex: dayIdx,
            date: iso,
            dayLabel,
            idealRemaining: 0,
            actualRemaining: null,
            originalCommitment: summary.initialCommitment,
            currentScope: summary.currentScope,
            completedPoints: completedDaily,
            addedPoints: createdDaily,
            removedPoints: 0,
            dailyCreated: createdDaily,
            dailyCompleted: completedDaily,
            createdDaily,
            completedDaily,
            events: [],
            cumulativeScope: summary.currentScope,
            cumulativeCompleted: completedDaily,
            createdVal: createdDaily,
            completedVal: completedDaily
          });
        }

        cursor = new Date(cursor.getTime() + 86400000);
        dayIdx++;
      }

      if (computedRangePoints.length > 0) {
        dailyPointsData = computedRangePoints;
      }
    }

    const activeCreatedSum = dailyPointsData.reduce((sum, p) => sum + (p.createdVal || 0), 0);
    const activeCompletedSum = dailyPointsData.reduce((sum, p) => sum + (p.completedVal || 0), 0);
    const activeRemaining = Math.max(0, activeCreatedSum - activeCompletedSum);
    const activeCompletionRate = activeCreatedSum > 0 ? Math.round((activeCompletedSum / activeCreatedSum) * 100) : 0;

    const maxVal = Math.max(
      summary.currentScope || 0,
      summary.initialCommitment || 0,
      ...dailyPointsData.map(p => Math.max(
        p.createdVal || 0,
        p.completedVal || 0
      )),
      5
    );

    const chartLeft = 55;
    const chartRight = 815;
    const chartTop = 24;
    const chartBottom = 180;
    const chartWidth = chartRight - chartLeft;
    const chartHeight = chartBottom - chartTop;

    const numDays = Math.max(1, dailyPointsData.length - 1);
    const getY = (val: number | null | undefined) => {
      if (val === null || val === undefined) return chartBottom;
      return chartBottom - ((val / (maxVal || 1)) * chartHeight);
    };
    const getX = (idx: number) => {
      return chartLeft + (idx / numDays) * chartWidth;
    };

    // Smooth curve generator with monotonic bounds (no negative dips below baseline or overshooting ceilings)
    const getCurvedPath = (pts: { x: number; y: number }[]): string => {
      const validPts = pts.filter(p => p && !isNaN(p.x) && !isNaN(p.y));
      if (validPts.length === 0) return '';
      if (validPts.length === 1) return `M ${validPts[0].x.toFixed(1)} ${validPts[0].y.toFixed(1)}`;
      let path = `M ${validPts[0].x.toFixed(1)} ${validPts[0].y.toFixed(1)}`;
      for (let i = 0; i < validPts.length - 1; i++) {
        const p0 = validPts[i === 0 ? 0 : i - 1] || validPts[0];
        const p1 = validPts[i] || validPts[0];
        const p2 = validPts[i + 1] || validPts[0];
        const p3 = (i + 2 < validPts.length ? validPts[i + 2] : p2) || p2;

        // If consecutive points have identical or near-identical Y, keep completely flat
        if (Math.abs(p1.y - p2.y) < 0.5) {
          path += ` L ${p2.x.toFixed(1)} ${p2.y.toFixed(1)}`;
          continue;
        }

        const minY = Math.min(p1.y, p2.y);
        const maxY = Math.max(p1.y, p2.y);

        let cp1x = p1.x + (p2.x - p0.x) / 6;
        let cp1y = p1.y + (p2.y - p0.y) / 6;
        let cp2x = p2.x - (p3.x - p1.x) / 6;
        let cp2y = p2.y - (p3.y - p1.y) / 6;

        // Clamp control points strictly between p1 and p2 and within chart bounds
        cp1y = Math.max(Math.max(minY, chartTop), Math.min(Math.min(maxY, chartBottom), cp1y));
        cp2y = Math.max(Math.max(minY, chartTop), Math.min(Math.min(maxY, chartBottom), cp2y));

        path += ` C ${cp1x.toFixed(1)} ${cp1y.toFixed(1)}, ${cp2x.toFixed(1)} ${cp2y.toFixed(1)}, ${p2.x.toFixed(1)} ${p2.y.toFixed(1)}`;
      }
      return path;
    };

    const getLinearPath = (pts: { x: number; y: number }[]): string => {
      const validPts = pts.filter(p => p && !isNaN(p.x) && !isNaN(p.y));
      if (validPts.length === 0) return '';
      return validPts.map((p, i) => `${i === 0 ? 'M' : 'L'} ${p.x.toFixed(1)} ${p.y.toFixed(1)}`).join(' ');
    };

    const getAreaPath = (pts: { x: number; y: number }[], baseY: number, isSmooth: boolean): string => {
      const validPts = pts.filter(p => p && !isNaN(p.x) && !isNaN(p.y));
      if (validPts.length === 0) return '';
      const line = isSmooth ? getCurvedPath(validPts) : getLinearPath(validPts);
      if (!line) return '';
      const first = validPts[0];
      const last = validPts[validPts.length - 1];
      if (!first || !last) return '';
      return `${line} L ${last.x.toFixed(1)} ${baseY} L ${first.x.toFixed(1)} ${baseY} Z`;
    };

    // Calculate ticks for Y axis
    let ticks: number[] = [];
    if (maxVal === 0) {
      ticks = [0, 1, 2, 3, 4, 5];
    } else if (maxVal <= 5) {
      for (let i = 0; i <= maxVal; i++) ticks.push(i);
    } else {
      const step = Math.ceil(maxVal / 4);
      for (let i = 0; i <= 4; i++) {
        const val = Math.min(maxVal, i * step);
        if (!ticks.includes(val)) ticks.push(val);
      }
    }

    // Today marker position (exact date matching with local timezone support and fallback)
    const localNow = new Date();
    const pad = (n: number) => String(n).padStart(2, '0');
    const localTodayStr = `${localNow.getFullYear()}-${pad(localNow.getMonth() + 1)}-${pad(localNow.getDate())}`;
    const isoTodayStr = localNow.toISOString().split('T')[0];

    let todayIndex = dailyPointsData.findIndex(p => p.date === localTodayStr || p.date === isoTodayStr);
    if (todayIndex === -1) {
      todayIndex = dailyPointsData.findIndex(p => {
        if (!p.date) return false;
        return p.date.endsWith(`${pad(localNow.getMonth() + 1)}-${pad(localNow.getDate())}`);
      });
    }
    if (todayIndex === -1 && currentSprint?.startDate) {
      const startD = new Date(currentSprint.startDate);
      const diff = Math.floor((localNow.getTime() - startD.getTime()) / (1000 * 60 * 60 * 24));
      if (diff >= 0 && diff < dailyPointsData.length) {
        todayIndex = diff;
      }
    }

    const scopeChanges = burndownResponse?.scopeChanges || [];
    const filteredScopeChanges = scopeChanges.filter(c => {
      if (scopeFilter === 'ALL') return true;
      if (scopeFilter === 'ADDED') return c.changeType === 'TASK_ADDED';
      if (scopeFilter === 'ESTIMATION') return c.changeType === 'POINTS_INCREASED' || c.changeType === 'POINTS_DECREASED';
      if (scopeFilter === 'STATUS') return c.changeType === 'TASK_COMPLETED' || c.changeType === 'TASK_REOPENED';
      return true;
    });
    const hasMoreThan5ScopeChanges = filteredScopeChanges.length > 5;
    const displayedScopeChanges = showAllScopeChanges
      ? filteredScopeChanges
      : filteredScopeChanges.slice(0, 5);

    const anomalies = burndownResponse?.anomalies || [];
    const filteredAnomalies = anomalies.filter(a => {
      if (alertFilter === 'ALL') return true;
      return a.severity?.toUpperCase() === alertFilter;
    });

    // Recorded points & pace status
    const recordedPoints = dailyPointsData.filter(p => p.actualRemaining !== null);
    const lastRecorded = recordedPoints[recordedPoints.length - 1];
    const isBehind = lastRecorded && lastRecorded.actualRemaining !== null && lastRecorded.idealRemaining !== null
      ? (lastRecorded.actualRemaining > lastRecorded.idealRemaining)
      : false;

    const isSmooth = curveStyle === 'SMOOTH';

    // 1. STORY POINTS CREATED (Scope / Created Work across timeline)
    const createdPointsList = dailyPointsData.map(p => ({
      x: getX(p.dayIndex),
      y: getY(p.createdVal),
      val: p.createdVal,
      dailyVal: p.createdDaily,
      cumulativeVal: p.cumulativeScope,
      dayIndex: p.dayIndex
    }));
    const createdPathStr = isSmooth ? getCurvedPath(createdPointsList) : getLinearPath(createdPointsList);
    const createdAreaStr = getAreaPath(createdPointsList, chartBottom, isSmooth);

    // 2. STORY POINTS COMPLETED (Completed Work across timeline)
    const activeRecorded = dailyPointsData.filter(p => p.actualRemaining !== null || p.dayIndex <= (todayIndex >= 0 ? todayIndex : dailyPointsData.length - 1));
    const completedPointsList = (activeRecorded.length > 0 ? activeRecorded : dailyPointsData).map(p => ({
      x: getX(p.dayIndex),
      y: getY(p.completedVal),
      val: p.completedVal,
      dailyVal: p.completedDaily,
      cumulativeVal: p.cumulativeCompleted,
      dayIndex: p.dayIndex
    }));
    const completedPathStr = isSmooth ? getCurvedPath(completedPointsList) : getLinearPath(completedPointsList);
    const completedAreaStr = getAreaPath(completedPointsList, chartBottom, isSmooth);

    const hoveredPoint = hoveredPointIndex !== null && hoveredPointIndex >= 0 && hoveredPointIndex < dailyPointsData.length
      ? dailyPointsData[hoveredPointIndex]
      : null;

    return (
      <div className="space-y-4">
        {/* KANBAN PROJECT BANNER */}
        {(project?.projectType?.toUpperCase() === 'KANBAN' || sprints.length === 0) ? (
          <div className="bg-[#EFF3FD] border border-[#D1E7FC] rounded-[9px] p-[14px] sm:p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-[#2A262C] shadow-2xs">
            <div className="flex items-start sm:items-center gap-3">
              <Info size={20} className="text-[#3E60DA] shrink-0 mt-0.5 sm:mt-0" />
              <div>
                <p className="text-xs font-bold text-[#2A262C]">Kanban Continuous Delivery Project</p>
                <p className="text-[11px] text-[#69666D]">
                  Kanban operates on continuous flow without fixed sprint timeboxes. For flow metrics, WIP tracking, and lead times, use <strong>Cycle Time</strong> or <strong>Cumulative Flow</strong>.
                </p>
              </div>
            </div>
            <button
              onClick={() => setActiveTab('Cycle Time')}
              className="px-3 py-1.5 bg-[#3E60DA] text-white text-[11px] font-bold rounded-lg hover:bg-[#2F4EB8] transition-colors shrink-0 shadow-2xs cursor-pointer self-start sm:self-auto sm:ml-3"
            >
              Go to Cycle Time →
            </button>
          </div>
        ) : selectedSprintId === 'all' && (
          <div className="bg-[#EFF3FD] border border-[#D1E7FC] rounded-[9px] p-[14px] sm:p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-[#2A262C] shadow-2xs">
            <div className="flex items-start sm:items-center gap-3">
              <Info size={20} className="text-[#3E60DA] shrink-0 mt-0.5 sm:mt-0" />
              <div>
                <p className="text-xs font-bold text-[#2A262C]">Aggregate Project Overview Selected</p>
                <p className="text-[11px] text-[#69666D]">Select a specific active or completed sprint from the top dropdown to view sprint-specific Scope Creep Index (SCI), anomaly detection alerts, and scope change audits.</p>
              </div>
            </div>
            {sprints.length > 0 && (
              <button
                onClick={() => handleSprintChange(sprints[0].id)}
                className="px-3 py-1.5 bg-[#2F4EB8] text-white text-[11px] font-bold rounded-lg hover:bg-[#233D96] transition-colors shrink-0 shadow-2xs cursor-pointer self-start sm:self-auto sm:ml-3"
              >
                View {sprints[0].name}
              </button>
            )}
          </div>
        )}

        {/* 1. ENHANCED SPRINT SUMMARY & SCOPE CREEP INDEX (SCI) */}
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-3.5 break-inside-avoid">
          {/* Hero Card: Scope Creep Index (SCI) */}
          <div className="bg-white p-[14px] sm:p-4 rounded-[9px] border border-[#E3E8F3] shadow-2xs relative overflow-hidden flex flex-col justify-between min-w-0">
            <div>
              <div className="flex items-center justify-between mb-2">
                <div className="flex items-center gap-1.5">
                  <span className="text-[#2F4EB8] flex items-center justify-center shrink-0">
                    <Flame size={14} />
                  </span>
                  <h4 className="text-[11px] font-bold text-[#69666D] uppercase tracking-[1.2px]">Scope Creep Index</h4>
                </div>
              </div>

              <div className="mb-2">
                <span className="text-[26px] font-medium tracking-[-0.8px] text-[#2A262C] leading-none">
                  {summary.initialCommitment === 0
                    ? 'N/A'
                    : `${(summary.scopeCreepIndex ?? 0).toFixed(1)}%`}
                </span>
              </div>
            </div>

            {/* Sub-breakdown metrics */}
            <div className="grid grid-cols-3 gap-1 pt-2.5 border-t border-[#E3E8F3]">
              <div className="flex flex-col justify-between">
                <p className="text-[10px] uppercase font-bold text-[#69666D] leading-tight min-h-[22px]">Initial Commitment</p>
                <p className="text-sm font-medium tracking-[-0.5px] text-[#2A262C] mt-1">
                  {summary.initialCommitment} <span className="text-[10px] font-medium text-[#69666D]">SP</span>
                </p>
              </div>
              <div className="flex flex-col justify-between">
                <p className="text-[10px] uppercase font-bold text-[#69666D] leading-tight min-h-[22px]">Added Scope</p>
                <p className="text-sm font-medium tracking-[-0.5px] text-[#2F4EB8] mt-1">+{summary.addedPoints} <span className="text-[10px] font-medium text-[#69666D]">SP</span></p>
              </div>
              <div className="flex flex-col justify-between">
                <p className="text-[10px] uppercase font-bold text-[#69666D] leading-tight min-h-[22px]">Removed Scope</p>
                <p className="text-sm font-medium tracking-[-0.5px] text-[#B42318] mt-1">-{summary.removedPoints} <span className="text-[10px] font-medium text-[#69666D]">SP</span></p>
              </div>
            </div>
          </div>

          {/* Hero Card 2: Net Scope Change Index */}
          <div className="bg-white p-[14px] sm:p-4 rounded-[9px] border border-[#E3E8F3] shadow-2xs relative overflow-hidden flex flex-col justify-between min-w-0">
            <div>
              <div className="flex items-center justify-between mb-2">
                <div className="flex items-center gap-1.5">
                  <span className="text-[#2F4EB8] flex items-center justify-center shrink-0">
                    <TrendingUp size={14} />
                  </span>
                  <h4 className="text-[11px] font-bold text-[#69666D] uppercase tracking-[1.2px]">Net Scope Index</h4>
                </div>
              </div>

              <div className="mb-2">
                <span className="text-[26px] font-medium tracking-[-0.8px] text-[#2A262C] leading-none">
                  {summary.initialCommitment === 0
                    ? 'N/A'
                    : `${((((summary.addedPoints ?? 0) - (summary.removedPoints ?? 0)) / summary.initialCommitment) * 100).toFixed(1)}%`}
                </span>
              </div>
            </div>

            {/* Sub-breakdown metrics */}
            <div className="grid grid-cols-3 gap-1 pt-2.5 border-t border-[#E3E8F3]">
              <div className="flex flex-col justify-between">
                <p className="text-[10px] uppercase font-bold text-[#69666D] leading-tight min-h-[22px]">Initial Commitment</p>
                <p className="text-sm font-medium tracking-[-0.5px] text-[#2A262C] mt-1">
                  {summary.initialCommitment} <span className="text-[10px] font-medium text-[#69666D]">SP</span>
                </p>
              </div>
              <div className="flex flex-col justify-between">
                <p className="text-[10px] uppercase font-bold text-[#69666D] leading-tight min-h-[22px]">Added Scope</p>
                <p className="text-sm font-medium tracking-[-0.5px] text-[#2F4EB8] mt-1">+{summary.addedPoints} <span className="text-[10px] font-medium text-[#69666D]">SP</span></p>
              </div>
              <div className="flex flex-col justify-between">
                <p className="text-[10px] uppercase font-bold text-[#69666D] leading-tight min-h-[22px]">Removed Scope</p>
                <p className="text-sm font-medium tracking-[-0.5px] text-[#B42318] mt-1">-{summary.removedPoints} <span className="text-[10px] font-medium text-[#69666D]">SP</span></p>
              </div>
            </div>
          </div>

          {/* Metric Card 2: Current Sprint Scope & Completed */}
          <div className="bg-white p-[14px] sm:p-4 rounded-[9px] border border-[#E3E8F3] shadow-2xs flex flex-col justify-between min-w-0">
            <div>
              <div className="flex items-center justify-between mb-2">
                <div className="flex items-center gap-1.5">
                  <span className="text-[#2F4EB8] flex items-center justify-center shrink-0">
                    <Layers size={14} />
                  </span>
                  <h4 className="text-[11px] uppercase font-bold text-[#69666D] tracking-[1.2px]">
                    {(project?.projectType?.toUpperCase() === 'KANBAN' || sprints.length === 0)
                      ? 'Board Scope'
                      : (selectedSprintId === 'all' ? 'Project Scope' : 'Current Sprint Scope')}
                  </h4>
                </div>
              </div>
              <div className="mb-2">
                <span className="text-[26px] font-medium tracking-[-0.8px] text-[#2A262C] leading-none">
                  {summary.currentScope} <span className="text-xs font-normal text-[#69666D]">SP</span>
                </span>
              </div>
              <p className="text-[11px] text-[#69666D] font-normal leading-relaxed">
                {(project?.projectType?.toUpperCase() === 'KANBAN' || sprints.length === 0)
                  ? 'Total active story points on Kanban board'
                  : (selectedSprintId === 'all' ? 'Total active story points across all sprints' : 'Total active story points in sprint')}
              </p>
            </div>
            <div className="pt-2.5 border-t border-[#E3E8F3] mt-2 flex items-center justify-between">
              <span className="text-[11px] font-bold text-[#69666D]">Completed Work:</span>
              <span className="text-xs font-bold text-[#233D96]">{summary.completedPoints} SP</span>
            </div>
          </div>

          {/* Metric Card 3: Remaining Work & Anomalies */}
          <div className="bg-white p-[14px] sm:p-4 rounded-[9px] border border-[#E3E8F3] shadow-2xs flex flex-col justify-between min-w-0">
            <div>
              <div className="flex items-center justify-between mb-2">
                <div className="flex items-center gap-1.5">
                  <span className="text-[#2F4EB8] flex items-center justify-center shrink-0">
                    <Clock size={14} />
                  </span>
                  <h4 className="text-[11px] uppercase font-bold text-[#69666D] tracking-[1.2px]">Remaining Work</h4>
                </div>
              </div>
              <div className="mb-2">
                <span className="text-[26px] font-medium tracking-[-0.8px] text-[#2A262C] leading-none">
                  {summary.remainingPoints} <span className="text-xs font-normal text-[#69666D]">SP</span>
                </span>
              </div>
              <p className="text-[11px] text-[#69666D] font-normal leading-relaxed">Unfinished story points remaining</p>
            </div>
            <div className="pt-2.5 border-t border-[#E3E8F3] mt-2 flex items-center justify-between">
              <span className="text-[11px] font-bold text-[#69666D]">Execution Pace:</span>
              <span className={`text-xs font-bold ${isBehind ? 'text-[#B42318]' : 'text-[#233D96]'}`}>
                {isBehind ? 'At Risk' : 'Healthy'}
              </span>
            </div>
          </div>
        </div>

        {/* 2. BURNDOWN CHART & STATUS BREAKDOWN */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-4 sm:gap-6 break-inside-avoid">
          {/* Dedicated Story Points: Created vs Completed Chart */}
          <div className="lg:col-span-2 bg-white p-[16px] sm:p-5 pb-4 rounded-[9px] border border-[#E3E8F3] shadow-2xs break-inside-avoid relative min-w-0">
            {/* Header: Title + Subtitle + View Switchers + Status + Refresh */}
            <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
              <div className="min-w-0">
                <h3 className="text-base font-semibold text-[#2A262C]">Story Points: Created vs Completed</h3>
                <p className="text-[11px] text-[#69666D]">
                  {selectedSprintId === 'all'
                    ? 'Comparing total story points created against completed work across all project sprints'
                    : 'Comparing total story points created against completed work across the sprint'}
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2 max-w-full">
                {/* Timeframe Selector & Calendar Option to See Before Days */}
                <div className="flex items-center gap-1.5 relative max-w-full">
                  <div className="flex flex-wrap sm:inline-flex items-center p-0.5 rounded-[6px] border border-[#E3E8F3] bg-[#F8FAFE]">
                    {(['SPRINT', '14D', '30D', '60D', 'ALL'] as const).map(range => (
                      <button
                        key={range}
                        type="button"
                        onClick={() => {
                          setCreatedVsCompletedTimeRange(range);
                          setShowCreatedVsCompletedDatePicker(false);
                        }}
                        className={`px-2.5 py-1 text-[11px] font-bold rounded-[5px] transition-all cursor-pointer ${createdVsCompletedTimeRange === range
                          ? 'bg-white text-[#233D96] shadow-2xs'
                          : 'text-[#69666D] hover:text-[#2A262C]'
                          }`}
                      >
                        {range === 'SPRINT' ? 'Sprint' : range === '14D' ? '14 Days' : range === '30D' ? '30 Days' : range === '60D' ? '60 Days' : 'Full Scope'}
                      </button>
                    ))}
                  </div>

                  {/* Calendar Button (See Before Days / Custom Range) */}
                  <div className="relative">
                    <button
                      type="button"
                      onClick={() => setShowCreatedVsCompletedDatePicker(!showCreatedVsCompletedDatePicker)}
                      className={`p-1.5 rounded-[6px] border transition-all flex items-center justify-center cursor-pointer ${showCreatedVsCompletedDatePicker || createdVsCompletedTimeRange === 'CUSTOM'
                        ? 'bg-[#EFF3FD] border-[#3E60DA] text-[#2F4EB8] shadow-2xs'
                        : 'bg-[#F8FAFE] border-[#E3E8F3] text-[#69666D] hover:text-[#2A262C] hover:bg-white'
                        }`}
                      title="See Before Days / Select Custom Date Range"
                    >
                      <Calendar size={15} />
                    </button>

                    {/* Calendar Date Range Dropdown Popover */}
                    {showCreatedVsCompletedDatePicker && (
                      <>
                        <div className="fixed inset-0 z-30 bg-black/20 sm:bg-transparent" onClick={() => setShowCreatedVsCompletedDatePicker(false)} />
                        <div className="fixed inset-x-4 top-1/2 -translate-y-1/2 sm:translate-y-0 sm:inset-auto sm:absolute sm:right-0 sm:top-full sm:mt-2 z-40 sm:w-72 bg-white rounded-[9px] shadow-xl border border-[#DFE1E6] p-4 text-xs space-y-3 animate-in fade-in slide-in-from-top-1 duration-150">
                          <div className="flex items-center justify-between border-b border-[#EBECF0] pb-2">
                            <span className="font-bold text-[#172B4D] flex items-center gap-1.5">
                              <Calendar size={14} className="text-[#2F4EB8]" />
                              See Before Days & History
                            </span>
                            <button
                              type="button"
                              onClick={() => setShowCreatedVsCompletedDatePicker(false)}
                              className="text-[#5E6C84] hover:text-[#172B4D] text-xs font-bold px-1 cursor-pointer"
                            >
                              ✕
                            </button>
                          </div>

                          {/* Quick Historical Jump buttons */}
                          <div>
                            <span className="text-[10px] font-bold text-[#5E6C84] uppercase tracking-wider block mb-1.5">
                              Quick Historical Jumps
                            </span>
                            <div className="grid grid-cols-2 gap-1.5">
                              <button
                                type="button"
                                onClick={() => {
                                  const now = new Date();
                                  const d = new Date(now.getTime() - 45 * 86400000);
                                  const curYear = d.getFullYear();
                                  const curMonth = String(d.getMonth() + 1).padStart(2, '0');
                                  const curDay = String(d.getDate()).padStart(2, '0');
                                  setCreatedVsCompletedStartDate(`${curYear}-${curMonth}-${curDay}`);
                                  setCreatedVsCompletedEndDate(new Date().toISOString().split('T')[0]);
                                  setCreatedVsCompletedTimeRange('CUSTOM');
                                  setShowCreatedVsCompletedDatePicker(false);
                                }}
                                className="px-2 py-1.5 rounded-lg bg-[#FAFBFC] hover:bg-[#EFF3FD] hover:text-[#2F4EB8] border border-[#DFE1E6] font-bold text-[11px] text-left transition-colors cursor-pointer"
                              >
                                ← Past 45 Days
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  const now = new Date();
                                  const d = new Date(now.getTime() - 60 * 86400000);
                                  const curYear = d.getFullYear();
                                  const curMonth = String(d.getMonth() + 1).padStart(2, '0');
                                  const curDay = String(d.getDate()).padStart(2, '0');
                                  setCreatedVsCompletedStartDate(`${curYear}-${curMonth}-${curDay}`);
                                  setCreatedVsCompletedEndDate(new Date().toISOString().split('T')[0]);
                                  setCreatedVsCompletedTimeRange('CUSTOM');
                                  setShowCreatedVsCompletedDatePicker(false);
                                }}
                                className="px-2 py-1.5 rounded-lg bg-[#FAFBFC] hover:bg-[#EFF3FD] hover:text-[#2F4EB8] border border-[#DFE1E6] font-bold text-[11px] text-left transition-colors cursor-pointer"
                              >
                                ← Past 60 Days
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  const now = new Date();
                                  const d = new Date(now.getTime() - 90 * 86400000);
                                  const curYear = d.getFullYear();
                                  const curMonth = String(d.getMonth() + 1).padStart(2, '0');
                                  const curDay = String(d.getDate()).padStart(2, '0');
                                  setCreatedVsCompletedStartDate(`${curYear}-${curMonth}-${curDay}`);
                                  setCreatedVsCompletedEndDate(new Date().toISOString().split('T')[0]);
                                  setCreatedVsCompletedTimeRange('CUSTOM');
                                  setShowCreatedVsCompletedDatePicker(false);
                                }}
                                className="px-2 py-1.5 rounded-lg bg-[#FAFBFC] hover:bg-[#EFF3FD] hover:text-[#2F4EB8] border border-[#DFE1E6] font-bold text-[11px] text-left transition-colors cursor-pointer"
                              >
                                ← Past 90 Days
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  const now = new Date();
                                  const baseStart = createdVsCompletedStartDate ? new Date(createdVsCompletedStartDate) : (currentSprint?.startDate ? new Date(currentSprint.startDate) : new Date(now.getTime() - 14 * 86400000));
                                  const earlier = new Date(baseStart.getTime() - 30 * 86400000);
                                  const curYear = earlier.getFullYear();
                                  const curMonth = String(earlier.getMonth() + 1).padStart(2, '0');
                                  const curDay = String(earlier.getDate()).padStart(2, '0');
                                  setCreatedVsCompletedStartDate(`${curYear}-${curMonth}-${curDay}`);
                                  if (!createdVsCompletedEndDate) {
                                    setCreatedVsCompletedEndDate(new Date().toISOString().split('T')[0]);
                                  }
                                  setCreatedVsCompletedTimeRange('CUSTOM');
                                  setShowCreatedVsCompletedDatePicker(false);
                                }}
                                className="px-2 py-1.5 rounded-lg bg-[#FAFBFC] hover:bg-[#EFF3FD] hover:text-[#2F4EB8] border border-[#DFE1E6] font-bold text-[11px] text-left transition-colors cursor-pointer"
                              >
                                ← 30d Earlier
                              </button>
                            </div>
                          </div>

                          {/* Date Pickers */}
                          <div className="space-y-2 pt-1 border-t border-[#EBECF0]">
                            <div>
                              <label className="text-[10px] font-bold text-[#5E6C84] uppercase tracking-wider block mb-1">
                                From (See Before Days)
                              </label>
                              <input
                                type="date"
                                value={createdVsCompletedStartDate}
                                onChange={e => setCreatedVsCompletedStartDate(e.target.value)}
                                className="w-full px-2.5 py-1.5 text-xs rounded border border-[#DFE1E6] bg-white focus:outline-none focus:border-[#2F4EB8] font-medium"
                              />
                            </div>
                            <div>
                              <label className="text-[10px] font-bold text-[#5E6C84] uppercase tracking-wider block mb-1">
                                To Date
                              </label>
                              <input
                                type="date"
                                value={createdVsCompletedEndDate}
                                onChange={e => setCreatedVsCompletedEndDate(e.target.value)}
                                className="w-full px-2.5 py-1.5 text-xs rounded border border-[#DFE1E6] bg-white focus:outline-none focus:border-[#2F4EB8] font-medium"
                              />
                            </div>
                          </div>

                          {/* Footer Actions */}
                          <div className="flex items-center justify-between pt-2 border-t border-[#EBECF0]">
                            <button
                              type="button"
                              onClick={() => {
                                setCreatedVsCompletedStartDate('');
                                setCreatedVsCompletedEndDate('');
                                setCreatedVsCompletedTimeRange('SPRINT');
                                setShowCreatedVsCompletedDatePicker(false);
                              }}
                              className="text-[11px] font-bold text-[#5E6C84] hover:text-[#172B4D] cursor-pointer"
                            >
                              Reset
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                if (createdVsCompletedStartDate) {
                                  setCreatedVsCompletedTimeRange('CUSTOM');
                                  setShowCreatedVsCompletedDatePicker(false);
                                }
                              }}
                              className="px-3 py-1 bg-[#2F4EB8] hover:bg-[#233D96] text-white font-bold rounded-md text-xs shadow-2xs cursor-pointer"
                            >
                              Apply Range
                            </button>
                          </div>
                        </div>
                      </>
                    )}
                  </div>
                </div>

                {/* Chart Type Dropdown matching design */}
                <div className="relative" ref={chartTypeDropdownRef}>
                  {(() => {
                    const activeOption = CREATED_VS_COMPLETED_CHART_OPTIONS.find(o => o.id === createdVsCompletedMode) || CREATED_VS_COMPLETED_CHART_OPTIONS[2];
                    return (
                      <button
                        type="button"
                        onClick={() => setIsChartTypeDropdownOpen(!isChartTypeDropdownOpen)}
                        className="h-8 px-3 rounded-[6px] border border-[#E3E8F3] bg-white hover:bg-[#F8FAFE] text-xs font-semibold text-[#2A262C] flex items-center gap-2 shadow-2xs transition-all cursor-pointer"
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
                    <div className="absolute right-0 top-full mt-1.5 w-36 bg-white rounded-[9px] border border-[#E3E8F3] shadow-xl py-1 z-50 animate-in fade-in zoom-in-95 duration-100">
                      {CREATED_VS_COMPLETED_CHART_OPTIONS.map(opt => {
                        const isSelected = createdVsCompletedMode === opt.id;
                        return (
                          <button
                            key={opt.id}
                            type="button"
                            onClick={() => {
                              setCreatedVsCompletedMode(opt.id);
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

                {/* Curve Style Toggle (Only for Line & Area views) */}
                {(createdVsCompletedMode === 'LINE' || createdVsCompletedMode === 'AREA') && (
                  <div className="inline-flex items-center p-0.5 rounded-[6px] border border-[#E3E8F3] bg-white">
                    <button
                      type="button"
                      onClick={() => setCurveStyle('SMOOTH')}
                      className={`px-2 py-1 text-[11px] font-bold rounded-[5px] transition-all cursor-pointer ${curveStyle === 'SMOOTH'
                        ? 'bg-[#EFF3FD] text-[#2F4EB8] shadow-2xs'
                        : 'text-[#69666D] hover:text-[#2A262C] hover:bg-gray-50'
                        }`}
                      title="Smooth Bezier Curve"
                    >
                      Curved
                    </button>
                    <button
                      type="button"
                      onClick={() => setCurveStyle('LINEAR')}
                      className={`px-2 py-1 text-[11px] font-bold rounded-[5px] transition-all cursor-pointer ${curveStyle === 'LINEAR'
                        ? 'bg-[#EFF3FD] text-[#2F4EB8] shadow-2xs'
                        : 'text-[#69666D] hover:text-[#2A262C] hover:bg-gray-50'
                        }`}
                      title="Straight Point-to-Point"
                    >
                      Straight
                    </button>
                  </div>
                )}
              </div>
            </div>

            {/* Active Historical Range Banner if Custom Before Dates are chosen */}
            {createdVsCompletedTimeRange === 'CUSTOM' && createdVsCompletedStartDate && (
              <div className="mb-3 flex items-center justify-between bg-[#EFF3FD] border border-[#D1E7FC] rounded-lg px-3 py-1.5 text-xs text-[#233D96]">
                <div className="flex items-center gap-2">
                  <Calendar size={13} />
                  <span className="font-semibold">
                    Viewing Historical Range: <span className="font-bold underline">{createdVsCompletedStartDate}</span> to <span className="font-bold underline">{createdVsCompletedEndDate || 'Today'}</span>
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setCreatedVsCompletedTimeRange('SPRINT');
                    setCreatedVsCompletedStartDate('');
                    setCreatedVsCompletedEndDate('');
                  }}
                  className="text-[11px] font-bold hover:underline cursor-pointer"
                >
                  Reset to Sprint
                </button>
              </div>
            )}

            {/* Quick Metric Ribbon (Single Unified Compact Box) */}
            <div className="mb-3.5 pb-2.5 border-b border-[#E3E8F3]">
              <div className="flex flex-wrap sm:inline-flex items-center bg-white border border-[#E3E8F3] rounded-[6px] sm:divide-x divide-[#E3E8F3] shadow-2xs overflow-hidden max-w-full">
                <div className="flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 sm:py-1 hover:bg-[#F8FAFE] transition-colors whitespace-nowrap">
                  <span className="w-2 h-2 rounded-full bg-[#5785E0] shrink-0"></span>
                  <span className="text-[10.5px] font-bold text-[#69666D]">Created:</span>
                  <span className="text-[11px] font-bold text-[#2A262C]">
                    {createdVsCompletedTimeRange === 'SPRINT' ? `${summary.currentScope} SP` : `${activeCreatedSum} SP`}
                  </span>
                </div>
                <div className="flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 sm:py-1 hover:bg-[#F8FAFE] transition-colors whitespace-nowrap">
                  <span className="w-2 h-2 rounded-full bg-[#233D96] shrink-0"></span>
                  <span className="text-[10.5px] font-bold text-[#69666D]">Completed:</span>
                  <span className="text-[11px] font-bold text-[#2A262C]">
                    {createdVsCompletedTimeRange === 'SPRINT'
                      ? `${summary.completedPoints} SP (${(summary.completionPercentage ?? 0).toFixed(0)}%)`
                      : `${activeCompletedSum} SP (${activeCompletionRate}%)`}
                  </span>
                </div>
                <div className="flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 sm:py-1 hover:bg-[#F8FAFE] transition-colors whitespace-nowrap">
                  <span className="w-2 h-2 rounded-full bg-[#69666D] shrink-0"></span>
                  <span className="text-[10.5px] font-bold text-[#69666D]">Remaining:</span>
                  <span className="text-[11px] font-bold text-[#2A262C]">
                    {createdVsCompletedTimeRange === 'SPRINT' ? `${summary.remainingPoints} SP` : `${activeRemaining} SP`}
                  </span>
                </div>
              </div>
            </div>

            {/* Render Selected View Mode */}
            {(() => {
              const totalPoints = summary.currentScope || tasks.reduce((sum, t) => sum + (t.storyPoints || 0), 0) || 0;

              const doneSp = tasks.filter(t => {
                const s = (t.status || '').toUpperCase().replace('_', ' ');
                return s === 'DONE' || s === 'COMPLETED';
              }).reduce((sum, t) => sum + (t.storyPoints || 0), 0);

              const inProgSp = tasks.filter(t => {
                const s = (t.status || '').toUpperCase().replace('_', ' ');
                return s === 'IN PROGRESS';
              }).reduce((sum, t) => sum + (t.storyPoints || 0), 0);

              const todoSp = tasks.filter(t => {
                const s = (t.status || '').toUpperCase().replace('_', ' ');
                return s === 'TO DO' || !s || (s !== 'DONE' && s !== 'COMPLETED' && s !== 'IN PROGRESS');
              }).reduce((sum, t) => sum + (t.storyPoints || 0), 0);

              const completedPoints = (doneSp > 0 || inProgSp > 0 || todoSp > 0) ? doneSp : (summary.completedPoints || 0);
              const inProgressPoints = inProgSp;
              const remainingPoints = (doneSp > 0 || inProgSp > 0 || todoSp > 0)
                ? (inProgSp + todoSp)
                : (summary.remainingPoints ?? Math.max(0, totalPoints - completedPoints));
              const totalCalc = Math.max(totalPoints, completedPoints + remainingPoints, 1);
              const completionPct = totalPoints > 0 ? Math.round((completedPoints / totalPoints) * 100) : 0;

              /* 1. DONUT VIEW */
              if (createdVsCompletedMode === 'DONUT') {
                const donutSlices = [
                  { label: 'Completed', sp: completedPoints, color: '#10B981' },
                  { label: 'In Progress', sp: inProgressPoints, color: '#1F6FEB' },
                  { label: 'To Do', sp: todoSp > 0 ? todoSp : Math.max(0, remainingPoints - inProgressPoints), color: '#FFAB00' }
                ].filter(s => s.sp > 0);

                const displaySlices = donutSlices.length > 0
                  ? donutSlices
                  : [{ label: 'Remaining', sp: totalCalc, color: '#94A3B8' }];

                const radius = 54;
                const circumference = 2 * Math.PI * radius;
                let cumulativeRatio = 0;

                return (
                  <div className="w-full py-2">
                    <div className="flex flex-col md:flex-row items-center justify-between gap-6 px-4 py-2">
                      {/* Donut Chart Ring */}
                      <div className="relative w-44 h-44 flex items-center justify-center shrink-0">
                        <svg className="w-full h-full -rotate-90 overflow-visible" viewBox="0 0 140 140">
                          {/* Background Track */}
                          <circle
                            cx="70"
                            cy="70"
                            r={radius}
                            fill="transparent"
                            stroke="#F1F5F9"
                            strokeWidth="14"
                          />
                          {displaySlices.map((slice, idx) => {
                            const ratio = slice.sp / totalCalc;
                            const sliceLength = ratio * circumference;
                            const dashLength = Math.max(0, sliceLength - (displaySlices.length > 1 ? 2.5 : 0));
                            const strokeDasharray = `${dashLength} ${circumference}`;
                            const strokeDashoffset = -cumulativeRatio * circumference;
                            cumulativeRatio += ratio;

                            return (
                              <circle
                                key={`created-donut-${idx}`}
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
                            {completedPoints} / {totalPoints} SP
                          </span>
                        </div>
                      </div>

                      {/* Right Breakdown Grid */}
                      <div className="flex-1 w-full space-y-3">
                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                          <div className="bg-[#F8FAFC] border border-[#DFE1E6] rounded-lg p-2.5">
                            <div className="flex items-center justify-between mb-1">
                              <span className="text-[10px] font-bold text-[#6B778C] uppercase">Completed</span>
                              <span className="w-2 h-2 rounded-full bg-[#10B981]"></span>
                            </div>
                            <div className="text-base font-medium tracking-[-0.5px] text-[#10B981]">{completedPoints} SP</div>
                            <div className="text-[10px] text-[#5E6C84] mt-0.5">
                              {totalPoints > 0 ? `${Math.round((completedPoints / totalPoints) * 100)}% of scope` : '0%'}
                            </div>
                          </div>

                          <div className="bg-[#F8FAFC] border border-[#DFE1E6] rounded-lg p-2.5">
                            <div className="flex items-center justify-between mb-1">
                              <span className="text-[10px] font-bold text-[#6B778C] uppercase">In Progress</span>
                              <span className="w-2 h-2 rounded-full bg-[#1F6FEB]"></span>
                            </div>
                            <div className="text-base font-medium tracking-[-0.5px] text-[#1F6FEB]">{inProgressPoints} SP</div>
                            <div className="text-[10px] text-[#5E6C84] mt-0.5">
                              {totalPoints > 0 ? `${Math.round((inProgressPoints / totalPoints) * 100)}% active` : '0%'}
                            </div>
                          </div>

                          <div className="bg-[#F8FAFC] border border-[#DFE1E6] rounded-lg p-2.5">
                            <div className="flex items-center justify-between mb-1">
                              <span className="text-[10px] font-bold text-[#6B778C] uppercase">Remaining</span>
                              <span className="w-2 h-2 rounded-full bg-[#FFAB00]"></span>
                            </div>
                            <div className="text-base font-medium tracking-[-0.5px] text-[#2A262C]">{remainingPoints} SP</div>
                            <div className="text-[10px] text-[#5E6C84] mt-0.5">
                              {totalPoints > 0 ? `${Math.round((remainingPoints / totalPoints) * 100)}% pending` : '0%'}
                            </div>
                          </div>
                        </div>

                        {/* Progress Bar Strip */}
                        <div className="space-y-1">
                          <div className="flex items-center justify-between text-[11px] font-bold text-[#172B4D]">
                            <span>Delivery Progress</span>
                            <span>{completedPoints} of {totalPoints} SP Delivered</span>
                          </div>
                          <div className="h-2 w-full rounded-full overflow-hidden">
                            <svg className="w-full h-2 rounded-full" style={{ height: '8px', display: 'block' }}>
                              <rect x="0" y="0" width="100%" height="8" fill="#F1F5F9" rx="4" />
                              {(() => {
                                const cPct = totalPoints > 0 ? (completedPoints / totalPoints) * 100 : 0;
                                const ipPct = totalPoints > 0 ? (inProgressPoints / totalPoints) * 100 : 0;
                                const remPct = totalPoints > 0 ? (Math.max(0, remainingPoints - inProgressPoints) / totalPoints) * 100 : 0;
                                return (
                                  <>
                                    {cPct > 0 && <rect x="0" y="0" width={`${cPct}%`} height="8" fill="#10B981" rx="4" />}
                                    {ipPct > 0 && <rect x={`${cPct}%`} y="0" width={`${ipPct}%`} height="8" fill="#1F6FEB" rx="4" />}
                                    {remPct > 0 && <rect x={`${cPct + ipPct}%`} y="0" width={`${remPct}%`} height="8" fill="#FFAB00" rx="4" />}
                                  </>
                                );
                              })()}
                            </svg>
                          </div>
                        </div>
                      </div>
                    </div>

                    {/* Donut Legend Bar */}
                    <div className="flex flex-wrap items-center justify-center gap-7 px-6 pt-2.5 pb-1 border-t border-[#F4F5F7]">
                      <div className="flex items-center gap-2">
                        <div className="w-3.5 h-3.5 rounded-full bg-[#10B981]"></div>
                        <span className="text-xs font-bold text-[#172B4D]">Completed ({completedPoints} SP)</span>
                      </div>
                      <div className="flex items-center gap-2">
                        <div className="w-3.5 h-3.5 rounded-full bg-[#1F6FEB]"></div>
                        <span className="text-xs font-bold text-[#172B4D]">In Progress ({inProgressPoints} SP)</span>
                      </div>
                      <div className="flex items-center gap-2">
                        <div className="w-3.5 h-3.5 rounded-full bg-[#FFAB00]"></div>
                        <span className="text-xs font-bold text-[#172B4D]">Remaining ({remainingPoints} SP)</span>
                      </div>
                    </div>
                  </div>
                );
              }

              /* 2. PIE CHART VIEW */
              if (createdVsCompletedMode === 'PIE') {
                const pieSlices = [
                  { label: 'Completed', sp: completedPoints, color: '#10B981' },
                  { label: 'In Progress', sp: inProgressPoints, color: '#1F6FEB' },
                  { label: 'Remaining', sp: Math.max(0, remainingPoints - inProgressPoints), color: '#FFAB00' }
                ].filter(s => s.sp > 0);

                const displaySlices = pieSlices.length > 0
                  ? pieSlices
                  : [{ label: 'Remaining', sp: totalCalc, color: '#94A3B8' }];

                const cx = 70;
                const cy = 70;
                const r = 58;
                let cumulativeAngle = -90;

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
                              const sliceAngle = (slice.sp / totalCalc) * 360;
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
                                  key={`pie-slice-${idx}`}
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
                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                          <div className="bg-[#F8FAFC] border border-[#DFE1E6] rounded-lg p-2.5">
                            <div className="flex items-center justify-between mb-1">
                              <span className="text-[10px] font-bold text-[#6B778C] uppercase">Completed</span>
                              <span className="w-2 h-2 rounded-full bg-[#10B981]"></span>
                            </div>
                            <div className="text-base font-medium tracking-[-0.5px] text-[#10B981]">{completedPoints} SP</div>
                            <div className="text-[10px] text-[#5E6C84] mt-0.5">
                              {totalPoints > 0 ? `${Math.round((completedPoints / totalPoints) * 100)}% of scope` : '0%'}
                            </div>
                          </div>

                          <div className="bg-[#F8FAFC] border border-[#DFE1E6] rounded-lg p-2.5">
                            <div className="flex items-center justify-between mb-1">
                              <span className="text-[10px] font-bold text-[#6B778C] uppercase">In Progress</span>
                              <span className="w-2 h-2 rounded-full bg-[#1F6FEB]"></span>
                            </div>
                            <div className="text-base font-medium tracking-[-0.5px] text-[#1F6FEB]">{inProgressPoints} SP</div>
                            <div className="text-[10px] text-[#5E6C84] mt-0.5">
                              {totalPoints > 0 ? `${Math.round((inProgressPoints / totalPoints) * 100)}% active` : '0%'}
                            </div>
                          </div>

                          <div className="bg-[#F8FAFC] border border-[#DFE1E6] rounded-lg p-2.5">
                            <div className="flex items-center justify-between mb-1">
                              <span className="text-[10px] font-bold text-[#6B778C] uppercase">Remaining</span>
                              <span className="w-2 h-2 rounded-full bg-[#FFAB00]"></span>
                            </div>
                            <div className="text-base font-medium tracking-[-0.5px] text-[#2A262C]">{remainingPoints} SP</div>
                            <div className="text-[10px] text-[#5E6C84] mt-0.5">
                              {totalPoints > 0 ? `${Math.round((remainingPoints / totalPoints) * 100)}% pending` : '0%'}
                            </div>
                          </div>
                        </div>

                        {/* Progress Bar Strip */}
                        <div className="space-y-1">
                          <div className="flex items-center justify-between text-[11px] font-bold text-[#172B4D]">
                            <span>Delivery Progress</span>
                            <span>{completedPoints} of {totalPoints} SP Delivered</span>
                          </div>
                          <div className="h-2 w-full rounded-full overflow-hidden">
                            <svg className="w-full h-2 rounded-full" style={{ height: '8px', display: 'block' }}>
                              <rect x="0" y="0" width="100%" height="8" fill="#F1F5F9" rx="4" />
                              {(() => {
                                const cPct = totalPoints > 0 ? (completedPoints / totalPoints) * 100 : 0;
                                const ipPct = totalPoints > 0 ? (inProgressPoints / totalPoints) * 100 : 0;
                                const remPct = totalPoints > 0 ? (Math.max(0, remainingPoints - inProgressPoints) / totalPoints) * 100 : 0;
                                return (
                                  <>
                                    {cPct > 0 && <rect x="0" y="0" width={`${cPct}%`} height="8" fill="#10B981" rx="4" />}
                                    {ipPct > 0 && <rect x={`${cPct}%`} y="0" width={`${ipPct}%`} height="8" fill="#1F6FEB" rx="4" />}
                                    {remPct > 0 && <rect x={`${cPct + ipPct}%`} y="0" width={`${remPct}%`} height="8" fill="#FFAB00" rx="4" />}
                                  </>
                                );
                              })()}
                            </svg>
                          </div>
                        </div>
                      </div>
                    </div>

                    {/* Pie Legend Bar */}
                    <div className="flex flex-wrap items-center justify-center gap-x-4 gap-y-2 sm:gap-7 px-2 sm:px-6 pt-2.5 pb-1 border-t border-[#F4F5F7]">
                      <div className="flex items-center gap-2">
                        <div className="w-3.5 h-3.5 rounded-full bg-[#10B981]"></div>
                        <span className="text-xs font-bold text-[#172B4D]">Completed ({completedPoints} SP)</span>
                      </div>
                      <div className="flex items-center gap-2">
                        <div className="w-3.5 h-3.5 rounded-full bg-[#1F6FEB]"></div>
                        <span className="text-xs font-bold text-[#172B4D]">In Progress ({inProgressPoints} SP)</span>
                      </div>
                      <div className="flex items-center gap-2">
                        <div className="w-3.5 h-3.5 rounded-full bg-[#FFAB00]"></div>
                        <span className="text-xs font-bold text-[#172B4D]">Remaining ({remainingPoints} SP)</span>
                      </div>
                    </div>
                  </div>
                );
              }

              /* 3. FUNNEL VIEW */
              if (createdVsCompletedMode === 'FUNNEL') {
                const activeTotal = inProgressPoints + completedPoints;
                const activePct = totalPoints > 0 ? Math.round((activeTotal / totalPoints) * 100) : 0;

                return (
                  <div className="w-full py-3 px-1 sm:px-2">
                    <div className="space-y-3">
                      {/* Step 1: Total Scope */}
                      <div className="flex flex-col sm:flex-row sm:items-center gap-1.5 sm:gap-3">
                        <div className="sm:w-28 sm:text-right shrink-0">
                          <span className="text-xs font-bold text-[#172B4D]">1. Total Scope</span>
                          <p className="text-[10px] text-[#6B778C]">Sprint Commitment</p>
                        </div>
                        <div className="flex-1 bg-white border border-[#E3E8F3] rounded-lg p-2.5 relative flex items-center justify-between gap-2 shadow-2xs">
                          <div className="flex items-center gap-2 min-w-0">
                            <span className="w-2.5 h-2.5 rounded-full bg-[#2F4EB8] shrink-0"></span>
                            <span className="text-xs font-bold text-[#172B4D] truncate">{totalPoints} Story Points</span>
                          </div>
                          <span className="text-xs font-bold text-[#2F4EB8] bg-white px-2 py-0.5 rounded border border-[#D1E7FC] shrink-0">100%</span>
                        </div>
                      </div>

                      {/* Step 2: Active Work */}
                      <div className="flex flex-col sm:flex-row sm:items-center gap-1.5 sm:gap-3">
                        <div className="sm:w-28 sm:text-right shrink-0">
                          <span className="text-xs font-bold text-[#172B4D]">2. In Motion</span>
                          <p className="text-[10px] text-[#6B778C]">In Progress + Done</p>
                        </div>
                        <div className="flex-1">
                          <div
                            style={{ width: `${Math.max(45, activePct)}%` }}
                            className="bg-white border border-[#E3E8F3] rounded-lg p-2.5 flex items-center justify-between gap-2 shadow-2xs transition-all duration-500"
                          >
                            <div className="flex items-center gap-2 min-w-0">
                              <span className="w-2.5 h-2.5 rounded-full bg-[#2F4EB8] shrink-0"></span>
                              <span className="text-xs font-bold text-[#172B4D] truncate">{activeTotal} SP Active</span>
                            </div>
                            <span className="text-xs font-bold text-[#2F4EB8] bg-white px-2 py-0.5 rounded border border-[#D1E7FC] shrink-0">{activePct}%</span>
                          </div>
                        </div>
                      </div>

                      {/* Step 3: Completed */}
                      <div className="flex flex-col sm:flex-row sm:items-center gap-1.5 sm:gap-3">
                        <div className="sm:w-28 sm:text-right shrink-0">
                          <span className="text-xs font-bold text-[#172B4D]">3. Delivered</span>
                          <p className="text-[10px] text-[#6B778C]">Shipped & Verified</p>
                        </div>
                        <div className="flex-1">
                          <div
                            style={{ width: `${Math.max(45, completionPct)}%` }}
                            className="bg-white border border-[#E3E8F3] rounded-lg p-2.5 flex items-center justify-between gap-2 shadow-2xs transition-all duration-500"
                          >
                            <div className="flex items-center gap-2 min-w-0">
                              <span className="w-2.5 h-2.5 rounded-full bg-[#2F4EB8] shrink-0"></span>
                              <span className="text-xs font-bold text-[#2A262C] truncate">{completedPoints} SP Done</span>
                            </div>
                            <span className="text-xs font-bold text-[#2F4EB8] bg-white px-2 py-0.5 rounded border border-[#D1E7FC] shrink-0">{completionPct}%</span>
                          </div>
                        </div>
                      </div>
                    </div>

                    {/* Summary row */}
                    <div className="mt-4 pt-3 border-t border-[#F4F5F7] grid grid-cols-3 gap-2 sm:gap-3 text-center">
                      <div className="bg-white rounded-lg p-2 border border-[#E3E8F3]">
                        <span className="text-[10px] font-bold text-[#6B778C] uppercase">Scope Created</span>
                        <p className="text-sm font-medium tracking-[-0.5px] text-[#2F4EB8]">{totalPoints} SP</p>
                      </div>
                      <div className="bg-white rounded-lg p-2 border border-[#E3E8F3]">
                        <span className="text-[10px] font-bold text-[#6B778C] uppercase">Completed Work</span>
                        <p className="text-sm font-medium tracking-[-0.5px] text-[#2A262C]">{completedPoints} SP ({completionPct}%)</p>
                      </div>
                      <div className="bg-white rounded-lg p-2 border border-[#E3E8F3]">
                        <span className="text-[10px] font-bold text-[#6B778C] uppercase">Pending Remaining</span>
                        <p className="text-sm font-medium tracking-[-0.5px] text-[#172B4D]">{remainingPoints} SP</p>
                      </div>
                    </div>
                  </div>
                );
              }

              /* 4. PYRAMID VIEW */
              if (createdVsCompletedMode === 'PYRAMID') {
                return (
                  <div className="w-full py-3 px-1 sm:px-4">
                    <div className="flex flex-col items-center space-y-2 max-w-lg mx-auto">
                      {/* Top Tier: Completed (Apex) */}
                      <div className="w-[78%] sm:w-[50%] bg-emerald-50 border-2 border-emerald-300 rounded-t-xl p-3 text-center shadow-xs transition-all">
                        <span className="text-[10px] font-bold uppercase tracking-wider text-emerald-800">Completed (Apex)</span>
                        <p className="text-lg font-medium tracking-[-0.5px] text-emerald-700">{completedPoints} SP</p>
                        <span className="text-[10px] font-bold text-emerald-600 bg-emerald-100/70 px-2 py-0.5 rounded-full inline-block mt-0.5">
                          {completionPct}% of Total
                        </span>
                      </div>

                      {/* Mid Tier: In Progress */}
                      <div className="w-[90%] sm:w-[75%] bg-blue-50 border-2 border-blue-300 rounded-md p-3 text-center shadow-xs transition-all">
                        <span className="text-[10px] font-bold uppercase tracking-wider text-blue-800">In Progress (Mid Tier)</span>
                        <p className="text-lg font-medium tracking-[-0.5px] text-blue-700">{inProgressPoints} SP</p>
                        <span className="text-[10px] font-bold text-blue-600 bg-blue-100/70 px-2 py-0.5 rounded-full inline-block mt-0.5">
                          {totalPoints > 0 ? Math.round((inProgressPoints / totalPoints) * 100) : 0}% Active Work
                        </span>
                      </div>

                      {/* Base Tier: Total Scope */}
                      <div className="w-full bg-slate-50 border-2 border-slate-300 rounded-b-xl p-3 text-center shadow-xs transition-all">
                        <span className="text-[10px] font-bold uppercase tracking-wider text-slate-800">Total Scope Base</span>
                        <p className="text-lg font-medium tracking-[-0.5px] text-[#172B4D]">{totalPoints} Story Points</p>
                        <span className="text-[10px] font-bold text-slate-600 bg-slate-200/70 px-2 py-0.5 rounded-full inline-block mt-0.5">
                          {remainingPoints} SP Remaining Work
                        </span>
                      </div>
                    </div>
                  </div>
                );
              }

              /* 5. COUNT VIEW */
              if (createdVsCompletedMode === 'COUNT') {
                return (
                  <div className="w-full py-3 px-2">
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                      <div className="bg-[#F8FAFC] border border-[#DFE1E6] rounded-[9px] p-3.5 shadow-2xs hover:border-blue-300 transition-all">
                        <div className="flex items-center justify-between mb-1">
                          <span className="text-[10px] font-bold text-[#6B778C] uppercase tracking-wider">Scope Created</span>
                          <span className="w-2.5 h-2.5 rounded-full bg-[#1F6FEB]"></span>
                        </div>
                        <div className="text-2xl font-medium tracking-[-0.7px] text-[#1F6FEB]">{totalPoints} <span className="text-xs font-semibold text-[#6B778C]">SP</span></div>
                        <p className="text-[10px] text-[#5E6C84] mt-1">Total scope points in sprint</p>
                      </div>

                      <div className="bg-[#F8FAFC] border border-[#DFE1E6] rounded-[9px] p-3.5 shadow-2xs hover:border-emerald-300 transition-all">
                        <div className="flex items-center justify-between mb-1">
                          <span className="text-[10px] font-bold text-[#6B778C] uppercase tracking-wider">Completed</span>
                          <span className="w-2.5 h-2.5 rounded-full bg-[#10B981]"></span>
                        </div>
                        <div className="text-2xl font-medium tracking-[-0.7px] text-[#10B981]">{completedPoints} <span className="text-xs font-semibold text-[#6B778C]">SP</span></div>
                        <p className="text-[10px] text-[#5E6C84] mt-1">{completionPct}% completion rate</p>
                      </div>

                      <div className="bg-[#F8FAFC] border border-[#DFE1E6] rounded-[9px] p-3.5 shadow-2xs hover:border-blue-300 transition-all">
                        <div className="flex items-center justify-between mb-1">
                          <span className="text-[10px] font-bold text-[#6B778C] uppercase tracking-wider">In Progress</span>
                          <span className="w-2.5 h-2.5 rounded-full bg-[#1F6FEB]"></span>
                        </div>
                        <div className="text-2xl font-medium tracking-[-0.7px] text-[#172B4D]">{inProgressPoints} <span className="text-xs font-semibold text-[#6B778C]">SP</span></div>
                        <p className="text-[10px] text-[#5E6C84] mt-1">Actively being worked on</p>
                      </div>

                      <div className="bg-[#F8FAFC] border border-[#DFE1E6] rounded-[9px] p-3.5 shadow-2xs hover:border-amber-300 transition-all">
                        <div className="flex items-center justify-between mb-1">
                          <span className="text-[10px] font-bold text-[#6B778C] uppercase tracking-wider">Remaining</span>
                          <span className="w-2.5 h-2.5 rounded-full bg-[#FFAB00]"></span>
                        </div>
                        <div className="text-2xl font-medium tracking-[-0.7px] text-[#172B4D]">{remainingPoints} <span className="text-xs font-semibold text-[#6B778C]">SP</span></div>
                        <p className="text-[10px] text-[#5E6C84] mt-1">Pending work to complete</p>
                      </div>
                    </div>

                    {/* Progress Bar & Pace */}
                    <div className="mt-4 pt-3 border-t border-[#F4F5F7]">
                      <div className="flex items-center justify-between text-xs font-bold text-[#172B4D] mb-1.5">
                        <span>Sprint Delivery Velocity</span>
                        <span className="text-[#10B981] font-semibold">{completedPoints} / {totalPoints} SP Delivered ({completionPct}%)</span>
                      </div>
                      <div className="h-2.5 w-full bg-[#F1F5F9] rounded-full overflow-hidden">
                        <div
                          style={{ width: `${Math.min(100, completionPct)}%` }}
                          className="h-full bg-[#10B981] rounded-full transition-all duration-500"
                        />
                      </div>
                    </div>
                  </div>
                );
              }

              /* 6. TABLE VIEW */
              if (createdVsCompletedMode === 'TABLE') {
                return (
                  <div className="w-full py-2">
                    <div className="overflow-x-auto max-h-64 overflow-y-auto rounded-lg border border-[#DFE1E6]">
                      <table className="w-full text-left border-collapse text-xs">
                        <thead className="bg-[#FAFBFC] sticky top-0 border-b border-[#DFE1E6] z-10">
                          <tr>
                            <th className="py-2 px-3 font-bold text-[#172B4D]">Day / Sprint</th>
                            <th className="py-2 px-3 font-bold text-[#172B4D]">Date</th>
                            <th className="py-2 px-3 font-bold text-[#1F6FEB] text-right">Created SP</th>
                            <th className="py-2 px-3 font-bold text-[#10B981] text-right">Completed SP</th>
                            <th className="py-2 px-3 font-bold text-[#172B4D] text-right">Remaining SP</th>
                            <th className="py-2 px-3 font-bold text-[#5E6C84] text-center">Status</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-[#EBECF0]">
                          {dailyPointsData.map((d, idx) => {
                            const isToday = idx === todayIndex;
                            return (
                              <tr
                                key={`tbl-row-${idx}`}
                                className={`hover:bg-[#F8FAFC] transition-colors ${isToday ? 'bg-amber-50/40 font-semibold' : ''}`}
                              >
                                <td className="py-2 px-3 flex items-center gap-1.5">
                                  <span>{d.dayLabel}</span>
                                  {isToday && (
                                    <span className="text-[9px] font-bold text-white bg-[#FF5630] px-1.5 py-0.2 rounded">
                                      TODAY
                                    </span>
                                  )}
                                </td>
                                <td className="py-2 px-3 text-[#6B778C]">{d.date || '—'}</td>
                                <td className="py-2 px-3 text-right font-bold text-[#1F6FEB]">
                                  {d.createdVal > 0 ? `+${d.createdVal} SP` : '0 SP'}
                                </td>
                                <td className="py-2 px-3 text-right font-bold text-[#10B981]">
                                  {d.completedVal > 0 ? `${d.completedVal} SP` : '0 SP'}
                                </td>
                                <td className="py-2 px-3 text-right font-bold text-[#172B4D]">
                                  {d.actualRemaining} SP
                                </td>
                                <td className="py-2 px-3 text-center">
                                  {d.completedVal > 0 ? (
                                    <span className="text-[10px] font-bold text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded border border-emerald-200">
                                      Delivered
                                    </span>
                                  ) : d.createdVal > 0 ? (
                                    <span className="text-[10px] font-bold text-blue-700 bg-blue-50 px-2 py-0.5 rounded border border-blue-200">
                                      Added
                                    </span>
                                  ) : (
                                    <span className="text-[10px] text-[#94A3B8]">In Sprint</span>
                                  )}
                                </td>
                              </tr>
                            );
                          })}
                        </tbody>
                        <tfoot className="bg-[#FAFBFC] border-t-2 border-[#DFE1E6] font-semibold sticky bottom-0">
                          <tr>
                            <td className="py-2 px-3 text-[#172B4D]">Total</td>
                            <td className="py-2 px-3 text-[#6B778C]">{dailyPointsData.length} records</td>
                            <td className="py-2 px-3 text-right text-[#1F6FEB]">{totalPoints} SP</td>
                            <td className="py-2 px-3 text-right text-[#10B981]">{completedPoints} SP</td>
                            <td className="py-2 px-3 text-right text-[#172B4D]">{remainingPoints} SP</td>
                            <td className="py-2 px-3 text-center text-xs text-[#10B981]">{completionPct}%</td>
                          </tr>
                        </tfoot>
                      </table>
                    </div>
                  </div>
                );
              }

              /* 7. SVG CHART VIEW: BAR, LINE, AREA */
              return (
                <div className="w-full relative pt-2 pb-1">
                  <svg className="w-full h-auto overflow-visible" viewBox="0 0 850 215">
                    <defs>
                      {/* Gradients */}
                      <linearGradient id="spCreatedGradient" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="0%" stopColor="#1F6FEB" stopOpacity="0.25" />
                        <stop offset="100%" stopColor="#1F6FEB" stopOpacity="0.02" />
                      </linearGradient>
                      <linearGradient id="spCompletedGradient" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="0%" stopColor="#10B981" stopOpacity="0.35" />
                        <stop offset="100%" stopColor="#10B981" stopOpacity="0.02" />
                      </linearGradient>
                      {/* Tooltip Drop Shadow */}
                      <filter id="tooltipShadow" x="-15%" y="-15%" width="130%" height="130%">
                        <feDropShadow dx="0" dy="3" stdDeviation="4" floodColor="#091E42" floodOpacity="0.15" />
                      </filter>
                    </defs>

                    {/* Y-Axis Label */}
                    <text x={chartLeft} y={chartTop - 10} textAnchor="start" className="text-[10px] font-bold fill-[#69666D] tracking-wider">
                      STORY POINTS (SP)
                    </text>

                    {/* Grid Lines & Y-Axis Ticks */}
                    {ticks.map(tickVal => {
                      const y = getY(tickVal);
                      return (
                        <g key={tickVal}>
                          <line x1={chartLeft} y1={y} x2={chartRight} y2={y} stroke="#E3E8F3" strokeWidth="1" strokeDasharray="3,3" />
                          <text x={chartLeft - 10} y={y + 3.5} textAnchor="end" className="text-[10px] font-bold fill-[#69666D]">
                            {tickVal}
                          </text>
                        </g>
                      );
                    })}

                    {/* Y-Axis Vertical Baseline */}
                    <line x1={chartLeft} y1={chartTop} x2={chartLeft} y2={chartBottom} stroke="#E3E8F3" strokeWidth="1" />

                    {/* X-Axis Horizontal Baseline */}
                    <line x1={chartLeft} y1={chartBottom} x2={chartRight} y2={chartBottom} stroke="#E3E8F3" strokeWidth="1" />

                    {/* X-Axis Labels with Intelligent Spacing */}
                    {(() => {
                      const totalCount = dailyPointsData.length;
                      const step = totalCount > 50
                        ? 10
                        : totalCount > 25
                          ? 5
                          : totalCount > 14
                            ? 2
                            : 1;

                      // Minimum center-to-center SVG coordinate distance between labels to prevent overlap
                      const MIN_LABEL_GAP = 30;
                      const lastStepIndex = Math.floor((totalCount - 1) / step) * step;

                      return dailyPointsData.map((d, i) => {
                        const x = getX(i);
                        const isToday = i === todayIndex;
                        const isFirst = i === 0;
                        const isLast = i === totalCount - 1;
                        const isStep = i % step === 0;

                        const tooCloseToToday = todayIndex !== -1 && !isToday && Math.abs(x - getX(todayIndex)) < MIN_LABEL_GAP;

                        // Priority: Today > Regular Step Intervals (D0, D10... D80) > Non-step boundaries
                        let showLabel = false;
                        if (isToday) {
                          showLabel = true;
                        } else if (isStep) {
                          // Regular interval step (e.g. D0, D10, D20, D30... D70, D80)
                          showLabel = !tooCloseToToday;
                        } else if (isLast) {
                          // Only show the last day label if it is far enough from the last step (not colliding) and not near today
                          const closeToLastStep = Math.abs(x - getX(lastStepIndex)) < MIN_LABEL_GAP;
                          showLabel = !closeToLastStep && !tooCloseToToday;
                        }

                        const showTick = showLabel || totalCount <= 30;

                        return (
                          <g key={i}>
                            {showTick && (
                              <line
                                x1={x}
                                y1={chartBottom}
                                x2={x}
                                y2={chartBottom + (showLabel ? 5 : 3)}
                                stroke={isToday ? '#B42318' : '#E3E8F3'}
                                strokeWidth={isToday ? 1.5 : 1}
                              />
                            )}
                            {showLabel && (
                              <>
                                <text
                                  x={x}
                                  y={chartBottom + 16}
                                  textAnchor="middle"
                                  className={`text-[10px] font-bold ${isToday ? 'fill-[#B42318]' : 'fill-[#69666D]'}`}
                                >
                                  {d.dayLabel}
                                </text>
                                {d.date && (
                                  <text
                                    x={x}
                                    y={chartBottom + 27}
                                    textAnchor="middle"
                                    className={`text-[8.5px] font-medium ${isToday ? 'fill-[#B42318] font-bold' : 'fill-[#69666D]'}`}
                                  >
                                    {d.date.substring(5)}
                                  </text>
                                )}
                              </>
                            )}
                          </g>
                        );
                      });
                    })()}

                    {/* ==================== LINE & AREA TREND VIEW ==================== */}
                    {(createdVsCompletedMode === 'LINE' || createdVsCompletedMode === 'AREA') && (
                      <>
                        {/* 1. Story Points Created (Area + Line) */}
                        {createdVsCompletedMode === 'AREA' && createdAreaStr && (
                          <path d={createdAreaStr} fill="url(#spCreatedGradient)" />
                        )}
                        {createdPathStr && (
                          <path
                            d={createdPathStr}
                            fill="none"
                            stroke="#5785E0"
                            strokeWidth="3.5"
                            strokeLinecap="round"
                            strokeLinejoin="round"
                          />
                        )}
                        {/* Nodes for Created */}
                        {createdPointsList.map((p, i) => {
                          const isHovered = hoveredPointIndex === i;
                          const hasPoints = p.val > 0;
                          return (
                            <g key={`created-node-${i}`}>
                              <circle
                                cx={p.x}
                                cy={p.y}
                                r={isHovered ? 7 : (hasPoints ? 5 : 3.5)}
                                fill="white"
                                stroke="#5785E0"
                                strokeWidth={isHovered ? 3 : 2}
                                className="transition-all"
                              />
                              <circle cx={p.x} cy={p.y} r={isHovered ? 3.5 : (hasPoints ? 2.5 : 1.5)} fill="#5785E0" />
                            </g>
                          );
                        })}

                        {/* 2. Story Points Completed (Area + Line) */}
                        {createdVsCompletedMode === 'AREA' && completedAreaStr && (
                          <path d={completedAreaStr} fill="url(#spCompletedGradient)" />
                        )}
                        {completedPathStr && (
                          <path
                            d={completedPathStr}
                            fill="none"
                            stroke="#233D96"
                            strokeWidth="3.5"
                            strokeLinecap="round"
                            strokeLinejoin="round"
                          />
                        )}
                        {/* Nodes for Completed */}
                        {completedPointsList.map((p, i) => {
                          const isHovered = hoveredPointIndex === p.dayIndex;
                          const hasPoints = p.val > 0;
                          return (
                            <g key={`completed-node-${i}`}>
                              <circle
                                cx={p.x}
                                cy={p.y}
                                r={isHovered ? 7 : (hasPoints ? 5 : 3.5)}
                                fill="white"
                                stroke="#233D96"
                                strokeWidth={isHovered ? 3 : 2}
                                className="transition-all"
                              />
                              <circle cx={p.x} cy={p.y} r={isHovered ? 3.5 : (hasPoints ? 2.5 : 1.5)} fill="#233D96" />
                            </g>
                          );
                        })}
                      </>
                    )}

                    {/* ==================== BAR VIEW ==================== */}
                    {createdVsCompletedMode === 'BAR' && (() => {
                      const barWidth = Math.max(3.5, Math.min(18, (chartWidth / numDays) * 0.36));
                      const showEmptyDots = numDays <= 30;
                      return (
                        <>
                          {dailyPointsData.map((d, i) => {
                            const x = getX(i);
                            const isHovered = hoveredPointIndex === i;
                            const createdH = Math.max(0, chartBottom - getY(d.createdVal));
                            const completedH = Math.max(0, chartBottom - getY(d.completedVal));

                            return (
                              <g key={`bar-group-${i}`} opacity={isHovered ? 1 : 0.95}>
                                {/* Created Bar (Periwinkle Blue) */}
                                {d.createdVal > 0 ? (
                                  <rect
                                    x={x - barWidth - 1.5}
                                    y={chartBottom - createdH}
                                    width={barWidth}
                                    height={createdH}
                                    rx="1"
                                    fill="#A9C3F2"
                                    stroke={isHovered ? '#5785E0' : 'none'}
                                    strokeWidth={isHovered ? 1.5 : 0}
                                    className="transition-all"
                                  />
                                ) : (
                                  showEmptyDots && <circle cx={x - (barWidth / 2) - 1.5} cy={chartBottom - 1.5} r="1.5" fill="#E3E8F3" />
                                )}

                                {/* Completed Bar (Navy / Hover Blue) */}
                                {d.completedVal > 0 ? (
                                  <rect
                                    x={x + 1.5}
                                    y={chartBottom - completedH}
                                    width={barWidth}
                                    height={completedH}
                                    rx="1"
                                    fill="#233D96"
                                    stroke={isHovered ? '#1e293b' : 'none'}
                                    strokeWidth={isHovered ? 1.5 : 0}
                                    className="transition-all"
                                  />
                                ) : (
                                  showEmptyDots && <circle cx={x + (barWidth / 2) + 1.5} cy={chartBottom - 1.5} r="1.5" fill="#E3E8F3" />
                                )}
                              </g>
                            );
                          })}
                        </>
                      );
                    })()}

                    {/* ==================== TODAY MARKER ==================== */}
                    {todayIndex >= 0 && todayIndex < dailyPointsData.length && (() => {
                      const x = getX(todayIndex);
                      return (
                        <g key="today-marker">
                          <line
                            x1={x}
                            y1={chartTop - 4}
                            x2={x}
                            y2={chartBottom + 4}
                            stroke="#B42318"
                            strokeWidth="2"
                            strokeDasharray="4,4"
                          />
                          <rect
                            x={x - 19}
                            y={chartTop - 18}
                            width="38"
                            height="14"
                            rx="3"
                            fill="#B42318"
                          />
                          <text
                            x={x}
                            y={chartTop - 8}
                            textAnchor="middle"
                            fill="white"
                            fontSize="8"
                            fontWeight="bold"
                            letterSpacing="0.5"
                          >
                            TODAY
                          </text>
                        </g>
                      );
                    })()}

                    {/* ==================== INTERACTIVE HOVER STRIPS ==================== */}
                    {dailyPointsData.map((p, i) => {
                      const x = getX(i);
                      const stripWidth = chartWidth / numDays;
                      return (
                        <rect
                          key={`hover-strip-${i}`}
                          x={x - stripWidth / 2}
                          y={chartTop - 20}
                          width={stripWidth}
                          height={chartHeight + 50}
                          fill="transparent"
                          className="cursor-pointer"
                          onMouseEnter={() => setHoveredPointIndex(i)}
                          onMouseLeave={() => setHoveredPointIndex(null)}
                        />
                      );
                    })}

                    {/* Hover Guide Line */}
                    {hoveredPointIndex !== null && (
                      <line
                        x1={getX(hoveredPointIndex)}
                        y1={chartTop - 10}
                        x2={getX(hoveredPointIndex)}
                        y2={chartBottom + 10}
                        stroke="#2F4EB8"
                        strokeWidth="1.5"
                        strokeDasharray="3,3"
                        strokeOpacity="0.8"
                      />
                    )}

                    {/* Unified Date & Story Points Tooltip on Hover - Medium Size */}
                    {hoveredPointIndex !== null && (() => {
                      const d = dailyPointsData[hoveredPointIndex];
                      if (!d) return null;
                      const x = getX(hoveredPointIndex);
                      const tipWidth = 175;
                      const tipHeight = 65;
                      const tipX = Math.max(chartLeft + 2, Math.min(chartRight - tipWidth - 2, x - (tipWidth / 2)));

                      const highestVal = Math.max(d.createdVal || 0, d.completedVal || 0);
                      const highestY = getY(highestVal);
                      const tipY = Math.max(chartTop - 18, Math.min(chartBottom - tipHeight - 4, highestY - tipHeight - 6));

                      return (
                        <g className="pointer-events-none transition-all">
                          {/* Tooltip Card Box */}
                          <rect
                            x={tipX}
                            y={tipY}
                            width={tipWidth}
                            height={tipHeight}
                            rx="6"
                            fill="#FFFFFF"
                            stroke="#E3E8F3"
                            strokeWidth="1"
                            filter="url(#tooltipShadow)"
                          />

                          {/* Header: Date */}
                          <text
                            x={tipX + 12}
                            y={tipY + 18}
                            fontSize="12"
                            fontWeight="bold"
                            fill="#2A262C"
                          >
                            {d.dayLabel} {d.date ? `• ${d.date}` : ''}
                          </text>

                          {/* Created SP */}
                          <circle cx={tipX + 16} cy={tipY + 35} r="3.5" fill="#A9C3F2" />
                          <text
                            x={tipX + 26}
                            y={tipY + 38.5}
                            fontSize="10.5"
                            fontWeight="600"
                            fill="#69666D"
                          >
                            Created:
                          </text>
                          <text
                            x={tipX + tipWidth - 12}
                            y={tipY + 38.5}
                            textAnchor="end"
                            fontSize="10.5"
                            fontWeight="bold"
                            fill="#2F4EB8"
                          >
                            {d.createdVal || 0} SP
                          </text>

                          {/* Completed SP */}
                          <circle cx={tipX + 16} cy={tipY + 50} r="3.5" fill="#233D96" />
                          <text
                            x={tipX + 26}
                            y={tipY + 53.5}
                            fontSize="10.5"
                            fontWeight="600"
                            fill="#69666D"
                          >
                            Completed:
                          </text>
                          <text
                            x={tipX + tipWidth - 12}
                            y={tipY + 53.5}
                            textAnchor="end"
                            fontSize="10.5"
                            fontWeight="bold"
                            fill="#233D96"
                          >
                            {d.completedVal || 0} SP
                          </text>
                        </g>
                      );
                    })()}
                  </svg>

                  {/* Clean Legend Bar directly below the graph */}
                  <div className="flex flex-wrap items-center justify-center gap-3 sm:gap-7 px-2 sm:px-6 pt-2 pb-1">
                    <div className="flex items-center gap-2">
                      <div className="w-3.5 h-3.5 rounded-full bg-[#A9C3F2]"></div>
                      <span className="text-xs font-bold text-[#2A262C]">Story points created</span>
                    </div>
                    <div className="flex items-center gap-2">
                      <div className="w-3.5 h-3.5 rounded-full bg-[#233D96]"></div>
                      <span className="text-xs font-bold text-[#2A262C]">Story points completed</span>
                    </div>
                    <div className="flex items-center gap-2">
                      <div className="w-3 h-1 border-b-2 border-dashed border-[#B42318]"></div>
                      <span className="text-xs font-bold text-[#69666D]">Today</span>
                    </div>
                  </div>
                </div>
              );
            })()}

          </div>

          {/* STATUS BREAKDOWN */}
          <div className="bg-white p-[16px] sm:p-5 rounded-[9px] border border-[#E3E8F3] shadow-2xs break-inside-avoid flex flex-col justify-between h-full min-w-0">
            {(() => {
              const doneCount = tasks.filter(t => {
                const s = (t.status || '').toUpperCase().replace('_', ' ');
                return s === 'DONE' || s === 'COMPLETED';
              }).length;
              const inProgCount = tasks.filter(t => {
                const s = (t.status || '').toUpperCase().replace('_', ' ');
                return s === 'IN PROGRESS';
              }).length;
              const todoCount = tasks.filter(t => {
                const s = (t.status || '').toUpperCase().replace('_', ' ');
                return s === 'TO DO' || !s || (s !== 'DONE' && s !== 'COMPLETED' && s !== 'IN PROGRESS');
              }).length;

              const statusItems = [
                { label: 'Done', count: doneCount, color: '#233D96' },
                { label: 'In Progress', count: inProgCount, color: '#A9C3F2' },
                { label: 'To Do', count: todoCount, color: '#E3E8F3' }
              ];

              const totalTasks = tasks.length;
              const radius = 38;
              const circumference = 2 * Math.PI * radius;
              let cumulativeRatio = 0;
              const activeStatusItems = statusItems.filter(s => s.count > 0);

              return (
                <>
                  <div>
                    {/* Header */}
                    <div className="flex items-center justify-between mb-2 gap-2">
                      <div className="min-w-0">
                        <h3 className="text-sm font-semibold text-[#2A262C]">Task Status Breakdown</h3>
                        <p className="text-[10px] text-[#69666D] truncate">
                          {selectedSprintId === 'all' ? 'All sprints' : currentSprint?.name} • {tasks.length} total tasks
                        </p>
                      </div>

                      <div className="flex items-center gap-1.5 shrink-0">
                        {/* Chart Type Dropdown matching design */}
                        <div className="relative" ref={taskStatusDropdownRef}>
                          {(() => {
                            const activeOption = CREATED_VS_COMPLETED_CHART_OPTIONS.find(o => o.id === taskStatusChartMode) || CREATED_VS_COMPLETED_CHART_OPTIONS[4];
                            return (
                              <button
                                type="button"
                                onClick={() => setIsTaskStatusDropdownOpen(!isTaskStatusDropdownOpen)}
                                className="h-7 px-2.5 rounded-[6px] border border-[#E3E8F3] bg-white hover:bg-[#F8FAFE] text-[11px] font-semibold text-[#2A262C] flex items-center gap-1.5 shadow-2xs transition-all cursor-pointer"
                              >
                                <span className="shrink-0">{activeOption.icon}</span>
                                <span>{activeOption.label}</span>
                                {isTaskStatusDropdownOpen ? (
                                  <ChevronUp size={12} className="text-[#69666D]" />
                                ) : (
                                  <ChevronDown size={12} className="text-[#69666D]" />
                                )}
                              </button>
                            );
                          })()}

                          {/* Dropdown Menu */}
                          {isTaskStatusDropdownOpen && (
                            <div className="absolute right-0 top-full mt-1.5 w-36 bg-white rounded-[9px] border border-[#E3E8F3] shadow-xl py-1 z-50 animate-in fade-in zoom-in-95 duration-100">
                              {CREATED_VS_COMPLETED_CHART_OPTIONS.map(opt => {
                                const isSelected = taskStatusChartMode === opt.id;
                                return (
                                  <button
                                    key={opt.id}
                                    type="button"
                                    onClick={() => {
                                      setTaskStatusChartMode(opt.id);
                                      setIsTaskStatusDropdownOpen(false);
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

                        {totalTasks > 0 && (
                          <span className="text-[10px] font-bold px-2 py-0.5 rounded-[4px] border shrink-0 bg-[#EFF3FD] text-[#233D96] border-[#D1E7FC]">
                            {Math.round((doneCount / totalTasks) * 100)}% Done
                          </span>
                        )}
                      </div>
                    </div>

                    {/* Chart Area according to taskStatusChartMode */}
                    <div className="my-2.5">
                      {/* 1. DONUT VIEW */}
                      {taskStatusChartMode === 'DONUT' && (
                        <div className="flex items-center justify-center my-2">
                          <div className="relative w-32 h-32 flex items-center justify-center">
                            <svg className="w-full h-full -rotate-90 overflow-visible" viewBox="0 0 100 100">
                              <circle cx="50" cy="50" r={radius} fill="transparent" stroke="#EFF3FD" strokeWidth="11" />
                              {totalTasks > 0 && statusItems.map((s, idx) => {
                                if (s.count <= 0) return null;
                                const ratio = s.count / totalTasks;
                                const sliceLength = ratio * circumference;
                                const hasMultiple = activeStatusItems.length > 1;
                                const dashLength = Math.max(0, sliceLength - (hasMultiple ? 2 : 0));
                                const strokeDasharray = `${dashLength} ${circumference}`;
                                const strokeDashoffset = -cumulativeRatio * circumference;
                                cumulativeRatio += ratio;

                                return (
                                  <circle
                                    key={idx}
                                    cx="50"
                                    cy="50"
                                    r={radius}
                                    fill="transparent"
                                    stroke={s.color}
                                    strokeWidth="11"
                                    strokeDasharray={strokeDasharray}
                                    strokeDashoffset={strokeDashoffset}
                                    className="transition-all duration-700"
                                  />
                                );
                              })}
                            </svg>
                            <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none">
                              <span className="text-xl font-medium tracking-[-0.7px] text-[#2A262C] leading-none">{doneCount}</span>
                              <span className="text-[9px] font-bold text-[#69666D] uppercase tracking-wider mt-0.5">Done</span>
                            </div>
                          </div>
                        </div>
                      )}

                      {/* 2. PIE CHART VIEW */}
                      {taskStatusChartMode === 'PIE' && (() => {
                        const pieSlices = statusItems.filter(s => s.count > 0);
                        const displayPie = pieSlices.length > 0 ? pieSlices : [{ label: 'None', count: 1, color: '#DFE1E6' }];
                        const cx = 50, cy = 50, r = 40;
                        let curAngle = -90;

                        return (
                          <div className="flex items-center justify-center my-2">
                            <div className="relative w-32 h-32 flex items-center justify-center">
                              <svg className="w-full h-full overflow-visible" viewBox="0 0 100 100">
                                {displayPie.length === 1 ? (
                                  <circle cx={cx} cy={cy} r={r} fill={displayPie[0].color} stroke="#FFFFFF" strokeWidth="1.5" />
                                ) : (
                                  displayPie.map((slice, idx) => {
                                    const sliceAngle = (slice.count / Math.max(totalTasks, 1)) * 360;
                                    const startRad = (curAngle * Math.PI) / 180;
                                    const endRad = ((curAngle + sliceAngle) * Math.PI) / 180;
                                    curAngle += sliceAngle;

                                    const x1 = cx + r * Math.cos(startRad);
                                    const y1 = cy + r * Math.sin(startRad);
                                    const x2 = cx + r * Math.cos(endRad);
                                    const y2 = cy + r * Math.sin(endRad);
                                    const largeArc = sliceAngle > 180 ? 1 : 0;

                                    return (
                                      <path
                                        key={`ts-pie-${idx}`}
                                        d={`M ${cx} ${cy} L ${x1} ${y1} A ${r} ${r} 0 ${largeArc} 1 ${x2} ${y2} Z`}
                                        fill={slice.color}
                                        stroke="#FFFFFF"
                                        strokeWidth="1.5"
                                        className="transition-all duration-500"
                                      />
                                    );
                                  })
                                )}
                              </svg>
                            </div>
                          </div>
                        );
                      })()}

                      {/* 3. BAR CHART VIEW */}
                      {taskStatusChartMode === 'BAR' && (() => {
                        const maxVal = Math.max(...statusItems.map(s => s.count), 1);
                        return (
                          <div className="py-2 px-1">
                            <div className="h-28 flex items-end justify-around gap-2 pb-1 border-b border-[#EBECF0]">
                              {statusItems.map((s, idx) => {
                                const hPct = Math.round((s.count / maxVal) * 80);
                                return (
                                  <div key={idx} className="flex-1 flex flex-col items-center justify-end h-full">
                                    <span className="text-[11px] font-bold text-[#172B4D] mb-1">{s.count}</span>
                                    <div
                                      style={{ height: `${Math.max(6, hPct)}%`, backgroundColor: s.color }}
                                      className="w-8 rounded-t-md transition-all duration-500 shadow-2xs"
                                    />
                                    <span className="text-[10px] font-bold text-[#5E6C84] mt-1.5 truncate max-w-[65px] text-center">
                                      {s.label}
                                    </span>
                                  </div>
                                );
                              })}
                            </div>
                          </div>
                        );
                      })()}

                      {/* 4. LINE & 5. AREA VIEW */}
                      {(taskStatusChartMode === 'LINE' || taskStatusChartMode === 'AREA') && (() => {
                        // Plot To Do -> In Progress -> Done
                        const ordered = [statusItems[2], statusItems[1], statusItems[0]]; // To Do, In Progress, Done
                        const maxCount = Math.max(...ordered.map(s => s.count), 1);
                        const pts = ordered.map((item, i) => {
                          const x = 30 + i * 70; // 30, 100, 170
                          const y = 75 - (item.count / maxCount) * 55;
                          return { x, y, ...item };
                        });
                        const pathD = `M ${pts[0].x} ${pts[0].y} L ${pts[1].x} ${pts[1].y} L ${pts[2].x} ${pts[2].y}`;
                        const areaD = `M ${pts[0].x} 80 L ${pts[0].x} ${pts[0].y} L ${pts[1].x} ${pts[1].y} L ${pts[2].x} ${pts[2].y} L ${pts[2].x} 80 Z`;

                        return (
                          <div className="py-1">
                            <svg className="w-full h-28 overflow-visible" viewBox="0 0 200 95">
                              <defs>
                                <linearGradient id="taskStatusAreaGrad" x1="0" y1="0" x2="0" y2="1">
                                  <stop offset="0%" stopColor="#1F6FEB" stopOpacity="0.25" />
                                  <stop offset="100%" stopColor="#1F6FEB" stopOpacity="0.02" />
                                </linearGradient>
                              </defs>
                              {/* Baseline */}
                              <line x1="20" y1="80" x2="180" y2="80" stroke="#EBECF0" strokeWidth="1" />

                              {/* Area fill */}
                              {taskStatusChartMode === 'AREA' && (
                                <path d={areaD} fill="url(#taskStatusAreaGrad)" />
                              )}

                              {/* Line path */}
                              <path d={pathD} fill="none" stroke="#1F6FEB" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />

                              {/* Nodes */}
                              {pts.map((p, i) => (
                                <g key={i}>
                                  <circle cx={p.x} cy={p.y} r="4.5" fill="white" stroke={p.color} strokeWidth="2.5" />
                                  <text x={p.x} y={p.y - 7} textAnchor="middle" className="text-[10px] font-bold fill-[#172B4D]">
                                    {p.count}
                                  </text>
                                  <text x={p.x} y="92" textAnchor="middle" className="text-[9px] font-bold fill-[#6B778C]">
                                    {p.label}
                                  </text>
                                </g>
                              ))}
                            </svg>
                          </div>
                        );
                      })()}

                      {/* 6. FUNNEL VIEW */}
                      {taskStatusChartMode === 'FUNNEL' && (() => {
                        const activeTotal = inProgCount + doneCount;
                        return (
                          <div className="space-y-1.5 py-1">
                            <div className="bg-blue-50 border border-blue-200 rounded p-1.5 flex items-center justify-between text-xs">
                              <span className="text-[10px] font-bold text-[#172B4D]">1. Total Tasks</span>
                              <span className="text-xs font-bold text-[#1F6FEB]">{totalTasks} (100%)</span>
                            </div>
                            <div className="bg-indigo-50 border border-indigo-200 rounded p-1.5 flex items-center justify-between text-xs" style={{ width: `${Math.max(40, totalTasks > 0 ? (activeTotal / totalTasks) * 100 : 0)}%` }}>
                              <span className="text-[10px] font-bold text-[#172B4D]">2. Active</span>
                              <span className="text-xs font-bold text-[#6366F1]">{activeTotal}</span>
                            </div>
                            <div className="bg-emerald-50 border border-emerald-200 rounded p-1.5 flex items-center justify-between text-xs" style={{ width: `${Math.max(30, totalTasks > 0 ? (doneCount / totalTasks) * 100 : 0)}%` }}>
                              <span className="text-[10px] font-bold text-[#10B981]">3. Done</span>
                              <span className="text-xs font-bold text-[#10B981]">{doneCount}</span>
                            </div>
                          </div>
                        );
                      })()}

                      {/* 7. PYRAMID VIEW */}
                      {taskStatusChartMode === 'PYRAMID' && (
                        <div className="flex flex-col items-center space-y-1 py-1 max-w-[200px] mx-auto">
                          <div className="w-[50%] bg-emerald-50 border border-emerald-300 rounded-t p-1.5 text-center shadow-2xs">
                            <span className="text-[9px] font-bold text-emerald-800">Done</span>
                            <p className="text-xs font-bold text-emerald-700">{doneCount}</p>
                          </div>
                          <div className="w-[75%] bg-blue-50 border border-blue-300 rounded-xs p-1.5 text-center shadow-2xs">
                            <span className="text-[9px] font-bold text-blue-800">In Progress</span>
                            <p className="text-xs font-bold text-blue-700">{inProgCount}</p>
                          </div>
                          <div className="w-full bg-amber-50 border border-amber-300 rounded-b p-1.5 text-center shadow-2xs">
                            <span className="text-[9px] font-bold text-amber-800">To Do</span>
                            <p className="text-xs font-bold text-amber-700">{todoCount}</p>
                          </div>
                        </div>
                      )}

                      {/* 8. COUNT VIEW */}
                      {taskStatusChartMode === 'COUNT' && (
                        <div className="grid grid-cols-3 gap-1.5 py-1">
                          {statusItems.map((s, idx) => {
                            const pct = totalTasks > 0 ? Math.round((s.count / totalTasks) * 100) : 0;
                            return (
                              <div key={idx} className="bg-[#F8FAFC] border border-[#DFE1E6] rounded-lg p-2 text-center">
                                <span className="text-[9px] font-bold uppercase truncate block text-[#6B778C]">{s.label}</span>
                                <span className="text-lg font-medium tracking-[-0.5px] block mt-0.5" style={{ color: s.color }}>{s.count}</span>
                                <span className="text-[9px] text-[#5E6C84]">{pct}%</span>
                              </div>
                            );
                          })}
                        </div>
                      )}

                      {/* 9. TABLE VIEW */}
                      {taskStatusChartMode === 'TABLE' && (
                        <div className="overflow-x-auto rounded border border-[#DFE1E6] text-xs py-0.5">
                          <table className="w-full text-left text-[11px]">
                            <thead className="bg-[#FAFBFC] border-b border-[#DFE1E6]">
                              <tr>
                                <th className="py-1 px-2 font-bold text-[#172B4D]">Status</th>
                                <th className="py-1 px-2 font-bold text-[#172B4D] text-right">Tasks</th>
                                <th className="py-1 px-2 font-bold text-[#172B4D] text-right">Share</th>
                              </tr>
                            </thead>
                            <tbody className="divide-y divide-[#EBECF0]">
                              {statusItems.map((s, idx) => (
                                <tr key={idx} className="hover:bg-[#F8FAFC]">
                                  <td className="py-1 px-2 flex items-center gap-1.5">
                                    <span className="w-2 h-2 rounded-full" style={{ backgroundColor: s.color }}></span>
                                    <span>{s.label}</span>
                                  </td>
                                  <td className="py-1 px-2 text-right font-semibold" style={{ color: s.color }}>{s.count}</td>
                                  <td className="py-1 px-2 text-right text-[#6B778C]">
                                    {totalTasks > 0 ? Math.round((s.count / totalTasks) * 100) : 0}%
                                  </td>
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        </div>
                      )}
                    </div>

                    {/* Breakdown Rows with Mini Progress Bars */}
                    <div className="w-full space-y-2.5 my-2">
                      {statusItems.map((s, i) => {
                        const pct = totalTasks > 0 ? Math.round((s.count / totalTasks) * 100) : 0;
                        return (
                          <div key={i} className="space-y-1">
                            <div className="flex items-center justify-between text-xs">
                              <div className="flex items-center gap-1.5">
                                <span className="w-2 h-2 rounded-full shrink-0" style={{ backgroundColor: s.color }} />
                                <span className="text-[11px] font-bold text-[#2A262C]">{s.label}</span>
                              </div>
                              <div className="flex items-center gap-1.5">
                                <span className="text-[11px] font-bold text-[#2A262C]">{s.count}</span>
                                <span className="text-[10px] text-[#69666D] font-semibold">({pct}%)</span>
                              </div>
                            </div>
                            <div className="w-full h-1.5 rounded-none overflow-hidden">
                              <svg className="w-full h-1.5" style={{ height: '6px', display: 'block' }}>
                                <rect x="0" y="0" width="100%" height="6" fill="#EFF3FD" />
                                {pct > 0 && (
                                  <rect
                                    x="0"
                                    y="0"
                                    width={`${pct}%`}
                                    height="6"
                                    fill={s.color}
                                    className="transition-all duration-500"
                                  />
                                )}
                              </svg>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>

                  {/* Bottom Health Strip */}
                  <div className="mt-3 pt-2.5 border-t border-[#E3E8F3] flex items-center justify-between text-[10px]">
                    <span className="font-bold text-[#69666D] uppercase tracking-wider">Sprint Health</span>
                    <span className="font-bold text-[#2A262C]">
                      {doneCount} of {totalTasks} resolved
                      {totalTasks - doneCount > 0 && (
                        <span className="text-[#69666D] font-normal ml-1">({totalTasks - doneCount} open)</span>
                      )}
                    </span>
                  </div>
                </>
              );
            })()}
          </div>
        </div>


        {/* 4. SCOPE CHANGE HISTORY & AUDIT LOG */}
        <div className="bg-white p-[16px] sm:p-5 rounded-[9px] border border-[#E3E8F3] shadow-2xs break-inside-avoid min-w-0">
          <div className="flex flex-wrap items-center justify-between gap-3.5 mb-3">
            <div className="flex items-center gap-2.5 min-w-0">
              <span className="text-[#2F4EB8] flex items-center justify-center shrink-0">
                <History size={18} />
              </span>
              <div className="min-w-0">
                <h3 className="text-sm font-semibold text-[#2A262C]">Scope Change History</h3>
                <p className="text-[10px] text-[#69666D]">Audit trail of mid-sprint task additions, scope reductions, and point revisions</p>
              </div>
            </div>

            {/* Filter Tabs & View all toggle */}
            <div className="flex flex-wrap items-center gap-2">
              <div className="flex items-center gap-1.5 bg-[#F8FAFE] p-1 rounded-[6px] border border-[#E3E8F3]">
                {[
                  { id: 'ALL', label: 'All' },
                  { id: 'ADDED', label: 'Added' },
                  { id: 'ESTIMATION', label: 'Estimation' }
                ].map(f => (
                  <button
                    key={f.id}
                    onClick={() => setScopeFilter(f.id as any)}
                    className={`px-3 py-1 rounded-[4px] text-[10px] font-bold transition-all cursor-pointer ${scopeFilter === f.id
                      ? 'bg-white text-[#233D96] shadow-2xs'
                      : 'text-[#69666D] hover:text-[#2A262C]'
                      }`}
                  >
                    {f.label}
                  </button>
                ))}
              </div>

              {hasMoreThan5ScopeChanges && (
                <button
                  type="button"
                  onClick={() => setShowAllScopeChanges(!showAllScopeChanges)}
                  className="text-[11px] font-semibold text-[#2F4EB8] hover:underline flex items-center gap-1 shrink-0 ml-1 cursor-pointer"
                  title={showAllScopeChanges ? 'Show first 5' : `View all (${filteredScopeChanges.length})`}
                >
                  <span>{showAllScopeChanges ? 'Show first 5' : `View all (${filteredScopeChanges.length})`}</span>
                  <ArrowRight size={12} className={showAllScopeChanges ? '-rotate-90 transition-transform' : 'transition-transform'} />
                </button>
              )}
            </div>
          </div>

          {/* Table */}
          {filteredScopeChanges.length === 0 ? (
            <div className="p-8 text-center bg-[#F8FAFE] border border-dashed border-[#E3E8F3] rounded-[9px] text-[#69666D]">
              <GitCommit size={28} className="mx-auto mb-2 text-[#69666D]" />
              <p className="text-xs font-bold text-[#2A262C]">No Scope Changes Recorded</p>
              <p className="text-[11px] text-[#69666D] mt-0.5">Tasks created, deleted, or re-estimated during the sprint will appear here in real time.</p>
            </div>
          ) : (
            <>
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-[#E3E8F3] text-[10px] font-bold text-[#69666D] uppercase tracking-wider bg-[#F8FAFE]">
                      <th className="py-2.5 px-3">Date & Time</th>
                      <th className="py-2.5 px-3">Task / Story</th>
                      <th className="py-2.5 px-3">Change Type</th>
                      <th className="py-2.5 px-3 text-right">Previous</th>
                      <th className="py-2.5 px-3 text-right">New</th>
                      <th className="py-2.5 px-3 text-right">Difference</th>
                      <th className="py-2.5 px-3">Changed By</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E3E8F3] text-xs">
                    {displayedScopeChanges.map((change) => {
                      const diff = change.pointsDiff || 0;
                      const isPlus = diff > 0;
                      const isMinus = diff < 0;

                      return (
                        <tr key={change.id} className="hover:bg-[#F8FAFE] transition-colors">
                          <td className="py-2.5 px-3 text-[11px] text-[#69666D] whitespace-nowrap">
                            {change.changedAt ? new Date(change.changedAt).toLocaleString() : 'N/A'}
                          </td>
                          <td className="py-2.5 px-3">
                            <div className="flex items-center gap-1.5">
                              {change.taskKey && (
                                <span className="font-mono text-[11px] font-bold text-[#2F4EB8]">
                                  {change.taskKey}
                                </span>
                              )}
                              <span className="font-medium text-[#2A262C] truncate max-w-xs" title={change.taskTitle}>
                                {change.taskTitle || (change.taskId ? `Task #${change.taskId}` : 'Sprint Item')}
                              </span>
                            </div>
                          </td>
                          <td className="py-2.5 px-3 whitespace-nowrap">
                            {change.changeType === 'TASK_ADDED' ? (
                              <span className="px-2 py-0.5 bg-[#F8FAFE] text-[#2A262C] text-[10px] font-semibold rounded-[4px] border border-[#E3E8F3]">
                                Task Added
                              </span>
                            ) : change.changeType === 'TASK_REMOVED' ? (
                              <span className="px-2 py-0.5 bg-[#EFF3FD] text-[#B42318] text-[10px] font-semibold rounded-[4px]">
                                Task Removed
                              </span>
                            ) : change.changeType === 'POINTS_INCREASED' ? (
                              <span className="px-2 py-0.5 bg-[#EFF3FD] text-[#233D96] text-[10px] font-semibold rounded-[4px]">
                                Points Increased
                              </span>
                            ) : change.changeType === 'POINTS_DECREASED' ? (
                              <span className="px-2 py-0.5 bg-[#EFF3FD] text-[#2F4EB8] text-[10px] font-semibold rounded-[4px]">
                                Points Decreased
                              </span>
                            ) : change.changeType === 'TASK_REOPENED' ? (
                              <span className="px-2 py-0.5 bg-[#EFF3FD] text-[#233D96] text-[10px] font-semibold rounded-[4px]">
                                Task Reopened
                              </span>
                            ) : change.changeType === 'TASK_COMPLETED' ? (
                              <span className="px-2 py-0.5 bg-[#EFF3FD] text-[#233D96] text-[10px] font-semibold rounded-[4px]">
                                Task Completed
                              </span>
                            ) : (
                              <span className="px-2 py-0.5 bg-[#F8FAFE] text-[#69666D] text-[10px] font-semibold rounded-[4px] border border-[#E3E8F3]">
                                {change.changeType}
                              </span>
                            )}
                          </td>
                          <td className="py-2.5 px-3 text-right text-[11px] text-[#69666D]">
                            {change.fromPoints !== null && change.fromPoints !== undefined ? `${change.fromPoints} SP` : '-'}
                          </td>
                          <td className="py-2.5 px-3 text-right text-[11px] font-bold text-[#2A262C]">
                            {change.toPoints !== null && change.toPoints !== undefined ? `${change.toPoints} SP` : '-'}
                          </td>
                          <td className={`py-2.5 px-3 text-right text-[11px] font-bold ${isPlus ? 'text-[#2F4EB8]' : isMinus ? 'text-[#B42318]' : 'text-[#2A262C]'
                            }`}>
                            {isPlus ? `+${diff} SP` : isMinus ? `${diff} SP` : '0 SP'}
                          </td>
                          <td className="py-2.5 px-3 text-[11px] text-[#69666D] whitespace-nowrap">
                            {change.changedBy || 'System'}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>

              {hasMoreThan5ScopeChanges && (
                <div className="mt-3 pt-2.5 border-t border-[#DFE1E6] flex items-center justify-between">
                  <span className="text-[11px] text-[#5E6C84]">
                    Showing {displayedScopeChanges.length} of {filteredScopeChanges.length} scope changes
                  </span>
                  <button
                    type="button"
                    onClick={() => setShowAllScopeChanges(!showAllScopeChanges)}
                    className="text-[11px] font-bold text-[#2F4EB8] hover:text-[#233D96] hover:underline flex items-center gap-1 cursor-pointer transition-colors"
                  >
                    <span>{showAllScopeChanges ? 'Show first 5 only' : `View all ${filteredScopeChanges.length} changes`}</span>
                    <ArrowRight size={12} className={showAllScopeChanges ? '-rotate-90 transition-transform' : 'transition-transform'} />
                  </button>
                </div>
              )}
            </>
          )}
        </div>

        {/* 5. SPRINT HISTORY & PRIORITIES (3 Cards in One Line) */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3.5 break-inside-avoid">
          {/* CARD 1: SPRINT HISTORY */}
          {(() => {
            const hasMoreThan5 = sprintHistory.length > 5;
            const displayedSprints = showAllSprints ? sprintHistory : sprintHistory.slice(-5);

            return (
              <div className="bg-white py-3.5 px-4 rounded-[9px] border border-[#E3E8F3] shadow-2xs flex flex-col justify-between">
                <div>
                  <div className="flex items-center justify-between mb-3">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <span className="text-[#2F4EB8] flex items-center justify-center shrink-0">
                        <History size={16} />
                      </span>
                      <div className="min-w-0">
                        <h3 className="text-sm font-semibold text-[#2A262C] truncate">Sprint History</h3>
                        <p className="text-[10px] text-[#69666D] truncate">
                          {hasMoreThan5 && !showAllSprints ? `Last 5 of ${sprintHistory.length} sprints` : 'Completed story points per sprint'}
                        </p>
                      </div>
                    </div>

                    {hasMoreThan5 && (
                      <button
                        type="button"
                        onClick={() => setShowAllSprints(!showAllSprints)}
                        className="text-[11px] font-semibold text-[#2F4EB8] hover:underline flex items-center gap-1 shrink-0 ml-1 cursor-pointer"
                      >
                        <span>{showAllSprints ? 'Show recent' : `View all (${sprintHistory.length})`}</span>
                        <ArrowRight size={12} className={showAllSprints ? '-rotate-90 transition-transform' : 'transition-transform'} />
                      </button>
                    )}
                  </div>

                  <div className={`space-y-2.5 my-1 ${showAllSprints ? 'max-h-[170px] overflow-y-auto pr-1' : ''}`}>
                    {displayedSprints.length === 0 ? (
                      <p className="text-xs text-[#69666D] py-2">No completed sprints yet</p>
                    ) : (
                      displayedSprints.map((s, i) => (
                        <div key={i} className="flex items-center gap-2.5">
                          <div className="w-18 shrink-0">
                            <p className="text-[11px] font-bold text-[#2A262C] truncate">{s.name}</p>
                            <p className="text-[9px] text-[#69666D] truncate">{s.startDate} - {s.endDate}</p>
                          </div>
                          <div className="flex-1 h-2 bg-[#EFF3FD] rounded-full overflow-hidden flex">
                            <div className="h-full bg-[#233D96]" style={{ width: `${s.points > 0 ? (s.donePoints / s.points) * 100 : 0}%` }}></div>
                          </div>
                          <div className="w-12 text-right shrink-0">
                            <span className="text-[11px] font-bold text-[#2A262C]">{s.donePoints} pts</span>
                          </div>
                        </div>
                      ))
                    )}
                  </div>
                </div>
              </div>
            );
          })()}

          {/* CARD 2: TASK PRIORITY BREAKDOWN */}
          {(() => {
            const priorityItems = [
              { key: 'HIGH', label: 'High', count: priorityBreakdown.HIGH || 0, color: '#B42318' },
              { key: 'MEDIUM', label: 'Medium', count: priorityBreakdown.MEDIUM || 0, color: '#5785E0' },
              { key: 'LOW', label: 'Low', count: priorityBreakdown.LOW || 0, color: '#A9C3F2' }
            ];
            const totalPriority = priorityItems.reduce((acc, curr) => acc + curr.count, 0);
            const radius = 40;
            const circumference = 2 * Math.PI * radius;
            let cumulativeRatio = 0;
            const activeItems = priorityItems.filter(p => p.count > 0);

            return (
              <div className="bg-white py-3.5 px-4 rounded-[9px] border border-[#E3E8F3] shadow-2xs flex flex-col justify-between">
                <div>
                  {/* Header */}
                  <div className="flex items-center justify-between mb-3">
                    <div className="flex items-center gap-2 min-w-0">
                      <span className="text-[#2F4EB8] flex items-center justify-center shrink-0">
                        <Layers size={16} />
                      </span>
                      <div className="min-w-0">
                        <h3 className="text-sm font-semibold text-[#2A262C] truncate">Task Priority Breakdown</h3>
                        <p className="text-[10px] text-[#69666D] truncate">
                          {priorityViewMode === 'BAR' ? 'Task priority in bars' : 'Distribution of tasks by priority'}
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0 ml-1">
                      {/* View Switcher: Donut vs Bars Dropdown */}
                      <div className="relative" ref={priorityDropdownRef}>
                        {(() => {
                          const activeOption = DONUT_BAR_OPTIONS.find(o => o.id === priorityViewMode) || DONUT_BAR_OPTIONS[0];
                          return (
                            <button
                              type="button"
                              onClick={() => setIsPriorityDropdownOpen(!isPriorityDropdownOpen)}
                              className="h-7 px-2.5 rounded-[6px] border border-[#E3E8F3] bg-white hover:bg-[#F8FAFE] text-[11px] font-semibold text-[#2A262C] flex items-center gap-1.5 shadow-2xs transition-all cursor-pointer"
                            >
                              <span className="shrink-0">{activeOption.icon}</span>
                              <span>{activeOption.label}</span>
                              {isPriorityDropdownOpen ? (
                                <ChevronUp size={12} className="text-[#69666D]" />
                              ) : (
                                <ChevronDown size={12} className="text-[#69666D]" />
                              )}
                            </button>
                          );
                        })()}

                        {/* Dropdown Menu */}
                        {isPriorityDropdownOpen && (
                          <div className="absolute right-0 top-full mt-1.5 w-28 bg-white rounded-[9px] border border-[#E3E8F3] shadow-xl py-1 z-50 animate-in fade-in zoom-in-95 duration-100">
                            {DONUT_BAR_OPTIONS.map(opt => {
                              const isSelected = priorityViewMode === opt.id;
                              return (
                                <button
                                  key={opt.id}
                                  type="button"
                                  onClick={() => {
                                    setPriorityViewMode(opt.id);
                                    setIsPriorityDropdownOpen(false);
                                  }}
                                  className={`w-[calc(100%-8px)] mx-1 px-2.5 py-1.5 rounded-lg text-xs flex items-center gap-2 transition-colors cursor-pointer text-left ${isSelected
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
                    </div>
                  </div>

                  {priorityViewMode === 'BAR' ? (
                    /* BAR CHART VIEW */
                    <div key="priority-bar-view" className="w-full my-1">
                      {/* Sub-header with Sub-toggle & Legend (if multiple sprints and All Sprints selected) */}
                      {selectedSprintId === 'all' && sprints.length > 1 && (
                        <div className="flex items-center justify-between mb-2">
                          <div className="flex bg-[#F4F5F7] p-0.5 rounded border border-[#DFE1E6]">
                            <button
                              type="button"
                              onClick={() => setPriorityBarSubMode('OVERALL')}
                              className={`px-1.5 py-0.5 text-[9px] font-bold rounded cursor-pointer ${priorityBarSubMode === 'OVERALL' ? 'bg-white text-[#1F6FEB] shadow-xs' : 'text-[#5E6C84]'
                                }`}
                            >
                              Overall
                            </button>
                            <button
                              type="button"
                              onClick={() => setPriorityBarSubMode('SPRINT')}
                              className={`px-1.5 py-0.5 text-[9px] font-bold rounded cursor-pointer ${priorityBarSubMode === 'SPRINT' ? 'bg-white text-[#1F6FEB] shadow-xs' : 'text-[#5E6C84]'
                                }`}
                            >
                              By Sprint
                            </button>
                          </div>
                          <div className="flex items-center gap-2 text-[9.5px] font-bold">
                            {priorityItems.map(item => (
                              <div key={item.key} className="flex items-center gap-1">
                                <span className="w-1.5 h-1.5 rounded-full shrink-0" style={{ backgroundColor: item.color }} />
                                <span className="text-[#172B4D]">{item.label}</span>
                              </div>
                            ))}
                          </div>
                        </div>
                      )}

                      {/* Chart Area */}
                      {selectedSprintId === 'all' && sprints.length > 1 && priorityBarSubMode === 'SPRINT' ? (
                        /* SPRINT-BY-SPRINT STACKED BARS */
                        <div className="w-full h-24 flex items-end justify-between gap-1.5 px-2 pt-2 border-b border-[#DFE1E6]">
                          {(() => {
                            const maxSprintTotal = Math.max(1, ...priorityTrendData.map(d => (d.HIGH || 0) + (d.MEDIUM || 0) + (d.LOW || 0)));
                            return priorityTrendData.map((d, i) => {
                              const high = d.HIGH || 0;
                              const med = d.MEDIUM || 0;
                              const low = d.LOW || 0;
                              const total = high + med + low;
                              const barHeightPct = total > 0 ? Math.max(14, Math.round((total / maxSprintTotal) * 100)) : 4;
                              const isHovered = hoveredPriorityBarIdx === i;

                              return (
                                <div
                                  key={`priority-sprint-${i}`}
                                  className="flex-1 flex flex-col items-center justify-end h-full group relative cursor-pointer"
                                  onMouseEnter={() => setHoveredPriorityBarIdx(i)}
                                  onMouseLeave={() => setHoveredPriorityBarIdx(null)}
                                  title={`${d.fullLabel}: Total ${total} (High: ${high}, Med: ${med}, Low: ${low})`}
                                >
                                  {/* Value on top */}
                                  <span className={`text-[9px] font-bold mb-1 transition-all ${isHovered ? 'text-[#1F6FEB] scale-110' : 'text-[#172B4D]'}`}>
                                    {total}
                                  </span>
                                  {/* Stacked bar */}
                                  <div
                                    className="w-full max-w-[28px] rounded-none flex flex-col-reverse overflow-hidden transition-[height] duration-300"
                                    style={{ height: `${barHeightPct}%` }}
                                  >
                                    {total > 0 ? (
                                      <>
                                        {low > 0 && <div style={{ height: `${(low / total) * 100}%`, backgroundColor: '#10B981' }} />}
                                        {med > 0 && <div style={{ height: `${(med / total) * 100}%`, backgroundColor: '#F59E0B' }} />}
                                        {high > 0 && <div style={{ height: `${(high / total) * 100}%`, backgroundColor: '#EF4444' }} />}
                                      </>
                                    ) : (
                                      <div className="w-full h-1 bg-gray-200" />
                                    )}
                                  </div>
                                  {/* Sprint label */}
                                  <span className="text-[8.5px] font-bold text-[#5E6C84] mt-1 truncate max-w-full">
                                    {d.label}
                                  </span>
                                </div>
                              );
                            });
                          })()}
                        </div>
                      ) : (
                        /* OVERALL / SINGLE-SPRINT VERTICAL BARS */
                        <div className="w-full h-24 flex items-end justify-around gap-3 px-3 pt-2 border-b border-[#DFE1E6]">
                          {(() => {
                            const maxVal = Math.max(1, ...priorityItems.map(p => p.count));
                            return priorityItems.map(item => {
                              const barHeightPct = item.count > 0 ? Math.max(16, Math.round((item.count / maxVal) * 100)) : 4;
                              return (
                                <div key={`priority-bar-col-${item.key}`} className="flex-1 flex flex-col items-center justify-end h-full group">
                                  {/* Value on top */}
                                  <span className="text-[11px] font-bold text-[#172B4D] mb-1 group-hover:scale-110 transition-transform">
                                    {item.count}
                                  </span>
                                  {/* Vertical bar */}
                                  <div className="w-full max-w-[36px] bg-[#F4F5F7] rounded-none overflow-hidden flex items-end h-[58px]">
                                    <div
                                      className="w-full rounded-none transition-[height] duration-500 ease-out group-hover:brightness-110"
                                      style={{
                                        backgroundColor: item.color,
                                        height: `${barHeightPct}%`,
                                        opacity: item.count > 0 ? 1 : 0.3
                                      }}
                                    />
                                  </div>
                                  {/* Label below */}
                                  <div className="flex items-center gap-1 mt-1.5">
                                    <span className="w-2 h-2 rounded-full shrink-0" style={{ backgroundColor: item.color }} />
                                    <span className="text-[10px] font-bold text-[#172B4D]">{item.label}</span>
                                  </div>
                                </div>
                              );
                            });
                          })()}
                        </div>
                      )}
                    </div>
                  ) : (
                    /* DONUT VIEW */
                    <div key="priority-donut-view" className="flex items-center gap-3.5 my-1">
                      {/* Donut Chart */}
                      <div className="relative w-24 h-24 shrink-0 flex items-center justify-center">
                        <svg className="w-full h-full -rotate-90 overflow-visible" viewBox="0 0 100 100">
                          <circle
                            cx="50"
                            cy="50"
                            r={radius}
                            fill="transparent"
                            stroke="#EFF3FD"
                            strokeWidth="8"
                          />
                          {totalPriority > 0 && priorityItems.map((item, idx) => {
                            if (item.count <= 0) return null;
                            const ratio = item.count / totalPriority;
                            const sliceLength = ratio * circumference;
                            const hasMultiple = activeItems.length > 1;
                            const dashLength = Math.max(0, sliceLength - (hasMultiple ? 2.5 : 0));
                            const strokeDasharray = `${dashLength} ${circumference}`;
                            const strokeDashoffset = -cumulativeRatio * circumference;
                            cumulativeRatio += ratio;

                            return (
                              <circle
                                key={idx}
                                cx="50"
                                cy="50"
                                r={radius}
                                fill="transparent"
                                stroke={item.color}
                                strokeWidth="8"
                                strokeDasharray={strokeDasharray}
                                strokeDashoffset={strokeDashoffset}
                                className="transition-all duration-700"
                              />
                            );
                          })}
                        </svg>
                        <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none text-center px-2">
                          <span className="text-lg font-medium tracking-[-0.5px] text-[#2A262C] leading-none">
                            {totalPriority}
                          </span>
                          <span className="text-[6.5px] sm:text-[7px] font-bold text-[#69666D] uppercase tracking-normal leading-tight mt-0.5 whitespace-nowrap">
                            Total Priority
                          </span>
                        </div>
                      </div>

                      {/* Breakdown Items with Progress Bars */}
                      <div className="flex-1 min-w-0 space-y-2">
                        {priorityItems.map(item => (
                          <div key={`priority-donut-row-${item.key}`} className="space-y-0.5">
                            <div className="flex items-center justify-between text-xs">
                              <div className="flex items-center gap-1.5 min-w-0">
                                <span className="w-2 h-2 rounded-full shrink-0" style={{ backgroundColor: item.color }} />
                                <span className="font-bold text-[#2A262C] text-[11px] truncate">{item.label}</span>
                              </div>
                              <span className="font-semibold text-[#2A262C] text-[11px] shrink-0 ml-1">{item.count}</span>
                            </div>
                            <div className="h-1.5 w-full bg-[#EFF3FD] rounded-full overflow-hidden">
                              <div
                                className="h-full rounded-full transition-[width] duration-700"
                                style={{
                                  backgroundColor: item.color,
                                  width: `${totalPriority > 0 ? (item.count / totalPriority) * 100 : 0}%`
                                }}
                              />
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </div>

                {/* Insight Callout Box */}
                <div className="mt-2.5 py-1.5 px-2.5 bg-[#F8FAFE] border border-[#E3E8F3] rounded-lg flex items-center gap-1.5 min-h-[42px]">
                  <span className="text-[#2F4EB8] shrink-0">
                    <Lightbulb size={13} />
                  </span>
                  <p className="text-[10px] text-[#69666D] leading-normal">
                    {totalPriority === 0
                      ? 'No tasks recorded in this sprint yet.'
                      : priorityItems.reduce((max, cur) => cur.count > max.count ? cur : max, priorityItems[0]).label === 'Low'
                        ? 'Low priority tasks are the highest share of the workload.'
                        : priorityItems.reduce((max, cur) => cur.count > max.count ? cur : max, priorityItems[0]).label === 'High'
                          ? 'High priority tasks are highest. Ensure capacity is focused on critical deliverables.'
                          : 'Medium priority tasks represent the majority of workload.'}
                  </p>
                </div>
              </div>
            );
          })()}

          {/* CARD 3: TASK TYPE SPLIT */}
          {(() => {
            const TYPE_COLORS: Record<string, string> = {
              TASK: '#233D96',
              BUG: '#B42318',
              STORY: '#5785E0',
              EPIC: '#2F4EB8',
              IMPROVEMENT: '#A9C3F2',
              FEATURE: '#3E60DA'
            };

            const BASE_TYPES = [
              { key: 'TASK', label: 'Task', color: '#233D96' },
              { key: 'BUG', label: 'Bug', color: '#B42318' },
              { key: 'STORY', label: 'Story', color: '#5785E0' },
              { key: 'EPIC', label: 'Epic', color: '#2F4EB8' }
            ];

            const normalizedTypeSplit: Record<string, number> = {};
            Object.entries(typeSplit).forEach(([k, v]) => {
              normalizedTypeSplit[k.toUpperCase()] = v;
            });

            const typeItems = BASE_TYPES.map(base => ({
              key: base.key,
              label: base.label,
              count: normalizedTypeSplit[base.key] || 0,
              color: base.color
            }));

            // Include any other non-standard types present with count > 0
            Object.entries(normalizedTypeSplit).forEach(([key, count]) => {
              if (!BASE_TYPES.some(b => b.key === key) && count > 0) {
                typeItems.push({
                  key,
                  label: key.charAt(0) + key.slice(1).toLowerCase(),
                  count,
                  color: TYPE_COLORS[key] || '#69666D'
                });
              }
            });

            const totalType = typeItems.reduce((sum, item) => sum + item.count, 0);
            const radius = 40;
            const circumference = 2 * Math.PI * radius;
            let cumulativeRatio = 0;
            const activeItems = typeItems.filter(p => p.count > 0);

            return (
              <div className="bg-white py-3.5 px-4 rounded-[9px] border border-[#E3E8F3] shadow-2xs flex flex-col justify-between">
                <div>
                  {/* Header */}
                  <div className="flex items-center justify-between mb-3">
                    <div className="flex items-center gap-2 min-w-0">
                      <span className="text-[#2F4EB8] flex items-center justify-center shrink-0">
                        <PieChart size={16} />
                      </span>
                      <div className="min-w-0">
                        <h3 className="text-sm font-semibold text-[#2A262C] truncate">Task Type Split</h3>
                        <p className="text-[10px] text-[#69666D] truncate">
                          {typeViewMode === 'BAR' ? 'Task types in bars' : 'Distribution of tasks by type'}
                        </p>
                      </div>
                    </div>

                    {/* View Switcher: Donut vs Bars Dropdown */}
                    <div className="relative shrink-0 ml-1" ref={typeDropdownRef}>
                      {(() => {
                        const activeOption = DONUT_BAR_OPTIONS.find(o => o.id === typeViewMode) || DONUT_BAR_OPTIONS[0];
                        return (
                          <button
                            type="button"
                            onClick={() => setIsTypeDropdownOpen(!isTypeDropdownOpen)}
                            className="h-7 px-2.5 rounded-[6px] border border-[#E3E8F3] bg-white hover:bg-[#F8FAFE] text-[11px] font-semibold text-[#2A262C] flex items-center gap-1.5 shadow-2xs transition-all cursor-pointer"
                          >
                            <span className="shrink-0">{activeOption.icon}</span>
                            <span>{activeOption.label}</span>
                            {isTypeDropdownOpen ? (
                              <ChevronUp size={12} className="text-[#69666D]" />
                            ) : (
                              <ChevronDown size={12} className="text-[#69666D]" />
                            )}
                          </button>
                        );
                      })()}

                      {/* Dropdown Menu */}
                      {isTypeDropdownOpen && (
                        <div className="absolute right-0 top-full mt-1.5 w-28 bg-white rounded-[9px] border border-[#E3E8F3] shadow-xl py-1 z-50 animate-in fade-in zoom-in-95 duration-100">
                          {DONUT_BAR_OPTIONS.map(opt => {
                            const isSelected = typeViewMode === opt.id;
                            return (
                              <button
                                key={opt.id}
                                type="button"
                                onClick={() => {
                                  setTypeViewMode(opt.id);
                                  setIsTypeDropdownOpen(false);
                                }}
                                className={`w-[calc(100%-8px)] mx-1 px-2.5 py-1.5 rounded-lg text-xs flex items-center gap-2 transition-colors cursor-pointer text-left ${isSelected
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
                  </div>

                  {typeViewMode === 'BAR' ? (
                    /* BAR CHART VIEW */
                    <div key="type-bar-view" className="w-full my-1">
                      {/* Sub-header with Sub-toggle & Legend (if multiple sprints and All Sprints selected) */}
                      {selectedSprintId === 'all' && sprints.length > 1 && (
                        <div className="flex items-center justify-between mb-2">
                          <div className="flex bg-[#F8FAFE] p-0.5 rounded border border-[#E3E8F3]">
                            <button
                              type="button"
                              onClick={() => setTypeBarSubMode('OVERALL')}
                              className={`px-1.5 py-0.5 text-[9px] font-bold rounded cursor-pointer ${typeBarSubMode === 'OVERALL' ? 'bg-white text-[#2F4EB8] shadow-xs' : 'text-[#69666D]'
                                }`}
                            >
                              Overall
                            </button>
                            <button
                              type="button"
                              onClick={() => setTypeBarSubMode('SPRINT')}
                              className={`px-1.5 py-0.5 text-[9px] font-bold rounded cursor-pointer ${typeBarSubMode === 'SPRINT' ? 'bg-white text-[#2F4EB8] shadow-xs' : 'text-[#69666D]'
                                }`}
                            >
                              By Sprint
                            </button>
                          </div>
                          <div className="flex flex-wrap items-center gap-1.5 text-[9.5px] font-bold">
                            {typeItems.filter(t => t.count > 0).map(item => (
                              <div key={item.key} className="flex items-center gap-1">
                                <span className="w-1.5 h-1.5 rounded-full shrink-0" style={{ backgroundColor: item.color }} />
                                <span className="text-[#2A262C]">{item.label}</span>
                              </div>
                            ))}
                          </div>
                        </div>
                      )}

                      {/* Chart Area */}
                      {selectedSprintId === 'all' && sprints.length > 1 && typeBarSubMode === 'SPRINT' ? (
                        /* SPRINT-BY-SPRINT STACKED BARS */
                        <div className="w-full h-24 flex items-end justify-between gap-1.5 px-2 pt-2 border-b border-[#E3E8F3]">
                          {(() => {
                            const activeKeys = Object.keys(TYPE_COLORS);
                            const maxSprintTotal = Math.max(1, ...typeTrendData.map(d => activeKeys.reduce((sum, k) => sum + (d[k] || 0), 0)));
                            return typeTrendData.map((d, i) => {
                              const total = activeKeys.reduce((sum, k) => sum + (d[k] || 0), 0);
                              const barHeightPct = total > 0 ? Math.max(14, Math.round((total / maxSprintTotal) * 100)) : 4;
                              const isHovered = hoveredTypeBarIdx === i;

                              return (
                                <div
                                  key={`type-sprint-${i}`}
                                  className="flex-1 flex flex-col items-center justify-end h-full group relative cursor-pointer"
                                  onMouseEnter={() => setHoveredTypeBarIdx(i)}
                                  onMouseLeave={() => setHoveredTypeBarIdx(null)}
                                  title={`${d.fullLabel}: Total ${total}`}
                                >
                                  {/* Value on top */}
                                  <span className={`text-[9px] font-bold mb-1 transition-all ${isHovered ? 'text-[#2F4EB8] scale-110' : 'text-[#2A262C]'}`}>
                                    {total}
                                  </span>
                                  {/* Stacked bar */}
                                  <div
                                    className="w-full max-w-[28px] rounded-none flex flex-col-reverse overflow-hidden transition-[height] duration-300"
                                    style={{ height: `${barHeightPct}%` }}
                                  >
                                    {total > 0 ? (
                                      activeKeys.map(k => {
                                        const count = d[k] || 0;
                                        if (count <= 0) return null;
                                        return (
                                          <div
                                            key={k}
                                            style={{
                                              height: `${(count / total) * 100}%`,
                                              backgroundColor: TYPE_COLORS[k] || '#69666D'
                                            }}
                                          />
                                        );
                                      })
                                    ) : (
                                      <div className="w-full h-1 bg-gray-200" />
                                    )}
                                  </div>
                                  {/* Sprint label */}
                                  <span className="text-[8.5px] font-bold text-[#69666D] mt-1 truncate max-w-full">
                                    {d.label}
                                  </span>
                                </div>
                              );
                            });
                          })()}
                        </div>
                      ) : (
                        /* OVERALL / SINGLE-SPRINT VERTICAL BARS */
                        <div className="w-full h-24 flex items-end justify-around gap-3 px-3 pt-2 border-b border-[#E3E8F3]">
                          {(() => {
                            const displayTypes = typeItems;
                            const maxVal = Math.max(1, ...displayTypes.map(t => t.count));
                            return displayTypes.map(item => {
                              const barHeightPct = item.count > 0 ? Math.max(16, Math.round((item.count / maxVal) * 100)) : 4;
                              return (
                                <div key={`type-bar-col-${item.key}`} className="flex-1 flex flex-col items-center justify-end h-full group">
                                  {/* Value on top */}
                                  <span className="text-[11px] font-bold text-[#2A262C] mb-1 group-hover:scale-110 transition-transform">
                                    {item.count}
                                  </span>
                                  {/* Vertical bar */}
                                  <div className="w-full max-w-[36px] bg-[#EFF3FD] rounded-none overflow-hidden flex items-end h-[58px]">
                                    <div
                                      className="w-full rounded-none transition-[height] duration-500 ease-out group-hover:brightness-110"
                                      style={{
                                        backgroundColor: item.color,
                                        height: `${barHeightPct}%`,
                                        opacity: item.count > 0 ? 1 : 0.3
                                      }}
                                    />
                                  </div>
                                  {/* Label below */}
                                  <div className="flex items-center gap-1 mt-1.5">
                                    <span className="w-2 h-2 rounded-full shrink-0" style={{ backgroundColor: item.color }} />
                                    <span className="text-[10px] font-bold text-[#2A262C]">{item.label}</span>
                                  </div>
                                </div>
                              );
                            });
                          })()}
                        </div>
                      )}
                    </div>
                  ) : (
                    /* DONUT VIEW */
                    <div key="type-donut-view" className="flex items-center gap-3.5 my-1">
                      {/* Donut Chart */}
                      <div className="relative w-24 h-24 shrink-0 flex items-center justify-center">
                        <svg className="w-full h-full -rotate-90 overflow-visible" viewBox="0 0 100 100">
                          <circle
                            cx="50"
                            cy="50"
                            r={radius}
                            fill="transparent"
                            stroke="#EFF3FD"
                            strokeWidth="8"
                          />
                          {totalType > 0 && typeItems.map((item, idx) => {
                            if (item.count <= 0) return null;
                            const ratio = item.count / totalType;
                            const sliceLength = ratio * circumference;
                            const hasMultiple = activeItems.length > 1;
                            const dashLength = Math.max(0, sliceLength - (hasMultiple ? 2.5 : 0));
                            const strokeDasharray = `${dashLength} ${circumference}`;
                            const strokeDashoffset = -cumulativeRatio * circumference;
                            cumulativeRatio += ratio;

                            return (
                              <circle
                                key={idx}
                                cx="50"
                                cy="50"
                                r={radius}
                                fill="transparent"
                                stroke={item.color}
                                strokeWidth="8"
                                strokeDasharray={strokeDasharray}
                                strokeDashoffset={strokeDashoffset}
                                className="transition-all duration-700"
                              />
                            );
                          })}
                        </svg>
                        <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none text-center px-2">
                          <span className="text-lg font-medium tracking-[-0.5px] text-[#2A262C] leading-none">
                            {totalType}
                          </span>
                          <span className="text-[6.5px] sm:text-[7px] font-bold text-[#69666D] uppercase tracking-normal leading-tight mt-0.5 whitespace-nowrap">
                            Total Tasks
                          </span>
                        </div>
                      </div>

                      {/* Breakdown Items with Progress Bars */}
                      <div className="flex-1 min-w-0 space-y-1.5">
                        {typeItems.map(item => (
                          <div key={`type-donut-row-${item.key}`} className="space-y-0.5">
                            <div className="flex items-center justify-between text-xs">
                              <div className="flex items-center gap-1.5 min-w-0">
                                <span className="w-2 h-2 rounded-full shrink-0" style={{ backgroundColor: item.color }} />
                                <span className="font-bold text-[#2A262C] text-[11px] capitalize truncate">{item.label}</span>
                              </div>
                              <span className="font-semibold text-[#2A262C] text-[11px] shrink-0 ml-1">{item.count}</span>
                            </div>
                            <div className="h-1.5 w-full bg-[#EFF3FD] rounded-full overflow-hidden">
                              <div
                                className="h-full rounded-full transition-[width] duration-700"
                                style={{
                                  backgroundColor: item.color,
                                  width: `${totalType > 0 ? (item.count / totalType) * 100 : 0}%`
                                }}
                              />
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </div>

                {/* Insight Callout Box */}
                <div className="mt-2.5 py-1.5 px-2.5 bg-[#F8FAFE] border border-[#E3E8F3] rounded-lg flex items-center gap-1.5 min-h-[42px]">
                  <span className="text-[#2F4EB8] shrink-0">
                    <Lightbulb size={13} />
                  </span>
                  <p className="text-[10px] text-[#69666D] leading-normal">
                    {totalType === 0
                      ? 'No tasks recorded in this sprint yet.'
                      : (() => {
                        const dominant = typeItems.reduce((max, cur) => cur.count > max.count ? cur : max, typeItems[0]);
                        if (dominant.key === 'TASK') {
                          return 'Tasks are currently the highest share of the workload.';
                        }
                        if (dominant.key === 'BUG') {
                          return 'Bug fixes are the highest share. Ensure capacity is focused on defect resolution.';
                        }
                        if (dominant.key === 'STORY') {
                          return 'User stories are currently the highest share of the workload.';
                        }
                        return `${dominant.label} items are currently the highest share of the workload.`;
                      })()}
                  </p>
                </div>
              </div>
            );
          })()}
        </div>
      </div>
    );
  };

  const renderVelocityContent = () => (
    <div className="space-y-4">
      {(project?.projectType?.toUpperCase() === 'KANBAN' || sprints.length === 0) && (
        <div className="bg-[#EFF3FD] border border-[#D1E7FC] rounded-[9px] p-[14px] sm:p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-[#2A262C] shadow-2xs">
          <div className="flex items-start sm:items-center gap-3">
            <Info size={20} className="text-[#3E60DA] shrink-0 mt-0.5 sm:mt-0" />
            <div>
              <p className="text-xs font-bold text-[#2A262C]">Kanban Continuous Delivery Project</p>
              <p className="text-[11px] text-[#69666D]">
                Velocity measures sprint-by-sprint completion. For Kanban projects without fixed sprint timeboxes, use <strong>Cycle Time</strong> or <strong>Cumulative Flow</strong>.
              </p>
            </div>
          </div>
          <button
            onClick={() => setActiveTab('Cycle Time')}
            className="px-3 py-1.5 bg-[#3E60DA] text-white text-[11px] font-bold rounded-lg hover:bg-[#2F4EB8] transition-colors shrink-0 shadow-2xs cursor-pointer self-start sm:self-auto sm:ml-3"
          >
            Go to Cycle Time →
          </button>
        </div>
      )}
      <VelocityAnalyticsTab
        projectId={Number(projectId || project?.id || localStorage.getItem('lastProjectId') || 1)}
        selectedSprintId={selectedSprintId}
        sprints={sprints}
        sprintTasksMap={displaySprintTasksMap}
        tasks={displayTasks}
      />
    </div>
  );

  const renderWorkloadContent = () => (
    <ResourceWorkloadAnalytics
      projectId={Number(projectId || project?.id || 1)}
      selectedSprintId={selectedSprintId}
      sprints={sprints}
      sprintTasksMap={displaySprintTasksMap}
      tasks={displayTasks}
      users={displayUsers}
      project={project}
      onSelectTask={handleSelectTaskFromDrillDown}
    />
  );

  const renderCycleTimeContent = () => (
    <CycleTimeIntelligenceTab
      projectId={Number(projectId || project?.id || localStorage.getItem('lastProjectId') || 1)}
      selectedSprintId={selectedSprintId}
      sprints={sprints}
      sprintTasksMap={displaySprintTasksMap}
      tasks={displayTasks}
      project={project}
      users={displayUsers}
      onSelectTask={handleSelectTaskFromDrillDown}
    />
  );

  const renderCumulativeFlowContent = () => (
    <CumulativeFlowIntelligenceTab
      projectId={Number(projectId || project?.id || localStorage.getItem('lastProjectId') || 1)}
      selectedSprintId={selectedSprintId}
      sprints={sprints}
      sprintTasksMap={displaySprintTasksMap}
      tasks={displayTasks}
      project={project}
      users={displayUsers}
      selectedMember={selectedMember}
      onSelectTask={handleSelectTaskFromDrillDown}
    />
  );

  const renderTimeTrackingContent = () => {
    const today = new Date();
    const currentDay = today.getDay();
    const diffToMonday = (currentDay + 6) % 7;
    const currentMonday = new Date(today.getFullYear(), today.getMonth(), today.getDate() - diffToMonday, 0, 0, 0, 0);

    const weeklyEffortList: Array<{
      weekNum: number;
      weekLabel: string;
      isCurrentWeek: boolean;
      startMs: number;
      endMs: number;
      loggedHrs: number;
      estimatedHrs: number;
      remainingHrs: number;
    }> = [];

    let numWeeks = 6;
    if (effortTimeRange === '8W') numWeeks = 8;
    else if (effortTimeRange === '12W') numWeeks = 12;

    let baseEndMonday = currentMonday;
    if (effortTimeRange === 'CUSTOM' && effortEndDate) {
      const customEnd = new Date(effortEndDate);
      if (!isNaN(customEnd.getTime())) {
        const cDay = customEnd.getDay();
        const cDiff = (cDay + 6) % 7;
        baseEndMonday = new Date(customEnd.getFullYear(), customEnd.getMonth(), customEnd.getDate() - cDiff, 0, 0, 0, 0);
      }
    } else if (effortTimeRange === 'SPRINT' && currentSprint?.endDate) {
      const sEnd = new Date(currentSprint.endDate);
      if (!isNaN(sEnd.getTime())) {
        const sDay = sEnd.getDay();
        const sDiff = (sDay + 6) % 7;
        baseEndMonday = new Date(sEnd.getFullYear(), sEnd.getMonth(), sEnd.getDate() - sDiff, 0, 0, 0, 0);
      }
    }

    if (effortTimeRange === 'CUSTOM' && effortStartDate && effortEndDate) {
      const startMs = new Date(effortStartDate).getTime();
      const endMs = new Date(effortEndDate).getTime();
      if (!isNaN(startMs) && !isNaN(endMs) && endMs > startMs) {
        numWeeks = Math.max(1, Math.min(16, Math.ceil((endMs - startMs) / (7 * 86400000))));
      }
    } else if (effortTimeRange === 'SPRINT' && currentSprint?.startDate && currentSprint?.endDate) {
      const sStartMs = new Date(currentSprint.startDate).getTime();
      const sEndMs = new Date(currentSprint.endDate).getTime();
      if (!isNaN(sStartMs) && !isNaN(sEndMs) && sEndMs > sStartMs) {
        numWeeks = Math.max(1, Math.min(16, Math.ceil((sEndMs - sStartMs) / (7 * 86400000))));
      }
    }

    for (let i = numWeeks - 1; i >= 0; i--) {
      const monday = new Date(baseEndMonday.getTime() - i * 7 * 86400000);
      monday.setHours(0, 0, 0, 0);
      const sunday = new Date(monday.getTime() + 6 * 86400000);
      sunday.setHours(23, 59, 59, 999);
      const weekLabel = `${monday.getMonth() + 1}/${monday.getDate()} - ${sunday.getMonth() + 1}/${sunday.getDate()}`;
      weeklyEffortList.push({
        weekNum: numWeeks - i,
        weekLabel,
        isCurrentWeek: i === 0 && effortTimeRange !== 'CUSTOM' && effortTimeRange !== 'SPRINT',
        startMs: monday.getTime(),
        endMs: sunday.getTime(),
        loggedHrs: 0,
        estimatedHrs: 0,
        remainingHrs: 0
      });
    }

    displayTasks.forEach(t => {
      const spentHrs = Math.round((t.timeSpentSeconds || 0) / 3600);
      const estHrs = Math.round((t.originalEstimateSeconds || 0) / 3600) || (t.originalEstimate ? parseInt(t.originalEstimate) || 0 : 0);
      const remHrs = Math.round((t.remainingEstimateSeconds || 0) / 3600);

      if (t.workLogs && t.workLogs.length > 0) {
        t.workLogs.forEach(wl => {
          const wlDate = wl.workDate ? new Date(wl.workDate).getTime() : (wl.createdAt ? new Date(wl.createdAt).getTime() : NaN);
          const wlHrs = Math.round((wl.timeSpentSeconds || 0) / 3600) || (spentHrs / t.workLogs!.length);
          if (!isNaN(wlDate)) {
            weeklyEffortList.forEach(w => {
              if (wlDate >= w.startMs && wlDate <= w.endMs) {
                w.loggedHrs += wlHrs;
                w.estimatedHrs += estHrs / t.workLogs!.length;
                w.remainingHrs += remHrs / t.workLogs!.length;
              }
            });
          }
        });
      } else {
        const tDate = t.completedAt ? new Date(t.completedAt).getTime() : (t.updatedAt ? new Date(t.updatedAt).getTime() : (t.createdAt ? new Date(t.createdAt).getTime() : NaN));
        let placed = false;
        if (!isNaN(tDate)) {
          weeklyEffortList.forEach(w => {
            if (tDate >= w.startMs && tDate <= w.endMs) {
              w.loggedHrs += spentHrs;
              w.estimatedHrs += estHrs;
              w.remainingHrs += remHrs;
              placed = true;
            }
          });
        }
        if (!placed && (spentHrs > 0 || estHrs > 0 || remHrs > 0)) {
          const targetWeek = weeklyEffortList.find(w => w.weekNum === 4) || weeklyEffortList[weeklyEffortList.length - 1];
          if (targetWeek) {
            targetWeek.loggedHrs += spentHrs;
            targetWeek.estimatedHrs += estHrs;
            targetWeek.remainingHrs += remHrs;
          }
        }
      }
    });

    const sumLogged = weeklyEffortList.reduce((acc, w) => acc + w.loggedHrs, 0);
    const sumEst = weeklyEffortList.reduce((acc, w) => acc + w.estimatedHrs, 0);
    if (sumLogged === 0 && timeTrackingData.totalLoggedHrs > 0) {
      const targetW = weeklyEffortList.find(w => w.weekNum === 4) || weeklyEffortList[weeklyEffortList.length - 1];
      if (targetW) {
        targetW.loggedHrs = timeTrackingData.totalLoggedHrs;
      }
    }
    if (sumEst === 0 && timeTrackingData.totalEstimatedHrs > 0) {
      const targetW = weeklyEffortList.find(w => w.weekNum === 4) || weeklyEffortList[weeklyEffortList.length - 1];
      if (targetW) {
        targetW.estimatedHrs = timeTrackingData.totalEstimatedHrs;
        targetW.remainingHrs = timeTrackingData.totalRemainingHrs;
      }
    }

    return (
      <div className="space-y-4 sm:space-y-8 font-sans">
        {/* Metric Summary Cards */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4 animate-in fade-in slide-in-from-bottom-2 duration-300">
          <div className="bg-white p-[12px] sm:p-4 rounded-[9px] border border-[#E3E8F3] shadow-2xs hover:border-[#3E60DA] transition-all min-w-0">
            <span className="text-[10px] font-bold text-[#69666D] uppercase tracking-wider block">Total Estimated Effort</span>
            <div className="text-xl sm:text-2xl font-medium tracking-[-0.8px] text-[#2A262C] mt-1">{timeTrackingData.totalEstimatedHrs}h</div>
            <div className="text-[10px] text-[#69666D] mt-1 font-normal">Planned effort across sprint/project</div>
          </div>
          <div className="bg-white p-[12px] sm:p-4 rounded-[9px] border border-[#E3E8F3] shadow-2xs hover:border-[#3E60DA] transition-all min-w-0">
            <span className="text-[10px] font-bold text-[#69666D] uppercase tracking-wider block">Actual Effort Logged</span>
            <div className="text-xl sm:text-2xl font-medium tracking-[-0.8px] text-[#2F4EB8] mt-1">{timeTrackingData.totalLoggedHrs}h</div>
            <div className="text-[10px] text-[#2F4EB8] mt-1 font-medium">
              {timeTrackingData.totalEstimatedHrs > 0
                ? `${Math.round((timeTrackingData.totalLoggedHrs / timeTrackingData.totalEstimatedHrs) * 100)}% of estimate`
                : 'Time logged on tickets'}
            </div>
          </div>
          <div className="bg-white p-[12px] sm:p-4 rounded-[9px] border border-[#E3E8F3] shadow-2xs hover:border-[#3E60DA] transition-all min-w-0">
            <span className="text-[10px] font-bold text-[#69666D] uppercase tracking-wider block">Remaining Effort</span>
            <div className="text-xl sm:text-2xl font-medium tracking-[-0.8px] text-[#2A262C] mt-1">{timeTrackingData.totalRemainingHrs}h</div>
            <div className="text-[10px] text-[#69666D] mt-1 font-normal">Outstanding work to complete</div>
          </div>
          <div className="bg-white p-[12px] sm:p-4 rounded-[9px] border border-[#E3E8F3] shadow-2xs hover:border-[#3E60DA] transition-all min-w-0">
            <span className="text-[10px] font-bold text-[#69666D] uppercase tracking-wider block">Logged Effort %</span>
            <div className="text-xl sm:text-2xl font-medium tracking-[-0.8px] text-[#2F4EB8] mt-1">
              {timeTrackingData.totalEstimatedHrs > 0
                ? `${Math.round((timeTrackingData.totalLoggedHrs / timeTrackingData.totalEstimatedHrs) * 100)}%`
                : '0%'}
            </div>
            <div className="text-[10px] text-[#2F4EB8] mt-1 font-medium">
              {timeTrackingData.totalEstimatedHrs > 0 && timeTrackingData.totalLoggedHrs >= timeTrackingData.totalEstimatedHrs
                ? 'Estimate fully logged'
                : 'Percentage of effort logged'}
            </div>
          </div>
        </div>

        {/* Effort Completed Per Week Bar Graph & Line Trend Card */}
        <div className="bg-white p-[16px] sm:p-5 rounded-[9px] border border-[#E3E8F3] shadow-2xs hover:border-[#3E60DA] transition-all duration-300 animate-in fade-in slide-in-from-bottom-2 duration-300 min-w-0">
          <div>
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-3">
              <span className="text-[#2A262C] font-bold uppercase tracking-wider text-xs flex items-center gap-2">
                <BarChart3 size={15} className="text-[#2F4EB8]" />
                Effort Completed Per Week
              </span>

              <div className="flex flex-wrap items-center gap-2 sm:gap-2.5">
                {/* Chart Type Dropdown matching design */}
                <div className="relative" ref={effortChartDropdownRef}>
                  {(() => {
                    const activeOption = CREATED_VS_COMPLETED_CHART_OPTIONS.find(o => o.id === effortChartMode) || CREATED_VS_COMPLETED_CHART_OPTIONS[2];
                    return (
                      <button
                        type="button"
                        onClick={() => setIsEffortChartDropdownOpen(!isEffortChartDropdownOpen)}
                        className="h-8 px-3 rounded-lg border border-[#E3E8F3] bg-white hover:bg-[#F8FAFE] text-xs font-semibold text-[#2A262C] flex items-center gap-2 shadow-2xs transition-all cursor-pointer"
                      >
                        <span className="shrink-0">{activeOption.icon}</span>
                        <span>{activeOption.label}</span>
                        {isEffortChartDropdownOpen ? (
                          <ChevronUp size={13} className="text-[#69666D]" />
                        ) : (
                          <ChevronDown size={13} className="text-[#69666D]" />
                        )}
                      </button>
                    );
                  })()}

                  {/* Dropdown Menu */}
                  {isEffortChartDropdownOpen && (
                    <div className="absolute left-0 sm:left-auto sm:right-0 top-full mt-1.5 w-36 bg-white rounded-[9px] border border-[#E3E8F3] shadow-xl py-1 z-50 animate-in fade-in zoom-in-95 duration-100">
                      {CREATED_VS_COMPLETED_CHART_OPTIONS.map(opt => {
                        const isSelected = effortChartMode === opt.id;
                        return (
                          <button
                            key={opt.id}
                            type="button"
                            onClick={() => {
                              setEffortChartMode(opt.id);
                              setIsEffortChartDropdownOpen(false);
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

                <span className="px-3 py-1.5 rounded-lg border border-[#E3E8F3] bg-white text-[#2A262C] text-xs font-semibold shadow-2xs">
                  {effortTimeRange === '6W' ? 'Last 6 Weeks' :
                    effortTimeRange === '8W' ? 'Last 8 Weeks' :
                      effortTimeRange === '12W' ? 'Last 12 Weeks' :
                        effortTimeRange === 'SPRINT' ? 'Sprint Scope' :
                          effortStartDate && effortEndDate ? `${effortStartDate} to ${effortEndDate}` : 'Custom Range'}
                </span>

                {/* Calendar Button (Custom Range / Presets) */}
                <div className="relative">
                  <button
                    type="button"
                    onClick={() => setShowEffortDatePicker(!showEffortDatePicker)}
                    className={`p-1.5 rounded-lg border transition-all flex items-center justify-center cursor-pointer shadow-2xs ${showEffortDatePicker || effortTimeRange === 'CUSTOM'
                      ? 'bg-[#EFF3FD] border-[#2F4EB8] text-[#2F4EB8]'
                      : 'bg-white border-[#E3E8F3] text-[#69666D] hover:text-[#2A262C] hover:bg-[#F8FAFE]'
                      }`}
                    title="Select Timeframe / Custom Date Range"
                  >
                    <Calendar size={15} />
                  </button>

                  {/* Calendar Popover */}
                  {showEffortDatePicker && (
                    <>
                      <div className="fixed inset-0 z-30 bg-black/20 sm:bg-transparent" onClick={() => setShowEffortDatePicker(false)} />
                      <div className="fixed inset-x-4 top-1/2 -translate-y-1/2 sm:translate-y-0 sm:inset-auto sm:absolute sm:right-0 sm:top-full sm:mt-2 z-40 sm:w-72 bg-white rounded-[9px] shadow-xl border border-[#DFE1E6] p-4 text-xs space-y-3 animate-in fade-in slide-in-from-top-1 duration-150">
                        <div className="flex items-center justify-between border-b border-[#EBECF0] pb-2">
                          <span className="font-bold text-[#172B4D] flex items-center gap-1.5">
                            <Calendar size={14} className="text-[#2F4EB8]" />
                            Timeframe & Date Range
                          </span>
                          <button
                            type="button"
                            onClick={() => setShowEffortDatePicker(false)}
                            className="text-[#5E6C84] hover:text-[#172B4D] text-xs font-bold px-1 cursor-pointer"
                          >
                            ✕
                          </button>
                        </div>

                        {/* Quick Presets */}
                        <div>
                          <span className="text-[10px] font-bold text-[#5E6C84] uppercase tracking-wider block mb-1.5">
                            Quick Presets
                          </span>
                          <div className="grid grid-cols-2 gap-1.5">
                            <button
                              type="button"
                              onClick={() => {
                                setEffortTimeRange('6W');
                                setShowEffortDatePicker(false);
                              }}
                              className={`px-2 py-1.5 rounded-lg border font-bold text-[11px] text-left transition-colors cursor-pointer ${effortTimeRange === '6W' ? 'bg-blue-50 border-blue-300 text-blue-700' : 'bg-[#FAFBFC] border-[#DFE1E6] text-[#172B4D] hover:bg-blue-50'
                                }`}
                            >
                              Last 6 Weeks
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setEffortTimeRange('8W');
                                setShowEffortDatePicker(false);
                              }}
                              className={`px-2 py-1.5 rounded-lg border font-bold text-[11px] text-left transition-colors cursor-pointer ${effortTimeRange === '8W' ? 'bg-blue-50 border-blue-300 text-blue-700' : 'bg-[#FAFBFC] border-[#DFE1E6] text-[#172B4D] hover:bg-blue-50'
                                }`}
                            >
                              Last 8 Weeks
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setEffortTimeRange('12W');
                                setShowEffortDatePicker(false);
                              }}
                              className={`px-2 py-1.5 rounded-lg border font-bold text-[11px] text-left transition-colors cursor-pointer ${effortTimeRange === '12W' ? 'bg-blue-50 border-blue-300 text-blue-700' : 'bg-[#FAFBFC] border-[#DFE1E6] text-[#172B4D] hover:bg-blue-50'
                                }`}
                            >
                              Last 12 Weeks
                            </button>
                            {currentSprint && (
                              <button
                                type="button"
                                onClick={() => {
                                  setEffortTimeRange('SPRINT');
                                  setShowEffortDatePicker(false);
                                }}
                                className={`px-2 py-1.5 rounded-lg border font-bold text-[11px] text-left transition-colors cursor-pointer ${effortTimeRange === 'SPRINT' ? 'bg-blue-50 border-blue-300 text-blue-700' : 'bg-[#FAFBFC] border-[#DFE1E6] text-[#172B4D] hover:bg-blue-50'
                                  }`}
                              >
                                Sprint Scope
                              </button>
                            )}
                          </div>
                        </div>

                        {/* Custom Date Range */}
                        <div className="border-t border-[#EBECF0] pt-2 space-y-2">
                          <span className="text-[10px] font-bold text-[#5E6C84] uppercase tracking-wider block">
                            Custom Date Range
                          </span>
                          <div className="space-y-1.5">
                            <div>
                              <label className="text-[10px] font-bold text-[#5E6C84] block mb-0.5">From Date</label>
                              <input
                                type="date"
                                value={effortStartDate}
                                onChange={(e) => setEffortStartDate(e.target.value)}
                                className="w-full px-2 py-1 bg-white border border-[#DFE1E6] rounded-md text-xs text-[#172B4D] focus:outline-none focus:border-[#2F4EB8]"
                              />
                            </div>
                            <div>
                              <label className="text-[10px] font-bold text-[#5E6C84] block mb-0.5">To Date</label>
                              <input
                                type="date"
                                value={effortEndDate}
                                onChange={(e) => setEffortEndDate(e.target.value)}
                                className="w-full px-2 py-1 bg-white border border-[#DFE1E6] rounded-md text-xs text-[#172B4D] focus:outline-none focus:border-[#2F4EB8]"
                              />
                            </div>
                          </div>
                          <div className="flex items-center justify-between pt-1">
                            <button
                              type="button"
                              onClick={() => {
                                setEffortStartDate('');
                                setEffortEndDate('');
                                setEffortTimeRange('6W');
                                setShowEffortDatePicker(false);
                              }}
                              className="text-[11px] font-bold text-slate-500 hover:text-slate-800 cursor-pointer"
                            >
                              Reset
                            </button>
                            <button
                              type="button"
                              disabled={!effortStartDate || !effortEndDate}
                              onClick={() => {
                                if (effortStartDate && effortEndDate) {
                                  setEffortTimeRange('CUSTOM');
                                  setShowEffortDatePicker(false);
                                }
                              }}
                              className="px-3 py-1 bg-[#2F4EB8] hover:bg-[#233D96] disabled:opacity-50 text-white font-bold rounded-md text-xs transition-colors cursor-pointer"
                            >
                              Apply
                            </button>
                          </div>
                        </div>
                      </div>
                    </>
                  )}
                </div>
              </div>
            </div>

            {/* View Mode Switching: DONUT, PIE, FUNNEL, PYRAMID, COUNT, TABLE */}
            {(() => {
              const totalEstHrs = Math.round(timeTrackingData.totalEstimatedHrs * 10) / 10;
              const totalLogHrs = Math.round(timeTrackingData.totalLoggedHrs * 10) / 10;
              const totalRemHrs = Math.round(timeTrackingData.totalRemainingHrs * 10) / 10;
              const loggedPct = totalEstHrs > 0 ? Math.round((totalLogHrs / totalEstHrs) * 100) : (totalLogHrs > 0 ? 100 : 0);
              const remPct = totalEstHrs > 0 ? Math.round((totalRemHrs / totalEstHrs) * 100) : 0;

              // 1. DONUT VIEW
              if (effortChartMode === 'DONUT') {
                const donutSlices = [
                  { label: 'Actual Logged', hrs: totalLogHrs, color: '#1D4ED8' },
                  { label: 'Remaining Effort', hrs: totalRemHrs, color: '#FFAB00' },
                  ...(totalEstHrs > totalLogHrs + totalRemHrs ? [{ label: 'Unallocated Planned', hrs: Math.round((totalEstHrs - totalLogHrs - totalRemHrs) * 10) / 10, color: '#93C5FD' }] : [])
                ].filter(s => s.hrs > 0);

                const displaySlices = donutSlices.length > 0
                  ? donutSlices
                  : [{ label: 'Estimated Effort', hrs: Math.max(totalEstHrs, 1), color: '#3B82F6' }];

                const donutTotal = displaySlices.reduce((acc, s) => acc + s.hrs, 0);
                const radius = 54;
                const circumference = 2 * Math.PI * radius;
                let cumulativeRatio = 0;

                return (
                  <div className="w-full py-2 animate-in fade-in duration-200">
                    <div className="flex flex-col md:flex-row items-center justify-between gap-4 sm:gap-6 px-1 sm:px-4 py-2">
                      <div className="relative w-40 h-40 sm:w-44 sm:h-44 flex items-center justify-center shrink-0">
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
                            const ratio = slice.hrs / donutTotal;
                            const sliceLength = ratio * circumference;
                            const dashLength = Math.max(0, sliceLength - (displaySlices.length > 1 ? 2 : 0));
                            const strokeDasharray = `${dashLength} ${circumference}`;
                            const strokeDashoffset = -cumulativeRatio * circumference;
                            cumulativeRatio += ratio;
                            return (
                              <circle
                                key={idx}
                                cx="70"
                                cy="70"
                                r={radius}
                                fill="transparent"
                                stroke={slice.color}
                                strokeWidth="14"
                                strokeDasharray={strokeDasharray}
                                strokeDashoffset={strokeDashoffset}
                                strokeLinecap="round"
                                className="transition-all duration-500"
                              />
                            );
                          })}
                        </svg>
                        <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none text-center">
                          <span className="text-xl font-medium tracking-[-0.7px] text-[#172B4D] leading-none">{totalLogHrs}h</span>
                          <span className="text-[10px] font-bold text-[#5E6C84] mt-0.5">{loggedPct}% Logged</span>
                        </div>
                      </div>

                      <div className="flex-1 w-full space-y-3">
                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                          <div className="p-3 rounded-lg border border-[#E3E8F3] bg-white flex flex-col justify-between shadow-2xs">
                            <span className="text-[10px] font-bold uppercase tracking-wider text-[#69666D]">Planned Estimate</span>
                            <div className="flex items-baseline gap-1 mt-1">
                              <span className="text-lg font-medium tracking-[-0.5px] text-[#2A262C]">{totalEstHrs}h</span>
                              <span className="text-[10px] font-semibold text-[#69666D]">Total</span>
                            </div>
                          </div>
                          <div className="p-3 rounded-lg border border-[#E3E8F3] bg-white flex flex-col justify-between shadow-2xs">
                            <span className="text-[10px] font-bold uppercase tracking-wider text-[#69666D]">Actual Logged</span>
                            <div className="flex items-baseline gap-1 mt-1">
                              <span className="text-lg font-medium tracking-[-0.5px] text-[#2F4EB8]">{totalLogHrs}h</span>
                              <span className="text-[10px] font-bold text-[#2F4EB8]">({loggedPct}%)</span>
                            </div>
                          </div>
                          <div className="p-3 rounded-lg border border-[#E3E8F3] bg-white flex flex-col justify-between shadow-2xs">
                            <span className="text-[10px] font-bold uppercase tracking-wider text-[#69666D]">Remaining</span>
                            <div className="flex items-baseline gap-1 mt-1">
                              <span className="text-lg font-medium tracking-[-0.5px] text-[#B42318]">{totalRemHrs}h</span>
                              <span className="text-[10px] font-semibold text-[#B42318]">({remPct}%)</span>
                            </div>
                          </div>
                        </div>

                        <div className="p-3 rounded-lg bg-white border border-[#E3E8F3] shadow-2xs">
                          <div className="flex items-center justify-between text-xs font-bold text-[#172B4D] mb-1.5">
                            <span>Effort Completion Progress</span>
                            <span className="text-blue-700 font-bold">{totalLogHrs} / {totalEstHrs}h ({loggedPct}%)</span>
                          </div>
                          <div className="h-2 w-full bg-[#EBECF0] rounded-full overflow-hidden">
                            <div
                              style={{ width: `${Math.min(100, loggedPct)}%` }}
                              className="h-full bg-[#1D4ED8] rounded-full transition-all duration-500"
                            />
                          </div>
                        </div>
                      </div>
                    </div>
                  </div>
                );
              }

              // 2. PIE VIEW
              if (effortChartMode === 'PIE') {
                const pieSlices = [
                  { label: 'Actual Logged', hrs: totalLogHrs, color: '#1D4ED8' },
                  { label: 'Remaining Effort', hrs: totalRemHrs, color: '#FFAB00' },
                  ...(totalEstHrs > totalLogHrs + totalRemHrs ? [{ label: 'Unallocated Planned', hrs: Math.round((totalEstHrs - totalLogHrs - totalRemHrs) * 10) / 10, color: '#3B82F6' }] : [])
                ].filter(s => s.hrs > 0);

                const displayPie = pieSlices.length > 0
                  ? pieSlices
                  : [{ label: 'Estimated Effort', hrs: Math.max(totalEstHrs, 1), color: '#3B82F6' }];

                const pieTotal = displayPie.reduce((acc, s) => acc + s.hrs, 0);
                const cx = 70;
                const cy = 70;
                const r = 54;
                let curAngle = 0;

                return (
                  <div className="w-full py-2 animate-in fade-in duration-200">
                    <div className="flex flex-col md:flex-row items-center justify-around gap-4 sm:gap-6 px-1 sm:px-4 py-2">
                      <div className="relative w-40 h-40 sm:w-44 sm:h-44 flex items-center justify-center shrink-0">
                        <svg className="w-full h-full overflow-visible" viewBox="0 0 140 140">
                          {displayPie.length === 1 ? (
                            <circle cx={cx} cy={cy} r={r} fill={displayPie[0].color} stroke="#FFFFFF" strokeWidth="1.5" />
                          ) : (
                            displayPie.map((slice, idx) => {
                              const sliceAngle = (slice.hrs / pieTotal) * 360;
                              const startRad = (curAngle * Math.PI) / 180;
                              const endRad = ((curAngle + sliceAngle) * Math.PI) / 180;
                              curAngle += sliceAngle;

                              const x1 = cx + r * Math.cos(startRad);
                              const y1 = cy + r * Math.sin(startRad);
                              const x2 = cx + r * Math.cos(endRad);
                              const y2 = cy + r * Math.sin(endRad);
                              const largeArc = sliceAngle > 180 ? 1 : 0;

                              return (
                                <path
                                  key={`effort-pie-${idx}`}
                                  d={`M ${cx} ${cy} L ${x1} ${y1} A ${r} ${r} 0 ${largeArc} 1 ${x2} ${y2} Z`}
                                  fill={slice.color}
                                  stroke="#FFFFFF"
                                  strokeWidth="1.5"
                                  className="transition-all duration-500 hover:opacity-90 cursor-pointer"
                                />
                              );
                            })
                          )}
                        </svg>
                      </div>

                      <div className="flex-1 max-w-md space-y-2.5">
                        {displayPie.map((slice, idx) => {
                          const pct = pieTotal > 0 ? Math.round((slice.hrs / pieTotal) * 100) : 0;
                          return (
                            <div key={idx} className="flex items-center justify-between p-2.5 rounded-lg border border-[#DFE1E6] bg-[#FAFBFC] hover:bg-white transition-colors">
                              <div className="flex items-center gap-2.5">
                                <span className="w-3.5 h-3.5 rounded-full shrink-0 shadow-xs" style={{ backgroundColor: slice.color }} />
                                <span className="text-xs font-bold text-[#172B4D]">{slice.label}</span>
                              </div>
                              <div className="flex items-center gap-2">
                                <span className="text-xs font-bold text-[#172B4D]">{slice.hrs}h</span>
                                <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-slate-100 text-slate-700 border border-slate-200">
                                  {pct}%
                                </span>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  </div>
                );
              }

              // 3. FUNNEL VIEW
              if (effortChartMode === 'FUNNEL') {
                return (
                  <div className="w-full py-3 px-1 sm:px-2 animate-in fade-in duration-200">
                    <div className="space-y-3 max-w-2xl mx-auto">
                      <div className="flex flex-col sm:flex-row sm:items-center gap-1.5 sm:gap-3">
                        <div className="sm:w-32 sm:text-right shrink-0">
                          <span className="text-xs font-bold text-[#172B4D]">1. Total Estimate</span>
                          <p className="text-[10px] text-[#6B778C]">Planned Commitment</p>
                        </div>
                        <div className="flex-1 bg-white border border-[#E3E8F3] rounded-lg p-2.5 flex items-center justify-between shadow-2xs">
                          <div className="flex items-center gap-2">
                            <span className="w-2.5 h-2.5 rounded-full bg-[#2F4EB8]" />
                            <span className="text-xs font-bold text-[#172B4D]">{totalEstHrs} Hours Planned</span>
                          </div>
                          <span className="text-xs font-bold text-[#2F4EB8] bg-white px-2 py-0.5 rounded border border-[#D1E7FC]">100%</span>
                        </div>
                      </div>

                      <div className="flex flex-col sm:flex-row sm:items-center gap-1.5 sm:gap-3">
                        <div className="sm:w-32 sm:text-right shrink-0">
                          <span className="text-xs font-bold text-[#172B4D]">2. Actual Logged</span>
                          <p className="text-[10px] text-[#6B778C]">Tracked Execution</p>
                        </div>
                        <div className="flex-1">
                          <div
                            style={{ width: `${Math.max(45, Math.min(100, loggedPct))}%` }}
                            className="bg-white border border-[#E3E8F3] rounded-lg p-2.5 flex items-center justify-between gap-2 shadow-2xs transition-all duration-500"
                          >
                            <div className="flex items-center gap-2 min-w-0">
                              <span className="w-2.5 h-2.5 rounded-full bg-[#2F4EB8] shrink-0" />
                              <span className="text-xs font-bold text-[#2A262C] truncate">{totalLogHrs}h Logged</span>
                            </div>
                            <span className="text-xs font-bold text-[#2F4EB8] bg-white px-2 py-0.5 rounded border border-[#D1E7FC] shrink-0">{loggedPct}%</span>
                          </div>
                        </div>
                      </div>

                      <div className="flex flex-col sm:flex-row sm:items-center gap-1.5 sm:gap-3">
                        <div className="sm:w-32 sm:text-right shrink-0">
                          <span className="text-xs font-bold text-[#172B4D]">3. Remaining Work</span>
                          <p className="text-[10px] text-[#6B778C]">Outstanding Hours</p>
                        </div>
                        <div className="flex-1">
                          <div
                            style={{ width: `${Math.max(45, Math.min(100, remPct))}%` }}
                            className="bg-white border border-[#E3E8F3] rounded-lg p-2.5 flex items-center justify-between gap-2 shadow-2xs transition-all duration-500"
                          >
                            <div className="flex items-center gap-2 min-w-0">
                              <span className="w-2.5 h-2.5 rounded-full bg-[#B42318] shrink-0" />
                              <span className="text-xs font-bold text-[#2A262C] truncate">{totalRemHrs}h Remaining</span>
                            </div>
                            <span className="text-xs font-bold text-[#B42318] bg-white px-2 py-0.5 rounded border border-[#FDECEA] shrink-0">{remPct}%</span>
                          </div>
                        </div>
                      </div>
                    </div>

                    <div className="mt-4 pt-3 border-t border-[#F4F5F7] grid grid-cols-3 gap-2 sm:gap-3 text-center">
                      <div className="bg-white rounded-lg p-2 border border-[#E3E8F3] shadow-2xs">
                        <span className="text-[10px] font-bold text-[#6B778C] uppercase">Planned Effort</span>
                        <p className="text-sm font-medium tracking-[-0.5px] text-[#2F4EB8]">{totalEstHrs}h</p>
                      </div>
                      <div className="bg-white rounded-lg p-2 border border-[#E3E8F3] shadow-2xs">
                        <span className="text-[10px] font-bold text-[#6B778C] uppercase">Actual Logged</span>
                        <p className="text-sm font-medium tracking-[-0.5px] text-[#2A262C]">{totalLogHrs}h ({loggedPct}%)</p>
                      </div>
                      <div className="bg-white rounded-lg p-2 border border-[#E3E8F3] shadow-2xs">
                        <span className="text-[10px] font-bold text-[#6B778C] uppercase">Remaining Work</span>
                        <p className="text-sm font-medium tracking-[-0.5px] text-[#B42318]">{totalRemHrs}h</p>
                      </div>
                    </div>
                  </div>
                );
              }

              // 4. PYRAMID VIEW
              if (effortChartMode === 'PYRAMID') {
                return (
                  <div className="w-full py-3 px-1 sm:px-4 animate-in fade-in duration-200">
                    <div className="flex flex-col items-center space-y-2 max-w-lg mx-auto">
                      <div className="w-[78%] sm:w-[50%] bg-amber-50 border-2 border-amber-300 rounded-t-xl p-3 text-center shadow-xs transition-all">
                        <span className="text-[10px] font-bold uppercase tracking-wider text-amber-800">Remaining Effort (Apex)</span>
                        <p className="text-lg font-medium tracking-[-0.5px] text-amber-700">{totalRemHrs} Hours</p>
                        <span className="text-[10px] font-bold text-amber-700 bg-amber-100/70 px-2 py-0.5 rounded-full inline-block mt-0.5">
                          {remPct}% of Planned Effort
                        </span>
                      </div>

                      <div className="w-[90%] sm:w-[75%] bg-blue-100/60 border-2 border-blue-400 rounded-md p-3 text-center shadow-xs transition-all">
                        <span className="text-[10px] font-bold uppercase tracking-wider text-blue-900">Actual Effort Logged</span>
                        <p className="text-lg font-medium tracking-[-0.5px] text-[#1D4ED8]">{totalLogHrs} Hours</p>
                        <span className="text-[10px] font-bold text-[#1D4ED8] bg-blue-50 px-2 py-0.5 rounded-full inline-block mt-0.5">
                          {loggedPct}% Execution Rate
                        </span>
                      </div>

                      <div className="w-full bg-slate-50 border-2 border-slate-300 rounded-b-xl p-3 text-center shadow-xs transition-all">
                        <span className="text-[10px] font-bold uppercase tracking-wider text-slate-800">Total Planned Estimate Base</span>
                        <p className="text-lg font-medium tracking-[-0.5px] text-[#172B4D]">{totalEstHrs} Hours Planned</p>
                        <span className="text-[10px] font-bold text-slate-600 bg-slate-200/70 px-2 py-0.5 rounded-full inline-block mt-0.5">
                          Across Selected Timeframe
                        </span>
                      </div>
                    </div>
                  </div>
                );
              }

              // 5. COUNT VIEW
              if (effortChartMode === 'COUNT') {
                return (
                  <div className="w-full py-3 px-2 animate-in fade-in duration-200">
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                      <div className="bg-[#F8FAFC] border border-[#DFE1E6] rounded-[9px] p-3.5 shadow-2xs hover:border-blue-300 transition-all">
                        <div className="flex items-center justify-between mb-1">
                          <span className="text-[10px] font-bold text-[#6B778C] uppercase tracking-wider">Estimated</span>
                          <span className="w-2.5 h-2.5 rounded-full bg-[#3B82F6]" />
                        </div>
                        <div className="text-2xl font-medium tracking-[-0.7px] text-[#3B82F6]">{totalEstHrs} <span className="text-xs font-semibold text-[#6B778C]">hrs</span></div>
                        <p className="text-[10px] text-[#5E6C84] mt-1">Total planned effort</p>
                      </div>

                      <div className="bg-[#F8FAFC] border border-[#DFE1E6] rounded-[9px] p-3.5 shadow-2xs hover:border-blue-400 transition-all">
                        <div className="flex items-center justify-between mb-1">
                          <span className="text-[10px] font-bold text-[#6B778C] uppercase tracking-wider">Actual Logged</span>
                          <span className="w-2.5 h-2.5 rounded-full bg-[#1D4ED8]" />
                        </div>
                        <div className="text-2xl font-medium tracking-[-0.7px] text-[#1D4ED8]">{totalLogHrs} <span className="text-xs font-semibold text-[#6B778C]">hrs</span></div>
                        <p className="text-[10px] text-[#5E6C84] mt-1">{loggedPct}% logged to date</p>
                      </div>

                      <div className="bg-[#F8FAFC] border border-[#DFE1E6] rounded-[9px] p-3.5 shadow-2xs hover:border-amber-300 transition-all">
                        <div className="flex items-center justify-between mb-1">
                          <span className="text-[10px] font-bold text-[#6B778C] uppercase tracking-wider">Remaining</span>
                          <span className="w-2.5 h-2.5 rounded-full bg-[#FFAB00]" />
                        </div>
                        <div className="text-2xl font-medium tracking-[-0.7px] text-[#172B4D]">{totalRemHrs} <span className="text-xs font-semibold text-[#6B778C]">hrs</span></div>
                        <p className="text-[10px] text-[#5E6C84] mt-1">Pending work to complete</p>
                      </div>

                      <div className="bg-[#F8FAFC] border border-[#DFE1E6] rounded-[9px] p-3.5 shadow-2xs hover:border-emerald-300 transition-all">
                        <div className="flex items-center justify-between mb-1">
                          <span className="text-[10px] font-bold text-[#6B778C] uppercase tracking-wider">Variance</span>
                          <span className="w-2.5 h-2.5 rounded-full bg-[#10B981]" />
                        </div>
                        <div className="text-2xl font-medium tracking-[-0.7px] text-[#172B4D]">
                          {totalLogHrs >= totalEstHrs ? '100%' : `${loggedPct}%`}
                        </div>
                        <p className="text-[10px] text-[#5E6C84] mt-1">
                          {totalLogHrs >= totalEstHrs ? 'Estimate fulfilled' : `${Math.round((totalEstHrs - totalLogHrs) * 10) / 10}h left`}
                        </p>
                      </div>
                    </div>

                    <div className="mt-4 pt-3 border-t border-[#F4F5F7]">
                      <div className="flex items-center justify-between text-xs font-bold text-[#172B4D] mb-1.5">
                        <span>Effort Fulfillment</span>
                        <span className="text-[#1D4ED8] font-semibold">{totalLogHrs} / {totalEstHrs}h ({loggedPct}%)</span>
                      </div>
                      <div className="h-2.5 w-full bg-[#F1F5F9] rounded-full overflow-hidden">
                        <div
                          style={{ width: `${Math.min(100, loggedPct)}%` }}
                          className="h-full bg-[#1D4ED8] rounded-full transition-all duration-500"
                        />
                      </div>
                    </div>
                  </div>
                );
              }

              // 6. TABLE VIEW
              if (effortChartMode === 'TABLE') {
                return (
                  <div className="w-full py-2 animate-in fade-in duration-200">
                    <div className="overflow-x-auto max-h-64 overflow-y-auto rounded-lg border border-[#DFE1E6]">
                      <table className="w-full text-left border-collapse text-xs">
                        <thead className="bg-[#FAFBFC] sticky top-0 border-b border-[#DFE1E6] z-10">
                          <tr>
                            <th className="py-2 px-3 font-bold text-[#172B4D]">Week</th>
                            <th className="py-2 px-3 font-bold text-[#172B4D]">Date Range</th>
                            <th className="py-2 px-3 font-bold text-[#3B82F6] text-right">Estimated</th>
                            <th className="py-2 px-3 font-bold text-[#1D4ED8] text-right">Logged</th>
                            <th className="py-2 px-3 font-bold text-[#F59E0B] text-right">Remaining</th>
                            <th className="py-2 px-3 font-bold text-[#172B4D] text-right">Logged %</th>
                            <th className="py-2 px-3 font-bold text-[#172B4D] text-center">Status</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-[#EBECF0]">
                          {weeklyEffortList.map((w, idx) => {
                            const wEst = Math.round(w.estimatedHrs * 10) / 10;
                            const wLog = Math.round(w.loggedHrs * 10) / 10;
                            const wRem = Math.round(w.remainingHrs * 10) / 10;
                            const wPct = wEst > 0 ? Math.round((wLog / wEst) * 100) : (wLog > 0 ? 100 : 0);

                            return (
                              <tr key={idx} className={`hover:bg-[#F4F5F7] transition-colors ${w.isCurrentWeek ? 'bg-blue-50/40 font-semibold' : ''}`}>
                                <td className="py-2 px-3 text-[#172B4D] font-bold flex items-center gap-1.5">
                                  <span>Week {w.weekNum}</span>
                                  {w.isCurrentWeek && (
                                    <span className="text-[9px] font-bold uppercase px-1.5 py-0.5 rounded bg-blue-100 text-blue-700">Now</span>
                                  )}
                                </td>
                                <td className="py-2 px-3 text-[#5E6C84]">{w.weekLabel}</td>
                                <td className="py-2 px-3 text-right font-semibold text-[#3B82F6]">{wEst}h</td>
                                <td className="py-2 px-3 text-right font-semibold text-[#1D4ED8]">{wLog}h</td>
                                <td className="py-2 px-3 text-right font-semibold text-[#F59E0B]">{wRem}h</td>
                                <td className="py-2 px-3 text-right font-bold text-[#172B4D]">{wPct}%</td>
                                <td className="py-2 px-3 text-center">
                                  {wLog > 0 ? (
                                    <span className="inline-block px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200">
                                      Active
                                    </span>
                                  ) : (
                                    <span className="inline-block px-2 py-0.5 rounded-full text-[10px] font-medium bg-slate-50 text-slate-500 border border-slate-200">
                                      No Log
                                    </span>
                                  )}
                                </td>
                              </tr>
                            );
                          })}
                        </tbody>
                        <tfoot className="bg-[#FAFBFC] font-bold border-t-2 border-[#DFE1E6]">
                          <tr>
                            <td colSpan={2} className="py-2.5 px-3 text-[#172B4D] font-semibold">Total Summary</td>
                            <td className="py-2.5 px-3 text-right text-[#3B82F6] font-semibold">{totalEstHrs}h</td>
                            <td className="py-2.5 px-3 text-right text-[#1D4ED8] font-semibold">{totalLogHrs}h</td>
                            <td className="py-2.5 px-3 text-right text-[#F59E0B] font-semibold">{totalRemHrs}h</td>
                            <td className="py-2.5 px-3 text-right text-[#172B4D] font-semibold">{loggedPct}%</td>
                            <td className="py-2.5 px-3 text-center">
                              <span className="inline-block px-2 py-0.5 rounded-full text-[10px] font-bold bg-blue-50 text-blue-700 border border-blue-200">
                                Overall
                              </span>
                            </td>
                          </tr>
                        </tfoot>
                      </table>
                    </div>
                  </div>
                );
              }

              return null;
            })()}

            {/* SVG Chart Views (BAR, LINE, AREA) */}
            {(effortChartMode === 'BAR' || effortChartMode === 'LINE' || effortChartMode === 'AREA') && (
              <div>
                <div className="pt-1">
                  <svg viewBox="0 0 1150 152" className="w-full h-36 overflow-visible">
                    {(() => {
                      const chartLeft = 35;
                      const chartRight = 1120;
                      const chartTop = 22;
                      const chartBottom = 118;
                      const chartHeight = chartBottom - chartTop;
                      const list = weeklyEffortList;
                      const n = Math.max(1, list.length);
                      const maxVal = Math.max(
                        1,
                        ...list.flatMap(w => [
                          effortMetricFilters.logged ? w.loggedHrs : 0,
                          effortMetricFilters.estimated ? w.estimatedHrs : 0,
                          effortMetricFilters.remaining ? w.remainingHrs : 0
                        ])
                      );
                      const yMax = Math.max(4, Math.ceil(maxVal));
                      const getY = (val: number) => chartBottom - (Math.min(val, yMax) / yMax) * chartHeight;
                      const slotW = (chartRight - chartLeft) / n;

                      // Active series count for dynamic bar sizing
                      const activeBarCount = [
                        effortMetricFilters.estimated,
                        effortMetricFilters.logged,
                        effortMetricFilters.remaining
                      ].filter(Boolean).length;

                      const subBarW = activeBarCount <= 1 ? 26 : (activeBarCount === 2 ? 20 : 16);
                      const gap = 3;
                      const groupW = activeBarCount * subBarW + Math.max(0, activeBarCount - 1) * gap;

                      // Integer ticks matching Image 2: 4, 3, 2, 1
                      const ticks: number[] = [];
                      if (yMax <= 5) {
                        for (let t = yMax; t >= 1; t--) ticks.push(t);
                      } else {
                        const step = Math.ceil(yMax / 4);
                        for (let t = step * 4; t >= step; t -= step) ticks.push(t);
                      }

                      const createSpline = (pts: Array<{ x: number; y: number }>) => {
                        return pts.reduce((acc, p, i) => {
                          if (i === 0) return `M ${p.x.toFixed(1)},${p.y.toFixed(1)}`;
                          const prev = pts[i - 1];
                          const cx1 = (prev.x + (p.x - prev.x) / 2).toFixed(1);
                          const cy1 = prev.y.toFixed(1);
                          const cx2 = (prev.x + (p.x - prev.x) / 2).toFixed(1);
                          const cy2 = p.y.toFixed(1);
                          return `${acc} C ${cx1},${cy1} ${cx2},${cy2} ${p.x.toFixed(1)},${p.y.toFixed(1)}`;
                        }, '');
                      };

                      // Series points
                      const logPoints = list.map((w, i) => ({
                        x: chartLeft + (i + 0.5) * slotW,
                        y: getY(w.loggedHrs)
                      }));
                      const estPoints = list.map((w, i) => ({
                        x: chartLeft + (i + 0.5) * slotW,
                        y: getY(w.estimatedHrs)
                      }));
                      const remPoints = list.map((w, i) => ({
                        x: chartLeft + (i + 0.5) * slotW,
                        y: getY(w.remainingHrs)
                      }));

                      const logPath = createSpline(logPoints);
                      const estPath = createSpline(estPoints);
                      const remPath = createSpline(remPoints);

                      const firstP = logPoints[0];
                      const lastP = logPoints[logPoints.length - 1];
                      const logAreaPath = `${logPath} L ${lastP.x.toFixed(1)},${chartBottom} L ${firstP.x.toFixed(1)},${chartBottom} Z`;
                      const estAreaPath = `${estPath} L ${lastP.x.toFixed(1)},${chartBottom} L ${firstP.x.toFixed(1)},${chartBottom} Z`;

                      return (
                        <>
                          <defs>
                            <linearGradient id="effortTrendAreaGrad" x1="0" y1="0" x2="0" y2="1">
                              <stop offset="0%" stopColor="#1D4ED8" stopOpacity={effortChartMode === 'AREA' ? "0.25" : "0.12"} />
                              <stop offset="100%" stopColor="#1D4ED8" stopOpacity="0.0" />
                            </linearGradient>
                            <linearGradient id="effortEstAreaGrad" x1="0" y1="0" x2="0" y2="1">
                              <stop offset="0%" stopColor="#3B82F6" stopOpacity="0.18" />
                              <stop offset="100%" stopColor="#3B82F6" stopOpacity="0.0" />
                            </linearGradient>
                            <filter id="effortTooltipShadow" x="-15%" y="-15%" width="130%" height="130%">
                              <feDropShadow dx="0" dy="3" stdDeviation="4" floodColor="#091E42" floodOpacity="0.15" />
                            </filter>
                          </defs>

                          {ticks.map(t => {
                            const y = getY(t);
                            return (
                              <g key={`effort-grid-${t}`}>
                                <line
                                  x1={chartLeft}
                                  y1={y}
                                  x2={chartRight}
                                  y2={y}
                                  stroke="#E3E8F3"
                                  strokeWidth="1"
                                />
                                <text
                                  x={chartLeft - 12}
                                  y={y + 3.5}
                                  textAnchor="end"
                                  className="text-[11px] font-medium fill-[#69666D]"
                                >
                                  {t}
                                </text>
                              </g>
                            );
                          })}

                          <text
                            x={chartLeft - 12}
                            y={chartBottom + 3.5}
                            textAnchor="end"
                            className="text-[11px] font-medium fill-[#69666D]"
                          >
                            0
                          </text>

                          <line
                            x1={chartLeft}
                            y1={chartBottom}
                            x2={chartRight}
                            y2={chartBottom}
                            stroke="#E3E8F3"
                            strokeWidth="1"
                          />

                          {/* LINE & AREA TRENDS (Shown in 'LINE' or 'AREA' mode) */}
                          {(effortChartMode === 'LINE' || effortChartMode === 'AREA') && (
                            <>
                              {/* Estimated Area Fill (in AREA mode) */}
                              {effortChartMode === 'AREA' && effortMetricFilters.estimated && (
                                <path d={estAreaPath} fill="url(#effortEstAreaGrad)" />
                              )}

                              {/* Actual Logged Area Fill */}
                              {effortMetricFilters.logged && (
                                <path d={logAreaPath} fill="url(#effortTrendAreaGrad)" />
                              )}

                              {/* Actual Logged Line Trend */}
                              {effortMetricFilters.logged && (
                                <path
                                  d={logPath}
                                  fill="none"
                                  stroke="#233D96"
                                  strokeWidth="2.5"
                                  strokeLinecap="round"
                                  strokeLinejoin="round"
                                />
                              )}

                              {/* Total Estimated Line Trend */}
                              {effortMetricFilters.estimated && (
                                <path
                                  d={estPath}
                                  fill="none"
                                  stroke="#A9C3F2"
                                  strokeWidth="2.2"
                                  strokeDasharray={effortChartMode === 'AREA' ? undefined : "5 3"}
                                  strokeLinecap="round"
                                  strokeLinejoin="round"
                                />
                              )}

                              {/* Remaining Effort Line Trend */}
                              {effortMetricFilters.remaining && (
                                <path
                                  d={remPath}
                                  fill="none"
                                  stroke="#2A262C"
                                  strokeWidth="2"
                                  strokeDasharray="3 3"
                                  strokeLinecap="round"
                                  strokeLinejoin="round"
                                />
                              )}
                            </>
                          )}

                          {/* PER-WEEK ELEMENTS (BARS and/or LINE NODES) */}
                          {list.map((w, i) => {
                            const centerX = chartLeft + (i + 0.5) * slotW;
                            const groupStartX = centerX - groupW / 2;

                            let currentOffset = 0;

                            // Helper for bars with rounded top corners and flat bottom (no bottom border-radius)
                            const getTopRoundedBar = (x: number, y: number, width: number, height: number, r = 3) => {
                              const radius = Math.min(r, width / 2, height);
                              if (height <= 0) return '';
                              return `M ${x},${y + height} L ${x},${y + radius} Q ${x},${y} ${x + radius},${y} L ${x + width - radius},${y} Q ${x + width},${y} ${x + width},${y + radius} L ${x + width},${y + height} Z`;
                            };

                            return (
                              <g key={`effort-week-${w.weekNum}`}>
                                {/* BARS: Rendered in 'BAR' mode */}
                                {effortChartMode === 'BAR' && (
                                  <>
                                    {/* Estimated Effort Bar - Periwinkle #A9C3F2 */}
                                    {effortMetricFilters.estimated && (() => {
                                      const estVal = w.estimatedHrs || 0;
                                      const estH = (estVal / yMax) * chartHeight;
                                      const estX = groupStartX + currentOffset;
                                      const estY = chartBottom - estH;
                                      currentOffset += subBarW + gap;

                                      return estVal > 0 ? (
                                        <>
                                          <path
                                            d={getTopRoundedBar(estX, estY, subBarW, estH, 2)}
                                            fill="#A9C3F2"
                                            className="transition-all duration-300 hover:brightness-110"
                                          />
                                          <text
                                            x={estX + subBarW / 2}
                                            y={estY - 5}
                                            textAnchor="middle"
                                            className="text-[10px] font-bold fill-[#2A262C]"
                                          >
                                            {estVal}
                                          </text>
                                        </>
                                      ) : (
                                        <circle cx={estX + subBarW / 2} cy={chartBottom} r="1.5" fill="#E3E8F3" />
                                      );
                                    })()}

                                    {/* Actual Logged Bar - Hover / Navy #233D96 */}
                                    {effortMetricFilters.logged && (() => {
                                      const logVal = w.loggedHrs || 0;
                                      const logH = (logVal / yMax) * chartHeight;
                                      const logX = groupStartX + currentOffset;
                                      const logY = chartBottom - logH;
                                      currentOffset += subBarW + gap;

                                      return logVal > 0 ? (
                                        <>
                                          <path
                                            d={getTopRoundedBar(logX, logY, subBarW, logH, 2)}
                                            fill="#233D96"
                                            className="transition-all duration-300 hover:brightness-110"
                                          />
                                          <text
                                            x={logX + subBarW / 2}
                                            y={logY - 5}
                                            textAnchor="middle"
                                            className="text-[10px] font-bold fill-[#2A262C]"
                                          >
                                            {logVal}
                                          </text>
                                        </>
                                      ) : (
                                        <circle cx={logX + subBarW / 2} cy={chartBottom} r="1.5" fill="#E3E8F3" />
                                      );
                                    })()}

                                    {/* Remaining Effort Bar - Ink #2A262C */}
                                    {effortMetricFilters.remaining && (() => {
                                      const remVal = w.remainingHrs || 0;
                                      const remH = (remVal / yMax) * chartHeight;
                                      const remX = groupStartX + currentOffset;
                                      const remY = chartBottom - remH;
                                      currentOffset += subBarW + gap;

                                      return remVal > 0 ? (
                                        <>
                                          <path
                                            d={getTopRoundedBar(remX, remY, subBarW, remH, 2)}
                                            fill="#2A262C"
                                            className="transition-all duration-300 hover:brightness-110"
                                          />
                                          <text
                                            x={remX + subBarW / 2}
                                            y={remY - 5}
                                            textAnchor="middle"
                                            className="text-[10px] font-bold fill-[#2A262C]"
                                          >
                                            {remVal}
                                          </text>
                                        </>
                                      ) : (
                                        <circle cx={remX + subBarW / 2} cy={chartBottom} r="1.5" fill="#E3E8F3" />
                                      );
                                    })()}
                                  </>
                                )}

                                {/* LINE & AREA NODES */}
                                {(effortChartMode === 'LINE' || effortChartMode === 'AREA') && (
                                  <>
                                    {/* Estimated point */}
                                    {effortMetricFilters.estimated && (
                                      <circle
                                        cx={centerX}
                                        cy={getY(w.estimatedHrs)}
                                        r={w.estimatedHrs > 0 ? '3.5' : '2'}
                                        fill="#A9C3F2"
                                        stroke="#FFFFFF"
                                        strokeWidth="1.5"
                                      />
                                    )}

                                    {/* Logged point */}
                                    {effortMetricFilters.logged && (
                                      <circle
                                        cx={centerX}
                                        cy={getY(w.loggedHrs)}
                                        r={w.isCurrentWeek ? '4' : '3'}
                                        fill="#233D96"
                                        stroke="#FFFFFF"
                                        strokeWidth="1.5"
                                      />
                                    )}

                                    {/* Remaining point */}
                                    {effortMetricFilters.remaining && w.remainingHrs > 0 && (
                                      <circle
                                        cx={centerX}
                                        cy={getY(w.remainingHrs)}
                                        r="3"
                                        fill="#2A262C"
                                        stroke="#FFFFFF"
                                        strokeWidth="1.5"
                                      />
                                    )}

                                    {/* Render values above points in line mode */}
                                    {effortMetricFilters.estimated && w.estimatedHrs > 0 && (
                                      <text
                                        x={centerX - 10}
                                        y={getY(w.estimatedHrs) - 7}
                                        textAnchor="middle"
                                        className="text-[9.5px] font-bold fill-[#2A262C]"
                                      >
                                        {w.estimatedHrs}h
                                      </text>
                                    )}
                                    {effortMetricFilters.logged && w.loggedHrs > 0 && (
                                      <text
                                        x={centerX + 10}
                                        y={getY(w.loggedHrs) - 7}
                                        textAnchor="middle"
                                        className="text-[9.5px] font-bold fill-[#2A262C]"
                                      >
                                        {w.loggedHrs}h
                                      </text>
                                    )}
                                  </>
                                )}

                                {/* X-Axis Labels */}
                                <text
                                  x={centerX}
                                  y={chartBottom + 18}
                                  textAnchor="middle"
                                  className={`text-[11px] font-bold ${w.isCurrentWeek ? 'fill-[#2F4EB8]' : 'fill-[#69666D]'}`}
                                >
                                  Week {w.weekNum}{w.isCurrentWeek ? ' (Now)' : ''}
                                </text>
                                <text
                                  x={centerX}
                                  y={chartBottom + 32}
                                  textAnchor="middle"
                                  className="text-[9.5px] font-medium fill-[#69666D]"
                                >
                                  {w.weekLabel}
                                </text>
                              </g>
                            );
                          })}

                          {/* INTERACTIVE HOVER STRIPS */}
                          {list.map((w, i) => {
                            const centerX = chartLeft + (i + 0.5) * slotW;
                            return (
                              <rect
                                key={`effort-hover-strip-${i}`}
                                x={centerX - slotW / 2}
                                y={chartTop - 15}
                                width={slotW}
                                height={chartHeight + 52}
                                fill="transparent"
                                className="cursor-pointer"
                                onMouseEnter={() => setHoveredEffortWeekIdx(i)}
                                onMouseLeave={() => setHoveredEffortWeekIdx(null)}
                              />
                            );
                          })}

                          {/* Hover Guide Line */}
                          {hoveredEffortWeekIdx !== null && (
                            <line
                              x1={chartLeft + (hoveredEffortWeekIdx + 0.5) * slotW}
                              y1={chartTop - 10}
                              x2={chartLeft + (hoveredEffortWeekIdx + 0.5) * slotW}
                              y2={chartBottom}
                              stroke="#2F4EB8"
                              strokeWidth="1.5"
                              strokeDasharray="3,3"
                              strokeOpacity="0.8"
                              pointerEvents="none"
                            />
                          )}

                          {/* Unified Date & Effort Tooltip on Hover */}
                          {hoveredEffortWeekIdx !== null && (() => {
                            const w = list[hoveredEffortWeekIdx];
                            if (!w) return null;
                            const x = chartLeft + (hoveredEffortWeekIdx + 0.5) * slotW;
                            const tipWidth = 190;
                            const tipHeight = 76;
                            const tipX = Math.max(chartLeft + 2, Math.min(chartRight - tipWidth - 2, x - tipWidth / 2));

                            const maxWeekVal = Math.max(w.estimatedHrs || 0, w.loggedHrs || 0, w.remainingHrs || 0);
                            const highestY = getY(maxWeekVal);
                            const tipY = Math.max(chartTop - 20, Math.min(chartBottom - tipHeight - 6, highestY - tipHeight - 10));

                            return (
                              <g className="pointer-events-none transition-all">
                                {/* Tooltip Card Box */}
                                <rect
                                  x={tipX}
                                  y={tipY}
                                  width={tipWidth}
                                  height={tipHeight}
                                  rx="6"
                                  fill="#FFFFFF"
                                  stroke="#E3E8F3"
                                  strokeWidth="1"
                                  filter="url(#effortTooltipShadow)"
                                />

                                {/* Header: Week & Date Range */}
                                <text
                                  x={tipX + 12}
                                  y={tipY + 17}
                                  fontSize="11.5"
                                  fontWeight="bold"
                                  fill="#2A262C"
                                >
                                  Week {w.weekNum} • {w.weekLabel}
                                </text>

                                {/* Total Estimated Effort */}
                                <circle cx={tipX + 16} cy={tipY + 33} r="3.5" fill="#A9C3F2" />
                                <text
                                  x={tipX + 26}
                                  y={tipY + 36.5}
                                  fontSize="10"
                                  fontWeight="600"
                                  fill="#69666D"
                                >
                                  Estimated:
                                </text>
                                <text
                                  x={tipX + tipWidth - 12}
                                  y={tipY + 36.5}
                                  textAnchor="end"
                                  fontSize="10.5"
                                  fontWeight="bold"
                                  fill="#2A262C"
                                >
                                  {Math.round(w.estimatedHrs * 10) / 10}h
                                </text>

                                {/* Actual Logged Effort */}
                                <circle cx={tipX + 16} cy={tipY + 49} r="3.5" fill="#233D96" />
                                <text
                                  x={tipX + 26}
                                  y={tipY + 52.5}
                                  fontSize="10"
                                  fontWeight="600"
                                  fill="#69666D"
                                >
                                  Logged:
                                </text>
                                <text
                                  x={tipX + tipWidth - 12}
                                  y={tipY + 52.5}
                                  textAnchor="end"
                                  fontSize="10.5"
                                  fontWeight="bold"
                                  fill="#2A262C"
                                >
                                  {Math.round(w.loggedHrs * 10) / 10}h
                                </text>

                                {/* Remaining Effort */}
                                <circle cx={tipX + 16} cy={tipY + 65} r="3.5" fill="#2A262C" />
                                <text
                                  x={tipX + 26}
                                  y={tipY + 68.5}
                                  fontSize="10"
                                  fontWeight="600"
                                  fill="#69666D"
                                >
                                  Remaining:
                                </text>
                                <text
                                  x={tipX + tipWidth - 12}
                                  y={tipY + 68.5}
                                  textAnchor="end"
                                  fontSize="10.5"
                                  fontWeight="bold"
                                  fill="#2A262C"
                                >
                                  {Math.round(w.remainingHrs * 10) / 10}h
                                </text>
                              </g>
                            );
                          })()}
                        </>
                      );
                    })()}
                  </svg>
                </div>

                {/* Interactive Graph Legend for Estimated, Actual, and Remaining (Placed down of graph) */}
                <div className="flex flex-wrap items-center justify-center gap-x-4 gap-y-2 sm:gap-6 text-xs text-[#69666D] mt-2 pt-2">
                  <button
                    type="button"
                    onClick={() => setEffortMetricFilters(f => ({ ...f, estimated: !f.estimated }))}
                    className={`flex items-center gap-2 text-xs font-semibold transition-all cursor-pointer ${effortMetricFilters.estimated
                      ? 'text-[#2A262C] hover:text-[#2F4EB8]'
                      : 'text-[#69666D] opacity-40 line-through'
                      }`}
                  >
                    <span className="w-2.5 h-2.5 rounded-[2px] bg-[#A9C3F2]" />
                    <span>Total Estimated Effort</span>
                    <span className="text-[11px] text-[#69666D] font-normal">({timeTrackingData.totalEstimatedHrs}h)</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setEffortMetricFilters(f => ({ ...f, logged: !f.logged }))}
                    className={`flex items-center gap-2 text-xs font-semibold transition-all cursor-pointer ${effortMetricFilters.logged
                      ? 'text-[#2A262C] hover:text-[#2F4EB8]'
                      : 'text-[#69666D] opacity-40 line-through'
                      }`}
                  >
                    <span className="w-2.5 h-2.5 rounded-[2px] bg-[#233D96]" />
                    <span>Actual Effort Logged</span>
                    <span className="text-[11px] text-[#69666D] font-normal">({timeTrackingData.totalLoggedHrs}h)</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setEffortMetricFilters(f => ({ ...f, remaining: !f.remaining }))}
                    className={`flex items-center gap-2 text-xs font-semibold transition-all cursor-pointer ${effortMetricFilters.remaining
                      ? 'text-[#2A262C] hover:text-[#2F4EB8]'
                      : 'text-[#69666D] opacity-40 line-through'
                      }`}
                  >
                    <span className="w-2.5 h-2.5 rounded-[2px] bg-[#2A262C]" />
                    <span>Remaining Effort</span>
                    <span className="text-[11px] text-[#69666D] font-normal">({timeTrackingData.totalRemainingHrs}h)</span>
                  </button>

                  {(effortChartMode === 'LINE' || effortChartMode === 'AREA') && (
                    <div className="flex items-center gap-1 text-[10px] font-medium text-[#69666D] pl-1.5">
                      <span className="w-3 h-0.5 bg-[#2F4EB8]" />
                      <span>{effortChartMode === 'AREA' ? 'Area Fill & Trend' : 'Line Trend'}</span>
                    </div>
                  )}
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Team effort bar chart & Tasks table */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 animate-in fade-in slide-in-from-bottom-3 duration-300">
          {/* Left Column: Team Effort Chart */}
          <div className="bg-white p-[16px] sm:p-5 rounded-[9px] border border-[#E3E8F3] shadow-2xs flex flex-col justify-between min-w-0">
            <div>
              <div className="flex items-center justify-between gap-3 mb-4">
                <h3 className="text-sm font-bold text-[#2A262C]">Effort by Team Member</h3>
                {timeTrackingData.chartData.length > 5 && (
                  <button
                    type="button"
                    onClick={() => setShowAllTeamMembers(!showAllTeamMembers)}
                    className="text-xs font-bold text-[#2F4EB8] hover:text-[#233D96] hover:underline flex items-center gap-1 cursor-pointer transition-colors"
                  >
                    <span>{showAllTeamMembers ? 'Show Less' : `View All (${timeTrackingData.chartData.length})`}</span>
                    <ArrowRight size={13} className={showAllTeamMembers ? '-rotate-90 transition-transform' : 'transition-transform'} />
                  </button>
                )}
              </div>

              {timeTrackingData.chartData.length === 0 ? (
                <div className="py-12 text-center text-[#69666D] text-xs flex-1 flex items-center justify-center border border-dashed border-[#E3E8F3] rounded-lg">
                  No time tracking data for any team member yet.
                </div>
              ) : (
                <div className={`space-y-4 overflow-y-auto flex-1 ${showAllTeamMembers ? 'max-h-96' : ''} pr-2`}>
                  {(showAllTeamMembers
                    ? timeTrackingData.chartData
                    : timeTrackingData.chartData.slice(0, 5)
                  ).map(data => {
                    const maxVal = Math.max(...timeTrackingData.chartData.map(d => Math.max(d.estimated, d.logged)));
                    const estPct = maxVal > 0 ? (data.estimated / maxVal) * 100 : 0;
                    const logPct = maxVal > 0 ? (data.logged / maxVal) * 100 : 0;

                    return (
                      <div key={data.name} className="space-y-1.5 p-2 hover:bg-[#F8FAFE] rounded-lg transition-colors">
                        <span className="text-xs font-bold text-[#2A262C] block">{data.name}</span>
                        <div className="space-y-1">
                          <div className="flex items-center gap-2">
                            <div className="flex-1 h-3 rounded overflow-hidden">
                              <svg className="w-full h-3 rounded" style={{ height: '12px', display: 'block' }}>
                                <rect x="0" y="0" width="100%" height="12" fill="#EFF3FD" rx="3" />
                                {estPct > 0 && (
                                  <rect
                                    x="0"
                                    y="0"
                                    width={`${Math.min(100, Math.max(3, estPct))}%`}
                                    height="12"
                                    fill="#A9C3F2"
                                    rx="3"
                                    className="transition-all duration-500"
                                  />
                                )}
                              </svg>
                            </div>
                            <span className="text-[10px] font-bold text-[#69666D] w-14 text-right shrink-0">{data.estimated}h est</span>
                          </div>
                          <div className="flex items-center gap-2">
                            <div className="flex-1 h-3 rounded overflow-hidden">
                              <svg className="w-full h-3 rounded" style={{ height: '12px', display: 'block' }}>
                                <rect x="0" y="0" width="100%" height="12" fill="#EFF3FD" rx="3" />
                                {logPct > 0 && (
                                  <rect
                                    x="0"
                                    y="0"
                                    width={`${Math.min(100, Math.max(3, logPct))}%`}
                                    height="12"
                                    fill="#233D96"
                                    rx="3"
                                    className="transition-all duration-500"
                                  />
                                )}
                              </svg>
                            </div>
                            <span className="text-[10px] font-bold text-[#2F4EB8] w-14 text-right shrink-0">{data.logged}h logged</span>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Footer View All option */}
            {timeTrackingData.chartData.length > 5 && (
              <div className="mt-3 pt-3 border-t border-[#E3E8F3] flex flex-wrap items-center justify-between gap-2 text-xs">
                <span className="text-[11px] text-[#69666D] font-medium">
                  Showing {showAllTeamMembers ? timeTrackingData.chartData.length : 5} of {timeTrackingData.chartData.length} team members
                </span>
                <button
                  type="button"
                  onClick={() => setShowAllTeamMembers(!showAllTeamMembers)}
                  className="text-xs font-bold text-[#2F4EB8] hover:text-[#233D96] hover:underline flex items-center gap-1 cursor-pointer transition-colors"
                >
                  <span>{showAllTeamMembers ? 'Show Less' : `View All (${timeTrackingData.chartData.length})`}</span>
                  <ArrowRight size={13} className={showAllTeamMembers ? '-rotate-90 transition-transform' : 'transition-transform'} />
                </button>
              </div>
            )}
          </div>

          {/* Right Column: Effort by Task Table */}
          <div className="bg-white p-[16px] sm:p-5 rounded-[9px] border border-[#E3E8F3] shadow-2xs overflow-x-auto flex flex-col justify-between min-w-0">
            <div>
              <div className="flex items-center justify-between gap-3 mb-4">
                <h3 className="text-sm font-bold text-[#2A262C]">Effort by Work Item</h3>
                {timeTrackingData.tasksWithTime.length > 5 && (
                  <button
                    type="button"
                    onClick={() => setShowAllWorkItems(!showAllWorkItems)}
                    className="text-xs font-bold text-[#2F4EB8] hover:text-[#233D96] hover:underline flex items-center gap-1 cursor-pointer transition-colors"
                  >
                    <span>{showAllWorkItems ? 'Show Less' : `View All (${timeTrackingData.tasksWithTime.length})`}</span>
                    <ArrowRight size={13} className={showAllWorkItems ? '-rotate-90 transition-transform' : 'transition-transform'} />
                  </button>
                )}
              </div>

              {timeTrackingData.tasksWithTime.length === 0 ? (
                <div className="py-12 text-center text-[#69666D] text-xs flex-1 flex items-center justify-center border border-dashed border-[#E3E8F3] rounded-lg">
                  No time tracking estimates or work logs found for active tasks.
                </div>
              ) : (
                <>
                  {/* Mobile Compact Work Item Effort Cards */}
                  <div className={`sm:hidden space-y-2.5 overflow-y-auto flex-1 ${showAllWorkItems ? 'max-h-96' : ''}`}>
                    {(showAllWorkItems
                      ? timeTrackingData.tasksWithTime
                      : timeTrackingData.tasksWithTime.slice(0, 5)
                    ).map(t => {
                      const spent = t.timeSpentSeconds || 0;
                      const remaining = t.remainingEstimateSeconds || 0;
                      const total = spent + remaining;
                      const progress = total > 0 ? Math.round((spent / total) * 100) : 0;

                      return (
                        <div key={t.id} className="p-[12px] rounded-lg border border-[#E3E8F3] bg-[#F8FAFE]/70 space-y-2">
                          <div className="min-w-0">
                            <span className="text-xs font-bold text-[#2F4EB8] block line-clamp-2" title={`${getTaskCode(t.id, t.project?.name || project?.name, t.projectSequence)}: ${t.title}`}>
                              {getTaskCode(t.id, t.project?.name || project?.name, t.projectSequence)}: {t.title}
                            </span>
                            <span className="text-[10.5px] text-[#69666D]">{t.assignee?.name || 'Unassigned'}</span>
                          </div>
                          <div className="grid grid-cols-3 gap-2 text-center bg-white rounded-md p-2 border border-[#E3E8F3]">
                            <div>
                              <span className="text-[9.5px] uppercase text-[#69666D] font-bold block">Orig Est</span>
                              <span className="text-xs font-bold text-[#2A262C]">{t.originalEstimate || '0m'}</span>
                            </div>
                            <div>
                              <span className="text-[9.5px] uppercase text-[#69666D] font-bold block">Spent</span>
                              <span className="text-xs font-bold text-[#2F4EB8]">{formatSecondsToHours(t.timeSpentSeconds)}</span>
                            </div>
                            <div>
                              <span className="text-[9.5px] uppercase text-[#69666D] font-bold block">Remain</span>
                              <span className="text-xs font-bold text-[#2A262C]">{formatSecondsToHours(t.remainingEstimateSeconds)}</span>
                            </div>
                          </div>
                          <div className="flex items-center gap-2">
                            <div className="flex-1 h-2 bg-[#EFF3FD] rounded-full overflow-hidden">
                              <div className="h-full bg-[#233D96] rounded-full transition-all duration-300" style={{ width: `${Math.min(100, progress)}%` }} />
                            </div>
                            <span className="font-bold text-[#69666D] text-[10px] shrink-0">{progress}%</span>
                          </div>
                        </div>
                      );
                    })}
                  </div>

                  {/* Desktop Table */}
                  <div className={`hidden sm:block overflow-y-auto flex-1 ${showAllWorkItems ? 'max-h-96' : ''} pr-2`}>
                    <table className="w-full text-left text-xs font-medium text-[#2A262C]">
                      <thead>
                        <tr className="border-b border-[#E3E8F3] text-[#69666D] uppercase tracking-wider text-[10px]">
                          <th className="pb-3 font-bold">Key/Title</th>
                          <th className="pb-3 font-bold text-center">Original Est</th>
                          <th className="pb-3 font-bold text-center">Time Spent</th>
                          <th className="pb-3 font-bold text-center">Remaining</th>
                          <th className="pb-3 font-bold text-right">Progress</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#E3E8F3]">
                        {(showAllWorkItems
                          ? timeTrackingData.tasksWithTime
                          : timeTrackingData.tasksWithTime.slice(0, 5)
                        ).map(t => {
                          const spent = t.timeSpentSeconds || 0;
                          const remaining = t.remainingEstimateSeconds || 0;
                          const total = spent + remaining;
                          const progress = total > 0 ? Math.round((spent / total) * 100) : 0;

                          return (
                            <tr key={t.id} className="hover:bg-[#F8FAFE] transition-colors">
                              <td className="py-3 pr-2">
                                <span className="font-bold text-[#2F4EB8] block truncate max-w-xs" title={`${getTaskCode(t.id, t.project?.name || project?.name, t.projectSequence)}: ${t.title}`}>
                                  {getTaskCode(t.id, t.project?.name || project?.name, t.projectSequence)}: {t.title}
                                </span>
                                <span className="text-[10px] text-[#69666D]">{t.assignee?.name || 'Unassigned'}</span>
                              </td>
                              <td className="py-3 text-center font-bold text-[#2A262C]">{t.originalEstimate || '0m'}</td>
                              <td className="py-3 text-center font-bold text-[#2F4EB8]">{formatSecondsToHours(t.timeSpentSeconds)}</td>
                              <td className="py-3 text-center font-bold text-[#2A262C]">{formatSecondsToHours(t.remainingEstimateSeconds)}</td>
                              <td className="py-3 text-right">
                                <div className="flex items-center justify-end gap-2">
                                  <div className="w-16 h-2 rounded-full overflow-hidden flex items-center">
                                    <svg className="w-16 h-2 rounded-full" style={{ height: '8px', display: 'block' }}>
                                      <rect x="0" y="0" width="64" height="8" fill="#EFF3FD" rx="4" />
                                      {progress > 0 && (
                                        <rect
                                          x="0"
                                          y="0"
                                          width={`${Math.min(64, Math.max(3, (progress / 100) * 64))}`}
                                          height="8"
                                          fill="#233D96"
                                          rx="4"
                                        />
                                      )}
                                    </svg>
                                  </div>
                                  <span className="font-bold text-[#69666D] text-[10px] w-8 text-right">{progress}%</span>
                                </div>
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                </>
              )}
            </div>

            {/* Footer View All option */}
            {timeTrackingData.tasksWithTime.length > 5 && (
              <div className="mt-3 pt-3 border-t border-[#E3E8F3] flex flex-wrap items-center justify-between gap-2 text-xs">
                <span className="text-[11px] text-[#69666D] font-medium">
                  Showing {showAllWorkItems ? timeTrackingData.tasksWithTime.length : 5} of {timeTrackingData.tasksWithTime.length} work items
                </span>
                <button
                  type="button"
                  onClick={() => setShowAllWorkItems(!showAllWorkItems)}
                  className="text-xs font-bold text-[#2F4EB8] hover:text-[#233D96] hover:underline flex items-center gap-1 cursor-pointer transition-colors"
                >
                  <span>{showAllWorkItems ? 'Show Less' : `View All (${timeTrackingData.tasksWithTime.length})`}</span>
                  <ArrowRight size={13} className={showAllWorkItems ? '-rotate-90 transition-transform' : 'transition-transform'} />
                </button>
              </div>
            )}
          </div>
        </div>
      </div>
    );
  };

  return (
    <div className="h-full bg-[#F8FAFE] overflow-y-auto font-sans">
      {/* SUB-HEADER BREADCRUMBS */}
      <div className="bg-white border-b border-[#E3E8F3] px-[16px] md:px-8 py-3">
        <div className="flex flex-wrap items-center justify-between gap-2.5">
          <div className="flex items-center gap-1.5 sm:gap-2 text-xs sm:text-[13px] font-medium text-[#69666D] min-w-0">
            <Link to="/dashboard/projects" className="hover:text-[#3E60DA] hover:underline transition-colors cursor-pointer whitespace-nowrap">Projects</Link>
            <span className="text-[#E3E8F3]">/</span>
            <Link to={`/dashboard/project-details/${projectId}`} className="hover:text-[#3E60DA] hover:underline transition-colors cursor-pointer whitespace-nowrap">Project Hub</Link>
            <span className="text-[#E3E8F3]">/</span>
            <span className="text-[#2A262C] font-bold whitespace-nowrap">Reports</span>
          </div>
          <div className="flex items-center gap-2 no-print shrink-0 ml-auto">
            <button
              onClick={() => fetchData()}
              className="bg-white border border-[#E3E8F3] hover:bg-[#F8FAFE] h-8 px-2.5 sm:px-3 text-xs font-bold gap-1.5 cursor-pointer rounded-[6px] shadow-2xs text-[#2A262C] flex items-center transition-colors whitespace-nowrap"
              title="Sync latest project data"
            >
              <Activity size={14} className={loading ? 'animate-spin text-[#3E60DA]' : 'text-[#233D96]'} />
              <span>Sync</span>
            </button>

            {/* Unified Export PDF Dropdown Button */}
            <div className="relative" ref={exportDropdownRef}>
              <button
                type="button"
                onClick={() => setIsExportDropdownOpen(!isExportDropdownOpen)}
                className="bg-[#233D96] hover:bg-[#2F4EB8] text-white px-3 sm:px-3.5 h-8 rounded-[6px] text-xs font-semibold flex items-center gap-1.5 sm:gap-2 shadow-2xs transition-all cursor-pointer active:scale-95 whitespace-nowrap"
                title="Export analytics to PDF"
              >
                <FileText size={14} />
                <span>Export PDF</span>
                <ChevronDown size={14} className={`transition-transform duration-200 ${isExportDropdownOpen ? 'rotate-180' : ''}`} />
              </button>

              {isExportDropdownOpen && (
                <div className="absolute right-0 mt-1.5 w-64 bg-white border border-[#E3E8F3] rounded-[9px] shadow-xl py-1.5 z-[2000] animate-in fade-in zoom-in-95 duration-150">
                  <div className="px-3 py-1.5 text-[10px] font-bold text-[#69666D] uppercase tracking-wider border-b border-[#E3E8F3]">
                    Select PDF Export Option
                  </div>

                  {/* Option 1: Export Current Tab PDF (e.g. Export Burndown PDF) */}
                  <button
                    type="button"
                    onClick={() => {
                      setIsExportDropdownOpen(false);
                      exportCurrentPDF();
                    }}
                    className="w-full text-left px-3.5 py-2 hover:bg-[#EFF3FD] flex items-start gap-2.5 text-xs text-[#2A262C] transition-colors cursor-pointer"
                  >
                    <FileText size={16} className="text-[#2F4EB8] shrink-0 mt-0.5" />
                    <div>
                      <div className="font-bold text-[#2A262C]">
                        Export {activeTab} PDF
                      </div>
                      <div className="text-[10px] text-[#69666D]">
                        Exports KPI summary & {activeTab} chart
                      </div>
                    </div>
                  </button>

                  {/* Option 2: Export All in One PDF */}
                  <button
                    type="button"
                    onClick={() => {
                      setIsExportDropdownOpen(false);
                      exportAllPDF();
                    }}
                    className="w-full text-left px-3.5 py-2 hover:bg-[#EFF3FD] flex items-start gap-2.5 text-xs text-[#2A262C] transition-colors border-t border-[#E3E8F3] cursor-pointer"
                  >
                    <Layers size={16} className="text-[#233D96] shrink-0 mt-0.5" />
                    <div>
                      <div className="font-bold text-[#2A262C] flex items-center gap-1.5">
                        <span>Export All in One PDF</span>
                        <span className="bg-[#EFF3FD] text-[#233D96] text-[9px] font-bold px-1.5 py-0.2 rounded-full border border-[#D1E7FC]">
                          All 6 Charts
                        </span>
                      </div>
                      <div className="text-[10px] text-[#69666D]">
                        Burndown, Velocity, Workload, Cycle Time, Flow & Time
                      </div>
                    </div>
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>
      </div>

      <div className="p-[16px] md:p-8 max-w-[1600px] mx-auto min-w-0">
        {/* MAIN HEADER */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-6 sm:mb-8 min-w-0">
          <div className="min-w-0 flex-1">
            <h1
              className="text-[22px] sm:text-2xl font-medium tracking-[-0.7px] text-[#2A262C] tracking-tight mb-1 truncate"
              title={project ? `${project.name} - Reports` : 'Reports & Analytics'}
            >
              {project ? `${project.name.length > 25 ? `${project.name.slice(0, 25)}...` : project.name} - Reports` : 'Reports & Analytics'}
            </h1>
            <p className="text-xs font-semibold text-[#2F4EB8] mt-1 truncate">
              {project?.projectType === 'KANBAN' ? 'Kanban Project Analytics' : (currentSprint ? `${currentSprint.name} • ${currentSprint.startDate || 'No start date'} - ${currentSprint.endDate || 'No end date'}` : 'Overall Project Analytics')}
            </p>
          </div>
          <div className="grid grid-cols-2 sm:flex sm:items-center gap-2.5 sm:gap-3 w-full sm:w-auto shrink-0">
            <div className="relative group min-w-0">
              <select
                value={selectedSprintId}
                onChange={(e) => handleSprintChange(e.target.value === 'all' ? 'all' : Number(e.target.value))}
                className="w-full sm:w-auto appearance-none bg-white border border-[#E3E8F3] rounded-[6px] pl-3 sm:pl-3.5 pr-9 py-1.5 text-xs font-bold text-[#2A262C] focus:outline-none focus:border-[#3E60DA] cursor-pointer shadow-2xs truncate"
              >
                <option value="all">All Sprints</option>
                {sprints.map(s => (
                  <option key={s.id} value={s.id}>{s.name} ({s.status})</option>
                ))}
              </select>
              <ChevronDown size={14} className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[#69666D] pointer-events-none" />
            </div>
            <div className="relative flex items-center gap-1.5 min-w-0">
              <div className="relative flex-1 min-w-0 sm:flex-initial">
                <select
                  value={selectedMember}
                  onChange={(e) => setSelectedMember(e.target.value)}
                  className="w-full sm:w-auto appearance-none bg-white border border-[#E3E8F3] rounded-[6px] pl-3 sm:pl-3.5 pr-9 py-1.5 text-xs font-bold text-[#2A262C] focus:outline-none focus:border-[#3E60DA] cursor-pointer shadow-2xs truncate"
                >
                  <option value="all">All Members</option>
                  {users.map(u => (
                    <option key={u.id} value={u.name}>{u.name}</option>
                  ))}
                </select>
                <ChevronDown size={14} className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[#69666D] pointer-events-none" />
              </div>
              {selectedMember !== 'all' && (
                <button
                  type="button"
                  onClick={() => setSelectedMember('all')}
                  className="text-[11px] font-bold text-[#B42318] bg-[#EFF3FD] hover:bg-[#D1E7FC] px-2.5 py-1.5 rounded-[6px] border border-[#E3E8F3] flex items-center gap-1 cursor-pointer transition-colors shadow-2xs"
                  title="Reset to All Members"
                >
                  <X size={12} />
                  <span>Clear</span>
                </button>
              )}
            </div>
          </div>
        </div>

        {/* PROJECT HEALTH SUMMARY (10 KPIS) */}
        <div className="mb-6 break-inside-avoid">
          <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
            <div className="min-w-0">
              <h2 className="text-base font-semibold text-[#2A262C] flex items-center gap-2">
                <Activity size={18} className="text-[#3E60DA] shrink-0" />
                Project Health Summary
              </h2>
              <p className="text-xs text-[#69666D]">
                Enterprise delivery scorecard tracking timeline, budget, velocity, quality, and team workload vs previous cycle.
              </p>
            </div>
            <span className="text-[11px] font-semibold text-[#69666D] bg-white px-2.5 py-1 rounded-[4px] border border-[#E3E8F3] shadow-2xs shrink-0 truncate max-w-full">
              {selectedMember !== 'all' ? `Member: ${selectedMember} • ` : ''}
              {selectedSprintId !== 'all' && currentSprint ? `Active Scope: ${currentSprint.name}` : 'Overall Project Scope'}
            </span>
          </div>

          <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-5 gap-2.5 print-kpi-grid">
            {kpiOverview.allCards.map((card) => (
              <div
                key={card.id}
                className="bg-white py-[12px] px-[12px] sm:py-3 sm:px-3.5 rounded-[9px] border border-[#E3E8F3] shadow-2xs hover:border-[#3E60DA] transition-all flex flex-col justify-between print-kpi-card break-inside-avoid min-w-0 overflow-hidden"
              >
                <div>
                  <div className="mb-1">
                    <span className="text-[9.5px] sm:text-[10px] font-bold text-[#69666D] uppercase tracking-[0.5px] sm:tracking-[1.2px] truncate block" title={card.title}>
                      {card.title}
                    </span>
                  </div>

                  <div className="my-1">
                    <span className="text-[16px] sm:text-lg font-medium tracking-[-0.6px] sm:tracking-[-0.8px] text-[#2A262C] block truncate" title={String(card.currentValue)}>
                      {card.currentValue}
                    </span>
                  </div>
                </div>

                <div className="mt-2 pt-1.5 border-t border-[#E3E8F3] flex flex-wrap items-center justify-between gap-1">
                  <span className="text-[9.5px] font-medium text-[#69666D] truncate">
                    {card.id === 'budget-status' ? card.category : `Prev: ${card.previousValue}`}
                  </span>
                  <button
                    onClick={() => handleOpenKPIDrillDown(card)}
                    className="text-[10px] font-bold text-[#2F4EB8] hover:text-[#233D96] flex items-center gap-0.5 cursor-pointer transition-colors whitespace-nowrap shrink-0"
                  >
                    View Details <ChevronRight size={11} />
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* TABS (Hidden during full PDF print) */}
        <div className="flex items-center gap-1 sm:gap-1.5 bg-white p-1 rounded-[9px] border border-[#E3E8F3] mb-6 w-full lg:w-fit max-w-full overflow-x-auto no-scrollbar shadow-2xs no-print">
          {[
            { name: 'Burndown', icon: <Flame size={14} /> },
            { name: 'Velocity', icon: <Zap size={14} /> },
            { name: 'Workload', icon: <Users size={14} /> },
            { name: 'Cycle Time', icon: <Clock size={14} /> },
            { name: 'Cumulative Flow', icon: <Activity size={14} /> },
            { name: 'Time Tracking', icon: <Clock size={14} /> }
          ].map(tab => (
            <button
              key={tab.name}
              onClick={() => setActiveTab(tab.name as any)}
              className={`flex items-center gap-1.5 sm:gap-2 px-3 sm:px-4 py-2 rounded-[5px] text-xs font-bold transition-all cursor-pointer whitespace-nowrap shrink-0 ${activeTab === tab.name ? 'bg-[#2F4EB8] text-white shadow-xs' : 'text-[#69666D] hover:text-[#2A262C] hover:bg-[#EFF3FD]'}`}
            >
              {tab.icon} {tab.name}
            </button>
          ))}
        </div>

        {/* PRINT ONLY REPORT BANNER */}
        <div className="hidden print:flex items-center justify-between mb-6 pb-2 border-b border-[#E3E8F3]">
          <span className="text-xs font-bold text-[#233D96] uppercase tracking-wider">
            {isPrintingAll ? 'Complete Executive Analytics Report (All 6 Sections)' : `Active Report: ${activeTab} Analysis`}
          </span>
          <span className="text-[10px] text-[#5E6C84]">
            FlowTrack Enterprise Analytics Engine
          </span>
        </div>

        {/* RENDER ANALYTICS CONTENT: All-in-One vs Single Tab */}
        {isPrintingAll ? (
          <div className="space-y-8">
            {/* 1. Burndown */}
            <div className="print-section">
              <div className="flex items-center gap-2 mb-4 pb-2 border-b-2 border-[#2F4EB8]">
                <Flame size={18} className="text-[#2F4EB8]" />
                <h2 className="text-sm font-medium tracking-[-0.5px] text-[#2A262C] uppercase tracking-wide">
                  1. Burndown Chart & Status Breakdown
                </h2>
              </div>
              {renderBurndownContent()}
            </div>

            {/* 2. Velocity */}
            <div className="print-section print-page-break">
              <div className="flex items-center gap-2 mb-4 pb-2 border-b-2 border-[#2F4EB8]">
                <Zap size={18} className="text-[#2F4EB8]" />
                <h2 className="text-sm font-medium tracking-[-0.5px] text-[#2A262C] uppercase tracking-wide">
                  2. Velocity & Sprint Delivery History
                </h2>
              </div>
              {renderVelocityContent()}
            </div>

            {/* 3. Workload */}
            <div className="print-section print-page-break">
              <div className="flex items-center gap-2 mb-4 pb-2 border-b-2 border-[#2F4EB8]">
                <Users size={18} className="text-[#2F4EB8]" />
                <h2 className="text-sm font-medium tracking-[-0.5px] text-[#2A262C] uppercase tracking-wide">
                  3. Team Resource Workload & Capacity
                </h2>
              </div>
              {renderWorkloadContent()}
            </div>

            {/* 4. Cycle Time */}
            <div className="print-section print-page-break">
              <div className="flex items-center gap-2 mb-4 pb-2 border-b-2 border-[#2F4EB8]">
                <Clock size={18} className="text-[#2F4EB8]" />
                <h2 className="text-sm font-medium tracking-[-0.5px] text-[#2A262C] uppercase tracking-wide">
                  4. Cycle Time & Turnaround Speed
                </h2>
              </div>
              {renderCycleTimeContent()}
            </div>

            {/* 5. Cumulative Flow */}
            <div className="print-section print-page-break">
              <div className="flex items-center gap-2 mb-4 pb-2 border-b-2 border-[#2F4EB8]">
                <Activity size={18} className="text-[#2F4EB8]" />
                <h2 className="text-sm font-medium tracking-[-0.5px] text-[#2A262C] uppercase tracking-wide">
                  5. Cumulative Flow Diagram & Stability
                </h2>
              </div>
              {renderCumulativeFlowContent()}
            </div>

            {/* 6. Time Tracking */}
            <div className="print-section print-page-break">
              <div className="flex items-center gap-2 mb-4 pb-2 border-b-2 border-[#2F4EB8]">
                <Clock size={18} className="text-[#2F4EB8]" />
                <h2 className="text-sm font-medium tracking-[-0.5px] text-[#2A262C] uppercase tracking-wide">
                  6. Time Tracking & Effort Accounting
                </h2>
              </div>
              {renderTimeTrackingContent()}
            </div>
          </div>
        ) : (
          <>
            {activeTab === 'Burndown' && renderBurndownContent()}
            {activeTab === 'Velocity' && renderVelocityContent()}
            {activeTab === 'Workload' && renderWorkloadContent()}
            {activeTab === 'Cycle Time' && renderCycleTimeContent()}
            {activeTab === 'Cumulative Flow' && renderCumulativeFlowContent()}
            {activeTab === 'Time Tracking' && renderTimeTrackingContent()}
          </>
        )}
      </div>

      {/* KPI DRILL-DOWN MODAL */}
      <KPIDrillDownModal
        isOpen={isKPIDrillDownOpen}
        onClose={() => {
          setIsKPIDrillDownOpen(false);
          setSelectedKPIForDrillDown(null);
        }}
        kpi={selectedKPIForDrillDown}
        projectName={project?.name}
        onSelectTask={handleSelectTaskFromDrillDown}
      />

      {/* TASK DETAIL MODAL */}
      {isTaskDetailOpen && activeTaskIdForDetail && (
        <TaskDetailModal
          taskId={activeTaskIdForDetail}
          projectId={Number(projectId || 1)}
          isOpen={isTaskDetailOpen}
          onClose={() => {
            setIsTaskDetailOpen(false);
            setActiveTaskIdForDetail(null);
          }}
          onUpdate={() => fetchData(true)}
          onDelete={() => fetchData(true)}
        />
      )}
    </div>
  );
};

export default Insights;
