import React from 'react';
import { Draggable } from '@hello-pangea/dnd';
import type { Task } from '../../types';
import { Zap } from 'lucide-react';
import { getAvatarStyle, getInitials } from '../../services/avatarUtils';

interface TaskCardProps {
  task: Task;
  index: number;
  onClick: (task: Task) => void;
}

const getTagColor = (tag: string) => {
  const colors = [
    { bg: 'bg-[#EFF3FD]', text: 'text-[#2F4EB8]' },
    { bg: 'bg-[#F8FAFE]', text: 'text-[#233D96]' },
    { bg: 'bg-[#EFF3FD]', text: 'text-[#3E60DA]' },
    { bg: 'bg-[#F8FAFE]', text: 'text-[#5785E0]' },
    { bg: 'bg-[#F8FAFE]', text: 'text-[#2A262C]' },
  ];
  const hash = tag.split('').reduce((acc, char) => acc + char.charCodeAt(0), 0);
  return colors[hash % colors.length];
};

const getAssigneeStyle = (assignee?: { id?: number; name?: string; role?: string } | null) => {
  return getAvatarStyle(assignee?.name, (assignee as any)?.role);
};

export const TaskCard: React.FC<TaskCardProps> = ({ task, index, onClick }) => {
  return (
    <Draggable draggableId={`task-${task.id}`} index={index}>
      {(provided, snapshot) => (
        <div
          ref={provided.innerRef}
          {...provided.draggableProps}
          {...provided.dragHandleProps}
          onClick={() => onClick(task)}
          className={`bg-white rounded-[7px] p-2.5 shadow-sm border border-transparent hover:bg-[#F4F5F7] transition-all duration-100 mb-1.5 cursor-pointer group select-none ${
            snapshot.isDragging ? 'shadow-lg rotate-2 scale-[1.02] z-[1000] !bg-white' : ''
          }`}
          style={{
            ...provided.draggableProps.style,
            boxShadow: snapshot.isDragging ? '0 10px 20px -5px rgba(9, 30, 66, 0.25)' : '0 1px 1px rgba(9, 30, 66, 0.25)',
          }}
        >
          {/* Task Title */}
          <h4 className="text-[14px] font-semibold text-[#2A262C] tracking-[-0.1px] leading-5 mb-2 group-hover:text-[#2A262C] break-words [overflow-wrap:anywhere]">
            {task.title}
          </h4>
          
          {/* Jira Labels */}
          {task.tags && task.tags.length > 0 && (
            <div className="flex flex-wrap gap-1 mb-2.5">
              {task.tags.map((tag, tagIndex) => {
                const color = getTagColor(tag);
                return (
                  <span
                    key={tagIndex}
                    className={`text-[11px] font-bold px-1.5 py-0.5 rounded-[2px] uppercase tracking-[1px] ${color.bg} ${color.text}`}
                  >
                    {tag}
                  </span>
                );
              })}
            </div>
          )}

          {/* Footer Area */}
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-1.5">
              <Zap size={14} className="text-[#2F4EB8] fill-[#2F4EB8]" />
              <span className="text-[12px] font-semibold text-[#69666D] hover:underline uppercase tracking-tight">
                FT-{task.id}
              </span>
            </div>
            
            {/* Assignee Avatar positioned at bottom right like in Jira */}
            <div className="flex -space-x-1">
              <div className={`w-6 h-6 rounded-full ${getAssigneeStyle(task.assignee)} flex items-center justify-center text-[9px] font-bold border-2 border-white shadow-sm overflow-hidden hover:scale-110 transition-transform`}>
                {getInitials(task.assignee?.name)}
              </div>
            </div>
          </div>
        </div>
      )}
    </Draggable>
  );
};
