import {PLACEHOLDER_ART} from "../state/types.tsx";
﻿import {createEffect, createSignal, For, onCleanup, Show} from "solid-js";
import {describeGroup, staging, type DropTarget} from "../state/staging.ts";
import "../styling/staged-groups.css";
import SvgIcon from "./svg-icon.tsx";

type Drag =
    | { kind: 'track'; gid: string; tid: string; text: string }
    | { kind: 'group'; gid: string; text: string };

export default function StagedGroups() {
    const [splitMode, setSplitMode] = createSignal(false);
    const [drag, setDrag] = createSignal<Drag | null>(null);
    const [trackTarget, setTrackTarget] = createSignal<DropTarget | null>(null);
    const [groupBefore, setGroupBefore] = createSignal<string | null | undefined>(undefined);
    const [ghost, setGhost] = createSignal({x: 0, y: 0});
    const [menuFor, setMenuFor] = createSignal<string | null>(null);

    createEffect(() => {
        if (!menuFor()) return;
        const close = (e: PointerEvent) => {
            if (!(e.target as Element).closest?.('.group-menu, .group-more')) setMenuFor(null);
        };
        const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setMenuFor(null);
        window.addEventListener('pointerdown', close);
        window.addEventListener('keydown', onKey);
        onCleanup(() => {
            window.removeEventListener('pointerdown', close);
            window.removeEventListener('keydown', onKey);
        });
    });

    const menuAction = (fn: () => void) => () => {
        fn();
        setMenuFor(null);
    };

    let container!: HTMLDivElement;
    let lastX = 0;
    let lastY = 0;
    let vy = 0;
    let raf = 0;

    const splitBefore = (id: string | null) => {
        const t = trackTarget();
        return t?.type === 'split' && t.beforeGroupId === id;
    };

    const insertBefore = (gid: string, id: string | null) => {
        const t = trackTarget();
        return t?.type === 'insert' && t.gid === gid && t.beforeId === id;
    };

    const draggingTrack = (tid: string) => {
        const d = drag();
        return d?.kind === 'track' && d.tid === tid;
    };

    const draggingGroup = (gid: string) => {
        const d = drag();
        return d?.kind === 'group' && d.gid === gid;
    };

    function groupEls(): HTMLElement[] {
        return Array.from(container.querySelectorAll<HTMLElement>('[data-group-id]'));
    }

    function updateTarget() {
        const d = drag();
        if (!d) return;
        const cr = container.getBoundingClientRect();
        const inside = lastX >= cr.left && lastX <= cr.right && lastY >= cr.top && lastY <= cr.bottom;
        if (!inside) {
            setTrackTarget(null);
            setGroupBefore(undefined);
            return;
        }
        const groups = groupEls();
        if (d.kind === 'group') {
            const others = groups.filter(el => el.dataset.groupId !== d.gid);
            const before = others.find(el => {
                const r = el.getBoundingClientRect();
                return lastY < r.top + r.height / 2;
            });
            setGroupBefore(before ? before.dataset.groupId! : null);
            return;
        }
        const hit = groups.find(el => {
            const r = el.getBoundingClientRect();
            return lastY >= r.top && lastY <= r.bottom;
        });
        if (hit) {
            const rows = Array.from(hit.querySelectorAll<HTMLElement>('[data-track-id]'))
                .filter(el => el.dataset.trackId !== d.tid);
            const before = rows.find(el => {
                const r = el.getBoundingClientRect();
                return lastY < r.top + r.height / 2;
            });
            setTrackTarget({type: 'insert', gid: hit.dataset.groupId!, beforeId: before ? before.dataset.trackId! : null});
            return;
        }
        const before = groups.find(el => {
            const r = el.getBoundingClientRect();
            return lastY < r.top + r.height / 2;
        });
        setTrackTarget({type: 'split', beforeGroupId: before ? before.dataset.groupId! : null});
    }

    function tick() {
        if (vy !== 0) {
            container.scrollTop += vy;
            updateTarget();
        }
        raf = requestAnimationFrame(tick);
    }

    function onMove(e: PointerEvent) {
        lastX = e.clientX;
        lastY = e.clientY;
        setGhost({x: lastX, y: lastY});
        const cr = container.getBoundingClientRect();
        const edge = 36;
        vy = lastY < cr.top + edge ? -10 : lastY > cr.bottom - edge ? 10 : 0;
        updateTarget();
    }

    function onUp() {
        const d = drag();
        if (d?.kind === 'track') {
            const t = trackTarget();
            if (t) staging.dropTrack(d.tid, t);
        } else if (d?.kind === 'group') {
            const b = groupBefore();
            if (b !== undefined) staging.dropGroup(d.gid, b);
        }
        finish();
    }

    function finish() {
        window.removeEventListener('pointermove', onMove);
        window.removeEventListener('pointerup', onUp);
        window.removeEventListener('pointercancel', finish);
        cancelAnimationFrame(raf);
        vy = 0;
        setDrag(null);
        setTrackTarget(null);
        setGroupBefore(undefined);
    }

    function start(e: PointerEvent, d: Drag) {
        e.preventDefault();
        lastX = e.clientX;
        lastY = e.clientY;
        setGhost({x: lastX, y: lastY});
        setDrag(d);
        updateTarget();
        window.addEventListener('pointermove', onMove);
        window.addEventListener('pointerup', onUp);
        window.addEventListener('pointercancel', finish);
        raf = requestAnimationFrame(tick);
    }

    onCleanup(finish);

    function GroupView(props: { id: string }) {
        const group = () => staging.groups().find(g => g.id === props.id);
        const index = () => staging.groupIds().indexOf(props.id);
        const isFirst = () => index() <= 0;
        const isLast = () => index() === staging.groupIds().length - 1;

        return (
            <Show when={group()}>
                {(g) => (
                    <section
                        class="staged-group"
                        data-group-id={props.id}
                        classList={{
                            'drop-split-before': splitBefore(props.id),
                            'drop-end': insertBefore(props.id, null),
                            'group-drop-before': groupBefore() === props.id,
                            'group-drop-after': isLast() && groupBefore() === null,
                            'is-dragging': draggingGroup(props.id),
                            'splitting': splitMode(),
                        }}
                    >
                        <div class="staged-group-header">
                            <span
                                class="drag-grip"
                                title="Drag group"
                                onPointerDown={(e) => start(e, {
                                    kind: 'group',
                                    gid: props.id,
                                    text: describeGroup(g().items),
                                })}
                            >
                                <SvgIcon name="drag"/>
                            </span>
                            <span class="staged-group-label">{describeGroup(g().items)}</span>
                            <span class="staged-group-count">{g().items.length}</span>
                            <button class="group-fold" title="Move group up" aria-label="Move group up" disabled={isFirst()}
                                    onClick={() => staging.shiftGroup(props.id, -1)}>
                                <SvgIcon name="uparrow"/>
                            </button>
                            <button class="group-fold" title="Move group down" aria-label="Move group down" disabled={isLast()}
                                    onClick={() => staging.shiftGroup(props.id, 1)}>
                                <SvgIcon name="downarrow"/>
                            </button>
                            <button
                                disabled={g().items.length < 2}
                                onClick={() => staging.shuffleGroup(props.id)}
                                title="Shuffle group"
                                aria-label="Shuffle group"
                            >
                                <SvgIcon name="shuffle"/>
                            </button>
                            <button class="group-fold" title="Merge with the group above" aria-label="Merge with the group above" disabled={isFirst()}
                                    onClick={() => staging.mergeGroup(props.id, -1)}>
                                <SvgIcon name="mergeup"/>
                            </button>
                            <button class="group-fold" title="Merge with the group below" aria-label="Merge with the group below" disabled={isLast()}
                                    onClick={() => staging.mergeGroup(props.id, 1)}>
                                <SvgIcon name="mergedown"/>
                            </button>
                            <button
                                class="group-more"
                                title="More"
                                aria-label="More group actions"
                                aria-haspopup="menu"
                                aria-expanded={menuFor() === props.id}
                                onClick={() => setMenuFor(menuFor() === props.id ? null : props.id)}
                            >
                                ⋯
                            </button>
                            <Show when={menuFor() === props.id}>
                                <div class="group-menu" role="menu">
                                    <button role="menuitem" disabled={isFirst()}
                                            onClick={menuAction(() => staging.shiftGroup(props.id, -1))}>
                                        <SvgIcon name="uparrow"/> Move up
                                    </button>
                                    <button role="menuitem" disabled={isLast()}
                                            onClick={menuAction(() => staging.shiftGroup(props.id, 1))}>
                                        <SvgIcon name="downarrow"/> Move down
                                    </button>
                                    <button role="menuitem" disabled={isFirst()}
                                            onClick={menuAction(() => staging.mergeGroup(props.id, -1))}>
                                        <SvgIcon name="mergeup"/> Merge with group above
                                    </button>
                                    <button role="menuitem" disabled={isLast()}
                                            onClick={menuAction(() => staging.mergeGroup(props.id, 1))}>
                                        <SvgIcon name="mergedown"/> Merge with group below
                                    </button>
                                </div>
                            </Show>
                        </div>
                        <div class="staged-group-list">
                            <For each={g().items}>
                                {(t) => (
                                    <div
                                        class="staged-row staged-track"
                                        data-track-id={t.id}
                                        classList={{
                                            'drop-before': insertBefore(props.id, t.id),
                                            'is-dragging': draggingTrack(t.id),
                                        }}
                                    >
                                        <span
                                            class="drag-grip"
                                            title="Drag track"
                                            onPointerDown={(e) => start(e, {
                                                kind: 'track',
                                                gid: props.id,
                                                tid: t.id,
                                                text: t.name,
                                            })}
                                        >
                                            <SvgIcon name="drag"/>
                                        </span>
                                        <img class="staged-art" src={t.artworkUrlLo || PLACEHOLDER_ART} alt=""/>
                                        <div class="staged-text">
                                            <p>{t.name}</p>
                                            <p class="staged-sub">{t.artistNames.join(', ')} - {t.albumName}</p>
                                        </div>
                                        <button
                                            class="staged-remove staged-reselect"
                                            disabled={!staging.hasReplacement(props.id)}
                                            onClick={() => staging.reselect(props.id, t.id)}
                                            title="Pick a different track"
                                            aria-label="Pick a different track"
                                        >
                                            <SvgIcon name="repick"/>
                                        </button>
                                        <button class="staged-remove" title="Remove" aria-label="Remove"
                                                onClick={() => staging.remove(props.id, t.id)}>
                                            ✕
                                        </button>
                                        <Show when={splitMode() && g().items[g().items.length - 1].id !== t.id}>
                                            <div
                                                class="split-line"
                                                title="Split here"
                                                role="button"
                                                aria-label="Split the group here"
                                                onClick={() => {
                                                    staging.splitAfter(props.id, t.id);
                                                    setSplitMode(false);
                                                }}
                                            />
                                        </Show>
                                    </div>
                                )}
                            </For>
                        </div>
                    </section>
                )}
            </Show>
        );
    }

    return (
        <div class="staged-groups-wrap" classList={{dragging: drag() !== null}}>
            <div class="staged-toolbar">
                <button title="Shuffle all" aria-label="Shuffle all" onClick={() => staging.mixAll()}>
                    <SvgIcon name="shuffle"/>
                </button>
                <button title="Split" aria-label="Split" aria-pressed={splitMode()} classList={{active: splitMode()}}
                        onClick={() => setSplitMode(!splitMode())}>
                    <SvgIcon name="split"/>
                </button>
                <button disabled={!staging.canUndo()} onClick={() => staging.undo()}>Undo</button>
                <button onClick={() => staging.clear()}>Clear</button>
            </div>
            <div class="staged-groups" ref={container}>
                <For each={staging.groupIds()}>{(id) => <GroupView id={id}/>}</For>
                <Show when={drag()?.kind === 'track'}>
                    <div class="staged-drop-zone" classList={{active: splitBefore(null)}}>
                        Drop here for a new group
                    </div>
                </Show>
            </div>
            <Show when={drag()}>
                <div class="drag-ghost" style={{left: `${ghost().x + 12}px`, top: `${ghost().y + 12}px`}}>
                    {drag()!.text}
                </div>
            </Show>
        </div>
    );
}