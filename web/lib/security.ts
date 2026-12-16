/**
 * Security headers, modelled on JIJ Werkplezier (lib/beveiliging.ts there). A static Content Security Policy
 * without a nonce: a nonce would make every page dynamic. Next.js puts React's data in inline scripts, so
 * scripts need 'unsafe-inline'; that is a known weakening. The gain is in connect-src, img-src, frame-ancestors
 * and form-action: the browser only talks to this site, never to the model service or another party.
 */
type Rules = Record<string, string[]>;

function policy(rules: Rules): string {
  return Object.entries(rules)
    .map(([name, sources]) => (sources.length > 0 ? `${name} ${sources.join(" ")}` : name))
    .join("; ");
}

/** Hero portraits and rank badges come from the Deadlock API's public image bucket. */
export const imageHost = "assets-bucket.deadlock-api.com";

type Options = {
  /** next dev needs 'unsafe-eval' for React's error overlay. */
  development?: boolean;
  /** Only on Vercel, where everything runs over https; locally it would rewrite localhost to https. */
  https?: boolean;
};

export function contentSecurityPolicy({ development = false, https = false }: Options = {}): string {
  return policy({
    "default-src": ["'self'"],
    "script-src": ["'self'", "'unsafe-inline'", ...(development ? ["'unsafe-eval'"] : [])],
    "style-src": ["'self'", "'unsafe-inline'"],
    // Portraits normally arrive through next/image on our own domain; the bucket is allowed as a fallback.
    "img-src": ["'self'", "data:", "blob:", `https://${imageHost}`],
    "font-src": ["'self'"],
    "connect-src": ["'self'"],
    "frame-src": ["'none'"],
    "frame-ancestors": ["'none'"],
    "form-action": ["'self'"],
    "base-uri": ["'self'"],
    "object-src": ["'none'"],
    ...(https ? { "upgrade-insecure-requests": [] } : {}),
  });
}

/** For every route. */
export const fixedHeaders = [
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "X-Frame-Options", value: "DENY" },
  { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=(), payment=(), usb=(), browsing-topics=()" },
];
