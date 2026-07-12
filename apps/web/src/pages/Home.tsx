import { useEffect, useState, useCallback } from "react";
import { Link } from "react-router-dom";
import { api } from "../api";
import { useSeo } from "../lib/seo";
import { Subscribe } from "../components/Subscribe";

interface PostCard {
  id: string; title: string; slug: string; excerpt: string;
  cover_image: string | null; tags: string[]; likes: number; views: number;
  published_at: string; author: string; reading_time: number;
}
interface PageResp { items: PostCard[]; total: number; page: number; pages: number; }

export function Home() {
  const [data, setData] = useState<PageResp>({ items: [], total: 0, page: 1, pages: 1 });
  const [tags, setTags] = useState<string[]>([]);
  const [search, setSearch] = useState("");
  const [activeTag, setActiveTag] = useState<string | null>(null);
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);

  useSeo({
    title: "Yogin's Blog — code, cloud & building things",
    description: "A full-stack developer's notes on web development, cloud-native architecture, and AI.",
    type: "website",
  });

  const load = useCallback(() => {
    const qs = new URLSearchParams({ page: String(page), limit: "9" });
    if (search) qs.set("search", search);
    if (activeTag) qs.set("tag", activeTag);
    setLoading(true);
    api.get(`/api/posts?${qs}`).then((d) => { setData(d as PageResp); setLoading(false); });
  }, [search, activeTag, page]);

  useEffect(() => { load(); }, [load]);
  useEffect(() => { api.get("/api/tags").then((d) => setTags(d as string[])); }, []);
  useEffect(() => { setPage(1); }, [search, activeTag]);

  return (
    <>
      <section className="hero">
        <h1>Thoughts on code, cloud &amp; building things</h1>
        <p>Notes from a full-stack developer — served by a serverless-ready stack.</p>
        <input className="search" placeholder="Search posts…" value={search} onChange={(e) => setSearch(e.target.value)} />
      </section>

      {tags.length > 0 && (
        <div className="tagbar">
          <button className={"chip" + (!activeTag ? " on" : "")} onClick={() => setActiveTag(null)}>All</button>
          {tags.map((t) => (
            <button key={t} className={"chip" + (activeTag === t ? " on" : "")} onClick={() => setActiveTag(t)}>#{t}</button>
          ))}
        </div>
      )}

      {loading ? <p className="muted">Loading…</p> : data.items.length === 0 ? (
        <p className="muted">No posts found.</p>
      ) : (
        <>
          <div className="post-grid">
            {data.items.map((p) => (
              <Link key={p.id} to={`/post/${p.slug}`} className="post-card">
                {p.cover_image && <img className="cover" src={p.cover_image} alt="" />}
                <div className="post-card-body">
                  <div className="tags">{p.tags.map((t) => <span key={t} className="tag">#{t}</span>)}</div>
                  <h2>{p.title}</h2>
                  <p className="excerpt">{p.excerpt}</p>
                  <div className="post-meta">
                    <span>{p.author} · {p.reading_time} min read</span>
                    <span>❤️ {p.likes} · 👁️ {p.views}</span>
                  </div>
                </div>
              </Link>
            ))}
          </div>

          {data.pages > 1 && (
            <div className="pagination">
              <button disabled={page <= 1} onClick={() => setPage((p) => p - 1)}>← Prev</button>
              <span>Page {data.page} of {data.pages}</span>
              <button disabled={page >= data.pages} onClick={() => setPage((p) => p + 1)}>Next →</button>
            </div>
          )}
        </>
      )}

      <Subscribe />
    </>
  );
}
