/* Cache simulator — compares the policies and steps through one run. */
(function () {
    'use strict';
    const { $, L, esc, num, pct } = Tool;
    const COUNT = 600;
    const WINDOW = 50;
    const NAMES = ['LRU', 'LFU', 'FIFO', 'TTL', 'OPT'];
    let seed = 3;
    let results = {};
    let seq = [];

    const title = (n) => (n === 'OPT' ? L('Best possible', 'Melhor possível') : n);
    const describe = () => ({
        LRU: L('evicts the key unused for longest', 'remove a chave sem uso há mais tempo'),
        LFU: L('evicts the key used least often', 'remove a chave menos usada'),
        FIFO: L('evicts the key loaded first', 'remove a chave carregada primeiro'),
        TTL: L('like FIFO, and keys also expire', 'como FIFO, e as chaves também expiram'),
        OPT: L('knows the future; only a ceiling', 'conhece o futuro; é só um teto'),
    });
    const patterns = () => ({
        popular: L('A few keys get most requests. Real traffic often looks like this.', 'Poucas chaves recebem a maioria das requisições. O tráfego real costuma ser assim.'),
        shift: L('Halfway through, the popular keys change. LFU keeps old favourites for too long.', 'Na metade, as chaves populares mudam. O LFU segura os antigos favoritos por tempo demais.'),
        scan: L('A batch job regularly reads 30 keys that are never requested again, pushing useful ones out.', 'Um processo em lote lê de tempos em tempos 30 chaves que ninguém pede de novo, expulsando as úteis.'),
        loop: L('Keys are read in order, over and over. If they do not all fit, LRU and FIFO evict each key just before it is needed.', 'As chaves são lidas em ordem, repetidamente. Se não cabem todas, LRU e FIFO removem cada chave pouco antes de ela ser pedida.'),
        uniform: L('Every key is equally likely, so no policy can predict much.', 'Todas as chaves têm a mesma chance, então nenhuma política consegue prever muito.'),
    });

    function render() {
        const capacity = Number($('capacity').value);
        const keys = Number($('keys').value);
        const ttl = Number($('ttl').value);
        const pattern = $('pattern').value;
        $('capacity-out').textContent = num(capacity);
        $('keys-out').textContent = num(keys);
        $('ttl-out').textContent = num(ttl);
        $('pattern-text').textContent = patterns()[pattern];

        seq = CacheModel.requests(pattern, COUNT, keys, Tool.rng(seed));
        results = Object.fromEntries(NAMES.map((n) => [n, CacheModel.simulate(n, seq, capacity, ttl)]));

        const what = describe();
        $('bars').innerHTML = NAMES.map((n, i) => `
            <div class="t-bar">
                <span><b>${esc(title(n))}</b><br><span class="t-note">${esc(what[n])}</span></span>
                <div class="t-bar-track"><div class="t-bar-fill" style="width:${results[n].rate * 100}%;background:${n === 'OPT' ? 'var(--text-secondary)' : `var(--series-${i + 1})`}"></div></div>
                <span class="t-bar-value">${pct(results[n].rate)}</span>
            </div>`).join('');

        Tool.lineChart($('chart'), {
            label: L('Hit rate over time for each policy', 'Taxa de acerto ao longo do tempo para cada política'),
            x: seq.map((_, i) => i + 1),
            xName: L('Request', 'Requisição'),
            yMin: 0,
            yMax: 1,
            yFormat: (v) => pct(v),
            height: 260,
            series: NAMES.map((n, i) => ({ name: title(n), color: n === 'OPT' ? 'ref' : i + 1, values: CacheModel.rolling(results[n].hits, WINDOW) })),
        });
        renderStep();
    }

    function renderStep() {
        const i = Number($('step').value) - 1;
        const keyName = (k) => `k${k + 1}`;
        $('step-out').textContent = `${num(i + 1)} / ${num(COUNT)}`;
        $('step-key').textContent = keyName(seq[i]);
        $('prev').disabled = i === 0;
        $('next').disabled = i === COUNT - 1;
        $('contents').innerHTML = NAMES.slice(0, 4).map((n) => {
            const r = results[n];
            const before = i ? r.contents[i - 1] : [];
            const gone = before.filter((k) => !r.contents[i].includes(k));
            const chips = r.contents[i].map((k) => `<span class="t-tag${k === seq[i] ? ' accent' : ''}">${keyName(k)}</span>`).join(' ');
            return `<tr>
                <th scope="row">${n}</th>
                <td><span class="t-msg ${r.hits[i] ? 'good' : 'bad'}">${r.hits[i] ? L('Hit', 'Acerto') : L('Miss', 'Falha')}</span></td>
                <td>${chips}</td>
                <td>${gone.map((k) => `<span class="t-tag warm">${keyName(k)}</span>`).join(' ') || '–'}</td>
            </tr>`;
        }).join('');
    }

    function move(by) {
        $('step').value = Number($('step').value) + by;
        renderStep();
    }

    Tool.watch(['capacity', 'keys', 'ttl', 'pattern'], render);
    Tool.watch(['step'], renderStep);
    $('prev').addEventListener('click', () => move(-1));
    $('next').addEventListener('click', () => move(1));
    $('again').addEventListener('click', () => { seed += 1; render(); });
    Tool.start(render);
})();
