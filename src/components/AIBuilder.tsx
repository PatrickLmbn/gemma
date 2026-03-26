import React, { useState, useEffect, useRef } from "react";
import { useParams, useNavigate } from "react-router-dom";
import Editor from "@monaco-editor/react";
import { Send, Zap, Monitor, Code, Smartphone, Share2, Sparkles, CheckCircle2, Circle, Loader2, FileCode, Plus, Save, ArrowLeft, MoreHorizontal, History, Database } from "lucide-react";
import { motion, AnimatePresence } from "framer-motion";
import { generateCode } from "../lib/OpenRouterClient";
import type { ParsedResponse } from "../lib/OpenRouterClient";
import { supabase } from "../lib/supabase";

const INITIAL_CODE = `<!DOCTYPE html>
<html lang="en">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>React Workspace</title>
</head>
<body class="bg-[#0a0a0c] text-white">
    <div id="root"></div>
</body>
</html>`;

const INITIAL_APP = `function App() {
  return (
    <div className="flex flex-col items-center justify-center min-h-screen p-8 text-center">
      <div className="p-12 bg-white/5 border border-white/10 rounded-3xl shadow-2xl backdrop-blur-xl max-w-md w-full">
        <h1 className="text-4xl font-black mb-4 bg-gradient-to-r from-emerald-400 to-teal-400 bg-clip-text text-transparent">Gemma</h1>
        <p className="text-white/60 mb-8 font-light leading-relaxed">Your React + Tailwind AI builder is now active.</p>
        <div className="p-4 bg-blue-500/10 border border-blue-500/20 rounded-2xl text-[11px] text-blue-400 font-mono">
          Try generating a React component!
        </div>
      </div>
    </div>
  );
}`;

const AVAILABLE_MODELS = [
  { id: "qwen/qwen-2.5-coder-32b-instruct:free", name: "Qwen 2.5 Coder 32B (Free)" },
  { id: "meta-llama/llama-3.1-70b-instruct:free", name: "Llama Instruct 70B (Free)" },
  { id: "google/gemini-2.0-flash-001", name: "Gemini 2.0 Flash (Fast)" },
];

export interface Project {
  id: string;
  name: string;
  files: Record<string, string>;
  updated_at: string;
}

export interface AIBuilderProps {
  initialProject?: Project | null;
}

const AIBuilder: React.FC<AIBuilderProps> = ({ initialProject }) => {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const [projectId, setProjectId] = useState<string | null>(initialProject?.id || null);
  const [projectName, setProjectName] = useState(initialProject?.name || "Untitled Project");
  const [files, setFiles] = useState<Record<string, string>>(initialProject?.files || { 
    "index.html": INITIAL_CODE,
    "App.jsx": INITIAL_APP 
  });
  const [isInitialLoading, setIsInitialLoading] = useState(!!id && !initialProject);
  const [activeFile, setActiveFile] = useState("index.html");
  const [tasks, setTasks] = useState<ParsedResponse["tasks"]>([]);
  const [isSaving, setIsSaving] = useState(false);
  const [showHistory, setShowHistory] = useState(false);
  const [history, setHistory] = useState<any[]>([]);
  const [isFetchingHistory, setIsFetchingHistory] = useState(false);
  const [prompt, setPrompt] = useState("");
  const [isGenerating, setIsGenerating] = useState(false);
  const [viewMode, setViewMode] = useState<"preview" | "code" | "both">("both");
  const [device, setDevice] = useState<"desktop" | "mobile">("desktop");
  const [messages, setMessages] = useState<{ role: "user" | "assistant"; content: string }[]>([]);
  const [selectedModel, setSelectedModel] = useState(AVAILABLE_MODELS[0].id);
  const [isCustomModel, setIsCustomModel] = useState(false);
  const [customModelId, setCustomModelId] = useState("");
  const [showDbSelector, setShowDbSelector] = useState(false);
  const [mgmtToken] = useState<string | null>(localStorage.getItem("SUPABASE_MGMT_TOKEN"));
  const [orgs, setOrgs] = useState<any[]>([]);
  const [projectsList, setProjectsList] = useState<any[]>([]);
  const [selectedOrgId, setSelectedOrgId] = useState<string | null>(null);
  const [isConfiguring, setIsConfiguring] = useState(false);
  const [success, setSuccess] = useState(false);

  const editorRef = useRef<any>(null);
  const iframeRef = useRef<HTMLIFrameElement>(null);

  // Load project if ID is in URL but data is not loaded (on refresh)
  useEffect(() => {
    if (id && !initialProject && (!projectId || projectId !== id)) {
      loadProject(id);
    }
  }, [id]);

  const loadProject = async (projId: string) => {
    try {
      setIsInitialLoading(true);
      const { data, error } = await supabase
        .from("projects")
        .select("*")
        .eq("id", projId)
        .single();

      if (!error && data) {
        setProjectId(data.id);
        setProjectName(data.name);
        setFiles(data.files);
      } else {
        console.error("Project not found or error:", error);
        navigate("/");
      }
    } catch (err) {
      console.error("Error loading project:", err);
      navigate("/");
    } finally {
      setIsInitialLoading(false);
    }
  };

  // Handle navigation messages from iframe
  useEffect(() => {
    const handleMessage = (event: MessageEvent) => {
      if (event.data?.type === "NAVIGATE") {
        const filename = event.data.filename;
        if (files[filename]) {
          setActiveFile(filename);
        } else if (filename.startsWith("#")) {
          // Inner-page anchor, ignore or handle if needed
        } else {
          console.warn(`File not found: ${filename}`);
        }
      }
    };

    window.addEventListener("message", handleMessage);
    if (projectId) {
      fetchHistory();
    }
    return () => window.removeEventListener("message", handleMessage);
  }, [files, projectId]);

  const fetchHistory = async () => {
    if (!projectId) return;
    setIsFetchingHistory(true);
    try {
      const { data, error } = await supabase
        .from("chat_history")
        .select("*")
        .eq("project_id", projectId)
        .eq("role", "user") // Only show user prompts in history dropdown
        .order("created_at", { ascending: false })
        .limit(5);

      if (!error && data) {
        setHistory(data);
      }
    } finally {
      setIsFetchingHistory(false);
    }
  };

  const fetchMgmtData = async () => {
    if (!mgmtToken) return;
    try {
      const orgRes = await fetch("http://localhost:4000/api/supabase/oauth/organizations", {
        headers: { "Authorization": `Bearer ${mgmtToken}` }
      });
      const orgData = await orgRes.json();
      if (Array.isArray(orgData)) setOrgs(orgData);

      const projRes = await fetch("http://localhost:4000/api/supabase/oauth/projects", {
        headers: { "Authorization": `Bearer ${mgmtToken}` }
      });
      const projData = await projRes.json();
      if (Array.isArray(projData)) setProjectsList(projData);
    } catch (err) {
      console.error("Error fetching management data:", err);
    }
  };

  const handleSelectProject = async (project: any) => {
    if (!mgmtToken) return;
    setIsConfiguring(true);
    try {
      const response = await fetch(`http://localhost:4000/api/supabase/oauth/projects/${project.id}/api-keys`, {
        headers: { "Authorization": `Bearer ${mgmtToken}` }
      });
      const data = await response.json();
      const anonKey = Array.isArray(data) ? data.find((k: any) => k.name === "anon")?.api_key : null;
      
      if (anonKey) {
        const projectUrl = `https://${project.id}.supabase.co`;
        localStorage.setItem("SUPABASE_PROJECT_URL", projectUrl);
        localStorage.setItem("SUPABASE_ANON_KEY", anonKey);
        setSuccess(true);
        setTimeout(() => {
          setSuccess(false);
          setShowDbSelector(false);
        }, 2000);
      }
    } catch (err) {
      console.error("Error configuring project:", err);
    } finally {
      setIsConfiguring(false);
    }
  };

  useEffect(() => {
    if (showDbSelector && orgs.length === 0) {
      fetchMgmtData();
    }
  }, [showDbSelector]);

  const handleHistoryToggle = () => {
    const newState = !showHistory;
    setShowHistory(newState);
    if (newState) {
      setTimeout(() => {
        fetchHistory();
      }, 300);
    }
  };

  const handleEditorDidMount = (editor: any) => {
    editorRef.current = editor;
  };

  const currentCode = files[activeFile] || "";

  const handleGenerate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!prompt.trim() || isGenerating) return;

    setIsGenerating(true);
    const currentPrompt = prompt;
    setPrompt("");

    setMessages(prev => [...prev, { role: "user", content: currentPrompt }]);

    const apiMessages = [
      ...messages,
      {
        role: "user" as const,
        content: `Current Files: ${Object.keys(files).join(", ")}\n\nUser Request: ${currentPrompt}\n\nDeliver the full project including all related files.`
      }
    ];

    try {
      const result = await generateCode(apiMessages, (data) => {
        if (data.files && Object.keys(data.files).length > 0) {
          setFiles(data.files);
          if (data.files["index.html"] && !files[activeFile]) {
            setActiveFile("index.html");
          }
        }
        if (data.tasks) {
          setTasks(data.tasks);
        }
      }, isCustomModel ? customModelId : selectedModel) as ParsedResponse;

      setMessages(prev => [...prev, { role: "assistant", content: `Built project with ${Object.keys(files).length} files.` }]);
      
      // Auto-save after generation
      if (result && result.files) {
        handleSave(result.files);
        saveToHistory(currentPrompt, "user");
        saveToHistory(`Built project with ${Object.keys(result.files).length} files.`, "assistant");
      }
    } catch (error: any) {
      console.error("Generation failed:", error);
      setMessages(prev => [...prev, {
        role: "assistant",
        content: `⚠️ Sorry, I encountered an error: ${error.message || "Unknown error"}. Please check your API key or try again later.`
      }]);
    } finally {
      setIsGenerating(false);
    }
  };

  const copyToClipboard = () => {
    navigator.clipboard.writeText(JSON.stringify(files, null, 2));
    alert("Project structure copied to clipboard!");
  };

  const handleSave = async (updatedFiles?: Record<string, string>) => {
    setIsSaving(true);
    try {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) return;

      const projectData = {
        user_id: user.id,
        name: projectName,
        files: updatedFiles || files,
        updated_at: new Date().toISOString(),
      };

      if (projectId) {
        const { error } = await supabase
          .from("projects")
          .update(projectData)
          .eq("id", projectId);
        if (error) throw error;
      } else {
        const { data, error } = await supabase
          .from("projects")
          .insert(projectData)
          .select()
          .single();
        if (error) throw error;
        setProjectId(data.id);
      }
    } catch (err) {
      console.error("Error saving project:", err);
    } finally {
      setIsSaving(false);
    }
  };

  const saveToHistory = async (content: string, role: string) => {
    if (!projectId) return;
    try {
      await supabase.from("chat_history").insert({
        project_id: projectId,
        content,
        role
      });
      fetchHistory();
    } catch (err) {
      console.error("Error saving history:", err);
    }
  };

  const getBundledHtml = (htmlContent: string) => {
    let bundled = htmlContent || "";

    // CDNs
    const cdns = `
      <script src="https://unpkg.com/react@18/umd/react.development.js"></script>
      <script src="https://unpkg.com/react-dom@18/umd/react-dom.development.js"></script>
      <script src="https://unpkg.com/@babel/standalone/babel.min.js"></script>
      <script src="https://cdn.tailwindcss.com"></script>
      <style>
        @import url('https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700&display=swap');
        body { font-family: 'Inter', sans-serif; }
      </style>
    `;

    // Sanitize generated HTML: Remove hallucinated script tags and tailwind config script tags
    bundled = bundled
      .replace(/<script\s+type=["']module["']\s+src=["'].*?["']><\/script>/gi, "")
      .replace(/<script\s+src=["']\/src\/.*?["']><\/script>/gi, "")
      .replace(/<script>.*?tailwind\.config.*?<\/script>/gis, "");

    if (bundled.includes("</head>")) {
      bundled = bundled.replace("</head>", `${cdns}</head>`);
    } else {
      bundled = cdns + bundled;
    }

    // Inject JS/JSX
    let scripts = "";
    Object.entries(files).forEach(([name, content]) => {
      if (name.endsWith(".js") || name.endsWith(".jsx")) {
        // Strip exports so scripts can share global scope in Babel standalone
        const strippedContent = content
          .replace(/export\s+default\s+function/g, "function")
          .replace(/export\s+function/g, "function")
          .replace(/import\s+.*?\s+from\s+['"].*?['"];?/g, "");
          
        scripts += `<script type="text/babel" data-name="${name}">${strippedContent}</script>\n`;
      }
    });

    // Main Entry Point
    const entryPoint = `
      <script type="text/babel">
        try {
          const root = ReactDOM.createRoot(document.getElementById('root'));
          if (typeof App !== 'undefined') {
            root.render(<App />);
          } else {
            document.getElementById('root').innerHTML = '<div style="color: red; padding: 20px;">Error: No "App" component found. Please make sure your code defines a function named "App".</div>';
          }
        } catch (e) {
          console.error("React Render Error:", e);
        }
      </script>
    `;

    if (bundled.includes("</body>")) {
      bundled = bundled.replace("</body>", `${scripts}${entryPoint}</body>`);
    } else {
      bundled += scripts + entryPoint;
    }

    return bundled;
  };

  const currentContent = files[activeFile] || "";
  const currentHtml = (activeFile.endsWith(".html") ? currentContent : (files["index.html"] || Object.values(files).find(f => f.includes("<!DOCTYPE")))) || "";
  const previewHtml = getBundledHtml(currentHtml);

  if (isInitialLoading) {
    return (
      <div className="min-h-screen bg-[#0a0a0c] flex items-center justify-center p-8">
        <div className="flex flex-col items-center gap-6">
          <div className="relative">
            <div className="w-16 h-16 border-4 border-emerald-500/10 border-t-emerald-500 rounded-full animate-spin" />
            <div className="absolute inset-0 flex items-center justify-center">
              <Sparkles className="w-6 h-6 text-emerald-500 animate-pulse" />
            </div>
          </div>
          <div className="text-center">
            <h2 className="text-xl font-bold mb-2">Restoring Workspace...</h2>
            <p className="text-white/40 text-sm">Gemma is fetching your project files from Supabase</p>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="flex h-screen w-full bg-[#0a0a0c] text-white overflow-hidden font-sans">
      {/* Sidebar */}
      <aside className="w-80 flex-shrink-0 border-r border-white/10 bg-[#0f0f12] flex flex-col">
        <div className="p-6 border-b border-white/10 flex items-center justify-between group">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-gradient-to-tr from-emerald-500 to-teal-500 flex items-center justify-center shadow-lg shadow-emerald-500/20">
              <Zap size={20} className="fill-white" />
            </div>
            <div>
              <h1 className="font-bold text-lg leading-tight">Gemma</h1>
              <p className="text-xs text-white/40 font-medium">Website Builder</p>
            </div>
          </div>
          <div className="flex items-center gap-1">
            <button 
              onClick={() => { setMessages([]); setTasks([]); setPrompt(""); }}
              className="p-2 rounded-lg text-white/20 hover:text-white hover:bg-white/5 transition-colors"
              title="New Chat"
            >
              <Plus size={18} />
            </button>
            <div className="h-4 w-[1px] bg-white/10 mx-1" />
            <div className="relative text-left">
              <button 
                onClick={handleHistoryToggle}
                className={`p-2 rounded-lg transition-colors ${showHistory ? "bg-emerald-500/10 text-emerald-400" : "text-white/20 hover:text-white hover:bg-white/5"}`}
                title="Chat History"
              >
                <History size={18} />
              </button>
              
              <AnimatePresence>
                {showHistory && (
                  <motion.div 
                    initial={{ opacity: 0, scale: 0.95, y: 10 }}
                    animate={{ opacity: 1, scale: 1, y: 0 }}
                    exit={{ opacity: 0, scale: 0.95, y: 10 }}
                    className="absolute right-0 top-12 w-64 bg-[#1a1a20] border border-white/10 rounded-2xl shadow-2xl z-50 overflow-hidden"
                  >
                    <div className="p-3 border-b border-white/5 bg-white/[0.02]">
                      <span className="text-[10px] font-bold uppercase tracking-widest text-white/30">Recent Context</span>
                    </div>
                    <div className="max-h-60 overflow-y-auto custom-scrollbar p-2 space-y-2">
                      {isFetchingHistory ? (
                        <div className="flex items-center justify-center py-8">
                          <Loader2 className="w-4 h-4 text-emerald-500 animate-spin" />
                        </div>
                      ) : history.length > 0 ? history.map((h, i) => (
                        <button
                          key={i}
                          onClick={async () => {
                            // Fetch both the user prompt and the immediately following assistant response
                            const { data: interaction, error } = await supabase
                              .from("chat_history")
                              .select("*")
                              .eq("project_id", projectId)
                              .gte("created_at", h.created_at)
                              .order("created_at", { ascending: true })
                              .limit(2);

                            if (!error && interaction) {
                              // Restore messages to state
                              setMessages(interaction.map(m => ({
                                role: m.role,
                                content: m.content
                              })));
                            }
                            
                            setPrompt(h.content);
                            setShowHistory(false);
                          }}
                          className={`w-full text-left p-2 rounded-lg text-[10px] transition-all hover:bg-white/10 group/item bg-white/5 text-white/60`}
                        >
                          <div className="flex items-center justify-between mb-1">
                            <div className="font-bold uppercase tracking-tighter opacity-30">Prompt</div>
                            <Sparkles className="w-2.5 h-2.5 opacity-0 group-hover/item:opacity-50 transition-opacity" />
                          </div>
                          <p className="line-clamp-2 leading-relaxed">{h.content}</p>
                        </button>
                      )) : (
                        <div className="text-center py-4 text-white/20 text-[10px]">No history found</div>
                      )}
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>
          </div>
        </div>

        {/* Task Checker & File Explorer */}
        <div className="flex-1 overflow-y-auto custom-scrollbar">
          {tasks.length > 0 && (
            <div className="p-4 border-b border-white/5 space-y-3 bg-white/[0.02]">
              <h2 className="text-[10px] font-bold uppercase tracking-widest text-white/30 flex items-center gap-2">
                <CheckCircle2 size={12} /> Execution Plan
              </h2>
              <div className="space-y-2">
                {tasks.map((task) => (
                  <div key={task.id} className="flex items-start gap-3 text-xs">
                    <div className="mt-0.5">
                      {task.status === "completed" ? (
                        <CheckCircle2 size={14} className="text-emerald-500" />
                      ) : task.status === "progress" ? (
                        <Loader2 size={14} className="text-blue-500 animate-spin" />
                      ) : (
                        <Circle size={14} className="text-white/20" />
                      )}
                    </div>
                    <span className={task.status === "completed" ? "text-white/80" : "text-white/40"}>
                      {task.label}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}

          <div className="p-4 space-y-4">
            <AnimatePresence>
              {messages.length === 0 && tasks.length === 0 ? (
                <div className="h-40 flex flex-col items-center justify-center text-center p-4">
                  <Sparkles size={24} className="text-white/20 mb-4" />
                  <p className="text-[11px] text-white/30">Ask me to build a multi-page site or app.</p>
                </div>
              ) : (
                messages.map((msg, idx) => (
                  <motion.div
                    key={idx}
                    initial={{ opacity: 0, y: 10 }}
                    animate={{ opacity: 1, y: 0 }}
                    className={`p-3 rounded-xl text-xs ${msg.role === "user"
                      ? "bg-white/5 border border-white/10 ml-4"
                      : "bg-emerald-600/10 border border-emerald-500/20 mr-4"
                      }`}
                  >
                    <p className="leading-relaxed">{msg.content}</p>
                  </motion.div>
                ))
              )}
            </AnimatePresence>
          </div>
        </div>

        <div className="p-4 border-t border-white/10 bg-[#121216] space-y-3">
          <div className="space-y-1">
            <label className="text-[10px] uppercase tracking-widest text-white/30 font-bold px-1">AI Model</label>
            <div className="space-y-2">
              <select
                value={isCustomModel ? "custom" : selectedModel}
                onChange={(e) => {
                  if (e.target.value === "custom") {
                    setIsCustomModel(true);
                  } else {
                    setIsCustomModel(false);
                    setSelectedModel(e.target.value);
                  }
                }}
                className="w-full bg-white/5 border border-white/10 rounded-lg px-2 py-2 text-[11px] font-medium focus:outline-none focus:ring-1 focus:ring-emerald-500/50 text-white/60 appearance-none cursor-pointer"
              >
                {AVAILABLE_MODELS.map(m => (
                  <option key={m.id} value={m.id} className="bg-[#1a1a20]">{m.name}</option>
                ))}
              </select>

              {isCustomModel && (
                <motion.input
                  initial={{ opacity: 0, y: -5 }}
                  animate={{ opacity: 1, y: 0 }}
                  type="text"
                  value={customModelId}
                  onChange={(e) => setCustomModelId(e.target.value)}
                  placeholder="Enter OpenRouter ID..."
                  className="w-full bg-white/5 border border-white/10 rounded-lg px-3 py-2 text-[11px] font-mono focus:outline-none focus:ring-1 focus:ring-emerald-500/50 text-white/40"
                />
              )}
            </div>
          </div>
          <form onSubmit={handleGenerate} className="relative">
            <textarea
              value={prompt}
              onChange={(e) => setPrompt(e.target.value)}
              placeholder="Create a site with Home and Contact pages..."
              className="w-full bg-white/5 border border-white/10 rounded-xl p-3 pr-12 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500/50 resize-none min-h-[100px] placeholder:text-white/20"
              onKeyDown={(e) => {
                if (e.key === "Enter" && !e.shiftKey) {
                  e.preventDefault();
                  handleGenerate(e);
                }
              }}
            />
            <button
              type="submit"
              disabled={isGenerating || !prompt.trim()}
              className="absolute bottom-3 right-3 w-8 h-8 rounded-lg bg-emerald-600 flex items-center justify-center text-white disabled:opacity-50 hover:bg-emerald-500 transition-colors"
            >
              <Send size={14} />
            </button>
          </form>
        </div>
      </aside>

      {/* Main Area */}
      <main className="flex-1 flex flex-col min-w-0 bg-[#070708]">
        {/* Header */}
        <header className="h-16 border-b border-white/10 flex items-center justify-between px-6 bg-[#0a0a0c]">
          <div className="flex items-center gap-4">
            <button 
              onClick={() => navigate("/")}
              className="p-2 hover:bg-white/5 rounded-lg transition-colors text-white/40 hover:text-white"
              title="Back to Dashboard"
            >
              <ArrowLeft className="w-5 h-5" />
            </button>
            <div className="h-6 w-[1px] bg-white/10" />
            <div className="flex items-center gap-3">
              <div className="w-8 h-8 bg-emerald-500/10 border border-emerald-500/20 rounded-lg flex items-center justify-center">
                <Sparkles className="w-4 h-4 text-emerald-500" />
              </div>
              <input 
                type="text"
                value={projectName}
                onChange={(e) => setProjectName(e.target.value)}
                onBlur={() => handleSave()}
                className="bg-transparent border-none text-sm font-bold text-white focus:outline-none focus:ring-0 w-48"
                placeholder="Project Name"
              />
            </div>
          </div>
          
          <div className="flex items-center gap-3">
            <div className="flex items-center gap-1 bg-white/5 rounded-lg p-1 mr-4 border border-white/10">
              <button 
                onClick={() => setViewMode("preview")}
                className={`p-2 rounded-md transition-all ${viewMode === "preview" ? "bg-emerald-500 text-emerald-950 shadow-lg" : "text-white/40 hover:text-white"}`}
              >
                <Monitor className="w-4 h-4" />
              </button>
              <button 
                onClick={() => setViewMode("code")}
                className={`p-2 rounded-md transition-all ${viewMode === "code" ? "bg-emerald-500 text-emerald-950 shadow-lg" : "text-white/40 hover:text-white"}`}
              >
                <Code className="w-4 h-4" />
              </button>
              <button 
                onClick={() => setViewMode("both")}
                className={`p-2 rounded-md transition-all ${viewMode === "both" ? "bg-emerald-500 text-emerald-950 shadow-lg" : "text-white/40 hover:text-white"}`}
              >
                <MoreHorizontal className="w-4 h-4 rotate-90" />
              </button>
            </div>

            <div className="flex items-center gap-1 bg-white/5 rounded-lg p-1 mr-4 border border-white/10">
              <button 
                onClick={() => setDevice("desktop")}
                className={`p-2 rounded-md transition-all ${device === "desktop" ? "bg-white/10 text-emerald-400" : "text-white/40 hover:text-white"}`}
              >
                <Monitor className="w-4 h-4" />
              </button>
              <button 
                onClick={() => setDevice("mobile")}
                className={`p-2 rounded-md transition-all ${device === "mobile" ? "bg-white/10 text-emerald-400" : "text-white/40 hover:text-white"}`}
              >
                <Smartphone className="w-4 h-4" />
              </button>
            </div>

            <button 
              onClick={() => handleSave()}
              disabled={isSaving}
              className={`p-2 rounded-lg border border-white/10 flex items-center gap-2 text-sm font-medium transition-all ${isSaving ? "opacity-50 cursor-not-allowed" : "hover:bg-white/5"}`}
            >
              {isSaving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
              <span className="hidden sm:inline">Save</span>
            </button>
            
            <button 
              onClick={copyToClipboard}
              className="p-2 border border-white/10 rounded-lg hover:bg-white/5 transition-colors"
            >
              <Share2 className="w-4 h-4" />
            </button>

            <div className="relative">
              <button 
                onClick={() => setShowDbSelector(!showDbSelector)}
                className={`p-2 rounded-lg border flex items-center gap-2 text-sm font-medium transition-all ${showDbSelector ? "bg-teal-500/10 border-teal-500/50 text-teal-400" : "border-white/10 hover:bg-white/5 text-white/40 hover:text-white"}`}
                title="Supabase Management"
              >
                <div className="relative">
                  <Database className="w-4 h-4" />
                  {mgmtToken && <div className="absolute -top-1 -right-1 w-1.5 h-1.5 bg-emerald-500 rounded-full animate-pulse" />}
                </div>
              </button>

              <AnimatePresence>
                {showDbSelector && (
                  <motion.div 
                    initial={{ opacity: 0, scale: 0.95, y: 10 }}
                    animate={{ opacity: 1, scale: 1, y: 0 }}
                    exit={{ opacity: 0, scale: 0.95, y: 10 }}
                    className="absolute right-0 top-12 w-72 bg-[#1a1a20] border border-white/10 rounded-2xl shadow-2xl z-50 overflow-hidden"
                  >
                    <div className="p-4 border-b border-white/5 bg-white/[0.02]">
                      <div className="flex items-center justify-between">
                        <span className="text-[10px] font-bold uppercase tracking-widest text-white/30">Select Database</span>
                        {success && <span className="text-[10px] text-emerald-500 font-bold animate-pulse">Set Successfully!</span>}
                      </div>
                    </div>
                    
                    <div className="max-h-[400px] overflow-y-auto custom-scrollbar p-3 space-y-3">
                      {!mgmtToken ? (
                        <div className="py-4 text-center">
                          <p className="text-[10px] text-white/20 mb-3 leading-relaxed">OAuth connection required for management features.</p>
                          <button 
                            onClick={() => navigate("/settings/integrations")}
                            className="text-[10px] text-emerald-500 hover:text-emerald-400 font-bold uppercase tracking-widest bg-emerald-500/10 px-3 py-1.5 rounded-lg border border-emerald-500/20"
                          >
                            Go to Settings
                          </button>
                        </div>
                      ) : orgs.length === 0 ? (
                        <div className="flex items-center justify-center py-8">
                          <Loader2 className="w-4 h-4 text-emerald-500 animate-spin" />
                        </div>
                      ) : (
                        orgs.map(org => (
                          <div key={org.id} className="space-y-1.5">
                            <button 
                              onClick={() => setSelectedOrgId(selectedOrgId === org.id ? null : org.id)}
                              className={`w-full p-2.5 rounded-xl border text-left transition-all flex items-center justify-between group ${selectedOrgId === org.id ? "bg-teal-500/10 border-teal-500/20" : "bg-white/5 border-white/5 hover:border-white/10"}`}
                            >
                              <span className={`text-[11px] font-bold ${selectedOrgId === org.id ? "text-teal-500" : "text-white/40 group-hover:text-white"}`}>{org.name}</span>
                              <span className="text-[9px] text-white/10 font-mono">{projectsList.filter(p => p.organization_id === org.id).length}</span>
                            </button>
                            
                            {selectedOrgId === org.id && (
                              <div className="grid grid-cols-1 gap-1 pl-3 pb-1">
                                {projectsList
                                  .filter(p => p.organization_id === org.id)
                                  .map(project => (
                                    <button
                                      key={project.id}
                                      onClick={() => handleSelectProject(project)}
                                      disabled={isConfiguring}
                                      className="w-full p-2 bg-white/[0.03] border border-white/5 hover:border-teal-500/30 rounded-lg flex items-center justify-between group transition-all"
                                    >
                                      <div className="flex flex-col items-start">
                                        <span className="text-[10px] font-bold text-white group-hover:text-teal-500 transition-colors">{project.name}</span>
                                        <span className="text-[8px] text-white/10 font-mono tracking-tighter">{project.id}</span>
                                      </div>
                                      {localStorage.getItem("SUPABASE_PROJECT_URL")?.includes(project.id) && (
                                        <div className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
                                      )}
                                    </button>
                                  ))
                                }
                              </div>
                            )}
                          </div>
                        ))
                      )}
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>
          </div>
        </header>

        <div className="flex-1 flex min-h-0">
          {(viewMode === "code" || viewMode === "both") && (
            <div className={`flex border-r border-white/10 transition-all ${viewMode === "both" ? "w-1/2" : "w-full"}`}>
              {/* Sidebar Explorer inside Editor Area */}
              <div className="w-48 flex-shrink-0 bg-[#0f0f12] border-r border-white/5 flex flex-col">
                <div className="h-10 px-4 border-b border-white/5 flex items-center justify-between">
                  <span className="text-[10px] font-bold uppercase tracking-widest text-white/30 truncate">Explorer</span>
                </div>
                <div className="flex-1 overflow-y-auto p-2 space-y-1 custom-scrollbar">
                  {Object.keys(files).map((filename) => (
                    <button
                      key={filename}
                      onClick={() => setActiveFile(filename)}
                      className={`w-full text-left px-2 py-1.5 rounded-md text-[11px] flex items-center gap-2 transition-all ${activeFile === filename
                        ? "bg-emerald-500/10 text-emerald-400 border border-emerald-500/20 shadow-sm"
                        : "text-white/40 hover:text-white/60 hover:bg-white/[0.02] border border-transparent"
                        }`}
                    >
                      <FileCode size={12} className={activeFile === filename ? "text-emerald-400" : "text-white/20"} />
                      <span className="truncate">{filename}</span>
                    </button>
                  ))}
                </div>
              </div>

              <div className="flex-1 flex flex-col min-w-0">
                <div className="h-10 bg-[#0f0f12] flex items-center px-4 border-b border-white/5">
                  <span className="text-[10px] font-mono uppercase tracking-widest text-white/30">{activeFile}</span>
                  {isGenerating && (
                    <motion.div
                      animate={{ opacity: [0.3, 1, 0.3] }}
                      transition={{ duration: 1.5, repeat: Infinity }}
                      className="ml-auto flex items-center gap-2"
                    >
                      <div className="w-1.5 h-1.5 rounded-full bg-emerald-500 shadow-[0_0_8px_rgba(16,185,129,0.5)]" />
                      <span className="text-[10px] text-emerald-500 font-medium">STREAMING...</span>
                    </motion.div>
                  )}
                </div>
                <div className="flex-1 min-h-0">
                  <Editor
                    height="100%"
                    language={activeFile.endsWith(".js") ? "javascript" : activeFile.endsWith(".css") ? "css" : "html"}
                    theme="vs-dark"
                    value={currentCode}
                    onChange={(val) => setFiles(prev => ({ ...prev, [activeFile]: val || "" }))}
                    onMount={handleEditorDidMount}
                    options={{ minimap: { enabled: false }, fontSize: 13, automaticLayout: true, padding: { top: 16 } }}
                  />
                </div>
              </div>
            </div>
          )}

          {(viewMode === "preview" || viewMode === "both") && (
            <div className={`flex flex-col bg-[#0d0d10] relative transition-all ${viewMode === "both" ? "w-1/2" : "w-full"}`}>
              {isGenerating && (
                <div className="absolute inset-0 z-10 flex items-center justify-center bg-[#0d0d10]/60 backdrop-blur-sm transition-all">
                  <motion.div initial={{ scale: 0.9, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} className="bg-[#1a1a20] border border-white/10 p-5 rounded-2xl shadow-2xl flex items-center gap-4">
                    <Loader2 size={24} className="text-emerald-500 animate-spin" />
                    <div className="flex flex-col">
                      <span className="text-sm font-bold text-white/90 tracking-tight">Gemma is building...</span>
                      <span className="text-[10px] text-emerald-500/60 font-medium uppercase tracking-[0.2em]">Executing Plan</span>
                    </div>
                  </motion.div>
                </div>
              )}
              <div className="flex-1 flex items-center justify-center p-8 bg-[radial-gradient(#ffffff05_1px,transparent_1px)] [background-size:20px_20px]">
                <motion.div layout className={`bg-white shadow-2xl overflow-hidden transition-all duration-500 rounded-sm ${device === "mobile" ? "w-[375px] h-[667px]" : "w-full h-full"}`}>
                  <iframe ref={iframeRef} title="Preview" srcDoc={previewHtml} className="w-full h-full border-0" sandbox="allow-scripts allow-modals" />
                </motion.div>
              </div>
            </div>
          )}
        </div>
      </main>
    </div>
  );
};

export default AIBuilder;
