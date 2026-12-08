const CSP_REPORT_ONLY_DIRECTIVES = [
  "default-src 'self'", "base-uri 'self'", "object-src 'none'", "frame-ancestors 'self'",
  "script-src 'self' https://challenges.cloudflare.com",
  "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
  "font-src 'self' data: https://fonts.gstatic.com",
  "img-src 'self' data: blob: https://*.supabase.co",
  "connect-src 'self' https://*.supabase.co wss://*.supabase.co https://challenges.cloudflare.com",
  "frame-src https://challenges.cloudflare.com", "worker-src 'self' blob:",
  "form-action 'self' https://checkout.stripe.com",
] as const;

const CSP_REPORT_ONLY_NO_REPORT = CSP_REPORT_ONLY_DIRECTIVES.join('; ');

export const SECURITY_HEADERS: Readonly<Record<string, string>> = {
  'X-Content-Type-Options': 'nosniff',
  'X-Frame-Options': 'SAMEORIGIN',
  'Referrer-Policy': 'strict-origin-when-cross-origin',
  'Permissions-Policy': 'camera=(), microphone=(), geolocation=(), payment=()',
  'Strict-Transport-Security': 'max-age=15552000',
  'Content-Security-Policy': "base-uri 'self'; object-src 'none'; frame-ancestors 'self'",
  'Content-Security-Policy-Report-Only': [...CSP_REPORT_ONLY_DIRECTIVES, 'report-uri /api/security/csp-report'].join('; '),
};

export function withSecurityHeaders(
  response: Response,
  { reportCsp = true }: { readonly reportCsp?: boolean } = {},
): Response {
  const secured = new Response(response.body, response);
  for (const [name, value] of Object.entries(SECURITY_HEADERS)) {
    secured.headers.set(name, name === 'Content-Security-Policy-Report-Only' && !reportCsp ? CSP_REPORT_ONLY_NO_REPORT : value);
  }
  return secured;
}
