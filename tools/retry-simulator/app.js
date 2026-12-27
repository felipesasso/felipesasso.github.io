/* Retry simulator — runs every strategy through the same incident. */
(function () {
    'use strict';
    const { $, L, esc, num, pct } = Tool;
    const { STRATEGIES, INCIDENT, DURATION, BREAKER, QUEUE_LIMIT } = RetryModel;
    let selected = 'immediate';

    const names = () => ({
        none: L('No retries', 'Sem novas tentativas'),
        immediate: L('Retry immediately', 'Tentar de novo na hora'),
        fixed: L('Wait 1 second', 'Esperar 1 segundo'),
        backoff: L('Exponential backoff with jitter', 'Backoff exponencial com jitter'),
        breaker: L('Backoff and circuit breaker', 'Backoff e circuit breaker'),
    });

    function render() {
        const c = {
            demand: Number($('demand').value),
            capacity: Number($('capacity').value),
            retries: Number($('retries').value),
            timeout: Number($('timeout').value),
        };
        c.incidentCapacity = (c.capacity * Number($('incident').value)) / 100;
        $('demand-out').textContent = `${num(c.demand)}/s`;
        $('capacity-out').textContent = `${num(c.capacity)}/s`;
        $('incident-out').textContent = `${num(c.incidentCapacity)}/s`;
        $('retries-out').textContent = num(c.retries);
        $('timeout-out').textContent = `${num(c.timeout)} s`;

        const label = names();
        const runs = Object.fromEntries(STRATEGIES.map((s) => [s, RetryModel.simulate({ ...c, strategy: s }, Tool.rng(5))]));
        const back = (r) => (r.recovery === null ? L('Never', 'Nunca') : r.recovery === 0 ? L('At once', 'Na hora') : `${num(r.recovery)} s`);
        $('rows').innerHTML = STRATEGIES.map((s) => `
            <tr aria-selected="${s === selected}">
                <td><label class="t-check"><input type="radio" name="strategy" value="${s}"${s === selected ? ' checked' : ''}> ${esc(label[s])}</label></td>
                <td class="num">${pct(runs[s].successRate)}</td>
                <td class="num">${num(runs[s].peak)}/s</td>
                <td class="num">${esc(back(runs[s]))}</td>
            </tr>`).join('');

        const r = runs[selected];
        const worst = c.demand * (selected === 'none' ? 1 : c.retries + 1);
        const text = $('verdict');
        if (r.recovery === null) {
            text.className = 't-msg bad';
            text.textContent = L(
                `The incident ends at ${INCIDENT.to} s, but the service does not come back. ` +
                    (worst > c.capacity
                        ? `When every request fails, ${num(c.demand)}/s with ${c.retries} retries becomes up to ${num(worst)}/s, more than the ${num(c.capacity)}/s it can handle. It spends its time on requests whose clients have already given up.`
                        : `Demand is too close to, or above, what the server can handle.`),
                `O incidente termina aos ${INCIDENT.to} s, mas o serviço não volta. ` +
                    (worst > c.capacity
                        ? `Quando tudo falha, ${num(c.demand)}/s com ${c.retries} novas tentativas viram até ${num(worst)}/s, acima dos ${num(c.capacity)}/s suportados. O servidor gasta tempo com requisições cujos clientes já desistiram.`
                        : `A demanda está muito perto, ou acima, do que o servidor suporta.`)
            );
        } else {
            text.className = 't-msg good';
            text.textContent = r.recovery === 0
                ? L('The service is back to normal as soon as the incident ends.', 'O serviço volta ao normal assim que o incidente termina.')
                : L(`The service is back to normal ${r.recovery} seconds after the incident ends.`, `O serviço volta ao normal ${r.recovery} segundos após o fim do incidente.`);
        }

        const x = Array.from({ length: DURATION }, (_, i) => i);
        const shades = [{ from: INCIDENT.from, to: INCIDENT.to, label: L('Incident', 'Incidente') }];
        const top = Math.max(c.capacity, ...STRATEGIES.map((s) => runs[s].peak));
        Tool.lineChart($('load'), {
            label: L('Requests reaching the server each second', 'Requisições que chegam ao servidor por segundo'),
            x, xName: L('Second', 'Segundo'), yMin: 0, yMax: top, shades,
            series: [{ name: L('Requests, retries included', 'Requisições, com novas tentativas'), color: 2, values: r.attempts }],
            refs: [{ value: c.capacity, label: L(`Normal capacity: ${c.capacity}/s`, `Capacidade normal: ${c.capacity}/s`) }],
        });
        Tool.lineChart($('good'), {
            label: L('Requests answered in time each second', 'Requisições respondidas a tempo por segundo'),
            x, xName: L('Second', 'Segundo'), yMin: 0, yMax: Math.max(c.demand, ...r.goodput) * 1.05, shades,
            series: [{ name: L('Answered in time', 'Respondidas a tempo'), color: 1, values: r.goodput }],
            refs: [{ value: c.demand, label: L(`Demand: ${c.demand}/s`, `Demanda: ${c.demand}/s`) }],
        });
        $('breaker-text').textContent = L(
            `Circuit breaker used here: it opens when at least ${pct(BREAKER.errorRate)} of calls in the last ${BREAKER.window} s failed, fails everything at once for ${BREAKER.openFor} s, then sends ${BREAKER.probes} test calls. If they all work, it closes.`,
            `Circuit breaker usado aqui: abre quando pelo menos ${pct(BREAKER.errorRate)} das chamadas dos últimos ${BREAKER.window} s falharam, recusa tudo de imediato por ${BREAKER.openFor} s e então envia ${BREAKER.probes} chamadas de teste. Se todas funcionarem, ele fecha.`
        );
        $('model-text').textContent = L(
            `The model: one server with a first-in, first-out queue of up to ${QUEUE_LIMIT} requests. It cannot tell that a client has timed out, so it still does that work. Real systems vary; use this for the shape of the problem, not for capacity planning.`,
            `O modelo: um servidor com fila (primeiro a chegar, primeiro a sair) de até ${QUEUE_LIMIT} requisições. Ele não sabe que um cliente desistiu, então faz o trabalho mesmo assim. Sistemas reais variam; use isto para entender o problema, não para planejar capacidade.`
        );
    }

    $('rows').addEventListener('change', (e) => {
        selected = e.target.value;
        render();
        document.querySelector(`input[value="${selected}"]`).focus();
    });
    Tool.watch(['demand', 'capacity', 'incident', 'retries', 'timeout'], render);
    Tool.start(render);
})();
