/* Retry and circuit breaker simulator — no DOM access.
   Users send requests at a steady rate to one server with a first-in,
   first-out queue. The server does not know when a client has given up, so it
   still spends time on requests that already timed out. */

(function (global) {
    'use strict';

    const TICK = 0.1; // seconds
    const DURATION = 120;
    const INCIDENT = { from: 20, to: 40 };
    const QUEUE_LIMIT = 500;
    const BREAKER = { window: 2, minCalls: 20, errorRate: 0.5, openFor: 5, probes: 10 };

    const STRATEGIES = ['none', 'immediate', 'fixed', 'backoff', 'breaker'];

    /* Seconds to wait before retry number `n` (1 = first retry). */
    function delay(strategy, n, rng) {
        if (strategy === 'immediate') return 0;
        if (strategy === 'fixed') return 1;
        return rng() * Math.min(20, 2 ** (n - 1)); // exponential, with full jitter
    }

    function makeBreaker() {
        const win = Math.round(BREAKER.window / TICK);
        let state = 'closed';
        let until = 0;
        let sent = 0;
        let good = 0;
        let log = [];
        return {
            get state() { return state; },
            allow(tick) {
                if (state === 'open' && tick >= until) { state = 'half'; sent = 0; good = 0; }
                if (state === 'closed') return true;
                if (state === 'half' && sent < BREAKER.probes) { sent++; return true; }
                return false;
            },
            record(tick, ok) {
                const open = () => { state = 'open'; until = tick + BREAKER.openFor / TICK; log = []; };
                if (state === 'half') {
                    if (!ok) open();
                    else if (++good >= BREAKER.probes) { state = 'closed'; log = []; }
                } else if (state === 'closed') {
                    log.push([tick, ok]);
                    while (log.length && log[0][0] <= tick - win) log.shift();
                    const errors = log.reduce((c, e) => c + (e[1] ? 0 : 1), 0);
                    if (log.length >= BREAKER.minCalls && errors / log.length >= BREAKER.errorRate) open();
                }
            },
        };
    }

    function simulate(cfg, rng) {
        const { demand, capacity, incidentCapacity, retries, timeout, strategy } = cfg;
        const ticks = Math.round(DURATION / TICK);
        const maxTries = strategy === 'none' ? 1 : retries + 1;
        const breaker = strategy === 'breaker' ? makeBreaker() : null;
        const starts = Array.from({ length: ticks + 1 }, () => []); // attempts due at each tick
        const expiry = Array.from({ length: ticks + 1 }, () => []); // attempts that time out then
        const queue = [];
        let head = 0;
        let arriving = 0;
        let serving = 0;

        const secs = DURATION;
        const attempts = new Array(secs).fill(0);
        const goodput = new Array(secs).fill(0);
        const openTime = new Array(secs).fill(0);
        let users = 0;
        let ok = 0;
        let failed = 0;
        let sentTotal = 0;

        function fail(req, tick, counts) {
            if (breaker && counts) breaker.record(tick, false);
            if (req.tries >= maxTries) { failed++; return; }
            const at = tick + Math.max(1, Math.round(delay(strategy, req.tries, rng) / TICK));
            if (at < ticks) starts[at].push(req);
        }

        for (let t = 0; t < ticks; t++) {
            const now = t * TICK;
            const sec = Math.floor(now + 1e-9);

            // 1. clients give up on attempts that took too long
            expiry[t].forEach((a) => {
                if (a.done) return;
                a.done = true;
                fail(a.req, t, true);
            });

            // 2. new users arrive, and retries come due
            arriving += demand * TICK;
            while (arriving >= 1 - 1e-9) { arriving -= 1; users++; starts[t].push({ tries: 0 }); }
            starts[t].forEach((req) => {
                if (breaker && !breaker.allow(t)) { failed++; return; } // fail fast, server untouched
                req.tries++;
                attempts[sec]++;
                sentTotal++;
                if (queue.length - head >= QUEUE_LIMIT) { fail(req, t, true); return; }
                const a = { req, done: false };
                queue.push(a);
                const end = t + Math.round(timeout / TICK);
                if (end < ticks) expiry[end].push(a);
            });

            // 3. the server works through the queue
            const inIncident = now >= INCIDENT.from && now < INCIDENT.to;
            serving = Math.min(serving + (inIncident ? incidentCapacity : capacity) * TICK, capacity);
            while (serving >= 1 - 1e-9 && head < queue.length) {
                serving -= 1;
                const a = queue[head++];
                if (a.done) continue; // work wasted on a client that left
                a.done = true;
                ok++;
                goodput[sec]++;
                if (breaker) breaker.record(t, true);
            }
            if (head === queue.length) serving = Math.min(serving, 1);
            if (breaker && breaker.state === 'open') openTime[sec] += TICK;
        }

        // recovered = five seconds in a row serving at least 95% of demand
        let recovery = null;
        const reached = (s) => goodput[s] >= demand * 0.95;
        for (let s = INCIDENT.to; s + 5 <= secs && recovery === null; s++) {
            if ([0, 1, 2, 3, 4].every((k) => reached(s + k))) recovery = s - INCIDENT.to;
        }
        return {
            attempts,
            goodput,
            openTime,
            successRate: ok / (ok + failed),
            peak: Math.max(...attempts),
            amplification: sentTotal / users,
            recovery,
        };
    }

    const api = { simulate, STRATEGIES, INCIDENT, DURATION, BREAKER, QUEUE_LIMIT };
    if (typeof module !== 'undefined') module.exports = api; else global.RetryModel = api;
})(this);
