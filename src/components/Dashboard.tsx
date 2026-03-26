import React, { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Plus, Layout, Clock, ChevronRight, LogOut, Search, Trash2, User, Settings, ShieldCheck } from "lucide-react";
import { AnimatePresence, motion } from "framer-motion";
import { supabase } from "../lib/supabase";

interface Project {
  id: string;
  name: string;
  updated_at: string;
  files: Record<string, string>;
}

interface DashboardProps {
  onOpenProject: (project: Project) => void;
  onCreateNew: () => void;
}

const Dashboard: React.FC<DashboardProps> = ({ onOpenProject, onCreateNew }) => {
  const navigate = useNavigate();
  const [projects, setProjects] = useState<Project[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [showProfileMenu, setShowProfileMenu] = useState(false);
  const [showLogoutConfirm, setShowLogoutConfirm] = useState(false);
  const [userEmail, setUserEmail] = useState<string | null>(null);

  useEffect(() => {
    fetchProjects();
  }, []);

  const fetchProjects = async () => {
    try {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) return;
      setUserEmail(user.email || null);

      const { data, error } = await supabase
        .from("projects")
        .select("*")
        .eq("user_id", user.id)
        .order("updated_at", { ascending: false });

      if (error) throw error;
      setProjects(data || []);
    } catch (err) {
      console.error("Error fetching projects:", err);
    } finally {
      setLoading(false);
    }
  };

  const deleteProject = async (id: string, e: React.MouseEvent) => {
    e.stopPropagation();
    if (!confirm("Are you sure you want to delete this project?")) return;

    try {
      const { error } = await supabase.from("projects").delete().eq("id", id);
      if (error) throw error;
      setProjects((prev: Project[]) => prev.filter((p: Project) => p.id !== id));
    } catch (err) {
      console.error("Error deleting project:", err);
    }
  };

  const filteredProjects = projects.filter((p: Project) => 
    p.name.toLowerCase().includes(search.toLowerCase())
  );

  return (
    <div className="min-h-screen bg-[#0a0a0c] text-white p-8">
      <div className="max-w-6xl mx-auto">
        {/* Header */}
        <header className="flex items-center justify-between mb-12 relative">
          <div>
            <div className="flex items-center gap-3 mb-2">
              <div className="w-10 h-10 bg-emerald-500/10 border border-emerald-500/20 rounded-xl flex items-center justify-center">
                <Layout className="w-5 h-5 text-emerald-500" />
              </div>
              <h1 className="text-3xl font-bold bg-gradient-to-r from-white to-white/60 bg-clip-text text-transparent">My Projects</h1>
            </div>
            <div className="flex items-center gap-3 text-white/40 text-xs">
              <p>Manage and edit your AI-powered websites</p>
              <div className="w-1 h-1 rounded-full bg-white/10" />
              <span className="font-mono text-emerald-500/80">{projects.length} PROJECTS</span>
            </div>
          </div>
          
          <div className="flex items-center gap-4">
            <div className="relative">
              <button 
                onClick={() => setShowProfileMenu(!showProfileMenu)}
                className="w-12 h-12 rounded-xl bg-white/5 border border-white/10 flex items-center justify-center hover:bg-white/10 hover:border-white/20 transition-all group overflow-hidden"
              >
                {userEmail ? (
                  <div className="text-emerald-500 font-bold text-lg">{userEmail[0].toUpperCase()}</div>
                ) : (
                  <User className="w-5 h-5 text-white/40 group-hover:text-white transition-colors" />
                )}
              </button>

              <AnimatePresence>
                {showProfileMenu && (
                  <>
                    <motion.div 
                      initial={{ opacity: 0 }}
                      animate={{ opacity: 1 }}
                      exit={{ opacity: 0 }}
                      onClick={() => setShowProfileMenu(false)}
                      className="fixed inset-0 z-40"
                    />
                    <motion.div 
                      initial={{ opacity: 0, scale: 0.95, y: 10, x: 20 }}
                      animate={{ opacity: 1, scale: 1, y: 0, x: 0 }}
                      exit={{ opacity: 0, scale: 0.95, y: 10, x: 20 }}
                      className="absolute right-0 top-14 w-64 bg-[#121216] border border-white/10 rounded-2xl shadow-2xl z-50 overflow-hidden"
                    >
                      <div className="p-4 border-b border-white/5 bg-white/[0.02]">
                        <p className="text-[10px] font-bold uppercase tracking-widest text-white/30 mb-1">Signed in as</p>
                        <p className="text-xs text-white truncate">{userEmail}</p>
                      </div>
                      
                      <div className="p-2">
                        <button 
                          onClick={() => navigate("/settings/personal")}
                          className="w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-xs text-white/60 hover:text-white hover:bg-white/5 transition-all"
                        >
                          <Settings className="w-4 h-4" /> Personal Settings
                        </button>
                        <button 
                          onClick={() => navigate("/settings/integrations")}
                          className="w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-xs text-white/60 hover:text-white hover:bg-white/5 transition-all"
                        >
                          <ShieldCheck className="w-4 h-4" /> Integration Settings
                        </button>
                      </div>

                      <div className="p-2 border-t border-white/5">
                        <button 
                          onClick={() => { setShowProfileMenu(false); setShowLogoutConfirm(true); }}
                          className="w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-xs text-red-400 hover:bg-red-400/10 transition-all"
                        >
                          <LogOut className="w-4 h-4" /> Sign Out
                        </button>
                      </div>
                    </motion.div>
                  </>
                )}
              </AnimatePresence>
            </div>
          </div>
        </header>

        {/* Search */}
        <div className="flex items-center justify-between gap-4 mb-8">
          <div className="relative flex-1">
            <Search className="absolute left-4 top-1/2 -translate-y-1/2 w-4 h-4 text-white/20" />
            <input 
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search projects..."
              className="w-full bg-[#121216] border border-white/10 rounded-2xl pl-12 pr-4 py-3 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500/10 transition-all"
            />
          </div>
          <button 
            onClick={onCreateNew}
            className="px-6 py-3 bg-emerald-500 hover:bg-emerald-400 text-emerald-950 font-bold rounded-xl transition-all shadow-lg shadow-emerald-500/20 flex items-center gap-2 shrink-0"
          >
            <Plus className="w-5 h-5" />
            New Project
          </button>
        </div>

        {/* Project Grid */}
        {loading ? (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {[1, 2, 3].map(i => (
              <div key={i} className="h-48 bg-[#121216] border border-white/5 rounded-3xl animate-pulse" />
            ))}
          </div>
        ) : filteredProjects.length > 0 ? (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {filteredProjects.map((project: Project) => (
              <motion.div
                key={project.id}
                whileHover={{ y: -4 }}
                onClick={() => onOpenProject(project)}
                className="group bg-[#121216] border border-white/10 rounded-3xl p-6 cursor-pointer hover:border-emerald-500/30 transition-all relative overflow-hidden shadow-xl"
              >
                <div className="absolute top-0 right-0 p-4 opacity-0 group-hover:opacity-100 transition-opacity">
                  <button 
                    onClick={(e) => deleteProject(project.id, e)}
                    className="p-2 bg-red-500/10 text-red-400 rounded-lg hover:bg-red-500/20 transition-colors"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>

                <div className="w-12 h-12 bg-white/5 rounded-2xl flex items-center justify-center mb-4 group-hover:bg-emerald-500/10 transition-colors">
                  <Layout className="w-6 h-6 text-white/20 group-hover:text-emerald-500 transition-colors" />
                </div>
                
                <h3 className="text-lg font-bold mb-1 group-hover:text-emerald-400 transition-colors">{project.name}</h3>
                <div className="flex items-center gap-2 text-white/40 text-xs mb-6">
                  <Clock className="w-3 h-3" />
                  {new Date(project.updated_at).toLocaleDateString()}
                </div>

                <div className="flex items-center justify-between text-xs font-bold uppercase tracking-widest text-white/20">
                  <span>{Object.keys(project.files).length} Files</span>
                  <ChevronRight className="w-4 h-4 group-hover:translate-x-1 transition-transform text-emerald-500" />
                </div>
              </motion.div>
            ))}
          </div>
        ) : (
          <div className="text-center py-32 border-2 border-dashed border-white/5 rounded-3xl bg-[#121216]/30">
            <Layout className="w-12 h-12 text-white/10 mx-auto mb-4" />
            <h3 className="text-xl font-bold mb-2">No projects found</h3>
            <p className="text-white/30 text-sm mb-8">Start your first project with AI generation</p>
            <button 
              onClick={onCreateNew}
              className="px-6 py-3 bg-white/5 border border-white/10 hover:bg-white/10 rounded-xl transition-all font-bold text-sm"
            >
              Create Your First Project
            </button>
          </div>
        )}
      </div>
      {/* Logout Confirmation Modal */}
      <AnimatePresence>
        {showLogoutConfirm && (
          <div className="fixed inset-0 z-[100] flex items-center justify-center p-4">
            <motion.div 
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setShowLogoutConfirm(false)}
              className="absolute inset-0 bg-black/60 backdrop-blur-sm"
            />
            <motion.div 
              initial={{ opacity: 0, scale: 0.95, y: 20 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.95, y: 20 }}
              className="relative w-full max-w-sm bg-[#121216] border border-white/10 rounded-3xl p-8 shadow-2xl overflow-hidden"
            >
              <div className="absolute top-0 left-0 w-full h-1 bg-gradient-to-r from-transparent via-red-500/50 to-transparent" />
              
              <div className="w-16 h-16 bg-red-500/10 rounded-2xl flex items-center justify-center mx-auto mb-6 border border-red-500/20">
                <LogOut className="w-8 h-8 text-red-500" />
              </div>
              
              <h3 className="text-xl font-bold text-center mb-2">Sign Out?</h3>
              <p className="text-white/40 text-sm text-center mb-8">Are you sure you want to sign out? You'll need to log back in to access your projects.</p>
              
              <div className="grid grid-cols-2 gap-3">
                <button 
                  onClick={() => setShowLogoutConfirm(false)}
                  className="px-6 py-3 bg-white/5 border border-white/10 hover:bg-white/10 text-white font-bold rounded-xl transition-all text-sm"
                >
                  Cancel
                </button>
                <button 
                  onClick={() => supabase.auth.signOut()}
                  className="px-6 py-3 bg-red-500 hover:bg-red-400 text-white font-bold rounded-xl transition-all text-sm shadow-lg shadow-red-500/20"
                >
                  Sign Out
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
};

export default Dashboard;
