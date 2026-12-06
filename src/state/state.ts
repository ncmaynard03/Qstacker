import {createSignal} from "solid-js";
import {getClientId, isLoggedIn} from "../network/auth.tsx";
import {spotifyApi} from "../network/api.ts";
import type {Playlist, Track} from "./types.tsx";

export type SortMode = 'playlist' | 'title' | 'artist' | 'album' | 'artist-album';
export type PickMode = 'shuffled' | 'first';
export type FilterMode = 'all' | 'artist' | 'album';

class AppState {
    loggedIn;
    setLoggedIn;
    authExpired;
    setAuthExpired;
    clientId;
    setClientId;
    problems;
    setProblems;
    queue;
    setQueue;
    playlists;
    setPlaylists;
    selectedPlaylist;
    setSelectedPlaylist;
    sortMode;
    setSortMode;
    filterMode;
    setFilterMode;
    filterArtistId;
    setFilterArtistId;
    filterAlbumId;
    setFilterAlbumId;
    search;
    setSearch;

    constructor() {
        const [loggedIn, setLoggedInRaw] = createSignal<boolean>(isLoggedIn());
        this.loggedIn = loggedIn;
        this.setLoggedIn = (value: boolean) => {
            const was = loggedIn();
            setLoggedInRaw(value);
            if (was && !value) this.clearUserData();
        };
        [this.authExpired, this.setAuthExpired] = createSignal<boolean>(false);
        [this.clientId, this.setClientId] = createSignal<string>(getClientId());
        [this.problems, this.setProblems] = createSignal<Record<string, string>>({});
        [this.queue, this.setQueue] = createSignal<Track[]>([]);
        [this.playlists, this.setPlaylists] = createSignal<Playlist[]>([]);
        [this.selectedPlaylist, this.setSelectedPlaylist] = createSignal<Playlist | null>(null);
        [this.sortMode, this.setSortMode] = createSignal<SortMode>('playlist');
        [this.filterMode, this.setFilterMode] = createSignal<FilterMode>('all');
        [this.filterArtistId, this.setFilterArtistId] = createSignal<string>('');
        [this.filterAlbumId, this.setFilterAlbumId] = createSignal<string>('');
        [this.search, this.setSearch] = createSignal<string>('');
    }

    clearUserData() {
        this.setQueue([]);
        this.setPlaylists([]);
        this.setSelectedPlaylist(null);
        this.resetFilters();
        this.setProblems({});
        spotifyApi.clearCache();
    }

    resetFilters() {
        this.setFilterMode('all');
        this.setFilterArtistId('');
        this.setFilterAlbumId('');
        this.setSearch('');
    }

    setProblem(source: string, message: string | null) {
        this.setProblems(current => {
            if ((current[source] ?? null) === message) return current;
            const next = {...current};
            if (message === null) delete next[source];
            else next[source] = message;
            return next;
        });
    }
}

export const state = new AppState();