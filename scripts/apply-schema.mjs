// Apply db/schema.sql and seed a demo author + sample posts.
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import pg from "pg";
import bcrypt from "bcryptjs";
import { randomBytes } from "node:crypto";

const here = dirname(fileURLToPath(import.meta.url));
const sql = readFileSync(join(here, "..", "db", "schema.sql"), "utf8");

const client = new pg.Client(
  process.env.DATABASE_URL
    ? { connectionString: process.env.DATABASE_URL }
    : { host: process.env.PGHOST || "localhost", port: Number(process.env.PGPORT || 5432),
        user: process.env.PGUSER || "blog", password: process.env.PGPASSWORD, database: process.env.PGDATABASE || "blog" },
);
await client.connect();
await client.query(sql);
console.log("✓ schema applied");

// seed a demo author
const email = "demo@blog.local";
// demo author password: DEMO_AUTHOR_PASSWORD, or a random one printed below (never a fixed one in code)
const demoPassword = process.env.DEMO_AUTHOR_PASSWORD || randomBytes(9).toString("base64url");
const hash = await bcrypt.hash(demoPassword, 10);
const a = await client.query(
  `INSERT INTO authors (email, password_hash, name) VALUES ($1,$2,'Yogin Parmar')
   ON CONFLICT (email) DO UPDATE SET name=EXCLUDED.name RETURNING id`,
  [email, hash],
);
const authorId = a.rows[0].id;

const { rows } = await client.query("SELECT count(*)::int AS n FROM posts");
if (rows[0].n === 0) {
  const posts = [
    {
      title: "Building a Serverless Blog on Floci",
      excerpt: "How I run an entire AWS-shaped blog locally — for free — using the Floci emulator.",
      tags: ["aws", "serverless", "floci"],
      content: "# Building a Serverless Blog on Floci\n\nThis blog runs entirely on a **local AWS emulator**. No cloud bill, no account — just `docker compose up`.\n\n## Why\n\n- Free & offline\n- Same code deploys to real AWS\n- Great for learning cloud architecture\n\n```bash\ndocker compose up\n```\n\nMore posts coming soon!",
    },
    {
      title: "Why I Went Full-Stack + Cloud",
      excerpt: "A short note on building end-to-end products across React, Python, Java, and AWS.",
      tags: ["career", "fullstack", "cloud"],
      content: "# Why I Went Full-Stack + Cloud\n\nShipping a feature end to end — UI, API, data, and infra — is the most satisfying loop in software.\n\n> Build it, run it, own it.\n\nThat's the philosophy behind everything I build.",
    },
  ];
  for (const p of posts) {
    const slug = p.title.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "");
    await client.query(
      `INSERT INTO posts (author_id, title, slug, excerpt, content, tags, status, published_at)
       VALUES ($1,$2,$3,$4,$5,$6,'published', now())`,
      [authorId, p.title, slug, p.excerpt, p.content, p.tags],
    );
  }
  console.log(`✓ seeded demo author (demo@blog.local / ${demoPassword}) + 2 posts`);
} else {
  console.log("• posts already present, skipping seed");
}
await client.end();
