const express = require('express');
const router = express.Router();
const User = require('../models/User');
const FriendRequest = require('../models/FriendRequest');
const { protect } = require('../middleware/auth');

// ==================== FOLLOW / UNFOLLOW ====================

// Follow a user
router.post('/follow/:userId', protect, async (req, res) => {
  try {
    const targetId = req.params.userId;
    const currentUserId = req.user._id;

    if (targetId === currentUserId.toString()) {
      return res.status(400).json({ message: 'You cannot follow yourself' });
    }

    const targetUser = await User.findById(targetId);
    if (!targetUser) {
      return res.status(404).json({ message: 'User not found' });
    }

    // Already following?
    if (req.user.following.includes(targetId)) {
      return res.status(400).json({ message: 'Already following this user' });
    }

    // Add to following & followers
    await User.findByIdAndUpdate(currentUserId, { $addToSet: { following: targetId } });
    await User.findByIdAndUpdate(targetId, { $addToSet: { followers: currentUserId } });

    res.json({ message: 'Followed successfully', following: true });
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Server error', error: error.message });
  }
});

// Unfollow a user
router.post('/unfollow/:userId', protect, async (req, res) => {
  try {
    const targetId = req.params.userId;
    const currentUserId = req.user._id;

    await User.findByIdAndUpdate(currentUserId, { $pull: { following: targetId } });
    await User.findByIdAndUpdate(targetId, { $pull: { followers: currentUserId } });

    res.json({ message: 'Unfollowed successfully', following: false });
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Server error', error: error.message });
  }
});

// Get followers of a user
router.get('/followers/:userId', protect, async (req, res) => {
  try {
    const user = await User.findById(req.params.userId)
      .populate('followers', 'username fullName profilePic');
    if (!user) return res.status(404).json({ message: 'User not found' });
    res.json({ followers: user.followers });
  } catch (error) {
    res.status(500).json({ message: 'Server error' });
  }
});

// Get following of a user
router.get('/following/:userId', protect, async (req, res) => {
  try {
    const user = await User.findById(req.params.userId)
      .populate('following', 'username fullName profilePic');
    if (!user) return res.status(404).json({ message: 'User not found' });
    res.json({ following: user.following });
  } catch (error) {
    res.status(500).json({ message: 'Server error' });
  }
});

// ==================== FRIEND REQUESTS ====================

// Send friend request
router.post('/friend-request/:userId', protect, async (req, res) => {
  try {
    const toUserId = req.params.userId;
    const fromUserId = req.user._id;

    if (toUserId === fromUserId.toString()) {
      return res.status(400).json({ message: 'Cannot send request to yourself' });
    }

    const toUser = await User.findById(toUserId);
    if (!toUser) return res.status(404).json({ message: 'User not found' });

    // Check if already friends (accepted)
    const existingAccepted = await FriendRequest.findOne({
      $or: [
        { from: fromUserId, to: toUserId, status: 'accepted' },
        { from: toUserId, to: fromUserId, status: 'accepted' }
      ]
    });
    if (existingAccepted) {
      return res.status(400).json({ message: 'Already friends' });
    }

    // Check pending request
    const existingPending = await FriendRequest.findOne({
      $or: [
        { from: fromUserId, to: toUserId, status: 'pending' },
        { from: toUserId, to: fromUserId, status: 'pending' }
      ]
    });
    if (existingPending) {
      return res.status(400).json({ message: 'Friend request already pending' });
    }

    const request = await FriendRequest.create({
      from: fromUserId,
      to: toUserId,
      status: 'pending'
    });

    await request.populate('from', 'username fullName profilePic');
    await request.populate('to', 'username fullName profilePic');

    res.status(201).json({ message: 'Friend request sent', request });
  } catch (error) {
    if (error.code === 11000) {
      return res.status(400).json({ message: 'Request already exists' });
    }
    console.error(error);
    res.status(500).json({ message: 'Server error', error: error.message });
  }
});

// Accept friend request
router.post('/friend-request/:requestId/accept', protect, async (req, res) => {
  try {
    const request = await FriendRequest.findById(req.params.requestId);
    if (!request) return res.status(404).json({ message: 'Request not found' });

    if (request.to.toString() !== req.user._id.toString()) {
      return res.status(403).json({ message: 'Not authorized to accept this request' });
    }

    if (request.status !== 'pending') {
      return res.status(400).json({ message: 'Request is not pending' });
    }

    request.status = 'accepted';
    await request.save();

    // Also auto-follow each other (optional but common)
    await User.findByIdAndUpdate(request.from, { $addToSet: { following: request.to, followers: request.to } });
    await User.findByIdAndUpdate(request.to, { $addToSet: { following: request.from, followers: request.from } });

    res.json({ message: 'Friend request accepted', request });
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Server error' });
  }
});

// Reject friend request
router.post('/friend-request/:requestId/reject', protect, async (req, res) => {
  try {
    const request = await FriendRequest.findById(req.params.requestId);
    if (!request) return res.status(404).json({ message: 'Request not found' });

    if (request.to.toString() !== req.user._id.toString()) {
      return res.status(403).json({ message: 'Not authorized to reject this request' });
    }

    request.status = 'rejected';
    await request.save();

    res.json({ message: 'Friend request rejected' });
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Server error' });
  }
});

// Get incoming friend requests
router.get('/friend-requests', protect, async (req, res) => {
  try {
    const requests = await FriendRequest.find({
      to: req.user._id,
      status: 'pending'
    })
      .populate('from', 'username fullName profilePic bio')
      .sort({ createdAt: -1 });

    res.json({ requests });
  } catch (error) {
    res.status(500).json({ message: 'Server error' });
  }
});

// Get sent friend requests
router.get('/friend-requests/sent', protect, async (req, res) => {
  try {
    const requests = await FriendRequest.find({
      from: req.user._id,
      status: 'pending'
    })
      .populate('to', 'username fullName profilePic')
      .sort({ createdAt: -1 });

    res.json({ requests });
  } catch (error) {
    res.status(500).json({ message: 'Server error' });
  }
});

// Get friends list (accepted)
router.get('/friends', protect, async (req, res) => {
  try {
    const accepted = await FriendRequest.find({
      status: 'accepted',
      $or: [{ from: req.user._id }, { to: req.user._id }]
    })
      .populate('from', 'username fullName profilePic')
      .populate('to', 'username fullName profilePic');

    const friends = accepted.map(r => {
      const friend = r.from._id.toString() === req.user._id.toString() ? r.to : r.from;
      return friend;
    });

    res.json({ friends });
  } catch (error) {
    res.status(500).json({ message: 'Server error' });
  }
});

// Search users
router.get('/users/search', protect, async (req, res) => {
  try {
    const q = req.query.q || '';
    if (!q.trim()) return res.json({ users: [] });

    const users = await User.find({
      $or: [
        { username: { $regex: q, $options: 'i' } },
        { fullName: { $regex: q, $options: 'i' } }
      ],
      _id: { $ne: req.user._id }
    })
      .select('username fullName profilePic bio followers following')
      .limit(20);

    res.json({ users });
  } catch (error) {
    res.status(500).json({ message: 'Server error' });
  }
});

// Get user profile by username or id
router.get('/users/:id', protect, async (req, res) => {
  try {
    const user = await User.findById(req.params.id)
      .select('-password')
      .populate('followers', 'username fullName profilePic')
      .populate('following', 'username fullName profilePic');

    if (!user) return res.status(404).json({ message: 'User not found' });

    // Check relationship
    const isFollowing = req.user.following.some(id => id.toString() === user._id.toString());
    
    const friendRequest = await FriendRequest.findOne({
      $or: [
        { from: req.user._id, to: user._id },
        { from: user._id, to: req.user._id }
      ]
    });

    res.json({
      user,
      isFollowing,
      friendStatus: friendRequest ? friendRequest.status : null,
      friendRequestId: friendRequest ? friendRequest._id : null,
      isIncomingRequest: friendRequest ? friendRequest.to.toString() === req.user._id.toString() : false
    });
  } catch (error) {
    res.status(500).json({ message: 'Server error' });
  }
});

module.exports = router;
