import React, { useEffect, useState } from "react";
import { BrowserRouter as Router, Routes, Route, Navigate, useNavigate } from "react-router-dom";
import { supabase } from "./lib/supabase";
import Auth from "./components/Auth";
import Dashboard from "./components/Dashboard";
import AIBuilder from "./components/AIBuilder";
import PersonalSettings from "./components/PersonalSettings";
import IntegrationSettings from "./components/IntegrationSettings";

const AppContent: React.FC = () => {
  const [session, setSession] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const navigate = useNavigate();

  useEffect(() => {
    supabase.auth.getSession().then(({ data: { session } }) => {
      setSession(session);
      setLoading(false);
    });

    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, session) => {
      setSession(session);
      if (!session) navigate("/");
    });

    return () => subscription.unsubscribe();
  }, [navigate]);

  if (loading) {
    return (
      <div className="min-h-screen bg-[#0a0a0c] flex items-center justify-center">
        <div className="w-12 h-12 border-4 border-emerald-500/20 border-t-emerald-500 rounded-full animate-spin" />
      </div>
    );
  }

  return (
    <Routes>
      <Route 
        path="/" 
        element={
          !session ? (
            <Auth />
          ) : (
            <Dashboard 
              onOpenProject={(project) => {
                navigate(`/builder/${project.id}`);
              }}
              onCreateNew={() => {
                navigate("/builder");
              }}
            />
          )
        } 
      />
      <Route 
        path="/builder/:id?" 
        element={
          session ? (
            <AIBuilder />
          ) : (
            <Navigate to="/" />
          )
        } 
      />
      <Route 
        path="/settings/personal" 
        element={
          session ? (
            <PersonalSettings />
          ) : (
            <Navigate to="/" />
          )
        } 
      />
      <Route 
        path="/settings/integrations" 
        element={
          session ? (
            <IntegrationSettings />
          ) : (
            <Navigate to="/" />
          )
        } 
      />
    </Routes>
  );
};

const App: React.FC = () => (
  <Router>
    <AppContent />
  </Router>
);

export default App;