/**
 * server.js — Antharangam Backend Entry Point
 *
 * Stack: Express + MongoDB (Mongoose) + Socket.IO
 *
 * Loaded environment:
 *   PORT, MONGO_URI, JWT_SECRET
 *   TWILIO_*, AGORA_*, RAZORPAY_*, DO_SPACES_*
 */

require('dotenv').config();

const http   = require('http');
const mongoose = require('mongoose');
const app    = require('./app');
const connectDB      = require('./config/db');
const { initSocket } = require('./socket/socketManager');
const logger         = require('./utils/logger');

const httpServer = http.createServer(app);
initSocket(httpServer);

const PORT = process.env.PORT || 5000;

connectDB().then(() => {
  httpServer.listen(PORT, '0.0.0.0', () => {
    logger.info(`
╔══════════════════════════════════════════════════════╗
║          ANTHARANGAM Backend Running                 ║
║  Port     : ${PORT}                                     ║
║  Mode     : ${process.env.NODE_ENV || 'development'}                     ║
║  MongoDB  : connected                                ║
║  Socket   : active                                   ║
╚══════════════════════════════════════════════════════╝
    `);
  });
});

const shutdown = (signal) => {
  logger.info(`${signal} received: closing HTTP server`);
  httpServer.close(async () => {
    await mongoose.connection.close();
    logger.info('HTTP server and MongoDB connection closed');
    process.exit(0);
  });
};

process.on('SIGTERM', () => shutdown('SIGTERM'));
process.on('SIGINT', () => shutdown('SIGINT'));

module.exports = { app, httpServer };
