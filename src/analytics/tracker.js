import fs from 'fs/promises';
import path from 'path';
import { fileURLToPath } from 'url';
import { v4 as uuidv4 } from 'uuid';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const DATA_DIR = path.join(__dirname, '../../data');
const ANALYTICS_FILE = path.join(DATA_DIR, 'analytics.json');

async function ensureDataDir() {
  try {
    await fs.access(DATA_DIR);
  } catch {
    await fs.mkdir(DATA_DIR, { recursive: true });
  }
}

async function readAnalyticsFile() {
  try {
    await ensureDataDir();
    const data = await fs.readFile(ANALYTICS_FILE, 'utf-8');
    return JSON.parse(data);
  } catch (err) {
    if (err.code === 'ENOENT') {
      return { events: [], dailyStats: {} };
    }
    throw err;
  }
}

async function writeAnalyticsFile(data) {
  await ensureDataDir();
  await fs.writeFile(ANALYTICS_FILE, JSON.stringify(data, null, 2));
}

function getDateKey(date = new Date()) {
  return date.toISOString().split('T')[0];
}

export async function recordSuggestionGenerated(userId, profileId, count) {
  const data = await readAnalyticsFile();
  const dateKey = getDateKey();

  // Add event
  data.events.push({
    id: uuidv4(),
    type: 'suggestions_generated',
    userId,
    profileId,
    count,
    timestamp: new Date().toISOString()
  });

  // Update daily stats
  if (!data.dailyStats[dateKey]) {
    data.dailyStats[dateKey] = {};
  }
  if (!data.dailyStats[dateKey][userId]) {
    data.dailyStats[dateKey][userId] = {
      suggestionsGenerated: 0,
      suggestionsAccepted: 0,
      suggestionsRejected: 0,
      suggestionsEdited: 0,
      suggestionsCopied: 0
    };
  }
  data.dailyStats[dateKey][userId].suggestionsGenerated += count;

  await writeAnalyticsFile(data);
}

export async function recordSuggestionAction(userId, profileId, suggestionId, action, editedReply = null) {
  const data = await readAnalyticsFile();
  const dateKey = getDateKey();

  // Add event
  data.events.push({
    id: uuidv4(),
    type: 'suggestion_action',
    userId,
    profileId,
    suggestionId,
    action,
    editedReply,
    timestamp: new Date().toISOString()
  });

  // Update daily stats
  if (!data.dailyStats[dateKey]) {
    data.dailyStats[dateKey] = {};
  }
  if (!data.dailyStats[dateKey][userId]) {
    data.dailyStats[dateKey][userId] = {
      suggestionsGenerated: 0,
      suggestionsAccepted: 0,
      suggestionsRejected: 0,
      suggestionsEdited: 0,
      suggestionsCopied: 0
    };
  }

  const stats = data.dailyStats[dateKey][userId];
  switch (action) {
    case 'accepted':
      stats.suggestionsAccepted++;
      break;
    case 'rejected':
      stats.suggestionsRejected++;
      break;
    case 'edited':
      stats.suggestionsEdited++;
      break;
    case 'copied':
      stats.suggestionsCopied++;
      break;
  }

  await writeAnalyticsFile(data);
}

export async function getAnalytics(userId, days = 7) {
  const data = await readAnalyticsFile();
  const result = {
    daily: [],
    totals: {
      suggestionsGenerated: 0,
      suggestionsAccepted: 0,
      suggestionsRejected: 0,
      suggestionsEdited: 0,
      suggestionsCopied: 0
    },
    acceptanceRate: 0
  };

  // Get stats for the last N days
  const now = new Date();
  for (let i = 0; i < days; i++) {
    const date = new Date(now);
    date.setDate(date.getDate() - i);
    const dateKey = getDateKey(date);

    const dayStats = data.dailyStats[dateKey]?.[userId] || {
      suggestionsGenerated: 0,
      suggestionsAccepted: 0,
      suggestionsRejected: 0,
      suggestionsEdited: 0,
      suggestionsCopied: 0
    };

    result.daily.unshift({
      date: dateKey,
      ...dayStats
    });

    // Accumulate totals
    result.totals.suggestionsGenerated += dayStats.suggestionsGenerated;
    result.totals.suggestionsAccepted += dayStats.suggestionsAccepted;
    result.totals.suggestionsRejected += dayStats.suggestionsRejected;
    result.totals.suggestionsEdited += dayStats.suggestionsEdited;
    result.totals.suggestionsCopied += dayStats.suggestionsCopied;
  }

  // Calculate acceptance rate
  const totalReviewed = result.totals.suggestionsAccepted +
                        result.totals.suggestionsRejected +
                        result.totals.suggestionsEdited;
  if (totalReviewed > 0) {
    result.acceptanceRate = ((result.totals.suggestionsAccepted + result.totals.suggestionsEdited) / totalReviewed * 100).toFixed(1);
  }

  return result;
}

export async function getProfileAnalytics(userId, profileId, days = 7) {
  const data = await readAnalyticsFile();

  // Filter events for specific profile
  const now = new Date();
  const cutoff = new Date(now);
  cutoff.setDate(cutoff.getDate() - days);

  const profileEvents = data.events.filter(e =>
    e.userId === userId &&
    e.profileId === profileId &&
    new Date(e.timestamp) >= cutoff
  );

  const stats = {
    suggestionsGenerated: 0,
    suggestionsAccepted: 0,
    suggestionsRejected: 0,
    suggestionsEdited: 0,
    suggestionsCopied: 0
  };

  profileEvents.forEach(event => {
    if (event.type === 'suggestions_generated') {
      stats.suggestionsGenerated += event.count;
    } else if (event.type === 'suggestion_action') {
      switch (event.action) {
        case 'accepted': stats.suggestionsAccepted++; break;
        case 'rejected': stats.suggestionsRejected++; break;
        case 'edited': stats.suggestionsEdited++; break;
        case 'copied': stats.suggestionsCopied++; break;
      }
    }
  });

  return stats;
}
