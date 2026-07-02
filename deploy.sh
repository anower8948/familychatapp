#!/usr/bin/env bash
#
# Family Chat — one-command deployment for Ubuntu.
#
#   ./deploy.sh                  first-time setup: installs Node, MongoDB, PM2,
#                                builds everything, creates the admin, starts the app
#   ./deploy.sh update           pull in code changes: rebuild + restart
#   ./deploy.sh domain <name>    attach a domain with nginx + free HTTPS (certbot)
#   ./deploy.sh status           app / database / process status
#   ./deploy.sh logs             live application logs
#   ./deploy.sh backup           dump the database to ./backups/<date>
#   ./deploy.sh admin            create or reset the admin account
#
# Non-interactive first install (e.g. from CI or cloud-init):
#   ADMIN_USER=dad ADMIN_PASS=secret123 ADMIN_NAME="Dad" ./deploy.sh
#
set -euo pipefail

APP_NAME="family-chat"
ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
SERVER_DIR="$ROOT_DIR/server"
CLIENT_DIR="$ROOT_DIR/client"
ENV_FILE="$SERVER_DIR/.env"

# ---------- pretty output ----------------------------------------------------

bold()  { printf '\033[1m%s\033[0m\n' "$*"; }
info()  { printf '\033[34m==>\033[0m %s\n' "$*"; }
ok()    { printf '\033[32m ✓ \033[0m%s\n' "$*"; }
warn()  { printf '\033[33m ! \033[0m%s\n' "$*"; }
fail()  { printf '\033[31m ✗ %s\033[0m\n' "$*" >&2; exit 1; }

# ---------- helpers -----------------------------------------------------------

# Every root-level action goes through this so the script works both as a
# normal user (with sudo) and as root.
SUDO="sudo"
[ "$(id -u)" = "0" ] && SUDO=""

need_ubuntu() {
  command -v apt-get >/dev/null 2>&1 || fail "This installer targets Ubuntu (apt-get not found). On other systems, follow README.md manually."
}

codename() { . /etc/os-release && echo "${UBUNTU_CODENAME:-jammy}"; }

has_cmd() { command -v "$1" >/dev/null 2>&1; }

env_get() { grep -E "^$1=" "$ENV_FILE" 2>/dev/null | head -1 | cut -d= -f2-; }

port() { local p; p="$(env_get PORT)"; echo "${p:-3000}"; }

# ---------- install steps -----------------------------------------------------

install_node() {
  if has_cmd node && [ "$(node -e 'console.log(process.versions.node.split(".")[0])')" -ge 18 ]; then
    ok "Node.js $(node --version) already installed"
    return
  fi
  info "Installing Node.js 20 LTS…"
  curl -fsSL https://deb.nodesource.com/setup_20.x | $SUDO -E bash -
  $SUDO apt-get install -y nodejs
  ok "Node.js $(node --version) installed"
}

install_mongodb() {
  if systemctl is-active --quiet mongod 2>/dev/null; then
    ok "MongoDB already running"
    return
  fi
  if has_cmd mongod; then
    info "Starting MongoDB…"
    $SUDO systemctl enable --now mongod
    ok "MongoDB started"
    return
  fi
  info "Installing MongoDB 8.0…"
  $SUDO apt-get install -y gnupg curl
  curl -fsSL https://www.mongodb.org/static/pgp/server-8.0.asc |
    $SUDO gpg -o /usr/share/keyrings/mongodb-server-8.0.gpg --dearmor --yes
  echo "deb [ arch=amd64,arm64 signed-by=/usr/share/keyrings/mongodb-server-8.0.gpg ] https://repo.mongodb.org/apt/ubuntu $(codename)/mongodb-org/8.0 multiverse" |
    $SUDO tee /etc/apt/sources.list.d/mongodb-org-8.0.list >/dev/null
  $SUDO apt-get update
  $SUDO apt-get install -y mongodb-org
  $SUDO systemctl enable --now mongod
  ok "MongoDB installed and running (bound to 127.0.0.1 by default)"
}

install_pm2() {
  if has_cmd pm2; then
    ok "PM2 already installed"
    return
  fi
  info "Installing PM2…"
  $SUDO npm install -g pm2
  ok "PM2 installed"
}

# ---------- app steps ----------------------------------------------------------

write_env() {
  if [ -f "$ENV_FILE" ]; then
    ok "server/.env already exists (keeping it)"
    return
  fi
  info "Creating server/.env with a random JWT secret…"
  local secret
  secret="$(openssl rand -hex 48 2>/dev/null || head -c 48 /dev/urandom | od -An -tx1 | tr -d ' \n')"
  cat > "$ENV_FILE" <<EOF
PORT=3000
MONGODB_URI=mongodb://127.0.0.1:27017/familychat
JWT_SECRET=$secret
JWT_EXPIRES_IN=30d
MAX_FILE_SIZE_MB=100
NODE_ENV=production
EOF
  ok "server/.env written"
}

build_app() {
  info "Installing server dependencies…"
  (cd "$SERVER_DIR" && npm install --no-audit --no-fund)
  info "Building server…"
  (cd "$SERVER_DIR" && npm run build)
  info "Installing client dependencies…"
  (cd "$CLIENT_DIR" && npm install --no-audit --no-fund)
  info "Building client (PWA)…"
  (cd "$CLIENT_DIR" && npm run build)
  ok "Build complete"
}

create_admin() {
  local user="${ADMIN_USER:-}" pass="${ADMIN_PASS:-}" name="${ADMIN_NAME:-}"
  if [ -z "$user" ]; then
    bold "Create the administrator account (only the admin can add family members):"
    read -rp "  admin username: " user
    read -rsp "  admin password (min 6 chars): " pass; echo
    read -rp "  display name [${user}]: " name
  fi
  name="${name:-$user}"
  (cd "$SERVER_DIR" && npx tsx scripts/createAdmin.ts "$user" "$pass" "$name")
}

start_pm2() {
  info "Starting with PM2…"
  (cd "$ROOT_DIR" && pm2 start ecosystem.config.js --update-env)
  pm2 save
  ok "App running under PM2 as '$APP_NAME'"
  # Make PM2 survive reboots; pm2 startup prints a command when it needs one.
  if ! systemctl list-unit-files 2>/dev/null | grep -q '^pm2-'; then
    info "Enabling PM2 on boot…"
    $SUDO env PATH="$PATH" "$(command -v pm2)" startup systemd -u "$(whoami)" --hp "$HOME" >/dev/null || \
      warn "Could not enable PM2 on boot automatically — run 'pm2 startup' and follow its instructions."
  fi
}

health_check() {
  info "Waiting for the app to come up…"
  local p; p="$(port)"
  for _ in $(seq 1 15); do
    if curl -sf "http://localhost:$p/api/health" >/dev/null 2>&1; then
      ok "Healthy: http://localhost:$p/api/health"
      return
    fi
    sleep 1
  done
  pm2 logs "$APP_NAME" --lines 20 --nostream || true
  fail "App did not respond on port $p — see logs above (pm2 logs $APP_NAME)"
}

# ---------- commands -----------------------------------------------------------

cmd_install() {
  bold "Family Chat — one-command install"
  need_ubuntu
  $SUDO apt-get update -y
  install_node
  install_mongodb
  install_pm2
  write_env
  build_app

  # Only prompt for an admin on a fresh database
  local users
  users="$(mongosh --quiet --eval 'db.getSiblingDB("familychat").users.countDocuments()' 2>/dev/null || echo 0)"
  if [ "${users:-0}" = "0" ]; then
    create_admin
  else
    ok "Database already has users — skipping admin creation (use './deploy.sh admin' to reset)"
  fi

  start_pm2
  health_check

  local ip
  ip="$(hostname -I 2>/dev/null | awk '{print $1}')"
  echo
  bold "Done! Family Chat is live."
  echo "  Local:    http://localhost:$(port)"
  [ -n "$ip" ] && echo "  Network:  http://$ip:$(port)"
  echo
  echo "Next steps:"
  echo "  • Attach your domain + HTTPS:   ./deploy.sh domain chat.yourdomain.com"
  echo "    (HTTPS is required for calls, voice messages, and PWA install)"
  echo "  • Add family members from the app: Settings → Admin panel"
}

cmd_update() {
  bold "Updating Family Chat"
  build_app
  pm2 restart "$APP_NAME" --update-env
  health_check
  ok "Update deployed"
}

cmd_domain() {
  local domain="${1:-}"
  [ -n "$domain" ] || fail "Usage: ./deploy.sh domain chat.yourdomain.com"
  need_ubuntu
  bold "Configuring nginx + HTTPS for $domain"
  info "Installing nginx and certbot…"
  $SUDO apt-get install -y nginx certbot python3-certbot-nginx

  local max_mb p
  max_mb="$(env_get MAX_FILE_SIZE_MB)"; max_mb="${max_mb:-100}"
  p="$(port)"
  info "Writing nginx site…"
  $SUDO tee "/etc/nginx/sites-available/$APP_NAME" >/dev/null <<EOF
server {
    listen 80;
    server_name $domain;
    client_max_body_size $((max_mb + 20))M;

    location / {
        proxy_pass http://127.0.0.1:$p;
        proxy_http_version 1.1;
        proxy_set_header Upgrade \$http_upgrade;
        proxy_set_header Connection "upgrade";
        proxy_set_header Host \$host;
        proxy_set_header X-Forwarded-For \$proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto \$scheme;
        proxy_read_timeout 86400;
    }
}
EOF
  $SUDO ln -sf "/etc/nginx/sites-available/$APP_NAME" "/etc/nginx/sites-enabled/$APP_NAME"
  $SUDO nginx -t
  $SUDO systemctl reload nginx
  ok "nginx is proxying $domain → localhost:$p"

  info "Requesting a free TLS certificate (Let's Encrypt)…"
  warn "Make sure the DNS A record for $domain already points to this server."
  $SUDO certbot --nginx -d "$domain" --redirect || \
    fail "certbot failed — check that DNS points here and port 80 is open, then rerun: ./deploy.sh domain $domain"

  echo
  bold "Done! Open https://$domain"
  echo "  Family on Android/Chrome get an install prompt automatically;"
  echo "  iPhone users: Share → Add to Home Screen."
}

cmd_status() {
  bold "Family Chat status"
  pm2 describe "$APP_NAME" >/dev/null 2>&1 && pm2 status "$APP_NAME" || warn "PM2 process not found"
  systemctl is-active --quiet mongod 2>/dev/null && ok "MongoDB: running" || warn "MongoDB: not running"
  curl -sf "http://localhost:$(port)/api/health" >/dev/null 2>&1 && ok "API: healthy on port $(port)" || warn "API: not responding on port $(port)"
}

cmd_backup() {
  local dest="$ROOT_DIR/backups/$(date +%F_%H-%M)"
  has_cmd mongodump || fail "mongodump not found (it ships with mongodb-org; on a dev machine install mongodb-database-tools)"
  mkdir -p "$dest"
  info "Dumping database to $dest…"
  mongodump --quiet --db familychat --out "$dest"
  ok "Backup written to $dest"
  echo "  Restore with: mongorestore --db familychat '$dest/familychat'"
}

# ---------- entry point ---------------------------------------------------------

case "${1:-install}" in
  install) cmd_install ;;
  update)  cmd_update ;;
  domain)  cmd_domain "${2:-}" ;;
  status)  cmd_status ;;
  logs)    exec pm2 logs "$APP_NAME" ;;
  backup)  cmd_backup ;;
  admin)   create_admin ;;
  -h|--help|help)
    sed -n '2,16p' "$0" | sed 's/^# \{0,1\}//'
    ;;
  *)
    fail "Unknown command '${1}'. Try: ./deploy.sh help"
    ;;
esac
