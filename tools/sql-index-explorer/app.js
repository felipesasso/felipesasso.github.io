/* SQL index explorer — build an index and a query, and see what gets read. */
(function () {
    'use strict';
    const { $, L, esc, num, pct } = Tool;
    const { COLUMNS } = IndexModel;
    const rows = IndexModel.makeRows(Tool.rng(42));
    const VALUES = { customer_id: 42, status: 'pending', country: 'BR', created_at: '2025-10-01', total: 400 };
    const RANGE = ['created_at', 'total'];

    const presets = [
        { en: 'A customer’s pending orders', pt: 'Pedidos pendentes de um cliente', ops: { customer_id: '=', status: '=' }, orderBy: '' },
        { en: 'Pending orders since October', pt: 'Pedidos pendentes desde outubro', ops: { status: '=', created_at: '>=' }, orderBy: '' },
        { en: 'Orders from Brazil, by date', pt: 'Pedidos do Brasil, por data', ops: { country: '=' }, orderBy: 'created_at' },
        { en: 'Large orders in Brazil since October', pt: 'Pedidos grandes no Brasil desde outubro', ops: { country: '=', created_at: '>=', total: '>=' }, orderBy: '' },
    ];
    let index = ['created_at', 'status'];
    let ops = { ...presets[1].ops };
    let orderBy = '';

    const literal = (v) => (typeof v === 'number' ? v : `'${v}'`);
    const query = () => ({ filters: COLUMNS.filter((c) => ops[c]).map((col) => ({ col, op: ops[col], value: VALUES[col] })), orderBy });

    function sqlText(q) {
        const where = q.filters.map((f, i) => `${i ? '  AND' : 'WHERE'} ${f.col} ${f.op} ${literal(f.value)}`);
        return ['SELECT * FROM orders', ...where, ...(orderBy ? [`ORDER BY ${orderBy}`] : [])].join('\n') + ';';
    }

    function renderControls() {
        $('presets').innerHTML = presets.map((p, i) => {
            const on = orderBy === p.orderBy && COLUMNS.every((c) => (ops[c] || '') === (p.ops[c] || ''));
            return `<button type="button" class="t-btn" data-preset="${i}" aria-pressed="${on}">${esc(L(p.en, p.pt))}</button>`;
        }).join('');
        $('filters').innerHTML = COLUMNS.map((c) => `
            <label class="t-field"><span class="t-field-head t-mono">${c}</span>
                <select data-filter="${c}">
                    <option value="">${L('not filtered', 'sem filtro')}</option>
                    <option value="="${ops[c] === '=' ? ' selected' : ''}>= ${esc(literal(VALUES[c]))}</option>
                    ${RANGE.includes(c) ? `<option value=">="${ops[c] === '>=' ? ' selected' : ''}>&gt;= ${esc(literal(VALUES[c]))}</option>` : ''}
                </select></label>`).join('') +
            `<label class="t-field"><span class="t-field-head t-mono">ORDER BY</span>
                <select data-order><option value="">${L('any order', 'qualquer ordem')}</option>
                ${COLUMNS.map((c) => `<option${orderBy === c ? ' selected' : ''}>${c}</option>`).join('')}</select></label>`;

        const roleText = {
            seek: L('narrows the search', 'reduz a busca'),
            range: L('narrows it, and stops here', 'reduz, e para aqui'),
            filter: L('only checked entry by entry', 'só conferida entrada por entrada'),
            idle: L('not used to search', 'não usada na busca'),
        };
        const p = IndexModel.plan(index, query());
        $('index').innerHTML = index.map((c, i) => `
            <li><span class="t-mono"><b>${i + 1}. ${c}</b></span>
                <span class="t-tag ${p.roles[i] === 'seek' || p.roles[i] === 'range' ? 'accent' : p.roles[i] === 'filter' ? 'warm' : ''}">${roleText[p.roles[i]]}</span>
                <span class="idx-actions">
                    <button type="button" class="t-btn" data-up="${i}" ${i ? '' : 'disabled'} aria-label="${esc(L(`Move ${c} earlier`, `Mover ${c} para antes`))}">↑</button>
                    <button type="button" class="t-btn" data-down="${i}" ${i < index.length - 1 ? '' : 'disabled'} aria-label="${esc(L(`Move ${c} later`, `Mover ${c} para depois`))}">↓</button>
                    <button type="button" class="t-btn" data-drop="${i}" aria-label="${esc(L(`Remove ${c}`, `Remover ${c}`))}">✕</button>
                </span></li>`).join('') || `<li class="t-note">${L('No index: the database reads the whole table.', 'Sem índice: o banco lê a tabela inteira.')}</li>`;
        $('add').innerHTML = COLUMNS.filter((c) => !index.includes(c)).map((c) => `<button type="button" class="t-btn t-mono" data-add="${c}">+ ${c}</button>`).join('');
    }

    function render() {
        renderControls();
        const q = query();
        const r = IndexModel.run(rows, index, q);
        $('sql').textContent = `${index.length ? `CREATE INDEX idx_orders ON orders (${index.join(', ')});\n\n` : ''}${sqlText(q)}`;

        Tool.stats($('stats'), [
            { label: r.seeks ? L('Index entries read', 'Entradas do índice lidas') : L('Rows read', 'Linhas lidas'), value: num(r.read), note: L(`of ${num(rows.length)}`, `de ${num(rows.length)}`) },
            { label: L('Rows returned', 'Linhas retornadas'), value: num(r.found), note: r.read ? L(`${pct(r.found / r.read)} of what was read`, `${pct(r.found / r.read)} do que foi lido`) : '' },
            { label: L('Extra sort step', 'Ordenação extra'), value: !orderBy ? '–' : r.sorted ? L('No', 'Não') : L('Yes', 'Sim'), note: !orderBy ? L('no order requested', 'nenhuma ordem pedida') : r.sorted ? L('the index is already in order', 'o índice já está na ordem') : L('the result must be sorted', 'o resultado precisa ser ordenado') },
        ]);

        const v = $('verdict');
        if (!q.filters.length) { v.className = 't-msg'; v.textContent = L('With no filter, every row is read. An index can still help by providing the order.', 'Sem filtro, todas as linhas são lidas. Um índice ainda pode ajudar fornecendo a ordem.'); }
        else if (!r.seeks) {
            v.className = 't-msg bad';
            v.textContent = index.length
                ? L(`The query does not filter on ${index[0]}, the first column of the index. The matching entries are scattered, so the index cannot narrow the search.`,
                    `A consulta não filtra por ${index[0]}, a primeira coluna do índice. As entradas que servem ficam espalhadas, então o índice não reduz a busca.`)
                : L('Without an index, the database checks every row.', 'Sem índice, o banco confere todas as linhas.');
        } else if (r.read > r.found) {
            v.className = 't-msg warn';
            v.textContent = L(`The index narrows the search to ${num(r.read)} entries, but only ${num(r.found)} match. The rest are read and discarded.`,
                `O índice reduz a busca a ${num(r.read)} entradas, mas só ${num(r.found)} servem. O resto é lido e descartado.`);
        } else {
            v.className = 't-msg good';
            v.textContent = L('The index goes straight to the matching entries and reads nothing else.', 'O índice vai direto às entradas que servem e não lê mais nada.');
        }

        const best = IndexModel.suggest(rows, q);
        const b = $('suggest');
        const gain = best && IndexModel.run(rows, best, q);
        const same = best && index.length > 0 && r.read === gain.read && r.sorted === gain.sorted;
        b.hidden = !best || same;
        if (best) b.textContent = L(`Use (${best.join(', ')}): reads ${num(gain.read)}`, `Usar (${best.join(', ')}): lê ${num(gain.read)}`);
        $('suggest-same').hidden = !same;

        // the strip: every entry in index order
        const entries = IndexModel.layout(rows, index, q);
        const W = 1000;
        const unit = W / entries.length;
        const start = entries.findIndex((e) => e.read);
        let ticks = '';
        entries.forEach((e, i) => { if (e.hit) ticks += `M${(i * unit).toFixed(2)} 0h${Math.max(unit, 1).toFixed(2)}v34h-${Math.max(unit, 1).toFixed(2)}z`; });
        $('strip').innerHTML = `<svg viewBox="0 0 ${W} 34" preserveAspectRatio="none" role="img" aria-label="${esc(L(`${r.read} of ${rows.length} entries read, ${r.found} match`, `${r.read} de ${rows.length} entradas lidas, ${r.found} servem`))}">
            <rect width="${W}" height="34" fill="var(--track)"/>
            ${start >= 0 ? `<rect x="${start * unit}" width="${Math.max(1.5, r.read * unit)}" height="34" fill="var(--series-1)" opacity="0.3"/>` : ''}
            <path d="${ticks}" fill="var(--series-2)"/></svg>`;

        // a window of entries around the start of the part that is read
        const from = Math.max(0, Math.min(entries.length - 10, start < 0 ? 0 : start - 2));
        const cols = [...index, ...COLUMNS.filter((c) => !index.includes(c))];
        $('entries').innerHTML = `<thead><tr><th>#</th>${cols.map((c) => `<th class="t-mono">${c}</th>`).join('')}<th></th></tr></thead><tbody>${entries.slice(from, from + 10).map((e, i) => `
            <tr aria-selected="${e.read}"><td class="num">${num(from + i + 1)}</td>${cols.map((c) => `<td${index.includes(c) ? '' : ' style="color:var(--text-secondary)"'}>${esc(e.row[c])}</td>`).join('')}
            <td>${e.hit ? `<span class="t-tag warm">${L('returned', 'retornada')}</span>` : e.read ? `<span class="t-tag">${L('read, discarded', 'lida, descartada')}</span>` : ''}</td></tr>`).join('')}</tbody>`;
    }

    document.addEventListener('click', (e) => {
        const d = e.target.dataset;
        if (!d || e.target.tagName !== 'BUTTON') return;
        const swap = (i, j) => { [index[i], index[j]] = [index[j], index[i]]; };
        if (d.preset) { ops = { ...presets[d.preset].ops }; orderBy = presets[d.preset].orderBy; }
        else if (d.up) swap(+d.up, +d.up - 1);
        else if (d.down) swap(+d.down, +d.down + 1);
        else if (d.drop) index.splice(+d.drop, 1);
        else if (d.add) index.push(d.add);
        else if (e.target.id === 'suggest') index = IndexModel.suggest(rows, query());
        else return;
        const key = Object.keys(d)[0];
        render();
        // the button was redrawn: keep keyboard focus on its replacement
        const again = key && document.querySelector(`[data-${key}="${d[key]}"]:not(:disabled)`);
        if (again) again.focus();
    });
    $('filters').addEventListener('change', (e) => {
        const col = e.target.dataset.filter;
        if (col) { if (e.target.value) ops[col] = e.target.value; else delete ops[col]; } else orderBy = e.target.value;
        render();
        $('filters').querySelector(col ? `[data-filter="${col}"]` : '[data-order]').focus();
    });
    Tool.start(render);
})();
