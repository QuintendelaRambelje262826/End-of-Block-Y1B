import { writeFileSync } from "node:fs";

/** Two-space JSON with every object or array that holds no other on one line: short, and still readable in a diff. */
export function compactJson(value: unknown): string {
  const oneLine = (leaf: string) => leaf.replace(/\s*\n\s*/g, " ").replace(/^\[ /, "[").replace(/ \]$/, "]");
  return `${JSON.stringify(value, null, 2).replace(/\{[^{}[\]]*\}|\[[^{}[\]]*\]/g, oneLine)}\n`;
}

export function writeJson(file: string, value: unknown) {
  writeFileSync(file, compactJson(value));
}
