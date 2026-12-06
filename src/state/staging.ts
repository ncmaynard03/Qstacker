import {createEffect, createMemo, createRoot, createSignal, on} from 'solid-js';
import type {Track} from './types.tsx';
import {state, type PickMode} from './state.ts';
import {library} from './library.ts';

export type Pick = PickMode;

export type Group = {
    id: string;
    key: string;
    pool: Track[];
    pick: PickMode;
    items: Track[];
};

export type DropTarget =
    | { type: 'insert'; gid: string; beforeId: string | null }
    | { type: 'split'; beforeGroupId: string | null };

type Spec = { key: string; pool: Track[]; pick: PickMode; manual?: boolean };

const shuffleArr = <T, >(a: T[]): T[] => {
    const r = a.slice();
    for (let i = r.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [r[i], r[j]] = [r[j], r[i]];
    }
    return r;
};

const moved = <T, >(list: T[], from: number, to: number): T[] => {
    if (from === to || from < 0 || from >= list.length) return list;
    const next = [...list];
    const [item] = next.splice(from, 1);
    next.splice(Math.max(0, Math.min(to, next.length)), 0, item);
    return next;
};

const unionPools = (groups: Group[]): Track[] => {
    const all = new Map<string, Track>();
    for (const g of groups) for (const t of g.pool) all.set(t.id, t);
    return [...all.values()];
};

export function describeGroup(items: Track[]): string {
    const artists = [...new Set(items.flatMap((t) => t.artistNames))];
    const albums = [...new Set(items.map((t) => t.albumName))];
    const parts: string[] = [artists.length > 3 ? 'Various artists' : artists.join(', ')];
    if (albums.length === 1 && items.length >= 3) parts.push(albums[0]);
    return parts.filter(Boolean).join(' · ') || 'Untitled';
}

let nextId = 1;

export const staging = createRoot(() => {
    const [groups, setGroups] = createSignal<Group[]>([]);
    const [snap, setSnap] = createSignal<Group[] | null>(null);

    const groupIds = createMemo(() => groups().map((g) => g.id));
    const tracks = createMemo(() => groups().flatMap((g) => g.items));
    const takenIds = createMemo(() => new Set(tracks().map((t) => t.id)));

    const snapshot = () => setSnap(groups());

    const pickFrom = (pool: Track[], taken: Set<string>, pick: PickMode, n: number) => {
        const free = pool.filter((t) => !taken.has(t.id));
        return (pick === 'shuffled' ? shuffleArr(free) : free).slice(0, n);
    };

    const filterKey = () =>
        [
            state.selectedPlaylist()?.id ?? '',
            state.filterMode(),
            state.filterArtistId(),
            state.filterAlbumId(),
            state.search().trim().toLowerCase(),
        ].join('|');

    const commit = (spec: Spec, picked: Track[]) => {
        if (!picked.length) return 0;
        snapshot();
        setGroups((gs) => {
            let idx = -1;
            if (spec.manual) {
                for (let i = gs.length - 1; i >= 0; i--) {
                    if (gs[i].key === spec.key) {
                        idx = i;
                        break;
                    }
                }
            } else if (gs.length > 0 && gs[gs.length - 1].key === spec.key) {
                idx = gs.length - 1;
            }
            if (idx >= 0) {
                const g = gs[idx];
                const next: Group = spec.manual
                    ? {...g, items: [...g.items, ...picked]}
                    : {...g, pool: spec.pool, pick: spec.pick, items: [...g.items, ...picked]};
                return gs.map((x, i) => (i === idx ? next : x));
            }
            return [
                ...gs,
                {id: `g${nextId++}`, key: spec.key, pool: spec.pool, pick: spec.pick, items: picked},
            ];
        });
        return picked.length;
    };

    const addFromFilter = (count: number, pick: PickMode) => {
        const pool = library.visibleTracks();
        const picked = pickFrom(pool, takenIds(), pick, count);
        return commit({key: filterKey(), pool, pick}, picked);
    };

    const addManual = (track: Track) => {
        if (takenIds().has(track.id)) return;
        commit({key: filterKey(), pool: library.visibleTracks(), pick: 'shuffled', manual: true}, [track]);
    };

    const remove = (gid: string, tid: string) =>
        setGroups((gs) =>
            gs
                .map((g) => (g.id === gid ? {...g, items: g.items.filter((t) => t.id !== tid)} : g))
                .filter((g) => g.items.length > 0)
        );

    const moveGroup = (from: number, to: number) => setGroups((gs) => moved(gs, from, to));

    const shiftGroup = (gid: string, dir: -1 | 1) => {
        const i = groups().findIndex((g) => g.id === gid);
        const j = i + dir;
        if (i < 0 || j < 0 || j >= groups().length) return;
        moveGroup(i, j);
    };

    const dropGroup = (gid: string, beforeId: string | null) => {
        const gs = groups();
        const g = gs.find((x) => x.id === gid);
        if (!g) return;
        const rest = gs.filter((x) => x.id !== gid);
        const at = beforeId === null ? rest.length : rest.findIndex((x) => x.id === beforeId);
        const i = at < 0 ? rest.length : at;
        setGroups([...rest.slice(0, i), g, ...rest.slice(i)]);
    };

    const dropTrack = (tid: string, target: DropTarget) => {
        const gs = groups();
        const src = gs.find((g) => g.items.some((t) => t.id === tid));
        if (!src) return;
        const track = src.items.find((t) => t.id === tid)!;
        const sameGroup = target.type === 'insert' && target.gid === src.id;
        if (!sameGroup) snapshot();
        let next = gs.map((g) => (g.id === src.id ? {...g, items: g.items.filter((t) => t.id !== tid)} : g));
        if (target.type === 'insert') {
            next = next.map((g) => {
                if (g.id !== target.gid) return g;
                const at = target.beforeId === null ? g.items.length : g.items.findIndex((t) => t.id === target.beforeId);
                const i = at < 0 ? g.items.length : at;
                return {...g, items: [...g.items.slice(0, i), track, ...g.items.slice(i)]};
            });
        } else {
            const at = target.beforeGroupId === null ? next.length : next.findIndex((g) => g.id === target.beforeGroupId);
            const i = at < 0 ? next.length : at;
            const created: Group = {id: `g${nextId++}`, key: src.key, pool: src.pool, pick: src.pick, items: [track]};
            next = [...next.slice(0, i), created, ...next.slice(i)];
        }
        setGroups(next.filter((g) => g.items.length > 0));
    };

    const splitAfter = (gid: string, tid: string) => {
        const gs = groups();
        const i = gs.findIndex((g) => g.id === gid);
        if (i < 0) return;
        const g = gs[i];
        const at = g.items.findIndex((t) => t.id === tid);
        if (at < 0 || at >= g.items.length - 1) return;
        snapshot();
        const top: Group = {...g, items: g.items.slice(0, at + 1)};
        const bottom: Group = {...g, id: `g${nextId++}`, items: g.items.slice(at + 1)};
        setGroups([...gs.slice(0, i), top, bottom, ...gs.slice(i + 1)]);
    };

    const mergeGroup = (gid: string, dir: -1 | 1) => {
        const gs = groups();
        const i = gs.findIndex((g) => g.id === gid);
        const j = i + dir;
        if (i < 0 || j < 0 || j >= gs.length) return;
        const lo = Math.min(i, j);
        const hi = Math.max(i, j);
        snapshot();
        const pair = [gs[lo], gs[hi]];
        const merged: Group = {
            id: `g${nextId++}`,
            key: 'mixed',
            pool: unionPools(pair),
            pick: 'shuffled',
            items: pair.flatMap((g) => g.items),
        };
        setGroups([...gs.slice(0, lo), merged, ...gs.slice(hi + 1)]);
    };

    const hasReplacement = (gid: string) => {
        const g = groups().find((x) => x.id === gid);
        if (!g) return false;
        const taken = takenIds();
        return g.pool.some((t) => !taken.has(t.id));
    };

    const reselect = (gid: string, tid: string) => {
        const g = groups().find((x) => x.id === gid);
        if (!g) return;
        const next = pickFrom(g.pool, takenIds(), g.pick, 1)[0];
        if (!next) return;
        setGroups((gs) =>
            gs.map((x) =>
                x.id === gid ? {...x, items: x.items.map((t) => (t.id === tid ? next : t))} : x
            )
        );
    };

    const shuffleGroup = (gid: string) => {
        snapshot();
        setGroups((gs) => gs.map((g) => (g.id === gid ? {...g, items: shuffleArr(g.items)} : g)));
    };

    const mixAll = () => {
        if (groups().length === 0) return;
        snapshot();
        setGroups([
            {
                id: `g${nextId++}`,
                key: 'mixed',
                pool: unionPools(groups()),
                pick: 'shuffled',
                items: shuffleArr(tracks()),
            },
        ]);
    };

    const clear = () => {
        if (groups().length === 0) return;
        snapshot();
        setGroups([]);
    };

    const undo = () => {
        const s = snap();
        if (!s) return;
        setGroups(s);
        setSnap(null);
    };

    createEffect(
        on(
            state.loggedIn,
            (v) => {
                if (!v) {
                    setGroups([]);
                    setSnap(null);
                }
            },
            {defer: true}
        )
    );

    return {
        groups,
        groupIds,
        tracks,
        takenIds,
        canUndo: () => snap() !== null,
        addFromFilter,
        addManual,
        remove,
        moveGroup,
        shiftGroup,
        dropGroup,
        dropTrack,
        splitAfter,
        mergeGroup,
        hasReplacement,
        reselect,
        shuffleGroup,
        mixAll,
        clear,
        undo,
    };
});