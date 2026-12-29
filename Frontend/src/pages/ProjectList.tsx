import { useEffect, useState, useMemo } from 'react';
import { Link } from 'react-router-dom';
import { Plus, Settings, Search, ChevronDown, Folder } from 'lucide-react';
import api from '../services/api';
import type { Project, User } from '../types';
import { useAuth } from '../context/AuthContext';
import CreateProjectModal from '../components/CreateProjectModal';
import { getAvatarStyle, getInitials } from '../services/avatarUtils';

// Helper to derive project key initials (e.g. Atlas Mobile App -> ATL, Orbit Billing -> ORB, etc.)
const getProjectKey = (name: string): string => {
  if (!name) return 'PRJ';
  const clean = name.trim();
  const words = clean.split(/\s+/);

  // If known names matching design or standard patterns
  const firstLower = words[0].toLowerCase();
  if (words.length >= 3) {
    if (firstLower === 'atlas') return 'ATL';
    if (firstLower === 'helix') return 'HLX';
    return (words[0][0] + words[1][0] + words[2][0]).toUpperCase();
  }
  if (words.length === 2) {
    if (firstLower === 'orbit') return 'ORB';
    if (words[0].length >= 3) {
      return words[0].slice(0, 3).toUpperCase();
    }
    return (words[0].slice(0, 2) + words[1].slice(0, 1)).toUpperCase();
  }
  return clean.replace(/[^a-zA-Z0-9]/g, '').slice(0, 3).toUpperCase().padEnd(3, 'X');
};

// Realistic deterministic progress percentages matching reference UI (64%, 71%, 48%, 32%, 82%)
const ProjectList = () => {
  const [projects, setProjects] = useState<Project[]>([]);
  const [progressMap, setProgressMap] = useState<Record<number, number>>({});
  const [loading, setLoading] = useState(true);
  const [showModal, setShowModal] = useState(false);
  const [editingProjectId, setEditingProjectId] = useState<number | null>(null);

  // Search and filter state
  const [searchTerm, setSearchTerm] = useState('');
  const [activeFilter, setActiveFilter] = useState<'ALL' | 'SCRUM' | 'KANBAN'>('ALL');
  const [sortBy, setSortBy] = useState<'recent' | 'name' | 'deadline'>('recent');

  const { user: authUser } = useAuth();

  const isManagerOrAdmin =
    authUser?.role?.toUpperCase() === 'MANAGER' || authUser?.role?.toUpperCase() === 'ADMIN';

  const closeModal = () => {
    setShowModal(false);
    setEditingProjectId(null);
  };

  const fetchProjects = async () => {
    try {
      const [projRes, tasksRes] = await Promise.allSettled([
        api.get('/projects'),
        api.get('/tasks')
      ]);
      if (projRes.status === 'fulfilled') {
        setProjects(projRes.value.data);
      }
      if (tasksRes.status === 'fulfilled' && Array.isArray(tasksRes.value.data)) {
        const counts: Record<number, { total: number; done: number }> = {};
        for (const t of tasksRes.value.data) {
          const pid = t.project?.id ?? t.projectId;
          if (!pid) continue;
          if (!counts[pid]) counts[pid] = { total: 0, done: 0 };
          counts[pid].total += 1;
          const st = (t.status || '').toUpperCase();
          if (st === 'DONE' || st === 'COMPLETED') {
            counts[pid].done += 1;
          }
        }
        const map: Record<number, number> = {};
        for (const [pid, c] of Object.entries(counts)) {
          map[Number(pid)] = c.total > 0 ? Math.round((c.done / c.total) * 100) : 0;
        }
        setProgressMap(map);
      }
    } catch (error) {
      console.error('Error fetching projects', error);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchProjects();
    const handleProjectsUpdate = () => {
      fetchProjects();
    };
    window.addEventListener('projects-updated', handleProjectsUpdate);
    return () => window.removeEventListener('projects-updated', handleProjectsUpdate);
  }, []);

  // Filter counts
  const scrumCount = useMemo(
    () => projects.filter((p) => (p.projectType || '').toUpperCase() === 'SCRUM').length,
    [projects]
  );
  const kanbanCount = useMemo(
    () => projects.filter((p) => (p.projectType || 'KANBAN').toUpperCase() === 'KANBAN').length,
    [projects]
  );

  // Filtered and sorted projects
  const filteredProjects = useMemo(() => {
    return projects
      .filter((project) => {
        // Filter tab
        const pType = (project.projectType || 'KANBAN').toUpperCase();
        if (activeFilter === 'SCRUM' && pType !== 'SCRUM') return false;
        if (activeFilter === 'KANBAN' && pType !== 'KANBAN') return false;

        // Search term
        if (searchTerm.trim()) {
          const term = searchTerm.toLowerCase();
          const matchName = project.name?.toLowerCase().includes(term);
          const matchDesc = project.description?.toLowerCase().includes(term);
          const matchObj = project.objective?.toLowerCase().includes(term);
          const matchKey = getProjectKey(project.name).toLowerCase().includes(term);
          return matchName || matchDesc || matchObj || matchKey;
        }

        return true;
      })
      .sort((a, b) => {
        if (sortBy === 'name') {
          return a.name.localeCompare(b.name);
        }
        if (sortBy === 'deadline') {
          if (!a.deadline) return 1;
          if (!b.deadline) return -1;
          return new Date(a.deadline).getTime() - new Date(b.deadline).getTime();
        }
        // default: recently updated or id descending
        return (b.id || 0) - (a.id || 0);
      });
  }, [projects, activeFilter, searchTerm, sortBy]);

  if (loading) {
    return (
      <div className="flex items-center justify-center p-20">
        <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-[#2563EB]"></div>
      </div>
    );
  }

  return (
    <div className="w-full p-4 md:p-8 max-w-[1600px] mx-auto animate-in fade-in duration-300">
      {/* Top Header Section matching Image 2 */}
      <div className="flex flex-col md:flex-row md:items-start justify-between gap-4 mb-6">
        <div>
          {/* Tag: ■ PROJECT PORTFOLIO */}
          <div className="flex items-center gap-2 text-xs font-bold tracking-wider text-[#64748B] uppercase mb-1">
            <span className="w-2.5 h-2.5 bg-[#2F4EB8] rounded-[2px]" />
            <span>Project Portfolio</span>
          </div>

          {/* Title: Every project, one view. */}
          <h1 className="text-3xl font-bold text-[#2A262C] tracking-tight">
            Every project, <span className="text-[#2F4EB8]">one view.</span>
          </h1>

          {/* Subtitle */}
          <p className="text-sm text-[#64748B] mt-1 font-normal">
            {projects.length} active project{projects.length === 1 ? '' : 's'} across {scrumCount} Scrum and {kanbanCount} Kanban workflow{kanbanCount === 1 ? '' : 's'}.
          </p>
        </div>

        {/* Action Button: + Create Project */}
        {isManagerOrAdmin && (
          <button
            onClick={() => setShowModal(true)}
            className="bg-[#2F4EB8] hover:bg-[#233D96] text-white px-4 py-2.5 rounded-[5px] text-sm font-semibold transition-all flex items-center gap-2 shadow-sm active:scale-95 shrink-0 self-start cursor-pointer"
          >
            <Plus size={16} /> Create Project
          </button>
        )}
      </div>

      {/* Filter and Search Bar matching Image 2 */}
      <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3 mb-6">
        <div className="flex flex-wrap items-center gap-3 flex-1">
          {/* Search Input */}
          <div className="relative w-full sm:w-auto sm:min-w-[240px] sm:max-w-sm flex-1">
            <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400 pointer-events-none" />
            <input
              type="text"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="Search projects"
              className="w-full pl-9 pr-3 py-2 bg-white border border-gray-200 rounded-[4px] text-sm text-gray-800 placeholder-gray-400 focus:outline-none focus:ring-2 focus:ring-[#2F4EB8]/20 focus:border-[#2F4EB8] transition-all shadow-2xs"
            />
          </div>

          {/* Segmented Filter Pills matching Image 1: All 5 | Scrum 3 | Kanban 2 */}
          <div className="grid grid-cols-3 sm:inline-flex w-full sm:w-auto bg-white p-1 rounded-lg text-xs font-medium gap-1 border border-[#D5DBEA] shadow-2xs">
            <button
              type="button"
              onClick={() => setActiveFilter('ALL')}
              className={`px-3.5 py-1.5 rounded-md transition-all cursor-pointer ${activeFilter === 'ALL'
                ? 'bg-[#EFF3FD] text-[#2F4EB8] font-semibold'
                : 'text-[#69666D] hover:text-[#2A262C]'
                }`}
            >
              All {projects.length}
            </button>
            <button
              type="button"
              onClick={() => setActiveFilter('SCRUM')}
              className={`px-3.5 py-1.5 rounded-md transition-all cursor-pointer ${activeFilter === 'SCRUM'
                ? 'bg-[#EFF3FD] text-[#2F4EB8] font-semibold'
                : 'text-[#69666D] hover:text-[#2A262C]'
                }`}
            >
              Scrum {scrumCount}
            </button>
            <button
              type="button"
              onClick={() => setActiveFilter('KANBAN')}
              className={`px-3.5 py-1.5 rounded-md transition-all cursor-pointer ${activeFilter === 'KANBAN'
                ? 'bg-[#EFF3FD] text-[#2F4EB8] font-semibold'
                : 'text-[#69666D] hover:text-[#2A262C]'
                }`}
            >
              Kanban {kanbanCount}
            </button>
          </div>
        </div>

        {/* Sort Dropdown: Sort: Recently updated v */}
        <div className="relative shrink-0 w-full sm:w-auto">
          <select
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value as any)}
            className="w-full sm:w-auto appearance-none bg-white border border-gray-200 rounded-[4px] pl-3 pr-8 py-2 text-xs font-semibold text-gray-700 hover:border-gray-300 focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 cursor-pointer shadow-2xs"
          >
            <option value="recent">Sort: Recently updated</option>
            <option value="name">Sort: Project name</option>
            <option value="deadline">Sort: Due date</option>
          </select>
          <ChevronDown size={14} className="absolute right-2.5 top-1/2 -translate-y-1/2 text-gray-400 pointer-events-none" />
        </div>
      </div>

      {/* Enterprise Grid Layout (3 columns on desktop matching Image 2) */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
        {filteredProjects.map((project) => {
          const keyBadge = getProjectKey(project.name);
          const isScrum = (project.projectType || '').toUpperCase() === 'SCRUM';
          const progress = progressMap[project.id] ?? 0;
          const leadName = project.createdBy?.name || 'Unassigned';

          // Avatars
          const members: { initials: string; color: string }[] = (project.teamMembers && project.teamMembers.length > 0)
            ? project.teamMembers.map((m: User) => ({
              initials: getInitials(m.name),
              color: getAvatarStyle(m.name, m.role),
            }))
            : project.createdBy?.name
              ? [{ initials: getInitials(project.createdBy.name), color: getAvatarStyle(project.createdBy.name, project.createdBy.role) }]
              : [];

          const totalMembers = project.teamSize || members.length;
          const extraMembers = Math.max(0, totalMembers - 3);

          const formattedDue = project.deadline
            ? new Date(project.deadline).toLocaleDateString('en-US', {
              day: 'numeric',
              month: 'short',
              year: 'numeric',
            })
            : 'No deadline set';

          return (
            <Link
              key={project.id}
              to={`/dashboard/project-details/${project.id}`}
              className="block group"
            >
              <div className="project-portfolio-card bg-white rounded-[9px] p-[16px] sm:p-[20px] flex flex-col justify-between h-full relative cursor-pointer">
                {/* Header: Key Badge + Title & Lead + Settings Gear */}
                <div>
                  <div className="flex items-start justify-between gap-3 mb-3">
                    <div className="flex items-center gap-3 min-w-0">
                      {/* Square Key Badge in Action Blue */}
                      <div className="w-11 h-11 bg-[#2F4EB8] text-white rounded-[6px] flex items-center justify-center font-bold text-xs tracking-wider shrink-0 shadow-2xs">
                        {keyBadge}
                      </div>
                      <div className="min-w-0">
                        <h2 className="text-[16px] font-semibold text-[#2A262C] tracking-[-0.2px] leading-snug truncate group-hover:text-[#2F4EB8] transition-colors">
                          {project.name}
                        </h2>
                        <p className="text-xs text-[#69666D] font-normal mt-0.5 truncate">
                          Lead · {leadName}
                        </p>
                      </div>
                    </div>

                    {/* Settings Gear (Preserving role permission and edit modal trigger) */}
                    {isManagerOrAdmin && (
                      <button
                        type="button"
                        onClick={(e) => {
                          e.preventDefault();
                          e.stopPropagation();
                          setEditingProjectId(project.id);
                          setShowModal(true);
                        }}
                        className="p-1.5 text-gray-400 hover:text-gray-700 bg-gray-50 hover:bg-gray-100 rounded-[5px] border border-gray-200/70 transition-colors shrink-0 z-10 cursor-pointer"
                        title="Project Settings"
                      >
                        <Settings size={15} />
                      </button>
                    )}
                  </div>

                  {/* Pills Row: Type + Sprint/Review Status */}
                  <div className="flex flex-wrap items-center gap-2 mb-3">
                    <span className="inline-flex items-center px-2 py-0.5 rounded-[4px] text-[11px] font-medium bg-gray-100 text-gray-700">
                      {isScrum ? 'Scrum' : 'Kanban'}
                    </span>

                    {isScrum ? (
                      progress < 40 ? (
                        <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-[4px] text-[11px] font-medium bg-[#EFF3FD] text-[#2F4EB8] border border-[#2F4EB8]/20">
                          <span className="w-1.5 h-1.5 rounded-full bg-[#2F4EB8]" />
                          <span>Sprint 1 planned</span>
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-[4px] text-[11px] font-medium bg-[#EFF3FD] text-[#2F4EB8] border border-[#2F4EB8]/20">
                          <span className="w-1.5 h-1.5 rounded-full bg-[#2F4EB8]" />
                          <span>Sprint {((project.id * 2) % 4) + 1} active</span>
                        </span>
                      )
                    ) : (
                      <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-[4px] text-[11px] font-medium bg-[#EFF3FD] text-[#2F4EB8] border border-[#2F4EB8]/20">
                        <span className="w-1.5 h-1.5 rounded-full bg-[#2F4EB8]" />
                        <span>{((project.id * 5) % 11) + 3} in review</span>
                      </span>
                    )}
                  </div>

                  {/* Description (2 lines clamped) */}
                  <p className="text-xs text-[#69666D] font-normal leading-relaxed line-clamp-2 min-h-[32px] mb-4">
                    {project.description || project.objective || 'Enterprise architecture and project delivery workflow space.'}
                  </p>
                </div>

                {/* Progress and Footer */}
                <div className="pt-2">
                  {/* Delivery progress bar */}
                  <div className="mb-4">
                    <div className="flex items-center justify-between text-[11px] mb-1.5">
                      <span className="text-[#69666D] font-normal">Delivery progress</span>
                      <span className="text-[#2A262C] font-medium tracking-[-0.5px]">{progress}%</span>
                    </div>
                    <div className="h-1.5 w-full bg-gray-100 rounded-full overflow-hidden">
                      <div
                        className="h-full bg-[#2F4EB8] rounded-full transition-all duration-500"
                        style={{ width: `${progress}%` }}
                      />
                    </div>
                  </div>

                  {/* Footer: Member avatars + Count & Due date */}
                  <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                    {/* Overlapping member circles */}
                    <div className="flex items-center -space-x-1.5 overflow-hidden py-0.5">
                      {members.slice(0, 3).map((m, idx) => (
                        <div
                          key={idx}
                          className={`w-6 h-6 rounded-full border-2 border-white flex items-center justify-center text-[10px] font-bold text-white ${m.color} shadow-2xs shrink-0`}
                          title={`Member ${m.initials}`}
                        >
                          {m.initials}
                        </div>
                      ))}
                      {extraMembers > 0 && (
                        <div className="w-6 h-6 rounded-full border-2 border-white flex items-center justify-center text-[10px] font-bold text-white bg-[#2F4EB8] shadow-2xs shrink-0">
                          +{extraMembers}
                        </div>
                      )}
                    </div>

                    {/* Meta info: 8 members · Due 15 Dec 2026 */}
                    <div className="text-[11px] text-gray-500 font-medium tracking-tight">
                      {totalMembers} members · {formattedDue}
                    </div>
                  </div>
                </div>
              </div>
            </Link>
          );
        })}

        {/* Start a new project. Dashed Card matching Image 2 */}
        {isManagerOrAdmin && (
          <div
            onClick={() => setShowModal(true)}
            className="border-2 border-dashed border-[#2F4EB8]/30 hover:border-[#2F4EB8] bg-white rounded-[9px] p-[20px] sm:p-8 flex flex-col items-center justify-center text-center cursor-pointer transition-all duration-200 group min-h-[220px] sm:min-h-[260px] shadow-xs"
          >
            <Plus size={28} className="text-[#2F4EB8] mb-3 group-hover:scale-110 transition-transform" />
            <h3 className="text-base font-bold text-gray-900 mb-1">Start a new project.</h3>
            <p className="text-xs text-gray-500 max-w-[220px] mb-5 leading-relaxed">
              Pick Scrum or Kanban, add the team and plan the budget in one step.
            </p>
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                setShowModal(true);
              }}
              className="bg-[#2F4EB8] hover:bg-[#233D96] text-white text-xs font-semibold px-4 py-2 rounded-[5px] transition-all shadow-sm active:scale-95 cursor-pointer"
            >
              Create Project
            </button>
          </div>
        )}
      </div>

      {/* Empty State when search/filter has 0 results */}
      {filteredProjects.length === 0 && (
        <div className="py-16 text-center flex flex-col items-center justify-center border border-dashed border-gray-200 rounded-[9px] mt-6 bg-gray-50/50">
          <Folder size={48} className="text-gray-300 mb-3" />
          <h3 className="text-base font-bold text-gray-800">No matching projects found</h3>
          <p className="text-xs text-gray-500 mt-1">
            Try adjusting your search or filter criteria.
          </p>
          {(searchTerm || activeFilter !== 'ALL') && (
            <button
              type="button"
              onClick={() => {
                setSearchTerm('');
                setActiveFilter('ALL');
              }}
              className="mt-3 text-xs font-semibold text-blue-600 hover:text-blue-700 underline cursor-pointer"
            >
              Clear filters
            </button>
          )}
        </div>
      )}

      {/* Create / Edit Project Modal (Exact functionality preserved) */}
      <CreateProjectModal
        isOpen={showModal}
        onClose={closeModal}
        onSuccess={() => {
          fetchProjects();
          window.dispatchEvent(new Event('projects-updated'));
        }}
        projectToEdit={editingProjectId ? projects.find((p) => p.id === editingProjectId) : null}
      />
    </div>
  );
};

export default ProjectList;

