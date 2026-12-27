/* A/B test simulator — reads the controls and draws the results. */
(function () {
    'use strict';
    const { $, L, num, pct } = Tool;
    const RUNS = 2000;
    let seed = 7;

    function read() {
        const base = Number($('base').value) / 100;
        const lift = Number($('lift').value) / 100;
        return {
            base,
            lift,
            target: base * (1 + lift),
            perDay: Math.round(Number($('visitors').value) / 2),
            days: Number($('days').value),
            alpha: Number($('alpha').value),
        };
    }

    function render() {
        const c = read();
        const days = Array.from({ length: c.days }, (_, i) => i + 1);
        const conf = pct(1 - c.alpha);
        $('base-out').textContent = pct(c.base, 1);
        $('lift-out').textContent = `${c.lift > 0 ? '+' : ''}${pct(c.lift)}`;
        $('visitors-out').textContent = num(c.perDay * 2);
        $('days-out').textContent = num(c.days);

        // planning
        const need = ABModel.sampleSize(c.base, c.target, c.alpha, 0.8);
        const needDays = Math.ceil(need / c.perDay);
        const finite = Number.isFinite(need);
        Tool.stats($('plan'), [
            {
                label: L('Visitors needed in each version', 'Visitantes necessários em cada versão'),
                value: finite ? num(need) : '–',
                note: finite
                    ? L('for an 80% chance of detecting the effect', 'para 80% de chance de detectar o efeito')
                    : L('there is no effect to detect', 'não há efeito para detectar'),
            },
            {
                label: L('Days needed with this traffic', 'Dias necessários com este tráfego'),
                value: finite ? num(needDays) : '–',
                note: finite
                    ? needDays > c.days
                        ? L(`longer than the ${c.days} days planned`, `mais que os ${c.days} dias planejados`)
                        : L(`fits in the ${c.days} days planned`, `cabe nos ${c.days} dias planejados`)
                    : '',
            },
            {
                label: L('Conversion rate of B, if the effect is real', 'Taxa de conversão de B, se o efeito for real'),
                value: pct(c.target, 2),
                note: L(`against ${pct(c.base, 2)} in A`, `contra ${pct(c.base, 2)} em A`),
            },
        ]);

        // one experiment
        const run = ABModel.runExperiment(Tool.rng(seed), c.base, c.target, c.perDay, c.days, c.alpha);
        const last = c.days - 1;
        const sig = run.p[last] < c.alpha;
        const early = run.firstHit >= 0 && run.firstHit < last;
        const pText = run.p[last] < 0.001 ? '< 0.001'.replace('.', L('.', ',')) : `= ${num(run.p[last], 3)}`;
        const result = $('result');
        result.className = `t-msg ${sig ? 'good' : ''}`;
        result.textContent = (sig
            ? L(`On day ${c.days} the difference is statistically significant (p ${pText}).`, `No dia ${c.days}, a diferença é estatisticamente significativa (p ${pText}).`)
            : L(`On day ${c.days} the difference is not statistically significant (p ${pText}).`, `No dia ${c.days}, a diferença não é estatisticamente significativa (p ${pText}).`)) +
            (early ? ' ' + L(`Someone checking daily would have seen significance on day ${run.firstHit + 1}.`, `Quem olhasse todo dia teria visto significância já no dia ${run.firstHit + 1}.`) : '');
        const pp = (v) => `${v > 0 ? '+' : ''}${num(v * 100, 2)} ${L('pp', 'p.p.')}`;
        Tool.lineChart($('run'), {
            label: L('Difference in conversion between B and A, by day, with its confidence interval', 'Diferença de conversão entre B e A, por dia, com intervalo de confiança'),
            x: days,
            xName: L('Day', 'Dia'),
            series: [{ name: L('Measured difference (B − A)', 'Diferença medida (B − A)'), color: 1, values: run.diff, band: { lo: run.lo, hi: run.hi } }],
            // the first days are so noisy that they would flatten everything else
            yMin: Math.min(...run.lo.slice(Math.min(2, last))),
            yMax: Math.max(...run.hi.slice(Math.min(2, last))),
            yFormat: pp,
            refs: [{ value: 0, label: L('No difference', 'Sem diferença') }],
            mark: early ? { index: run.firstHit, label: L('first p below the limit', 'primeiro p abaixo do limite') } : null,
            tipExtra: (i) => `${conf}: ${pp(run.lo[i])} ${L('to', 'a')} ${pp(run.hi[i])}`,
            height: 250,
        });

        // peeking
        const none = ABModel.significanceByDay(Tool.rng(11), c.base, c.base, c.perDay, c.days, c.alpha, RUNS);
        $('peek-text').textContent = L(
            `In ${num(RUNS)} simulated tests where A and B are identical, ${pct(none.peek[last])} looked significant on at least one day. Reading the result only on day ${c.days}, ${pct(none.once[last])} did.`,
            `Em ${num(RUNS)} testes simulados em que A e B são idênticas, ${pct(none.peek[last])} pareceram significativos em pelo menos um dia. Lendo o resultado só no dia ${c.days}, foram ${pct(none.once[last])}.`
        );
        Tool.lineChart($('peek'), {
            label: L('False positives by day, with and without daily checks', 'Falsos positivos por dia, com e sem checagem diária'),
            x: days,
            xName: L('Day', 'Dia'),
            yMin: 0,
            yFormat: (v) => pct(v),
            series: [
                { name: L('Checked every day, stopped at the first “win”', 'Checado todo dia, parado na primeira “vitória”'), color: 2, values: none.peek },
                { name: L('Checked once, on that day', 'Checado uma única vez, naquele dia'), color: 1, values: none.once },
            ],
            refs: [{ value: c.alpha, label: L(`Accepted limit: ${pct(c.alpha)}`, `Limite aceito: ${pct(c.alpha)}`) }],
        });
    }

    Tool.watch(['base', 'lift', 'visitors', 'days', 'alpha'], render);
    $('again').addEventListener('click', () => { seed += 1; render(); });
    Tool.start(render);
})();
