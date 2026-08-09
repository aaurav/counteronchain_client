import fs from "node:fs/promises";
import path from "node:path";
import { MarkdownDoc } from "@/components/MarkdownDoc";

export default async function ProgramDesignDocPage() {
	const filePath = path.join(process.cwd(), "src", "docs", "program-design.md");
	const source = await fs.readFile(filePath, "utf-8");

	return <MarkdownDoc source={source} />;
}
