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
  <dialog id="auth-dialog"><button class="dialog-close" type="button" aria-label="Close">×</button><div class="dialog-head"><span class="brand-mark">${icon('video')}</span><p class="dialog-kicker">Welcome to convo</p><h2 id="dialog-title">Create your account</h2></div><div class="auth-tabs" role="tablist"><button type="button" class="active" data-auth-tab="register">Sign up</button><button type="button" data-auth-tab="login">Log in</button></div><form id="auth-form"><div class="name-field"><label for="name">Full name</label><input id="name" name="name" autocomplete="name" placeholder="Alex Morgan" /></div><label for="username">Username</label><input id="username" name="username" autocomplete="username" placeholder="alex" required /><label for="password">Password</label><input id="password" name="password" type="password" autocomplete="current-password" placeholder="At least 6 characters" required minlength="6" /><p class="form-status" id="form-status" role="status"></p><button class="button button-primary form-submit" type="submit">Create account ${icon('arrow')}</button></form></dialog>`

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
  const setMode = (mode) => {
    authMode = mode
    document.querySelector('#dialog-title').textContent = mode === 'register' ? 'Create your account' : 'Welcome back'
    document.querySelector('.name-field').classList.toggle('hidden', mode === 'login')
    document.querySelector('#name').required = mode === 'register'
    document.querySelector('.form-submit').innerHTML = mode === 'register' ? `Create account ${icon('arrow')}` : `Log in ${icon('arrow')}`
    document.querySelectorAll('[data-auth-tab]').forEach(tab => tab.classList.toggle('active', tab.dataset.authTab === mode))
  }
  const openAuth = (mode) => { setMode(mode); dialog.showModal() }
  document.querySelector('#login-button')?.addEventListener('click', () => openAuth('login'))
  document.querySelector('#signup-button')?.addEventListener('click', () => openAuth('register'))
  document.querySelector('#open-auth')?.addEventListener('click', () => openAuth('login'))
  document.querySelector('.dialog-close')?.addEventListener('click', () => dialog.close())
  dialog.addEventListener('click', event => { if (event.target === dialog) dialog.close() })
  document.querySelectorAll('[data-auth-tab]').forEach(tab => tab.addEventListener('click', () => setMode(tab.dataset.authTab)))

  authForm.addEventListener('submit', async event => {
    event.preventDefault()
    const data = new FormData(authForm)
    const payload = { name: String(data.get('name') ?? ''), username: String(data.get('username') ?? '').trim(), password: String(data.get('password') ?? '') }
    const status = document.querySelector('#form-status')
    const submit = authForm.querySelector('.form-submit')
    submit.disabled = true
    status.textContent = 'Please wait…'
    try {
      const response = await fetch(`${API_URL}/${authMode}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload) })
      const result = await response.json()
      if (!response.ok) throw new Error(result.message || 'Unable to continue')
      if (authMode === 'login') {
        saveStoredUser({ token: result.token, name: result.name, username: result.username })
        window.location.hash = 'dashboard'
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
    const code = makeCode()
    window.location.hash = `meeting/${code}`
  })
  document.querySelector('#join-form')?.addEventListener('submit', event => {
    event.preventDefault()
    const input = document.querySelector('#meeting-code')
    const code = input.value.trim().replace(/^.*\/meeting\//, '').replace(/^.*#meeting\//, '')
    if (code) window.location.hash = `meeting/${encodeURIComponent(code)}`
  })
}

const renderDashboard = () => {
  const user = storedUser()
  if (!user) { window.location.hash = ''; return }
  app.innerHTML = `
  <div class="app-shell">
    <aside class="sidebar">
      <a class="brand" href="#dashboard"><span class="brand-mark">${icon('video')}</span><span>convo</span></a>
      <nav class="sidebar-nav"><a class="active" href="#dashboard">${icon('calendar')}<span>Meetings</span></a><button type="button" id="nav-new">${icon('video')}<span>New meeting</span></button><a href="#intelligence">${icon('shield')}<span>AI assistance</span></a></nav>
      <button class="profile-chip" type="button" id="profile-menu"><span class="profile-avatar">${initials(user.name || user.username)}</span><span><strong>${user.name || user.username}</strong><small>@${user.username}</small></span><span class="profile-more">•••</span></button>
    </aside>
    <main class="dashboard">
      <header class="dashboard-header"><div><p class="section-kicker">Your workspace</p><h1>Good ${new Date().getHours() < 12 ? 'morning' : new Date().getHours() < 18 ? 'afternoon' : 'evening'}, ${user.name?.split(' ')[0] || user.username}</h1></div><button class="palette-toggle" type="button" id="dashboard-palette">${icon(localStorage.getItem('convo-palette') === 'forest' ? 'moon' : 'sun')}<span class="toggle-dot"></span></button></header>
      <section class="action-cards">
        <article class="action-card start-card"><span class="action-icon">${icon('video')}</span><div><p>Instant meeting</p><h2>Start a new room</h2></div><button type="button" id="dashboard-start">${icon('arrow')}</button></article>
        <form class="action-card join-card" id="dashboard-join"><span class="action-icon">${icon('link')}</span><div><label for="dashboard-code">Join with a code</label><input id="dashboard-code" placeholder="Enter meeting code" /></div><button type="submit">${icon('arrow')}</button></form>
      </section>
      <section class="meeting-section"><div class="section-heading"><div><p class="section-kicker">Recent</p><h2>Your meetings</h2></div><button type="button" class="text-button" id="schedule-button">Schedule meeting</button></div>
        <div class="meeting-list" id="meeting-list"><article class="meeting-empty"><p>Loading your meetings…</p></article></div>
      </section>
    </main>
  </div>`

  document.querySelector('#dashboard-palette')?.addEventListener('click', () => {
    if (document.documentElement.dataset.palette === 'forest') delete document.documentElement.dataset.palette
    else document.documentElement.dataset.palette = 'forest'
    localStorage.setItem('convo-palette', document.documentElement.dataset.palette === 'forest' ? 'forest' : 'sand')
    renderDashboard()
  })
  const startMeeting = async () => {
    try {
      const meeting = await requestJson(`${AI_API_URL}/meetings`, {method:'POST',body:JSON.stringify({title:'New meeting',hourlyRate:0})})
      window.location.hash = `meeting/${meeting.meetingCode}`
    } catch (error) {
      alert(error.message)
    }
  }
  document.querySelector('#dashboard-start')?.addEventListener('click', startMeeting)
  document.querySelector('#nav-new')?.addEventListener('click', startMeeting)
  document.querySelector('#dashboard-join')?.addEventListener('submit', event => {
    event.preventDefault()
    const code = document.querySelector('#dashboard-code').value.trim()
    if (code) window.location.hash = `meeting/${encodeURIComponent(code)}`
  })
  document.querySelector('#profile-menu')?.addEventListener('click', () => {
    if (confirm('Log out of Convo?')) { clearStoredUser(); window.location.hash = '' }
  })
  document.querySelector('#schedule-button')?.addEventListener('click', startMeeting)

  const loadMeetings = async () => {
    const list=document.querySelector('#meeting-list')
    try{
      const meetings=await requestJson(`${AI_API_URL}/meetings`)
      if(!meetings.length){
        list.innerHTML='<article class="meeting-empty"><div><strong>No meetings yet</strong><p>Start a new room to create your first meeting.</p></div><button class="button button-primary" type="button" id="empty-start">Start meeting</button></article>'
        document.querySelector('#empty-start')?.addEventListener('click',startMeeting)
        return
      }
      list.innerHTML=meetings.map(meeting=>{
        const date=new Date(meeting.startedAt)
        return `<article><div class="meeting-date"><strong>${String(date.getDate()).padStart(2,'0')}</strong><span>${new Intl.DateTimeFormat('en',{month:'short'}).format(date)}</span></div><div class="meeting-info"><span class="meeting-status"><i></i>${meeting.endedAt?'Completed':'Active room'}</span><h3>${escapeHtml(meeting.title||'Untitled meeting')}</h3><p>${date.toLocaleTimeString([],{hour:'2-digit',minute:'2-digit'})} · ${meeting.participants?.length||0} participant${meeting.participants?.length===1?'':'s'} · ${meeting.meetingCode}</p></div><div class="meeting-members"><span>${initials(meeting.title||'Meeting')}</span></div><button class="button button-primary" type="button" data-meeting-code="${meeting.meetingCode}">Open</button></article>`
      }).join('')
      list.querySelectorAll('[data-meeting-code]').forEach(button=>button.addEventListener('click',()=>{window.location.hash=`meeting/${button.dataset.meetingCode}`}))
    }catch(error){
      list.innerHTML=`<article class="meeting-empty"><div><strong>Meetings unavailable</strong><p>${escapeHtml(error.message)}</p></div></article>`
    }
  }
  loadMeetings()
}

let activeSocket = null
let activeStream = null
let mediaRequestPromise = null
let mediaRequestSessionId = null
let activeMeetingId = null
let activeIceServers = [{urls:['stun:stun.l.google.com:19302']}]
let activePeerConnections = new Map()
let activeAudioRecorder = null
let activeRecorderTimer = null
let activeRecordingAllowed = false
let activeMeetingStartedAt = 0
let activeDurationTimer = null
let activeNetworkTimer = null
let transcriptUploadQueue = Promise.resolve()
let activeMeetingSessionId = 0

const updateMeetingConsentStatus = (status) => {
  const consent=status.currentUserConsented
  if(typeof consent==='boolean'){
    const checkbox=document.querySelector('#transcription-consent')
    if(checkbox) checkbox.checked=consent
  }
  activeRecordingAllowed=Boolean(status.recordingConsent)
  const count=`${status.consentedCount||0}/${status.participantCount||0} participants consented`
  const message=activeRecordingAllowed
    ? `All participants consented. Your microphone is being transcribed; only transcript text is saved.`
    : `Transcription is off until everyone consents (${count}).`
  const state=document.querySelector('#transcription-status')
  if(state) state.textContent=message
  if(activeRecordingAllowed) startMeetingAudioTranscription()
  else stopMeetingAudioTranscription(true)
}

const requestMeetingMedia = (meetingSessionId) => {
  if(mediaRequestPromise){
    if(mediaRequestSessionId===meetingSessionId) return mediaRequestPromise
    return mediaRequestPromise.then(()=>requestMeetingMedia(meetingSessionId))
  }
  if(!navigator.mediaDevices?.getUserMedia) {
    updateMeetingStatus('Camera and microphone need a supported browser and a secure page (HTTPS or localhost).')
    return Promise.resolve()
  }
  mediaRequestSessionId=meetingSessionId
  const request=(async()=>{
    updateMeetingStatus('Requesting camera and microphone permission…')
    let stream
    try {
      stream=await navigator.mediaDevices.getUserMedia({video:true,audio:true})
      updateMeetingStatus('Camera and microphone are ready.')
    } catch (videoError) {
      try {
        stream=await navigator.mediaDevices.getUserMedia({video:false,audio:true})
        updateMeetingStatus(`Camera unavailable (${videoError.message}). Joined with microphone audio only.`)
      } catch (audioError) {
        stream=new MediaStream()
        updateMeetingStatus(`Camera and microphone access failed (${audioError.message}). Check browser permissions and use HTTPS or localhost.`)
      }
    }
    if(meetingSessionId!==activeMeetingSessionId){
      stream?.getTracks().forEach(track=>track.stop())
      return
    }
    activeStream=stream
    const video=document.querySelector('#local-video')
    const hasVideo=Boolean(activeStream.getVideoTracks().length)
    if(video&&hasVideo) video.srcObject=activeStream
    document.querySelector('#video-fallback')?.classList.toggle('hidden',hasVideo)
    if(activeRecordingAllowed) startMeetingAudioTranscription()
  })()
  mediaRequestPromise=request
  request.then(()=>{
    if(mediaRequestPromise===request){
      mediaRequestPromise=null
      mediaRequestSessionId=null
    }
  },()=>{
    if(mediaRequestPromise===request){
      mediaRequestPromise=null
      mediaRequestSessionId=null
    }
  })
  return request
};

const updateMeetingStatus = (message) => {
  const status=document.querySelector('#meeting-status')
  if(status) status.textContent=message
};

const startMeetingAudioTranscription = () => {
  if(!activeRecordingAllowed||activeAudioRecorder) return
  if(!activeStream?.getAudioTracks().length) {
    updateMeetingStatus('Everyone consented, but microphone audio is unavailable on this device.')
    return
  }
  if(typeof MediaRecorder==="undefined") {
    updateMeetingStatus('This browser does not support audio transcription recording.')
    return
  }
  let recorder
  try{
    const audioOnlyStream=new MediaStream(activeStream.getAudioTracks())
    recorder=new MediaRecorder(audioOnlyStream)
    activeAudioRecorder=recorder
    const startMs=Math.max(0,Date.now()-activeMeetingStartedAt)
    let audioChunk=null
    recorder.ondataavailable=event=>{
      if(event.data.size) audioChunk=event.data
    }
    recorder.onerror=event=>{
      updateMeetingStatus(`Audio recording failed: ${event.error?.message||'unknown recorder error'}`)
    }
    recorder.onstop=()=>{
      if(activeAudioRecorder===recorder) activeAudioRecorder=null
      if(audioChunk&&!recorder.discardOnStop){
        const mimeType=audioChunk.type||recorder.mimeType||"audio/webm"
        const endMs=Math.max(startMs,Date.now()-activeMeetingStartedAt)
        transcriptUploadQueue=transcriptUploadQueue.then(()=>requestJson(
          `${AI_API_URL}/meetings/${activeMeetingId}/transcripts/audio?language=auto`,
          {method:'POST',body:audioChunk,headers:{'Content-Type':mimeType,'X-Chunk-Start-Ms':String(Math.floor(startMs)),'X-Chunk-End-Ms':String(Math.floor(endMs))}}
        )).then(result=>{
          if(result.segments?.length) updateMeetingStatus(`Transcript saved for ${result.segments.length} audio segment(s). Raw audio was discarded.`)
        }).catch(error=>{
          updateMeetingStatus(`Transcription failed: ${error.message}`)
        })
      }
      if(recorder.restartAfterStop&&activeRecordingAllowed) startMeetingAudioTranscription()
    }
    recorder.start()
    activeRecorderTimer=window.setTimeout(()=>{
      if(recorder.state==="recording"){
        recorder.restartAfterStop=true
        recorder.stop()
      }
    },15000)
  }catch(error){
    activeAudioRecorder=null
    updateMeetingStatus(`Could not start microphone transcription: ${error.message}`)
  }
  updateMeetingStatus('All participants consented. Your microphone is being transcribed; only transcript text is saved.')
};

const stopMeetingAudioTranscription = (discardPendingAudio) => {
  const recorder=activeAudioRecorder
  if(!recorder||recorder.state==="inactive") {
    activeAudioRecorder=null
    return Promise.resolve()
  }
  if(activeRecorderTimer) window.clearTimeout(activeRecorderTimer)
  recorder.discardOnStop=discardPendingAudio
  recorder.restartAfterStop=false
  return new Promise(resolve=>{
    recorder.addEventListener('stop',()=>{
      if(activeAudioRecorder===recorder) activeAudioRecorder=null
      resolve()
    },{once:true})
    recorder.stop()
  })
};

const cleanupActiveMeeting = async () => {
  if(activeRecordingAllowed) await stopMeetingAudioTranscription(false)
  else await stopMeetingAudioTranscription(true)
  await transcriptUploadQueue
  activeRecordingAllowed=false
  if(activeDurationTimer) window.clearInterval(activeDurationTimer)
  if(activeNetworkTimer) window.clearInterval(activeNetworkTimer)
  if(activeRecorderTimer) window.clearTimeout(activeRecorderTimer)
  activePeerConnections.forEach(peer=>peer.connection.close())
  activePeerConnections.clear()
  activeStream?.getTracks().forEach(track=>track.stop())
  activeStream=null
  activeSocket?.disconnect()
  activeSocket=null
  activeMeetingId=null
};

const addRemoteVideoTile = (peerId,displayName) => {
  let tile=document.querySelector(`[data-peer-tile="${CSS.escape(peerId)}"]`)
  if(tile) return tile
  tile=document.createElement('article')
  tile.className='remote-tile'
  tile.dataset.peerTile=peerId
  tile.innerHTML=`<video autoplay playsinline></video><div class="remote-fallback"><span>${initials(displayName)}</span></div><span class="tile-name">${escapeHtml(displayName)}</span>`
  document.querySelector('#meeting-grid')?.appendChild(tile)
  return tile
};

const refreshRemoteParticipants = (members=[]) => {
  const others=members.filter(member=>member.socketId!==activeSocket?.id)
  document.querySelector('.waiting-tile')?.classList.toggle('hidden',others.length>0)
  const count=document.querySelector('#people-count')
  if(count) count.textContent=String(others.length+1)
  const people=document.querySelector('#remote-people')
  if(people) people.innerHTML=others.map(member=>`<div class="person-row"><span class="profile-avatar">${initials(member.displayName)}</span><div><strong>${escapeHtml(member.displayName)}</strong><small>Participant</small></div></div>`).join('')

  for(const member of others){
    void ensurePeerConnection(member.socketId,activeSocket.id.localeCompare(member.socketId)<0,member.displayName)
      .catch(error=>updateMeetingStatus(`Could not connect to ${member.displayName}: ${error.message}`))
  }
};

const ensurePeerConnection = async (peerId,initiator,displayName="Participant") => {
  if(activePeerConnections.has(peerId)) return activePeerConnections.get(peerId)
  if(typeof RTCPeerConnection==="undefined") throw new Error("WebRTC is not available in this browser context")
  const connection=new RTCPeerConnection({iceServers:activeIceServers})
  const peer={connection,pendingCandidates:[],displayName}
  activePeerConnections.set(peerId,peer)
  for(const track of activeStream?.getTracks()||[]) connection.addTrack(track,activeStream)
  connection.onicecandidate=event=>{
    if(event.candidate) activeSocket?.emit('signal',peerId,{candidate:event.candidate})
  }
  connection.ontrack=event=>{
    const tile=addRemoteVideoTile(peerId,displayName)
    const video=tile.querySelector('video')
    if(video&&event.streams[0]){
      video.srcObject=event.streams[0]
      video.addEventListener('click',()=>video.play(),{once:true})
      video.play().catch(()=>{
        video.controls=true
        updateMeetingStatus('Click a participant video to enable audio playback.')
      })
    }
    if(event.track.kind==="video") tile.querySelector('.remote-fallback')?.classList.add('hidden')
  }
  connection.onconnectionstatechange=()=>{
    if(connection.connectionState==="failed") updateMeetingStatus(`Could not connect to ${displayName}. A TURN relay may be needed on this network.`)
  }
  if(initiator){
    const offer=await connection.createOffer()
    await connection.setLocalDescription(offer)
    activeSocket?.emit('signal',peerId,{description:connection.localDescription})
  }
  return peer
};

const handlePeerSignal = async (peerId,message) => {
  const peer=await ensurePeerConnection(peerId,false)
  const connection=peer.connection
  if(message.description){
    await connection.setRemoteDescription(message.description)
    for(const candidate of peer.pendingCandidates.splice(0)) await connection.addIceCandidate(candidate)
    if(message.description.type==="offer"){
      const answer=await connection.createAnswer()
      await connection.setLocalDescription(answer)
      activeSocket?.emit('signal',peerId,{description:connection.localDescription})
    }
  } else if(message.candidate){
    if(connection.remoteDescription) await connection.addIceCandidate(message.candidate)
    else peer.pendingCandidates.push(message.candidate)
  }
};

const connectMeetingSocket = (code,user) => {
  activeSocket=io(SOCKET_URL,{transports:['websocket','polling'],auth:{token:user?.token}})
  const socket=activeSocket
  socket.on('connect',async()=>{
    try{
      const meeting=await requestJson(`${AI_API_URL}/meetings/${encodeURIComponent(code)}/join`,{method:'POST',body:'{}'})
      if(activeSocket!==socket||!socket.connected) return
      activeMeetingId=meeting._id
      socket.emit('join-call',code)
      const consentStatus=await requestJson(`${AI_API_URL}/meetings/${activeMeetingId}/consent`)
      if(activeSocket!==socket) return
      const checkbox=document.querySelector('#transcription-consent')
      if(checkbox) checkbox.disabled=false
      updateMeetingConsentStatus(consentStatus)
    }catch(error){
      updateMeetingStatus(`Could not rejoin the meeting: ${error.message}`)
    }
  })
  activeSocket.on('connect_error',error=>updateMeetingStatus(`Meeting connection failed: ${error.message}`))
  activeSocket.on('socket-error',message=>updateMeetingStatus(message))
  activeSocket.on('chat-message',(data,sender,socketId)=>{
    if(socketId!==activeSocket?.id) addChatMessage(sender,data,false)
  })
  activeSocket.on('user-joined',(_socketId,members)=>refreshRemoteParticipants(members))
  activeSocket.on('user-left',(socketId,members)=>{
    const peer=activePeerConnections.get(socketId)
    peer?.connection.close()
    activePeerConnections.delete(socketId)
    document.querySelector(`[data-peer-tile="${CSS.escape(socketId)}"]`)?.remove()
    refreshRemoteParticipants(members)
  })
  activeSocket.on('signal',(peerId,message)=>{
    handlePeerSignal(peerId,message).catch(error=>updateMeetingStatus(`Peer connection failed: ${error.message}`))
  })
  activeSocket.on('consent-status',updateMeetingConsentStatus)
  activeSocket.on('meeting-ended',()=>{
    activeRecordingAllowed=false
    updateMeetingStatus('The host ended this meeting.')
    void cleanupActiveMeeting().then(()=>{window.location.hash='dashboard'})
  })
};

const renderMeeting = (rawCode) => {
  const meetingSessionId=++activeMeetingSessionId
  const code = decodeURIComponent(rawCode).toUpperCase()
  const user = storedUser()
  const displayName = user?.name || user?.username || 'Guest'
  app.innerHTML = `
  <main class="meeting-app">
    <header class="meeting-header"><a class="brand" href="#dashboard"><span class="brand-mark">${icon('video')}</span><span>convo</span></a><div class="meeting-room-name"><span class="live-dot"></span><strong>Room ${code}</strong><span class="meeting-duration" id="meeting-duration">00:00</span></div><button class="copy-room" type="button" id="copy-room">${icon('copy')}<span>Copy invite</span></button></header>
    <div class="meeting-layout">
      <section class="video-area">
        <div class="meeting-grid" id="meeting-grid"><article class="local-tile"><video id="local-video" autoplay muted playsinline></video><div class="video-fallback" id="video-fallback"><span>${initials(displayName)}</span></div><span class="tile-name">${escapeHtml(displayName)} <small>(You)</small></span><span class="tile-mute" id="tile-mute">${icon('mic')}</span></article><article class="waiting-tile"><div class="waiting-avatar">${initials(displayName)}</div><strong>Waiting for others</strong><p>Share the room code to invite your team</p></article></div>
        <div class="transcription-consent"><p id="meeting-status" role="status">Connecting to the meeting service…</p><label><input id="transcription-consent" type="checkbox" disabled /> I consent to my microphone audio being sent to Gemini for transcription. Only transcript text is saved.</label><p id="transcription-status">Transcription is off until everyone consents.</p></div>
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

  activePeerConnections.forEach(peer=>peer.connection.close())
  activePeerConnections.clear()
  activeSocket?.disconnect()
  activeStream?.getTracks().forEach(track=>track.stop())
  activeStream=null
  if(activeDurationTimer) window.clearInterval(activeDurationTimer)
  if(activeNetworkTimer) window.clearInterval(activeNetworkTimer)
  activeRecordingAllowed=false
  activeAudioRecorder=null
  transcriptUploadQueue=Promise.resolve()

  const mediaPromise=requestMeetingMedia(meetingSessionId)
  activeDurationTimer = window.setInterval(() => {
    const seconds = Math.floor((Date.now() - activeMeetingStartedAt) / 1000)
    const duration = document.querySelector('#meeting-duration')
    if (duration) duration.textContent = `${String(Math.floor(seconds / 60)).padStart(2, '0')}:${String(seconds % 60).padStart(2, '0')}`
  }, 1000)

  requestJson(`${AI_API_URL}/meetings/${encodeURIComponent(code)}/join`, {method:'POST',body:JSON.stringify({})})
    .then(async meeting=>{
      if(meetingSessionId!==activeMeetingSessionId) return
      activeMeetingId=meeting._id
      activeMeetingStartedAt=new Date(meeting.startedAt).getTime()
      updateMeetingStatus('Meeting joined. Connecting media and participant consent…')
      const consentStatus=await requestJson(`${AI_API_URL}/meetings/${activeMeetingId}/consent`)
      if(meetingSessionId!==activeMeetingSessionId) return
      const consentCheckbox=document.querySelector('#transcription-consent')
      if(consentCheckbox) consentCheckbox.disabled=false
      updateMeetingConsentStatus(consentStatus)
      const iceConfig=await requestJson(`${AI_API_URL}/meetings/${activeMeetingId}/ice-servers`)
      if(meetingSessionId!==activeMeetingSessionId) return
      activeIceServers=iceConfig.iceServers
      const connection=navigator.connection||navigator.mozConnection||navigator.webkitConnection
      const submitNetworkSnapshot=()=>{
        if(!activeMeetingId)return
        requestJson(`${AI_API_URL}/meetings/${activeMeetingId}/network`,{
          method:'POST',
          body:JSON.stringify({
            rtt:Number(connection?.rtt)||0,
            packetLoss:0,
            jitter:0,
            availableOutgoingBitrate:Number(connection?.downlink)?Math.round(connection.downlink*1000000):0,
            framesPerSecond:0,
            resolution:{width:document.querySelector('#local-video')?.videoWidth||0,height:document.querySelector('#local-video')?.videoHeight||0}
          })
        }).catch(()=>{})
      }
      submitNetworkSnapshot()
      activeNetworkTimer=window.setInterval(submitNetworkSnapshot,15000)
      await mediaPromise
      if(meetingSessionId!==activeMeetingSessionId){
        activeStream?.getTracks().forEach(track=>track.stop())
        activeStream=null
        return
      }
      connectMeetingSocket(code,user)
    })
    .catch(error=>{
      updateMeetingStatus(`Meeting setup failed: ${error.message}. Check the backend URL and CORS origin if the service is unreachable.`)
      const status=document.createElement('div')
      status.className='system-message'
      status.textContent=error.message
      document.querySelector('#chat-messages')?.appendChild(status)
    })

  document.querySelector('#copy-room')?.addEventListener('click', async event => {
    await navigator.clipboard.writeText(`${window.location.origin}${window.location.pathname}#meeting/${code}`)
    const button = event.currentTarget
    button.innerHTML = `${icon('check')}<span>Copied</span>`
  })

  document.querySelector('#toggle-mic')?.addEventListener('click', event => {
    const track = activeStream?.getAudioTracks()[0]
    if (!track) {
      updateMeetingStatus('No microphone is active. Allow microphone access in your browser, then leave and rejoin.')
      return
    }
    track.enabled = !track.enabled
    const button = event.currentTarget
    button.innerHTML = `${icon(track.enabled ? 'mic' : 'micOff')}<span>${track.enabled ? 'Mute' : 'Unmute'}</span>`
  })
  document.querySelector('#toggle-camera')?.addEventListener('click', event => {
    const track = activeStream?.getVideoTracks()[0]
    if (!track) {
      updateMeetingStatus('No camera is active. Allow camera access in your browser, then leave and rejoin.')
      return
    }
    track.enabled = !track.enabled
    const fallback = document.querySelector('#video-fallback')
    fallback.classList.toggle('hidden', track.enabled)
    event.currentTarget.classList.toggle('off', !track.enabled)
  })
  document.querySelector('#toggle-screen')?.addEventListener('click', async event => {
    try {
      const screen = await navigator.mediaDevices.getDisplayMedia({ video: true })
      const video = document.querySelector('#local-video')
      const screenTrack=screen.getVideoTracks()[0]
      const senders=[...activePeerConnections.values()].map(peer=>peer.connection.getSenders().find(item=>item.track?.kind==='video'))
      if(senders.some(sender=>!sender)){
        screen.getTracks().forEach(track=>track.stop())
        updateMeetingStatus('Turn on your camera before sharing your screen with participants.')
        return
      }
      video.srcObject = screen
      activePeerConnections.forEach(peer=>{
        const sender=peer.connection.getSenders().find(item=>item.track?.kind==='video')
        sender.replaceTrack(screenTrack).catch(error=>updateMeetingStatus(`Screen sharing failed: ${error.message}`))
      })
      event.currentTarget.classList.add('active')
      screenTrack.addEventListener('ended', () => {
        if (activeStream) video.srcObject = activeStream
        const cameraTrack=activeStream?.getVideoTracks()[0]
        activePeerConnections.forEach(peer=>{
          const sender=peer.connection.getSenders().find(item=>item.track?.kind==='video')
          if(sender) sender.replaceTrack(cameraTrack||null).catch(error=>updateMeetingStatus(`Could not restore camera: ${error.message}`))
        })
        event.currentTarget.classList.remove('active')
      })
    } catch {
      // The browser cancels screen sharing without an application error.
    }
  })
  document.querySelector('#toggle-chat')?.addEventListener('click', () => document.querySelector('#meeting-sidebar')?.classList.toggle('closed'))
  document.querySelector('#transcription-consent')?.addEventListener('change',async event=>{
    const checkbox=event.currentTarget
    checkbox.disabled=true
    try{
      const result=await requestJson(`${AI_API_URL}/meetings/${activeMeetingId}/consent`,{
        method:'POST',
        body:JSON.stringify({consent:checkbox.checked})
      })
      updateMeetingConsentStatus({...result,currentUserConsented:checkbox.checked})
    }catch(error){
      checkbox.checked=!checkbox.checked
      updateMeetingStatus(`Could not update consent: ${error.message}`)
    }finally{
      checkbox.disabled=false
    }
  })
  document.querySelector('#open-intelligence')?.addEventListener('click', async () => {
    if(!activeMeetingId) {
      try {
        const meeting=await requestJson(`${AI_API_URL}/meetings/${encodeURIComponent(code)}/join`,{method:'POST',body:JSON.stringify({})})
        activeMeetingId=meeting._id
      } catch(error) {
        alert(error.message)
        return
      }
    }
    window.location.hash=`intelligence/${activeMeetingId}`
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
    const meetingId=activeMeetingId
    await cleanupActiveMeeting()
    if(meetingId) requestJson(`${AI_API_URL}/meetings/${meetingId}/end`,{method:'POST',body:'{}'}).catch(()=>{})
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
  const user=storedUser()
  if(!user){window.location.hash='';return}
  app.innerHTML=`
  <div class="app-shell intelligence-shell">
    <aside class="sidebar">
      <a class="brand" href="#dashboard"><span class="brand-mark">${icon('video')}</span><span>convo</span></a>
      <nav class="sidebar-nav"><a href="#dashboard">${icon('calendar')}<span>Meetings</span></a><a class="active" href="#intelligence">${icon('shield')}<span>AI assistance</span></a></nav>
      <button class="profile-chip" type="button" id="intelligence-profile"><span class="profile-avatar">${initials(user.name||user.username)}</span><span><strong>${escapeHtml(user.name||user.username)}</strong><small>@${escapeHtml(user.username)}</small></span><span class="profile-more">•••</span></button>
    </aside>
    <main class="dashboard intelligence-dashboard">
      <header class="dashboard-header"><div><p class="section-kicker">AI assistance</p><h1>Meeting follow-through</h1></div><button class="text-button" type="button" id="intelligence-back">Back to dashboard</button></header>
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
            <form class="memory-search" id="memory-search"><input id="memory-query" placeholder="What did we decide about authentication?" /><button class="button button-primary" type="submit">${icon('arrow')} Ask</button></form>
            <div class="memory-answer" id="memory-answer"><p>Ask a question to search transcripts from meetings you can access. Answers include supporting excerpts.</p></div>
            <form class="transcript-form" id="transcript-form">
              <label for="transcript-text">Add a transcript</label>
              <textarea id="transcript-text" rows="5" placeholder="Speaker: Paste transcript text or timestamped meeting notes"></textarea>
              <label class="consent-row"><input type="checkbox" id="transcript-consent" /> I confirm participants consent to transcript storage</label>
              <button class="button button-secondary" type="submit">Store transcript</button>
            </form>
          </div>
          <div class="intelligence-panel" id="panel-tasks">
            <div class="content-heading"><div><p class="section-kicker">Assignee, deadline, priority, and status</p><h2>Automatic task extraction</h2></div><button class="button button-primary" type="button" id="analyze-meeting">Analyze transcript</button></div>
            <div class="task-columns" id="task-columns"><article><h3>Pending</h3><div data-task-status="pending"></div></article><article><h3>In progress</h3><div data-task-status="in-progress"></div></article><article><h3>Completed</h3><div data-task-status="completed"></div></article><article><h3>Overdue</h3><div data-task-status="overdue"></div></article></div>
          </div>
          <div class="intelligence-panel" id="panel-gaps">
            <div class="content-heading"><div><p class="section-kicker">Unanswered questions and unresolved decisions</p><h2>Knowledge gap detection</h2></div></div>
            <div class="gap-list" id="gap-list"><p>Analyze a transcript to find unresolved points.</p></div>
          </div>
          <div class="intelligence-panel" id="panel-recap">
            <div class="content-heading"><div><p class="section-kicker">Relevant to your responsibilities</p><h2>My personalized recap</h2></div><button class="button button-primary" type="button" id="generate-recap">Generate recap</button></div>
            <div class="recap-card" id="recap-card"><p>Generate a recap from available, authorized meeting transcripts.</p></div>
          </div>
        </section>
      </div>
    </main>
  </div>`

  document.querySelector('#intelligence-back')?.addEventListener('click',()=>{window.location.hash='dashboard'})
  document.querySelector('#intelligence-profile')?.addEventListener('click',()=>{if(confirm('Log out of Convo?')){clearStoredUser();window.location.hash=''}})
  document.querySelectorAll('[data-intelligence]').forEach(tab=>tab.addEventListener('click',()=>{
    document.querySelectorAll('[data-intelligence]').forEach(item=>item.classList.toggle('active',item===tab))
    document.querySelectorAll('.intelligence-panel').forEach(panel=>panel.classList.remove('active'))
    document.querySelector(`#panel-${tab.dataset.intelligence}`)?.classList.add('active')
  }))

  document.querySelector('#memory-search')?.addEventListener('submit',async event=>{
    event.preventDefault()
    const query=document.querySelector('#memory-query').value.trim()
    if(!query)return
    const answer=document.querySelector('#memory-answer')
    answer.innerHTML='<p>Searching authorized transcripts…</p>'
    try{
      const result=await requestJson(`${AI_API_URL}/meetings/${meetingId}/ask`,{method:'POST',body:JSON.stringify({query})})
      answer.innerHTML=`<div class="answer-card"><strong>Answer</strong><p>${escapeHtml(result.answer)}</p></div>${result.excerpts.map((item,index)=>`<article class="excerpt-card"><div><strong>${escapeHtml(item.speakerName||'Participant')}</strong><span>${Math.floor((item.startMs||0)/1000)}s</span></div><p>${escapeHtml(item.text)}</p><small>Reference ${index+1}</small></article>`).join('')}`
    }catch(error){answer.innerHTML=`<p>${escapeHtml(error.message)}</p>`}
  })

  document.querySelector('#transcript-form')?.addEventListener('submit',async event=>{
    event.preventDefault()
    const text=document.querySelector('#transcript-text').value.trim()
    const consent=document.querySelector('#transcript-consent').checked
    if(!text)return
    try{
      await requestJson(`${AI_API_URL}/meetings/${meetingId}/consent`,{method:'POST',body:JSON.stringify({consent})})
      await requestJson(`${AI_API_URL}/meetings/${meetingId}/transcripts`,{method:'POST',body:JSON.stringify({text,consent,language:'en'})})
      document.querySelector('#memory-answer').innerHTML='<p>Transcript stored and available for search and analysis.</p>'
      document.querySelector('#transcript-text').value=''
    }catch(error){document.querySelector('#memory-answer').innerHTML=`<p>${escapeHtml(error.message)}</p>`}
  })

  const loadTasks=async()=>{
    try{
      const tasks=await requestJson(`${AI_API_URL}/meetings/${meetingId}/tasks`)
      document.querySelectorAll('[data-task-status]').forEach(container=>container.innerHTML='')
      tasks.forEach(task=>{
        const status=['pending','in-progress','completed','overdue'].includes(task.status)?task.status:'pending'
        const container=document.querySelector(`[data-task-status="${status}"]`)
        if(!container)return
        const deadline=task.deadline?new Date(task.deadline).toLocaleDateString():'No deadline identified'
        const priority=task.priority||'uncertain'
        container.insertAdjacentHTML('beforeend',`<article class="task-card"><strong>${escapeHtml(task.title)}</strong><p>Assigned to: ${escapeHtml(task.assigneeName||'Unassigned')}</p><small>Deadline: ${escapeHtml(deadline)}</small><small>Priority: ${escapeHtml(priority)}</small>${task.needsConfirmation?'<small>Needs confirmation</small>':''}<select data-task-id="${task._id}" aria-label="Update task status"><option value="pending" ${task.status==='pending'?'selected':''}>Pending</option><option value="in-progress" ${task.status==='in-progress'?'selected':''}>In progress</option><option value="completed" ${task.status==='completed'?'selected':''}>Completed</option><option value="overdue" ${task.status==='overdue'?'selected':''}>Overdue</option></select></article>`)
      })
      document.querySelectorAll('[data-task-id]').forEach(select=>select.addEventListener('change',async()=>{
        await requestJson(`${AI_API_URL}/tasks/${select.dataset.taskId}`,{method:'PATCH',body:JSON.stringify({status:select.value})})
        loadTasks()
      }))
    }catch(error){
      document.querySelector('#task-columns').innerHTML=`<p>${escapeHtml(error.message)}</p>`
    }
  }
  document.querySelector('#analyze-meeting')?.addEventListener('click',async()=>{
    const button=document.querySelector('#analyze-meeting')
    button.disabled=true
    try{
      await requestJson(`${AI_API_URL}/meetings/${meetingId}/analyze`,{method:'POST',body:'{}'})
      await Promise.all([loadTasks(),loadGaps()])
    }catch(error){alert(error.message)}finally{button.disabled=false}
  })

  const loadGaps=async()=>{
    try{
      const gaps=await requestJson(`${AI_API_URL}/meetings/${meetingId}/gaps`)
      const list=document.querySelector('#gap-list')
      if(!gaps.length){list.innerHTML='<p>No knowledge gaps have been extracted yet.</p>';return}
      list.innerHTML=gaps.map(gap=>`<article class="gap-card"><div><strong>${escapeHtml(gap.topic)}</strong><span>${gap.status}</span></div><p>${escapeHtml(gap.originalQuestion||gap.sourceExcerpt||gap.suggestedFollowUp||'')}</p><small>${escapeHtml(gap.suggestedFollowUp||'')}</small><button type="button" data-gap-id="${gap._id}" data-gap-status="${gap.status==='resolved'?'open':'resolved'}">${gap.status==='resolved'?'Reopen':'Mark resolved'}</button></article>`).join('')
      list.querySelectorAll('[data-gap-id]').forEach(button=>button.addEventListener('click',async()=>{
        await requestJson(`${AI_API_URL}/gaps/${button.dataset.gapId}`,{method:'PATCH',body:JSON.stringify({status:button.dataset.gapStatus})})
        loadGaps()
      }))
    }catch(error){document.querySelector('#gap-list').innerHTML=`<p>${escapeHtml(error.message)}</p>`}
  }

  document.querySelector('#generate-recap')?.addEventListener('click',async()=>{
    const card=document.querySelector('#recap-card')
    card.innerHTML='<p>Generating participant-specific recap…</p>'
    try{
      const recap=await requestJson(`${AI_API_URL}/meetings/${meetingId}/recaps`,{method:'POST',body:'{}'})
      card.innerHTML=`<strong>${escapeHtml(recap.summary)}</strong>${recap.responsibilities?.length?`<h3>My responsibilities</h3><ul>${recap.responsibilities.map(item=>`<li>${escapeHtml(item)}</li>`).join('')}</ul>`:''}${recap.deadlines?.length?`<h3>Deadlines</h3><ul>${recap.deadlines.map(item=>`<li>${escapeHtml(item)}</li>`).join('')}</ul>`:''}${recap.relevantExcerpts?.length?`<h3>Relevant excerpts</h3>${recap.relevantExcerpts.map(item=>`<blockquote>${escapeHtml(item.text)} <small>${item.startMs||0}ms</small></blockquote>`).join('')}`:''}`
    }catch(error){card.innerHTML=`<p>${escapeHtml(error.message)}</p>`}
  })

  loadTasks()
  loadGaps()
}

const route = () => {
  const hash = window.location.hash.replace(/^#/, '')
  if(mediaRequestPromise&&!activeSocket&&!activeStream&&!activeAudioRecorder) activeMeetingSessionId++
  if(activeSocket||activeStream||activeAudioRecorder){
    activeMeetingSessionId++
    void cleanupActiveMeeting().then(route)
    return
  }
  if (hash.startsWith('meeting/')) renderMeeting(hash.slice('meeting/'.length))
  else if (hash.startsWith('intelligence/')) renderIntelligence(hash.slice('intelligence/'.length))
  else if (hash === 'intelligence') {
    requestJson(`${AI_API_URL}/meetings`).then(meetings=>{
      if(meetings[0]) window.location.hash=`intelligence/${meetings[0]._id}`
      else {
        app.innerHTML='<div class="intelligence-empty"><div class="empty-card"><p class="section-kicker">AI assistance</p><h1>No authorized meetings</h1><p>Start or join a meeting to extract tasks, find knowledge gaps, generate recaps, and ask transcript-grounded questions.</p><a class="button button-primary" href="#dashboard">Open dashboard</a></div></div>'
      }
    }).catch(()=>{window.location.hash='dashboard'})
  }
  else if (hash === 'dashboard') renderDashboard()
  else renderLanding()
}

window.addEventListener('hashchange', route)
route()
