# Program Design — Counter On Chain

## 1. State

One struct, `CounterState` (`state.rs`), Borsh-serialized:

```rust
pub struct CounterState {
	pub authority: Pubkey,
	pub counter: u64,
}
```

- `authority` — the wallet allowed to increment this counter. Stored explicitly rather than relying on "whoever the PDA seed encodes," because the seed encodes the *owner used at derivation time* — storing `authority` in the account data is what `process_increment` actually checks against, independent of how the caller re-derived the address.
- `counter` — the value itself, `u64`.

Classification: **per-user**. Exactly one `CounterState` account per wallet, address fully determined by `(program_id, owner_pubkey)`. No global or per-relationship state exists in this program.

Fixed size: 40 bytes (32-byte `Pubkey` + 8-byte `u64`), allocated exactly once at `Initialize` — there's no realloc path since nothing about the struct grows.

## 2. Instructions

```rust
pub enum Instructions {
	Initialize,
	Increment,
}
```

Both are unit variants — no embedded arguments, so `instruction_data` is just the Borsh-encoded enum tag (0 or 1) and nothing more.

- **Initialize** — the creation verb. Allocates the PDA via CPI to System Program, sets `authority = payer`, `counter = 0`.
- **Increment** — the sole mutation verb. `counter += 1`, gated by authority.

Out of scope (by omission, not yet built): no `Decrement`, no `Reset`, no `Close`/rent-reclaim, no transfer-of-authority. The account, once created, lives forever at its current-or-higher value under its original authority.

## 3. Accounts (per instruction)

**Initialize** — `[counter_account, payer, system_program]`:

| Account | Signer | Writable | Notes |
|---|---|---|---|
| `counter_account` | no | yes | PDA being created; not a signer itself (program signs for it via `invoke_signed`) |
| `payer` | yes | yes | pays rent for the new account |
| `system_program` | no | no | invoked via CPI to create the account |

**Increment** — `[counter_account, payer]`:

| Account | Signer | Writable | Notes |
|---|---|---|---|
| `counter_account` | no | yes | existing PDA being mutated |
| `payer` | yes | no | not writable — no lamports move, only proving authority |

Note the asymmetry: `payer` is writable in Initialize (debited for rent) but read-only in Increment (nothing is paid). This is a direct, correct reflection of what each instruction actually does to that account.

## 4. Validation

**Initialize**, in order:
1. `payer.is_signer` — else `MissingRequiredSignature`
2. `counter_account.is_writable` — else `InvalidAccountData`
3. `system_program.key == SYSTEM_PROGRAM_ID` — checked explicitly rather than trusting the client passed the right account in that slot; else `IncorrectProgramId`
4. Re-derive the PDA from `[b"counter", payer.key]` and compare to the client-supplied `counter_account.key` — else `InvalidSeeds`. This is the check that stops a client from pointing `counter_account` at an arbitrary writable account.
5. `counter_account.owner == SYSTEM_PROGRAM_ID` — i.e. the account doesn't exist yet under this program. Else `AccountAlreadyInitialized`. This is what makes Initialize non-destructive: without it, a second `Initialize` call would CPI-create over an already-initialized account and wipe its `counter`.

**Increment**, in order:
1. `payer.is_signer` — else `MissingRequiredSignature`
2. `counter_account.is_writable` — else `InvalidAccountData`
3. `counter_account.owner == program_id` — confirms this program actually owns the account (i.e. it went through Initialize), else `IncorrectProgramId`
4. Deserialize `CounterState`, then `counter_state.authority == *payer.key` — else `MissingRequiredSignature`. This is the authority check — the one thing standing between "any signer" and "only the wallet that created this counter."
5. `counter.checked_add(1)` — arithmetic overflow is caught explicitly rather than silently wrapping, else `ArithmeticOverflow`.

Note what Increment does *not* re-check: it doesn't re-derive the PDA from seeds the way Initialize does. It relies on the ownership check (step 3) plus the stored `authority` (step 4) instead — since by the time an account is owned by this program, its address was already validated once, at Initialize.

## 5. PDA Design

Single seed shape, wallet-pubkey (per-user):

```rust
let seeds = &[b"counter", payer.key.as_ref()];
let (expected_pda, bump) = Pubkey::find_program_address(seeds, program_id);
```

- Static prefix `b"counter"` — namespaces this account type within the program (relevant if more PDA types get added later).
- `payer.key.as_ref()` — the owning wallet's raw bytes, giving exactly one counter per wallet.
- Bump is computed at Initialize and immediately re-used in the same call, as `&[bump]`, to build the signer seeds for `invoke_signed` — it is not stored in `CounterState` for later reuse. Any future instruction that needs to sign as this PDA would re-derive the bump via `find_program_address` again rather than reading it from state.

## 6. State Transitions

```
[no account] --Initialize--> { authority: payer, counter: 0 } --Increment--> { authority: payer, counter: 1 } --Increment--> ...
```

- **Uninitialized → Initialized**: gated by the owner-is-System-Program check (step 5 above). One-directional, no path back to uninitialized (no `Close` instruction exists yet).
- **Initialized → Initialized (counter+1)**: gated by the authority check. `authority` itself is immutable post-creation — there is no instruction that changes it, so a `CounterState` account's authority is fixed for the account's lifetime.
- No terminal/closed state exists. The account persists indefinitely once created.

## 7. CPIs

Exactly one CPI in the whole program, in `process_initialize`:

```rust
let create_ix = system_instruction::create_account(
	payer.key,
	counter_account.key,
	lamports,
	space as u64,
	program_id,
);
invoke_signed(&create_ix, account_ref, all_signers)?;
```

- **System Program `create_account`** — funds and allocates the PDA, setting its owner to this program in the same call.
- `invoke_signed` (not plain `invoke`) because the account being created is a PDA with no private key — the program must supply the seeds (`counter_seeds` including the bump) so runtime can derive and authorize on the PDA's behalf.
- `Increment` makes no CPIs at all — it only mutates data already owned by this program, which needs no cross-program authorization.
