# Auth-Temp Service - Railway Deployment

Temporary authentication service for Sweven Games cloud gaming platform.

## Technology Stack
- **Framework**: NestJS 9
- **Language**: TypeScript/Node.js
- **Authentication**: Passport JWT

## Railway Deployment Steps

### 1. Install Dependencies (if needed)
```bash
cd "d:\cloud gaming\backend-services\auth-temp"
npm install
```

### 2. Build the Project
```bash
npm run build
```

### 3. Create Railway Project
```bash
railway login
railway init
```

### 4. Set Environment Variables
Check `.env.example` for required variables and set them in Railway:
```bash
railway variables set JWT_SECRET=your_jwt_secret_here
railway variables set PORT=3000
```

### 5. Deploy
```bash
railway up
```

## Environment Variables

| Variable | Description | Required |
|----------|-------------|----------|
| `PORT` | HTTP server port | Auto-set by Railway |
| `JWT_SECRET` | Secret key for JWT tokens | Yes |
| `JWT_EXPIRATION` | Token expiration time | No (default: 1d) |

## Custom Domain
After deployment, add custom domain:
- `auth.swevengames.in`
