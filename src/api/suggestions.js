import express from 'express';
import { getProfileById } from '../accounts/profileStore.js';
import { generateReplySuggestions, regenerateSuggestion, improveReply } from '../ai/replyGenerator.js';
import { recordSuggestionGenerated, recordSuggestionAction } from '../analytics/tracker.js';

const router = express.Router();

// Generate reply suggestions for a tweet
router.post('/generate', async (req, res) => {
  try {
    const { profileId, tweet, count = 3 } = req.body;

    if (!profileId) {
      return res.status(400).json({ error: 'Profile ID is required' });
    }

    if (!tweet || !tweet.content) {
      return res.status(400).json({ error: 'Tweet content is required' });
    }

    const profile = await getProfileById(profileId, req.user.userId);
    if (!profile) {
      return res.status(404).json({ error: 'Profile not found' });
    }

    const result = await generateReplySuggestions(tweet, profile, Math.min(count, 5));

    if (result.success) {
      // Track analytics
      await recordSuggestionGenerated(req.user.userId, profileId, result.suggestions.length);
    }

    res.json(result);
  } catch (err) {
    console.error('Error generating suggestions:', err);
    res.status(500).json({ error: 'Failed to generate suggestions' });
  }
});

// Regenerate a single suggestion
router.post('/regenerate', async (req, res) => {
  try {
    const { profileId, tweet, previousSuggestions, feedback } = req.body;

    if (!profileId || !tweet || !previousSuggestions) {
      return res.status(400).json({ error: 'Profile ID, tweet, and previous suggestions are required' });
    }

    const profile = await getProfileById(profileId, req.user.userId);
    if (!profile) {
      return res.status(404).json({ error: 'Profile not found' });
    }

    const result = await regenerateSuggestion(tweet, profile, previousSuggestions, feedback);

    if (result.success) {
      await recordSuggestionGenerated(req.user.userId, profileId, 1);
    }

    res.json(result);
  } catch (err) {
    console.error('Error regenerating suggestion:', err);
    res.status(500).json({ error: 'Failed to regenerate suggestion' });
  }
});

// Improve an existing reply
router.post('/improve', async (req, res) => {
  try {
    const { profileId, originalReply, instructions } = req.body;

    if (!profileId || !originalReply || !instructions) {
      return res.status(400).json({ error: 'Profile ID, original reply, and instructions are required' });
    }

    const profile = await getProfileById(profileId, req.user.userId);
    if (!profile) {
      return res.status(404).json({ error: 'Profile not found' });
    }

    const result = await improveReply(originalReply, instructions, profile);
    res.json(result);
  } catch (err) {
    console.error('Error improving reply:', err);
    res.status(500).json({ error: 'Failed to improve reply' });
  }
});

// Record suggestion action (accepted/rejected/edited)
router.post('/action', async (req, res) => {
  try {
    const { profileId, suggestionId, action, editedReply } = req.body;

    if (!profileId || !suggestionId || !action) {
      return res.status(400).json({ error: 'Profile ID, suggestion ID, and action are required' });
    }

    const validActions = ['accepted', 'rejected', 'edited', 'copied'];
    if (!validActions.includes(action)) {
      return res.status(400).json({ error: 'Invalid action. Must be: accepted, rejected, edited, or copied' });
    }

    await recordSuggestionAction(req.user.userId, profileId, suggestionId, action, editedReply);

    res.json({ success: true, message: 'Action recorded' });
  } catch (err) {
    console.error('Error recording action:', err);
    res.status(500).json({ error: 'Failed to record action' });
  }
});

export default router;
