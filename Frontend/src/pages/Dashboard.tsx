import React, { useState, useEffect } from 'react';
import {
  CheckCircle2,
  CheckSquare,
  Clock,
  AlertCircle,
  Zap,
  ArrowUpRight,
  ChevronRight,
  Folder,
  Plus,
  Settings,
  Maximize2,
  Minimize2,
  ClipboardCheck
} from 'lucide-react';
import { Link, useParams, useNavigate } from 'react-router-dom';
import api from '../services/api';
import { useAuth } from '../context/AuthContext';
import CreateIssueModal from '../components/CreateIssueModal';
import TaskDetailModal from '../components/TaskDetailModal';
import { getTaskCode } from '../services/projectUtils';
import { getAvatarStyle, getInitials } from '../services/avatarUtils';

const Dashboard: React.FC = () => {
  const { user } = useAuth();
  const { id: projectId } = useParams();
  const navigate = useNavigate();
  const [stats, setStats] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [isCreateModalOpen, setIsCreateModalOpen] = useState(false);
  const [projects, setProjects] = useState<any[]>([]);
  const [selectedProjectId] = useState<string>('all');
  const [selectedSprintProjectId, setSelectedSprintProjectId] = useState<string>('all');
  const [projectSprintMap, setProjectSprintMap] = useState<Record<string, any>>({});
  const [sprintLoading, setSprintLoading] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);

  // Review Queue State for "Awaiting your approval" card (Managers)
  const [reviewQueueTasks, setReviewQueueTasks] = useState<any[]>([]);
  // Submitted Tasks State for "My Submissions" card (Regular Users)
  const [userSubmittedTasks, setUserSubmittedTasks] = useState<any[]>([]);
  const [activeDetailTaskId, setActiveDetailTaskId] = useState<number | null>(null);
  const [isDetailModalOpen, setIsDetailModalOpen] = useState(false);

  const isManager = user?.role === 'MANAGER' || user?.role === 'ADMIN';

  useEffect(() => {
    const handleFullscreenChange = () => {
      setIsFullscreen(!!document.fullscreenElement);
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.shiftKey && e.key === 'Z') {
        if (!document.fullscreenElement) {
          document.documentElement.requestFullscreen().catch((err) => {
            console.error(`Error attempting to enable fullscreen: ${err.message}`);
          });
        } else {
          document.exitFullscreen();
        }
      }
    };
    document.addEventListener('fullscreenchange', handleFullscreenChange);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('fullscreenchange', handleFullscreenChange);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, []);

  const toggleFullscreen = () => {
    if (!document.fullscreenElement) {
      document.documentElement.requestFullscreen().catch((err) => {
        console.error(`Error attempting to enable fullscreen: ${err.message}`);
      });
    } else {
      document.exitFullscreen();
    }
  };

  useEffect(() => {
    const fetchProjects = async () => {
      try {
        const response = await api.get('/projects');
        setProjects(response.data || []);
      } catch (err) {
        console.error("Error fetching projects:", err);
      }
    };
    fetchProjects();
  }, []);

  useEffect(() => {
    if (selectedSprintProjectId === 'all') return;

    const selectedProj = projects.find((p: any) => String(p.id) === String(selectedSprintProjectId));
    const projName = selectedProj?.name;

    // 1. Check if stats.activeSprint matches this project (by ID or project name)
    const isStatsActiveSprintMatch = Boolean(
      stats?.activeSprint && (
        (stats.activeSprint.projectId && String(stats.activeSprint.projectId) === String(selectedSprintProjectId)) ||
        (projName && stats.activeSprint.projectName && stats.activeSprint.projectName.trim().toLowerCase() === projName.trim().toLowerCase())
      )
    );

    if (isStatsActiveSprintMatch && stats?.activeSprint) {
      setProjectSprintMap((prev) => ({
        ...prev,
        [selectedSprintProjectId]: {
          ...stats.activeSprint,
          projectName: stats.activeSprint.projectName || projName || 'Active Sprint'
        }
      }));
      return;
    }

    // 2. Check if stats.activeSprints array has a matching sprint
    const existing = stats?.activeSprints?.find((s: any) =>
      String(s.projectId) === String(selectedSprintProjectId) ||
      (projName && s.projectName && s.projectName.trim().toLowerCase() === projName.trim().toLowerCase())
    );
    if (existing) {
      setProjectSprintMap((prev) => ({
        ...prev,
        [selectedSprintProjectId]: {
          ...existing,
          projectName: existing.projectName || projName || 'Active Sprint'
        }
      }));
      return;
    }

    // 3. Otherwise fetch sprint & tasks data for the project
    setSprintLoading(true);
    Promise.all([
      api.get(`/projects/${selectedSprintProjectId}/sprints`).catch(() => ({ data: [] })),
      api.get(`/stats/project/${selectedSprintProjectId}`).catch(() => ({ data: null }))
    ])
      .then(async ([sprintsRes, statsRes]) => {
        const sprints = Array.isArray(sprintsRes.data) ? sprintsRes.data : [];
        const active = sprints.find((s: any) => (s.status || '').toUpperCase() === 'ACTIVE');

        if (!active) {
          if (statsRes.data?.activeSprint) {
            setProjectSprintMap((prev) => ({
              ...prev,
              [selectedSprintProjectId]: {
                ...statsRes.data.activeSprint,
                projectName: statsRes.data.activeSprint.projectName || projName || 'Active Sprint'
              }
            }));
          } else {
            setProjectSprintMap((prev) => ({ ...prev, [selectedSprintProjectId]: null }));
          }
          return;
        }

        try {
          const tasksRes = await api.get(`/tasks?sprintId=${active.id}`);
          const tasks = (tasksRes.data || []).filter((t: any) => {
            const upper = (t.status || '').trim().toUpperCase();
            return upper !== 'PENDING PM REVIEW' && upper !== 'AWAITING CLARIFICATION' && upper !== 'REJECTED';
          });

          const isReviewStatus = (st: string) => {
            const s = (st || '').trim().toUpperCase();
            return s === 'IN REVIEW' || s === 'IN_REVIEW' || s === 'UNDER REVIEW' || s === 'REVIEW' || s === 'PENDING PM REVIEW' || s === 'AWAITING CLARIFICATION';
          };
          const isDoneStatus = (st: string) => {
            const s = (st || '').trim().toUpperCase();
            return s === 'DONE' || s === 'COMPLETED' || s === 'CLOSED';
          };

          const completedTasks = tasks.filter((t: any) => isDoneStatus(t.status));
          const totalPoints = tasks.reduce((sum: number, t: any) => sum + (Number(t.storyPoints) || 0), 0);
          const donePoints = completedTasks.reduce((sum: number, t: any) => sum + (Number(t.storyPoints) || 0), 0);
          const progress = totalPoints > 0
            ? Math.round((donePoints / totalPoints) * 100)
            : (tasks.length > 0 ? Math.round((completedTasks.length / tasks.length) * 100) : 0);

          const dateRange = (active.startDate && active.endDate)
            ? `${active.startDate} - ${active.endDate}`
            : (statsRes.data?.activeSprint?.dateRange || undefined);

          const sData = {
            id: active.id,
            name: active.name,
            projectId: selectedSprintProjectId,
            projectName: projName || active.projectName || statsRes.data?.activeSprint?.projectName || 'Active Sprint',
            dateRange,
            progress: statsRes.data?.activeSprint?.progress !== undefined ? statsRes.data.activeSprint.progress : progress,
            completedStoryPoints: statsRes.data?.activeSprint?.completedStoryPoints !== undefined ? statsRes.data.activeSprint.completedStoryPoints : donePoints,
            totalStoryPoints: statsRes.data?.activeSprint?.totalStoryPoints !== undefined ? statsRes.data.activeSprint.totalStoryPoints : totalPoints,
            todoTasks: statsRes.data?.activeSprint?.todoTasks !== undefined ? statsRes.data.activeSprint.todoTasks : tasks.filter((t: any) => {
              const s = (t.status || '').trim().toUpperCase();
              return !s || (!isDoneStatus(s) && !isReviewStatus(s) && s !== 'IN PROGRESS' && s !== 'IN_PROGRESS' && s !== 'UAT');
            }).length,
            inProgressTasks: statsRes.data?.activeSprint?.inProgressTasks !== undefined ? statsRes.data.activeSprint.inProgressTasks : tasks.filter((t: any) => {
              const s = (t.status || '').trim().toUpperCase();
              return s === 'IN PROGRESS' || s === 'IN_PROGRESS';
            }).length,
            inReviewTasks: statsRes.data?.activeSprint?.inReviewTasks !== undefined ? statsRes.data.activeSprint.inReviewTasks : tasks.filter((t: any) => isReviewStatus(t.status)).length,
            uatTasks: statsRes.data?.activeSprint?.uatTasks !== undefined ? statsRes.data.activeSprint.uatTasks : tasks.filter((t: any) => (t.status || '').trim().toUpperCase() === 'UAT').length,
            doneTasks: statsRes.data?.activeSprint?.doneTasks !== undefined ? statsRes.data.activeSprint.doneTasks : completedTasks.length,
          };

          setProjectSprintMap((prev) => ({ ...prev, [selectedSprintProjectId]: sData }));
        } catch {
          if (statsRes.data?.activeSprint) {
            setProjectSprintMap((prev) => ({
              ...prev,
              [selectedSprintProjectId]: {
                ...statsRes.data.activeSprint,
                projectName: statsRes.data.activeSprint.projectName || projName || 'Active Sprint'
              }
            }));
          } else {
            setProjectSprintMap((prev) => ({ ...prev, [selectedSprintProjectId]: null }));
          }
        }
      })
      .catch(() => {
        setProjectSprintMap((prev) => ({ ...prev, [selectedSprintProjectId]: null }));
      })
      .finally(() => {
        setSprintLoading(false);
      });
  }, [selectedSprintProjectId, stats?.activeSprint, stats?.activeSprints, projects]);

  useEffect(() => {
    fetchStats();
  }, [projectId, selectedProjectId, user?.id, user?.role]);

  const fetchStats = async () => {
    setLoading(true);
    try {
      const activeId = projectId || (selectedProjectId !== 'all' ? selectedProjectId : null);
      const url = activeId ? `/stats/project/${activeId}` : '/stats/summary';
      const response = await api.get(url);
      setStats(response.data);

      if (isManager) {
        // Fetch pending review tasks for Managers ("Awaiting your approval" card)
        try {
          const reviewRes = await api.get('/tasks/review-queue');
          setReviewQueueTasks(reviewRes.data || []);
        } catch {
          // Graceful fallback
        }
      } else if (user?.id) {
        // Fetch user's own submitted tasks for Regular Users ("My Submissions" card)
        try {
          const submittedRes = await api.get(`/tasks?reporterId=${user.id}`);
          setUserSubmittedTasks(submittedRes.data || []);
        } catch {
          // Graceful fallback
        }
      }
    } catch (err) {
      console.error("Error fetching stats:", err);
    } finally {
      setLoading(false);
    }
  };

  const getSubmissionStatusBadge = (status?: string) => {
    const s = (status || '').toLowerCase();
    if (s.includes('clarif')) {
      return (
        <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-bold bg-[#F9F5FF] text-[#6941C6] border border-[#E9D7FE]">
          Clarify
        </span>
      );
    }
    if (s.includes('reject')) {
      return (
        <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-bold bg-[#FEF3F2] text-[#B42318] border border-[#FECDCA]">
          Rejected
        </span>
      );
    }
    if (s.includes('done') || s.includes('approved') || s.includes('complete')) {
      return (
        <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-bold bg-[#EDFDF5] text-[#027A48] border border-[#A6F4C5]">
          Approved
        </span>
      );
    }
    return (
      <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-bold bg-[#EFF3FD] text-[#2F4EB8] border border-[#D1E7FC]">
        In Review
      </span>
    );
  };

  const formatTaskTime = (dateStr?: string) => {
    if (!dateStr) return 'recently';
    try {
      const d = new Date(dateStr);
      const diffMs = Date.now() - d.getTime();
      const mins = Math.floor(diffMs / 60000);
      const hours = Math.floor(diffMs / 3600000);
      const days = Math.floor(diffMs / 86400000);
      if (mins < 1) return 'just now';
      if (mins < 60) return `${mins}m ago`;
      if (hours < 24) return `${hours}h ago`;
      return `${days}d ago`;
    } catch {
      return 'recently';
    }
  };

  const getGreeting = () => {
    const hour = new Date().getHours();
    if (hour < 12) return 'Good morning';
    if (hour < 17) return 'Good afternoon';
    return 'Good evening';
  };


  if (loading) return (
    <div className="flex-1 flex items-center justify-center min-h-[400px]">
      <div className="w-12 h-12 border-4 border-[#2F4EB8] border-t-transparent rounded-full animate-spin"></div>
    </div>
  );

  const todayFormatted = new Date().toLocaleDateString('en-US', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric'
  });

  const selectedProjectObj = projects.find((p: any) => String(p.id) === String(selectedSprintProjectId));

  const resolvedSprint = selectedSprintProjectId === 'all'
    ? stats?.activeSprint
    : (projectSprintMap[selectedSprintProjectId] !== undefined
      ? projectSprintMap[selectedSprintProjectId]
      : (
        (stats?.activeSprint && (
          (stats.activeSprint.projectId && String(stats.activeSprint.projectId) === String(selectedSprintProjectId)) ||
          (selectedProjectObj?.name && stats.activeSprint.projectName && stats.activeSprint.projectName.trim().toLowerCase() === selectedProjectObj.name.trim().toLowerCase())
        ) ? stats.activeSprint : null)
        || stats?.activeSprints?.find((s: any) =>
          String(s.projectId) === String(selectedSprintProjectId) ||
          (selectedProjectObj?.name && s.projectName && s.projectName.trim().toLowerCase() === selectedProjectObj.name.trim().toLowerCase())
        )
        || null
      ));

  return (
    <div className="w-full p-4 md:p-8 max-w-[1600px] mx-auto animate-in fade-in duration-500">
      {/* FLOW SYSTEM OVERVIEW HEADER */}
      <div className="mb-7 flex flex-col md:flex-row md:items-end justify-between gap-4 pb-4">
        <div>
          <div className="flex items-center gap-2 mb-2">
            <span className="w-2 h-2 rounded-xs bg-[#2F4EB8]"></span>
            <span className="text-[11px] font-bold text-[#69666D] uppercase tracking-[1.4px]">
              {stats?.projectName ? stats.projectName.toUpperCase() : 'SYSTEM OVERVIEW'}
            </span>
          </div>
          <h1 className="text-[28px] md:text-[32px] font-medium text-[#2A262C] tracking-[-1.2px] leading-tight">
            {getGreeting()}, {user?.name || 'there'}. Here is your <span className="text-[#2F4EB8]">delivery flow.</span>
          </h1>
          <p className="text-[14px] text-[#69666D] mt-1.5 leading-[1.55]">
            {todayFormatted} · {stats?.activeProjects || 0} active project{(stats?.activeProjects || 0) === 1 ? '' : 's'}
          </p>
        </div>

        <div className="flex items-center gap-2.5 shrink-0">
          {/* Fullscreen Toggle */}
          <button
            onClick={toggleFullscreen}
            className="flex items-center justify-center h-9 w-9 text-[#69666D] hover:text-[#2A262C] bg-white hover:bg-[#F8FAFE] border border-[#E3E8F3] rounded-[6px] transition-all shadow-xs cursor-pointer"
            title={isFullscreen ? "Exit Fullscreen (Shift+Z)" : "Enter Fullscreen (Shift+Z)"}
          >
            {isFullscreen ? <Minimize2 size={15} /> : <Maximize2 size={15} />}
          </button>

          <Link
            to="/dashboard/projects"
            className="px-4 py-2 text-[13px] font-semibold text-[#2F4EB8] hover:text-[#233D96] bg-white hover:bg-[#F8FAFE] border border-[#E3E8F3] hover:border-[#2F4EB8] rounded-[6px] transition-colors shadow-xs"
          >
            Manage projects
          </Link>

          <button
            onClick={() => setIsCreateModalOpen(true)}
            disabled={!(projects.length > 0 || !!projectId)}
            className={`flex items-center gap-1.5 px-4 py-2 text-[13px] font-semibold text-white bg-[#2F4EB8] hover:bg-[#233D96] rounded-[6px] transition-colors shadow-xs cursor-pointer ${!(projects.length > 0 || !!projectId) ? 'opacity-50 cursor-not-allowed' : ''
              }`}
          >
            + Create task
          </button>
        </div>
      </div>

      {/* SYSTEM OVERVIEW: 6 TOP METRIC CARDS */}
      {!projectId && (
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3 sm:gap-3.5 mb-7">
          {/* 1. Open Tasks */}
          <Link
            to="/dashboard/my-tasks"
            style={{ backgroundColor: '#FFFFFF' }}
            className="dashboard-kpi-card bg-white p-3 sm:p-4 rounded-[9px] shadow-xs group flex flex-col justify-between cursor-pointer min-w-0 overflow-hidden"
          >
            <div className="flex items-start justify-between gap-1.5 min-w-0 mb-2">
              <span className="min-w-0 text-[10px] sm:text-[11px] font-bold text-[#69666D] uppercase tracking-[0.5px] sm:tracking-[1.2px] leading-tight">OPEN TASKS</span>
              <span className="text-[#2F4EB8] flex items-center justify-center shrink-0">
                <CheckSquare size={15} />
              </span>
            </div>
            <h2 className="text-[32px] font-medium tracking-[-1px] text-[#2A262C] my-1 leading-tight">{stats?.openTasks || 0}</h2>
            <p className="text-[11px] text-[#69666D] font-normal leading-relaxed">Pending completion</p>
          </Link>

          {/* 2. Completed */}
          <Link
            to="/dashboard/my-tasks?status=DONE"
            style={{ backgroundColor: '#FFFFFF' }}
            className="dashboard-kpi-card bg-white p-3 sm:p-4 rounded-[9px] shadow-xs group flex flex-col justify-between cursor-pointer min-w-0 overflow-hidden"
          >
            <div className="flex items-start justify-between gap-1.5 min-w-0 mb-2">
              <span className="min-w-0 text-[10px] sm:text-[11px] font-bold text-[#69666D] uppercase tracking-[0.5px] sm:tracking-[1.2px] leading-tight">COMPLETED</span>
              <span className="text-[#2F4EB8] flex items-center justify-center shrink-0">
                <CheckCircle2 size={15} />
              </span>
            </div>
            <h2 className="text-[32px] font-medium tracking-[-1px] text-[#2A262C] my-1 leading-tight">{stats?.tasksCompleted || stats?.completedTasks || 0}</h2>
            <p className="text-[11px] text-[#69666D] font-normal leading-relaxed">Closed & approved</p>
          </Link>

          {/* 3. Active Projects */}
          <Link
            to="/dashboard/projects"
            style={{ backgroundColor: '#FFFFFF' }}
            className="dashboard-kpi-card bg-white p-3 sm:p-4 rounded-[9px] shadow-xs group flex flex-col justify-between cursor-pointer min-w-0 overflow-hidden"
          >
            <div className="flex items-start justify-between gap-1.5 min-w-0 mb-2">
              <span className="min-w-0 text-[10px] sm:text-[11px] font-bold text-[#69666D] uppercase tracking-[0.5px] sm:tracking-[1.2px] leading-tight">ACTIVE PROJECTS</span>
              <span className="text-[#2F4EB8] flex items-center justify-center shrink-0">
                <Folder size={15} />
              </span>
            </div>
            <h2 className="text-[32px] font-medium tracking-[-1px] text-[#2A262C] my-1 leading-tight">{stats?.activeProjects || 0}</h2>
            <p className="text-[11px] text-[#69666D] font-normal leading-relaxed">Live workspaces</p>
          </Link>

          {/* 4. Active Sprint */}
          <Link
            to={stats?.activeSprint?.projectId ? `/dashboard/sprint-board/${stats.activeSprint.projectId}` : "#"}
            style={{ backgroundColor: '#FFFFFF' }}
            className="dashboard-kpi-card bg-white p-3 sm:p-4 rounded-[9px] shadow-xs group flex flex-col justify-between cursor-pointer min-w-0 overflow-hidden"
          >
            <div className="flex items-start justify-between gap-1.5 min-w-0 mb-2">
              <span className="min-w-0 text-[10px] sm:text-[11px] font-bold text-[#69666D] uppercase tracking-[0.5px] sm:tracking-[1.2px] leading-tight">ACTIVE SPRINT</span>
              <span className="text-[#2F4EB8] flex items-center justify-center shrink-0">
                <Zap size={15} />
              </span>
            </div>
            <h2 className="text-[26px] font-medium tracking-[-0.8px] text-[#2A262C] my-1 truncate leading-tight">
              {stats?.activeSprint ? stats.activeSprint.name : 'No Sprint'}
            </h2>
            <p className="text-[11px] text-[#69666D] font-normal leading-relaxed">Active cycle in flight</p>
          </Link>

          {/* 5. Overdue Issues */}
          <Link
            to="/dashboard/my-tasks?filter=overdue"
            style={{ backgroundColor: '#FFFFFF' }}
            className="dashboard-kpi-card bg-white p-3 sm:p-4 rounded-[9px] shadow-xs group flex flex-col justify-between cursor-pointer min-w-0 overflow-hidden"
          >
            <div className="flex items-start justify-between gap-1.5 min-w-0 mb-2">
              <span className="min-w-0 text-[10px] sm:text-[11px] font-bold text-[#69666D] uppercase tracking-[0.5px] sm:tracking-[1.2px] leading-tight">OVERDUE ISSUES</span>
              <span className="text-[#B42318] flex items-center justify-center shrink-0">
                <AlertCircle size={15} />
              </span>
            </div>
            <h2 className="text-[32px] font-medium tracking-[-1px] text-[#B42318] my-1 leading-tight">{stats?.overdueTasks || 0}</h2>
            <p className="text-[11px] text-[#69666D] font-normal leading-relaxed">Requires immediate action</p>
          </Link>

          {/* 6. Open Epics */}
          <Link
            to="/dashboard/my-tasks?issueType=EPIC"
            style={{ backgroundColor: '#FFFFFF' }}
            className="dashboard-kpi-card bg-white p-3 sm:p-4 rounded-[9px] shadow-xs group flex flex-col justify-between cursor-pointer min-w-0 overflow-hidden"
          >
            <div className="flex items-start justify-between gap-1.5 min-w-0 mb-2">
              <span className="min-w-0 text-[10px] sm:text-[11px] font-bold text-[#69666D] uppercase tracking-[0.5px] sm:tracking-[1.2px] leading-tight">OPEN EPICS</span>
              <span className="text-[#2F4EB8] flex items-center justify-center shrink-0">
                <Zap size={15} />
              </span>
            </div>
            <h2 className="text-[32px] font-medium tracking-[-1px] text-[#2A262C] my-1 leading-tight">{stats?.totalEpics || 0}</h2>
            <p className="text-[11px] text-[#69666D] font-normal leading-relaxed">High-level initiatives</p>
          </Link>
        </div>
      )}

      {/* PROJECT-SPECIFIC MODE STATS */}
      {projectId && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 sm:gap-5 mb-6 sm:mb-7">
          <Link to="/dashboard/my-tasks" className="dashboard-kpi-card bg-white p-[16px] sm:p-6 rounded-[9px] shadow-xs group relative overflow-hidden cursor-pointer">
            <div className="absolute top-0 right-0 p-4 opacity-10 group-hover:opacity-20 transition-opacity">
              <Clock size={80} className="text-[#2F4EB8]" />
            </div>
            <div className="flex flex-col">
              <span className="text-[11px] font-bold text-[#69666D] uppercase tracking-[1.4px] mb-2">My Open Tasks</span>
              <div className="flex items-baseline gap-2">
                <span className="text-[32px] font-medium tracking-[-1px] text-[#2A262C] leading-none">{stats?.myOpenTasks || 0}</span>
                <span className="text-[11px] font-bold text-[#027A48] bg-[#ECFDF3] px-2 py-0.5 rounded uppercase tracking-[0.5px]">{stats?.highPriorityTasks || 0} High Priority</span>
              </div>
              <div className="mt-4 flex items-center gap-2 text-[13px] font-semibold text-[#2F4EB8]">
                View Tasks <ChevronRight size={14} />
              </div>
            </div>
          </Link>

          <Link to={`/dashboard/insights/${projectId}`} className="dashboard-kpi-card bg-white p-[16px] sm:p-6 rounded-[9px] shadow-xs relative overflow-hidden group cursor-pointer">
            <div className="flex flex-col h-full justify-between">
              <div>
                <span className="text-[11px] font-bold text-[#69666D] uppercase tracking-[1.4px] mb-2">Project Progress</span>
                <div className="flex items-center justify-between mb-2">
                  <span className="text-[26px] font-medium tracking-[-0.8px] text-[#2A262C] leading-none">{stats?.completionRate || 0}%</span>
                  <span className="text-[11px] font-bold text-[#69666D] bg-[#F8FAFE] px-2 py-0.5 rounded uppercase tracking-[0.5px]">{stats?.completedTasks || 0}/{stats?.totalTasks || 0} Done</span>
                </div>
                <div className="w-full h-2.5 bg-[#EFF3FD] rounded-full overflow-hidden">
                  <div
                    className="h-full bg-[#2F4EB8] rounded-full transition-all duration-1000 ease-out"
                    style={{ width: `${stats?.completionRate || 0}%` }}
                  />
                </div>
              </div>
              <div className="mt-4 flex items-center gap-2 text-[13px] font-semibold text-[#2F4EB8]">
                View Insights <ChevronRight size={14} />
              </div>
            </div>
          </Link>
        </div>
      )}

      {/* MIDDLE ROW: Team Workload & Quick Operations */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 mb-7">
        {/* Left: Team Workload Distribution (8 cols) */}
        <div className="lg:col-span-8 bg-white border border-[#E3E8F3] hover:border-[#2F4EB8] hover:ring-1 hover:ring-[#2F4EB8] rounded-[9px] p-4 sm:p-6 shadow-xs flex flex-col justify-between transition-all duration-150 min-w-0 overflow-hidden">
          <div>
            {(() => {
              const allMembers = stats?.workloadDistribution || [];
              const assignedMembers = allMembers.filter(
                (item: any) => item.name !== 'Unassigned' && item.name?.toLowerCase() !== 'unassigned'
              );
              const unassignedMember = allMembers.find(
                (item: any) => item.name === 'Unassigned' || item.name?.toLowerCase() === 'unassigned'
              );
              const displayList = unassignedMember ? [...assignedMembers, unassignedMember] : assignedMembers;
              const maxTaskCount = Math.max(1, ...displayList.map((m: any) => m.taskCount || 0));
              const capacity = Math.max(10, maxTaskCount);


              return (
                <>
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-1 sm:gap-2 pb-3 mb-4 border-b border-[#E3E8F3]">
                    <h3 className="text-[15px] sm:text-[16px] font-semibold text-[#2A262C]">Team workload distribution</h3>
                    <span className="text-[12px] sm:text-[13px] text-[#69666D]">
                      Open tasks per person · capacity {capacity}
                    </span>
                  </div>

                  <div className="space-y-3.5 sm:space-y-4 max-h-[240px] sm:max-h-[196px] overflow-y-auto pr-1 sm:pr-1.5 custom-scrollbar">
                    {displayList.length > 0 ? (
                      displayList.map((item: any) => {
                        const isUnassigned = item.name?.toLowerCase() === 'unassigned';
                        const initials = isUnassigned ? '–' : getInitials(item.name);
                        const progressPct = Math.min(100, Math.round(((item.taskCount || 0) / capacity) * 100));

                        let barColor = 'bg-[#2446BC]';
                        if (isUnassigned) {
                          barColor = 'bg-[#9EBDF7]';
                        } else if (progressPct >= 70) {
                          barColor = 'bg-[#2446BC]';
                        } else if (progressPct >= 40) {
                          barColor = 'bg-[#4D74E6]';
                        } else {
                          barColor = 'bg-[#9EBDF7]';
                        }

                        const avatarClass = isUnassigned
                          ? 'bg-[#F1F3F9] text-[#69666D] border border-[#E3E8F3]'
                          : getAvatarStyle(item.name, item.role);

                        return (
                          <div
                            key={item.name}
                            onClick={() => {
                              if (isUnassigned) {
                                navigate('/dashboard/pm-review-queue');
                              } else {
                                const query = item.assigneeId
                                  ? `assigneeName=${encodeURIComponent(item.name)}&assigneeId=${item.assigneeId}`
                                  : `assigneeName=${encodeURIComponent(item.name)}`;
                                navigate(`/dashboard/my-tasks?${query}`);
                              }
                            }}
                            className="flex flex-wrap sm:flex-nowrap items-center gap-x-2.5 gap-y-1.5 sm:gap-3.5 group cursor-pointer hover:bg-[#F8FAFE] p-1 rounded-[5px] transition-colors min-w-0"
                          >
                            <div className={`w-7 h-7 rounded-full text-[11px] font-bold flex items-center justify-center shrink-0 ${avatarClass}`}>
                              {initials}
                            </div>

                            <span className="text-[13px] font-medium text-[#2A262C] flex-1 min-w-0 sm:flex-initial sm:w-28 truncate">
                              {item.name}
                            </span>

                            <span className="text-[11px] sm:text-[12px] text-[#69666D] shrink-0 text-right max-w-[55%] sm:max-w-none truncate sm:min-w-[140px] sm:order-last">
                              {isUnassigned
                                ? `${item.taskCount} waiting for a developer`
                                : `${item.taskCount} open · ${item.overdueCount || 0} overdue`}
                            </span>

                            <div className="basis-full sm:basis-auto sm:flex-1 h-2 bg-[#EFF3FD] rounded-full overflow-hidden">
                              <div
                                className={`h-full rounded-full transition-all duration-700 ${barColor}`}
                                style={{ width: `${progressPct}%` }}
                              />
                            </div>
                          </div>
                        );
                      })
                    ) : (
                      <div className="py-8 text-center text-[13px] text-[#69666D]">No workload data available.</div>
                    )}
                  </div>
                </>
              );
            })()}
          </div>
        </div>

        {/* Right: Quick Operations (4 cols) - Flow Dark Card */}
        <div className="lg:col-span-4 bg-[#2A262C] text-white p-6 rounded-[9px] shadow-sm flex flex-col justify-between">
          <div>
            <div className="flex items-center gap-2 mb-2">
              <span className="w-2 h-2 rounded-xs bg-[#2F4EB8]"></span>
              <span className="text-[11px] font-bold tracking-[1.4px] uppercase text-[#A9C3F2]">QUICK OPERATIONS</span>
            </div>
            <h3 className="text-[22px] font-semibold text-white mb-6 leading-tight">
              Start a <span className="font-bold text-white">new run</span> of work.
            </h3>

            <div className="space-y-3">
              <button
                onClick={() => setIsCreateModalOpen(true)}
                disabled={!(projects.length > 0 || !!projectId)}
                className="w-full flex items-center justify-between p-3.5 rounded-[7px] bg-[#38343B] hover:bg-[#433F46] border border-[#48444C] transition-all text-left group cursor-pointer"
              >
                <div className="flex items-center gap-3">
                  <Plus size={20} className="text-[#3E60DA] shrink-0" />
                  <div>
                    <p className="text-[13px] font-semibold text-white">New task</p>
                    <p className="text-[11px] text-[#A4A2A8]">Submit work for PM approval</p>
                  </div>
                </div>
                <ChevronRight size={14} className="text-[#A4A2A8] group-hover:translate-x-0.5 transition-transform" />
              </button>

              <button
                onClick={() => {
                  const activeId = projectId || (selectedProjectId !== 'all' ? selectedProjectId : null);
                  navigate(activeId ? `/dashboard/project-details/${activeId}` : '/dashboard/settings');
                }}
                className="w-full flex items-center justify-between p-3.5 rounded-[7px] bg-[#38343B] hover:bg-[#433F46] border border-[#48444C] transition-all text-left group cursor-pointer"
              >
                <div className="flex items-center gap-3">
                  <Settings size={20} className="text-[#A4A2A8] shrink-0" />
                  <div>
                    <p className="text-[13px] font-semibold text-white">System settings</p>
                    <p className="text-[11px] text-[#A4A2A8]">Channels, switches and email logs</p>
                  </div>
                </div>
                <ChevronRight size={14} className="text-[#A4A2A8] group-hover:translate-x-0.5 transition-transform" />
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* BOTTOM ROW: Active Sprint & Awaiting Your Approval */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-3">
        {/* Left: Active Sprint Card (6 cols) */}
        <div className="lg:col-span-6 bg-white border border-[#E3E8F3] hover:border-[#2F4EB8] hover:ring-1 hover:ring-[#2F4EB8] rounded-[9px] p-4 sm:p-6 shadow-xs flex flex-col justify-between transition-all duration-150 min-w-0 overflow-hidden">
          <div>
            <div className="flex flex-col sm:flex-row sm:items-center justify-between pb-3 mb-3 border-b border-[#E3E8F3] gap-2.5 sm:gap-2">
              <div className="flex items-center justify-between sm:justify-start gap-2 min-w-0 sm:flex-1">
                <h3 className="text-[15px] sm:text-[16px] font-semibold text-[#2A262C] truncate min-w-0">
                  {resolvedSprint
                    ? `${resolvedSprint.name} · ${resolvedSprint.projectName || selectedProjectObj?.name || 'Active Sprint'}`
                    : (selectedProjectObj ? `No Active Sprint · ${selectedProjectObj.name}` : 'No Active Sprint')}
                </h3>
                {resolvedSprint && (
                  <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-[#EFF3FD] text-[#2F4EB8] shrink-0 border border-[#D1E7FC]">
                    ◐ Active
                  </span>
                )}
              </div>

              {/* Project Selector Dropdown */}
              <div className="w-full sm:w-auto sm:shrink-0 flex items-center gap-1.5 sm:ml-auto">
                <label className="text-[11px] font-medium text-[#69666D] hidden sm:inline">Project:</label>
                <select
                  value={selectedSprintProjectId}
                  onChange={(e) => setSelectedSprintProjectId(e.target.value)}
                  className="w-full sm:w-auto text-[11px] font-semibold bg-[#F8FAFE] text-[#2A262C] hover:bg-[#EFF3FD] border border-[#E3E8F3] focus:border-[#2F4EB8] rounded-[6px] px-2.5 py-1.5 sm:py-1 outline-none focus:outline-none focus-visible:outline-none focus:ring-1 focus:ring-[#2F4EB8] cursor-pointer sm:max-w-[190px] truncate transition-colors"
                  style={{ outline: 'none' }}
                  title="Filter Sprint by Project"
                >
                  <option value="all">Default Active ({stats?.activeSprint?.projectName || 'All'})</option>
                  {projects.map((p: any) => (
                    <option key={p.id} value={p.id}>
                      {p.name}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {sprintLoading ? (
              <div className="py-9 flex flex-col items-center justify-center text-center">
                <div className="w-5 h-5 border-2 border-[#2F4EB8] border-t-transparent rounded-full animate-spin mb-2"></div>
                <span className="text-[12px] text-[#69666D]">Loading sprint details...</span>
              </div>
            ) : resolvedSprint ? (
              <>
                <div className="flex flex-wrap items-center justify-between gap-1 text-[12px] text-[#69666D] mb-2">
                  <span>{resolvedSprint.dateRange || 'Current Sprint Period'}</span>
                  <span className="font-semibold text-[#2A262C]">
                    {resolvedSprint.progress || 0}% · {resolvedSprint.completedStoryPoints || 0} of {resolvedSprint.totalStoryPoints || 0} points
                  </span>
                </div>

                <div className="w-full h-2 bg-[#EFF3FD] rounded-full overflow-hidden mb-5">
                  <div
                    className="h-full bg-[#2F4EB8] rounded-full transition-all duration-700"
                    style={{ width: `${resolvedSprint.progress || 0}%` }}
                  />
                </div>

                <div className="grid grid-cols-3 sm:grid-cols-5 gap-3 sm:gap-2 text-center pt-3 border-t border-[#E3E8F3]">
                  <div>
                    <span className="text-[20px] font-medium tracking-[-0.5px] text-[#2A262C] block">
                      {resolvedSprint.todoTasks !== undefined ? resolvedSprint.todoTasks : 0}
                    </span>
                    <span className="text-[11px] font-normal text-[#69666D]">To do</span>
                  </div>
                  <div>
                    <span className="text-[20px] font-medium tracking-[-0.5px] text-[#2A262C] block">
                      {resolvedSprint.inProgressTasks !== undefined ? resolvedSprint.inProgressTasks : 0}
                    </span>
                    <span className="text-[11px] font-normal text-[#69666D]">In progress</span>
                  </div>
                  <div>
                    <span className="text-[20px] font-medium tracking-[-0.5px] text-[#2A262C] block">
                      {resolvedSprint.inReviewTasks !== undefined ? resolvedSprint.inReviewTasks : 0}
                    </span>
                    <span className="text-[11px] font-normal text-[#69666D]">In review</span>
                  </div>
                  <div>
                    <span className="text-[20px] font-medium tracking-[-0.5px] text-[#2A262C] block">
                      {resolvedSprint.uatTasks !== undefined ? resolvedSprint.uatTasks : 0}
                    </span>
                    <span className="text-[11px] font-normal text-[#69666D]">UAT</span>
                  </div>
                  <div>
                    <span className="text-[20px] font-medium tracking-[-0.5px] text-[#2A262C] block">
                      {resolvedSprint.doneTasks !== undefined ? resolvedSprint.doneTasks : 0}
                    </span>
                    <span className="text-[11px] font-normal text-[#69666D]">Done</span>
                  </div>
                </div>
              </>
            ) : (
              <div className="py-7 text-center">
                <p className="text-[13px] font-semibold text-[#2A262C] mb-1">
                  No active sprint running for {selectedProjectObj?.name || 'this project'}
                </p>
                <p className="text-[11px] text-[#69666D] mb-4">
                  This project may be a Kanban board or its sprint has not been started yet.
                </p>
                <Link
                  to="/dashboard/plans"
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-[6px] text-[12px] font-semibold bg-[#EFF3FD] text-[#2F4EB8] hover:bg-[#E3E8F3] transition-colors"
                >
                  Open Plans & Sprints <ChevronRight size={14} />
                </Link>
              </div>
            )}
          </div>
        </div>

        {/* Right: Awaiting your approval (Managers) OR My Submissions (Users) (6 cols) */}
        <div className="lg:col-span-6 bg-white border border-[#E3E8F3] hover:border-[#2F4EB8] hover:ring-1 hover:ring-[#2F4EB8] rounded-[9px] p-6 shadow-xs flex flex-col justify-between transition-all duration-150">
          <div>
            <div className="flex items-center justify-between pb-3 mb-3 border-b border-[#E3E8F3]">
              <h3 className="text-[16px] font-semibold text-[#2A262C]">
                {isManager ? 'Awaiting your approval' : 'My Submissions'}
              </h3>
              {isManager ? (
                <Link to="/dashboard/pm-review-queue" className="text-[12px] font-semibold text-[#2F4EB8] hover:underline">
                  Open PM Review Queue
                </Link>
              ) : (
                <Link to="/dashboard/my-submitted-tasks" className="text-[12px] font-semibold text-[#2F4EB8] hover:underline">
                  View My Submitted Tasks
                </Link>
              )}
            </div>

            <div className="space-y-3 max-h-[212px] overflow-y-auto pr-1.5 custom-scrollbar">
              {isManager ? (
                reviewQueueTasks.length > 0 ? (
                  reviewQueueTasks.map((task: any) => (
                    <div
                      key={task.id}
                      onClick={() => {
                        setActiveDetailTaskId(task.id);
                        setIsDetailModalOpen(true);
                      }}
                      className="flex items-center justify-between py-2 border-b border-[#E3E8F3] last:border-0 hover:bg-[#F8FAFE] px-2 rounded-[5px] cursor-pointer transition-colors"
                    >
                      <div className="flex items-center gap-3 min-w-0 pr-4">
                        <span className="text-[13px] font-bold text-[#2F4EB8] shrink-0">
                          {getTaskCode(task.id, task.project?.name, task.projectSequence)}
                        </span>
                        <span className="text-[13px] font-normal text-[#2A262C] truncate">{task.title}</span>
                      </div>
                      <div className="text-[12px] text-[#69666D] shrink-0 whitespace-nowrap">
                        {task.assignee?.name || 'Unassigned'} · {formatTaskTime(task.updatedAt || task.createdAt)}
                      </div>
                    </div>
                  ))
                ) : (
                  <div className="py-6 text-center text-[13px] text-[#69666D] flex flex-col items-center justify-center">
                    <CheckCircle2 size={24} className="text-[#027A48] mb-1.5 opacity-90" />
                    <span>All caught up! No tasks awaiting approval.</span>
                  </div>
                )
              ) : (
                userSubmittedTasks.length > 0 ? (
                  userSubmittedTasks.map((task: any) => (
                    <div
                      key={task.id}
                      onClick={() => {
                        setActiveDetailTaskId(task.id);
                        setIsDetailModalOpen(true);
                      }}
                      className="flex items-center justify-between py-2 border-b border-[#E3E8F3] last:border-0 hover:bg-[#F8FAFE] px-2 rounded-[5px] cursor-pointer transition-colors"
                    >
                      <div className="flex items-center gap-3 min-w-0 pr-3">
                        <span className="text-[13px] font-bold text-[#2F4EB8] shrink-0">
                          {getTaskCode(task.id, task.project?.name, task.projectSequence)}
                        </span>
                        <span className="text-[13px] font-normal text-[#2A262C] truncate">{task.title}</span>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        {getSubmissionStatusBadge(task.status)}
                        <span className="text-[11px] text-[#69666D] whitespace-nowrap">
                          {formatTaskTime(task.updatedAt || task.createdAt)}
                        </span>
                      </div>
                    </div>
                  ))
                ) : (
                  <div className="py-6 text-center text-[13px] text-[#69666D] flex flex-col items-center justify-center">
                    <ClipboardCheck size={24} className="text-[#2F4EB8] mb-1.5 opacity-90" />
                    <span className="font-medium text-[#2A262C]">No submitted tasks yet.</span>
                    <p className="text-[11px] text-[#69666D] mt-0.5">Tasks you submit for PM approval will appear here.</p>
                  </div>
                )
              )}
            </div>
          </div>
        </div>
      </div>

      {/* CREATE ISSUE MODAL */}
      {isCreateModalOpen && (
        <CreateIssueModal
          isOpen={isCreateModalOpen}
          onClose={() => setIsCreateModalOpen(false)}
          onSuccess={() => {
            setIsCreateModalOpen(false);
            fetchStats();
          }}
          projectId={projectId ? parseInt(projectId) : (selectedProjectId !== 'all' ? parseInt(selectedProjectId) : undefined)}
        />
      )}

      {/* TASK DETAIL MODAL FOR AWAITING APPROVAL TASKS */}
      {isDetailModalOpen && activeDetailTaskId && (
        <TaskDetailModal
          taskId={activeDetailTaskId}
          projectId={projectId ? parseInt(projectId) : (userSubmittedTasks.find(t => t.id === activeDetailTaskId)?.project?.id || reviewQueueTasks.find(t => t.id === activeDetailTaskId)?.project?.id || 1)}
          isOpen={isDetailModalOpen}
          onClose={() => {
            setIsDetailModalOpen(false);
            setActiveDetailTaskId(null);
          }}
          onUpdate={() => {
            fetchStats();
          }}
          onDelete={() => {
            setIsDetailModalOpen(false);
            setActiveDetailTaskId(null);
            fetchStats();
          }}
        />
      )}
    </div>
  );
};

export default Dashboard;
