import React, { useState, useEffect, useRef } from 'react';
import {
   BarChart2,
   ChevronDown,
   Search,
   Layout,
   Layers,
   Zap,
   Map,
   ExternalLink,
   Settings,
   Menu,
   Bell,
   PlusCircle,
   Home
} from 'lucide-react';
import { Link, useLocation, Outlet, useNavigate, useParams } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import api from '../services/api';
import type { Project, Task } from '../types';
import CreateIssueModal from '../components/CreateIssueModal';
import CreateProjectModal from '../components/CreateProjectModal';
import TaskDetailModal from '../components/TaskDetailModal';
import { useNotifications } from '../context/NotificationContext';
import Toast from '../components/Toast';

import projectLogo from '../assets/logo-flowtrack.png';

const DashboardLayout: React.FC = () => {
   const { user: authUser, logout } = useAuth();
   const { notifications, activeToast, setActiveToast, markAsRead, markAllAsRead } = useNotifications();
   const unreadCount = notifications.filter(n => !n.read).length;
   const location = useLocation();
   const navigate = useNavigate();
   const params = useParams();

   const [projects, setProjects] = useState<Project[]>([]);
   const [recentTasks, setRecentTasks] = useState<Task[]>([]);
   const [activeDropdown, setActiveDropdown] = useState<string | null>(null);
   const [isCreateModalOpen, setIsCreateModalOpen] = useState(false);
   const [isCreateProjectModalOpen, setIsCreateProjectModalOpen] = useState(false);
   const [isDetailModalOpen, setIsDetailModalOpen] = useState(false);
   const [activeTaskId, setActiveTaskId] = useState<number | null>(null);
   const [activeTaskProjectId, setActiveTaskProjectId] = useState<number | null>(null);

   // Search State
   const [searchQuery, setSearchQuery] = useState('');
   const [searchResults, setSearchResults] = useState<{ projects: Project[], tasks: Task[] }>({ projects: [], tasks: [] });
   const [isSearchLoading, setIsSearchLoading] = useState(false);
   const [showSearchResults, setShowSearchResults] = useState(false);

   const leftNavRef = useRef<HTMLDivElement>(null);
   const rightNavRef = useRef<HTMLDivElement>(null);
   const sidebarRef = useRef<HTMLElement>(null);

   useEffect(() => {
      console.log("[DashboardLayout] Current Path:", location.pathname);
      
      // Safety: If user lands on a project-specific path but no project is found, redirect to projects list
      // But if they are at /dashboard, keep them there (System Overview)
      if (location.pathname.startsWith('/dashboard/project/') && !params.id) {
         navigate('/dashboard/projects');
      }
      
      fetchData();
      const interval = setInterval(fetchData, 60000); // Poll every 60s (projects only)

      const handleClickOutside = (event: MouseEvent) => {
         const isOutsideLeft = leftNavRef.current && !leftNavRef.current.contains(event.target as Node);
         const isOutsideRight = rightNavRef.current && !rightNavRef.current.contains(event.target as Node);
         const isOutsideSidebar = sidebarRef.current && !sidebarRef.current.contains(event.target as Node);

         if (isOutsideLeft && isOutsideRight && isOutsideSidebar) {
            setActiveDropdown(null);
            setShowSearchResults(false);
         }
      };
      document.addEventListener('mousedown', handleClickOutside);
      return () => {
         document.removeEventListener('mousedown', handleClickOutside);
         clearInterval(interval);
      };
   }, []);

   useEffect(() => {
      const delayDebounceFn = setTimeout(() => {
         if (searchQuery.trim().length >= 2) {
            handleSearch();
         } else {
            setSearchResults({ projects: [], tasks: [] });
            setShowSearchResults(false);
         }
      }, 300);

      return () => clearTimeout(delayDebounceFn);
   }, [searchQuery]);

   const handleSearch = async () => {
      setIsSearchLoading(true);
      try {
         const res = await api.get(`/search?query=${searchQuery}`);
         setSearchResults(res.data);
         setShowSearchResults(true);
      } catch (err) {
         console.error("Search error:", err);
      } finally {
         setIsSearchLoading(false);
      }
   };

   const fetchData = async () => {
      try {
         const projRes = await api.get('/projects');
         setProjects(projRes.data);
         // Fetch recent tasks only on initial load for the "Your work" nav dropdown
         if (recentTasks.length === 0) {
            const taskRes = await api.get('/tasks');
            setRecentTasks(taskRes.data.slice(0, 5));
         }
      } catch (err) { console.error("Error fetching projects:", err); }
   };



   const currentProjectId = params.id || null;
   const currentProject = projects.find(p => p.id === Number(currentProjectId));

   // Consolidated Navigation Logic
   const getProjectDashboardPath = (p: Project) => {
      return `/dashboard/project-details/${p.id}`;
   };

   const navItems = [
      {
         name: 'Your work', id: 'work', sub: recentTasks.map(t => ({
            name: t.title,
            path: t.project ? getProjectDashboardPath(t.project) : `/dashboard/project-details/${t.projectId}`,
            taskId: t.id,
            projectId: t.projectId,
            icon: <Zap size={14} className="text-[#36B37E]" />
         }))
      },
      {
         name: 'Projects',
         id: 'projects',
         sub: [
            ...projects.map(p => ({
               name: p.name,
               path: getProjectDashboardPath(p)
            })),
            { divider: true },
            { name: 'Create Project', path: '/dashboard/projects', icon: <PlusCircle size={14} />, special: true },
            { name: 'View All Projects', path: '/dashboard/projects', icon: <ExternalLink size={14} /> }
         ]
      },
      { name: 'Filters', id: 'filters', sub: [{ name: 'Assigned to me', path: '/dashboard/my-tasks' }, { name: 'Recent Filters', divider: true }] },
      { name: 'Dashboards', id: 'dashboards', sub: [{ name: 'System Overview', path: '/dashboard' }] },
   ];

    // Enhanced Context Detection - use startsWith to avoid partial matches (like 'projects' matching 'project')
    const isKanbanRoute = location.pathname.startsWith('/dashboard/project/');
    const isScrumRoute = location.pathname.startsWith('/dashboard/sprint-board/') || location.pathname.startsWith('/dashboard/backlog/');
 
    const projectTemplate = (currentProject?.projectType || '').toUpperCase().trim() || 
                           (isKanbanRoute ? 'KANBAN' : 
                            isScrumRoute ? 'SCRUM' : 
                            null);

   const sidebarGroups = [
      {
         title: 'Planning',
         links: [
            { name: 'Workspace Home', key: 'dashboard', icon: <Home size={18} />, path: () => '/dashboard', isGlobal: true },
            { name: 'Project Portfolio', key: 'projects', icon: <Layers size={18} />, path: () => '/dashboard/projects', isGlobal: true },
            { name: 'Roadmap', key: 'roadmap', icon: <Map size={18} />, path: (id: string) => `/dashboard/roadmap/${id}` },
             // Show Board ONLY for Kanban projects
             ...(projectTemplate === 'KANBAN' ? [
                { name: 'Board', key: 'project', icon: <Layout size={18} />, path: (id: string) => `/dashboard/project/${id}` },
             ] : []),
 
             // Show Backlog/Sprint ONLY for Scrum projects
             ...(projectTemplate === 'SCRUM' ? [
                { name: 'Backlog', key: 'backlog', icon: <Layers size={18} />, path: (id: string) => `/dashboard/backlog/${id}` },
                { name: 'Active Sprint', key: 'sprint-board', icon: <Zap size={18} />, path: (id: string) => `/dashboard/sprint-board/${id}` },
             ] : []),
         ]
      },
      {
         title: 'Reporting',
         links: [
            { name: 'Insights', key: 'insights', icon: <BarChart2 size={18} />, path: (id: string) => `/dashboard/insights/${id}` }
         ]
      },
      ...((authUser?.role === 'MANAGER' || authUser?.role === 'ADMIN') ? [
         {
            title: 'Administration',
            links: [
               { name: 'Management Console', key: 'management-console', icon: <Settings size={18} />, path: () => '/dashboard/management-console', isGlobal: true }
            ]
         }
      ] : [])
   ];

   return (
      <div className="flex flex-col h-screen overflow-hidden font-sans bg-white">
         {/* Global Top Navigation */}
         <header className="top-navigation flex items-center justify-between px-4 bg-[#0747A6] h-[48px] shrink-0 z-[5000] border-b border-[#ffffff1a] overflow-visible" style={{ backgroundColor: '#0747A6' }}>
            <div className="flex items-center gap-2">
               <button className="p-1.5 hover:bg-white/10 rounded-md transition-colors text-white lg:hidden">
                  <Menu size={18} />
               </button>
               <Link to="/dashboard" className="flex items-center gap-2 px-2 hover:bg-white/10 rounded-md transition-colors py-1 group">
                  <img src={projectLogo} alt="Logo" className="h-5 w-auto" />
                  <span className="text-white font-bold text-[16px] tracking-tight">FlowTrack</span>
               </Link>
            </div>

            <div className="hidden lg:flex items-center gap-0.5 flex-1 px-4 overflow-visible" ref={leftNavRef}>
               {navItems.map(item => (
                  <div key={item.id} className="relative">
                     <button
                        onClick={() => setActiveDropdown(activeDropdown === item.id ? null : item.id)}
                        className={`px-2.5 py-1.5 flex items-center gap-1 text-[13px] font-semibold transition-colors rounded-md ${activeDropdown === item.id ? 'bg-white/20 text-white' : 'text-white/80 hover:bg-white/10 hover:text-white'}`}
                     >
                        {item.name} <ChevronDown size={12} className={`transition-transform duration-200 ${activeDropdown === item.id ? 'rotate-180' : ''}`} />
                     </button>

                     {item.sub && activeDropdown === item.id && (
                        <div className="absolute top-[calc(100%+4px)] left-0 w-64 bg-white border border-[#DFE1E6] rounded-md shadow-2xl py-2 z-[6000] animate-in fade-in slide-in-from-top-2 duration-200">
                           <div className="px-3 py-1 mb-1">
                              <p className="text-[10px] font-bold text-[#6B778C] uppercase tracking-wider">Explore {item.name}</p>
                           </div>
                           {item.sub.map((sub: any, i: number) => (
                              sub.divider ? <div key={i} className="my-1 border-t border-[#F4F5F7]" /> :
                                 <button
                                    key={i}
                                    onClick={() => {
                                       if (sub.taskId) {
                                          setActiveTaskId(sub.taskId);
                                          setActiveTaskProjectId(sub.projectId);
                                          setIsDetailModalOpen(true);
                                       } else {
                                          navigate(sub.path);
                                       }
                                       setActiveDropdown(null);
                                    }}
                                    className={`w-full flex items-center gap-3 px-4 py-1.5 text-[13px] ${sub.special ? 'text-[#0052CC] font-bold' : 'text-[#172B4D]'} hover:bg-[#F4F5F7] transition-colors`}
                                 >
                                    {sub.icon && <span className="text-[#42526E] shrink-0">{sub.icon}</span>}
                                    <span className="truncate">{sub.name}</span>
                                 </button>
                           ))}
                        </div>
                     )}
                  </div>
               ))}
            </div>

            <div className="flex items-center gap-2" ref={rightNavRef}>
               <div className="relative hidden md:flex items-center group">
                  <Search size={14} className="absolute left-3 text-white/50 group-focus-within:text-white transition-colors" />
                  <input
                     className="bg-white/10 border-2 border-transparent focus:bg-white/20 focus:border-white/30 rounded-md py-1 pl-9 pr-4 text-[13px] w-48 lg:w-64 text-white placeholder:text-white/50 transition-all outline-none"
                     placeholder="Search projects or tasks (e.g. FT-9)..."
                     value={searchQuery}
                     onChange={(e) => setSearchQuery(e.target.value)}
                     onFocus={() => searchQuery.length >= 2 && setShowSearchResults(true)}
                  />

                  {showSearchResults && (searchQuery.length >= 2) && (
                     <div className="absolute top-[calc(100%+8px)] left-0 w-[350px] bg-white border border-[#DFE1E6] rounded-md shadow-2xl z-[6000] animate-in fade-in slide-in-from-top-2 duration-200 overflow-hidden">
                        <div className="max-h-[450px] overflow-y-auto custom-scrollbar">
                           {isSearchLoading ? (
                              <div className="p-4 text-center text-[12px] text-[#5E6C84] flex items-center justify-center gap-2">
                                 <div className="w-3 h-3 border-2 border-[#0052CC] border-t-transparent rounded-full animate-spin"></div> Searching...
                              </div>
                           ) : (
                              <>
                                 {searchResults.projects.length === 0 && searchResults.tasks.length === 0 ? (
                                    <div className="p-8 text-center">
                                       <Search size={32} className="mx-auto text-[#DFE1E6] mb-2" />
                                       <p className="text-[13px] font-medium text-[#172B4D]">No results found</p>
                                       <p className="text-[11px] text-[#5E6C84]">Try a different keyword or ticket ID</p>
                                    </div>
                                 ) : (
                                    <>
                                       {searchResults.projects.length > 0 && (
                                          <div className="py-2">
                                             <div className="px-4 py-1 text-[10px] font-bold text-[#6B778C] uppercase tracking-wider">Projects</div>
                                             {searchResults.projects.map(p => (
                                                <button
                                                   key={p.id}
                                                   onClick={() => {
                                                      navigate(getProjectDashboardPath(p));
                                                      setShowSearchResults(false);
                                                      setSearchQuery('');
                                                   }}
                                                   className="w-full flex items-center gap-3 px-4 py-2 hover:bg-[#F4F5F7] transition-colors group"
                                                >
                                                   <div className="w-8 h-8 rounded bg-[#DEEBFF] flex items-center justify-center shrink-0 group-hover:bg-[#B3D4FF] transition-colors">
                                                      <Layout size={14} className="text-[#0052CC]" />
                                                   </div>
                                                   <div className="text-left min-w-0">
                                                      <p className="text-[13px] font-semibold text-[#172B4D] truncate">{p.name}</p>
                                                      <p className="text-[11px] text-[#5E6C84] truncate">Software Project</p>
                                                   </div>
                                                </button>
                                             ))}
                                          </div>
                                       )}

                                       {searchResults.tasks.length > 0 && (
                                          <div className="py-2 border-t border-[#F4F5F7]">
                                             <div className="px-4 py-1 text-[10px] font-bold text-[#6B778C] uppercase tracking-wider">Tasks</div>
                                             {searchResults.tasks.map(t => (
                                                <button
                                                   key={t.id}
                                                   onClick={() => {
                                                      setActiveTaskId(t.id);
                                                      setIsDetailModalOpen(true);
                                                      setShowSearchResults(false);
                                                      setSearchQuery('');
                                                   }}
                                                   className="w-full flex items-center gap-3 px-4 py-2 hover:bg-[#F4F5F7] transition-colors group"
                                                >
                                                   <div className="w-8 h-8 rounded bg-[#E3FCEF] flex items-center justify-center shrink-0 group-hover:bg-[#ABF5D1] transition-colors">
                                                      <Zap size={14} className="text-[#36B37E]" />
                                                   </div>
                                                   <div className="text-left min-w-0">
                                                      <div className="flex items-center gap-2">
                                                         <span className="text-[10px] font-bold text-[#5E6C84] uppercase">FT-{t.id}</span>
                                                         <p className="text-[13px] font-semibold text-[#172B4D] truncate">{t.title}</p>
                                                      </div>
                                                      <p className="text-[11px] text-[#5E6C84] truncate">{t.status?.replace('_', ' ') || 'Backlog'}</p>
                                                   </div>
                                                </button>
                                             ))}
                                          </div>
                                       )}
                                    </>
                                 )}
                              </>
                           )}
                        </div>
                        <div className="p-2 bg-[#F4F5F7] border-t border-[#DFE1E6] text-center">
                           <p className="text-[10px] text-[#5E6C84] font-medium italic">Search tip: Use "FT-9" for direct task lookup</p>
                        </div>
                     </div>
                  )}
               </div>

               <div className="relative ml-2">
                  <button
                     onClick={() => {
                        if (authUser?.role === 'MANAGER') {
                           setActiveDropdown(activeDropdown === 'create' ? null : 'create');
                        } else {
                           setIsCreateModalOpen(true);
                        }
                     }}
                     className="bg-white text-[#0747A6] px-3 py-1 rounded-[3px] font-bold text-[13px] hover:bg-white/90 transition-all flex items-center gap-1 shadow-md active:scale-95"
                  >
                     Create {authUser?.role === 'MANAGER' && <ChevronDown size={14} className={`transition-transform ${activeDropdown === 'create' ? 'rotate-180' : ''}`} />}
                  </button>

                  {activeDropdown === 'create' && authUser?.role === 'MANAGER' && (
                     <div className="absolute top-[calc(100%+8px)] left-0 w-48 bg-white border border-[#DFE1E6] rounded-md shadow-2xl py-2 z-[6000] animate-in fade-in slide-in-from-top-2 duration-200">
                        <button
                           onClick={() => { setIsCreateModalOpen(true); setActiveDropdown(null); }}
                           className="w-full text-left px-4 py-2 text-[13px] font-medium text-[#172B4D] hover:bg-[#F4F5F7] transition-colors flex items-center gap-2"
                        >
                           <div className="w-5 h-5 rounded bg-[#E3FCEF] flex items-center justify-center shrink-0">
                              <div className="w-2.5 h-2.5 rounded-sm bg-[#36B37E]"></div>
                           </div>
                           Create Task
                        </button>
                        <button
                           onClick={() => { setIsCreateProjectModalOpen(true); setActiveDropdown(null); }}
                           className="w-full text-left px-4 py-2 text-[13px] font-medium text-[#172B4D] hover:bg-[#F4F5F7] transition-colors flex items-center gap-2"
                        >
                           <div className="w-5 h-5 rounded bg-[#DEEBFF] flex items-center justify-center shrink-0">
                              <Layout size={12} className="text-[#0052CC]" />
                           </div>
                           Create Project
                        </button>
                     </div>
                  )}
               </div>

               <div className="relative">
                  <button
                     onClick={() => setActiveDropdown(activeDropdown === 'notifications' ? null : 'notifications')}
                     className={`p-1.5 rounded-md transition-colors text-white relative ml-1 ${activeDropdown === 'notifications' ? 'bg-white/20' : 'hover:bg-white/10'}`}
                  >
                     <Bell size={18} />
                     {unreadCount > 0 && (
                        <span className="absolute -top-1 -right-1 w-4 h-4 bg-[#DE350B] text-white text-[10px] font-bold rounded-full border-2 border-[#0747A6] flex items-center justify-center animate-in zoom-in duration-200">
                           {unreadCount > 9 ? '9+' : unreadCount}
                        </span>
                     )}
                  </button>

                  {activeDropdown === 'notifications' && (
                     <div className="absolute top-[calc(100%+8px)] right-0 w-80 bg-white border border-[#DFE1E6] rounded-md shadow-2xl py-0 z-[6000] animate-in zoom-in-95 duration-200 overflow-hidden">
                        <div className="px-4 py-3 border-b border-[#F4F5F7] bg-[#F4F5F7]/50 flex justify-between items-center">
                           <h3 className="text-[14px] font-bold text-[#172B4D]">Notifications</h3>
                           <button
                              onClick={markAllAsRead}
                              className="text-[11px] font-bold text-[#0052CC] hover:underline"
                           >
                              Mark all as read
                           </button>
                        </div>
                        <div className="max-h-96 overflow-y-auto custom-scrollbar">
                           {notifications.length > 0 ? (
                              notifications.map((notif) => (
                                 <div
                                    key={notif.id}
                                    onClick={() => markAsRead(notif.id)}
                                    className={`px-4 py-3 border-b border-[#F4F5F7] hover:bg-[#F4F5F7] transition-colors cursor-pointer group relative ${!notif.read ? 'bg-[#DEEBFF]/30' : ''}`}
                                 >
                                    <div className="flex gap-3">
                                       <div className={`w-8 h-8 rounded-full bg-white border border-[#DFE1E6] flex items-center justify-center shrink-0 shadow-sm group-hover:border-[#0052CC] transition-colors`}>
                                          {notif.iconId === 'zap' ? <Zap size={14} className="text-[#36B37E]" /> :
                                             notif.iconId === 'clock' ? <Bell size={14} className="text-[#FF991F]" /> :
                                                <Layout size={14} className="text-[#0052CC]" />}
                                       </div>
                                       <div className="flex-1 min-w-0">
                                          <div className="flex justify-between items-baseline mb-0.5">
                                             <p className={`text-[13px] ${!notif.read ? 'font-bold' : 'font-medium'} text-[#172B4D] truncate`}>{notif.title}</p>
                                             <span className="text-[10px] text-[#5E6C84] shrink-0">{new Date(notif.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</span>
                                          </div>
                                          <p className="text-[12px] text-[#42526E] line-clamp-2 leading-snug">{notif.message}</p>
                                       </div>
                                       {!notif.read && (
                                          <div className="w-2 h-2 bg-[#0052CC] rounded-full mt-2 shrink-0"></div>
                                       )}
                                    </div>
                                 </div>
                              ))) : (
                              <div className="py-10 text-center text-[#5E6C84] text-[13px]">
                                 No new notifications
                              </div>
                           )}
                        </div>
                        <div className="p-3 text-center border-t border-[#DFE1E6]">
                           <button className="text-[12px] font-bold text-[#42526E] hover:text-[#172B4D]">View all notifications</button>
                        </div>
                     </div>
                  )}
               </div>

               <div className="relative ml-1">
                  <button
                     onClick={() => setActiveDropdown(activeDropdown === 'profile' ? null : 'profile')}
                     className="w-7 h-7 rounded-full bg-[#00A3BF] flex items-center justify-center text-white text-[11px] font-bold shadow-sm ring-1 ring-white/20 hover:ring-white/40 transition-all"
                  >
                     {authUser?.name.charAt(0)}
                  </button>

                  {activeDropdown === 'profile' && (
                     <div className="absolute top-[calc(100%+8px)] right-0 w-[240px] bg-white border border-[#DFE1E6] rounded-[10px] shadow-[0_4px_16px_rgba(0,0,0,0.1)] py-3 z-[6000] animate-in zoom-in-95 duration-200">
                        <div className="flex items-center gap-3 px-4 py-2">
                           <div className="w-9 h-9 bg-[#0052CC] text-white rounded-full flex items-center justify-center font-bold text-sm shrink-0">
                              {authUser?.name.charAt(0)}
                           </div>
                           <div className="min-w-0">
                              <p className="text-[14px] font-bold text-[#172B4D] truncate">{authUser?.name}</p>
                              <p className="text-[12px] text-[#6B778C] truncate">{authUser?.email}</p>
                           </div>
                        </div>

                        <div className="h-[1px] bg-[#E6E6E6] my-2" />

                        <Link to="/dashboard/profile" onClick={() => setActiveDropdown(null)} className="block px-4 py-2 text-[14px] text-[#172B4D] hover:bg-[#F4F5F7] transition-colors">Profile</Link>
                        <Link to="/dashboard/settings" onClick={() => setActiveDropdown(null)} className="block px-4 py-2 text-[14px] text-[#172B4D] hover:bg-[#F4F5F7] transition-colors">Settings</Link>

                        <div className="h-[1px] bg-[#E6E6E6] my-2" />

                        <button onClick={logout} className="w-full text-left px-4 py-2 text-[14px] text-[#DE350B] font-medium hover:bg-[#F4F5F7] transition-colors">Logout</button>
                     </div>
                  )}
               </div>
            </div>
         </header>

         <div className="flex flex-1 overflow-hidden">
            {/* Sidebar Node */}
            <aside ref={sidebarRef} className="sidebar-node bg-[#F4F5F7] border-r border-[#DFE1E6] flex flex-col overflow-hidden transition-all duration-300 z-10">
               <div className="flex-1 overflow-y-auto custom-scrollbar p-4">
                  {/* Interactive Project Identity Selector */}
                  <div className="relative mb-6">
                     <button
                        onClick={() => setActiveDropdown(activeDropdown === 'sidebar-switch' ? null : 'sidebar-switch')}
                        className="w-full text-left p-2 hover:bg-[#EBECF0] rounded-md transition-colors group flex items-center justify-between"
                     >
                        <div className="flex items-center gap-3 min-w-0">
                           <div className="w-8 h-8 rounded bg-white border border-[#DFE1E6] flex items-center justify-center shadow-sm shrink-0">
                              <img src={projectLogo} alt="P" className="w-5 h-5 object-contain" />
                           </div>
                           <div className="flex flex-col min-w-0">
                              <span className="text-[14px] font-semibold text-[#172B4D] truncate">{currentProject?.name || 'Select Project'}</span>
                              <span className="text-[11px] font-medium text-[#5E6C84] truncate">Software Project</span>
                           </div>
                        </div>
                        <ChevronDown size={16} className={`text-[#5E6C84] transition-transform ${activeDropdown === 'sidebar-switch' ? 'rotate-180' : ''}`} />
                     </button>

                     {activeDropdown === 'sidebar-switch' && (
                        <div className="absolute top-full left-0 w-full mt-2 bg-white border border-[#DFE1E6] rounded-md shadow-lg py-2 z-[100] max-h-60 overflow-y-auto custom-scrollbar animate-in fade-in zoom-in-95 duration-200">
                           <p className="px-4 py-2 text-[11px] font-bold text-[#5E6C84] uppercase tracking-wider">Recent Projects</p>
                           {projects.map(p => (
                              <button
                                 key={p.id}
                                 onClick={() => {
                                    navigate(getProjectDashboardPath(p));
                                    setActiveDropdown(null);
                                 }}
                                 className="w-full text-left px-4 py-2 text-[13px] text-[#172B4D] hover:bg-[#F4F5F7] flex items-center gap-3 transition-colors"
                              >
                                 <div className="w-5 h-5 rounded bg-[#DEEBFF] flex items-center justify-center shrink-0"><Layout size={12} className="text-[#0052CC]" /></div>
                                 <span className="truncate font-medium">{p.name}</span>
                              </button>
                           ))}
                           <div className="border-t border-[#DFE1E6] mt-2 pt-2">
                              <Link
                                 to="/dashboard/projects"
                                 onClick={() => setActiveDropdown(null)}
                                 className="block px-4 py-2 text-[13px] font-semibold text-[#0052CC] hover:bg-[#F4F5F7] transition-colors"
                              >
                                 View All Projects
                              </Link>
                           </div>
                        </div>
                     )}
                  </div>

                  <div className="space-y-6">
                     {sidebarGroups.map(group => (
                        <div key={group.title} className="mb-4">
                           <p className="text-[11px] font-bold text-[#5E6C84] uppercase tracking-wider mb-2 px-3">{group.title}</p>
                           <div className="space-y-1">
                              {group.links.map(link => {
                                 // Precise isActive check to avoid false positives (e.g. 'projects' vs 'project')
                                 const isActive = (link as any).isGlobal 
                                    ? location.pathname === (link.path as any)()
                                    : link.key === 'project'
                                       ? location.pathname.startsWith('/dashboard/project/')
                                       : location.pathname.split('/').includes(link.key);

                                 // Only provide a path if a project is actively selected via ID in URL or state
                                 // EXCEPT for global links which always have a path
                                 const projectPath = (link as any).isGlobal ? (link.path as any)() : (currentProjectId ? (link.path as any)(currentProjectId) : null);

                                 return projectPath ? (
                                    <Link
                                       key={link.name}
                                       to={projectPath}
                                       className={`flex items-center gap-3 px-3 py-2 rounded-md text-[14px] transition-colors ${isActive ? 'bg-[#E9F2FF] text-[#0052CC] font-semibold' : 'text-[#42526E] hover:bg-[#EBECF0] hover:text-[#172B4D]'}`}
                                    >
                                       <span className={isActive ? 'text-[#0052CC]' : 'text-[#6B778C]'}>{link.icon}</span> {link.name}
                                    </Link>
                                 ) : (
                                    <div key={link.name} className="flex items-center gap-3 px-3 py-2 rounded-md text-[14px] text-[#A5ADBA] cursor-not-allowed">
                                       <span className="text-[#DFE1E6]">{link.icon}</span> {link.name}
                                    </div>
                                 );
                              })}
                           </div>
                        </div>
                     ))}
                  </div>
               </div>
            </aside>

            {/* Main Content Viewport */}
            <main className="main-viewport flex-1 overflow-y-auto custom-scrollbar bg-white">
               <Outlet />
            </main>
         </div>

         <CreateIssueModal
            isOpen={isCreateModalOpen} onClose={() => setIsCreateModalOpen(false)}
            projectId={Number(currentProjectId || 1)}
            onSuccess={(task, shouldView) => {
               fetchData();
               if (shouldView) {
                  setActiveTaskId(task.id);
                  setIsDetailModalOpen(true);
               }
            }}
         />

         {isDetailModalOpen && activeTaskId && (
            <TaskDetailModal
               taskId={activeTaskId} projectId={Number(activeTaskProjectId || currentProjectId || 1)}
               isOpen={isDetailModalOpen} onClose={() => { setIsDetailModalOpen(false); setActiveTaskProjectId(null); }}
               onUpdate={fetchData} onDelete={fetchData}
            />
         )}

         <CreateProjectModal
            isOpen={isCreateProjectModalOpen}
            onClose={() => setIsCreateProjectModalOpen(false)}
            onSuccess={() => fetchData()}
         />

         {activeToast && (
            <Toast
               title={activeToast.title}
               message={activeToast.message}
               type={activeToast.type}
               onClose={() => setActiveToast(null)}
            />
         )}
      </div>
   );
};

export default DashboardLayout;
