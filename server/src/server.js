const express = require('express');
const cors = require('cors');
const dotenv = require('dotenv');
const http = require('http');
const { Server } = require('socket.io');
const jwt = require('jsonwebtoken');
const helmet = require('helmet');
const { rateLimit } = require('express-rate-limit');
const { requestObservability } = require('./middleware/observability');
const pool = require('./config/database');

dotenv.config({ path: '../.env' });
dotenv.config();

const app = express();
const server = http.createServer(app);

const io = new Server(server, {
  cors: {
    origin: '*',
    methods: ['GET', 'POST', 'PUT', 'DELETE']
  }
});

// Security & Observability Middleware
app.use(helmet());
app.use(requestObservability);
const allowedOrigins = process.env.FRONTEND_URL
  ? process.env.FRONTEND_URL.split(',').map((o) => o.trim())
  : '*';
app.use(cors({ origin: allowedOrigins }));
app.use(express.json({ limit: '1mb' }));
app.use(express.urlencoded({ extended: true, limit: '1mb' }));

const globalApiLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 300,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Too many requests from this IP, please try again later.' }
});
app.use('/api', globalApiLimiter);

// 1. Auth routes MUST be mounted BEFORE general /api routes
const authRoutes = require('./routes/auth');
app.use('/api/auth', authRoutes);

// 2. Admin routes (protected + RBAC permissions)
const adminRoutes = require('./routes/admin');
app.use('/api/admin', adminRoutes);

// 3. Developer API & Key Management
const { keyManagementRouter, publicV1Router } = require('./routes/developer');
app.use('/api/developer', keyManagementRouter);
app.use('/api/v1', publicV1Router);

// 4. WorkSphere AI routes (protected + rate limited)
const aiRoutes = require('./routes/ai');
if (aiRoutes.setIo) {
  aiRoutes.setIo(io);
}
app.use('/api/ai', aiRoutes);

// 3. Task API routes (protected)
const apiRoutes = require('./routes/api');
if (apiRoutes.setIo) {
  apiRoutes.setIo(io);
}
app.use('/api', apiRoutes);

// Test & health routes
app.get('/', (req, res) => {
  res.json({ message: 'Smart Task Manager API is running!' });
});

app.get('/health', (req, res) => {
  res.json({ status: 'ok', service: 'worksphere-ai-backend' });
});

app.get('/health/metrics', async (req, res) => {
  let dbOk = false;
  let dbLatencyMs = null;
  try {
    const t0 = Date.now();
    await pool.query('SELECT 1');
    dbLatencyMs = Date.now() - t0;
    dbOk = true;
  } catch {
    dbOk = false;
  }
  res.json({
    status: dbOk ? 'ok' : 'degraded',
    uptimeSeconds: Math.round(process.uptime()),
    memoryMb: Math.round(process.memoryUsage().rss / (1024 * 1024)),
    dbOk,
    dbLatencyMs
  });
});

const JWT_SECRET = process.env.JWT_SECRET || 'dev-secret-key-please-change';

// Socket.io connection with JWT user-room isolation
io.on('connection', (socket) => {
  try {
    const token = socket.handshake?.auth?.token;
    if (token) {
      const decoded = jwt.verify(token, JWT_SECRET);
      if (decoded?.id) {
        socket.join(`user:${decoded.id}`);
      }
    }
  } catch {
    // Unauthenticated sockets do not join any user room
  }

  socket.on('disconnect', () => {});
});

const PORT = process.env.PORT || 5000;
if (require.main === module) {
  server.listen(PORT, () => {
    console.log(`Server running on port ${PORT}`);
  });
}

module.exports = { app, server, io };