import { useEffect, useMemo, useState } from "react";
import { useParams, Link } from "react-router-dom";
import { api } from "../api";
import { Markdown } from "../components/Markdown";
import { extractToc } from "../lib/toc";
import { useSeo } from "../lib/seo";

interface FullPost {
  title: string; excerpt: string; content: string; cover_image: string | null; tags: string[];
  likes: number; views: number; published_at: string; author: string; reading_time: number;
}
interface Comment { id: string; author_name: string; body: string; created_at: string; }
interface Related { title: string; slug: string; excerpt: string; }

export function Post() {
  const { slug } = useParams();
  const [post, setPost] = useState<FullPost | null>(null);
  const [notFound, setNotFound] = useState(false);
  const [likes, setLikes] = useState(0);
  const [comments, setComments] = useState<Comment[]>([]);
  const [related, setRelated] = useState<Related[]>([]);
  const [name, setName] = useState("");
  const [body, setBody] = useState("");

  useEffect(() => {
    setPost(null); setNotFound(false);
    api.get(`/api/posts/${slug}`).then((d) => { setPost(d as FullPost); setLikes((d as FullPost).likes); }).catch(() => setNotFound(true));
    api.get(`/api/posts/${slug}/comments`).then((d) => setComments(d as Comment[]));
    api.get(`/api/posts/${slug}/related`).then((d) => setRelated(d as Related[]));
  }, [slug]);

  const toc = useMemo(() => (post ? extractToc(post.content) : []), [post]);

  useSeo({
    title: post ? `${post.title} — Yogin's Blog` : "Yogin's Blog",
    description: post?.excerpt,
    image: post?.cover_image,
    type: "article",
    jsonLd: post ? {
      "@context": "https://schema.org", "@type": "BlogPosting",
      headline: post.title, description: post.excerpt, author: { "@type": "Person", name: post.author },
      datePublished: post.published_at, image: post.cover_image || undefined, keywords: post.tags.join(", "),
    } : undefined,
  });

  async function like() { const r = await api.post(`/api/posts/${slug}/like`); setLikes((r as { likes: number }).likes); }
  async function addComment(e: React.FormEvent) {
    e.preventDefault();
    if (!name || !body) return;
    const c = await api.post(`/api/posts/${slug}/comments`, { author_name: name, body });
    setComments((cs) => [...cs, c as Comment]); setBody("");
  }

  const shareUrl = typeof window !== "undefined" ? window.location.href : "";
  function copyLink() { navigator.clipboard.writeText(shareUrl); }

  if (notFound) return <p className="muted">Post not found. <Link to="/">← Home</Link></p>;
  if (!post) return <p className="muted">Loading…</p>;

  return (
    <div className="post-layout">
      {toc.length > 1 && (
        <aside className="toc">
          <span className="toc-label">On this page</span>
          <ul>
            {toc.map((t, i) => (
              <li key={i} className={t.level === 3 ? "sub" : ""}><a href={`#${t.id}`}>{t.text}</a></li>
            ))}
          </ul>
        </aside>
      )}

      <article className="article">
        <Link to="/" className="back">← All posts</Link>
        {post.cover_image && <img className="article-cover" src={post.cover_image} alt="" />}
        <div className="tags">{post.tags.map((t) => <span key={t} className="tag">#{t}</span>)}</div>
        <h1>{post.title}</h1>
        <div className="post-meta"><span>By {post.author} · {post.reading_time} min read</span><span>👁️ {post.views}</span></div>

        <Markdown>{post.content}</Markdown>

        <div className="post-actions">
          <button className="like-btn" onClick={like}>❤️ {likes} Like</button>
          <div className="share">
            <span>Share:</span>
            <a target="_blank" rel="noreferrer" href={`https://twitter.com/intent/tweet?text=${encodeURIComponent(post.title)}&url=${encodeURIComponent(shareUrl)}`}>Twitter</a>
            <a target="_blank" rel="noreferrer" href={`https://www.linkedin.com/sharing/share-offsite/?url=${encodeURIComponent(shareUrl)}`}>LinkedIn</a>
            <button className="linkbtn" onClick={copyLink}>Copy link</button>
          </div>
        </div>

        {related.length > 0 && (
          <section className="related">
            <h3>Related posts</h3>
            <div className="related-grid">
              {related.map((r) => (
                <Link key={r.slug} to={`/post/${r.slug}`} className="related-card">
                  <h4>{r.title}</h4>
                  <p>{r.excerpt}</p>
                </Link>
              ))}
            </div>
          </section>
        )}

        <section className="comments">
          <h3>Comments ({comments.length})</h3>
          {comments.map((c) => (
            <div key={c.id} className="comment"><strong>{c.author_name}</strong><p>{c.body}</p></div>
          ))}
          <form className="comment-form" onSubmit={addComment}>
            <input placeholder="Your name" value={name} onChange={(e) => setName(e.target.value)} />
            <textarea placeholder="Write a comment…" value={body} onChange={(e) => setBody(e.target.value)} />
            <button type="submit">Post comment</button>
          </form>
        </section>
      </article>
    </div>
  );
}
