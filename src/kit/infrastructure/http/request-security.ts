export interface RequestLimiter { limit(options: { key: string }): Promise<{ success: boolean }> }

/** Deliberately narrow: public /.well-known resources remain available. The build also rejects these files. */
export function sensitivePath(pathname: string): boolean {
  let path: string;
  try { path = decodeURIComponent(pathname).toLowerCase(); } catch { return true; }
  return /(?:^|\/)\.(?:env(?:[./-]|$)|git(?:[/-]|$)|aws(?:\/|$)|npmrc$|git-credentials$)/.test(path)
    || /(?:^|\/)(?:terraform\.tfstate(?:\..*)?|service[_-]?account(?:key)?\.json|gcp-credentials\.json)$/.test(path);
}
