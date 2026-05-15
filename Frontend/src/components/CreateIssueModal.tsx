import React, { useState, useEffect, useRef } from 'react';
import { X, Zap, ChevronDown, Users, Search, Check, Plus, List, ListOrdered, Smile } from 'lucide-react';
import api from '../services/api';
import type { User as UserType, Sprint, Task } from '../types';
import { useNotifications } from '../context/NotificationContext';
import DOMPurify from 'dompurify';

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
  const [loading, setLoading] = useState(false);
  const editorRef = useRef<HTMLDivElement>(null);

  const [users, setUsers] = useState<UserType[]>([]);
  const [sprints, setSprints] = useState<Sprint[]>([]);
  const [epics, setEpics] = useState<Task[]>([]);
  const [projects, setProjects] = useState<any[]>([]);
  const [isFetchingProjects, setIsFetchingProjects] = useState(false);
  const [activeProjectId, setActiveProjectId] = useState<number | undefined>(projectId);
  const [isProjectOpen, setIsProjectOpen] = useState(false);
  const [isAssigneeOpen, setIsAssigneeOpen] = useState(false);
  const [isPriorityOpen, setIsPriorityOpen] = useState(false);
  const [isEpicTypeOpen, setIsEpicTypeOpen] = useState(false);
  const [isParentEpicOpen, setIsParentEpicOpen] = useState(false);
  const [isLabelsOpen, setIsLabelsOpen] = useState(false);
  const [isEpicColorOpen, setIsEpicColorOpen] = useState(false);
  const [isEmojiOpen, setIsEmojiOpen] = useState(false);
  const [isSprintOpen, setIsSprintOpen] = useState(false);
  const [isReporterOpen, setIsReporterOpen] = useState(false);


  const closeAllDropdowns = () => {
    setIsProjectOpen(false);
    setIsAssigneeOpen(false);
    setIsPriorityOpen(false);
    setIsEpicTypeOpen(false);
    setIsParentEpicOpen(false);
    setIsLabelsOpen(false);
    setIsEpicColorOpen(false);
    setIsEmojiOpen(false);
    setIsSprintOpen(false);
    setIsReporterOpen(false);
  };

  const toggleDropdown = (setter: React.Dispatch<React.SetStateAction<boolean>>, current: boolean) => {
    if (!current) closeAllDropdowns();
    setter(!current);
  };

  const currentUser = JSON.parse(sessionStorage.getItem('user') || '{}');

  const [searchTerm, setSearchTerm] = useState('');

  const [formData, setFormData] = useState({
    title: '',
    description: '',
    issueType: initialIssueType || 'TASK',
    priority: 'LOW',
    assigneeId: '',
    sprintId: initialSprintId || '',
    storyPoints: 0,
    dueDate: '',
    labels: '',
    attachments: [] as string[],
    status: initialStatus || 'Todo',
    columnId: initialColumnId || null,
    parentId: initialParentId || null,
    reporterId: currentUser.id || '',
    epicColor: '#6554C0',
    epicType: 'Standard',
    startDate: ''
  });

  const currentProject = projects.find(p => p.id === Number(activeProjectId));
  const isKanban = (currentProject?.projectType || currentProject?.type || '').toUpperCase().trim() === 'KANBAN';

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
          case 'OL':
            let i = 1;
            Array.from(el.childNodes).forEach(child => {
              if ((child as HTMLElement).tagName === 'LI') {
                md += `\n${i++}. `;
                Array.from(child.childNodes).forEach(processNode);
              }
            });
            md += '\n';
            break;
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
    if (editorRef.current && htmlToMd(editorRef.current.innerHTML) !== formData.description) {
      editorRef.current.innerHTML = mdToHtml(formData.description);
    }
  }, [formData.description]);

  useEffect(() => {
    if (isOpen) {
      fetchUsers(); // Always fetch users immediately
      
      if (projectId) {
        setActiveProjectId(projectId);
        fetchData(projectId);
      } else {
        fetchAllProjectsAndDefault();
      }

      setFormData(prev => ({
        ...prev,
        sprintId: initialSprintId || '',
        status: initialStatus || prev.status,
        columnId: initialColumnId || prev.columnId,
        issueType: initialIssueType || prev.issueType,
        parentId: initialParentId || prev.parentId
      }));
    }
  }, [isOpen, initialSprintId, initialStatus, initialColumnId, initialIssueType, initialParentId, projectId]);

  const fetchUsers = async () => {
    try {
      const res = await api.get('/auth/users');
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

  const fetchData = async (pid: number) => {
    try {
      const [sprintsRes, epicsRes] = await Promise.all([
        api.get(`/projects/${pid}/sprints`),
        api.get(`/tasks?projectId=${pid}&issueType=EPIC`)
      ]);
      setSprints(sprintsRes.data);
      setEpics(epicsRes.data || []);

      // If we don't have projects yet (e.g. from projectId prop), fetch them
      if (projects.length === 0) {
        const projectsRes = await api.get('/projects');
        setProjects(projectsRes.data);
      }
    } catch (err) { console.error(err); }
  };

  const handleProjectChange = (pid: number) => {
    setActiveProjectId(pid);
    setIsProjectOpen(false);
    fetchData(pid);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!formData.title.trim() || !activeProjectId) return;

    setLoading(true);
    try {
      const res = await api.post('/tasks', {
        task: {
          title: formData.title,
          description: formData.description,
          issueType: formData.issueType,
          priority: formData.priority,
          storyPoints: formData.storyPoints,
          tags: formData.labels.split(',').map(s => s.trim()).filter(s => s),
          attachments: formData.attachments,
          status: formData.status || 'Todo',
          columnId: formData.columnId,
          environment: isKanban ? 'BOARD' : (formData.sprintId ? 'SPRINT' : 'BACKLOG'),
          epicColor: formData.epicColor,
          startDate: formData.startDate || null,
          dueDate: formData.dueDate || null
        },
        projectId: activeProjectId,
        assigneeId: formData.assigneeId ? Number(formData.assigneeId) : null,
        reporterId: formData.reporterId ? Number(formData.reporterId) : null,
        sprintId: formData.sprintId ? Number(formData.sprintId) : null,
        parentId: formData.parentId ? Number(formData.parentId) : null
      });
      addNotification('Success', `${formData.issueType === 'EPIC' ? 'Epic' : 'Task'} created`, 'success');
      onSuccess(res.data, false);
      onClose();

      setFormData({
        title: '',
        description: '',
        issueType: 'TASK',
        priority: 'LOW',
        assigneeId: '',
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
        startDate: ''
      });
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

      const closeAll = () => {
        setIsProjectOpen(false);
        setIsAssigneeOpen(false);
        setIsPriorityOpen(false);
        setIsEpicTypeOpen(false);
        setIsParentEpicOpen(false);
        setIsLabelsOpen(false);
        setIsEpicColorOpen(false);
        setIsEmojiOpen(false);
        setIsSprintOpen(false);
        setIsReporterOpen(false);
      };

      if (modalRef.current && !modalRef.current.contains(target)) return;

      if (!(target as HTMLElement).closest('.dropdown-container')) {
        closeAll();
      }
    };

    if (isOpen) {
      document.addEventListener('mousedown', handleClickOutside);
    }
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, [isOpen]);

  if (!isOpen) return null;

  const filteredEpics = epics.filter(e => e.title.toLowerCase().includes(searchTerm.toLowerCase()));
  const selectedParentEpic = epics.find(e => e.id === Number(formData.parentId));
  const activeProject = projects.find(p => p.id === activeProjectId);

  return (
    <div className="fixed inset-0 bg-[#091E42]/50 z-[2000] flex items-center justify-center p-4">
      <div className="bg-white w-full max-w-2xl rounded-[3px] shadow-2xl overflow-hidden flex flex-col font-sans max-h-[90vh]" ref={modalRef}>
        {/* Header */}
        <div className="px-6 py-4 border-b border-[#DFE1E6] flex items-center justify-between bg-white shrink-0">
          <h2 className="text-[20px] font-semibold text-[#172B4D]">Create task</h2>
          <div className="flex items-center gap-4 text-[#42526E]">
            <button type="button" onClick={onClose} className="hover:bg-[#F4F5F7] p-1 rounded transition-colors"><X size={20} /></button>
          </div>
        </div>

        {/* Body */}
        <form id="create-issue-form" onSubmit={handleSubmit} className="flex-1 overflow-y-auto p-6 space-y-6 custom-scrollbar bg-white">
          <div className="space-y-1 dropdown-container relative">
            <label className="text-[12px] font-bold text-[#44546F]">Project <span className="text-[#DE350B]">*</span></label>
            <div className="relative">
              <button
                type="button"
                onClick={(e) => { e.stopPropagation(); toggleDropdown(setIsProjectOpen, isProjectOpen); }}
                className="w-full p-2 border-2 border-[#DFE1E6] rounded-[3px] bg-[#F4F5F7] text-sm text-[#172B4D] font-medium flex items-center gap-2 hover:bg-[#EBECF0] transition-colors h-10"
              >
                <div className="w-5 h-5 bg-[#0052CC] rounded-[2px] flex items-center justify-center shrink-0 shadow-sm">
                  <Zap size={12} className="text-white" fill="white" />
                </div>
                {activeProject?.name || (isFetchingProjects ? 'Loading project...' : 'No projects assigned')}
                <ChevronDown size={14} className={`ml-auto text-[#42526E] transition-transform ${isProjectOpen ? 'rotate-180' : ''}`} />
              </button>

              {isProjectOpen && (
                <div className="absolute top-full left-0 w-full mt-1 bg-white border border-[#DFE1E6] rounded-[3px] shadow-xl z-[2100] max-h-48 overflow-y-auto custom-scrollbar animate-in fade-in slide-in-from-top-1 duration-200">
                  {projects.length > 0 ? projects.map(p => (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => handleProjectChange(p.id)}
                      className={`w-full text-left px-3 py-2 text-sm hover:bg-[#F4F5F7] transition-colors flex items-center gap-2 ${p.id === activeProjectId ? 'bg-[#E9F2FF] text-[#0052CC] font-bold' : 'text-[#172B4D]'}`}
                    >
                      <div className="w-4 h-4 bg-[#0052CC] rounded-[1px] flex items-center justify-center shrink-0">
                        <Zap size={10} className="text-white" fill="white" />
                      </div>
                      {p.name}
                    </button>
                  )) : (
                    <div className="px-3 py-3 text-sm text-[#5E6C84] text-center italic">
                      No projects available
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>

          <div className="space-y-1">
            <label className="text-[12px] font-bold text-[#44546F]">{formData.issueType === 'EPIC' ? 'Epic name' : 'Summary'} <span className="text-[#DE350B]">*</span></label>
            <input
              autoFocus
              required
              placeholder={formData.issueType === 'EPIC' ? 'Enter epic name' : 'What needs to be done?'}
              className="w-full p-2.5 border-2 border-[#DFE1E6] hover:bg-[#F4F5F7] focus:bg-white focus:border-[#4C9AFF] rounded-[3px] text-sm text-[#172B4D] outline-none transition-all"
              value={formData.title}
              onChange={e => setFormData({ ...formData, title: e.target.value })}
            />
          </div>

          {/* Description Section */}
          <div className="space-y-6">
            <div className="space-y-1">
              <label className="text-[12px] font-bold text-[#44546F]">Description</label>
              <div className="border-2 border-[#DFE1E6] rounded-[3px] bg-white overflow-hidden focus-within:border-[#388BFF] transition-all relative">
                <div className="flex items-center justify-between p-1 border-b border-[#DFE1E6] bg-white">
                  <div className="flex items-center gap-1">
                    <button type="button" onMouseDown={(e) => { e.preventDefault(); handleCommand('bold'); }} className="p-1.5 hover:bg-[#F4F5F7] rounded text-[#44546F] font-bold w-8 h-8 flex items-center justify-center">B</button>
                    <button type="button" onMouseDown={(e) => { e.preventDefault(); handleCommand('italic'); }} className="p-1.5 hover:bg-[#F4F5F7] rounded text-[#44546F] italic w-8 h-8 flex items-center justify-center font-serif">I</button>
                    <div className="w-px h-4 bg-[#DFE1E6] mx-1" />
                    <button type="button" onMouseDown={(e) => { e.preventDefault(); handleCommand('insertUnorderedList'); }} className="p-1.5 hover:bg-[#F4F5F7] rounded text-[#44546F] flex items-center justify-center w-8 h-8" title="Bullet list"><List size={16} /></button>
                    <button type="button" onMouseDown={(e) => { e.preventDefault(); handleCommand('insertOrderedList'); }} className="p-1.5 hover:bg-[#F4F5F7] rounded text-[#44546F] flex items-center justify-center w-8 h-8" title="Numbered list"><ListOrdered size={16} /></button>
                    <div className="w-px h-4 bg-[#DFE1E6] mx-1" />
                    <div className="relative dropdown-container">
                      <button type="button" onClick={(e) => { e.stopPropagation(); toggleDropdown(setIsEmojiOpen, isEmojiOpen); }} className={`p-1.5 hover:bg-[#F4F5F7] rounded text-[16px] flex items-center justify-center w-8 h-8 transition-colors ${isEmojiOpen ? 'bg-[#F4F5F7]' : ''}`} title="Insert emoji"><Smile size={16} className="text-[#44546F]" /></button>
                      {isEmojiOpen && (
                        <div className="absolute top-full left-0 mt-1 bg-white border border-[#DFE1E6] rounded-[3px] shadow-xl z-[2200] p-2 grid grid-cols-5 gap-1 w-48 animate-in fade-in slide-in-from-top-1 duration-200">
                          {['😀', '😂', '😊', '😍', '🤔', '👍', '🔥', '✨', '🚀', '✅', '❌', '📅', '📝', '💡', '📌'].map(emoji => (
                            <button key={emoji} type="button" onClick={() => insertEmoji(emoji)} className="w-8 h-8 flex items-center justify-center hover:bg-[#F4F5F7] rounded transition-colors text-[18px]">{emoji}</button>
                          ))}
                        </div>
                      )}
                    </div>
                  </div>
                </div>
                <div ref={editorRef} contentEditable className="w-full p-4 text-sm text-[#172B4D] min-h-[160px] max-h-[400px] overflow-y-auto bg-white leading-relaxed outline-none prose prose-sm max-w-none" style={{ minHeight: '160px' }} onInput={(e) => setFormData({ ...formData, description: htmlToMd(e.currentTarget.innerHTML) })} />
                {!formData.description && <div className="absolute top-[52px] left-4 text-[#A5ADBA] text-sm pointer-events-none">Add a description...</div>}
              </div>
              <style>{`
                      .prose ul { list-style-type: disc !important; padding-left: 20px !important; margin-top: 8px !important; }
                      .prose ol { list-style-type: decimal !important; padding-left: 20px !important; margin-top: 8px !important; }
                      .prose li { display: list-item !important; margin-bottom: 4px !important; }
                   `}</style>
            </div>

            {formData.issueType === 'EPIC' && (
              <div className="space-y-1 dropdown-container relative">
                <label className="text-[12px] font-bold text-[#44546F]">Epic color</label>
                <div className="relative">
                  <button type="button" onClick={(e) => { e.stopPropagation(); toggleDropdown(setIsEpicColorOpen, isEpicColorOpen); }} className="w-16 h-10 border-2 border-[#DFE1E6] rounded-[3px] flex items-center justify-center gap-2 hover:bg-[#F4F5F7] transition-all"><div className="w-5 h-5 rounded-[2px]" style={{ backgroundColor: formData.epicColor }} /><ChevronDown size={12} className="text-[#42526E]" /></button>
                  {isEpicColorOpen && (
                    <div className="absolute top-full left-0 mt-1 p-2 bg-white border border-[#DFE1E6] rounded-[3px] shadow-xl z-[2200] grid grid-cols-4 gap-2">
                      {['#6554C0', '#36B37E', '#FF991F', '#E54937', '#0052CC', '#00A3BF', '#7A869A', '#DE350B'].map(c => (
                        <button key={c} type="button" onClick={() => { setFormData({ ...formData, epicColor: c }); setIsEpicColorOpen(false); }} className="w-6 h-6 rounded-[2px] hover:scale-110 transition-transform" style={{ backgroundColor: c }} />
                      ))}
                    </div>
                  )}
                </div>
              </div>
            )}
          </div>

          {/* Attributes Grid */}
          <div className="pt-6 border-t border-[#DFE1E6] grid grid-cols-2 gap-x-8 gap-y-6">
            <div className="space-y-1 dropdown-container relative">
              <label className="text-[12px] font-bold text-[#44546F]">{formData.issueType === 'EPIC' ? 'Epic type' : 'Assignee'}</label>
              {formData.issueType === 'EPIC' ? (
                <div className="relative">
                  <button type="button" onClick={(e) => { e.stopPropagation(); toggleDropdown(setIsEpicTypeOpen, isEpicTypeOpen); }} className="w-full p-2 border-2 border-[#DFE1E6] hover:bg-[#F4F5F7] rounded-[3px] bg-white text-sm text-[#172B4D] font-medium flex items-center gap-2 h-10 transition-all"><div className="w-5 h-5 rounded-[2px] flex items-center justify-center" style={{ backgroundColor: formData.epicColor }}><Zap size={10} fill="white" className="text-white" /></div>{formData.epicType}<ChevronDown size={14} className={`ml-auto text-[#42526E] transition-transform ${isEpicTypeOpen ? 'rotate-180' : ''}`} /></button>
                  {isEpicTypeOpen && (
                    <div className="absolute top-full left-0 w-full mt-1 bg-white border border-[#DFE1E6] rounded-[3px] shadow-xl z-[2100] py-1">
                      {['Standard', 'Strategic', 'Operational'].map(type => (
                        <button key={type} type="button" onClick={() => { setFormData({ ...formData, epicType: type }); setIsEpicTypeOpen(false); }} className="w-full text-left px-3 py-2 text-sm hover:bg-[#F4F5F7] flex items-center gap-2"><div className="w-5 h-5 rounded-[2px] flex items-center justify-center" style={{ backgroundColor: formData.epicColor }}><Zap size={10} fill="white" className="text-white" /></div>{type}{formData.epicType === type && <Check size={14} className="ml-auto text-[#0052CC]" />}</button>
                      ))}
                    </div>
                  )}
                </div>
              ) : (
                <div className="relative">
                  <button type="button" onClick={(e) => { e.stopPropagation(); toggleDropdown(setIsAssigneeOpen, isAssigneeOpen); }} className="w-full p-2 border-2 border-[#DFE1E6] hover:bg-[#F4F5F7] rounded-[3px] text-sm text-[#172B4D] flex items-center gap-2 bg-white transition-all h-10">{formData.assigneeId ? (<div className="w-5 h-5 rounded-full bg-[#00A3BF] flex items-center justify-center text-white text-[9px] font-bold shrink-0">{users.find(u => u.id === Number(formData.assigneeId))?.name.charAt(0)}</div>) : (<Users size={14} className="text-[#5E6C84]" />)}<span className="font-medium">{users.find(u => u.id === Number(formData.assigneeId))?.name || 'Unassigned'}</span><ChevronDown size={14} className={`ml-auto text-[#42526E] transition-transform ${isAssigneeOpen ? 'rotate-180' : ''}`} /></button>
                  {isAssigneeOpen && (
                    <div className="absolute top-full left-0 w-full mt-1 bg-white border border-[#DFE1E6] rounded-[3px] shadow-2xl z-[2100] max-h-48 overflow-y-auto custom-scrollbar">
                      <button type="button" onClick={() => { setFormData({ ...formData, assigneeId: '' }); setIsAssigneeOpen(false); }} className="w-full text-left px-3 py-2 text-sm hover:bg-[#F4F5F7]">Unassigned</button>
                      {users.map(u => (
                        <button key={u.id} type="button" onClick={() => { setFormData({ ...formData, assigneeId: String(u.id) }); setIsAssigneeOpen(false); }} className="w-full text-left px-3 py-2 text-sm hover:bg-[#F4F5F7] flex items-center gap-2"><div className="w-5 h-5 rounded-full bg-[#00A3BF] flex items-center justify-center text-white text-[9px] font-bold">{u.name.charAt(0)}</div>{u.name}{formData.assigneeId === String(u.id) && <Check size={14} className="ml-auto text-[#0052CC]" />}</button>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>

            <div className="space-y-1 dropdown-container relative">
              <label className="text-[12px] font-bold text-[#44546F]">Priority</label>
              <div className="relative">
                <button type="button" onClick={(e) => { e.stopPropagation(); toggleDropdown(setIsPriorityOpen, isPriorityOpen); }} className="w-full p-2 border-2 border-[#DFE1E6] hover:bg-[#F4F5F7] rounded-[3px] text-sm text-[#172B4D] flex items-center gap-2 bg-white transition-all h-10"><div className={`w-2 h-2 rounded-full ${formData.priority === 'HIGH' ? 'bg-[#DE350B]' : formData.priority === 'MEDIUM' ? 'bg-[#FF991F]' : 'bg-[#00875A]'}`} /><span className="font-medium">{formData.priority}</span><ChevronDown size={14} className={`ml-auto text-[#42526E] transition-transform ${isPriorityOpen ? 'rotate-180' : ''}`} /></button>
                {isPriorityOpen && (
                  <div className="absolute top-full left-0 w-full mt-1 bg-white border border-[#DFE1E6] rounded-[3px] shadow-2xl z-[2100] py-1">
                    {['HIGH', 'MEDIUM', 'LOW'].map(p => (
                      <button key={p} type="button" onClick={() => { setFormData({ ...formData, priority: p }); setIsPriorityOpen(false); }} className="w-full text-left px-3 py-2 text-sm hover:bg-[#F4F5F7] flex items-center gap-2"><div className={`w-2 h-2 rounded-full ${p === 'HIGH' ? 'bg-[#DE350B]' : p === 'MEDIUM' ? 'bg-[#FF991F]' : p === 'LOW' ? 'bg-[#00875A]' : 'bg-[#00875A]'}`} />{p}{formData.priority === p && <Check size={14} className="ml-auto text-[#0052CC]" />}</button>
                    ))}
                  </div>
                )}
              </div>
            </div>

            <div className="space-y-1 dropdown-container relative">
              <label className="text-[12px] font-bold text-[#44546F]">Reporter <span className="text-[#DE350B]">*</span></label>
              <div className="relative">
                <button 
                  type="button" 
                  disabled={true}
                  className="w-full p-2 border-2 border-[#DFE1E6] bg-[#F4F5F7] rounded-[3px] text-sm text-[#172B4D] flex items-center gap-2 transition-all h-10 cursor-not-allowed opacity-80"
                >{formData.reporterId ? (<div className="w-5 h-5 rounded-full bg-[#6554C0] flex items-center justify-center text-white text-[9px] font-bold shrink-0">{users.find(u => u.id === Number(formData.reporterId))?.name.charAt(0)}</div>) : (<Users size={14} className="text-[#5E6C84]" />)}<span className="font-medium">{users.find(u => u.id === Number(formData.reporterId))?.name || 'Select Reporter'}</span><ChevronDown size={14} className={`ml-auto text-[#42526E] transition-transform ${isReporterOpen ? 'rotate-180' : ''}`} /></button>
                {isReporterOpen && (
                  <div className="absolute top-full left-0 w-full mt-1 bg-white border border-[#DFE1E6] rounded-[3px] shadow-2xl z-[2100] max-h-48 overflow-y-auto custom-scrollbar">
                    {users.map(u => (
                      <button key={u.id} type="button" onClick={() => { setFormData({ ...formData, reporterId: String(u.id) }); setIsReporterOpen(false); }} className="w-full text-left px-3 py-2 text-sm hover:bg-[#F4F5F7] flex items-center gap-2"><div className="w-5 h-5 rounded-full bg-[#6554C0] flex items-center justify-center text-white text-[9px] font-bold">{u.name.charAt(0)}</div>{u.name}{formData.reporterId === String(u.id) && <Check size={14} className="ml-auto text-[#0052CC]" />}</button>
                    ))}
                  </div>
                )}
              </div>
            </div>

            {formData.issueType !== 'EPIC' && (
              <div className="space-y-1 dropdown-container relative">
                <label className="text-[12px] font-bold text-[#44546F]">Epic</label>
                <div className="relative">
                  <button type="button" onClick={(e) => { e.stopPropagation(); toggleDropdown(setIsParentEpicOpen, isParentEpicOpen); setSearchTerm(''); }} className="w-full p-2 border-2 border-[#DFE1E6] hover:bg-[#F4F5F7] rounded-[3px] text-sm text-[#172B4D] flex items-center gap-2 bg-white transition-all h-10 font-medium">
                    {selectedParentEpic ? (<div className="flex items-center gap-2"><div className="w-4 h-4 bg-[#6554C0] rounded-[1px] flex items-center justify-center shrink-0"><Zap size={10} fill="white" className="text-white" /></div><span>{selectedParentEpic.title}</span></div>) : (<span className="text-[#A5ADBA]">Select epic</span>)}
                    <ChevronDown size={14} className={`ml-auto text-[#42526E] transition-transform ${isParentEpicOpen ? 'rotate-180' : ''}`} />
                  </button>
                  {isParentEpicOpen && (
                    <div className="absolute top-full left-0 w-full mt-1 bg-white border border-[#DFE1E6] rounded-[3px] shadow-2xl z-[2100] flex flex-col overflow-hidden">
                      <div className="p-2 border-b border-[#DFE1E6]"><div className="relative"><Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-[#42526E]" /><input autoFocus type="text" placeholder="Search epics..." className="w-full pl-9 pr-3 py-1.5 text-sm border border-[#388BFF] rounded-[3px] outline-none" value={searchTerm} onChange={e => setSearchTerm(e.target.value)} onClick={e => e.stopPropagation()} /></div></div>
                      <div className="max-h-48 overflow-y-auto custom-scrollbar py-1"><button type="button" onClick={() => { setFormData({ ...formData, parentId: null }); setIsParentEpicOpen(false); }} className="w-full text-left px-3 py-2 text-sm hover:bg-[#F4F5F7]">None</button>
                        {filteredEpics.map(e => (
                          <button key={e.id} type="button" onClick={() => { setFormData({ ...formData, parentId: e.id }); setIsParentEpicOpen(false); }} className="w-full text-left px-3 py-2 text-sm hover:bg-[#F4F5F7] flex items-center gap-2"><div className="w-4 h-4 bg-[#6554C0] rounded-[1px] flex items-center justify-center shrink-0"><Zap size={10} fill="white" className="text-white" /></div><span className="truncate">{e.title}</span>{formData.parentId === e.id && <Check size={14} className="ml-auto text-[#0052CC]" />}</button>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              </div>
            )}

            {formData.issueType !== 'EPIC' && (
              <div className="space-y-1 dropdown-container relative">
                <label className="text-[12px] font-bold text-[#44546F]">Sprint</label>
                <div className="relative">
                  <button type="button" onClick={(e) => { e.stopPropagation(); toggleDropdown(setIsSprintOpen, isSprintOpen); }} className="w-full p-2 border-2 border-[#DFE1E6] hover:bg-[#F4F5F7] rounded-[3px] text-sm text-[#172B4D] flex items-center gap-2 bg-white transition-all h-10 font-medium">
                    <span className={formData.sprintId ? 'text-[#172B4D]' : 'text-[#A5ADBA]'}>{sprints.find(s => s.id === Number(formData.sprintId))?.name || 'No Sprint'}</span>
                    <ChevronDown size={14} className={`ml-auto text-[#42526E] transition-transform ${isSprintOpen ? 'rotate-180' : ''}`} />
                  </button>
                  {isSprintOpen && (
                    <div className="absolute top-full left-0 w-full mt-1 bg-white border border-[#DFE1E6] rounded-[3px] shadow-2xl z-[2100] py-1 max-h-48 overflow-y-auto custom-scrollbar">
                      <button type="button" onClick={() => { setFormData({ ...formData, sprintId: '' }); setIsSprintOpen(false); }} className="w-full text-left px-3 py-2 text-sm hover:bg-[#F4F5F7]">No Sprint</button>
                      {sprints.map(s => (
                        <button key={s.id} type="button" onClick={() => { setFormData({ ...formData, sprintId: String(s.id) }); setIsSprintOpen(false); }} className="w-full text-left px-3 py-2 text-sm hover:bg-[#F4F5F7] flex items-center justify-center gap-2 justify-start">{s.name}{formData.sprintId === String(s.id) && <Check size={14} className="ml-auto text-[#0052CC]" />}</button>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            )}

            <div className="space-y-1 dropdown-container relative">
              <label className="text-[12px] font-bold text-[#44546F]">Labels</label>
              <div className="relative">
                <button type="button" onClick={(e) => { e.stopPropagation(); toggleDropdown(setIsLabelsOpen, isLabelsOpen); }} className="w-full p-2 border-2 border-[#DFE1E6] hover:bg-[#F4F5F7] rounded-[3px] text-sm text-[#172B4D] flex items-center gap-2 bg-white transition-all h-10 font-medium">{formData.labels ? (<div className="flex flex-wrap gap-1">{formData.labels.split(',').map(l => (<span key={l} className="px-1.5 py-0.5 bg-[#EBECF0] text-[#44546F] text-[11px] rounded-[3px] font-bold uppercase">{l.trim()}</span>))}</div>) : (<span className="text-[#A5ADBA]">Select or create labels</span>)}<ChevronDown size={14} className={`ml-auto text-[#42526E] transition-transform ${isLabelsOpen ? 'rotate-180' : ''}`} /></button>
                {isLabelsOpen && (
                  <div className="absolute top-full left-0 w-full mt-1 bg-white border border-[#DFE1E6] rounded-[3px] shadow-2xl z-[2100] flex flex-col">
                    <div className="p-2 border-b border-[#DFE1E6]"><input autoFocus type="text" placeholder="Find labels..." className="w-full px-3 py-1.5 text-sm border border-[#388BFF] rounded-[3px] outline-none" value={searchTerm} onChange={e => setSearchTerm(e.target.value)} onClick={e => e.stopPropagation()} onKeyDown={e => { if (e.key === 'Enter' && searchTerm.trim()) { const current = formData.labels ? formData.labels.split(',').map(l => l.trim()) : []; if (!current.includes(searchTerm.trim())) { setFormData({ ...formData, labels: [...current, searchTerm.trim()].join(', ') }); } setSearchTerm(''); } }} /></div>
                    <div className="max-h-48 overflow-y-auto custom-scrollbar py-1">{searchTerm.trim() && !formData.labels.includes(searchTerm.trim()) && (<button type="button" onClick={() => { const current = formData.labels ? formData.labels.split(',').map(l => l.trim()) : []; setFormData({ ...formData, labels: [...current, searchTerm.trim()].join(', ') }); setSearchTerm(''); }} className="w-full text-left px-3 py-2 text-sm hover:bg-[#F4F5F7] flex items-center gap-2 text-[#0052CC]"><Plus size={14} />Create "{searchTerm}"</button>)}<div className="px-3 py-2 text-[11px] font-bold text-[#5E6C84] uppercase">Suggested labels</div><button type="button" onClick={() => { const current = formData.labels ? formData.labels.split(',').map(l => l.trim()) : []; if (!current.includes('frontend')) setFormData({ ...formData, labels: [...current, 'frontend'].join(', ') }); }} className="w-full text-left px-3 py-2 text-sm hover:bg-[#F4F5F7]">frontend</button><button type="button" onClick={() => { const current = formData.labels ? formData.labels.split(',').map(l => l.trim()) : []; if (!current.includes('backend')) setFormData({ ...formData, labels: [...current, 'backend'].join(', ') }); }} className="w-full text-left px-3 py-2 text-sm hover:bg-[#F4F5F7]">backend</button></div>
                  </div>
                )}
              </div>
            </div>

            <div className="space-y-1">
              <label className="text-[12px] font-bold text-[#44546F]">Start date</label>
              <input
                type="date"
                className="w-full p-2 border-2 border-[#DFE1E6] hover:bg-[#F4F5F7] focus:bg-white focus:border-[#4C9AFF] rounded-[3px] text-sm text-[#172B4D] outline-none transition-all h-10"
                value={formData.startDate}
                onChange={e => setFormData({ ...formData, startDate: e.target.value })}
              />
            </div>

            <div className="space-y-1">
              <label className="text-[12px] font-bold text-[#44546F]">Due date</label>
              <input
                type="date"
                className="w-full p-2 border-2 border-[#DFE1E6] hover:bg-[#F4F5F7] focus:bg-white focus:border-[#4C9AFF] rounded-[3px] text-sm text-[#172B4D] outline-none transition-all h-10"
                value={formData.dueDate}
                onChange={e => setFormData({ ...formData, dueDate: e.target.value })}
              />
            </div>
          </div>
        </form>

        {/* Footer */}
        <div className="px-6 py-4 border-t border-[#DFE1E6] flex items-center justify-end shrink-0 bg-white">
          <div className="flex items-center gap-4">
            <button type="button" onClick={onClose} className="text-sm font-bold text-[#0052CC] hover:underline transition-all">Cancel</button>
            <button type="submit" form="create-issue-form" disabled={loading || !formData.title.trim()} className="px-4 py-2 bg-[#0052CC] text-white text-sm font-bold rounded hover:bg-[#003484] disabled:opacity-50 transition-all shadow-sm active:scale-95">{loading ? 'Creating...' : 'Create'}</button>
          </div>
        </div>
      </div>
    </div>
  );
};

export default CreateIssueModal;
