import { createEnv } from "@t3-oss/env-nextjs";
import { z } from "zod";

export const env = createEnv({
	server: {
		NODE_ENV: z.enum(["development", "test", "production"]),
	},
	client: {
		NEXT_PUBLIC_SOLANA_RPC_URL: z.string().url(),
		NEXT_PUBLIC_SOLANA_PROGRAM_ID: z.string(),
		NEXT_PUBLIC_SOLANA_CU_LIMIT: z.coerce.number(),
		NEXT_PUBLIC_SOLANA_CU_PRICE: z.coerce.number(),
		NEXT_PUBLIC_SOLANA_MAX_RETRIES: z.coerce.number(),
		NEXT_PUBLIC_SOLANA_COMMITMENT: z.enum(["processed", "confirmed", "finalized"]),
	},
	runtimeEnv: {
		NODE_ENV: process.env.NODE_ENV,
		NEXT_PUBLIC_SOLANA_RPC_URL: process.env.NEXT_PUBLIC_SOLANA_RPC_URL,
		NEXT_PUBLIC_SOLANA_PROGRAM_ID: process.env.NEXT_PUBLIC_SOLANA_PROGRAM_ID,
		NEXT_PUBLIC_SOLANA_CU_LIMIT: process.env.NEXT_PUBLIC_SOLANA_CU_LIMIT,
		NEXT_PUBLIC_SOLANA_CU_PRICE: process.env.NEXT_PUBLIC_SOLANA_CU_PRICE,
		NEXT_PUBLIC_SOLANA_MAX_RETRIES: process.env.NEXT_PUBLIC_SOLANA_MAX_RETRIES,
		NEXT_PUBLIC_SOLANA_COMMITMENT: process.env.NEXT_PUBLIC_SOLANA_COMMITMENT,
	},
	skipValidation: !!process.env.SKIP_ENV_VALIDATION,
	emptyStringAsUndefined: true,
});
