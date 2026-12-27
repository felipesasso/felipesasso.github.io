/* GraphQL N+1 — draws both timelines and lists the SQL. */
(function () {
    'use strict';
    const { $, L, esc, num } = Tool;
    const LOG_LIMIT = 14;
    const KINDS = { posts: 1, author: 2, comments: 3 };

    function queryText(c) {
        const lines = ['query {', `  posts(first: ${c.posts}) {`, '    title'];
        if (c.fields.author) lines.push('    author { name }');
        if (c.fields.comments) lines.push('    comments {', '      text', ...(c.fields.commentAuthor ? ['      author { name }'] : []), '    }');
        return [...lines, '  }', '}'].join('\n');
    }

    function timeline(el, plan, scale, lanes) {
        const used = Math.min(lanes, Math.max(...plan.queries.map((q) => q.lane)) + 1);
        const h = used > 12 ? 9 : 14;
        const width = Math.max(260, el.clientWidth);
        const X = (t) => (t / scale) * (width - 2);
        const svg = plan.queries.map((q, i) => {
            const w = Math.max(1, X(q.end) - X(q.start) - 2);
            return `<rect data-i="${i}" x="${X(q.start).toFixed(1)}" y="${q.lane * h}" width="${w.toFixed(1)}" height="${h - 2}" rx="${Math.min(3, w / 2)}" fill="var(--series-${KINDS[q.kind]})"/>`;
        }).join('');
        el.innerHTML = `<svg viewBox="0 0 ${width} ${used * h}" height="${used * h}" role="img" aria-label="${esc(L(
            `Timeline: ${plan.queries.length} queries in ${plan.total} ms`, `Linha do tempo: ${plan.queries.length} consultas em ${plan.total} ms`))}">${svg}</svg><div class="t-tip" hidden></div>`;
        const tip = el.querySelector('.t-tip');
        el.onpointermove = (e) => {
            const i = e.target.dataset ? e.target.dataset.i : undefined;
            if (i === undefined) { tip.hidden = true; return; }
            const q = plan.queries[i];
            const sql = q.sql.length > 90 ? `${q.sql.slice(0, 90)}…` : q.sql;
            tip.innerHTML = `<b>${num(q.start)}–${num(q.end)} ms</b><br><span class="t-mono">${esc(sql)}</span>`;
            tip.hidden = false;
            Tool.placeTip(tip, X(q.end), (q.lane + 1) * h + 4, width);
        };
        el.onpointerleave = () => { tip.hidden = true; };
    }

    function log(el, queries) {
        const shown = queries.slice(0, LOG_LIMIT).map((q) => q.sql).join('\n');
        const more = queries.length - LOG_LIMIT;
        el.textContent = more > 0 ? `${shown}\n${L(`… and ${num(more)} more`, `… e mais ${num(more)}`)}` : shown;
    }

    function render() {
        const c = {
            posts: Number($('posts').value),
            comments: Number($('comments').value),
            users: Number($('users').value),
            connections: Number($('connections').value),
            latency: Number($('latency').value),
            fields: { author: $('f-author').checked, comments: $('f-comments').checked, commentAuthor: $('f-comments').checked && $('f-cauthor').checked },
        };
        ['posts', 'comments', 'users', 'connections'].forEach((id) => { $(`${id}-out`).textContent = num(c[id]); });
        $('latency-out').textContent = `${num(c.latency)} ms`;
        $('f-cauthor').disabled = !c.fields.comments;
        $('query').textContent = queryText(c);

        const { naive, loader } = N1Model.simulate(c);
        const queriesLabel = (p) => (p.queries.length === 1 ? L('1 query', '1 consulta') : L(`${num(p.queries.length)} queries`, `${num(p.queries.length)} consultas`));
        Tool.stats($('stats'), [
            { label: L('One query per field', 'Uma consulta por campo'), value: queriesLabel(naive), note: L(`${num(naive.total)} ms in total`, `${num(naive.total)} ms no total`) },
            { label: L('With DataLoader', 'Com DataLoader'), value: queriesLabel(loader), note: L(`${num(loader.total)} ms in total`, `${num(loader.total)} ms no total`) },
        ]);
        const parts = [L('1 for the posts', '1 dos posts')];
        if (c.fields.author) parts.push(L(`${c.posts} for post authors`, `${c.posts} dos autores dos posts`));
        if (c.fields.comments) parts.push(L(`${c.posts} for comment lists`, `${c.posts} das listas de comentários`));
        if (c.fields.commentAuthor) parts.push(L(`${num(c.posts * c.comments)} for comment authors`, `${num(c.posts * c.comments)} dos autores dos comentários`));
        $('sum').textContent = L(`Without batching: ${parts.join(' + ')}.`, `Sem agrupar: ${parts.join(' + ')}.`);
        timeline($('naive'), naive, naive.total, c.connections);
        timeline($('loader'), loader, naive.total, c.connections);
        log($('naive-log'), naive.queries);
        log($('loader-log'), loader.queries);
    }

    $('sample').textContent = `// one loader per request, never shared between users
const users = new DataLoader(async (ids) => {
  const rows = await db.query(
    'SELECT * FROM users WHERE id = ANY($1)', [ids]);
  const byId = new Map(rows.map((u) => [u.id, u]));
  // same length and order as ids
  return ids.map((id) => byId.get(id) ?? null);
});

const resolvers = {
  Post:    { author: (post, _, ctx) => ctx.users.load(post.authorId) },
  Comment: { author: (c, _, ctx) => ctx.users.load(c.authorId) },
};`;
    Tool.watch(['posts', 'comments', 'users', 'connections', 'latency', 'f-author', 'f-comments', 'f-cauthor'], render);
    let timer;
    window.addEventListener('resize', () => { clearTimeout(timer); timer = setTimeout(render, 150); });
    Tool.start(render);
})();
