import fs from 'fs/promises';
import path from 'path';
import { fileURLToPath } from 'url';
import { v4 as uuidv4 } from 'uuid';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const DATA_DIR = path.join(__dirname, '../../data');
const USERS_FILE = path.join(DATA_DIR, 'users.json');

async function ensureDataDir() {
  try {
    await fs.access(DATA_DIR);
  } catch {
    await fs.mkdir(DATA_DIR, { recursive: true });
  }
}

async function readUsersFile() {
  try {
    await ensureDataDir();
    const data = await fs.readFile(USERS_FILE, 'utf-8');
    return JSON.parse(data);
  } catch (err) {
    if (err.code === 'ENOENT') {
      return { users: [] };
    }
    throw err;
  }
}

async function writeUsersFile(data) {
  await ensureDataDir();
  await fs.writeFile(USERS_FILE, JSON.stringify(data, null, 2));
}

export async function getUsers() {
  const data = await readUsersFile();
  return data.users;
}

export async function findUserByEmail(email) {
  const users = await getUsers();
  return users.find(u => u.email.toLowerCase() === email.toLowerCase());
}

export async function findUserById(id) {
  const users = await getUsers();
  return users.find(u => u.id === id);
}

export async function saveUser(userData) {
  const data = await readUsersFile();
  const user = {
    id: uuidv4(),
    ...userData
  };
  data.users.push(user);
  await writeUsersFile(data);
  return user;
}

export async function updateUser(id, updates) {
  const data = await readUsersFile();
  const index = data.users.findIndex(u => u.id === id);
  if (index === -1) {
    throw new Error('User not found');
  }
  data.users[index] = { ...data.users[index], ...updates };
  await writeUsersFile(data);
  return data.users[index];
}
