# Convo Video Meeting Application

## Interview-ready project description

Convo is a full-stack video meeting application that provides secure account registration and login, real-time meeting rooms, peer signaling, in-room chat, and responsive meeting UI. The frontend is built as a lightweight TypeScript single-page application, while the backend uses Node.js, Express, MongoDB, Mongoose, and Socket.IO.

**One-minute explanation:** "I built Convo, a responsive video-meeting web application with a TypeScript frontend and a Node.js/Express backend. It supports persistent user accounts, password hashing, session tokens, real-time Socket.IO rooms, WebRTC-style peer signaling, and chat delivery. I structured the backend with route, controller, and Mongoose model layers and added a responsive, two-palette interface with accessible meeting and authentication workflows."

## Technical highlights

- Developed a responsive, component-style TypeScript interface with a polished meeting lobby and authentication dialog.
- Implemented Express REST routes for user registration and login.
- Used Mongoose schemas for structured MongoDB user and meeting data.
- Applied bcrypt password hashing and secure token generation for authentication flows.
- Built Socket.IO room lifecycle handling for participants joining, signaling, chatting, and disconnecting.
- Added CORS configuration and JSON request parsing to support frontend-backend communication.
- Implemented a Vite production build and TypeScript type checking.
- Designed two switchable visual palettes (warm sand and forest) without changing application behavior.

## Tech stack

**Frontend:** TypeScript, Vite, HTML5, CSS3, Fetch API, Local Storage  
**Backend:** Node.js, Express 5, Socket.IO, Mongoose, MongoDB  
**Security and utilities:** bcrypt, crypto, dotenv, cors

## Architecture

- `frontend/src/main.ts` handles UI rendering, navigation, palette selection, authentication requests, and meeting-code interactions.
- `frontend/src/style.css` contains the responsive visual system and both selectable color palettes.
- `backend/app.js` initializes Express, CORS, middleware, Socket.IO, MongoDB, and the HTTP server.
- `backend/routes/userRoutes.js` maps authentication endpoints to controller functions.
- `backend/controllers/userController.js` validates credentials, hashes passwords, verifies logins, and issues tokens.
- `backend/controllers/socketManager.js` manages socket rooms, presence, signaling, chat history, and disconnect cleanup.
- `backend/models/` defines Mongoose models for users and meeting records.

## API surface

- `POST /api/user/register` — creates a user account
- `POST /api/user/login` — verifies credentials and returns a session token
- `GET /home` — basic server health response

## Real-time events

- `join-call` — adds a socket to a named meeting room
- `user-joined` — broadcasts the new participant to existing room members
- `signal` — forwards WebRTC signaling messages to a target participant
- `chat-message` — stores and broadcasts room messages
- `user-left` — removes and announces disconnected participants

## Challenges and solutions

- **Challenge:** keeping participant and chat state consistent when sockets disconnect.  
  **Solution:** added room membership cleanup that removes disconnected socket IDs, deletes empty rooms, and clears unused chat history.

- **Challenge:** preventing authentication controller or route mismatches.  
  **Solution:** explicitly exported controller functions and bound them to their Express routes.

- **Challenge:** avoiding invalid bcrypt and user lookup behavior.  
  **Solution:** used `findOne`, awaited the password comparison promise, and returned appropriate credential and server status codes.

- **Challenge:** maintaining usability across desktop and mobile screens.  
  **Solution:** used CSS Grid, responsive breakpoints, flexible meeting previews, and stacked mobile controls.

## Interview follow-up answers

**Why TypeScript?** It adds compile-time type safety to browser code and makes UI state and DOM queries easier to validate.

**Why Socket.IO?** It provides a reliable event-based transport for meeting rooms and real-time signaling.

**Why MongoDB and Mongoose?** MongoDB is flexible for user and activity data, while Mongoose adds schema validation and model APIs.

**How are passwords protected?** Passwords are hashed with bcrypt before they are stored; plain-text passwords are never persisted.

**How would you improve it next in production?** Add access/refresh authentication, meeting persistence, JWT or secure cookie sessions, rate limiting, validation middleware, WebRTC TURN infrastructure, and automated tests.
