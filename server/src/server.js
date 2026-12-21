const express = require('express');
const cors = require('cors');
const dotenv = require('dotenv');
const http = require('http');
const { Server } = require('socket.io');
const jwt = require('jsonwebtoken');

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

// Middleware
app.use(cors());
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

// 1. Auth routes MUST be mounted BEFORE general /api routes
const authRoutes = require('./routes/auth');
app.use('/api/auth', authRoutes);

// 2. Admin routes (protected + admin role required)
const adminRoutes = require('./routes/admin');
app.use('/api/admin', adminRoutes);

// 3. WorkSphere AI routes (protected + rate limited)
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