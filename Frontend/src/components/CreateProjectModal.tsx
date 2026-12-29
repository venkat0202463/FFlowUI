import React, { useState, useEffect, useMemo, useRef } from 'react';
import { X, ChevronDown, ChevronUp, Zap, Calendar, Plus, Check, Search } from 'lucide-react';
import api from '../services/api';
import type { Project, User } from '../types';
import { useNotifications } from '../context/NotificationContext';
import { useAuth } from '../context/AuthContext';
import { getAvatarStyle, getInitials } from '../services/avatarUtils';

interface CreateProjectModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSuccess: () => void;
  projectToEdit?: Project | null;
}

const CreateProjectModal: React.FC<CreateProjectModalProps> = ({
  isOpen,
  onClose,
  onSuccess,
  projectToEdit
}) => {
  const { addNotification } = useNotifications();
  const { user: authUser } = useAuth();
  const [onboardedUsers, setOnboardedUsers] = useState<User[]>([]);
  const [isAdvancedOpen, setIsAdvancedOpen] = useState(true);

  // Search & dropdown states
  const [userSearch, setUserSearch] = useState('');
  const [isUserDropdownOpen, setIsUserDropdownOpen] = useState(false);
  const [selectedLead, setSelectedLead] = useState<User | null>(null);
  const [isLeadDropdownOpen, setIsLeadDropdownOpen] = useState(false);
  const [leadSearch, setLeadSearch] = useState('');
  const [deadlineError, setDeadlineError] = useState(false);
  const [existingProjectNames, setExistingProjectNames] = useState<string[]>([]);

  const [newProject, setNewProject] = useState({
    name: '',
    description: '',
    objective: 'Grow partner revenue',
    teamSize: 1,
    deadline: '',
    projectType: 'KANBAN',
    category: 'Customer-facing',
    teamMembers: [] as User[],
    totalBudget: 0,
    contingencyPercent: 0,
    defaultHourlyRate: 0,
    budgetAllocationMethod: 'STORY_POINT_WEIGHTED'
  });

  const [activeUserIndex, setActiveUserIndex] = useState(0);
  const [activeLeadIndex, setActiveLeadIndex] = useState(0);

  const leadDropdownRef = useRef<HTMLDivElement>(null);
  const userDropdownRef = useRef<HTMLDivElement>(null);
  const deadlineInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (isOpen && !projectToEdit) {
      api.get<Project[]>('/projects')
        .then(res => {
          setExistingProjectNames((res.data || []).map(p => (p.name || '').trim().toLowerCase()));
        })
        .catch(() => {});
    }
  }, [isOpen, projectToEdit]);

  const isDuplicateName = useMemo(() => {
    if (projectToEdit) return false;
    const trimmed = newProject.name.trim().toLowerCase();
    return trimmed.length > 0 && existingProjectNames.includes(trimmed);
  }, [newProject.name, existingProjectNames, projectToEdit]);

  const openDeadlinePicker = () => {
    if (deadlineInputRef.current) {
      try {
        if (typeof deadlineInputRef.current.showPicker === 'function') {
          deadlineInputRef.current.showPicker();
        } else {
          deadlineInputRef.current.focus();
        }
      } catch (e) {
        deadlineInputRef.current.focus();
      }
    }
  };

  useEffect(() => {
    setActiveUserIndex(0);
  }, [userSearch, isUserDropdownOpen]);

  useEffect(() => {
    setActiveLeadIndex(0);
  }, [leadSearch, isLeadDropdownOpen]);

  // Click outside listener for dropdowns
  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (leadDropdownRef.current && !leadDropdownRef.current.contains(event.target as Node)) {
        setIsLeadDropdownOpen(false);
      }
      if (userDropdownRef.current && !userDropdownRef.current.contains(event.target as Node)) {
        setIsUserDropdownOpen(false);
      }
    };
    if (isLeadDropdownOpen || isUserDropdownOpen) {
      document.addEventListener('mousedown', handleClickOutside);
    }
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
    };
  }, [isLeadDropdownOpen, isUserDropdownOpen]);

  useEffect(() => {
    if (isOpen) {
      fetchUsers();
      if (projectToEdit) {
        setNewProject({
          name: projectToEdit.name || '',
          description: projectToEdit.description || '',
          objective: projectToEdit.objective || 'Grow partner revenue',
          teamSize: projectToEdit.teamSize || 1,
          deadline: projectToEdit.deadline || '',
          projectType: projectToEdit.projectType || 'KANBAN',
          category: projectToEdit.category || 'Customer-facing',
          teamMembers: projectToEdit.teamMembers || [],
          totalBudget: projectToEdit.totalBudget || 0,
          contingencyPercent: projectToEdit.contingencyPercent || 0,
          defaultHourlyRate: projectToEdit.defaultHourlyRate || 0,
          budgetAllocationMethod: projectToEdit.budgetAllocationMethod || 'STORY_POINT_WEIGHTED'
        });
        setSelectedLead(projectToEdit.createdBy || authUser || null);
      } else {
        resetForm();
        setSelectedLead(authUser || null);
      }
      setLeadSearch('');
      setIsLeadDropdownOpen(false);
      setUserSearch('');
      setIsUserDropdownOpen(false);
    }
  }, [isOpen, projectToEdit, authUser]);

  const fetchUsers = async () => {
    try {
      const { data } = await api.get('/auth/users');
      setOnboardedUsers(data);
    } catch (error) {
      console.error('Error fetching users', error);
    }
  };

  const resetForm = () => {
    setNewProject({
      name: '',
      description: '',
      objective: 'Grow partner revenue',
      teamSize: 1,
      deadline: '',
      projectType: 'KANBAN',
      category: 'Customer-facing',
      teamMembers: [],
      totalBudget: 0,
      contingencyPercent: 0,
      defaultHourlyRate: 0,
      budgetAllocationMethod: 'STORY_POINT_WEIGHTED'
    });
    setSelectedLead(authUser || null);
    setDeadlineError(false);
    setLeadSearch('');
    setIsLeadDropdownOpen(false);
    setUserSearch('');
    setIsUserDropdownOpen(false);
    setIsAdvancedOpen(true);
  };

  const handleClose = () => {
    resetForm();
    onClose();
  };

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newProject.name.trim()) {
      addNotification('Error', 'Project name is required', 'error');
      return;
    }
    if (newProject.name.trim().length > 80) {
      addNotification('Error', 'Project name cannot exceed 80 characters', 'error');
      return;
    }
    if (!newProject.deadline) {
      setDeadlineError(true);
      addNotification('Error', 'Target deadline is required', 'error');
      return;
    }
    try {
      const currentLeadId = selectedLead?.id || authUser?.id;
      if (!projectToEdit) {
        const existingRes = await api.get<Project[]>('/projects');
        const trimmedName = newProject.name.trim().toLowerCase();
        const duplicate = (existingRes.data || []).some(
          p => p.name?.trim().toLowerCase() === trimmedName
        );
        if (duplicate) {
          addNotification('Error', 'A project with this name already exists', 'error');
          return;
        }
      }
      if (projectToEdit) {
        await api.put(`/projects/${projectToEdit.id}`, {
          ...newProject,
          leadId: currentLeadId,
          deadline: newProject.deadline === '' ? null : newProject.deadline,
          teamMembers: newProject.teamMembers.map(member => ({ id: member.id })),
          teamSize: newProject.teamMembers.length + 1
        });
        addNotification('Project Updated', `${newProject.name} configuration saved.`, 'success');
      } else {
        const response = await api.post('/projects', {
          ...newProject,
          leadId: currentLeadId,
          teamMembers: newProject.teamMembers.map(member => ({ id: member.id })),
          teamSize: newProject.teamMembers.length + 1
        });
        const createdProject = response.data;
        // Initialize default columns based on project type
        const defaultColumns =
          newProject.projectType === 'KANBAN'
            ? ['To Do', 'In Progress', 'In Review', 'Done']
            : ['To Do', 'In Progress', 'Done'];

        await Promise.all(
          defaultColumns.map((name, index) =>
            api.post('/columns', {
              projectId: createdProject.id,
              name: name,
              orderIndex: index
            })
          )
        );

        addNotification(
          'Project Created',
          `${newProject.name} is now ready with default workflow.`,
          'success'
        );
      }

      onSuccess();
      handleClose();
      if (projectToEdit) {
        window.location.reload();
      }
    } catch (error: any) {
      console.error('Error', error);
      const message = error.response?.data?.message || error.message || 'Operation failed';
      addNotification('Error', message, 'error');
    }
  };

  const allAvailableUsers = useMemo(() => {
    const list = [...onboardedUsers];
    if (authUser && !list.some(u => u.id === authUser.id)) {
      list.unshift(authUser);
    }
    return list;
  }, [onboardedUsers, authUser]);

  // Only users with MANAGER or ADMIN role can be selected as Project Lead
  const availableManagers = useMemo(() => {
    return allAvailableUsers.filter(u => {
      const roleUpper = (u.role || '').toUpperCase();
      return roleUpper === 'MANAGER' || roleUpper === 'ADMIN';
    });
  }, [allAvailableUsers]);

  const leadQuery = leadSearch.toLowerCase().replace(/ee/g, 'i');
  const filteredLeads = availableManagers.filter(
    u =>
      u.name.toLowerCase().startsWith(leadQuery) ||
      u.email.toLowerCase().startsWith(leadQuery) ||
      u.name.toLowerCase().includes(leadQuery) ||
      u.email.toLowerCase().includes(leadQuery)
  );

  const query = userSearch.toLowerCase().replace(/ee/g, 'i');
  const currentLeadId = selectedLead?.id || authUser?.id;
  const filteredUsers = onboardedUsers.filter(
    u =>
      (u.name.toLowerCase().startsWith(query) ||
        u.email.toLowerCase().startsWith(query) ||
        u.name.toLowerCase().includes(query) ||
        u.email.toLowerCase().includes(query)) &&
      !newProject.teamMembers.find(m => m.id === u.id) &&
      u.id !== currentLeadId
  );

  // Compute key badge from project name
  const computedKey = useMemo(() => {
    if (!newProject.name.trim()) return 'MPP';
    const words = newProject.name.trim().split(/\s+/).filter(Boolean);
    if (words.length >= 2) {
      return words
        .slice(0, 3)
        .map(w => w[0].toUpperCase())
        .join('');
    }
    return newProject.name.trim().slice(0, 3).toUpperCase();
  }, [newProject.name]);



  // Helper for date display format
  const formatDateDisplay = (dateStr: string) => {
    if (!dateStr) return '';
    try {
      const parts = dateStr.split('-');
      if (parts.length === 3) {
        const year = parseInt(parts[0]);
        const month = parseInt(parts[1]) - 1;
        const day = parseInt(parts[2]);
        const date = new Date(year, month, day);
        return date.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
      }
      return dateStr;
    } catch {
      return dateStr;
    }
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 bg-black/50 backdrop-blur-[2px] flex items-center justify-center z-[2000] p-[12px] sm:p-6 overflow-y-auto">
      <div className="bg-white rounded-[11px] max-w-[940px] w-full max-h-[92dvh] sm:max-h-[92vh] flex flex-col shadow-2xl border border-[#E3E8F3] overflow-hidden animate-in fade-in zoom-in-95 duration-200 my-auto font-sans">
        {/* Header */}
        <div className="px-[16px] sm:px-7 pt-[16px] sm:pt-6 pb-[14px] sm:pb-4 border-b border-[#E3E8F3] flex items-start justify-between gap-3 shrink-0 bg-white">
          <div className="min-w-0">
            <div className="flex items-center gap-1.5 mb-1.5">
              <span className="w-2.5 h-2.5 bg-[#3E60DA] rounded-[2px] shrink-0" />
              <span className="text-[11px] font-bold text-[#69666D] tracking-[1.4px] uppercase">
                NEW PROJECT
              </span>
            </div>
            <h2 className="text-[19px] sm:text-[22px] font-semibold text-[#2A262C] tracking-[-0.5px] leading-snug">
              {projectToEdit ? (
                <>Edit project, <span className="text-[#3E60DA]">configuration updated.</span></>
              ) : (
                <>Set up a project, <span className="text-[#3E60DA]">budget included.</span></>
              )}
            </h2>
          </div>
          <button
            onClick={handleClose}
            className="border border-[#E3E8F3] rounded-[5px] p-1.5 text-[#69666D] hover:text-[#2A262C] hover:bg-[#F8FAFE] transition-colors cursor-pointer shrink-0"
            title="Close"
          >
            <X size={18} />
          </button>
        </div>

        {/* Modal Body */}
        <div className="flex-1 overflow-y-auto p-[16px] sm:p-7 custom-scrollbar bg-white">
          <form onSubmit={handleCreate} id="create-project-form">
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-5 sm:gap-6 items-start">
              {/* Left Column: Core Details */}
              <div className="space-y-4">
                {/* Template Selection */}
                <div className="space-y-1.5">
                  <label className="text-[13px] font-semibold text-[#2A262C]">
                    Template <span className="text-[#B42318]">*</span>
                  </label>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 sm:gap-3">
                    {/* Scrum Card */}
                    <div
                      onClick={() => setNewProject({ ...newProject, projectType: 'SCRUM' })}
                      className={`p-3 rounded-[8px] flex items-center gap-3 cursor-pointer transition-all ${newProject.projectType === 'SCRUM'
                        ? 'border-2 border-[#2F4EB8] bg-[#EFF3FD]/30'
                        : 'border border-[#E3E8F3] hover:border-[#2F4EB8] bg-white'
                        }`}
                    >
                      <div className="text-[#2F4EB8] flex items-center justify-center shrink-0">
                        <Zap size={18} />
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className={`text-[14px] font-semibold tracking-[-0.1px] leading-tight ${newProject.projectType === 'SCRUM' ? 'text-[#2F4EB8]' : 'text-[#2A262C]'}`}>Scrum</div>
                        <div className={`text-[11px] font-normal truncate mt-0.5 ${newProject.projectType === 'SCRUM' ? 'text-[#2F4EB8]' : 'text-[#69666D]'}`}>
                          {newProject.projectType === 'SCRUM' ? 'Sprints, backlog · Selected' : 'Sprints, backlog, burndown'}
                        </div>
                      </div>
                    </div>

                    {/* Kanban Card */}
                    <div
                      onClick={() => setNewProject({ ...newProject, projectType: 'KANBAN' })}
                      className={`p-3 rounded-[8px] flex items-center gap-3 cursor-pointer transition-all ${newProject.projectType === 'KANBAN'
                        ? 'border-2 border-[#2F4EB8] bg-white'
                        : 'border border-[#E3E8F3] hover:border-[#2F4EB8] bg-white'
                        }`}
                    >
                      <div className="text-[#2F4EB8] flex items-center justify-center shrink-0">
                        <svg
                          width="18"
                          height="18"
                          viewBox="0 0 24 24"
                          fill="none"
                          stroke="currentColor"
                          strokeWidth="2"
                          strokeLinecap="round"
                          strokeLinejoin="round"
                        >
                          <rect x="3" y="3" width="18" height="18" rx="2" />
                          <path d="M8 7v7" />
                          <path d="M12 7v4" />
                          <path d="M16 7v9" />
                        </svg>
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className={`text-[14px] font-semibold tracking-[-0.1px] leading-tight ${newProject.projectType === 'KANBAN' ? 'text-[#2F4EB8]' : 'text-[#2A262C]'}`}>Kanban</div>
                        <div className={`text-[11px] font-normal truncate mt-0.5 ${newProject.projectType === 'KANBAN' ? 'text-[#2F4EB8]' : 'text-[#69666D]'}`}>
                          {newProject.projectType === 'KANBAN'
                            ? 'Continuous flow · Selected'
                            : 'Continuous flow'}
                        </div>
                      </div>
                    </div>
                  </div>
                </div>

                {/* Project Name */}
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between">
                    <label className="text-[13px] font-semibold text-[#2A262C]">
                      Project name <span className="text-[#B42318]">*</span>
                    </label>
                    <span className="text-[11px] font-medium text-[#69666D]">
                      {newProject.name.length}/80
                    </span>
                  </div>
                  <div className="relative">
                    <input
                      type="text"
                      maxLength={80}
                      className={`w-full px-3.5 py-2.5 pr-24 border rounded-[6px] text-sm text-[#2A262C] outline-none transition-colors h-10 font-normal placeholder:text-[#69666D] ${
                        isDuplicateName
                          ? 'border-[#B42318] focus:border-[#B42318]'
                          : 'border-[#8A96A6] focus:border-[#2F4EB8]'
                      }`}
                      placeholder="e.g. Meridian Partner Portal"
                      value={newProject.name}
                      onChange={e => setNewProject({ ...newProject, name: e.target.value.slice(0, 80) })}
                    />
                    <div className="absolute right-2.5 top-1/2 -translate-y-1/2 px-2 py-0.5 bg-[#F8FAFE] border border-[#E3E8F3] text-[#69666D] text-xs font-semibold rounded-[4px] pointer-events-none">
                      Key {computedKey}
                    </div>
                  </div>
                  {isDuplicateName && (
                    <p className="text-xs font-medium text-[#B42318]">
                      A project with this name already exists
                    </p>
                  )}
                </div>

                {/* Description */}
                <div className="space-y-1.5">
                  <label className="text-[13px] font-semibold text-[#2A262C]">Description</label>
                  <textarea
                    className="w-full px-3.5 py-2.5 border border-[#8A96A6] focus:border-[#2F4EB8] rounded-[6px] text-sm text-[#2A262C] outline-none transition-colors h-24 resize-none font-normal placeholder:text-[#69666D]"
                    placeholder="A self-serve portal where reseller partners register deals, download collateral and track commissions."
                    value={newProject.description}
                    onChange={e => setNewProject({ ...newProject, description: e.target.value })}
                  />
                </div>

                {/* Project Lead */}
                <div className="space-y-1.5 relative" ref={leadDropdownRef}>
                  <label className="text-[13px] font-semibold text-[#2A262C]">
                    Project lead <span className="text-[#B42318]">*</span>
                  </label>
                  <div
                    onClick={() => {
                      setIsLeadDropdownOpen(!isLeadDropdownOpen);
                      setIsUserDropdownOpen(false);
                      setLeadSearch('');
                    }}
                    className="w-full px-3 py-2 border border-[#8A96A6] hover:border-[#2F4EB8] rounded-[6px] flex items-center justify-between bg-white cursor-pointer h-10 transition-colors"
                  >
                    <div className="flex items-center gap-2 truncate">
                      <div className={`w-6 h-6 rounded-full ${getAvatarStyle(selectedLead ? selectedLead.name : (authUser ? authUser.name : 'PL'))} text-[10px] font-bold flex items-center justify-center uppercase shrink-0`}>
                        {selectedLead ? getInitials(selectedLead.name) : (authUser ? getInitials(authUser.name) : 'PL')}
                      </div>
                      <span className="text-sm font-medium text-[#2A262C] truncate">
                        {selectedLead?.name || authUser?.name || 'Select manager'}
                      </span>
                      <span className="text-[10px] font-bold uppercase tracking-wider bg-[#EFF3FD] text-[#2F4EB8] px-1.5 py-0.5 rounded shrink-0">
                        {selectedLead?.role || 'MANAGER'}
                      </span>
                    </div>
                    <ChevronDown
                      size={14}
                      className={`text-[#69666D] transition-transform ${isLeadDropdownOpen ? 'rotate-180' : ''}`}
                    />
                  </div>

                  {/* Project Lead Dropdown Menu */}
                  {isLeadDropdownOpen && (
                    <div className="absolute top-full left-0 right-0 mt-1.5 bg-white border border-[#E3E8F3] rounded-[8px] shadow-2xl z-[2200] max-h-56 overflow-y-auto custom-scrollbar p-2 animate-in fade-in slide-in-from-top-1 duration-150">
                      <div className="relative mb-2">
                        <Search size={14} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-[#69666D]" />
                        <input
                          autoFocus
                          type="text"
                          placeholder="Search manager..."
                          className="w-full pl-8 pr-3 py-1.5 text-xs border border-[#E3E8F3] rounded-[4px] outline-none focus:border-[#2F4EB8] text-[#2A262C]"
                          value={leadSearch}
                          onChange={e => setLeadSearch(e.target.value)}
                          onClick={e => e.stopPropagation()}
                          onKeyDown={e => {
                            if (e.key === 'ArrowDown') {
                              e.preventDefault();
                              if (filteredLeads.length > 0) {
                                setActiveLeadIndex(prev => (prev + 1) % filteredLeads.length);
                              }
                            } else if (e.key === 'ArrowUp') {
                              e.preventDefault();
                              if (filteredLeads.length > 0) {
                                setActiveLeadIndex(
                                  prev => (prev - 1 + filteredLeads.length) % filteredLeads.length
                                );
                              }
                            } else if (e.key === 'Enter') {
                              e.preventDefault();
                              if (filteredLeads.length > 0 && activeLeadIndex >= 0 && activeLeadIndex < filteredLeads.length) {
                                const selected = filteredLeads[activeLeadIndex];
                                setSelectedLead(selected);
                                if (newProject.teamMembers.some(m => m.id === selected.id)) {
                                  setNewProject({
                                    ...newProject,
                                    teamMembers: newProject.teamMembers.filter(m => m.id !== selected.id)
                                  });
                                }
                                setIsLeadDropdownOpen(false);
                              }
                            } else if (e.key === 'Escape') {
                              setIsLeadDropdownOpen(false);
                            }
                          }}
                        />
                      </div>
                      <div className="space-y-1">
                        {filteredLeads.map((user, idx) => {
                          const isSelected = (selectedLead?.id || authUser?.id) === user.id;
                          return (
                            <div
                              key={user.id}
                              onMouseEnter={() => setActiveLeadIndex(idx)}
                              onClick={() => {
                                setSelectedLead(user);
                                if (newProject.teamMembers.some(m => m.id === user.id)) {
                                  setNewProject({
                                    ...newProject,
                                    teamMembers: newProject.teamMembers.filter(m => m.id !== user.id)
                                  });
                                }
                                setIsLeadDropdownOpen(false);
                              }}
                              className={`px-2.5 py-1.5 rounded-[4px] flex items-center justify-between cursor-pointer transition-colors ${activeLeadIndex === idx ? 'bg-[#EFF3FD]' : 'hover:bg-[#F8FAFE]'
                                }`}
                            >
                              <div className="flex items-center gap-2 min-w-0">
                                <div className={`w-6 h-6 rounded-full ${getAvatarStyle(user.name, user.role)} text-[10px] font-bold flex items-center justify-center uppercase shrink-0`}>
                                  {getInitials(user.name)}
                                </div>
                                <div className="truncate">
                                  <div className="text-xs font-semibold text-[#2A262C] truncate">
                                    {user.name}
                                  </div>
                                  <div className="text-[10px] text-[#69666D] truncate">{user.email}</div>
                                </div>
                              </div>
                              <div className="flex items-center gap-2 shrink-0">
                                <span className="text-[9px] font-bold uppercase tracking-wider bg-[#EFF3FD] text-[#2F4EB8] px-1.5 py-0.5 rounded">
                                  {user.role || 'MANAGER'}
                                </span>
                                {isSelected && <Check size={14} className="text-[#2F4EB8]" />}
                              </div>
                            </div>
                          );
                        })}
                        {filteredLeads.length === 0 && (
                          <div className="p-3 text-center text-xs text-[#69666D]">
                            No managers found {leadSearch ? `matching "${leadSearch}"` : ''}
                          </div>
                        )}
                      </div>
                    </div>
                  )}
                </div>

                {/* Team Members */}
                <div className="space-y-1.5 relative" ref={userDropdownRef}>
                  <label className="text-[13px] font-semibold text-[#2A262C]">Team members</label>
                  <div className="w-full px-3 py-2 border border-[#8A96A6] rounded-[6px] min-h-[42px] flex items-center flex-wrap gap-2 bg-white">
                    {/* Selected Member Chips */}
                    {newProject.teamMembers.map(member => (
                      <div
                        key={member.id}
                        className="inline-flex items-center gap-1.5 bg-[#EFF3FD] border border-[#E3E8F3] px-2 py-1 rounded-[6px] text-xs font-medium text-[#2F4EB8] transition-all"
                      >
                        <div
                          className={`w-5 h-5 rounded-full ${getAvatarStyle(member.name, member.role)} text-[9px] font-bold flex items-center justify-center uppercase shrink-0`}
                        >
                          {getInitials(member.name)}
                        </div>
                        <span className="truncate max-w-[110px] text-[#2F4EB8]">{member.name}</span>
                        <X
                          size={12}
                          className="text-[#69666D] hover:text-[#B42318] cursor-pointer ml-0.5"
                          onClick={e => {
                            e.stopPropagation();
                            setNewProject({
                              ...newProject,
                              teamMembers: newProject.teamMembers.filter(m => m.id !== member.id)
                            });
                          }}
                        />
                      </div>
                    ))}

                    {/* Add Member Button */}
                    <button
                      type="button"
                      onClick={() => {
                        setIsUserDropdownOpen(!isUserDropdownOpen);
                        setIsLeadDropdownOpen(false);
                        setUserSearch('');
                      }}
                      className="text-xs font-medium text-[#69666D] hover:text-[#2F4EB8] flex items-center gap-1 px-1.5 py-0.5 rounded hover:bg-[#F8FAFE] cursor-pointer transition-colors"
                    >
                      <Plus size={13} />
                      Add member
                    </button>
                  </div>

                  {/* Add Member Dropdown */}
                  {isUserDropdownOpen && (
                    <div className="absolute top-full left-0 right-0 mt-1.5 bg-white border border-[#E3E8F3] rounded-[8px] shadow-2xl z-[2200] max-h-56 overflow-y-auto custom-scrollbar p-2 animate-in fade-in slide-in-from-top-1 duration-150">
                      <div className="relative mb-2">
                        <Search size={14} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-[#69666D]" />
                        <input
                          autoFocus
                          type="text"
                          placeholder="Search people..."
                          className="w-full pl-8 pr-3 py-1.5 text-xs border border-[#E3E8F3] rounded-[4px] outline-none focus:border-[#2F4EB8] text-[#2A262C]"
                          value={userSearch}
                          onChange={e => setUserSearch(e.target.value)}
                          onClick={e => e.stopPropagation()}
                          onKeyDown={e => {
                            if (e.key === 'ArrowDown') {
                              e.preventDefault();
                              if (filteredUsers.length > 0) {
                                setActiveUserIndex(prev => (prev + 1) % filteredUsers.length);
                              }
                            } else if (e.key === 'ArrowUp') {
                              e.preventDefault();
                              if (filteredUsers.length > 0) {
                                setActiveUserIndex(
                                  prev => (prev - 1 + filteredUsers.length) % filteredUsers.length
                                );
                              }
                            } else if (e.key === 'Enter') {
                              e.preventDefault();
                              if (filteredUsers.length > 0 && activeUserIndex >= 0 && activeUserIndex < filteredUsers.length) {
                                const selected = filteredUsers[activeUserIndex];
                                setNewProject({
                                  ...newProject,
                                  teamMembers: [...newProject.teamMembers, selected]
                                });
                                setUserSearch('');
                                setIsUserDropdownOpen(false);
                              }
                            } else if (e.key === 'Escape') {
                              setIsUserDropdownOpen(false);
                            }
                          }}
                        />
                      </div>
                      <div className="space-y-1">
                        {filteredUsers.map((user, idx) => (
                          <div
                            key={user.id}
                            onMouseEnter={() => setActiveUserIndex(idx)}
                            onClick={() => {
                              setNewProject({
                                ...newProject,
                                teamMembers: [...newProject.teamMembers, user]
                              });
                              setUserSearch('');
                              setIsUserDropdownOpen(false);
                            }}
                            className={`px-2.5 py-1.5 rounded-[4px] flex items-center justify-between cursor-pointer transition-colors ${activeUserIndex === idx ? 'bg-[#EFF3FD]' : 'hover:bg-[#F8FAFE]'
                              }`}
                          >
                            <div className="flex items-center gap-2 min-w-0">
                              <div
                                className={`w-6 h-6 rounded-full ${getAvatarStyle(user.name, user.role)} text-[10px] font-bold flex items-center justify-center uppercase shrink-0`}
                              >
                                {getInitials(user.name)}
                              </div>
                              <div className="truncate">
                                <div className="text-xs font-semibold text-[#2A262C] truncate">
                                  {user.name}
                                </div>
                                <div className="text-[10px] text-[#69666D] truncate">{user.email}</div>
                              </div>
                            </div>
                            {user.role && (
                              <span className="text-[9px] font-bold uppercase tracking-wider bg-[#EFF3FD] text-[#2F4EB8] px-1.5 py-0.5 rounded shrink-0">
                                {user.role}
                              </span>
                            )}
                          </div>
                        ))}
                        {filteredUsers.length === 0 && (
                          <div className="p-3 text-center text-xs text-[#69666D]">
                            No members available {userSearch ? `matching "${userSearch}"` : ''}
                          </div>
                        )}
                      </div>
                    </div>
                  )}
                </div>

                {/* Target Deadline */}
                <div className="space-y-1.5">
                  <label className="text-[13px] font-semibold text-[#2A262C]">
                    Target deadline <span className="text-[#B42318]">*</span>
                  </label>
                  <div
                    className="relative cursor-pointer group"
                    onClick={openDeadlinePicker}
                  >
                    <input
                      ref={deadlineInputRef}
                      type="date"
                      className="absolute inset-0 opacity-0 w-full h-full cursor-pointer z-10 [&::-webkit-calendar-picker-indicator]:absolute [&::-webkit-calendar-picker-indicator]:inset-0 [&::-webkit-calendar-picker-indicator]:w-full [&::-webkit-calendar-picker-indicator]:h-full [&::-webkit-calendar-picker-indicator]:opacity-0 [&::-webkit-calendar-picker-indicator]:cursor-pointer"
                      value={newProject.deadline}
                      onChange={e => {
                        setNewProject({ ...newProject, deadline: e.target.value });
                        if (e.target.value) setDeadlineError(false);
                      }}
                      onClick={(e) => {
                        try {
                          e.currentTarget.showPicker?.();
                        } catch (err) { }
                      }}
                    />
                    <div
                      className={`w-full px-3.5 py-2.5 border ${deadlineError ? 'border-[#B42318]' : 'border-[#8A96A6] group-hover:border-[#2F4EB8] focus-within:border-[#2F4EB8]'
                        } rounded-[6px] text-sm text-[#2A262C] flex items-center justify-between bg-white h-10 font-normal transition-colors`}
                    >
                      <span className={newProject.deadline ? 'text-[#2A262C]' : 'text-[#69666D]'}>
                        {newProject.deadline ? formatDateDisplay(newProject.deadline) : 'Select date'}
                      </span>
                      <div className="flex items-center gap-1.5">
                        {newProject.deadline && (
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              setNewProject(prev => ({ ...prev, deadline: '' }));
                            }}
                            className="p-0.5 hover:bg-[#F8FAFE] rounded text-[#69666D] hover:text-[#2A262C] z-20 cursor-pointer transition-colors"
                            title="Clear date"
                          >
                            <X size={14} />
                          </button>
                        )}
                        <Calendar size={15} className="text-[#69666D] pointer-events-none" />
                      </div>
                    </div>
                  </div>
                  {deadlineError && (
                    <p className="text-[11px] text-[#B42318] font-semibold mt-1">
                      Target deadline is required
                    </p>
                  )}
                </div>
              </div>

              {/* Right Column: Budget Card */}
              <div className="space-y-4">
                {/* Financial and Budget Planning Card */}
                <div className="border border-[#E3E8F3] rounded-[8px] p-[14px] sm:p-4 bg-[#F8FAFE] space-y-3.5">
                  <div className="flex items-center gap-1.5">
                    <span className="w-2 h-2 bg-[#3E60DA] rounded-[1px] shrink-0" />
                    <span className="text-[11px] font-bold text-[#2A262C] tracking-[1.2px] uppercase">
                      FINANCIAL AND BUDGET PLANNING
                    </span>
                  </div>

                  {/* 3 Budget Inputs */}
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    {/* Total Budget */}
                    <div className="space-y-1">
                      <label className="text-xs font-semibold text-[#69666D]">Total budget (₹)</label>
                      <div className="relative">
                        <span className="absolute left-3 top-1/2 -translate-y-1/2 text-sm text-[#69666D] font-medium pointer-events-none">
                          ₹
                        </span>
                        <input
                          type="number"
                          min="0"
                          step="1"
                          className="w-full pl-7 pr-3 py-2 border border-[#8A96A6] focus:border-[#2F4EB8] rounded-[6px] text-sm font-semibold text-[#2A262C] bg-white outline-none transition-colors h-10"
                          placeholder="18,00,000"
                          value={newProject.totalBudget || ''}
                          onChange={e =>
                            setNewProject({
                              ...newProject,
                              totalBudget: parseFloat(e.target.value) || 0
                            })
                          }
                        />
                      </div>
                    </div>

                    {/* Contingency */}
                    <div className="space-y-1">
                      <label className="text-xs font-semibold text-[#69666D]">Contingency</label>
                      <div className="relative">
                        <input
                          type="number"
                          min="0"
                          max="100"
                          step="0.1"
                          className="w-full pl-3 pr-7 py-2 border border-[#8A96A6] focus:border-[#2F4EB8] rounded-[6px] text-sm font-semibold text-[#2A262C] bg-white outline-none transition-colors h-10"
                          placeholder="10"
                          value={newProject.contingencyPercent || ''}
                          onChange={e =>
                            setNewProject({
                              ...newProject,
                              contingencyPercent: parseFloat(e.target.value) || 0
                            })
                          }
                        />
                        <span className="absolute right-3 top-1/2 -translate-y-1/2 text-sm text-[#69666D] font-medium pointer-events-none">
                          %
                        </span>
                      </div>
                    </div>

                    {/* Hourly Rate */}
                    <div className="space-y-1">
                      <label className="text-xs font-semibold text-[#69666D]">Hourly rate</label>
                      <div className="relative">
                        <span className="absolute left-3 top-1/2 -translate-y-1/2 text-sm text-[#69666D] font-medium pointer-events-none">
                          ₹
                        </span>
                        <input
                          type="number"
                          min="0"
                          step="1"
                          className="w-full pl-7 pr-3 py-2 border border-[#8A96A6] focus:border-[#2F4EB8] rounded-[6px] text-sm font-semibold text-[#2A262C] bg-white outline-none transition-colors h-10"
                          placeholder="1,200"
                          value={newProject.defaultHourlyRate || ''}
                          onChange={e =>
                            setNewProject({
                              ...newProject,
                              defaultHourlyRate: parseFloat(e.target.value) || 0
                            })
                          }
                        />
                      </div>
                    </div>
                  </div>

                  {/* Budget Allocation Model Selection */}
                  <div className="space-y-2 pt-1">
                    <label className="text-xs font-semibold text-[#69666D] block">
                      Budget allocation model
                    </label>

                    {/* Model A */}
                    <div
                      onClick={() =>
                        setNewProject({
                          ...newProject,
                          budgetAllocationMethod: 'STORY_POINT_WEIGHTED'
                        })
                      }
                      className={`p-3 rounded-[8px] flex items-start gap-3 cursor-pointer transition-all ${newProject.budgetAllocationMethod === 'STORY_POINT_WEIGHTED'
                        ? 'border-2 border-[#2F4EB8] bg-white'
                        : 'border border-[#E3E8F3] hover:border-[#2F4EB8] bg-white'
                        }`}
                    >
                      <div className="mt-0.5 shrink-0">
                        {newProject.budgetAllocationMethod === 'STORY_POINT_WEIGHTED' ? (
                          <div className="w-4 h-4 rounded-full border-2 border-[#2F4EB8] flex items-center justify-center">
                            <div className="w-2 h-2 rounded-full bg-[#2F4EB8]" />
                          </div>
                        ) : (
                          <div className="w-4 h-4 rounded-full border border-[#69666D]" />
                        )}
                      </div>
                      <div className="min-w-0">
                        <div className={`text-sm font-semibold ${newProject.budgetAllocationMethod === 'STORY_POINT_WEIGHTED' ? 'text-[#2F4EB8]' : 'text-[#2A262C]'}`}>
                          Model A · Story-point weighted
                        </div>
                        <div className={`text-xs mt-0.5 ${newProject.budgetAllocationMethod === 'STORY_POINT_WEIGHTED' ? 'text-[#2F4EB8]' : 'text-[#69666D]'}`}>
                          Budget follows the points each task carries
                        </div>
                      </div>
                    </div>

                    {/* Model B */}
                    <div
                      onClick={() =>
                        setNewProject({
                          ...newProject,
                          budgetAllocationMethod: 'CATEGORY_BASED'
                        })
                      }
                      className={`p-3 rounded-[8px] flex items-start gap-3 cursor-pointer transition-all ${newProject.budgetAllocationMethod === 'CATEGORY_BASED'
                        ? 'border-2 border-[#2F4EB8] bg-white'
                        : 'border border-[#E3E8F3] hover:border-[#2F4EB8] bg-white'
                        }`}
                    >
                      <div className="mt-0.5 shrink-0">
                        {newProject.budgetAllocationMethod === 'CATEGORY_BASED' ? (
                          <div className="w-4 h-4 rounded-full border-2 border-[#2F4EB8] flex items-center justify-center">
                            <div className="w-2 h-2 rounded-full bg-[#2F4EB8]" />
                          </div>
                        ) : (
                          <div className="w-4 h-4 rounded-full border border-[#69666D]" />
                        )}
                      </div>
                      <div className="min-w-0">
                        <div className={`text-sm font-semibold ${newProject.budgetAllocationMethod === 'CATEGORY_BASED' ? 'text-[#2F4EB8]' : 'text-[#2A262C]'}`}>
                          Model B · Category based
                        </div>
                        <div className={`text-xs mt-0.5 ${newProject.budgetAllocationMethod === 'CATEGORY_BASED' ? 'text-[#2F4EB8]' : 'text-[#69666D]'}`}>
                          Split by category percentages that total 100%
                        </div>
                      </div>
                    </div>

                    {/* Model C */}
                    <div
                      onClick={() =>
                        setNewProject({
                          ...newProject,
                          budgetAllocationMethod: 'TIME_BASED'
                        })
                      }
                      className={`p-3 rounded-[8px] flex items-start gap-3 cursor-pointer transition-all ${newProject.budgetAllocationMethod === 'TIME_BASED'
                        ? 'border-2 border-[#2F4EB8] bg-white'
                        : 'border border-[#E3E8F3] hover:border-[#2F4EB8] bg-white'
                        }`}
                    >
                      <div className="mt-0.5 shrink-0">
                        {newProject.budgetAllocationMethod === 'TIME_BASED' ? (
                          <div className="w-4 h-4 rounded-full border-2 border-[#2F4EB8] flex items-center justify-center">
                            <div className="w-2 h-2 rounded-full bg-[#2F4EB8]" />
                          </div>
                        ) : (
                          <div className="w-4 h-4 rounded-full border border-[#69666D]" />
                        )}
                      </div>
                      <div className="min-w-0">
                        <div className={`text-sm font-semibold ${newProject.budgetAllocationMethod === 'TIME_BASED' ? 'text-[#2F4EB8]' : 'text-[#2A262C]'}`}>
                          Model C · Time based
                        </div>
                        <div className={`text-xs mt-0.5 ${newProject.budgetAllocationMethod === 'TIME_BASED' ? 'text-[#2F4EB8]' : 'text-[#69666D]'}`}>
                          Cost follows logged hours at the hourly rate
                        </div>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </form>
        </div>

        {/* Footer */}
        <div className="px-[16px] sm:px-7 py-[14px] sm:py-4 border-t border-[#E3E8F3] flex flex-col sm:flex-row sm:items-center justify-between gap-3 shrink-0 bg-white">
          <p className="text-[11px] sm:text-[12px] text-[#69666D] leading-snug">
            You can change the budget model later in Budget settings.
          </p>
          <div className="grid grid-cols-2 sm:flex sm:items-center gap-2.5 sm:gap-3 w-full sm:w-auto shrink-0">
            <button
              type="button"
              onClick={handleClose}
              className="px-4 sm:px-5 py-2 text-[13px] font-semibold text-[#2F4EB8] hover:text-[#233D96] hover:bg-[#F8FAFE] rounded-[5px] border border-[#E3E8F3] transition-colors cursor-pointer shadow-2xs text-center whitespace-nowrap"
            >
              Cancel
            </button>
            <button
              type="submit"
              form="create-project-form"
              disabled={!newProject.name.trim()}
              className="bg-[#2F4EB8] hover:bg-[#233D96] text-white px-4 sm:px-5 py-2 sm:py-2.5 rounded-[5px] text-[13px] font-semibold shadow-xs flex items-center justify-center gap-1.5 active:scale-98 disabled:opacity-50 disabled:cursor-not-allowed transition-all cursor-pointer whitespace-nowrap"
            >
              <Plus size={16} className="shrink-0" />
              <span>{projectToEdit ? 'Save Changes' : 'Create project'}</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

export default CreateProjectModal;
