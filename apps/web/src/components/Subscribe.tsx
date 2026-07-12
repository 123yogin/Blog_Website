import { useState } from "react";
import { api } from "../api";

export function Subscribe() {
  const [email, setEmail] = useState("");
  const [done, setDone] = useState(false);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true); setError("");
    try {
      await api.post("/api/subscribe", { email });
      setDone(true);
    } catch (err) { setError((err as Error).message); } finally { setBusy(false); }
  }

  return (
    <section className="subscribe">
      <div>
        <h3>Subscribe</h3>
        <p>Get new posts by email. No spam, unsubscribe anytime.</p>
      </div>
      {done ? (
        <p className="subscribe-done">✓ Thanks — check your inbox for a welcome email.</p>
      ) : (
        <form onSubmit={submit}>
          <input type="email" required placeholder="you@example.com" value={email} onChange={(e) => setEmail(e.target.value)} />
          <button className="btn" type="submit" disabled={busy}>{busy ? "…" : "Subscribe"}</button>
        </form>
      )}
      {error && <p className="error">{error}</p>}
    </section>
  );
}
