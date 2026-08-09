import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import type { Components } from "react-markdown";

// Shared renderer for the two design docs (program-design.md / client-design.md).
// Server component — no client-side state needed, so it can run at request/build time
// with zero JS shipped for the markdown itself.

const components: Components = {
	h1: ({ children }) => (
		<h1 className="mt-2 mb-6 text-3xl font-bold text-[#4c1d95]">{children}</h1>
	),
	h2: ({ children }) => (
		<h2 className="mt-10 mb-3 border-b border-gray-200 pb-2 text-xl font-semibold text-[#4c1d95]">
			{children}
		</h2>
	),
	h3: ({ children }) => (
		<h3 className="mt-6 mb-2 text-base font-semibold text-gray-900">{children}</h3>
	),
	p: ({ children }) => (
		<p className="mb-4 leading-relaxed text-gray-800">{children}</p>
	),
	ul: ({ children }) => (
		<ul className="mb-4 list-disc space-y-1 pl-6 text-gray-800">{children}</ul>
	),
	ol: ({ children }) => (
		<ol className="mb-4 list-decimal space-y-1 pl-6 text-gray-800">{children}</ol>
	),
	li: ({ children }) => <li className="leading-relaxed">{children}</li>,
	strong: ({ children }) => (
		<strong className="font-semibold text-gray-900">{children}</strong>
	),
	code: ({ className, children }) => {
		// className is set (e.g. "language-ts") for fenced blocks, undefined for inline code
		const isBlock = Boolean(className);

		if (!isBlock) {
			return (
				<code className="rounded bg-gray-100 px-1.5 py-0.5 font-mono text-sm text-[#6d28d9]">
					{children}
				</code>
			);
		}

		return <code className={className}>{children}</code>;
	},
	pre: ({ children }) => (
		<pre className="mb-4 overflow-x-auto rounded-lg bg-gray-900 p-4 text-sm text-gray-100">
			{children}
		</pre>
	),
	a: ({ href, children }) => (
		<a
			href={href}
			className="text-[#6d28d9] underline underline-offset-2 hover:text-[#4c1d95]"
			target={href?.startsWith("http") ? "_blank" : undefined}
			rel={href?.startsWith("http") ? "noopener noreferrer" : undefined}
		>
			{children}
		</a>
	),
	table: ({ children }) => (
		<div className="mb-4 overflow-x-auto">
			<table className="w-full border-collapse text-left text-sm">{children}</table>
		</div>
	),
	th: ({ children }) => (
		<th className="border-b border-gray-300 px-3 py-2 font-semibold text-gray-900">
			{children}
		</th>
	),
	td: ({ children }) => (
		<td className="border-b border-gray-100 px-3 py-2 text-gray-800">{children}</td>
	),
	hr: () => <hr className="my-8 border-gray-200" />,
};

export function MarkdownDoc({ source }: { source: string }) {
	return (
		<article className="mx-auto max-w-3xl p-6">
			<ReactMarkdown remarkPlugins={[remarkGfm]} components={components}>
				{source}
			</ReactMarkdown>
		</article>
	);
}
