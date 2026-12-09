import React, { useState, useEffect, useRef, useMemo } from 'react';
import { X, Zap, ChevronDown, Users, Search, Check, Plus, List, ListOrdered, Smile, Paperclip, Trash2, Download, ExternalLink, Bug, Bookmark, CheckSquare, Calendar } from 'lucide-react';
import api from '../services/api';
import type { Project, Task, User as UserType, Sprint, Version } from '../types';
import RichTextEditor from './RichTextEditor';
import { useNotifications } from '../context/NotificationContext';
import { useAuth } from '../context/AuthContext';
import DOMPurify from 'dompurify';
import { uploadFileToS3, deleteFileFromS3, getStorageViewUrl, getStorageDownloadUrl, transformStorageUrlsInHtml } from '../services/storageService';
import { getTaskCode } from '../services/projectUtils';
import { getAvatarStyle, getInitials } from '../services/avatarUtils';

const formatDateDisplay = (dateStr: string) => {
  if (!dateStr) return '';
  const parts = dateStr.split('-');
  if (parts.length === 3) {
    const year = parts[0];
    const month = parseInt(parts[1], 10) - 1;
    const day = parseInt(parts[2], 10);
    const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
    return `${day} ${months[month]} ${year}`;
  }
  return dateStr;
};

const getAttachmentName = (fileStr: string) => {
  if (!fileStr) return 'Attachment';
  if (fileStr.includes('#')) {
    const parts = fileStr.split('#');
    return decodeURIComponent(parts[parts.length - 1]);
  }
  if (fileStr.includes('?name=')) {
    const parts = fileStr.split('?name=');
    return decodeURIComponent(parts[parts.length - 1]);
  }
  return fileStr.split('/').pop() || 'Attachment';
};

const cleanUrl = (url: string) => {
  return getStorageViewUrl(url);
};

const isImageUrl = (url: string) => {
  if (!url) return false;
  if (url.startsWith('data:image/')) return true;
  const name = getAttachmentName(url).toLowerCase();
  return name.endsWith('.jpg') ||
    name.endsWith('.jpeg') ||
    name.endsWith('.png') ||
    name.endsWith('.gif') ||
    name.endsWith('.webp') ||
    name.endsWith('.svg');
};

const mdToHtml = (md: string) => {
  if (!md) return '';
  let html = md
    .replace(/\*\*(.*?)\*\*/g, '<strong>$1</strong>')
    .replace(/_(.*?)_/g, '<em>$1</em>');

  const lines = html.split('\n');
  let inList = false;
  let listType = '';
  let listHtml = [];

  for (let line of lines) {
    const trimmed = line.trim();
    if (trimmed.startsWith('* ')) {
      if (!inList || listType !== 'ul') {
        if (inList) listHtml.push(listType === 'ul' ? '</ul>' : '</ol>');
        listHtml.push('<ul style="list-style-type: disc; padding-left: 20px; margin-bottom: 8px;">');
        inList = true;
        listType = 'ul';
      }
      listHtml.push(`<li>${trimmed.substring(2)}</li>`);
    } else if (trimmed.match(/^\d+\. /)) {
      if (!inList || listType !== 'ol') {
        if (inList) listHtml.push(listType === 'ul' ? '</ul>' : '</ol>');
        listHtml.push('<ol style="list-style-type: decimal; padding-left: 20px; margin-bottom: 8px;">');
        inList = true;
        listType = 'ol';
      }
      listHtml.push(`<li>${trimmed.replace(/^\d+\. /, '')}</li>`);
    } else {
      if (inList) {
        listHtml.push(listType === 'ul' ? '</ul>' : '</ol>');
        inList = false;
      }
      listHtml.push(line + '<br>');
    }
  }
  if (inList) listHtml.push(listType === 'ul' ? '</ul>' : '</ol>');
  return DOMPurify.sanitize(listHtml.join(''));
};

const htmlToMd = (html: string) => {
  if (!html) return '';
  const temp = document.createElement('div');
  temp.innerHTML = html;

  let md = '';
  const processNode = (node: Node) => {
    if (node.nodeType === Node.TEXT_NODE) {
      md += node.textContent;
    } else if (node.nodeType === Node.ELEMENT_NODE) {
      const el = node as HTMLElement;
      switch (el.tagName) {
        case 'STRONG':
        case 'B':
          md += '**';
          Array.from(el.childNodes).forEach(processNode);
          md += '**';
          break;
        case 'EM':
        case 'I':
          md += '_';
          Array.from(el.childNodes).forEach(processNode);
          md += '_';
          break;
        case 'UL':
          Array.from(el.childNodes).forEach(child => {
            if ((child as HTMLElement).tagName === 'LI') {
              md += '\n* ';
              Array.from(child.childNodes).forEach(processNode);
            }
          });
          md += '\n';
          break;
        case 'OL': {
          let i = 1;
          Array.from(el.childNodes).forEach(child => {
            if ((child as HTMLElement).tagName === 'LI') {
              md += `\n${i++}. `;
              Array.from(child.childNodes).forEach(processNode);
            }
          });
          md += '\n';
          break;
        }
        case 'LI':
          Array.from(el.childNodes).forEach(processNode);
          break;
        case 'BR':
          md += '\n';
          break;
        case 'DIV':
        case 'P':
          md += '\n';
          Array.from(el.childNodes).forEach(processNode);
          md += '\n';
          break;
        default:
          Array.from(el.childNodes).forEach(processNode);
      }
    }
  };

  Array.from(temp.childNodes).forEach(processNode);
  return md.replace(/\n{3,}/g, '\n\n').trim();
};

interface CreateIssueModalProps {
  projectId?: number;
  isOpen: boolean;
  onClose: () => void;
  onSuccess: (task: Task, shouldView?: boolean) => void;
  initialSprintId?: number | null;
  initialStatus?: string | null;
  initialColumnId?: number | null;
  initialIssueType?: string | null;
  initialParentId?: number | null;
}

const CreateIssueModal = ({ projectId, isOpen, onClose, onSuccess, initialSprintId = null, initialStatus = null, initialColumnId = null, initialIssueType = null, initialParentId = null }: CreateIssueModalProps) => {
  const { addNotification } = useNotifications();
  const { user: authUser } = useAuth();
  const [loading, setLoading] = useState(false);
  const editorRef = useRef<HTMLDivElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const startDateRef = useRef<HTMLInputElement>(null);
  const dueDateRef = useRef<HTMLInputElement>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);

  const todayStr = useMemo(() => {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  }, []);

  const openDatePicker = (inputRef: React.RefObject<HTMLInputElement | null>) => {
    if (inputRef.current) {
      try {
        if (typeof inputRef.current.showPicker === 'function') {
          inputRef.current.showPicker();
        } else {
          inputRef.current.focus();
        }
      } catch (e) {
        inputRef.current.focus();
      }
    }
  };

  const [users, setUsers] = useState<UserType[]>([]);
  const [sprints, setSprints] = useState<Sprint[]>([]);
  const [epics, setEpics] = useState<Task[]>([]);
  const [tasks, setTasks] = useState<Task[]>([]);
  const [projects, setProjects] = useState<any[]>([]);
  const [isFetchingProjects, setIsFetchingProjects] = useState(false);
  const [activeProjectId, setActiveProjectId] = useState<number | undefined>(projectId);
  const [isProjectOpen, setIsProjectOpen] = useState(false);
  const [isAssigneeOpen, setIsAssigneeOpen] = useState(false);
  const [isCoAssigneeOpen, setIsCoAssigneeOpen] = useState(false);
  const [isPriorityOpen, setIsPriorityOpen] = useState(false);
  const [isEpicTypeOpen, setIsEpicTypeOpen] = useState(false);
  const [isParentEpicOpen, setIsParentEpicOpen] = useState(false);
  const [isLabelsOpen, setIsLabelsOpen] = useState(false);
  const [isEpicColorOpen, setIsEpicColorOpen] = useState(false);
  const [isEmojiOpen, setIsEmojiOpen] = useState(false);
  const [isSprintOpen, setIsSprintOpen] = useState(false);
  const [isReporterOpen, setIsReporterOpen] = useState(false);
  const [isIssueTypeOpen, setIsIssueTypeOpen] = useState(false);
  const [isParentTaskOpen, setIsParentTaskOpen] = useState(false);


  const closeAllDropdowns = () => {
    setIsProjectOpen(false);
    setIsAssigneeOpen(false);
    setIsCoAssigneeOpen(false);
    setIsPriorityOpen(false);
    setIsEpicTypeOpen(false);
    setIsParentEpicOpen(false);
    setIsLabelsOpen(false);
    setIsEpicColorOpen(false);
    setIsEmojiOpen(false);
    setIsSprintOpen(false);
    setIsReporterOpen(false);
    setIsIssueTypeOpen(false);
    setIsParentTaskOpen(false);
    setAssigneeFocusIndex(-1);
    setCoAssigneeFocusIndex(-1);
    setAssigneeSearchTerm('');
    setEpicSearchTerm('');
    setCoAssigneeSearchTerm('');
    setLabelsSearchTerm('');
  };

  const toggleDropdown = (setter: React.Dispatch<React.SetStateAction<boolean>>, current: boolean) => {
    if (!current) closeAllDropdowns();
    setter(!current);
  };

  const currentUser = JSON.parse(sessionStorage.getItem('user') || '{}');

  const [assigneeSearchTerm, setAssigneeSearchTerm] = useState('');
  const [epicSearchTerm, setEpicSearchTerm] = useState('');
  const [labelsSearchTerm, setLabelsSearchTerm] = useState('');
  const [coAssigneeSearchTerm, setCoAssigneeSearchTerm] = useState('');
  const [assigneeFocusIndex, setAssigneeFocusIndex] = useState(-1);
  const [coAssigneeFocusIndex, setCoAssigneeFocusIndex] = useState(-1);

  const [formData, setFormData] = useState({
    title: '',
    description: '',
    issueType: initialIssueType || 'TASK',
    priority: 'LOW',
    assigneeId: '',
    coAssigneeId: '',
    sprintId: initialSprintId || '',
    storyPoints: '' as any,
    dueDate: '',
    labels: '',
    attachments: [] as string[],
    status: initialStatus || 'Todo',
    columnId: initialColumnId || null,
    parentId: initialParentId || null,
    reporterId: currentUser.id || '',
    epicColor: '#6554C0',
    epicType: 'Standard',
    startDate: '',
    originalEstimate: '',
    category: 'Feature'
  });

  const currentProject = projects.find(p => p.id === Number(activeProjectId));
  const isKanban = (currentProject?.projectType || currentProject?.type || '').toUpperCase().trim() === 'KANBAN';
  const handleCommand = (command: string, value?: string) => {
    if (editorRef.current) {
      editorRef.current.focus();
      document.execCommand(command, false, value);
      const updatedMd = htmlToMd(editorRef.current.innerHTML);
      setFormData(prev => ({ ...prev, description: updatedMd }));
    }
  };

  const insertEmoji = (emoji: string) => {
    if (editorRef.current) {
      editorRef.current.focus();
      document.execCommand('insertHTML', false, emoji);
      const updatedMd = htmlToMd(editorRef.current.innerHTML);
      setFormData(prev => ({ ...prev, description: updatedMd }));
      setIsEmojiOpen(false);
    }
  };

  useEffect(() => {
    if (editorRef.current && document.activeElement !== editorRef.current) {
      if (htmlToMd(editorRef.current.innerHTML) !== formData.description) {
        editorRef.current.innerHTML = mdToHtml(formData.description);
      }
    }
  }, [formData.description]);

  useEffect(() => {
    if (isOpen) {
      fetchUsers(projectId); // Fetch users for the current project context

      if (projectId) {
        setActiveProjectId(projectId);
        fetchData(projectId, true);
      } else {
        fetchAllProjectsAndDefault();
      }

      setFormData({
        title: '',
        description: '',
        issueType: initialIssueType || 'TASK',
        priority: 'LOW',
        assigneeId: '',
        coAssigneeId: '',
        sprintId: initialSprintId || '',
        storyPoints: '' as any,
        dueDate: '',
        labels: '',
        attachments: [],
        status: initialStatus || 'Todo',
        columnId: initialColumnId || null,
        parentId: initialParentId || null,
        reporterId: currentUser.id || '',
        epicColor: '#6554C0',
        epicType: 'Standard',
        startDate: '',
        originalEstimate: '',
        category: 'Feature'
      });

      if (editorRef.current) {
        editorRef.current.innerHTML = '';
      }
      if (fileInputRef.current) {
        fileInputRef.current.value = '';
      }
      setPreviewUrl(null);
      setAssigneeSearchTerm('');
      setEpicSearchTerm('');
      setCoAssigneeSearchTerm('');
      setLabelsSearchTerm('');
      closeAllDropdowns();
    }
  }, [isOpen, initialSprintId, initialStatus, initialColumnId, initialIssueType, initialParentId, projectId]);

  const fetchUsers = async (pid?: number) => {
    try {
      const res = await api.get(`/auth/users${pid ? `?projectId=${pid}` : ''}`);
      setUsers(res.data);
    } catch (err) {
      console.error("Failed to fetch users:", err);
    }
  };

  const fetchAllProjectsAndDefault = async () => {
    setIsFetchingProjects(true);
    try {
      const projectsRes = await api.get('/projects');
      setProjects(projectsRes.data);
      if (projectsRes.data.length > 0) {
        const firstId = projectsRes.data[0].id;
        setActiveProjectId(firstId);
        fetchData(firstId);
      }
    } catch (err) {
      console.error(err);
    } finally {
      setIsFetchingProjects(false);
    }
  };

  const fetchData = async (pid: number, forceFetchProjects = false) => {
    try {
      const [sprintsRes, tasksRes] = await Promise.all([
        api.get(`/projects/${pid}/sprints`),
        api.get(`/tasks?projectId=${pid}`)
      ]);
      const sprintsData = sprintsRes.data || [];
      setSprints(sprintsData);
      setEpics((tasksRes.data || []).filter((t: any) => t.issueType === 'EPIC'));
      setTasks((tasksRes.data || []).filter((t: any) => t.issueType === 'STORY' || t.issueType === 'TASK'));

      // Auto-select the active sprint if no sprint is currently selected
      const activeSprint = sprintsData.find((s: any) => s.status?.toUpperCase() === 'ACTIVE');
      if (activeSprint) {
        setFormData(prev => {
          if (!prev.sprintId) {
            return { ...prev, sprintId: String(activeSprint.id) };
          }
          return prev;
        });
      }

      // If we don't have projects yet (e.g. from projectId prop) or force-fetching, fetch them
      if (projects.length === 0 || forceFetchProjects) {
        const projectsRes = await api.get('/projects');
        setProjects(projectsRes.data);
      }
    } catch (err) { console.error(err); }
  };

  const handleProjectChange = (pid: number) => {
    setActiveProjectId(pid);
    setIsProjectOpen(false);
    setFormData(prev => ({ ...prev, sprintId: '' }));
    fetchData(pid);
    fetchUsers(pid);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    if (!activeProjectId || projects.length === 0 || !projects.find(p => p.id === activeProjectId)) {
      addNotification('Error', 'Project is mandatory', 'error');
      return;
    }

    if (!formData.title.trim()) return;

    if (!formData.startDate || !formData.dueDate) {
      addNotification('Error', 'Start date and due date are mandatory fields', 'error');
      return;
    }

    if (formData.startDate < todayStr) {
      addNotification('Error', 'Start date cannot be before today', 'error');
      return;
    }

    if (formData.dueDate < todayStr) {
      addNotification('Error', 'Due date cannot be before today', 'error');
      return;
    }

    if (new Date(formData.dueDate) < new Date(formData.startDate)) {
      addNotification('Error', 'Due date cannot be before start date', 'error');
      return;
    }

    if (formData.originalEstimate) {
      const estimateTrimmed = formData.originalEstimate.trim().toLowerCase();
      const hoursMatch = estimateTrimmed.match(/(\d+)h/);
      const minutesMatch = estimateTrimmed.match(/(\d+)m/);

      if (hoursMatch && parseInt(hoursMatch[1], 10) >= 24) {
        addNotification('Error', 'Hours must be less than 24', 'error');
        return;
      }
      if (minutesMatch && parseInt(minutesMatch[1], 10) >= 60) {
        addNotification('Error', 'Minutes must be less than 60', 'error');
        return;
      }
    }

    setLoading(true);
    try {
      const res = await api.post('/tasks', {
        task: {
          title: formData.title,
          description: formData.description,
          issueType: formData.issueType,
          priority: formData.priority,
          category: formData.category || 'Core Features',
          storyPoints: (formData.storyPoints as any) === '' || formData.storyPoints === undefined || formData.storyPoints === null ? 0 : Number(formData.storyPoints),
          tags: formData.labels.split(',').map(s => s.trim()).filter(s => s),
          attachments: formData.attachments,
          status: formData.status || 'Todo',
          columnId: formData.columnId,
          environment: isKanban ? 'BOARD' : (formData.sprintId ? 'SPRINT' : 'BACKLOG'),
          epicColor: formData.epicColor,
          startDate: formData.startDate || null,
          dueDate: formData.dueDate || null,
          originalEstimate: formData.originalEstimate || null
        },
        projectId: activeProjectId,
        assigneeId: formData.assigneeId ? Number(formData.assigneeId) : null,
        coAssigneeId: formData.coAssigneeId ? Number(formData.coAssigneeId) : null,
        reporterId: formData.reporterId ? Number(formData.reporterId) : null,
        sprintId: formData.sprintId ? Number(formData.sprintId) : null,
        parentId: formData.parentId ? Number(formData.parentId) : null
      });
      const typeLabel = formData.issueType
        ? (formData.issueType.charAt(0).toUpperCase() + formData.issueType.slice(1).toLowerCase())
        : 'Task';
      const isBug = formData.issueType?.toUpperCase() === 'BUG';
      const isManager = authUser?.role === 'MANAGER' || authUser?.role === 'ADMIN' || currentUser?.role === 'MANAGER' || currentUser?.role === 'ADMIN';
      const successMessage = isBug || isManager
        ? `${typeLabel} created successfully.`
        : `${typeLabel} created successfully and sent for Manager Approval.`;
      addNotification('Success', successMessage, 'success');
      onSuccess(res.data, false);
      onClose();

      setFormData({
        title: '',
        description: '',
        issueType: 'TASK',
        priority: 'LOW',
        assigneeId: '',
        coAssigneeId: '',
        sprintId: '',
        storyPoints: 0,
        dueDate: '',
        labels: '',
        attachments: [],
        status: 'Todo',
        columnId: null,
        parentId: null,
        reporterId: currentUser.id || '',
        epicColor: '#6554C0',
        epicType: 'Standard',
        startDate: '',
        originalEstimate: '',
        category: 'Core Features'
      });
      if (editorRef.current) editorRef.current.innerHTML = '';
      if (fileInputRef.current) fileInputRef.current.value = '';
    } catch (err) {
      addNotification('Error', 'Failed to create task', 'error');
    } finally {
      setLoading(false);
    }
  };

  const modalRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      const target = event.target as Node;

      if (modalRef.current && !modalRef.current.contains(target)) return;

      if (!(target as HTMLElement).closest('.dropdown-container')) {
        closeAllDropdowns();
      }
    };

    if (isOpen) {
      document.addEventListener('mousedown', handleClickOutside);
    }
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, [isOpen]);

  if (!isOpen) return null;

  const filteredEpics = epics.filter(e => e.title.toLowerCase().includes(epicSearchTerm.toLowerCase()));
  const filteredAssignees = users.filter(u =>
    u.name.toLowerCase().includes(assigneeSearchTerm.toLowerCase()) ||
    u.email?.toLowerCase().includes(assigneeSearchTerm.toLowerCase())
  );
  const filteredCoAssignees = users.filter(u =>
    u.name.toLowerCase().includes(coAssigneeSearchTerm.toLowerCase()) ||
    u.email?.toLowerCase().includes(coAssigneeSearchTerm.toLowerCase())
  );
  const selectedParentEpic = epics.find(e => e.id === Number(formData.parentId));
  const activeProject = projects.find(p => p.id === activeProjectId);

  return (
    <>
      <div className="fixed inset-0 bg-black/50 backdrop-blur-[2px] z-[2000] flex items-center justify-center p-[10px] sm:p-4">
        <div className="bg-white w-full max-w-[1040px] rounded-[11px] shadow-2xl border border-[#E3E8F3] overflow-hidden flex flex-col font-sans max-h-[92dvh] sm:max-h-[94vh] animate-in zoom-in-95 duration-150 my-auto" ref={modalRef}>
          {/* Header */}
          <div className="px-[16px] sm:px-7 pt-[16px] sm:pt-5 pb-[12px] sm:pb-3.5 border-b border-[#E3E8F3] flex items-start justify-between gap-3 bg-white shrink-0">
            <div className="space-y-1 min-w-0">
              <div className="flex items-center gap-2">
                <span className="w-2.5 h-2.5 rounded-[2px] bg-[#3E60DA] shrink-0"></span>
                <span className="text-[11px] font-bold text-[#69666D] uppercase tracking-[1.4px]">NEW WORK ITEM</span>
              </div>
              <h2 className="text-[20px] sm:text-[22px] font-semibold text-[#2A262C] tracking-[-0.5px] leading-snug">
                Create {/^[aeiou]/i.test(formData.issueType || 'task') ? 'an' : 'a'} <span className="text-[#3E60DA]">{(formData.issueType || 'task').toLowerCase()}.</span>
              </h2>
            </div>
            <button
              type="button"
              onClick={onClose}
              className="w-8 h-8 rounded-[5px] border border-[#E3E8F3] hover:bg-[#F8FAFE] text-[#69666D] hover:text-[#2A262C] transition-colors flex items-center justify-center cursor-pointer mt-0.5 shrink-0"
              title="Close"
            >
              <X size={18} />
            </button>
          </div>

          {/* Body - 2 Columns */}
          <form id="create-issue-form" onSubmit={handleSubmit} className="flex-1 overflow-y-auto px-[16px] sm:px-7 py-[14px] sm:py-4 custom-scrollbar bg-white">
            <div className="grid grid-cols-1 lg:grid-cols-[1.12fr_1fr] gap-5 sm:gap-6 items-stretch">
              {/* Left Column: Project, Type, Summary, Description */}
              <div className="space-y-3.5 pt-1 flex flex-col lg:h-full min-w-0">
                {/* Project & Issue Type Row */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 sm:gap-3.5">
                  {/* Project Selector */}
                  <div className="space-y-1 dropdown-container relative min-w-0">
                    <label className="text-[13px] font-semibold text-[#2A262C]">Project <span className="text-[#B42318] ml-0.5">*</span></label>
                    <div className="relative">
                      <button
                        type="button"
                        onClick={(e) => { e.stopPropagation(); toggleDropdown(setIsProjectOpen, isProjectOpen); }}
                        className="w-full px-3.5 py-2 border border-[#E3E8F3] hover:border-[#2F4EB8] rounded-[6px] bg-white text-sm text-[#2A262C] font-medium flex items-center gap-2.5 transition-colors h-10 cursor-pointer"
                      >
                        <div className="px-2 py-0.5 bg-[#2F4EB8] rounded-[4px] flex items-center justify-center shrink-0">
                          <span className="text-white text-[11px] font-bold uppercase tracking-wider">
                            {activeProject?.name ? activeProject.name.slice(0, 3).toUpperCase() : 'ATL'}
                          </span>
                        </div>
                        <span className="truncate flex-1 text-left font-normal text-[#2A262C]">{activeProject?.name || (isFetchingProjects ? 'Loading project...' : 'No projects')}</span>
                        <ChevronDown size={14} className={`ml-auto text-[#69666D] transition-transform ${isProjectOpen ? 'rotate-180' : ''}`} />
                      </button>

                      {isProjectOpen && (
                        <div className="absolute top-full left-0 w-full mt-1.5 bg-white border border-[#E3E8F3] rounded-[6px] shadow-2xl z-[2200] max-h-48 overflow-y-auto custom-scrollbar animate-in fade-in slide-in-from-top-1 duration-150 py-1">
                          {projects.length > 0 ? projects.map(p => (
                            <button
                              key={p.id}
                              type="button"
                              onClick={() => handleProjectChange(p.id)}
                              className={`w-full text-left px-3.5 py-2 text-sm hover:bg-[#F8FAFE] transition-colors flex items-center gap-2.5 cursor-pointer ${p.id === activeProjectId ? 'bg-[#EFF3FD] text-[#2F4EB8] font-bold' : 'text-[#2A262C]'}`}
                            >
                              <div className="px-1.5 py-0.5 bg-[#2F4EB8] rounded-[3px] flex items-center justify-center shrink-0">
                                <span className="text-white text-[10px] font-bold uppercase">{p.name.slice(0, 3).toUpperCase()}</span>
                              </div>
                              <span className="truncate flex-1">{p.name}</span>
                              {p.id === activeProjectId && <Check size={14} className="text-[#2F4EB8] ml-auto shrink-0" />}
                            </button>
                          )) : (
                            <div className="px-3 py-3 text-sm text-[#69666D] text-center">No projects available</div>
                          )}
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Issue Type Selector */}
                  <div className="space-y-1 dropdown-container relative min-w-0">
                    <label className="text-[13px] font-semibold text-[#2A262C]">Issue type <span className="text-[#B42318] ml-0.5">*</span></label>
                    <div className="relative">
                      <button
                        type="button"
                        onClick={(e) => { e.stopPropagation(); toggleDropdown(setIsIssueTypeOpen, isIssueTypeOpen); }}
                        className="w-full px-3.5 py-2 border border-[#E3E8F3] hover:border-[#2F4EB8] rounded-[6px] bg-white text-sm text-[#2A262C] font-medium flex items-center gap-2.5 transition-colors h-10 cursor-pointer"
                      >
                        {formData.issueType === 'BUG' ? (
                          <Bug size={16} className="text-[#B42318] shrink-0" />
                        ) : formData.issueType === 'EPIC' ? (
                          <Zap size={16} className="text-[#3E60DA] shrink-0" />
                        ) : formData.issueType === 'STORY' ? (
                          <Bookmark size={16} className="text-[#2F4EB8] shrink-0" />
                        ) : (
                          <CheckSquare size={16} className="text-[#2F4EB8] shrink-0" />
                        )}
                        <span className="capitalize flex-1 text-left font-normal text-[#2A262C]">{formData.issueType.toLowerCase()}</span>
                        <ChevronDown size={14} className={`ml-auto text-[#69666D] transition-transform ${isIssueTypeOpen ? 'rotate-180' : ''}`} />
                      </button>

                      {isIssueTypeOpen && (
                        <div className="absolute top-full left-0 w-full mt-1.5 bg-white border border-[#E3E8F3] rounded-[6px] shadow-2xl z-[2200] py-1 animate-in fade-in slide-in-from-top-1 duration-150">
                          {([
                            { value: 'STORY', label: 'Story', color: 'text-[#2F4EB8]', icon: Bookmark },
                            { value: 'TASK', label: 'Task', color: 'text-[#2F4EB8]', icon: CheckSquare },
                            { value: 'BUG', label: 'Bug', color: 'text-[#B42318]', icon: Bug },
                            { value: 'EPIC', label: 'Epic', color: 'text-[#3E60DA]', icon: Zap }
                          ]).map(type => (
                            <button
                              key={type.value}
                              type="button"
                              onClick={() => {
                                setFormData(prev => ({ ...prev, issueType: type.value }));
                                setIsIssueTypeOpen(false);
                              }}
                              className={`w-full text-left px-3.5 py-2 text-sm hover:bg-[#F8FAFE] transition-colors flex items-center gap-2.5 cursor-pointer ${formData.issueType === type.value ? 'bg-[#EFF3FD] text-[#2F4EB8] font-bold' : 'text-[#2A262C]'}`}
                            >
                              <type.icon size={15} className={`${type.color} shrink-0`} />
                              {type.label}
                              {formData.issueType === type.value && <Check size={14} className="ml-auto text-[#2F4EB8]" />}
                            </button>
                          ))}
                        </div>
                      )}
                    </div>
                  </div>
                </div>

              {/* Summary */}
              <div className="space-y-1">
                <label className="text-[13px] font-semibold text-[#2A262C]">
                  {formData.issueType === 'EPIC' ? 'Epic name' : 'Summary'} <span className="text-[#B42318] ml-0.5">*</span>
                </label>
                <div className="relative">
                  <input
                    autoFocus
                    required
                    maxLength={255}
                    placeholder={formData.issueType === 'EPIC' ? 'Enter epic name' : 'What needs to be done?'}
                    className="w-full pl-3.5 pr-16 py-2 border border-[#E3E8F3] hover:border-[#2F4EB8] focus:border-[#2F4EB8] focus:ring-1 focus:ring-[#2F4EB8]/20 rounded-[6px] text-[14px] text-[#2A262C] outline-none transition-all placeholder:text-[#69666D] font-normal h-10"
                    value={formData.title}
                    onChange={e => setFormData({ ...formData, title: e.target.value })}
                  />
                  <span className="absolute right-3.5 top-1/2 -translate-y-1/2 text-xs text-[#69666D] font-normal pointer-events-none select-none">
                    {formData.title.length}/255
                  </span>
                </div>
              </div>

              {/* Description */}
              <div className="space-y-1 flex-1 flex flex-col min-h-0">
                <label className="text-[13px] font-semibold text-[#2A262C]">Description</label>
                <div className="flex-1 flex flex-col min-h-[220px] sm:min-h-[300px]">
                  <RichTextEditor
                    value={formData.description}
                    onChange={(val) => setFormData({ ...formData, description: val })}
                    placeholder="Add a description..."
                    draftKey={`create_issue_${activeProjectId}`}
                    projectId={activeProjectId}
                    minimal={true}
                  />
                </div>
                {formData.attachments.length > 0 && (
                  <div className="flex flex-wrap gap-2.5 mt-2.5">
                    {formData.attachments.map((file, idx) => (
                      <div
                        key={idx}
                        onClick={() => setPreviewUrl(file)}
                        className="relative group w-18 h-18 rounded-[6px] border border-[#E3E8F3] hover:border-[#2F4EB8] overflow-hidden bg-[#F8FAFE] flex items-center justify-center shadow-2xs cursor-pointer transition-all"
                      >
                        {file.startsWith('blob:') || file.match(/\.(jpg|jpeg|png|gif|webp)$/i) ? (
                          <img src={cleanUrl(file)} alt="Preview" className="w-full h-full object-cover group-hover:scale-105 transition-transform" />
                        ) : (
                          <Paperclip size={20} className="text-[#69666D]" />
                        )}
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            setFormData(prev => ({ ...prev, attachments: prev.attachments.filter((_, i) => i !== idx) }));
                          }}
                          className="absolute top-1 right-1 p-1 bg-black/60 hover:bg-black/80 text-white rounded-full transition-all opacity-90 z-10"
                          title="Remove attachment"
                        >
                          <X size={10} />
                        </button>
                      </div>
                    ))}
                  </div>
                )}
                <style>{`
                  .prose ul { list-style-type: disc !important; padding-left: 20px !important; margin-top: 8px !important; }
                  .prose ol { list-style-type: decimal !important; padding-left: 20px !important; margin-top: 8px !important; }
                  .prose li { display: list-item !important; margin-bottom: 4px !important; }
                  .editor-placeholder:empty:before { content: attr(data-placeholder); color: #98A2B3; pointer-events: none; display: block; }
                `}</style>
              </div>

              {/* Bug link */}
              {formData.issueType === 'BUG' && (
                <div className="space-y-1.5 dropdown-container relative">
                  <label className="text-[13px] font-semibold text-[#2A262C]">Link To (Story/Task)</label>
                  <div className="relative">
                    <button type="button" onClick={(e) => { e.stopPropagation(); toggleDropdown(setIsParentTaskOpen, isParentTaskOpen); }} className="w-full p-2.5 border border-[#E3E8F3] rounded-[6px] bg-white text-sm text-[#2A262C] font-normal flex items-center gap-2 hover:bg-[#F8FAFE] transition-all h-10">
                      {formData.parentId ? (() => {
                        const t = tasks.find(x => x.id === Number(formData.parentId));
                        if (!t) return 'Select Story/Task';
                        const pName = (t as any).project?.name || projects.find(p => p.id === activeProjectId)?.name;
                        const code = getTaskCode(t.id, pName, t.projectSequence);
                        return `${code} · ${t.title}`;
                      })() : 'Select Story/Task'}
                      <ChevronDown size={14} className={`ml-auto text-[#69666D] transition-transform ${isParentTaskOpen ? 'rotate-180' : ''}`} />
                    </button>
                    {isParentTaskOpen && (
                      <div className="absolute top-full left-0 w-full mt-1 bg-white border border-[#E3E8F3] rounded-[6px] shadow-2xl z-[2200] max-h-48 overflow-y-auto custom-scrollbar py-1">
                        {tasks.length > 0 ? tasks.map(t => {
                          const pName = (t as any).project?.name || projects.find(p => p.id === activeProjectId)?.name;
                          const code = getTaskCode(t.id, pName, t.projectSequence);
                          return (
                            <button key={t.id} type="button" onClick={() => { setFormData({ ...formData, parentId: t.id }); setIsParentTaskOpen(false); }} className={`w-full text-left px-3 py-2 text-sm hover:bg-[#F8FAFE] flex items-center gap-2 ${Number(formData.parentId) === t.id ? 'bg-[#EFF3FD] text-[#2F4EB8] font-bold' : 'text-[#2A262C]'}`}>
                              <span className="text-[11px] font-bold text-[#69666D] shrink-0 uppercase">{code}</span>
                              <span className="truncate">{t.title}</span>
                              {Number(formData.parentId) === t.id && <Check size={14} className="ml-auto text-[#2F4EB8] shrink-0" />}
                            </button>
                          );
                        }) : (
                          <div className="px-3 py-3 text-sm text-[#69666D] text-center">No stories or tasks available</div>
                        )}
                      </div>
                    )}
                  </div>
                </div>
              )}

            </div>

            {/* Right Column: Attributes Panel in clean layout */}
            <div className="w-full flex flex-col space-y-3.5 min-w-0 border border-[#E2E8F0] rounded-[12px] p-4 bg-[#F8FAFE]">
              {/* Assignee */}
              <div className="space-y-1 dropdown-container relative">
                <label className="text-[13px] font-semibold text-[#2A262C]">Assignee</label>
                <div className="relative">
                  {isAssigneeOpen ? (
                    <div className="relative w-full flex items-center">
                      <Search size={14} className="absolute left-3.5 text-[#69666D]" />
                      <input
                        autoFocus
                        type="text"
                        placeholder="Search assignee..."
                        className="w-full pl-9 pr-24 py-2 border border-[#2F4EB8] rounded-[6px] text-sm text-[#2A262C] outline-none transition-colors h-10 font-normal bg-white"
                        value={assigneeSearchTerm}
                        onChange={e => {
                          setAssigneeSearchTerm(e.target.value);
                          setAssigneeFocusIndex(-1);
                        }}
                        onBlur={() => {
                          setTimeout(() => {
                            setAssigneeSearchTerm('');
                            setIsAssigneeOpen(false);
                          }, 200);
                        }}
                        onKeyDown={e => {
                          const totalOptions = filteredAssignees.length + 1;
                          if (e.key === 'ArrowDown') { e.preventDefault(); setAssigneeFocusIndex(prev => (prev + 1) % totalOptions); }
                          else if (e.key === 'ArrowUp') { e.preventDefault(); setAssigneeFocusIndex(prev => (prev - 1 + totalOptions) % totalOptions); }
                          else if (e.key === 'Enter') {
                            e.preventDefault();
                            if (assigneeFocusIndex === 0) { setFormData({ ...formData, assigneeId: '' }); setAssigneeSearchTerm(''); setIsAssigneeOpen(false); }
                            else if (assigneeFocusIndex > 0 && assigneeFocusIndex <= filteredAssignees.length) {
                              setFormData({ ...formData, assigneeId: String(filteredAssignees[assigneeFocusIndex - 1].id) });
                              setAssigneeSearchTerm('');
                              setIsAssigneeOpen(false);
                            } else if (filteredAssignees.length > 0) {
                              setFormData({ ...formData, assigneeId: String(filteredAssignees[0].id) });
                              setAssigneeSearchTerm('');
                              setIsAssigneeOpen(false);
                            }
                          } else if (e.key === 'Escape') { setAssigneeSearchTerm(''); setIsAssigneeOpen(false); }
                        }}
                      />
                      {authUser && (
                        <button
                          type="button"
                          onMouseDown={(e) => {
                            e.preventDefault();
                            setFormData({ ...formData, assigneeId: String(authUser.id) });
                            setIsAssigneeOpen(false);
                          }}
                          className="absolute right-3.5 top-1/2 -translate-y-1/2 text-xs font-semibold text-[#2F4EB8] hover:underline cursor-pointer"
                        >
                          Assign to me
                        </button>
                      )}
                    </div>
                  ) : (
                    <div
                      onClick={(e) => { e.stopPropagation(); closeAllDropdowns(); setIsAssigneeOpen(true); setAssigneeSearchTerm(''); setAssigneeFocusIndex(-1); }}
                      className="w-full px-3.5 py-2 border border-[#E3E8F3] hover:border-[#2F4EB8] rounded-[6px] text-sm text-[#2A262C] flex items-center justify-between bg-white hover:bg-[#F8FAFE] transition-colors h-10 cursor-pointer"
                    >
                      <div className="flex items-center gap-2.5 truncate">
                        {formData.assigneeId && users.find(u => u.id === Number(formData.assigneeId)) ? (
                          <>
                            <div className={`w-6 h-6 rounded-full ${getAvatarStyle(users.find(u => u.id === Number(formData.assigneeId))?.name, users.find(u => u.id === Number(formData.assigneeId))?.role)} flex items-center justify-center text-[10px] font-bold shrink-0`}>
                              {getInitials(users.find(u => u.id === Number(formData.assigneeId))?.name)}
                            </div>
                            <span className="font-normal text-sm truncate text-[#2A262C]">
                              {users.find(u => u.id === Number(formData.assigneeId))?.name}
                            </span>
                          </>
                        ) : (
                          <span className="text-[#69666D] font-normal text-sm">Add a person</span>
                        )}
                      </div>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          if (authUser) setFormData({ ...formData, assigneeId: String(authUser.id) });
                        }}
                        className="text-xs font-semibold text-[#2F4EB8] hover:underline cursor-pointer shrink-0 ml-auto pr-1"
                      >
                        Assign to me
                      </button>
                    </div>
                  )}

                  {isAssigneeOpen && (
                    <div className="absolute top-full left-0 w-full mt-1.5 bg-white border border-[#E3E8F3] rounded-[6px] shadow-2xl z-[2200] max-h-48 overflow-y-auto custom-scrollbar py-1">
                      <button
                        type="button"
                        onMouseDown={(e) => e.preventDefault()}
                        onClick={() => { setFormData({ ...formData, assigneeId: '' }); setAssigneeSearchTerm(''); setIsAssigneeOpen(false); }}
                        className={`w-full text-left px-3.5 py-2 text-sm hover:bg-[#F8FAFE] transition-colors cursor-pointer ${assigneeFocusIndex === 0 ? 'bg-[#EFF3FD] text-[#2F4EB8]' : 'text-[#2A262C]'}`}
                      >
                        Unassigned
                      </button>
                      {filteredAssignees.map((u, idx) => (
                        <button
                          key={u.id}
                          type="button"
                          onMouseDown={(e) => e.preventDefault()}
                          onClick={() => { setFormData({ ...formData, assigneeId: String(u.id) }); setAssigneeSearchTerm(''); setIsAssigneeOpen(false); }}
                          className={`w-full text-left px-3.5 py-2 text-sm hover:bg-[#F8FAFE] flex items-center gap-2.5 transition-colors cursor-pointer ${assigneeFocusIndex === idx + 1 ? 'bg-[#EFF3FD] text-[#2F4EB8]' : 'text-[#2A262C]'}`}
                        >
                          <div className={`w-6 h-6 rounded-full ${getAvatarStyle(u.name, u.role)} flex items-center justify-center text-[10px] font-bold shrink-0`}>
                            {getInitials(u.name)}
                          </div>
                          <span className="flex-1 truncate font-normal">{u.name}</span>
                          {formData.assigneeId === String(u.id) && <Check size={14} className="text-[#2F4EB8] shrink-0" />}
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              </div>

              {/* Co-Assignee / Epic Type & Reporter Row */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 sm:gap-3.5">
                {formData.issueType === 'EPIC' ? (
                  <div className="space-y-1 dropdown-container relative">
                    <label className="text-[13px] font-semibold text-[#2A262C]">Epic type</label>
                    <div className="relative">
                      <button
                        type="button"
                        onClick={(e) => { e.stopPropagation(); toggleDropdown(setIsEpicTypeOpen, isEpicTypeOpen); }}
                        className="w-full px-3.5 py-2 border border-[#E3E8F3] hover:border-[#2F4EB8] rounded-[6px] bg-white text-sm text-[#2A262C] font-medium flex items-center gap-2 h-10 transition-colors cursor-pointer"
                      >
                        <div className="w-4 h-4 rounded-[3px] flex items-center justify-center shrink-0" style={{ backgroundColor: formData.epicColor }}>
                          <Zap size={10} fill="white" className="text-white" />
                        </div>
                        <span className="truncate">{formData.epicType}</span>
                        <ChevronDown size={14} className={`ml-auto text-[#69666D] transition-transform ${isEpicTypeOpen ? 'rotate-180' : ''}`} />
                      </button>
                      {isEpicTypeOpen && (
                        <div className="absolute top-full left-0 w-full mt-1.5 bg-white border border-[#E3E8F3] rounded-[6px] shadow-2xl z-[2200] py-1 animate-in fade-in slide-in-from-top-1 duration-150">
                          {['Standard', 'Strategic', 'Operational'].map(type => (
                            <button
                              key={type}
                              type="button"
                              onClick={() => { setFormData({ ...formData, epicType: type }); setIsEpicTypeOpen(false); }}
                              className="w-full text-left px-3.5 py-2 text-sm hover:bg-[#F8FAFE] flex items-center gap-2 cursor-pointer font-normal"
                            >
                              {type}
                              {formData.epicType === type && <Check size={14} className="ml-auto text-[#2F4EB8]" />}
                            </button>
                          ))}
                        </div>
                      )}
                    </div>
                  </div>
                ) : (
                  <div className="space-y-1 dropdown-container relative">
                    <label className="text-[13px] font-semibold text-[#2A262C]">Co-assignee</label>
                    <div className="relative">
                      {isCoAssigneeOpen || !formData.coAssigneeId ? (
                        <div className="relative w-full flex items-center">
                          <input
                            autoFocus={isCoAssigneeOpen}
                            type="text"
                            placeholder="Add a person"
                            className="w-full px-3.5 py-2 border border-[#E3E8F3] hover:border-[#2F4EB8] focus:border-[#2F4EB8] rounded-[6px] text-sm text-[#2A262C] outline-none transition-colors h-10 font-normal placeholder:text-[#69666D] bg-white"
                            value={coAssigneeSearchTerm}
                            onChange={e => {
                              setCoAssigneeSearchTerm(e.target.value);
                              setCoAssigneeFocusIndex(-1);
                              if (!isCoAssigneeOpen) { closeAllDropdowns(); setIsCoAssigneeOpen(true); }
                            }}
                            onFocus={() => { if (!isCoAssigneeOpen) { closeAllDropdowns(); setIsCoAssigneeOpen(true); setCoAssigneeFocusIndex(-1); } }}
                            onBlur={() => { setCoAssigneeSearchTerm(''); setIsCoAssigneeOpen(false); }}
                            onClick={(e) => { e.stopPropagation(); if (!isCoAssigneeOpen) { closeAllDropdowns(); setIsCoAssigneeOpen(true); setCoAssigneeFocusIndex(-1); } }}
                          />
                          <ChevronDown size={14} className={`absolute right-3.5 top-1/2 -translate-y-1/2 text-[#69666D] pointer-events-none transition-transform ${isCoAssigneeOpen ? 'rotate-180' : ''}`} />
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={(e) => { e.stopPropagation(); closeAllDropdowns(); setIsCoAssigneeOpen(true); setCoAssigneeSearchTerm(''); setCoAssigneeFocusIndex(-1); }}
                          className="w-full px-3.5 py-2 border border-[#E3E8F3] hover:border-[#2F4EB8] rounded-[6px] text-sm text-[#2A262C] flex items-center gap-2 bg-white hover:bg-[#F8FAFE] transition-colors h-10 cursor-pointer"
                        >
                          <div className={`w-6 h-6 rounded-full ${getAvatarStyle(users.find(u => u.id === Number(formData.coAssigneeId))?.name, users.find(u => u.id === Number(formData.coAssigneeId))?.role)} flex items-center justify-center text-[10px] font-bold shrink-0`}>
                            {getInitials(users.find(u => u.id === Number(formData.coAssigneeId))?.name)}
                          </div>
                          <span className="font-normal text-xs truncate">
                            {users.find(u => u.id === Number(formData.coAssigneeId))?.name}
                          </span>
                          <ChevronDown size={13} className="ml-auto text-[#69666D]" />
                        </button>
                      )}

                      {isCoAssigneeOpen && (
                        <div className="absolute top-full left-0 w-full mt-1.5 bg-white border border-[#E3E8F3] rounded-[6px] shadow-2xl z-[2200] max-h-48 overflow-y-auto custom-scrollbar py-1">
                          <button
                            type="button"
                            onMouseDown={(e) => e.preventDefault()}
                            onClick={() => { setFormData({ ...formData, coAssigneeId: '' }); setCoAssigneeSearchTerm(''); setIsCoAssigneeOpen(false); }}
                            className="w-full text-left px-3.5 py-1.5 text-xs text-[#69666D] hover:bg-[#F8FAFE]"
                          >
                            No Partner
                          </button>
                          {filteredCoAssignees.map(u => (
                            <button
                              key={u.id}
                              type="button"
                              onMouseDown={(e) => e.preventDefault()}
                              onClick={() => { setFormData({ ...formData, coAssigneeId: String(u.id) }); setCoAssigneeSearchTerm(''); setIsCoAssigneeOpen(false); }}
                              className="w-full text-left px-3.5 py-2 text-sm hover:bg-[#F8FAFE] flex items-center gap-2 cursor-pointer"
                            >
                              <div className={`w-6 h-6 rounded-full ${getAvatarStyle(u.name, u.role)} flex items-center justify-center text-[10px] font-bold shrink-0`}>{getInitials(u.name)}</div>
                              <span className="truncate flex-1 font-normal text-[#2A262C]">{u.name}</span>
                              {formData.coAssigneeId === String(u.id) && <Check size={14} className="text-[#2F4EB8]" />}
                            </button>
                          ))}
                        </div>
                      )}
                    </div>
                  </div>
                )}

                {/* Reporter */}
                <div className="space-y-1 dropdown-container relative">
                  <label className="text-[13px] font-semibold text-[#2A262C]">Reporter</label>
                  <div className="relative">
                    <button
                      type="button"
                      disabled={true}
                      className="w-full px-3.5 py-2 border border-[#E3E8F3] bg-white rounded-[6px] text-sm text-[#2A262C] flex items-center gap-2.5 h-10 cursor-not-allowed"
                    >
                      {formData.reporterId && users.find(u => u.id === Number(formData.reporterId)) ? (
                        <div className={`w-6 h-6 rounded-full ${getAvatarStyle(users.find(u => u.id === Number(formData.reporterId))?.name, users.find(u => u.id === Number(formData.reporterId))?.role)} flex items-center justify-center text-[10px] font-bold shrink-0`}>
                          {getInitials(users.find(u => u.id === Number(formData.reporterId))?.name)}
                        </div>
                      ) : authUser ? (
                        <div className={`w-6 h-6 rounded-full ${getAvatarStyle(authUser.name, authUser.role)} flex items-center justify-center text-[10px] font-bold shrink-0`}>
                          {getInitials(authUser.name)}
                        </div>
                      ) : (<Users size={14} className="text-[#69666D]" />)}
                      <span className="font-normal text-xs truncate text-[#2A262C]">
                        {users.find(u => u.id === Number(formData.reporterId))?.name || authUser?.name || 'Reporter'}
                      </span>
                      <ChevronDown size={13} className="ml-auto text-[#69666D]" />
                    </button>
                  </div>
                </div>
              </div>

              {/* Priority & Category Row */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 sm:gap-3.5">
                {/* Priority */}
                <div className="space-y-1 dropdown-container relative">
                  <label className="text-[13px] font-semibold text-[#2A262C]">Priority</label>
                  <div className="relative">
                    <button
                      type="button"
                      onClick={(e) => { e.stopPropagation(); toggleDropdown(setIsPriorityOpen, isPriorityOpen); }}
                      className="w-full px-3.5 py-2 border border-[#E3E8F3] hover:border-[#2F4EB8] rounded-[6px] text-sm text-[#2A262C] flex items-center gap-2 bg-white hover:bg-[#F8FAFE] transition-colors h-10 font-normal cursor-pointer"
                    >
                      <span className={`text-[13px] font-medium flex items-center gap-1.5 ${formData.priority === 'HIGH' ? 'text-[#B42318]' : formData.priority === 'MEDIUM' ? 'text-[#5785E0]' : 'text-[#69666D]'}`}>
                        {formData.priority === 'HIGH' ? '↑ High' : formData.priority === 'MEDIUM' ? '→ Medium' : '↓ Low'}
                      </span>
                      <ChevronDown size={14} className={`ml-auto text-[#69666D] transition-transform ${isPriorityOpen ? 'rotate-180' : ''}`} />
                    </button>
                    {isPriorityOpen && (
                      <div className="absolute top-full left-0 w-full mt-1.5 bg-white border border-[#E3E8F3] rounded-[6px] shadow-2xl z-[2200] py-1">
                        {['HIGH', 'MEDIUM', 'LOW'].map(p => (
                          <button
                            key={p}
                            type="button"
                            onClick={() => { setFormData({ ...formData, priority: p }); setIsPriorityOpen(false); }}
                            className="w-full text-left px-3.5 py-2 text-sm hover:bg-[#F8FAFE] flex items-center gap-2 cursor-pointer font-normal"
                          >
                            <span className={`font-normal ${p === 'HIGH' ? 'text-[#B42318]' : p === 'MEDIUM' ? 'text-[#5785E0]' : 'text-[#69666D]'}`}>
                              {p === 'HIGH' ? '↑ High' : p === 'MEDIUM' ? '→ Medium' : '↓ Low'}
                            </span>
                            {formData.priority === p && <Check size={14} className="ml-auto text-[#2F4EB8]" />}
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                </div>

                {/* Category */}
                <div className="space-y-1">
                  <label className="text-[13px] font-semibold text-[#2A262C]">Category</label>
                  <div className="relative">
                    <select
                      className="w-full px-3.5 py-2 pr-8 border border-[#E3E8F3] hover:border-[#2F4EB8] focus:border-[#2F4EB8] rounded-[6px] text-sm text-[#2A262C] outline-none transition-colors h-10 font-normal bg-white cursor-pointer appearance-none"
                      value={formData.category}
                      onChange={e => setFormData({ ...formData, category: e.target.value })}
                    >
                      <option value="Feature">Feature</option>
                      <option value="Core Features">Core Features</option>
                      <option value="Technical Infrastructure">Technical Infrastructure</option>
                      <option value="Bug/Maintenance">Bug/Maintenance</option>
                      <option value="Documentation">Documentation</option>
                      <option value="Other">Other</option>
                    </select>
                    <ChevronDown size={14} className="absolute right-3.5 top-1/2 -translate-y-1/2 text-[#69666D] pointer-events-none" />
                  </div>
                </div>
              </div>

              {/* Epic & Sprint / Epic Color Row */}
              {formData.issueType === 'EPIC' ? (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 sm:gap-3.5">
                  {/* Epic Color */}
                  <div className="space-y-1 dropdown-container relative">
                    <label className="text-[13px] font-semibold text-[#2A262C]">Epic color</label>
                    <div className="relative">
                      <button
                        type="button"
                        onClick={(e) => { e.stopPropagation(); toggleDropdown(setIsEpicColorOpen, isEpicColorOpen); }}
                        className="w-full px-3.5 py-2 border border-[#E3E8F3] hover:border-[#2F4EB8] rounded-[6px] bg-white text-sm text-[#2A262C] font-medium flex items-center gap-2.5 h-10 transition-colors cursor-pointer"
                      >
                        <div className="w-5 h-5 rounded-[4px] shrink-0 shadow-xs" style={{ backgroundColor: formData.epicColor }} />
                        <span className="text-xs text-[#2A262C] font-semibold">{formData.epicColor}</span>
                        <ChevronDown size={14} className={`ml-auto text-[#69666D] transition-transform ${isEpicColorOpen ? 'rotate-180' : ''}`} />
                      </button>
                      {isEpicColorOpen && (
                        <div className="absolute top-full left-0 w-full mt-1.5 p-2 bg-white border border-[#E3E8F3] rounded-[6px] shadow-2xl z-[2200] grid grid-cols-4 gap-2 animate-in fade-in slide-in-from-top-1 duration-150">
                          {['#3E60DA', '#2F4EB8', '#233D96', '#5785E0', '#A9C3F2', '#D1E7FC', '#2A262C', '#B42318'].map(c => (
                            <button
                              key={c}
                              type="button"
                              onClick={() => { setFormData({ ...formData, epicColor: c }); setIsEpicColorOpen(false); }}
                              className="w-7 h-7 rounded-[4px] hover:scale-110 transition-transform cursor-pointer border border-black/10 flex items-center justify-center"
                              style={{ backgroundColor: c }}
                            >
                              {formData.epicColor === c && <Check size={12} className="text-white drop-shadow" />}
                            </button>
                          ))}
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Sprint (Optional for Epic) */}
                  <div className="space-y-1 dropdown-container relative">
                    <label className="text-[13px] font-semibold text-[#2A262C]">Sprint</label>
                    <div className="relative">
                      <button
                        type="button"
                        onClick={(e) => { e.stopPropagation(); toggleDropdown(setIsSprintOpen, isSprintOpen); }}
                        className="w-full px-3.5 py-2 border border-[#E3E8F3] hover:border-[#2F4EB8] rounded-[6px] text-sm text-[#2A262C] flex items-center gap-2 bg-white hover:bg-[#F8FAFE] transition-colors h-10 font-normal cursor-pointer"
                      >
                        <span className={formData.sprintId ? 'text-[#2A262C] font-normal truncate' : 'text-[#69666D] truncate font-normal'}>
                          {sprints.find(s => s.id === Number(formData.sprintId))?.name || 'No Sprint'}
                        </span>
                        <ChevronDown size={14} className={`ml-auto text-[#69666D] transition-transform ${isSprintOpen ? 'rotate-180' : ''}`} />
                      </button>
                      {isSprintOpen && (
                        <div className="absolute top-full left-0 w-full mt-1.5 bg-white border border-[#E3E8F3] rounded-[6px] shadow-2xl z-[2200] max-h-48 overflow-y-auto custom-scrollbar py-1">
                          <button
                            type="button"
                            onClick={() => { setFormData({ ...formData, sprintId: '' }); setIsSprintOpen(false); }}
                            className="w-full text-left px-3.5 py-1.5 text-xs text-[#69666D] hover:bg-[#F8FAFE] cursor-pointer"
                          >
                            No Sprint
                          </button>
                          {sprints.map(s => (
                            <button
                              key={s.id}
                              type="button"
                              onClick={() => { setFormData({ ...formData, sprintId: String(s.id) }); setIsSprintOpen(false); }}
                              className="w-full text-left px-3.5 py-2 text-sm hover:bg-[#F8FAFE] flex items-center justify-between cursor-pointer"
                            >
                              <span className="font-normal text-[#2A262C]">{s.name}</span>
                              {formData.sprintId === String(s.id) && <Check size={14} className="text-[#2F4EB8]" />}
                            </button>
                          ))}
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 sm:gap-3.5">
                  {/* Epic */}
                  <div className="space-y-1 dropdown-container relative">
                    <label className="text-[13px] font-semibold text-[#2A262C]">Epic</label>
                    <div className="relative">
                      <button
                        type="button"
                        onClick={(e) => { e.stopPropagation(); toggleDropdown(setIsParentEpicOpen, isParentEpicOpen); setEpicSearchTerm(''); }}
                        className="w-full px-3.5 py-2 border border-[#E3E8F3] hover:border-[#2F4EB8] rounded-[6px] text-sm text-[#2A262C] flex items-center gap-2 bg-white hover:bg-[#F8FAFE] transition-colors h-10 font-normal cursor-pointer"
                      >
                        {selectedParentEpic ? (
                          <span className="truncate font-normal text-[#2A262C]">{selectedParentEpic.title}</span>
                        ) : (
                          <span className="text-[#69666D] truncate font-normal">Select epic</span>
                        )}
                        <ChevronDown size={14} className={`ml-auto text-[#69666D] transition-transform ${isParentEpicOpen ? 'rotate-180' : ''}`} />
                      </button>
                      {isParentEpicOpen && (
                        <div className="absolute top-full left-0 w-full mt-1.5 bg-white border border-[#E3E8F3] rounded-[6px] shadow-2xl z-[2200] max-h-48 overflow-y-auto custom-scrollbar py-1">
                          <button
                            type="button"
                            onClick={() => { setFormData({ ...formData, parentId: null }); setIsParentEpicOpen(false); }}
                            className="w-full text-left px-3.5 py-1.5 text-xs text-[#69666D] hover:bg-[#F8FAFE] cursor-pointer"
                          >
                            None
                          </button>
                          {filteredEpics.map(e => (
                            <button
                              key={e.id}
                              type="button"
                              onClick={() => { setFormData({ ...formData, parentId: e.id }); setIsParentEpicOpen(false); }}
                              className="w-full text-left px-3.5 py-2 text-sm hover:bg-[#F8FAFE] flex items-center gap-2 cursor-pointer"
                            >
                              <span className="truncate flex-1 font-normal text-[#2A262C]">{e.title}</span>
                              {formData.parentId === e.id && <Check size={14} className="ml-auto text-[#2F4EB8]" />}
                            </button>
                          ))}
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Sprint */}
                  <div className="space-y-1 dropdown-container relative">
                    <label className="text-[13px] font-semibold text-[#2A262C]">Sprint</label>
                    <div className="relative">
                      <button
                        type="button"
                        onClick={(e) => { e.stopPropagation(); toggleDropdown(setIsSprintOpen, isSprintOpen); }}
                        className="w-full px-3.5 py-2 border border-[#E3E8F3] hover:border-[#2F4EB8] rounded-[6px] text-sm text-[#2A262C] flex items-center gap-2 bg-white hover:bg-[#F8FAFE] transition-colors h-10 font-normal cursor-pointer"
                      >
                        <span className={formData.sprintId ? 'text-[#2A262C] font-normal truncate' : 'text-[#69666D] truncate font-normal'}>
                          {sprints.find(s => s.id === Number(formData.sprintId))?.name || 'Select sprint'}
                        </span>
                        <ChevronDown size={14} className={`ml-auto text-[#69666D] transition-transform ${isSprintOpen ? 'rotate-180' : ''}`} />
                      </button>
                      {isSprintOpen && (
                        <div className="absolute top-full left-0 w-full mt-1.5 bg-white border border-[#E3E8F3] rounded-[6px] shadow-2xl z-[2200] max-h-48 overflow-y-auto custom-scrollbar py-1">
                          <button
                            type="button"
                            onClick={() => { setFormData({ ...formData, sprintId: '' }); setIsSprintOpen(false); }}
                            className="w-full text-left px-3.5 py-1.5 text-xs text-[#69666D] hover:bg-[#F8FAFE] cursor-pointer"
                          >
                            No Sprint
                          </button>
                          {sprints.map(s => (
                            <button
                              key={s.id}
                              type="button"
                              onClick={() => { setFormData({ ...formData, sprintId: String(s.id) }); setIsSprintOpen(false); }}
                              className="w-full text-left px-3.5 py-2 text-sm hover:bg-[#F8FAFE] flex items-center justify-between cursor-pointer"
                            >
                              <span className="font-normal text-[#2A262C]">{s.name}</span>
                              {formData.sprintId === String(s.id) && <Check size={14} className="text-[#2F4EB8]" />}
                            </button>
                          ))}
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              )}

              {/* Labels */}
              <div className="space-y-1 dropdown-container relative">
                <label className="text-[13px] font-semibold text-[#2A262C]">Labels</label>
                <div className="relative">
                  <button
                    type="button"
                    onClick={(e) => { e.stopPropagation(); toggleDropdown(setIsLabelsOpen, isLabelsOpen); }}
                    className="w-full px-3 py-1.5 border border-[#E3E8F3] hover:border-[#2F4EB8] rounded-[6px] text-sm text-[#2A262C] flex items-center gap-2 bg-white hover:bg-[#F8FAFE] transition-colors min-h-[40px] cursor-pointer"
                  >
                    {formData.labels ? (
                      <div className="flex flex-wrap gap-1.5">
                        {formData.labels.split(',').map(l => l.trim()).filter(Boolean).map(l => (
                          <span
                            key={l}
                            className="px-2.5 py-0.5 bg-[#EFF3FD] text-[#2F4EB8] text-xs rounded-[4px] font-medium flex items-center gap-1.5 border border-[#E3E8F3]"
                          >
                            {l}
                            <span
                              onClick={(e) => {
                                e.stopPropagation();
                                const current = formData.labels ? formData.labels.split(',').map(tag => tag.trim()).filter(Boolean) : [];
                                const updated = current.filter(tag => tag !== l);
                                setFormData({ ...formData, labels: updated.join(', ') });
                              }}
                              className="cursor-pointer text-[#69666D] hover:text-[#B42318] font-bold ml-0.5 text-xs"
                            >
                              &times;
                            </span>
                          </span>
                        ))}
                      </div>
                    ) : (
                      <span className="text-[#69666D] font-normal text-sm">Select or create labels</span>
                    )}
                  </button>
                  {isLabelsOpen && (
                    <div className="absolute top-full left-0 w-full mt-1.5 bg-white border border-[#E3E8F3] rounded-[6px] shadow-2xl z-[2200] flex flex-col p-2">
                      <input
                        autoFocus
                        type="text"
                        placeholder="Find or type label..."
                        className="w-full px-3 py-1.5 text-sm border border-[#E3E8F3] rounded-[4px] outline-none focus:border-[#2F4EB8] mb-2 font-normal text-[#2A262C]"
                        value={labelsSearchTerm}
                        onChange={e => setLabelsSearchTerm(e.target.value)}
                        onClick={e => e.stopPropagation()}
                        onKeyDown={e => {
                          if (e.key === 'Enter' && labelsSearchTerm.trim()) {
                            e.preventDefault();
                            const current = formData.labels ? formData.labels.split(',').map(l => l.trim()).filter(Boolean) : [];
                            if (!current.includes(labelsSearchTerm.trim())) {
                              setFormData({ ...formData, labels: [...current, labelsSearchTerm.trim()].join(', ') });
                            }
                            setLabelsSearchTerm('');
                          }
                        }}
                      />
                      <div className="max-h-40 overflow-y-auto custom-scrollbar space-y-1">
                        {['payments', 'checkout', 'upi', 'frontend', 'backend'].map(labelName => {
                          const current = formData.labels ? formData.labels.split(',').map(l => l.trim()).filter(Boolean) : [];
                          const isSelected = current.includes(labelName);
                          return (
                            <button
                              key={labelName}
                              type="button"
                              onClick={() => {
                                if (isSelected) {
                                  setFormData({ ...formData, labels: current.filter(l => l !== labelName).join(', ') });
                                } else {
                                  setFormData({ ...formData, labels: [...current, labelName].join(', ') });
                                }
                              }}
                              className="w-full text-left px-2.5 py-1.5 text-xs hover:bg-[#F8FAFE] rounded-[4px] flex items-center justify-between cursor-pointer font-normal text-[#2A262C]"
                            >
                              <span>{labelName}</span>
                              {isSelected && <Check size={13} className="text-[#2F4EB8]" />}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  )}
                </div>
              </div>

              {/* Story points & Original estimate Row */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 sm:gap-3.5">
                <div className="space-y-1">
                  <label className="text-[13px] font-semibold text-[#2A262C]">Story points</label>
                  <input
                    type="number"
                    min="0"
                    className="w-full px-3.5 py-2 border border-[#E3E8F3] hover:border-[#2F4EB8] focus:border-[#2F4EB8] focus:ring-1 focus:ring-[#2F4EB8]/20 rounded-[6px] text-sm text-[#2A262C] outline-none transition-colors h-10 font-normal bg-white"
                    value={formData.storyPoints === null || formData.storyPoints === undefined || (formData.storyPoints as any) === '' ? '' : formData.storyPoints}
                    onChange={e => {
                      const val = e.target.value;
                      setFormData({ ...formData, storyPoints: val === '' ? '' as any : parseInt(val) || 0 });
                    }}
                    placeholder="e.g. 8"
                  />
                </div>

                <div className="space-y-1">
                  <label className="text-[13px] font-semibold text-[#2A262C]">Original estimate</label>
                  <input
                    type="text"
                    className="w-full px-3.5 py-2 border border-[#E3E8F3] hover:border-[#2F4EB8] focus:border-[#2F4EB8] focus:ring-1 focus:ring-[#2F4EB8]/20 rounded-[6px] text-sm text-[#2A262C] outline-none transition-colors h-10 font-normal placeholder:text-[#69666D] bg-white"
                    value={formData.originalEstimate}
                    onChange={e => setFormData({ ...formData, originalEstimate: e.target.value })}
                    placeholder="e.g. 2d 4h"
                  />
                </div>
              </div>

              {/* Start date & Due date Row */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 sm:gap-3.5">
                <div className="space-y-1">
                  <label className="text-[13px] font-semibold text-[#2A262C]">
                    Start date <span className="text-[#B42318] ml-0.5">*</span>
                  </label>
                  <div
                    className="relative cursor-pointer group"
                    onClick={() => openDatePicker(startDateRef)}
                  >
                    <input
                      ref={startDateRef}
                      type="date"
                      min={todayStr}
                      className="absolute inset-0 opacity-0 w-full h-full cursor-pointer z-10 [&::-webkit-calendar-picker-indicator]:absolute [&::-webkit-calendar-picker-indicator]:inset-0 [&::-webkit-calendar-picker-indicator]:w-full [&::-webkit-calendar-picker-indicator]:h-full [&::-webkit-calendar-picker-indicator]:opacity-0 [&::-webkit-calendar-picker-indicator]:cursor-pointer"
                      value={formData.startDate}
                      onChange={e => {
                        const newStart = e.target.value;
                        setFormData(prev => ({
                          ...prev,
                          startDate: newStart,
                          dueDate: prev.dueDate && prev.dueDate < newStart ? newStart : prev.dueDate
                        }));
                      }}
                      onClick={(e) => {
                        try {
                          e.currentTarget.showPicker?.();
                        } catch (err) { }
                      }}
                    />
                    <div className="w-full px-3.5 py-2 border border-[#E3E8F3] group-hover:border-[#2F4EB8] focus-within:border-[#2F4EB8] rounded-[6px] text-sm text-[#2A262C] flex items-center justify-between bg-white h-10 font-normal transition-colors">
                      <span className={formData.startDate ? 'text-[#2A262C]' : 'text-[#69666D]'}>
                        {formData.startDate ? formatDateDisplay(formData.startDate) : 'Select date'}
                      </span>
                      <div className="flex items-center gap-1.5">
                        {formData.startDate && (
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              setFormData(prev => ({ ...prev, startDate: '' }));
                            }}
                            className="p-0.5 hover:bg-[#F8FAFE] rounded text-[#69666D] hover:text-[#2A262C] z-20 cursor-pointer transition-colors"
                            title="Clear start date"
                          >
                            <X size={14} />
                          </button>
                        )}
                        <Calendar size={15} className="text-[#69666D] pointer-events-none" />
                      </div>
                    </div>
                  </div>
                </div>

                <div className="space-y-1">
                  <label className="text-[13px] font-semibold text-[#2A262C]">
                    Due date <span className="text-[#B42318] ml-0.5">*</span>
                  </label>
                  <div
                    className="relative cursor-pointer group"
                    onClick={() => openDatePicker(dueDateRef)}
                  >
                    <input
                      ref={dueDateRef}
                      type="date"
                      min={formData.startDate || todayStr}
                      className="absolute inset-0 opacity-0 w-full h-full cursor-pointer z-10 [&::-webkit-calendar-picker-indicator]:absolute [&::-webkit-calendar-picker-indicator]:inset-0 [&::-webkit-calendar-picker-indicator]:w-full [&::-webkit-calendar-picker-indicator]:h-full [&::-webkit-calendar-picker-indicator]:opacity-0 [&::-webkit-calendar-picker-indicator]:cursor-pointer"
                      value={formData.dueDate}
                      onChange={e => setFormData({ ...formData, dueDate: e.target.value })}
                      onClick={(e) => {
                        try {
                          e.currentTarget.showPicker?.();
                        } catch (err) { }
                      }}
                    />
                    <div className="w-full px-3.5 py-2 border border-[#E3E8F3] group-hover:border-[#2F4EB8] focus-within:border-[#2F4EB8] rounded-[6px] text-sm text-[#2A262C] flex items-center justify-between bg-white h-10 font-normal transition-colors">
                      <span className={formData.dueDate ? 'text-[#2A262C]' : 'text-[#69666D]'}>
                        {formData.dueDate ? formatDateDisplay(formData.dueDate) : 'Select date'}
                      </span>
                      <div className="flex items-center gap-1.5">
                        {formData.dueDate && (
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              setFormData(prev => ({ ...prev, dueDate: '' }));
                            }}
                            className="p-0.5 hover:bg-[#F8FAFE] rounded text-[#69666D] hover:text-[#2A262C] z-20 cursor-pointer transition-colors"
                            title="Clear due date"
                          >
                            <X size={14} />
                          </button>
                        )}
                        <Calendar size={15} className="text-[#69666D] pointer-events-none" />
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            </div>
        </div>
      </form>

      {/* Footer */}
      <div className="px-[16px] sm:px-7 py-[12px] sm:py-3 border-t border-[#E3E8F3] flex flex-col sm:flex-row sm:items-center sm:justify-between shrink-0 bg-white gap-[10px] sm:gap-4">
        <p className="text-[12px] font-normal text-[#69666D] m-0">
          {formData.issueType?.toUpperCase() === 'BUG'
            ? 'Bugs are created directly and do not require PM approval.'
            : (authUser?.role === 'MANAGER' || authUser?.role === 'ADMIN' || currentUser?.role === 'MANAGER' || currentUser?.role === 'ADMIN'
              ? 'Tasks are created directly to the backlog or board.'
              : 'Tasks you create go to PM approval before they reach the backlog.')}
        </p>
        <div className="grid grid-cols-2 sm:flex items-center gap-[10px] sm:gap-3 w-full sm:w-auto shrink-0">
          <button
            type="button"
            onClick={onClose}
            className="px-4 sm:px-5 py-2 text-[13px] font-semibold text-[#2F4EB8] hover:text-[#233D96] hover:bg-[#F8FAFE] rounded-[5px] border border-[#E3E8F3] transition-colors cursor-pointer shadow-2xs flex items-center justify-center"
          >
            Cancel
          </button>
          <button
            type="submit"
            form="create-issue-form"
            disabled={loading || !formData.title.trim()}
            className="px-4 sm:px-5 py-2 sm:py-2.5 bg-[#2F4EB8] hover:bg-[#233D96] text-white text-[13px] font-semibold rounded-[5px] transition-all shadow-xs disabled:opacity-50 flex items-center justify-center gap-1.5 cursor-pointer active:scale-98 whitespace-nowrap shrink-0"
          >
            {loading ? 'Creating...' : '+ Create task'}
          </button>
        </div>
      </div>
      </div>
    </div >
      <input
        type="file"
        ref={fileInputRef}
        className="hidden"
        accept="image/png, image/jpeg, image/jpg, image/gif, image/webp, application/pdf, .doc, .docx, .xls, .xlsx, .txt, .zip"
        multiple
        onChange={async (e) => {
          const files = e.target.files;
          if (files && files.length > 0) {
            addNotification('Info', `Uploading ${files.length} file(s)...`, 'info');
            try {
              const fileList = Array.from(files);
              const uploadedUrls: string[] = [];
              for (const f of fileList) {
                const res = await uploadFileToS3(f, 'attachments');
                uploadedUrls.push(`${res.fileUrl}#${encodeURIComponent(f.name)}`);
              }
              setFormData(prev => ({ ...prev, attachments: [...prev.attachments, ...uploadedUrls] }));
              addNotification('Success', 'File uploaded successfully.', 'success');
            } catch (err: any) {
              console.error('Failed to upload file(s):', err);
              addNotification('Error', 'Failed to upload attachment.', 'error');
            }
          }
          e.target.value = '';
        }}
      />

  {/* Lightbox Preview */ }
  {
    previewUrl && (
      <div
        className="fixed inset-0 bg-black/90 z-[3000] flex items-center justify-center p-4 sm:p-10 backdrop-blur-sm animate-in fade-in duration-200"
        onClick={() => setPreviewUrl(null)}
      >
        <button
          type="button"
          className="absolute top-4 right-4 sm:top-6 sm:right-6 text-white/70 hover:text-white transition-colors animate-in fade-in"
          onClick={() => setPreviewUrl(null)}
        >
          <X size={32} strokeWidth={3} />
        </button>

        <div className="max-w-5xl max-h-full flex flex-col items-center gap-6" onClick={e => e.stopPropagation()}>
          {isImageUrl(previewUrl) ? (
            <img
              src={cleanUrl(previewUrl)}
              alt="Attachment Preview"
              className="max-w-full max-h-[70vh] rounded shadow-2xl object-contain border-4 border-white/10"
            />
          ) : (
            <div className="bg-white/10 backdrop-blur-md p-6 sm:p-16 rounded-[4px] border border-white/10 flex flex-col items-center gap-6 text-white w-full sm:w-auto sm:min-w-[320px]">
              <div className="w-16 h-16 rounded-full bg-white/10 flex items-center justify-center text-white">
                <Paperclip size={32} />
              </div>
              <div className="text-center">
                <h3 className="text-lg font-bold">{getAttachmentName(previewUrl)}</h3>
                <p className="text-white/60 text-xs mt-1">Preview not available for this file type</p>
              </div>
            </div>
          )}
          <div className="flex items-center gap-4 flex-wrap justify-center">
            <p className="text-white font-medium text-lg bg-black/50 px-4 py-2 rounded-full border border-white/10">
              {getAttachmentName(previewUrl)}
            </p>
            <a
              href={getStorageDownloadUrl(previewUrl, getAttachmentName(previewUrl))}
              download={getAttachmentName(previewUrl)}
              className="flex items-center gap-2 px-4 py-2 bg-[#1F6FEB] text-white rounded-[5px] font-bold hover:bg-[#0047B3] transition-colors shadow-lg"
            >
              <Download size={16} />
              Download
            </a>
            <a
              href={getStorageViewUrl(previewUrl)}
              target="_blank"
              rel="noreferrer"
              className="flex items-center gap-2 px-4 py-2 bg-white/20 text-white rounded-[5px] font-bold hover:bg-white/30 transition-colors shadow-lg border border-white/20"
            >
              <ExternalLink size={16} />
              View
            </a>
            <button
              type="button"
              className="flex items-center gap-2 px-4 py-2 bg-[#DE350B] text-white rounded-[5px] font-bold hover:bg-[#BF2600] transition-colors shadow-lg"
              onClick={() => {
                const toDelete = previewUrl;
                setFormData(prev => ({ ...prev, attachments: prev.attachments.filter(a => a !== toDelete) }));
                if (toDelete) {
                  deleteFileFromS3(toDelete);
                }
                setPreviewUrl(null);
                addNotification('Info', 'Attachment deleted', 'info');
              }}
            >
              <Trash2 size={16} />
              Delete
            </button>
          </div>
        </div>
      </div>
    )
  }
    </>
  );
};

export default CreateIssueModal;
