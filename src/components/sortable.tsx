import {createMemo, createSignal, For, onCleanup, type JSX} from "solid-js";
import "../styling/sortable.css";

type Props<T> = {
    items: T[];
    class?: string;
    rowClass?: string;
    onMove: (from: number, to: number) => void;
    children: (item: T) => JSX.Element;
};

type Drag = { from: number; to: number; offset: number };

const EDGE_PX = 48;
const MAX_SCROLL_PX = 24;

export default function SortableList<T>(props: Props<T>) {
    let root!: HTMLDivElement;
    const [drag, setDrag] = createSignal<Drag | null>(null);
    const dragFrom = createMemo(() => drag()?.from ?? -1);
    const dragTo = createMemo(() => drag()?.to ?? -1);

    let spans: { top: number; bottom: number }[] = [];
    let from = 0;
    let startPointerY = 0;
    let startScroll = 0;
    let pointerY = 0;
    let frame = 0;

    function compute() {
        const rootRect = root.getBoundingClientRect();
        const y = pointerY - rootRect.top + root.scrollTop;
        let to = spans.findIndex(s => y >= s.top && y < s.bottom);
        if (to === -1) to = y < spans[0].top ? 0 : spans.length - 1;
        const raw = pointerY - startPointerY + (root.scrollTop - startScroll);
        const min = spans[0].top - spans[from].top;
        const max = spans[spans.length - 1].bottom - spans[from].bottom;
        setDrag({from, to, offset: Math.max(min, Math.min(raw, max))});
    }

    function loop() {
        const rect = root.getBoundingClientRect();
        if (pointerY < rect.top + EDGE_PX) {
            root.scrollTop -= Math.min(MAX_SCROLL_PX, Math.ceil((rect.top + EDGE_PX - pointerY) / 4));
        } else if (pointerY > rect.bottom - EDGE_PX) {
            root.scrollTop += Math.min(MAX_SCROLL_PX, Math.ceil((pointerY - (rect.bottom - EDGE_PX)) / 4));
        }
        compute();
        frame = requestAnimationFrame(loop);
    }

    function onPointerMove(e: PointerEvent) {
        pointerY = e.clientY;
    }

    function onPointerUp(e: PointerEvent) {
        pointerY = e.clientY;
        finish(true);
    }

    function onPointerCancel() {
        finish(false);
    }

    function finish(commit: boolean) {
        cancelAnimationFrame(frame);
        window.removeEventListener('pointermove', onPointerMove);
        window.removeEventListener('pointerup', onPointerUp);
        window.removeEventListener('pointercancel', onPointerCancel);
        if (!drag()) return;
        if (commit) compute();
        const result = drag();
        setDrag(null);
        if (commit && result && result.to !== result.from) props.onMove(result.from, result.to);
    }

    function startDrag(e: PointerEvent, index: number) {
        if (e.button !== 0 || drag()) return;
        const rootRect = root.getBoundingClientRect();
        spans = Array.from(root.children).map(el => {
            const r = el.getBoundingClientRect();
            return {
                top: r.top - rootRect.top + root.scrollTop,
                bottom: r.bottom - rootRect.top + root.scrollTop,
            };
        });
        if (spans.length === 0) return;
        from = index;
        startPointerY = e.clientY;
        pointerY = e.clientY;
        startScroll = root.scrollTop;
        e.preventDefault();
        (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
        window.addEventListener('pointermove', onPointerMove);
        window.addEventListener('pointerup', onPointerUp);
        window.addEventListener('pointercancel', onPointerCancel);
        compute();
        frame = requestAnimationFrame(loop);
    }

    onCleanup(() => finish(false));

    return (
        <div ref={root} class={props.class} classList={{'is-dragging': drag() !== null}}>
            <For each={props.items}>
                {(item, i) => {
                    const dragging = () => dragFrom() === i();
                    const dropBefore = () => dragTo() === i() && dragTo() < dragFrom();
                    const dropAfter = () => dragTo() === i() && dragTo() > dragFrom();
                    return (
                        <div
                            class={`sortable-row ${props.rowClass ?? ''}`}
                            classList={{dragging: dragging(), 'drop-before': dropBefore(), 'drop-after': dropAfter()}}
                            style={dragging() ? {transform: `translateY(${drag()!.offset}px)`} : undefined}
                        >
                            <div class="drag-handle" title="Drag to reorder" onPointerDown={(e) => startDrag(e, i())}>
                                <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
                                    <circle cx="9" cy="6" r="1.6"/>
                                    <circle cx="15" cy="6" r="1.6"/>
                                    <circle cx="9" cy="12" r="1.6"/>
                                    <circle cx="15" cy="12" r="1.6"/>
                                    <circle cx="9" cy="18" r="1.6"/>
                                    <circle cx="15" cy="18" r="1.6"/>
                                </svg>
                            </div>
                            {props.children(item)}
                        </div>
                    );
                }}
            </For>
        </div>
    );
}