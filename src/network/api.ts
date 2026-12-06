import {getValidAccessToken, refreshAccessToken} from "./auth.tsx";
import {constructTrack, type Track, type Playlist} from "../state/types.tsx";
import {ApiError, toApiError} from "./errors.ts";
import {faultyFetch} from "./faults.ts";

const LIKED_SONGS_ID = '__liked_songs__';
const API_BASE = 'https://api.spotify.com/v1';
const MAX_RETRIES = 2;
const MAX_RATE_LIMIT_WAIT_MS = 10_000;
const DEFAULT_RATE_LIMIT_WAIT_MS = 3_000;

export const STAGED_PLAYLIST_NAME = 'qstacker staged';
const STAGED_PLAYLIST_KEY = 'qstacker_staged_playlist_id';
const PLAYLIST_WRITE_CHUNK = 100;

const transport = import.meta.env.DEV
    ? faultyFetch
    : (url: string, init: RequestInit) => fetch(url, init);

const sleep = (ms: number) => new Promise<void>(resolve => setTimeout(resolve, ms));
const backoff = (attempt: number) => 500 * 2 ** attempt;

type ItemsCacheEntry = { data: Track[]; snapshotId: string | null; cachedAt: number };

class ApiController {
    private trackCache = new Map<string, Track>();
    private itemsCache = new Map<string, ItemsCacheEntry>();
    private likedSongsTtlMs = 5 * 60_000;

    constructor() {
        console.log("New api!!!");
    }

    async getTrackCached(id: string): Promise<Track> {
        if (this.trackCache.has(id)) return this.trackCache.get(id)!;

        const res = await this.request(`/tracks/${id}`);
        const track = constructTrack(res);
        this.trackCache.set(id, track);
        return track;
    }

    async getPlaylistItemsCached(playlist: Playlist): Promise<Track[]> {
        const cached = this.itemsCache.get(playlist.id);

        if (playlist.id === LIKED_SONGS_ID) {
            if (cached && Date.now() - cached.cachedAt < this.likedSongsTtlMs) {
                return cached.data;
            }
            const items = await this.fetchAllPages('/me/tracks?limit=50');
            this.itemsCache.set(playlist.id, {data: items, snapshotId: null, cachedAt: Date.now()});
            return items;
        }

        if (cached && cached.snapshotId === playlist.snapshotId) {
            return cached.data;
        }
        const path = playlist.itemsLink.replace(API_BASE, '');
        const items = await this.fetchAllPages(path);
        this.itemsCache.set(playlist.id, {data: items, snapshotId: playlist.snapshotId, cachedAt: Date.now()});
        return items;
    }

    private async fetchAllPages(path: string): Promise<Track[]> {
        const tracks: Track[] = [];
        let next: string | null = path;

        while (next) {
            const res: any = await this.request(next);
            res.items.forEach((entry: any) => {
                try {
                    tracks.push(constructTrack(entry.track ?? entry));
                } catch {
                }
            });
            next = res.next ? res.next.replace(API_BASE, '') : null;
        }

        return tracks;
    }

    private async request(path: string, options: RequestInit = {}, parse: boolean = true) {
        const method = (options.method ?? 'GET').toUpperCase();
        const safeToRetry = method === 'GET';
        let retries = 0;
        let refreshed = false;
        let waitedOnRateLimit = false;

        while (true) {
            const token = await getValidAccessToken();
            const started = performance.now();
            let res: Response;
            try {
                res = await transport(`${API_BASE}${path}`, {
                    ...options,
                    headers: {Authorization: `Bearer ${token}`, 'Content-Type': 'application/json', ...options.headers},
                });
            } catch {
                if (safeToRetry && retries < MAX_RETRIES) {
                    await sleep(backoff(retries++));
                    continue;
                }
                throw new ApiError('network', 0, 'Network request failed');
            }

            if (import.meta.env.DEV && method !== 'GET') {
                console.log(
                    `[api] ${method} ${path} -> ${res.status} (${Math.round(performance.now() - started)}ms)`,
                    options.body ? String(options.body).slice(0, 300) : ''
                );
            }

            if (res.ok) {
                if (!parse) return;
                const text = await res.text();
                if (!text) return null;
                try {
                    return JSON.parse(text);
                } catch {
                    throw new ApiError('bad-response', res.status, 'Response was not valid JSON');
                }
            }

            const err = await toApiError(res);

            if (err.kind === 'auth' && !refreshed) {
                refreshed = true;
                await refreshAccessToken();
                continue;
            }

            if (err.kind === 'rate-limited' && !waitedOnRateLimit) {
                const wait = err.retryAfterMs ?? DEFAULT_RATE_LIMIT_WAIT_MS;
                if (wait <= MAX_RATE_LIMIT_WAIT_MS) {
                    waitedOnRateLimit = true;
                    await sleep(wait);
                    continue;
                }
            }

            if (err.kind === 'server' && safeToRetry && retries < MAX_RETRIES) {
                await sleep(backoff(retries++));
                continue;
            }

            throw err;
        }
    }

    private async ensureStagedPlaylist(forceNew = false): Promise<string> {
        if (!forceNew) {
            const stored = localStorage.getItem(STAGED_PLAYLIST_KEY);
            if (stored) return stored;
            const found = (await this.getPlaylists())?.items?.find((p: any) => p?.name === STAGED_PLAYLIST_NAME);
            if (found) {
                localStorage.setItem(STAGED_PLAYLIST_KEY, found.id);
                return found.id;
            }
        }
        const created = await this.request('/me/playlists', {
            method: 'POST',
            body: JSON.stringify({
                name: STAGED_PLAYLIST_NAME,
                public: false,
                description: 'Managed by qstacker. Overwritten whenever you play staged tracks.',
            }),
        });
        localStorage.setItem(STAGED_PLAYLIST_KEY, created.id);
        return created.id;
    }

    private async writePlaylist(playlistId: string, uris: string[]) {
        await this.request(
            `/playlists/${playlistId}/items`,
            {method: 'PUT', body: JSON.stringify({uris: uris.slice(0, PLAYLIST_WRITE_CHUNK)})},
            false
        );
        for (let i = PLAYLIST_WRITE_CHUNK; i < uris.length; i += PLAYLIST_WRITE_CHUNK) {
            await this.request(
                `/playlists/${playlistId}/items`,
                {method: 'POST', body: JSON.stringify({uris: uris.slice(i, i + PLAYLIST_WRITE_CHUNK)})},
                false
            );
        }
    }

    async setStagedPlaylist(uris: string[]): Promise<string> {
        let id = await this.ensureStagedPlaylist();
        try {
            await this.writePlaylist(id, uris);
        } catch (e) {
            if (!(e instanceof ApiError) || (e.kind !== 'not-found' && e.kind !== 'forbidden')) throw e;
            id = await this.ensureStagedPlaylist(true);
            await this.writePlaylist(id, uris);
        }
        this.itemsCache.delete(id);
        return id;
    }

    getMe() {
        return this.request('/me');
    }

    getLikedSongsMeta() {
        return this.request('/me/tracks?limit=1');
    }

    getQueue() {
        return this.request('/me/player/queue');
    }

    getPlaybackState() {
        return this.request('/me/player/');
    }

    getDevices() {
        return this.request('/me/player/devices');
    }

    getPlaylists() {
        return this.request('/me/playlists');
    }

    putPlaybackDevice(deviceId: string, play: boolean) {
        return this.request('/me/player', {method: 'PUT', body: JSON.stringify({device_ids: [deviceId], play})}, false);
    }

    playUris(uris: string[], positionMs?: number, deviceId?: string) {
        const query = deviceId ? `?device_id=${deviceId}` : '';
        const body: { uris: string[]; position_ms?: number } = {uris};
        if (positionMs !== undefined) body.position_ms = Math.max(0, Math.floor(positionMs));
        return this.request(`/me/player/play${query}`, {method: 'PUT', body: JSON.stringify(body)}, false);
    }

    playContext(contextUri: string, positionMs?: number, deviceId?: string) {
        const query = deviceId ? `?device_id=${deviceId}` : '';
        const body: { context_uri: string; offset: { position: number }; position_ms?: number } = {
            context_uri: contextUri,
            offset: {position: 0},
        };
        if (positionMs !== undefined) body.position_ms = Math.max(0, Math.floor(positionMs));
        return this.request(`/me/player/play${query}`, {method: 'PUT', body: JSON.stringify(body)}, false);
    }

    setPaused() {
        return this.request('/me/player/pause', {method: 'PUT'}, false);
    }

    skipNext(deviceId?: string) {
        const query = deviceId ? `?device_id=${deviceId}` : '';
        return this.request(`/me/player/next${query}`, {method: 'POST'}, false);
    }

    skipPrevious(deviceId?: string) {
        const query = deviceId ? `?device_id=${deviceId}` : '';
        return this.request(`/me/player/previous${query}`, {method: 'POST'}, false);
    }

    clearCache() {
        this.trackCache.clear();
        this.itemsCache.clear();
    }

    setResume() {
        return this.request('/me/player/play', {method: 'PUT'}, false);
    }

    setShuffle(on: boolean, deviceId?: string) {
        const device = deviceId ? `&device_id=${deviceId}` : '';
        return this.request(`/me/player/shuffle?state=${on}${device}`, {method: 'PUT'}, false);
    }

    seek(position_ms: number, device_id?: string) {
        const query = device_id ? `position_ms=${position_ms}&device_id=${device_id}` : `position_ms=${position_ms}`;
        return this.request(`/me/player/seek?${query}`, {method: 'PUT', headers: {}}, false);
    }

}

export const spotifyApi = new ApiController();

if (import.meta.env.DEV) (window as any).spotifyApi = spotifyApi;