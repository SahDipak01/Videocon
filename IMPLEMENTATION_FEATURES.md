# AI Meeting Intelligence Implementation

## AI assistance screen

The AI assistance screen is limited to four features: automatic task extraction, knowledge gap detection, personalized meeting recaps, and transcript-grounded meeting Q&A. Meeting cost, network diagnostics, and translation are not shown in this screen; their backend routes remain unchanged.

## Backend configuration

Copy `backend/.env.example` to `backend/.env`, set `MONGODB_URI`, and optionally configure an OpenAI-compatible provider:

- `AI_API_BASE_URL`
- `AI_API_KEY`
- `AI_CHAT_MODEL`
- `AI_EMBEDDING_MODEL`
- `AI_TRANSCRIPTION_MODEL`
- `SPEECH_TO_TEXT_URL`

If an AI provider is not configured, the application reports a clear service-unavailable response. It does not generate or claim a fake AI answer.

For Gemini, use a Google AI Studio API key with `AI_API_BASE_URL=https://generativelanguage.googleapis.com/v1beta/openai/`. Live audio transcription uses the Gemini Files API and Interactions API with `AI_TRANSCRIPTION_MODEL=gemini-3.5-transcribe`; no separate speech-to-text URL is required. The app deletes the temporary Gemini Files object after transcription and reports a cleanup failure instead of silently treating it as success. The provider's own data-handling and retention terms still apply.

## Live meetings and transcription

- Meetings use peer-to-peer WebRTC media with authenticated Socket.IO signaling. Each participant needs a valid app session and access to the meeting.
- The browser asks for camera and microphone access. Camera and microphone access require HTTPS except on localhost.
- Audio transcription is off until every active participant opts in. When enabled, each browser uploads audio-only chunks of up to 15 seconds for transcription. Only transcript text and timing metadata are stored by this app; raw audio is not stored in the application database.
- A participant can revoke consent at any time. Pending audio is discarded when consent is revoked; transcription uploads are checked again against the current consent state before transcript persistence.
- STUN is configured by default. Some networks require a TURN relay; configure `TURN_URL`, `TURN_USERNAME`, and `TURN_CREDENTIAL` in the backend environment if direct peer connections fail.
- For another device on the same network, run the frontend dev server with `npm run dev -- --host 0.0.0.0`, set `VITE_BACKEND_URL` to the backend's reachable LAN address, and set `CORS_ORIGIN` to the frontend's exact browser origin.
- Peer-to-peer mesh is intended for small demonstrations. Transcription requires a working Gemini API key and network access to Google's API.

## Intelligence APIs

All routes require `Authorization: Bearer <token>`.

- `GET /api/intelligence/meetings`
- `POST /api/intelligence/meetings`
- `GET /api/intelligence/meetings/:meetingId`
- `POST /api/intelligence/meetings/:meetingId/join`
- `POST /api/intelligence/meetings/:meetingId/end`
- `POST /api/intelligence/meetings/:meetingId/consent`
- `GET /api/intelligence/meetings/:meetingId/consent`
- `GET /api/intelligence/meetings/:meetingId/ice-servers`
- `POST /api/intelligence/meetings/:meetingId/transcripts`
- `POST /api/intelligence/meetings/:meetingId/transcripts/audio`
- `POST /api/intelligence/meetings/:meetingId/search`
- `POST /api/intelligence/meetings/:meetingId/ask`
- `POST /api/intelligence/meetings/:meetingId/analyze`
- `GET /api/intelligence/meetings/:meetingId/tasks`
- `PATCH /api/intelligence/tasks/:taskId`
- `GET /api/intelligence/meetings/:meetingId/gaps`
- `PATCH /api/intelligence/gaps/:gapId`
- `POST /api/intelligence/meetings/:meetingId/translate`
- `POST /api/intelligence/meetings/:meetingId/recaps`
- `GET /api/intelligence/meetings/:meetingId/recaps/me`
- `POST /api/intelligence/meetings/:meetingId/network`
- `GET /api/intelligence/meetings/:meetingId/network`
- `PATCH /api/intelligence/meetings/:meetingId/costs`
- `GET /api/intelligence/meetings/:meetingId/cost`

## Data models

- Meeting — meeting metadata, host, participants, attendance, access, consent, and cost rates
- MeetingTranscript — transcript-level source and retention metadata
- TranscriptSegment — speaker, text, language, timing, translation, and embedding
- MeetingTask — extracted or host-approved actions
- KnowledgeGap — unresolved questions and decisions
- MeetingRecap — participant-specific summary
- NetworkSnapshot — periodic network diagnostics

## Current limitations

- Live meeting media requires browser camera/microphone permissions and network conditions that permit WebRTC; STUN alone does not work through every firewall or NAT.
- Transcription is chunked and may appear a few seconds after speech. A Gemini key and a model available to that key are required.
- Embeddings and generative AI require an OpenAI-compatible API configuration.
- Network snapshots currently rely on browser network hints; peer `RTCPeerConnection.getStats()` data is not collected.
- Task and gap extraction has a local conservative heuristic fallback and does not claim AI-provider output.

Run focused backend tests with `cd backend` followed by `npm test`; build the frontend from `frontend` with `npm run build`.
