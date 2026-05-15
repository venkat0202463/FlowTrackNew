import React, { useState, useEffect } from 'react';
import {
  X,
  ChevronDown,
  Trash2,
  Paperclip,
  History,
  Bold,
  Italic
} from 'lucide-react';
import api from '../services/api';
import type { User as UserType, Sprint, Task, Comment } from '../types';
import { useNotifications } from '../context/NotificationContext';
import { useAuth } from '../context/AuthContext';
import DOMPurify from 'dompurify';

interface TaskDetailModalProps {
  taskId: number;
  projectId: number;
  isOpen: boolean;
  onClose: () => void;
  onUpdate: (task: Task) => void;
  onDelete: (taskId: number) => void;
}

const TaskDetailModal = ({ taskId, projectId, isOpen, onClose, onUpdate, onDelete }: TaskDetailModalProps) => {
  const { user: authUser } = useAuth();
  const { addNotification } = useNotifications();
  const [loading, setLoading] = useState(true);

  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const fileInputRef = React.useRef<HTMLInputElement>(null);

  const [task, setTask] = useState<Task | null>(null);
  const [users, setUsers] = useState<UserType[]>([]);
  const [sprints, setSprints] = useState<Sprint[]>([]);
  const [epics, setEpics] = useState<Task[]>([]);
  const [boardColumns, setBoardColumns] = useState<{ id: number; name: string }[]>([]);
  const [comments, setComments] = useState<Comment[]>([]);
  const [commentContent, setCommentContent] = useState('');
  const [submittingComment, setSubmittingComment] = useState(false);
  const [descriptionMode, setDescriptionMode] = useState<'view' | 'edit' | 'preview'>('view');
  const descriptionEditorRef = React.useRef<HTMLDivElement>(null);
  const commentEditorRef = React.useRef<HTMLDivElement>(null);

  // Sync editors with state only when necessary (prevents cursor jump)
  useEffect(() => {
    if (descriptionEditorRef.current && descriptionMode === 'edit') {
      const currentHtml = descriptionEditorRef.current.innerHTML;
      if (htmlToMd(currentHtml) !== (task?.description || '')) {
        descriptionEditorRef.current.innerHTML = mdToHtml(task?.description || '');
      }
    }
  }, [task?.description, descriptionMode]);

  useEffect(() => {
    if (commentEditorRef.current) {
      const currentHtml = commentEditorRef.current.innerHTML;
      if (htmlToMd(currentHtml) !== commentContent) {
        commentEditorRef.current.innerHTML = mdToHtml(commentContent);
      }
    }
  }, [commentContent]);

  // Helper to convert Markdown to HTML for the rich editor
  const mdToHtml = (md: string) => {
    if (!md) return '';
    const rawHtml = md
      .replace(/\*\*(.*?)\*\*/g, '<strong>$1</strong>')
      .replace(/_(.*?)_/g, '<em>$1</em>')
      .replace(/\n/g, '<br>');
    return DOMPurify.sanitize(rawHtml);
  };

  // Helper to convert HTML back to Markdown for storage
  const htmlToMd = (html: string) => {
    return html
      .replace(/<strong>(.*?)<\/strong>/g, '**$1**')
      .replace(/<b>(.*?)<\/b>/g, '**$1**')
      .replace(/<em>(.*?)<\/em>/g, '_$1_')
      .replace(/<i>(.*?)<\/i>/g, '_$1_')
      .replace(/<br>/g, '\n')
      .replace(/<div>(.*?)<\/div>/g, '\n$1')
      .replace(/<[^>]*>/g, ''); // Strip any other tags
  };

  const handleCommand = (target: 'description' | 'comment', command: string) => {
    document.execCommand(command, false);
    if (target === 'description' && descriptionEditorRef.current) {
      setTask(prev => prev ? { ...prev, description: htmlToMd(descriptionEditorRef.current!.innerHTML) } : null);
    } else if (target === 'comment' && commentEditorRef.current) {
      setCommentContent(htmlToMd(commentEditorRef.current!.innerHTML));
    }
  };

  const [newTag, setNewTag] = useState('');

  useEffect(() => {
    if (isOpen && taskId) {
      fetchInitialData();
    }
  }, [isOpen, taskId]);

  const fetchInitialData = async () => {
    setLoading(true);
    try {
      const [taskRes, usersRes, sprintsRes, commentsRes, epicsRes, colRes] = await Promise.all([
        api.get(`/tasks/${taskId}`),
        api.get('/auth/users'),
        api.get(`/projects/${projectId}/sprints`),
        api.get(`/comments/task/${taskId}`),
        api.get(`/tasks?projectId=${projectId}&issueType=EPIC`),
        api.get(`/columns?projectId=${projectId}`)
      ]);
      setTask(taskRes.data);
      setUsers(usersRes.data);
      setSprints(sprintsRes.data);
      setComments(commentsRes.data || []);
      setEpics(epicsRes.data || []);
      if (colRes.data?.length > 0) {
        setBoardColumns(colRes.data);
      } else {
        // Fallback defaults
        setBoardColumns([
          { id: 1, name: 'To Do' },
          { id: 2, name: 'In Progress' },
          { id: 3, name: 'Done' },
        ]);
      }
    } catch (err) {
      addNotification('Error', 'Failed to retrieve issue data', 'error');
      onClose();
    } finally {
      setLoading(false);
    }
  };

  const handleUpdate = async (updates: Partial<Task> | any) => {
    if (!task) return;
    try {
      const payload = {
        task: { ...task, ...updates },
        projectId: projectId,
        assigneeId: updates.assigneeId !== undefined ? updates.assigneeId : (task.assignee?.id || null),
        sprintId: updates.sprintId !== undefined ? updates.sprintId : (task.sprint?.id || null),
        parentId: updates.parentId !== undefined ? updates.parentId : (task.parentTask?.id || null)
      };

      // Clean up the task object before sending to avoid circular refs if any
      if (payload.task.subTasks) delete payload.task.subTasks;
      if (payload.task.parentTask) delete payload.task.parentTask;
      if (payload.task.project) delete payload.task.project;
      if (payload.task.assignee) delete payload.task.assignee;
      if (payload.task.sprint) delete payload.task.sprint;

      if (updates.sprintId !== undefined) {
        payload.task.environment = updates.sprintId ? 'SPRINT' : 'BACKLOG';
      }

      const res = await api.put(`/tasks/${taskId}`, payload);
      setTask(res.data);
      onUpdate(res.data);
      addNotification('Success', 'Issue updated', 'success');
    } catch (err) {
      addNotification('Error', 'Failed to update issue', 'error');
    } finally {
      // Logic for finishing update
    }
  };

  const handleDelete = async () => {
    if (!window.confirm('Are you sure you want to delete this issue?')) return;
    try {
      await api.delete(`/tasks/${taskId}`);
      onDelete(taskId);
      addNotification('Deleted', 'Issue removed', 'info');
      onClose();
    } catch (err) {
      addNotification('Error', 'Failed to delete issue', 'error');
    }
  };

  const handleAddTag = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter' && newTag.trim()) {
      e.preventDefault();
      const currentTags = task?.tags || [];
      if (!currentTags.includes(newTag.trim())) {
        const updatedTags = [...currentTags, newTag.trim()];
        handleUpdate({ tags: updatedTags });
      }
      setNewTag('');
    }
  };

  const handleRemoveTag = (tagToRemove: string) => {
    if (!task) return;
    const updatedTags = (task.tags || []).filter(t => t !== tagToRemove);
    handleUpdate({ tags: updatedTags });
  };

  const handleAddComment = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (!commentContent.trim() || !authUser || !taskId) return;

    setSubmittingComment(true);
    try {
      const res = await api.post('/comments', {
        content: commentContent,
        taskId: taskId,
        userId: authUser.id
      });
      setComments([res.data, ...comments]);
      setCommentContent('');
      addNotification('Success', 'Comment added', 'success');
    } catch (err) {
      addNotification('Error', 'Failed to add comment', 'error');
    } finally {
      setSubmittingComment(false);
    }
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 bg-[#091E42]/50 z-[2000] flex items-center justify-center p-4">
      <div className="bg-white w-full max-w-5xl h-[85vh] rounded-[3px] shadow-2xl overflow-hidden flex flex-col font-sans">
        {/* Header */}
        <div className="px-8 py-5 border-b border-[#DFE1E6] flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="flex flex-col">
              <span className="text-xs text-[#5E6C84] font-medium uppercase">FT-{taskId}</span>
              <h2 className="text-xl font-semibold text-[#172B4D]">{task?.title || 'Loading...'}</h2>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <button onClick={handleDelete} className="p-2 hover:bg-[#FFEBE6] text-[#DE350B] rounded-[3px] transition-colors"><Trash2 size={20} /></button>
            <button onClick={onClose} className="p-2 hover:bg-[#F4F5F7] rounded-[3px] text-[#42526E]"><X size={20} /></button>
          </div>
        </div>

        {/* Attachment Preview Lightbox */}
        {previewUrl && (
          <div
            className="fixed inset-0 bg-black/90 z-[3000] flex items-center justify-center p-10 backdrop-blur-sm animate-in fade-in duration-200"
            onClick={() => setPreviewUrl(null)}
          >
            <button
              className="absolute top-6 right-6 text-white/70 hover:text-white transition-colors"
              onClick={() => setPreviewUrl(null)}
            >
              <X size={32} strokeWidth={3} />
            </button>

            <div className="max-w-5xl max-h-full flex flex-col items-center gap-6" onClick={e => e.stopPropagation()}>
              {previewUrl.startsWith('blob:') || previewUrl.match(/\.(jpg|jpeg|png|gif|webp)$/i) ? (
                <img
                  src={previewUrl}
                  alt="Attachment Preview"
                  className="max-w-full max-h-[80vh] rounded shadow-2xl object-contain border-4 border-white/10"
                  onError={(e) => {
                    (e.target as any).src = 'https://via.placeholder.com/800x600?text=Preview+Not+Available';
                  }}
                />
              ) : (
                <div className="bg-white p-20 rounded shadow-2xl flex flex-col items-center gap-6">
                  <Paperclip size={64} className="text-[#0052CC]" />
                  <div className="text-center">
                    <h3 className="text-xl font-bold text-[#172B4D]">File Preview Not Available</h3>
                    <p className="text-[#5E6C84] mt-2">Download the file to view its contents.</p>
                  </div>
                  <a
                    href={previewUrl}
                    download
                    className="px-6 py-2 bg-[#0052CC] text-white rounded font-bold hover:bg-[#003484] transition-colors"
                  >
                    Download File
                  </a>
                </div>
              )}
              <div className="flex items-center gap-4">
                <p className="text-white font-medium text-lg bg-black/50 px-4 py-2 rounded-full border border-white/10">{previewUrl.split('/').pop()}</p>
                <button
                  className="flex items-center gap-2 px-4 py-2 bg-[#DE350B] text-white rounded-[3px] font-bold hover:bg-[#BF2600] transition-colors shadow-lg"
                  onClick={() => {
                    const newAttachments = task?.attachments?.filter(a => a !== previewUrl);
                    handleUpdate({ attachments: newAttachments });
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
        )}

        {loading ? (
          <div className="flex-1 flex items-center justify-center">
            <div className="w-12 h-12 border-4 border-[#0052CC] border-t-transparent rounded-full animate-spin"></div>
          </div>
        ) : (
          <div className="flex-1 flex overflow-hidden">
            {/* Left Pane - Content & Activity */}
            <div className="flex-[7] overflow-y-auto p-10 space-y-10 custom-scrollbar bg-white">
              {/* Breadcrumb / Hierarchy */}

              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <label className="text-[11px] font-black text-[#5E6C84] uppercase tracking-widest">Description</label>
                  {descriptionMode === 'view' && (
                    <button
                      onClick={() => setDescriptionMode('edit')}
                      className="text-[11px] font-bold text-[#0052CC] hover:underline"
                    >
                      Edit Description
                    </button>
                  )}
                </div>

                <div className="group relative border-2 border-[#DFE1E6] rounded-[3px] bg-white overflow-hidden focus-within:border-[#4C9AFF] transition-all">
                  {descriptionMode !== 'view' && (
                    <div className="flex items-center justify-between p-1.5 border-b border-[#DFE1E6] bg-[#F4F5F7]/50">
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => handleCommand('description', 'bold')}
                          className="p-1.5 hover:bg-white rounded transition-colors text-[#42526E]"
                        >
                          <Bold size={14} />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleCommand('description', 'italic')}
                          className="p-1.5 hover:bg-white rounded transition-colors text-[#42526E]"
                        >
                          <Italic size={14} />
                        </button>
                        <div className="w-px h-4 bg-[#DFE1E6] mx-1" />
                        <button type="button" onClick={() => fileInputRef.current?.click()} className="p-1.5 hover:bg-white rounded transition-colors text-[#42526E]"><Paperclip size={14} /></button>
                      </div>
                    </div>
                  )}

                  {descriptionMode === 'edit' ? (
                    <div
                      ref={descriptionEditorRef}
                      contentEditable
                      autoFocus
                      className="w-full p-4 border-none text-[15px] text-[#172B4D] outline-none min-h-[180px] max-h-[400px] overflow-y-auto bg-white leading-relaxed transition-all"
                      onInput={(e) => {
                        const md = htmlToMd(e.currentTarget.innerHTML);
                        if (md !== (task?.description || '')) {
                          setTask(prev => prev ? { ...prev, description: md } : null);
                        }
                      }}
                    />
                  ) : (
                    <div
                      className={`w-full p-4 text-[15px] text-[#172B4D] min-h-[180px] leading-relaxed transition-all cursor-text whitespace-pre-wrap ${descriptionMode === 'view' ? 'hover:bg-[#F4F5F7]/30' : ''}`}
                      onClick={() => descriptionMode === 'view' && setDescriptionMode('edit')}
                      dangerouslySetInnerHTML={{ __html: mdToHtml(task?.description || '<span class="text-[#A5ADBA] italic">No description provided. Click to add one.</span>') }}
                    />
                  )}

                  {descriptionMode !== 'view' && (
                    <div className="p-2 border-t border-[#DFE1E6] flex justify-end gap-2 bg-[#F4F5F7]/20">
                      <button
                        onClick={() => { setDescriptionMode('view'); fetchInitialData(); }}
                        className="px-3 py-1 text-xs font-bold text-[#42526E] hover:bg-[#EBECF0] rounded"
                      >
                        Cancel
                      </button>
                      <button
                        onClick={() => { handleUpdate({ description: task?.description }); setDescriptionMode('view'); }}
                        className="px-3 py-1 text-xs font-bold bg-[#0052CC] text-white rounded hover:bg-[#003484]"
                      >
                        Save
                      </button>
                    </div>
                  )}
                </div>
              </div>

              {/* Child Issues / Epic Tasks */}
              {(task?.issueType === 'EPIC' || (task?.subTasks && task.subTasks.length > 0)) && (
                <div className="space-y-4 pt-6 border-t border-[#DFE1E6]">
                  <div className="flex items-center justify-between">
                    <label className="text-[11px] font-black text-[#5E6C84] uppercase tracking-widest">Issues in this Epic</label>
                    <span className="text-[11px] font-bold text-[#5E6C84] bg-[#EBECF0] px-2 py-0.5 rounded">{task.subTasks?.length || 0} tasks</span>
                  </div>

                  <div className="space-y-2">
                    {task.subTasks && task.subTasks.length > 0 ? (
                      task.subTasks.map(sub => (
                        <div key={sub.id} className="flex items-center justify-between p-3 bg-[#F4F5F7] border border-[#DFE1E6] rounded-[3px] group hover:bg-white hover:border-[#0052CC] transition-all">
                          <div className="flex items-center gap-3 overflow-hidden">
                            <div className={`w-3 h-3 rounded-[1px] ${sub.issueType === 'BUG' ? 'bg-[#E54937]' : 'bg-[#4C9AFF]'} flex items-center justify-center`}>
                              <div className="w-1.5 h-1.5 bg-white rounded-full opacity-50" />
                            </div>
                            <span className="text-[12px] font-bold text-[#5E6C84] uppercase min-w-[60px]">FT-{sub.id}</span>
                            <span className="text-[13px] text-[#172B4D] font-medium truncate">{sub.title}</span>
                          </div>
                          <div className="flex items-center gap-3">
                            <span className={`text-[10px] font-black px-2 py-0.5 rounded uppercase tracking-tighter ${sub.status === 'DONE' ? 'bg-[#E3FCEF] text-[#006644]' : 'bg-[#EAE6FF] text-[#403294]'}`}>
                              {sub.status || 'Todo'}
                            </span>
                            <div className="w-6 h-6 rounded-full bg-[#00A3BF] flex items-center justify-center text-[9px] font-black text-white border border-white shadow-sm">
                              {sub.assignee?.name.charAt(0) || '?'}
                            </div>
                          </div>
                        </div>
                      ))
                    ) : (
                      <div className="py-8 border-2 border-dashed border-[#DFE1E6] rounded-[3px] flex flex-col items-center justify-center text-center px-4">
                        <p className="text-sm font-medium text-[#5E6C84]">No tasks linked to this epic yet.</p>
                        <p className="text-[11px] text-[#8993A4] mt-1 italic">Link tasks to this epic from their own detail view.</p>
                      </div>
                    )}
                  </div>
                </div>
              )}

              <div className="space-y-3 pt-6 border-t border-[#DFE1E6]">
                <label className="text-[11px] font-black text-[#5E6C84] uppercase tracking-widest">Attachments</label>
                {task?.attachments && task.attachments.length > 0 && (
                  <div className="grid grid-cols-2 gap-3 mb-4">
                    {task.attachments.map((file, idx) => (
                      <div
                        key={idx}
                        className="flex items-center justify-between p-3 bg-[#F4F5F7] border border-[#DFE1E6] rounded-[3px] group hover:bg-white hover:shadow-md hover:border-[#0052CC] transition-all cursor-pointer"
                        onClick={() => setPreviewUrl(file)}
                      >
                        <div className="flex items-center gap-3 overflow-hidden">
                          <Paperclip size={14} className="text-[#42526E] shrink-0" />
                          <span className="text-[13px] text-[#0052CC] truncate font-medium hover:underline">{file.startsWith('blob:') ? 'New Attachment' : file}</span>
                        </div>
                        <button
                          onClick={(e) => {
                            e.stopPropagation();
                            const newAttachments = task.attachments?.filter((_, i) => i !== idx);
                            handleUpdate({ attachments: newAttachments });
                            addNotification('Info', 'Attachment removed', 'info');
                          }}
                          className="p-1.5 text-[#6B778C] hover:bg-[#FFEBE6] hover:text-[#DE350B] rounded transition-all ml-2"
                          title="Remove attachment"
                        >
                          <X size={14} />
                        </button>
                      </div>
                    ))}
                  </div>
                )}

                <div
                  onClick={() => fileInputRef.current?.click()}
                  className="p-10 border-2 border-dashed border-[#DFE1E6] rounded-[3px] flex flex-col items-center justify-center gap-3 bg-[#F4F5F7]/30 group hover:border-[#4C9AFF] hover:bg-white transition-all cursor-pointer"
                >
                  <div className="w-12 h-12 rounded-full bg-white flex items-center justify-center shadow-sm text-[#5E6C84] group-hover:text-[#0052CC] transition-colors">
                    <Paperclip size={20} />
                  </div>
                  <div className="text-center">
                    <p className="text-sm font-bold text-[#172B4D]">Attach files by dragging & dropping</p>
                    <p className="text-xs text-[#5E6C84] mt-1">Select files from your device</p>
                  </div>
                </div>
              </div>

              {/* Activity Section */}
              <div className="space-y-6 pt-10 border-t border-[#DFE1E6]">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <History size={18} className="text-[#42526E]" />
                    <label className="text-sm font-black text-[#172B4D] uppercase tracking-tight">Activity Stream</label>
                  </div>
                </div>

                <div className="flex items-start gap-4">
                  <div className="w-10 h-10 rounded-full bg-[#00A3BF] flex items-center justify-center text-white text-[13px] font-black shrink-0 shadow-lg shadow-cyan-500/20">
                    {authUser?.name.charAt(0)}
                  </div>
                  <div className="flex-1">
                    <div className="relative group border-2 border-[#DFE1E6] rounded-[3px] bg-white overflow-hidden focus-within:border-[#4C9AFF] transition-all">
                      <div className="flex items-center justify-between p-1.5 border-b border-[#DFE1E6] bg-[#F4F5F7]/50">
                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => handleCommand('comment', 'bold')}
                            className="p-1.5 hover:bg-white rounded transition-colors text-[#42526E]"
                          >
                            <Bold size={14} />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleCommand('comment', 'italic')}
                            className="p-1.5 hover:bg-white rounded transition-colors text-[#42526E]"
                          >
                            <Italic size={14} />
                          </button>
                          <div className="w-px h-4 bg-[#DFE1E6] mx-1" />
                          <button type="button" onClick={() => fileInputRef.current?.click()} className="p-1.5 hover:bg-white rounded transition-colors text-[#42526E]"><Paperclip size={14} /></button>
                        </div>
                      </div>

                      <div
                        ref={commentEditorRef}
                        contentEditable
                        className="w-full p-4 border-none text-[14px] text-[#172B4D] outline-none min-h-[100px] max-h-[300px] overflow-y-auto bg-white leading-relaxed transition-all"
                        onInput={(e) => {
                          const md = htmlToMd(e.currentTarget.innerHTML);
                          if (md !== commentContent) {
                            setCommentContent(md);
                          }
                        }}
                      />
                      {!commentContent && (
                        <div className="absolute top-[48px] left-4 text-[#A5ADBA] text-sm pointer-events-none italic">
                          Add a thought or update...
                        </div>
                      )}
                    </div>
                    {commentContent.trim() && (
                      <div className="flex gap-2 mt-3 animate-in fade-in slide-in-from-top-2 duration-300">
                        <button
                          onClick={() => handleAddComment()}
                          disabled={submittingComment}
                          className="bg-[#0052CC] text-white px-5 py-2 rounded-[3px] text-[13px] font-black hover:bg-[#003484] transition-all disabled:opacity-50 flex items-center gap-2 shadow-lg shadow-blue-500/20"
                        >
                          {submittingComment ? 'Posting...' : 'Post Comment'}
                        </button>
                        <button
                          onClick={() => setCommentContent('')}
                          className="text-[#42526E] px-4 py-2 rounded-[3px] text-[13px] font-black hover:bg-[#EBECF0] transition-all"
                        >
                          Cancel
                        </button>
                      </div>
                    )}
                  </div>
                </div>

                {/* Comment Feed */}
                <div className="space-y-8 pt-6">
                  {comments.map((comment) => (
                    <div key={comment.id} className="flex items-start gap-4 group animate-in fade-in slide-in-from-bottom-2 duration-300">
                      <div className="w-10 h-10 rounded-full bg-[#F4F5F7] flex items-center justify-center text-[#172B4D] text-[13px] font-black shrink-0 border border-[#DFE1E6]">
                        {comment.user?.name.charAt(0)}
                      </div>
                      <div className="flex-1 min-w-0">
                        <div className="flex items-baseline gap-3 mb-2">
                          <span className="text-[14px] font-black text-[#172B4D]">{comment.user?.name}</span>
                          <span className="text-[11px] font-bold text-[#5E6C84] uppercase tracking-widest">{new Date(comment.createdAt).toLocaleDateString()}</span>
                        </div>
                        <div className="text-[14px] text-[#172B4D] leading-relaxed bg-[#F4F5F7]/50 p-4 rounded-[3px] border border-[#DFE1E6]/30 group-hover:bg-white group-hover:border-[#DFE1E6] transition-all whitespace-pre-wrap">
                          {comment.content ? (
                            comment.content.split('\n').map((line, i) => {
                              let content: any = line;
                              content = content.replace(/\*\*(.*?)\*\*/g, '<strong>$1</strong>');
                              content = content.replace(/_(.*?)_/g, '<em>$1</em>');
                              return <div key={i} dangerouslySetInnerHTML={{ __html: DOMPurify.sanitize(content) || '&nbsp;' }} />;
                            })
                          ) : comment.content}
                        </div>
                        <div className="flex gap-4 mt-3 opacity-0 group-hover:opacity-100 transition-opacity">
                          <button className="text-[11px] font-black text-[#5E6C84] hover:text-[#0052CC] uppercase tracking-tighter">Edit</button>
                          <button className="text-[11px] font-black text-[#5E6C84] hover:text-[#DE350B] uppercase tracking-tighter">Delete</button>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>

            {/* Right Pane - Attributes & Metadata */}
            <div className="flex-[4.5] bg-[#FAFBFC] overflow-y-auto p-10 space-y-10 border-l border-[#DFE1E6]">
              <div className="space-y-4">
                <div className="space-y-1.5">
                  <label className="text-[10px] font-black text-[#5E6C84] uppercase tracking-widest">Current Status</label>
                  <div className="relative">
                    <select
                      className="w-full p-2.5 bg-white border-2 border-[#DFE1E6] rounded-[3px] text-sm font-black text-[#172B4D] appearance-none outline-none focus:border-[#4C9AFF] transition-all cursor-pointer pr-10"
                      value={task?.status || ''}
                      onChange={(e) => handleUpdate({ status: e.target.value })}
                    >
                      {boardColumns.map(col => (
                        <option key={col.id} value={col.name}>{col.name}</option>
                      ))}
                    </select>
                    <ChevronDown size={16} className="absolute right-3 top-1/2 -translate-y-1/2 text-[#42526E] pointer-events-none" />
                  </div>
                </div>

                <div className="space-y-1.5">
                  <label className="text-[10px] font-black text-[#5E6C84] uppercase tracking-widest">Assignee</label>
                  <div className="relative">
                    <select
                      className="w-full p-2.5 bg-white border-2 border-[#DFE1E6] rounded-[3px] text-sm font-black text-[#172B4D] appearance-none outline-none focus:border-[#4C9AFF] transition-all cursor-pointer pr-10"
                      value={task?.assignee?.id || ''}
                      onChange={(e) => handleUpdate({ assigneeId: e.target.value ? Number(e.target.value) : null })}
                    >
                      <option value="">Unassigned</option>
                      {users.map(u => <option key={u.id} value={u.id}>{u.name}</option>)}
                    </select>
                    <ChevronDown size={16} className="absolute right-3 top-1/2 -translate-y-1/2 text-[#42526E] pointer-events-none" />
                  </div>
                </div>

                <div className="space-y-1.5">
                  <label className="text-[10px] font-black text-[#5E6C84] uppercase tracking-widest">Sprint</label>
                  <div className="relative">
                    <select
                      className="w-full p-2.5 bg-white border-2 border-[#DFE1E6] rounded-[3px] text-sm font-black text-[#172B4D] appearance-none outline-none focus:border-[#4C9AFF] transition-all cursor-pointer pr-10"
                      value={task?.sprint?.id || ''}
                      onChange={(e) => handleUpdate({ sprintId: e.target.value ? Number(e.target.value) : null })}
                    >
                      <option value="">None</option>
                      {sprints.map(s => <option key={s.id} value={s.id}>{s.name}</option>)}
                    </select>
                    <ChevronDown size={16} className="absolute right-3 top-1/2 -translate-y-1/2 text-[#42526E] pointer-events-none" />
                  </div>
                </div>

                {task?.issueType !== 'EPIC' && (
                  <div className="space-y-1.5">
                    <label className="text-[10px] font-black text-[#5E6C84] uppercase tracking-widest">Parent Epic</label>
                    <div className="relative">
                      <select
                        className="w-full p-2.5 bg-white border-2 border-[#DFE1E6] rounded-[3px] text-sm font-black text-[#172B4D] appearance-none outline-none focus:border-[#4C9AFF] transition-all cursor-pointer pr-10"
                        value={task?.parentTask?.id || ''}
                        onChange={(e) => handleUpdate({ parentId: e.target.value ? Number(e.target.value) : null })}
                      >
                        <option value="">None</option>
                        {epics.filter(e => e.id !== task?.id).map(e => <option key={e.id} value={e.id}>{e.title}</option>)}
                      </select>
                      <ChevronDown size={16} className="absolute right-3 top-1/2 -translate-y-1/2 text-[#42526E] pointer-events-none" />
                    </div>
                  </div>
                )}
              </div>

              <div className="grid grid-cols-2 gap-6">
                <div className="space-y-1.5">
                  <label className="text-[10px] font-black text-[#5E6C84] uppercase tracking-widest">Priority</label>
                  <div className="relative">
                    <select
                      className="w-full p-2.5 bg-white border-2 border-[#DFE1E6] rounded-[3px] text-sm font-black text-[#172B4D] appearance-none outline-none focus:border-[#4C9AFF] transition-all cursor-pointer pr-10"
                      value={task?.priority || ''}
                      onChange={(e) => handleUpdate({ priority: e.target.value })}
                    >
                      <option value="HIGH">High</option>
                      <option value="MEDIUM">Medium</option>
                      <option value="LOW">Low</option>
                    </select>
                    <ChevronDown size={16} className="absolute right-3 top-1/2 -translate-y-1/2 text-[#42526E] pointer-events-none" />
                  </div>
                </div>
                <div className="space-y-1.5">
                  <label className="text-[10px] font-black text-[#5E6C84] uppercase tracking-widest">Story Points</label>
                  <input
                    type="number"
                    className="w-full p-2.5 bg-white border-2 border-[#DFE1E6] rounded-[3px] text-sm font-black text-[#172B4D] outline-none focus:border-[#4C9AFF] transition-all"
                    value={task?.storyPoints || 0}
                    onChange={(e) => setTask(prev => prev ? { ...prev, storyPoints: Number(e.target.value) } : null)}
                    onBlur={() => handleUpdate({ storyPoints: task?.storyPoints })}
                  />
                </div>
              </div>

              <div className="pt-10 border-t border-[#DFE1E6] space-y-6">
                <div className="flex flex-col gap-1">
                  <label className="text-[10px] font-black text-[#5E6C84] uppercase tracking-widest">Labels</label>
                  <div className="flex flex-wrap gap-2 pt-1">
                    {(task?.tags || []).map((tag, i) => (
                      <span key={i} className="flex items-center gap-1.5 px-2.5 py-1 bg-[#EBECF0] text-[11px] font-black text-[#172B4D] rounded-[3px] border border-[#DFE1E6]">
                        {tag}
                        <X size={12} className="cursor-pointer hover:text-[#DE350B] transition-colors" onClick={() => handleRemoveTag(tag)} />
                      </span>
                    ))}
                    <input
                      className="text-[11px] font-bold outline-none bg-transparent py-1 px-2 focus:bg-white rounded transition-colors"
                      placeholder="+ Add Label"
                      value={newTag}
                      onChange={(e) => setNewTag(e.target.value)}
                      onKeyDown={handleAddTag}
                    />
                  </div>
                </div>

                <div className="space-y-4 pt-4 text-[11px] font-bold text-[#6B778C] uppercase tracking-wider">
                  <div className="flex justify-between items-center bg-[#F4F5F7] p-3 rounded-[3px]">
                    <span>Created</span>
                    <span className="text-[#172B4D]">{task?.createdAt ? new Date(task.createdAt).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' }) : 'N/A'}</span>
                  </div>
                  <div className="flex justify-between items-center p-3">
                    <span>Last Updated</span>
                    <span className="text-[#172B4D]">{task?.updatedAt ? new Date(task.updatedAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : 'N/A'}</span>
                  </div>
                </div>
              </div>

              <div className="pt-6">
                <button
                  onClick={onClose}
                  className="w-full py-3 bg-[#172B4D] text-white rounded-[3px] text-sm font-black hover:bg-black transition-all shadow-lg active:scale-95"
                >
                  Done & Close
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
      <input
        type="file"
        ref={fileInputRef}
        className="hidden"
        multiple
        onChange={(e) => {
          const files = e.target.files;
          if (files && files.length > 0) {
            const blobUrls = Array.from(files).map(f => URL.createObjectURL(f));
            handleUpdate({ attachments: [...(task?.attachments || []), ...blobUrls] });
            addNotification('Success', `${files.length} file(s) attached. Click to preview.`, 'success');
          }
        }}
      />
    </div>
  );
};

export default TaskDetailModal;
