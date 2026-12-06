import {AuthExpiredError, logout} from "./auth.tsx";
import {ApiError} from "./errors.ts";
import {state} from "../state/state.ts";

export function needsLogin(e: unknown): boolean {
    return e instanceof AuthExpiredError || (e instanceof ApiError && e.kind === 'auth');
}

export function describeError(e: unknown): string {
    if (needsLogin(e)) return 'Your Spotify session expired. Log in again.';
    if (e instanceof ApiError) {
        switch (e.kind) {
            case 'premium-required':
                return 'Spotify Premium is required to control playback.';
            case 'no-device':
                return 'No active Spotify device. Open Spotify on a device and start playing, then try again.';
            case 'rate-limited':
                return 'Spotify is rate limiting requests. Try again in a moment.';
            case 'server':
                return 'Spotify is having problems. Try again shortly.';
            case 'network':
                return 'Network problem. Check your connection.';
            case 'bad-response':
                return 'Spotify sent an unexpected response.';
            case 'forbidden':
                if (/not registered/i.test(e.message)) {
                    return 'This Spotify account is not allowlisted on your Developer Dashboard app.';
                }
                if (e.reason === 'NO_NEXT_TRACK' || e.reason === 'NO_PREV_TRACK' || /restriction violated/i.test(e.message)) {
                    return 'Spotify does not allow that right now, for example when there is no next or previous track.';
                }
                return 'Spotify refused the request.';
            case 'not-found':
                return 'Spotify could not find that.';
            case 'bad-request':
                return 'Spotify rejected the request.';
        }
    }
    return 'Something went wrong.';
}

export function reportError(source: string, e: unknown) {
    console.error(`[${source}]`, e);
    if (needsLogin(e)) {
        logout();
        state.setLoggedIn(false);
        state.setAuthExpired(true);
        return;
    }
    state.setProblem(source, describeError(e));
}

export async function runAction<T>(source: string, fn: () => Promise<T>): Promise<T | undefined> {
    state.setProblem(source, null);
    try {
        return await fn();
    } catch (e) {
        reportError(source, e);
        if (!needsLogin(e)) setTimeout(() => state.setProblem(source, null), 8000);
        return undefined;
    }
}