import express from 'express';
import cors from 'cors';
import dotenv from 'dotenv';
import { fileURLToPath } from 'url';
import { dirname, join } from 'path';
import fs from 'fs';
import { pool, initializeDatabase } from './config/database.js';
import rateLimit from 'express-rate-limit';
import helmet from 'helmet';
import morgan from 'morgan';
import { createServer } from 'http';
import { Server } from 'socket.io';

// Load environment variables
dotenv.config();
const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);
const app = express();
const server = createServer(app);
const io = new Server(server, {
  cors: {
    origin: process.env.NODE_ENV === 'production' 
      ? ['https://your-production-domain.com'] 
      : ['http://localhost:3000', 'http://localhost:5000'],
    methods: ['GET', 'POST']
  }
});
const PORT = process.env.PORT || 5000;
const isProduction = process.env.NODE_ENV === 'production';

// Socket.io connection
io.on('connection', (socket) => {
  console.log('New client connected');
  socket.on('disconnect', () => {
    console.log('Client disconnected');
  });
});

// Attach io to app
app.locals.io = io;

// Security Middleware
app.use(helmet());
app.use(cors({
  origin: isProduction 
    ? ['https://your-production-domain.com'] 
    : ['http://localhost:3000', 'http://localhost:5000'],
  credentials: true,
  methods: ['GET', 'POST', 'PUT', 'DELETE']
}));

// Rate Limiting
const limiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 100
});
app.use(limiter);

// Request Logging
app.use(morgan(isProduction ? 'combined' : 'dev'));

// Body Parsing
app.use(express.json({ limit: '10kb' }));
app.use(express.urlencoded({ extended: true, limit: '10kb' }));

// Serve static files from public directory
app.use(express.static(join(__dirname, 'public')));

// Database Initialization
async function initializeApp() {
  try {
    console.log('\n🔍 Initializing database...');
    await initializeDatabase();

    // Import routes
    const { default: authRoutes } = await import('./routes/auth.routes.js');
    const { default: appointmentRoutes } = await import('./routes/appointment.routes.js');
    const { default: bedRoutes } = await import('./routes/bed.routes.js');
    const { default: historyRoutes } = await import('./routes/history.routes.js');

    // Apply routes
    app.use('/api/auth', authRoutes);
    app.use('/api/appointments', appointmentRoutes);
    app.use('/api/beds', bedRoutes);
    app.use('/api/history', historyRoutes);

    // Welcome Route
    app.get('/', (req, res) => {
      res.json({
        success: true,
        message: 'Hospital Management System API',
        documentation: 'http://localhost:5000/api-docs'
      });
    });

    // Health Check
    app.get('/health', async (req, res) => {
      try {
        await pool.query('SELECT 1');
        res.status(200).json({ 
          status: 'healthy',
          database: 'connected',
          timestamp: new Date().toISOString()
        });
      } catch (err) {
        res.status(500).json({ 
          status: 'unhealthy',
          database: 'disconnected',
          error: err.message 
        });
      }
    });

    // 404 Handler
    app.use((req, res) => {
      res.status(404).json({ 
        success: false,
        message: 'Route not found',
        path: req.path 
      });
    });

    // Error Handler
    app.use((err, req, res, next) => {
      console.error('Server error:', err.stack);
      res.status(500).json({ 
        success: false,
        message: 'Internal server error',
        ...(!isProduction && { error: err.message })
      });
    });

    // Start server
    server.listen(PORT, () => {
      console.log(`\n🚀 Server running on http://localhost:${PORT}`);
      console.log('📡 Environment:', isProduction ? 'Production' : 'Development');
    });

  } catch (error) {
    console.error('Failed to initialize application:', error.stack);
    process.exit(1);
  }
}

// Start the application
initializeApp();

// Error handlers
process.on('unhandledRejection', (err) => {
  console.error('Unhandled Rejection:', err.stack);
  process.exit(1);
});

process.on('uncaughtException', (err) => {
  console.error('Uncaught Exception:', err.stack);
  process.exit(1);
});