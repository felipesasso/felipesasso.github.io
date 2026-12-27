/* Cache simulator — request patterns and eviction policies, with no DOM access.
   Every policy loads a key on a miss and evicts one entry when full. */

(function (global) {
    'use strict';

    /* Zipf popularity: key k is requested in proportion to 1 / (k + 1). */
    function zipf(rng, keys) {
        const cumulative = [];
        let total = 0;
        for (let k = 0; k < keys; k++) cumulative.push((total += 1 / (k + 1)));
        return () => {
            const u = rng() * total;
            return cumulative.findIndex((c) => u < c);
        };
    }

    function requests(pattern, count, keys, rng) {
        const popular = zipf(rng, keys);
        const out = [];
        for (let i = 0; i < count; i++) {
            if (pattern === 'uniform') out.push(Math.floor(rng() * keys));
            else if (pattern === 'loop') out.push(i % keys);
            else if (pattern === 'shift') out.push(i < count / 2 ? popular() : keys - 1 - popular());
            // every 100 requests, a batch job reads 30 keys nobody asks for again
            else if (pattern === 'scan' && i % 100 >= 70) out.push(keys + i);
            else out.push(popular());
        }
        return out;
    }

    /* Each policy: get(key, now) → hit?, and add(key, now) after a miss. */
    const policies = {
        LRU(capacity) {
            const m = new Map();
            return {
                get(k) { if (!m.has(k)) return false; m.delete(k); m.set(k, 1); return true; },
                add(k) { if (m.size >= capacity) m.delete(m.keys().next().value); m.set(k, 1); },
                keys: () => [...m.keys()],
            };
        },
        LFU(capacity) {
            const m = new Map(); // key → uses; Map order is recency, which breaks ties
            return {
                get(k) { if (!m.has(k)) return false; const c = m.get(k); m.delete(k); m.set(k, c + 1); return true; },
                add(k) {
                    if (m.size >= capacity) {
                        let victim;
                        let least = Infinity;
                        m.forEach((c, key) => { if (c < least) { least = c; victim = key; } });
                        m.delete(victim);
                    }
                    m.set(k, 1);
                },
                keys: () => [...m.keys()].sort((a, b) => m.get(a) - m.get(b)),
            };
        },
        FIFO(capacity) {
            const m = new Map();
            return {
                get: (k) => m.has(k),
                add(k) { if (m.size >= capacity) m.delete(m.keys().next().value); m.set(k, 1); },
                keys: () => [...m.keys()],
            };
        },
        /* Entries expire ttl requests after they are written; reads do not extend them. */
        TTL(capacity, ttl) {
            const m = new Map();
            return {
                get(k, now) {
                    m.forEach((t, key) => { if (now - t >= ttl) m.delete(key); });
                    return m.has(k);
                },
                add(k, now) { if (m.size >= capacity) m.delete(m.keys().next().value); m.set(k, now); },
                keys: () => [...m.keys()],
            };
        },
    };

    /* Belady's rule: evict the key whose next use is furthest away. It needs to
       know the future, so it is a ceiling to compare with, not a real policy. */
    function optimal(capacity, seq) {
        const next = new Array(seq.length);
        const seen = new Map();
        for (let i = seq.length - 1; i >= 0; i--) {
            next[i] = seen.has(seq[i]) ? seen.get(seq[i]) : Infinity;
            seen.set(seq[i], i);
        }
        const m = new Map();
        return {
            get(k, now) { if (!m.has(k)) return false; m.set(k, next[now]); return true; },
            add(k, now) {
                if (m.size >= capacity) {
                    let victim;
                    let far = -1;
                    m.forEach((n, key) => { if (n > far) { far = n; victim = key; } });
                    m.delete(victim);
                }
                m.set(k, next[now]);
            },
            keys: () => [...m.keys()],
        };
    }

    function simulate(name, seq, capacity, ttl) {
        const cache = name === 'OPT' ? optimal(capacity, seq) : policies[name](capacity, ttl);
        const hits = [];
        const contents = [];
        seq.forEach((k, i) => {
            const hit = cache.get(k, i);
            if (!hit) cache.add(k, i);
            hits.push(hit);
            contents.push(cache.keys());
        });
        return { hits, contents, rate: hits.filter(Boolean).length / seq.length };
    }

    /* Hit rate over the last `size` requests; null until there are enough. */
    function rolling(hits, size) {
        let sum = 0;
        return hits.map((h, i) => {
            sum += h ? 1 : 0;
            if (i >= size) sum -= hits[i - size] ? 1 : 0;
            return i >= size - 1 ? sum / size : null;
        });
    }

    const api = { requests, simulate, rolling };
    if (typeof module !== 'undefined') module.exports = api; else global.CacheModel = api;
})(this);
