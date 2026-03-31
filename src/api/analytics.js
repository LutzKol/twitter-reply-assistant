import express from 'express';
import { getAnalytics, getProfileAnalytics } from '../analytics/tracker.js';

const router = express.Router();

// Get overall analytics for current user
router.get('/', async (req, res) => {
  try {
    const days = parseInt(req.query.days) || 7;
    const analytics = await getAnalytics(req.user.userId, Math.min(days, 30));
    res.json({ analytics });
  } catch (err) {
    console.error('Error fetching analytics:', err);
    res.status(500).json({ error: 'Failed to fetch analytics' });
  }
});

// Get analytics for specific profile
router.get('/profile/:profileId', async (req, res) => {
  try {
    const days = parseInt(req.query.days) || 7;
    const analytics = await getProfileAnalytics(
      req.user.userId,
      req.params.profileId,
      Math.min(days, 30)
    );
    res.json({ analytics });
  } catch (err) {
    console.error('Error fetching profile analytics:', err);
    res.status(500).json({ error: 'Failed to fetch profile analytics' });
  }
});

export default router;
