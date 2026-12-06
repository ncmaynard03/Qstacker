const KEYS = {
    clientId: 'qstacker_client_id',
    accessToken: 'qstacker_access_token',
    refreshToken: 'qstacker_refresh_token',
    expiresAt: 'qstacker_expires_at',
    verifier: 'qstacker_pkce_verifier',
};

const SCOPES = [
    'user-read-private',
    'user-read-playback-state',
    'user-modify-playback-state',
    'user-read-currently-playing',
    'playlist-read-private',
    'playlist-read-collaborative',
    'playlist-modify-public',
    'playlist-modify-private',
    'user-library-read',
    'user-library-modify',
].join(' ');

export class AuthExpiredError extends Error {}

const ENV_CLIENT_ID = (import.meta.env.VITE_SPOTIFY_CLIENT_ID || '').trim();
const ENV_REDIRECT_URI = import.meta.env.DEV ? (import.meta.env.VITE_REDIRECT_URI || '').trim() : '';

export const getClientId = (): string =>
    localStorage.getItem(KEYS.clientId) || ENV_CLIENT_ID;

const CLIENT_ID_PATTERN = /^[0-9a-f]{32}$/i;

export const isValidClientId = (id: string): boolean => CLIENT_ID_PATTERN.test(id.trim());

export function saveClientId(id: string): boolean {
    const next = id.trim();
    const changed = next !== getClientId();
    localStorage.setItem(KEYS.clientId, next);
    if (changed) logout();
    return changed;
}

export function redirectUri(): string {
    if (ENV_REDIRECT_URI) return ENV_REDIRECT_URI;
    const path = window.location.pathname.replace(/index[.]html$/, '');
    return window.location.origin + (path === '/' ? '' : path);
}

function base64url(buf: ArrayBuffer) {
    return btoa(String.fromCharCode(...new Uint8Array(buf)))
        .replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

async function sha256(str: string) {
    return crypto.subtle.digest('SHA-256', new TextEncoder().encode(str));
}

function randomVerifier(len = 64) {
    const arr = new Uint8Array(len);
    crypto.getRandomValues(arr);
    return base64url(arr.buffer).slice(0, len);
}

export async function login() {
    const clientId = getClientId();
    if (!clientId) throw new Error('No Client ID set');

    const verifier = randomVerifier();
    const challenge = base64url(await sha256(verifier));
    localStorage.setItem(KEYS.verifier, verifier);

    const params = new URLSearchParams({
        client_id: clientId,
        response_type: 'code',
        redirect_uri: redirectUri(),
        code_challenge_method: 'S256',
        code_challenge: challenge,
        scope: SCOPES,
    });
    window.location.href = `https://accounts.spotify.com/authorize?${params}`;
}

export async function handleCallback(code: string) {
    const verifier = localStorage.getItem(KEYS.verifier);
    if (!verifier) throw new Error('missing pkce verifier');

    const res = await fetch('https://accounts.spotify.com/api/token', {
        method: 'POST',
        headers: {'Content-Type': 'application/x-www-form-urlencoded'},
        body: new URLSearchParams({
            client_id: getClientId(),
            grant_type: 'authorization_code',
            code,
            redirect_uri: redirectUri(),
            code_verifier: verifier,
        }),
    });
    if (!res.ok) throw new Error(`token exchange failed: ${res.status}`);
    storeTokens(await res.json());
    localStorage.removeItem(KEYS.verifier);
}

let refreshInFlight: Promise<void> | null = null;

export function refreshAccessToken(): Promise<void> {
    if (!refreshInFlight) {
        refreshInFlight = performRefresh().finally(() => {
            refreshInFlight = null;
        });
    }
    return refreshInFlight;
}

async function performRefresh() {
    const refreshToken = localStorage.getItem(KEYS.refreshToken);
    if (!refreshToken) throw new AuthExpiredError();

    const res = await fetch('https://accounts.spotify.com/api/token', {
        method: 'POST',
        headers: {'Content-Type': 'application/x-www-form-urlencoded'},
        body: new URLSearchParams({
            client_id: getClientId(),
            grant_type: 'refresh_token',
            refresh_token: refreshToken,
        }),
    });

    if (!res.ok) {
        const body = await res.json().catch(() => ({}));
        if (body.error === 'invalid_grant') {
            logout();
            throw new AuthExpiredError();
        }
        throw new Error(`refresh failed: ${res.status}`);
    }
    storeTokens(await res.json());
}

export async function getValidAccessToken(): Promise<string> {
    const expiresAt = Number(localStorage.getItem(KEYS.expiresAt) ?? 0);
    if (Date.now() > expiresAt - 30_000) {
        await refreshAccessToken();
    }
    const token = localStorage.getItem(KEYS.accessToken);
    if (!token) throw new AuthExpiredError();
    return token;
}

function storeTokens(t: any) {
    localStorage.setItem(KEYS.accessToken, t.access_token);
    localStorage.setItem(KEYS.expiresAt, String(Date.now() + t.expires_in * 1000));
    if (t.refresh_token) localStorage.setItem(KEYS.refreshToken, t.refresh_token);
}

export const getAccessToken = () => localStorage.getItem(KEYS.accessToken);
export const isLoggedIn = () => !!getAccessToken();

export function logout() {
    [KEYS.accessToken, KEYS.refreshToken, KEYS.expiresAt, KEYS.verifier].forEach(k => localStorage.removeItem(k));
}