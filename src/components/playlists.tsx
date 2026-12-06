import {PLACEHOLDER_ART} from "../state/types.tsx";
﻿import {spotifyApi, STAGED_PLAYLIST_NAME} from "../network/api.ts";
import {createEffect, createSignal, For, onCleanup, onMount} from 'solid-js';
import {constructPlaylist, type Playlist} from "../state/types.tsx";
import "../styling/playlists.css";
import {state} from "../state/state.ts";
import {startPoller} from "../state/poll.ts";

const SELECTED_KEY = 'qstacker_selected_playlist';

const LIKED_SONGS_ID = '__liked_songs__';

const PLAYLISTS_REFRESH_MS = 10 * 60_000;
const UNKNOWN_COUNT = -1;

function buildLikedSongsPseudoPlaylist(totalTracks: number): Playlist {
    return {
        id: LIKED_SONGS_ID,
        name: 'Liked Songs',
        itemsLink: 'https://api.spotify.com/v1/me/tracks',
        itemCount: totalTracks,
        owner: 'me',
        collaborative: false,
        artworkUrl: PLACEHOLDER_ART,
        snapshotId: null,
    };
}

function PlaylistItem(props: { item: Playlist; onSelect?: (pl: Playlist) => void }) {
    return (
        <div
            class="playlist-track-container"
            classList={{selected: props.item.id === state.selectedPlaylist()?.id}}
            onClick={() => {
                state.setSelectedPlaylist(props.item);
                props.onSelect?.(props.item);
            }}
        >
            <img class={"playlist-item-art"} src={props.item.artworkUrl || PLACEHOLDER_ART}
                 alt={"broken image"}></img>
            <div class={'playlist-track-text'}>
                <p>{props.item.name}</p>
                <p>{props.item.itemCount === UNKNOWN_COUNT ? '…' : props.item.itemCount} tracks - {props.item.owner}</p>
            </div>
        </div>
    );
}

export default function PlaylistSidebar(props: { onSelect?: (pl: Playlist) => void } = {}) {
    const [barOpen, setBarOpen] = createSignal<boolean>(true);
    let pickedByUser = false;
    const toggleOpen = () => {
        setBarOpen(!barOpen());
    }

    createEffect(() => {
        if (!state.loggedIn() || state.selectedPlaylist()) return;
        const liked = buildLikedSongsPseudoPlaylist(UNKNOWN_COUNT);
        if (state.playlists().length === 0) state.setPlaylists([liked]);
        state.setSelectedPlaylist(liked);
    });

    createEffect(() => {
        const id = state.selectedPlaylist()?.id;
        if (id) localStorage.setItem(SELECTED_KEY, id);
    });

    onMount(() => {
        const stop = startPoller('playlists', pullPlaylists, PLAYLISTS_REFRESH_MS);
        onCleanup(stop);
    });

    async function pullPlaylists() {
        const [playlistsRes, likedRes] = await Promise.all([
            spotifyApi.getPlaylists(),
            spotifyApi.getLikedSongsMeta(),
        ]);

        if (!state.loggedIn()) return;

        const pls: Playlist[] = playlistsRes.items
            .filter((p: any) => p?.name !== STAGED_PLAYLIST_NAME)
            .map((plRaw: unknown) => constructPlaylist(plRaw));
        const liked = buildLikedSongsPseudoPlaylist(likedRes.total);

        state.setPlaylists([liked, ...pls]);
        const current = state.selectedPlaylist();
        if (!current || current.id === LIKED_SONGS_ID) {
            const storedId = localStorage.getItem(SELECTED_KEY);
            const stored = storedId && storedId !== LIKED_SONGS_ID ? pls.find(p => p.id === storedId) : undefined;
            if (stored && !pickedByUser) state.setSelectedPlaylist(stored);
            else if (!current) state.setSelectedPlaylist(liked);
        }
    }

    return (
        <div class={'playlist-sidebar-parent'}>
            <div class={'playlist-sidebar-header'}>
                <button class={`toggle-button`} onClick={toggleOpen}>
                    {barOpen() ? '◄' : '►'}
                </button>
                <div class={`playlist-title-parent ${barOpen() ? "open" : "closed"}`}>
                    <p>Playlists</p>
                </div>
            </div>
            <div class={`playlist-sidebar ${barOpen() ? "open" : "closed"}`}>
                <For each={state.playlists()}>
                    {(pl) => <PlaylistItem item={pl} onSelect={(p) => {
                        pickedByUser = true;
                        props.onSelect?.(p);
                    }}/>}
                </For>
            </div>
        </div>
    );
}