import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';

import { API_BASE_URL } from '../config/env';

const API_ORIGIN = API_BASE_URL.replace(/\/api\/?$/, '');

function resolveImageSrc(src) {
  if (!src) return '';
  if (src.startsWith('/api/uploads/')) {
    return `${API_ORIGIN}${src}`;
  }
  return src;
}

const MARKDOWN_COMPONENTS = {
  h1: ({ children }) => (
    <h1 className="mt-6 mb-3 text-xl font-bold text-slate-950 first:mt-0">{children}</h1>
  ),
  h2: ({ children }) => (
    <h2 className="mt-5 mb-2.5 text-lg font-semibold text-slate-950 first:mt-0">{children}</h2>
  ),
  h3: ({ children }) => (
    <h3 className="mt-4 mb-2 text-base font-semibold text-slate-900 first:mt-0">{children}</h3>
  ),
  p: ({ children }) => (
    <p className="mb-3 leading-7 text-slate-800 last:mb-0">{children}</p>
  ),
  ul: ({ children }) => (
    <ul className="mb-3 list-disc space-y-1 pl-6 text-slate-800">{children}</ul>
  ),
  ol: ({ children }) => (
    <ol className="mb-3 list-decimal space-y-1 pl-6 text-slate-800">{children}</ol>
  ),
  li: ({ children }) => <li className="leading-7">{children}</li>,
  blockquote: ({ children }) => (
    <blockquote className="my-3 border-l-4 border-blue-300 bg-blue-50/50 py-2 pr-4 pl-4 text-slate-700 italic">
      {children}
    </blockquote>
  ),
  code: ({ className, children }) => {
    const isBlock = Boolean(className);
    if (isBlock) {
      return (
        <code className={`font-mono text-xs leading-6 text-slate-100 ${className}`}>
          {children}
        </code>
      );
    }
    return (
      <code className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-[13px] text-rose-800">
        {children}
      </code>
    );
  },
  pre: ({ children }) => (
    <pre className="my-4 overflow-x-auto rounded-md bg-slate-900 p-4 text-slate-100">
      {children}
    </pre>
  ),
  table: ({ children }) => (
    <div className="my-4 overflow-x-auto rounded-md border border-slate-300">
      <table className="min-w-full divide-y divide-slate-200 text-left text-sm">
        {children}
      </table>
    </div>
  ),
  thead: ({ children }) => (
    <thead className="bg-slate-50 text-xs font-semibold text-slate-700 uppercase">
      {children}
    </thead>
  ),
  th: ({ children }) => <th className="px-3.5 py-2">{children}</th>,
  td: ({ children }) => (
    <td className="border-t border-slate-200 px-3.5 py-2 text-slate-800">{children}</td>
  ),
  hr: () => <hr className="my-5 border-slate-200" />,
  a: ({ href, children }) => (
    <a
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      className="font-medium text-blue-700 underline underline-offset-2 hover:text-blue-800"
    >
      {children}
    </a>
  ),
  img: ({ src, alt }) => (
    <img
      src={resolveImageSrc(src)}
      alt={alt || 'Hình minh họa bài giảng'}
      loading="lazy"
      className="my-4 max-h-[480px] max-w-full rounded-md border border-slate-200 object-contain"
    />
  ),
};

export function MarkdownContent({ content, className = '' }) {
  if (!content) return null;
  return (
    <div className={`max-w-none text-sm text-slate-800 ${className}`}>
      <ReactMarkdown remarkPlugins={[remarkGfm]} components={MARKDOWN_COMPONENTS}>
        {content}
      </ReactMarkdown>
    </div>
  );
}
