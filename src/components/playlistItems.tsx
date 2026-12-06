import {PLACEHOLDER_ART} from "../state/types.tsx";
﻿import {For, Show} from "solid-js";
import {state, type SortMode} from "../state/state.ts";
import {library} from "../state/library.ts";
import {staging} from "../state/staging.ts";
import type {Track} from "../state/types.tsx";
import "../styling/playlist-items.css";
import SvgIcon from "./svg-icon.tsx";
import {mobileNav} from "../state/mobile-nav.ts";

const SORT_OPTIONS: { value: SortMode; label: string }[] = [
    {value: 'playlist', label: 'Playlist order'},
    {value: 'title', label: 'Title'},
    {value: 'artist', label: 'Artist'},
    {value: 'album', label: 'Album'},
    {value: 'artist-album', label: 'Artist + Album'},
];

function TrackRow(props: { track: Track }) {
    return (
        <div class="item-row">
            <img class="item-art" src={props.track.artworkUrlLo || PLACEHOLDER_ART} alt=""/>
            <div class="item-text">
                <p class="item-title">{props.track.name}</p>
                <p class="item-sub">{props.track.artistNames.join(', ')} - {props.track.albumName}</p>
            </div>
            <button
                class="add-button"
                title="Add to staged"
                aria-label="Add to staged"
                disabled={staging.takenIds().has(props.track.id)}
                onClick={() => {
                    staging.addManual(props.track);
                    mobileNav.notifyAdded(1);
                }}
            >
                <SvgIcon name="plus"/>
            </button>
        </div>
    );
}

export default function PlaylistItems() {
    const countLabel = () => {
        const visible = library.visibleTracks().length;
        const total = library.sortedTracks().length;
        return visible === total ? `${total}` : `${visible} of ${total}`;
    };

    return (
        <Show when={state.selectedPlaylist()} keyed fallback={<p class="items-empty">Select a playlist</p>}>
            {(_pl) => (
                <div class="items-view">
                    <div class="items-header">
                        <input
                            class="items-search"
                            type="search"
                            placeholder="Search these tracks"
                            value={state.search()}
                            onInput={(e) => state.setSearch(e.currentTarget.value)}
                        />
                        <span class="items-count">{countLabel()}</span>
                        <select
                            value={state.sortMode()}
                            onChange={(e) => state.setSortMode(e.currentTarget.value as SortMode)}
                        >
                            <For each={SORT_OPTIONS}>
                                {(o) => <option value={o.value}>{o.label}</option>}
                            </For>
                        </select>
                    </div>
                    <Show when={!library.tracks.error} fallback={<p class="items-empty">Couldn't load this playlist.</p>}>
                        <Show when={!library.tracks.loading} fallback={<p class="items-empty">loading playlist items...</p>}>
                            <Show
                                when={library.visibleTracks().length > 0}
                                fallback={<p class="items-empty">No tracks match</p>}
                            >
                                <div class="items-list">
                                    <For each={library.visibleTracks()}>
                                        {(t) => <TrackRow track={t}/>}
                                    </For>
                                </div>
                            </Show>
                        </Show>
                    </Show>
                </div>
            )}
        </Show>
    );
}