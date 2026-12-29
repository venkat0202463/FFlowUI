import React, { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { Lock, Edit2 } from 'lucide-react';
import api from '../services/api';
import { useNotifications } from '../context/NotificationContext';
import { getAvatarStyle, getInitials } from '../services/avatarUtils';
import { getProjectPrefix } from '../services/projectUtils';

const ProfilePage: React.FC = () => {
  const { user, login } = useAuth();
  const { addNotification } = useNotifications();

  const [newName, setNewName] = useState(user?.name || '');
  const [newDepartment, setNewDepartment] = useState(user?.department || '');
  const [isUpdating, setIsUpdating] = useState(false);
  const [isEditing, setIsEditing] = useState(false);

  // Stats & Projects
  const [projects, setProjects] = useState<any[]>([]);
  const [reviewCounts, setReviewCounts] = useState<{ toApprove: number; approved: number }>({
    toApprove: 0,
    approved: 0
  });

  useEffect(() => {
    if (user?.name) setNewName(user.name);
    if (user?.department !== undefined) setNewDepartment(user.department || '');
  }, [user]);

  useEffect(() => {
    const fetchProfileData = async () => {
      try {
        const isManagerOrAdmin = user?.role === 'MANAGER' || user?.role === 'ADMIN';

        const [projRes, countsRes, myTasksRes] = await Promise.all([
          api.get('/projects').catch(() => ({ data: [] })),
          isManagerOrAdmin ? api.get('/stats/review-counts').catch(() => ({ data: null })) : Promise.resolve({ data: null }),
          user?.id ? api.get(`/tasks?reporterId=${user.id}`).catch(() => ({ data: [] })) : Promise.resolve({ data: [] })
        ]);

        if (projRes.data && Array.isArray(projRes.data)) {
          setProjects(projRes.data);
        }

        if (isManagerOrAdmin && countsRes.data) {
          const pending = countsRes.data.pendingPMReview ?? 0;
          const approved = countsRes.data.approved ?? countsRes.data.approvedAwaitingAssignment ?? 0;
          setReviewCounts({
            toApprove: pending,
            approved: approved
          });
        } else if (myTasksRes.data && Array.isArray(myTasksRes.data)) {
          const submittedTasks: any[] = myTasksRes.data;
          const toApprove = submittedTasks.filter(t => (t.status || '').trim().toLowerCase() === 'pending pm review').length;
          const approved = submittedTasks.filter(t => {
            const st = (t.status || '').trim().toLowerCase();
            return st !== 'pending pm review' && !st.includes('reject') && !st.includes('clarif');
          }).length;
          setReviewCounts({
            toApprove,
            approved
          });
        }
      } catch (e) {
        console.error('Failed to load profile data', e);
      }
    };
    if (user) {
      fetchProfileData();
    }
  }, [user]);

  const handleUpdateProfile = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (!newName.trim()) return;
    setIsUpdating(true);
    try {
      const { data } = await api.put('/auth/profile-update', {
        name: newName.trim(),
        department: newDepartment.trim()
      });
      if (user) {
        login({ ...user, name: data.name, department: data.department });
      }
      addNotification('Success', 'Profile updated successfully.', 'success');
      setIsEditing(false);
    } catch (error) {
      console.error('Error updating profile', error);
      addNotification('Error', 'Failed to update profile.', 'error');
    } finally {
      setIsUpdating(false);
    }
  };


  const formatRole = (role?: string) => {
    if (!role) return 'User';
    return role.charAt(0).toUpperCase() + role.slice(1).toLowerCase();
  };

  const initials = getInitials(user?.name);

  // Format projects list for display
  const getProjectCode = (p: any) => {
    if (p.key) return p.key.slice(0, 3).toUpperCase();
    if (p.projectKey) return p.projectKey.slice(0, 3).toUpperCase();
    return getProjectPrefix(p.name);
  };

  const displayProjects = projects.length > 0
    ? projects.map((p: any) => ({
      id: p.id,
      name: p.name,
      code: getProjectCode(p),
      role: (p.createdBy?.empId === user?.id || p.createdBy?.id === user?.id || p.createdBy === user?.id || user?.role === 'MANAGER' || user?.role === 'ADMIN') ? 'Lead' : 'Member'
    }))
    : [];

  const hasUnsavedChanges = newName.trim() !== (user?.name || '') || newDepartment.trim() !== (user?.department || '');

  return (
    <div className="flex-1 bg-white min-h-screen p-[16px] md:p-8 overflow-y-auto animate-in fade-in duration-300">
      <div className="w-full max-w-[1600px] mx-auto">
        {/* Header */}
        <div className="mb-6">
          <div className="flex items-center gap-1.5 text-[11px] font-bold text-[#69666D] tracking-wider mb-2">
            <span className="w-2 h-2 bg-[#3E60DA] inline-block rounded-xs"></span>
            <span>PROFILE</span>
          </div>
          <h1 className="text-2xl md:text-[28px] font-bold text-[#2A262C] tracking-tight">
            Your details, <span className="text-[#3E60DA]">your way of working.</span>
          </h1>
          <p className="text-sm text-[#69666D] mt-1">
            What teammates see, and how Flow reaches you.
          </p>
        </div>

        {/* 3-Column Grid in 1 Line */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-4 sm:gap-6 items-start">
          {/* Card 1: User Profile Summary */}
          <div className="bg-white border border-[#E3E8F3] rounded-[9px] p-[16px] sm:p-6 shadow-xs text-center flex flex-col items-center">
            <div className={`w-20 h-20 rounded-full ${getAvatarStyle(user?.name, user?.role)} flex items-center justify-center text-2xl font-bold shadow-inner mb-3`}>
              {initials}
            </div>
            <h2 className="text-lg font-semibold text-[#2A262C] tracking-[-0.3px]">{user?.name || '—'}</h2>
            <span className="inline-block px-2.5 py-0.5 rounded-[5px] text-[11px] font-bold bg-[#EFF3FD] text-[#2F4EB8] my-1.5">
              {formatRole(user?.role)}
            </span>
            <p className="text-xs text-[#69666D] mb-6">{user?.email || '—'}</p>

            {/* Stats Row */}
            <div className="w-full border-t border-[#E3E8F3] pt-4 grid grid-cols-3 gap-1.5 sm:gap-2 text-center">
              <div>
                <div className="text-xl font-bold text-[#2A262C]">{projects.length}</div>
                <div className="text-[11px] text-[#69666D] mt-0.5">Projects</div>
              </div>
              <div>
                <div className="text-xl font-bold text-[#2A262C]">{reviewCounts.toApprove}</div>
                <div className="text-[11px] text-[#69666D] mt-0.5">To approve</div>
              </div>
              <div>
                <div className="text-xl font-bold text-[#2A262C]">{reviewCounts.approved}</div>
                <div className="text-[11px] text-[#69666D] mt-0.5">Approved</div>
              </div>
            </div>
          </div>

          {/* Card 2: Personal details */}
          <div className="bg-white border border-[#E3E8F3] rounded-[9px] p-[16px] sm:p-6 shadow-xs space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-sm font-semibold text-[#2A262C] tracking-[-0.1px]">Personal details</h3>
              {!isEditing ? (
                <button
                  type="button"
                  onClick={() => setIsEditing(true)}
                  className="px-3 py-1 bg-white border border-[#E3E8F3] hover:bg-[#F8FAFE] text-[#2F4EB8] hover:text-[#233D96] text-xs font-semibold rounded-[5px] shadow-2xs transition-colors cursor-pointer flex items-center gap-1.5"
                >
                  <Edit2 size={12} />
                  <span>Edit</span>
                </button>
              ) : (
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setNewName(user?.name || '');
                      setNewDepartment(user?.department || '');
                      setIsEditing(false);
                    }}
                    className="px-3 py-1 bg-white border border-[#E3E8F3] hover:bg-[#F8FAFE] text-[#69666D] hover:text-[#2A262C] text-xs font-semibold rounded-[5px] transition-colors cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    onClick={() => handleUpdateProfile()}
                    disabled={isUpdating}
                    className="px-3.5 py-1 bg-[#2F4EB8] hover:bg-[#233D96] text-white text-xs font-semibold rounded-[5px] shadow-xs transition-colors cursor-pointer flex items-center gap-1.5"
                  >
                    {isUpdating ? 'Saving...' : 'Save'}
                  </button>
                </div>
              )}
            </div>

            <div className="space-y-3.5">
              {/* Full name */}
              <div className="space-y-1">
                <label className="text-xs font-semibold text-[#2A262C]">Full name</label>
                <input
                  type="text"
                  disabled={!isEditing}
                  value={newName}
                  onChange={e => setNewName(e.target.value)}
                  className={`w-full px-3.5 py-2 border border-[#E3E8F3] rounded-[4px] text-sm text-[#2A262C] outline-none transition-colors ${isEditing ? 'bg-white focus:border-[#2F4EB8]' : 'bg-[#F8FAFE] cursor-default'
                    }`}
                />
              </div>

              {/* Work email */}
              <div className="space-y-1">
                <label className="text-xs font-semibold text-[#2A262C]">Work email</label>
                <div className="relative">
                  <input
                    type="email"
                    disabled
                    value={user?.email || ''}
                    className="w-full px-3.5 py-2 bg-[#F8FAFE] border border-[#E3E8F3] rounded-[4px] text-sm text-[#69666D] outline-none cursor-not-allowed pr-8"
                  />
                  <Lock size={14} className="absolute right-3 top-1/2 -translate-y-1/2 text-[#69666D]" />
                </div>
              </div>

              {/* Job title */}
              <div className="space-y-1">
                <label className="text-xs font-semibold text-[#2A262C]">Job title</label>
                <input
                  type="text"
                  disabled={!isEditing}
                  value={newDepartment}
                  onChange={e => setNewDepartment(e.target.value)}
                  placeholder="e.g. Engineering Ops"
                  className={`w-full px-3.5 py-2 border border-[#E3E8F3] rounded-[4px] text-sm text-[#2A262C] outline-none transition-colors ${isEditing ? 'bg-white focus:border-[#2F4EB8]' : 'bg-[#F8FAFE] cursor-default'
                    }`}
                />
              </div>

              {/* Role */}
              <div className="space-y-1">
                <label className="text-xs font-semibold text-[#2A262C]">Role</label>
                <div className="relative">
                  <input
                    type="text"
                    disabled
                    value={formatRole(user?.role)}
                    className="w-full px-3.5 py-2 bg-[#F8FAFE] border border-[#E3E8F3] rounded-[4px] text-sm text-[#69666D] outline-none cursor-not-allowed pr-8"
                  />
                  <Lock size={14} className="absolute right-3 top-1/2 -translate-y-1/2 text-[#69666D]" />
                </div>
              </div>
            </div>
          </div>

          {/* Card 3: My projects */}
          <div className="bg-white border border-[#E3E8F3] rounded-[9px] p-3.5 sm:p-4 shadow-xs">
            <div className="flex items-center justify-between mb-3">
              <h3 className="text-sm font-semibold text-[#2A262C] tracking-[-0.1px]">My projects</h3>
              {displayProjects.length > 0 && (
                <span className="text-[11px] font-semibold text-[#2F4EB8] bg-[#EFF3FD] px-2 py-0.5 rounded-full">
                  {displayProjects.length}
                </span>
              )}
            </div>
            {displayProjects.length > 0 ? (
              <div className="space-y-1.5 max-h-[300px] overflow-y-auto pr-1">
                {displayProjects.map(proj => (
                  <Link
                    key={proj.id}
                    to={`/dashboard/project-details/${proj.id}`}
                    className="flex items-center justify-between gap-2.5 p-1.5 -mx-1.5 rounded-[6px] hover:bg-[#F8FAFE] transition-colors group"
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <div className="min-w-[34px] h-[22px] px-1.5 rounded-[4px] bg-[#2F4EB8] text-white text-[11px] font-bold flex items-center justify-center uppercase shrink-0 tracking-wide">
                        {proj.code}
                      </div>
                      <span className="text-xs font-semibold text-[#2A262C] group-hover:text-[#2F4EB8] transition-colors truncate">
                        {proj.name}
                      </span>
                    </div>
                    <span className="text-xs text-[#69666D] shrink-0 font-medium">{proj.role}</span>
                  </Link>
                ))}
              </div>
            ) : (
              <p className="text-xs text-[#69666D] py-4 text-center">No projects assigned</p>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};

export default ProfilePage;
