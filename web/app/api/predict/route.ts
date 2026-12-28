import { predict } from "@/lib/model";
import { PredictRequestSchema } from "@/lib/schemas";

/** A full draft is about 1.5 KB, so anything far bigger is not a prediction request. */
const MAX_BODY_BYTES = 16_384;

const refuse = (status: number, detail: string | string[]) => Response.json({ error: "invalid_request", detail }, { status });

/** POST /api/predict: the win chance for two teams and a draft. The browser asks for it after every step. */
export async function POST(request: Request) {
  // Checked before and after reading: the header can be missing or wrong.
  const declared = Number(request.headers.get("content-length"));
  const text = declared > MAX_BODY_BYTES ? null : await request.text();
  if (text === null || text.length > MAX_BODY_BYTES) return refuse(413, "The body is too large.");
  let body: unknown;
  try {
    body = JSON.parse(text);
  } catch {
    return refuse(400, "The body is not JSON.");
  }
  const parsed = PredictRequestSchema.safeParse(body);
  if (!parsed.success) return refuse(400, parsed.error.issues.slice(0, 3).map((issue) => issue.message));
  return Response.json(await predict(parsed.data), { headers: { "cache-control": "no-store" } });
}
