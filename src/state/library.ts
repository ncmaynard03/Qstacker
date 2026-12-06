import {createEffect, createMemo, createResource, createRoot, on} from "solid-js";
import {spotifyApi} from "../network/api.ts";
import {state, type SortMode} from "./state.ts";
import type {Track} from "./types.tsx";

export type Option = { id: string; name: string };

const cmp = (a: string, b: string) => a.localeCompare(b, undefined, {sensitivity: 'base'});
const cmpId = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0);
const norm = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();

const firstArtist = (t: Track) => t.artistNames[0] ?? '';
const firstArtistId = (t: Track) => t.artistIds[0] ?? '';
const byArtist = (a: Track, b: Track) => cmp(firstArtist(a), firstArtist(b)) || cmpId(firstArtistId(a), firstArtistId(b));
const byAlbum = (a: Track, b: Track) => cmp(a.albumName, b.albumName) || cmpId(a.albumId, b.albumId);
const albumOrder = (a: Track, b: Track) => a.discNumber - b.discNumber || a.trackNumber - b.trackNumber;

const comparators: Record<SortMode, (a: Track, b: Track) => number> = {
    'playlist': () => 0,
    'title': (a, b) => cmp(a.name, b.name),
    'artist': (a, b) => byArtist(a, b) || cmp(a.name, b.name),
    'album': (a, b) => byAlbum(a, b) || albumOrder(a, b),
    'artist-album': (a, b) => byArtist(a, b) || byAlbum(a, b) || albumOrder(a, b),
};

const haystacks = new WeakMap<Track, string>();

function haystack(t: Track): string {
    let h = haystacks.get(t);
    if (h === undefined) {
        h = norm(`${t.name} ${t.artistNames.join(' ')} ${t.albumName}`);
        haystacks.set(t, h);
    }
    return h;
}

function uniqueOptions(options: Option[]): Option[] {
    const map = new Map<string, Option>();
    options.forEach(o => map.set(o.id, o));
    return [...map.values()].sort((a, b) => cmp(a.name, b.name) || cmpId(a.id, b.id));
}

export const library = createRoot(() => {
    const [tracks] = createResource(
        () => state.selectedPlaylist(),
        (pl) => spotifyApi.getPlaylistItemsCached(pl)
    );

    const sortedTracks = createMemo<Track[]>(() => {
        if (tracks.loading || tracks.error) return [];
        return [...(tracks() ?? [])].sort(comparators[state.sortMode()]);
    });

    const artistOptions = createMemo<Option[]>(() =>
        uniqueOptions(sortedTracks().flatMap(t =>
            t.artistIds.map((id, i) => ({id, name: t.artistNames[i]}))
        ))
    );

    const albumOptions = createMemo<Option[]>(() => {
        const artistId = state.filterArtistId();
        const pool = artistId ? sortedTracks().filter(t => t.artistIds.includes(artistId)) : sortedTracks();
        return uniqueOptions(pool.map(t => ({id: t.albumId, name: t.albumName})));
    });

    const filteredTracks = createMemo<Track[]>(() => {
        const mode = state.filterMode();
        const artistId = mode === 'all' ? '' : state.filterArtistId();
        const albumId = mode === 'album' ? state.filterAlbumId() : '';
        return sortedTracks().filter(t =>
            (!artistId || t.artistIds.includes(artistId)) && (!albumId || t.albumId === albumId)
        );
    });

    const visibleTracks = createMemo<Track[]>(() => {
        const tokens = norm(state.search()).split(/\s+/).filter(Boolean);
        if (tokens.length === 0) return filteredTracks();
        return filteredTracks().filter(t => {
            const h = haystack(t);
            return tokens.every(tok => h.includes(tok));
        });
    });

    createEffect(on(() => state.selectedPlaylist(), () => state.resetFilters(), {defer: true}));

    return {tracks, sortedTracks, artistOptions, albumOptions, filteredTracks, visibleTracks};
});