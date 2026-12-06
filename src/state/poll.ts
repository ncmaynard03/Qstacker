import {createEffect, on} from "solid-js";
import {state} from "./state.ts";
import {needsLogin, reportError} from "../network/guard.ts";

const FAILURES_BEFORE_NOTICE = 2;
const MAX_BACKOFF_FACTOR = 8;

export function startPoller(source: string, fn: () => Promise<unknown>, intervalMs: number): () => void {
    let timer: ReturnType<typeof setTimeout> | undefined;
    let stopped = false;
    let running = false;
    let failures = 0;

    function schedule() {
        if (stopped || !state.loggedIn()) return;
        timer = setTimeout(run, intervalMs * Math.min(2 ** failures, MAX_BACKOFF_FACTOR));
    }

    async function run() {
        clearTimeout(timer);
        if (stopped || running || !state.loggedIn()) return;
        running = true;
        let stopPolling = false;
        try {
            await fn();
            failures = 0;
            if (state.loggedIn()) state.setProblem(source, null);
        } catch (e) {
            if (state.loggedIn()) {
                if (needsLogin(e)) {
                    stopPolling = true;
                    reportError(source, e);
                } else {
                    failures++;
                    console.warn(`[${source}] poll failed (${failures})`, e);
                    if (failures >= FAILURES_BEFORE_NOTICE) reportError(source, e);
                }
            }
        } finally {
            running = false;
        }
        if (!stopPolling) schedule();
    }

    createEffect(on(() => state.loggedIn(), (loggedIn) => {
        failures = 0;
        clearTimeout(timer);
        if (loggedIn) run();
    }));

    return () => {
        stopped = true;
        clearTimeout(timer);
    };
}