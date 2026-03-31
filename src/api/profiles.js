import express from 'express';
import {
  getProfilesByUserId,
  getProfileById,
  createProfile,
  updateProfile,
  deleteProfile
} from '../accounts/profileStore.js';

const router = express.Router();

// Get all profiles for current user
router.get('/', async (req, res) => {
  try {
    const profiles = await getProfilesByUserId(req.user.userId);
    res.json({ profiles });
  } catch (err) {
    console.error('Error fetching profiles:', err);
    res.status(500).json({ error: 'Failed to fetch profiles' });
  }
});

// Get single profile
router.get('/:id', async (req, res) => {
  try {
    const profile = await getProfileById(req.params.id, req.user.userId);
    if (!profile) {
      return res.status(404).json({ error: 'Profile not found' });
    }
    res.json({ profile });
  } catch (err) {
    console.error('Error fetching profile:', err);
    res.status(500).json({ error: 'Failed to fetch profile' });
  }
});

// Create new profile
router.post('/', async (req, res) => {
  try {
    const { name, twitterHandle, tone, personality, emojiUsage, topics, avoidTopics,
            exampleTweets, exampleReplies, suggestionsPerSession, minReplyLength,
            maxReplyLength, includeHashtags, includeMentions } = req.body;

    if (!name) {
      return res.status(400).json({ error: 'Profile name is required' });
    }

    const profile = await createProfile(req.user.userId, {
      name,
      twitterHandle,
      tone,
      personality,
      emojiUsage,
      topics,
      avoidTopics,
      exampleTweets,
      exampleReplies,
      suggestionsPerSession,
      minReplyLength,
      maxReplyLength,
      includeHashtags,
      includeMentions
    });

    res.status(201).json({ profile });
  } catch (err) {
    console.error('Error creating profile:', err);
    res.status(500).json({ error: 'Failed to create profile' });
  }
});

// Update profile
router.put('/:id', async (req, res) => {
  try {
    const profile = await updateProfile(req.params.id, req.user.userId, req.body);
    res.json({ profile });
  } catch (err) {
    if (err.message === 'Profile not found') {
      return res.status(404).json({ error: 'Profile not found' });
    }
    console.error('Error updating profile:', err);
    res.status(500).json({ error: 'Failed to update profile' });
  }
});

// Delete profile
router.delete('/:id', async (req, res) => {
  try {
    await deleteProfile(req.params.id, req.user.userId);
    res.json({ message: 'Profile deleted successfully' });
  } catch (err) {
    if (err.message === 'Profile not found') {
      return res.status(404).json({ error: 'Profile not found' });
    }
    console.error('Error deleting profile:', err);
    res.status(500).json({ error: 'Failed to delete profile' });
  }
});

export default router;
