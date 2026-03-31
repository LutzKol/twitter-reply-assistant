import fs from 'fs/promises';
import path from 'path';
import { fileURLToPath } from 'url';
import { v4 as uuidv4 } from 'uuid';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const DATA_DIR = path.join(__dirname, '../../data');
const PROFILES_FILE = path.join(DATA_DIR, 'profiles.json');

async function ensureDataDir() {
  try {
    await fs.access(DATA_DIR);
  } catch {
    await fs.mkdir(DATA_DIR, { recursive: true });
  }
}

async function readProfilesFile() {
  try {
    await ensureDataDir();
    const data = await fs.readFile(PROFILES_FILE, 'utf-8');
    return JSON.parse(data);
  } catch (err) {
    if (err.code === 'ENOENT') {
      return { profiles: [] };
    }
    throw err;
  }
}

async function writeProfilesFile(data) {
  await ensureDataDir();
  await fs.writeFile(PROFILES_FILE, JSON.stringify(data, null, 2));
}

export async function getProfilesByUserId(userId) {
  const data = await readProfilesFile();
  return data.profiles.filter(p => p.userId === userId);
}

export async function getProfileById(profileId, userId) {
  const data = await readProfilesFile();
  return data.profiles.find(p => p.id === profileId && p.userId === userId);
}

export async function createProfile(userId, profileData) {
  const data = await readProfilesFile();

  const profile = {
    id: uuidv4(),
    userId,
    name: profileData.name,
    twitterHandle: profileData.twitterHandle || '',
    style: {
      tone: profileData.tone || 'casual and friendly',
      personality: profileData.personality || 'engaging and knowledgeable',
      emojiUsage: profileData.emojiUsage || 'moderate',
      topics: profileData.topics || [],
      avoidTopics: profileData.avoidTopics || [],
      exampleTweets: profileData.exampleTweets || [],
      exampleReplies: profileData.exampleReplies || []
    },
    preferences: {
      suggestionsPerSession: profileData.suggestionsPerSession || 20,
      minReplyLength: profileData.minReplyLength || 30,
      maxReplyLength: profileData.maxReplyLength || 280,
      includeHashtags: profileData.includeHashtags ?? false,
      includeMentions: profileData.includeMentions ?? true
    },
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString()
  };

  data.profiles.push(profile);
  await writeProfilesFile(data);
  return profile;
}

export async function updateProfile(profileId, userId, updates) {
  const data = await readProfilesFile();
  const index = data.profiles.findIndex(p => p.id === profileId && p.userId === userId);

  if (index === -1) {
    throw new Error('Profile not found');
  }

  data.profiles[index] = {
    ...data.profiles[index],
    ...updates,
    style: { ...data.profiles[index].style, ...updates.style },
    preferences: { ...data.profiles[index].preferences, ...updates.preferences },
    updatedAt: new Date().toISOString()
  };

  await writeProfilesFile(data);
  return data.profiles[index];
}

export async function deleteProfile(profileId, userId) {
  const data = await readProfilesFile();
  const index = data.profiles.findIndex(p => p.id === profileId && p.userId === userId);

  if (index === -1) {
    throw new Error('Profile not found');
  }

  data.profiles.splice(index, 1);
  await writeProfilesFile(data);
  return true;
}
