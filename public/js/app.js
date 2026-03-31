// State
let profiles = [];
let currentSection = 'generator';
let editingQueueItem = null;
let editingSuggestionId = null;

// API Helper
async function api(endpoint, options = {}) {
  const token = localStorage.getItem('token');
  if (!token) {
    window.location.href = '/';
    return;
  }

  const res = await fetch(`/api${endpoint}`, {
    ...options,
    headers: {
      'Content-Type': 'application/json',
      'Authorization': `Bearer ${token}`,
      ...options.headers
    }
  });

  if (res.status === 401) {
    localStorage.removeItem('token');
    localStorage.removeItem('user');
    window.location.href = '/';
    return;
  }

  const data = await res.json();
  if (!res.ok) {
    throw new Error(data.error || 'Request failed');
  }
  return data;
}

// Toast notifications
function showToast(message, type = 'info') {
  const toast = document.createElement('div');
  toast.className = `toast ${type}`;
  toast.textContent = message;
  document.body.appendChild(toast);
  setTimeout(() => toast.remove(), 3000);
}

// Initialize
document.addEventListener('DOMContentLoaded', async () => {
  const token = localStorage.getItem('token');
  if (!token) {
    window.location.href = '/';
    return;
  }

  // Load user info
  const user = JSON.parse(localStorage.getItem('user') || '{}');
  document.getElementById('user-info').innerHTML = `
    <div class="name">${user.name || 'User'}</div>
    <div class="email">${user.email || ''}</div>
  `;

  // Load profiles
  await loadProfiles();
  await loadAnalytics();
});

// Navigation
function showSection(section) {
  document.querySelectorAll('.nav-item').forEach(el => el.classList.remove('active'));
  event.target.classList.add('active');

  document.querySelectorAll('main > section').forEach(el => el.style.display = 'none');
  document.getElementById(`section-${section}`).style.display = 'block';

  currentSection = section;

  if (section === 'queue') {
    loadQueue();
  } else if (section === 'analytics') {
    loadAnalytics();
  } else if (section === 'profiles') {
    renderProfiles();
  }
}

// Logout
function logout() {
  localStorage.removeItem('token');
  localStorage.removeItem('user');
  window.location.href = '/';
}

// Profiles
async function loadProfiles() {
  try {
    const data = await api('/profiles');
    profiles = data.profiles;
    updateProfileSelects();
    renderProfileNav();
  } catch (err) {
    showToast(err.message, 'error');
  }
}

function updateProfileSelects() {
  const selects = ['gen-profile-select', 'queue-profile-filter'];
  selects.forEach(id => {
    const select = document.getElementById(id);
    if (!select) return;

    const currentValue = select.value;
    const options = id === 'queue-profile-filter'
      ? '<option value="">All profiles</option>'
      : '<option value="">Select a profile...</option>';

    select.innerHTML = options + profiles.map(p =>
      `<option value="${p.id}">${p.name}</option>`
    ).join('');

    if (currentValue && profiles.find(p => p.id === currentValue)) {
      select.value = currentValue;
    }
  });
}

function renderProfileNav() {
  const nav = document.getElementById('profile-nav');
  nav.innerHTML = profiles.map(p => `
    <a class="nav-item" onclick="editProfile('${p.id}')">${p.name}</a>
  `).join('');
}

function renderProfiles() {
  const container = document.getElementById('profiles-container');

  if (profiles.length === 0) {
    container.innerHTML = `
      <div class="empty-state">
        <h3>No profiles yet</h3>
        <p>Create a profile to start generating reply suggestions</p>
      </div>
    `;
    return;
  }

  container.innerHTML = profiles.map(p => `
    <div class="profile-card">
      <h3>${p.name}</h3>
      ${p.twitterHandle ? `<div class="handle">@${p.twitterHandle}</div>` : ''}
      <div class="meta">
        <strong>Tone:</strong> ${p.style.tone}<br>
        <strong>Emoji:</strong> ${p.style.emojiUsage}
      </div>
      ${p.style.topics && p.style.topics.length > 0 ? `
        <div class="topics">
          ${p.style.topics.map(t => `<span class="topic-tag">${t}</span>`).join('')}
        </div>
      ` : ''}
      <div class="profile-actions">
        <button class="btn btn-secondary btn-small" onclick="editProfile('${p.id}')">Edit</button>
        <button class="btn btn-danger btn-small" onclick="deleteProfile('${p.id}')">Delete</button>
      </div>
    </div>
  `).join('');
}

function openProfileModal(profileId = null) {
  const modal = document.getElementById('profile-modal');
  const form = document.getElementById('profile-form');
  const title = document.getElementById('modal-title');

  form.reset();
  document.getElementById('profile-id').value = '';

  if (profileId) {
    const profile = profiles.find(p => p.id === profileId);
    if (profile) {
      title.textContent = 'Edit Profile';
      document.getElementById('profile-id').value = profile.id;
      document.getElementById('profile-name').value = profile.name;
      document.getElementById('profile-handle').value = profile.twitterHandle || '';
      document.getElementById('profile-tone').value = profile.style.tone;
      document.getElementById('profile-personality').value = profile.style.personality || '';
      document.getElementById('profile-emoji').value = profile.style.emojiUsage;
      document.getElementById('profile-topics').value = (profile.style.topics || []).join(', ');
      document.getElementById('profile-avoid').value = (profile.style.avoidTopics || []).join(', ');
      document.getElementById('profile-examples').value = (profile.style.exampleTweets || []).join('\n');
      document.getElementById('profile-min-length').value = profile.preferences.minReplyLength;
      document.getElementById('profile-max-length').value = profile.preferences.maxReplyLength;
    }
  } else {
    title.textContent = 'Create Profile';
  }

  modal.style.display = 'flex';
}

function closeProfileModal() {
  document.getElementById('profile-modal').style.display = 'none';
}

function editProfile(profileId) {
  openProfileModal(profileId);
}

async function saveProfile(e) {
  e.preventDefault();

  const id = document.getElementById('profile-id').value;
  const data = {
    name: document.getElementById('profile-name').value,
    twitterHandle: document.getElementById('profile-handle').value.replace('@', ''),
    tone: document.getElementById('profile-tone').value,
    personality: document.getElementById('profile-personality').value,
    emojiUsage: document.getElementById('profile-emoji').value,
    topics: document.getElementById('profile-topics').value.split(',').map(t => t.trim()).filter(Boolean),
    avoidTopics: document.getElementById('profile-avoid').value.split(',').map(t => t.trim()).filter(Boolean),
    exampleTweets: document.getElementById('profile-examples').value.split('\n').map(t => t.trim()).filter(Boolean),
    minReplyLength: parseInt(document.getElementById('profile-min-length').value),
    maxReplyLength: parseInt(document.getElementById('profile-max-length').value)
  };

  try {
    if (id) {
      await api(`/profiles/${id}`, { method: 'PUT', body: JSON.stringify(data) });
      showToast('Profile updated', 'success');
    } else {
      await api('/profiles', { method: 'POST', body: JSON.stringify(data) });
      showToast('Profile created', 'success');
    }

    closeProfileModal();
    await loadProfiles();
  } catch (err) {
    showToast(err.message, 'error');
  }
}

async function deleteProfile(id) {
  if (!confirm('Are you sure you want to delete this profile?')) return;

  try {
    await api(`/profiles/${id}`, { method: 'DELETE' });
    showToast('Profile deleted', 'success');
    await loadProfiles();
  } catch (err) {
    showToast(err.message, 'error');
  }
}

// Suggestions Generator
async function generateSuggestions() {
  const profileId = document.getElementById('gen-profile-select').value;
  const author = document.getElementById('tweet-author').value.replace('@', '');
  const content = document.getElementById('tweet-content').value.trim();
  const context = document.getElementById('tweet-context').value.trim();
  const count = parseInt(document.getElementById('suggestion-count').value);

  if (!profileId) {
    showToast('Please select a profile', 'error');
    return;
  }

  if (!content) {
    showToast('Please enter tweet content', 'error');
    return;
  }

  const container = document.getElementById('suggestions-container');
  container.innerHTML = `
    <div class="loading">
      <div class="spinner"></div>
      Generating suggestions...
    </div>
  `;

  try {
    const data = await api('/suggestions/generate', {
      method: 'POST',
      body: JSON.stringify({
        profileId,
        tweet: { author, content, context },
        count
      })
    });

    if (data.success && data.suggestions.length > 0) {
      renderSuggestions(data.suggestions, { author, content, context }, profileId);
    } else {
      container.innerHTML = `
        <div class="empty-state">
          <h3>No suggestions generated</h3>
          <p>${data.error || 'Please try again'}</p>
        </div>
      `;
    }
  } catch (err) {
    container.innerHTML = `
      <div class="empty-state">
        <h3>Error generating suggestions</h3>
        <p>${err.message}</p>
      </div>
    `;
  }
}

function renderSuggestions(suggestions, tweet, profileId) {
  const container = document.getElementById('suggestions-container');

  container.innerHTML = `
    <h2 style="margin-bottom: 16px;">Suggestions</h2>
    <div class="suggestions-list">
      ${suggestions.map((s, i) => `
        <div class="suggestion-card" id="suggestion-${s.id}">
          <div class="reply-text">${escapeHtml(s.reply)}</div>
          <div class="approach">${escapeHtml(s.approach)}</div>
          <div class="char-count">${s.characterCount} characters</div>
          <div class="suggestion-actions">
            <button class="btn btn-success btn-small" onclick="copySuggestion('${s.id}', '${escapeAttr(s.reply)}')">
              Copy to Clipboard
            </button>
            <button class="btn btn-secondary btn-small" onclick="addToQueue('${profileId}', ${JSON.stringify(tweet).replace(/"/g, '&quot;')}, [${JSON.stringify(s).replace(/"/g, '&quot;')}])">
              Add to Queue
            </button>
          </div>
        </div>
      `).join('')}
    </div>
    <div style="margin-top: 16px;">
      <button class="btn btn-primary" onclick="addAllToQueue('${profileId}', ${JSON.stringify(tweet).replace(/"/g, '&quot;')}, ${JSON.stringify(suggestions).replace(/"/g, '&quot;')})">
        Add All to Review Queue
      </button>
    </div>
  `;
}

function escapeHtml(text) {
  const div = document.createElement('div');
  div.textContent = text;
  return div.innerHTML;
}

function escapeAttr(text) {
  return text.replace(/'/g, "\\'").replace(/"/g, '\\"');
}

function copySuggestion(id, text) {
  navigator.clipboard.writeText(text).then(() => {
    showToast('Copied to clipboard!', 'success');
    // Record action
    const profileId = document.getElementById('gen-profile-select').value;
    api('/suggestions/action', {
      method: 'POST',
      body: JSON.stringify({ profileId, suggestionId: id, action: 'copied' })
    }).catch(() => {});
  });
}

async function addToQueue(profileId, tweet, suggestions) {
  try {
    await api('/queue', {
      method: 'POST',
      body: JSON.stringify({ profileId, tweet, suggestionCount: suggestions.length })
    });
    showToast('Added to queue!', 'success');
  } catch (err) {
    showToast(err.message, 'error');
  }
}

async function addAllToQueue(profileId, tweet, suggestions) {
  try {
    await api('/queue', {
      method: 'POST',
      body: JSON.stringify({ profileId, tweet, suggestionCount: suggestions.length })
    });
    showToast('All suggestions added to queue!', 'success');
  } catch (err) {
    showToast(err.message, 'error');
  }
}

// Queue
async function loadQueue() {
  const profileId = document.getElementById('queue-profile-filter').value;
  const container = document.getElementById('queue-container');

  container.innerHTML = `
    <div class="loading">
      <div class="spinner"></div>
      Loading queue...
    </div>
  `;

  try {
    const data = await api(`/queue?profileId=${profileId}&status=pending`);
    renderQueue(data.items);
  } catch (err) {
    container.innerHTML = `
      <div class="empty-state">
        <h3>Error loading queue</h3>
        <p>${err.message}</p>
      </div>
    `;
  }
}

function renderQueue(items) {
  const container = document.getElementById('queue-container');

  if (items.length === 0) {
    container.innerHTML = `
      <div class="empty-state">
        <h3>Queue is empty</h3>
        <p>Generate some suggestions and add them to the queue</p>
      </div>
    `;
    return;
  }

  container.innerHTML = `
    <div class="queue-list">
      ${items.map(item => `
        <div class="queue-item" id="queue-${item.id}">
          <div class="tweet-preview">
            <div class="tweet-author">@${item.tweet.author || 'unknown'}</div>
            <div class="tweet-content">${escapeHtml(item.tweet.content)}</div>
          </div>

          <h4 style="margin-bottom: 12px;">Suggestions:</h4>
          <div class="suggestions-list">
            ${item.suggestions.map(s => `
              <div class="suggestion-card" id="queue-suggestion-${s.id}">
                <span class="status-badge status-${s.status}">${s.status}</span>
                <div class="reply-text" style="margin-top: 8px;">${escapeHtml(s.editedReply || s.reply)}</div>
                <div class="char-count">${(s.editedReply || s.reply).length} characters</div>
                ${s.status === 'pending' ? `
                  <div class="suggestion-actions">
                    <button class="btn btn-success btn-small" onclick="acceptSuggestion('${item.id}', '${s.id}')">Accept</button>
                    <button class="btn btn-secondary btn-small" onclick="openEditModal('${item.id}', '${s.id}', '${escapeAttr(s.reply)}')">Edit</button>
                    <button class="btn btn-danger btn-small" onclick="rejectSuggestion('${item.id}', '${s.id}')">Reject</button>
                  </div>
                ` : s.status === 'accepted' || s.status === 'edited' ? `
                  <div class="suggestion-actions">
                    <button class="btn btn-success btn-small" onclick="copyQueueSuggestion('${s.editedReply || s.reply}')">Copy</button>
                  </div>
                ` : ''}
              </div>
            `).join('')}
          </div>

          <div style="margin-top: 16px; display: flex; gap: 8px;">
            <button class="btn btn-secondary btn-small" onclick="removeFromQueue('${item.id}')">Remove from Queue</button>
          </div>
        </div>
      `).join('')}
    </div>
  `;
}

async function acceptSuggestion(itemId, suggestionId) {
  try {
    await api(`/queue/${itemId}/suggestions/${suggestionId}`, {
      method: 'PATCH',
      body: JSON.stringify({ status: 'accepted' })
    });
    showToast('Suggestion accepted!', 'success');
    loadQueue();
  } catch (err) {
    showToast(err.message, 'error');
  }
}

async function rejectSuggestion(itemId, suggestionId) {
  try {
    await api(`/queue/${itemId}/suggestions/${suggestionId}`, {
      method: 'PATCH',
      body: JSON.stringify({ status: 'rejected' })
    });
    showToast('Suggestion rejected', 'info');
    loadQueue();
  } catch (err) {
    showToast(err.message, 'error');
  }
}

function openEditModal(itemId, suggestionId, text) {
  editingQueueItem = itemId;
  editingSuggestionId = suggestionId;

  document.getElementById('edit-reply-text').value = text;
  document.getElementById('edit-char-count').textContent = text.length;
  document.getElementById('edit-modal').style.display = 'flex';

  document.getElementById('edit-reply-text').oninput = (e) => {
    document.getElementById('edit-char-count').textContent = e.target.value.length;
  };
}

function closeEditModal() {
  document.getElementById('edit-modal').style.display = 'none';
  editingQueueItem = null;
  editingSuggestionId = null;
}

async function saveEditedReply() {
  const editedReply = document.getElementById('edit-reply-text').value.trim();

  if (!editedReply) {
    showToast('Reply cannot be empty', 'error');
    return;
  }

  if (editedReply.length > 280) {
    showToast('Reply exceeds 280 characters', 'error');
    return;
  }

  try {
    await api(`/queue/${editingQueueItem}/suggestions/${editingSuggestionId}`, {
      method: 'PATCH',
      body: JSON.stringify({ status: 'edited', editedReply })
    });
    showToast('Reply saved!', 'success');
    closeEditModal();
    loadQueue();
  } catch (err) {
    showToast(err.message, 'error');
  }
}

function copyQueueSuggestion(text) {
  navigator.clipboard.writeText(text).then(() => {
    showToast('Copied to clipboard!', 'success');
  });
}

async function removeFromQueue(itemId) {
  if (!confirm('Remove this item from the queue?')) return;

  try {
    await api(`/queue/${itemId}`, { method: 'DELETE' });
    showToast('Removed from queue', 'info');
    loadQueue();
  } catch (err) {
    showToast(err.message, 'error');
  }
}

// Analytics
async function loadAnalytics() {
  try {
    const data = await api('/analytics?days=7');
    const { analytics } = data;

    document.getElementById('stat-generated').textContent = analytics.totals.suggestionsGenerated;
    document.getElementById('stat-accepted').textContent = analytics.totals.suggestionsAccepted;
    document.getElementById('stat-edited').textContent = analytics.totals.suggestionsEdited;
    document.getElementById('stat-rate').textContent = analytics.acceptanceRate + '%';

    const dailyContainer = document.getElementById('daily-stats');
    dailyContainer.innerHTML = `
      <table style="width: 100%; border-collapse: collapse;">
        <thead>
          <tr style="border-bottom: 1px solid #2f3336;">
            <th style="text-align: left; padding: 12px;">Date</th>
            <th style="text-align: right; padding: 12px;">Generated</th>
            <th style="text-align: right; padding: 12px;">Accepted</th>
            <th style="text-align: right; padding: 12px;">Edited</th>
            <th style="text-align: right; padding: 12px;">Rejected</th>
          </tr>
        </thead>
        <tbody>
          ${analytics.daily.map(day => `
            <tr style="border-bottom: 1px solid #2f3336;">
              <td style="padding: 12px;">${day.date}</td>
              <td style="text-align: right; padding: 12px;">${day.suggestionsGenerated}</td>
              <td style="text-align: right; padding: 12px; color: #00ba7c;">${day.suggestionsAccepted}</td>
              <td style="text-align: right; padding: 12px; color: #1d9bf0;">${day.suggestionsEdited}</td>
              <td style="text-align: right; padding: 12px; color: #f4212e;">${day.suggestionsRejected}</td>
            </tr>
          `).join('')}
        </tbody>
      </table>
    `;
  } catch (err) {
    showToast(err.message, 'error');
  }
}
