"use client";

import { useState } from "react";
import Link from "next/link";
import { env } from "@/env.js";

const footerLinks = [
	{ label: "Docs", href: "/docs", external: false },
	{ label: "GitHub", href: "https://github.com/aaurav/counteronchain_client", external: true },
	// { label: "LinkedIn", href: "https://linkedin.com/in/YOUR_USERNAME", external: true },
	// { label: "YouTube", href: "https://youtube.com/@YOUR_CHANNEL", external: true },
];

function DevnetBadge() {
	const [copied, setCopied] = useState(false);
	const rpcUrl = env.NEXT_PUBLIC_SOLANA_RPC_URL;

	const handleClick = async () => {
		try {
			await navigator.clipboard.writeText(rpcUrl);
			setCopied(true);
			setTimeout(() => setCopied(false), 1500);
		} catch (error) {
			console.error("Failed to copy devnet URL:", error);
		}
	};

	return (
		<button
			onClick={handleClick}
			title={rpcUrl}
			className="flex items-center gap-1.5 rounded-full border border-red-200 bg-red-50 px-2.5 py-1 text-xs font-medium text-red-700 transition hover:border-red-300 hover:bg-red-100"
		>
			<span className="h-1.5 w-1.5 rounded-full bg-red-500" />
			{copied ? "Copied!" : "Devnet"}
		</button>
	);
}

export function Footer() {
	return (
		<footer className="border-t border-gray-300 py-6">
			<div className="mx-auto flex max-w-5xl flex-wrap items-center justify-center gap-3 px-6">
				<DevnetBadge />

				<span className="text-gray-300">|</span>

				{footerLinks.map((link, i) => (
					<span key={link.href} className="flex items-center">
						{i > 0 && <span className="mx-2 text-gray-300">|</span>}
						<Link
							href={link.href}
							target={link.external ? "_blank" : undefined}
							rel={link.external ? "noopener noreferrer" : undefined}
							className="text-sm font-medium text-gray-600 transition hover:text-[#6d28d9]"
						>
							{link.label}
						</Link>
					</span>
				))}
			</div>
		</footer>
	);
}
