import { useEffect, useState, useCallback } from "react";
import { Link } from "react-router-dom";
import { api } from "../api";

interface Row { id: string; title: string; slug: string; status: string; tags: string[]; likes: number; views: number; updated_at: string; }

export function Admin() {
  const [rows, setRows] = useState<Row[]>([]);
  const load = useCallback(() => { api.get("/api/admin/posts").then((d) => setRows(d as Row[])); }, []);
  useEffect(() => { load(); }, [load]);

  async function remove(id: string) {
    if (!confirm("Delete this post?")) return;
    await api.del(`/api/admin/posts/${id}`);
    load();
  }

  return (
    <div className="admin">
      <div className="admin-head">
        <h1>Dashboard</h1>
        <Link to="/admin/new" className="btn">+ New Post</Link>
      </div>
      <div className="tablewrap">
        <table>
          <thead><tr><th>Title</th><th>Status</th><th>Tags</th><th>❤️</th><th>👁️</th><th></th></tr></thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.id}>
                <td><Link to={`/admin/edit/${r.id}`}>{r.title}</Link></td>
                <td><span className={"status " + r.status}>{r.status}</span></td>
                <td>{r.tags.map((t) => <span key={t} className="tag">#{t}</span>)}</td>
                <td>{r.likes}</td>
                <td>{r.views}</td>
                <td><button className="linkbtn danger" onClick={() => remove(r.id)}>Delete</button></td>
              </tr>
            ))}
            {rows.length === 0 && <tr><td colSpan={6} className="muted">No posts yet — create your first one.</td></tr>}
          </tbody>
        </table>
      </div>
    </div>
  );
}
