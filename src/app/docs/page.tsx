import Link from "next/link";

export default function DocsIndexPage() {
	return (
		<div className="mx-auto max-w-3xl p-6">
			<h1 className="mt-2 mb-6 text-3xl font-bold text-[#4c1d95]">
				COUNTER ON CHAIN — DOCS
			</h1>

			<div className="flex flex-col gap-4">
				<Link
					href="/docs/program"
					className="rounded-lg border border-gray-200 p-4 transition hover:border-[#6d28d9]"
				>
					<div className="font-semibold text-gray-900">Program Design</div>
					<div className="mt-1 text-sm text-gray-600">
						State, Instructions, Accounts, Validation, PDA Design, State
						Transitions, CPIs
					</div>
				</Link>

				<Link
					href="/docs/client"
					className="rounded-lg border border-gray-200 p-4 transition hover:border-[#6d28d9]"
				>
					<div className="font-semibold text-gray-900">Client Design</div>
					<div className="mt-1 text-sm text-gray-600">
						Configuration, Wallet, PDA Derivation, Instruction Construction,
						Transaction, Confirmation &amp; Errors, State Reading
					</div>
				</Link>
			</div>
		</div>
	);
}
