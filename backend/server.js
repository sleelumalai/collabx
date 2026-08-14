const express = require('express');
const cors = require('cors');
const dotenv = require('dotenv');
const mongoose = require('mongoose');
const http = require('http');
const path = require('path');
const { Server } = require('socket.io');
const jwt = require('jsonwebtoken');

dotenv.config();

const app = express();
const server = http.createServer(app);
const PORT = process.env.PORT || 5000;
const JWT_SECRET = process.env.JWT_SECRET || 'collabx_secret_key_change_this_in_production';

const io = new Server(server, {
  cors: {
    origin: true,
    methods: ['GET', 'POST'],
    credentials: true
  }
});

app.use(cors({
  origin: true, // Allow all origins in development (for other devices)
  credentials: true
}));
app.use(express.json());
app.use('/uploads', express.static(path.join(__dirname, 'uploads')));

const connectDB = async () => {
  try {
    const uri = process.env.MONGODB_URI || 'mongodb://127.0.0.1:27017/collabx';
    await mongoose.connect(uri);
    console.log('✅ MongoDB Connected Successfully');
  } catch (error) {
    console.error('❌ MongoDB Connection Error:', error.message);
  }
};
connectDB();

app.set('io', io);

app.get('/', (req, res) => {
  res.json({ message: 'Welcome to CollabX API 🚀', status: 'running', version: '1.3.0' });
});

app.get('/api/health', (req, res) => {
  res.json({
    status: 'ok',
    timestamp: new Date().toISOString(),
    mongodb: mongoose.connection.readyState === 1 ? 'connected' : 'disconnected'
  });
});

app.use('/api/auth', require('./routes/auth'));
app.use('/api/social', require('./routes/social'));
app.use('/api/chat', require('./routes/chat'));
app.use('/api/notifications', require('./routes/notifications'));
app.use('/api/posts', require('./routes/posts'));

// Socket.io
io.use((socket, next) => {
  const token = socket.handshake.auth?.token;
  if (!token) return next(new Error('Authentication error'));
  try {
    const decoded = jwt.verify(token, JWT_SECRET);
    socket.userId = decoded.userId;
    next();
  } catch (err) {
    next(new Error('Authentication error'));
  }
});

io.on('connection', (socket) => {
  console.log(`🟢 User connected: ${socket.userId}`);
  socket.join(socket.userId);

  // Mark online
  const User = require('./models/User');
  User.findByIdAndUpdate(socket.userId, { isOnline: true, lastSeen: new Date() }).then(() => {
    io.emit('user_online', { userId: socket.userId });
  });

  socket.on('send_message', async (data) => {
    try {
      const Message = require('./models/Message');
      const Conversation = require('./models/Conversation');
      const { createNotification } = require('./utils/notify');

      const { conversationId, content, type = 'text', mediaUrl = '' } = data;
      const conversation = await Conversation.findById(conversationId);
      if (!conversation) return;
      if (!conversation.participants.some(p => p.toString() === socket.userId)) return;

      const message = await Message.create({
        conversation: conversationId,
        sender: socket.userId,
        content,
        type,
        mediaUrl,
        readBy: [socket.userId]
      });
      await message.populate('sender', 'username fullName profilePic');

      conversation.lastMessage = message._id;
      conversation.lastMessageAt = new Date();
      await conversation.save();

      conversation.participants.forEach(pid => {
        io.to(pid.toString()).emit('receive_message', { message, conversationId });
      });

      const sender = await User.findById(socket.userId);
      for (const pid of conversation.participants) {
        if (pid.toString() !== socket.userId) {
          await createNotification(io, {
            recipient: pid,
            sender: socket.userId,
            type: conversation.isGroup ? 'group_message' : 'message',
            message: conversation.isGroup
              ? `${sender.username} in ${conversation.groupName}: ${content?.slice(0, 40) || type}`
              : `${sender.username}: ${content?.slice(0, 40) || type}`,
            link: `/chat/${conversationId}`
          });
        }
      }
    } catch (error) {
      console.error('Socket send_message error:', error);
    }
  });

  // Mark messages as seen
  socket.on('mark_seen', async (data) => {
    try {
      const Message = require('./models/Message');
      const { conversationId } = data;
      if (!conversationId) return;

      await Message.updateMany(
        {
          conversation: conversationId,
          sender: { $ne: socket.userId },
          readBy: { $ne: socket.userId }
        },
        { $addToSet: { readBy: socket.userId } }
      );

      // Notify others in conversation that messages were seen
      const Conversation = require('./models/Conversation');
      const conversation = await Conversation.findById(conversationId);
      if (conversation) {
        conversation.participants.forEach(pid => {
          if (pid.toString() !== socket.userId) {
            io.to(pid.toString()).emit('messages_seen', {
              conversationId,
              seenBy: socket.userId
            });
          }
        });
      }
    } catch (error) {
      console.error('mark_seen error:', error);
    }
  });

  socket.on('typing', (data) => {
    data.participants?.forEach(pid => {
      if (pid !== socket.userId) {
        io.to(pid).emit('user_typing', { conversationId: data.conversationId, userId: socket.userId });
      }
    });
  });

  socket.on('stop_typing', (data) => {
    data.participants?.forEach(pid => {
      if (pid !== socket.userId) {
        io.to(pid).emit('user_stop_typing', { conversationId: data.conversationId, userId: socket.userId });
      }
    });
  });


  // ========== WEBRTC CALL SIGNALING ==========
  socket.on('call_user', (data) => {
    const { to, offer, callType, fromUser } = data;
    io.to(to).emit('incoming_call', {
      from: socket.userId,
      offer,
      callType, // 'voice' | 'video'
      fromUser
    });
  });

  socket.on('answer_call', (data) => {
    const { to, answer } = data;
    io.to(to).emit('call_answered', {
      from: socket.userId,
      answer
    });
  });

  socket.on('ice_candidate', (data) => {
    const { to, candidate } = data;
    io.to(to).emit('ice_candidate', {
      from: socket.userId,
      candidate
    });
  });

  socket.on('reject_call', (data) => {
    io.to(data.to).emit('call_rejected', { from: socket.userId });
  });

  socket.on('end_call', (data) => {
    io.to(data.to).emit('call_ended', { from: socket.userId });
  });


  // ========== GROUP CALL SIGNALING ==========
  socket.on('group_call_start', (data) => {
    const { conversationId, callType, fromUser, participantIds } = data;
    // Notify all other participants
    (participantIds || []).forEach(pid => {
      if (pid !== socket.userId) {
        io.to(pid).emit('group_call_invite', {
          conversationId,
          callType,
          from: socket.userId,
          fromUser,
          participantIds
        });
      }
    });
  });

  socket.on('group_call_join', (data) => {
    const { conversationId, to, offer, fromUser } = data;
    io.to(to).emit('group_peer_offer', {
      conversationId,
      from: socket.userId,
      offer,
      fromUser
    });
  });

  socket.on('group_call_answer', (data) => {
    const { to, answer, conversationId } = data;
    io.to(to).emit('group_peer_answer', {
      from: socket.userId,
      answer,
      conversationId
    });
  });

  socket.on('group_ice_candidate', (data) => {
    const { to, candidate, conversationId } = data;
    io.to(to).emit('group_ice_candidate', {
      from: socket.userId,
      candidate,
      conversationId
    });
  });

  socket.on('group_call_leave', (data) => {
    const { conversationId, participantIds } = data;
    (participantIds || []).forEach(pid => {
      if (pid !== socket.userId) {
        io.to(pid).emit('group_peer_left', {
          from: socket.userId,
          conversationId
        });
      }
    });
  });

  socket.on('disconnect', async () => {
    console.log(`🔴 User disconnected: ${socket.userId}`);
    try {
      await User.findByIdAndUpdate(socket.userId, { isOnline: false, lastSeen: new Date() });
      io.emit('user_offline', { userId: socket.userId, lastSeen: new Date() });
    } catch (e) {}
  });
});


server.listen(PORT, () => {
  console.log(`🚀 CollabX Backend + Socket.io running on http://localhost:${PORT}`);
});
