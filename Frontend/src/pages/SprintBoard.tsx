import { useEffect, useState } from 'react';
import { useParams, Link, useNavigate } from 'react-router-dom';
import {
  Target,
  Clock,
  Plus,
  Layout,
  Edit2,
  Trash2
} from 'lucide-react';
import api from '../services/api';
import type { Task, BoardColumn, Sprint } from '../types';
import { useNotifications } from '../context/NotificationContext';
import { useAuth } from '../context/AuthContext';
import TaskDetailModal from '../components/TaskDetailModal';
import CreateIssueModal from '../components/CreateIssueModal';
import TeamMembersModal from '../components/TeamMembersModal';

const SprintBoard = () => {
  const { id: projectId } = useParams<{ id: string }>();
  const { addNotification } = useNotifications();
  const { user } = useAuth();
  const navigate = useNavigate();
  const isManager = user?.role?.toUpperCase() === 'MANAGER';

  const [activeSprint, setActiveSprint] = useState<Sprint | null>(null);
  const [tasks, setTasks] = useState<Task[]>([]);
  const [columns, setColumns] = useState<BoardColumn[]>([]);
  const [project, setProject] = useState<any>(null);
  const [loading, setLoading] = useState(true);

  const [isDetailModalOpen, setIsDetailModalOpen] = useState(false);
  const [activeTaskId, setActiveTaskId] = useState<number | null>(null);



  const [editingColumnId, setEditingColumnId] = useState<number | null>(null);
  const [editColumnName, setEditColumnName] = useState('');
  const [dragOverColumn, setDragOverColumn] = useState<number | null>(null);
  const [draggingColumnId, setDraggingColumnId] = useState<number | null>(null);

  const [isIssueModalOpen, setIsIssueModalOpen] = useState(false);
  const [isAddingColumn, setIsAddingColumn] = useState(false);
  const [newColumnName, setNewColumnName] = useState('');
  const [issueModalStatus, setIssueModalStatus] = useState<{ status: string, columnId: number } | null>(null);
  const [isTeamModalOpen, setIsTeamModalOpen] = useState(false);

  const normalizeStatus = (status?: string, colNames: string[] = []) => {
    if (!status) return colNames[0] || 'Todo';
    const normalized = status.trim().toLowerCase().replace(/[^a-z0-9]/g, '');
    const exactMatch = colNames.find(c => c.trim().toLowerCase().replace(/[^a-z0-9]/g, '') === normalized);
    return exactMatch || status;
  };

  useEffect(() => { fetchData(); }, [projectId]);

  const fetchData = async () => {
    if (!projectId || projectId === 'undefined') return;
    try {
      const [sprintsRes, colRes, projRes] = await Promise.all([
        api.get(`/projects/${projectId}/sprints`),
        api.get(`/columns?projectId=${projectId}`),
        api.get(`/projects/${projectId}`)
      ]);
      const active = (sprintsRes.data || []).find((s: Sprint) => s.status?.toUpperCase() === 'ACTIVE');
      setActiveSprint(active || null);
      setProject(projRes.data);
      
      if (colRes.data?.length > 0) {
        setColumns(colRes.data);
      } else {
        // Self-heal: Initialize missing columns in DB
        const defaults = (projRes.data?.projectType || '').toUpperCase() === 'SCRUM' ? ['To Do', 'In Progress', 'Done'] : ['To Do', 'In Progress', 'In Review', 'UAT', 'Done'];
        await Promise.all(defaults.map((name, index) => 
           api.post('/columns', { projectId: Number(projectId), name, orderIndex: index })
        ));
        const refreshedCols = await api.get(`/columns?projectId=${projectId}`);
        setColumns(refreshedCols.data);
      }

      if (active) {
        const tasksRes = await api.get(`/tasks?sprintId=${active.id}`);
        setTasks(tasksRes.data || []);
      } else {
        setTasks([]);
      }
    } catch (err) {
      console.error(err);
      addNotification('Error', 'Sync Failure', 'error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (!loading && project && project.projectType?.toUpperCase() === 'KANBAN') {
       navigate(`/dashboard/project/${projectId}`);
    }
  }, [loading, project, projectId, navigate]);

  const handleUpdateTaskStatus = async (taskId: number, newStatus: string) => {
    const task = tasks.find(t => t.id === taskId);
    if (!task) return;
    const updatedTask = { ...task, status: newStatus };
    setTasks(tasks.map(t => t.id === taskId ? updatedTask : t));
    try {
      const sprintId = activeSprint?.id ?? (task as any).sprintId ?? (task as any).sprint?.id ?? null;
      const assigneeId = (task as any).assigneeId ?? (task as any).assignee?.id ?? null;
      const parentId = (task as any).parentId ?? (task as any).parentTask?.id ?? null;
      await api.put(`/tasks/${taskId}`, {
        task: {
          title: task.title,
          description: task.description,
          status: newStatus,
          priority: task.priority,
          storyPoints: task.storyPoints,
          dueDate: task.dueDate,
          orderIndex: task.orderIndex,
          columnId: task.columnId,
          issueType: task.issueType,
          tags: task.tags,
          attachments: task.attachments,
          epicColor: (task as any).epicColor,
        },
        projectId: Number(projectId),
        sprintId,
        assigneeId,
        parentId,
      });
      addNotification('Success', `Task moved to ${newStatus}`, 'success');
      fetchData(); // Re-sync board with backend after successful status change
    } catch (err) {
      fetchData();
      addNotification('Error', 'Failed to update task status', 'error');
    }
  };
  
  const handleSwapColumns = async (sourceId: number, targetId: number) => {
    if (sourceId === targetId) return;
    const sourceIndex = columns.findIndex(c => c.id === sourceId);
    const targetIndex = columns.findIndex(c => c.id === targetId);
    if (sourceIndex === -1 || targetIndex === -1) return;
    
    const newColumns = [...columns];
    const [removed] = newColumns.splice(sourceIndex, 1);
    newColumns.splice(targetIndex, 0, removed);
    
    // Optimistic update
    setColumns(newColumns);
    
    try {
      // Update each column's orderIndex in the backend sequentially for stability
      // This uses the existing PUT /api/columns/{id} which is already mapped and active
      for (let i = 0; i < newColumns.length; i++) {
        const col = newColumns[i];
        await api.put(`/columns/${col.id}`, { orderIndex: i });
      }
      addNotification('Success', 'Board layout saved', 'success');
    } catch (err: any) { 
      console.error("Persistence failure", err);
      const errorMsg = err.response?.data?.error || 'Failed to sync with server';
      addNotification('Warning', `Layout saved locally: ${errorMsg}`, 'warning');
    }
  };



  const handleAddColumn = async () => {
    if (!newColumnName.trim()) return;
    try {
      await api.post('/columns', {
        projectId: Number(projectId),
        name: newColumnName.trim(),
        orderIndex: columns.length + 1
      });
      setNewColumnName('');
      setIsAddingColumn(false);
      fetchData();
      addNotification('Success', 'Column created', 'success');
    } catch (err) {
      addNotification('Error', 'Failed to create column', 'error');
    }
  };

  const handleEditColumn = async (colId: number) => {
    if (!editColumnName.trim()) {
      setEditingColumnId(null);
      return;
    }
    try {
      await api.put(`/columns/${colId}`, { name: editColumnName.trim() });
      setEditingColumnId(null);
      fetchData();
      addNotification('Success', 'Column updated', 'success');
    } catch (err) {
      addNotification('Error', 'Failed to update column', 'error');
      setEditingColumnId(null);
    }
  };

  const handleDeleteColumn = async (colId: number) => {
    const column = columns.find(c => c.id === colId);
    if (!column) return;

    const colTasks = tasks.filter(t => normalizeStatus(t.status, columns.map(c => c.name)) === column.name);
    
    if (colTasks.length > 0) {
      const otherColumns = columns.filter(c => c.id !== colId);
      if (otherColumns.length === 0) {
        addNotification('Error', 'Cannot delete the last column.', 'error');
        return;
      }
      
      const targetColName = prompt(`This column has ${colTasks.length} tasks. Enter the name of the column to move them to: (${otherColumns.map(c => c.name).join(', ')})`);
      if (!targetColName) return;
      
      const targetCol = otherColumns.find(c => c.name.toLowerCase() === targetColName.toLowerCase());
      if (!targetCol) {
        addNotification('Error', 'Invalid target column name.', 'error');
        return;
      }
      
      try {
        await api.delete(`/columns/${colId}?moveTasksTo=${targetCol.id}`);
        fetchData();
        addNotification('Success', 'Column deleted and tasks moved', 'success');
      } catch (err: any) {
        addNotification('Error', err.response?.data?.message || 'Failed to delete column', 'error');
      }
    } else {
      if (!window.confirm("Are you sure you want to delete this column?")) return;
      try {
        await api.delete(`/columns/${colId}`);
        fetchData();
        addNotification('Success', 'Column deleted', 'success');
      } catch (err: any) {
        addNotification('Error', err.response?.data?.message || 'Failed to delete column', 'error');
      }
    }
  };



  const completeSprint = async () => {
    if (!activeSprint) return;
    try {
      await api.put(`/projects/${projectId}/sprints/${activeSprint.id}`, { ...activeSprint, status: 'COMPLETED' });
      addNotification('Success', 'Sprint Closed', 'success');
      fetchData();
    } catch (err) { addNotification('Error', 'Failure', 'error'); }
  };

  if (loading) return <div className="p-10 font-bold text-[#5E6C84]">Syncing Board...</div>;

  if (!activeSprint) {
    return (
      <div className="board-container h-full flex flex-col items-center justify-center text-center p-20 bg-white">
        <div className="w-24 h-24 bg-[#F4F5F7] rounded-3xl flex items-center justify-center text-[#C1C7D0] mb-6"><Target size={48} /></div>
        <h2 className="text-2xl font-bold text-[#172B4D] mb-2">No Active Sprint</h2>
        <p className="text-[#5E6C84] mb-6">Start a sprint from the backlog to begin.</p>
        <Link to={`/dashboard/backlog/${projectId}`} className="jira-button-primary scale-110">Go to Backlog</Link>
      </div>
    );
  }

  return (
    <div className="board-container h-full bg-white flex flex-col overflow-hidden animate-in fade-in duration-500">
      <div className="px-8 pt-6 pb-4 border-b border-[#DFE1E6]">
        <div className="flex items-center gap-2 text-[11px] font-bold text-[#5E6C84] uppercase tracking-widest mb-3">
          <Link to="/dashboard/projects" className="hover:text-[#0052CC] transition-colors">Workspace</Link>
          <span className="text-[#DFE1E6]">/</span>
          <Link to={`/dashboard/project-details/${projectId}`} className="hover:text-[#0052CC] transition-colors">{project?.name || 'Project'}</Link>
          <span className="text-[#DFE1E6]">/</span>
          <span className="text-[#172B4D]">Active Sprint</span>
        </div>
        
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 mb-2">
          <div>
            <h1 className="text-2xl font-bold text-[#172B4D] tracking-tight flex items-center gap-3">
              {activeSprint.name}
              {isManager && <span className="px-2 py-0.5 bg-[#EAE6FF] text-[#403294] text-[10px] rounded font-bold border border-[#D1CAFF]">MANAGER ACCESS</span>}
            </h1>
            <p className="text-xs text-[#5E6C84] mt-1 font-medium tracking-tight">Iterative Delivery • {project?.name}</p>
          </div>
          <div className="flex items-center gap-4">
            <button 
              onClick={() => setIsTeamModalOpen(true)}
              className="flex -space-x-1 hover:opacity-80 transition-opacity p-1 rounded-lg hover:bg-gray-50 group"
              title="View all team members"
            >
               {(project?.teamMembers || []).map((member: any) => (
                 <div key={member.id} title={member.name} className="w-8 h-8 rounded-full border-2 border-white bg-[#00A3BF] flex items-center justify-center text-[10px] font-bold text-white uppercase shadow-sm cursor-pointer">{member.name.charAt(0)}</div>
               ))}
               {project?.createdBy && (
                 <div title={`${project.createdBy.name} (Lead)`} className="w-8 h-8 rounded-full border-2 border-white bg-[#6554C0] flex items-center justify-center text-[10px] font-bold text-white uppercase shadow-sm cursor-pointer ring-2 ring-[#6554C0]/20">{project.createdBy.name.charAt(0)}</div>
               )}
            </button>
            {isManager && <button onClick={completeSprint} className="jira-button-primary px-4">Complete Sprint</button>}
          </div>
        </div>

        <div className="flex items-center gap-4">
          <div className="flex items-center gap-2 px-3 py-1 bg-[#F4F5F7] rounded-full text-[11px] font-bold text-[#42526E] border border-[#DFE1E6]">
            <Clock size={14} /> {activeSprint.startDate} - {activeSprint.endDate || 'Ongoing'}
          </div>
          {(() => {
            const total = tasks.length || 1;
            const done = tasks.filter(t => {
              const s = (t.status || '').trim().toLowerCase().replace(/[^a-z0-9]/g, '');
              return s === 'done' || s === 'complete' || s === 'closed' || s === 'resolved';
            }).length;
            const progress = Math.round((done / total) * 100);
            return (
              <div className="flex items-center gap-3">
                <div className="w-32 h-1.5 bg-[#EBECF0] rounded-full overflow-hidden">
                  <div className="h-full bg-[#36B37E]" style={{ width: `${progress}%` }} />
                </div>
                <span className="text-[11px] font-bold text-[#5E6C84]">{progress}% Done</span>
              </div>
            );
          })()}
        </div>
      </div>

      <div className="board-content custom-scrollbar-wide">
        <div className="flex gap-6 h-full min-w-max">
          {columns.map(col => {
            const colTasks = tasks.filter(t => normalizeStatus(t.status, columns.map(c => c.name)) === col.name);
            return (
              <div
                key={col.id}
                draggable={true}
                onDragStart={e => {
                  setDraggingColumnId(col.id);
                  e.dataTransfer.setData('columnId', col.id.toString());
                }}
                onDragEnd={() => {
                  setDraggingColumnId(null);
                  setDragOverColumn(null);
                }}
                className={`w-72 flex flex-col transition-all duration-300 ${dragOverColumn === col.id ? 'scale-[1.02] bg-[#F4F7FB] ring-2 ring-[#0052CC] ring-inset rounded-lg z-10' : ''} ${draggingColumnId === col.id ? 'opacity-40 grayscale' : ''}`}
                onDragOver={e => {
                  e.preventDefault();
                  setDragOverColumn(col.id);
                }}
                onDragLeave={() => setDragOverColumn(null)}
                onDrop={e => {
                  const droppedColumnId = e.dataTransfer.getData('columnId');
                  const droppedTaskId = e.dataTransfer.getData('taskId');
                  
                  setDragOverColumn(null);
                  
                  if (droppedColumnId) {
                    handleSwapColumns(Number(droppedColumnId), col.id);
                  } else if (droppedTaskId) {
                    handleUpdateTaskStatus(Number(droppedTaskId), col.name);
                  }
                }}
              >
                <div className={`flex items-center justify-between px-3 py-2 bg-white/60 border border-[#DFE1E6] rounded-t-lg group border-b-0 cursor-move`}>
                  {editingColumnId === col.id ? (
                    <input
                      type="text"
                      value={editColumnName}
                      onChange={e => setEditColumnName(e.target.value)}
                      className="flex-1 px-2 py-0.5 text-[10px] font-bold uppercase border border-[#0052CC] rounded outline-none w-full mr-2"
                      autoFocus
                      onKeyDown={e => {
                        if (e.key === 'Enter') handleEditColumn(col.id);
                        if (e.key === 'Escape') setEditingColumnId(null);
                      }}
                      onBlur={() => handleEditColumn(col.id)}
                    />
                  ) : (
                    <>
                      <div className="flex items-center gap-2">
                        <span className="text-[10px] font-bold text-[#6B778C] uppercase tracking-widest">{col.name}</span>
                        {isManager && (
                          <div className="hidden group-hover:flex items-center gap-1">
                            <button onClick={() => { setEditingColumnId(col.id); setEditColumnName(col.name); }} className="text-[#6B778C] hover:text-[#0052CC]"><Edit2 size={12} /></button>
                            <button onClick={() => handleDeleteColumn(col.id)} className="text-[#6B778C] hover:text-red-500"><Trash2 size={12} /></button>
                          </div>
                        )}
                      </div>
                      <div className="flex items-center gap-2">
                        <span className="text-[10px] font-bold text-[#172B4D] bg-[#EBECF0] px-2 py-0.5 rounded">
                          {colTasks.length}
                        </span>
                        <button 
                          onClick={() => {
                            setIssueModalStatus({ status: col.name, columnId: col.id });
                            setIsIssueModalOpen(true);
                          }}
                          className="p-1 hover:bg-[#EBECF0] rounded text-[#42526E] hover:text-[#0052CC] transition-colors"
                        >
                          <Plus size={14} />
                        </button>
                      </div>
                    </>
                  )}
                </div>
                <div className="flex-1 bg-white border border-[#DFE1E6] rounded-b-lg p-3 space-y-3 min-h-[80vh]">
                    {colTasks.map(task => (
                    <div
                      key={task.id}
                      draggable={true}
                      onDragStart={e => {
                        e.stopPropagation(); // Prevent column drag from firing
                        e.dataTransfer.setData('taskId', task.id.toString());
                        e.dataTransfer.effectAllowed = 'move';
                      }}
                      onClick={() => { setActiveTaskId(task.id); setIsDetailModalOpen(true); }}
                      className={`p-4 bg-white border-2 border-transparent shadow-sm rounded-[3px] hover:border-[#0052CC] hover:shadow-md transition-all group relative cursor-grab active:cursor-grabbing flex flex-col gap-3`}
                    >
                      {/* Epic Badge */}
                      {task.parentTask && (
                        <div className="flex items-center gap-1.5 bg-[#F4F5F7] px-2 py-0.5 rounded-[2px] w-fit border border-[#DFE1E6]">
                           <div className="w-2 h-2 bg-[#6554C0] rounded-sm" />
                           <span className="text-[9px] font-black text-[#5E6C84] uppercase tracking-tighter truncate max-w-[120px]">
                             {task.parentTask.title}
                           </span>
                        </div>
                      )}

                      <p className="text-[13px] font-bold text-[#172B4D] leading-snug group-hover:text-[#0052CC] transition-colors line-clamp-3">
                        {task.title}
                      </p>

                      <div className="flex items-center justify-between mt-auto pt-2 border-t border-[#F4F5F7]">
                        <div className="flex items-center gap-2">
                           <div className={`w-4 h-4 rounded-[2px] flex items-center justify-center shrink-0 ${task.issueType === 'BUG' ? 'bg-[#E54937]' : task.issueType === 'STORY' ? 'bg-[#36B37E]' : 'bg-[#4C9AFF]'}`}>
                              <Layout size={8} className="text-white" fill="white" />
                           </div>
                           <span className="text-[10px] font-bold text-[#5E6C84] uppercase tracking-widest">FT-{task.id}</span>
                        </div>
                        <div className="flex items-center gap-2">
                           {task.priority && (
                              <div className={`text-[10px] font-bold ${task.priority === 'HIGH' ? 'text-[#DE350B]' : task.priority === 'MEDIUM' ? 'text-[#FF991F]' : 'text-[#00875A]'}`}>
                                 {task.priority.charAt(0)}
                              </div>
                           )}
                           <div className="w-6 h-6 rounded-full bg-[#00A3BF] flex items-center justify-center text-[9px] font-black text-white border border-white shadow-sm ring-1 ring-[#00A3BF]/20">
                              {task.assignee?.name.charAt(0) || '?'}
                           </div>
                        </div>
                      </div>
                    </div>
                    ))}

                    {/* Add Task button at bottom of each column */}
                    <button 
                      onClick={() => {
                        setIssueModalStatus({ status: col.name, columnId: col.id });
                        setIsIssueModalOpen(true);
                      }}
                      className="w-full py-2 flex items-center gap-2 text-[#5E6C84] hover:bg-[#F4F5F7] hover:text-[#172B4D] rounded-[3px] transition-all px-2 mt-2"
                    >
                      <Plus size={16} />
                      <span className="text-sm font-medium">Create task</span>
                    </button>
                  </div>
                </div>
              );
          })}

          {isManager && (
            <div className="w-72 flex flex-col pt-0 shrink-0">
              {!isAddingColumn ? (
                <button
                  onClick={() => setIsAddingColumn(true)}
                  className="flex items-center gap-2 px-4 py-3 bg-white/60 border border-dashed border-[#DFE1E6] rounded-lg text-[#5E6C84] hover:bg-[#EBECF0] hover:text-[#172B4D] transition-colors"
                >
                  <Plus size={16} /> <span className="text-sm font-bold">Add Column</span>
                </button>
              ) : (
                <div className="p-3 bg-white border border-[#DFE1E6] rounded-lg shadow-sm">
                  <input
                    type="text"
                    value={newColumnName}
                    onChange={e => setNewColumnName(e.target.value)}
                    placeholder="Column name..."
                    className="w-full px-3 py-2 text-sm border border-[#DFE1E6] rounded mb-3 focus:outline-none focus:border-[#0052CC]"
                    autoFocus
                    onKeyDown={e => e.key === 'Enter' && handleAddColumn()}
                  />
                  <div className="flex items-center gap-3">
                    <button onClick={handleAddColumn} className="jira-button-primary px-3 py-1 text-xs">Add</button>
                    <button onClick={() => { setIsAddingColumn(false); setNewColumnName(''); }} className="text-[#5E6C84] hover:text-[#172B4D] text-xs font-bold">Cancel</button>
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      </div>

      {isDetailModalOpen && activeTaskId && (
        <TaskDetailModal
          taskId={activeTaskId} projectId={Number(projectId)}
          isOpen={isDetailModalOpen} onClose={() => setIsDetailModalOpen(false)}
          onUpdate={fetchData} onDelete={fetchData}
        />
      )}

      {isIssueModalOpen && activeSprint && (
        <CreateIssueModal
          projectId={Number(projectId)}
          isOpen={isIssueModalOpen}
          onClose={() => { setIsIssueModalOpen(false); setIssueModalStatus(null); }}
          onSuccess={() => { 
            setTimeout(() => {
              fetchData();
              setIsIssueModalOpen(false); 
              setIssueModalStatus(null); 
            }, 500);
          }}
          initialSprintId={activeSprint.id}
          initialStatus={issueModalStatus?.status}
          initialColumnId={issueModalStatus?.columnId}
        />
      )}

      {isTeamModalOpen && project && (
        <TeamMembersModal
          isOpen={isTeamModalOpen}
          onClose={() => setIsTeamModalOpen(false)}
          members={project.teamMembers || []}
          projectName={project.name}
        />
      )}
    </div>
  );
};

export default SprintBoard;
