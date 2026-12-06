import {createEffect, createSignal, For, on, Show} from "solid-js";
import {state, type FilterMode, type PickMode} from "../state/state.ts";
import {library} from "../state/library.ts";
import {staging} from "../state/staging.ts";
import {mobileNav} from "../state/mobile-nav.ts";
import "../styling/stacker.css";

export default function Stacker() {
    const [countAll, setCountAll] = createSignal(false);
    const [count, setCount] = createSignal(10);
    const [pickMode, setPickMode] = createSignal<PickMode>('shuffled');
    const [note, setNote] = createSignal('');

    createEffect(on(() => state.selectedPlaylist(), () => setNote(''), {defer: true}));

    function changeMode(mode: FilterMode) {
        state.setFilterMode(mode);
        state.setFilterArtistId('');
        state.setFilterAlbumId('');
        setNote('');
    }

    function changeArtist(id: string) {
        state.setFilterArtistId(id);
        state.setFilterAlbumId('');
        setNote('');
    }

    function applyRule() {
        const all = library.visibleTracks();
        if (all.length === 0) {
            setNote('No matching tracks');
            return;
        }
        const taken = staging.takenIds();
        const available = all.filter(t => !taken.has(t.id)).length;
        if (available === 0) {
            setNote('Everything matching is already staged');
            return;
        }
        const n = countAll() ? Infinity : Math.max(0, count());
        mobileNav.notifyAdded(staging.addFromFilter(n, pickMode()));
        setNote(!countAll() && n > available ? `Only ${available} available, added all` : '');
    }

    return (
        <div class="stacker">
            <div class="section-header">
                <h2>{state.selectedPlaylist()?.name ?? 'No playlist selected'}</h2>
            </div>
            <div class="stacker-body">
                <div class="stacker-row">
                    <button class="primary" onClick={applyRule}>Add to staged</button>
                    <select
                        value={state.filterMode()}
                        onChange={(e) => changeMode(e.currentTarget.value as FilterMode)}
                    >
                        <option value="all">All tracks</option>
                        <option value="artist">By artist</option>
                        <option value="album">By album</option>
                    </select>
                    <Show when={state.filterMode() !== 'all'}>
                        <select onChange={(e) => changeArtist(e.currentTarget.value)}>
                            <option value="" selected={state.filterArtistId() === ''}>All artists</option>
                            <For each={library.artistOptions()}>
                                {(o) => <option value={o.id} selected={o.id === state.filterArtistId()}>{o.name}</option>}
                            </For>
                        </select>
                    </Show>
                    <Show when={state.filterMode() === 'album'}>
                        <select onChange={(e) => state.setFilterAlbumId(e.currentTarget.value)}>
                            <option value="" selected={state.filterAlbumId() === ''}>All albums</option>
                            <For each={library.albumOptions()}>
                                {(o) => <option value={o.id} selected={o.id === state.filterAlbumId()}>{o.name}</option>}
                            </For>
                        </select>
                    </Show>
                </div>
                <div class="stacker-row">
                    <label>
                        <input
                            type="checkbox"
                            checked={countAll()}
                            onChange={(e) => setCountAll(e.currentTarget.checked)}
                        />
                        all
                    </label>
                    <input
                        class="stacker-count"
                        type="number"
                        min="1"
                        value={count()}
                        disabled={countAll()}
                        onInput={(e) => setCount(Number(e.currentTarget.value) || 0)}
                    />
                    <select
                        value={pickMode()}
                        onChange={(e) => setPickMode(e.currentTarget.value as PickMode)}
                    >
                        <option value="shuffled">shuffled</option>
                        <option value="first">first (current sort)</option>
                    </select>
                </div>
                <p class="stacker-status">
                    {library.visibleTracks().length} match · {staging.tracks().length} staged
                </p>
                <Show when={note()}>
                    <p class="stacker-status">{note()}</p>
                </Show>
            </div>
        </div>
    );
}