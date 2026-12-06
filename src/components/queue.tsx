import {createSignal, For, onCleanup, onMount} from 'solid-js';
import type {Track} from "../state/types.tsx";
import "../styling/queue.css";
import {state} from "../state/state.ts";
import {refreshQueue} from "../state/queue.ts";
import {startPoller} from "../state/poll.ts";

function QueueTrack(props: { track: Track }) {
    return (
        <div class={"queue-track-container"}>
            <img class={"queue-item-art"} src={props.track.artworkUrlLo || '/placeholderAlbum.png'}
                 alt={"broken ass image"}></img>
            <div class={'queue-track-text'}>
                <p>{props.track.name}</p>
                <p>{props.track.artistNames.join(', ')} - {props.track.albumName}</p>
            </div>
        </div>
    );
}

export default function QueueSidebar() {
    const [barOpen, setBarOpen] = createSignal<boolean>(true);
    const toggleOpen = () => {
        setBarOpen(!barOpen());
    }

    onMount(() => {
        const stop = startPoller('queue', refreshQueue, 10_000);
        onCleanup(stop);
    });

    return (
        <div class={'queue-sidebar-parent'}>
            <div class={'queue-sidebar-header'}>
                <button class={`toggle-button`} onClick={toggleOpen}>
                    {barOpen() ? '►' : '◄'}
                </button>
                <div class={`queue-title-parent ${barOpen() ? "open" : "closed"}`}>
                    <p>Up Next</p>
                </div>
            </div>
            <div class={`queue-sidebar ${barOpen() ? "open" : "closed"}`}>
                <For each={state.queue()}>
                    {(t) => <QueueTrack track={t}/>}
                </For>
            </div>
        </div>
    );
}