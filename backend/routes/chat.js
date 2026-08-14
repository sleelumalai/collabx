const express = require('express');
const router = express.Router();
const path = require('path');
const Conversation = require('../models/Conversation');
const Message = require('../models/Message');
const Notification = require('../models/Notification');
const User = require('../models/User');
const { protect } = require('../middleware/auth');
const upload = require('../middleware/upload');

// Helper to create notification + emit
const createNotification = async (io, { recipient, sender, type, message, link, meta }) => {
  try {
    const notif = await Notification.create({ recipient, sender, type, message, link, meta });
    await notif.populate('sender', 'username fullName profilePic');
    if (io) {
      io.to(recipient.toString()).emit('new_notification', notif);
    }
    return notif;
  } catch (err) {
    console.error('Notification error:', err);
  }
};

// Get all conversations
router.get('/conversations', protect, async (req, res) => {
  try {
    const conversations = await Conversation.find({
      participants: req.user._id
    })
      .populate('participants', 'username fullName profilePic')
      .populate('lastMessage')
      .populate('groupAdmin', 'username fullName')
      .sort({ lastMessageAt: -1 });

    res.json({ conversations });
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Server error' });
  }
});

// Get or create 1-1 conversation
router.post('/conversations', protect, async (req, res) => {
  try {
    const { userId } = req.body;
    if (!userId) return res.status(400).json({ message: 'userId required' });
    if (userId === req.user._id.toString()) {
      return res.status(400).json({ message: 'Cannot chat with yourself' });
    }

    let conversation = await Conversation.findOne({
      isGroup: false,
      participants: { $all: [req.user._id, userId], $size: 2 }
    })
      .populate('participants', 'username fullName profilePic')
      .populate('lastMessage');

    if (conversation) return res.json({ conversation });

    conversation = await Conversation.create({
      participants: [req.user._id, userId],
      isGroup: false
    });
    await conversation.populate('participants', 'username fullName profilePic');
    res.status(201).json({ conversation });
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Server error' });
  }
});

// Get messages
router.get('/conversations/:id/messages', protect, async (req, res) => {
  try {
    const conversation = await Conversation.findById(req.params.id);
    if (!conversation) return res.status(404).json({ message: 'Conversation not found' });
    if (!conversation.participants.some(p => p.toString() === req.user._id.toString())) {
      return res.status(403).json({ message: 'Not authorized' });
    }

    const messages = await Message.find({ conversation: req.params.id })
      .populate('sender', 'username fullName profilePic')
      .sort({ createdAt: 1 })
      .limit(150);

    res.json({ messages });
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Server error' });
  }
});

// Send text message (REST)
router.post('/conversations/:id/messages', protect, async (req, res) => {
  try {
    const { content, type = 'text', mediaUrl = '' } = req.body;
    const conversation = await Conversation.findById(req.params.id);
    if (!conversation) return res.status(404).json({ message: 'Conversation not found' });
    if (!conversation.participants.some(p => p.toString() === req.user._id.toString())) {
      return res.status(403).json({ message: 'Not authorized' });
    }

    const message = await Message.create({
      conversation: req.params.id,
      sender: req.user._id,
      content,
      type,
      mediaUrl,
      readBy: [req.user._id]
    });
    await message.populate('sender', 'username fullName profilePic');

    conversation.lastMessage = message._id;
    conversation.lastMessageAt = new Date();
    await conversation.save();

    const io = req.app.get('io');
    // Notify other participants
    for (const pid of conversation.participants) {
      if (pid.toString() !== req.user._id.toString()) {
        await createNotification(io, {
          recipient: pid,
          sender: req.user._id,
          type: conversation.isGroup ? 'group_message' : 'message',
          message: conversation.isGroup
            ? `${req.user.username} sent a message in ${conversation.groupName}`
            : `${req.user.username} sent you a message`,
          link: `/chat/${conversation._id}`
        });
      }
    }

    res.status(201).json({ message });
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Server error' });
  }
});

// Upload media + send message
router.post('/conversations/:id/media', protect, upload.single('file'), async (req, res) => {
  try {
    if (!req.file) return res.status(400).json({ message: 'No file uploaded' });

    const conversation = await Conversation.findById(req.params.id);
    if (!conversation) return res.status(404).json({ message: 'Conversation not found' });
    if (!conversation.participants.some(p => p.toString() === req.user._id.toString())) {
      return res.status(403).json({ message: 'Not authorized' });
    }

    const mime = req.file.mimetype;
    let type = 'image';
    if (mime.startsWith('video/')) type = 'video';
    else if (mime.startsWith('audio/')) type = 'voice';

    const mediaUrl = `/uploads/${req.file.filename}`;

    const message = await Message.create({
      conversation: req.params.id,
      sender: req.user._id,
      content: req.body.content || '',
      type,
      mediaUrl,
      readBy: [req.user._id]
    });
    await message.populate('sender', 'username fullName profilePic');

    conversation.lastMessage = message._id;
    conversation.lastMessageAt = new Date();
    await conversation.save();

    const io = req.app.get('io');
    // Emit via socket
    conversation.participants.forEach(pid => {
      io.to(pid.toString()).emit('receive_message', {
        message,
        conversationId: conversation._id.toString()
      });
    });

    // Notifications
    for (const pid of conversation.participants) {
      if (pid.toString() !== req.user._id.toString()) {
        await createNotification(io, {
          recipient: pid,
          sender: req.user._id,
          type: conversation.isGroup ? 'group_message' : 'message',
          message: `${req.user.username} sent a ${type}`,
          link: `/chat/${conversation._id}`
        });
      }
    }

    res.status(201).json({ message });
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Server error', error: error.message });
  }
});

// Create Group
router.post('/groups', protect, async (req, res) => {
  try {
    const { name, memberIds = [] } = req.body;
    if (!name || !name.trim()) {
      return res.status(400).json({ message: 'Group name required' });
    }

    const participants = [...new Set([req.user._id.toString(), ...memberIds.map(String)])];

    const conversation = await Conversation.create({
      participants,
      isGroup: true,
      groupName: name.trim(),
      groupAdmin: req.user._id
    });

    await conversation.populate('participants', 'username fullName profilePic');
    await conversation.populate('groupAdmin', 'username fullName');

    const io = req.app.get('io');
    // Notify members
    for (const pid of memberIds) {
      if (pid !== req.user._id.toString()) {
        await createNotification(io, {
          recipient: pid,
          sender: req.user._id,
          type: 'group_invite',
          message: `${req.user.username} added you to group "${name.trim()}"`,
          link: `/chat/${conversation._id}`
        });
      }
    }

    res.status(201).json({ conversation });
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Server error' });
  }
});

// Add members to group
router.post('/groups/:id/members', protect, async (req, res) => {
  try {
    const { memberIds } = req.body;
    const conversation = await Conversation.findById(req.params.id);

    if (!conversation || !conversation.isGroup) {
      return res.status(404).json({ message: 'Group not found' });
    }
    if (conversation.groupAdmin.toString() !== req.user._id.toString()) {
      return res.status(403).json({ message: 'Only admin can add members' });
    }

    await Conversation.findByIdAndUpdate(req.params.id, {
      $addToSet: { participants: { $each: memberIds } }
    });

    const updated = await Conversation.findById(req.params.id)
      .populate('participants', 'username fullName profilePic')
      .populate('groupAdmin', 'username fullName');

    const io = req.app.get('io');
    for (const pid of memberIds) {
      await createNotification(io, {
        recipient: pid,
        sender: req.user._id,
        type: 'group_invite',
        message: `${req.user.username} added you to "${conversation.groupName}"`,
        link: `/chat/${conversation._id}`
      });
    }

    res.json({ conversation: updated });
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Server error' });
  }
});

// Leave group
router.post('/groups/:id/leave', protect, async (req, res) => {
  try {
    const conversation = await Conversation.findById(req.params.id);
    if (!conversation || !conversation.isGroup) {
      return res.status(404).json({ message: 'Group not found' });
    }

    await Conversation.findByIdAndUpdate(req.params.id, {
      $pull: { participants: req.user._id }
    });

    res.json({ message: 'Left group' });
  } catch (error) {
    res.status(500).json({ message: 'Server error' });
  }
});


// Get group/conversation info
router.get('/conversations/:id/info', protect, async (req, res) => {
  try {
    const conversation = await Conversation.findById(req.params.id)
      .populate('participants', 'username fullName profilePic isOnline')
      .populate('groupAdmin', 'username fullName profilePic');
    if (!conversation) return res.status(404).json({ message: 'Not found' });
    if (!conversation.participants.some(p => p._id.toString() === req.user._id.toString())) {
      return res.status(403).json({ message: 'Not authorized' });
    }
    res.json({ conversation });
  } catch (error) {
    res.status(500).json({ message: 'Server error' });
  }
});

// Update group name (admin only)
router.patch('/groups/:id', protect, async (req, res) => {
  try {
    const { name } = req.body;
    const conversation = await Conversation.findById(req.params.id);
    if (!conversation || !conversation.isGroup) return res.status(404).json({ message: 'Group not found' });
    if (conversation.groupAdmin.toString() !== req.user._id.toString()) {
      return res.status(403).json({ message: 'Only admin can edit group' });
    }
    if (name?.trim()) conversation.groupName = name.trim();
    await conversation.save();
    await conversation.populate('participants', 'username fullName profilePic');
    await conversation.populate('groupAdmin', 'username fullName profilePic');
    res.json({ conversation });
  } catch (error) {
    res.status(500).json({ message: 'Server error' });
  }
});

// Remove member (admin only)
router.delete('/groups/:id/members/:userId', protect, async (req, res) => {
  try {
    const conversation = await Conversation.findById(req.params.id);
    if (!conversation || !conversation.isGroup) return res.status(404).json({ message: 'Group not found' });
    if (conversation.groupAdmin.toString() !== req.user._id.toString()) {
      return res.status(403).json({ message: 'Only admin can remove members' });
    }
    if (req.params.userId === conversation.groupAdmin.toString()) {
      return res.status(400).json({ message: 'Cannot remove admin' });
    }
    await Conversation.findByIdAndUpdate(req.params.id, {
      $pull: { participants: req.params.userId }
    });
    const updated = await Conversation.findById(req.params.id)
      .populate('participants', 'username fullName profilePic')
      .populate('groupAdmin', 'username fullName');
    res.json({ conversation: updated });
  } catch (error) {
    res.status(500).json({ message: 'Server error' });
  }
});


module.exports = router;

// Edit message
router.patch('/messages/:id', protect, async (req, res) => {
  try {
    const { content } = req.body;
    const message = await Message.findById(req.params.id);
    if (!message) return res.status(404).json({ message: 'Message not found' });
    if (message.sender.toString() !== req.user._id.toString()) {
      return res.status(403).json({ message: 'Not authorized' });
    }
    if (message.deleted) return res.status(400).json({ message: 'Cannot edit deleted message' });

    message.content = content;
    message.edited = true;
    await message.save();
    await message.populate('sender', 'username fullName profilePic');

    const io = req.app.get('io');
    const conversation = await Conversation.findById(message.conversation);
    conversation.participants.forEach(pid => {
      io.to(pid.toString()).emit('message_edited', { message });
    });

    res.json({ message });
  } catch (error) {
    res.status(500).json({ message: 'Server error' });
  }
});

// Delete message (soft delete)
router.delete('/messages/:id', protect, async (req, res) => {
  try {
    const message = await Message.findById(req.params.id);
    if (!message) return res.status(404).json({ message: 'Message not found' });
    if (message.sender.toString() !== req.user._id.toString()) {
      return res.status(403).json({ message: 'Not authorized' });
    }

    message.deleted = true;
    message.content = 'This message was deleted';
    message.mediaUrl = '';
    await message.save();

    const io = req.app.get('io');
    const conversation = await Conversation.findById(message.conversation);
    conversation.participants.forEach(pid => {
      io.to(pid.toString()).emit('message_deleted', { messageId: message._id, conversationId: message.conversation });
    });

    res.json({ message: 'Message deleted' });
  } catch (error) {
    res.status(500).json({ message: 'Server error' });
  }
});

// Forward message to another conversation
router.post('/messages/:id/forward', protect, async (req, res) => {
  try {
    const { conversationId } = req.body;
    const original = await Message.findById(req.params.id);
    if (!original || original.deleted) return res.status(404).json({ message: 'Message not found' });

    const conversation = await Conversation.findById(conversationId);
    if (!conversation) return res.status(404).json({ message: 'Conversation not found' });
    if (!conversation.participants.some(p => p.toString() === req.user._id.toString())) {
      return res.status(403).json({ message: 'Not authorized' });
    }

    const message = await Message.create({
      conversation: conversationId,
      sender: req.user._id,
      content: original.content,
      type: original.type,
      mediaUrl: original.mediaUrl,
      forwarded: true,
      readBy: [req.user._id]
    });
    await message.populate('sender', 'username fullName profilePic');

    conversation.lastMessage = message._id;
    conversation.lastMessageAt = new Date();
    await conversation.save();

    const io = req.app.get('io');
    conversation.participants.forEach(pid => {
      io.to(pid.toString()).emit('receive_message', {
        message,
        conversationId
      });
    });

    res.status(201).json({ message });
  } catch (error) {
    res.status(500).json({ message: 'Server error' });
  }
});
