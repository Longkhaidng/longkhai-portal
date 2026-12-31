export interface PortalHistoryState {
  __lkPortal: true;
  tab: string;
  sub?: string;
  webSiteId?: string | null;
}

export interface ParsedPortalUrlState {
  tab: string;
  sub?: string;
  webSiteId?: string | null;
  gasScan: boolean;
  gasStationId?: string;
  hasDeepLinkParams: boolean;
}

export function buildPortalUrl(
  tab: string,
  options?: { sub?: string; webSiteId?: string | null }
): string {
  if (options?.webSiteId) {
    return `/?tab=${encodeURIComponent(`web_${options.webSiteId}`)}`;
  }

  const sub = options?.sub?.trim();
  if ((!tab || tab === 'dashboard') && !sub) {
    return '/';
  }

  const params = new URLSearchParams();
  params.set('tab', tab || 'dashboard');
  if (sub) {
    params.set('sub', sub);
  }
  return `/?${params.toString()}`;
}

export function readPortalUrlState(search?: string): ParsedPortalUrlState {
  const rawSearch =
    search !== undefined
      ? search
      : typeof window !== 'undefined'
      ? window.location.search
      : '';
  const urlParams = new URLSearchParams(rawSearch);
  const tabParam = urlParams.get('tab');
  const typeParam = urlParams.get('type');
  const subParam = urlParams.get('sub') || undefined;

  const hasDeepLinkParams = Boolean(
    urlParams.get('id') ||
      urlParams.get('action') ||
      urlParams.get('scan') ||
      urlParams.get('stationId')
  );

  if (tabParam === 'gas_inspection' || urlParams.get('gas') || typeParam === 'gas') {
    return {
      tab: 'gas_inspection',
      sub: subParam,
      webSiteId: null,
      gasScan: urlParams.get('scan') === 'true',
      gasStationId: urlParams.get('stationId') || undefined,
      hasDeepLinkParams,
    };
  }

  if (tabParam) {
    if (tabParam.startsWith('web_')) {
      return {
        tab: tabParam,
        sub: subParam,
        webSiteId: tabParam.slice(4) || null,
        gasScan: false,
        hasDeepLinkParams,
      };
    }
    return {
      tab: tabParam,
      sub: subParam,
      webSiteId: null,
      gasScan: false,
      hasDeepLinkParams,
    };
  }

  if (urlParams.get('pccc')) {
    return {
      tab: 'pccc',
      sub: subParam,
      webSiteId: null,
      gasScan: false,
      hasDeepLinkParams,
    };
  }

  if (typeParam) {
    let mappedTab = 'dashboard';
    if (typeParam === 'leave') mappedTab = 'leave';
    else if (typeParam === 'attendance') mappedTab = 'attendance';
    else if (typeParam === 'gate_pass') mappedTab = 'gate_pass';
    else if (typeParam === 'repair') mappedTab = 'proposals_repair';
    else if (typeParam === 'stationery') mappedTab = 'proposals_stationery';
    else if (typeParam === 'general') mappedTab = 'proposals_general';
    else if (typeParam === 'food' || typeParam === 'food_registration') {
      mappedTab = 'food_registration';
    }
    return {
      tab: mappedTab,
      sub: subParam,
      webSiteId: null,
      gasScan: false,
      hasDeepLinkParams,
    };
  }

  return {
    tab: 'dashboard',
    sub: subParam,
    webSiteId: null,
    gasScan: false,
    hasDeepLinkParams,
  };
}

export function pushPortalHistory(
  tab: string,
  options?: { sub?: string; webSiteId?: string | null; replace?: boolean }
): void {
  if (typeof window === 'undefined') return;
  try {
    const normalizedSub = options?.sub?.trim() || undefined;
    const normalizedWebId = options?.webSiteId ?? null;
    const url = buildPortalUrl(tab, { sub: normalizedSub, webSiteId: normalizedWebId });
    const state: PortalHistoryState = {
      __lkPortal: true,
      tab,
      sub: normalizedSub,
      webSiteId: normalizedWebId,
    };

    if (!options?.replace) {
      const currentState = window.history.state as Partial<PortalHistoryState> | null;
      const currentUrl = window.location.pathname + window.location.search;
      if (
        currentState?.__lkPortal &&
        currentState.tab === state.tab &&
        (currentState.sub || undefined) === state.sub &&
        (currentState.webSiteId ?? null) === state.webSiteId &&
        currentUrl === url
      ) {
        return;
      }
      window.history.pushState(state, '', url);
    } else {
      window.history.replaceState(state, '', url);
    }
  } catch {
    // Ignore history errors in restricted WebViews
  }
}

export function cleanDeepLinkParamsPreserveTab(): void {
  if (typeof window === 'undefined') return;
  try {
    const currentState = window.history.state as Partial<PortalHistoryState> | null;
    const parsed = readPortalUrlState(window.location.search);
    const tab = (currentState?.__lkPortal && currentState.tab) || parsed.tab || 'dashboard';
    const sub =
      (currentState?.__lkPortal ? currentState.sub : undefined) || parsed.sub || undefined;
    const webSiteId =
      currentState?.__lkPortal && currentState.webSiteId !== undefined
        ? currentState.webSiteId
        : parsed.webSiteId ?? null;
    const nextUrl = buildPortalUrl(tab, { sub, webSiteId });
    window.history.replaceState(
      {
        ...(currentState || {}),
        __lkPortal: true,
        tab,
        sub,
        webSiteId,
      } satisfies PortalHistoryState,
      '',
      nextUrl
    );
  } catch {
    // Ignore history errors in restricted WebViews
  }
}
