
import {
	PublicKey,
	Connection,
	TransactionInstruction,
	SystemProgram,
	ComputeBudgetProgram,
	VersionedTransaction,
	TransactionMessage,
} from "@solana/web3.js";

import type {
	Commitment,
	TransactionSignature,
} from "@solana/web3.js";

import type { WalletContextState } from "@solana/wallet-adapter-react";

import { Buffer } from "buffer";
import * as borsh from "borsh";

import { env } from "@/env.js";
// ============================================================
// Config
// ============================================================

interface ClientConfig {
	rpcUrl: string;
	programId: PublicKey;
	commitment: Commitment;
	computeUnitLimit: number;
	computeUnitPriceMicroLamports: number;
	maxSendRetries: number;
}
export function getProgramId(): PublicKey {
	return config.programId;
}
export async function getWalletBalance(owner: PublicKey): Promise<number> {
	const lamports = await connection.getBalance(owner, config.commitment);
	return lamports / 1_000_000_000;
}

function loadConfig(): ClientConfig {
	const rpcUrl = env.NEXT_PUBLIC_SOLANA_RPC_URL;
	const programIdStr = env.NEXT_PUBLIC_SOLANA_PROGRAM_ID;

	let programId: PublicKey;

	try {
		programId = new PublicKey(programIdStr);
	} catch {
		throw new Error(`Invalid NEXT_PUBLIC_SOLANA_PROGRAM_ID: ${programIdStr}`);
	}

	const commitment = env.NEXT_PUBLIC_SOLANA_COMMITMENT;
	const computeUnitLimit = env.NEXT_PUBLIC_SOLANA_CU_LIMIT;
	const computeUnitPriceMicroLamports = env.NEXT_PUBLIC_SOLANA_CU_PRICE;
	const maxSendRetries = env.NEXT_PUBLIC_SOLANA_MAX_RETRIES;

	return { rpcUrl, programId, commitment, computeUnitLimit, computeUnitPriceMicroLamports, maxSendRetries };
}

const config = loadConfig();

const connection = new Connection(config.rpcUrl, config.commitment);

// ============================================================
// PDA
// ============================================================

function deriveCounterPda(owner: PublicKey): [PublicKey, number] {
	return PublicKey.findProgramAddressSync([new TextEncoder().encode("counter"), owner.toBytes()], config.programId);
}

// ============================================================
// Instruction encoding
// ============================================================

const InstructionTag = {
	Initialize: 0,
	Increment: 1,
} as const;

function encodeInstruction(tag: number): Buffer {
	return Buffer.from([tag]);
}

// ============================================================
// Initialize instruction
// ============================================================

export function buildInitializeIx(owner: PublicKey): TransactionInstruction {
	const [statePda] = deriveCounterPda(owner);

	return new TransactionInstruction({
		programId: config.programId,
		keys: [
			{ pubkey: statePda, isSigner: false, isWritable: true },
			{ pubkey: owner, isSigner: true, isWritable: true },
			{ pubkey: SystemProgram.programId, isSigner: false, isWritable: false },
		],
		data: encodeInstruction(InstructionTag.Initialize),
	});
}

// ============================================================
// Increment instruction
// ============================================================

export function buildIncrementIx(owner: PublicKey): TransactionInstruction {
	const [statePda] = deriveCounterPda(owner);

	return new TransactionInstruction({
		programId: config.programId,
		keys: [
			{ pubkey: statePda, isSigner: false, isWritable: true },
			{ pubkey: owner, isSigner: true, isWritable: false },
		],
		data: encodeInstruction(InstructionTag.Increment),
	});
}

// ============================================================
// Errors
// ============================================================

export class TransactionSendError extends Error {
	readonly cause?: unknown;

	constructor(message: string, cause?: unknown) {
		super(message);
		this.name = "TransactionSendError";
		this.cause = cause;
	}
}

export class AccountFetchError extends Error {
	readonly address: PublicKey;
	readonly cause?: unknown;

	constructor(address: PublicKey, cause: unknown) {
		const message = cause instanceof Error ? cause.message : String(cause);
		super(`Failed to fetch account ${address.toBase58()}: ${message}`);
		this.name = "AccountFetchError";
		this.address = address;
		this.cause = cause;
	}
}

export class AccountNotFoundError extends Error {
	readonly address: PublicKey;

	constructor(address: PublicKey) {
		super(`Account not found: ${address.toBase58()}`);
		this.name = "AccountNotFoundError";
		this.address = address;
	}
}

export class AccountDecodeError extends Error {
	readonly address: PublicKey;
	readonly cause?: unknown;

	constructor(address: PublicKey, cause: unknown) {
		const message = cause instanceof Error ? cause.message : String(cause);
		super(`Failed to decode CounterState at ${address.toBase58()}: ${message}`);
		this.name = "AccountDecodeError";
		this.address = address;
		this.cause = cause;
	}
}

// ============================================================
// Error helper
// ============================================================

function getErrorMessage(error: unknown): string {
	if (error instanceof Error) return error.message;

	if (typeof error === "object" && error !== null && "message" in error) {
		const message = (error as { message?: unknown }).message;
		if (typeof message === "string") return message;
	}

	return String(error);
}

// ============================================================
// Signature status
// ============================================================

async function checkSignatureStatus(signature: TransactionSignature): Promise<"landed-success" | "landed-failed" | "unknown"> {
	const result = await connection.getSignatureStatuses([signature], { searchTransactionHistory: true });
	const status = result.value[0];

	if (!status) return "unknown";
	if (status.err) return "landed-failed";

	return "landed-success";
}

// ============================================================
// Transaction sender
// ============================================================

export async function sendIxsWithRetry(
	owner: PublicKey,
	walletSendTransaction: WalletContextState["sendTransaction"],
	instructions: TransactionInstruction[],
): Promise<TransactionSignature> {
	if (typeof walletSendTransaction !== "function") {
		throw new TransactionSendError("walletSendTransaction is not a function. Make sure useWallet() is being passed correctly.");
	}

	const budgetInstructions = [
		ComputeBudgetProgram.setComputeUnitPrice({ microLamports: config.computeUnitPriceMicroLamports }),
		ComputeBudgetProgram.setComputeUnitLimit({ units: config.computeUnitLimit }),
	];

	let lastError: unknown;
	let lastSig: TransactionSignature | undefined;

	for (let attempt = 1; attempt <= config.maxSendRetries; attempt++) {
		try {
			if (lastSig) {
				const status = await checkSignatureStatus(lastSig);

				if (status === "landed-success") return lastSig;

				if (status === "landed-failed") {
					throw new TransactionSendError(`Transaction ${lastSig} already failed on-chain.`);
				}
			}

			const { blockhash, lastValidBlockHeight } = await connection.getLatestBlockhash(config.commitment);

			console.log("========== BLOCKHASH ==========");
			console.log({ blockhash, lastValidBlockHeight });
			console.log("================================");

			const message = new TransactionMessage({
				payerKey: owner,
				recentBlockhash: blockhash,
				instructions: [...budgetInstructions, ...instructions],
			}).compileToV0Message();

			const transaction = new VersionedTransaction(message);

			console.log("========== TRANSACTION ==========");
			console.log({
				payer: owner.toBase58(),
				instructionCount: instructions.length,
				fetchedBlockhash: blockhash,
				transactionBlockhash: transaction.message.recentBlockhash,
				blockhashMatches: transaction.message.recentBlockhash === blockhash,
			});
			console.log("==================================");

			console.log("Requesting wallet signature...");

			const signature = await walletSendTransaction(transaction, connection, { skipPreflight: false, maxRetries: 0 });

			lastSig = signature;

			console.log("Transaction submitted:", signature);

			const confirmation = await connection.confirmTransaction(
				{ signature, blockhash, lastValidBlockHeight },
				config.commitment,
			);

			if (confirmation.value.err) {
				throw new TransactionSendError(`Transaction ${signature} failed on-chain: ${JSON.stringify(confirmation.value.err)}`);
			}

			console.log("Transaction confirmed:", signature);

			return signature;
		} catch (err) {
			lastError = err;

			if (err instanceof TransactionSendError) throw err;

			const message = getErrorMessage(err);

			console.error(`[Send attempt ${attempt}/${config.maxSendRetries}]`, message);

			if (
				message.includes("invalid instruction data") ||
				message.includes("Attempt to debit an account") ||
				message.includes("insufficient funds") ||
				message.includes("IncorrectProgramId") ||
				message.includes("InvalidSeeds")
			) {
				throw new TransactionSendError(message, err);
			}

			if (attempt < config.maxSendRetries) {
				const backoffMs = 300 * attempt;

				console.log(`Retrying in ${backoffMs}ms...`);

				await new Promise<void>((resolve) => {
					setTimeout(resolve, backoffMs);
				});
			}
		}
	}

	throw new TransactionSendError(`Transaction failed after ${config.maxSendRetries} attempts.`, lastError);
}

// ============================================================
// Counter state
// ============================================================

export class CounterState {
	authority: PublicKey;
	counter: bigint;

	constructor(fields: { authority: PublicKey; counter: bigint }) {
		this.authority = fields.authority;
		this.counter = fields.counter;
	}
}

// ============================================================
// Borsh schema
// ============================================================

const counterSchema = {
	struct: {
		authority: { array: { type: "u8", len: 32 } },
		counter: "u64",
	},
} as const;

// ============================================================
// Account fetch
// ============================================================

interface CounterAccountInfo {
	statePda: PublicKey;
	info: Awaited<ReturnType<Connection["getAccountInfo"]>>;
}

async function getCounterAccountInfo(owner: PublicKey): Promise<CounterAccountInfo> {
	const [statePda] = deriveCounterPda(owner);

	try {
		const info = await connection.getAccountInfo(statePda, config.commitment);
		return { statePda, info };
	} catch (cause) {
		throw new AccountFetchError(statePda, cause);
	}
}

// ============================================================
// Decode
// ============================================================

function decodeCounterState(address: PublicKey, data: Uint8Array): CounterState {
	try {
		const decoded = borsh.deserialize(counterSchema, data) as { authority: Uint8Array; counter: bigint };

		return new CounterState({
			authority: new PublicKey(decoded.authority),
			counter: decoded.counter,
		});
	} catch (cause) {
		throw new AccountDecodeError(address, cause);
	}
}

// ============================================================
// Fetch state
// ============================================================

export async function fetchCounterState(owner: PublicKey): Promise<CounterState> {
	const { statePda, info } = await getCounterAccountInfo(owner);

	if (!info) throw new AccountNotFoundError(statePda);

	return decodeCounterState(statePda, info.data);
}

// ============================================================
// Export
// ============================================================

export { deriveCounterPda };


