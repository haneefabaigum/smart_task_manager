const express = require('express');
const cors = require('cors');
const dotenv = require('dotenv');
const http = require('http');
const { Server } = require('socket.io');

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

// 2. Task API routes (protected)
const apiRoutes = require('./routes/api');
if (apiRoutes.setIo) {
  apiRoutes.setIo(io);
}
app.use('/api', apiRoutes);

// Test route
app.get('/', (req, res) => {
  res.json({ message: 'Smart Task Manager API is running!' });
});

// Socket.io connection
io.on('connection', (socket) => {
  console.log('User connected:', socket.id);

  socket.on('task-updated', (data) => {
    socket.broadcast.emit('task-updated', data);
  });

  socket.on('disconnect', () => {
    console.log('User disconnected:', socket.id);
  });
});

const PORT = process.env.PORT || 5000;
server.listen(PORT, () => {
  console.log(`Server running on port ${PORT}`);
});

module.exports = { app, server, io };