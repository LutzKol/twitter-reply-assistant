import express from 'express';
import cors from 'cors';
import dotenv from 'dotenv';
import path from 'path';
import { fileURLToPath } from 'url';

import authRoutes from './api/auth.js';
import profileRoutes from './api/profiles.js';
import suggestionsRoutes from './api/suggestions.js';
import analyticsRoutes from './api/analytics.js';
import queueRoutes from './api/queue.js';
import { authMiddleware } from './api/middleware.js';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
const PORT = process.env.PORT || 3000;

// Middleware
app.use(cors());
app.use(express.json());
app.use(express.static(path.join(__dirname, '../public')));

// Public routes
app.use('/api/auth', authRoutes);

// Protected routes
app.use('/api/profiles', authMiddleware, profileRoutes);
app.use('/api/suggestions', authMiddleware, suggestionsRoutes);
app.use('/api/analytics', authMiddleware, analyticsRoutes);
app.use('/api/queue', authMiddleware, queueRoutes);

// Serve dashboard
app.get('/', (req, res) => {
  res.sendFile(path.join(__dirname, '../public/index.html'));
});

app.get('/dashboard', (req, res) => {
  res.sendFile(path.join(__dirname, '../public/dashboard.html'));
});

// Error handling
app.use((err, req, res, next) => {
  console.error('Error:', err.message);
  res.status(err.status || 500).json({
    error: err.message || 'Internal server error'
  });
});

app.listen(PORT, () => {
  console.log(`Twitter Reply Assistant running at http://localhost:${PORT}`);
  console.log('Environment:', process.env.NODE_ENV || 'development');
});
