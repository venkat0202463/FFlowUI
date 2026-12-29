import { useState, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import { useNotifications, type Notification } from '../context/NotificationContext';
import {
  Bell,
  CheckCircle2,
  Search,
  Inbox,
  Zap,
  User,
  AlertCircle,
  MessageSquare,
  Check,
  Trash2,
  ExternalLink
} from 'lucide-react';
import api from '../services/api';
import TaskDetailModal from '../components/TaskDetailModal';

const getNotificationCategory = (notif: Notification): 'approvals' | 'assignments' | 'sprints' | 'mentions' | 'budgets' | 'other' => {
  const t = (notif.title + ' ' + notif.message).toLowerCase();
  if (t.includes('approv') || t.includes('review') || t.includes('clarif')) return 'approvals';
  if (t.includes('assign') || t.includes('developer')) return 'assignments';
  if (t.includes('sprint') || t.includes('burndown') || t.includes('velocity')) return 'sprints';
  if (t.includes('budget') || t.includes('financial') || t.includes('cost') || t.includes('exceed')) return 'budgets';
  if (t.includes('mention') || t.includes('comment') || t.includes('@')) return 'mentions';
  return 'other';
};

const formatRelativeTime = (timestamp: string) => {
  if (!timestamp) return 'Just now';
  const date = new Date(timestamp);
  const now = new Date();
  const diffMs = now.getTime() - date.getTime();
  const diffMins = Math.floor(diffMs / (1000 * 60));
  const diffHours = Math.floor(diffMs / (1000 * 60 * 60));
  const diffDays = Math.floor(diffMs / (1000 * 60 * 60 * 24));

  if (diffMins < 1) return 'Just now';
  if (diffMins < 60) return `${diffMins} m ago`;
  if (diffHours < 24) return `${diffHours} h ago`;
  if (diffDays === 1) return 'Yesterday';
  if (diffDays < 7) return `${diffDays} d ago`;
  return date.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
};

const renderMessageWithKeys = (message: string) => {
  if (!message) return null;
  const keyRegex = /\b([A-Z]{2,10}-\d+)\b/g;
  const parts = message.split(keyRegex);
  return (
    <>
      {parts.map((part, i) => {
        if (part.match(/^[A-Z]{2,10}-\d+$/)) {
          return (
            <span key={i} className="text-[#2F4EB8] font-bold">
              {part}
            </span>
          );
        }
        return part;
      })}
    </>
  );
};

const Notifications = () => {
  const {
    notifications,
    markAsRead,
    markAllAsRead,
    clearAll
  } = useNotifications();

  const navigate = useNavigate();

  const [activeTab, setActiveTab] = useState<'ALL' | 'UNREAD' | 'READ'>('ALL');
  const [selectedCategory, setSelectedCategory] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [displayLimit, setDisplayLimit] = useState(15);
  const [selectedTaskId, setSelectedTaskId] = useState<number | null>(null);
  const [selectedTaskProjectId, setSelectedTaskProjectId] = useState<number | null>(null);

  const handleNotificationClick = async (notif: Notification) => {
    markAsRead(notif.id);

    const directTargetId = notif.targetId || notif.taskId;
    const targetType = (notif.targetType || '').toUpperCase();
    const isReview = (notif as any).type === 'TASK_SUBMIT' ||
      notif.title?.toLowerCase().includes('submitted') ||
      notif.message?.toLowerCase().includes('pending pm review');

    // 1. PM review submission notifications route straight to the Review Queue
    if (isReview) {
      navigate('/dashboard/pm-review-queue');
      return;
    }

    // 2. Project-level notifications route to projects
    if (targetType === 'PROJECT' || (notif as any).type === 'PROJECT_CREATE' || (notif as any).type === 'PROJECT_ASSIGN') {
      const pId = notif.projectId || directTargetId;
      navigate(`/dashboard/project/${pId}`);
      return;
    }

    // 3. Directly open the particular task detail modal
    if (directTargetId) {
      const numericId = Number(directTargetId);
      if (!isNaN(numericId)) {
        setSelectedTaskId(numericId);
        setSelectedTaskProjectId(notif.projectId ? Number(notif.projectId) : 1);
        return;
      }
    }

    // 4. Fallback for legacy notifications: search by query/title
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
          setSelectedTaskId(tasks[0].id);
          setSelectedTaskProjectId(tasks[0].projectId || tasks[0].project?.id || 1);
          return;
        }
      }
    } catch (err) {
      console.error("Failed to route notification click:", err);
    }
  };

  // Counts
  const unreadCount = useMemo(() => notifications.filter(n => !n.read).length, [notifications]);
  const readCount = useMemo(() => notifications.filter(n => n.read).length, [notifications]);

  // Dynamic category counts (unread)
  const categoryCounts = useMemo(() => {
    const counts = {
      approvals: 0,
      assignments: 0,
      sprints: 0,
      mentions: 0,
      budgets: 0
    };
    notifications.forEach(n => {
      if (!n.read) {
        const cat = getNotificationCategory(n);
        if (cat in counts) {
          counts[cat as keyof typeof counts]++;
        }
      }
    });
    return counts;
  }, [notifications]);

  // Filtering
  const filteredNotifications = useMemo(() => {
    return notifications.filter(notif => {
      // Tab filter
      if (activeTab === 'UNREAD' && notif.read) return false;
      if (activeTab === 'READ' && !notif.read) return false;

      // Category filter (from right sidebar)
      if (selectedCategory && getNotificationCategory(notif) !== selectedCategory) {
        return false;
      }

      // Search filter
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        const matches =
          notif.title.toLowerCase().includes(q) ||
          notif.message.toLowerCase().includes(q);
        if (!matches) return false;
      }

      return true;
    });
  }, [notifications, activeTab, selectedCategory, searchQuery]);

  // Grouping by date
  const groupedNotifications = useMemo(() => {
    const limited = filteredNotifications.slice(0, displayLimit);
    const groups: { label: string; items: Notification[] }[] = [];

    const now = new Date();
    const todayStr = now.toDateString();
    const yesterday = new Date(now);
    yesterday.setDate(now.getDate() - 1);
    const yesterdayStr = yesterday.toDateString();

    const todayItems: Notification[] = [];
    const yesterdayItems: Notification[] = [];
    const earlierItems: Notification[] = [];

    limited.forEach(n => {
      const d = new Date(n.timestamp || Date.now());
      const dStr = d.toDateString();
      if (dStr === todayStr) {
        todayItems.push(n);
      } else if (dStr === yesterdayStr) {
        yesterdayItems.push(n);
      } else {
        earlierItems.push(n);
      }
    });

    if (todayItems.length > 0) groups.push({ label: 'TODAY', items: todayItems });
    if (yesterdayItems.length > 0) groups.push({ label: 'YESTERDAY', items: yesterdayItems });
    if (earlierItems.length > 0) groups.push({ label: 'EARLIER', items: earlierItems });

    return groups;
  }, [filteredNotifications, displayLimit]);

  const getNotificationIcon = (notif: Notification) => {
    const cat = getNotificationCategory(notif);
    switch (cat) {
      case 'approvals':
        return (
          <div className="text-[#2F4EB8] flex items-center justify-center shrink-0">
            <CheckCircle2 size={16} />
          </div>
        );
      case 'assignments':
        return (
          <div className="text-[#2F4EB8] flex items-center justify-center shrink-0">
            <User size={16} />
          </div>
        );
      case 'sprints':
        return (
          <div className="text-[#2F4EB8] flex items-center justify-center shrink-0">
            <Zap size={16} />
          </div>
        );
      case 'budgets':
        return (
          <div className="text-[#B42318] flex items-center justify-center shrink-0">
            <AlertCircle size={16} />
          </div>
        );
      case 'mentions':
        return (
          <div className="text-[#2F4EB8] flex items-center justify-center shrink-0">
            <MessageSquare size={16} />
          </div>
        );
      default:
        return (
          <div className="text-[#2F4EB8] flex items-center justify-center shrink-0">
            <Bell size={16} />
          </div>
        );
    }
  };

  return (
    <div className="p-[16px] md:p-8 max-w-[1600px] mx-auto w-full font-sans bg-white min-h-screen space-y-5 sm:space-y-6">
      {/* Top Header */}
      <div className="flex flex-col md:flex-row md:items-start justify-between gap-4">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <span className="w-2.5 h-2.5 rounded-[2px] bg-[#3E60DA] shrink-0"></span>
            <span className="text-[11px] font-bold text-[#69666D] uppercase tracking-[1.4px]">
              NOTIFICATIONS
            </span>
          </div>
          <h1 className="text-2xl sm:text-[28px] md:text-[32px] font-bold text-[#2A262C] tracking-tight">
            Everything that needs <span className="text-[#3E60DA]">your attention.</span>
          </h1>
          <p className="text-sm text-[#69666D]">
            {unreadCount} unread across approvals, assignments, sprints and budgets.
          </p>
        </div>

        {/* Action Buttons */}
        <div className="flex flex-wrap items-center gap-2 sm:gap-2.5 shrink-0 self-start md:self-auto">
          <button
            onClick={markAllAsRead}
            disabled={unreadCount === 0}
            className="px-4 py-2 bg-white border border-[#E3E8F3] hover:bg-[#F8FAFE] text-[#2F4EB8] hover:text-[#233D96] rounded-[5px] text-sm font-semibold transition-all shadow-xs flex items-center gap-2 cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
          >
            <Check size={14} className="text-[#2F4EB8]" />
            Mark all as read
          </button>
          <button
            onClick={clearAll}
            disabled={notifications.length === 0}
            className="px-4 py-2 bg-white border border-[#E3E8F3] hover:bg-[#F8FAFE] text-[#2F4EB8] hover:text-[#233D96] rounded-[5px] text-sm font-semibold transition-all shadow-xs flex items-center gap-2 cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
          >
            Clear all
          </button>
        </div>
      </div>

      {/* 2-Column Layout */}
      <div className="grid grid-cols-1 lg:grid-cols-[1fr_290px] xl:grid-cols-[1fr_310px] gap-6 items-start">
        {/* Left Column: Notification Feed Card */}
        <div className="bg-white border border-[#E3E8F3] rounded-[9px] shadow-xs overflow-hidden min-w-0">
          {/* Tabs on top of card */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 sm:gap-4 px-[14px] sm:px-6 border-b border-[#E3E8F3] bg-white">
            <div className="flex items-center gap-5 sm:gap-8 -mb-px overflow-x-auto no-scrollbar">
              {(
                [
                  { key: 'ALL', label: 'All', count: notifications.length },
                  { key: 'UNREAD', label: 'Unread', count: unreadCount },
                  { key: 'READ', label: 'Read', count: readCount }
                ] as const
              ).map(tab => (
                <button
                  key={tab.key}
                  onClick={() => { setActiveTab(tab.key); setDisplayLimit(15); }}
                  className={`relative py-3.5 text-sm font-semibold transition-all flex items-center gap-2 cursor-pointer ${activeTab === tab.key
                    ? 'text-[#2F4EB8]'
                    : 'text-[#69666D] hover:text-[#2A262C]'
                    }`}
                >
                  <span>{tab.label}</span>
                  <span
                    className={`px-2 py-0.5 rounded-[4px] text-xs font-semibold ${activeTab === tab.key
                      ? 'bg-[#EFF3FD] text-[#2F4EB8]'
                      : 'bg-[#F1F5F9] text-[#2A262C]'
                      }`}
                  >
                    {tab.count}
                  </span>
                  {activeTab === tab.key && (
                    <span className="absolute bottom-0 left-0 right-0 h-[2.5px] bg-[#2F4EB8]" />
                  )}
                </button>
              ))}
            </div>

            {/* Quick search input */}
            <div className="relative w-full sm:w-60 mb-2.5 sm:my-2">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-[#69666D] w-3.5 h-3.5" />
              <input
                type="text"
                placeholder="Search notifications..."
                value={searchQuery}
                onChange={e => setSearchQuery(e.target.value)}
                className="w-full pl-8 pr-3 py-1.5 border border-[#E3E8F3] hover:border-[#2F4EB8] focus:border-[#2F4EB8] rounded-lg text-xs text-[#2A262C] placeholder-[#69666D] outline-none transition-colors bg-white font-normal"
              />
            </div>
          </div>

          {/* Category Filter Active Indicator */}
          {selectedCategory && (
            <div className="px-[14px] sm:px-6 py-2 bg-[#EFF3FD] border-b border-[#E3E8F3] flex items-center justify-between text-xs text-[#2F4EB8]">
              <span>
                Filtered by: <strong className="capitalize">{selectedCategory}</strong>
              </span>
              <button
                onClick={() => setSelectedCategory(null)}
                className="font-semibold hover:underline cursor-pointer"
              >
                Clear filter
              </button>
            </div>
          )}

          {/* Grouped Notifications List with Scroll Option */}
          {groupedNotifications.length > 0 ? (
            <div className="overflow-y-auto max-h-[600px] custom-scrollbar">
              {groupedNotifications.map(group => (
                <div key={group.label}>
                  {/* Group header */}
                  <div className="text-[11px] font-bold text-[#69666D] uppercase tracking-wider px-[14px] sm:px-6 py-2.5 bg-[#F8FAFE] border-b border-[#E3E8F3] sticky top-0 z-10">
                    {group.label}
                  </div>

                  {/* Group items */}
                  <div className="divide-y divide-[#E3E8F3]">
                    {group.items.map(notif => (
                      <div
                        key={notif.id}
                        onClick={() => handleNotificationClick(notif)}
                        className={`px-[14px] sm:px-6 py-[12px] sm:py-4 flex items-start gap-3 sm:gap-3.5 hover:bg-[#F8FAFE] transition-colors cursor-pointer group ${
                          !notif.read ? 'bg-[#F8FAFE]/60' : ''
                        }`}
                      >
                        {/* Left Icon */}
                        {getNotificationIcon(notif)}

                        {/* Content */}
                        <div className="flex-1 min-w-0">
                          <div className="flex items-center justify-between gap-3">
                            <h4 className="text-sm font-semibold text-[#2A262C] line-clamp-1">
                              {notif.title}
                            </h4>
                            <div className="flex items-center gap-2 shrink-0">
                              {!notif.read && (
                                <span className="w-2 h-2 rounded-full bg-[#2F4EB8]" title="Unread"></span>
                              )}
                              <span className="text-xs text-[#69666D] font-normal">
                                {formatRelativeTime(notif.timestamp)}
                              </span>
                            </div>
                          </div>

                          <p className="text-xs text-[#69666D] leading-relaxed mt-1">
                            {renderMessageWithKeys(notif.message)}
                          </p>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <div className="py-24 text-center flex flex-col items-center justify-center">
              <Inbox size={44} className="text-[#69666D]/40 mb-3" />
              <h3 className="text-base font-semibold text-[#2A262C]">No notifications</h3>
              <p className="text-xs text-[#69666D] mt-1 max-w-[280px] mx-auto">
                {searchQuery
                  ? 'No notifications found matching your search query.'
                  : selectedCategory
                    ? `No notifications in ${selectedCategory}.`
                    : activeTab === 'UNREAD'
                      ? 'All caught up! You have read all notifications.'
                      : 'No new activity updates at the moment.'}
              </p>
            </div>
          )}

          {/* Card Footer with View all option */}
          {filteredNotifications.length > 0 && (
            <div className="px-[14px] sm:px-6 py-3 sm:py-3.5 border-t border-[#E3E8F3] flex flex-wrap items-center justify-between gap-2 bg-white text-xs text-[#69666D]">
              <div>
                Showing {Math.min(displayLimit, filteredNotifications.length)} of {filteredNotifications.length} notifications
              </div>
              {filteredNotifications.length > 15 && (
                <button
                  onClick={() => setDisplayLimit(prev => (prev === 15 ? filteredNotifications.length : 15))}
                  className="font-semibold text-[#2F4EB8] hover:text-[#233D96] hover:underline cursor-pointer"
                >
                  {displayLimit === 15 ? `View all (${filteredNotifications.length})` : 'Show less'}
                </button>
              )}
            </div>
          )}
        </div>

        {/* Right Column: Widgets */}
        <div className="space-y-4">
          {/* Card 1: By type */}
          <div className="bg-white border border-[#E3E8F3] rounded-[9px] shadow-xs p-[16px] sm:p-5 space-y-3">
            <div className="flex items-center justify-between pb-2 border-b border-[#E3E8F3]">
              <span className="text-sm font-bold text-[#2A262C]">By type</span>
              <span className="text-xs font-medium text-[#69666D]">Unread</span>
            </div>

            <div className="space-y-1">
              {[
                { key: 'approvals', label: 'Approvals', icon: CheckCircle2, count: categoryCounts.approvals, color: 'text-[#2F4EB8]' },
                { key: 'assignments', label: 'Assignments', icon: User, count: categoryCounts.assignments, color: 'text-[#2F4EB8]' },
                { key: 'sprints', label: 'Sprint updates', icon: Zap, count: categoryCounts.sprints, color: 'text-[#2F4EB8]' },
                { key: 'mentions', label: 'Mentions', icon: MessageSquare, count: categoryCounts.mentions, color: 'text-[#2F4EB8]' },
                { key: 'budgets', label: 'Budget alerts', icon: AlertCircle, count: categoryCounts.budgets, color: 'text-[#B42318]' }
              ].map(item => (
                <button
                  key={item.key}
                  onClick={() => setSelectedCategory(prev => (prev === item.key ? null : item.key))}
                  className={`w-full flex items-center justify-between px-2.5 py-2 rounded-[5px] text-xs font-medium transition-colors cursor-pointer ${selectedCategory === item.key
                    ? 'bg-[#EFF3FD] text-[#2F4EB8] font-bold'
                    : 'text-[#2A262C] hover:bg-[#F8FAFE]'
                    }`}
                >
                  <div className="flex items-center gap-2.5">
                    <item.icon size={15} className={selectedCategory === item.key ? 'text-[#2F4EB8]' : item.color} />
                    <span>{item.label}</span>
                  </div>
                  <span className={`text-xs ${selectedCategory === item.key ? 'text-[#2F4EB8] font-bold' : 'text-[#2A262C] font-semibold'}`}>
                    {item.count}
                  </span>
                </button>
              ))}
            </div>
          </div>

          {/* Card 2: Delivery Channels */}
          <div className="bg-white border border-[#E3E8F3] rounded-[9px] shadow-xs p-[16px] sm:p-5 space-y-2.5">
            <div className="flex items-center gap-2">
              <span className="w-2 h-2 rounded-[2px] bg-[#3E60DA] shrink-0"></span>
              <span className="text-[10px] font-bold text-[#69666D] uppercase tracking-[1.4px]">
                DELIVERY CHANNELS
              </span>
            </div>
            <p className="text-xs text-[#69666D] leading-relaxed">
              In-app and email are on. Change channels in System settings.
            </p>
            <button
              onClick={() => navigate('/dashboard/settings')}
              className="text-xs font-semibold text-[#2F4EB8] hover:text-[#233D96] hover:underline flex items-center gap-1 cursor-pointer pt-0.5"
            >
              Open System settings
            </button>
          </div>
        </div>
      </div>

      {selectedTaskId && (
        <TaskDetailModal
          taskId={selectedTaskId}
          projectId={selectedTaskProjectId || 1}
          isOpen={true}
          onClose={() => {
            setSelectedTaskId(null);
            setSelectedTaskProjectId(null);
          }}
          onUpdate={() => { }}
          onDelete={() => {
            setSelectedTaskId(null);
            setSelectedTaskProjectId(null);
          }}
        />
      )}
    </div>
  );
};

export default Notifications;
