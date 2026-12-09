import React, { useState, useEffect, useRef } from 'react';
import {
   BarChart2,
   ChevronDown,
   Search,
   Layout,
   Layers,
   Zap,
   Map,
   ExternalLink,
   Settings,
   Menu,
   Bell,
   PlusCircle,
   Home,
   Archive,
   Tag,
   ChevronLeft,
   ChevronRight,
   Compass,
   Loader2,
   Wallet,
   Briefcase,
   ClipboardCheck,
   ListTodo,
   PlusSquare,
   FolderPlus,
   User,
   LogOut
} from 'lucide-react';
import { Link, useLocation, Outlet, useNavigate, useParams } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import api from '../services/api';
import type { Project, Task } from '../types';
import CreateIssueModal from '../components/CreateIssueModal';
import CreateProjectModal from '../components/CreateProjectModal';
import TaskDetailModal from '../components/TaskDetailModal';
import { useNotifications } from '../context/NotificationContext';
import Toast from '../components/Toast';
import { getTaskCode, getProjectPrefix } from '../services/projectUtils';
import { getAvatarStyle, getInitials } from '../services/avatarUtils';
import flowLogoFull from '../assets/flow-logo-full.png';
import flowSphere from '../assets/flow-sphere.png';
import ErrorBoundary from '../components/ErrorBoundary';


const DashboardLayout: React.FC = () => {
   const { user: authUser, logout } = useAuth();
   const { notifications, activeToast, setActiveToast, markAsRead, markAllAsRead } = useNotifications();
   const unreadCount = notifications.filter(n => !n.read).length;
   const location = useLocation();
   const navigate = useNavigate();
   const params = useParams();

   const handleNotificationClick = async (notif: any) => {
      // 1. Instantly close the dropdown and mark as read (0ms delay)
      setActiveDropdown(null);
      markAsRead(notif.id);

      const targetType = (notif.targetType || '').toUpperCase();
      const directTargetId = notif.targetId || notif.taskId;
      const isReview = notif.type === 'TASK_SUBMIT' ||
         (notif.title && notif.title.toLowerCase().includes('submitted')) ||
         (notif.message && notif.message.toLowerCase().includes('pending pm review'));

      // 2. Direct routing for PM review submissions
      if (isReview) {
         navigate('/dashboard/pm-review-queue');
         return;
      }

      // 3. Direct routing / modal opening when targetId is available
      if (directTargetId) {
         if (targetType === 'PROJECT' || notif.type === 'PROJECT_CREATE' || notif.type === 'PROJECT_ASSIGN') {
            navigate('/dashboard/projects');
            return;
         }

         const numericId = Number(directTargetId);
         if (!isNaN(numericId)) {
            setActiveTaskId(numericId);
            setActiveTaskProjectId(notif.projectId ? Number(notif.projectId) : null);
            setIsDetailModalOpen(true);
            return;
         }
      }

      // 3. Fast targeted fallback for legacy notifications
      try {
         let queryTerm = '';
         const titleMatch = notif.message?.match(/'([^']+)'/);
         if (titleMatch && titleMatch[1]) {
            queryTerm = titleMatch[1];
         } else if (notif.title) {
            queryTerm = notif.title;
         }

         if (queryTerm) {
            const searchRes = await api.get(`/search?query=${encodeURIComponent(queryTerm)}`);
            const tasks = searchRes.data?.tasks || [];
            if (tasks.length > 0) {
               setActiveTaskId(tasks[0].id);
               setActiveTaskProjectId(tasks[0].projectId || tasks[0].project?.id || null);
               setIsDetailModalOpen(true);
               return;
            }
         }
      } catch (err) {
         console.error("Error matching notification to task:", err);
      }
   };

   const [isSidebarCollapsed, setIsSidebarCollapsed] = useState(() => {
      if (typeof window !== 'undefined' && window.innerWidth < 1024) {
         return true;
      }
      const saved = localStorage.getItem('sidebar-collapsed');
      return saved ? JSON.parse(saved) : false;
   });

   const toggleSidebar = () => {
      setIsSidebarCollapsed((prev: boolean) => {
         const newVal = !prev;
         if (typeof window === 'undefined' || window.innerWidth >= 1024) {
            localStorage.setItem('sidebar-collapsed', JSON.stringify(newVal));
         }
         return newVal;
      });
   };

   const handleSidebarLinkClick = () => {
      if (window.innerWidth < 1024) {
         setIsSidebarCollapsed(true);
      }
   };

   // Global Shift+Z fullscreen shortcut
   useEffect(() => {
      const handleKeyDown = (e: KeyboardEvent) => {
         // Ignore if user is typing in an input/textarea/select
         const tag = (e.target as HTMLElement)?.tagName;
         if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
         if (e.shiftKey && e.code === 'KeyZ') {
            if (!document.fullscreenElement) {
               document.documentElement.requestFullscreen().catch(console.error);
            } else {
               document.exitFullscreen();
            }
         }
      };
      window.addEventListener('keydown', handleKeyDown);
      return () => window.removeEventListener('keydown', handleKeyDown);
   }, []);

   const [projects, setProjects] = useState<Project[]>([]);
   const [recentTasks, setRecentTasks] = useState<Task[]>(() => {
      const saved = localStorage.getItem('recent-tasks');
      return saved ? JSON.parse(saved) : [];
   });
   const [assignedTasks, setAssignedTasks] = useState<Task[]>([]);
   const [activeDropdown, setActiveDropdown] = useState<string | null>(null);
   const [loadingNotificationId, setLoadingNotificationId] = useState<number | string | null>(null);
   const [isCreateModalOpen, setIsCreateModalOpen] = useState(false);
   const [isCreateProjectModalOpen, setIsCreateProjectModalOpen] = useState(false);
   const [isDetailModalOpen, setIsDetailModalOpen] = useState(false);
   const [activeTaskId, setActiveTaskId] = useState<number | null>(null);
   const [activeTaskProjectId, setActiveTaskProjectId] = useState<number | null>(null);

   // Search State
   const [searchQuery, setSearchQuery] = useState('');
   const [searchResults, setSearchResults] = useState<{ projects: Project[], tasks: Task[] }>({ projects: [], tasks: [] });
   const [isSearchLoading, setIsSearchLoading] = useState(false);
   const [showSearchResults, setShowSearchResults] = useState(false);

   const leftNavRef = useRef<HTMLDivElement>(null);
   const rightNavRef = useRef<HTMLDivElement>(null);
   const sidebarRef = useRef<HTMLElement>(null);

   useEffect(() => {
      console.log("[DashboardLayout] Current Path:", location.pathname);

      // Safety: If user lands on a project-specific path but no project is found, redirect to projects list
      // But if they are at /dashboard, keep them there (System Overview)
      if (location.pathname.startsWith('/dashboard/project/') && !params.id) {
         navigate('/dashboard/projects');
      }

      fetchData();
      const interval = setInterval(fetchData, 60000); // Poll every 60s (projects only)

      const handleClickOutside = (event: MouseEvent) => {
         const target = event.target as HTMLElement;
         const clickedInsideDropdown = target.closest('.nav-dropdown-container');

         if (!clickedInsideDropdown) {
            setActiveDropdown(null);
            setShowSearchResults(false);
            setSearchQuery('');
         }
      };
      document.addEventListener('mousedown', handleClickOutside);
      return () => {
         document.removeEventListener('mousedown', handleClickOutside);
         clearInterval(interval);
      };
   }, []);

   useEffect(() => {
      const delayDebounceFn = setTimeout(() => {
         if (searchQuery.trim().length >= 2) {
            handleSearch();
         } else {
            setSearchResults({ projects: [], tasks: [] });
            setShowSearchResults(false);
         }
      }, 300);

      return () => clearTimeout(delayDebounceFn);
   }, [searchQuery]);

   const handleSearch = async () => {
      setIsSearchLoading(true);
      try {
         let searchUrl = `/search?query=${searchQuery}`;
         if (currentProjectId) {
            searchUrl += `&projectId=${currentProjectId}`;
         }
         const res = await api.get(searchUrl);
         setSearchResults(res.data);
         setShowSearchResults(true);
      } catch (err) {
         console.error("Search error:", err);
      } finally {
         setIsSearchLoading(false);
      }
   };

   useEffect(() => {
      if (authUser?.id) {
         const fetchUserTasks = async () => {
            try {
               const taskRes = await api.get(`/tasks?assigneeId=${authUser.id}`);
               setAssignedTasks(taskRes.data.slice(0, 4));
            } catch (err) {
               console.error("Error fetching user tasks:", err);
            }
         };
         fetchUserTasks();
      }
   }, [authUser]);

   // Track recently viewed tasks
   useEffect(() => {
      if (activeTaskId) {
         const fetchAndStoreTask = async () => {
            try {
               const res = await api.get(`/tasks/${activeTaskId}`);
               const task = res.data;
               if (task) {
                  setRecentTasks(prev => {
                     const filtered = prev.filter(t => t.id !== task.id);
                     const updated = [task, ...filtered].slice(0, 4);
                     localStorage.setItem('recent-tasks', JSON.stringify(updated));
                     return updated;
                  });
               }
            } catch (err) {
               console.warn("Could not load task to store in recent list", err);
            }
         };
         fetchAndStoreTask();
      }
   }, [activeTaskId]);

   useEffect(() => {
      const handleRecentUpdate = () => {
         const saved = localStorage.getItem('recent-tasks');
         if (saved) {
            try {
               setRecentTasks(JSON.parse(saved));
            } catch (e) {
               console.warn("Failed to parse recent-tasks in listener", e);
            }
         }
      };
      const handleProjectsUpdate = () => {
         fetchData();
      };
      window.addEventListener('recent-tasks-updated', handleRecentUpdate);
      window.addEventListener('projects-updated', handleProjectsUpdate);
      return () => {
         window.removeEventListener('recent-tasks-updated', handleRecentUpdate);
         window.removeEventListener('projects-updated', handleProjectsUpdate);
      };
   }, []);

   const fetchData = async () => {
      try {
         const projRes = await api.get('/projects');
         setProjects(projRes.data);
      } catch (err) { console.error("Error fetching projects:", err); }
   };



   const currentProjectId = params.id || null;
   const currentProject = projects.find(p => p.id === Number(currentProjectId));
   const [projectActiveSprint, setProjectActiveSprint] = useState<string | null>(null);

   useEffect(() => {
      if (currentProjectId) {
         api.get(`/projects/${currentProjectId}/sprints`)
            .then(res => {
               const sprints = Array.isArray(res.data) ? res.data : [];
               const active = sprints.find((s: any) => s.status?.toUpperCase() === 'ACTIVE');
               if (active) {
                  setProjectActiveSprint(active.name);
               } else if (sprints.length > 0) {
                  setProjectActiveSprint(sprints[0].name);
               } else {
                  setProjectActiveSprint(null);
               }
            })
            .catch(() => setProjectActiveSprint(null));
      } else {
         setProjectActiveSprint(null);
      }
   }, [currentProjectId]);

   // Consolidated Navigation Logic
   const getProjectDashboardPath = (p: Project) => {
      return `/dashboard/project-details/${p.id}`;
   };

   const [searchFocusIndex, setSearchFocusIndex] = useState(-1);

   const getSearchItems = () => {
      const items: { type: 'project' | 'task', id: number, item: any }[] = [];
      searchResults.projects.forEach(p => {
         items.push({ type: 'project', id: p.id, item: p });
      });
      searchResults.tasks.forEach(t => {
         items.push({ type: 'task', id: t.id, item: t });
      });
      return items;
   };

   useEffect(() => {
      setSearchFocusIndex(-1);
   }, [searchResults]);

   const handleSearchKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
      const items = getSearchItems();
      if (items.length === 0) return;

      if (e.key === 'ArrowDown') {
         e.preventDefault();
         setSearchFocusIndex(prev => (prev + 1) % items.length);
      } else if (e.key === 'ArrowUp') {
         e.preventDefault();
         setSearchFocusIndex(prev => (prev - 1 + items.length) % items.length);
      } else if (e.key === 'Enter') {
         e.preventDefault();
         if (searchFocusIndex >= 0 && searchFocusIndex < items.length) {
            const selected = items[searchFocusIndex];
            if (selected.type === 'project') {
               navigate(getProjectDashboardPath(selected.item));
            } else if (selected.type === 'task') {
               setActiveTaskId(selected.item.id);
               setActiveTaskProjectId(selected.item.projectId || selected.item.project?.id || null);
               setIsDetailModalOpen(true);
            }
            setShowSearchResults(false);
            setSearchQuery('');
         }
      } else if (e.key === 'Escape') {
         e.preventDefault();
         setShowSearchResults(false);
      }
   };

   const navItems = [
      {
         name: 'Your work', id: 'work', sub: recentTasks.map(t => ({
            name: t.title,
            path: t.project ? getProjectDashboardPath(t.project) : `/dashboard/project-details/${t.projectId}`,
            taskId: t.id,
            projectId: t.projectId,
            icon: <Zap size={14} className="text-[#36B37E]" />
         }))
      },
      {
         name: 'Projects',
         id: 'projects',
         sub: [
            ...projects.map(p => ({
               name: p.name,
               path: getProjectDashboardPath(p)
            })),
            { divider: true },
            ...((authUser?.role === 'MANAGER' || authUser?.role === 'ADMIN') ? [
               { name: 'Create Project', onClick: () => setIsCreateProjectModalOpen(true), icon: <PlusCircle size={14} />, special: true }
            ] : []),
            { name: 'View All Projects', path: '/dashboard/projects', icon: <ExternalLink size={14} /> }
         ]
      },
      {
         name: 'Filters',
         id: 'filters',
         sub: [
            { name: 'Open Tasks', path: '/dashboard/my-tasks' },
            { name: 'Completed Tasks', path: '/dashboard/my-tasks?status=DONE' },
            { name: 'Overdue Issues', path: '/dashboard/my-tasks?filter=overdue' },
            { name: 'Open Epics', path: '/dashboard/my-tasks?issueType=EPIC' }
         ]
      },
      { name: 'Dashboards', id: 'dashboards', sub: [{ name: 'System Overview', path: '/dashboard' }] },
   ];

   // Enhanced Context Detection - use startsWith to avoid partial matches (like 'projects' matching 'project')
   const isKanbanRoute = location.pathname.startsWith('/dashboard/project/');
   const isScrumRoute = location.pathname.startsWith('/dashboard/sprint-board/') || location.pathname.startsWith('/dashboard/backlog/');

   const projectTemplate = (currentProject?.projectType || '').toUpperCase().trim() ||
      (isKanbanRoute ? 'KANBAN' :
         isScrumRoute ? 'SCRUM' :
            null);
   return (
      <div className="flex flex-col h-screen overflow-hidden font-sans bg-[#FFFFFF]">
         {/* Global Top Navigation - Flow System 58px ink navbar */}
         <header
            className="top-navigation flex items-center justify-between gap-2 px-3 sm:px-4 bg-[#2A262C] h-[58px] shrink-0 z-[5000] border-b border-[#38343B] overflow-visible"
            style={{ backgroundColor: '#2A262C' }}
         >
            <div className="flex items-center gap-2 sm:gap-3 shrink-0">
               <button
                  onClick={toggleSidebar}
                  className="p-1.5 hover:bg-white/10 rounded-[5px] transition-colors text-white lg:hidden cursor-pointer shrink-0"
                  title="Toggle navigation menu"
               >
                  <Menu size={18} />
               </button>

               {/* Flow Logo */}
               <Link to="/dashboard" className="flex items-center select-none py-1 group shrink-0">
                  <img src={flowLogoFull} alt="Flow." className="h-[20px] sm:h-[24px] w-auto shrink-0 object-contain group-hover:opacity-90 transition-opacity" />
               </Link>
            </div>

            <div className="hidden lg:flex items-center gap-1 flex-1 px-4 overflow-visible" ref={leftNavRef}>
               {navItems.map(item => (
                  <div key={item.id} className="relative nav-dropdown-container">
                     <button
                        onClick={() => setActiveDropdown(activeDropdown === item.id ? null : item.id)}
                        className={`px-3 py-1.5 flex items-center gap-1.5 text-[14px] font-medium transition-colors rounded-[5px] cursor-pointer ${activeDropdown === item.id ? 'bg-white/15 text-white' : 'text-white/85 hover:bg-white/10 hover:text-white'}`}
                     >
                        {item.name} <ChevronDown size={13} className={`transition-transform duration-200 text-white/70 ${activeDropdown === item.id ? 'rotate-180' : ''}`} />
                     </button>

                     {((item.sub && item.sub.length > 0) || item.id === 'work') && activeDropdown === item.id && (
                        <div className="absolute top-[calc(100%+6px)] left-0 w-80 bg-white border border-[#E3E8F3] rounded-[9px] shadow-2xl py-2 z-[6000] animate-in fade-in slide-in-from-top-2 duration-150">
                           {item.id === 'work' ? (
                              <div className="py-1">
                                 {/* Recently Viewed */}
                                 <div>
                                    <div className="px-3.5 py-1 text-[11px] font-bold text-[#69666D] uppercase tracking-[1.4px] mb-1 flex items-center gap-1.5">
                                       <span className="w-1.5 h-1.5 rounded-xs bg-[#2F4EB8]"></span>
                                       RECENT
                                    </div>
                                    {recentTasks.length > 0 ? (
                                       recentTasks.map((t) => (
                                          <button
                                             key={t.id}
                                             onClick={() => {
                                                setActiveTaskId(t.id);
                                                setActiveTaskProjectId(t.project?.id || null);
                                                setIsDetailModalOpen(true);
                                                setActiveDropdown(null);
                                             }}
                                             className="w-[calc(100%-8px)] flex items-center gap-2.5 px-3.5 py-2 hover:bg-[#F8FAFE] hover:text-[#2F4EB8] transition-colors text-left text-[13px] text-[#2A262C] rounded-[5px] mx-1 cursor-pointer"
                                          >
                                             <span className="w-2 h-2 rounded-full border border-[#2F4EB8] shrink-0"></span>
                                             <span className="truncate flex-1 font-medium">{t.title}</span>
                                          </button>
                                       ))
                                    ) : (
                                       <p className="px-3.5 py-1 text-xs text-[#69666D]">No recently viewed tasks</p>
                                    )}
                                 </div>
                              </div>
                           ) : (
                              <>
                                 <div className="px-3.5 py-1 mb-1 flex items-center gap-1.5 text-[11px] font-bold text-[#69666D] uppercase tracking-[1.4px]">
                                    <span className="w-1.5 h-1.5 rounded-xs bg-[#2F4EB8]"></span>
                                    EXPLORE {item.name.toUpperCase()}
                                 </div>
                                 {item.sub.map((sub: any, i: number) => {
                                    if (sub.divider) {
                                       return <div key={i} className="my-1 border-t border-[#E3E8F3]" />;
                                    }
                                    if (sub.taskId) {
                                       return (
                                          <button
                                             key={i}
                                             onClick={() => {
                                                setActiveTaskId(sub.taskId);
                                                setActiveTaskProjectId(sub.projectId);
                                                setIsDetailModalOpen(true);
                                                setActiveDropdown(null);
                                             }}
                                             className="w-[calc(100%-8px)] flex items-center gap-2.5 px-3 py-1.5 text-[13px] text-[#2A262C] hover:bg-[#F8FAFE] hover:text-[#2F4EB8] rounded-[5px] mx-1 transition-colors cursor-pointer"
                                          >
                                             {sub.icon && <span className="text-[#69666D] shrink-0">{sub.icon}</span>}
                                             <span className="truncate">{sub.name}</span>
                                          </button>
                                       );
                                    }
                                    if (sub.onClick) {
                                       return (
                                          <button
                                             key={i}
                                             type="button"
                                             onClick={() => {
                                                sub.onClick();
                                                setActiveDropdown(null);
                                             }}
                                             className={`w-[calc(100%-8px)] flex items-center gap-2.5 px-3 py-1.5 text-[13px] ${sub.special ? 'text-[#2F4EB8] font-semibold' : 'text-[#2A262C]'} hover:bg-[#F8FAFE] hover:text-[#2F4EB8] rounded-[5px] mx-1 transition-colors text-left cursor-pointer`}
                                          >
                                             {sub.icon && <span className={`${sub.special ? 'text-[#2F4EB8]' : 'text-[#69666D]'} shrink-0`}>{sub.icon}</span>}
                                             <span className="truncate">{sub.name}</span>
                                          </button>
                                       );
                                    }
                                    return (
                                       <Link
                                          key={i}
                                          to={sub.path}
                                          onClick={() => setActiveDropdown(null)}
                                          className={`w-[calc(100%-8px)] flex items-center gap-2.5 px-3 py-1.5 text-[13px] ${sub.special ? 'text-[#2F4EB8] font-semibold' : 'text-[#2A262C]'} hover:bg-[#F8FAFE] hover:text-[#2F4EB8] rounded-[5px] mx-1 transition-colors`}
                                       >
                                          {sub.icon && <span className="text-[#69666D] shrink-0">{sub.icon}</span>}
                                          <span className="truncate">{sub.name}</span>
                                       </Link>
                                    );
                                 })}
                              </>
                           )}
                        </div>
                     )}
                  </div>
               ))}
            </div>

            <div className="flex items-center gap-2 sm:gap-3 shrink-0" ref={rightNavRef}>
               {/* Search box - matches Image 2 exact styling */}
               <div className="relative hidden md:flex items-center group nav-dropdown-container">
                  <Search size={14} className="absolute left-3 text-[#8D8A92] group-focus-within:text-white transition-colors pointer-events-none" />
                  <input
                     className="top-nav-search bg-[#38343B] border focus:bg-[#433F46] focus:text-white rounded-[5px] py-1.5 pl-9 pr-3 text-[13px] w-64 lg:w-80 text-white placeholder:text-[#8D8A92] transition-all outline-none"
                     placeholder="Search projects or tasks (e.g. ATL-142)"
                     value={searchQuery}
                     onChange={(e) => setSearchQuery(e.target.value)}
                     onFocus={() => searchQuery.length >= 2 && setShowSearchResults(true)}
                     onKeyDown={handleSearchKeyDown}
                  />

                  {showSearchResults && (searchQuery.length >= 2) && (
                     <div className="absolute top-[calc(100%+8px)] left-0 w-[360px] bg-white border border-[#E3E8F3] rounded-[9px] shadow-2xl z-[6000] animate-in fade-in slide-in-from-top-2 duration-150 overflow-hidden text-[#2A262C]">
                        <div className="max-h-[450px] overflow-y-auto custom-scrollbar">
                           {isSearchLoading ? (
                              <div className="p-4 text-center text-[12px] text-[#69666D] flex items-center justify-center gap-2">
                                 <div className="w-3.5 h-3.5 border-2 border-[#2F4EB8] border-t-transparent rounded-full animate-spin"></div> Searching...
                              </div>
                           ) : (
                              <>
                                 {searchResults.projects.length === 0 && searchResults.tasks.length === 0 ? (
                                    <div className="p-8 text-center">
                                       <Search size={30} className="mx-auto text-[#E3E8F3] mb-2" />
                                       <p className="text-[13px] font-medium text-[#2A262C]">No results found.</p>
                                       <p className="text-[11px] text-[#69666D]">Try searching for a different keyword or ticket key.</p>
                                    </div>
                                 ) : (
                                    <>
                                       {searchResults.projects.length > 0 && (
                                          <div className="py-2">
                                             <div className="px-4 py-1 text-[11px] font-bold text-[#69666D] uppercase tracking-[1.4px] flex items-center gap-1.5">
                                                <span className="w-1.5 h-1.5 rounded-xs bg-[#2F4EB8]"></span>
                                                PROJECTS
                                             </div>
                                             {searchResults.projects.map((p, idx) => {
                                                const isHighlighted = searchFocusIndex === idx;
                                                return (
                                                   <Link
                                                      key={p.id}
                                                      to={getProjectDashboardPath(p)}
                                                      onClick={() => {
                                                         setShowSearchResults(false);
                                                         setSearchQuery('');
                                                      }}
                                                      className={`w-[calc(100%-12px)] mx-1.5 flex items-center gap-3 px-3 py-2 hover:bg-[#F8FAFE] rounded-[5px] transition-colors group ${isHighlighted ? 'bg-[#EFF3FD] text-[#2F4EB8]' : ''}`}
                                                   >
                                                      <Layout size={16} className="text-[#2F4EB8] shrink-0" />
                                                      <div className="text-left min-w-0">
                                                         <p className="text-[13px] font-semibold text-[#2A262C] truncate">{p.name}</p>
                                                         <p className="text-[11px] text-[#69666D] truncate">{p.projectType || 'Software Project'}</p>
                                                      </div>
                                                   </Link>
                                                );
                                             })}
                                          </div>
                                       )}

                                       {searchResults.tasks.length > 0 && (
                                          <div className="py-2 border-t border-[#E3E8F3]">
                                             <div className="px-4 py-1 text-[11px] font-bold text-[#69666D] uppercase tracking-[1.4px] flex items-center gap-1.5">
                                                <span className="w-1.5 h-1.5 rounded-xs bg-[#2F4EB8]"></span>
                                                TASKS
                                             </div>
                                             {searchResults.tasks.map((t, idx) => {
                                                const overallIndex = searchResults.projects.length + idx;
                                                const isHighlighted = searchFocusIndex === overallIndex;
                                                return (
                                                   <button
                                                      key={t.id}
                                                      onClick={() => {
                                                         setActiveTaskId(t.id);
                                                         setActiveTaskProjectId(t.projectId || t.project?.id || null);
                                                         setIsDetailModalOpen(true);
                                                         setShowSearchResults(false);
                                                         setSearchQuery('');
                                                      }}
                                                      className={`w-[calc(100%-12px)] mx-1.5 flex items-center gap-3 px-3 py-2 hover:bg-[#F8FAFE] rounded-[5px] transition-colors group text-left cursor-pointer ${isHighlighted ? 'bg-[#EFF3FD] text-[#2F4EB8]' : ''}`}
                                                   >
                                                      <Zap size={16} className="text-[#2F4EB8] shrink-0" />
                                                      <div className="text-left min-w-0 flex-1">
                                                         <div className="flex items-center gap-2">
                                                            <span className="text-[11px] font-semibold text-[#2F4EB8] uppercase tracking-wide">
                                                               {getTaskCode(t.id, t.project?.name, t.projectSequence)}
                                                            </span>
                                                            <p className="text-[13px] font-medium text-[#2A262C] truncate">{t.title}</p>
                                                         </div>
                                                         <p className="text-[11px] text-[#69666D] truncate">{t.status?.replace('_', ' ') || 'Backlog'}</p>
                                                      </div>
                                                   </button>
                                                );
                                             })}
                                          </div>
                                       )}
                                    </>
                                 )}
                              </>
                           )}
                        </div>
                        <div className="p-2 bg-[#F8FAFE] border-t border-[#E3E8F3] text-center">
                           <p className="text-[11px] text-[#69666D] font-medium">Use keyboard arrows ↑ ↓ to navigate and Enter to open.</p>
                        </div>
                     </div>
                  )}
               </div>

               {/* Create Button - matches Image 2: + Create ˅ */}
               <div className="relative nav-dropdown-container shrink-0">
                  <button
                     disabled={!(projects.length > 0 || authUser?.role === 'MANAGER' || authUser?.role === 'ADMIN')}
                     title={!(projects.length > 0 || authUser?.role === 'MANAGER' || authUser?.role === 'ADMIN') ? "Please join or be onboarded to a project first" : undefined}
                     onClick={() => {
                        if (authUser?.role === 'MANAGER' || authUser?.role === 'ADMIN') {
                           setActiveDropdown(activeDropdown === 'create' ? null : 'create');
                        } else {
                           setIsCreateModalOpen(true);
                        }
                     }}
                     className={`bg-[#2F4EB8] hover:bg-[#233D96] text-white px-2.5 sm:px-3.5 py-1.5 rounded-[8px] font-semibold text-[12px] sm:text-[13px] transition-all flex items-center gap-1 sm:gap-1.5 whitespace-nowrap shrink-0 shadow-xs active:scale-98 cursor-pointer ${!(projects.length > 0 || authUser?.role === 'MANAGER' || authUser?.role === 'ADMIN') ? 'opacity-40 cursor-not-allowed' : ''}`}
                  >
                     <span className="whitespace-nowrap">+ Create</span> {(authUser?.role === 'MANAGER' || authUser?.role === 'ADMIN') && <ChevronDown size={13} className={`shrink-0 transition-transform duration-150 ${activeDropdown === 'create' ? 'rotate-180' : ''}`} />}
                  </button>

                  {(activeDropdown === 'create' && (authUser?.role === 'MANAGER' || authUser?.role === 'ADMIN')) && (
                     <div className="fixed left-3 right-3 top-[64px] sm:absolute sm:left-auto sm:right-0 sm:top-[calc(100%+8px)] w-auto sm:w-[340px] sm:min-w-[340px] bg-white border border-[#E3E8F3] rounded-[9px] shadow-2xl p-3 z-[6000] animate-in fade-in slide-in-from-top-2 duration-150">
                        <div className="px-1.5 pb-2">
                           <span className="text-[11px] font-bold text-[#69666D] uppercase tracking-[1.2px]">CREATE NEW</span>
                        </div>
                        <button
                           onClick={() => { setIsCreateModalOpen(true); setActiveDropdown(null); }}
                           className="w-full text-left p-3 rounded-[9px] bg-[#EFF3FD] hover:bg-[#E3ECFB] transition-colors flex items-start gap-3 cursor-pointer group mb-1.5"
                        >
                           <PlusSquare size={20} className="text-[#2F4EB8] shrink-0 mt-0.5" />
                           <div className="min-w-0 flex-1">
                              <p className="text-[14px] font-bold text-[#2F4EB8] leading-tight">Create</p>
                              <p className="text-[12px] text-[#69666D] leading-snug mt-1">
                                 Raise a task, bug or story. It goes to PM approval first.
                              </p>
                           </div>
                        </button>
                        <button
                           onClick={() => { setIsCreateProjectModalOpen(true); setActiveDropdown(null); }}
                           className="w-full text-left p-3 rounded-[9px] bg-white hover:bg-[#EFF3FD]/70 transition-colors flex items-start gap-3 cursor-pointer group"
                        >
                           <FolderPlus size={20} className="text-[#2F4EB8] shrink-0 mt-0.5" />
                           <div className="min-w-0 flex-1">
                              <p className="text-[14px] font-bold text-[#2A262C] group-hover:text-[#2F4EB8] transition-colors leading-tight">Create Project</p>
                              <p className="text-[12px] text-[#69666D] leading-snug mt-1">
                                 Set up a Scrum or Kanban project with team and budget.
                              </p>
                           </div>
                        </button>
                     </div>
                  )}
               </div>

               {/* Notifications with Image 2 style white 9+ badge */}
               <div className="relative nav-dropdown-container">
                  <button
                     onClick={() => setActiveDropdown(activeDropdown === 'notifications' ? null : 'notifications')}
                     className={`p-2 rounded-[8px] transition-colors text-white/80 hover:text-white relative cursor-pointer ${activeDropdown === 'notifications' ? 'bg-white/15 text-white' : 'hover:bg-white/10'}`}
                     title="Notifications"
                  >
                     <Bell size={18} />
                     {unreadCount > 0 && (
                        <span className="absolute top-0.5 right-0.5 bg-white text-[#2A262C] text-[10px] font-bold rounded-full min-w-4 h-4 px-1 border border-[#2A262C] flex items-center justify-center animate-in zoom-in duration-200">
                           {unreadCount > 9 ? '9+' : unreadCount}
                        </span>
                     )}
                  </button>

                  {activeDropdown === 'notifications' && (
                     <div className="fixed left-3 right-3 top-[64px] sm:absolute sm:left-auto sm:right-0 sm:top-[calc(100%+6px)] w-auto sm:w-80 sm:max-w-80 bg-white border border-[#E3E8F3] rounded-[9px] shadow-2xl py-0 z-[6000] animate-in zoom-in-95 duration-150 overflow-hidden">
                        <div className="px-4 py-3 border-b border-[#E3E8F3] bg-[#F8FAFE] flex justify-between items-center">
                           <h3 className="text-[13px] font-semibold text-[#2A262C]">Notifications</h3>
                           <button
                              onClick={markAllAsRead}
                              className="text-[11px] font-semibold text-[#2F4EB8] hover:underline cursor-pointer"
                           >
                              Mark all as read
                           </button>
                        </div>
                        <div className="max-h-96 overflow-y-auto custom-scrollbar">
                           {notifications.length > 0 ? (
                              notifications.map((notif) => (
                                 <div
                                    key={notif.id}
                                    onClick={() => handleNotificationClick(notif)}
                                    className={`px-4 py-3 border-b border-[#E3E8F3] hover:bg-[#F8FAFE] transition-colors cursor-pointer group relative ${!notif.read ? 'bg-[#EFF3FD]/50' : ''}`}
                                 >
                                    <div className="flex gap-3">
                                       <div className={`w-8 h-8 rounded-full bg-white border border-[#E3E8F3] flex items-center justify-center shrink-0 shadow-xs transition-colors ${loadingNotificationId === notif.id ? 'border-[#2F4EB8]' : 'group-hover:border-[#2F4EB8]'}`}>
                                          {loadingNotificationId === notif.id ? (
                                             <Loader2 size={14} className="animate-spin text-[#2F4EB8]" />
                                          ) : notif.iconId === 'zap' ? <Zap size={14} className="text-[#2F4EB8]" /> :
                                             notif.iconId === 'clock' ? <Bell size={14} className="text-[#2F4EB8]" /> :
                                                <Layout size={14} className="text-[#2F4EB8]" />}
                                       </div>
                                       <div className="flex-1 min-w-0">
                                          <div className="flex justify-between items-baseline mb-0.5">
                                             <p className={`text-[13px] ${!notif.read ? 'font-semibold text-[#2A262C]' : 'font-medium text-[#2A262C]'} truncate`}>{notif.title}</p>
                                             <span className="text-[10px] text-[#69666D] shrink-0">{new Date(notif.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</span>
                                          </div>
                                          <p className="text-[12px] text-[#69666D] line-clamp-2 leading-snug break-all">{notif.message}</p>
                                       </div>
                                       {!notif.read && (
                                          <div className="w-2 h-2 bg-[#2F4EB8] rounded-full mt-2 shrink-0"></div>
                                       )}
                                    </div>
                                 </div>
                              ))) : (
                              <div className="py-10 text-center text-[#69666D] text-[13px]">
                                 No new notifications
                              </div>
                           )}
                        </div>
                        <div className="border-t border-[#E3E8F3] bg-[#F8FAFE]">
                           <button
                              onClick={() => {
                                 navigate('/dashboard/notifications');
                                 setActiveDropdown(null);
                              }}
                              className="w-full p-2.5 text-center hover:bg-[#EFF3FD] text-[12px] font-semibold text-[#2F4EB8] transition-colors block cursor-pointer"
                           >
                              View all notifications
                           </button>
                        </div>
                     </div>
                  )}
               </div>

               {/* Profile Avatar - matches Image 2: PN in pale blue circle */}
               <div className="relative nav-dropdown-container">
                  <button
                     onClick={() => setActiveDropdown(activeDropdown === 'profile' ? null : 'profile')}
                     className={`w-8 h-8 rounded-full ${getAvatarStyle(authUser?.name, authUser?.role)} flex items-center justify-center text-[12px] font-bold shadow-xs hover:ring-2 hover:ring-white/40 transition-all cursor-pointer`}
                     title={authUser?.name || 'User Profile'}
                  >
                     {getInitials(authUser?.name)}
                  </button>

                  {activeDropdown === 'profile' && (
                     <div className="absolute top-[calc(100%+6px)] right-0 w-[240px] max-w-[calc(100vw-1.5rem)] bg-white border border-[#E3E8F3] rounded-[9px] shadow-2xl py-2 z-[6000] animate-in zoom-in-95 duration-150">
                        <div className="px-4 py-2.5">
                           <p className="text-[13px] font-bold text-[#0F172A] truncate leading-tight">{authUser?.name}</p>
                           <p className="text-[11px] text-[#64748B] truncate mt-1">{authUser?.email}</p>
                        </div>

                        <div className="h-[1px] bg-[#E3E8F3] my-1" />

                        <div className="px-1.5 py-0.5 space-y-0.5">
                           <Link
                              to="/dashboard/profile"
                              onClick={() => setActiveDropdown(null)}
                              className={`flex items-center gap-2.5 px-3 py-2 text-xs font-semibold rounded-[5px] transition-colors ${location.pathname === '/dashboard/profile'
                                 ? 'bg-[#EFF6FF] text-[#2563EB]'
                                 : 'text-[#0F172A] hover:bg-[#F8FAFC]'
                                 }`}
                           >
                              <User size={15} />
                              <span>Profile</span>
                           </Link>
                           <Link
                              to="/dashboard/settings"
                              onClick={() => setActiveDropdown(null)}
                              className={`flex items-center gap-2.5 px-3 py-2 text-xs font-semibold rounded-[5px] transition-colors ${location.pathname === '/dashboard/settings'
                                 ? 'bg-[#EFF6FF] text-[#2563EB]'
                                 : 'text-[#0F172A] hover:bg-[#F8FAFC]'
                                 }`}
                           >
                              <Settings size={15} />
                              <span>Settings</span>
                           </Link>
                        </div>

                        <div className="h-[1px] bg-[#E3E8F3] my-1" />

                        <div className="px-1.5 pt-0.5">
                           <button
                              onClick={() => logout(true)}
                              className="w-full flex items-center gap-2.5 px-3 py-2 text-xs font-semibold text-[#0F172A] hover:bg-[#F8FAFC] rounded-[5px] transition-colors cursor-pointer text-left"
                           >
                              <LogOut size={15} />
                              <span>Logout</span>
                           </button>
                        </div>
                     </div>
                  )}
               </div>
            </div>
         </header>

         <div className="flex flex-1 overflow-hidden">
            {/* Sidebar Node - Flow System 232px Sidebar */}
            <aside
               ref={sidebarRef}
               className="sidebar-node bg-white border-r border-[#E3E8F3] flex flex-col overflow-visible transition-all duration-300 z-10 shrink-0"
               style={{ width: isSidebarCollapsed ? '24px' : '232px', backgroundColor: '#FFFFFF' }}
            >
               {/* Floating Toggle Button */}
               <button
                  onClick={toggleSidebar}
                  className="absolute right-[-11px] top-5 w-5.5 h-5.5 bg-white border border-[#E3E8F3] rounded-full flex items-center justify-center text-[#69666D] hover:text-[#2F4EB8] hover:border-[#2F4EB8] hover:bg-[#EFF3FD] shadow-xs transition-all z-[100] cursor-pointer"
                  title={isSidebarCollapsed ? "Expand sidebar" : "Collapse sidebar"}
               >
                  {isSidebarCollapsed ? <ChevronRight size={13} /> : <ChevronLeft size={13} />}
               </button>

               <div
                  className="flex-1 overflow-y-auto custom-scrollbar p-3 transition-opacity duration-200 bg-white"
                  style={{
                     opacity: isSidebarCollapsed ? 0 : 1,
                     pointerEvents: isSidebarCollapsed ? 'none' : 'auto',
                     backgroundColor: '#FFFFFF'
                  }}
               >
                  <div className="space-y-5">
                     {/* Workspace Section */}
                     <div>
                        <div className="mb-2 px-3">
                           <span className="text-[11px] font-bold text-[#69666D] uppercase tracking-[1.4px]">WORKSPACE</span>
                        </div>
                        <div className="space-y-0.5">
                           <Link
                              to="/dashboard"
                              onClick={handleSidebarLinkClick}
                              className={`sidebar-item flex items-center justify-between text-[13px] text-[#2F4EB8] outline-none focus:outline-none focus:ring-0 select-none ${location.pathname === '/dashboard' ? 'active bg-[#EFF3FD] font-semibold' : 'hover:bg-[#EFF3FD]'}`}
                           >
                              <span className="flex items-center gap-2.5">
                                 <Home size={16} /> Home
                              </span>
                           </Link>
                           <Link
                              to="/dashboard/projects"
                              onClick={handleSidebarLinkClick}
                              className={`sidebar-item flex items-center justify-between text-[13px] text-[#2F4EB8] outline-none focus:outline-none focus:ring-0 select-none ${location.pathname === '/dashboard/projects' ? 'active bg-[#EFF3FD] font-semibold' : 'hover:bg-[#EFF3FD]'}`}
                           >
                              <span className="flex items-center gap-2.5">
                                 <Briefcase size={16} /> Project Portfolio
                              </span>
                           </Link>
                           <Link
                              to="/dashboard/plans"
                              onClick={handleSidebarLinkClick}
                              className={`sidebar-item flex items-center gap-2.5 text-[13px] text-[#2F4EB8] outline-none focus:outline-none focus:ring-0 select-none ${location.pathname.startsWith('/dashboard/plans') ? 'active bg-[#EFF3FD] font-semibold' : 'hover:bg-[#EFF3FD]'}`}
                           >
                              <Compass size={16} /> Plans
                           </Link>
                           <Link
                              to="/dashboard/my-submitted-tasks"
                              onClick={handleSidebarLinkClick}
                              className={`sidebar-item flex items-center gap-2.5 text-[13px] text-[#2F4EB8] outline-none focus:outline-none focus:ring-0 select-none ${location.pathname === '/dashboard/my-submitted-tasks' ? 'active bg-[#EFF3FD] font-semibold' : 'hover:bg-[#EFF3FD]'}`}
                           >
                              <ClipboardCheck size={16} /> My Submitted Tasks
                           </Link>
                           {(authUser?.role === 'MANAGER' || authUser?.role === 'ADMIN') && (
                              <Link
                                 to="/dashboard/financials"
                                 onClick={handleSidebarLinkClick}
                                 className={`sidebar-item flex items-center gap-2.5 text-[13px] text-[#2F4EB8] outline-none focus:outline-none focus:ring-0 select-none ${location.pathname === '/dashboard/financials' ? 'active bg-[#EFF3FD] font-semibold' : 'hover:bg-[#EFF3FD]'}`}
                              >
                                 <Wallet size={16} /> Financials
                              </Link>
                           )}
                        </div>
                     </div>

                     {/* Project Section matching Image 2 */}
                     {currentProjectId && (
                        <div className="animate-in slide-in-from-top-2 duration-300">
                           <div className="mb-2 px-3">
                              <span className="text-[11px] font-bold text-[#69666D] uppercase tracking-[1.4px]">
                                 PROJECT
                              </span>
                           </div>

                           {/* Project Badge Card */}
                           <div className="mx-2 mb-3 p-2.5 rounded-[9px] bg-white border border-[#E3E8F3] shadow-xs flex items-center gap-2.5">
                              <div className="w-8 h-8 rounded-[6px] bg-[#2F4EB8] text-white flex items-center justify-center font-bold text-[11px] tracking-wide shrink-0 shadow-xs">
                                 {getProjectPrefix(currentProject?.name)}
                              </div>
                              <div className="min-w-0 flex-1">
                                 <h4 className="text-[13px] font-bold text-[#2A262C] truncate leading-tight">
                                    {currentProject?.name || 'Project'}
                                 </h4>
                                 <p className="text-[11px] font-medium text-[#69666D] truncate leading-tight mt-0.5">
                                    {projectTemplate === 'SCRUM' ? 'Scrum' : 'Kanban'}
                                    {projectActiveSprint ? ` · ${projectActiveSprint}` : ''}
                                 </p>
                              </div>
                           </div>
                           <div className="space-y-0.5">
                              <Link
                                 to={`/dashboard/roadmap/${currentProjectId}`}
                                 onClick={handleSidebarLinkClick}
                                 className={`sidebar-item flex items-center gap-2.5 text-[13px] text-[#2F4EB8] outline-none focus:outline-none focus:ring-0 select-none ${location.pathname.startsWith('/dashboard/roadmap/') ? 'active bg-[#EFF3FD] font-semibold' : 'hover:bg-[#EFF3FD]'}`}
                              >
                                 <Map size={16} /> Roadmap
                              </Link>

                              {projectTemplate === 'KANBAN' && (
                                 <Link
                                    to={`/dashboard/project/${currentProjectId}`}
                                    onClick={handleSidebarLinkClick}
                                    className={`sidebar-item flex items-center gap-2.5 text-[13px] text-[#2F4EB8] outline-none focus:outline-none focus:ring-0 select-none ${(location.pathname.startsWith('/dashboard/project/') && !location.pathname.startsWith('/dashboard/project-details/')) ? 'active bg-[#EFF3FD] font-semibold' : 'hover:bg-[#EFF3FD]'}`}
                                 >
                                    <Layout size={16} /> Board
                                 </Link>
                              )}

                              {projectTemplate === 'SCRUM' && (
                                 <>
                                    <Link
                                       to={`/dashboard/backlog/${currentProjectId}`}
                                       onClick={handleSidebarLinkClick}
                                       className={`sidebar-item flex items-center gap-2.5 text-[13px] text-[#2F4EB8] outline-none focus:outline-none focus:ring-0 select-none ${location.pathname.startsWith('/dashboard/backlog/') ? 'active bg-[#EFF3FD] font-semibold' : 'hover:bg-[#EFF3FD]'}`}
                                    >
                                       <ListTodo size={16} /> Backlog
                                    </Link>
                                    <Link
                                       to={`/dashboard/sprint-board/${currentProjectId}`}
                                       onClick={handleSidebarLinkClick}
                                       className={`sidebar-item flex items-center gap-2.5 text-[13px] text-[#2F4EB8] outline-none focus:outline-none focus:ring-0 select-none ${location.pathname.startsWith('/dashboard/sprint-board/') ? 'active bg-[#EFF3FD] font-semibold' : 'hover:bg-[#EFF3FD]'}`}
                                    >
                                       <Zap size={16} /> Active Sprint
                                    </Link>
                                    <Link
                                       to={`/dashboard/archived/${currentProjectId}`}
                                       onClick={handleSidebarLinkClick}
                                       className={`sidebar-item flex items-center gap-2.5 text-[13px] text-[#2F4EB8] outline-none focus:outline-none focus:ring-0 select-none ${location.pathname.startsWith('/dashboard/archived/') ? 'active bg-[#EFF3FD] font-semibold' : 'hover:bg-[#EFF3FD]'}`}
                                    >
                                       <Archive size={16} /> Archived
                                    </Link>
                                 </>
                              )}

                              <Link
                                 to={`/dashboard/insights/${currentProjectId}`}
                                 onClick={handleSidebarLinkClick}
                                 className={`sidebar-item flex items-center gap-2.5 text-[13px] text-[#2F4EB8] outline-none focus:outline-none focus:ring-0 select-none ${location.pathname.startsWith('/dashboard/insights/') ? 'active bg-[#EFF3FD] font-semibold' : 'hover:bg-[#EFF3FD]'}`}
                              >
                                 <BarChart2 size={16} /> Insights
                              </Link>

                              {(authUser?.role === 'MANAGER' || authUser?.role === 'ADMIN') && (
                                 <Link
                                    to={`/dashboard/financials/${currentProjectId}`}
                                    onClick={handleSidebarLinkClick}
                                    className={`sidebar-item flex items-center gap-2.5 text-[13px] text-[#2F4EB8] outline-none focus:outline-none focus:ring-0 select-none ${location.pathname.startsWith('/dashboard/financials/') ? 'active bg-[#EFF3FD] font-semibold' : 'hover:bg-[#EFF3FD]'}`}
                                 >
                                    <Wallet size={16} /> Budget & Financials
                                 </Link>
                              )}
                           </div>
                        </div>
                     )}

                     {/* Administration Section */}
                     {(authUser?.role === 'MANAGER' || authUser?.role === 'ADMIN') && (
                        <div>
                           <div className="mb-2 px-3">
                              <span className="text-[11px] font-bold text-[#69666D] uppercase tracking-[1.4px]">ADMINISTRATION</span>
                           </div>
                           <div className="space-y-0.5">
                              <Link
                                 to="/dashboard/pm-review-queue"
                                 onClick={handleSidebarLinkClick}
                                 className={`sidebar-item flex items-center gap-2.5 text-[13px] text-[#2F4EB8] outline-none focus:outline-none focus:ring-0 select-none ${location.pathname === '/dashboard/pm-review-queue' ? 'active bg-[#EFF3FD] font-semibold' : 'hover:bg-[#EFF3FD]'}`}
                              >
                                 <Compass size={16} /> PM Review Queue
                              </Link>
                              <Link
                                 to="/dashboard/management-console"
                                 onClick={handleSidebarLinkClick}
                                 className={`sidebar-item flex items-center gap-2.5 text-[13px] text-[#2F4EB8] outline-none focus:outline-none focus:ring-0 select-none ${location.pathname === '/dashboard/management-console' ? 'active bg-[#EFF3FD] font-semibold' : 'hover:bg-[#EFF3FD]'}`}
                              >
                                 <Settings size={16} /> Management Console
                              </Link>
                           </div>
                        </div>
                     )}
                  </div>
               </div>
            </aside>

            {/* Main Content Viewport */}
            <main className="main-viewport flex-1 min-w-0 overflow-y-auto custom-scrollbar bg-[#F8FAFE]">
               <ErrorBoundary fallbackTitle="Page Display Error">
                  <Outlet />
               </ErrorBoundary>
            </main>
         </div>

         <CreateIssueModal
            isOpen={isCreateModalOpen} onClose={() => setIsCreateModalOpen(false)}
            projectId={Number(currentProjectId || 1)}
            onSuccess={(task, shouldView) => {
               fetchData();
               if (shouldView) {
                  setActiveTaskId(task.id);
                  setIsDetailModalOpen(true);
               }
            }}
         />

         {isDetailModalOpen && activeTaskId && (
            <TaskDetailModal
               taskId={activeTaskId} projectId={Number(activeTaskProjectId || currentProjectId || 1)}
               isOpen={isDetailModalOpen} onClose={() => { setIsDetailModalOpen(false); setActiveTaskProjectId(null); }}
               onUpdate={fetchData} onDelete={fetchData}
            />
         )}

         <CreateProjectModal
            isOpen={isCreateProjectModalOpen}
            onClose={() => setIsCreateProjectModalOpen(false)}
            onSuccess={() => {
               fetchData();
               window.dispatchEvent(new Event('projects-updated'));
            }}
         />

         {activeToast && (
            <Toast
               title={activeToast.title}
               message={activeToast.message}
               type={activeToast.type}
               onClose={() => setActiveToast(null)}
            />
         )}
      </div>
   );
};

export default DashboardLayout;
