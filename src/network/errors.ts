export type ApiErrorKind =
    | 'bad-request'
    | 'auth'
    | 'forbidden'
    | 'premium-required'
    | 'not-found'
    | 'no-device'
    | 'rate-limited'
    | 'server'
    | 'network'
    | 'bad-response';

export class ApiError extends Error {
    kind: ApiErrorKind;
    status: number;
    reason?: string;
    retryAfterMs?: number;

    constructor(kind: ApiErrorKind, status: number, message: string, reason?: string, retryAfterMs?: number) {
        super(message);
        this.name = 'ApiError';
        this.kind = kind;
        this.status = status;
        this.reason = reason;
        this.retryAfterMs = retryAfterMs;
    }
}

function classify(status: number, message: string, reason?: string): ApiErrorKind {
    if (status === 401) return 'auth';
    if (status === 403) {
        return reason === 'PREMIUM_REQUIRED' || /premium required/i.test(message) ? 'premium-required' : 'forbidden';
    }
    if (status === 404) {
        return reason === 'NO_ACTIVE_DEVICE' || /device not found|no active device/i.test(message) ? 'no-device' : 'not-found';
    }
    if (status === 429) return 'rate-limited';
    if (status >= 500) return 'server';
    if (status >= 400) return 'bad-request';
    return 'bad-response';
}

export async function toApiError(res: Response): Promise<ApiError> {
    const text = await res.text().catch(() => '');
    let message = text || res.statusText || `HTTP ${res.status}`;
    let reason: string | undefined;
    try {
        const body = JSON.parse(text);
        if (typeof body?.error?.message === 'string') message = body.error.message;
        if (typeof body?.error?.reason === 'string') reason = body.error.reason;
    } catch {
    }
    const header = Number(res.headers.get('Retry-After'));
    const retryAfterMs = Number.isFinite(header) && header > 0 ? header * 1000 : undefined;
    return new ApiError(classify(res.status, message, reason), res.status, message, reason, retryAfterMs);
}