export function extractWidgetHostname(originOrReferer?: string): string | null {
  if (!originOrReferer) return null;

  try {
    return new URL(originOrReferer).hostname.toLowerCase().replace(/\.$/, '');
  } catch {
    return null;
  }
}

export function isWidgetDomainAllowed(
  requestHost: string | null,
  allowedDomains: readonly string[],
  isProduction: boolean
): boolean {
  if (allowedDomains.length === 0) return !isProduction;
  if (!requestHost) return false;

  if (!isProduction && (requestHost === 'localhost' || requestHost === '127.0.0.1')) {
    return true;
  }

  return allowedDomains.some((rawDomain) => {
    const domain = rawDomain.toLowerCase().replace(/\.$/, '');
    return requestHost === domain || requestHost.endsWith(`.${domain}`);
  });
}
