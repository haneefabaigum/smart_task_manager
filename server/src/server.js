const express = require('express');
const cors = require('cors');
const dotenv = require('dotenv');
const http = require('http');
const { Server } = require('socket.io');

dotenv.config({ path: '../.env' });

const app = express();
const server = http.createServer(app);
const io = new Server(server, {
  cors: { origin: "http://localhost:3000", methods: ["GET", "POST", "PUT", "DELETE"] }
});

// Tell api.js about io
const apiRoutes = require('./routes/api');
apiRoutes.setIo(io);

app.use(cors());
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

app.get('/', (req, res) => res.json({ message: 'Smart Task Manager API is running!' }));
app.use('/api', apiRoutes);

io.on('connection', (socket) => {
  console.log('User connected:', socket.id);
  socket.on('task-updated', (data) => socket.broadcast.emit('task-updated', data));
  socket.on('disconnect', () => console.log('User disconnected:', socket.id));
});

const PORT = process.env.PORT || 5000;
server.listen(PORT, () => console.log(`Server running on port ${PORT}`));

module.exports = { app, server, io };