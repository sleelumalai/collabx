const express = require('express');
const router = express.Router();
const Post = require('../models/Post');
const User = require('../models/User');
const { protect } = require('../middleware/auth');
const upload = require('../middleware/upload');
const { createNotification } = require('../utils/notify');

// Create post (text + optional image)
router.post('/', protect, upload.single('image'), async (req, res) => {
  try {
    const content = req.body.content || '';
    if (!content.trim() && !req.file) {
      return res.status(400).json({ message: 'Content or image required' });
    }

    const image = req.file ? `/uploads/${req.file.filename}` : '';

    const post = await Post.create({
      author: req.user._id,
      content: content.trim(),
      image,
      views: [req.user._id]
    });

    await post.populate('author', 'username fullName profilePic');

    res.status(201).json({ post });
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Server error', error: error.message });
  }
});

// Home Feed - posts from following + own posts (not expired)
router.get('/feed', protect, async (req, res) => {
  try {
    const followingIds = [...req.user.following.map(id => id.toString()), req.user._id.toString()];

    const posts = await Post.find({
      author: { $in: followingIds },
      expiresAt: { $gt: new Date() }
    })
      .populate('author', 'username fullName profilePic')
      .populate('likes', 'username fullName')
      .populate('comments.user', 'username fullName profilePic')
      .populate('views', 'username fullName')
      .sort({ createdAt: -1 })
      .limit(50);

    res.json({ posts });
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Server error' });
  }
});

// Get single post + record view
router.get('/:id', protect, async (req, res) => {
  try {
    const post = await Post.findById(req.params.id)
      .populate('author', 'username fullName profilePic')
      .populate('likes', 'username fullName profilePic')
      .populate('comments.user', 'username fullName profilePic')
      .populate('views', 'username fullName profilePic');

    if (!post || post.expiresAt < new Date()) {
      return res.status(404).json({ message: 'Post not found or expired' });
    }

    // Add view if not already viewed
    if (!post.views.some(v => v._id.toString() === req.user._id.toString())) {
      post.views.push(req.user._id);
      await post.save();
      await post.populate('views', 'username fullName profilePic');
    }

    res.json({ post });
  } catch (error) {
    res.status(500).json({ message: 'Server error' });
  }
});

// Like / Unlike
router.post('/:id/like', protect, async (req, res) => {
  try {
    const post = await Post.findById(req.params.id);
    if (!post || post.expiresAt < new Date()) {
      return res.status(404).json({ message: 'Post not found' });
    }

    const alreadyLiked = post.likes.some(id => id.toString() === req.user._id.toString());

    if (alreadyLiked) {
      post.likes = post.likes.filter(id => id.toString() !== req.user._id.toString());
    } else {
      post.likes.push(req.user._id);

      // Notify author
      if (post.author.toString() !== req.user._id.toString()) {
        const io = req.app.get('io');
        await createNotification(io, {
          recipient: post.author,
          sender: req.user._id,
          type: 'follow', // reuse or we can add 'like' type later
          message: `${req.user.username} liked your post`,
          link: `/`
        });
      }
    }

    await post.save();
    await post.populate('likes', 'username fullName profilePic');

    res.json({
      liked: !alreadyLiked,
      likesCount: post.likes.length,
      likes: post.likes
    });
  } catch (error) {
    res.status(500).json({ message: 'Server error' });
  }
});

// Add comment
router.post('/:id/comment', protect, async (req, res) => {
  try {
    const { text } = req.body;
    if (!text?.trim()) return res.status(400).json({ message: 'Comment text required' });

    const post = await Post.findById(req.params.id);
    if (!post || post.expiresAt < new Date()) {
      return res.status(404).json({ message: 'Post not found' });
    }

    post.comments.push({
      user: req.user._id,
      text: text.trim()
    });

    await post.save();
    await post.populate('comments.user', 'username fullName profilePic');

    // Notify author
    if (post.author.toString() !== req.user._id.toString()) {
      const io = req.app.get('io');
      await createNotification(io, {
        recipient: post.author,
        sender: req.user._id,
        type: 'message',
        message: `${req.user.username} commented on your post`,
        link: `/`
      });
    }

    res.status(201).json({
      comments: post.comments,
      commentsCount: post.comments.length
    });
  } catch (error) {
    res.status(500).json({ message: 'Server error' });
  }
});

// Delete own post
router.delete('/:id', protect, async (req, res) => {
  try {
    const post = await Post.findById(req.params.id);
    if (!post) return res.status(404).json({ message: 'Post not found' });

    if (post.author.toString() !== req.user._id.toString()) {
      return res.status(403).json({ message: 'Not authorized' });
    }

    await post.deleteOne();
    res.json({ message: 'Post deleted' });
  } catch (error) {
    res.status(500).json({ message: 'Server error' });
  }
});

// Get likes list
router.get('/:id/likes', protect, async (req, res) => {
  try {
    const post = await Post.findById(req.params.id).populate('likes', 'username fullName profilePic');
    if (!post) return res.status(404).json({ message: 'Post not found' });
    res.json({ likes: post.likes });
  } catch (error) {
    res.status(500).json({ message: 'Server error' });
  }
});

// Get views list
router.get('/:id/views', protect, async (req, res) => {
  try {
    const post = await Post.findById(req.params.id).populate('views', 'username fullName profilePic');
    if (!post) return res.status(404).json({ message: 'Post not found' });
    res.json({ views: post.views });
  } catch (error) {
    res.status(500).json({ message: 'Server error' });
  }
});

module.exports = router;
