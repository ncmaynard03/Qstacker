import {spotifyApi} from "../network/api.ts";
import {state} from "./state.ts";
import {constructTrack, type Track} from "./types.tsx";

export async function refreshQueue() {
    const res = await spotifyApi.getQueue();
    if (!state.loggedIn()) return;
    const q: Track[] = [];
    res.queue.forEach((t: unknown) => {
        try {
            q.push(constructTrack(t));
        } catch {
        }
    });
    state.setQueue(q);
}

export function refreshQueueSoon(delayMs = 2000) {
    setTimeout(() => {
        refreshQueue().catch(console.error);
    }, delayMs);
}