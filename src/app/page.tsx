"use client";

import dynamic from "next/dynamic";
import { useEffect, useState } from "react";
import { useWallet } from "@solana/wallet-adapter-react";
import type { PublicKey } from "@solana/web3.js";
import {
	initializeCounter,
	incrementCounter,
	getCurrentValue,
} from "@/lib/counter";

import {
	deriveCounterPda,
	fetchCounterState,
	getProgramId,
	getWalletBalance,
} from "@/lib/counterClient";

import { Footer } from "@/components/Footer";

const WalletMultiButton = dynamic(
	async () =>
		(await import("@solana/wallet-adapter-react-ui")).WalletMultiButton,
	{ ssr: false },
);

export default function Home() {
	const wallet = useWallet();
	const { publicKey, connected } = wallet;

	const [currentValue, setCurrentValue] = useState<bigint | null>(null);
	const [pda, setPda] = useState<string | null>(null);
	const [walletBalance, setWalletBalance] = useState<number | null>(null);
	const [isInitialized, setIsInitialized] = useState(false);
	const [status, setStatus] = useState<string>("");

	const programId = getProgramId();

	const loadWalletBalance = async (owner: PublicKey) => {
		try {
			const balance = await getWalletBalance(owner);
			console.log("Wallet balance from chain:", balance);
			setWalletBalance(balance);
		} catch (error) {
			console.error("Failed to load wallet balance:", error);
			setWalletBalance(null);
		}
	};

	useEffect(() => {
		if (!publicKey || !connected) {
			setPda(null);
			setCurrentValue(null);
			setWalletBalance(null);
			setIsInitialized(false);
			setStatus("");
			return;
		}

		const [counterPda] = deriveCounterPda(publicKey);
		setPda(counterPda.toBase58());

		const loadCounterState = async () => {
			try {
				const state = await fetchCounterState(publicKey);

				setIsInitialized(true);
				setCurrentValue(state.counter);
				setStatus("Counter loaded from chain.");
			} catch (error) {
				console.error("Failed to load counter:", error);

				setIsInitialized(false);
				setCurrentValue(null);
				setStatus("Counter is not initialized.");
			}
		};

		void loadCounterState();
		void loadWalletBalance(publicKey);
	}, [publicKey, connected]);

	const handleInitialize = async () => {
		if (!publicKey || !connected) {
			alert("Connect your wallet first.");
			return;
		}

		if (isInitialized) return;

		try {
			setStatus("Initializing...");

			console.log("Initialize using wallet:", publicKey.toBase58());

			const signature = await initializeCounter(publicKey, wallet);

			console.log("Initialize signature:", signature);

			setIsInitialized(true);

			const value = await getCurrentValue(publicKey);
			setCurrentValue(value);

			await loadWalletBalance(publicKey);

			setStatus(`Initialized: ${signature}`);
		} catch (error) {
			console.error("Initialize failed:", error);
			setStatus(`Initialize failed: ${String(error)}`);
			alert(`Initialize failed:\n${String(error)}`);
		}
	};

	const handleIncrement = async () => {
		if (!publicKey || !connected) {
			alert("Connect your wallet first.");
			return;
		}

		if (!isInitialized) {
			alert("Initialize the counter first.");
			return;
		}

		try {
			setStatus("Incrementing...");

			console.log("Increment using wallet:", publicKey.toBase58());

			const signature = await incrementCounter(publicKey, wallet);

			console.log("Increment signature:", signature);

			const value = await getCurrentValue(publicKey);
			setCurrentValue(value);

			await loadWalletBalance(publicKey);

			setStatus(`Incremented: ${signature}`);
		} catch (error) {
			console.error("Increment failed:", error);
			setStatus(`Increment failed: ${String(error)}`);
			alert(`Increment failed:\n${String(error)}`);
		}
	};

	return (
		<div className="flex min-h-screen flex-col border-t border-gray-300">
			<div className="mx-auto flex w-full max-w-5xl flex-1 justify-center border-x border-gray-300">
				<div className="w-full p-6 text-center text-gray-900">
					<div className="mt-5 text-3xl font-bold text-[#4c1d95]">
						COUNTER ON CHAIN (SOLANA)
					</div>

					<div className="mt-5 mb-5 flex justify-center">
						<WalletMultiButton />
					</div>

					<div className="mb-5">
						<div>
							<strong>Program ID:</strong>
						</div>

						<div>{programId.toBase58()}</div>
					</div>

					{publicKey && (
						<div className="mb-5">
							<div>
								<strong>Wallet:</strong>
							</div>

							<div>{publicKey.toBase58()}</div>
						</div>
					)}

					{walletBalance !== null && (
						<div className="mb-5">
							<div>
								<strong>Wallet Balance:</strong>
							</div>

							<div>{walletBalance.toFixed(9)} SOL</div>
						</div>
					)}

					{pda && (
						<div className="mb-5">
							<div>
								<strong>Counter PDA:</strong>
							</div>

							<div>{pda}</div>
						</div>
					)}

					<div className="mb-5">
						<div>
							<strong>Current Value:</strong>
						</div>

						<div className="mt-1 text-2xl">
							{currentValue !== null ? currentValue.toString() : "—"}
						</div>
					</div>

					<div className="mb-5">
						<button
							onClick={handleInitialize}
							disabled={!publicKey || !connected || isInitialized}
							className="m-1 rounded px-4 py-2 text-white enabled:cursor-pointer disabled:cursor-not-allowed"
							style={{
								backgroundColor:
									!publicKey || !connected || isInitialized
										? "#d1d5db"
										: "#6d28d9",
								color:
									!publicKey || !connected || isInitialized
										? "#6b7280"
										: "#ffffff",
							}}
						>
							{isInitialized ? "Already Initialized" : "Initialize"}
						</button>

						<button
							onClick={handleIncrement}
							disabled={!publicKey || !connected || !isInitialized}
							className="m-1 rounded px-4 py-2 text-white enabled:cursor-pointer disabled:cursor-not-allowed"
							style={{
								backgroundColor:
									!publicKey || !connected || !isInitialized
										? "#d1d5db"
										: "#6d28d9",
								color:
									!publicKey || !connected || !isInitialized
										? "#6b7280"
										: "#ffffff",
							}}
						>
							Increment
						</button>
					</div>

					{status && (
						<div className="mt-5">
							<strong>Status:</strong>
							<div>{status}</div>
						</div>
					)}
				</div>
			</div>

			<Footer />
		</div>
	);
}
