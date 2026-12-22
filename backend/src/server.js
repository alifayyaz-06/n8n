/**
 * Multi-Tenant Express + Supabase Server Entry Point
 */

import express from 'express';
import cors from 'cors';
import dotenv from 'dotenv';
import authRoutes from './routes/authRoutes.js';
import orderRoutes from './routes/orderRoutes.js';
import riderRoutes from './routes/riderRoutes.js';
import integrationRoutes from './routes/integrationRoutes.js';
import { requireAuth } from './middleware/authMiddleware.js';
import { testSupabaseConnection } from './db.js';
import { pgEnabled, testPostgresConnection, getPostgresStatus } from './pgClient.js';

dotenv.config();

const app = express();
const PORT = process.env.PORT || 5000;
const defaultOrigins = ['http://localhost:5173', 'https://n8n-one-tawny.vercel.app'];
const envOrigins = process.env.FRONTEND_URL
  ? process.env.FRONTEND_URL.split(',').map((url) => url.trim().replace(/\/$/, ''))
  : [];

const allowedOrigins = Array.from(new Set([...defaultOrigins, ...envOrigins])).filter(Boolean);

// CORS middleware setup
app.use(
  cors({
    origin: (origin, callback) => {
      // Allow requests with no origin (n8n, Postman, curl, server-to-server)
      if (!origin) return callback(null, true);
      if (allowedOrigins.includes(origin)) {
        return callback(null, true);
      }
      return callback(new Error(`Origin ${origin} not allowed by CORS`));
    },
    methods: ['GET', 'POST', 'PATCH', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Authorization'],
  })
);

// Body parsing middleware
app.use(express.json());

// Health check endpoint (Public)
app.get('/api/health', async (req, res) => {
  const [dbConnected, pgConnected] = await Promise.all([
    testSupabaseConnection(),
    testPostgresConnection(),
  ]);
  res.status(200).json({
    status: '200',
    database: dbConnected ? 'CONNECTED' : 'DISCONNECTED',
    postgres: pgConnected === null ? 'NOT_CONFIGURED' : pgConnected ? 'CONNECTED' : 'DISCONNECTED',
    environment: process.env.NODE_ENV || 'development',
    timestamp: new Date().toISOString(),
    service: 'Multi-Tenant Restaurant Order Portal API',
  });
});

// Database tier check (Public): proves backend -> PostgreSQL connectivity
app.get('/api/db/status', async (req, res) => {
  if (!pgEnabled) {
    return res.status(503).json({ success: false, postgres: 'NOT_CONFIGURED' });
  }
  try {
    const info = await getPostgresStatus();
    return res.status(200).json({ success: true, postgres: 'CONNECTED', host: process.env.DB_HOST, ...info });
  } catch (err) {
    return res.status(503).json({ success: false, postgres: 'DISCONNECTED', error: err.message });
  }
});

// Mount Public Auth Routes (login, check-phone, master key, register)
app.use('/api/auth', authRoutes);

// Authenticated user profile & tenant info endpoint
app.get('/api/auth/me', requireAuth, (req, res) => {
  return res.status(200).json({
    success: true,
    data: {
      user: req.user,
      restaurant: req.restaurant,
      role: req.role,
    },
  });
});

// Mount Authenticated & Tenant Isolated API routes
app.use('/api/orders', requireAuth, orderRoutes);
app.use('/api/riders', requireAuth, riderRoutes);

// Mount Integration API routes (n8n → Express → Supabase)
// Uses its own n8nAuthMiddleware (API key auth, not user JWT)
app.use('/api/integrations', integrationRoutes);

// 404 Route Handler
app.use((req, res) => {
  res.status(404).json({
    success: false,
    message: `Route '${req.originalUrl}' not found.`,
    error: 'NOT_FOUND',
  });
});

// Global Error Handler Middleware
app.use((err, req, res, next) => {
  console.error('Unhandled Error:', err.stack);
  res.status(500).json({
    success: false,
    message: 'Internal server error occurred.',
    error: 'SERVER_ERROR',
  });
});

// Bind to 0.0.0.0 so Render/Docker/Cloud can route traffic
app.listen(PORT, '0.0.0.0', async () => {
  console.log(`🚀 Multi-Tenant Restaurant Backend API running on port ${PORT}`);
  console.log(`📡 CORS allowed origins: ${allowedOrigins.join(', ')}`);
  console.log(`🌐 Environment: ${process.env.NODE_ENV || 'development'}`);
  await testSupabaseConnection();
  const pgOk = await testPostgresConnection();
  if (pgOk) console.log(`✅ Connected successfully to PostgreSQL at ${process.env.DB_HOST}.`);
});
