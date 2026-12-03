import './style.css'
import { getStoredUser, saveStoredUser, clearStoredUser } from './contexts/AuthContext.js'
import { API_URL, SOCKET_URL, AI_API_URL, requestJson } from './utils/api.js'
import { icon, initials, makeCode, escapeHtml } from './utils/ui.js'
import { io } from 'socket.io-client'

const app = document.querySelector('#app')
const storedUser = getStoredUser

const applyPalette = () => {
  if (localStorage.getItem('convo-palette') === 'forest') document.documentElement.dataset.palette = 'forest'
}
applyPalette()

const renderLanding = () => {
  app.innerHTML = `
  <header class="topbar">
    <a class="brand" href="#" aria-label="Convo home"><span class="brand-mark">${icon('video')}</span><span>convo</span></a>
    <nav class="nav-links" aria-label="Primary navigation"><a href="#features">Features</a><a href="#how">How it works</a><a href="#security">Security</a></nav>
    <div class="header-actions">
      <button class="palette-toggle" type="button" aria-label="Switch color palette">${icon(localStorage.getItem('convo-palette') === 'forest' ? 'moon' : 'sun')}<span class="toggle-dot"></span></button>
      <button class="text-button" id="login-button">Log in</button>
      <button class="button button-dark" id="signup-button">Sign up free</button>
    </div>
  </header>
  <main>
    <section class="hero-section">
      <div class="hero-copy">
        <p class="eyebrow"><span></span> Meetings without the meeting fatigue</p>
        <h1>Bring everyone<br/>closer together.</h1>
        <p class="hero-lede">Clear calls, effortless rooms, and conversations that keep moving — from the first hello to the final decision.</p>
        <div class="hero-actions"><button class="button button-primary" id="start-meeting">Start a meeting ${icon('arrow')}</button><button class="button button-secondary" id="open-auth">Join a meeting</button></div>
        <div class="proof"><div class="avatars" aria-hidden="true"><span class="avatar avatar-one">AK</span><span class="avatar avatar-two">JM</span><span class="avatar avatar-three">SL</span></div><p><strong>Trusted by 12,000+</strong><br/>teams around the world</p></div>
      </div>
      <div class="meeting-stage" aria-label="Meeting preview">
        <div class="stage-grid"></div><div class="call-window"><div class="call-top"><div class="room-chip"><span class="live-dot"></span> Design sync</div><span class="call-time">24:18</span></div>
        <div class="video-grid"><div class="participant participant-main"><div class="person person-a"><span class="head"></span><span class="body"></span></div><span class="participant-name">Maya Chen</span></div><div class="participant participant-small participant-one"><div class="person person-b"><span class="head"></span><span class="body"></span></div><span class="participant-name">Leo Kim</span></div><div class="participant participant-small participant-two"><div class="person person-c"><span class="head"></span><span class="body"></span></div><span class="participant-name">Noah J.</span></div></div>
        <div class="call-controls"><button type="button" aria-label="Mute microphone">${icon('mic')}</button><button type="button" aria-label="Turn off camera">${icon('video')}</button><button type="button" class="control-end" aria-label="Leave call">${icon('phone')}</button><button type="button" aria-label="More options">${icon('more')}</button></div></div>
        <div class="floating-card"><span class="floating-icon">${icon('shield')}</span><div><strong>Encrypted</strong><small>Private by default</small></div><span class="check-badge">${icon('check')}</span></div>
      </div>
    </section>
    <section class="feature-strip" id="features">
      <article><span class="feature-icon">${icon('video')}</span><div><strong>HD video calls</strong><p>Sharp, stable, and beautifully simple.</p></div></article>
      <article><span class="feature-icon">${icon('link')}</span><div><strong>One-click rooms</strong><p>Share a link. Everyone arrives.</p></div></article>
      <article><span class="feature-icon">${icon('shield')}</span><div><strong>Secure by design</strong><p>Protected conversations, every time.</p></div></article>
    </section>
    <section class="join-panel" id="how"><div><p class="section-kicker">A room in seconds</p><h2>Have a meeting code?</h2></div><form class="join-form" id="join-form"><label for="meeting-code">Meeting code</label><div class="code-row"><input id="meeting-code" name="code" autocomplete="off" placeholder="Enter code or paste link" /><button class="button button-primary" type="submit">Join now ${icon('arrow')}</button></div></form></section>
    <section class="security-section" id="security"><div class="security-mark">${icon('shield')}</div><p><strong>Your conversations stay yours.</strong> Convo uses protected meeting rooms and never asks for more access than necessary.</p></section>
  </main>
  <dialog id="auth-dialog"><button class="dialog-close" type="button" aria-label="Close">×</button><div class="dialog-head"><span class="brand-mark">${icon('video')}</span><p class="dialog-kicker">Welcome to convo</p><h2 id="dialog-title">Create your account</h2></div><div class="auth-tabs" role="tablist"><button type="button" class="active" data-auth-tab="register">Sign up</button><button type="button" data-auth-tab="login">Log in</button></div><form id="auth-form"><div class="name-field"><label for="name">Full name</label><input id="name" name="name" autocomplete="name" placeholder="Alex Morgan" /><label for="email">Email (for meeting recaps)</label><input id="email" name="email" type="email" autocomplete="email" placeholder="alex@example.com" /></div><label for="username">Username</label><input id="username" name="username" autocomplete="username" placeholder="alex or alex@example.com" required /><label for="password">Password</label><input id="password" name="password" type="password" autocomplete="current-password" placeholder="At least 6 characters" required minlength="6" /><p class="form-status" id="form-status" role="status"></p><button class="button button-primary form-submit" type="submit">Create account ${icon('arrow')}</button></form></dialog>`

  bindLanding()
}

const bindLanding = () => {
  document.querySelector('.palette-toggle')?.addEventListener('click', () => {
    const next = document.documentElement.dataset.palette === 'forest' ? 'sand' : 'forest'
    if (next === 'forest') document.documentElement.dataset.palette = 'forest'
    else delete document.documentElement.dataset.palette
    localStorage.setItem('convo-palette', next)
    renderLanding()
  })

  const dialog = document.querySelector('#auth-dialog')
  const authForm = document.querySelector('#auth-form')
  let authMode = 'register'
  let pendingRoute = sessionStorage.getItem('convo-pending-route') || 'dashboard'
  const setMode = (mode) => {
    authMode = mode
    document.querySelector('#dialog-title').textContent = mode === 'register' ? 'Create your account' : 'Welcome back'
    document.querySelector('.name-field').classList.toggle('hidden', mode === 'login')
    document.querySelector('#name').required = mode === 'register'
    document.querySelector('.form-submit').innerHTML = mode === 'register' ? `Create account ${icon('arrow')}` : `Log in ${icon('arrow')}`
    document.querySelectorAll('[data-auth-tab]').forEach(tab => tab.classList.toggle('active', tab.dataset.authTab === mode))
  }
  const openAuth = (mode, notice = '') => {
    setMode(mode)
    const status = document.querySelector('#form-status')
    if (status) status.textContent = notice
    dialog.showModal()
  }
  if (sessionStorage.getItem('convo-pending-route')) {
    sessionStorage.removeItem('convo-pending-route')
    openAuth('login', 'Log in to join the meeting room.')
  }
  document.querySelector('#login-button')?.addEventListener('click', () => { pendingRoute = 'dashboard'; openAuth('login') })
  document.querySelector('#signup-button')?.addEventListener('click', () => { pendingRoute = 'dashboard'; openAuth('register') })
  document.querySelector('#open-auth')?.addEventListener('click', () => { pendingRoute = 'dashboard'; openAuth('login') })
  document.querySelector('.dialog-close')?.addEventListener('click', () => dialog.close())
  dialog.addEventListener('click', event => { if (event.target === dialog) dialog.close() })
  document.querySelectorAll('[data-auth-tab]').forEach(tab => tab.addEventListener('click', () => setMode(tab.dataset.authTab)))

  authForm.addEventListener('submit', async event => {
    event.preventDefault()
    const data = new FormData(authForm)
    const payload = {
      name: String(data.get('name') ?? ''),
      email: String(data.get('email') ?? '').trim(),
      username: String(data.get('username') ?? '').trim(),
      password: String(data.get('password') ?? '')
    }
    const status = document.querySelector('#form-status')
    const submit = authForm.querySelector('.form-submit')
    submit.disabled = true
    status.textContent = 'Please wait…'
    try {
      const response = await fetch(`${API_URL}/${authMode}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload) })
      const result = await response.json()
      if (!response.ok) throw new Error(result.message || 'Unable to continue')
      if (authMode === 'login') {
        saveStoredUser({
          token: result.token,
          name: result.name,
          username: result.username,
          email: result.email || '',
          googleConnected: Boolean(result.googleConnected),
          googleEmail: result.googleEmail || ''
        })
        window.location.hash = pendingRoute
        dialog.close()
      } else {
        status.textContent = 'Account created. You can now log in.'
        setTimeout(() => setMode('login'), 700)
      }
    } catch (error) {
      status.textContent = error instanceof Error ? error.message : 'Unable to connect to the server'
    } finally {
      submit.disabled = false
    }
  })

  document.querySelector('#start-meeting')?.addEventListener('click', () => {
    if (storedUser()) {
      window.location.hash = 'dashboard/new'
      return
    }
    pendingRoute = 'dashboard/new'
    openAuth('login', 'Log in or create an account to create a room ID and start a meeting.')
  })
  document.querySelector('#join-form')?.addEventListener('submit', event => {
    event.preventDefault()
    const input = document.querySelector('#meeting-code')
    const code = input.value.trim().replace(/^.*\/meeting\//, '').replace(/^.*#meeting\//, '')
    if (!code) return
    const target = `meeting/${encodeURIComponent(code)}`
    if (storedUser()) {
      window.location.hash = target
      return
    }
    pendingRoute = target
    openAuth('login', 'Log in first to join this meeting room.')
  })
}

const bindGoogleAccountControls = async ({ statusEl, connectBtn, disconnectBtn, returnHash, onStatus }) => {
  const applyStatus = (info) => {
    const user = storedUser()
    if (user) {
      saveStoredUser({
        ...user,
        email: info.accountEmail || user.email || '',
        googleConnected: Boolean(info.connected),
        googleEmail: info.googleEmail || ''
      })
    }
    if (statusEl) {
      if (info.connected) {
        statusEl.innerHTML = `<strong>Google connected: ${escapeHtml(info.googleEmail || 'Authorized')}</strong><small>Emails send via Gmail API (gmail.send) as this account.</small>`
      } else if (info.configured) {
        statusEl.innerHTML = `<strong>Google account not connected</strong><small>Connect your Google account so recaps send via your Gmail.</small>`
      } else {
        statusEl.innerHTML = `<strong>Google OAuth setup required on server</strong><small>Add GOOGLE_CLIENT_ID, GOOGLE_CLIENT_SECRET, GOOGLE_REDIRECT_URI, and TOKEN_ENCRYPTION_KEY in backend/.env.</small>`
      }
    }
    if (connectBtn) connectBtn.classList.toggle('hidden', Boolean(info.connected))
    if (disconnectBtn) disconnectBtn.classList.toggle('hidden', !info.connected)
    if (typeof onStatus === 'function') onStatus(info)
  }

  try {
    const info = await requestJson(`${API_URL}/google/status`)
    applyStatus(info)
  } catch (error) {
    if (statusEl) statusEl.textContent = error.message
  }

  connectBtn?.addEventListener('click', async () => {
    connectBtn.disabled = true
    try {
      const result = await requestJson(`${API_URL}/google/auth-url?returnHash=${encodeURIComponent(returnHash)}`)
      window.location.href = result.authUrl
    } catch (error) {
      if (statusEl) statusEl.innerHTML = `<strong>Unable to start Google sign-in</strong><small>${escapeHtml(error.message)}</small>`
      connectBtn.disabled = false
    }
  })

  disconnectBtn?.addEventListener('click', async () => {
    disconnectBtn.disabled = true
    try {
      await requestJson(`${API_URL}/google/disconnect`, { method: 'DELETE' })
      applyStatus({ configured: true, connected: false, googleEmail: '' })
    } catch (error) {
      if (statusEl) statusEl.textContent = error.message
    } finally {
      disconnectBtn.disabled = false
    }
  })
}

const consumeGoogleCallbackNotice = () => {
  const params = new URLSearchParams(window.location.search)
  const status = params.get('google')
  const err = params.get('google_error')
  if (!status && !err) return ''
  window.history.replaceState({}, '', `${window.location.pathname}${window.location.hash}`)
  if (status === 'connected') return 'Google account connected for Gmail API sending.'
  return `Google connection failed: ${err}`
}

const renderDashboard = (openCreateModal = false) => {
  const user = storedUser()
  if (!user) { window.location.hash = ''; return }
  const oauthNotice = consumeGoogleCallbackNotice()
  app.innerHTML = `
  <div class="app-shell">
    <aside class="sidebar">
      <a class="brand" href="#dashboard"><span class="brand-mark">${icon('video')}</span><span>convo</span></a>
      <nav class="sidebar-nav"><a class="active" href="#dashboard">${icon('calendar')}<span>Meetings</span></a><button type="button" id="nav-new">${icon('video')}<span>New meeting</span></button><a href="#intelligence">${icon('shield')}<span>AI assistance</span></a></nav>
      <div class="sidebar-google">
        <span id="sidebar-google-status">Checking Google mail status…</span>
        <button class="button button-secondary" type="button" id="sidebar-google-connect">Connect Google account</button>
        <button class="text-button hidden" type="button" id="sidebar-google-disconnect">Disconnect Google</button>
      </div>
      <button class="profile-chip" type="button" id="profile-menu"><span class="profile-avatar">${initials(user.name || user.username)}</span><span><strong>${user.name || user.username}</strong><small>@${user.username}</small></span><span class="profile-more">•••</span></button>
    </aside>
    <main class="dashboard">
      <header class="dashboard-header"><div><p class="section-kicker">Your workspace</p><h1>Good ${new Date().getHours() < 12 ? 'morning' : new Date().getHours() < 18 ? 'afternoon' : 'evening'}, ${user.name?.split(' ')[0] || user.username}</h1></div><button class="palette-toggle" type="button" id="dashboard-palette">${icon(localStorage.getItem('convo-palette') === 'forest' ? 'moon' : 'sun')}<span class="toggle-dot"></span></button></header>
      <section class="action-cards">
        <article class="action-card start-card"><span class="action-icon">${icon('video')}</span><div><p>Instant meeting</p><h2>Create a new room</h2></div><button type="button" id="dashboard-start" aria-label="Create a new room">${icon('arrow')}</button></article>
        <form class="action-card join-card" id="dashboard-join"><span class="action-icon">${icon('link')}</span><div><label for="dashboard-code">Join with a code</label><input id="dashboard-code" placeholder="Enter meeting code" /></div><button type="submit" aria-label="Join room">${icon('arrow')}</button></form>
      </section>
      <section class="meeting-section"><div class="section-heading"><div><p class="section-kicker">Recent</p><h2>Your meetings</h2></div><button type="button" class="text-button" id="schedule-button">Create room</button></div>
        <div class="meeting-list" id="meeting-list"><article class="meeting-empty"><p>Loading your meetings…</p></article></div>
      </section>
    </main>
  </div>
  <dialog id="create-meeting-dialog">
    <button class="dialog-close" type="button" id="close-create-dialog" aria-label="Close">×</button>
    <div class="dialog-head"><span class="brand-mark">${icon('video')}</span><p class="dialog-kicker">New meeting</p><h2 id="create-dialog-title">Create a room ID</h2></div>
    <form class="dialog-form" id="create-meeting-form">
      <label for="new-meeting-title">Meeting title</label>
      <input id="new-meeting-title" name="title" placeholder="Team sync" value="New meeting" required maxlength="120" />
      <label for="new-meeting-code">Room ID</label>
      <div class="room-id-row">
        <input id="new-meeting-code" name="meetingCode" autocomplete="off" placeholder="e.g. TEAM-101" required pattern="[A-Za-z0-9_-]{3,24}" title="3-24 letters, numbers, hyphens, or underscores" />
        <button class="button button-secondary" type="button" id="regenerate-room-code">New ID</button>
      </div>
      <p class="form-status" id="create-meeting-status" role="status"></p>
      <button class="button button-primary form-submit" type="submit" id="create-meeting-submit">Create room ${icon('arrow')}</button>
    </form>
    <div class="created-room-card hidden" id="created-room-view">
      <p class="section-kicker">Room created</p>
      <div class="created-room-code" id="created-room-code"></div>
      <p id="created-room-title"></p>
      <div class="created-room-actions">
        <button class="button button-secondary" type="button" id="copy-created-invite">Copy invite</button>
        <button class="button button-primary" type="button" id="enter-created-room">Start meeting ${icon('arrow')}</button>
      </div>
    </div>
  </dialog>`

  document.querySelector('#dashboard-palette')?.addEventListener('click', () => {
    if (document.documentElement.dataset.palette === 'forest') delete document.documentElement.dataset.palette
    else document.documentElement.dataset.palette = 'forest'
    localStorage.setItem('convo-palette', document.documentElement.dataset.palette === 'forest' ? 'forest' : 'sand')
    renderDashboard()
  })

  const createDialog = document.querySelector('#create-meeting-dialog')
  const createForm = document.querySelector('#create-meeting-form')
  const createdView = document.querySelector('#created-room-view')
  const roomCodeInput = document.querySelector('#new-meeting-code')
  const createStatus = document.querySelector('#create-meeting-status')
  let createdMeetingCode = ''

  const openCreateMeeting = () => {
    createdMeetingCode = ''
    document.querySelector('#create-dialog-title').textContent = 'Create a room ID'
    createForm.classList.remove('hidden')
    createdView.classList.add('hidden')
    createStatus.textContent = ''
    roomCodeInput.value = makeCode()
    createDialog.showModal()
  }

  document.querySelector('#close-create-dialog')?.addEventListener('click', () => createDialog.close())
  createDialog?.addEventListener('click', event => { if (event.target === createDialog) createDialog.close() })
  document.querySelector('#regenerate-room-code')?.addEventListener('click', () => {
    roomCodeInput.value = makeCode()
    createStatus.textContent = ''
  })
  roomCodeInput?.addEventListener('input', () => {
    roomCodeInput.value = roomCodeInput.value.toUpperCase().replace(/[^A-Z0-9_-]/g, '')
  })

  createForm?.addEventListener('submit', async event => {
    event.preventDefault()
    const submit = document.querySelector('#create-meeting-submit')
    const title = document.querySelector('#new-meeting-title').value.trim() || 'New meeting'
    const meetingCode = roomCodeInput.value.trim().toUpperCase()
    submit.disabled = true
    createStatus.textContent = 'Creating meeting room…'
    try {
      const meeting = await requestJson(`${AI_API_URL}/meetings`, {
        method: 'POST',
        body: JSON.stringify({ title, meetingCode, hourlyRate: 0 })
      })
      createdMeetingCode = meeting.meetingCode
      document.querySelector('#create-dialog-title').textContent = 'Room ready'
      document.querySelector('#created-room-code').textContent = meeting.meetingCode
      document.querySelector('#created-room-title').textContent = meeting.title || 'New meeting'
      createForm.classList.add('hidden')
      createdView.classList.remove('hidden')
      await loadMeetings()
    } catch (error) {
      createStatus.textContent = error.message
    } finally {
      submit.disabled = false
    }
  })

  document.querySelector('#copy-created-invite')?.addEventListener('click', async event => {
    if (!createdMeetingCode) return
    const inviteUrl = `${window.location.origin}${window.location.pathname}#meeting/${createdMeetingCode}`
    await navigator.clipboard.writeText(inviteUrl)
    event.currentTarget.textContent = 'Copied!'
  })
  document.querySelector('#enter-created-room')?.addEventListener('click', () => {
    if (!createdMeetingCode) return
    createDialog.close()
    window.location.hash = `meeting/${encodeURIComponent(createdMeetingCode)}`
  })

  document.querySelector('#dashboard-start')?.addEventListener('click', openCreateMeeting)
  document.querySelector('#nav-new')?.addEventListener('click', openCreateMeeting)
  document.querySelector('#dashboard-join')?.addEventListener('submit', event => {
    event.preventDefault()
    const code = document.querySelector('#dashboard-code').value.trim().toUpperCase()
    if (code) window.location.hash = `meeting/${encodeURIComponent(code)}`
  })
  document.querySelector('#profile-menu')?.addEventListener('click', () => {
    if (confirm('Log out of Convo?')) { clearStoredUser(); window.location.hash = '' }
  })
  document.querySelector('#schedule-button')?.addEventListener('click', openCreateMeeting)

  const loadMeetings = async () => {
    const list = document.querySelector('#meeting-list')
    try {
      const meetings = await requestJson(`${AI_API_URL}/meetings`)
      if (!meetings.length) {
        list.innerHTML = '<article class="meeting-empty"><div><strong>No meetings yet</strong><p>Create a room ID to start your first meeting.</p></div><button class="button button-primary" type="button" id="empty-start">Create room</button></article>'
        document.querySelector('#empty-start')?.addEventListener('click', openCreateMeeting)
        return
      }
      list.innerHTML = meetings.map(meeting => {
        const date = new Date(meeting.startedAt)
        return `<article><div class="meeting-date"><strong>${String(date.getDate()).padStart(2, '0')}</strong><span>${new Intl.DateTimeFormat('en', { month: 'short' }).format(date)}</span></div><div class="meeting-info"><span class="meeting-status"><i></i>${meeting.endedAt ? 'Completed' : 'Active room'}</span><h3>${escapeHtml(meeting.title || 'Untitled meeting')}</h3><p>${date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })} · ${meeting.participants?.length || 0} participant${meeting.participants?.length === 1 ? '' : 's'} · ${meeting.meetingCode}</p></div><div class="meeting-members"><span>${initials(meeting.title || 'Meeting')}</span></div><button class="button button-primary" type="button" data-meeting-code="${meeting.meetingCode}">Open</button></article>`
      }).join('')
      list.querySelectorAll('[data-meeting-code]').forEach(button => button.addEventListener('click', () => { window.location.hash = `meeting/${button.dataset.meetingCode}` }))
    } catch (error) {
      list.innerHTML = `<article class="meeting-empty"><div><strong>Meetings unavailable</strong><p>${escapeHtml(error.message)}</p></div></article>`
    }
  }
  loadMeetings()
  void bindGoogleAccountControls({
    statusEl: document.querySelector('#sidebar-google-status'),
    connectBtn: document.querySelector('#sidebar-google-connect'),
    disconnectBtn: document.querySelector('#sidebar-google-disconnect'),
    returnHash: 'dashboard',
    onStatus: (info) => {
      const el = document.querySelector('#sidebar-google-status')
      if (el && oauthNotice) el.innerHTML = `<strong>${escapeHtml(oauthNotice)}</strong>`
      else if (el && info.connected) el.textContent = `Gmail connected: ${info.googleEmail}`
      else if (el) el.textContent = 'Connect Google to send recaps via Gmail'
    }
  })
  if (openCreateModal) openCreateMeeting()
}

let activeSocket = null
let activeStream = null
let mediaRequestPromise = null
let mediaRequestSessionId = null
let activeMeetingId = null
let activeIceServers = [{ urls: ['stun:stun.l.google.com:19302'] }]
let activePeerConnections = new Map()
let activeAudioRecorder = null
let activeRecorderTimer = null
let activeRecordingAllowed = false
let activeMeetingStartedAt = 0
let activeDurationTimer = null
let activeNetworkTimer = null
let transcriptUploadQueue = Promise.resolve()
let activeMeetingSessionId = 0

const formatTimestamp = (ms = 0) => {
  const totalSeconds = Math.max(0, Math.floor(Number(ms) / 1000))
  const minutes = Math.floor(totalSeconds / 60)
  const seconds = totalSeconds % 60
  return `${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`
}

const appendLiveCaptions = async (segments = []) => {
  const box = document.querySelector('#live-captions')
  if (!box || !Array.isArray(segments) || !segments.length) return
  const targetLanguage = document.querySelector('#caption-language')?.value || ''
  for (const segment of segments) {
    if (segment._id && box.querySelector(`[data-segment-id="${CSS.escape(String(segment._id))}"]`)) continue
    const line = document.createElement('div')
    line.className = 'caption-line'
    if (segment._id) line.dataset.segmentId = String(segment._id)
    const sourceLang = segment.originalLanguage && segment.originalLanguage !== 'auto' ? ` (${escapeHtml(segment.originalLanguage)})` : ''
    line.innerHTML = `<small>[${formatTimestamp(segment.startMs)}] ${escapeHtml(segment.speakerName || 'Participant')}${sourceLang}:</small> <span>${escapeHtml(segment.text || '')}</span>`
    box.appendChild(line)
    if (targetLanguage && activeMeetingId && segment.text) {
      try {
        const translated = await requestJson(`${AI_API_URL}/meetings/${activeMeetingId}/translate`, {
          method: 'POST',
          body: JSON.stringify({
            text: segment.text,
            sourceLanguage: segment.originalLanguage || 'auto',
            targetLanguage,
            segmentId: segment._id
          })
        })
        const tr = document.createElement('span')
        tr.className = 'caption-translated'
        tr.innerHTML = `<span class="caption-badge">Translated (${escapeHtml(targetLanguage)})</span>${escapeHtml(translated.translatedText)}`
        line.appendChild(tr)
      } catch (error) {
        const err = document.createElement('small')
        err.className = 'caption-translated'
        err.textContent = `Translation unavailable: ${error.message}`
        line.appendChild(err)
      }
    }
  }
  box.scrollTop = box.scrollHeight
}

const updateMeetingConsentStatus = (status) => {
  const consent = status.currentUserConsented
  if (typeof consent === 'boolean') {
    const checkbox = document.querySelector('#transcription-consent')
    if (checkbox) checkbox.checked = consent
  }
  activeRecordingAllowed = Boolean(status.recordingConsent)
  const count = `${status.consentedCount || 0}/${status.participantCount || 0} participants consented`
  const message = activeRecordingAllowed
    ? `All participants consented (${count}). Your microphone is being transcribed; only transcript text is saved.`
    : `Transcription is off until everyone consents (${count}).`
  const state = document.querySelector('#transcription-status')
  if (state) state.textContent = message
  const participantsEl = document.querySelector('#consent-participants')
  if (participantsEl) {
    const list = Array.isArray(status.participants) ? status.participants : []
    participantsEl.innerHTML = list.map(person => `<span class="consent-chip ${person.consented ? 'ok' : ''}">${escapeHtml(person.displayName || 'Participant')}: ${person.consented ? 'Consented' : 'Pending'}</span>`).join('')
  }
  if (activeRecordingAllowed) startMeetingAudioTranscription()
  else stopMeetingAudioTranscription(true)
}

const syncLocalMediaControls = () => {
  const videoTrack = activeStream?.getVideoTracks()[0]
  const audioTrack = activeStream?.getAudioTracks()[0]
  const videoEnabled = Boolean(videoTrack && videoTrack.enabled)
  const audioEnabled = Boolean(audioTrack && audioTrack.enabled)

  const localVideo = document.querySelector('#local-video')
  if (localVideo) {
    if (videoEnabled && localVideo.srcObject !== activeStream) localVideo.srcObject = activeStream
    if (videoEnabled) void localVideo.play().catch(() => { })
  }
  document.querySelector('#video-fallback')?.classList.toggle('hidden', videoEnabled)

  const camBtn = document.querySelector('#toggle-camera')
  if (camBtn) {
    camBtn.classList.toggle('off', !videoEnabled)
    const label = camBtn.querySelector('span')
    if (label) label.textContent = videoEnabled ? 'Camera' : 'Cam off'
  }

  const micBtn = document.querySelector('#toggle-mic')
  if (micBtn) {
    micBtn.classList.toggle('off', !audioEnabled)
    micBtn.innerHTML = `${icon(audioEnabled ? 'mic' : 'micOff')}<span>${audioEnabled ? 'Mute' : 'Unmute'}</span>`
  }

  const tileMute = document.querySelector('#tile-mute')
  if (tileMute) {
    tileMute.classList.toggle('muted', !audioEnabled)
    tileMute.innerHTML = icon(audioEnabled ? 'mic' : 'micOff')
  }
}

const attachOrReplaceTrackOnPeers = async (track) => {
  if (!track || !activeStream) return
  for (const [peerId, peer] of activePeerConnections.entries()) {
    const sender = peer.connection.getSenders().find(item => item.track?.kind === track.kind)
    if (sender) {
      await sender.replaceTrack(track).catch(error => updateMeetingStatus(`Could not update ${track.kind} for ${peer.displayName}: ${error.message}`))
    } else {
      peer.connection.addTrack(track, activeStream)
      if (peer.connection.signalingState === 'stable') {
        const offer = await peer.connection.createOffer()
        await peer.connection.setLocalDescription(offer)
        activeSocket?.emit('signal', peerId, { description: peer.connection.localDescription })
      }
    }
  }
}

const PHONE_OR_VIRTUAL_DEVICE_RE = /\b(phone|android|iphone|link to windows|phone link|virtual|droidcam|iriun|camo|epoccam)\b/i

const switchMediaDevice = async (kind, deviceId, persist = true) => {
  if (!navigator.mediaDevices?.getUserMedia || !deviceId) return false
  const constraint = { deviceId: { exact: deviceId } }
  const mediaStream = await navigator.mediaDevices.getUserMedia(
    kind === 'video' ? { video: constraint } : { audio: constraint }
  )
  const newTrack = kind === 'video' ? mediaStream.getVideoTracks()[0] : mediaStream.getAudioTracks()[0]
  if (!newTrack) return false

  if (!activeStream) activeStream = new MediaStream()
  const oldTracks = kind === 'video' ? activeStream.getVideoTracks() : activeStream.getAudioTracks()
  for (const oldTrack of oldTracks) {
    activeStream.removeTrack(oldTrack)
    oldTrack.stop()
  }
  activeStream.addTrack(newTrack)
  await attachOrReplaceTrackOnPeers(newTrack)

  if (persist) {
    localStorage.setItem(kind === 'video' ? 'convo-camera-id' : 'convo-mic-id', deviceId)
  }
  if (kind === 'video') {
    const video = document.querySelector('#local-video')
    if (video) {
      video.srcObject = activeStream
      void video.play().catch(() => { })
    }
  } else if (activeRecordingAllowed) {
    await stopMeetingAudioTranscription(false)
    startMeetingAudioTranscription()
  }
  syncLocalMediaControls()
  return true
}

const refreshMediaDevices = async (preferBuiltInCamera = false) => {
  if (!navigator.mediaDevices?.enumerateDevices) return
  try {
    const devices = await navigator.mediaDevices.enumerateDevices()
    const cameras = devices.filter(device => device.kind === 'videoinput')
    const mics = devices.filter(device => device.kind === 'audioinput')

    let activeVideoTrack = activeStream?.getVideoTracks()[0]
    if (preferBuiltInCamera && !localStorage.getItem('convo-camera-id') && cameras.length > 1) {
      const activeLabel = activeVideoTrack?.label || ''
      const preferredLaptopCam = cameras.find(device => device.label && !PHONE_OR_VIRTUAL_DEVICE_RE.test(device.label))
      if (preferredLaptopCam && (!activeVideoTrack || PHONE_OR_VIRTUAL_DEVICE_RE.test(activeLabel))) {
        try {
          await switchMediaDevice('video', preferredLaptopCam.deviceId, false)
          activeVideoTrack = activeStream?.getVideoTracks()[0]
          updateMeetingStatus(`Switched to laptop camera: ${preferredLaptopCam.label}`)
        } catch {
          // Keep the initial camera if switching fails.
        }
      }
    }

    const activeCamId = activeVideoTrack?.getSettings?.().deviceId || localStorage.getItem('convo-camera-id') || ''
    const activeMicId = activeStream?.getAudioTracks()[0]?.getSettings?.().deviceId || localStorage.getItem('convo-mic-id') || ''

    const cameraSelect = document.querySelector('#camera-select')
    if (cameraSelect) {
      cameraSelect.innerHTML = cameras.length
        ? cameras.map((device, index) => `<option value="${escapeHtml(device.deviceId)}" ${device.deviceId === activeCamId ? 'selected' : ''}>${escapeHtml(device.label || `Camera ${index + 1}`)}</option>`).join('')
        : '<option value="">No camera detected</option>'
      cameraSelect.disabled = !cameras.length
    }

    const micSelect = document.querySelector('#mic-select')
    if (micSelect) {
      micSelect.innerHTML = mics.length
        ? mics.map((device, index) => `<option value="${escapeHtml(device.deviceId)}" ${device.deviceId === activeMicId ? 'selected' : ''}>${escapeHtml(device.label || `Microphone ${index + 1}`)}</option>`).join('')
        : '<option value="">No microphone detected</option>'
      micSelect.disabled = !mics.length
    }
  } catch {
    // Ignore device enumeration failures on restricted browsers.
  }
}

const requestMeetingMedia = (meetingSessionId) => {
  if (mediaRequestPromise) {
    if (mediaRequestSessionId === meetingSessionId) return mediaRequestPromise
    return mediaRequestPromise.then(() => requestMeetingMedia(meetingSessionId))
  }
  if (!navigator.mediaDevices?.getUserMedia) {
    updateMeetingStatus('Camera and microphone need a supported browser and a secure page (HTTPS or localhost).')
    syncLocalMediaControls()
    return Promise.resolve()
  }
  mediaRequestSessionId = meetingSessionId
  const savedCamId = localStorage.getItem('convo-camera-id')
  const savedMicId = localStorage.getItem('convo-mic-id')
  const videoConstraint = savedCamId ? { deviceId: { exact: savedCamId } } : true
  const audioConstraint = savedMicId ? { deviceId: { exact: savedMicId } } : true
  const request = (async () => {
    updateMeetingStatus('Requesting camera and microphone permission…')
    let stream
    try {
      stream = await navigator.mediaDevices.getUserMedia({ video: videoConstraint, audio: audioConstraint })
      updateMeetingStatus('Camera and microphone are ready.')
    } catch (savedError) {
      try {
        stream = await navigator.mediaDevices.getUserMedia({ video: true, audio: true })
        updateMeetingStatus('Camera and microphone are ready.')
      } catch (bothError) {
        try {
          stream = await navigator.mediaDevices.getUserMedia({ video: false, audio: true })
          updateMeetingStatus(`Camera unavailable (${bothError.message}). Joined with microphone audio only.`)
        } catch (audioError) {
          try {
            stream = await navigator.mediaDevices.getUserMedia({ video: true, audio: false })
            updateMeetingStatus(`Microphone unavailable (${audioError.message}). Joined with camera video only.`)
          } catch (videoError) {
            stream = new MediaStream()
            updateMeetingStatus(`Camera and microphone access failed (${videoError.message || savedError.message}). Check browser permissions and click Camera or Mic to retry.`)
          }
        }
      }
    }
    if (meetingSessionId !== activeMeetingSessionId) {
      stream?.getTracks().forEach(track => track.stop())
      return
    }
    activeStream = stream
    const video = document.querySelector('#local-video')
    if (video && activeStream.getVideoTracks().length) {
      video.srcObject = activeStream
      void video.play().catch(() => { })
    }
    syncLocalMediaControls()
    await refreshMediaDevices(true)
    if (activeRecordingAllowed) startMeetingAudioTranscription()
  })()
  mediaRequestPromise = request
  request.then(() => {
    if (mediaRequestPromise === request) {
      mediaRequestPromise = null
      mediaRequestSessionId = null
    }
  }, () => {
    if (mediaRequestPromise === request) {
      mediaRequestPromise = null
      mediaRequestSessionId = null
    }
  })
  return request
};

const updateMeetingStatus = (message) => {
  const status = document.querySelector('#meeting-status')
  if (status) status.textContent = message
};

const startMeetingAudioTranscription = () => {
  if (!activeRecordingAllowed || activeAudioRecorder) return
  if (!activeStream?.getAudioTracks().length) {
    updateMeetingStatus('Everyone consented, but microphone audio is unavailable on this device.')
    return
  }
  if (typeof MediaRecorder === "undefined") {
    updateMeetingStatus('This browser does not support audio transcription recording.')
    return
  }
  let recorder
  try {
    const audioOnlyStream = new MediaStream(activeStream.getAudioTracks())
    recorder = new MediaRecorder(audioOnlyStream)
    activeAudioRecorder = recorder
    const startMs = Math.max(0, Date.now() - activeMeetingStartedAt)
    let audioChunk = null
    recorder.ondataavailable = event => {
      if (event.data.size) audioChunk = event.data
    }
    recorder.onerror = event => {
      updateMeetingStatus(`Audio recording failed: ${event.error?.message || 'unknown recorder error'}`)
    }
    recorder.onstop = () => {
      if (activeAudioRecorder === recorder) activeAudioRecorder = null
      if (audioChunk && !recorder.discardOnStop) {
        const mimeType = audioChunk.type || recorder.mimeType || "audio/webm"
        const endMs = Math.max(startMs, Date.now() - activeMeetingStartedAt)
        const chunkId = `${activeMeetingId}-${Math.floor(startMs)}-${Math.random().toString(36).slice(2, 8)}`
        const uploadChunk = async (attempt = 0) => {
          if (!activeRecordingAllowed || !activeMeetingId) return
          try {
            const result = await requestJson(
              `${AI_API_URL}/meetings/${activeMeetingId}/transcripts/audio?language=auto`,
              { method: 'POST', body: audioChunk, headers: { 'Content-Type': mimeType, 'X-Chunk-Start-Ms': String(Math.floor(startMs)), 'X-Chunk-End-Ms': String(Math.floor(endMs)), 'X-Chunk-Id': chunkId } }
            )
            if (result.segments?.length) {
              updateMeetingStatus(`Transcript saved for ${result.segments.length} audio segment(s). Raw audio was discarded.`)
              void appendLiveCaptions(result.segments)
            }
          } catch (error) {
            if (attempt < 1 && activeRecordingAllowed && !/consent|configured/i.test(error.message)) {
              await new Promise(resolve => setTimeout(resolve, 800))
              return uploadChunk(attempt + 1)
            }
            updateMeetingStatus(`Transcription failed: ${error.message}`)
          }
        }
        transcriptUploadQueue = transcriptUploadQueue.then(() => uploadChunk())
      }
      if (recorder.restartAfterStop && activeRecordingAllowed) startMeetingAudioTranscription()
    }
    recorder.start()
    activeRecorderTimer = window.setTimeout(() => {
      if (recorder.state === "recording") {
        recorder.restartAfterStop = true
        recorder.stop()
      }
    }, 15000)
  } catch (error) {
    activeAudioRecorder = null
    updateMeetingStatus(`Could not start microphone transcription: ${error.message}`)
  }
  updateMeetingStatus('All participants consented. Your microphone is being transcribed; only transcript text is saved.')
};

const stopMeetingAudioTranscription = (discardPendingAudio) => {
  const recorder = activeAudioRecorder
  if (!recorder || recorder.state === "inactive") {
    activeAudioRecorder = null
    return Promise.resolve()
  }
  if (activeRecorderTimer) window.clearTimeout(activeRecorderTimer)
  recorder.discardOnStop = discardPendingAudio
  recorder.restartAfterStop = false
  return new Promise(resolve => {
    recorder.addEventListener('stop', () => {
      if (activeAudioRecorder === recorder) activeAudioRecorder = null
      resolve()
    }, { once: true })
    recorder.stop()
  })
};

const cleanupActiveMeeting = async () => {
  if (activeRecordingAllowed) await stopMeetingAudioTranscription(false)
  else await stopMeetingAudioTranscription(true)
  await transcriptUploadQueue
  activeRecordingAllowed = false
  if (activeDurationTimer) window.clearInterval(activeDurationTimer)
  if (activeNetworkTimer) window.clearInterval(activeNetworkTimer)
  if (activeRecorderTimer) window.clearTimeout(activeRecorderTimer)
  activePeerConnections.forEach(peer => peer.connection.close())
  activePeerConnections.clear()
  activeStream?.getTracks().forEach(track => track.stop())
  activeStream = null
  activeSocket?.disconnect()
  activeSocket = null
  activeMeetingId = null
};

const addRemoteVideoTile = (peerId, displayName) => {
  let tile = document.querySelector(`[data-peer-tile="${CSS.escape(peerId)}"]`)
  if (tile) return tile
  tile = document.createElement('article')
  tile.className = 'remote-tile'
  tile.dataset.peerTile = peerId
  tile.innerHTML = `<video autoplay playsinline></video><div class="remote-fallback"><span>${initials(displayName)}</span></div><span class="tile-name">${escapeHtml(displayName)}</span>`
  document.querySelector('#meeting-grid')?.appendChild(tile)
  return tile
};

const refreshRemoteParticipants = (members = []) => {
  const others = members.filter(member => member.socketId !== activeSocket?.id)
  document.querySelector('.waiting-tile')?.classList.toggle('hidden', others.length > 0)
  const count = document.querySelector('#people-count')
  if (count) count.textContent = String(others.length + 1)
  const people = document.querySelector('#remote-people')
  if (people) people.innerHTML = others.map(member => `<div class="person-row"><span class="profile-avatar">${initials(member.displayName)}</span><div><strong>${escapeHtml(member.displayName)}</strong><small>Participant</small></div></div>`).join('')

  for (const member of others) {
    void ensurePeerConnection(member.socketId, activeSocket.id.localeCompare(member.socketId) < 0, member.displayName)
      .catch(error => updateMeetingStatus(`Could not connect to ${member.displayName}: ${error.message}`))
  }
};

const ensurePeerConnection = async (peerId, initiator, displayName = "Participant") => {
  if (activePeerConnections.has(peerId)) return activePeerConnections.get(peerId)
  if (typeof RTCPeerConnection === "undefined") throw new Error("WebRTC is not available in this browser context")
  const connection = new RTCPeerConnection({ iceServers: activeIceServers })
  const peer = { connection, pendingCandidates: [], displayName }
  activePeerConnections.set(peerId, peer)
  for (const track of activeStream?.getTracks() || []) connection.addTrack(track, activeStream)
  connection.onicecandidate = event => {
    if (event.candidate) activeSocket?.emit('signal', peerId, { candidate: event.candidate })
  }
  connection.ontrack = event => {
    const tile = addRemoteVideoTile(peerId, displayName)
    const video = tile.querySelector('video')
    if (video) {
      const remoteStream = event.streams[0] || (video.srcObject instanceof MediaStream ? video.srcObject : new MediaStream())
      if (!event.streams[0] && !remoteStream.getTracks().includes(event.track)) {
        remoteStream.addTrack(event.track)
      }
      if (video.srcObject !== remoteStream) video.srcObject = remoteStream
      video.muted = false
      video.addEventListener('click', () => { void video.play().catch(() => { }) }, { once: true })
      video.play().catch(() => {
        video.controls = true
        updateMeetingStatus('Click a participant video to enable audio playback.')
      })
    }
    if (event.track.kind === "video") {
      const fallback = tile.querySelector('.remote-fallback')
      fallback?.classList.add('hidden')
      event.track.addEventListener('mute', () => fallback?.classList.remove('hidden'))
      event.track.addEventListener('unmute', () => fallback?.classList.add('hidden'))
      event.track.addEventListener('ended', () => fallback?.classList.remove('hidden'))
    }
  }
  connection.onconnectionstatechange = () => {
    if (connection.connectionState === "failed") updateMeetingStatus(`Could not connect to ${displayName}. A TURN relay may be needed on this network.`)
  }
  if (initiator) {
    const offer = await connection.createOffer()
    await connection.setLocalDescription(offer)
    activeSocket?.emit('signal', peerId, { description: connection.localDescription })
  }
  return peer
};

const handlePeerSignal = async (peerId, message) => {
  const peer = await ensurePeerConnection(peerId, false)
  const connection = peer.connection
  if (message.description) {
    const offerCollision = message.description.type === "offer" && connection.signalingState !== "stable"
    const polite = Boolean(activeSocket?.id && activeSocket.id.localeCompare(peerId) > 0)
    if (offerCollision) {
      if (!polite) return
      await Promise.all([
        connection.setLocalDescription({ type: "rollback" }),
        connection.setRemoteDescription(message.description)
      ])
    } else {
      await connection.setRemoteDescription(message.description)
    }
    for (const candidate of peer.pendingCandidates.splice(0)) await connection.addIceCandidate(candidate)
    if (message.description.type === "offer") {
      const answer = await connection.createAnswer()
      await connection.setLocalDescription(answer)
      activeSocket?.emit('signal', peerId, { description: connection.localDescription })
    }
  } else if (message.candidate) {
    if (connection.remoteDescription) await connection.addIceCandidate(message.candidate)
    else peer.pendingCandidates.push(message.candidate)
  }
};

const connectMeetingSocket = (code, user) => {
  activeSocket = io(SOCKET_URL, { transports: ['websocket', 'polling'], auth: { token: user?.token } })
  const socket = activeSocket
  socket.on('connect', async () => {
    try {
      const meeting = await requestJson(`${AI_API_URL}/meetings/${encodeURIComponent(code)}/join`, { method: 'POST', body: '{}' })
      if (activeSocket !== socket || !socket.connected) return
      activeMeetingId = meeting._id
      socket.emit('join-call', code)
      const consentStatus = await requestJson(`${AI_API_URL}/meetings/${activeMeetingId}/consent`)
      if (activeSocket !== socket) return
      const checkbox = document.querySelector('#transcription-consent')
      if (checkbox) checkbox.disabled = false
      updateMeetingConsentStatus(consentStatus)
    } catch (error) {
      updateMeetingStatus(`Could not rejoin the meeting: ${error.message}`)
    }
  })
  activeSocket.on('connect_error', error => updateMeetingStatus(`Meeting connection failed: ${error.message}`))
  activeSocket.on('socket-error', message => updateMeetingStatus(message))
  activeSocket.on('chat-message', (data, sender, socketId) => {
    if (socketId !== activeSocket?.id) addChatMessage(sender, data, false)
  })
  activeSocket.on('user-joined', (_socketId, members) => refreshRemoteParticipants(members))
  activeSocket.on('user-left', (socketId, members) => {
    const peer = activePeerConnections.get(socketId)
    peer?.connection.close()
    activePeerConnections.delete(socketId)
    document.querySelector(`[data-peer-tile="${CSS.escape(socketId)}"]`)?.remove()
    refreshRemoteParticipants(members)
  })
  activeSocket.on('signal', (peerId, message) => {
    handlePeerSignal(peerId, message).catch(error => updateMeetingStatus(`Peer connection failed: ${error.message}`))
  })
  activeSocket.on('consent-status', updateMeetingConsentStatus)
  activeSocket.on('transcript-segments', segments => { void appendLiveCaptions(segments) })
  activeSocket.on('meeting-ended', () => {
    activeRecordingAllowed = false
    updateMeetingStatus('The host ended this meeting.')
    void cleanupActiveMeeting().then(() => { window.location.hash = 'dashboard' })
  })
};

const renderMeeting = (rawCode) => {
  const code = decodeURIComponent(rawCode).toUpperCase()
  const user = storedUser()
  if (!user?.token) {
    sessionStorage.setItem('convo-pending-route', `meeting/${encodeURIComponent(code)}`)
    window.location.hash = ''
    return
  }
  const meetingSessionId = ++activeMeetingSessionId
  const displayName = user?.name || user?.username || 'Guest'
  app.innerHTML = `
  <main class="meeting-app">
    <header class="meeting-header"><a class="brand" href="#dashboard"><span class="brand-mark">${icon('video')}</span><span>convo</span></a><div class="meeting-room-name"><span class="live-dot"></span><strong>Room ${code}</strong><span class="meeting-duration" id="meeting-duration">00:00</span></div><button class="copy-room" type="button" id="copy-room">${icon('copy')}<span>Copy invite</span></button></header>
    <div class="meeting-layout">
      <section class="video-area">
        <div class="meeting-grid" id="meeting-grid"><article class="local-tile"><video id="local-video" autoplay muted playsinline></video><div class="video-fallback" id="video-fallback"><span>${initials(displayName)}</span></div><span class="tile-name">${escapeHtml(displayName)} <small>(You)</small></span><span class="tile-mute" id="tile-mute">${icon('mic')}</span></article><article class="waiting-tile"><div class="waiting-avatar">${initials(displayName)}</div><strong>Waiting for others</strong><p>Share the room code to invite your team</p></article></div>
        <div class="transcription-consent">
          <div class="device-bar">
            <label class="device-picker"><span>Camera</span><select id="camera-select" aria-label="Select camera"><option value="">Detecting cameras…</option></select></label>
            <label class="device-picker"><span>Mic</span><select id="mic-select" aria-label="Select microphone"><option value="">Detecting microphones…</option></select></label>
            <label class="device-picker"><span>Captions</span><select id="caption-language" aria-label="Translate live captions"><option value="">Original only</option><option value="Spanish">Translate: Spanish</option><option value="French">Translate: French</option><option value="German">Translate: German</option><option value="Hindi">Translate: Hindi</option><option value="Japanese">Translate: Japanese</option></select></label>
          </div>
          <p id="meeting-status" role="status">Connecting to the meeting service…</p>
          <label><input id="transcription-consent" type="checkbox" disabled /> I consent to my microphone audio being sent to Gemini for transcription. Only transcript text is saved.</label>
          <p id="transcription-status">Transcription is off until everyone consents.</p>
          <div class="consent-participants" id="consent-participants"></div>
          <div class="live-captions" id="live-captions" aria-live="polite"></div>
        </div>
        <div class="meeting-controls">
          <button type="button" id="toggle-mic" class="control-button" aria-label="Toggle microphone">${icon('mic')}<span>Mute</span></button>
          <button type="button" id="toggle-camera" class="control-button" aria-label="Toggle camera">${icon('video')}<span>Camera</span></button>
          <button type="button" id="toggle-screen" class="control-button" aria-label="Share screen">${icon('screen')}<span>Share</span></button>
          <button type="button" id="toggle-chat" class="control-button" aria-label="Toggle chat">${icon('chat')}<span>Chat</span></button>
          <button type="button" id="open-intelligence" class="control-button" aria-label="Open meeting intelligence">${icon('shield')}<span>AI tools</span></button>
          <button type="button" id="leave-call" class="control-button leave" aria-label="Leave call">${icon('phone')}<span>Leave</span></button>
        </div>
      </section>
      <aside class="meeting-sidebar" id="meeting-sidebar">
        <div class="sidebar-tabs"><button class="active" type="button" data-panel="chat">${icon('chat')} Chat</button><button type="button" data-panel="people">${icon('users')} People <span id="people-count">1</span></button></div>
        <div class="chat-panel panel active" id="chat-panel"><div class="chat-messages" id="chat-messages"><div class="system-message">You joined Room ${code}</div></div><form class="chat-form" id="chat-form"><input id="chat-input" placeholder="Message everyone…" autocomplete="off" /><button type="submit" aria-label="Send message">${icon('arrow')}</button></form></div>
        <div class="people-panel panel" id="people-panel"><div class="person-row"><span class="profile-avatar">${initials(displayName)}</span><div><strong>${escapeHtml(displayName)}</strong><small>You</small></div></div><div id="remote-people"></div></div>
      </aside>
    </div>
  </main>`

  activePeerConnections.forEach(peer => peer.connection.close())
  activePeerConnections.clear()
  activeSocket?.disconnect()
  activeStream?.getTracks().forEach(track => track.stop())
  activeStream = null
  if (activeDurationTimer) window.clearInterval(activeDurationTimer)
  if (activeNetworkTimer) window.clearInterval(activeNetworkTimer)
  activeRecordingAllowed = false
  activeAudioRecorder = null
  transcriptUploadQueue = Promise.resolve()

  const mediaPromise = requestMeetingMedia(meetingSessionId)
  activeDurationTimer = window.setInterval(() => {
    const seconds = Math.floor((Date.now() - activeMeetingStartedAt) / 1000)
    const duration = document.querySelector('#meeting-duration')
    if (duration) duration.textContent = `${String(Math.floor(seconds / 60)).padStart(2, '0')}:${String(seconds % 60).padStart(2, '0')}`
  }, 1000)

  requestJson(`${AI_API_URL}/meetings/${encodeURIComponent(code)}/join`, { method: 'POST', body: JSON.stringify({}) })
    .then(async meeting => {
      if (meetingSessionId !== activeMeetingSessionId) return
      activeMeetingId = meeting._id
      activeMeetingStartedAt = new Date(meeting.startedAt).getTime()
      updateMeetingStatus('Meeting joined. Connecting media and participant consent…')
      const consentStatus = await requestJson(`${AI_API_URL}/meetings/${activeMeetingId}/consent`)
      if (meetingSessionId !== activeMeetingSessionId) return
      const consentCheckbox = document.querySelector('#transcription-consent')
      if (consentCheckbox) consentCheckbox.disabled = false
      updateMeetingConsentStatus(consentStatus)
      const iceConfig = await requestJson(`${AI_API_URL}/meetings/${activeMeetingId}/ice-servers`)
      if (meetingSessionId !== activeMeetingSessionId) return
      activeIceServers = iceConfig.iceServers
      const connection = navigator.connection || navigator.mozConnection || navigator.webkitConnection
      const submitNetworkSnapshot = () => {
        if (!activeMeetingId) return
        requestJson(`${AI_API_URL}/meetings/${activeMeetingId}/network`, {
          method: 'POST',
          body: JSON.stringify({
            rtt: Number(connection?.rtt) || 0,
            packetLoss: 0,
            jitter: 0,
            availableOutgoingBitrate: Number(connection?.downlink) ? Math.round(connection.downlink * 1000000) : 0,
            framesPerSecond: 0,
            resolution: { width: document.querySelector('#local-video')?.videoWidth || 0, height: document.querySelector('#local-video')?.videoHeight || 0 }
          })
        }).catch(() => { })
      }
      submitNetworkSnapshot()
      activeNetworkTimer = window.setInterval(submitNetworkSnapshot, 15000)
      await mediaPromise
      if (meetingSessionId !== activeMeetingSessionId) {
        activeStream?.getTracks().forEach(track => track.stop())
        activeStream = null
        return
      }
      connectMeetingSocket(code, user)
    })
    .catch(error => {
      updateMeetingStatus(`Meeting setup failed: ${error.message}. Check the backend URL and CORS origin if the service is unreachable.`)
      const status = document.createElement('div')
      status.className = 'system-message'
      status.textContent = error.message
      document.querySelector('#chat-messages')?.appendChild(status)
    })

  document.querySelector('#copy-room')?.addEventListener('click', async event => {
    await navigator.clipboard.writeText(`${window.location.origin}${window.location.pathname}#meeting/${code}`)
    const button = event.currentTarget
    button.innerHTML = `${icon('check')}<span>Copied</span>`
  })

  document.querySelector('#camera-select')?.addEventListener('change', async event => {
    const deviceId = event.currentTarget.value
    if (!deviceId) return
    try {
      await switchMediaDevice('video', deviceId, true)
      const label = event.currentTarget.selectedOptions[0]?.textContent || 'selected camera'
      updateMeetingStatus(`Camera switched to ${label}.`)
    } catch (error) {
      updateMeetingStatus(`Could not switch camera (${error.message}).`)
    }
  })

  document.querySelector('#mic-select')?.addEventListener('change', async event => {
    const deviceId = event.currentTarget.value
    if (!deviceId) return
    try {
      await switchMediaDevice('audio', deviceId, true)
      const label = event.currentTarget.selectedOptions[0]?.textContent || 'selected microphone'
      updateMeetingStatus(`Microphone switched to ${label}.`)
    } catch (error) {
      updateMeetingStatus(`Could not switch microphone (${error.message}).`)
    }
  })

  if (navigator.mediaDevices && !navigator.mediaDevices._convoDeviceListener) {
    navigator.mediaDevices._convoDeviceListener = () => {
      if (activeMeetingId || document.querySelector('#camera-select')) {
        void refreshMediaDevices(false)
      }
    }
    navigator.mediaDevices.addEventListener('devicechange', navigator.mediaDevices._convoDeviceListener)
  }

  document.querySelector('#toggle-mic')?.addEventListener('click', async () => {
    const existingTrack = activeStream?.getAudioTracks()[0]
    if (!existingTrack) {
      if (!navigator.mediaDevices?.getUserMedia) {
        updateMeetingStatus('Microphone access requires a supported browser on HTTPS or localhost.')
        return
      }
      try {
        const savedMicId = localStorage.getItem('convo-mic-id')
        const audioStream = await navigator.mediaDevices.getUserMedia({ audio: savedMicId ? { deviceId: { exact: savedMicId } } : true }).catch(() => navigator.mediaDevices.getUserMedia({ audio: true }))
        const audioTrack = audioStream.getAudioTracks()[0]
        if (!activeStream) activeStream = new MediaStream()
        activeStream.addTrack(audioTrack)
        await attachOrReplaceTrackOnPeers(audioTrack)
        syncLocalMediaControls()
        await refreshMediaDevices(false)
        updateMeetingStatus('Microphone enabled.')
        if (activeRecordingAllowed) startMeetingAudioTranscription()
      } catch (error) {
        updateMeetingStatus(`Could not turn on microphone (${error.message}). Check browser and Windows microphone permissions.`)
      }
      return
    }
    existingTrack.enabled = !existingTrack.enabled
    syncLocalMediaControls()
    updateMeetingStatus(existingTrack.enabled ? 'Microphone is on.' : 'Microphone is muted.')
  })

  document.querySelector('#toggle-camera')?.addEventListener('click', async () => {
    const existingTrack = activeStream?.getVideoTracks()[0]
    if (!existingTrack) {
      if (!navigator.mediaDevices?.getUserMedia) {
        updateMeetingStatus('Camera access requires a supported browser on HTTPS or localhost.')
        return
      }
      try {
        const savedCamId = localStorage.getItem('convo-camera-id')
        const videoStream = await navigator.mediaDevices.getUserMedia({ video: savedCamId ? { deviceId: { exact: savedCamId } } : true }).catch(() => navigator.mediaDevices.getUserMedia({ video: true }))
        const videoTrack = videoStream.getVideoTracks()[0]
        if (!activeStream) activeStream = new MediaStream()
        activeStream.addTrack(videoTrack)
        await attachOrReplaceTrackOnPeers(videoTrack)
        syncLocalMediaControls()
        await refreshMediaDevices(true)
        updateMeetingStatus('Camera enabled.')
      } catch (error) {
        updateMeetingStatus(`Could not turn on camera (${error.message}). Check browser and Windows camera permissions.`)
      }
      return
    }
    existingTrack.enabled = !existingTrack.enabled
    syncLocalMediaControls()
    updateMeetingStatus(existingTrack.enabled ? 'Camera is on.' : 'Camera is off.')
  })

  document.querySelector('#toggle-screen')?.addEventListener('click', async event => {
    const screenButton = event.currentTarget
    try {
      const screen = await navigator.mediaDevices.getDisplayMedia({ video: true })
      const video = document.querySelector('#local-video')
      const screenTrack = screen.getVideoTracks()[0]
      if (!activeStream) activeStream = new MediaStream()
      if (video) {
        video.srcObject = screen
        void video.play().catch(() => { })
      }
      document.querySelector('#video-fallback')?.classList.add('hidden')
      for (const [peerId, peer] of activePeerConnections.entries()) {
        const sender = peer.connection.getSenders().find(item => item.track?.kind === 'video')
        if (sender) {
          sender.replaceTrack(screenTrack).catch(error => updateMeetingStatus(`Screen sharing failed: ${error.message}`))
        } else {
          peer.connection.addTrack(screenTrack, screen)
          if (peer.connection.signalingState === 'stable') {
            const offer = await peer.connection.createOffer()
            await peer.connection.setLocalDescription(offer)
            activeSocket?.emit('signal', peerId, { description: peer.connection.localDescription })
          }
        }
      }
      screenButton.classList.add('active')
      screenTrack.addEventListener('ended', () => {
        if (activeStream && video) {
          video.srcObject = activeStream
          void video.play().catch(() => { })
        }
        const cameraTrack = activeStream?.getVideoTracks()[0]
        activePeerConnections.forEach(peer => {
          const sender = peer.connection.getSenders().find(item => item.track?.kind === 'video')
          if (sender) sender.replaceTrack(cameraTrack || null).catch(error => updateMeetingStatus(`Could not restore camera: ${error.message}`))
        })
        syncLocalMediaControls()
        screenButton.classList.remove('active')
      })
    } catch {
      // The browser cancels screen sharing without an application error.
    }
  })
  document.querySelector('#toggle-chat')?.addEventListener('click', () => document.querySelector('#meeting-sidebar')?.classList.toggle('closed'))
  document.querySelector('#transcription-consent')?.addEventListener('change', async event => {
    const checkbox = event.currentTarget
    checkbox.disabled = true
    try {
      const result = await requestJson(`${AI_API_URL}/meetings/${activeMeetingId}/consent`, {
        method: 'POST',
        body: JSON.stringify({ consent: checkbox.checked })
      })
      updateMeetingConsentStatus({ ...result, currentUserConsented: checkbox.checked })
    } catch (error) {
      checkbox.checked = !checkbox.checked
      updateMeetingStatus(`Could not update consent: ${error.message}`)
    } finally {
      checkbox.disabled = false
    }
  })
  document.querySelector('#open-intelligence')?.addEventListener('click', async () => {
    if (!activeMeetingId) {
      try {
        const meeting = await requestJson(`${AI_API_URL}/meetings/${encodeURIComponent(code)}/join`, { method: 'POST', body: JSON.stringify({}) })
        activeMeetingId = meeting._id
      } catch (error) {
        alert(error.message)
        return
      }
    }
    window.location.hash = `intelligence/${activeMeetingId}`
  })
  document.querySelectorAll('[data-panel]').forEach(button => button.addEventListener('click', () => {
    document.querySelectorAll('[data-panel]').forEach(tab => tab.classList.toggle('active', tab === button))
    document.querySelector('#chat-panel')?.classList.toggle('active', button.dataset.panel === 'chat')
    document.querySelector('#people-panel')?.classList.toggle('active', button.dataset.panel === 'people')
  }))
  document.querySelector('#chat-form')?.addEventListener('submit', event => {
    event.preventDefault()
    const input = document.querySelector('#chat-input')
    const message = input.value.trim()
    if (!message) return
    activeSocket?.emit('chat-message', message)
    addChatMessage(displayName, message, true)
    input.value = ''
  })
  document.querySelector('#leave-call')?.addEventListener('click', async () => {
    const meetingId = activeMeetingId
    await cleanupActiveMeeting()
    if (meetingId) requestJson(`${AI_API_URL}/meetings/${meetingId}/end`, { method: 'POST', body: '{}' }).catch(() => { })
    window.location.hash = 'dashboard'
  })
}

const addChatMessage = (sender, message, own) => {
  const messages = document.querySelector('#chat-messages')
  if (!messages) return
  const item = document.createElement('div')
  item.className = `chat-message${own ? ' own' : ''}`
  item.innerHTML = `<span class="chat-avatar">${initials(sender)}</span><div><strong>${escapeHtml(sender)}</strong><p>${escapeHtml(message)}</p></div>`
  messages.appendChild(item)
  messages.scrollTop = messages.scrollHeight
}

const renderIntelligence = async (meetingId) => {
  const user = storedUser()
  if (!user) { window.location.hash = ''; return }
  app.innerHTML = `
  <div class="app-shell intelligence-shell">
    <aside class="sidebar">
      <a class="brand" href="#dashboard"><span class="brand-mark">${icon('video')}</span><span>convo</span></a>
      <nav class="sidebar-nav"><a href="#dashboard">${icon('calendar')}<span>Meetings</span></a><a class="active" href="#intelligence">${icon('shield')}<span>AI assistance</span></a></nav>
      <button class="profile-chip" type="button" id="intelligence-profile"><span class="profile-avatar">${initials(user.name || user.username)}</span><span><strong>${escapeHtml(user.name || user.username)}</strong><small>@${escapeHtml(user.username)}</small></span><span class="profile-more">•••</span></button>
    </aside>
    <main class="dashboard intelligence-dashboard">
      <header class="dashboard-header"><div><p class="section-kicker">AI assistance</p><h1>Meeting follow-through</h1></div><div class="intelligence-header-actions"><select class="intelligence-meeting-select" id="intelligence-meeting-select" aria-label="Select meeting"></select><button class="text-button" type="button" id="intelligence-back">Back to dashboard</button></div></header>
      <div class="intelligence-layout">
        <nav class="intelligence-tabs" aria-label="AI assistance features">
          <button class="active" type="button" data-intelligence="memory" aria-label="Meeting Q&A">${icon('chat')}<span>Meeting Q&amp;A</span></button>
          <button type="button" data-intelligence="tasks" aria-label="Automatic task extraction">${icon('check')}<span>Task extraction</span></button>
          <button type="button" data-intelligence="gaps" aria-label="Knowledge gap detection">${icon('shield')}<span>Knowledge gaps</span></button>
          <button type="button" data-intelligence="recap" aria-label="Personalized meeting recaps">${icon('calendar')}<span>My recap</span></button>
        </nav>
        <section class="intelligence-content">
          <div class="intelligence-panel active" id="panel-memory">
            <div class="content-heading"><div><p class="section-kicker">Transcript-grounded answers</p><h2>Meeting Q&amp;A</h2></div></div>
            <form class="memory-search" id="memory-search">
              <input id="memory-query" placeholder="What did we decide about authentication?" />
              <select id="memory-scope" aria-label="Search scope"><option value="all">All my meetings</option><option value="current">This meeting</option></select>
              <button class="button button-primary" type="submit">${icon('arrow')} Ask</button>
            </form>
            <div class="retention-banner" id="retention-banner"><span>Loading transcript retention status…</span><button class="text-button hidden" type="button" id="delete-transcripts">Delete transcripts</button></div>
            <div class="memory-answer" id="memory-answer"><p>Ask a question to search transcripts from meetings you can access. Answers include supporting excerpts.</p></div>
            <form class="transcript-form" id="transcript-form">
              <label for="transcript-text">Add a transcript</label>
              <textarea id="transcript-text" rows="5" placeholder="Speaker: Paste transcript text or timestamped meeting notes (e.g. 01:05 Maya: ...)"></textarea>
              <label class="consent-row"><input type="checkbox" id="transcript-consent" /> I confirm participants consent to transcript storage</label>
              <button class="button button-secondary" type="submit">Store transcript</button>
            </form>
          </div>
          <div class="intelligence-panel" id="panel-tasks">
            <div class="content-heading"><div><p class="section-kicker">Assignee, deadline, priority, and status</p><h2>Automatic task extraction</h2></div><button class="button button-primary" type="button" id="analyze-meeting">Analyze transcript</button></div>
            <p class="panel-status" id="tasks-status" role="status"></p>
            <div class="task-columns" id="task-columns"><article><h3>Pending</h3><div data-task-status="pending"></div></article><article><h3>In progress</h3><div data-task-status="in-progress"></div></article><article><h3>Completed</h3><div data-task-status="completed"></div></article><article><h3>Overdue</h3><div data-task-status="overdue"></div></article></div>
          </div>
          <div class="intelligence-panel" id="panel-gaps">
            <div class="content-heading"><div><p class="section-kicker">Unanswered questions and unresolved decisions</p><h2>Knowledge gap detection</h2></div></div>
            <div class="gap-list" id="gap-list"><p>Analyze a transcript to find unresolved points.</p></div>
          </div>
          <div class="intelligence-panel" id="panel-recap">
            <div class="content-heading"><div><p class="section-kicker">Personalized for @${escapeHtml(user.username)}</p><h2>My personalized recap</h2></div><button class="button button-primary" type="button" id="generate-recap">Generate recap</button></div>
            <div class="recap-controls">
              <div class="google-connect-bar">
                <div id="recap-google-status"><strong>Checking Google account connection…</strong></div>
                <div class="google-connect-actions">
                  <button class="button button-primary" type="button" id="recap-google-connect">Connect Google account</button>
                  <button class="text-button hidden" type="button" id="recap-google-disconnect">Disconnect</button>
                </div>
              </div>
              <div class="recap-options">
                <div class="recap-doc-actions">
                  <button class="text-button" type="button" id="copy-recap-doc">Copy summary</button>
                  <button class="text-button" type="button" id="download-recap-doc">Download .txt</button>
                  <a class="text-button hidden" id="recap-mailto-link" href="#">Open in mail app</a>
                </div>
              </div>
            </div>
            <div class="recap-card" id="recap-card"><p>Generate a personalized recap to extract your tasks, deadlines, knowledge gaps, unanswered questions, and documented summary.</p></div>
            <section class="recap-recipients-card hidden" id="recap-recipients-section" aria-label="Select recipients">
              <div>
                <p class="section-kicker">After recap is generated</p>
                <h3>Select recipients</h3>
              </div>
              <div class="recap-recipients-list">
                <div class="recipient-row">
                  <label><input type="checkbox" checked disabled /> ${escapeHtml(user.name || user.username)} <small>(@${escapeHtml(user.username)} · You — automatically included)</small></label>
                  <input class="recipient-self-input" id="recap-email" type="email" value="${escapeHtml(user.googleEmail || user.email || (/@/.test(user.username || '') ? user.username : ''))}" placeholder="Your email (e.g. you@example.com)" aria-label="Your account email for recap delivery" />
                </div>
                <div class="recap-recipients-list" id="recap-other-recipients"></div>
              </div>
              <div class="recap-send-row">
                <p class="panel-status" id="recap-email-status" role="status"></p>
                <button class="button button-primary" type="button" id="send-recap-email">Send email</button>
              </div>
            </section>
          </div>
        </section>
      </div>
    </main>
  </div>`

  document.querySelector('#intelligence-back')?.addEventListener('click', () => { window.location.hash = 'dashboard' })
  document.querySelector('#intelligence-profile')?.addEventListener('click', () => { if (confirm('Log out of Convo?')) { clearStoredUser(); window.location.hash = '' } })
  document.querySelectorAll('[data-intelligence]').forEach(tab => tab.addEventListener('click', () => {
    document.querySelectorAll('[data-intelligence]').forEach(item => item.classList.toggle('active', item === tab))
    document.querySelectorAll('.intelligence-panel').forEach(panel => panel.classList.remove('active'))
    document.querySelector(`#panel-${tab.dataset.intelligence}`)?.classList.add('active')
  }))

  const loadMeetingSwitcher = async () => {
    const select = document.querySelector('#intelligence-meeting-select')
    if (!select) return
    try {
      const meetings = await requestJson(`${AI_API_URL}/meetings`)
      select.innerHTML = meetings.map(item => `<option value="${item._id}" ${item._id === meetingId ? 'selected' : ''}>${escapeHtml(item.title || 'Untitled meeting')} (${escapeHtml(item.meetingCode || '')})</option>`).join('')
      select.addEventListener('change', () => {
        if (select.value) window.location.hash = `intelligence/${select.value}`
      })
    } catch {
      select.classList.add('hidden')
    }
  }

  const loadTranscriptMeta = async () => {
    const banner = document.querySelector('#retention-banner span')
    const delBtn = document.querySelector('#delete-transcripts')
    try {
      const data = await requestJson(`${AI_API_URL}/meetings/${meetingId}/transcripts`)
      if (banner) {
        banner.textContent = `${data.segments?.length || 0} stored segment(s) · ${data.retentionPolicy?.note || 'No retention policy configured.'}`
      }
      if (delBtn) delBtn.classList.toggle('hidden', !(data.segments?.length || data.transcripts?.length))
    } catch (error) {
      if (banner) banner.textContent = error.message
    }
  }

  document.querySelector('#delete-transcripts')?.addEventListener('click', async () => {
    if (!confirm('Delete all transcripts and segments stored for this meeting?')) return
    try {
      await requestJson(`${AI_API_URL}/meetings/${meetingId}/transcripts`, { method: 'DELETE' })
      document.querySelector('#memory-answer').innerHTML = '<p>Meeting transcripts deleted.</p>'
      await loadTranscriptMeta()
    } catch (error) {
      alert(error.message)
    }
  })

  document.querySelector('#memory-search')?.addEventListener('submit', async event => {
    event.preventDefault()
    const query = document.querySelector('#memory-query').value.trim()
    const scope = document.querySelector('#memory-scope')?.value || 'all'
    if (!query) return
    const answer = document.querySelector('#memory-answer')
    answer.innerHTML = '<p>Searching authorized transcripts…</p>'
    try {
      const result = await requestJson(`${AI_API_URL}/meetings/${meetingId}/ask`, { method: 'POST', body: JSON.stringify({ query, scope }) })
      answer.innerHTML = `<div class="answer-card"><strong>Answer</strong><p>${escapeHtml(result.answer)}</p></div>${result.excerpts.map((item, index) => `<article class="excerpt-card"><div><strong>${escapeHtml(item.speakerName || 'Participant')}</strong><span>${formatTimestamp(item.startMs || 0)}</span></div><p>${escapeHtml(item.text)}</p><small>Reference ${index + 1}</small></article>`).join('')}`
    } catch (error) { answer.innerHTML = `<p>${escapeHtml(error.message)}</p>` }
  })

  const parseTranscriptInput = (rawText) => {
    const lines = rawText.split(/\r?\n/).map(line => line.trim()).filter(Boolean)
    const segments = []
    for (const line of lines) {
      const match = line.match(/^(?:\[?(\d{1,2}):(\d{2})\]?\s+)?([A-Za-z][A-Za-z0-9 ._-]{0,40}):\s+(.+)$/)
      if (match) {
        const mins = Number(match[1] || 0)
        const secs = Number(match[2] || 0)
        segments.push({
          speakerName: match[3].trim(),
          text: match[4].trim(),
          startMs: (mins * 60 + secs) * 1000,
          endMs: (mins * 60 + secs + 5) * 1000
        })
      }
    }
    return segments.length ? segments : null
  }

  document.querySelector('#transcript-form')?.addEventListener('submit', async event => {
    event.preventDefault()
    const text = document.querySelector('#transcript-text').value.trim()
    const consent = document.querySelector('#transcript-consent').checked
    const answer = document.querySelector('#memory-answer')
    if (!text) return
    if (!consent) {
      answer.innerHTML = '<p>Confirm participant consent before storing a transcript.</p>'
      return
    }
    answer.innerHTML = '<p>Storing transcript and indexing segments…</p>'
    try {
      const parsedSegments = parseTranscriptInput(text)
      const saved = await requestJson(`${AI_API_URL}/meetings/${meetingId}/transcripts`, { method: 'POST', body: JSON.stringify(parsedSegments ? { segments: parsedSegments, consent, language: 'en' } : { text, consent, language: 'en' }) })
      answer.innerHTML = `<p>Stored ${saved.segments?.length || 1} transcript segment(s). You can now ask questions, analyze tasks/gaps, or generate a recap.</p>`
      document.querySelector('#transcript-text').value = ''
      await loadTranscriptMeta()
    } catch (error) { answer.innerHTML = `<p>${escapeHtml(error.message)}</p>` }
  })

  const loadTasks = async () => {
    try {
      const tasks = await requestJson(`${AI_API_URL}/meetings/${meetingId}/tasks`)
      document.querySelectorAll('[data-task-status]').forEach(container => container.innerHTML = '')
      tasks.forEach(task => {
        const status = ['pending', 'in-progress', 'completed', 'overdue'].includes(task.status) ? task.status : 'pending'
        const container = document.querySelector(`[data-task-status="${status}"]`)
        if (!container) return
        const dateValue = task.deadline ? new Date(task.deadline).toISOString().slice(0, 10) : ''
        const priority = task.priority || 'uncertain'
        container.insertAdjacentHTML('beforeend', `
          <article class="task-card" data-task-card="${task._id}">
            ${status === 'overdue' ? '<span class="task-overdue-badge">Overdue</span>' : ''}
            <input type="text" data-task-field="title" value="${escapeHtml(task.title)}" aria-label="Task title" />
            <input type="text" data-task-field="assigneeName" value="${escapeHtml(task.assigneeName || '')}" placeholder="Unassigned" aria-label="Assignee" />
            <input type="date" data-task-field="deadline" value="${escapeHtml(dateValue)}" aria-label="Deadline" />
            <select data-task-field="priority" aria-label="Priority">
              <option value="uncertain" ${priority === 'uncertain' ? 'selected' : ''}>Priority: Uncertain</option>
              <option value="low" ${priority === 'low' ? 'selected' : ''}>Priority: Low</option>
              <option value="medium" ${priority === 'medium' ? 'selected' : ''}>Priority: Medium</option>
              <option value="high" ${priority === 'high' ? 'selected' : ''}>Priority: High</option>
            </select>
            <select data-task-field="status" aria-label="Update task status">
              <option value="pending" ${status === 'pending' ? 'selected' : ''}>Pending</option>
              <option value="in-progress" ${status === 'in-progress' ? 'selected' : ''}>In progress</option>
              <option value="completed" ${status === 'completed' ? 'selected' : ''}>Completed</option>
              <option value="overdue" ${status === 'overdue' ? 'selected' : ''}>Overdue</option>
            </select>
            ${task.sourceExcerpt ? `<small>Source (${formatTimestamp(task.startMs || 0)}): ${escapeHtml(task.sourceExcerpt.slice(0, 90))}</small>` : ''}
            <div class="task-card-actions">
              <small>${task.needsConfirmation ? 'Needs confirmation' : 'Reviewed'}</small>
              <button type="button" class="task-save-btn" data-save-task="${task._id}">Save</button>
            </div>
          </article>
        `)
      })
      document.querySelectorAll('[data-save-task]').forEach(button => button.addEventListener('click', async () => {
        const card = document.querySelector(`[data-task-card="${button.dataset.saveTask}"]`)
        const statusEl = document.querySelector('#tasks-status')
        if (!card) return
        button.disabled = true
        try {
          const payload = {
            title: card.querySelector('[data-task-field="title"]').value.trim(),
            assigneeName: card.querySelector('[data-task-field="assigneeName"]').value.trim(),
            deadline: card.querySelector('[data-task-field="deadline"]').value || null,
            priority: card.querySelector('[data-task-field="priority"]').value,
            status: card.querySelector('[data-task-field="status"]').value,
            approved: true
          }
          await requestJson(`${AI_API_URL}/tasks/${button.dataset.saveTask}`, { method: 'PATCH', body: JSON.stringify(payload) })
          if (statusEl) statusEl.textContent = 'Task updated.'
          loadTasks()
        } catch (error) {
          if (statusEl) statusEl.textContent = error.message
        } finally {
          button.disabled = false
        }
      }))
    } catch (error) {
      document.querySelector('#task-columns').innerHTML = `<p>${escapeHtml(error.message)}</p>`
    }
  }
  document.querySelector('#analyze-meeting')?.addEventListener('click', async () => {
    const button = document.querySelector('#analyze-meeting')
    const statusEl = document.querySelector('#tasks-status')
    button.disabled = true
    if (statusEl) statusEl.textContent = 'Analyzing transcript for tasks, decisions, and knowledge gaps…'
    try {
      const result = await requestJson(`${AI_API_URL}/meetings/${meetingId}/analyze`, { method: 'POST', body: '{}' })
      if (statusEl) {
        statusEl.textContent = `Extracted ${result.tasks?.length || 0} task(s), ${result.gaps?.length || 0} knowledge gap(s), and ${result.decisions?.length || 0} decision(s) via ${result.extractedBy || 'heuristic'}.`
      }
      await Promise.all([loadTasks(), loadGaps()])
    } catch (error) {
      if (statusEl) statusEl.textContent = error.message
    } finally { button.disabled = false }
  })

  const loadGaps = async () => {
    try {
      const gaps = await requestJson(`${AI_API_URL}/meetings/${meetingId}/gaps`)
      const list = document.querySelector('#gap-list')
      if (!gaps.length) { list.innerHTML = '<p>No knowledge gaps have been extracted yet.</p>'; return }
      list.innerHTML = gaps.map(gap => `<article class="gap-card"><div><strong>${escapeHtml(gap.topic)}</strong><span>${escapeHtml(gap.type || 'gap')} · ${escapeHtml(gap.status)}</span></div><p>${escapeHtml(gap.originalQuestion || gap.sourceExcerpt || gap.suggestedFollowUp || '')}</p>${gap.sourceExcerpt ? `<small>Source (${formatTimestamp(gap.startMs || 0)}): ${escapeHtml(gap.sourceExcerpt)}</small>` : `<small>${escapeHtml(gap.suggestedFollowUp || '')}</small>`}<button type="button" data-gap-id="${gap._id}" data-gap-status="${gap.status === 'resolved' ? 'open' : 'resolved'}">${gap.status === 'resolved' ? 'Reopen' : 'Mark resolved'}</button></article>`).join('')
      list.querySelectorAll('[data-gap-id]').forEach(button => button.addEventListener('click', async () => {
        await requestJson(`${AI_API_URL}/gaps/${button.dataset.gapId}`, { method: 'PATCH', body: JSON.stringify({ status: button.dataset.gapStatus }) })
        loadGaps()
      }))
    } catch (error) { document.querySelector('#gap-list').innerHTML = `<p>${escapeHtml(error.message)}</p>` }
  }

  let latestRecap = null

  const renderRecapRecipients = (recap) => {
    const section = document.querySelector('#recap-recipients-section')
    const othersEl = document.querySelector('#recap-other-recipients')
    const emailInput = document.querySelector('#recap-email')
    if (!section || !othersEl) return
    section.classList.remove('hidden')
    const selfEmail = recap?.recipients?.self?.email || recap?.googleEmail || recap?.accountEmail || ''
    if (emailInput && !emailInput.value.trim() && selfEmail) {
      emailInput.value = selfEmail
    }
    const others = Array.isArray(recap?.recipients?.others) ? recap.recipients.others : []
    if (!others.length) {
      othersEl.innerHTML = '<small>No other participants joined this meeting.</small>'
      return
    }
    othersEl.innerHTML = others.map(person => `
      <div class="recipient-row">
        <label>
          <input type="checkbox" data-recipient-checkbox data-user-id="${escapeHtml(person.userId || '')}" value="${escapeHtml(person.email || '')}" ${person.email ? '' : 'disabled'} />
          ${escapeHtml(person.displayName || person.username || 'Participant')}
          <small>@${escapeHtml(person.username || '')}</small>
        </label>
        <small>${person.email ? escapeHtml(person.email) : 'No email linked on account'}</small>
      </div>
    `).join('')
  }

  const getSelectedRecipientsPayload = () => {
    const recipientEmail = document.querySelector('#recap-email')?.value.trim() || ''
    const checked = [...document.querySelectorAll('[data-recipient-checkbox]:checked')]
    const selectedParticipantIds = checked.map(box => box.dataset.userId).filter(Boolean)
    const selectedParticipantEmails = checked.map(box => box.value).filter(Boolean)
    return { recipientEmail, selectedParticipantIds, selectedParticipantEmails }
  }

  const updateRecapMailActions = (recap) => {
    const mailtoLink = document.querySelector('#recap-mailto-link')
    const { recipientEmail, selectedParticipantEmails } = getSelectedRecipientsPayload()
    const toList = [recipientEmail || recap?.accountEmail || '', ...selectedParticipantEmails].filter(Boolean)
    if (mailtoLink && recap?.documentedSummary) {
      const subject = encodeURIComponent(`Convo Meeting Recap (${user.name || user.username})`)
      const body = encodeURIComponent(recap.documentedSummary.slice(0, 1800))
      mailtoLink.href = `mailto:${encodeURIComponent(toList.join(','))}?subject=${subject}&body=${body}`
      mailtoLink.classList.remove('hidden')
    }
  }

  const renderRecapCard = (recap) => {
    latestRecap = recap
    const card = document.querySelector('#recap-card')
    if (!card) return
    const tasks = Array.isArray(recap.tasks) ? recap.tasks : []
    const gaps = Array.isArray(recap.knowledgeGaps) ? recap.knowledgeGaps : []
    const questions = Array.isArray(recap.unansweredQuestions) ? recap.unansweredQuestions : []
    const formatRecapDate = (value) => {
      if (!value) return 'No deadline identified'
      const parsed = new Date(value)
      return Number.isNaN(parsed.getTime()) ? 'No deadline identified' : parsed.toLocaleDateString()
    }
    card.innerHTML = `
      <strong>${escapeHtml(recap.summary)}</strong>
      <h3>My tasks &amp; deadlines (${tasks.length})</h3>
      ${tasks.length
        ? `<ul>${tasks.map(task => `<li><strong>${escapeHtml(task.title)}</strong> — Assignee: ${escapeHtml(task.assigneeName || 'Unassigned')} · Status: ${escapeHtml(task.status || 'pending')} · Priority: ${escapeHtml(task.priority || 'uncertain')} · Deadline: ${escapeHtml(formatRecapDate(task.deadline))}</li>`).join('')}</ul>`
        : '<p>No tasks matched your account yet.</p>'}
      <h3>Knowledge gaps (${gaps.length})</h3>
      ${gaps.length
        ? `<ul>${gaps.map(gap => `<li><strong>[${escapeHtml(gap.type || 'gap')} · ${escapeHtml(gap.status || 'open')}]</strong> ${escapeHtml(gap.topic)}${gap.suggestedFollowUp ? ` — ${escapeHtml(gap.suggestedFollowUp)}` : ''}</li>`).join('')}</ul>`
        : '<p>No knowledge gaps recorded.</p>'}
      <h3>Unanswered questions (${questions.length})</h3>
      ${questions.length
        ? `<ul>${questions.map(item => `<li><strong>[${escapeHtml(item.status || 'open')}]</strong> ${escapeHtml(item.question || item.topic)}${item.sourceExcerpt ? ` <em>(${escapeHtml(item.sourceExcerpt)})</em>` : ''}</li>`).join('')}</ul>`
        : '<p>No unanswered questions recorded.</p>'}
      ${recap.decisions?.length ? `<h3>Decisions</h3><ul>${recap.decisions.map(item => `<li>${escapeHtml(item)}</li>`).join('')}</ul>` : ''}
      ${recap.relevantExcerpts?.length ? `<h3>Relevant excerpts</h3>${recap.relevantExcerpts.map(item => `<blockquote><strong>${escapeHtml(item.speakerName || 'Participant')}</strong> (${formatTimestamp(item.startMs || 0)}): ${escapeHtml(item.text)}</blockquote>`).join('')}` : ''}
      ${recap.documentedSummary ? `<details><summary>View full documented summary</summary><pre class="recap-doc-pre">${escapeHtml(recap.documentedSummary)}</pre></details>` : ''}
    `
    renderRecapRecipients(recap)
    updateRecapMailActions(recap)
  }

  const loadExistingRecap = async () => {
    try {
      const recap = await requestJson(`${AI_API_URL}/meetings/${meetingId}/recaps/me`)
      renderRecapCard(recap)
      const emailStatus = document.querySelector('#recap-email-status')
      if (emailStatus && recap.lastEmailedAt && recap.lastEmailedTo) {
        emailStatus.textContent = `Last emailed to ${recap.lastEmailedTo} on ${new Date(recap.lastEmailedAt).toLocaleString()}.`
      }
    } catch {
      // No saved recap yet; keep the prompt card.
    }
  }

  const sendRecapByEmail=async()=>{
    const statusEl=document.querySelector('#recap-email-status')
    const sendBtn=document.querySelector('#send-recap-email')
    if(!latestRecap){
      if(statusEl) statusEl.textContent='Generate your recap first before sending by email.'
      return
    }
    const { recipientEmail, selectedParticipantIds, selectedParticipantEmails } = getSelectedRecipientsPayload()
    if(sendBtn) sendBtn.disabled=true
    if(statusEl) statusEl.textContent='Sending documented summary via email…'
    try{
      const result=await requestJson(`${AI_API_URL}/meetings/${meetingId}/recaps/email`,{
        method:'POST',
        body:JSON.stringify({recipientEmail, selectedParticipantIds, selectedParticipantEmails})
      })
      if(recipientEmail && user.email!==recipientEmail){
        saveStoredUser({...user,email:recipientEmail})
      }
      if(result.recap) renderRecapCard(result.recap)
      const viaLabel = result.provider === 'gmail-api' ? 'your connected Gmail account' : 'Nodemailer (SMTP)'
      if(statusEl) statusEl.textContent=`Documented recap emailed to ${result.to} via ${viaLabel}.`
    }catch(error){
      if(statusEl) statusEl.textContent=`Email not sent: ${error.message}`
      updateRecapMailActions(latestRecap)
    }finally{
      if(sendBtn) sendBtn.disabled=false
    }
  }

  document.querySelector('#send-recap-email')?.addEventListener('click', sendRecapByEmail)
  document.querySelector('#recap-other-recipients')?.addEventListener('change',()=>{ if(latestRecap) updateRecapMailActions(latestRecap) })
  document.querySelector('#recap-email')?.addEventListener('input',()=>{ if(latestRecap) updateRecapMailActions(latestRecap) })

  document.querySelector('#copy-recap-doc')?.addEventListener('click', async event => {
    const statusEl = document.querySelector('#recap-email-status')
    if (!latestRecap?.documentedSummary) {
      if (statusEl) statusEl.textContent = 'Generate your recap first.'
      return
    }
    await navigator.clipboard.writeText(latestRecap.documentedSummary)
    const btn = event.currentTarget
    btn.textContent = 'Copied!'
    setTimeout(() => { btn.textContent = 'Copy summary' }, 1500)
  })

  document.querySelector('#download-recap-doc')?.addEventListener('click', () => {
    const statusEl = document.querySelector('#recap-email-status')
    if (!latestRecap?.documentedSummary) {
      if (statusEl) statusEl.textContent = 'Generate your recap first.'
      return
    }
    const blob = new Blob([latestRecap.documentedSummary], { type: 'text/plain;charset=utf-8' })
    const url = URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.href = url
    link.download = `meeting-recap-${user.username || 'summary'}.txt`
    link.click()
    URL.revokeObjectURL(url)
  })

  document.querySelector('#generate-recap')?.addEventListener('click',async()=>{
    const card=document.querySelector('#recap-card')
    const emailStatus=document.querySelector('#recap-email-status')
    card.innerHTML='<p>Generating personalized recap, tasks, and knowledge gaps…</p>'
    if(emailStatus) emailStatus.textContent=''
    try{
      const recap=await requestJson(`${AI_API_URL}/meetings/${meetingId}/recaps`,{
        method:'POST',
        body:JSON.stringify({})
      })
      renderRecapCard(recap)
      await Promise.all([loadTasks(),loadGaps()])
    } catch (error) { card.innerHTML = `<p>${escapeHtml(error.message)}</p>` }
  })

  const intelOauthNotice = consumeGoogleCallbackNotice()
  if (intelOauthNotice) {
    document.querySelectorAll('[data-intelligence]').forEach(item => item.classList.toggle('active', item.dataset.intelligence === 'recap'))
    document.querySelectorAll('.intelligence-panel').forEach(panel => panel.classList.remove('active'))
    document.querySelector('#panel-recap')?.classList.add('active')
    const emailStatus = document.querySelector('#recap-email-status')
    if (emailStatus) emailStatus.textContent = intelOauthNotice
  }
  void bindGoogleAccountControls({
    statusEl: document.querySelector('#recap-google-status'),
    connectBtn: document.querySelector('#recap-google-connect'),
    disconnectBtn: document.querySelector('#recap-google-disconnect'),
    returnHash: `intelligence/${meetingId}`,
    onStatus: (info) => {
      const emailInput = document.querySelector('#recap-email')
      if (emailInput && !emailInput.value.trim() && (info.googleEmail || info.accountEmail)) {
        emailInput.value = info.googleEmail || info.accountEmail
      }
    }
  })

  loadMeetingSwitcher()
  loadTranscriptMeta()
  loadTasks()
  loadGaps()
  loadExistingRecap()
}

const route = () => {
  const hash = window.location.hash.replace(/^#/, '')
  if (mediaRequestPromise && !activeSocket && !activeStream && !activeAudioRecorder) activeMeetingSessionId++
  if (activeSocket || activeStream || activeAudioRecorder) {
    activeMeetingSessionId++
    void cleanupActiveMeeting().then(route)
    return
  }
  if (hash.startsWith('meeting/')) renderMeeting(hash.slice('meeting/'.length))
  else if (hash.startsWith('intelligence/')) renderIntelligence(hash.slice('intelligence/'.length))
  else if (hash === 'intelligence') {
    requestJson(`${AI_API_URL}/meetings`).then(meetings => {
      if (meetings[0]) window.location.hash = `intelligence/${meetings[0]._id}`
      else {
        app.innerHTML = '<div class="intelligence-empty"><div class="empty-card"><p class="section-kicker">AI assistance</p><h1>No authorized meetings</h1><p>Start or join a meeting to extract tasks, find knowledge gaps, generate recaps, and ask transcript-grounded questions.</p><a class="button button-primary" href="#dashboard">Open dashboard</a></div></div>'
      }
    }).catch(() => { window.location.hash = 'dashboard' })
  }
  else if (hash === 'dashboard/new') renderDashboard(true)
  else if (hash === 'dashboard') renderDashboard()
  else renderLanding()
}

window.addEventListener('hashchange', route)
route()
