import type { FocusSettings } from './types';

function isValidHostname(hostname: string): boolean {
  if (hostname.length > 253 || hostname.includes('..') || !hostname.includes('.')) {
    return false;
  }

  const labels = hostname.split('.');

  return labels.every((label) => {
    if (!label || label.length > 63) {
      return false;
    }

    if (label.startsWith('-') || label.endsWith('-')) {
      return false;
    }

    return /^[a-z0-9-]+$/i.test(label);
  });
}

export function normalizeDomainInput(rawValue: string): string | null {
  const trimmed = rawValue.trim().toLowerCase();

  if (!trimmed) {
    return null;
  }

  const withoutWildcard = trimmed.replace(/^\*\./, '');
  const candidate = /^[a-z]+:\/\//.test(withoutWildcard)
    ? withoutWildcard
    : `https://${withoutWildcard}`;

  try {
    const parsed = new URL(candidate);
    const normalized = parsed.hostname.toLowerCase().replace(/\.$/, '');
    const withoutCommonPrefix = normalized.startsWith('www.') ? normalized.slice(4) : normalized;

    if (!isValidHostname(withoutCommonPrefix)) {
      return null;
    }

    return withoutCommonPrefix;
  } catch {
    return null;
  }
}

export function dedupeDomains(domains: string[]): string[] {
  const seen = new Set<string>();
  const normalizedDomains: string[] = [];

  for (const domain of domains) {
    const normalized = normalizeDomainInput(domain);

    if (!normalized || seen.has(normalized)) {
      continue;
    }

    seen.add(normalized);
    normalizedDomains.push(normalized);
  }

  return normalizedDomains;
}

export function getBlockedDomains(settings: FocusSettings): string[] {
  return dedupeDomains(settings.customDomains);
}

function matchesBlockedHostname(hostname: string, blockedDomain: string): boolean {
  return hostname === blockedDomain || hostname.endsWith(`.${blockedDomain}`);
}

export function getBlockedUrlMatch(url: string, blockedDomains: string[]): string | null {
  try {
    const parsed = new URL(url);

    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      return null;
    }

    const hostname = parsed.hostname.toLowerCase();

    for (const blockedDomain of blockedDomains) {
      if (matchesBlockedHostname(hostname, blockedDomain)) {
        return blockedDomain;
      }
    }

    return null;
  } catch {
    return null;
  }
}

export function describeBlockedSources(settings: FocusSettings): string {
  if (settings.customDomains.length === 0) {
    return 'No sites';
  }

  if (settings.customDomains.length === 1) {
    return settings.customDomains[0];
  }

  return `${settings.customDomains.length} sites`;
}
