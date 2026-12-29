import React, { useState, useEffect, useMemo } from 'react';
import { useParams, Link, useNavigate } from 'react-router-dom';
import {
  Wallet,
  TrendingUp,
  TrendingDown,
  Clock,
  Layers,
  Settings,
  RefreshCw,
  Search,
  Filter,
  CheckCircle2,
  AlertTriangle,
  Info,
  Edit2,
  RotateCcw,
  ArrowRight,
  Plus,
  Trash2,
  X,
  ExternalLink,
  ChevronDown,
  BarChart3,
  PieChart,
  HelpCircle,
  History,
  MessageSquare,
  User,
  Calendar,
  Tag,
  ArrowUpRight,
  ArrowDownRight,
  FileText
} from 'lucide-react';
import api from '../services/api';
import { financialService } from '../services/financialService';
import { getAvatarStyle, getInitials } from '../services/avatarUtils';
import type {
  Project,
  ProjectFinancialSummaryDTO,
  TaskFinancialDTO,
  ProjectBudgetSettingsRequest,
  ProjectBudgetCategoryDTO,
  TaskBudgetUpdateRequest,
  ProjectBudgetHistoryDTO,
} from '../types';
import TaskDetailModal from '../components/TaskDetailModal';
import { useAuth } from '../context/AuthContext';
import { useNotifications } from '../context/NotificationContext';

export const formatCurrency = (val: number | undefined | null) => {
  if (val === undefined || val === null || isNaN(val)) return '₹0';
  const rounded = Math.round(val);
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    minimumFractionDigits: 0,
    maximumFractionDigits: 0,
  }).format(rounded);
};

export const formatRelativeTime = (dateStr: string) => {
  if (!dateStr) return '';
  try {
    const d = new Date(dateStr);
    const now = new Date();
    const diffSec = Math.floor((now.getTime() - d.getTime()) / 1000);
    if (diffSec < 60) return 'Just now';
    if (diffSec < 3600) return `${Math.floor(diffSec / 60)}m ago`;
    if (diffSec < 86400) return `${Math.floor(diffSec / 3600)}h ago`;
    if (diffSec < 86400 * 30) return `${Math.floor(diffSec / 86400)}d ago`;
    return d.toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });
  } catch {
    return dateStr;
  }
};

export const formatFullDateTime = (dateStr: string) => {
  if (!dateStr) return '';
  try {
    const d = new Date(dateStr);
    return d.toLocaleString('en-IN', {
      day: 'numeric',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
      hour12: true,
    });
  } catch {
    return dateStr;
  }
};

const FinancialAnalytics: React.FC = () => {
  const { id: paramProjectId } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { user: authUser } = useAuth();
  const { addNotification } = useNotifications();

  const [projects, setProjects] = useState<Project[]>([]);
  const [selectedProjectId, setSelectedProjectId] = useState<number | null>(
    paramProjectId ? Number(paramProjectId) : null
  );
  const [currentProject, setCurrentProject] = useState<Project | null>(null);

  const [summary, setSummary] = useState<ProjectFinancialSummaryDTO | null>(null);
  const [taskFinancials, setTaskFinancials] = useState<TaskFinancialDTO[]>([]);
  const [loading, setLoading] = useState(true);
  const [recalculating, setRecalculating] = useState(false);

  // Filters & Search
  const [searchTerm, setSearchTerm] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('ALL');
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [sourceFilter, setSourceFilter] = useState('ALL');

  // Modals
  const [isSettingsModalOpen, setIsSettingsModalOpen] = useState(false);
  const [settingsModalTab, setSettingsModalTab] = useState<'SETTINGS' | 'HISTORY'>('SETTINGS');
  const [isOverrideModalOpen, setIsOverrideModalOpen] = useState(false);
  const [selectedTaskForOverride, setSelectedTaskForOverride] = useState<TaskFinancialDTO | null>(null);

  // Budget History State
  const [budgetHistories, setBudgetHistories] = useState<ProjectBudgetHistoryDTO[]>([]);
  const [loadingHistory, setLoadingHistory] = useState(false);

  // Task Detail Modal
  const [activeTaskId, setActiveTaskId] = useState<number | null>(null);
  const [isTaskDetailOpen, setIsTaskDetailOpen] = useState(false);
  const [showAllTasks, setShowAllTasks] = useState(false);

  // Settings Form State
  const [settingsForm, setSettingsForm] = useState<ProjectBudgetSettingsRequest>({
    totalBudget: 0,
    contingencyPercent: 0,
    defaultHourlyRate: 0,
    costPerStoryPoint: 0,
    budgetAllocationMethod: 'STORY_POINT_WEIGHTED',
    changeReason: '',
    categories: [],
  });
  const [settingsError, setSettingsError] = useState<string | null>(null);

  // Override Form State
  const [overrideForm, setOverrideForm] = useState<TaskBudgetUpdateRequest>({
    allocatedBudget: 0,
    actualCost: 0,
    budgetAllocationSource: 'MANUAL',
    category: 'Core Features',
  });

  const isManagerOrAdmin = authUser?.role === 'MANAGER' || authUser?.role === 'ADMIN';

  // Fetch all projects list
  useEffect(() => {
    const fetchProjects = async () => {
      try {
        const res = await api.get<Project[]>('/projects');
        setProjects(res.data || []);
        if (!selectedProjectId && res.data && res.data.length > 0) {
          setSelectedProjectId(res.data[0].id);
        } else if (!selectedProjectId && (!res.data || res.data.length === 0)) {
          setLoading(false);
        }
      } catch (err) {
        console.error('Error fetching projects', err);
        setLoading(false);
      }
    };
    fetchProjects();
  }, []);

  // Update selectedProjectId if URL param changes
  useEffect(() => {
    if (paramProjectId) {
      setSelectedProjectId(Number(paramProjectId));
    }
  }, [paramProjectId]);

  // Load project financial data when selectedProjectId changes
  useEffect(() => {
    if (selectedProjectId) {
      loadFinancialData(selectedProjectId);
    }
  }, [selectedProjectId]);

  const loadBudgetHistory = async (projId: number) => {
    try {
      setLoadingHistory(true);
      const historyData = await financialService.getBudgetHistory(projId);
      setBudgetHistories(historyData || []);
    } catch (err) {
      console.error('Error loading budget history', err);
    } finally {
      setLoadingHistory(false);
    }
  };

  const loadFinancialData = async (projId: number) => {
    setLoading(true);
    try {
      const [sumRes, tasksRes, projRes, historyRes] = await Promise.all([
        financialService.getFinancialSummary(projId),
        financialService.getTaskFinancials(projId),
        api.get<Project>(`/projects/${projId}`),
        financialService.getBudgetHistory(projId).catch(() => []),
      ]);
      setSummary(sumRes);
      setTaskFinancials(tasksRes);
      setCurrentProject(projRes.data);
      setBudgetHistories(historyRes || []);

      // Populate initial settings form
      setSettingsForm({
        totalBudget: sumRes.totalBudget || 0,
        contingencyPercent: sumRes.contingencyPercent || 0,
        defaultHourlyRate: sumRes.defaultHourlyRate || 0,
        costPerStoryPoint: sumRes.costPerStoryPoint || 0,
        budgetAllocationMethod: sumRes.budgetAllocationMethod || 'STORY_POINT_WEIGHTED',
        changeReason: '',
        categories:
          sumRes.categories && sumRes.categories.length > 0
            ? sumRes.categories.map((c) => ({
              id: c.id,
              category: c.category,
              allocationPercent: c.allocationPercent,
              allocatedAmount: c.allocatedAmount,
            }))
            : [
              { category: 'Core Features', allocationPercent: 60 },
              { category: 'Technical Infrastructure', allocationPercent: 20 },
              { category: 'Bug/Maintenance', allocationPercent: 10 },
              { category: 'Contingency', allocationPercent: 10 },
            ],
      });
    } catch (err) {
      console.error('Error loading financial analytics', err);
    } finally {
      setLoading(false);
    }
  };

  const handleRecalculate = async (resetManual = false) => {
    if (!selectedProjectId) return;
    setRecalculating(true);
    try {
      const updatedSummary = await financialService.recalculateBudget(selectedProjectId, resetManual);
      const updatedTasks = await financialService.getTaskFinancials(selectedProjectId);
      setSummary(updatedSummary);
      setTaskFinancials(updatedTasks);
      await loadBudgetHistory(selectedProjectId);
      addNotification('success', resetManual ? 'Budget recalculated & manual overrides reset' : 'Budget recalculated successfully');
    } catch (err) {
      console.error('Recalculate failed', err);
      addNotification('error', 'Failed to recalculate budget');
    } finally {
      setRecalculating(false);
    }
  };

  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedProjectId) return;
    setSettingsError(null);

    // Validate
    if ((settingsForm.totalBudget || 0) < 0) {
      setSettingsError('Total budget must be non-negative');
      return;
    }
    if ((settingsForm.contingencyPercent || 0) < 0 || (settingsForm.contingencyPercent || 0) > 100) {
      setSettingsError('Contingency percent must be between 0 and 100%');
      return;
    }
    if ((settingsForm.defaultHourlyRate || 0) < 0) {
      setSettingsError('Default hourly rate must be non-negative');
      return;
    }
    if ((settingsForm.costPerStoryPoint || 0) < 0) {
      setSettingsError('Cost per story point must be non-negative');
      return;
    }

    if (settingsForm.budgetAllocationMethod === 'CATEGORY_BASED') {
      const cats = settingsForm.categories || [];
      if (cats.length === 0) {
        setSettingsError('Please add at least one category for Category-based allocation');
        return;
      }
      const hasEmptyName = cats.some((c) => !c.category || !c.category.trim());
      if (hasEmptyName) {
        setSettingsError('Please provide a name for all categories');
        return;
      }
      const totalPct = cats.reduce(
        (sum, c) => sum + (Number(c.allocationPercent) || 0),
        0
      );
      if (Math.round(totalPct) !== 100) {
        setSettingsError(`Category allocation percentages must total 100% (currently ${totalPct.toFixed(1)}%)`);
        return;
      }
    }

    try {
      const updated = await financialService.updateProjectBudget(selectedProjectId, settingsForm);
      if (settingsForm.budgetAllocationMethod === 'STORY_POINT_WEIGHTED' && (settingsForm.costPerStoryPoint || 0) > 0) {
        updated.costPerStoryPoint = settingsForm.costPerStoryPoint!;
      }
      const updatedTasks = await financialService.getTaskFinancials(selectedProjectId);
      setSummary(updated);
      setTaskFinancials(updatedTasks);
      await loadBudgetHistory(selectedProjectId);
      setIsSettingsModalOpen(false);
      setSettingsForm(prev => ({ ...prev, changeReason: '' }));
      addNotification('success', 'Project budget settings updated & change logged to history');
    } catch (err: any) {
      console.error('Save settings failed', err);
      setSettingsError(err.response?.data?.message || 'Failed to update budget settings');
    }
  };

  const handleOpenOverrideModal = (task: TaskFinancialDTO) => {
    setSelectedTaskForOverride(task);
    setOverrideForm({
      allocatedBudget: task.allocatedBudget,
      actualCost: task.actualCost,
      budgetAllocationSource: task.budgetAllocationSource === 'MANUAL' ? 'MANUAL' : 'MANUAL',
      category: task.category || 'Core Features',
    });
    setIsOverrideModalOpen(true);
  };

  const handleSaveOverride = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedProjectId || !selectedTaskForOverride) return;

    if (totalBudget > 0 && overrideForm.allocatedBudget !== undefined && overrideForm.allocatedBudget > totalBudget) {
      addNotification('error', `Cannot set task allocation to ${formatCurrency(overrideForm.allocatedBudget)}. It exceeds the total project budget of ${formatCurrency(totalBudget)}.`);
      return;
    }

    try {
      await financialService.updateTaskBudget(selectedProjectId, selectedTaskForOverride.taskId, overrideForm);
      await loadFinancialData(selectedProjectId);
      setIsOverrideModalOpen(false);
      addNotification('success', `Task ${selectedTaskForOverride.taskKey} budget updated`);
    } catch (err: any) {
      console.error('Override update failed', err);
      addNotification('error', err.response?.data?.message || 'Failed to update task budget');
    }
  };

  const handleResetTaskToAuto = async (task: TaskFinancialDTO) => {
    if (!selectedProjectId) return;
    try {
      await financialService.updateTaskBudget(selectedProjectId, task.taskId, {
        budgetAllocationSource: 'AUTOMATIC',
      });
      await loadFinancialData(selectedProjectId);
      addNotification('success', `Task ${task.taskKey} reset to automatic budget calculation`);
    } catch (err) {
      console.error('Reset task to auto failed', err);
      addNotification('error', 'Failed to reset task budget');
    }
  };

  // Filtered Task List
  const filteredTasks = useMemo(() => {
    return taskFinancials.filter((t) => {
      const matchSearch =
        searchTerm === '' ||
        t.taskName.toLowerCase().includes(searchTerm.toLowerCase()) ||
        t.taskKey.toLowerCase().includes(searchTerm.toLowerCase()) ||
        (t.assigneeName && t.assigneeName.toLowerCase().includes(searchTerm.toLowerCase()));

      const matchCategory =
        categoryFilter === 'ALL' || t.category.toLowerCase() === categoryFilter.toLowerCase();

      const matchStatus =
        statusFilter === 'ALL' || t.status.toLowerCase() === statusFilter.toLowerCase();

      const matchSource =
        sourceFilter === 'ALL' ||
        (sourceFilter === 'MANUAL' && t.budgetAllocationSource === 'MANUAL') ||
        (sourceFilter === 'AUTOMATIC' && t.budgetAllocationSource !== 'MANUAL');

      return matchSearch && matchCategory && matchStatus && matchSource;
    });
  }, [taskFinancials, searchTerm, categoryFilter, statusFilter, sourceFilter]);

  const displayedTasks = useMemo(() => {
    return showAllTasks ? filteredTasks : filteredTasks.slice(0, 5);
  }, [filteredTasks, showAllTasks]);

  // Unique categories from tasks for filter dropdown
  const uniqueCategories = useMemo(() => {
    const set = new Set<string>();
    taskFinancials.forEach((t) => {
      if (t.category) set.add(t.category);
    });
    return Array.from(set);
  }, [taskFinancials]);

  const isModelA = !summary?.budgetAllocationMethod || summary.budgetAllocationMethod === 'STORY_POINT_WEIGHTED';
  const isModelB = summary?.budgetAllocationMethod === 'CATEGORY_BASED';
  const isModelC = summary?.budgetAllocationMethod === 'TIME_BASED';

  const completedStoryPoints = useMemo(() => {
    return taskFinancials
      .filter((t) => t.status && (t.status.toUpperCase() === 'DONE' || t.status.toUpperCase().includes('DONE') || t.status.toUpperCase().includes('COMPLETED')))
      .reduce((sum, t) => sum + (t.storyPoints || 0), 0);
  }, [taskFinancials]);

  const displayTotalAllocatedBudget = isModelA
    ? (summary?.totalStoryPoints || 0) * (summary?.costPerStoryPoint || 0)
    : (summary?.totalAllocatedBudget || 0);

  const displayTotalActualCost = isModelA
    ? completedStoryPoints * (summary?.costPerStoryPoint || 0)
    : (summary?.totalActualCost || 0);

  const displayRemainingBudget = (summary?.availableWorkBudget || 0) - displayTotalActualCost;



  const getAvatarBg = (name?: string) => {
    return getAvatarStyle(name);
  };

  const totalBudget = summary?.totalBudget || 0;
  const workingBudget = summary?.availableWorkBudget || totalBudget;
  const actualSpend = displayTotalActualCost;
  const allocated = displayTotalAllocatedBudget;
  const allocatedNotSpent = Math.max(0, allocated - actualSpend);
  const unallocated = Math.max(0, totalBudget - allocated);

  // Budget Exhaustion & Overrun Checks
  const isBudgetComplete = totalBudget > 0 && (actualSpend >= workingBudget || displayRemainingBudget <= 0);
  const isBudgetExceeded = totalBudget > 0 && (actualSpend > totalBudget || displayRemainingBudget < 0);

  // Toast notification for budget exhaustion/overrun
  const hasAlertedBudgetRef = React.useRef<string | null>(null);
  useEffect(() => {
    if (summary && totalBudget > 0 && isBudgetComplete) {
      const alertKey = `${selectedProjectId}-${Math.round(actualSpend)}`;
      if (hasAlertedBudgetRef.current !== alertKey) {
        hasAlertedBudgetRef.current = alertKey;
        if (isBudgetExceeded) {
          addNotification('error', `Budget Limit Exceeded! Actual spend (${formatCurrency(actualSpend)}) has exceeded the total approved budget of ${formatCurrency(totalBudget)}.`);
        } else {
          addNotification('error', `Budget Exhausted: The total project budget of ${formatCurrency(totalBudget)} has reached 100% completion (${formatCurrency(actualSpend)} spent, ₹0 remaining).`);
        }
      }
    }
  }, [summary, totalBudget, actualSpend, isBudgetComplete, isBudgetExceeded, selectedProjectId, addNotification]);

  const pctActual = totalBudget > 0 ? Math.min(100, (actualSpend / totalBudget) * 100) : 0;
  const pctAllocatedNotSpent = totalBudget > 0 ? Math.min(100 - pctActual, (allocatedNotSpent / totalBudget) * 100) : 0;
  const pctUnallocated = Math.max(0, 100 - pctActual - pctAllocatedNotSpent);

  const tasksOverAllocationCount = useMemo(() => {
    return taskFinancials.filter((t) => {
      const taskAlloc = isModelA
        ? (t.budgetAllocationSource === 'MANUAL' && t.allocatedBudget !== undefined
          ? t.allocatedBudget
          : (t.storyPoints || 0) * (summary?.costPerStoryPoint || 0))
        : (t.allocatedBudget || 0);
      const taskActual = isModelA
        ? (t.status && (t.status.toUpperCase().includes('DONE') || t.status.toUpperCase().includes('COMPLETED'))
          ? taskAlloc
          : 0)
        : (t.actualCost || 0);
      return taskActual > taskAlloc && taskAlloc > 0;
    }).length;
  }, [taskFinancials, isModelA, summary]);

  const modalWorkingBudget = Math.max(0, (settingsForm.totalBudget || 0) * (1 - (settingsForm.contingencyPercent || 0) / 100));
  const modalContingencyAmount = (settingsForm.totalBudget || 0) * ((settingsForm.contingencyPercent || 0) / 100);
  const modalTotalCategoryPercent = (settingsForm.categories || []).reduce((sum, c) => sum + (Number(c.allocationPercent) || 0), 0);

  const getTaskRowMetrics = (task: TaskFinancialDTO) => {
    const taskAlloc = isModelA
      ? (task.budgetAllocationSource === 'MANUAL' && task.allocatedBudget !== undefined
        ? task.allocatedBudget
        : (task.storyPoints || 0) * (summary?.costPerStoryPoint || 0))
      : (task.allocatedBudget || 0);

    const taskActual = isModelA
      ? (task.status && (task.status.toUpperCase().includes('DONE') || task.status.toUpperCase().includes('COMPLETED'))
        ? taskAlloc
        : 0)
      : (task.actualCost || 0);

    const isDone = Boolean(task.status && (task.status.toUpperCase().includes('DONE') || task.status.toUpperCase().includes('COMPLETED')));
    const variance = taskAlloc - taskActual;
    const isInProgress = Boolean(
      (task.status && task.status.toUpperCase().includes('PROGRESS')) ||
      (!isDone && (variance === 0 || taskAlloc === 0))
    );

    return { taskAlloc, taskActual, isDone, variance, isInProgress };
  };

  const renderVarianceBadge = (taskAlloc: number, variance: number, isInProgress: boolean, isDone: boolean) => {
    if (isInProgress && !isDone) {
      return (
        <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-[5px] text-[11px] font-semibold bg-[#EFF3FD] text-[#233D96]">
          <svg className="w-3.5 h-3.5 shrink-0" viewBox="0 0 16 16" fill="none">
            <circle cx="8" cy="8" r="6" stroke="#233D96" strokeWidth="1.8" />
            <path d="M8 2 A6 6 0 0 0 8 14 Z" fill="#233D96" />
          </svg>
          <span>In progress</span>
        </span>
      );
    }
    if (variance < 0) {
      return (
        <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-[5px] text-[11px] font-bold bg-[#FEE4E2] text-[#B42318] border border-[#FECDCA]">
          <span>! Over {formatCurrency(Math.abs(variance))}</span>
        </span>
      );
    }
    if (variance === 0 && taskAlloc > 0) {
      return (
        <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-[5px] text-[11px] font-bold bg-[#FEE4E2] text-[#B42318] border border-[#FECDCA]">
          <span className="w-1.5 h-1.5 rounded-full bg-[#B42318] shrink-0" />
          <span>100% Spent (₹0 left)</span>
        </span>
      );
    }
    return (
      <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-[5px] text-[11px] font-bold bg-[#2A262C] text-white">
        <span className="w-1.5 h-1.5 rounded-full bg-white shrink-0" />
        <span>Under {formatCurrency(variance)}</span>
      </span>
    );
  };

  if (authUser && !isManagerOrAdmin) {
    return (
      <div className="content-container max-w-2xl mx-auto py-12 px-4 text-center">
        <div className="bg-white border border-[#DFE1E6] rounded-[9px] p-[16px] sm:p-8 shadow-sm space-y-4">
          <div className="w-12 h-12 bg-[#FEE4E2] text-[#B42318] rounded-[6px] mx-auto flex items-center justify-center">
            <AlertTriangle size={24} />
          </div>
          <h2 className="text-lg font-bold text-[#172B4D]">Access Restricted</h2>
          <p className="text-xs text-[#5E6C84]">
            Financial telemetry and budget analytics are restricted to Project Managers and Administrators.
          </p>
          <div className="pt-2">
            <Link
              to="/dashboard/projects"
              className="inline-flex items-center gap-2 bg-[#2F4EB8] hover:bg-[#233D96] text-white px-4 py-2 rounded-[5px] text-xs font-bold shadow-sm transition-all"
            >
              Back to Projects
            </Link>
          </div>
        </div>
      </div>
    );
  }

  if (loading && !summary) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-white">
        <div className="flex flex-col items-center gap-4">
          <div className="w-12 h-12 border-4 border-[#3E60DA] border-t-transparent rounded-full animate-spin"></div>
          <span className="text-xs font-bold text-[#69666D] uppercase tracking-widest">
            Loading Financials...
          </span>
        </div>
      </div>
    );
  }

  return (
    <div className="w-full p-4 sm:p-6 lg:p-8 max-w-[1600px] mx-auto animate-in fade-in duration-300 min-w-0">
      {/* Top Header matching Image 2 */}
      <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4 mb-6 min-w-0">
        <div className="min-w-0 flex-1">
          {/* Breadcrumb matching Image 2 */}
          <div className="flex items-center gap-2 text-xs text-[#69666D] mb-2 font-medium truncate">
            <Link to="/dashboard/projects" className="hover:text-[#3E60DA] transition-colors truncate" title={currentProject?.name}>
              {currentProject?.name
                ? currentProject.name.length > 25
                  ? `${currentProject.name.slice(0, 25)}...`
                  : currentProject.name
                : 'Atlas Mobile App'}
            </Link>
            <span>/</span>
            <span className="font-semibold text-[#2A262C] shrink-0">Budget & Financials</span>
          </div>

          {/* Eyebrow Label: 11 / 700 / +1.4 */}
          <div className="eyebrow-label mb-1.5">
            <span className="eyebrow-square" />
            <span>FINANCIALS</span>
          </div>

          {/* Page title: 32 / 500 / -1.2 */}
          <h1 className="page-title text-[24px] sm:text-[32px] leading-tight">
            Know where every rupee <span className="text-[#3E60DA]">goes.</span>
          </h1>

          {/* Subtitle Line */}
          <div className="flex flex-wrap items-center gap-2 text-xs text-[#69666D] mt-2">
            <span className="font-bold bg-[#EFF3FD] text-[#233D96] px-2 py-0.5 rounded-[5px] shrink-0">
              {isModelA
                ? 'Model A · Story-point weighted'
                : isModelB
                ? 'Model B · Category-based'
                : 'Model C · Time-based'}
            </span>

            {/* Project Switcher matching reference rounded-[5px] */}
            {!paramProjectId && projects.length > 1 && (
              <div className="relative inline-flex items-center w-full sm:w-auto sm:shrink-0">
                <select
                  value={selectedProjectId || ''}
                  onChange={(e) => setSelectedProjectId(Number(e.target.value))}
                  className="w-full sm:w-auto appearance-none bg-white border border-[#E3E8F3] rounded-[5px] pl-2.5 pr-6 py-1 sm:py-0.5 text-xs font-bold text-[#2A262C] shadow-2xs hover:border-[#3E60DA] focus:outline-none cursor-pointer transition-colors sm:max-w-[200px] truncate"
                >
                  {projects.map((p) => (
                    <option key={p.id} value={p.id} title={p.name}>
                      {p.name && p.name.length > 25 ? `${p.name.slice(0, 25)}...` : p.name}
                    </option>
                  ))}
                </select>
                <ChevronDown size={12} className="absolute right-1.5 top-1/2 -translate-y-1/2 text-[#69666D] pointer-events-none" />
              </div>
            )}
          </div>
        </div>

        {/* Action Buttons matching Image 2 */}
        <div className="grid grid-cols-2 sm:flex sm:items-center gap-2 w-full sm:w-auto shrink-0 self-start">
          <button
            type="button"
            onClick={() => handleRecalculate(false)}
            disabled={recalculating}
            className="justify-center bg-white hover:bg-[#F8FAFE] border border-[#E3E8F3] text-[#2A262C] px-3.5 py-2 rounded-[5px] text-xs font-semibold transition-all flex items-center gap-1.5 shadow-2xs cursor-pointer active:scale-95 whitespace-nowrap shrink-0"
            title="Recalculate allocations and actual costs from logged work"
          >
            <RefreshCw size={13} className={recalculating ? 'animate-spin text-[#3E60DA]' : 'text-[#233D96]'} />
            <span>Recalculate</span>
          </button>

          {isManagerOrAdmin && (
            <button
              type="button"
              onClick={() => {
                setSettingsModalTab('SETTINGS');
                setIsSettingsModalOpen(true);
              }}
              className="justify-center bg-[#233D96] hover:bg-[#2F4EB8] text-white px-4 py-2 rounded-[5px] text-xs font-semibold transition-all flex items-center gap-1.5 shadow-sm active:scale-95 cursor-pointer whitespace-nowrap shrink-0"
            >
              <Settings size={14} />
              <span>Budget Settings</span>
            </button>
          )}
        </div>
      </div>

      {/* Budget Exhausted / Overrun Alert Error Banner */}
      {isBudgetComplete && (
        <div className={`mb-6 p-4 rounded-[9px] border flex flex-col md:flex-row md:items-center justify-between gap-4 shadow-sm animate-in fade-in duration-200 ${
          isBudgetExceeded
            ? 'bg-[#FEE4E2] border-[#B42318] text-[#B42318]'
            : 'bg-[#FEE4E2]/70 border-[#FECDCA] text-[#B42318]'
        }`}>
          <div className="flex items-start gap-3.5">
            <div className="p-2.5 rounded-[7px] shrink-0 bg-[#B42318] text-white shadow-xs">
              <AlertTriangle size={20} className="stroke-[2.5]" />
            </div>
            <div>
              <div className="text-sm font-bold flex items-center gap-2.5 flex-wrap">
                <span className="text-[#B42318] text-base font-bold">
                  {isBudgetExceeded ? 'Budget Limit Exceeded!' : 'Budget 100% Complete / Exhausted!'}
                </span>
                <span className="text-[10px] uppercase tracking-wider font-extrabold px-2 py-0.5 rounded-[4px] bg-[#B42318] text-white shadow-2xs">
                  {isBudgetExceeded ? 'Critical Error' : 'Limit Reached'}
                </span>
              </div>
              <p className="text-xs mt-1.5 leading-relaxed text-[#2A262C] font-medium max-w-3xl">
                {isBudgetExceeded
                  ? `Total actual spend of ${formatCurrency(actualSpend)} has exceeded the approved budget of ${formatCurrency(totalBudget)} by ${formatCurrency(actualSpend - totalBudget)}. Please adjust task allocations or update the project budget.`
                  : `Within the approved budget of ${formatCurrency(totalBudget)}, all ${formatCurrency(totalBudget)} has been completely utilized (${formatCurrency(actualSpend)} spent, ${formatCurrency(displayRemainingBudget)} remaining). No additional funds remain for remaining tasks.`}
              </p>
            </div>
          </div>
          {isManagerOrAdmin && (
            <button
              type="button"
              onClick={() => {
                setSettingsModalTab('SETTINGS');
                setIsSettingsModalOpen(true);
              }}
              className="px-4 py-2 rounded-[5px] text-xs font-bold transition-all shrink-0 cursor-pointer shadow-sm whitespace-nowrap bg-[#B42318] hover:bg-[#911C13] text-white active:scale-95"
            >
              Adjust Budget in Settings
            </button>
          )}
        </div>
      )}

      {/* 5 KPI Summary Cards Grid matching Image 2 */}
      <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-5 gap-3 sm:gap-3.5 mb-6 min-w-0">
        {/* 1. TOTAL BUDGET */}
        <div className="bg-white border border-[#E3E8F3] hover:border-[#3E60DA] rounded-[9px] p-[14px] sm:p-[16px] shadow-2xs transition-all group cursor-pointer min-w-0">
          <div className="text-[10px] sm:text-[11px] font-bold text-[#69666D] group-hover:text-[#233D96] uppercase tracking-wider mb-1.5 transition-colors">
            TOTAL BUDGET
          </div>
          <div className="text-[20px] sm:text-2xl font-medium tracking-[-0.8px] text-[#2A262C] group-hover:text-[#233D96] transition-colors truncate">
            {formatCurrency(summary?.totalBudget)}
          </div>
          <div className="text-[11px] sm:text-xs text-[#69666D] mt-1.5 sm:mt-2 font-normal">
            Approved 1 Sep 2026
          </div>
        </div>

        {/* 2. WORKING BUDGET */}
        <div className="bg-white border border-[#E3E8F3] hover:border-[#3E60DA] rounded-[9px] p-[14px] sm:p-[16px] shadow-2xs transition-all group cursor-pointer min-w-0">
          <div className="text-[10px] sm:text-[11px] font-bold text-[#69666D] group-hover:text-[#233D96] uppercase tracking-wider mb-1.5 transition-colors">
            WORKING BUDGET
          </div>
          <div className="text-[20px] sm:text-2xl font-medium tracking-[-0.8px] text-[#2A262C] group-hover:text-[#233D96] transition-colors truncate">
            {formatCurrency(summary?.availableWorkBudget)}
          </div>
          <div className="text-[11px] sm:text-xs text-[#69666D] mt-1.5 sm:mt-2 font-normal">
            After {formatCurrency(summary?.contingencyAmount)} contingency
          </div>
        </div>

        {/* 3. ALLOCATED */}
        <div className="bg-white border border-[#E3E8F3] hover:border-[#3E60DA] rounded-[9px] p-[14px] sm:p-[16px] shadow-2xs transition-all group cursor-pointer min-w-0">
          <div className="text-[10px] sm:text-[11px] font-bold text-[#69666D] group-hover:text-[#233D96] uppercase tracking-wider mb-1.5 transition-colors">
            ALLOCATED
          </div>
          <div className="text-[20px] sm:text-2xl font-medium tracking-[-0.8px] text-[#2A262C] group-hover:text-[#233D96] transition-colors truncate">
            {formatCurrency(displayTotalAllocatedBudget)}
          </div>
          <div className="text-[11px] sm:text-xs text-[#69666D] mt-1.5 sm:mt-2 font-normal">
            {totalBudget > 0 ? Math.round((displayTotalAllocatedBudget / totalBudget) * 100) : 0}% of total · {summary?.totalStoryPoints || 0} points
          </div>
        </div>

        {/* 4. ACTUAL SPEND */}
        <div className={`bg-white border rounded-[9px] p-[14px] sm:p-[16px] shadow-2xs transition-all group cursor-pointer min-w-0 ${
          isBudgetComplete
            ? 'border-[#B42318] bg-[#FEE4E2]/30 hover:border-[#B42318]'
            : 'border-[#E3E8F3] hover:border-[#3E60DA]'
        }`}>
          <div className="flex items-center justify-between gap-1 mb-1.5">
            <div className={`text-[10px] sm:text-[11px] font-bold uppercase tracking-wider transition-colors ${
              isBudgetComplete ? 'text-[#B42318]' : 'text-[#69666D] group-hover:text-[#233D96]'
            }`}>
              ACTUAL SPEND
            </div>
            {isBudgetComplete && (
              <span className="text-[9px] font-extrabold uppercase px-1.5 py-0.5 rounded-[3px] bg-[#FEE4E2] text-[#B42318] border border-[#FECDCA] shrink-0">
                {isBudgetExceeded ? 'Exceeded' : 'Limit Hit'}
              </span>
            )}
          </div>
          <div className={`text-[20px] sm:text-2xl font-medium tracking-[-0.8px] transition-colors truncate ${
            isBudgetComplete ? 'text-[#B42318]' : 'text-[#2A262C] group-hover:text-[#233D96]'
          }`}>
            {formatCurrency(displayTotalActualCost)}
          </div>
          <div className={`text-[11px] sm:text-xs mt-1.5 sm:mt-2 ${isBudgetComplete ? 'text-[#B42318] font-bold' : 'text-[#69666D] font-normal'}`}>
            {totalBudget > 0 ? Math.round((displayTotalActualCost / totalBudget) * 100) : 0}% of total
            {isBudgetExceeded
              ? ` · Over budget by ${formatCurrency(displayTotalActualCost - totalBudget)}`
              : isBudgetComplete
              ? ' · 100% budget reached'
              : ''}
          </div>
        </div>

        {/* 5. REMAINING - Highlight on hover only */}
        <div className={`col-span-2 md:col-span-1 bg-white border rounded-[9px] p-[14px] sm:p-[16px] shadow-2xs transition-all group cursor-pointer min-w-0 ${
          displayRemainingBudget <= 0
            ? 'border-[#B42318] bg-[#FEE4E2]/40 hover:border-[#B42318]'
            : 'border-[#E3E8F3] hover:border-[#3E60DA]'
        }`}>
          <div className="flex items-center justify-between gap-1 mb-1.5">
            <div className={`text-[10px] sm:text-[11px] font-bold uppercase tracking-wider transition-colors ${
              displayRemainingBudget <= 0 ? 'text-[#B42318]' : 'text-[#69666D] group-hover:text-[#233D96]'
            }`}>
              REMAINING
            </div>
            {displayRemainingBudget <= 0 && (
              <span className="text-[9px] font-extrabold uppercase px-1.5 py-0.5 rounded-[3px] bg-[#FEE4E2] text-[#B42318] border border-[#FECDCA] shrink-0">
                {displayRemainingBudget < 0 ? 'Over Budget' : 'Exhausted'}
              </span>
            )}
          </div>
          <div className={`text-[20px] sm:text-2xl font-medium tracking-[-0.8px] transition-colors truncate ${
            displayRemainingBudget <= 0 ? 'text-[#B42318]' : 'text-[#2A262C] group-hover:text-[#233D96]'
          }`}>
            {formatCurrency(displayRemainingBudget)}
          </div>
          <div className={`text-[11px] sm:text-xs mt-1.5 sm:mt-2 ${
            displayRemainingBudget <= 0 ? 'text-[#B42318] font-bold' : 'text-[#69666D] font-normal'
          }`}>
            {totalBudget > 0 ? Math.round((displayRemainingBudget / totalBudget) * 100) : 0}% of total
            {displayRemainingBudget < 0
              ? ` · Over budget by ${formatCurrency(Math.abs(displayRemainingBudget))}`
              : displayRemainingBudget === 0
              ? ' · ₹0 funds remaining'
              : ''}
          </div>
        </div>
      </div>

      {/* Main Two-Column Layout matching Image 2 */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 min-w-0">
        {/* Left Column: Task-level financial telemetry (col-span-8) */}
        <div className="xl:col-span-8 min-w-0 bg-white border border-[#E3E8F3] rounded-[9px] shadow-2xs overflow-hidden flex flex-col justify-between">
          <div>
            {/* Card Header matching Image 2 */}
            <div className="px-[16px] sm:px-5 py-3 border-b border-[#E3E8F3] flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-white">
              <div>
                <h3 className="text-sm font-semibold text-[#2A262C] tracking-tight">
                  Task-level financial telemetry
                </h3>
                <p className="text-xs text-[#69666D] mt-0.5">
                  Allocation and actual cost for{' '}
                  {currentProject?.name
                    ? `${currentProject.name.length > 25 ? `${currentProject.name.slice(0, 25)}...` : currentProject.name} tasks`
                    : 'Sprint 2 tasks'}
                </p>
              </div>

              {/* Search bar matching Image 2 */}
              <div className="relative w-full sm:w-auto">
                <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-[#69666D]" />
                <input
                  type="text"
                  placeholder="Search tasks"
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  className="pl-8 pr-3 py-1.5 border border-[#E3E8F3] rounded-[5px] text-xs text-[#2A262C] placeholder:text-[#69666D] focus:outline-none focus:border-[#3E60DA] bg-white w-full sm:w-60 transition-all"
                />
              </div>
            </div>

            {/* Mobile Card View (< md) */}
            <div className="md:hidden divide-y divide-[#E3E8F3]">
              {displayedTasks.length > 0 ? (
                displayedTasks.map((task) => {
                  const { taskAlloc, taskActual, isDone, variance, isInProgress } = getTaskRowMetrics(task);
                  return (
                    <div key={task.taskId} className="p-[14px] space-y-2.5 hover:bg-[#F8FAFE] transition-colors">
                      <div className="flex items-start justify-between gap-2 min-w-0">
                        <div className="flex items-center gap-2 min-w-0 flex-1">
                          <button
                            type="button"
                            onClick={() => {
                              setActiveTaskId(task.taskId);
                              setIsTaskDetailOpen(true);
                            }}
                            className="font-bold text-xs text-[#3E60DA] hover:underline shrink-0 cursor-pointer"
                          >
                            {task.taskKey}
                          </button>
                          <span
                            onClick={() => {
                              setActiveTaskId(task.taskId);
                              setIsTaskDetailOpen(true);
                            }}
                            className="text-xs font-semibold text-[#2A262C] truncate cursor-pointer hover:text-[#3E60DA]"
                            title={task.taskName}
                          >
                            {task.taskName}
                          </span>
                        </div>
                        <div className="flex items-center gap-1.5 shrink-0">
                          <span
                            className={`w-6 h-6 rounded-full text-[10px] font-bold flex items-center justify-center shrink-0 shadow-2xs ${getAvatarBg(
                              task.assigneeName
                            )}`}
                            title={task.assigneeName || 'Unassigned'}
                          >
                            {getInitials(task.assigneeName)}
                          </span>
                        </div>
                      </div>

                      <div className="grid grid-cols-3 gap-2 bg-[#F8FAFE] border border-[#E3E8F3] rounded-[6px] px-2.5 py-2 text-[11px]">
                        <div>
                          <span className="text-[10px] font-bold text-[#69666D] uppercase block">Points</span>
                          <span className="font-semibold text-[#2A262C]">{task.storyPoints > 0 ? task.storyPoints : '—'}</span>
                        </div>
                        <div>
                          <span className="text-[10px] font-bold text-[#69666D] uppercase block">Allocated</span>
                          <span className="font-semibold text-[#2A262C]">{formatCurrency(taskAlloc)}</span>
                        </div>
                        <div className="text-right">
                          <span className="text-[10px] font-bold text-[#69666D] uppercase block">Actual</span>
                          <span className="font-semibold text-[#2A262C]">{formatCurrency(taskActual)}</span>
                        </div>
                      </div>

                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[10px] font-bold text-[#69666D] uppercase tracking-wider">Variance</span>
                        {renderVarianceBadge(taskAlloc, variance, isInProgress, isDone)}
                      </div>
                    </div>
                  );
                })
              ) : (
                <div className="py-10 text-center text-xs text-[#69666D]">
                  No tasks match the active filters or search query.
                </div>
              )}
            </div>

            {/* Desktop Table matching Image 2 (md+) */}
            <div className="hidden md:block overflow-x-auto custom-scrollbar">
              <table className="w-full min-w-[640px] text-left border-collapse">
                <thead>
                  <tr className="border-b border-[#E3E8F3] bg-[#F8FAFE] text-[11px] font-bold text-[#69666D] uppercase tracking-wider">
                    <th className="py-3 px-5">TASK</th>
                    <th className="py-3 px-3 text-center">OWNER</th>
                    <th className="py-3 px-3 text-center">POINTS</th>
                    <th className="py-3 px-4 text-right">ALLOCATED</th>
                    <th className="py-3 px-4 text-right">ACTUAL</th>
                    <th className="py-3 px-5 text-center">VARIANCE</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E3E8F3] text-xs">
                  {displayedTasks.length > 0 ? (
                    displayedTasks.map((task) => {
                      const { taskAlloc, taskActual, isDone, variance, isInProgress } = getTaskRowMetrics(task);

                      return (
                        <tr key={task.taskId} className="hover:bg-[#F8FAFE] transition-colors group">
                          {/* TASK Key + Name */}
                          <td className="py-3 px-5">
                            <div className="flex items-center gap-2 max-w-[260px]">
                              <button
                                type="button"
                                onClick={() => {
                                  setActiveTaskId(task.taskId);
                                  setIsTaskDetailOpen(true);
                                }}
                                className="font-bold text-xs text-[#3E60DA] hover:underline shrink-0 cursor-pointer"
                              >
                                {task.taskKey}
                              </button>
                              <span
                                className="text-xs font-semibold text-[#2A262C] truncate cursor-pointer hover:text-[#3E60DA]"
                                onClick={() => {
                                  setActiveTaskId(task.taskId);
                                  setIsTaskDetailOpen(true);
                                }}
                                title={task.taskName}
                              >
                                {task.taskName && task.taskName.length > 12
                                  ? `${task.taskName.slice(0, 12)}...`
                                  : task.taskName}
                              </span>
                            </div>
                          </td>

                          {/* OWNER */}
                          <td className="py-3 px-3 text-center">
                            <div className="flex justify-center">
                              <span
                                className={`w-6 h-6 rounded-full text-[10px] font-bold flex items-center justify-center shrink-0 shadow-2xs ${getAvatarBg(
                                  task.assigneeName
                                )}`}
                                title={task.assigneeName || 'Unassigned'}
                              >
                                {getInitials(task.assigneeName)}
                              </span>
                            </div>
                          </td>

                          {/* POINTS */}
                          <td className="py-3 px-3 text-center font-medium text-[#2A262C]">
                            {task.storyPoints > 0 ? task.storyPoints : '—'}
                          </td>

                          {/* ALLOCATED */}
                          <td className="py-3 px-4 text-right font-semibold text-[#2A262C] whitespace-nowrap">
                            {formatCurrency(taskAlloc)}
                          </td>

                          {/* ACTUAL */}
                          <td className="py-3 px-4 text-right font-semibold text-[#2A262C] whitespace-nowrap">
                            {formatCurrency(taskActual)}
                          </td>

                          {/* VARIANCE Pill matching Image 1 */}
                          <td className="py-3 px-5 text-center whitespace-nowrap">
                            <div className="flex items-center justify-center gap-1.5">
                              {renderVarianceBadge(taskAlloc, variance, isInProgress, isDone)}
                            </div>
                          </td>
                        </tr>
                      );
                    })
                  ) : (
                    <tr>
                      <td colSpan={6} className="py-12 text-center text-xs text-[#69666D]">
                        No tasks match the active filters or search query.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>

          {/* Table Footer matching Image 2 */}
          <div className="px-[16px] sm:px-5 py-3 border-t border-[#E3E8F3] flex flex-wrap items-center justify-between gap-2 text-xs text-[#69666D] bg-[#F8FAFE]">
            <span>
              Showing {displayedTasks.length} of {filteredTasks.length} tasks
            </span>
            {filteredTasks.length > 5 && (
              <button
                type="button"
                onClick={() => setShowAllTasks(!showAllTasks)}
                className="text-xs font-bold text-[#3E60DA] hover:underline cursor-pointer"
              >
                {showAllTasks ? 'Show less' : 'View all tasks'}
              </button>
            )}
          </div>
        </div>

        {/* Right Column: Budget utilisation Card matching Image 2 (col-span-4) */}
        <div className="xl:col-span-4 min-w-0 bg-white border border-[#E3E8F3] rounded-[9px] shadow-2xs px-[16px] sm:px-5 py-3.5 flex flex-col justify-between">
          <div>
            {/* Header */}
            <div>
              <h3 className="text-sm font-semibold text-[#2A262C] tracking-tight">
                Budget utilisation
              </h3>
              <p className="text-xs text-[#69666D] mt-0.5">
                How the {formatCurrency(summary?.totalBudget)} is split today
              </p>
            </div>

            {/* Stacked Progress Bar matching Image 2 */}
            <div className="w-full h-3 rounded-full overflow-hidden flex bg-[#EFF3FD] mt-4 mb-4">
              <div
                style={{ width: `${pctActual}%` }}
                className="h-full transition-all duration-300 bg-[#233D96]"
                title={`Actual spend: ${formatCurrency(displayTotalActualCost)} (${pctActual.toFixed(1)}%)`}
              />
              <div
                style={{ width: `${pctAllocatedNotSpent}%` }}
                className="bg-[#A9C3F2] h-full transition-all duration-300"
                title={`Allocated, not yet spent: ${formatCurrency(allocatedNotSpent)} (${pctAllocatedNotSpent.toFixed(1)}%)`}
              />
              <div
                style={{ width: `${pctUnallocated}%` }}
                className="bg-[#E3E8F3] h-full transition-all duration-300"
                title={`Unallocated: ${formatCurrency(unallocated)} (${pctUnallocated.toFixed(1)}%)`}
              />
            </div>

            {/* Legend with matching colors and values */}
            <div className="space-y-2.5 text-xs">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <span className="w-2.5 h-2.5 rounded-[2px] bg-[#233D96]" />
                  <span className="text-[#2A262C] font-medium">Actual spend</span>
                </div>
                <span className="font-bold text-[#2A262C]">{formatCurrency(displayTotalActualCost)}</span>
              </div>

              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <span className="w-2.5 h-2.5 rounded-[2px] bg-[#A9C3F2]" />
                  <span className="text-[#2A262C] font-medium">Allocated, not yet spent</span>
                </div>
                <span className="font-bold text-[#2A262C]">{formatCurrency(allocatedNotSpent)}</span>
              </div>

              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <span className="w-2.5 h-2.5 rounded-[2px] bg-white border border-[#E3E8F3]" />
                  <span className="text-[#2A262C] font-medium">Unallocated</span>
                </div>
                <span className="font-bold text-[#2A262C]">{formatCurrency(unallocated)}</span>
              </div>
            </div>

            {/* Divider */}
            <div className="border-t border-[#E3E8F3] my-4" />

            {/* Summary metrics rows matching Image 2 */}
            <div className="space-y-3 text-xs">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-bold text-[#69666D] uppercase tracking-wider">
                  CONTINGENCY HELD
                </span>
                <span className="font-bold text-[#2A262C]">
                  {formatCurrency(summary?.contingencyAmount)}
                </span>
              </div>

              <div className="flex items-center justify-between">
                <span className="text-[11px] font-bold text-[#69666D] uppercase tracking-wider">
                  SPRINT FORECAST
                </span>
                <span className="font-bold text-[#2A262C]">
                  {formatCurrency(displayTotalAllocatedBudget)}
                </span>
              </div>

              <div className="flex items-center justify-between">
                <span className="text-[11px] font-bold text-[#69666D] uppercase tracking-wider">
                  TASKS OVER ALLOCATION
                </span>
                {tasksOverAllocationCount > 0 ? (
                  <span className="px-2 py-0.5 rounded text-[11px] font-bold bg-[#B42318]/10 text-[#B42318] border border-[#B42318]/20">
                    ! {tasksOverAllocationCount} {tasksOverAllocationCount === 1 ? 'task' : 'tasks'}
                  </span>
                ) : (
                  <span className="px-2 py-0.5 rounded text-[11px] font-bold bg-[#EFF3FD] text-[#233D96]">
                    All within budget
                  </span>
                )}
              </div>

              <div className="flex items-center justify-between">
                <span className="text-[11px] font-bold text-[#69666D] uppercase tracking-wider">
                  BUDGET STATUS
                </span>
                {isBudgetExceeded ? (
                  <span className="px-2 py-0.5 rounded-[4px] text-[10px] font-bold bg-[#FEE4E2] text-[#B42318] border border-[#FECDCA]">
                    Exceeded ({formatCurrency(actualSpend - totalBudget)})
                  </span>
                ) : isBudgetComplete ? (
                  <span className="px-2 py-0.5 rounded-[4px] text-[10px] font-bold bg-[#FEE4E2] text-[#B42318] border border-[#FECDCA]">
                    Budget Exhausted (100%)
                  </span>
                ) : (
                  <span className="px-2 py-0.5 rounded-[4px] text-[10px] font-bold bg-[#EFF3FD] text-[#233D96]">
                    Healthy ({totalBudget > 0 ? Math.round((displayRemainingBudget / totalBudget) * 100) : 0}% left)
                  </span>
                )}
              </div>
            </div>
          </div>

          {/* Bottom callout box matching Image 2 */}
          <div className="bg-[#EFF3FD] border border-[#D1E7FC] rounded-[9px] p-3 text-xs text-[#233D96] mt-5">
            <span className="font-bold">
              {isModelA ? 'Model A' : isModelB ? 'Model B' : 'Model C'}.
            </span>{' '}
            {isModelA
              ? `Each story point carries ${formatCurrency(summary?.costPerStoryPoint)}.`
              : isModelB
              ? 'Budget is partitioned across functional domain percentages.'
              : `Hourly rate is calculated at ${formatCurrency(summary?.defaultHourlyRate)}/hr.`}{' '}
            Change the model in Budget Settings and recalculate.
          </div>
        </div>
      </div>

      {/* Project Budget Settings & History Modal */}
      {/* Project Budget Settings & History Modal matching Image 2 */}
      {isSettingsModalOpen && (
        <div className="fixed inset-0 z-[3000] flex items-center justify-center bg-black/50 backdrop-blur-xs p-[12px] sm:p-4 animate-in fade-in duration-200">
          <div className="bg-white rounded-[11px] shadow-2xl border border-[#E3E8F3] max-w-4xl w-full max-h-[92dvh] sm:max-h-[92vh] flex flex-col overflow-hidden">
            {/* Header */}
            <div className="px-[16px] sm:px-8 pt-[16px] sm:pt-7 pb-0 bg-white">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  {/* Eyebrow: 11 / 700 / +1.4 */}
                  <div className="eyebrow-label mb-1.5">
                    <span className="eyebrow-square" />
                    <span>BUDGET SETTINGS</span>
                  </div>
                  {/* Page Title: 32 / 500 / -1.2 sentence case with full stop and blue accent */}
                  <h2 className="page-title text-[22px] sm:text-[32px] leading-tight">
                    Choose how the budget <span className="text-[#3E60DA]">flows.</span>
                  </h2>
                </div>

                <button
                  type="button"
                  onClick={() => setIsSettingsModalOpen(false)}
                  className="text-[#69666D] hover:text-[#2A262C] p-1.5 rounded-[5px] hover:bg-[#F8FAFE] transition-colors cursor-pointer"
                >
                  <X size={20} />
                </button>
              </div>

              {/* Tabs */}
              <div className="flex items-center gap-6 mt-5 border-b border-[#E3E8F3]">
                <button
                  type="button"
                  onClick={() => setSettingsModalTab('SETTINGS')}
                  className={`pb-3 text-sm font-semibold border-b-2 transition-all cursor-pointer ${
                    settingsModalTab === 'SETTINGS'
                      ? 'border-[#3E60DA] text-[#3E60DA]'
                      : 'border-transparent text-[#69666D] hover:text-[#2A262C]'
                  }`}
                >
                  Settings
                </button>
                <button
                  type="button"
                  onClick={() => setSettingsModalTab('HISTORY')}
                  className={`pb-3 text-sm font-semibold border-b-2 transition-all flex items-center gap-2 cursor-pointer ${
                    settingsModalTab === 'HISTORY'
                      ? 'border-[#3E60DA] text-[#3E60DA]'
                      : 'border-transparent text-[#69666D] hover:text-[#2A262C]'
                  }`}
                >
                  <span>History</span>
                  <span className="bg-[#F8FAFE] text-[#69666D] border border-[#E3E8F3] px-2 py-0.5 rounded-full text-xs font-bold">
                    {budgetHistories.length}
                  </span>
                </button>

                {settingsModalTab === 'HISTORY' && selectedProjectId && (
                  <button
                    type="button"
                    onClick={() => loadBudgetHistory(selectedProjectId)}
                    disabled={loadingHistory}
                    className="ml-auto text-[#69666D] hover:text-[#3E60DA] p-1.5 rounded-[5px] hover:bg-[#F8FAFE] transition-colors cursor-pointer"
                    title="Refresh history"
                  >
                    <RefreshCw size={15} className={loadingHistory ? 'animate-spin text-[#3E60DA]' : ''} />
                  </button>
                )}
              </div>
            </div>

            {settingsModalTab === 'SETTINGS' ? (
              /* Settings Form View matching Image 2 */
              <form onSubmit={handleSaveSettings} className="flex-1 flex flex-col overflow-hidden">
                <div className="p-[16px] sm:p-8 overflow-y-auto custom-scrollbar space-y-5 sm:space-y-6 flex-1">
                  {settingsError && (
                    <div className="p-3.5 bg-[#B42318]/10 border border-[#B42318]/20 text-[#B42318] rounded-[9px] text-xs font-semibold flex items-center gap-2.5">
                      <AlertTriangle size={16} className="shrink-0" />
                      <span>{settingsError}</span>
                    </div>
                  )}

                  {/* 3 Model Selection Cards Grid matching Image 2 */}
                  <div className="grid grid-cols-1 md:grid-cols-3 gap-3.5">
                    {/* Model A */}
                    <div
                      onClick={() =>
                        setSettingsForm({ ...settingsForm, budgetAllocationMethod: 'STORY_POINT_WEIGHTED' })
                      }
                      className={`p-[14px] sm:p-4 rounded-[9px] cursor-pointer transition-all border text-left ${
                        settingsForm.budgetAllocationMethod === 'STORY_POINT_WEIGHTED'
                          ? 'border-2 border-[#233D96] bg-white shadow-xs'
                          : 'border-[#E3E8F3] hover:border-[#3E60DA] bg-white'
                      }`}
                    >
                      <div className="flex items-center justify-between mb-1.5">
                        <span className={`text-xs font-bold ${
                          settingsForm.budgetAllocationMethod === 'STORY_POINT_WEIGHTED' ? 'text-[#233D96]' : 'text-[#2A262C]'
                        }`}>Model A</span>
                        {settingsForm.budgetAllocationMethod === 'STORY_POINT_WEIGHTED' ? (
                          <span className="text-[11px] font-semibold text-[#233D96]">
                            Selected
                          </span>
                        ) : summary?.budgetAllocationMethod === 'STORY_POINT_WEIGHTED' ? (
                          <span className="text-[10px] font-semibold text-[#69666D] bg-[#F8FAFE] border border-[#E3E8F3] px-2 py-0.5 rounded-[6px]">
                            Current
                          </span>
                        ) : null}
                      </div>
                      <div
                        className={`text-sm font-bold mb-1 ${
                          settingsForm.budgetAllocationMethod === 'STORY_POINT_WEIGHTED'
                            ? 'text-[#233D96]'
                            : 'text-[#2A262C]'
                        }`}
                      >
                        Story-point weighted
                      </div>
                      <div className={`text-[11px] leading-relaxed ${
                        settingsForm.budgetAllocationMethod === 'STORY_POINT_WEIGHTED'
                          ? 'text-[#233D96]'
                          : 'text-[#69666D]'
                      }`}>
                        Each point carries an equal share of the working budget.
                      </div>
                    </div>

                    {/* Model B */}
                    <div
                      onClick={() =>
                        setSettingsForm({ ...settingsForm, budgetAllocationMethod: 'CATEGORY_BASED' })
                      }
                      className={`p-[14px] sm:p-4 rounded-[9px] cursor-pointer transition-all border text-left ${
                        settingsForm.budgetAllocationMethod === 'CATEGORY_BASED'
                          ? 'border-2 border-[#233D96] bg-white shadow-xs'
                          : 'border-[#E3E8F3] hover:border-[#3E60DA] bg-white'
                      }`}
                    >
                      <div className="flex items-center justify-between mb-1.5">
                        <span className={`text-xs font-bold ${
                          settingsForm.budgetAllocationMethod === 'CATEGORY_BASED' ? 'text-[#233D96]' : 'text-[#2A262C]'
                        }`}>Model B</span>
                        {settingsForm.budgetAllocationMethod === 'CATEGORY_BASED' ? (
                          <span className="text-[11px] font-semibold text-[#233D96]">
                            Selected
                          </span>
                        ) : summary?.budgetAllocationMethod === 'CATEGORY_BASED' ? (
                          <span className="text-[10px] font-semibold text-[#69666D] bg-[#F8FAFE] border border-[#E3E8F3] px-2 py-0.5 rounded-[6px]">
                            Current
                          </span>
                        ) : null}
                      </div>
                      <div
                        className={`text-sm font-bold mb-1 ${
                          settingsForm.budgetAllocationMethod === 'CATEGORY_BASED'
                            ? 'text-[#233D96]'
                            : 'text-[#2A262C]'
                        }`}
                      >
                        Category based
                      </div>
                      <div className={`text-[11px] leading-relaxed ${
                        settingsForm.budgetAllocationMethod === 'CATEGORY_BASED'
                          ? 'text-[#233D96]'
                          : 'text-[#69666D]'
                      }`}>
                        Split the budget by category percentages.
                      </div>
                    </div>

                    {/* Model C */}
                    <div
                      onClick={() =>
                        setSettingsForm({ ...settingsForm, budgetAllocationMethod: 'TIME_BASED' })
                      }
                      className={`p-[14px] sm:p-4 rounded-[9px] cursor-pointer transition-all border text-left ${
                        settingsForm.budgetAllocationMethod === 'TIME_BASED'
                          ? 'border-2 border-[#233D96] bg-white shadow-xs'
                          : 'border-[#E3E8F3] hover:border-[#3E60DA] bg-white'
                      }`}
                    >
                      <div className="flex items-center justify-between mb-1.5">
                        <span className={`text-xs font-bold ${
                          settingsForm.budgetAllocationMethod === 'TIME_BASED' ? 'text-[#233D96]' : 'text-[#2A262C]'
                        }`}>Model C</span>
                        {settingsForm.budgetAllocationMethod === 'TIME_BASED' ? (
                          <span className="text-[11px] font-semibold text-[#233D96]">
                            Selected
                          </span>
                        ) : summary?.budgetAllocationMethod === 'TIME_BASED' ? (
                          <span className="text-[10px] font-semibold text-[#69666D] bg-[#F8FAFE] border border-[#E3E8F3] px-2 py-0.5 rounded-[6px]">
                            Current
                          </span>
                        ) : null}
                      </div>
                      <div
                        className={`text-sm font-bold mb-1 ${
                          settingsForm.budgetAllocationMethod === 'TIME_BASED'
                            ? 'text-[#233D96]'
                            : 'text-[#2A262C]'
                        }`}
                      >
                        Time based
                      </div>
                      <div className={`text-[11px] leading-relaxed ${
                        settingsForm.budgetAllocationMethod === 'TIME_BASED'
                          ? 'text-[#233D96]'
                          : 'text-[#69666D]'
                      }`}>
                        Cost follows logged hours at the hourly rate.
                      </div>
                    </div>
                  </div>

                  {/* Two Columns Grid matching Image 2 */}
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-5 sm:gap-8 pt-1">
                    {/* Left Column: Total Budget, Contingency & Hourly Rate / Cost Per SP */}
                    <div className="space-y-4">
                      {/* Total Project Budget */}
                      <div className="space-y-1.5">
                        <label className="text-xs font-semibold text-[#2A262C]">
                          Total Project Budget (₹ / INR) *
                        </label>
                        <div className="relative">
                          <span className="absolute left-3 top-2.5 text-xs font-bold text-[#69666D]">₹</span>
                          <input
                            type="number"
                            min="0"
                            step="0.01"
                            required
                            value={settingsForm.totalBudget}
                            onChange={(e) =>
                              setSettingsForm({ ...settingsForm, totalBudget: parseFloat(e.target.value) || 0 })
                            }
                            className="w-full pl-7 pr-3 py-2 border border-[#E3E8F3] rounded-[4px] text-sm font-semibold text-[#2A262C] focus:border-[#3E60DA] focus:outline-none transition-colors bg-white"
                            placeholder="e.g. 2400000"
                          />
                        </div>
                        <p className="text-[11px] text-[#69666D]">Total capital allocated for the entire project lifecycle.</p>
                      </div>

                      {/* Contingency */}
                      <div className="space-y-1.5">
                        <label className="text-xs font-semibold text-[#2A262C]">Contingency</label>
                        <div className="relative">
                          <input
                            type="number"
                            min="0"
                            max="100"
                            step="0.1"
                            value={settingsForm.contingencyPercent}
                            onChange={(e) =>
                              setSettingsForm({ ...settingsForm, contingencyPercent: parseFloat(e.target.value) || 0 })
                            }
                            className="w-full px-3 py-2 border border-[#E3E8F3] rounded-[4px] text-sm font-semibold text-[#2A262C] focus:border-[#3E60DA] focus:outline-none pr-8 transition-colors bg-white"
                            placeholder="10"
                          />
                          <span className="absolute right-3 top-2.5 text-xs font-bold text-[#69666D]">%</span>
                        </div>
                        <p className="text-[11px] text-[#69666D]">
                          ₹{Math.round(modalContingencyAmount).toLocaleString('en-IN')} held back from ₹{Math.round(settingsForm.totalBudget || 0).toLocaleString('en-IN')}
                        </p>
                      </div>

                      {/* Default Hourly Rate / Cost Per SP */}
                      {settingsForm.budgetAllocationMethod === 'STORY_POINT_WEIGHTED' ? (
                        <div className="space-y-1.5">
                          <label className="text-xs font-semibold text-[#2A262C]">Cost per story point</label>
                          <div className="relative">
                            <span className="absolute left-3 top-2.5 text-xs font-bold text-[#69666D]">₹</span>
                            <input
                              type="number"
                              min="0"
                              step="0.01"
                              value={settingsForm.costPerStoryPoint || ''}
                              onChange={(e) =>
                                setSettingsForm({ ...settingsForm, costPerStoryPoint: parseFloat(e.target.value) || 0 })
                              }
                              className="w-full pl-7 pr-3 py-2 border border-[#E3E8F3] rounded-[4px] text-sm font-semibold text-[#2A262C] focus:border-[#3E60DA] focus:outline-none transition-colors bg-white"
                              placeholder="1200"
                            />
                          </div>
                          <p className="text-[11px] text-[#69666D]">Each story point carries this budget amount.</p>
                        </div>
                      ) : (
                        <div className="space-y-1.5">
                          <label className="text-xs font-semibold text-[#2A262C]">Default hourly rate</label>
                          <div className="relative">
                            <span className="absolute left-3 top-2.5 text-xs font-bold text-[#69666D]">₹</span>
                            <input
                              type="number"
                              min="0"
                              step="0.01"
                              value={settingsForm.defaultHourlyRate}
                              onChange={(e) =>
                                setSettingsForm({ ...settingsForm, defaultHourlyRate: parseFloat(e.target.value) || 0 })
                              }
                              className="w-full pl-7 pr-3 py-2 border border-[#E3E8F3] rounded-[4px] text-sm font-semibold text-[#2A262C] focus:border-[#3E60DA] focus:outline-none transition-colors bg-white"
                              placeholder="1200"
                            />
                          </div>
                          <p className="text-[11px] text-[#69666D]">Used for time and cost roll-ups</p>
                        </div>
                      )}
                    </div>

                    {/* Right Column: Category Allocation matching Image 2 */}
                    <div className="space-y-3">
                      {settingsForm.budgetAllocationMethod === 'CATEGORY_BASED' ? (
                        <>
                          <div className="flex flex-wrap items-center justify-between gap-2 pb-1">
                            <div>
                              <span className="text-xs font-semibold text-[#2A262C]">Category allocation</span>
                              <p className="text-[11px] text-[#69666D]">Edit names, adjust shares, or add new categories</p>
                            </div>
                            <div
                              className={`flex items-center gap-2 px-3 py-1 rounded-[6px] text-xs font-bold transition-colors ${
                                Math.round(modalTotalCategoryPercent) === 100
                                  ? 'bg-[#2A262C] text-white'
                                  : modalTotalCategoryPercent > 100
                                  ? 'bg-[#FEE4E2] text-[#B42318]'
                                  : 'bg-[#EFF3FD] text-[#3E60DA]'
                              }`}
                            >
                              <span
                                className={`w-2 h-2 rounded-full shrink-0 ${
                                  Math.round(modalTotalCategoryPercent) === 100
                                    ? 'bg-white'
                                    : modalTotalCategoryPercent > 100
                                    ? 'bg-[#B42318]'
                                    : 'bg-[#3E60DA]'
                                }`}
                              />
                              <span>
                                {Math.round(modalTotalCategoryPercent) === 100
                                  ? 'Total 100%'
                                  : modalTotalCategoryPercent > 100
                                  ? `Total ${modalTotalCategoryPercent.toFixed(1)}% (+${(modalTotalCategoryPercent - 100).toFixed(1)}%)`
                                  : `Total ${modalTotalCategoryPercent.toFixed(1)}% (${(100 - modalTotalCategoryPercent).toFixed(1)}% left)`}
                              </span>
                            </div>
                          </div>

                          <div className="space-y-2.5 max-h-[260px] overflow-y-auto custom-scrollbar pr-1">
                            {(settingsForm.categories || []).length === 0 ? (
                              <div className="text-center py-6 border border-dashed border-[#E3E8F3] rounded-[9px] bg-[#F8FAFE] space-y-2">
                                <p className="text-xs text-[#69666D] font-medium">No budget categories defined.</p>
                                <button
                                  type="button"
                                  onClick={() => {
                                    setSettingsForm({
                                      ...settingsForm,
                                      categories: [
                                        { category: 'Core Features', allocationPercent: 60 },
                                        { category: 'Technical Infrastructure', allocationPercent: 20 },
                                        { category: 'Bug/Maintenance', allocationPercent: 10 },
                                        { category: 'Contingency', allocationPercent: 10 },
                                      ],
                                    });
                                  }}
                                  className="text-xs text-[#2F4EB8] font-bold hover:underline cursor-pointer"
                                >
                                  Load standard default categories
                                </button>
                              </div>
                            ) : (
                              (settingsForm.categories || []).map((cat, idx) => {
                                const catAmount = modalWorkingBudget * ((cat.allocationPercent || 0) / 100);
                                return (
                                  <div key={idx} className="flex flex-wrap sm:flex-nowrap items-center gap-2 text-xs group">
                                    {/* Category Name Editable Input */}
                                    <div className="flex-1 min-w-[140px]">
                                      <input
                                        type="text"
                                        value={cat.category}
                                        onChange={(e) => {
                                          const copy = [...(settingsForm.categories || [])];
                                          copy[idx] = { ...copy[idx], category: e.target.value };
                                          setSettingsForm({ ...settingsForm, categories: copy });
                                        }}
                                        className="w-full px-2.5 py-1.5 border border-[#E3E8F3] hover:border-[#2F4EB8] focus:border-[#2F4EB8] focus:ring-1 focus:ring-[#2F4EB8] rounded-[4px] text-xs font-semibold text-[#2A262C] focus:outline-none bg-white transition-all placeholder:text-[#69666D]/40 placeholder:font-normal"
                                        placeholder="Category name"
                                      />
                                    </div>

                                    {/* Mini Progress Bar */}
                                    <div className="hidden sm:block w-16 md:w-20 bg-[#EFF3FD] h-2 rounded-full overflow-hidden shrink-0">
                                      <div
                                        className="bg-[#233D96] h-full rounded-full transition-all duration-300"
                                        style={{
                                          width: `${Math.min(100, Math.max(0, cat.allocationPercent || 0))}%`,
                                        }}
                                      />
                                    </div>

                                    {/* Percentage Change Input Box */}
                                    <div className="flex items-center border border-[#E3E8F3] hover:border-[#2F4EB8] focus-within:border-[#2F4EB8] focus-within:ring-1 focus-within:ring-[#2F4EB8] rounded-[4px] bg-white px-2 py-1 shrink-0 transition-all">
                                      <input
                                        type="number"
                                        min="0"
                                        max="100"
                                        step="0.5"
                                        value={cat.allocationPercent === 0 ? '' : cat.allocationPercent}
                                        onChange={(e) => {
                                          const raw = e.target.value;
                                          const val = raw === '' ? 0 : parseFloat(raw);
                                          const copy = [...(settingsForm.categories || [])];
                                          copy[idx] = { ...copy[idx], allocationPercent: isNaN(val) ? 0 : val };
                                          setSettingsForm({ ...settingsForm, categories: copy });
                                        }}
                                        className="w-8 text-right text-xs font-bold text-[#2A262C] bg-transparent outline-none"
                                        placeholder="0"
                                      />
                                      <span className="text-xs font-semibold text-[#69666D] ml-0.5">%</span>
                                    </div>

                                    {/* Rupee Amount */}
                                    <span className="text-xs font-medium text-[#69666D] w-16 sm:w-20 text-right shrink-0">
                                      ₹{Math.round(catAmount).toLocaleString('en-IN')}
                                    </span>

                                    {/* Delete Category Button */}
                                    <button
                                      type="button"
                                      onClick={() => {
                                        const copy = (settingsForm.categories || []).filter((_, i) => i !== idx);
                                        setSettingsForm({ ...settingsForm, categories: copy });
                                      }}
                                      className="text-[#69666D] hover:text-[#B42318] hover:bg-[#FEE4E2] p-1.5 rounded-[5px] transition-colors opacity-70 hover:opacity-100 shrink-0 cursor-pointer"
                                      title="Delete category"
                                    >
                                      <Trash2 size={14} />
                                    </button>
                                  </div>
                                );
                              })
                            )}
                          </div>

                          {/* Action Bar: Add Category & Auto-balance */}
                          <div className="pt-1 flex items-center justify-between gap-2">
                            <button
                              type="button"
                              onClick={() => {
                                const remaining = Math.max(0, 100 - modalTotalCategoryPercent);
                                const copy = [
                                  ...(settingsForm.categories || []),
                                  {
                                    category: '',
                                    allocationPercent: remaining > 0 ? Math.round(remaining * 10) / 10 : 0,
                                  },
                                ];
                                setSettingsForm({ ...settingsForm, categories: copy });
                              }}
                              className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-[#2F4EB8] hover:text-[#233D96] bg-[#EFF3FD] hover:bg-[#E4ECFA] border border-[#3E60DA]/20 rounded-[5px] transition-all cursor-pointer"
                            >
                              <Plus size={14} />
                              <span>Add category</span>
                            </button>

                            {(settingsForm.categories || []).length > 1 && Math.round(modalTotalCategoryPercent) !== 100 && (
                              <button
                                type="button"
                                onClick={() => {
                                  const cats = settingsForm.categories || [];
                                  if (cats.length === 0) return;
                                  const even = Math.floor((100 / cats.length) * 10) / 10;
                                  const copy = cats.map((c, i) => ({
                                    ...c,
                                    allocationPercent: i === cats.length - 1 ? Math.round((100 - even * (cats.length - 1)) * 10) / 10 : even,
                                  }));
                                  setSettingsForm({ ...settingsForm, categories: copy });
                                }}
                                className="text-xs font-semibold text-[#2F4EB8] hover:text-[#233D96] px-2 py-1 rounded-[5px] hover:bg-[#EFF3FD] transition-colors cursor-pointer"
                                title="Distribute 100% evenly across all categories"
                              >
                                Split evenly
                              </button>
                            )}
                          </div>
                        </>
                      ) : settingsForm.budgetAllocationMethod === 'STORY_POINT_WEIGHTED' ? (
                        <div className="p-4 bg-[#F8FAFE] border border-[#E3E8F3] rounded-[9px] space-y-3">
                          <div className="text-xs font-bold text-[#2A262C]">Model A · Story-Point Overview</div>
                          <div className="text-xs text-[#69666D] leading-relaxed">
                            Each task’s budget is directly calculated from its Story Points. Working budget of{' '}
                            <span className="font-bold text-[#2A262C]">
                              ₹{Math.round(modalWorkingBudget).toLocaleString('en-IN')}
                            </span>{' '}
                            is proportionally divided among completed and planned tasks.
                          </div>
                          <div className="pt-2 border-t border-[#E3E8F3] flex items-center justify-between text-xs font-medium">
                            <span className="text-[#69666D]">Working Budget</span>
                            <span className="font-bold text-[#2A262C]">
                              ₹{Math.round(modalWorkingBudget).toLocaleString('en-IN')}
                            </span>
                          </div>
                          <div className="flex items-center justify-between text-xs font-medium">
                            <span className="text-[#69666D]">Total Story Points</span>
                            <span className="font-bold text-[#2A262C]">
                              {summary?.totalStoryPoints || 0} SP
                            </span>
                          </div>
                        </div>
                      ) : (
                        <div className="p-4 bg-[#F8FAFE] border border-[#E3E8F3] rounded-[9px] space-y-3">
                          <div className="text-xs font-bold text-[#2A262C]">Model C · Time-Based Overview</div>
                          <div className="text-xs text-[#69666D] leading-relaxed">
                            Budgets and costs strictly follow actual and estimated hours logged on tasks at the hourly rate.
                          </div>
                          <div className="pt-2 border-t border-[#E3E8F3] flex items-center justify-between text-xs font-medium">
                            <span className="text-[#69666D]">Working Budget</span>
                            <span className="font-bold text-[#2A262C]">
                              ₹{Math.round(modalWorkingBudget).toLocaleString('en-IN')}
                            </span>
                          </div>
                          <div className="flex items-center justify-between text-xs font-medium">
                            <span className="text-[#69666D]">Funded Hours Equivalent</span>
                            <span className="font-bold text-[#2A262C]">
                              {settingsForm.defaultHourlyRate
                                ? Math.round(modalWorkingBudget / settingsForm.defaultHourlyRate)
                                : 0}{' '}
                              hrs
                            </span>
                          </div>
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Change Note Textarea matching Image 2 */}
                  <div className="space-y-1.5 pt-2">
                    <label className="text-xs font-semibold text-[#2A262C]">
                      Change note <span className="text-[#B42318]">*</span>
                    </label>
                    <textarea
                      rows={2}
                      value={settingsForm.changeReason || ''}
                      onChange={(e) => setSettingsForm({ ...settingsForm, changeReason: e.target.value })}
                      className="w-full px-3.5 py-2.5 border border-[#E3E8F3] rounded-[4px] text-xs font-medium text-[#2A262C] focus:border-[#3E60DA] focus:outline-none placeholder:text-[#69666D] resize-none transition-colors bg-white"
                      placeholder="Moving to a category-based split so Sprint 3 design and QA effort is funded separately from development."
                    />
                  </div>
                </div>

                {/* Footer matching Image 2 */}
                <div className="px-[16px] sm:px-8 py-[14px] sm:py-4 border-t border-[#E3E8F3] bg-white flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="text-[11px] sm:text-xs text-[#69666D]">
                    Saving recalculates every task allocation and adds an entry to History.
                  </div>
                  <div className="grid grid-cols-2 sm:flex items-center gap-2.5 sm:gap-3 w-full sm:w-auto shrink-0">
                    <button
                      type="button"
                      onClick={() => setIsSettingsModalOpen(false)}
                      className="px-4 sm:px-5 py-2 text-xs font-semibold text-[#2A262C] hover:bg-[#F8FAFE] border border-[#E3E8F3] rounded-[5px] transition-colors cursor-pointer text-center whitespace-nowrap"
                    >
                      Cancel
                    </button>
                    <button
                      type="submit"
                      className="px-4 sm:px-5 py-2 text-xs font-semibold text-white bg-[#2F4EB8] hover:bg-[#233D96] rounded-[5px] shadow-xs transition-all active:scale-95 cursor-pointer text-center whitespace-nowrap"
                    >
                      Save settings
                    </button>
                  </div>
                </div>
              </form>
            ) : (
              /* History Timeline View inside the same modal */
              <div className="flex flex-col flex-1 overflow-hidden">
                <div className="p-[16px] sm:p-8 overflow-y-auto custom-scrollbar space-y-4 flex-1">
                  {loadingHistory && budgetHistories.length === 0 ? (
                    <div className="py-12 flex flex-col items-center justify-center text-center gap-3">
                      <div className="w-8 h-8 border-3 border-[#3E60DA] border-t-transparent rounded-full animate-spin" />
                      <span className="text-xs font-semibold text-[#69666D]">Loading history entries...</span>
                    </div>
                  ) : budgetHistories.length === 0 ? (
                    <div className="py-12 px-4 text-center border-2 border-dashed border-[#E3E8F3] rounded-[9px] bg-[#F8FAFE] space-y-3">
                      <History size={28} className="text-[#2F4EB8] mx-auto" />
                      <div className="space-y-1">
                        <h4 className="text-sm font-bold text-[#2A262C]">No Budget Changes Recorded Yet</h4>
                        <p className="text-xs text-[#69666D] max-w-sm mx-auto">
                          Any modifications to the total project budget, contingency reserves, or allocation methodology will be tracked here with an audit log.
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => setSettingsModalTab('SETTINGS')}
                        className="inline-flex items-center gap-1.5 bg-[#2F4EB8] text-white px-4 py-2 rounded-lg text-xs font-semibold hover:bg-[#233D96] shadow-xs transition-all cursor-pointer"
                      >
                        <Settings size={13} />
                        <span>Adjust Budget Settings</span>
                      </button>
                    </div>
                  ) : (
                    <div className="relative pl-6 space-y-5 before:absolute before:left-2.5 before:top-3 before:bottom-3 before:w-0.5 before:bg-[#E3E8F3]">
                      {budgetHistories.map((entry, idx) => {
                        const diff = (entry.newTotalBudget ?? 0) - (entry.previousTotalBudget ?? 0);
                        const isTotalBudgetDiff =
                          entry.previousTotalBudget !== null &&
                          entry.newTotalBudget !== null &&
                          entry.previousTotalBudget !== entry.newTotalBudget;
                        const isInitial = entry.previousTotalBudget === null || entry.previousTotalBudget === undefined;

                        return (
                          <div key={entry.id || idx} className="relative group">
                            {/* Timeline Node Icon */}
                            <div className="absolute -left-6 top-1.5 w-5 h-5 rounded-full bg-white border-2 border-[#3E60DA] flex items-center justify-center text-[9px] font-bold text-[#3E60DA] shadow-xs group-hover:scale-110 transition-transform">
                              <span className="w-1.5 h-1.5 rounded-full bg-[#3E60DA]" />
                            </div>

                            {/* Card Content */}
                            <div className="bg-white border border-[#E3E8F3] rounded-[9px] p-4.5 shadow-2xs hover:shadow-sm hover:border-[#3E60DA] transition-all space-y-3">
                              {/* Header row: Time & Performer */}
                              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E3E8F3] pb-2.5">
                                <div className="flex items-center gap-2">
                                  <span className="text-xs font-bold text-[#2A262C]">
                                    {formatFullDateTime(entry.createdAt)}
                                  </span>
                                  <span className="text-[10px] font-semibold text-[#69666D] bg-[#F8FAFE] border border-[#E3E8F3] px-2 py-0.5 rounded-full">
                                    {formatRelativeTime(entry.createdAt)}
                                  </span>
                                </div>

                                <div className="flex items-center gap-1.5 text-xs text-[#69666D]">
                                  <User size={14} className="text-[#2F4EB8]" />
                                  <span className="font-semibold text-[#2A262C] text-[11px]">
                                    {entry.performedBy || 'System'}
                                  </span>
                                  {entry.performedByEmpId && (
                                    <span className="text-[10px] text-[#69666D] font-medium bg-[#F8FAFE] border border-[#E3E8F3] px-1.5 py-0.2 rounded">
                                      {entry.performedByEmpId}
                                    </span>
                                  )}
                                </div>
                              </div>

                              {/* Primary Budget Metric Comparison */}
                              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 bg-[#F8FAFE] p-3 rounded-lg border border-[#E3E8F3]">
                                {/* Total Budget Change */}
                                <div>
                                  <span className="text-[11px] font-bold text-[#69666D] uppercase tracking-[1.2px] block mb-1">
                                    Total Budget
                                  </span>
                                  <div className="flex items-center gap-2 flex-wrap">
                                    {isInitial ? (
                                      <span className="text-sm font-medium tracking-[-0.5px] text-[#2A262C]">
                                        {formatCurrency(entry.newTotalBudget)}
                                      </span>
                                    ) : (
                                      <>
                                        <span className="text-xs font-normal text-[#69666D] line-through">
                                          {formatCurrency(entry.previousTotalBudget)}
                                        </span>
                                        <ArrowRight size={13} className="text-[#69666D]" />
                                        <span className="text-sm font-medium tracking-[-0.5px] text-[#2A262C]">
                                          {formatCurrency(entry.newTotalBudget)}
                                        </span>
                                      </>
                                    )}

                                    {isTotalBudgetDiff && diff !== 0 && (
                                      <span
                                        className={`inline-flex items-center gap-0.5 text-[10px] font-bold px-1.5 py-0.5 rounded-full ${
                                          diff > 0
                                            ? 'bg-emerald-50 text-emerald-700'
                                            : 'bg-rose-50 text-rose-700'
                                        }`}
                                      >
                                        {diff > 0 ? <ArrowUpRight size={11} /> : <ArrowDownRight size={11} />}
                                        {diff > 0 ? `+${formatCurrency(diff)}` : formatCurrency(diff)}
                                      </span>
                                    )}
                                  </div>
                                </div>

                                {/* Methodology & Contingency */}
                                <div>
                                  <span className="text-[10px] font-bold text-[#69666D] uppercase tracking-wider block mb-1">
                                    Allocation Model & Reserve
                                  </span>
                                  <div className="text-xs text-[#2A262C] font-semibold">
                                    <span>
                                      {entry.newAllocationMethod === 'CATEGORY_BASED'
                                        ? 'Model B (Category Based)'
                                        : entry.newAllocationMethod === 'TIME_BASED'
                                        ? 'Model C (Time Based)'
                                        : 'Model A (Story Point)'}
                                    </span>
                                    {entry.newContingencyPercent !== null && (
                                      <span className="text-[11px] text-[#69666D] font-medium ml-1.5">
                                        • Reserve: {entry.newContingencyPercent}%
                                      </span>
                                    )}
                                  </div>
                                </div>
                              </div>

                              {/* Summary text pill */}
                              {entry.changeSummary && (
                                <div className="flex items-start gap-1.5 text-xs text-[#2A262C]">
                                  <Tag size={13} className="text-[#3E60DA] shrink-0 mt-0.5" />
                                  <span className="font-medium text-[#69666D] text-[11px]">
                                    {entry.changeSummary}
                                  </span>
                                </div>
                              )}

                              {/* User Note / Comment if present */}
                              {entry.comment && (
                                <div className="bg-[#EFF3FD] border-l-3 border-[#3E60DA] p-2.5 rounded-r-md flex items-start gap-2">
                                  <MessageSquare size={13} className="text-[#3E60DA] shrink-0 mt-0.5" />
                                  <div className="text-xs">
                                    <span className="font-bold text-[#3E60DA] text-[11px] block">Note:</span>
                                    <span className="text-[#2A262C] text-[11px]">"{entry.comment}"</span>
                                  </div>
                                </div>
                              )}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>

                {/* Footer in History View */}
                <div className="px-[16px] sm:px-8 py-[14px] sm:py-4 border-t border-[#E3E8F3] flex flex-wrap items-center justify-between gap-2 bg-white">
                  <button
                    type="button"
                    onClick={() => setSettingsModalTab('SETTINGS')}
                    className="text-xs font-semibold text-[#3E60DA] hover:underline flex items-center gap-1.5 cursor-pointer"
                  >
                    ← Back to Budget Settings
                  </button>
                  <button
                    type="button"
                    onClick={() => setIsSettingsModalOpen(false)}
                    className="bg-[#2F4EB8] hover:bg-[#233D96] text-white px-5 py-2 rounded-lg text-xs font-semibold shadow-xs transition-all cursor-pointer"
                  >
                    Done
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Task Budget Override Modal */}
      {isOverrideModalOpen && selectedTaskForOverride && (
        <div className="fixed inset-0 z-[3000] flex items-center justify-center bg-black/50 backdrop-blur-sm p-[12px] sm:p-4 animate-in fade-in duration-200">
          <div className="bg-white rounded-[11px] shadow-2xl border border-[#DFE1E6] max-w-md w-full overflow-hidden">
            <div className="px-[16px] sm:px-6 py-[14px] sm:py-4 border-b border-[#DFE1E6] flex items-center justify-between gap-2 bg-[#FAFBFC]">
              <div className="min-w-0">
                <h3 className="text-sm font-bold text-[#172B4D] truncate">
                  Override Budget: {selectedTaskForOverride.taskKey}
                </h3>
                <p className="text-[11px] text-[#5E6C84] truncate max-w-xs">
                  {selectedTaskForOverride.taskName}
                </p>
              </div>
              <button
                onClick={() => setIsOverrideModalOpen(false)}
                className="text-[#5E6C84] hover:text-[#172B4D] shrink-0"
              >
                <X size={18} />
              </button>
            </div>

            <form onSubmit={handleSaveOverride} className="p-[16px] sm:p-6 space-y-4">
              <div className="space-y-1.5">
                <label className="text-xs font-bold text-[#172B4D]">Allocated Budget (₹)</label>
                <input
                  type="number"
                  min="0"
                  step="0.01"
                  required
                  value={overrideForm.allocatedBudget}
                  onChange={(e) =>
                    setOverrideForm({
                      ...overrideForm,
                      allocatedBudget: parseFloat(e.target.value) || 0,
                      budgetAllocationSource: 'MANUAL',
                    })
                  }
                  className="w-full px-3 py-2 border border-[#DFE1E6] rounded-[4px] text-sm font-bold text-[#172B4D] focus:border-[#2F4EB8] focus:outline-none"
                />
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-bold text-[#172B4D]">Category</label>
                <select
                  value={overrideForm.category}
                  onChange={(e) => setOverrideForm({ ...overrideForm, category: e.target.value })}
                  className="w-full px-3 py-2 border border-[#DFE1E6] rounded-[4px] text-sm font-bold text-[#172B4D] focus:border-[#2F4EB8] focus:outline-none bg-white"
                >
                  {Array.from(
                    new Set([
                      ...(summary?.categories?.map((c) => c.category) || []),
                      ...(settingsForm.categories?.map((c) => c.category) || []),
                      ...uniqueCategories,
                      'Core Features',
                      'Technical Infrastructure',
                      'Bug/Maintenance',
                      'Contingency',
                      overrideForm.category,
                    ].filter(Boolean))
                  ).map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-bold text-[#172B4D]">Allocation Mode</label>
                <select
                  value={overrideForm.budgetAllocationSource}
                  onChange={(e) =>
                    setOverrideForm({ ...overrideForm, budgetAllocationSource: e.target.value })
                  }
                  className="w-full px-3 py-2 border border-[#DFE1E6] rounded-[4px] text-sm font-bold text-[#172B4D] focus:border-[#2F4EB8] focus:outline-none bg-white"
                >
                  <option value="MANUAL">Manual Override (Locked from auto recalculations)</option>
                  <option value="AUTOMATIC">Automatic (Follows project allocation model)</option>
                </select>
              </div>

              <div className="pt-3 border-t border-[#DFE1E6] flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setIsOverrideModalOpen(false)}
                  className="px-4 py-2 text-xs font-bold text-[#42526E] hover:bg-[#F4F5F7] rounded-[5px]"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="bg-[#2F4EB8] hover:bg-[#233D96] text-white px-5 py-2 rounded-[5px] text-xs font-bold shadow-md transition-all active:scale-95"
                >
                  Apply Override
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Task Detail Modal */}
      {isTaskDetailOpen && activeTaskId && selectedProjectId && (
        <TaskDetailModal
          taskId={activeTaskId}
          projectId={selectedProjectId}
          isOpen={isTaskDetailOpen}
          onClose={() => {
            setIsTaskDetailOpen(false);
            setActiveTaskId(null);
            loadFinancialData(selectedProjectId);
          }}
          onUpdate={() => {
            loadFinancialData(selectedProjectId);
          }}
          onDelete={() => {
            setIsTaskDetailOpen(false);
            setActiveTaskId(null);
            loadFinancialData(selectedProjectId);
          }}
        />
      )}
    </div>
  );
};

export default FinancialAnalytics;
