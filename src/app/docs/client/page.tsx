import fs from "node:fs/promises";
import path from "node:path";
import { MarkdownDoc } from "@/components/MarkdownDoc";

// Server component: reads the .md source at request time (dev) / build time (prod
// static rendering), no client JS needed to display it.
export default async function ClientDesignDocPage() {
	const filePath = path.join(process.cwd(), "src", "docs", "client-design.md");
	const source = await fs.readFile(filePath, "utf-8");

	return <MarkdownDoc source={source} />;
}
