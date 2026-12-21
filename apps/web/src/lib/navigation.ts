const DEFAULT_DESTINATION = '/dashboard';

/** Accepts only same-site relative paths, so a crafted link cannot redirect off the portal. */
export function safeCallbackUrl(value: string | undefined): string {
  if (!value || !value.startsWith('/') || value.startsWith('//') || value.includes('\\')) {
    return DEFAULT_DESTINATION;
  }
  return value;
}
