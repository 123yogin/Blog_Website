export interface TocEntry { level: number; text: string; id: string; }

/** Extract H2/H3 headings from markdown for a table of contents.
 *  IDs match rehype-slug's github-style slugs closely enough for anchor links. */
export function extractToc(md: string): TocEntry[] {
  const out: TocEntry[] = [];
  let inCode = false;
  for (const line of (md || "").split("\n")) {
    if (line.trim().startsWith("```")) { inCode = !inCode; continue; }
    if (inCode) continue;
    const m = /^(#{2,3})\s+(.+?)\s*#*$/.exec(line);
    if (!m) continue;
    const text = m[2].replace(/[*_`[\]()]/g, "").trim();
    const id = text.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "");
    out.push({ level: m[1].length, text, id });
  }
  return out;
}
