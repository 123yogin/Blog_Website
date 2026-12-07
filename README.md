# Blog Website

A full-stack editorial blog platform built with React, TypeScript, Express, and PostgreSQL, pairing a distraction-free reading experience with a Markdown publishing studio, SEO feeds, Redis caching, and cloud-portable AWS integrations.

## Features

### Reading Experience and Typography
- **Editorial design system**: Styled with Newsreader for long-form reading, Inter for UI controls, and JetBrains Mono for code (`apps/web/src/styles.css`), with automatic `prefers-reduced-motion` support.
- **Light and dark themes**: Detects system color scheme preferences on first load and persists manual toggles in `localStorage`.
- **Discovery and navigation**: Full-text search across post titles and excerpts, tag filtering, and paginated post listings (`GET /api/posts`).
- **Rich Markdown rendering**: Syntax-highlighted code blocks (`rehype-highlight` + `highlight.js`) with one-click copy buttons, auto-generated heading anchors (`rehype-slug`) and table of contents, plus estimated reading time.
- **Reader engagement**: View counters, likes, nested-free comments with real-time submission, related posts matched by shared tags, and share actions for Twitter, LinkedIn, and direct link copying.

### Author Studio and Content Management
- **Authenticated admin workflow**: Author registration and login endpoints backed by `bcryptjs` password hashing and signed JWTs (`jsonwebtoken`), guarding `/admin` routes in the React router and API middleware.
- **Dashboard**: Central view of all draft and published posts with status badges, tags, view/like totals, and post deletion.
- **Split-pane Markdown editor**: Live side-by-side preview while writing, draft/publish state transitions, and direct cover-image uploads (base64 payload via `POST /api/admin/upload`) to S3-compatible object storage.

### SEO and Distribution
- **Per-page metadata**: Dynamic document titles, meta descriptions, OpenGraph tags, Twitter cards, and JSON-LD `BlogPosting` structured data managed on the client (`apps/web/src/lib/seo.ts`).
- **Machine- and human-readable feeds**: Server-rendered `/rss.xml` (with an `/rss.xsl` XSLT stylesheet for styled in-browser viewing), `/sitemap.xml`, and `/robots.txt`.
- **Email newsletter**: Subscription endpoint (`POST /api/subscribe`) that stores subscribers in PostgreSQL, sends welcome emails, and notifies subscribers when new or drafted posts are published.

### Cloud Portability and Resilience
- **Local-to-AWS SDK portability**: All S3 (cover media), SES (newsletter emails), and SNS (new-comment notifications) clients read `AWS_ENDPOINT_URL` — run locally against the [Floci](https://github.com/floci-io/floci) AWS emulator or point directly to AWS in production without changing application code.
- **Best-effort infrastructure bootstrap**: On API startup, `ensureInfra` attempts to verify/create the S3 media bucket with a public-read policy, create the `blog-comments` SNS topic, and verify the SES sender identity without blocking server boot if services are offline.
- **Graceful Redis caching**: Caches unfiltered paginated post responses for 60 seconds (`X-Cache: HIT | MISS | BYPASS`), invalidates cached pages on post creation/update/deletion, and falls back to PostgreSQL if Redis is unavailable.

## Tech Stack

- **Frontend**: React 18, React Router 6, TypeScript, Vite, `react-markdown`, `rehype-slug`, `rehype-highlight`, `highlight.js`
- **Backend**: Node.js (`>=20`), Express, TypeScript, `tsx`, `bcryptjs`, `jsonwebtoken`, `cors`, `dotenv`
- **Data & Caching**: PostgreSQL (`pg`), Redis (`ioredis`)
- **Cloud Services**: AWS SDK v3 (`@aws-sdk/client-s3`, `@aws-sdk/client-ses`, `@aws-sdk/client-sns`), compatible with [Floci](https://github.com/floci-io/floci) locally

## Architecture

```mermaid
flowchart LR
  Browser["React and Vite Web App"] -->|"/api, /rss.xml, /sitemap.xml"| API["Express TypeScript API"]
  API -->|"SQL queries"| PG["PostgreSQL Database"]
  API -->|"Post list cache"| Redis["Redis Cache"]
  API -->|"Cover image upload"| S3["S3 or Floci S3"]
  API -->|"Newsletter emails"| SES["SES or Floci SES"]
  API -->|"Comment alerts"| SNS["SNS or Floci SNS"]
```

## Project Structure

```text
Blog_Website/
├── apps/
│   ├── api/                 # Express + TypeScript API (auth, posts, comments, media, feeds)
│   │   └── src/
│   └── web/                 # React + Vite frontend (public blog, reader UI, author admin)
│       └── src/
├── db/
│   └── schema.sql           # PostgreSQL tables and indexes (authors, posts, subscribers, comments)
├── scripts/
│   └── apply-schema.mjs     # Applies schema.sql and seeds a demo author and sample posts
└── package.json             # npm workspaces root configuration and dev scripts
```

## Run Locally

### Prerequisites
- **Node.js** `>=20` and `npm`
- **PostgreSQL** (required)
- **Redis** (optional — caching disables gracefully if unavailable)
- **[Floci](https://github.com/floci-io/floci)** or AWS credentials (optional — needed for S3 cover uploads, SES emails, and SNS notifications)

### 1. Install dependencies

```bash
npm install
```

### 2. Configure environment variables

Set your environment variables in your shell or a `.env` file (loaded by `apps/api` via `dotenv`):

```bash
# Database (use DATABASE_URL or individual PG* variables)
export DATABASE_URL="postgres://your-db-user:your-db-password@localhost:5432/blog"

# API server & Auth
export PORT="5001"
export SITE_URL="http://localhost:5174"
export JWT_SECRET="your-jwt-secret-here"

# Redis (optional)
export REDIS_URL="redis://localhost:6379"

# AWS / Floci (set AWS_ENDPOINT_URL for local Floci; unset for real AWS)
export AWS_ENDPOINT_URL="http://localhost:4566"
export AWS_PUBLIC_URL="http://localhost:4566"
export AWS_REGION="us-east-1"
export AWS_ACCESS_KEY_ID="your-access-key-here"
export AWS_SECRET_ACCESS_KEY="your-secret-key-here"
export MEDIA_BUCKET="blog-media"
export MAIL_FROM="your-sender@example.com"

# Frontend dev proxy target (optional, defaults to http://localhost:5001)
export API_TARGET="http://localhost:5001"
```

### 3. Apply the database schema and seed sample data

```bash
npm run db:schema
```

This executes `db/schema.sql` and seeds a demo author account and two sample posts when the `posts` table is empty. You can also register an author account directly via `POST /api/auth/register`.

### 4. Start the API and web app

In one terminal, start the Express API (listens on `:5001` by default; `GET /health` reports status):

```bash
npm run api:dev
```

In a second terminal, start the Vite development server (listens on `:5174` and proxies `/api`, `/rss.xml`, `/rss.xsl`, `/sitemap.xml`, and `/robots.txt` to the API):

```bash
npm run web:dev
```

### Additional workspace scripts

```bash
# Start the API without watch mode
npm run start -w @blog/api

# Typecheck and build the frontend for production
npm run build -w @blog/web

# Preview the production frontend build
npm run preview -w @blog/web
```
