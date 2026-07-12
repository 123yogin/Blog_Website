# Blog Website

A full-stack blog — **React + Vite** front end, **Express + TypeScript** API, **PostgreSQL** — built to run entirely on the [Floci](https://github.com/floci-io/floci) local AWS emulator and stay **AWS-portable** (every AWS SDK client reads `AWS_ENDPOINT_URL`: set = Floci, unset = real AWS).

## Features

### Reading experience
- Public blog with **search**, **tag filtering**, and **pagination**
- Markdown posts with **syntax-highlighted code** (+ copy button), an **auto table-of-contents**, and **reading-time**
- **Dark / light** theme, **related posts**, likes, comments, and share buttons
- **Light/dark, accessible, minimal-typographic design** (Newsreader + Inter)

### Author admin
- JWT + bcrypt **authentication**
- **Dashboard** (drafts + published), **Markdown editor** with live preview
- **Cover-image upload** straight to object storage

### SEO / distribution
- Per-post **OpenGraph + Twitter cards** and **JSON-LD `BlogPosting`** schema
- **RSS feed** (with a styled in-browser view), **`sitemap.xml`**, **`robots.txt`**

### Cloud services (via Floci locally → AWS in prod)
| Service | Used for |
|---|---|
| **RDS / PostgreSQL** | posts, comments, subscribers |
| **S3** | cover-image storage |
| **SES** | newsletter welcome + new-post emails |
| **SNS** | new-comment notifications |
| **ElastiCache (Redis)** | caching the post list |

## Tech stack

React 18 · Vite · TypeScript · Express · PostgreSQL · AWS SDK v3 · ioredis · Floci

## Quick start

Requires Docker + Node 20. Start a PostgreSQL, apply the schema, then run the API and web app:

```bash
npm install

# 1) a database (or point DATABASE_URL at any Postgres)
docker run -d --name blog-pg -e POSTGRES_USER=blog -e POSTGRES_PASSWORD=blog -e POSTGRES_DB=blog -p 5435:5432 postgres:16-alpine
export DATABASE_URL="postgres://blog:blog@localhost:5435/blog"
npm run db:schema            # creates tables + seeds a demo author and posts

# 2) API (:5001) — set AWS_ENDPOINT_URL to use Floci for S3/SES/SNS
export AWS_ENDPOINT_URL=http://localhost:4566 AWS_ACCESS_KEY_ID=test AWS_SECRET_ACCESS_KEY=test AWS_REGION=us-east-1 REDIS_URL=redis://localhost:6379
npm run api:dev

# 3) Web (:5174) — separate terminal
npm run web:dev
```

Open **http://localhost:5174**. Demo author login: `demo@blog.local` / `demo1234`.

## Layout

```
apps/api/    Express + TypeScript API (auth, posts, comments, upload, subscribe, feeds)
apps/web/    React + Vite front end (public blog + author admin)
db/          PostgreSQL schema
scripts/     schema apply + seed
```

## License

MIT
