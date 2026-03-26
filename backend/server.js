import 'dotenv/config';
import express from 'express';
import cors from 'cors';
import axios from 'axios';
import { Resend } from 'resend';
import { createClient } from '@supabase/supabase-js';

const app = express();
const port = process.env.PORT || 4000;

// Supabase OAuth Config
const SUPABASE_CLIENT_ID = process.env.SUPABASE_CLIENT_ID;
const SUPABASE_CLIENT_SECRET = process.env.SUPABASE_CLIENT_SECRET;
const SUPABASE_REDIRECT_URI = process.env.SUPABASE_REDIRECT_URI || 'http://localhost:5173/settings/integrations';

// Middleware
app.use(cors());
app.use(express.json());

// Initialize Clients (Fallback to placeholders if env vars are missing)
const resend = process.env.RESEND_API_KEY ? new Resend(process.env.RESEND_API_KEY) : null;
const supabase = (process.env.SUPABASE_URL && process.env.SUPABASE_ANON_KEY)
  ? createClient(process.env.SUPABASE_URL, process.env.SUPABASE_ANON_KEY)
  : null;

// --- PayMongo Integration ---
app.post('/api/paymongo/link', async (req, res) => {
  const { amount, description, remarks } = req.body;
  const SECRET_KEY = process.env.PAYMONGO_SECRET_KEY;

  if (!SECRET_KEY) {
    return res.status(500).json({ error: 'PayMongo Secret Key not configured on server' });
  }

  try {
    const response = await axios.post('https://api.paymongo.com/v1/links', {
      data: {
        attributes: {
          amount: amount * 100, // PayMongo expects centavos
          description,
          remarks
        }
      }
    }, {
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Basic ${Buffer.from(SECRET_KEY).toString('base64')}`
      }
    });

    res.json(response.data.data);
  } catch (error) {
    console.error('PayMongo Error:', error.response?.data || error.message);
    res.status(400).json({ error: error.response?.data?.errors[0]?.detail || 'Payment linkage failed' });
  }
});

// --- Resend Email Integration ---
app.post('/api/resend/send', async (req, res) => {
  const { to, subject, html } = req.body;

  if (!resend) {
    return res.status(500).json({ error: 'Resend API Key not configured on server' });
  }

  try {
    const data = await resend.emails.send({
      from: 'Gemma Builder <onboarding@resend.dev>',
      to,
      subject,
      html
    });

    res.json(data);
  } catch (error) {
    console.error('Resend Error:', error);
    res.status(400).json({ error: error.message });
  }
});

// --- Supabase Management OAuth ---

// Exchange code for token
app.get('/api/supabase/oauth/authorize', (req, res) => {
  const url = `https://api.supabase.com/v1/oauth/authorize?client_id=${SUPABASE_CLIENT_ID}&redirect_uri=${SUPABASE_REDIRECT_URI}&response_type=code`;
  res.json({ url });
});

app.post('/api/supabase/oauth/token', async (req, res) => {
  const { code } = req.body;

  if (!SUPABASE_CLIENT_ID || !SUPABASE_CLIENT_SECRET) {
    return res.status(500).json({ error: 'Supabase OAuth not configured on server' });
  }

  try {
    const params = new URLSearchParams();
    params.append('grant_type', 'authorization_code');
    params.append('code', code);
    params.append('client_id', SUPABASE_CLIENT_ID);
    params.append('client_secret', SUPABASE_CLIENT_SECRET);
    params.append('redirect_uri', SUPABASE_REDIRECT_URI);

    const response = await axios.post('https://api.supabase.com/v1/oauth/token', params, {
      headers: {
        'Content-Type': 'application/x-www-form-urlencoded',
        'Accept': 'application/json'
      }
    });

    res.json(response.data);
  } catch (error) {
    const errorData = error.response?.data || error.message;
    console.error('OAuth Token Error Details:', JSON.stringify(errorData, null, 2));
    res.status(400).json({ 
      error: 'Failed to exchange token', 
      details: errorData 
    });
  }
});

// Fetch Organizations
app.get('/api/supabase/oauth/organizations', async (req, res) => {
  const authHeader = req.headers.authorization;
  if (!authHeader) return res.status(401).json({ error: 'No token provided' });

  try {
    const response = await axios.get('https://api.supabase.com/v1/organizations', {
      headers: { 'Authorization': authHeader }
    });
    res.json(response.data);
  } catch (error) {
    res.status(400).json({ error: 'Failed to fetch organizations' });
  }
});

// Fetch Projects
app.get('/api/supabase/oauth/projects', async (req, res) => {
  const authHeader = req.headers.authorization;
  if (!authHeader) return res.status(401).json({ error: 'No token provided' });

  try {
    const response = await axios.get('https://api.supabase.com/v1/projects', {
      headers: { 'Authorization': authHeader }
    });
    res.json(response.data);
  } catch (error) {
    res.status(400).json({ error: 'Failed to fetch projects' });
  }
});

// Fetch Project API Keys
app.get('/api/supabase/oauth/projects/:ref/api-keys', async (req, res) => {
  const authHeader = req.headers.authorization;
  const { ref } = req.params;
  if (!authHeader) return res.status(401).json({ error: 'No token provided' });

  try {
    const response = await axios.get(`https://api.supabase.com/v1/projects/${ref}/api-keys`, {
      headers: { 'Authorization': authHeader }
    });
    res.json(response.data);
  } catch (error) {
    console.error('Fetch Keys Error:', error.response?.data || error.message);
    res.status(400).json({ error: 'Failed to fetch project keys' });
  }
});

// --- Supabase Proxy (Optional/Custom Operations) ---
app.get('/api/supabase/health', async (req, res) => {
  if (!supabase) {
    return res.status(500).json({ status: 'Supabase client not initialized' });
  }

  try {
    const { data, error } = await supabase.from('projects').select('count', { count: 'exact', head: true });
    if (error) throw error;
    res.json({ status: 'connected', projectCount: data });
  } catch (error) {
    res.status(500).json({ status: 'error', message: error.message });
  }
});

// Root route
app.get('/', (req, res) => {
  res.send('Gemma API Backend is running! 🚀');
});

app.listen(port, () => {
  console.log(`Server is listening on port ${port}`);
});
