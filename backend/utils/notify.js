const Notification = require('../models/Notification');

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

module.exports = { createNotification };
