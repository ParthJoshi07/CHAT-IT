# Chat It

A modern, full-stack real-time messaging platform inspired by WhatsApp Web, Telegram, and Discord — built with **React 19**, **Vite**, **Tailwind CSS v4**, **Express 5**, **MongoDB (Mongoose)**, **Socket.io**, and **Cloudinary**.

**Live Demo:** [https://chat-it-app-ni4p.onrender.com](https://chat-it-app-ni4p.onrender.com)

---

## Features

### Real-Time Messaging
- Instant one-to-one messaging with live **Socket.io** sync (no refresh required)
- **Sent, delivered, and read receipts** (single / double / blue ticks)
- Live **typing indicators**, online/offline presence, and last seen timestamps
- **Reply to specific messages** with click-to-jump and highlight
- **Edit** sent messages and **delete** for yourself or everyone
- **Emoji picker** and live **message reactions**
- **Image sharing** (client-side compression + fullscreen lightbox)
- **Document & file sharing** with strict MIME/extension allowlist
- **Voice messages** (in-browser recording + custom waveform/progress audio player)
- **Message forwarding** across direct messages and groups
- **In-chat message search**, **cursor-based pagination**, and **optimistic UI with retry**
- **Disappearing messages** timer per conversation (MongoDB TTL index)
- **Pin, mute, and archive** conversations with filter tabs (`All`, `Unread`, `Online`, `Groups`, `Archived`)

### Group Chats
- Create groups with custom avatar, name, and description
- Add and remove members, leave groups
- Promote/demote **group admins**
- Server-enforced permissions (announcement mode / admin-only member adds)
- Full replies, reactions, media sharing, and message history

### Profile, Appearance & Settings
- **Dark Mode** (pure neutral black with 5% grey `#0d0d0d`) & **Light Mode** with persisted preference
- **Purple → Royal Blue** accent gradient and **6 custom chat wallpapers**
- Avatar upload, username, full name, email, and bio management
- **Privacy controls**: online status, last seen, profile photo, and bio visibility
- **Notifications**: Web Audio chime toggle (with test sound), browser push notifications, preview toggle
- **Blocked users list** and management
- **Active sessions** viewer, individual revoke, sign out all other devices, password change, and account deletion

### Peer-to-Peer Calling
- 1-to-1 **audio and video call signaling** over WebRTC + Socket.io
  > *Note:* Uses Google STUN servers for direct peer-to-peer connections. A TURN server is recommended for restrictive corporate/mobile NATs.

### Admin & Moderation
- Strictly server-side RBAC-protected `/admin` dashboard
- User statistics, online socket count, and message metrics
- User search and **account suspension / reinstatement**
- **Abuse & spam reporting** workflow (`POST /api/reports`) and moderation queue
- Live system health monitoring (`/api/health` & `/api/admin/health`)

---

## Security

- Password hashing with **bcryptjs** (12 salt rounds); hashes stripped from all API responses
- **JWT authentication** (7-day expiry) with `tokenVersion` and per-device session tracking
- **JWT-authenticated Socket.io handshakes** (`io.use`) — rejects unauthenticated connections
- Strict ownership and group-membership checks on every message, receipt, edit, delete, and forward endpoint
- **Helmet** security headers & Content Security Policy (CSP)
- **Rate limiting** (`express-rate-limit`) on auth, API, and upload routes
- Input validation, ObjectId verification (NoSQL injection protection), and strict file upload MIME/size allowlist (blocks `.exe`, `.html`, `.svg`, `.js`, etc.)
- No secrets committed — all credentials loaded from environment variables

> **Transparency note:** Messages are encrypted in transit (HTTPS/WSS) and at rest via MongoDB Atlas, rather than Signal-protocol end-to-end encryption (E2EE). For high-volume public traffic, adding Cloudflare Turnstile / email verification and setting `CORS_ORIGINS` is recommended.

---

## Tech Stack

| Layer | Technologies |
| --- | --- |
| **Frontend** | React 19, Vite 6, Tailwind CSS v4, React Router 7, Lucide Icons, Axios, Socket.io Client, `react-hot-toast` |
| **Backend** | Node.js (ESM), Express 5, Socket.io 4, Mongoose 9, Cloudinary SDK, Helmet, `express-rate-limit`, `bcryptjs`, `jsonwebtoken` |
| **Database & Storage** | MongoDB Atlas, Cloudinary |
| **Deployment** | Render (`render.yaml`) / Vercel (`vercel.json`) |

---

## Project Structure

```text
CHAT IT/
├── client/                  # React + Vite frontend (builds to ../server/dist)
│   ├── context/             # AuthContext, ChatContext, ThemeContext
│   ├── public/              # Static assets (logo.png, etc.)
│   └── src/
│       ├── components/      # Sidebar, ChatContainer, RightSidebar, Avatar, AudioPlayer, SkeletonLoader
│       │   └── modals/      # CreateGroup, Forward, EmojiPicker, Lightbox, Call, Report, Confirm
│       ├── lib/             # Formatting, compression, notification helpers
│       └── pages/           # LoginPage, HomePage, SettingsPage, AdminPage
├── server/                  # Express + Socket.io backend
│   ├── controllers/         # user, message, group, admin
│   ├── lib/                 # db (with DNS SRV fallback), socket, cloudinary, utils, validate
│   ├── middleware/          # JWT auth, requireAdmin, rate limiters
│   ├── models/              # User, Message, Group, Report
│   └── routes/              # REST API routes
├── package.json             # Root build & dev scripts
├── render.yaml              # Render blueprint config
└── vercel.json              # Vercel config
```

---

## Local Development

### 1. Clone & install dependencies

```bash
git clone https://github.com/ParthJoshi07/CHAT-IT.git
cd CHAT-IT
npm install
npm run install-all
```

### 2. Configure environment variables

Create `server/.env`:

```env
PORT=5000
MONGODB_URI=your_mongodb_atlas_connection_string
MONGODB_DB=chat-app
JWT_SECRET=your_long_random_secret
CLOUDINARY_CLOUD_NAME=your_cloud_name
CLOUDINARY_API_KEY=your_api_key
CLOUDINARY_API_SECRET=your_api_secret
# Optional (recommended in production):
CORS_ORIGINS=https://your-domain.com
```

Create `client/.env`:

```env
VITE_BACKEND_URL=http://localhost:5000
```

*(In production, leave `VITE_BACKEND_URL` blank so the frontend automatically uses the same-origin backend.)*

### 3. Run locally

```bash
npm run dev
```

- Frontend: `http://localhost:5173`
- Backend health: `http://localhost:5000/api/health`

### 4. Production build & start

```bash
npm run build
npm run start
```

---

## Deployment on Render

1. Connect `ParthJoshi07/CHAT-IT` (branch `main`) as a **Web Service** on [Render](https://render.com).
2. Use:
   - **Runtime:** `Node`
   - **Build Command:** `npm run build` *(uses `--include=dev` for client so Vite builds properly even with `NODE_ENV=production`)*
   - **Start Command:** `npm run start`
3. Add environment variables in Render:
   - `NODE_ENV=production`
   - `MONGODB_URI`
   - `MONGODB_DB=chat-app`
   - `JWT_SECRET`
   - `CLOUDINARY_CLOUD_NAME`
   - `CLOUDINARY_API_KEY`
   - `CLOUDINARY_API_SECRET`
   - `CORS_ORIGINS` *(your live `.onrender.com` URL)*
4. Ensure your MongoDB Atlas **Network Access** allows connections from Render.
5. To grant admin access to an account, set its `role` field to `"admin"` in MongoDB (`users` collection).

---

## License

Built by [Parth Joshi](https://github.com/ParthJoshi07).
