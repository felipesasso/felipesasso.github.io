/* SQL index explorer — how far a composite B-tree index narrows a query.
   Works on 5,000 made-up orders, so the counts are measured, not guessed.
   No DOM access. */

(function (global) {
    'use strict';

    const COLUMNS = ['customer_id', 'status', 'country', 'created_at', 'total'];
    const ROWS = 5000;

    function makeRows(rng) {
        const pick = (pairs) => {
            let u = rng();
            for (const [value, share] of pairs) { if (u < share) return value; u -= share; }
            return pairs[0][0];
        };
        return Array.from({ length: ROWS }, (_, id) => ({
            id: id + 1,
            customer_id: 1 + Math.floor(rng() * 200),
            status: pick([['shipped', 0.7], ['paid', 0.15], ['cancelled', 0.1], ['pending', 0.05]]),
            country: pick([['US', 0.35], ['BR', 0.25], ['DE', 0.15], ['FR', 0.13], ['JP', 0.12]]),
            created_at: new Date(Date.UTC(2025, 0, 1 + Math.floor(rng() * 365))).toISOString().slice(0, 10),
            total: 5 + Math.floor(rng() * 496),
        }));
    }

    const matches = (row, f) => (f.op === '=' ? row[f.col] === f.value : row[f.col] >= f.value);
    const compare = (a, b, cols) => {
        for (const c of cols) { if (a[c] < b[c]) return -1; if (a[c] > b[c]) return 1; }
        return a.id - b.id;
    };

    /* What the index can do for the query.
       roles, per index column: 'seek' (equality, narrows the search),
       'range' (narrows, and ends the narrowing), 'filter' (checked entry by
       entry) or 'idle'. */
    function plan(index, query) {
        const byCol = Object.fromEntries(query.filters.map((f) => [f.col, f]));
        const roles = [];
        let k = 0;
        while (k < index.length && byCol[index[k]] && byCol[index[k]].op === '=') { roles.push('seek'); k++; }
        const usable = index.slice(0, k).map((c) => byCol[c]);
        if (k < index.length && byCol[index[k]]) { roles.push('range'); usable.push(byCol[index[k]]); }
        for (let i = roles.length; i < index.length; i++) roles.push(byCol[index[i]] ? 'filter' : 'idle');

        // Within the narrowed part, entries are ordered by the first column after
        // the equalities. A column fixed by an equality is trivially in order.
        const sort = query.orderBy;
        const eqFixed = sort && byCol[sort] && byCol[sort].op === '=';
        const sorted = !sort || eqFixed || index[k] === sort;
        return { roles, usable, sorted, seeks: usable.length > 0 };
    }

    function run(rows, index, query) {
        const p = plan(index, query);
        const found = rows.filter((r) => query.filters.every((f) => matches(r, f))).length;
        const read = p.seeks ? rows.filter((r) => p.usable.every((f) => matches(r, f))).length : rows.length;
        return { ...p, read, found };
    }

    /* The index laid out in order, with the entries the query reads and returns. */
    function layout(rows, index, query) {
        const p = plan(index, query);
        const entries = index.length ? [...rows].sort((a, b) => compare(a, b, index)) : rows;
        return entries.map((row) => ({
            row,
            read: !p.seeks || p.usable.every((f) => matches(row, f)),
            hit: query.filters.every((f) => matches(row, f)),
        }));
    }

    function permutations(list) {
        if (!list.length) return [[]];
        return list.flatMap((x, i) => permutations([...list.slice(0, i), ...list.slice(i + 1)]).map((rest) => [x, ...rest]));
    }

    /* The column order that reads fewest entries; ties go to the one that avoids
       a sort, then to the shorter index. */
    function suggest(rows, query) {
        const used = [...new Set([...query.filters.map((f) => f.col), ...(query.orderBy ? [query.orderBy] : [])])];
        const seen = new Map();
        permutations(used).forEach((perm) => {
            for (let n = 1; n <= perm.length; n++) seen.set(perm.slice(0, n).join(), perm.slice(0, n));
        });
        let best = null;
        const counts = new Map();
        seen.forEach((index) => {
            const p = plan(index, query);
            const key = p.usable.map((f) => f.col).sort().join();
            if (!counts.has(key)) counts.set(key, run(rows, index, query).read);
            const score = [counts.get(key), p.sorted ? 0 : 1, index.length];
            const diff = best ? score.map((s, i) => s - best.score[i]).find((d) => d !== 0) : -1;
            if (diff < 0) best = { index, score };
        });
        return best && best.index;
    }

    const api = { COLUMNS, ROWS, makeRows, plan, run, layout, suggest };
    if (typeof module !== 'undefined') module.exports = api; else global.IndexModel = api;
})(this);
