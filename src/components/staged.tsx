import {createEffect, createMemo, createSignal, on, Show} from "solid-js";
import {staging} from "../state/staging.ts";
import {spotifyApi} from "../network/api.ts";
import {ApiError} from "../network/errors.ts";
import {refreshQueueSoon} from "../state/queue.ts";
import {runAction} from "../network/guard.ts";
import StagedGroups from "./staged-groups.tsx";
import "../styling/staged.css";

async function snap(label: string) {
    if (!import.meta.env.DEV) return;
    await new Promise(resolve => setTimeout(resolve, 1500));
    try {
        const s = await spotifyApi.getPlaybackState();
        console.log(`[play-staged] ${label} +1.5s`, s
            ? {playing: s.is_playing, track: s.item?.name, device: s.device?.name, shuffle: s.shuffle_state}
            : 'NO PLAYBACK');
    } catch (e) {
        console.log(`[play-staged] ${label} +1.5s state read failed`, e);
    }
}

export default function Staged() {
    const [keepCurrent, setKeepCurrent] = createSignal(true);
    const [busy, setBusy] = createSignal(false);

    const signature = createMemo(() => staging.tracks().map(t => t.id).join(','));
    const [playedSignature, setPlayedSignature] = createSignal<string | null>(null);
    const alreadyPlayed = () => playedSignature() !== null && playedSignature() === signature();

    createEffect(on(signature, () => setPlayedSignature(null), {defer: true}));

    async function playStaged() {
        const sent = signature();
        setBusy(true);
        const ok = await runAction('play-staged', async () => {
            let uris = staging.tracks().map(t => `spotify:track:${t.id}`);
            let progressBase: number | undefined;
            let capturedAt = 0;

            const requestStart = Date.now();
            const playback = await spotifyApi.getPlaybackState();
            const halfRoundTrip = (Date.now() - requestStart) / 2;

            console.log('[play-staged] start', {
                staged: uris.length,
                keepCurrent: keepCurrent(),
                playing: playback?.is_playing,
                shuffle: playback?.shuffle_state,
                device: playback?.device?.name,
            });

            if (keepCurrent()) {
                const item = playback?.item;
                if (item?.uri && item.type === 'track') {
                    uris = [item.uri, ...uris.filter(u => u !== item.uri)];
                    progressBase = (playback.progress_ms ?? 0) + halfRoundTrip;
                    capturedAt = Date.now();
                }
            }

            if (uris.length === 0) return false;

            const devices: { id: string; is_active: boolean; name: string }[] = (await spotifyApi.getDevices())?.devices ?? [];
            const target = devices.find(d => d.is_active) ?? devices[0];
            if (!target) throw new ApiError('no-device', 404, 'No Spotify devices are available');

            if (!target.is_active) {
                console.log('[play-staged] transferring to idle device', target);
                await spotifyApi.putPlaybackDevice(target.id, false);
                await new Promise(resolve => setTimeout(resolve, 600));
            }

            const playlistId = await spotifyApi.setStagedPlaylist(uris);
            console.log('[play-staged] playlist written', {playlistId, count: uris.length});

            await spotifyApi.setShuffle(false, target.id);

            const position = progressBase === undefined
                ? undefined
                : progressBase + (playback?.is_playing ? Date.now() - capturedAt : 0);

            await spotifyApi.playContext(`spotify:playlist:${playlistId}`, position, target.id);

            try {
                await spotifyApi.setShuffle(false, target.id);
            } catch (e) {
                console.warn('[play-staged] shuffle off after play failed', e);
            }
            void snap('after play');
            refreshQueueSoon();
            return true;
        });
        setBusy(false);
        if (ok === true && signature() === sent) setPlayedSignature(sent);
    }

    return (
        <div class="staged-view">
            <div class="section-header">
                <h2>Staged ({staging.tracks().length})</h2>
            </div>
            <div class="staged-actions">
                <button
                    class="primary"
                    onClick={playStaged}
                    disabled={busy() || alreadyPlayed() || (staging.tracks().length === 0 && !keepCurrent())}
                    title={alreadyPlayed() ? 'Already sent. Change the tracks or their order to send again.' : undefined}
                >
                    Play staged
                </button>
                <label>
                    <input
                        type="checkbox"
                        checked={keepCurrent()}
                        onChange={(e) => setKeepCurrent(e.currentTarget.checked)}
                    />
                    keep current track
                </label>
            </div>
            <Show
                when={staging.tracks().length > 0}
                fallback={<div class="staged-list"><p class="staged-empty">Nothing staged</p></div>}
            >
                <StagedGroups/>
            </Show>
        </div>
    );
}