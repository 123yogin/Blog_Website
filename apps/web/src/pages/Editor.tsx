import { useEffect, useState } from "react";
import { useParams, useNavigate } from "react-router-dom";
import { api } from "../api";
import { Markdown } from "../components/Markdown";

export function Editor() {
  const { id } = useParams();
  const navigate = useNavigate();
  const editing = Boolean(id);
  const [title, setTitle] = useState("");
  const [excerpt, setExcerpt] = useState("");
  const [tags, setTags] = useState("");
  const [coverImage, setCoverImage] = useState("");
  const [content, setContent] = useState("# New post\n\nWrite your story in **Markdown**…");
  const [status, setStatus] = useState("draft");
  const [busy, setBusy] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState("");

  function onFile(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploading(true); setError("");
    const reader = new FileReader();
    reader.onload = async () => {
      try {
        const r = await api.post("/api/admin/upload", { filename: file.name, contentType: file.type, data: reader.result });
        setCoverImage((r as { url: string }).url);
      } catch (err) { setError((err as Error).message); } finally { setUploading(false); }
    };
    reader.readAsDataURL(file);
  }

  useEffect(() => {
    if (!editing) return;
    api.get(`/api/admin/posts/${id}`).then((d) => {
      const p = d as { title: string; excerpt: string; tags: string[]; cover_image: string | null; content: string; status: string };
      setTitle(p.title); setExcerpt(p.excerpt); setTags(p.tags.join(", "));
      setCoverImage(p.cover_image || ""); setContent(p.content); setStatus(p.status);
    });
  }, [id, editing]);

  async function save(publish?: boolean) {
    setBusy(true); setError("");
    const payload = {
      title, excerpt, content,
      cover_image: coverImage || null,
      tags: tags.split(",").map((t) => t.trim()).filter(Boolean),
      status: publish ? "published" : status,
    };
    try {
      if (editing) await api.put(`/api/admin/posts/${id}`, payload);
      else await api.post("/api/admin/posts", payload);
      navigate("/admin");
    } catch (err) { setError((err as Error).message); } finally { setBusy(false); }
  }

  return (
    <div className="editor">
      <h1>{editing ? "Edit Post" : "New Post"}</h1>
      {error && <p className="error">{error}</p>}
      <div className="editor-grid">
        <div className="content-area">
          <label>Title<input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Post title" /></label>
          <label>Excerpt<input value={excerpt} onChange={(e) => setExcerpt(e.target.value)} placeholder="Short summary" /></label>
          <label>Tags (comma-separated)<input value={tags} onChange={(e) => setTags(e.target.value)} placeholder="aws, react, cloud" /></label>
          <label>Cover image<input value={coverImage} onChange={(e) => setCoverImage(e.target.value)} placeholder="Paste a URL, or upload below" /></label>
          <div className="upload-row">
            <input type="file" accept="image/*" onChange={onFile} disabled={uploading} />
            {uploading && <span className="muted">Uploading to S3…</span>}
          </div>
          {coverImage && <img className="cover-preview" src={coverImage} alt="cover preview" />}
          <label>Content (Markdown)
            <textarea value={content} onChange={(e) => setContent(e.target.value)} />
          </label>
          <div className="editor-actions">
            <button className="btn ghost" disabled={busy} onClick={() => save(false)}>Save draft</button>
            <button className="btn" disabled={busy} onClick={() => save(true)}>Publish</button>
          </div>
        </div>
        <div className="editor-preview">
          <span className="preview-label">Live preview</span>
          <Markdown>{content}</Markdown>
        </div>
      </div>
    </div>
  );
}
