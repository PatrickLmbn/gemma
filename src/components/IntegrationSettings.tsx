import React, { useState, useEffect } from "react";
import { Globe, Key, Database, ArrowLeft, Save, Loader2, CheckCircle2, ExternalLink, Mail, ShieldCheck, ShieldOff } from "lucide-react";
import { useNavigate } from "react-router-dom";
import { motion } from "framer-motion";

const IntegrationSettings: React.FC = () => {
  const navigate = useNavigate();
  const [saving, setSaving] = useState(false);
  const [success, setSuccess] = useState(false);

  const [openRouterKey, setOpenRouterKey] = useState("");
  const [paymongoKey, setPaymongoKey] = useState("");
  const [resendKey, setResendKey] = useState("");

  const [mgmtToken, setMgmtToken] = useState<string | null>(localStorage.getItem("SUPABASE_MGMT_TOKEN"));
  const [orgs, setOrgs] = useState<any[]>([]);
  const [projectsList, setProjectsList] = useState<any[]>([]);
  const [isConnecting, setIsConnecting] = useState(false);
  const [selectedOrgId, setSelectedOrgId] = useState<string | null>(null);
  const [isConfiguring, setIsConfiguring] = useState(false);

  useEffect(() => {
    // Check for OAuth code in URL
    const urlParams = new URLSearchParams(window.location.search);
    const code = urlParams.get("code");
    if (code) {
      handleOAuthCallback(code);
    }

    // Load existing keys
    setOpenRouterKey(localStorage.getItem("OPENROUTER_API_KEY") || "");
    setPaymongoKey(localStorage.getItem("PAYMONGO_PUBLIC_KEY") || "");
    setResendKey(localStorage.getItem("RESEND_API_KEY") || "");

    if (mgmtToken) {
      fetchMgmtData(mgmtToken);
    }
  }, []);

  const handleOAuthCallback = async (code: string) => {
    setIsConnecting(true);
    try {
      const response = await fetch("http://localhost:4000/api/supabase/oauth/token", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ code })
      });
      const data = await response.json();
      if (data.access_token) {
        localStorage.setItem("SUPABASE_MGMT_TOKEN", data.access_token);
        setMgmtToken(data.access_token);
        fetchMgmtData(data.access_token);
        // Clean URL
        window.history.replaceState({}, document.title, window.location.pathname);
      }
    } catch (err) {
      console.error("OAuth Exchange Error:", err);
    } finally {
      setIsConnecting(false);
    }
  };

  const fetchMgmtData = async (token: string) => {
    try {
      const [orgsRes, projsRes] = await Promise.all([
        fetch("http://localhost:4000/api/supabase/oauth/organizations", {
          headers: { "Authorization": `Bearer ${token}` }
        }),
        fetch("http://localhost:4000/api/supabase/oauth/projects", {
          headers: { "Authorization": `Bearer ${token}` }
        })
      ]);
      const orgsData = await orgsRes.json();
      const projsData = await projsRes.json();
      setOrgs(Array.isArray(orgsData) ? orgsData : []);
      setProjectsList(Array.isArray(projsData) ? projsData : []);
    } catch (err) {
      console.error("Error fetching mgmt data:", err);
    }
  };

  const initiateOAuth = async () => {
    try {
      const response = await fetch("http://localhost:4000/api/supabase/oauth/authorize");
      const { url } = await response.json();
      if (url) {
        window.location.href = url;
      }
    } catch (err) {
      console.error("Error initiating OAuth:", err);
    }
  };

  const handleDisconnect = () => {
    localStorage.removeItem("SUPABASE_MGMT_TOKEN");
    setMgmtToken(null);
    setOrgs([]);
    setProjectsList([]);
  };

  const handleSelectProject = async (project: any) => {
    if (!mgmtToken) return;
    setIsConfiguring(true);
    try {
      const response = await fetch(`http://localhost:4000/api/supabase/oauth/projects/${project.id}/api-keys`, {
        headers: { "Authorization": `Bearer ${mgmtToken}` }
      });
      const data = await response.json();
      
      // Supabase returns an array of keys. We want the one named 'anon'
      const anonKey = Array.isArray(data) ? data.find((k: any) => k.name === "anon")?.api_key : null;
      
      if (anonKey) {
        const projectUrl = `https://${project.id}.supabase.co`;
        localStorage.setItem("SUPABASE_PROJECT_URL", projectUrl);
        localStorage.setItem("SUPABASE_ANON_KEY", anonKey);
        setSuccess(true);
        setTimeout(() => setSuccess(false), 3000);
      }
    } catch (err) {
      console.error("Error configuring project:", err);
    } finally {
      setIsConfiguring(false);
    }
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);

    // Save to localStorage
    localStorage.setItem("OPENROUTER_API_KEY", openRouterKey);
    localStorage.setItem("PAYMONGO_PUBLIC_KEY", paymongoKey);
    localStorage.setItem("RESEND_API_KEY", resendKey);

    setTimeout(() => {
      setSaving(false);
      setSuccess(true);
      setTimeout(() => setSuccess(false), 3000);
    }, 800);
  };

  return (
    <div className="min-h-screen bg-[#0a0a0c] text-white p-8">
      <div className="max-w-3xl mx-auto">
        <header className="flex items-center gap-4 mb-12">
          <button
            onClick={() => navigate("/")}
            className="p-2 hover:bg-white/5 rounded-lg transition-colors text-white/40 hover:text-white"
          >
            <ArrowLeft className="w-5 h-5" />
          </button>
          <div>
            <h1 className="text-2xl font-bold">Integration Settings</h1>
            <p className="text-white/40 text-sm">Connect your third-party services and and power-up your apps</p>
          </div>
        </header>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
          {/* AI Section (OpenRouter) */}
          <section className="space-y-4">
            <div className="flex items-center justify-between px-1">
              <h2 className="text-xs font-bold uppercase tracking-widest text-white/20">AI Generation</h2>
              <a href="https://openrouter.ai/keys" target="_blank" rel="noopener noreferrer" className="text-[10px] text-emerald-500 hover:text-emerald-400 flex items-center gap-1">
                Get API Key <ExternalLink className="w-2.5 h-2.5" />
              </a>
            </div>
            <div className="bg-[#121216] border border-white/10 rounded-2xl p-6 space-y-4">
              <div className="flex items-center gap-3 mb-2">
                <div className="p-2 bg-emerald-500/10 rounded-lg"><Key className="w-4 h-4 text-emerald-500" /></div>
                <h3 className="text-sm font-bold">OpenRouter API</h3>
              </div>
              <input
                type="password"
                value={openRouterKey}
                onChange={(e) => setOpenRouterKey(e.target.value)}
                placeholder="sk-or-v1-..."
                className="w-full bg-white/5 border border-white/10 rounded-xl px-4 py-3 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500/20 transition-all font-mono"
              />
            </div>
          </section>

          {/* Payments Section (PayMongo) */}
          <section className="space-y-4">
            <div className="flex items-center justify-between px-1">
              <h2 className="text-xs font-bold uppercase tracking-widest text-white/20">Payments</h2>
              <a href="https://dashboard.paymongo.com/developers" target="_blank" rel="noopener noreferrer" className="text-[10px] text-emerald-500 hover:text-emerald-400 flex items-center gap-1">
                Get Public Key <ExternalLink className="w-2.5 h-2.5" />
              </a>
            </div>
            <div className="bg-[#121216] border border-white/10 rounded-2xl p-6 space-y-4">
              <div className="flex items-center gap-3 mb-2">
                <div className="p-2 bg-pink-500/10 rounded-lg"><Globe className="w-4 h-4 text-pink-500" /></div>
                <h3 className="text-sm font-bold">PayMongo Public</h3>
              </div>
              <input
                type="password"
                value={paymongoKey}
                onChange={(e) => setPaymongoKey(e.target.value)}
                placeholder="pk_test_..."
                className="w-full bg-white/5 border border-white/10 rounded-xl px-4 py-3 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500/20 transition-all font-mono"
              />
            </div>
          </section>

          {/* Email Section (Resend) */}
          <section className="space-y-4">
            <div className="flex items-center justify-between px-1">
              <h2 className="text-xs font-bold uppercase tracking-widest text-white/20">Email & Communications</h2>
              <a href="https://resend.com/api-keys" target="_blank" rel="noopener noreferrer" className="text-[10px] text-emerald-500 hover:text-emerald-400 flex items-center gap-1">
                Get API Key <ExternalLink className="w-2.5 h-2.5" />
              </a>
            </div>
            <div className="bg-[#121216] border border-white/10 rounded-2xl p-6 space-y-4">
              <div className="flex items-center gap-3 mb-2">
                <div className="p-2 bg-blue-500/10 rounded-lg"><Mail className="w-4 h-4 text-blue-500" /></div>
                <h3 className="text-sm font-bold">Resend API</h3>
              </div>
              <input
                type="password"
                value={resendKey}
                onChange={(e) => setResendKey(e.target.value)}
                placeholder="re_..."
                className="w-full bg-white/5 border border-white/10 rounded-xl px-4 py-3 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500/20 transition-all font-mono"
              />
            </div>
          </section>

          {/* Data Section (Supabase) */}
          <section className="space-y-4">
            <h2 className="text-xs font-bold uppercase tracking-widest text-white/20 px-1">Data & Database</h2>
            <div className="bg-[#121216] border border-white/10 rounded-2xl p-6 space-y-4">
              <div className="flex items-center justify-between mb-4">
                <div className="flex items-center gap-3">
                  <div className="p-2 bg-teal-500/10 rounded-lg"><Database className="w-4 h-4 text-teal-500" /></div>
                  <h3 className="text-sm font-bold">Supabase Account</h3>
                </div>
                {!mgmtToken ? (
                  <button
                    onClick={initiateOAuth}
                    disabled={isConnecting}
                    className="px-4 py-2 bg-emerald-500 hover:bg-emerald-400 text-emerald-950 text-[11px] font-bold rounded-lg transition-all flex items-center gap-2"
                  >
                    {isConnecting ? <Loader2 className="w-3 h-3 animate-spin" /> : <ShieldCheck className="w-3 h-3" />}
                    Connect Account
                  </button>
                ) : (
                  <button
                    onClick={handleDisconnect}
                    className="group flex items-center gap-2 text-[10px] text-emerald-500 bg-emerald-500/10 px-3 py-1.5 rounded-lg border border-emerald-500/20 hover:bg-red-500/10 hover:text-red-500 hover:border-red-500/20 transition-all font-bold"
                  >
                    <div className="flex items-center gap-2 group-hover:hidden">
                      <CheckCircle2 className="w-3 h-3" /> Connected
                    </div>
                    <div className="hidden group-hover:flex items-center gap-2">
                      <ShieldOff className="w-3 h-3" /> Disconnect
                    </div>
                  </button>
                )}
              </div>

              {mgmtToken && orgs.length > 0 && (
                <div className="space-y-4 pt-2 border-t border-white/5">
                  <div className="space-y-2">
                    <label className="text-[10px] text-white/20 uppercase tracking-widest px-1">Choose Organization</label>
                    <div className="grid grid-cols-1 gap-2">
                      {orgs.map(org => (
                        <div key={org.id} className="space-y-2">
                          <button 
                            onClick={() => setSelectedOrgId(selectedOrgId === org.id ? null : org.id)}
                            className={`w-full p-3 rounded-xl border transition-all flex items-center justify-between group ${selectedOrgId === org.id ? "bg-emerald-500/10 border-emerald-500/30" : "bg-white/5 border-white/5 hover:border-white/10"}`}
                          >
                            <span className={`text-xs font-medium ${selectedOrgId === org.id ? "text-emerald-500" : "text-white/60 group-hover:text-white"}`}>{org.name}</span>
                            <span className="text-[10px] text-white/20">{projectsList.filter(p => p.organization_id === org.id).length} Projects</span>
                          </button>
                          
                          {selectedOrgId === org.id && (
                            <div className="grid grid-cols-1 gap-1.5 pl-4 pb-2 border-l border-white/5 ml-4 mt-2">
                              {projectsList
                                .filter(p => p.organization_id === org.id)
                                .map(project => (
                                  <button
                                    key={project.id}
                                    onClick={() => handleSelectProject(project)}
                                    disabled={isConfiguring}
                                    className="p-3 bg-white/[0.03] border border-white/5 hover:border-emerald-500/30 rounded-xl flex items-center justify-between group transition-all"
                                  >
                                    <div className="flex flex-col items-start translate-x-[-2px]">
                                      <span className="text-[11px] font-bold text-white group-hover:text-emerald-500 transition-colors uppercase tracking-tight">{project.name}</span>
                                      <span className="text-[9px] text-white/20 font-mono tracking-tighter">{project.id}</span>
                                    </div>
                                    <div className="flex items-center gap-2">
                                      {localStorage.getItem("SUPABASE_PROJECT_URL")?.includes(project.id) && (
                                        <span className="text-[8px] bg-emerald-500/20 text-emerald-500 px-2 py-0.5 rounded-full border border-emerald-500/20">Active</span>
                                      )}
                                      <div className="p-1 group-hover:bg-emerald-500/10 rounded transition-colors group-hover:text-emerald-500 text-white/10">
                                        <Database className="w-3 h-3" />
                                      </div>
                                    </div>
                                  </button>
                                ))
                              }
                            </div>
                          )}
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              )}

            </div>
          </section>
        </div>

        <div className="mt-12 p-6 bg-white/[0.02] border border-white/5 rounded-2xl flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="p-2.5 bg-emerald-500/10 rounded-full animate-pulse">
              <CheckCircle2 className="w-4 h-4 text-emerald-500" />
            </div>
            <div>
              <p className="text-sm font-bold">All keys are stored locally</p>
              <p className="text-[10px] text-white/30">Your secrets never leave your browser for maximum safety.</p>
            </div>
          </div>
          <button
            onClick={handleSave}
            disabled={saving}
            className="px-10 py-3 bg-emerald-500 hover:bg-emerald-400 text-emerald-950 font-bold rounded-xl transition-all shadow-lg shadow-emerald-500/20 flex items-center gap-2 disabled:opacity-50"
          >
            {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
            Save All Configurations
          </button>
        </div>

        {success && (
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            className="fixed bottom-8 right-8 bg-emerald-500 text-emerald-950 px-6 py-3 rounded-xl font-bold flex items-center gap-2 shadow-2xl"
          >
            <CheckCircle2 className="w-4 h-4" />
            Integrations Updated Successfully!
          </motion.div>
        )}
      </div>
    </div>
  );
};

export default IntegrationSettings;
