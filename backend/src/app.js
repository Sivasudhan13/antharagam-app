/**
 * app.js — Express application setup
 * Extracted from server.js so server.js is lean: connect DB, create HTTP server, init socket, listen.
 */

require('express-async-errors');

const express     = require('express');
const cors        = require('cors');
const helmet      = require('helmet');
const morgan      = require('morgan');
const compression = require('compression');
const path        = require('path');
const fs          = require('fs');

const errorHandler   = require('./api/middleware/errorHandler');
const { apiLimiter } = require('./api/middleware/rateLimiter');
const apiRouter      = require('./api/routes/index');

// Ensure upload dirs exist
['uploads/voice', 'logs'].forEach(dir => {
  if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
});

const app = express();

app.use(helmet());
app.set('trust proxy', 1);
app.use(cors({ origin: process.env.CORS_ORIGIN || '*', credentials: true }));
app.use(compression());
app.use(morgan(process.env.NODE_ENV === 'production' ? 'combined' : 'dev'));

// Raw body for Razorpay webhook (must be before json parser)
app.use('/api/payments/webhook', express.raw({ type: 'application/json' }));

// Plain-text body for voice clip uploads (base64-encoded audio from React Native)
// Must be before express.json() to avoid stream being consumed
app.use(express.text({ type: 'text/plain', limit: '60mb' }));

app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true, limit: '10mb' }));

// Serve uploaded files (voice clips, PAN images)
app.use('/uploads', express.static(path.join(__dirname, '../uploads')));

// Global rate limit
app.use('/api', apiLimiter);

// Health check
app.get('/health', (req, res) =>
  res.json({ status: 'ok', uptime: process.uptime(), timestamp: new Date() })
);

// API routes
app.use('/api', apiRouter);

// 404 handler
app.use((req, res) =>
  res.status(404).json({ success: false, message: `Route ${req.originalUrl} not found` })
);

// Global error handler
app.use(errorHandler);

module.exports = app;
