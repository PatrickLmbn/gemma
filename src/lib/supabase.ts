import { createClient } from "@supabase/supabase-js";

// REPLACE THESE WITH YOUR OWN SUPABASE CREDENTIALS
const SUPABASE_URL = "https://lynlwlbwqalklqkhcmco.supabase.co";
const SUPABASE_ANON_KEY = "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Imx5bmx3bGJ3cWFsa2xxa2hjbWNvIiwicm9sZSI6ImFub24iLCJpYXQiOjE3NzQ1MjkzNTYsImV4cCI6MjA5MDEwNTM1Nn0.2eXhm5ZFdsSWvoPVP9SQ89VO6oLrFQ2PTjk4WlIZeRM";

export const supabase = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
  auth: {
    flowType: 'implicit',
    autoRefreshToken: true,
    persistSession: true,
    detectSessionInUrl: true
  }
});
