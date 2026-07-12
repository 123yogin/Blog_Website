import { Routes, Route, Link, useNavigate, Navigate } from "react-router-dom";
import { auth } from "./api";
import { useTheme } from "./lib/theme";
import { Home } from "./pages/Home";
import { Post } from "./pages/Post";
import { Login } from "./pages/Login";
import { Admin } from "./pages/Admin";
import { Editor } from "./pages/Editor";

function RequireAuth({ children }: { children: JSX.Element }) {
  return auth.isLoggedIn() ? children : <Navigate to="/login" replace />;
}

export function App() {
  const navigate = useNavigate();
  const loggedIn = auth.isLoggedIn();
  const { theme, toggle } = useTheme();
  return (
    <div className="app">
      <header className="site-header">
        <div className="container">
          <Link to="/" className="brand">Yogin&apos;s Blog</Link>
          <nav>
            <Link to="/">Home</Link>
            <a href="/rss.xml" title="RSS feed">RSS</a>
            {loggedIn ? (
              <>
                <Link to="/admin">Dashboard</Link>
                <button className="linkbtn" onClick={() => { auth.clear(); navigate("/"); }}>Logout</button>
              </>
            ) : (
              <Link to="/login">Author Login</Link>
            )}
            <button className="theme-toggle" onClick={toggle} title="Toggle theme" aria-label="Toggle theme">
              {theme === "dark" ? "☀" : "☾"}
            </button>
          </nav>
        </div>
      </header>
      <main className="container">
        <Routes>
          <Route path="/" element={<Home />} />
          <Route path="/post/:slug" element={<Post />} />
          <Route path="/login" element={<Login />} />
          <Route path="/admin" element={<RequireAuth><Admin /></RequireAuth>} />
          <Route path="/admin/new" element={<RequireAuth><Editor /></RequireAuth>} />
          <Route path="/admin/edit/:id" element={<RequireAuth><Editor /></RequireAuth>} />
          <Route path="*" element={<div className="notfound"><h1>404</h1><p>That page doesn&apos;t exist.</p><Link to="/">← Back home</Link></div>} />
        </Routes>
      </main>
      <footer className="site-footer">Built full-stack · React · Express · PostgreSQL · Floci-ready</footer>
    </div>
  );
}
