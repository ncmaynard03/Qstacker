type Scenario = {
    status?: number;
    body?: unknown;
    headers?: Record<string, string>;
    delayMs?: number;
    throwNetwork?: boolean;
    passthrough?: boolean;
};

type Rule = { scenario: string; match?: string; method?: string; remaining: number };

const apiError = (status: number, message: string, reason?: string) => ({
    error: {status, message, ...(reason ? {reason} : {})},
});

const SCENARIOS: Record<string, Scenario> = {
    'bad-request': {status: 400, body: apiError(400, 'Bad request')},
    'expired-token': {status: 401, body: apiError(401, 'Missing/invalid/expired access token')},
    'forbidden': {status: 403, body: apiError(403, 'Forbidden')},
    'not-registered': {status: 403, body: apiError(403, 'User not registered in the Developer Dashboard')},
    'premium-required': {status: 403, body: apiError(403, 'Player command failed: Premium required', 'PREMIUM_REQUIRED')},
    'not-found': {status: 404, body: apiError(404, 'Not found')},
    'device-not-found': {status: 404, body: apiError(404, 'Device not found')},
    'no-active-device': {status: 404, body: apiError(404, 'Player command failed: No active device found', 'NO_ACTIVE_DEVICE')},
    'rate-limited': {status: 429, body: apiError(429, 'API rate limit exceeded'), headers: {'Retry-After': '3'}},
    'rate-limited-no-header': {status: 429, body: apiError(429, 'API rate limit exceeded')},
    'server-error': {status: 500, body: apiError(500, 'Server error.')},
    'bad-gateway': {status: 502, body: apiError(502, 'Bad gateway')},
    'unavailable': {status: 503, body: apiError(503, 'Service unavailable')},
    'garbage-body': {status: 200, body: 'aCKpMSdZb8pCsHFvQr_FHPKMt_A'},
    'network': {throwNetwork: true},
    'slow': {delayMs: 8000, passthrough: true},
};

let rules: Rule[] = [];

export const faults = {
    scenarios: () => Object.keys(SCENARIOS),
    set(scenario: string, opts: { match?: string; method?: string; times?: number } = {}) {
        if (!SCENARIOS[scenario]) throw new Error(`unknown scenario: ${scenario}`);
        rules.push({
            scenario,
            match: opts.match,
            method: opts.method?.toUpperCase(),
            remaining: opts.times ?? Infinity,
        });
    },
    clear() {
        rules = [];
    },
    list: () => rules.map(r => ({...r})),
};

export async function faultyFetch(url: string, init: RequestInit = {}): Promise<Response> {
    const method = (init.method ?? 'GET').toUpperCase();
    const rule = rules.find(r =>
        r.remaining > 0
        && (!r.match || url.includes(r.match))
        && (!r.method || r.method === method)
    );
    if (!rule) return fetch(url, init);

    rule.remaining--;
    const s = SCENARIOS[rule.scenario];
    if (s.delayMs) await new Promise(resolve => setTimeout(resolve, s.delayMs));
    if (s.throwNetwork) throw new TypeError('Failed to fetch');
    if (s.passthrough) return fetch(url, init);

    const body = typeof s.body === 'string' ? s.body : JSON.stringify(s.body ?? {});
    return new Response(body, {status: s.status ?? 500, headers: s.headers});
}

if (import.meta.env.DEV) (window as any).fakeApi = faults;