import { useEffect, useState, useRef, useMemo } from 'react';
import { useParams, Link } from 'react-router-dom';
import {
  Plus,
  ChevronRight,
  ChevronLeft,
  ChevronDown,
  Search,
  Users,
  Zap,
  Bug,
  Bookmark,
  CheckSquare,
  X,
  List,
  Calendar as CalendarIcon
} from 'lucide-react';
import api from '../services/api';
import type { Task, Project, User, Sprint } from '../types';
import CreateIssueModal from '../components/CreateIssueModal';
import TaskDetailModal from '../components/TaskDetailModal';
import { getTaskCode } from '../services/projectUtils';
import { getAvatarStyle, getInitials } from '../services/avatarUtils';

const STATUS_COLORS: Record<string, string> = {
  'TODO': '#69666D',
  'TO DO': '#69666D',
  'BACKLOG': '#69666D',
  'IN PROGRESS': '#233D96',
  'IN REVIEW': '#3E60DA',
  'UAT': '#A9C3F2',
  'DONE': '#2A262C',
  'IN DEVELOPMENT': '#233D96',
  'IN DESIGN': '#3E60DA',
  'REJECTED': '#B42318'
};

const getTaskCalendarDate = (task: Task): Date => {
  const dateStr = task.createdAt || task.dueDate;
  if (!dateStr) return new Date();

  if (Array.isArray(dateStr)) {
    const [year, month, day] = dateStr;
    return new Date(year, month - 1, day);
  }

  if (typeof dateStr === 'string') {
    const match = dateStr.match(/^(\d{4})-(\d{2})-(\d{2})/);
    if (match) {
      const year = parseInt(match[1], 10);
      const month = parseInt(match[2], 10) - 1;
      const day = parseInt(match[3], 10);
      return new Date(year, month, day);
    }
    return new Date(dateStr);
  }

  return new Date(dateStr);
};

const parseDateString = (dateStr?: string): Date | null => {
  if (!dateStr) return null;
  const match = dateStr.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (match) {
    return new Date(parseInt(match[1], 10), parseInt(match[2], 10) - 1, parseInt(match[3], 10));
  }
  const d = new Date(dateStr);
  return isNaN(d.getTime()) ? null : d;
};

const getTaskBadgeStyle = (status?: string) => {
  const norm = (status || '').toUpperCase().replace(/_|\s/g, '');
  if (norm === 'DONE' || norm === 'COMPLETED') {
    return 'bg-[#2A262C] text-white hover:bg-[#2A262C]/90';
  }
  if (norm === 'INPROGRESS' || norm === 'INDEVELOPMENT') {
    return 'bg-[#D1E7FC] text-[#233D96] hover:bg-[#A9C3F2]';
  }
  if (norm === 'INREVIEW' || norm === 'INDESIGN') {
    return 'bg-white border border-[#3E60DA] text-[#3E60DA] hover:bg-[#EFF3FD]';
  }
  if (norm === 'UAT') {
    return 'bg-[#A9C3F2] text-[#2A262C] hover:bg-[#A9C3F2]/80';
  }
  return 'bg-[#F8FAFE] text-[#69666D] border border-[#E3E8F3] hover:bg-[#EFF3FD]';
};

const getAssigneeStyle = (assignee?: { id?: number; name?: string; role?: string } | null) => {
  return getAvatarStyle(assignee?.name, (assignee as any)?.role);
};

const renderIssueTypeIcon = (issueType?: string) => {
  if (issueType === 'BUG') return <Bug size={14} className="text-[#B42318] shrink-0" />;
  if (issueType === 'EPIC') return <Zap size={14} className="text-[#233D96] shrink-0" />;
  if (issueType === 'STORY') return <Bookmark size={14} className="text-[#5785E0] shrink-0" />;
  return <CheckSquare size={14} className="text-[#3E60DA] shrink-0" />;
};

const getPriorityBadgeColor = (priority?: string) => {
  if (priority === 'HIGH') return 'text-[#B42318] bg-[#B42318]/10';
  if (priority === 'LOW') return 'text-[#69666D] bg-[#69666D]/10';
  return 'text-[#3E60DA] bg-[#3E60DA]/10';
};

const RoadmapPage = () => {
  const { id } = useParams();
  const [project, setProject] = useState<Project | null>(null);
  const [tasks, setTasks] = useState<Task[]>([]);
  const [sprints, setSprints] = useState<Sprint[]>([]);
  const [loading, setLoading] = useState(true);
  const [users, setUsers] = useState<User[]>([]);

  // Modals
  const [isDetailModalOpen, setIsDetailModalOpen] = useState(false);
  const [isCreateModalOpen, setIsCreateModalOpen] = useState(false);
  const [activeTaskId, setActiveTaskId] = useState<number | null>(null);
  const [createType, setCreateType] = useState<'EPIC' | 'TASK'>('TASK');
  const [createParentId, setCreateParentId] = useState<number | null>(null);

  // Calendar State
  const [currentDate, setCurrentDate] = useState(new Date());
  const [showCalendar, setShowCalendar] = useState(true);
  const [selectedDate, setSelectedDate] = useState<Date | null>(null);
  const [showMonthPicker, setShowMonthPicker] = useState(false);

  // Filter State
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [assigneeFilter, setAssigneeFilter] = useState('ALL');

  const filteredTasks = useMemo(() => {
    return tasks.filter(task => {
      const matchesSearch =
        task.title.toLowerCase().includes(searchQuery.toLowerCase()) ||
        task.id.toString().includes(searchQuery);

      const normalizedTaskStatus = (task.status || 'TODO').toUpperCase().replace(/_|\s/g, '');
      const normalizedFilterStatus = statusFilter.toUpperCase().replace(/_|\s/g, '');
      const matchesStatus = statusFilter === 'ALL' || normalizedTaskStatus === normalizedFilterStatus;

      const matchesAssignee = assigneeFilter === 'ALL' || task.assignee?.id.toString() === assigneeFilter;

      const d = getTaskCalendarDate(task);
      const matchesMonth =
        d.getMonth() === currentDate.getMonth() &&
        d.getFullYear() === currentDate.getFullYear();

      return matchesSearch && matchesStatus && matchesAssignee && matchesMonth;
    });
  }, [tasks, searchQuery, statusFilter, assigneeFilter, currentDate]);

  const months = [
    'January', 'February', 'March', 'April', 'May', 'June',
    'July', 'August', 'September', 'October', 'November', 'December'
  ];

  const getDaysInMonth = (year: number, month: number) => new Date(year, month + 1, 0).getDate();
  const getFirstDayOfMonth = (year: number, month: number) => {
    // Return Monday = 0, Tuesday = 1, ..., Sunday = 6
    const day = new Date(year, month, 1).getDay();
    return (day + 6) % 7;
  };

  const prevMonth = () => setCurrentDate(new Date(currentDate.getFullYear(), currentDate.getMonth() - 1, 1));
  const nextMonth = () => setCurrentDate(new Date(currentDate.getFullYear(), currentDate.getMonth() + 1, 1));
  const goToToday = () => setCurrentDate(new Date());

  useEffect(() => {
    fetchData();
  }, [id]);

  const fetchData = async () => {
    try {
      const [projRes, taskRes, usersRes, sprintRes] = await Promise.all([
        api.get(`/projects/${id}`),
        api.get(`/tasks?projectId=${id}`),
        api.get(`/auth/users?projectId=${id}`),
        api.get(`/projects/${id}/sprints`).catch(() => ({ data: [] }))
      ]);
      setProject(projRes.data);
      const rawTasks = Array.isArray(taskRes.data) ? taskRes.data : [];
      const validTasks = rawTasks.filter((t: any) => {
        const upper = (t.status || '').trim().toUpperCase();
        return (
          upper !== 'PENDING PM REVIEW' &&
          upper !== 'AWAITING CLARIFICATION' &&
          upper !== 'REJECTED' &&
          upper !== 'APPROVED AWAITING ASSIGNMENT' &&
          !upper.includes('AWAITING ASSIGNMENT')
        );
      });
      setTasks(validTasks);
      setUsers(Array.isArray(usersRes.data) ? usersRes.data : []);
      setSprints(Array.isArray(sprintRes.data) ? sprintRes.data : []);
    } catch (error) {
      console.error('Error fetching roadmap data', error);
    } finally {
      setLoading(false);
    }
  };

  const openDetail = (taskId: number) => {
    setActiveTaskId(taskId);
    setIsDetailModalOpen(true);
  };

  const generateCalendarDays = () => {
    const year = currentDate.getFullYear();
    const month = currentDate.getMonth();
    const firstDay = getFirstDayOfMonth(year, month);
    const daysInMonth = getDaysInMonth(year, month);
    const daysInPrevMonth = getDaysInMonth(year, month - 1);

    const days = [];

    // Previous month padding (Monday-first)
    for (let i = 0; i < firstDay; i++) {
      days.push({
        date: new Date(year, month - 1, daysInPrevMonth - firstDay + i + 1),
        isCurrentMonth: false
      });
    }

    // Current month
    for (let i = 1; i <= daysInMonth; i++) {
      days.push({
        date: new Date(year, month, i),
        isCurrentMonth: true
      });
    }

    // Next month padding to complete grid (multiples of 7)
    const totalCells = days.length > 35 ? 42 : 35;
    const paddingEnd = totalCells - days.length;

    for (let i = 1; i <= paddingEnd; i++) {
      days.push({
        date: new Date(year, month + 1, i),
        isCurrentMonth: false
      });
    }

    return days;
  };

  const calendarDays = generateCalendarDays();

  if (loading) {
    return (
      <div className="flex items-center justify-center min-h-screen bg-white">
        <div className="w-10 h-10 border-4 border-[#3E60DA] border-t-transparent rounded-full animate-spin" />
      </div>
    );
  }

  return (
    <div className="w-full p-[16px] md:p-8 max-w-[1600px] mx-auto animate-in fade-in duration-300 font-sans flex flex-col min-h-full md:h-full bg-white md:overflow-y-auto custom-scrollbar">
      {/* Top Header matching Image 2 */}
      <div className="flex flex-col md:flex-row md:items-start justify-between gap-4 mb-4">
        <div className="min-w-0">
          {/* Breadcrumb matching Image 2 */}
          <div className="flex items-center gap-2 text-xs text-[#69666D] mb-2 font-medium flex-wrap">
            <Link to={`/dashboard/project-details/${id}`} className="hover:text-[#3E60DA] transition-colors truncate max-w-[180px] sm:max-w-none">
              {project?.name || 'Atlas Mobile App'}
            </Link>
            <span>/</span>
            <span className="font-semibold text-[#2A262C]">Roadmap</span>
          </div>

          {/* Eyebrow: 11 / 700 / +1.4 */}
          <div className="eyebrow-label mb-1.5">
            <span className="eyebrow-square" />
            <span>ROADMAP</span>
          </div>

          {/* Page Title: 32 / 500 / -1.2 */}
          <h1 className="page-title">
            See what lands <span className="text-[#3E60DA]">and when.</span>
          </h1>
        </div>

        {/* Action Button: + Create Task */}
        <button
          type="button"
          onClick={() => {
            setCreateType('TASK');
            setCreateParentId(null);
            setIsCreateModalOpen(true);
          }}
          className="flex items-center gap-1.5 px-3.5 py-2 bg-[#2F4EB8] text-white rounded-[5px] text-xs font-semibold hover:bg-[#233D96] transition-colors shadow-2xs cursor-pointer active:scale-95 shrink-0 self-start"
        >
          <Plus size={14} /> <span>Create Task</span>
        </button>
      </div>

      {/* Second Row: Toolbar matching Image 2 */}
      <div className="flex flex-col gap-2.5 py-3 border-y border-[#E3E8F3] mb-4 bg-white">
        {/* Top line: Search, Status dropdown, Assignee dropdown (Left) & View Switcher, Month Navigator (Right) */}
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3">
          {/* Left: Search box, All Statuses dropdown, All Assignees dropdown */}
          <div className="flex flex-col sm:flex-row sm:flex-wrap sm:items-center gap-2.5 w-full lg:w-auto">
            {/* Search box */}
            <div className="relative w-full sm:w-60">
              <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-[#69666D]" />
              <input
                type="text"
                placeholder="Search roadmap..."
                className="w-full bg-[#F8FAFE] border border-[#E3E8F3] rounded-[6px] pl-9 pr-3 py-1.5 text-xs outline-none focus:bg-white focus:border-[#3E60DA] text-[#2A262C] transition-colors placeholder:text-[#69666D]"
                value={searchQuery}
                onChange={e => setSearchQuery(e.target.value)}
              />
            </div>

            <div className="grid grid-cols-2 sm:flex sm:items-center gap-2.5 w-full sm:w-auto">
              {/* Status dropdown */}
              <div className="relative min-w-0">
                <select
                  className="w-full sm:w-auto appearance-none bg-white border border-[#E3E8F3] hover:border-[#3E60DA] rounded-[6px] pl-3 pr-7 py-1.5 text-xs font-medium text-[#2A262C] outline-none transition-colors cursor-pointer"
                  value={statusFilter}
                  onChange={e => setStatusFilter(e.target.value)}
                >
                  <option value="ALL">All Statuses</option>
                  <option value="TODO">To Do</option>
                  <option value="IN_PROGRESS">In Progress</option>
                  <option value="IN_REVIEW">In Review</option>
                  <option value="UAT">UAT</option>
                  <option value="DONE">Done</option>
                </select>
                <ChevronDown size={13} className="absolute right-2 top-1/2 -translate-y-1/2 text-[#69666D] pointer-events-none" />
              </div>

              {/* Assignee filter dropdown */}
              <div className="relative min-w-0">
                <select
                  className="w-full sm:w-auto appearance-none bg-white border border-[#E3E8F3] hover:border-[#3E60DA] rounded-[6px] pl-3 pr-7 py-1.5 text-xs font-medium text-[#2A262C] outline-none transition-colors cursor-pointer"
                  value={assigneeFilter}
                  onChange={e => setAssigneeFilter(e.target.value)}
                >
                  <option value="ALL">All Assignees</option>
                  {users.map(u => (
                    <option key={u.id} value={u.id}>
                      {u.name}
                    </option>
                  ))}
                </select>
                <ChevronDown size={13} className="absolute right-2 top-1/2 -translate-y-1/2 text-[#69666D] pointer-events-none" />
              </div>
            </div>
          </div>

          {/* Right: List View | Calendar View & < Month Year > Navigator */}
          <div className="flex flex-col sm:flex-row sm:items-center gap-2.5 w-full lg:w-auto">
            {/* View Switcher matching Image 2: List View | Calendar View */}
            <div className="grid grid-cols-2 sm:flex items-center border border-[#E3E8F3] rounded-[6px] p-0.5 bg-[#F8FAFE] shadow-2xs w-full sm:w-auto">
              <button
                type="button"
                onClick={() => setShowCalendar(false)}
                className={`px-3 py-1.5 sm:py-1 rounded-[4px] text-xs font-medium transition-all cursor-pointer whitespace-nowrap text-center ${
                  !showCalendar
                    ? 'bg-white text-[#2A262C] shadow-xs border border-[#E3E8F3] font-semibold'
                    : 'text-[#69666D] hover:text-[#2A262C]'
                }`}
              >
                List View
              </button>
              <button
                type="button"
                onClick={() => {
                  setShowCalendar(true);
                  setSelectedDate(null);
                }}
                className={`px-3 py-1.5 sm:py-1 rounded-[4px] text-xs font-medium transition-all cursor-pointer whitespace-nowrap text-center ${
                  showCalendar
                    ? 'bg-white text-[#2A262C] shadow-xs border border-[#E3E8F3] font-semibold'
                    : 'text-[#69666D] hover:text-[#2A262C]'
                }`}
              >
                Calendar View
              </button>
            </div>

            {/* Integrated Month Navigator Pill matching Image 2: < November 2026 ⌄ > */}
            <div className="flex items-center justify-between sm:justify-start border border-[#E3E8F3] rounded-[6px] bg-white shadow-2xs w-full sm:w-auto">
              <button
                type="button"
                onClick={prevMonth}
                className="px-2.5 sm:px-2 py-1.5 text-[#69666D] hover:text-[#2A262C] hover:bg-[#F8FAFE] rounded-l-[5px] transition-colors cursor-pointer shrink-0"
                title="Previous month"
              >
                <ChevronLeft size={14} />
              </button>

              <div className="relative">
                <button
                  type="button"
                  onClick={() => setShowMonthPicker(!showMonthPicker)}
                  className="px-2.5 py-1 text-xs font-semibold text-[#2A262C] hover:text-[#3E60DA] transition-colors cursor-pointer flex items-center gap-1.5 select-none whitespace-nowrap"
                >
                  <span>{months[currentDate.getMonth()]} {currentDate.getFullYear()}</span>
                  <ChevronDown size={13} className="text-[#69666D]" />
                </button>

                {/* Month Picker Dropdown */}
                {showMonthPicker && (
                  <>
                    <div className="fixed inset-0 z-40" onClick={() => setShowMonthPicker(false)} />
                    <div className="absolute top-full left-1/2 -translate-x-1/2 sm:left-auto sm:right-0 sm:translate-x-0 mt-2 bg-white border border-[#E3E8F3] rounded-[9px] shadow-xl p-3 z-50 w-64">
                      <div className="grid grid-cols-3 gap-1.5">
                        {months.map((m, idx) => (
                          <button
                            key={m}
                            type="button"
                            onClick={() => {
                              const newDate = new Date(currentDate);
                              newDate.setMonth(idx);
                              setCurrentDate(newDate);
                              setShowMonthPicker(false);
                            }}
                            className={`px-2 py-1.5 text-xs font-semibold rounded-[5px] transition-colors ${
                              currentDate.getMonth() === idx
                                ? 'bg-[#3E60DA] text-white'
                                : 'text-[#2A262C] hover:bg-[#EFF3FD]'
                            }`}
                          >
                            {m.substring(0, 3)}
                          </button>
                        ))}
                      </div>
                      <div className="flex justify-between items-center mt-3 pt-2 border-t border-[#E3E8F3]">
                        <button
                          type="button"
                          onClick={() => {
                            const newDate = new Date(currentDate);
                            newDate.setFullYear(currentDate.getFullYear() - 1);
                            setCurrentDate(newDate);
                          }}
                          className="p-1 hover:bg-[#EFF3FD] rounded-[5px] text-[#69666D]"
                        >
                          <ChevronLeft size={14} />
                        </button>
                        <span className="text-xs font-bold text-[#2A262C]">{currentDate.getFullYear()}</span>
                        <button
                          type="button"
                          onClick={() => {
                            const newDate = new Date(currentDate);
                            newDate.setFullYear(currentDate.getFullYear() + 1);
                            setCurrentDate(newDate);
                          }}
                          className="p-1 hover:bg-[#EFF3FD] rounded-[5px] text-[#69666D]"
                        >
                          <ChevronRight size={14} />
                        </button>
                      </div>
                    </div>
                  </>
                )}
              </div>

              <button
                type="button"
                onClick={nextMonth}
                className="px-2 py-1.5 text-[#69666D] hover:text-[#2A262C] hover:bg-[#F8FAFE] rounded-r-[5px] transition-colors cursor-pointer"
                title="Next month"
              >
                <ChevronRight size={14} />
              </button>
            </div>
          </div>
        </div>

        {/* Bottom line: Status filter pills matching exact original colors & design */}
        <div className="flex flex-wrap items-center gap-2 text-xs font-semibold select-none pt-1">
          <span className="text-xs text-[#69666D] font-medium mr-1">Show</span>

          {/* To Do */}
          <button
            type="button"
            onClick={() => setStatusFilter(statusFilter === 'TODO' ? 'ALL' : 'TODO')}
            className={`inline-flex items-center gap-1.5 text-xs font-semibold px-2.5 py-1 rounded-[5px] transition-all cursor-pointer bg-[#F8FAFE] text-[#2A262C] border border-[#E3E8F3] ${
              statusFilter === 'TODO'
                ? 'ring-2 ring-[#3E60DA] shadow-xs'
                : statusFilter !== 'ALL'
                ? 'opacity-35 hover:opacity-80'
                : 'hover:brightness-95'
            }`}
          >
            <svg className="w-3.5 h-3.5 shrink-0" viewBox="0 0 16 16" fill="none">
              <circle cx="8" cy="8" r="6" stroke="#2A262C" strokeWidth="1.8" />
            </svg>
            <span>To Do</span>
          </button>

          {/* In Progress */}
          <button
            type="button"
            onClick={() => setStatusFilter(statusFilter === 'IN_PROGRESS' ? 'ALL' : 'IN_PROGRESS')}
            className={`inline-flex items-center gap-1.5 text-xs font-semibold px-2.5 py-1 rounded-[5px] transition-all cursor-pointer bg-[#EFF3FD] text-[#233D96] border border-[#D1E7FC] ${
              statusFilter === 'IN_PROGRESS'
                ? 'ring-2 ring-[#3E60DA] shadow-xs'
                : statusFilter !== 'ALL'
                ? 'opacity-35 hover:opacity-80'
                : 'hover:brightness-95'
            }`}
          >
            <svg className="w-3.5 h-3.5 shrink-0" viewBox="0 0 16 16" fill="none">
              <circle cx="8" cy="8" r="6" stroke="#233D96" strokeWidth="1.8" />
              <path d="M8 2 A6 6 0 0 0 8 14 Z" fill="#233D96" />
            </svg>
            <span>In Progress</span>
          </button>

          {/* In Review */}
          <button
            type="button"
            onClick={() => setStatusFilter(statusFilter === 'IN_REVIEW' ? 'ALL' : 'IN_REVIEW')}
            className={`inline-flex items-center gap-1.5 text-xs font-semibold px-2.5 py-1 rounded-[5px] transition-all cursor-pointer bg-[#D1E7FC] text-[#233D96] border border-[#A9C3F2] ${
              statusFilter === 'IN_REVIEW'
                ? 'ring-2 ring-[#3E60DA] shadow-xs'
                : statusFilter !== 'ALL'
                ? 'opacity-35 hover:opacity-80'
                : 'hover:brightness-95'
            }`}
          >
            <svg className="w-3.5 h-3.5 shrink-0" viewBox="0 0 16 16" fill="none">
              <circle cx="8" cy="8" r="6.2" stroke="#233D96" strokeWidth="2.2" />
              <circle cx="8" cy="8" r="2.2" fill="#233D96" />
            </svg>
            <span>In Review</span>
          </button>

          {/* UAT */}
          <button
            type="button"
            onClick={() => setStatusFilter(statusFilter === 'UAT' ? 'ALL' : 'UAT')}
            className={`inline-flex items-center gap-1.5 text-xs font-semibold px-2.5 py-1 rounded-[5px] transition-all cursor-pointer bg-[#A9C3F2] text-[#2A262C] border border-[#3E60DA]/30 ${
              statusFilter === 'UAT'
                ? 'ring-2 ring-[#3E60DA] shadow-xs'
                : statusFilter !== 'ALL'
                ? 'opacity-35 hover:opacity-80'
                : 'hover:brightness-95'
            }`}
          >
            <svg className="w-3.5 h-3.5 shrink-0" viewBox="0 0 16 16" fill="none">
              <path d="M8 2 L14 8 L8 14 L2 8 Z" fill="#2A262C" />
            </svg>
            <span>UAT</span>
          </button>

          {/* Done */}
          <button
            type="button"
            onClick={() => setStatusFilter(statusFilter === 'DONE' ? 'ALL' : 'DONE')}
            className={`inline-flex items-center gap-1.5 text-xs font-semibold px-2.5 py-1 rounded-[5px] transition-all cursor-pointer bg-[#2A262C] text-white shadow-2xs ${
              statusFilter === 'DONE'
                ? 'ring-2 ring-[#3E60DA] shadow-xs'
                : statusFilter !== 'ALL'
                ? 'opacity-35 hover:opacity-80'
                : 'hover:brightness-95'
            }`}
          >
            <span className="w-2.5 h-2.5 rounded-full bg-white shrink-0" />
            <span>Done</span>
          </button>
        </div>
      </div>

      {/* Main Content Area */}
      <div className="flex flex-col md:flex-1 md:min-h-0 bg-white">
        {showCalendar ? (
          /* Calendar Grid matching Image 2 */
          <div className="border border-[#E3E8F3] rounded-[9px] overflow-hidden shadow-2xs flex flex-col md:flex-1 md:min-h-0">
            {/* Days of Week Header (MON to SUN) */}
            <div className="grid grid-cols-7 border-b border-[#E3E8F3] bg-white text-center py-2 sm:py-2.5 shrink-0">
              {['MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT', 'SUN'].map(day => (
                <div key={day} className="text-[10px] sm:text-[11px] font-bold text-[#69666D] uppercase tracking-[0.4px] sm:tracking-[1.2px]">
                  {day}
                </div>
              ))}
            </div>

            {/* Calendar Cells Grid */}
            <div className="grid grid-cols-7 flex-1 auto-rows-[minmax(72px,auto)] sm:auto-rows-[minmax(125px,auto)] divide-x divide-y divide-[#E3E8F3] bg-white md:overflow-y-auto custom-scrollbar">
              {calendarDays.map((dayObj, i) => {
                const dayTasks = filteredTasks.filter(t => {
                  const d = getTaskCalendarDate(t);
                  return (
                    d.getDate() === dayObj.date.getDate() &&
                    d.getMonth() === dayObj.date.getMonth() &&
                    d.getFullYear() === dayObj.date.getFullYear()
                  );
                });

                // Match sprint starts and ends
                const sprintStarts = sprints.filter(s => {
                  const d = parseDateString(s.startDate);
                  return (
                    d &&
                    d.getDate() === dayObj.date.getDate() &&
                    d.getMonth() === dayObj.date.getMonth() &&
                    d.getFullYear() === dayObj.date.getFullYear()
                  );
                });

                const sprintEnds = sprints.filter(s => {
                  const d = parseDateString(s.endDate);
                  return (
                    d &&
                    d.getDate() === dayObj.date.getDate() &&
                    d.getMonth() === dayObj.date.getMonth() &&
                    d.getFullYear() === dayObj.date.getFullYear()
                  );
                });

                const isToday = new Date().toDateString() === dayObj.date.toDateString();

                return (
                  <div
                    key={i}
                    onClick={() => setSelectedDate(dayObj.date)}
                    className={`p-1 sm:p-2 min-h-[72px] sm:min-h-[125px] min-w-0 overflow-hidden flex flex-col justify-start transition-colors cursor-pointer ${
                      dayObj.isCurrentMonth ? 'bg-white hover:bg-[#F8FAFE]' : 'bg-[#F8FAFE]/60 hover:bg-[#F8FAFE]'
                    }`}
                  >
                    {/* Top Row: Date Number */}
                    <div className="flex items-center justify-between mb-1 sm:mb-1.5 shrink-0">
                      {isToday ? (
                        <div className="w-5 h-5 sm:w-6 sm:h-6 rounded-full bg-[#3E60DA] text-white flex items-center justify-center text-[11px] sm:text-xs font-bold shadow-xs">
                          {dayObj.date.getDate()}
                        </div>
                      ) : (
                        <span
                          className={`text-[11px] sm:text-xs font-bold ${
                            dayObj.isCurrentMonth ? 'text-[#2A262C]' : 'text-[#69666D]/50'
                          }`}
                        >
                          {dayObj.date.getDate()}
                        </span>
                      )}
                    </div>

                    {/* Mobile Compact Indicators */}
                    {(dayTasks.length > 0 || sprintStarts.length > 0 || sprintEnds.length > 0) && (
                      <div className="sm:hidden flex flex-col gap-1 mt-0.5 min-w-0">
                        {sprintStarts.length > 0 && (
                          <div className="w-full px-1 py-0.5 rounded-[3px] text-[9px] font-bold text-white bg-[#233D96] text-center leading-none truncate">
                            Start
                          </div>
                        )}
                        {dayTasks.length > 0 && (
                          <div className="px-1 py-1 rounded-[4px] bg-[#EFF3FD] border border-[#D1E7FC] flex items-center justify-center gap-1 min-w-0">
                            <span
                              className="w-1.5 h-1.5 rounded-full shrink-0"
                              style={{ backgroundColor: STATUS_COLORS[(dayTasks[0].status || 'TODO').toUpperCase()] || '#3E60DA' }}
                            />
                            <span className="text-[10px] font-bold text-[#233D96] leading-none">
                              {dayTasks.length}
                            </span>
                          </div>
                        )}
                        {sprintEnds.length > 0 && (
                          <div className="w-full px-1 py-0.5 rounded-[3px] text-[9px] font-bold text-white bg-[#233D96] text-center leading-none truncate">
                            End
                          </div>
                        )}
                      </div>
                    )}

                    {/* Sprints & Tasks inside date cell (Desktop / Tablet) */}
                    <div className="hidden sm:block flex-1 overflow-y-auto custom-scrollbar-hide space-y-1">
                      {/* Sprint Start Bars matching Image 2 */}
                      {sprintStarts.map(s => (
                        <div
                          key={`sprint-start-${s.id}`}
                          className="px-2 py-0.5 rounded-[4px] text-[11px] font-bold text-white bg-[#233D96] flex items-center gap-1.5 shadow-2xs truncate"
                          title={`${s.name} starts`}
                        >
                          <span className="truncate">{s.name} starts</span>
                        </div>
                      ))}

                      {/* Tasks on this date: show top task and +X More link matching Image 1 */}
                      {dayTasks.slice(0, 1).map(task => {
                        const badgeStyle = getTaskBadgeStyle(task.status);
                        const code = getTaskCode(task.id, task.project?.name || project?.name, task.projectSequence);

                        return (
                          <div
                            key={task.id}
                            onClick={e => {
                              e.stopPropagation();
                              setSelectedDate(dayObj.date);
                            }}
                            className={`px-2 py-0.5 rounded-[4px] text-[11px] font-semibold flex items-center gap-1.5 cursor-pointer transition-all truncate shadow-2xs hover:brightness-95 ${badgeStyle}`}
                            title={`${code}: ${task.title}`}
                          >
                            <span className="font-bold shrink-0">{code}</span>
                            <span className="truncate font-medium">{task.title}</span>
                          </div>
                        );
                      })}

                      {/* +X More button matching Image 1 */}
                      {dayTasks.length > 1 && (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            setSelectedDate(dayObj.date);
                          }}
                          className="text-[11px] font-bold text-[#3E60DA] hover:underline text-center w-full pt-0.5 cursor-pointer block"
                        >
                          +{dayTasks.length - 1} More
                        </button>
                      )}

                      {/* Sprint End Bars matching Image 2 */}
                      {sprintEnds.map(s => (
                        <div
                          key={`sprint-end-${s.id}`}
                          className="px-2 py-0.5 rounded-[4px] text-[11px] font-bold text-white bg-[#233D96] flex items-center gap-1.5 shadow-2xs truncate"
                          title={`${s.name} ends`}
                        >
                          <span className="truncate">{s.name} ends</span>
                        </div>
                      ))}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        ) : (
          /* List View */
          <div className="border border-[#E3E8F3] rounded-[9px] overflow-hidden shadow-2xs bg-white shrink-0">
            {/* Mobile Card List */}
            <div className="md:hidden divide-y divide-[#E3E8F3]">
              {filteredTasks.length > 0 ? (
                filteredTasks.map(task => {
                  const d = getTaskCalendarDate(task);
                  const code = getTaskCode(task.id, task.project?.name || project?.name, task.projectSequence);
                  const priorityColor = getPriorityBadgeColor(task.priority);

                  return (
                    <div
                      key={task.id}
                      onClick={() => openDetail(task.id)}
                      className="p-[14px] hover:bg-[#F8FAFE] transition-colors cursor-pointer space-y-2"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2 min-w-0">
                          {renderIssueTypeIcon(task.issueType)}
                          <span className="text-xs font-bold text-[#3E60DA] shrink-0">{code}</span>
                          <span className="text-[11px] font-semibold text-[#69666D] truncate">
                            {task.issueType || 'Task'}
                          </span>
                        </div>
                        <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase shrink-0 ${priorityColor}`}>
                          {task.priority || 'MEDIUM'}
                        </span>
                      </div>

                      <div className="text-[13px] font-medium text-[#2A262C] leading-snug line-clamp-2 [overflow-wrap:anywhere]">
                        {task.title}
                      </div>

                      <div className="flex items-center justify-between gap-2 pt-0.5">
                        <div className="flex items-center gap-2 min-w-0">
                          {task.assignee ? (
                            <div
                              className={`w-6 h-6 rounded-full ${getAssigneeStyle(task.assignee)} flex items-center justify-center text-[10px] font-bold uppercase shadow-2xs shrink-0`}
                              title={task.assignee.name}
                            >
                              {getInitials(task.assignee.name)}
                            </div>
                          ) : (
                            <div className="w-6 h-6 rounded-full border border-dashed border-[#E3E8F3] flex items-center justify-center text-[#69666D] shrink-0">
                              <Users size={11} />
                            </div>
                          )}
                          <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold truncate ${getTaskBadgeStyle(task.status)}`}>
                            {task.status || 'To Do'}
                          </span>
                        </div>
                        <span className="text-[11px] text-[#69666D] font-medium shrink-0">
                          {d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })}
                        </span>
                      </div>
                    </div>
                  );
                })
              ) : (
                <div className="py-12 px-4 text-center text-xs text-[#69666D]">
                  No deliverables match your search or filters.
                </div>
              )}
            </div>

            {/* Desktop Table */}
            <div className="hidden md:block">
              <div className="sticky top-0 z-10 bg-[#F8FAFE] h-10 flex items-center px-6 border-b border-[#E3E8F3] text-[10px] font-bold text-[#69666D] uppercase tracking-wider shrink-0">
                <div className="w-24">Code</div>
                <div className="w-32">Type</div>
                <div className="flex-1">Summary</div>
                <div className="w-28 text-center">Priority</div>
                <div className="w-32 text-center">Assignee</div>
                <div className="w-28 text-center">Status</div>
                <div className="w-32 text-right">Target Date</div>
              </div>

              <div className="divide-y divide-[#E3E8F3]">
                {filteredTasks.length > 0 ? (
                  filteredTasks.map(task => {
                    const d = getTaskCalendarDate(task);
                    const code = getTaskCode(task.id, task.project?.name || project?.name, task.projectSequence);
                    const priorityColor = getPriorityBadgeColor(task.priority);

                    return (
                      <div
                        key={task.id}
                        onClick={() => openDetail(task.id)}
                        className="h-14 flex items-center px-6 hover:bg-[#F8FAFE] transition-colors cursor-pointer text-xs"
                      >
                        <div className="w-24 font-bold text-[#3E60DA] shrink-0">{code}</div>
                        <div className="w-32 flex items-center gap-2 text-[#69666D] shrink-0">
                          {renderIssueTypeIcon(task.issueType)}
                          <span className="font-semibold text-[#2A262C]">{task.issueType || 'Task'}</span>
                        </div>
                        <div className="flex-1 font-medium text-[#2A262C] truncate pr-4">{task.title}</div>
                        <div className="w-28 text-center shrink-0">
                          <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase ${priorityColor}`}>
                            {task.priority || 'MEDIUM'}
                          </span>
                        </div>
                        <div className="w-32 flex justify-center shrink-0">
                          {task.assignee ? (
                            <div
                              className={`w-6 h-6 rounded-full ${getAssigneeStyle(task.assignee)} flex items-center justify-center text-[10px] font-bold uppercase shadow-2xs`}
                              title={task.assignee.name}
                            >
                              {getInitials(task.assignee.name)}
                            </div>
                          ) : (
                            <div className="w-6 h-6 rounded-full border border-dashed border-[#E3E8F3] flex items-center justify-center text-[#69666D]">
                              <Users size={11} />
                            </div>
                          )}
                        </div>
                        <div className="w-28 text-center shrink-0">
                          <span
                            className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold ${getTaskBadgeStyle(
                              task.status
                            )}`}
                          >
                            {task.status || 'To Do'}
                          </span>
                        </div>
                        <div className="w-32 text-right text-[#69666D] shrink-0 font-medium">
                          {d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })}
                        </div>
                      </div>
                    );
                  })
                ) : (
                  <div className="py-12 text-center text-xs text-[#69666D]">
                    No deliverables match your search or filters.
                  </div>
                )}
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Selected Date Tasks Modal for +X More */}
      {selectedDate && (
        <div className="fixed inset-0 z-[2500] flex items-center justify-center bg-black/40 backdrop-blur-xs p-[12px] sm:p-4 animate-in fade-in duration-150">
          <div className="bg-white rounded-[11px] shadow-2xl border border-[#E3E8F3] max-w-lg w-full max-h-[85dvh] sm:max-h-[80vh] flex flex-col overflow-hidden">
            {/* Header */}
            <div className="px-[16px] sm:px-6 py-[14px] sm:py-4 border-b border-[#E3E8F3] flex items-center justify-between gap-2 bg-white">
              <div className="min-w-0">
                <div className="text-[11px] font-bold text-[#69666D] uppercase tracking-[1.2px]">
                  Scheduled Deliverables
                </div>
                <h3 className="text-base font-semibold text-[#2A262C] mt-0.5 truncate">
                  {selectedDate.toLocaleDateString('en-GB', {
                    weekday: 'short',
                    day: 'numeric',
                    month: 'short',
                    year: 'numeric'
                  })}
                </h3>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <span className="bg-[#EFF3FD] text-[#3E60DA] text-xs font-bold px-2.5 py-0.5 rounded-[4px] border border-[#D1E7FC]">
                  {filteredTasks.filter(t => {
                    const d = getTaskCalendarDate(t);
                    return (
                      d.getDate() === selectedDate.getDate() &&
                      d.getMonth() === selectedDate.getMonth() &&
                      d.getFullYear() === selectedDate.getFullYear()
                    );
                  }).length} Tasks
                </span>
                <button
                  type="button"
                  onClick={() => setSelectedDate(null)}
                  className="text-[#69666D] hover:text-[#2A262C] p-1 rounded-[5px] hover:bg-[#EFF3FD] transition-colors cursor-pointer"
                >
                  <X size={18} />
                </button>
              </div>
            </div>

            {/* Task List */}
            <div className="p-[12px] sm:p-4 overflow-y-auto custom-scrollbar divide-y divide-[#E3E8F3] flex-1">
              {filteredTasks
                .filter(t => {
                  const d = getTaskCalendarDate(t);
                  return (
                    d.getDate() === selectedDate.getDate() &&
                    d.getMonth() === selectedDate.getMonth() &&
                    d.getFullYear() === selectedDate.getFullYear()
                  );
                })
                .map(task => {
                  const badgeStyle = getTaskBadgeStyle(task.status);
                  const code = getTaskCode(task.id, task.project?.name || project?.name, task.projectSequence);
                  return (
                    <div
                      key={task.id}
                      onClick={() => {
                        openDetail(task.id);
                      }}
                      className="py-3 px-2.5 sm:px-3 flex items-center justify-between gap-2 hover:bg-[#F8FAFE] rounded-[5px] transition-colors cursor-pointer group"
                    >
                      <div className="flex items-center gap-2.5 min-w-0 pr-3">
                        <span className="text-xs font-bold text-[#3E60DA] shrink-0 group-hover:underline">
                          {code}
                        </span>
                        <span className="text-xs font-medium text-[#2A262C] truncate">
                          {task.title}
                        </span>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        {task.assignee && (
                          <div
                            className={`w-5 h-5 rounded-full ${getAssigneeStyle(task.assignee)} flex items-center justify-center text-[9px] font-bold uppercase shadow-2xs`}
                            title={task.assignee.name}
                          >
                            {getInitials(task.assignee.name)}
                          </div>
                        )}
                        <span className={`px-2 py-0.5 rounded-[4px] text-[10px] font-semibold ${badgeStyle}`}>
                          {task.status || 'To Do'}
                        </span>
                      </div>
                    </div>
                  );
                })}
            </div>

            {/* Footer */}
            <div className="px-[16px] sm:px-6 py-3 border-t border-[#E3E8F3] bg-[#F8FAFE] flex flex-wrap items-center justify-between gap-2">
              <button
                type="button"
                onClick={() => {
                  setShowCalendar(false);
                  setSelectedDate(null);
                }}
                className="text-xs font-semibold text-[#3E60DA] hover:underline cursor-pointer"
              >
                View in List View →
              </button>
              <button
                type="button"
                onClick={() => setSelectedDate(null)}
                className="px-4 py-1.5 text-xs font-semibold text-[#2A262C] bg-white border border-[#E3E8F3] rounded-[5px] hover:bg-[#F8FAFE] transition-colors cursor-pointer"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Create Issue Modal */}
      <CreateIssueModal
        isOpen={isCreateModalOpen}
        onClose={() => setIsCreateModalOpen(false)}
        projectId={Number(id)}
        initialStatus="To Do"
        initialIssueType={createType}
        initialParentId={createParentId}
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
          projectId={Number(id)}
          initialTask={tasks.find(t => t.id === activeTaskId) || null}
          initialUsers={users}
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

export default RoadmapPage;
