import { useRef, useState } from "react";
import ReactMarkdown from "react-markdown";
import rehypeSlug from "rehype-slug";
import rehypeHighlight from "rehype-highlight";

function Pre(props: React.HTMLAttributes<HTMLPreElement>) {
  const ref = useRef<HTMLPreElement>(null);
  const [copied, setCopied] = useState(false);
  const copy = () => {
    const text = ref.current?.innerText ?? "";
    navigator.clipboard.writeText(text).then(() => {
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    });
  };
  return (
    <div className="code-wrap">
      <button type="button" className="copy-btn" onClick={copy} aria-label="Copy code">
        {copied ? "✓ Copied" : "Copy"}
      </button>
      <pre ref={ref} {...props} />
    </div>
  );
}

export function Markdown({ children }: { children: string }) {
  return (
    <div className="markdown">
      <ReactMarkdown rehypePlugins={[rehypeSlug, rehypeHighlight]} components={{ pre: Pre }}>
        {children}
      </ReactMarkdown>
    </div>
  );
}
