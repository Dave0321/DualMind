# DualMind Frontend

`DualMind` is the primary frontend for this project. It is a static Next.js export that calls the backend API in `../backend`.

## Local development

1. Start the backend from `backend/`:

```bash
npm run dev
```

The backend listens on `http://127.0.0.1:3000`.

2. Configure the frontend API base URL:

```bash
cp .env.example .env.local
```

Set:

```bash
NEXT_PUBLIC_API_BASE_URL=http://127.0.0.1:3000
```

3. Start the frontend from `DualMind/`:

```bash
npm install
npm run dev
```

The frontend listens on `http://127.0.0.1:3001`.

## Production build

Generate the static site:

```bash
npm run build
```

The exported site is written to `out/`.

To preview the static build locally:

```bash
npm start
```

## AWS deployment

The supported production deployment path is AWS S3 + CloudFront through the CDK stack in `../backend`.

1. Build the frontend static export:

```bash
cd ../backend
npm run frontend:build
```

2. Deploy the full AWS stack, including the frontend bucket, CloudFront distribution, API, and invalidation:

```bash
npm run deploy:aws
```

3. Verify the public frontend and API:

```bash
npm run verify:frontend
npm run verify:public
```

Deployment notes:
- The CloudFront distribution serves the static frontend from S3.
- `/api/*` and `/health` are proxied through the same CloudFront domain to the AWS API Gateway backend.
- Because the frontend and API share one public AWS domain, `NEXT_PUBLIC_API_BASE_URL` is optional in production.
- If you do want to point the frontend at a separate API hostname, you can still set `NEXT_PUBLIC_API_BASE_URL` before building.

## Notes

- The frontend relies on `NEXT_PUBLIC_API_BASE_URL` for backend calls.
- `next.config.ts` uses `output: "export"` and `images.unoptimized` so the app is safe for static hosting.
- Human review approvals are stored in browser local storage under `approvedPolicyIds`.
- When `NEXT_PUBLIC_API_BASE_URL` is unset, the app uses `http://127.0.0.1:3000` on localhost and same-origin API paths everywhere else.
