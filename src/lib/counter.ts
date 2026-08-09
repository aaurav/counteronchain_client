

import type { PublicKey } from "@solana/web3.js";
import type { WalletContextState } from "@solana/wallet-adapter-react";

import {
	buildInitializeIx,
	buildIncrementIx,
	sendIxsWithRetry,
	fetchCounterState,
} from "./counterClient";

export async function initializeCounter(publicKey: PublicKey, wallet: WalletContextState) {
	if (!wallet.connected) throw new Error("Wallet is not connected.");

	if (!wallet.publicKey) throw new Error("Wallet public key is unavailable.");

	if (typeof wallet.sendTransaction !== "function") {
		throw new Error("Connected wallet does not provide sendTransaction().");
	}

	if (!wallet.publicKey.equals(publicKey)) {
		throw new Error("Connected wallet public key does not match the supplied public key.");
	}

	const instruction = buildInitializeIx(publicKey);

	return sendIxsWithRetry(publicKey, wallet.sendTransaction, [instruction]);
}

export async function incrementCounter(publicKey: PublicKey, wallet: WalletContextState) {
	if (!wallet.connected) throw new Error("Wallet is not connected.");

	if (!wallet.publicKey) throw new Error("Wallet public key is unavailable.");

	if (typeof wallet.sendTransaction !== "function") {
		throw new Error("Connected wallet does not provide sendTransaction().");
	}

	if (!wallet.publicKey.equals(publicKey)) {
		throw new Error("Connected wallet public key does not match the supplied public key.");
	}

	const instruction = buildIncrementIx(publicKey);

	return sendIxsWithRetry(publicKey, wallet.sendTransaction, [instruction]);
}

export async function getCurrentValue(publicKey: PublicKey) {
	const state = await fetchCounterState(publicKey);
	return state.counter;
}


