import { useEffect, useState } from 'react';
import { useParams, Link } from 'react-router-dom';
import { 
  Activity,
  Monitor,
  Layout,
  ListTodo,
  Map,
  BarChart3,
  GitPullRequest
} from 'lucide-react';
import api from '../services/api';
import type { Project } from '../types';

const ProjectDetails = () => {
  const { id } = useParams<{ id: string }>();
  const [project, setProject] = useState<Project | null>(null);
  const [stats, setStats] = useState<any>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const fetchProjectAndStats = async () => {
      try {
        const [projRes, statsRes] = await Promise.all([
          api.get('/projects'),
          api.get(`/stats/project/${id}`).catch(() => ({ data: null }))
        ]);
        const proj = projRes.data.find((p: Project) => p.id === Number(id));
        setProject(proj);
        setStats(statsRes.data);
      } catch (error) {
        console.error("Project fetch failure:", error);
      } finally {
        setLoading(false);
      }
    };
    fetchProjectAndStats();
  }, [id]);

  if (loading) return (
    <div className="min-h-screen flex items-center justify-center bg-white">
       <div className="flex flex-col items-center gap-4">
           <div className="w-12 h-12 border-4 border-royal-600 border-t-transparent rounded-full animate-spin"></div>
           <span className="text-xs font-bold text-slate-400 uppercase tracking-widest">Loading Project Details...</span>
       </div>
    </div>
  );

  if (!project) return (
    <div className="min-h-screen flex items-center justify-center bg-white">
       <div className="text-center">
           <h2 className="text-2xl font-black text-navy-900 mb-2">Project Not Found</h2>
           <p className="text-slate-500 mb-6">The requested project ID does not exist in your workspace.</p>
           <Link to="/dashboard/projects" className="btn-primary px-6 py-2">Return to Projects</Link>
       </div>
    </div>
  );

  const isScrum = project.projectType?.toUpperCase() === 'SCRUM';

  return (
    <div className="content-container animate-in fade-in duration-500 max-w-5xl mx-auto py-8">
      {/* HEADER */}
      <div className="flex flex-col gap-2 pb-6 border-b border-[#DFE1E6]">
        <div className="flex items-center gap-2 text-[11px] font-bold text-[#5E6C84] uppercase tracking-widest">
          <Link to="/dashboard/projects" className="hover:text-[#0052CC] transition-colors">Workspace</Link>
          <span className="text-[#DFE1E6]">/</span>
          <span className="text-[#172B4D]">Project Insights</span>
        </div>
        
        <div className="flex flex-col md:flex-row md:items-start justify-between gap-4 mt-2">
          <div className="space-y-2">
            <div className="flex items-center gap-2 text-[10px] font-black text-[#6B778C] uppercase tracking-wider mb-1">
              <span>{isScrum ? 'SCRUM' : 'KANBAN'} PROJECT</span>
              <span>•</span>
              <span>{isScrum ? (stats?.activeSprint ? 'ACTIVE SPRINT' : 'NO ACTIVE SPRINT') : 'ACTIVE BOARD'}</span>
              <span>•</span>
              <span>{project.teamSize || stats?.memberCount || 2} MEMBERS</span>
            </div>
            <h1 className="text-3xl font-bold text-[#172B4D] tracking-tight">
              {project.name}
            </h1>
            <div className="flex items-center gap-3 text-xs font-medium text-[#5E6C84]">
               <span>Created by {project.createdBy?.name || 'Project Manager'}</span>
               <span>•</span>
               <span>Last updated 2 hours ago</span>
            </div>
          </div>
          
          <div className="flex items-center gap-3">
             {isScrum ? (
                <Link to={`/dashboard/backlog/${project.id}`} className="bg-white border border-[#DFE1E6] text-[#42526E] px-4 py-2 rounded-[3px] text-sm font-bold hover:bg-[#F4F5F7] transition-all flex items-center gap-2 shadow-sm">
                   <ListTodo size={16} /> Backlog
                </Link>
             ) : (
                <Link to={`/dashboard/roadmap/${project.id}`} className="bg-white border border-[#DFE1E6] text-[#42526E] px-4 py-2 rounded-[3px] text-sm font-bold hover:bg-[#F4F5F7] transition-all flex items-center gap-2 shadow-sm">
                   <Map size={16} /> Roadmap
                </Link>
             )}
             <Link to={`/dashboard/insights/${project.id}`} className="bg-white border border-[#DFE1E6] text-[#42526E] px-4 py-2 rounded-[3px] text-sm font-bold hover:bg-[#F4F5F7] transition-all flex items-center gap-2 shadow-sm">
                <BarChart3 size={16} /> Reports
             </Link>
             <Link 
               to={isScrum ? `/dashboard/sprint-board/${project.id}` : `/dashboard/project/${project.id}`}
               className="bg-[#0052CC] text-white px-4 py-2 rounded-[3px] text-sm font-bold hover:bg-[#003484] transition-all flex items-center gap-2 shadow-sm"
             >
               <Monitor size={16} /> Open Board
             </Link>
          </div>
        </div>
      </div>

      {/* PROJECT NAVIGATION */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mt-8">
         <Link to={isScrum ? `/dashboard/sprint-board/${project.id}` : `/dashboard/project/${project.id}`} className="bg-white border border-[#DFE1E6] p-4 rounded-lg hover:shadow-md hover:border-[#0052CC] transition-all group">
            <Layout size={20} className="text-[#0052CC] mb-3 group-hover:scale-110 transition-transform" />
            <h4 className="text-sm font-bold text-[#172B4D] mb-1">Board</h4>
            <p className="text-[10px] text-[#5E6C84] uppercase">Open active board</p>
         </Link>

          {isScrum ? (
            <Link to={`/dashboard/backlog/${project.id}`} className="bg-white border border-[#DFE1E6] p-4 rounded-lg hover:shadow-md hover:border-[#0052CC] transition-all group">
               <ListTodo size={20} className="text-[#403294] mb-3 group-hover:scale-110 transition-transform" />
               <h4 className="text-sm font-bold text-[#172B4D] mb-1">Backlog</h4>
               <p className="text-[10px] text-[#5E6C84] uppercase">Manage sprint tasks</p>
            </Link>
          ) : (
           <Link to={`/dashboard/roadmap/${project.id}`} className="bg-white border border-[#DFE1E6] p-4 rounded-lg hover:shadow-md hover:border-[#0052CC] transition-all group">
              <Map size={20} className="text-[#403294] mb-3 group-hover:scale-110 transition-transform" />
              <h4 className="text-sm font-bold text-[#172B4D] mb-1">Roadmap</h4>
              <p className="text-[10px] text-[#5E6C84] uppercase">View milestones</p>
           </Link>
         )}

         {!isScrum && (
           <Link to={`/dashboard/insights/${project.id}`} className="bg-white border border-[#DFE1E6] p-4 rounded-lg hover:shadow-md hover:border-[#0052CC] transition-all group">
              <GitPullRequest size={20} className="text-[#36B37E] mb-3 group-hover:scale-110 transition-transform" />
              <h4 className="text-sm font-bold text-[#172B4D] mb-1">Delivery Flow</h4>
              <p className="text-[10px] text-[#5E6C84] uppercase">Track delivery</p>
           </Link>
         )}

         {isScrum && (
           <Link to={`/dashboard/roadmap/${project.id}`} className="bg-white border border-[#DFE1E6] p-4 rounded-lg hover:shadow-md hover:border-[#0052CC] transition-all group">
              <Map size={20} className="text-[#FF8B00] mb-3 group-hover:scale-110 transition-transform" />
              <h4 className="text-sm font-bold text-[#172B4D] mb-1">Roadmap</h4>
              <p className="text-[10px] text-[#5E6C84] uppercase">View milestones</p>
           </Link>
         )}


         <Link to={`/dashboard/insights/${project.id}`} className="bg-white border border-[#DFE1E6] p-4 rounded-lg hover:shadow-md hover:border-[#0052CC] transition-all group">
            <BarChart3 size={20} className="text-[#FF5630] mb-3 group-hover:scale-110 transition-transform" />
            <h4 className="text-sm font-bold text-[#172B4D] mb-1">Reports</h4>
            <p className="text-[10px] text-[#5E6C84] uppercase">Sprint analytics</p>
         </Link>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 mt-6">
         {/* MAIN CONTENT (ABOUT & TEAM) */}
         <div className="lg:col-span-2 space-y-6">
            <div className="bg-white p-6 rounded-lg border border-[#DFE1E6] shadow-sm">
               <h3 className="text-sm font-bold text-[#172B4D] mb-4">About Project</h3>
               <p className="text-sm text-[#42526E] leading-relaxed mb-6">
                 {project.description || project.objective || 'This project focuses on workflow automation and sprint-based delivery management. It provides a structured environment for tracking tasks and milestones.'}
               </p>
               
               <h3 className="text-sm font-bold text-[#172B4D] mb-4">Current Focus</h3>
               <div className="text-sm text-[#42526E] leading-relaxed">
                 {isScrum ? (
                   stats?.activeSprint ? (
                      <>
                         <p className="mb-2">{stats.activeSprint.name} currently targets:</p>
                         <ul className="list-disc pl-5 space-y-1">
                            <li>Core task transitions</li>
                            <li>Delivery of planned user stories</li>
                            <li>Sprint completion objectives</li>
                         </ul>
                      </>
                   ) : (
                      <p>No active sprint at the moment. Focus is on backlog grooming and planning.</p>
                   )
                 ) : (
                   <p>Continuous delivery flow is active. Focus on moving items through the Kanban board to maintain steady throughput.</p>
                 )}
               </div>
            </div>

            {/* COMPACT METADATA */}
            <div className="bg-white p-6 rounded-lg border border-[#DFE1E6] shadow-sm">
               <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                  <div>
                    <p className="text-[10px] font-bold text-[#5E6C84] uppercase mb-1">Category</p>
                    <p className="text-sm font-bold text-[#172B4D]">{project.category || 'Software'}</p>
                  </div>
                  <div>
                    <p className="text-[10px] font-bold text-[#5E6C84] uppercase mb-1">Visibility</p>
                    <p className="text-sm font-bold text-[#172B4D]">{project.visibility || 'Public'}</p>
                  </div>
                  <div>
                    <p className="text-[10px] font-bold text-[#5E6C84] uppercase mb-1">Deadline</p>
                    <p className="text-sm font-bold text-[#172B4D]">{project.deadline ? new Date(project.deadline).toLocaleDateString() : '30/4/2026'}</p>
                  </div>
                  <div>
                    <p className="text-[10px] font-bold text-[#5E6C84] uppercase mb-1">Team Size</p>
                    <p className="text-sm font-bold text-[#172B4D]">{project.teamSize || stats?.memberCount || 2} Members</p>
                  </div>
               </div>
            </div>
         </div>

         {/* SIDEBAR (SPRINT PROGRESS & OWNERSHIP) */}
         <div className="space-y-6">
            <div className="bg-[#0052CC] text-white p-6 rounded-lg relative overflow-hidden shadow-md">
               <Activity size={100} className="absolute -right-6 -bottom-6 opacity-10" />
               <div className="relative z-10">
                  <h3 className="text-sm font-bold mb-4">{isScrum ? (stats?.activeSprint ? stats.activeSprint.name : 'Sprint Progress') : 'Flow Progress'}</h3>
                  <div className="flex items-baseline gap-2 mb-2">
                     <span className="text-3xl font-black">{stats?.completionRate || 0}%</span>
                     <span className="text-xs font-bold opacity-80">Complete</span>
                  </div>
                  <div className="w-full h-2 bg-white/20 rounded-full overflow-hidden mb-4">
                     <div className="h-full bg-white rounded-full transition-all duration-1000" style={{ width: `${stats?.completionRate || 0}%` }} />
                  </div>
                  <div className="space-y-1">
                     <p className="text-xs opacity-90">{stats?.completedTasks || 0}/{stats?.totalTasks || 0} tasks done</p>
                     {isScrum && (
                       <p className="text-xs opacity-90">
                         {stats?.activeSprint?.endDate ? 
                           `${Math.max(0, Math.ceil((new Date(stats.activeSprint.endDate).getTime() - new Date().getTime()) / (1000 * 3600 * 24)))} days remaining` : 
                           '5 days remaining'}
                       </p>
                     )}
                  </div>
               </div>
            </div>

            <div className="bg-white border border-[#DFE1E6] p-6 rounded-lg shadow-sm">
               <h3 className="text-sm font-bold text-[#172B4D] mb-4">Project Lead</h3>
               <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-full bg-[#6554C0] flex items-center justify-center text-white font-bold shadow-sm">
                     {project.createdBy?.name?.charAt(0) || 'P'}
                  </div>
                  <div>
                     <p className="text-sm font-bold text-[#172B4D]">{project.createdBy?.name || 'Project Manager'}</p>
                     <p className="text-[11px] text-[#5E6C84]">{project.createdBy?.email || 'admin@example.com'}</p>
                  </div>
               </div>
            </div>
         </div>
      </div>
    </div>
  );
};

export default ProjectDetails;
