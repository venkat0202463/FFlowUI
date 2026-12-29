import { X, Mail, Shield, User } from 'lucide-react';
import type { User as UserType } from '../types';
import { getAvatarStyle, getInitials } from '../services/avatarUtils';

interface TeamMembersModalProps {
  isOpen: boolean;
  onClose: () => void;
  members: UserType[];
  projectName: string;
}

const TeamMembersModal = ({ isOpen, onClose, members, projectName }: TeamMembersModalProps) => {
  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 bg-[#091E42]/50 z-[3000] flex items-center justify-center p-[12px] sm:p-4 backdrop-blur-sm">
      <div className="bg-white w-full max-w-md rounded-[11px] shadow-2xl overflow-hidden flex flex-col font-sans animate-in zoom-in-95 duration-200 max-h-[92vh]">
        {/* Header */}
        <div className="px-[16px] sm:px-6 py-[12px] sm:py-4 border-b border-[#DFE1E6] flex items-center justify-between bg-white shrink-0">
          <div className="min-w-0">
            <h2 className="text-base sm:text-[18px] font-bold text-[#172B4D]">Team Members</h2>
            <p className="text-[12px] text-[#5E6C84] font-medium truncate">{projectName}</p>
          </div>
          <button
            onClick={onClose}
            className="hover:bg-[#F4F5F7] p-2 rounded-full text-[#42526E] transition-colors shrink-0"
          >
            <X size={20} />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto max-h-[60vh] p-[12px] sm:p-4 custom-scrollbar">
          {members.length > 0 ? (
            <div className="space-y-2">
              {members.map((member) => (
                <div
                  key={member.id}
                  className="flex items-center gap-3 sm:gap-4 p-[12px] sm:p-3 bg-white border border-[#DFE1E6] rounded-lg hover:border-[#1F6FEB] hover:shadow-sm transition-all group"
                >
                  <div className={`w-10 h-10 rounded-full ${getAvatarStyle(member.name, member.role)} flex items-center justify-center text-sm font-bold shadow-sm shrink-0`}>
                    {getInitials(member.name)}
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2">
                      <h3 className="text-[14px] font-bold text-[#172B4D] truncate group-hover:text-[#1F6FEB] transition-colors">
                        {member.name}
                      </h3>
                      {member.role?.toUpperCase() === 'MANAGER' && (
                        <span className="px-1.5 py-0.5 bg-[#EFF3FD] text-[#2F4EB8] text-[9px] rounded font-bold uppercase border border-[#D1E7FC]">
                          Lead
                        </span>
                      )}
                    </div>
                    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 mt-1">
                      <div className="flex items-center gap-1 text-[11px] text-[#5E6C84] font-medium">
                        <Mail size={10} />
                        <span className="truncate">{member.email}</span>
                      </div>
                      <div className="flex items-center gap-1 text-[11px] text-[#5E6C84] font-medium uppercase tracking-wider">
                        <Shield size={10} />
                        <span>{member.role}</span>
                      </div>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <div className="text-center py-12">
              <User size={36} className="text-[#69666D] mx-auto mb-3" />
              <p className="text-[#5E6C84] font-medium">No team members assigned yet.</p>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="px-[16px] sm:px-6 py-[12px] sm:py-4 border-t border-[#DFE1E6] flex items-center justify-end bg-[#F4F5F7]/50 shrink-0">
          <button
            onClick={onClose}
            className="px-4 py-2 bg-white border border-[#DFE1E6] text-[#172B4D] text-sm font-bold rounded hover:bg-[#EBECF0] transition-all shadow-sm"
          >
            Close
          </button>
        </div>
      </div>
    </div>
  );
};

export default TeamMembersModal;
