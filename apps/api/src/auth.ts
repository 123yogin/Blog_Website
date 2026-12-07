import jwt from "jsonwebtoken";
import { randomBytes } from "node:crypto";
import type { Request, Response, NextFunction } from "express";

// JWT_SECRET must be set in production. In local dev a random one is made per start
// (you just log in again after a restart), so no fixed secret lives in the code.
const SECRET =
  process.env.JWT_SECRET ||
  (process.env.NODE_ENV === "production"
    ? (() => { throw new Error("JWT_SECRET is required in production"); })()
    : randomBytes(32).toString("hex"));

export function signToken(payload: { id: string; email: string; name: string }): string {
  return jwt.sign(payload, SECRET, { expiresIn: "7d" });
}

export interface AuthedRequest extends Request {
  author?: { id: string; email: string; name: string };
}

export function requireAuth(req: AuthedRequest, res: Response, next: NextFunction) {
  const header = req.headers.authorization || "";
  const token = header.startsWith("Bearer ") ? header.slice(7) : "";
  if (!token) return res.status(401).json({ error: "Not authenticated" });
  try {
    req.author = jwt.verify(token, SECRET) as AuthedRequest["author"];
    next();
  } catch {
    res.status(401).json({ error: "Invalid or expired token" });
  }
}
