import { writeFileSync } from "node:fs";

/** Two-space JSON with every object or array that holds no other on one line: short, and still readable in a diff. */
export function compactJson(value: unknown): string {
  // Only white space with a line break goes: JSON writes a line break in a text as \n, so texts stay as they are.
  const oneLine = (leaf: string) => leaf.replace(/^\[\n\s*/, "[").replace(/\n\s*\]$/, "]").replace(/\n\s*/g, " ");
  return `${JSON.stringify(value, null, 2).replace(/\{[^{}[\]]*\}|\[[^{}[\]]*\]/g, oneLine)}\n`;
}

export function writeJson(file: string, value: unknown) {
  writeFileSync(file, compactJson(value));
}
