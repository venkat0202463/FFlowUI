import React, { useEffect } from 'react';
import {
  X,
  CheckCircle2,
  AlertTriangle,
  AlertOctagon,
  Clock,
  Layers,
  Users,
  Calendar,
  Zap,
  Tag
} from 'lucide-react';
import type { KPICardData } from '../services/kpiCalculations';
import type { Task } from '../types';
import { getTaskCode } from '../services/projectUtils';

interface KPIDrillDownModalProps {
  isOpen: boolean;
  onClose: () => void;
  kpi: KPICardData | null;
  projectName?: string;
  onSelectTask?: (taskId: number) => void;
}

export const KPIDrillDownModal: React.FC<KPIDrillDownModalProps> = ({
  isOpen,
  onClose,
  kpi,
  projectName,
  onSelectTask
}) => {
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    if (isOpen) {
      document.addEventListener('keydown', handleKeyDown);
    }
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen || !kpi) return null;

  const getStatusIcon = (status: string) => {
    switch (status) {
      case 'On Track':
        return <CheckCircle2 size={16} className="text-[#2F4EB8]" />;
      case 'At Risk':
        return <AlertTriangle size={16} className="text-[#69666D]" />;
      case 'Critical':
        return <AlertOctagon size={16} className="text-[#B42318]" />;
      default:
        return null;
    }
  };

  const getStatusBadgeClass = (status: string) => {
    switch (status) {
      case 'On Track':
        return 'bg-[#EFF3FD] text-[#2F4EB8] border-[#D1E7FC]';
      case 'At Risk':
        return 'bg-[#F8FAFE] text-[#69666D] border-[#E3E8F3]';
      case 'Critical':
        return 'bg-[#F8FAFE] text-[#B42318] border-[#E3E8F3]';
      default:
        return 'bg-[#F8FAFE] text-[#69666D] border-[#E3E8F3]';
    }
  };

  const renderTaskTable = (tasks: Task[], extraColumns?: { header: string; render: (t: Task) => React.ReactNode }[]) => {
    if (!tasks || tasks.length === 0) {
      return (
        <div className="text-center py-8 text-[#69666D] bg-[#F8FAFE] rounded-[9px] border border-[#E3E8F3]">
          <p className="text-sm font-medium">No tasks found matching this KPI criteria.</p>
        </div>
      );
    }

    return (
      <>
        {/* Mobile Task Cards */}
        <div className="sm:hidden space-y-2.5">
          {tasks.map(t => (
            <div
              key={t.id}
              onClick={() => onSelectTask && onSelectTask(t.id)}
              className={`bg-white p-[12px] rounded-lg border border-[#E3E8F3] space-y-2 ${onSelectTask ? 'cursor-pointer active:bg-[#F8FAFE]' : ''}`}
            >
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0 flex-1">
                  <span className="font-mono text-[11px] font-bold text-[#2F4EB8] block">
                    {getTaskCode(t.id, projectName, t.projectSequence)}
                  </span>
                  <p className="text-[13px] font-medium text-[#2A262C] mt-0.5 break-words">{t.title}</p>
                </div>
                <span className="px-2 py-0.5 rounded text-[11px] font-bold bg-[#F8FAFE] text-[#2A262C] border border-[#E3E8F3] shrink-0">
                  {t.storyPoints || 0} SP
                </span>
              </div>

              <div className="flex flex-wrap items-center gap-1.5">
                <span className="px-2 py-0.5 rounded text-[10.5px] font-bold bg-[#F8FAFE] text-[#69666D] border border-[#E3E8F3]">
                  {t.issueType || 'TASK'}
                </span>
                <span className={`px-2 py-0.5 rounded text-[10.5px] font-bold ${t.priority?.toUpperCase() === 'HIGH' ? 'bg-[#F8FAFE] text-[#B42318] border border-[#E3E8F3]' : t.priority?.toUpperCase() === 'LOW' ? 'bg-[#EFF3FD] text-[#2F4EB8] border border-[#D1E7FC]' : 'bg-[#F8FAFE] text-[#69666D] border border-[#E3E8F3]'}`}>
                  {t.priority || 'MEDIUM'}
                </span>
                <span className="px-2 py-0.5 rounded text-[10.5px] font-bold bg-[#EFF3FD] text-[#2F4EB8] border border-[#D1E7FC]">
                  {t.status || 'To Do'}
                </span>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 pt-1.5 border-t border-[#E3E8F3] text-xs">
                <span className="text-[#2A262C] truncate">
                  {t.assignee?.name || <span className="text-[#69666D]">Unassigned</span>}
                </span>
                {extraColumns && extraColumns.length > 0 && (
                  <div className="flex flex-wrap items-center gap-2">
                    {extraColumns.map((col, idx) => (
                      <div key={idx} className="flex items-center gap-1 text-[11px]">
                        <span className="text-[#69666D] font-medium">{col.header}:</span>
                        <span>{col.render(t)}</span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          ))}
        </div>

        {/* Desktop Table */}
        <div className="hidden sm:block overflow-x-auto border border-[#E3E8F3] rounded-lg">
          <table className="w-full text-left border-collapse text-[13px]">
            <thead>
              <tr className="bg-[#F8FAFE] border-b border-[#E3E8F3] text-[#69666D] font-bold">
                <th className="py-2.5 px-4">Key</th>
                <th className="py-2.5 px-4">Title</th>
                <th className="py-2.5 px-4">Type</th>
                <th className="py-2.5 px-4">Priority</th>
                <th className="py-2.5 px-4">Status</th>
                <th className="py-2.5 px-4">Assignee</th>
                <th className="py-2.5 px-4 text-center">SP</th>
                {extraColumns?.map((col, idx) => (
                  <th key={idx} className="py-2.5 px-4">{col.header}</th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E3E8F3] bg-white">
              {tasks.map(t => (
                <tr
                  key={t.id}
                  onClick={() => onSelectTask && onSelectTask(t.id)}
                  className={`hover:bg-[#F8FAFE]/60 transition-colors ${onSelectTask ? 'cursor-pointer' : ''}`}
                >
                  <td className="py-2.5 px-4 font-mono font-bold text-[#2F4EB8] whitespace-nowrap">
                    {getTaskCode(t.id, projectName, t.projectSequence)}
                  </td>
                  <td className="py-2.5 px-4 font-medium text-[#2A262C] max-w-xs truncate" title={t.title}>
                    {t.title}
                  </td>
                  <td className="py-2.5 px-4 whitespace-nowrap">
                    <span className="px-2 py-0.5 rounded text-[11px] font-bold bg-[#F8FAFE] text-[#69666D] border border-[#E3E8F3]">
                      {t.issueType || 'TASK'}
                    </span>
                  </td>
                  <td className="py-2.5 px-4 whitespace-nowrap">
                    <span className={`px-2 py-0.5 rounded text-[11px] font-bold ${t.priority?.toUpperCase() === 'HIGH' ? 'bg-[#F8FAFE] text-[#B42318] border border-[#E3E8F3]' : t.priority?.toUpperCase() === 'LOW' ? 'bg-[#EFF3FD] text-[#2F4EB8] border border-[#D1E7FC]' : 'bg-[#F8FAFE] text-[#69666D] border border-[#E3E8F3]'}`}>
                      {t.priority || 'MEDIUM'}
                    </span>
                  </td>
                  <td className="py-2.5 px-4 whitespace-nowrap">
                    <span className={`px-2 py-0.5 rounded text-[11px] font-bold ${t.status?.toUpperCase() === 'DONE' || t.status?.toUpperCase() === 'COMPLETED' ? 'bg-[#EFF3FD] text-[#2F4EB8] border border-[#D1E7FC]' : 'bg-[#EFF3FD] text-[#2F4EB8] border border-[#D1E7FC]'}`}>
                      {t.status || 'To Do'}
                    </span>
                  </td>
                  <td className="py-2.5 px-4 text-[#2A262C] whitespace-nowrap truncate max-w-[120px]">
                    {t.assignee?.name || <span className="text-[#69666D]">Unassigned</span>}
                  </td>
                  <td className="py-2.5 px-4 text-center font-bold text-[#2A262C]">
                    {t.storyPoints || 0}
                  </td>
                  {extraColumns?.map((col, idx) => (
                    <td key={idx} className="py-2.5 px-4 whitespace-nowrap">
                      {col.render(t)}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </>
    );
  };

  const renderDetailsBody = () => {
    const data = kpi.detailsData || {};

    switch (kpi.id) {
      case 'project-health':
        return (
          <div className="space-y-4 sm:space-y-6">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 sm:gap-4">
              <div className="bg-white p-[12px] sm:p-4 rounded-[9px] border border-[#E3E8F3] text-center shadow-2xs min-w-0">
                <p className="text-[11px] font-bold text-[#69666D] uppercase">Current Score</p>
                <p className="text-2xl sm:text-3xl font-bold text-[#2A262C] mt-1">{data.healthScore || 0}%</p>
              </div>
              <div className="bg-white p-[12px] sm:p-4 rounded-[9px] border border-[#E3E8F3] text-center shadow-2xs min-w-0">
                <p className="text-[11px] font-bold text-[#69666D] uppercase">Previous Score</p>
                <p className="text-2xl sm:text-3xl font-bold text-[#2A262C] mt-1">{data.prevHealthScore !== null && data.prevHealthScore !== undefined ? `${data.prevHealthScore}%` : '0%'}</p>
                <p className="text-[11px] text-[#69666D] mt-2">{data.hasPreviousPeriod ? 'Previous comparison period' : 'Initial period'}</p>
              </div>
              <div className="bg-white p-[12px] sm:p-4 rounded-[9px] border border-[#E3E8F3] text-center shadow-2xs min-w-0">
                <p className="text-[11px] font-bold text-[#69666D] uppercase">Trend Analysis</p>
                <p className="text-lg sm:text-2xl font-bold text-[#2A262C] mt-1">
                  {kpi.trendText}
                </p>
                <p className="text-[11px] text-[#69666D] mt-2">Overall composite trajectory</p>
              </div>
            </div>
          </div>
        );

      case 'completion':
        return (
          <div className="space-y-4 sm:space-y-6">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 sm:gap-4">
              <div className="bg-white p-[12px] sm:p-4 rounded-[9px] border border-[#E3E8F3] shadow-2xs min-w-0">
                <p className="text-[11px] font-bold text-[#69666D] uppercase tracking-wider">Total Scope</p>
                <p className="text-xl sm:text-2xl font-bold text-[#2A262C] mt-1">{data.totalPoints} Story Points</p>
                <p className="text-[12px] text-[#69666D] mt-1">{(data.doneTasks?.length || 0) + (data.openTasks?.length || 0)} Total Tasks</p>
              </div>
              <div className="bg-white p-[12px] sm:p-4 rounded-[9px] border border-[#E3E8F3] shadow-2xs min-w-0">
                <p className="text-[11px] font-bold text-[#2F4EB8] uppercase tracking-wider">Completed</p>
                <p className="text-xl sm:text-2xl font-bold text-[#2F4EB8] mt-1">{data.completedPoints} Story Points</p>
                <p className="text-[12px] text-[#69666D] mt-1">{data.completedTasksCount} Tasks Done</p>
              </div>
              <div className="bg-white p-[12px] sm:p-4 rounded-[9px] border border-[#E3E8F3] shadow-2xs min-w-0">
                <p className="text-[11px] font-bold text-[#69666D] uppercase tracking-wider">Remaining</p>
                <p className="text-xl sm:text-2xl font-bold text-[#2A262C] mt-1">{data.remainingPoints} Story Points</p>
                <p className="text-[12px] text-[#69666D] mt-1">{data.remainingTasksCount} Tasks Pending</p>
              </div>
            </div>

            <div>
              <h4 className="text-sm font-bold text-[#2A262C] mb-3 flex items-center gap-2">
                <Layers size={16} className="text-[#2F4EB8]" /> Active / Pending Scope ({data.openTasks?.length || 0})
              </h4>
              {renderTaskTable(data.openTasks || [])}
            </div>

            {data.doneTasks && data.doneTasks.length > 0 && (
              <div>
                <h4 className="text-sm font-bold text-[#2A262C] mb-3 flex items-center gap-2">
                  <CheckCircle2 size={16} className="text-[#2F4EB8]" /> Completed Scope ({data.doneTasks.length})
                </h4>
                {renderTaskTable(data.doneTasks)}
              </div>
            )}
          </div>
        );

      case 'overdue-work':
        return (
          <div className="space-y-4 sm:space-y-6">
            <div className="bg-[#F8FAFE] p-[14px] sm:p-4 rounded-[9px] border border-[#E3E8F3] flex flex-wrap items-center justify-between gap-2.5">
              <div className="min-w-0">
                <p className="text-xs font-bold text-[#69666D] uppercase tracking-wider">Overdue Workload Summary</p>
                <p className="text-lg sm:text-2xl font-bold text-[#2A262C] mt-1">{data.overdueTasks?.length || 0} Overdue Tasks ({data.overduePoints || 0} Story Points)</p>
              </div>
              <span className={`px-3 py-1 bg-white text-xs font-bold rounded border whitespace-nowrap shrink-0 ${(data.overdueTasks?.length || 0) > 0 ? 'text-[#B42318] border-[#E3E8F3]' : 'text-[#2F4EB8] border-[#D1E7FC]'}`}>
                {(data.overdueTasks?.length || 0) > 0 ? 'Action Required' : 'All Clear'}
              </span>
            </div>

            <div>
              <h4 className="text-sm font-bold text-[#2A262C] mb-3 flex items-center gap-2">
                <Clock size={16} className={(data.overdueTasks?.length || 0) > 0 ? "text-[#B42318]" : "text-[#2F4EB8]"} /> Overdue Work Items
              </h4>
              {renderTaskTable(data.overdueTasks || [], [
                {
                  header: 'Due Date',
                  render: (t) => (
                    <span className="text-[#2A262C] font-semibold flex items-center gap-1.5">
                      <Calendar size={13} className="text-[#B42318]" /> {t.dueDate || 'N/A'}
                    </span>
                  )
                }
              ])}
            </div>
          </div>
        );

      case 'open-blockers':
        return (
          <div className="space-y-4 sm:space-y-6">
            <div className="bg-[#EFF3FD] p-[14px] sm:p-4 rounded-[9px] border border-[#D1E7FC] flex flex-wrap items-center justify-between gap-2.5">
              <div className="min-w-0">
                <p className="text-xs font-bold text-[#2F4EB8] uppercase tracking-wider">Blocker Impediments</p>
                <p className="text-lg sm:text-2xl font-bold text-[#2A262C] mt-1">{data.blockerTasks?.length || 0} Unresolved Blockers ({data.blockerPoints || 0} Story Points)</p>
              </div>
              <span className={`px-3 py-1 bg-white text-xs font-bold rounded border whitespace-nowrap shrink-0 ${(data.blockerTasks?.length || 0) > 0 ? 'text-[#B42318] border-[#E3E8F3]' : 'text-[#2F4EB8] border-[#D1E7FC]'}`}>
                {(data.blockerTasks?.length || 0) > 0 ? 'Resolution Needed' : 'All Clear'}
              </span>
            </div>

            <div>
              <h4 className="text-sm font-bold text-[#2A262C] mb-3 flex items-center gap-2">
                <AlertTriangle size={16} className={(data.blockerTasks?.length || 0) > 0 ? "text-[#B42318]" : "text-[#2F4EB8]"} /> Active Blockers & Dependencies
              </h4>
              {renderTaskTable(data.blockerTasks || [], [
                {
                  header: 'Tags / Reason',
                  render: (t) => (
                    <div className="flex flex-wrap gap-1">
                      {(t.tags || []).map((tg, i) => (
                        <span key={i} className="px-1.5 py-0.5 bg-[#EFF3FD] text-[#2F4EB8] border border-[#D1E7FC] rounded text-[10px] font-bold">
                          {tg}
                        </span>
                      ))}
                      {t.issueType === 'BUG' && t.priority === 'HIGH' && (
                        <span className="px-1.5 py-0.5 bg-[#F8FAFE] text-[#B42318] border border-[#E3E8F3] rounded text-[10px] font-bold">
                          Critical Bug
                        </span>
                      )}
                    </div>
                  )
                }
              ])}
            </div>
          </div>
        );

      case 'scope-change': {
        const addedPts = data.addedPoints !== undefined ? data.addedPoints : (data.totalNewPoints || 0);
        const removedPts = data.removedPoints || 0;

        return (
          <div className="space-y-4 sm:space-y-6">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 sm:gap-3">
              <div className="bg-white p-[12px] sm:p-3.5 rounded-[9px] border border-[#E3E8F3] text-center shadow-2xs min-w-0">
                <p className="text-[10px] font-bold text-[#69666D] uppercase tracking-[1.2px]">Tasks Added</p>
                <p className="text-xl font-medium tracking-[-0.7px] text-[#2A262C] mt-1">
                  +{data.scopeChangeTasks?.length || 0}
                </p>
              </div>
              <div className="bg-white p-[12px] sm:p-3.5 rounded-[9px] border border-[#E3E8F3] text-center shadow-2xs min-w-0">
                <p className="text-[10px] font-bold text-[#69666D] uppercase tracking-[1.2px]">Points Added</p>
                <p className="text-xl font-medium tracking-[-0.7px] text-[#2F4EB8] mt-1">
                  +{addedPts} SP
                </p>
              </div>
              <div className="bg-white p-[12px] sm:p-3.5 rounded-[9px] border border-[#E3E8F3] text-center shadow-2xs min-w-0">
                <p className="text-[10px] font-bold text-[#69666D] uppercase tracking-[1.2px]">Points Removed</p>
                <p className={`text-xl font-medium tracking-[-0.7px] mt-1 ${removedPts > 0 ? 'text-[#B42318]' : 'text-[#2A262C]'}`}>
                  -{removedPts} SP
                </p>
              </div>
            </div>

            <div>
              <h4 className="text-sm font-bold text-[#2A262C] mb-3 flex items-center gap-2">
                <Tag size={16} className="text-[#2F4EB8]" /> Recently Added Tasks ({data.scopeChangeTasks?.length || 0})
              </h4>
              {renderTaskTable(data.scopeChangeTasks || [], [
                {
                  header: 'Removed Points',
                  render: (t) => {
                    const change = (data.scopeChanges || []).find((c: any) =>
                      (c.taskId === t.id || c.taskKey === getTaskCode(t.id, projectName, t.projectSequence)) &&
                      ((c.pointsDiff || 0) < 0 || c.changeType === 'POINTS_DECREASED')
                    );
                    if (change && change.pointsDiff && Math.abs(change.pointsDiff) > 0) {
                      return <span className="text-[#B42318] font-bold">-{Math.abs(change.pointsDiff)} SP</span>;
                    }
                    return <span className="text-[#2A262C]">0 SP</span>;
                  }
                },
                {
                  header: 'Created At',
                  render: (t) => (
                    <span className="text-[#2A262C]">
                      {t.createdAt ? new Date(t.createdAt).toLocaleDateString() : 'N/A'}
                    </span>
                  )
                }
              ])}
            </div>
          </div>
        );
      }

      case 'velocity':
        return (
          <div className="space-y-4 sm:space-y-6">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 sm:gap-4">
              <div className="bg-white p-[12px] sm:p-4 rounded-[9px] border border-[#E3E8F3] text-center shadow-2xs min-w-0">
                <p className="text-[11px] font-bold text-[#69666D] uppercase">Current Velocity</p>
                <p className="text-2xl sm:text-3xl font-bold text-[#2F4EB8] mt-1">{data.currentVelocity || 0} SP</p>
                <p className="text-[11px] text-[#69666D] mt-1">Completed points</p>
              </div>
              <div className="bg-white p-[12px] sm:p-4 rounded-[9px] border border-[#E3E8F3] text-center shadow-2xs min-w-0">
                <p className="text-[11px] font-bold text-[#69666D] uppercase">Previous Sprint</p>
                <p className="text-2xl sm:text-3xl font-bold text-[#2A262C] mt-1">{data.hasPreviousPeriod ? `${data.prevVelocity || 0} SP` : '0 SP'}</p>
                <p className="text-[11px] text-[#69666D] mt-1">{data.hasPreviousPeriod ? 'Historical delivery' : 'First sprint baseline'}</p>
              </div>
              <div className="bg-white p-[12px] sm:p-4 rounded-[9px] border border-[#E3E8F3] text-center shadow-2xs min-w-0">
                <p className="text-[11px] font-bold text-[#69666D] uppercase">Historical Average</p>
                <p className="text-2xl sm:text-3xl font-bold text-[#2A262C] mt-1">{data.avgVelocity || 0} SP</p>
                <p className="text-[11px] text-[#69666D] mt-1">Average per sprint</p>
              </div>
            </div>

            {data.sprintHistory && data.sprintHistory.length > 0 && (
              <div>
                <h4 className="text-sm font-bold text-[#2A262C] mb-3 flex items-center gap-2">
                  <Zap size={16} className="text-[#2F4EB8]" /> Sprint Delivery History
                </h4>
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                  {data.sprintHistory.map((s: any, idx: number) => (
                    <div key={idx} className="bg-[#F8FAFE] p-3 rounded-lg border border-[#E3E8F3]">
                      <p className="font-bold text-[#2A262C] text-xs truncate">{s.sprintName}</p>
                      <p className="text-lg font-bold text-[#2F4EB8] mt-1">{s.donePoints} SP</p>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        );

      case 'cycle-time':
        return (
          <div className="space-y-4 sm:space-y-6">
            <div className="bg-[#EFF3FD] p-[14px] sm:p-4 rounded-[9px] border border-[#D1E7FC] flex items-center justify-between">
              <div>
                <p className="text-xs font-bold text-[#2F4EB8] uppercase tracking-wider">Average Cycle Time</p>
                <p className="text-xl sm:text-2xl font-bold text-[#2A262C] mt-1">{data.avgDays || 0} Calendar Days</p>
                <p className="text-xs text-[#69666D] mt-1">Evaluated across {data.completedCount || 0} completed tasks</p>
              </div>
            </div>

            <div>
              <h4 className="text-sm font-bold text-[#2A262C] mb-3 flex items-center gap-2">
                <Clock size={16} className="text-[#2F4EB8]" /> Completed Tasks Cycle Time
              </h4>
              {/* Mobile Cards */}
              <div className="sm:hidden space-y-2.5">
                {(data.taskCycleList || []).slice(0, 15).map((item: any, idx: number) => (
                  <div key={idx} className="bg-white p-[12px] rounded-lg border border-[#E3E8F3] space-y-2">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0 flex-1">
                        <span className="font-mono text-[11px] font-bold text-[#2F4EB8] block">
                          {getTaskCode(item.task.id, projectName, item.task.projectSequence)}
                        </span>
                        <p className="text-[13px] font-medium text-[#2A262C] mt-0.5 break-words">{item.task.title}</p>
                      </div>
                      <span className="text-xs font-bold text-[#2F4EB8] whitespace-nowrap shrink-0">
                        {item.days} days
                      </span>
                    </div>
                    <div className="flex flex-wrap items-center justify-between gap-2 pt-1.5 border-t border-[#E3E8F3] text-xs">
                      <div className="flex items-center gap-1.5">
                        <span className="px-2 py-0.5 rounded text-[10.5px] font-bold bg-[#F8FAFE] text-[#69666D] border border-[#E3E8F3]">
                          {item.task.issueType || 'TASK'}
                        </span>
                        <span className="text-[#2A262C] truncate">{item.task.assignee?.name || 'Unassigned'}</span>
                      </div>
                      <span className="font-bold text-[#2A262C] shrink-0">{item.task.storyPoints || 0} SP</span>
                    </div>
                  </div>
                ))}
              </div>

              {/* Desktop Table */}
              <div className="hidden sm:block overflow-x-auto border border-[#E3E8F3] rounded-lg">
                <table className="w-full text-left border-collapse text-[13px]">
                  <thead>
                    <tr className="bg-[#F8FAFE] border-b border-[#E3E8F3] text-[#69666D] font-bold">
                      <th className="py-2.5 px-4">Task</th>
                      <th className="py-2.5 px-4">Type</th>
                      <th className="py-2.5 px-4">Assignee</th>
                      <th className="py-2.5 px-4 text-center">Story Points</th>
                      <th className="py-2.5 px-4 text-right">Cycle Time</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E3E8F3] bg-white">
                    {(data.taskCycleList || []).slice(0, 15).map((item: any, idx: number) => (
                      <tr key={idx} className="hover:bg-[#F8FAFE]">
                        <td className="py-2.5 px-4 font-medium text-[#2A262C]">
                          <span className="font-mono font-bold text-[#2F4EB8] mr-2">
                            {getTaskCode(item.task.id, projectName, item.task.projectSequence)}
                          </span>
                          {item.task.title}
                        </td>
                        <td className="py-2.5 px-4 whitespace-nowrap">
                          <span className="px-2 py-0.5 rounded text-[11px] font-bold bg-[#F8FAFE] text-[#69666D] border border-[#E3E8F3]">
                            {item.task.issueType || 'TASK'}
                          </span>
                        </td>
                        <td className="py-2.5 px-4 text-[#2A262C]">{item.task.assignee?.name || 'Unassigned'}</td>
                        <td className="py-2.5 px-4 text-center font-bold text-[#2A262C]">{item.task.storyPoints || 0}</td>
                        <td className="py-2.5 px-4 text-right font-bold text-[#2F4EB8]">{item.days} days</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        );

      case 'schedule-status':
        return (
          <div className="space-y-4 sm:space-y-6">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 sm:gap-4">
              <div className="bg-white p-[12px] sm:p-4 rounded-[9px] border border-[#E3E8F3] shadow-2xs min-w-0">
                <p className="text-[11px] font-bold text-[#69666D] uppercase">Sprint / Timeline</p>
                <p className="text-lg font-bold text-[#2A262C] mt-1">{data.sprint?.name || 'Current Milestone'}</p>
                <p className="text-xs text-[#69666D] mt-1">
                  {data.sprint?.startDate || 'N/A'} - {data.sprint?.endDate || 'N/A'}
                </p>
              </div>
              <div className="bg-white p-[12px] sm:p-4 rounded-[9px] border border-[#E3E8F3] shadow-2xs min-w-0">
                <p className="text-[11px] font-bold text-[#69666D] uppercase">Remaining Work</p>
                <p className="text-lg font-bold text-[#2F4EB8] mt-1">{data.remainingPoints || 0} Story Points</p>
                <p className="text-xs text-[#B42318] font-medium mt-1">{data.overdueTasksCount || 0} tasks currently overdue</p>
              </div>
            </div>
          </div>
        );

      case 'budget-status': {
        const formatCurrency = (val?: number) => {
          return new Intl.NumberFormat('en-IN', {
            style: 'currency',
            currency: 'INR',
            maximumFractionDigits: 0
          }).format(val || 0);
        };

        const method = data.budgetAllocationMethod || 'STORY_POINT_WEIGHTED';
        const isModelA = method === 'STORY_POINT_WEIGHTED';
        const isModelB = method === 'CATEGORY_BASED';

        const modelName = isModelB
          ? 'Model B — Category Based'
          : isModelA
            ? 'Model A — Story Point Weighted'
            : 'Model C — Time Based';

        const modelSubtitle = isModelB
          ? 'Functional domain distribution with hourly labor cost accounting'
          : isModelA
            ? `Proportional agile story point weight at ${formatCurrency(data.costPerStoryPoint || 0)}/SP`
            : `Direct hourly rate billing at ${formatCurrency(data.defaultHourlyRate || 0)}/hr`;

        return (
          <div className="space-y-4 sm:space-y-6">
            {/* Active Financial Framework Banner */}
            <div className="bg-[#EFF3FD] border border-[#D1E7FC] rounded-[9px] p-[14px] sm:p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="px-2 py-0.5 bg-[#2F4EB8] text-white text-[11px] font-bold uppercase tracking-[1.2px] rounded whitespace-nowrap shrink-0">
                    Active Financial Framework
                  </span>
                  <p className="text-sm font-bold text-[#2A262C]">{modelName}</p>
                </div>
                <p className="text-xs text-[#69666D] mt-1">{modelSubtitle}</p>
              </div>
              <div className="sm:text-right shrink-0">
                <span className="text-[10px] font-bold text-[#69666D] uppercase">Cost Basis</span>
                <p className="text-sm font-semibold text-[#2F4EB8]">
                  {isModelA
                    ? `${formatCurrency(data.costPerStoryPoint || 0)} / SP`
                    : `${formatCurrency(data.defaultHourlyRate || 0)} / hr`}
                </p>
              </div>
            </div>

            {/* Model-Specific KPI Metric Cards */}
            {(() => {
              const spPlanned = (data.totalPoints && data.totalPoints > 0)
                ? data.totalPoints
                : ((data.tasksWithTime || []).reduce((sum: number, t: any) => sum + (t.storyPoints || 0), 0) || (data.totalAllocatedBudget && data.costPerStoryPoint ? Math.round(data.totalAllocatedBudget / data.costPerStoryPoint) : 0));

              const spDone = (data.completedPoints && data.completedPoints > 0)
                ? data.completedPoints
                : ((data.tasksWithTime || []).filter((t: any) => {
                  const s = (t.status || '').toUpperCase().trim();
                  return s === 'DONE' || s === 'COMPLETED' || s === 'CLOSED';
                }).reduce((sum: number, t: any) => sum + (t.storyPoints || 0), 0) || (data.totalActualCost && data.costPerStoryPoint ? Math.round(data.totalActualCost / data.costPerStoryPoint) : spPlanned));

              return (
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 sm:gap-3">
                  {isModelA ? (
                    <>
                      <div className="bg-white p-[12px] sm:p-3.5 rounded-[9px] border border-[#E3E8F3] text-center shadow-2xs min-w-0">
                        <p className="text-[10px] font-bold text-[#69666D] uppercase tracking-wider">Allocated Budget</p>
                        <p className="text-base sm:text-xl font-medium tracking-[-0.7px] text-[#2A262C] mt-1 truncate">{formatCurrency(data.totalAllocatedBudget || 0)}</p>
                        <p className="text-[10px] text-[#69666D] mt-0.5">{spPlanned} Story Points Planned</p>
                      </div>
                      <div className="bg-white p-[12px] sm:p-3.5 rounded-[9px] border border-[#E3E8F3] text-center shadow-2xs min-w-0">
                        <p className="text-[10px] font-bold text-[#69666D] uppercase tracking-wider">Actual Cost</p>
                        <p className="text-base sm:text-xl font-medium tracking-[-0.7px] text-[#2F4EB8] mt-1 truncate">{formatCurrency(data.totalActualCost || 0)}</p>
                        <p className="text-[10px] text-[#69666D] mt-0.5">{spDone} SP Earned</p>
                      </div>
                      <div className="bg-white p-[12px] sm:p-3.5 rounded-[9px] border border-[#E3E8F3] text-center shadow-2xs min-w-0">
                        <p className="text-[10px] font-bold text-[#69666D] uppercase tracking-wider">Completed Scope</p>
                        <p className="text-base sm:text-xl font-medium tracking-[-0.7px] text-[#2F4EB8] mt-1">{spDone} SP</p>
                        <p className="text-[10px] text-[#69666D] mt-0.5">of {spPlanned} Total SP</p>
                      </div>
                      <div className="bg-white p-[12px] sm:p-3.5 rounded-[9px] border border-[#E3E8F3] text-center shadow-2xs min-w-0">
                        <p className="text-[10px] font-bold text-[#69666D] uppercase tracking-wider">Budget Burn Rate</p>
                        <p className="text-base sm:text-xl font-medium tracking-[-0.7px] text-[#2A262C] mt-1">{data.budgetUtilizationPct || 0}%</p>
                        <p className="text-[10px] text-[#2F4EB8] font-bold mt-0.5">On Pace</p>
                      </div>
                    </>
                  ) : isModelB ? (
                    <>
                      <div className="bg-white p-[12px] sm:p-3.5 rounded-[9px] border border-[#E3E8F3] text-center shadow-2xs min-w-0">
                        <p className="text-[10px] font-bold text-[#69666D] uppercase tracking-wider">Allocated Budget</p>
                        <p className="text-base sm:text-xl font-medium tracking-[-0.7px] text-[#2A262C] mt-1 truncate">{formatCurrency(data.totalAllocatedBudget || 0)}</p>
                        <p className="text-[10px] text-[#69666D] mt-0.5">Category Allocation</p>
                      </div>
                      <div className="bg-white p-[12px] sm:p-3.5 rounded-[9px] border border-[#E3E8F3] text-center shadow-2xs min-w-0">
                        <p className="text-[10px] font-bold text-[#69666D] uppercase tracking-wider">Actual Cost</p>
                        <p className="text-base sm:text-xl font-medium tracking-[-0.7px] text-[#2F4EB8] mt-1 truncate">{formatCurrency(data.totalActualCost || 0)}</p>
                        <p className="text-[10px] text-[#69666D] mt-0.5">Incurred Cost</p>
                      </div>
                      <div className="bg-white p-[12px] sm:p-3.5 rounded-[9px] border border-[#E3E8F3] text-center shadow-2xs min-w-0">
                        <p className="text-[10px] font-bold text-[#69666D] uppercase tracking-wider">Logged Effort</p>
                        <p className="text-base sm:text-xl font-medium tracking-[-0.7px] text-[#2F4EB8] mt-1">{data.totalSpentHrs || 0} hrs</p>
                        <p className="text-[10px] text-[#69666D] mt-0.5">at {formatCurrency(data.defaultHourlyRate || 0)}/hr</p>
                      </div>
                      <div className="bg-white p-[12px] sm:p-3.5 rounded-[9px] border border-[#E3E8F3] text-center shadow-2xs min-w-0">
                        <p className="text-[10px] font-bold text-[#69666D] uppercase tracking-wider">Budget Burn Rate</p>
                        <p className="text-base sm:text-xl font-medium tracking-[-0.7px] text-[#2A262C] mt-1">{data.budgetUtilizationPct || 0}%</p>
                        <p className="text-[10px] text-[#2F4EB8] font-bold mt-0.5">On Pace</p>
                      </div>
                    </>
                  ) : (
                    <>
                      <div className="bg-white p-[12px] sm:p-3.5 rounded-[9px] border border-[#E3E8F3] text-center shadow-2xs min-w-0">
                        <p className="text-[10px] font-bold text-[#69666D] uppercase tracking-wider">Estimated Effort</p>
                        <p className="text-base sm:text-xl font-medium tracking-[-0.7px] text-[#2A262C] mt-1">{data.totalEstimatedHrs || 0} hrs</p>
                        <p className="text-[10px] text-[#69666D] mt-0.5">Planned Hours</p>
                      </div>
                      <div className="bg-white p-[12px] sm:p-3.5 rounded-[9px] border border-[#E3E8F3] text-center shadow-2xs min-w-0">
                        <p className="text-[10px] font-bold text-[#69666D] uppercase tracking-wider">Logged Effort</p>
                        <p className="text-base sm:text-xl font-medium tracking-[-0.7px] text-[#2F4EB8] mt-1">{data.totalSpentHrs || 0} hrs</p>
                        <p className="text-[10px] text-[#69666D] mt-0.5">Incurred Work Logs</p>
                      </div>
                      <div className="bg-white p-[12px] sm:p-3.5 rounded-[9px] border border-[#E3E8F3] text-center shadow-2xs min-w-0">
                        <p className="text-[10px] font-bold text-[#69666D] uppercase tracking-wider">Hourly Rate</p>
                        <p className="text-base sm:text-xl font-medium tracking-[-0.7px] text-[#2F4EB8] mt-1 truncate">{formatCurrency(data.defaultHourlyRate || 0)}</p>
                        <p className="text-[10px] text-[#69666D] mt-0.5">Per Logged Hour</p>
                      </div>
                      <div className="bg-white p-[12px] sm:p-3.5 rounded-[9px] border border-[#E3E8F3] text-center shadow-2xs min-w-0">
                        <p className="text-[10px] font-bold text-[#69666D] uppercase tracking-wider">Effort Utilization</p>
                        <p className="text-base sm:text-xl font-medium tracking-[-0.7px] text-[#2A262C] mt-1">{data.budgetUtilizationPct || 0}%</p>
                        <p className="text-[10px] text-[#2F4EB8] font-bold mt-0.5">On Pace</p>
                      </div>
                    </>
                  )}
                </div>
              );
            })()}

            <div>
              <h4 className="text-sm font-bold text-[#2A262C] mb-3 flex items-center gap-2">
                <Clock size={16} className="text-[#2F4EB8]" /> Task Financial Accounting ({data.tasksWithTime?.length || 0})
              </h4>
              {renderTaskTable(data.tasksWithTime || [], [
                ...(isModelA ? [
                  {
                    header: 'Cost / SP',
                    render: () => (
                      <span className="text-[#69666D] font-medium">
                        {formatCurrency(data.costPerStoryPoint || 0)}
                      </span>
                    )
                  }
                ] : [
                  {
                    header: 'Est. (Hrs)',
                    render: (t: Task) => Math.round((t.originalEstimateSeconds || 0) / 3600)
                  },
                  {
                    header: 'Logged (Hrs)',
                    render: (t: Task) => Math.round((t.timeSpentSeconds || 0) / 3600)
                  }
                ]),
                {
                  header: 'Allocated Budget',
                  render: (t: Task) => (
                    <span className="font-semibold text-[#2A262C]">
                      {formatCurrency(t.allocatedBudget || 0)}
                    </span>
                  )
                },
                {
                  header: 'Actual Cost',
                  render: (t: Task) => (
                    <span className="font-bold text-[#2F4EB8]">
                      {formatCurrency(t.actualCost || 0)}
                    </span>
                  )
                }
              ])}
            </div>
          </div>
        );
      }

      case 'resource-utilization':
        return (
          <div className="space-y-4 sm:space-y-6">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 sm:gap-4">
              <div className="bg-white p-[12px] sm:p-4 rounded-[9px] border border-[#E3E8F3] text-center shadow-2xs min-w-0">
                <p className="text-[11px] font-bold text-[#69666D] uppercase">Active Assignees</p>
                <p className="text-xl sm:text-2xl font-bold text-[#2F4EB8] mt-1">{data.activeMembersCount || 0} / {data.totalMembersCount || 0}</p>
              </div>
              <div className="bg-white p-[12px] sm:p-4 rounded-[9px] border border-[#E3E8F3] text-center shadow-2xs min-w-0">
                <p className="text-[11px] font-bold text-[#69666D] uppercase">Utilization Rate</p>
                <p className="text-xl sm:text-2xl font-bold text-[#2A262C] mt-1">{kpi.currentValue}</p>
              </div>
              <div className="bg-white p-[12px] sm:p-4 rounded-[9px] border border-[#E3E8F3] text-center shadow-2xs min-w-0">
                <p className="text-[11px] font-bold text-[#69666D] uppercase">Unassigned Work</p>
                <p className={`text-xl sm:text-2xl font-bold mt-1 ${(data.unassignedTasksCount || 0) > 0 ? 'text-[#B42318]' : 'text-[#2A262C]'}`}>
                  {data.unassignedTasksCount || 0} Tasks
                </p>
              </div>
            </div>

            <div>
              <h4 className="text-sm font-bold text-[#2A262C] mb-3 flex items-center gap-2">
                <Users size={16} className="text-[#2F4EB8]" /> Member Workload Distribution
              </h4>
              {/* Mobile Cards */}
              <div className="sm:hidden space-y-2.5">
                {(data.memberBreakdown || []).map((m: any, idx: number) => (
                  <div key={idx} className="bg-white p-[12px] rounded-lg border border-[#E3E8F3] space-y-2">
                    <div className="flex items-center gap-2 font-medium text-[#2A262C] text-xs">
                      <div className="w-6 h-6 rounded-full bg-[#2F4EB8] text-white flex items-center justify-center text-[10px] font-bold shrink-0">
                        {m.user?.name?.charAt(0) || 'U'}
                      </div>
                      <span className="truncate">{m.user?.name}</span>
                    </div>
                    <div className="grid grid-cols-3 gap-2 text-center bg-[#F8FAFE] rounded-md p-2 border border-[#E3E8F3]">
                      <div>
                        <span className="text-[9.5px] uppercase text-[#69666D] font-bold block">Tasks</span>
                        <span className="text-xs font-bold text-[#2A262C]">{m.assignedTasks?.length || 0}</span>
                      </div>
                      <div>
                        <span className="text-[9.5px] uppercase text-[#69666D] font-bold block">Active SP</span>
                        <span className="text-xs font-bold text-[#2A262C]">{m.activePoints || 0} SP</span>
                      </div>
                      <div>
                        <span className="text-[9.5px] uppercase text-[#69666D] font-bold block">Total SP</span>
                        <span className="text-xs font-bold text-[#2A262C]">{m.assignedPoints || 0} SP</span>
                      </div>
                    </div>
                  </div>
                ))}
              </div>

              {/* Desktop Table */}
              <div className="hidden sm:block overflow-x-auto border border-[#E3E8F3] rounded-lg">
                <table className="w-full text-left border-collapse text-[13px]">
                  <thead>
                    <tr className="bg-[#F8FAFE] border-b border-[#E3E8F3] text-[#69666D] font-bold">
                      <th className="py-2.5 px-4">Member</th>
                      <th className="py-2.5 px-4 text-center">Assigned Tasks</th>
                      <th className="py-2.5 px-4 text-center">Active Points</th>
                      <th className="py-2.5 px-4 text-center">Total Points</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E3E8F3] bg-white">
                    {(data.memberBreakdown || []).map((m: any, idx: number) => (
                      <tr key={idx} className="hover:bg-[#F8FAFE]">
                        <td className="py-2.5 px-4 font-medium text-[#2A262C] flex items-center gap-2">
                          <div className="w-6 h-6 rounded-full bg-[#2F4EB8] text-white flex items-center justify-center text-[10px] font-bold">
                            {m.user?.name?.charAt(0) || 'U'}
                          </div>
                          {m.user?.name}
                        </td>
                        <td className="py-2.5 px-4 text-center font-bold text-[#2A262C]">{m.assignedTasks?.length || 0}</td>
                        <td className="py-2.5 px-4 text-center font-bold text-[#2A262C]">{m.activePoints || 0} SP</td>
                        <td className="py-2.5 px-4 text-center font-bold text-[#2A262C]">{m.assignedPoints || 0} SP</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        );

      default:
        return null;
    }
  };

  return (
    <div className="fixed inset-0 z-[6500] flex items-center justify-center p-[12px] sm:p-4 bg-[#091E42]/60 backdrop-blur-sm animate-in fade-in duration-200">
      <div className="bg-white w-full max-w-4xl rounded-[11px] shadow-2xl border border-[#E3E8F3] flex flex-col max-h-[92vh] sm:max-h-[90vh] overflow-hidden">
        {/* MODAL HEADER */}
        <div className="px-[16px] sm:px-6 py-[12px] sm:py-4 border-b border-[#E3E8F3] flex items-start sm:items-center justify-between gap-2 bg-[#F8FAFE] shrink-0">
          <div className="flex flex-wrap sm:flex-nowrap items-center gap-2 sm:gap-3 min-w-0 flex-1">
            <span className="px-2.5 py-1 rounded-[4px] text-[10.5px] sm:text-[11px] font-bold uppercase tracking-wider bg-[#EFF3FD] text-[#2F4EB8] border border-[#D1E7FC] whitespace-nowrap shrink-0">
              {kpi.category}
            </span>
            <div className="min-w-0">
              <h3 className="text-base sm:text-lg font-bold text-[#2A262C]">{kpi.title} Details</h3>
              <p className="text-xs text-[#69666D]">{kpi.description}</p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-2 text-[#69666D] hover:text-[#2A262C] hover:bg-[#EFF3FD] rounded-full transition-colors cursor-pointer shrink-0"
            title="Close modal (Esc)"
          >
            <X size={18} />
          </button>
        </div>

        {/* METRIC STRIP */}
        <div className="px-[16px] sm:px-6 py-2.5 sm:py-3 bg-[#F8FAFE]/60 border-b border-[#E3E8F3] flex flex-wrap items-center justify-between gap-3 sm:gap-4 text-sm shrink-0">
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 sm:gap-6">
            <div>
              <span className="text-xs text-[#69666D] font-semibold uppercase">Current: </span>
              <span className="text-sm sm:text-base font-bold text-[#2A262C] ml-1">{kpi.currentValue}</span>
            </div>
            {kpi.id !== 'budget-status' && kpi.id !== 'scope-change' && (
              <div>
                <span className="text-xs text-[#69666D] font-semibold uppercase">Previous: </span>
                <span className="text-sm font-semibold text-[#2A262C] ml-1">{kpi.previousValue}</span>
              </div>
            )}
          </div>
        </div>

        {/* BODY */}
        <div className="p-[16px] sm:p-6 overflow-y-auto flex-1 custom-scrollbar">
          {renderDetailsBody()}
        </div>

        {/* FOOTER */}
        <div className="px-[16px] sm:px-6 py-3 border-t border-[#E3E8F3] bg-[#F8FAFE] flex justify-end shrink-0">
          <button
            onClick={onClose}
            className="px-4 py-2 bg-white border border-[#E3E8F3] hover:bg-[#F8FAFE] text-[#2A262C] text-xs font-bold rounded-lg transition-colors cursor-pointer shadow-2xs"
          >
            Close
          </button>
        </div>
      </div>
    </div>
  );
};
