# CounterOnChain: Counter Client
Next.js frontend for interacting with the Counter Program on Solana.

Program: https://github.com/aaurav/counteronchain_program

# Client Design — Counter On Chain

## 1. Configuration

All client behavior is driven by a single `ClientConfig` object, loaded once at module load and never mutated:

```ts
interface ClientConfig {
	rpcUrl: string;
	programId: PublicKey;
	commitment: Commitment;
	computeUnitLimit: number;
	computeUnitPriceMicroLamports: number;
	maxSendRetries: number;
}
```

`loadConfig()` pulls these from `env.js` (`NEXT_PUBLIC_SOLANA_RPC_URL`, `NEXT_PUBLIC_SOLANA_PROGRAM_ID`, `NEXT_PUBLIC_SOLANA_COMMITMENT`, `NEXT_PUBLIC_SOLANA_CU_LIMIT`, `NEXT_PUBLIC_SOLANA_CU_PRICE`, `NEXT_PUBLIC_SOLANA_MAX_RETRIES`) and fails fast if `programIdStr` isn't a valid `PublicKey` — a malformed program ID throws at import time, not on first transaction.

A single shared `Connection` is built from `config.rpcUrl` + `config.commitment` and reused across the module. There is no per-call connection construction.

The compute unit price/limit live in config rather than being hardcoded per-instruction, so retry/priority-fee tuning is a config change, not a code change.

## 2. Wallet

The client doesn't manage wallet state itself — it accepts a `WalletContextState` (from `@solana/wallet-adapter-react`) as a parameter and defers connection/selection to the UI layer (`page.tsx` via `useWallet()` + `WalletMultiButton`).

Every wallet-dependent action (`initializeCounter`, `incrementCounter` in `counter.ts`) runs the same four guards before building anything:

1. `wallet.connected` is true
2. `wallet.publicKey` exists
3. `wallet.sendTransaction` is actually a function
4. `wallet.publicKey.equals(publicKey)` — the wallet's own key matches the `publicKey` argument the caller passed in

That fourth check is the one worth calling out: it stops a stale closure or mismatched prop from silently signing with the wrong key. Balance reads (`getWalletBalance`) only need `owner: PublicKey` and go straight to `connection.getBalance` — no wallet object required, since reading doesn't need signing capability.

## 3. PDA Derivation

One deterministic function, `deriveCounterPda(owner)`, used everywhere a counter address is needed (instruction building, account fetch, UI display):

```ts
PublicKey.findProgramAddressSync(
	[new TextEncoder().encode("counter"), owner.toBytes()],
	config.programId,
)
```

Seeds: static string `"counter"` + the owner's raw pubkey bytes. This is the per-user shape — one counter account per wallet, address fully determined by `(programId, owner)`, no bump stored client-side (it's discarded via the `[statePda]` destructure — the bump only matters on the program side for signing).

Because this one function is the sole source of the PDA, the client never has two different derivations that could drift apart — `page.tsx`, `getCounterAccountInfo`, and instruction builders all call through it.

## 4. Instruction Construction

Instruction data is a single-byte tag, no Borsh struct needed since neither instruction takes arguments:

```ts
const InstructionTag = { Initialize: 0, Increment: 1 } as const;
function encodeInstruction(tag: number): Buffer {
	return Buffer.from([tag]);
}
```

`buildInitializeIx(owner)` and `buildIncrementIx(owner)` each derive the PDA internally (so callers never pass it in and can't get it wrong) and assemble the account list:

- **Initialize**: `[statePda (writable), owner (signer, writable), SystemProgram (readonly)]` — owner is writable because it pays for account creation; System Program is included because the program will CPI into it to create the account.
- **Increment**: `[statePda (writable), owner (signer, readonly)]` — no System Program needed since nothing is being created; owner is read-only since it's only proving authority, not paying.

Both return a plain `TransactionInstruction`, kept separate from sending — construction has zero side effects and is trivially testable/composable.

## 5. Transaction

`sendIxsWithRetry(owner, walletSendTransaction, instructions)` is the single send path for every instruction in the app. Structure:

- Prepends two `ComputeBudgetProgram` instructions (`setComputeUnitPrice`, `setComputeUnitLimit`) from config, so every transaction carries consistent priority-fee behavior without callers thinking about it.
- Builds a `VersionedTransaction` from a v0 `TransactionMessage` (payer, fresh blockhash, budget + real instructions) — not a legacy `Transaction`.
- Fetches `{ blockhash, lastValidBlockHeight }` fresh on each attempt rather than once up front, since a retry with a stale blockhash is a guaranteed failure.
- Delegates signing to the wallet adapter's own `sendTransaction`, never touching a private key.

## 6. Confirmation & Errors

Retry loop, up to `config.maxSendRetries` attempts:

- If a previous attempt already produced a signature, `checkSignatureStatus` is checked *first* — `"landed-success"` returns immediately (idempotent short-circuit), `"landed-failed"` throws immediately (no point resubmitting a transaction the chain already rejected), `"unknown"` falls through to a fresh submit.
- After submit, `connection.confirmTransaction({ signature, blockhash, lastValidBlockHeight }, commitment)` is awaited; an `err` in the confirmation value throws `TransactionSendError`.
- Errors are split into two classes: a fixed set of deterministic failure substrings (`invalid instruction data`, `Attempt to debit an account`, `insufficient funds`, `IncorrectProgramId`, `InvalidSeeds`) are thrown immediately with no retry, since resending won't change the outcome. Everything else is treated as transient and retried with linear backoff (`300ms * attempt`).
- Four typed error classes (`TransactionSendError`, `AccountFetchError`, `AccountNotFoundError`, `AccountDecodeError`) replace generic `Error`/string checks at call sites, each carrying the relevant `address`/`cause` for debugging.

## 7. State Reading

`fetchCounterState(owner)`:

1. `getCounterAccountInfo` re-derives the PDA and calls `connection.getAccountInfo`, wrapping any RPC failure in `AccountFetchError`.
2. A `null` account (not yet initialized) throws `AccountNotFoundError` — the UI (`page.tsx`) catches this specifically to flip `isInitialized` to `false` and show "Counter is not initialized" rather than treating it as a hard error.
3. `decodeCounterState` runs a fixed Borsh schema (`authority: [u8; 32]`, `counter: u64`) against the raw bytes, wrapping any parse failure in `AccountDecodeError`.

The decoded `CounterState` class exposes `authority: PublicKey` and `counter: bigint` — `bigint` specifically, so the UI never silently loses precision on a large counter value the way it would with `number`.
