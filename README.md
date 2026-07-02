# Family Chat 💬

A private, iMessage-inspired chat app for your family and close friends.
Built with React + Vite + TypeScript + Tailwind on the front, Node.js + Express + Socket.IO + MongoDB on the back. Installable as a PWA on Android, iPhone, Windows, and macOS.

**Deployment is intentionally simple:** one Node.js process (serves the API, WebSockets, uploads, *and* the built web app), MongoDB, and PM2. No Docker, no Redis, nothing else.

---

## Features

- One-to-one and group chats, real-time via Socket.IO
- Typing indicator, online/offline presence, last seen
- Sent ✓ / delivered ✓✓ / read (blue ✓✓) receipts
- Edit, delete, reply, forward, search messages
- Emoji picker and message reactions (long-press / right-click a message)
- Pin conversations (long-press / right-click a chat in the list)
- Send images, videos, audio, PDFs, Office docs, ZIPs… with upload progress
- Voice messages recorded in the browser
- Voice & video calls (WebRTC, peer-to-peer, free STUN — no paid services)
- Browser + sound notifications, unread badges
- Light / dark / auto theme
- Admin-only user management: registration is disabled, only the admin creates accounts, groups, resets passwords
- PWA: installable, offline app shell, previously viewed media cached

## Project structure

```
webchatapp/
├── client/          # React + Vite + TypeScript + Tailwind (PWA)
├── server/          # Express + Socket.IO + Mongoose (TypeScript)
│   └── uploads/     # user-uploaded files (kept outside the build)
├── deploy.sh        # one-command deployment framework (Ubuntu)
├── ecosystem.config.js  # PM2 process file
└── README.md
```

---

## Quick start: one-command deployment 🚀

Copy this folder to your Ubuntu server, then:

```bash
cd ~/webchatapp
./deploy.sh
```

That single command installs Node.js, MongoDB, and PM2 (only what's missing),
generates `server/.env` with a random JWT secret, builds the server and the
client, asks you to create the admin account, starts the app under PM2, enables
start-on-boot, and health-checks it. It is safe to re-run — every step is
idempotent.

When your domain's DNS points at the server:

```bash
./deploy.sh domain chat.yourdomain.com   # nginx + free auto-renewing HTTPS
```

Day-to-day:

```bash
./deploy.sh update    # after copying new code: rebuild + restart
./deploy.sh status    # app / MongoDB / API health
./deploy.sh logs      # live logs
./deploy.sh backup    # database dump to ./backups/<date>
./deploy.sh admin     # create or reset the admin account
```

Non-interactive install (CI / cloud-init):

```bash
ADMIN_USER=dad ADMIN_PASS=secret123 ADMIN_NAME="Dad" ./deploy.sh
```

The sections below describe what the script does, in case you prefer to run
the steps manually or need to troubleshoot.

---

## 1. Local development (optional)

```bash
# Terminal 1 — MongoDB must be running locally, then:
cd server
cp .env.example .env          # defaults are fine for dev
npm install
npm run create-admin -- admin secret123 "Admin"
npm run dev                   # API on http://localhost:3000

# Terminal 2
cd client
npm install
npm run dev                   # UI on http://localhost:5173 (proxies to :3000)
```

Log in at http://localhost:5173 with `admin` / `secret123`.

---

## 2. Deploy on Ubuntu (manual steps — `./deploy.sh` does all of this for you)

Everything below is a one-time setup on a fresh Ubuntu 22.04/24.04 server.

### 2.1 Install Node.js, MongoDB, PM2

```bash
# Node.js 20 LTS
curl -fsSL https://deb.nodesource.com/setup_20.x | sudo -E bash -
sudo apt-get install -y nodejs

# MongoDB 7 (official repo)
curl -fsSL https://www.mongodb.org/static/pgp/server-7.0.asc | \
  sudo gpg -o /usr/share/keyrings/mongodb-server-7.0.gpg --dearmor
echo "deb [ arch=amd64,arm64 signed-by=/usr/share/keyrings/mongodb-server-7.0.gpg ] https://repo.mongodb.org/apt/ubuntu $(lsb_release -cs)/mongodb-org/7.0 multiverse" | \
  sudo tee /etc/apt/sources.list.d/mongodb-org-7.0.list
sudo apt-get update && sudo apt-get install -y mongodb-org
sudo systemctl enable --now mongod

# PM2
sudo npm install -g pm2
```

### 2.2 Get the code onto the server

Copy this folder to the server (git, scp, rsync — whatever you prefer), e.g.:

```bash
rsync -av --exclude node_modules --exclude dist webchatapp/ user@your-server:~/webchatapp/
```

### 2.3 Configure and build

```bash
cd ~/webchatapp/server
cp .env.example .env
nano .env    # set JWT_SECRET to something long and random:  openssl rand -hex 48

npm install
npm run build

cd ../client
npm install
npm run build        # output goes to client/dist, served by the Node server
```

### 2.4 Create the admin account

```bash
cd ~/webchatapp/server
npm run create-admin -- yourname your-strong-password "Your Name"
```

(Public registration does not exist — the admin creates every account from the in-app Admin panel: Settings → Admin panel.)

### 2.5 Start with PM2

```bash
cd ~/webchatapp
pm2 start ecosystem.config.js
pm2 save
pm2 startup          # follow the printed command so it survives reboots
```

The app is now running on port **3000**. Check: `curl http://localhost:3000/api/health`

### 2.6 Connect your domain (nginx + free HTTPS)

HTTPS is **required** for camera/microphone access (calls, voice messages) and PWA installation, so do this step when you attach your domain.

```bash
sudo apt-get install -y nginx certbot python3-certbot-nginx

sudo tee /etc/nginx/sites-available/familychat <<'EOF'
server {
    listen 80;
    server_name chat.yourdomain.com;
    client_max_body_size 120M;

    location / {
        proxy_pass http://127.0.0.1:3000;
        proxy_http_version 1.1;
        proxy_set_header Upgrade $http_upgrade;      # WebSocket support
        proxy_set_header Connection "upgrade";
        proxy_set_header Host $host;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_read_timeout 86400;
    }
}
EOF

sudo ln -s /etc/nginx/sites-available/familychat /etc/nginx/sites-enabled/
sudo nginx -t && sudo systemctl reload nginx

# Free TLS certificate (auto-renews)
sudo certbot --nginx -d chat.yourdomain.com
```

Point your domain's DNS **A record** at the server's IP, then open
`https://chat.yourdomain.com` — done. Family members on Android/Chrome get an
install prompt automatically; iPhone users tap **Share → Add to Home Screen**.

### 2.7 Updating later

```bash
cd ~/webchatapp
# pull/copy the new code, then:
(cd server && npm install && npm run build)
(cd client && npm install && npm run build)
pm2 restart family-chat
```

### Useful commands

```bash
pm2 logs family-chat      # live logs
pm2 monit                 # CPU/memory
mongodump --db familychat --out ~/backups/$(date +%F)   # backup
```

---

## Security notes

- Passwords hashed with bcrypt; sessions are signed JWTs (`JWT_SECRET` in `server/.env`).
- Public registration is disabled by design — only admin-created users can log in.
- Uploads are whitelisted by extension, size-limited (`MAX_FILE_SIZE_MB`), and stored with random names; executable/HTML types are rejected.
- Keep MongoDB bound to `127.0.0.1` (the default) — never expose port 27017.
- Recommended firewall: `sudo ufw allow OpenSSH && sudo ufw allow 'Nginx Full' && sudo ufw enable`

## Notes & limits

- Calls are one-to-one. With only a STUN server, calls work on almost all home/mobile networks; a symmetric-NAT corner case would need a self-hosted TURN server (coturn) — can be added later without code changes beyond the ICE list in `client/src/context/CallContext.tsx`.
- PM2 runs a single instance on purpose: presence/typing state lives in the process, which is exactly right for a family-sized app.
# familychatapp
