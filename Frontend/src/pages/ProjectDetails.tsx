import { useEffect, useState, useMemo } from 'react';
import { useParams, Link } from 'react-router-dom';
import {
   ArrowRight,
   Layout,
   ListTodo,
   Map,
   BarChart3,
   Wallet,
   GitPullRequest,
   Calendar,
   Clock,
   Users
} from 'lucide-react';
import api from '../services/api';
import type { Project, User } from '../types';
import { useAuth } from '../context/AuthContext';
import { getAvatarStyle, getInitials } from '../services/avatarUtils';

const formatBudget = (val?: number) => {
   if (val === undefined || val === null) return '₹0';
   return new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 0 }).format(val);
};



const ProjectDetails = () => {
   const { id } = useParams<{ id: string }>();
   const { user: authUser } = useAuth();
   const isManagerOrAdmin = authUser?.role === 'MANAGER' || authUser?.role === 'ADMIN';
   const [project, setProject] = useState<Project | null>(null);
   const [stats, setStats] = useState<any>(null);
   const [financialSummary, setFinancialSummary] = useState<any>(null);
   const [loading, setLoading] = useState(true);

   useEffect(() => {
      const fetchProjectAndStats = async () => {
         try {
            const [projRes, statsRes, finRes] = await Promise.all([
               api.get('/projects'),
               api.get(`/stats/project/${id}`).catch(() => ({ data: null })),
               api.get(`/projects/${id}/financials`).catch(() => ({ data: null }))
            ]);
            const proj = projRes.data.find((p: Project) => p.id === Number(id));
            setProject(proj);
            setStats(statsRes.data);
            if (finRes?.data) {
               setFinancialSummary(finRes.data);
            }
         } catch (error) {
            console.error("Project fetch failure:", error);
         } finally {
            setLoading(false);
         }
      };
      fetchProjectAndStats();
   }, [id]);

   if (loading) return (
      <div className="min-h-screen flex items-center justify-center bg-white">
         <div className="flex flex-col items-center gap-4">
            <div className="w-10 h-10 border-4 border-[#2563EB] border-t-transparent rounded-full animate-spin"></div>
            <span className="text-xs font-bold text-gray-400 uppercase tracking-widest">Loading Project Details...</span>
         </div>
      </div>
   );

   if (!project) return (
      <div className="min-h-screen flex items-center justify-center bg-white">
         <div className="text-center">
            <h2 className="text-[22px] font-semibold text-[#2A262C] mb-2">Project Not Found</h2>
            <p className="text-gray-500 mb-6">The requested project ID does not exist in your workspace.</p>
            <Link to="/dashboard/projects" className="bg-[#2563EB] text-white px-6 py-2.5 rounded-lg text-sm font-semibold hover:bg-[#1D4ED8] transition-colors">
               Return to Projects
            </Link>
         </div>
      </div>
   );

   const isScrum = (project.projectType || '').toUpperCase() === 'SCRUM';
   const leadName = project.createdBy?.name || authUser?.name || 'Unassigned';
   const leadEmail = project.createdBy?.email || authUser?.email || '—';
   const leadRole = project.createdBy?.role || authUser?.role || 'MANAGER';

   // Team members with initials
   const teamMembersList = (project.teamMembers && project.teamMembers.length > 0)
      ? project.teamMembers.map((m: User) => ({
         name: m.name,
         initials: getInitials(m.name),
         color: getAvatarStyle(m.name, m.role)
      }))
      : [];

   const totalTeamSize = project.teamMembers?.length
      ? project.teamMembers.length + (project.createdBy && !project.teamMembers.some((m: User) => m.id === project.createdBy?.id) ? 1 : 0)
      : (project.teamSize || (project.createdBy ? 1 : 0));
   const extraMembersCount = Math.max(0, teamMembersList.length - 4);

   // Real calculations for progress & breakdown from stats
   const totalTasks = stats?.totalTasks ?? 0;
   const completedTasks = stats?.completedTasks ?? 0;
   const totalStoryPoints = stats?.activeSprint?.totalStoryPoints ?? 0;
   const completedStoryPoints = stats?.activeSprint?.completedStoryPoints ?? 0;
   const completionRate = totalStoryPoints > 0
      ? Math.min(100, Math.round((completedStoryPoints / totalStoryPoints) * 100))
      : (totalTasks > 0 ? Math.min(100, Math.round((completedTasks / totalTasks) * 100)) : 0);

   const sprintTitle = stats?.activeSprint?.name
      ? stats.activeSprint.name
      : (isScrum ? 'No Active Sprint' : 'Active Board');

   const sprintDateSubtitle = stats?.activeSprint?.dateRange
      ? `${stats.activeSprint.dateRange}${stats.activeSprint.daysLeft !== undefined ? ` · ${stats.activeSprint.daysLeft} days left` : ''}`
      : (stats?.activeSprint ? 'Active sprint in flight' : (isScrum ? 'No active sprint schedule' : 'Continuous Kanban delivery'));

   // 5 task breakdown counts
   const todoCount = stats?.activeSprint?.todoTasks ?? stats?.todoTasks ?? 0;
   const activeCount = stats?.activeSprint?.inProgressTasks ?? stats?.inProgressTasks ?? 0;
   const reviewCount = stats?.activeSprint?.inReviewTasks ?? stats?.inReviewTasks ?? 0;
   const uatCount = stats?.activeSprint?.uatTasks ?? stats?.uatTasks ?? 0;
   const doneCount = stats?.activeSprint?.doneTasks ?? stats?.completedTasks ?? completedTasks;

   return (
      <div className="w-full p-[16px] md:p-8 max-w-[1600px] mx-auto animate-in fade-in duration-300">
         {/* TOP BREADCRUMB & HEADER SECTION */}
         <div className="flex flex-col md:flex-row md:items-start justify-between gap-4 pb-5 sm:pb-6 border-b border-gray-200">
            <div className="min-w-0 flex-1 max-w-full">
               {/* Breadcrumb matching Image 2 */}
               <div className="flex items-center gap-2 text-xs text-gray-500 mb-2 min-w-0 flex-wrap">
                  <Link to="/dashboard/projects" className="hover:text-[#2F4EB8] transition-colors shrink-0">
                     Project Portfolio
                  </Link>
                  <span className="shrink-0">/</span>
                  <span className="text-[#2A262C] font-medium truncate max-w-[260px] sm:max-w-[420px] inline-block align-bottom" title={project.name}>
                     {project.name}
                  </span>
               </div>

               {/* Tag: ■ SCRUM PROJECT */}
               <div className="flex items-center gap-2 text-xs font-bold tracking-wider text-[#2A262C] uppercase mb-1">
                  <span className="w-2 h-2 bg-[#2F4EB8] rounded-[2px]" />
                  <span>{isScrum ? 'SCRUM PROJECT' : 'KANBAN PROJECT'}</span>
               </div>

               {/* Headline matching Image 2 */}
               <h1 className="text-2xl sm:text-3xl font-bold text-[#2A262C] tracking-tight leading-tight">
                  <span className="break-all [overflow-wrap:anywhere]" title={project.name}>
                     {project.name}
                  </span>
                  {', '}
                  <span className="text-[#2F4EB8] inline-block">
                     {isScrum ? (stats?.activeSprint?.name ? `${stats.activeSprint.name} in flight.` : 'Sprint in flight.') : 'Continuous flow.'}
                  </span>
               </h1>

               {/* Badges Row */}
               <div className="flex flex-wrap items-center gap-2 mt-2.5">
                  <span className="inline-flex items-center text-xs font-medium text-[#2A262C]">
                     {isScrum ? 'Scrum Project' : 'Kanban Project'}
                  </span>
                  <span className="inline-flex items-center gap-1.5 text-xs font-medium text-blue-700">
                     <span className="w-1.5 h-1.5 rounded-full bg-blue-600" />
                     <span>{isScrum ? 'Active Sprint' : 'Active Board'}</span>
                  </span>
                  <span className="inline-flex items-center text-xs font-medium text-gray-700">
                     {totalTeamSize} members
                  </span>
               </div>
            </div>

            {/* TOP ACTION BUTTONS matching Image 2 */}
            <div className="flex flex-wrap items-center gap-2.5 shrink-0 self-start mt-2 md:mt-0">
               {isScrum ? (
                  <Link
                     to={`/dashboard/backlog/${project.id}`}
                     className="px-3.5 py-2 bg-white hover:bg-gray-50 border border-gray-200 text-[#2F4EB8] font-semibold text-xs rounded-[5px] transition-colors shadow-2xs"
                  >
                     Backlog
                  </Link>
               ) : (
                  <Link
                     to={`/dashboard/roadmap/${project.id}`}
                     className="px-3.5 py-2 bg-white hover:bg-gray-50 border border-gray-200 text-[#2F4EB8] font-semibold text-xs rounded-[5px] transition-colors shadow-2xs"
                  >
                     Roadmap
                  </Link>
               )}

               <Link
                  to={`/dashboard/insights/${project.id}`}
                  className="px-3.5 py-2 bg-white hover:bg-gray-50 border border-gray-200 text-[#2F4EB8] font-semibold text-xs rounded-[5px] transition-colors shadow-2xs"
               >
                  Reports
               </Link>

               {isManagerOrAdmin && (
                  <Link
                     to={`/dashboard/financials/${project.id}`}
                     className="px-3.5 py-2 bg-white hover:bg-gray-50 border border-gray-200 text-[#2F4EB8] font-semibold text-xs rounded-[5px] transition-colors shadow-2xs"
                  >
                     Financials
                  </Link>
               )}

               <Link
                  to={isScrum ? `/dashboard/sprint-board/${project.id}` : `/dashboard/project/${project.id}`}
                  className="px-4 py-2 bg-[#2F4EB8] hover:bg-[#233D96] text-white font-semibold text-xs rounded-[5px] transition-all flex items-center gap-1.5 shadow-sm active:scale-95"
               >
                  <span>Open Board</span>
                  <ArrowRight size={14} />
               </Link>
            </div>
         </div>

         {/* 5 QUICK NAVIGATION CARDS */}
         <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3 sm:gap-4 my-5 sm:my-6">
            {/* Card 1: Board */}
            <Link
               to={isScrum ? `/dashboard/sprint-board/${project.id}` : `/dashboard/project/${project.id}`}
               className="bg-white border border-[#E3E8F3] hover:border-[#2F4EB8] hover:ring-1 hover:ring-[#2F4EB8] hover:shadow-[0_2px_12px_rgba(47,78,184,0.08)] rounded-[9px] p-[12px] sm:p-4 transition-all duration-150 flex flex-col justify-between cursor-pointer min-w-0"
            >
               <div className="text-[#2F4EB8] mb-3">
                  <Layout size={20} />
               </div>
               <div>
                  <h4 className="text-sm font-semibold text-[#2A262C] mb-0.5">Board</h4>
                  <p className="text-[10.5px] sm:text-[11px] font-bold text-[#69666D] uppercase tracking-[1.1px] sm:tracking-[1.2px]">OPEN ACTIVE BOARD</p>
               </div>
            </Link>

            {/* Card 2: Roadmap */}
            <Link
               to={`/dashboard/roadmap/${project.id}`}
               className="bg-white border border-[#E3E8F3] hover:border-[#2F4EB8] hover:ring-1 hover:ring-[#2F4EB8] hover:shadow-[0_2px_12px_rgba(47,78,184,0.08)] rounded-[9px] p-[12px] sm:p-4 transition-all duration-150 flex flex-col justify-between cursor-pointer min-w-0"
            >
               <div className="text-[#2F4EB8] mb-3">
                  <Map size={20} />
               </div>
               <div>
                  <h4 className="text-sm font-semibold text-[#2A262C] mb-0.5">Roadmap</h4>
                  <p className="text-[10.5px] sm:text-[11px] font-bold text-[#69666D] uppercase tracking-[1.1px] sm:tracking-[1.2px]">VIEW MILESTONES</p>
               </div>
            </Link>

            {/* Card 3: Budget & Costs */}
            <Link
               to={`/dashboard/financials/${project.id}`}
               className="bg-white border border-[#E3E8F3] hover:border-[#2F4EB8] hover:ring-1 hover:ring-[#2F4EB8] hover:shadow-[0_2px_12px_rgba(47,78,184,0.08)] rounded-[9px] p-[12px] sm:p-4 transition-all duration-150 flex flex-col justify-between cursor-pointer min-w-0"
            >
               <div className="text-[#2F4EB8] mb-3">
                  <Wallet size={20} />
               </div>
               <div>
                  <h4 className="text-sm font-semibold text-[#2A262C] mb-0.5">Budget & Costs</h4>
                  <p className="text-[10.5px] sm:text-[11px] font-bold text-[#69666D] uppercase tracking-[1.1px] sm:tracking-[1.2px]">FINANCIALS</p>
               </div>
            </Link>

            {/* Card 4: Delivery Flow */}
            <Link
               to={`/dashboard/insights/${project.id}?tab=Cycle Time`}
               className="bg-white border border-[#E3E8F3] hover:border-[#2F4EB8] hover:ring-1 hover:ring-[#2F4EB8] hover:shadow-[0_2px_12px_rgba(47,78,184,0.08)] rounded-[9px] p-[12px] sm:p-4 transition-all duration-150 flex flex-col justify-between cursor-pointer min-w-0"
            >
               <div className="text-[#2F4EB8] mb-3">
                  <GitPullRequest size={20} />
               </div>
               <div>
                  <h4 className="text-sm font-semibold text-[#2A262C] mb-0.5">Delivery Flow</h4>
                  <p className="text-[10.5px] sm:text-[11px] font-bold text-[#69666D] uppercase tracking-[1.1px] sm:tracking-[1.2px]">TRACK DELIVERY</p>
               </div>
            </Link>

            {/* Card 5: Reports */}
            <Link
               to={`/dashboard/insights/${project.id}`}
               className="bg-white border border-[#E3E8F3] hover:border-[#2F4EB8] hover:ring-1 hover:ring-[#2F4EB8] hover:shadow-[0_2px_12px_rgba(47,78,184,0.08)] rounded-[9px] p-[12px] sm:p-4 transition-all duration-150 flex flex-col justify-between cursor-pointer min-w-0 col-span-2 sm:col-span-1"
            >
               <div className="text-[#2F4EB8] mb-3">
                  <BarChart3 size={20} />
               </div>
               <div>
                  <h4 className="text-sm font-semibold text-[#2A262C] mb-0.5">Reports</h4>
                  <p className="text-[10.5px] sm:text-[11px] font-bold text-[#69666D] uppercase tracking-[1.1px] sm:tracking-[1.2px]">INSIGHTS & HEALTH</p>
               </div>
            </Link>
         </div>

         {/* MAIN 2-COLUMN LAYOUT matching Image 2 */}
         <div className="grid grid-cols-1 lg:grid-cols-5 gap-4 sm:gap-6">
            {/* LEFT COLUMN: About this project & Project lead and team */}
            <div className="lg:col-span-3 space-y-4 sm:space-y-6 min-w-0">
               {/* Card 1: About this project */}
               <div className="bg-white border border-[#E3E8F3] hover:border-[#2F4EB8] hover:ring-1 hover:ring-[#2F4EB8] hover:shadow-[0_2px_12px_rgba(47,78,184,0.08)] rounded-[9px] p-[16px] sm:p-6 shadow-2xs transition-all duration-150 min-w-0">
                  <h3 className="text-sm font-semibold text-[#2A262C] mb-2">About this project</h3>
                  <p className="text-xs text-gray-600 leading-relaxed mb-6 break-words [overflow-wrap:anywhere]">
                     {project.description || project.objective || 'No project description provided.'}
                  </p>

                  {/* 4-column Key Metadata row */}
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 pt-4 border-t border-[#E3E8F3]">
                     <div>
                        <p className="text-[11px] font-bold text-[#69666D] uppercase tracking-[1.2px]">CATEGORY</p>
                        <p className="text-xs font-semibold text-[#2A262C] mt-1">{project.category || '—'}</p>
                     </div>
                     <div>
                        <p className="text-[11px] font-bold text-[#69666D] uppercase tracking-[1.2px]">TOTAL BUDGET</p>
                        <p className="text-xs font-semibold text-[#2A262C] mt-1">
                           {formatBudget(financialSummary?.totalBudget ?? project.totalBudget)}
                        </p>
                     </div>
                     <div>
                        <p className="text-[11px] font-bold text-[#69666D] uppercase tracking-[1.2px]">HOURLY RATE</p>
                        <p className="text-xs font-semibold text-[#2A262C] mt-1">
                           {(financialSummary?.defaultHourlyRate ?? project.defaultHourlyRate)
                              ? `₹${Number(financialSummary?.defaultHourlyRate ?? project.defaultHourlyRate).toLocaleString('en-IN')} / hr`
                              : '—'}
                        </p>
                     </div>
                     <div>
                        <p className="text-[11px] font-bold text-[#69666D] uppercase tracking-[1.2px]">TEAM SIZE</p>
                        <p className="text-xs font-semibold text-[#2A262C] mt-1">{totalTeamSize} people</p>
                     </div>
                  </div>
               </div>

               {/* Card 2: Project lead and team matching Image 2 */}
               <div className="bg-white border border-[#E3E8F3] hover:border-[#2F4EB8] hover:ring-1 hover:ring-[#2F4EB8] hover:shadow-[0_2px_12px_rgba(47,78,184,0.08)] rounded-[9px] p-[16px] sm:p-6 shadow-2xs transition-all duration-150 min-w-0">
                  <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
                     <h3 className="text-sm font-semibold text-[#2A262C]">Project lead and team</h3>
                     <Link
                        to={`/dashboard/project-members/${project.id}`}
                        className="text-xs font-semibold text-[#2F4EB8] hover:text-[#233D96] transition-colors"
                     >
                        Manage team
                     </Link>
                  </div>

                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                     {/* Lead Info */}
                     <div className="flex items-center gap-4">
                        <div className={`w-14 h-14 rounded-full ${getAvatarStyle(leadName, leadRole)} flex items-center justify-center font-bold text-lg shadow-2xs shrink-0`}>
                           {getInitials(leadName)}
                        </div>
                        <div>
                           <div className="flex items-center gap-2">
                              <span className="text-sm font-bold text-[#2A262C]">{leadName}</span>
                              <span className="bg-[#EFF3FD] text-[#2F4EB8] border border-[#2F4EB8]/20 text-[10px] font-bold px-2 py-0.5 rounded uppercase">
                                 {leadRole}
                              </span>
                           </div>
                           <p className="text-xs text-gray-500 mt-0.5">{leadEmail}</p>
                           <p className="text-xs text-gray-500 mt-1">Approves submitted tasks and plans every sprint.</p>
                        </div>
                     </div>

                     {/* Overlapping Team Member Circles */}
                     <div className="flex items-center -space-x-1.5 overflow-hidden self-start sm:self-center py-1">
                        {teamMembersList.length > 0 ? (
                           <>
                              {teamMembersList.slice(0, 4).map((m, idx) => (
                                 <div
                                    key={idx}
                                    className={`w-7 h-7 rounded-full border-2 border-white flex items-center justify-center text-[10px] font-bold ${m.color} shadow-2xs shrink-0`}
                                    title={m.name}
                                 >
                                    {m.initials}
                                 </div>
                              ))}
                              {extraMembersCount > 0 && (
                                 <div className="w-7 h-7 rounded-full border-2 border-white flex items-center justify-center text-[10px] font-bold text-white bg-[#2F4EB8] shadow-2xs shrink-0">
                                    +{extraMembersCount}
                                 </div>
                              )}
                           </>
                        ) : (
                           <span className="text-xs text-gray-400">No members assigned</span>
                        )}
                     </div>
                  </div>
               </div>
            </div>

            {/* RIGHT COLUMN: Sprint Progress & Burndown Trend Chart Card matching Image 2 */}
            <div className="lg:col-span-2 min-w-0">
               <div className="bg-white border border-[#E3E8F3] hover:border-[#2F4EB8] hover:ring-1 hover:ring-[#2F4EB8] hover:shadow-[0_2px_12px_rgba(47,78,184,0.08)] rounded-[9px] p-[16px] sm:p-6 shadow-2xs flex flex-col justify-between h-full transition-all duration-150 min-w-0">
                  <div>
                     {/* Header: Sprint title + Active pill */}
                     <div className="flex items-start justify-between gap-2 mb-1">
                        <h3 className="text-sm font-bold text-[#2A262C]">{sprintTitle}</h3>
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[11px] font-semibold bg-[#EFF3FD] text-[#2F4EB8] border border-[#2F4EB8]/20 shrink-0">
                           <span className="w-1.5 h-1.5 rounded-full bg-[#2F4EB8]" />
                           <span>Active</span>
                        </span>
                     </div>

                     {/* Subtitle / Dates */}
                     <p className="text-xs text-gray-500 mb-4">
                        {sprintDateSubtitle}
                     </p>

                     {/* Story Points Progress */}
                     <div>
                        <div className="flex items-center justify-between text-xs mb-1.5">
                           <span className="text-gray-500">{completedStoryPoints} of {totalStoryPoints} story points</span>
                           <span className="font-bold text-[#2A262C]">{completionRate}%</span>
                        </div>
                        <div className="h-1.5 w-full bg-gray-100 rounded-full overflow-hidden mb-6">
                           <div
                              className="h-full bg-[#2F4EB8] rounded-full transition-all duration-500"
                              style={{ width: `${completionRate}%` }}
                           />
                        </div>
                     </div>

                     {/* Burndown / Trend Line Chart */}
                     <div className="py-2">
                        {totalStoryPoints === 0 && totalTasks === 0 ? (
                           <div className="h-32 flex flex-col items-center justify-center text-xs text-gray-400 border border-dashed border-gray-200 rounded-lg my-1 p-4 text-center">
                              <span>No tasks assigned to this sprint yet</span>
                              {isScrum && (
                                 <Link to={`/dashboard/backlog/${project.id}`} className="text-[#2F4EB8] font-semibold text-xs mt-1.5 hover:underline">
                                    Add tasks from Backlog &rarr;
                                 </Link>
                              )}
                           </div>
                        ) : (
                           <>
                              <div className="relative w-full h-32">
                                 <svg className="w-full h-full overflow-visible" viewBox="0 0 320 120" preserveAspectRatio="none">
                                    <defs>
                                       <linearGradient id="remainingGrad" x1="0" y1="0" x2="0" y2="1">
                                          <stop offset="0%" stopColor="#2F4EB8" stopOpacity="0.14" />
                                          <stop offset="100%" stopColor="#2F4EB8" stopOpacity="0" />
                                       </linearGradient>
                                    </defs>

                                    {/* Ideal Burn Line (Periwinkle dashed line) */}
                                    <line
                                       x1="10"
                                       y1="20"
                                       x2="310"
                                       y2="100"
                                       stroke="#A9C3F2"
                                       strokeWidth="2"
                                       strokeDasharray="4 4"
                                    />

                                    {/* Dynamic Remaining Work Curve */}
                                    {(() => {
                                       const progressRatio = Math.min(1, Math.max(0, completionRate / 100));
                                       const currentX = Math.round(10 + Math.max(progressRatio, 0.05) * 300);
                                       const currentY = Math.round(20 + progressRatio * 80);
                                       const midX = Math.round((10 + currentX) / 2);
                                       const pathD = progressRatio === 0
                                          ? `M 10 20 L 310 20`
                                          : `M 10 20 Q ${midX} 20, ${currentX} ${currentY}`;
                                       const areaD = progressRatio === 0
                                          ? `M 10 20 L 310 20 L 310 110 L 10 110 Z`
                                          : `M 10 20 Q ${midX} 20, ${currentX} ${currentY} L ${currentX} 110 L 10 110 Z`;
                                       return (
                                          <>
                                             <path d={areaD} fill="url(#remainingGrad)" />
                                             <path d={pathD} fill="none" stroke="#2F4EB8" strokeWidth="2.5" strokeLinecap="round" />
                                             <circle cx={progressRatio === 0 ? 10 : currentX} cy={progressRatio === 0 ? 20 : currentY} r="4.5" fill="#2F4EB8" stroke="#FFFFFF" strokeWidth="2" />
                                          </>
                                       );
                                    })()}
                                 </svg>
                              </div>

                              {/* Chart Legend */}
                              <div className="flex items-center gap-4 text-[11px] text-gray-500 font-medium mt-1">
                                 <div className="flex items-center gap-1.5">
                                    <span className="w-2.5 h-2.5 bg-[#2F4EB8] rounded-xs" />
                                    <span>Remaining</span>
                                 </div>
                                 <div className="flex items-center gap-1.5">
                                    <span className="w-2.5 h-2.5 bg-[#A9C3F2] rounded-xs" />
                                    <span>Ideal</span>
                                 </div>
                              </div>
                           </>
                        )}
                     </div>
                  </div>

                  {/* Bottom 5-Stat Task Breakdown Breakdown matching Image 2 */}
                  <div className="grid grid-cols-5 gap-1 sm:gap-2 pt-4 sm:pt-5 border-t border-gray-100 text-center mt-4">
                     <div>
                        <div className="text-base font-medium tracking-[-0.5px] text-[#2A262C]">{todoCount}</div>
                        <div className="text-[11px] text-[#69666D] font-normal mt-0.5">To do</div>
                     </div>
                     <div>
                        <div className="text-base font-medium tracking-[-0.5px] text-[#2A262C]">{activeCount}</div>
                        <div className="text-[11px] text-[#69666D] font-normal mt-0.5">Active</div>
                     </div>
                     <div>
                        <div className="text-base font-medium tracking-[-0.5px] text-[#2A262C]">{reviewCount}</div>
                        <div className="text-[11px] text-[#69666D] font-normal mt-0.5">Review</div>
                     </div>
                     <div>
                        <div className="text-base font-medium tracking-[-0.5px] text-[#2A262C]">{uatCount}</div>
                        <div className="text-[11px] text-[#69666D] font-normal mt-0.5">UAT</div>
                     </div>
                     <div>
                        <div className="text-base font-medium tracking-[-0.5px] text-[#2A262C]">{doneCount}</div>
                        <div className="text-[11px] text-[#69666D] font-normal mt-0.5">Done</div>
                     </div>
                  </div>
               </div>
            </div>
         </div>
      </div>
   );
};

export default ProjectDetails;

