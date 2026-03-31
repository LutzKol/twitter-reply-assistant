import fs from 'fs/promises';
import path from 'path';
import { fileURLToPath } from 'url';
import { v4 as uuidv4 } from 'uuid';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const DATA_DIR = path.join(__dirname, '../../data');
const QUEUE_FILE = path.join(DATA_DIR, 'queue.json');

async function ensureDataDir() {
  try {
    await fs.access(DATA_DIR);
  } catch {
    await fs.mkdir(DATA_DIR, { recursive: true });
  }
}

async function readQueueFile() {
  try {
    await ensureDataDir();
    const data = await fs.readFile(QUEUE_FILE, 'utf-8');
    return JSON.parse(data);
  } catch (err) {
    if (err.code === 'ENOENT') {
      return { items: [] };
    }
    throw err;
  }
}

async function writeQueueFile(data) {
  await ensureDataDir();
  await fs.writeFile(QUEUE_FILE, JSON.stringify(data, null, 2));
}

// Add tweet to review queue
export async function addToQueue(userId, profileId, tweet, suggestions) {
  const data = await readQueueFile();

  const item = {
    id: uuidv4(),
    userId,
    profileId,
    tweet: {
      id: tweet.id || uuidv4(),
      author: tweet.author,
      content: tweet.content,
      url: tweet.url || null,
      context: tweet.context || null
    },
    suggestions: suggestions.map(s => ({
      ...s,
      status: 'pending' // pending, accepted, rejected, edited
    })),
    status: 'pending', // pending, reviewed, exported
    addedAt: new Date().toISOString(),
    reviewedAt: null
  };

  data.items.push(item);
  await writeQueueFile(data);
  return item;
}

// Get queue items for user/profile
export async function getQueue(userId, profileId = null, status = null) {
  const data = await readQueueFile();

  let items = data.items.filter(item => item.userId === userId);

  if (profileId) {
    items = items.filter(item => item.profileId === profileId);
  }

  if (status) {
    items = items.filter(item => item.status === status);
  }

  // Sort by most recent first
  items.sort((a, b) => new Date(b.addedAt) - new Date(a.addedAt));

  return items;
}

// Get single queue item
export async function getQueueItem(userId, itemId) {
  const data = await readQueueFile();
  return data.items.find(item => item.id === itemId && item.userId === userId);
}

// Update suggestion status within a queue item
export async function updateSuggestionStatus(userId, itemId, suggestionId, status, editedReply = null) {
  const data = await readQueueFile();
  const itemIndex = data.items.findIndex(item => item.id === itemId && item.userId === userId);

  if (itemIndex === -1) {
    throw new Error('Queue item not found');
  }

  const suggestionIndex = data.items[itemIndex].suggestions.findIndex(s => s.id === suggestionId);
  if (suggestionIndex === -1) {
    throw new Error('Suggestion not found');
  }

  data.items[itemIndex].suggestions[suggestionIndex].status = status;
  if (editedReply) {
    data.items[itemIndex].suggestions[suggestionIndex].editedReply = editedReply;
  }

  // Check if all suggestions have been reviewed
  const allReviewed = data.items[itemIndex].suggestions.every(s => s.status !== 'pending');
  if (allReviewed) {
    data.items[itemIndex].status = 'reviewed';
    data.items[itemIndex].reviewedAt = new Date().toISOString();
  }

  await writeQueueFile(data);
  return data.items[itemIndex];
}

// Mark queue item as exported
export async function markExported(userId, itemId) {
  const data = await readQueueFile();
  const itemIndex = data.items.findIndex(item => item.id === itemId && item.userId === userId);

  if (itemIndex === -1) {
    throw new Error('Queue item not found');
  }

  data.items[itemIndex].status = 'exported';
  data.items[itemIndex].exportedAt = new Date().toISOString();

  await writeQueueFile(data);
  return data.items[itemIndex];
}

// Remove item from queue
export async function removeFromQueue(userId, itemId) {
  const data = await readQueueFile();
  const itemIndex = data.items.findIndex(item => item.id === itemId && item.userId === userId);

  if (itemIndex === -1) {
    throw new Error('Queue item not found');
  }

  data.items.splice(itemIndex, 1);
  await writeQueueFile(data);
  return true;
}

// Get approved replies for export
export async function getApprovedReplies(userId, profileId = null) {
  const data = await readQueueFile();

  let items = data.items.filter(item =>
    item.userId === userId &&
    (item.status === 'reviewed' || item.status === 'exported')
  );

  if (profileId) {
    items = items.filter(item => item.profileId === profileId);
  }

  const approved = [];
  items.forEach(item => {
    item.suggestions.forEach(s => {
      if (s.status === 'accepted' || s.status === 'edited') {
        approved.push({
          queueItemId: item.id,
          tweet: item.tweet,
          reply: s.editedReply || s.reply,
          status: s.status,
          reviewedAt: item.reviewedAt
        });
      }
    });
  });

  return approved;
}

// Clear old items from queue (cleanup)
export async function cleanupQueue(daysOld = 30) {
  const data = await readQueueFile();
  const cutoff = new Date();
  cutoff.setDate(cutoff.getDate() - daysOld);

  const originalCount = data.items.length;
  data.items = data.items.filter(item => {
    const itemDate = new Date(item.addedAt);
    return itemDate >= cutoff;
  });

  await writeQueueFile(data);
  return originalCount - data.items.length;
}
