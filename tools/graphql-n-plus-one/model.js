/* GraphQL N+1 — which SQL each approach runs, and when. No DOM access.
   Every query takes the same time and needs one free connection. */

(function (global) {
    'use strict';

    function dataset({ posts, comments, users }) {
        const list = [];
        for (let i = 0; i < posts; i++) {
            list.push({
                id: i + 1,
                author: (i % users) + 1,
                comments: Array.from({ length: comments }, (_, j) => ((i * 3 + j + 1) % users) + 1),
            });
        }
        return list;
    }

    /* First come, first served over a fixed number of connections. A finished
       query may release more work through its `then`. */
    function schedule(first, connections, latency) {
        const free = new Array(connections).fill(0);
        const pending = [{ ...first, ready: 0 }];
        const done = [];
        while (pending.length) {
            let next = 0;
            for (let i = 1; i < pending.length; i++) if (pending[i].ready < pending[next].ready) next = i;
            const q = pending.splice(next, 1)[0];
            const lane = free.indexOf(Math.min(...free));
            const start = Math.max(free[lane], q.ready);
            const end = start + latency;
            free[lane] = end;
            done.push({ sql: q.sql, kind: q.kind, start, end, lane });
            (q.then || []).forEach((child) => pending.push({ ...child, ready: end }));
        }
        return { queries: done, total: Math.max(...done.map((q) => q.end)) };
    }

    const user = (id) => ({ kind: 'author', sql: `SELECT * FROM users WHERE id = ${id}` });
    const inList = (ids) => `(${ids.join(', ')})`;

    function simulate(cfg) {
        const posts = dataset(cfg);
        const { fields, connections, latency } = cfg;
        const root = { kind: 'posts', sql: `SELECT * FROM posts LIMIT ${cfg.posts}` };

        const naive = [];
        posts.forEach((p) => {
            if (fields.author) naive.push(user(p.author));
            if (fields.comments) {
                naive.push({
                    kind: 'comments',
                    sql: `SELECT * FROM comments WHERE post_id = ${p.id}`,
                    then: fields.commentAuthor ? p.comments.map(user) : [],
                });
            }
        });

        // One loader per request: it removes repeated keys and remembers what it loaded.
        const batched = [];
        const loaded = new Set();
        if (fields.author) {
            posts.forEach((p) => loaded.add(p.author));
            batched.push({ kind: 'author', sql: `SELECT * FROM users WHERE id IN ${inList([...loaded])}` });
        }
        if (fields.comments) {
            const missing = [...new Set(posts.flatMap((p) => p.comments))].filter((id) => !loaded.has(id));
            batched.push({
                kind: 'comments',
                sql: `SELECT * FROM comments WHERE post_id IN ${inList(posts.map((p) => p.id))}`,
                then: fields.commentAuthor && missing.length
                    ? [{ kind: 'author', sql: `SELECT * FROM users WHERE id IN ${inList(missing)}` }]
                    : [],
            });
        }

        return {
            naive: schedule({ ...root, then: naive }, connections, latency),
            loader: schedule({ ...root, then: batched }, connections, latency),
        };
    }

    const api = { simulate };
    if (typeof module !== 'undefined') module.exports = api; else global.N1Model = api;
})(this);
