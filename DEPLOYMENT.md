# AGRIDirect Deployment Guide

## Option 1: Docker (Recommended for Self-Hosting)

### Prerequisites
- Docker & Docker Compose installed
- Port 3000 and 3002 available

### Quick Start
```bash
# Clone the repository
git clone <your-repo-url>
cd AGRIDirect

# Start services
docker-compose up -d --build

# Create admin user
curl -X POST http://localhost:3002/api/setup/admin \
  -H "Content-Type: application/json" \
  -H "X-Admin-Key: agrid-admin-secret-2024" \
  -d '{"email":"admin@agrid.com","password":"admin123","name":"Administrateur"}'
```

### Access
- Web: http://localhost:3000
- API: http://localhost:3002
- Health: http://localhost:3002/health

---

## Option 2: Vercel (Frontend) + Railway (Backend)

### Step 1: Deploy Backend to Railway

1. Go to https://railway.app
2. Connect your GitHub repo
3. Create a new project → "Deploy from GitHub"
4. Select `api` folder
5. Add environment variables:
   - `DATABASE_URL`: `file:./prod.db`
   - `ADMIN_SECRET_KEY`: `<your-secret>`
   - `MERCHANT_PHONE`: `+225XXXXXXXXX`
6. Railway will auto-detect Node.js
7. Note your API URL (e.g., `https://agridirect-api.up.railway.app`)

### Step 2: Deploy Frontend to Vercel

1. Go to https://vercel.com
2. Import `web` folder from your repo
3. Add environment variable:
   - `NEXT_PUBLIC_API_URL`: `<your-railway-api-url>`
4. Deploy

### Step 3: Update API CORS
In Railway, add:
```
CORS_ORIGIN=https://agridirect.vercel.app
```

---

## Option 3: Traditional VPS

### Server Requirements
- Ubuntu 20.04+
- Nginx
- PM2 (process manager)
- Node.js 20+

### Setup
```bash
# Install Node.js
curl -fsSL https://deb.nodesource.com/setup_20.x | sudo -E bash -
sudo apt-get install -y nodejs

# Install PM2
sudo npm install -g pm2

# Clone repo
git clone <your-repo-url>
cd AGRIDirect

# Install & build API
cd api
npm install
npm run build
pm2 start dist/server.js --name agridirect-api

# Install & build Web
cd ../web
npm install
npm run build
pm2 start npm --name agridirect-web -- start
```

### Nginx Config
```nginx
# /etc/nginx/sites-available/agridirect

server {
    listen 80;
    server_name your-domain.com;

    location / {
        proxy_pass http://localhost:3000;
        proxy_http_version 1.1;
        proxy_set_header Upgrade $http_upgrade;
        proxy_set_header Connection 'upgrade';
        proxy_set_header Host $host;
        proxy_cache_bypass $http_upgrade;
    }
}

server {
    listen 3002;
    server_name your-domain.com;

    location / {
        proxy_pass http://localhost:3002;
        proxy_http_version 1.1;
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
    }
}
```

---

## Post-Deployment Checklist

- [ ] Create admin account
- [ ] Configure payment provider credentials
- [ ] Set up SSL (HTTPS) - critical for payments
- [ ] Test user registration & login
- [ ] Test subscription payment flow
- [ ] Configure email/SMS notifications
- [ ] Set up backups for database

## Environment Variables Reference

| Variable | Description | Required |
|----------|-------------|----------|
| `DATABASE_URL` | SQLite file path or PostgreSQL connection string | Yes |
| `ADMIN_SECRET_KEY` | Secret key for creating admin accounts | Yes |
| `CORS_ORIGIN` | Allowed frontend origins (comma-separated) | Yes |
| `MERCHANT_PHONE` | Phone for receiving mobile money | Yes |
| `ORANGE_MERCHANT_KEY` | Orange Money API key | For Orange payments |
| `WAVE_API_KEY` | Wave API key | For Wave payments |
