import {createEffect, createSignal, on, onCleanup, onMount} from 'solid-js';
import {spotifyApi} from "../network/api.ts";
import {runAction} from "../network/guard.ts";
import {startPoller} from "../state/poll.ts";
import {refreshQueueSoon} from "../state/queue.ts";
import {state} from "../state/state.ts";
import {mobileNav} from "../state/mobile-nav.ts";
import '../styling/now-playing.css'
import {constructTrack, type Track} from '../state/types.tsx';

const RESTART_THRESHOLD_MS = 3000;
const SEEK_SETTLE_MS = 1500;

const ICONS = {
    prev: 'M6 6h2v12H6zM9.5 12l8.5 6V6z',
    play: 'M8 5v14l11-7z',
    pause: 'M6 5h4v14H6zM14 5h4v14h-4z',
    next: 'M6 18l8.5-6L6 6zM16 6h2v12h-2z',
};

function Icon(props: { name: keyof typeof ICONS }) {
    return (
        <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
            <path d={ICONS[props.name]}/>
        </svg>
    );
}

function formatMs(ms: number): string {
    const totalSeconds = Math.floor(ms / 1000);
    const hours = Math.floor(totalSeconds / 3600);
    const minutes = Math.floor((totalSeconds % 3600) / 60);
    const seconds = totalSeconds % 60;
    const mm = hours > 0 ? minutes.toString().padStart(2, '0') : minutes.toString();
    const ss = seconds.toString().padStart(2, '0');
    return hours > 0 ? `${hours}:${mm}:${ss}` : `${mm}:${ss}`;
}

export default function NowPlaying() {
    const [currentTrack, setCurrentTrack] = createSignal<string>();
    const [currentAlbum, setCurrentAlbum] = createSignal<string>();
    const [currentArtists, setCurrentArtists] = createSignal<string>();
    const [progressMs, setProgressMs] = createSignal<number>(0);
    const [durationMs, setDurationMs] = createSignal<number>(1);
    const [artworkLink, setArtworkLink] = createSignal<string>();
    const [isPlaying, setIsPlaying] = createSignal<boolean>();
    const [scrubbing, setScrubbing] = createSignal(false);
    const [scrubMs, setScrubMs] = createSignal(0);
    const [expanded, setExpanded] = createSignal(false);
    const compact = () => mobileNav.isMobile() && !expanded();

    let syncedProgressMs = 0;
    let syncedAtLocalTime = 0;
    let ignoreSyncUntil = 0;

    const displayMs = () => (scrubbing() ? scrubMs() : progressMs());

    function resetDisplay() {
        setCurrentTrack(undefined);
        setCurrentAlbum(undefined);
        setCurrentArtists(undefined);
        setArtworkLink(undefined);
        setProgressMs(0);
        setDurationMs(1);
        setIsPlaying(false);
        setScrubbing(false);
        syncedProgressMs = 0;
        syncedAtLocalTime = 0;
        ignoreSyncUntil = 0;
    }

    createEffect(on(() => state.loggedIn(), (loggedIn) => {
        if (!loggedIn) resetDisplay();
    }));

    async function refreshAfterCommand() {
        ignoreSyncUntil = 0;
        await new Promise(resolve => setTimeout(resolve, 500));
        await updateNowPlaying();
        refreshQueueSoon(0);
    }

    function syncTo(ms: number, settle: boolean) {
        syncedProgressMs = ms;
        syncedAtLocalTime = Date.now();
        if (settle) ignoreSyncUntil = Date.now() + SEEK_SETTLE_MS;
        setProgressMs(ms);
    }

    const togglePause = () => runAction('playback-control', async () => {
        if (isPlaying()) {
            await spotifyApi.setPaused();
            setIsPlaying(false);
        } else {
            await spotifyApi.setResume();
            syncTo(progressMs(), false);
            setIsPlaying(true);
        }
    });

    const skipNext = () => runAction('playback-control', async () => {
        await spotifyApi.skipNext();
        await refreshAfterCommand();
    });

    const skipPrevious = () => runAction('playback-control', async () => {
        if (progressMs() > RESTART_THRESHOLD_MS) {
            await spotifyApi.seek(0);
            syncedProgressMs = 0;
            syncedAtLocalTime = Date.now();
            ignoreSyncUntil = Date.now() + SEEK_SETTLE_MS;
            setProgressMs(0);
        } else {
            await spotifyApi.skipPrevious();
            await refreshAfterCommand();
        }
    });

    onMount(() => {
        const stopPolling = startPoller('playback', updateNowPlaying, 2_000);
        const tickInterval = setInterval(tick, 250);

        onCleanup(() => {
            stopPolling();
            clearInterval(tickInterval);
        });
    });

    function tick() {
        if (!isPlaying() || scrubbing()) return;
        const elapsed = Date.now() - syncedAtLocalTime;
        setProgressMs(Math.min(syncedProgressMs + elapsed, durationMs()));
    }

    async function updateNowPlaying() {
        const requestStart = Date.now();
        const res = await spotifyApi.getPlaybackState();
        const requestEnd = Date.now();

        if (!state.loggedIn()) return;

        if (!res || !res.item || res.item.type !== 'track') {
            setIsPlaying(false);
            return;
        }

        const roundTripMs = requestEnd - requestStart;
        const estimatedSnapshotAge = roundTripMs / 2;

        const item: Track = constructTrack(res.item);
        setCurrentTrack(item.name);
        setCurrentAlbum(item.albumName);
        setArtworkLink(item.artworkUrlHi);
        setCurrentArtists(item.artistNames.join(', '));
        setDurationMs(item.durationMs);

        setIsPlaying(res.is_playing);

        if (!scrubbing() && Date.now() >= ignoreSyncUntil) {
            syncedProgressMs = res.progress_ms + estimatedSnapshotAge;
            syncedAtLocalTime = requestEnd;
            setProgressMs(syncedProgressMs);
        }
    }

    function ProgressBarDisplay() {
        let bar!: HTMLDivElement;
        const pct = () => Math.min(displayMs() / durationMs() * 100, 100);

        function positionFrom(e: PointerEvent): number {
            const rect = bar.getBoundingClientRect();
            const ratio = Math.min(1, Math.max(0, (e.clientX - rect.left) / rect.width));
            return Math.round(ratio * durationMs());
        }

        function onDown(e: PointerEvent) {
            if (e.button !== 0 || !currentTrack()) return;
            e.preventDefault();
            (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
            setScrubMs(positionFrom(e));
            setScrubbing(true);
        }

        function onMove(e: PointerEvent) {
            if (scrubbing()) setScrubMs(positionFrom(e));
        }

        function onUp(e: PointerEvent) {
            if (!scrubbing()) return;
            const target = positionFrom(e);
            setScrubbing(false);
            syncedProgressMs = target;
            syncedAtLocalTime = Date.now();
            ignoreSyncUntil = Date.now() + SEEK_SETTLE_MS;
            setProgressMs(target);
            runAction('playback-control', () => spotifyApi.seek(target));
        }

        function onCancel() {
            setScrubbing(false);
        }

        return (
            <div
                class={"progress-display-hit"}
                onPointerDown={onDown}
                onPointerMove={onMove}
                onPointerUp={onUp}
                onPointerCancel={onCancel}
            >
                <div class={"progress-display-outer"} ref={bar}>
                    <div class={"progress-display-inner"} style={{"width": `${pct()}%`}}/>
                    <div class={"progress-dot"} style={{"left": `${pct()}%`}}/>
                </div>
            </div>
        );
    }

    function ProgressBarParent() {
        return (
            <div class={"progress-bar-parent"}>
                <p>{formatMs(displayMs())}</p>
                <ProgressBarDisplay></ProgressBarDisplay>
                <p>{formatMs(durationMs())}</p>
            </div>
        );
    }

    function NowPlayingControls() {
        return (
            <div class={"control-bar"}>
                <button aria-label="Previous" onClick={skipPrevious} disabled={!currentTrack()}>
                    <Icon name="prev"/>
                </button>
                <button aria-label="Play or pause" onClick={togglePause}>
                    <Icon name={isPlaying() ? 'pause' : 'play'}/>
                </button>
                <button aria-label="Next" onClick={skipNext} disabled={!currentTrack()}>
                    <Icon name="next"/>
                </button>
            </div>
        );
    }

    return (
        <div
            class={"now-playing-bar"}
            classList={{compact: compact(), expanded: mobileNav.isMobile() && expanded()}}
        >
            <div
                class={"now-playing-left"}
                role={mobileNav.isMobile() ? 'button' : undefined}
                tabindex={mobileNav.isMobile() ? 0 : undefined}
                aria-expanded={mobileNav.isMobile() ? expanded() : undefined}
                aria-label={mobileNav.isMobile() ? (expanded() ? 'Hide player controls' : 'Show player controls') : undefined}
                onClick={() => mobileNav.isMobile() && setExpanded(!expanded())}
                onKeyDown={(e) => {
                    if (mobileNav.isMobile() && (e.key === 'Enter' || e.key === ' ')) {
                        e.preventDefault();
                        setExpanded(!expanded());
                    }
                }}
            >
                <img class="album-art" src={artworkLink() ?? '/placeholderAlbum.png'} alt={"broken ass image"}/>
                <div class={"now-playing-text"}>
                    <p>{currentTrack() ?? "who knows bruh"}</p>
                    <p>{currentAlbum() ?? "hmmm..."} - {currentArtists() ?? "¯\\_(ツ)_/¯"}</p>
                </div>
                <span class="now-playing-chevron" aria-hidden="true">{expanded() ? '▾' : '▴'}</span>
            </div>
            <div class={"now-playing-center"}>
                <NowPlayingControls/>
                <ProgressBarParent/>
            </div>
        </div>
    );
}