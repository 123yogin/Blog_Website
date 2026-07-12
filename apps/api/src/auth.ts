import jwt from "jsonwebtoken";
import type { Request, Response, NextFunction } from "express";

const SECRET = process.env.JWT_SECRET || "dev-secret-change-me";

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
