import express from 'express';
import {
  addToQueue,
  getQueue,
  getQueueItem,
  updateSuggestionStatus,
  markExported,
  removeFromQueue,
  getApprovedReplies
} from '../queue/suggestionQueue.js';
import { getProfileById } from '../accounts/profileStore.js';
import { generateReplySuggestions } from '../ai/replyGenerator.js';
import { recordSuggestionGenerated, recordSuggestionAction } from '../analytics/tracker.js';

const router = express.Router();

// Get queue items
router.get('/', async (req, res) => {
  try {
    const { profileId, status } = req.query;
    const items = await getQueue(req.user.userId, profileId, status);
    res.json({ items });
  } catch (err) {
    console.error('Error fetching queue:', err);
    res.status(500).json({ error: 'Failed to fetch queue' });
  }
});

// Get single queue item
router.get('/:id', async (req, res) => {
  try {
    const item = await getQueueItem(req.user.userId, req.params.id);
    if (!item) {
      return res.status(404).json({ error: 'Queue item not found' });
    }
    res.json({ item });
  } catch (err) {
    console.error('Error fetching queue item:', err);
    res.status(500).json({ error: 'Failed to fetch queue item' });
  }
});

// Add tweet to queue with AI suggestions
router.post('/', async (req, res) => {
  try {
    const { profileId, tweet, suggestionCount = 3 } = req.body;

    if (!profileId || !tweet || !tweet.content) {
      return res.status(400).json({ error: 'Profile ID and tweet content are required' });
    }

    const profile = await getProfileById(profileId, req.user.userId);
    if (!profile) {
      return res.status(404).json({ error: 'Profile not found' });
    }

    // Generate suggestions
    const result = await generateReplySuggestions(tweet, profile, suggestionCount);

    if (!result.success) {
      return res.status(500).json({ error: result.error || 'Failed to generate suggestions' });
    }

    // Add to queue
    const queueItem = await addToQueue(req.user.userId, profileId, tweet, result.suggestions);

    // Track analytics
    await recordSuggestionGenerated(req.user.userId, profileId, result.suggestions.length);

    res.status(201).json({
      item: queueItem,
      tokensUsed: result.tokensUsed
    });
  } catch (err) {
    console.error('Error adding to queue:', err);
    res.status(500).json({ error: 'Failed to add to queue' });
  }
});

// Update suggestion status (accept/reject/edit)
router.patch('/:id/suggestions/:suggestionId', async (req, res) => {
  try {
    const { status, editedReply } = req.body;

    if (!status || !['accepted', 'rejected', 'edited'].includes(status)) {
      return res.status(400).json({ error: 'Valid status required (accepted, rejected, edited)' });
    }

    if (status === 'edited' && !editedReply) {
      return res.status(400).json({ error: 'Edited reply required when status is edited' });
    }

    const item = await updateSuggestionStatus(
      req.user.userId,
      req.params.id,
      req.params.suggestionId,
      status,
      editedReply
    );

    // Track action
    const queueItem = await getQueueItem(req.user.userId, req.params.id);
    if (queueItem) {
      await recordSuggestionAction(
        req.user.userId,
        queueItem.profileId,
        req.params.suggestionId,
        status,
        editedReply
      );
    }

    res.json({ item });
  } catch (err) {
    if (err.message === 'Queue item not found' || err.message === 'Suggestion not found') {
      return res.status(404).json({ error: err.message });
    }
    console.error('Error updating suggestion:', err);
    res.status(500).json({ error: 'Failed to update suggestion' });
  }
});

// Mark item as exported
router.patch('/:id/export', async (req, res) => {
  try {
    const item = await markExported(req.user.userId, req.params.id);
    res.json({ item });
  } catch (err) {
    if (err.message === 'Queue item not found') {
      return res.status(404).json({ error: 'Queue item not found' });
    }
    console.error('Error marking exported:', err);
    res.status(500).json({ error: 'Failed to mark as exported' });
  }
});

// Delete queue item
router.delete('/:id', async (req, res) => {
  try {
    await removeFromQueue(req.user.userId, req.params.id);
    res.json({ message: 'Item removed from queue' });
  } catch (err) {
    if (err.message === 'Queue item not found') {
      return res.status(404).json({ error: 'Queue item not found' });
    }
    console.error('Error removing from queue:', err);
    res.status(500).json({ error: 'Failed to remove from queue' });
  }
});

// Get approved replies for export
router.get('/export/approved', async (req, res) => {
  try {
    const { profileId } = req.query;
    const approved = await getApprovedReplies(req.user.userId, profileId);
    res.json({ replies: approved });
  } catch (err) {
    console.error('Error fetching approved replies:', err);
    res.status(500).json({ error: 'Failed to fetch approved replies' });
  }
});

export default router;
