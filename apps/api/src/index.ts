import "dotenv/config";
import express from "express";
import cors from "cors";
import bcrypt from "bcryptjs";
import { getPool } from "./db.js";
import { signToken, requireAuth, type AuthedRequest } from "./auth.js";
import { s3, sns, ses, MEDIA_BUCKET, PUBLIC_S3, MAIL_FROM } from "./aws.js";
import { PutObjectCommand, HeadBucketCommand, CreateBucketCommand, PutBucketPolicyCommand } from "@aws-sdk/client-s3";
import { CreateTopicCommand, PublishCommand } from "@aws-sdk/client-sns";
import { VerifyEmailIdentityCommand, SendEmailCommand } from "@aws-sdk/client-ses";
import { cacheGet, cacheSet, cacheDel } from "./cache.js";

const app = express();
app.use(cors());
app.use(express.json({ limit: "12mb" }));

let commentsTopicArn = "";

const SITE_URL = process.env.SITE_URL || "http://localhost:5174";

const slugify = (s: string) =>
  s.toLowerCase().trim().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 80) || "post";

const readingTime = (content: string) => Math.max(1, Math.ceil((content || "").split(/\s+/).filter(Boolean).length / 200));
const xmlEscape = (s: string) => (s || "").replace(/[<>&'"]/g, (c) => ({ "<": "&lt;", ">": "&gt;", "&": "&amp;", "'": "&apos;", '"': "&quot;" }[c]!));

app.get("/health", (_req, res) => res.json({ status: "healthy", time: new Date().toISOString() }));

// ---------- Auth ----------
app.post("/api/auth/register", async (req, res) => {
  const { email, password, name } = req.body ?? {};
  if (!email || !password || !name) return res.status(400).json({ error: "email, password, name required" });
  const pool = await getPool();
  try {
    const hash = await bcrypt.hash(password, 10);
    const r = await pool.query(
      "INSERT INTO authors (email, password_hash, name) VALUES ($1,$2,$3) RETURNING id, email, name",
      [String(email).toLowerCase(), hash, name],
    );
    res.status(201).json({ token: signToken(r.rows[0]), author: r.rows[0] });
  } catch (e) {
    if ((e as { code?: string }).code === "23505") return res.status(409).json({ error: "Email already registered" });
    res.status(500).json({ error: (e as Error).message });
  }
});

app.post("/api/auth/login", async (req, res) => {
  const { email, password } = req.body ?? {};
  const pool = await getPool();
  const r = await pool.query("SELECT * FROM authors WHERE email=$1", [String(email || "").toLowerCase()]);
  const a = r.rows[0];
  if (!a || !(await bcrypt.compare(String(password || ""), a.password_hash))) {
    return res.status(401).json({ error: "Invalid email or password" });
  }
  res.json({ token: signToken({ id: a.id, email: a.email, name: a.name }), author: { id: a.id, email: a.email, name: a.name } });
});

// ---------- Public posts (paginated) ----------
app.get("/api/posts", async (req, res) => {
  const { tag, search } = req.query as { tag?: string; search?: string };
  const page = Math.max(1, Number(req.query.page) || 1);
  const limit = Math.min(24, Math.max(1, Number(req.query.limit) || 9));
  const cacheable = !tag && !search;
  const cacheKey = `posts:p${page}:l${limit}`;
  if (cacheable) {
    const hit = await cacheGet(cacheKey);
    if (hit) { res.set("X-Cache", "HIT"); return res.json(hit); }
  }
  const pool = await getPool();
  const where: string[] = ["status='published'"];
  const params: unknown[] = [];
  if (tag) { params.push(tag); where.push(`$${params.length} = ANY(tags)`); }
  if (search) { params.push(`%${search}%`); where.push(`(title ILIKE $${params.length} OR excerpt ILIKE $${params.length})`); }
  const whereSql = where.join(" AND ");
  const total = Number((await pool.query(`SELECT count(*)::int AS n FROM posts WHERE ${whereSql}`, params)).rows[0].n);
  params.push(limit, (page - 1) * limit);
  const r = await pool.query(
    `SELECT p.id, p.title, p.slug, p.excerpt, p.content, p.cover_image, p.tags, p.likes, p.views, p.published_at, a.name AS author
     FROM posts p LEFT JOIN authors a ON a.id=p.author_id
     WHERE ${whereSql} ORDER BY p.published_at DESC NULLS LAST LIMIT $${params.length - 1} OFFSET $${params.length}`,
    params,
  );
  const items = r.rows.map(({ content, ...p }) => ({ ...p, reading_time: readingTime(content) }));
  const payload = { items, total, page, pages: Math.max(1, Math.ceil(total / limit)) };
  if (cacheable) await cacheSet(cacheKey, payload, 60);
  res.set("X-Cache", cacheable ? "MISS" : "BYPASS");
  res.json(payload);
});

app.get("/api/tags", async (_req, res) => {
  const pool = await getPool();
  const r = await pool.query("SELECT DISTINCT unnest(tags) AS tag FROM posts WHERE status='published' ORDER BY tag");
  res.json(r.rows.map((x) => x.tag));
});

app.get("/api/posts/:slug", async (req, res) => {
  const pool = await getPool();
  const r = await pool.query(
    `UPDATE posts SET views = views + 1 WHERE slug=$1 AND status='published'
     RETURNING id, title, slug, excerpt, content, cover_image, tags, likes, views, published_at, author_id`,
    [req.params.slug],
  );
  if (r.rowCount === 0) return res.status(404).json({ error: "Post not found" });
  const post = r.rows[0];
  const a = await pool.query("SELECT name FROM authors WHERE id=$1", [post.author_id]);
  res.json({ ...post, author: a.rows[0]?.name ?? "Unknown", reading_time: readingTime(post.content) });
});

// Related posts (share at least one tag), max 3
app.get("/api/posts/:slug/related", async (req, res) => {
  const pool = await getPool();
  const cur = await pool.query("SELECT id, tags FROM posts WHERE slug=$1", [req.params.slug]);
  if (cur.rowCount === 0) return res.json([]);
  const r = await pool.query(
    `SELECT title, slug, excerpt, tags FROM posts
     WHERE status='published' AND id <> $1 AND tags && $2 ORDER BY published_at DESC LIMIT 3`,
    [cur.rows[0].id, cur.rows[0].tags],
  );
  res.json(r.rows);
});

app.post("/api/posts/:slug/like", async (req, res) => {
  const pool = await getPool();
  const r = await pool.query("UPDATE posts SET likes=likes+1 WHERE slug=$1 AND status='published' RETURNING likes", [req.params.slug]);
  if (r.rowCount === 0) return res.status(404).json({ error: "Post not found" });
  res.json({ likes: r.rows[0].likes });
});

// ---------- Comments ----------
app.get("/api/posts/:slug/comments", async (req, res) => {
  const pool = await getPool();
  const r = await pool.query(
    `SELECT c.id, c.author_name, c.body, c.created_at FROM comments c
     JOIN posts p ON p.id=c.post_id WHERE p.slug=$1 ORDER BY c.created_at ASC`,
    [req.params.slug],
  );
  res.json(r.rows);
});

app.post("/api/posts/:slug/comments", async (req, res) => {
  const { author_name, body } = req.body ?? {};
  if (!author_name || !body) return res.status(400).json({ error: "author_name and body required" });
  const pool = await getPool();
  const p = await pool.query("SELECT id FROM posts WHERE slug=$1 AND status='published'", [req.params.slug]);
  if (p.rowCount === 0) return res.status(404).json({ error: "Post not found" });
  const r = await pool.query(
    "INSERT INTO comments (post_id, author_name, body) VALUES ($1,$2,$3) RETURNING id, author_name, body, created_at",
    [p.rows[0].id, author_name, body],
  );
  if (commentsTopicArn) {
    sns.send(new PublishCommand({
      TopicArn: commentsTopicArn,
      Subject: `New comment on ${req.params.slug}`,
      Message: `${author_name} commented:\n\n${body}\n\n${SITE_URL}/post/${req.params.slug}`,
    })).catch(() => {});
  }
  res.status(201).json(r.rows[0]);
});

// ---------- SEO feeds: RSS, sitemap, robots ----------
app.get("/rss.xml", async (_req, res) => {
  const pool = await getPool();
  const r = await pool.query("SELECT title, slug, excerpt, published_at FROM posts WHERE status='published' ORDER BY published_at DESC LIMIT 50");
  const items = r.rows.map((p) => `
    <item>
      <title>${xmlEscape(p.title)}</title>
      <link>${SITE_URL}/post/${p.slug}</link>
      <guid>${SITE_URL}/post/${p.slug}</guid>
      <description>${xmlEscape(p.excerpt)}</description>
      <pubDate>${new Date(p.published_at).toUTCString()}</pubDate>
    </item>`).join("");
  res.type("application/rss+xml").send(
    `<?xml version="1.0" encoding="UTF-8"?><?xml-stylesheet type="text/xsl" href="/rss.xsl"?><rss version="2.0"><channel><title>Yogin's Blog</title><link>${SITE_URL}</link><description>Thoughts on code, cloud &amp; building things</description>${items}</channel></rss>`,
  );
});

// Pretty in-browser rendering for the RSS feed (applied via <?xml-stylesheet?>)
app.get("/rss.xsl", (_req, res) => {
  res.set("Content-Type", "text/xsl; charset=utf-8").send(`<?xml version="1.0" encoding="UTF-8"?>
<xsl:stylesheet version="1.0" xmlns:xsl="http://www.w3.org/1999/XSL/Transform">
<xsl:output method="html" encoding="UTF-8" indent="yes"/>
<xsl:template match="/">
<html lang="en">
<head>
<meta charset="UTF-8"/>
<meta name="viewport" content="width=device-width, initial-scale=1"/>
<title><xsl:value-of select="rss/channel/title"/> · RSS</title>
<link rel="preconnect" href="https://fonts.googleapis.com"/>
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin="crossorigin"/>
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600&amp;family=Newsreader:opsz,wght@6..72,400;6..72,500;6..72,600&amp;display=swap"/>
<style>
:root{--bg:#fbfaf7;--soft:#f3f1ea;--ink:#1c1b19;--muted:#6b675f;--faint:#8f8a80;--hair:#e7e3d9;--accent:#b1542b}
@media(prefers-color-scheme:dark){:root{--bg:#161511;--soft:#201e18;--ink:#e9e6df;--muted:#a7a196;--faint:#837d72;--hair:#2b2822;--accent:#e0895c}}
*{box-sizing:border-box}
body{margin:0;background:var(--bg);color:var(--ink);font-family:Inter,system-ui,sans-serif;line-height:1.6}
.wrap{max-width:720px;margin:0 auto;padding:56px 24px 80px}
.eyebrow{font-size:.72rem;font-weight:600;letter-spacing:.14em;text-transform:uppercase;color:var(--accent);margin:0 0 10px}
h1{font-family:Newsreader,Georgia,serif;font-weight:500;font-size:2.6rem;letter-spacing:-.02em;margin:0 0 8px}
.lede{font-family:Newsreader,Georgia,serif;font-size:1.2rem;color:var(--muted);margin:0 0 28px}
.callout{background:var(--soft);border:1px solid var(--hair);border-radius:10px;padding:16px 18px;font-size:.94rem;color:var(--muted);margin-bottom:36px}
.callout strong{color:var(--ink)}
.callout code{font-family:ui-monospace,Menlo,Consolas,monospace;background:var(--bg);border:1px solid var(--hair);border-radius:5px;padding:1px 6px;font-size:.85em}
h2{font-size:.74rem;font-weight:600;letter-spacing:.12em;text-transform:uppercase;color:var(--faint);margin:0 0 6px}
.item{display:block;padding:22px 0;border-top:1px solid var(--hair);text-decoration:none;color:inherit}
.item:hover .t{color:var(--accent)}
.t{display:block;font-family:Newsreader,Georgia,serif;font-weight:500;font-size:1.4rem;letter-spacing:-.01em;margin-bottom:6px;transition:color .18s}
.d{display:block;font-family:Newsreader,Georgia,serif;color:var(--muted);margin-bottom:8px}
.date{display:block;font-size:.8rem;color:var(--faint)}
.foot{margin-top:36px}
.foot a{color:var(--accent);text-decoration:none}
</style>
</head>
<body>
<div class="wrap">
<p class="eyebrow">RSS Feed</p>
<h1><xsl:value-of select="rss/channel/title"/></h1>
<p class="lede"><xsl:value-of select="rss/channel/description"/></p>
<div class="callout"><strong>This is a web feed.</strong> Subscribe by pasting this page's address into a feed reader such as <code>Feedly</code>, <code>Inoreader</code>, or <code>NetNewsWire</code> — new posts arrive automatically, no email or algorithm.</div>
<h2>Latest posts</h2>
<xsl:for-each select="rss/channel/item">
<a class="item" href="{link}">
<span class="t"><xsl:value-of select="title"/></span>
<span class="d"><xsl:value-of select="description"/></span>
<span class="date"><xsl:value-of select="pubDate"/></span>
</a>
</xsl:for-each>
<p class="foot"><a href="/">&#8592; Back to the blog</a></p>
</div>
</body>
</html>
</xsl:template>
</xsl:stylesheet>`);
});

app.get("/sitemap.xml", async (_req, res) => {
  const pool = await getPool();
  const r = await pool.query("SELECT slug, updated_at FROM posts WHERE status='published'");
  const urls = [`<url><loc>${SITE_URL}/</loc></url>`].concat(
    r.rows.map((p) => `<url><loc>${SITE_URL}/post/${p.slug}</loc><lastmod>${new Date(p.updated_at).toISOString()}</lastmod></url>`),
  ).join("");
  res.type("application/xml").send(`<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">${urls}</urlset>`);
});

app.get("/robots.txt", (_req, res) => {
  res.type("text/plain").send(`User-agent: *\nAllow: /\n\nSitemap: ${SITE_URL}/sitemap.xml\n`);
});

// ---------- Admin (auth required) ----------
app.get("/api/admin/posts", requireAuth, async (_req, res) => {
  const pool = await getPool();
  const r = await pool.query("SELECT id, title, slug, status, tags, likes, views, updated_at FROM posts ORDER BY updated_at DESC");
  res.json(r.rows);
});

app.get("/api/admin/posts/:id", requireAuth, async (req, res) => {
  const pool = await getPool();
  const r = await pool.query("SELECT * FROM posts WHERE id=$1", [req.params.id]);
  if (r.rowCount === 0) return res.status(404).json({ error: "Not found" });
  res.json(r.rows[0]);
});

app.post("/api/admin/posts", requireAuth, async (req: AuthedRequest, res) => {
  const { title, excerpt = "", content = "", cover_image = null, tags = [], status = "draft" } = req.body ?? {};
  if (!title) return res.status(400).json({ error: "title required" });
  const pool = await getPool();
  let slug = slugify(title);
  const exists = await pool.query("SELECT 1 FROM posts WHERE slug=$1", [slug]);
  if (exists.rowCount) slug = `${slug}-${Date.now().toString(36).slice(-4)}`;
  const publishedAt = status === "published" ? new Date() : null;
  const r = await pool.query(
    `INSERT INTO posts (author_id, title, slug, excerpt, content, cover_image, tags, status, published_at)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9) RETURNING *`,
    [req.author!.id, title, slug, excerpt, content, cover_image, tags, status, publishedAt],
  );
  await cacheDel("posts:*");
  if (status === "published") notifySubscribers(r.rows[0]).catch(() => {});
  res.status(201).json(r.rows[0]);
});

app.put("/api/admin/posts/:id", requireAuth, async (req, res) => {
  const { title, excerpt, content, cover_image, tags, status } = req.body ?? {};
  const pool = await getPool();
  const cur = await pool.query("SELECT * FROM posts WHERE id=$1", [req.params.id]);
  if (cur.rowCount === 0) return res.status(404).json({ error: "Not found" });
  const prev = cur.rows[0];
  const newStatus = status ?? prev.status;
  const publishedAt = newStatus === "published" && !prev.published_at ? new Date() : prev.published_at;
  const r = await pool.query(
    `UPDATE posts SET title=$1, excerpt=$2, content=$3, cover_image=$4, tags=$5, status=$6, published_at=$7, updated_at=now()
     WHERE id=$8 RETURNING *`,
    [title ?? prev.title, excerpt ?? prev.excerpt, content ?? prev.content, cover_image ?? prev.cover_image, tags ?? prev.tags, newStatus, publishedAt, req.params.id],
  );
  await cacheDel("posts:*");
  if (newStatus === "published" && prev.status !== "published") notifySubscribers(r.rows[0]).catch(() => {});
  res.json(r.rows[0]);
});

app.delete("/api/admin/posts/:id", requireAuth, async (req, res) => {
  const pool = await getPool();
  await pool.query("DELETE FROM posts WHERE id=$1", [req.params.id]);
  await cacheDel("posts:*");
  res.json({ ok: true });
});

// ---------- Media upload (S3) ----------
app.post("/api/admin/upload", requireAuth, async (req, res) => {
  const { filename = "image", contentType = "application/octet-stream", data } = req.body ?? {};
  if (!data) return res.status(400).json({ error: "data (base64) required" });
  try {
    const b64 = String(data).replace(/^data:[^;]+;base64,/, "");
    const buf = Buffer.from(b64, "base64");
    const ext = (String(filename).split(".").pop() || "bin").toLowerCase().replace(/[^a-z0-9]/g, "").slice(0, 5);
    const key = `covers/${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}.${ext}`;
    await s3.send(new PutObjectCommand({ Bucket: MEDIA_BUCKET, Key: key, Body: buf, ContentType: contentType }));
    res.status(201).json({ url: `${PUBLIC_S3}/${MEDIA_BUCKET}/${key}` });
  } catch (e) {
    res.status(500).json({ error: (e as Error).message });
  }
});

// ---------- Newsletter (SES) ----------
async function sendEmail(to: string, subject: string, html: string) {
  return ses.send(new SendEmailCommand({
    Source: MAIL_FROM,
    Destination: { ToAddresses: [to] },
    Message: { Subject: { Data: subject }, Body: { Html: { Data: html } } },
  }));
}

async function notifySubscribers(post: { title: string; slug: string; excerpt: string }) {
  const pool = await getPool();
  const subs = await pool.query("SELECT email FROM subscribers");
  const html = `<h2>${post.title}</h2><p>${post.excerpt}</p><p><a href="${SITE_URL}/post/${post.slug}">Read the post &rarr;</a></p>`;
  await Promise.allSettled(subs.rows.map((s) => sendEmail(s.email, `New post: ${post.title}`, html)));
}

app.post("/api/subscribe", async (req, res) => {
  const email = String(req.body?.email || "").trim().toLowerCase();
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return res.status(400).json({ error: "Please enter a valid email" });
  const pool = await getPool();
  try {
    await pool.query("INSERT INTO subscribers (email) VALUES ($1) ON CONFLICT (email) DO NOTHING", [email]);
    sendEmail(email, "You're subscribed to Yogin's Blog", "<p>Thanks for subscribing! New posts will land in your inbox.</p>").catch(() => {});
    res.status(201).json({ ok: true });
  } catch (e) {
    res.status(500).json({ error: (e as Error).message });
  }
});

// Provision Floci/AWS resources on boot (best-effort — never blocks startup)
async function ensureInfra() {
  try {
    try { await s3.send(new HeadBucketCommand({ Bucket: MEDIA_BUCKET })); }
    catch { await s3.send(new CreateBucketCommand({ Bucket: MEDIA_BUCKET })); }
    await s3.send(new PutBucketPolicyCommand({
      Bucket: MEDIA_BUCKET,
      Policy: JSON.stringify({
        Version: "2012-10-17",
        Statement: [{ Sid: "PublicRead", Effect: "Allow", Principal: "*", Action: "s3:GetObject", Resource: `arn:aws:s3:::${MEDIA_BUCKET}/*` }],
      }),
    }));
  } catch (e) { console.warn("S3 media bucket setup skipped:", (e as Error).message); }
  try {
    const t = await sns.send(new CreateTopicCommand({ Name: "blog-comments" }));
    commentsTopicArn = t.TopicArn || "";
  } catch (e) { console.warn("SNS topic setup skipped:", (e as Error).message); }
  try { await ses.send(new VerifyEmailIdentityCommand({ EmailAddress: MAIL_FROM })); } catch { /* ignore */ }
}

const port = Number(process.env.PORT || 5001);
getPool()
  .then(async () => {
    await ensureInfra();
    app.listen(port, () => console.log(`Blog API on :${port}`));
  })
  .catch((e) => { console.error("Startup failed — is the database up?", e.message); process.exit(1); });
