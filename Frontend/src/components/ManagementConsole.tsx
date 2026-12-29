import { useState, useEffect } from 'react';
import {
  Mail,
  Search,
  CheckCircle2,
  Pencil,
  Key,
  Info,
  ShieldCheck,
  AlertCircle
} from 'lucide-react';
import api from '../services/api';
import { useNotifications } from '../context/NotificationContext';
import type { User } from '../types';
import { getAvatarStyle, getInitials } from '../services/avatarUtils';

const getDisplayEmployeeId = (id: any) => {
  if (!id) return '';
  if (id.includes('_')) return id.split('_').pop();
  if (id.includes('-')) return id.split('-').pop();
  return id;
};

const ManagementConsole = () => {
  const { addNotification } = useNotifications();
  const [users, setUsers] = useState<User[]>([]);
  const [loading, setLoading] = useState(false);
  const [success, setSuccess] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  // Search, Filter & Pagination State
  const [searchQuery, setSearchQuery] = useState('');
  const [roleFilter, setRoleFilter] = useState<'ALL' | 'USER' | 'MANAGER' | 'ADMIN'>('ALL');
  const [currentPage, setCurrentPage] = useState(1);
  const pageSize = 8;

  // Onboarding State
  const [onboardingData, setOnboardingData] = useState({
    name: '',
    email: '',
    empId: '',
    role: 'USER'
  });

  // Edit Mode State
  const [isEditing, setIsEditing] = useState(false);
  const [editUserId, setEditUserId] = useState<number | null>(null);

  const currentUser = JSON.parse(sessionStorage.getItem('user') || '{}');
  const isAdmin = currentUser?.role === 'ADMIN';
  const isManager = currentUser?.role === 'MANAGER';
  const hasControlAccess = isAdmin || isManager;

  const canEditUser = (targetUser: User) => {
    if (!currentUser) return false;
    if (currentUser.role === 'ADMIN' && currentUser.id === targetUser.id) return false;
    if (currentUser.role === 'MANAGER' && targetUser.role === 'ADMIN') return false;
    return true;
  };

  useEffect(() => {
    fetchUsers();
  }, []);

  const fetchUsers = async () => {
    try {
      const res = await api.get('/auth/users');
      setUsers(res.data);
    } catch (err) {
      console.error('Failed to fetch users', err);
    }
  };

  const handleOnboard = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setFormError(null);
    setSuccess(false);
    try {
      if (isEditing && editUserId) {
        await api.put(`/auth/users/${editUserId}`, onboardingData);
        addNotification('Success', 'User record updated successfully.', 'success');
        setIsEditing(false);
        setEditUserId(null);
      } else {
        await api.post('/auth/onboard', onboardingData);
        addNotification('Success', 'User onboarded and credentials sent successfully.', 'success');
        setSuccess(true);
        setTimeout(() => setSuccess(false), 5000);
      }
      setOnboardingData({ name: '', email: '', empId: '', role: 'USER' });
      fetchUsers();
    } catch (err: any) {
      const msg = err.response?.data?.message || `Failed to ${isEditing ? 'update' : 'onboard'} user.`;
      setFormError(msg);
      addNotification('Error', msg, 'error');
    } finally {
      setLoading(false);
    }
  };

  const handleEditClick = (user: User) => {
    setIsEditing(true);
    setEditUserId(user.id);
    setOnboardingData({
      name: user.name,
      email: user.email,
      empId: getDisplayEmployeeId(user.empId) || '',
      role: user.role
    });
    setFormError(null);
    setSuccess(false);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const cancelEdit = () => {
    setIsEditing(false);
    setEditUserId(null);
    setOnboardingData({ name: '', email: '', empId: '', role: 'USER' });
    setFormError(null);
  };

  // Metrics
  const activeCount = users.length;
  const userCount = users.filter(u => u.role === 'USER').length;
  const managerCount = users.filter(u => u.role === 'MANAGER').length;
  const adminCount = users.filter(u => u.role === 'ADMIN').length;

  // Filtered Users
  const filteredUsers = users.filter(u => {
    const matchesSearch =
      !searchQuery.trim() ||
      u.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
      u.email.toLowerCase().includes(searchQuery.toLowerCase()) ||
      (u.empId && u.empId.toLowerCase().includes(searchQuery.toLowerCase()));
    const matchesRole = roleFilter === 'ALL' || u.role === roleFilter;
    return matchesSearch && matchesRole;
  });

  const totalPages = Math.ceil(filteredUsers.length / pageSize) || 1;
  const startIndex = (currentPage - 1) * pageSize;
  const displayedUsers = filteredUsers.slice(startIndex, startIndex + pageSize);

  const renderRoleBadge = (role: string) => {
    if (role === 'ADMIN') {
      return (
        <span className="inline-block px-2.5 py-0.5 rounded-[4px] text-[11px] font-semibold bg-[#2A262C] text-white tracking-wide">
          Admin
        </span>
      );
    }
    if (role === 'MANAGER') {
      return (
        <span className="inline-block px-2.5 py-0.5 rounded-[4px] text-[11px] font-semibold bg-[#EFF3FD] text-[#2F4EB8]">
          Manager
        </span>
      );
    }
    return (
      <span className="inline-block px-2.5 py-0.5 rounded-[4px] text-[11px] font-semibold bg-[#F8FAFE] text-[#69666D] border border-[#E3E8F3]">
        User
      </span>
    );
  };

  return (
    <div className="flex-1 bg-white min-h-screen p-4 md:p-8 overflow-y-auto animate-in fade-in duration-300">
      <div className="w-full max-w-[1600px] mx-auto">
        {/* Top Header Matching Image 2 */}
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 mb-6">
          <div>
            <div className="flex items-center gap-2 mb-2">
              <span className="w-2 h-2 bg-[#3E60DA] inline-block rounded-[1px] shrink-0"></span>
              <span className="text-[11px] font-bold tracking-[1.4px] text-[#2A262C] uppercase">MANAGEMENT CONSOLE</span>
            </div>
            <h1 className="text-3xl font-medium text-[#2A262C] tracking-tight">
              Bring people in, <span className="text-[#3E60DA]">with the right role.</span>
            </h1>
            <p className="text-sm text-[#69666D] mt-1 font-normal leading-[1.55]">
              Onboard new teammates and review everyone who has access to this workspace.
            </p>
          </div>

          {/* Metric Stats Cards on Top Right */}
          <div className="grid grid-cols-2 sm:grid-cols-4 lg:flex items-center gap-2 sm:gap-3 w-full lg:w-auto">
            <div
              onClick={() => { setRoleFilter('ALL'); setCurrentPage(1); }}
              className={`bg-white border ${roleFilter === 'ALL' ? 'border-[#3E60DA]' : 'border-[#E3E8F3]'} hover:border-[#3E60DA] rounded-[9px] px-2.5 sm:px-4 py-2.5 shadow-2xs min-w-0 sm:min-w-[96px] overflow-hidden transition-colors cursor-pointer`}
            >
              <div className="text-[10px] sm:text-[11px] font-bold text-[#69666D] tracking-[0.4px] sm:tracking-[1.2px] uppercase truncate">ACTIVE</div>
              <div className="text-[22px] sm:text-[26px] font-medium text-[#2A262C] mt-0.5 tracking-[-0.8px] leading-tight">{activeCount}</div>
            </div>
            <div
              onClick={() => { setRoleFilter('MANAGER'); setCurrentPage(1); }}
              className={`bg-white border ${roleFilter === 'MANAGER' ? 'border-[#3E60DA]' : 'border-[#E3E8F3]'} hover:border-[#3E60DA] rounded-[9px] px-2.5 sm:px-4 py-2.5 shadow-2xs min-w-0 sm:min-w-[96px] overflow-hidden transition-colors cursor-pointer`}
            >
              <div className="text-[10px] sm:text-[11px] font-bold text-[#69666D] tracking-[0.4px] sm:tracking-[1.2px] uppercase truncate">MANAGERS</div>
              <div className="text-[22px] sm:text-[26px] font-medium text-[#2A262C] mt-0.5 tracking-[-0.8px] leading-tight">{managerCount}</div>
            </div>
            <div
              onClick={() => { setRoleFilter('ADMIN'); setCurrentPage(1); }}
              className={`bg-white border ${roleFilter === 'ADMIN' ? 'border-[#3E60DA]' : 'border-[#E3E8F3]'} hover:border-[#3E60DA] rounded-[9px] px-2.5 sm:px-4 py-2.5 shadow-2xs min-w-0 sm:min-w-[96px] overflow-hidden transition-colors cursor-pointer`}
            >
              <div className="text-[10px] sm:text-[11px] font-bold text-[#69666D] tracking-[0.4px] sm:tracking-[1.2px] uppercase truncate">ADMINS</div>
              <div className="text-[22px] sm:text-[26px] font-medium text-[#2A262C] mt-0.5 tracking-[-0.8px] leading-tight">{adminCount}</div>
            </div>
            <div
              onClick={() => { setRoleFilter('USER'); setCurrentPage(1); }}
              className={`bg-white border ${roleFilter === 'USER' ? 'border-[#3E60DA]' : 'border-[#E3E8F3]'} hover:border-[#3E60DA] rounded-[9px] px-2.5 sm:px-4 py-2.5 shadow-2xs min-w-0 sm:min-w-[96px] overflow-hidden transition-colors cursor-pointer`}
            >
              <div className="text-[10px] sm:text-[11px] font-bold text-[#69666D] tracking-[0.4px] sm:tracking-[1.2px] uppercase truncate">USERS</div>
              <div className="text-[22px] sm:text-[26px] font-medium text-[#2A262C] mt-0.5 tracking-[-0.8px] leading-tight">{userCount}</div>
            </div>
          </div>
        </div>

        {/* 2-Column Grid Matching Image 2 */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 sm:gap-6 items-start">
          {/* Left Card: User onboarding (4 cols) */}
          <div className="lg:col-span-4 bg-white border border-[#E3E8F3] rounded-[9px] p-[16px] sm:p-6 shadow-2xs space-y-5 min-w-0">
            <div>
              <h3 className="text-base font-semibold text-[#2A262C] tracking-[-0.2px]">
                {isEditing ? 'Update personnel record' : 'User onboarding'}
              </h3>
              <p className="text-xs text-[#69666D] mt-0.5">
                {isEditing ? `Modifying details for ${onboardingData.email}` : 'Configure access for new specialists'}
              </p>
            </div>

            <form onSubmit={handleOnboard} className="space-y-4">
              {/* Full name */}
              <div className="space-y-1.5">
                <label className="text-[13px] font-semibold text-[#2A262C]">Full name *</label>
                <input
                  type="text"
                  required
                  placeholder="e.g., John Doe"
                  value={onboardingData.name}
                  onChange={e => setOnboardingData({ ...onboardingData, name: e.target.value })}
                  className="w-full px-3.5 py-2.5 bg-white border border-[#E3E8F3] focus:border-[#3E60DA] rounded-[4px] text-sm text-[#2A262C] outline-none transition-colors placeholder:text-[#69666D]"
                />
              </div>

              {/* Employee ID (Node ID) */}
              <div className="space-y-1.5">
                <label className="text-[13px] font-semibold text-[#2A262C]">Employee ID *</label>
                <input
                  type="text"
                  required
                  placeholder="e.g., M123 or R456"
                  value={onboardingData.empId}
                  onChange={e => setOnboardingData({ ...onboardingData, empId: e.target.value })}
                  className="w-full px-3.5 py-2.5 bg-white border border-[#E3E8F3] focus:border-[#3E60DA] rounded-[4px] text-sm text-[#2A262C] outline-none transition-colors placeholder:text-[#69666D]"
                />
                <p className="flex items-center gap-1 text-[11px] text-[#69666D]">
                  <Info size={11} className="text-[#69666D]" /> Format: One letter followed by numbers
                </p>
              </div>

              {/* Work email */}
              <div className="space-y-1.5">
                <label className="text-[13px] font-semibold text-[#2A262C]">Work email *</label>
                <input
                  type="email"
                  required
                  disabled={isEditing}
                  placeholder="user@company.com"
                  value={onboardingData.email}
                  onChange={e => setOnboardingData({ ...onboardingData, email: e.target.value })}
                  className={`w-full px-3.5 py-2.5 border border-[#E3E8F3] rounded-[4px] text-sm outline-none transition-colors placeholder:text-[#69666D] ${isEditing ? 'bg-[#F8FAFE] text-[#69666D] cursor-not-allowed' : 'bg-white focus:border-[#3E60DA] text-[#2A262C]'
                    }`}
                />
                <p className="text-[11px] text-[#69666D]">
                  {isEditing ? 'Email identifier is locked for security' : 'Login credentials will be sent to this email'}
                </p>
              </div>

              {/* Role Segmented Controls */}
              <div className="space-y-1.5">
                <label className="text-[13px] font-semibold text-[#2A262C]">Role *</label>
                <div className="grid grid-cols-3 gap-1 p-1 bg-[#F8FAFE] rounded-[7px] border border-[#E3E8F3]">
                  <button
                    type="button"
                    onClick={() => setOnboardingData({ ...onboardingData, role: 'USER' })}
                    className={`py-1.5 text-xs font-semibold rounded-[5px] transition-all cursor-pointer ${onboardingData.role === 'USER'
                      ? 'bg-white text-[#2F4EB8] border border-[#E3E8F3] shadow-xs'
                      : 'text-[#69666D] hover:text-[#2A262C]'
                      }`}
                  >
                    User
                  </button>
                  <button
                    type="button"
                    disabled={!isAdmin}
                    onClick={() => isAdmin && setOnboardingData({ ...onboardingData, role: 'MANAGER' })}
                    className={`py-1.5 text-xs font-semibold rounded-[5px] transition-all ${onboardingData.role === 'MANAGER'
                      ? 'bg-white text-[#2F4EB8] border border-[#E3E8F3] shadow-xs cursor-pointer'
                      : !isAdmin
                        ? 'text-[#69666D] opacity-50 cursor-not-allowed'
                        : 'text-[#69666D] hover:text-[#2A262C] cursor-pointer'
                      }`}
                    title={!isAdmin ? 'Managers can only onboard standard Users' : ''}
                  >
                    Manager
                  </button>
                  <button
                    type="button"
                    disabled={!isAdmin}
                    onClick={() => isAdmin && setOnboardingData({ ...onboardingData, role: 'ADMIN' })}
                    className={`py-1.5 text-xs font-semibold rounded-[5px] transition-all ${onboardingData.role === 'ADMIN'
                      ? 'bg-white text-[#2F4EB8] border border-[#E3E8F3] shadow-xs cursor-pointer'
                      : !isAdmin
                        ? 'text-[#69666D] opacity-50 cursor-not-allowed'
                        : 'text-[#69666D] hover:text-[#2A262C] cursor-pointer'
                      }`}
                    title={!isAdmin ? 'Managers can only onboard standard Users' : ''}
                  >
                    Admin
                  </button>
                </div>
                <p className="text-[11px] text-[#69666D]">
                  Users work on tasks. Managers approve and plan. Admins manage the workspace.
                </p>
              </div>

              {/* Auto-Generated Password Info */}
              <div className="p-3 bg-[#EFF3FD] rounded-[9px] border border-[#E3E8F3] flex items-start gap-2">
                <Key size={14} className="text-[#2F4EB8] shrink-0 mt-0.5" />
                <p className="text-[11px] text-[#2A262C] leading-snug">
                  <span className="font-semibold text-[#233D96]">Auto-Generated Password:</span> A secure temporary password will be sent via email. The user must change it on first login.
                </p>
              </div>

              {/* Success Notification */}
              {success && (
                <div className="p-3 bg-[#EFF3FD] rounded-[9px] border border-[#E3E8F3] flex items-center gap-2 animate-in fade-in duration-200">
                  <ShieldCheck size={14} className="text-[#2F4EB8] shrink-0" />
                  <p className="text-xs text-[#233D96] font-medium">
                    Credentials generated and dispatched via email successfully.
                  </p>
                </div>
              )}

              {/* Error Notification */}
              {formError && (
                <div className="p-3 bg-[#FEF2F2] rounded-[9px] border border-[#E3E8F3] flex items-center gap-2 animate-in fade-in duration-200">
                  <AlertCircle size={14} className="text-[#B42318] shrink-0" />
                  <p className="text-xs text-[#B42318] font-medium">
                    {formError}
                  </p>
                </div>
              )}

              {/* Action Buttons */}
              <div className="space-y-2 pt-1">
                <button
                  type="submit"
                  disabled={loading}
                  className="w-full py-2.5 px-4 bg-[#2F4EB8] hover:bg-[#233D96] text-white rounded-[5px] text-xs font-semibold shadow-xs transition-colors flex items-center justify-center gap-2 disabled:opacity-50 cursor-pointer"
                >
                  <Mail size={15} />
                  <span>
                    {loading
                      ? (isEditing ? 'Updating...' : 'Sending...')
                      : isEditing
                        ? 'Save personnel changes'
                        : 'Send invitation'}
                  </span>
                </button>

                {isEditing && (
                  <button
                    type="button"
                    onClick={cancelEdit}
                    className="w-full py-2 px-3 border border-[#E3E8F3] text-[#69666D] hover:text-[#2A262C] hover:bg-[#F8FAFE] rounded-[5px] text-xs font-semibold transition-colors cursor-pointer"
                  >
                    Cancel editing
                  </button>
                )}
              </div>
            </form>
          </div>

          {/* Right Card: Active workspace personnel (8 cols) */}
          <div className="lg:col-span-8 bg-white border border-[#E3E8F3] rounded-[9px] p-[16px] sm:p-6 shadow-2xs space-y-4 min-w-0 overflow-hidden">
            {/* Header with Search and Role Filter */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h3 className="text-base font-semibold text-[#2A262C] tracking-[-0.2px]">Active workspace personnel</h3>
                <p className="text-xs text-[#69666D] mt-0.5">
                  {users.length} people · showing {displayedUsers.length}
                </p>
              </div>

              <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2 w-full sm:w-auto">
                {/* Search Input */}
                <div className="relative w-full sm:w-auto">
                  <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-[#69666D]" />
                  <input
                    type="text"
                    placeholder="Search people"
                    value={searchQuery}
                    onChange={e => {
                      setSearchQuery(e.target.value);
                      setCurrentPage(1);
                    }}
                    className="pl-8 pr-3 py-1.5 bg-white border border-[#E3E8F3] focus:border-[#3E60DA] rounded-[4px] text-xs text-[#2A262C] outline-none w-full sm:w-52 transition-colors placeholder:text-[#69666D]"
                  />
                </div>

                {/* Role Filter Dropdown */}
                <select
                  value={roleFilter}
                  onChange={e => {
                    setRoleFilter(e.target.value as any);
                    setCurrentPage(1);
                  }}
                  className="w-full sm:w-auto px-3 py-1.5 bg-white border border-[#E3E8F3] focus:border-[#3E60DA] rounded-[4px] text-xs font-medium text-[#2A262C] outline-none transition-colors cursor-pointer"
                >
                  <option value="ALL">Role: All</option>
                  <option value="USER">User</option>
                  <option value="MANAGER">Manager</option>
                  <option value="ADMIN">Admin</option>
                </select>
              </div>
            </div>

            {/* Mobile Card List (< md) */}
            <div className="md:hidden divide-y divide-[#E3E8F3] border-t border-[#E3E8F3]">
              {displayedUsers.length === 0 ? (
                <div className="py-8 text-center text-xs text-[#69666D]">
                  No workspace personnel matching your search or filters.
                </div>
              ) : (
                displayedUsers.map(u => (
                  <div key={u.id} className="py-3 space-y-2">
                    <div className="flex items-center justify-between gap-2 min-w-0">
                      <div className="flex items-center gap-2.5 min-w-0 flex-1">
                        <div
                          className={`w-8 h-8 rounded-full flex items-center justify-center font-bold text-xs shrink-0 shadow-2xs ${getAvatarStyle(
                            u.name,
                            u.role
                          )}`}
                        >
                          {getInitials(u.name)}
                        </div>
                        <div className="min-w-0 flex-1">
                          <div className="text-[13px] font-semibold text-[#2A262C] truncate">{u.name}</div>
                          <div className="text-[11px] text-[#69666D] truncate">{u.email}</div>
                        </div>
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0">
                        {renderRoleBadge(u.role)}
                        {hasControlAccess && canEditUser(u) && (
                          <button
                            type="button"
                            onClick={() => handleEditClick(u)}
                            className="p-1.5 text-[#69666D] hover:text-[#233D96] hover:bg-[#EFF3FD] rounded-[5px] transition-colors cursor-pointer"
                            title="Edit user"
                          >
                            <Pencil size={13} />
                          </button>
                        )}
                      </div>
                    </div>
                    <div className="flex items-center justify-between text-[11px] text-[#69666D] pl-[42px]">
                      <span>ID: <strong className="text-[#2A262C] font-medium">{getDisplayEmployeeId(u.empId) || '-'}</strong></span>
                      <span className="inline-flex items-center gap-1 font-semibold text-[#2F4EB8]">
                        <CheckCircle2 size={12} className="text-[#2F4EB8]" />
                        Active
                      </span>
                    </div>
                  </div>
                ))
              )}
            </div>

            {/* Desktop Table (md+) */}
            <div className="hidden md:block overflow-x-auto custom-scrollbar">
              <table className="w-full text-left">
                <thead>
                  <tr className="border-b border-[#E3E8F3] text-[11px] font-bold text-[#69666D] uppercase tracking-[1.2px]">
                    <th className="py-3 px-3">NAME</th>
                    <th className="py-3 px-3">EMAIL</th>
                    <th className="py-3 px-3">ROLE</th>
                    <th className="py-3 px-3">EMPLOYEE ID</th>
                    <th className="py-3 px-3">STATUS</th>
                    {hasControlAccess && <th className="py-3 px-3 text-right">ACTION</th>}
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E3E8F3]">
                  {displayedUsers.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="py-8 text-center text-xs text-[#69666D]">
                        No workspace personnel matching your search or filters.
                      </td>
                    </tr>
                  ) : (
                    displayedUsers.map(u => (
                      <tr key={u.id} className="hover:bg-[#F8FAFE] transition-colors group">
                        {/* Name with Avatar */}
                        <td className="py-3 px-3">
                          <div className="flex items-center gap-2.5">
                            <div
                              className={`w-8 h-8 rounded-full flex items-center justify-center font-bold text-xs shrink-0 shadow-2xs ${getAvatarStyle(
                                u.name,
                                u.role
                              )}`}
                            >
                              {getInitials(u.name)}
                            </div>
                            <span className="text-[13px] font-semibold text-[#2A262C] truncate max-w-[140px]">
                              {u.name}
                            </span>
                          </div>
                        </td>

                        {/* Email */}
                        <td className="py-3 px-3 text-xs text-[#69666D] font-normal">
                          {u.email}
                        </td>

                        {/* Role */}
                        <td className="py-3 px-3">
                          {renderRoleBadge(u.role)}
                        </td>

                        {/* Employee ID */}
                        <td className="py-3 px-3 text-xs text-[#69666D] font-medium">
                          {getDisplayEmployeeId(u.empId) || '-'}
                        </td>

                        {/* Status */}
                        <td className="py-3 px-3">
                          <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#2F4EB8]">
                            <CheckCircle2 size={13} className="text-[#2F4EB8]" />
                            Active
                          </span>
                        </td>

                        {/* Action Control */}
                        {hasControlAccess && (
                          <td className="py-3 px-3 text-right">
                            {canEditUser(u) && (
                              <button
                                type="button"
                                onClick={() => handleEditClick(u)}
                                className="p-1.5 text-[#69666D] hover:text-[#233D96] hover:bg-[#EFF3FD] rounded-[5px] transition-colors cursor-pointer"
                                title="Edit user"
                              >
                                <Pencil size={13} />
                              </button>
                            )}
                          </td>
                        )}
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>

            {/* Pagination Footer Matching Image 2 */}
            <div className="flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-[#E3E8F3] text-xs text-[#69666D]">
              <span>
                {filteredUsers.length === 0
                  ? 'Showing 0-0 of 0'
                  : `Showing ${startIndex + 1}-${Math.min(startIndex + pageSize, filteredUsers.length)} of ${filteredUsers.length}`}
              </span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={currentPage <= 1}
                  onClick={() => setCurrentPage(p => Math.max(p - 1, 1))}
                  className="px-3 py-1.5 border border-[#E3E8F3] rounded-[5px] text-[13px] font-semibold text-[#2A262C] hover:bg-[#F8FAFE] disabled:opacity-40 disabled:cursor-not-allowed transition-colors cursor-pointer"
                >
                  Previous
                </button>
                <button
                  type="button"
                  disabled={currentPage >= totalPages}
                  onClick={() => setCurrentPage(p => Math.min(p + 1, totalPages))}
                  className="px-3 py-1.5 border border-[#E3E8F3] rounded-[5px] text-[13px] font-semibold text-[#2A262C] hover:bg-[#F8FAFE] disabled:opacity-40 disabled:cursor-not-allowed transition-colors cursor-pointer"
                >
                  Next
                </button>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

export default ManagementConsole;
