# Convo (Videocon)

Full-stack video meeting and AI meeting intelligence web application with real-time WebRTC rooms, authenticated Socket.IO signaling, consent-gated live transcription, and personalized meeting recaps.

## Live Links

- **GitHub Pages (Frontend):** https://sahdipak01.github.io/Videocon/
- **Render (Backend API, Socket.IO & Single-Service Host):** https://videocon-aibt.onrender.com (health check: `GET /health`)

> GitHub Pages serves the static frontend build and connects to the live Render backend (`VITE_BACKEND_URL=https://videocon-aibt.onrender.com`). On Render's free tier, the backend may take ~30–60 seconds to wake on the first request after inactivity.

## Features

- **Authentication & UI:** User registration and login with `bcrypt` password hashing, token-based sessions, and switchable warm sand / forest color palettes.
- **Live Video Meetings:** Peer-to-peer WebRTC audio/video rooms with authenticated Socket.IO signaling, meeting codes, invite links, and in-room chat.
- **Consent-Gated Transcription & Translation:** Audio transcription stays off until every active participant opts in; supports chunked live captions and optional caption translation.
- **AI Meeting Intelligence:** Transcript-grounded Q&A (`All my meetings` or `This meeting`), automatic action-item extraction, unresolved question/decision tracking, and participant-specific recaps.
- **Recap Delivery:** Copy, `.txt` download, `mailto:`, server-side SMTP email via Nodemailer, or per-user Google OAuth (`gmail.send`).

## Tech Stack

- **Frontend:** Vite (`8.x`), JavaScript, HTML5, CSS3, `socket.io-client`
- **Backend:** Node.js, Express 5, Socket.IO 4, MongoDB & Mongoose 9
- **Auth & Integrations:** `bcrypt`, Node `crypto`, `cors`, `dotenv`, `nodemailer`, Gemini / OpenAI-compatible APIs

## Project Structure

```text
Videocon/
├── .github/workflows/
│   └── deploy-pages.yml     # Builds frontend and deploys to GitHub Pages
├── backend/
│   ├── app.js               # Express app, health check, API routes, production static serving
│   ├── controllers/         # Auth, user, intelligence, and Socket.IO handlers
│   ├── middleware/          # Auth middleware
│   ├── models/              # Mongoose schemas (User, Meeting, Transcript, Tasks, Gaps, Recaps)
│   ├── routes/              # /api/user and /api/intelligence routers
│   ├── services/            # AI intelligence, transcription, consent, mail, Google OAuth
│   ├── utils/               # Shared CORS origin configuration
│   ├── test/                # Node test runner unit tests
│   └── .env.example         # Backend environment variable template
├── frontend/
│   ├── index.html
│   ├── vite.config.js       # Supports VITE_BASE_PATH for GitHub Pages and Render
│   ├── src/                 # SPA pages, auth context, API/UI utilities, styles
│   └── .env.example         # Frontend environment variable template
├── render.yaml              # Single-service Render Blueprint configuration
└── IMPLEMENTATION_FEATURES.md
```

## Local Development

### 1. Backend

```bash
cd backend
cp .env.example .env
npm install
npm run dev
```

Update `backend/.env` with at least `MONGODB_URI`. Optional keys in `backend/.env.example` enable AI intelligence (`AI_API_KEY`, etc.), SMTP email (`SMTP_*`), Google OAuth (`GOOGLE_*`, `TOKEN_ENCRYPTION_KEY`), and WebRTC TURN relay (`TURN_*`).

### 2. Frontend

```bash
cd frontend
cp .env.example .env
npm install
npm run dev
```

By default, `frontend/.env.example` sets `VITE_BACKEND_URL=http://localhost:8000`, and the backend allows `http://localhost:5173`.

## Testing & Building

```bash
# Run backend unit tests
npm test --prefix backend

# Build frontend production bundle (output in frontend/dist)
npm run build --prefix frontend
```

## Deployment

### Render (Single-Service Web App)

`render.yaml` configures one Node Web Service (`videocon`):

- **Build command:** `npm install --prefix backend && npm install --include=dev --prefix frontend && npm run build --prefix frontend`
- **Start command:** `npm start --prefix backend`
- **Health check:** `/health`

In production, `backend/app.js` serves `frontend/dist` alongside `/api/*` and Socket.IO, while `frontend/src/utils/api.js` defaults `VITE_BACKEND_URL` to `window.location.origin` when unset.

### GitHub Pages (Frontend) + Render (Backend)

`.github/workflows/deploy-pages.yml` builds `frontend/` with `VITE_BASE_PATH=/Videocon/` and `VITE_BACKEND_URL=https://videocon-aibt.onrender.com` on pushes to `main` and publishes `frontend/dist` to GitHub Pages.

On Render, set:
- `CORS_ORIGIN=https://sahdipak01.github.io,https://videocon-aibt.onrender.com`
- `FRONTEND_URL=https://sahdipak01.github.io/Videocon`

If using Google OAuth, add `https://videocon-aibt.onrender.com/api/user/google/callback` to **Authorized redirect URIs** in Google Cloud Console.

## Additional Documentation

- [IMPLEMENTATION_FEATURES.md](./IMPLEMENTATION_FEATURES.md) — detailed AI meeting intelligence architecture, consent flow, API endpoints, and limitations.
- [PROJECT_SKILLS_AND_TECH_DESCRIPTION.md](./PROJECT_SKILLS_AND_TECH_DESCRIPTION.md) — technical overview and architecture notes.
