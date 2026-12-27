/* Python Concurrency — live diagrams
   One script per topic id, run by the engine in /tools/shared/anim-engine.js.
   See go-concurrency/animations.js for the same format. */

(function () {
    'use strict';

    function L(en, pt) {
        return (window.TOPICS_I18N && window.TOPICS_I18N.currentLanguage === 'pt') ? pt : en;
    }

    const RED = '#DC2626';
    const rowY = (i) => 20 + i * 80;

    const TOPIC_ANIMATIONS = {
        gil: {
            height: 215,
            async run(api) {
                const threads = [0, 1].map((i) => api.box('thread ' + (i + 1), 60, 25 + i * 115, 150));
                const cores = [0, 1].map((i) => api.box(L('core ', 'núcleo ') + (i + 1), 510, 25 + i * 115, 150));
                cores.forEach((c) => api.state(c, 'idle', L('idle', 'parado')));
                threads.forEach((t) => api.state(t, 'idle', L('has work to do', 'tem trabalho')));
                await api.say(L('Two threads have calculations to do, and the machine has two cores.', 'Duas threads têm cálculos a fazer, e a máquina tem dois núcleos.'));

                const gil = api.token('GIL', 360, 105);
                gil.r = 15;
                const give = async (i, dur) => {
                    const other = 1 - i;
                    api.state(threads[other], 'blocked', L('waiting for the GIL', 'esperando o GIL'));
                    api.state(cores[other], 'idle', L('idle', 'parado'));
                    await api.move(gil, 232, 48 + i * 115, dur);
                    api.state(threads[i], 'running', L('running Python', 'executando Python'));
                    api.state(cores[i], 'running', threads[i].label);
                };
                await give(0, 500);
                await api.say(L('Only the thread that holds the GIL can run Python code. The other waits, and a core stays idle.', 'Só a thread que tem o GIL executa código Python. A outra espera, e um núcleo fica parado.'));
                const swap = (async () => {
                    for (const i of [1, 0, 1, 0, 1]) {
                        await give(i, 250);
                        await api.sleep(550);
                    }
                })();
                await api.all([swap, api.say(L('They take turns every few milliseconds. The total time is about the same as with one thread.', 'Elas se revezam a cada poucos milissegundos. O tempo total é quase o mesmo que com uma thread.'))]);

                api.remove(gil);
                threads.forEach((t, i) => {
                    api.state(t, 'running', L('running Python', 'executando Python'));
                    api.state(cores[i], 'running', t.label);
                });
                await api.say(L('In the optional free-threaded build there is no GIL, so both cores work at the same time.', 'Na versão opcional sem GIL (free-threaded), os dois núcleos trabalham ao mesmo tempo.'));
            },
        },

        threads: {
            height: 255,
            async run(api) {
                const threads = [0, 1, 2].map((i) => api.box('thread ' + (i + 1), 40, rowY(i), 170));
                const server = api.box(L('server', 'servidor'), 540, 100, 140);
                threads.forEach((t) => api.state(t, 'idle', L('ready', 'pronta')));
                api.state(server, 'running', L('answers in its own time', 'responde no seu tempo'));
                await api.say(L('Three threads each need an answer from a server.', 'Três threads precisam, cada uma, de uma resposta do servidor.'));

                const requests = [];
                const send = (async () => {
                    for (let i = 0; i < 3; i++) {
                        api.state(threads[i], 'running', L('sending', 'enviando'));
                        await api.sleep(500);
                        const r = api.token(i + 1, 228, rowY(i) + 23);
                        requests.push(r);
                        api.state(threads[i], 'blocked', L('waiting, GIL released', 'esperando, GIL livre'));
                        api.move(r, 522, 97 + i * 26, 900).catch(() => {});
                        await api.sleep(500);
                    }
                })();
                await api.all([send, api.say(L('A thread that waits for the network releases the GIL, so the next one can run.', 'Uma thread que espera a rede libera o GIL, então a próxima pode executar.'))]);

                const answer = async (i, wait) => {
                    await api.sleep(wait);
                    await api.move(requests[i], 228, rowY(i) + 23, 700);
                    api.state(threads[i], 'running', L('got the answer', 'recebeu a resposta'));
                    await api.sleep(500);
                    api.remove(requests[i]);
                    api.state(threads[i], 'done', L('finished', 'terminou'));
                };
                await api.all([answer(1, 200), answer(0, 900), answer(2, 1600), api.say(L('Answers can arrive in any order. All three were waiting at the same time.', 'As respostas podem chegar em qualquer ordem. As três estavam esperando ao mesmo tempo.'))]);
                await api.say(L('The total is close to the slowest wait, not the sum of the three.', 'O total fica perto da espera mais longa, não da soma das três.'));
            },
        },

        processes: {
            height: 255,
            async run(api) {
                const main = api.box(L('main process', 'processo principal'), 30, 100, 160);
                api.state(main, 'running', L('splits the work', 'divide o trabalho'));
                const procs = [0, 1, 2].map((i) => api.box(L('process ', 'processo ') + (i + 1), 480, rowY(i), 190));
                procs.forEach((p) => api.state(p, 'idle', L('own memory, own GIL', 'memória e GIL próprios')));
                await api.say(L('Each process is a separate Python, with its own memory and its own GIL.', 'Cada processo é um Python separado, com memória e GIL próprios.'));

                const parts = [0, 1, 2].map((i) => api.token('p' + (i + 1), 208, 123));
                api.state(main, 'running', L('sends copies (pickle)', 'envia cópias (pickle)'));
                await api.all(parts.map((t, i) => api.sleep(i * 250).then(() => api.move(t, 462, rowY(i) + 23, 800))));
                api.state(main, 'blocked', L('waiting for results', 'esperando resultados'));
                procs.forEach((p, i) => api.state(p, 'running', L('calculating on core ', 'calculando no núcleo ') + (i + 1)));
                await api.say(L('The data is copied to each one. Then all three calculate at the same time, on different cores.', 'Os dados são copiados para cada um. Depois os três calculam ao mesmo tempo, em núcleos diferentes.'));

                await api.all([1, 2, 0].map(async (i, k) => {
                    await api.sleep(k * 500);
                    parts[i].value = 'r' + (i + 1);
                    api.state(procs[i], 'done', L('sent the result', 'enviou o resultado'));
                    await api.move(parts[i], 208, 98 + i * 25, 800);
                }));
                api.state(main, 'running', L('joins the results', 'junta os resultados'));
                await api.say(L('Results are copied back. It pays off when calculating takes much longer than copying.', 'Os resultados são copiados de volta. Compensa quando calcular demora bem mais que copiar.'));
            },
        },

        'event-loop': {
            height: 255,
            async run(api) {
                const loop = api.box('event loop', 40, 100, 140);
                const tasks = ['A', 'B', 'C'].map((n, i) => api.box(L('task ', 'tarefa ') + n, 480, rowY(i), 170));
                api.state(loop, 'running', L('one thread', 'uma thread'));
                tasks.forEach((t) => api.state(t, 'idle', L('ready', 'pronta')));
                await api.say(L('One thread runs the event loop. It gives the turn to one task at a time.', 'Uma thread executa o event loop. Ele dá a vez a uma tarefa por vez.'));

                const turn = api.token('▶', 198, 123);
                const run = async (i, note, end, endNote) => {
                    api.state(loop, 'idle', L('gave the turn', 'passou a vez'));
                    await api.move(turn, 462, rowY(i) + 23, 450);
                    api.state(tasks[i], 'running', note);
                    await api.sleep(900);
                    api.state(tasks[i], end, endNote);
                    await api.move(turn, 198, 123, 450);
                    api.state(loop, 'running', L('picks a ready task', 'escolhe uma pronta'));
                    await api.sleep(250);
                };
                const wait = L('await: waiting', 'await: esperando');
                await api.all([run(0, L('running', 'executando'), 'blocked', wait), api.say(L('Task A runs until it reaches an await that has to wait. Then it hands the turn back.', 'A tarefa A executa até um await que precisa esperar. Então ela devolve a vez.'))]);
                await api.all([
                    (async () => {
                        await run(1, L('running', 'executando'), 'blocked', wait);
                        await run(2, L('running', 'executando'), 'blocked', wait);
                    })(),
                    api.say(L('While A waits, the loop runs B and C. No extra threads are needed.', 'Enquanto A espera, o loop executa B e C. Não são necessárias outras threads.')),
                ]);
                api.state(tasks[1], 'idle', L('answer arrived', 'resposta chegou'));
                await api.say(L('B’s answer arrives first, so B is the next to continue.', 'A resposta de B chega primeiro, então B é a próxima a continuar.'));
                const fin = L('finished', 'terminou');
                await run(1, L('continues', 'continua'), 'done', fin);
                api.state(tasks[0], 'idle', L('answer arrived', 'resposta chegou'));
                await run(0, L('continues', 'continua'), 'done', fin);
                api.state(tasks[2], 'idle', L('answer arrived', 'resposta chegou'));
                await run(2, L('continues', 'continua'), 'done', fin);
                api.state(loop, 'done', L('nothing left to run', 'nada mais a executar'));
                await api.say(L('Tasks switch only at an await, never in the middle of ordinary code.', 'As tarefas só trocam em um await, nunca no meio de código comum.'));
            },
        },

        'task-groups': {
            height: 300,
            async run(api) {
                const main = api.box('async with TaskGroup', 30, 100, 180);
                api.state(main, 'running', L('starts three tasks', 'inicia três tarefas'));
                const names = ['profile', 'orders', 'history'];
                const tasks = names.map((n, i) => api.box(n, 480, rowY(i), 170));
                tasks.forEach((t) => api.state(t, 'running', L('running', 'executando')));
                await api.say(L('The block starts three tasks and waits for all of them.', 'O bloco inicia três tarefas e espera por todas.'));
                api.state(main, 'blocked', L('waiting for all', 'esperando todas'));
                await api.sleep(500);
                api.state(tasks[0], 'done', L('finished', 'terminou'));
                await api.say(L('profile finishes normally. The block keeps waiting for the others.', 'profile termina normalmente. O bloco continua esperando as outras.'));

                api.state(tasks[1], 'killed', 'ValueError');
                const err = api.token('!', 462, rowY(1) + 23, RED);
                await api.say(L('orders fails. The group learns about it…', 'orders falha. O grupo fica sabendo…'));
                await api.move(err, 228, 123, 600);
                const cancel = api.token('✕', 228, 123, RED);
                api.remove(err);
                await api.move(cancel, 462, rowY(2) + 23, 700);
                api.remove(cancel);
                api.state(tasks[2], 'killed', L('cancelled', 'cancelada'));
                await api.say(L('…and cancels history, which would otherwise keep running for nothing.', '…e cancela history, que de outra forma continuaria rodando à toa.'));
                api.state(main, 'killed', L('raises the error', 'lança o erro'));
                api.banner('ExceptionGroup: ValueError');
                await api.say(L('The block ends only after every task has stopped, then raises the errors together.', 'O bloco só termina quando todas as tarefas pararam, e então lança os erros juntos.'));
            },
        },

        timeouts: {
            height: 200,
            async run(api) {
                const main = api.box('asyncio.timeout(2)', 40, 80, 170);
                const task = api.box('slow_report()', 480, 80, 180);
                const clock = api.label('0.0 s', 360, 40, { size: 15, bold: true, color: 'text' });
                api.state(main, 'blocked', L('waiting', 'esperando'));
                api.state(task, 'running', L('opens a connection', 'abre uma conexão'));
                await api.say(L('The block gives the call two seconds.', 'O bloco dá dois segundos para a chamada.'));

                api.state(task, 'blocked', L('await: waiting', 'await: esperando'));
                const tick = (async () => {
                    for (let i = 1; i <= 20; i++) {
                        await api.sleep(170);
                        clock.text = (i / 10).toFixed(1).replace('.', L('.', ',')) + ' s';
                    }
                })();
                await api.all([tick, api.say(L('The answer does not come, and the time runs out.', 'A resposta não chega, e o tempo acaba.'))]);

                clock.color = 'brass';
                api.state(main, 'running', L('cancels the task', 'cancela a tarefa'));
                const x = api.token('✕', 228, 103, RED);
                await api.move(x, 462, 103, 600);
                api.remove(x);
                api.state(task, 'running', L('finally: closes connection', 'finally: fecha a conexão'));
                await api.say(L('CancelledError appears at the await. The finally block still runs, so the connection is closed.', 'CancelledError aparece no await. O bloco finally ainda executa, então a conexão é fechada.'));
                api.state(task, 'killed', L('cancelled', 'cancelada'));
                api.state(main, 'killed', 'TimeoutError');
                await api.say(L('Outside the block, the program sees a TimeoutError and can move on.', 'Fora do bloco, o programa vê um TimeoutError e pode seguir em frente.'));
            },
        },

        queues: {
            height: 215,
            async run(api) {
                const producer = api.box(L('producer', 'produtor'), 25, 85, 140);
                const q = api.channel('Queue(maxsize=3)', 285, 90, 3);
                const consumers = ['A', 'B'].map((n, i) => api.box(L('consumer ', 'consumidor ') + n, 545, 25 + i * 115, 150));
                consumers.forEach((c) => api.state(c, 'blocked', L('get(): empty', 'get(): vazia')));
                api.state(producer, 'running', 'put(…)');
                await api.say(L('The producer is faster than the consumers.', 'O produtor é mais rápido que os consumidores.'));

                const items = [];
                const put = async (v) => {
                    const t = api.token(v, 183, 108);
                    if (items.length >= 3) {
                        api.state(producer, 'blocked', L('put(): full, waiting', 'put(): cheia, espera'));
                        return t;
                    }
                    api.state(producer, 'running', `put(${v})`);
                    const slot = q.slotXY(items.length);
                    items.push(t);
                    await api.move(t, slot.x, slot.y, 350);
                    return t;
                };
                const take = async (i) => {
                    const t = items.shift();
                    const y = 48 + i * 115;
                    api.state(consumers[i], 'running', L('working on ', 'trabalhando em ') + t.value);
                    items.forEach((it, k) => api.move(it, q.slotXY(k).x, q.slotXY(k).y, 250).catch(() => {}));
                    await api.move(t, 527, y, 400);
                    return t;
                };
                await put(1);
                const a = await take(0);
                await put(2);
                const b = await take(1);
                await api.say(L('Each item goes to exactly one consumer.', 'Cada item vai para exatamente um consumidor.'));
                await put(3);
                await put(4);
                await put(5);
                const held = await put(6);
                await api.say(L('The queue is full, so put() waits. The producer slows down instead of filling the memory.', 'A fila está cheia, então put() espera. O produtor desacelera em vez de encher a memória.'));

                api.remove(a);
                const c = await take(0);
                const slot = q.slotXY(items.length);
                items.push(held);
                await api.move(held, slot.x, slot.y, 350);
                api.state(producer, 'done', L('nothing left to send', 'nada mais a enviar'));
                await api.say(L('Consumer A finishes and takes the next item. The free place lets put() continue.', 'O consumidor A termina e pega o próximo item. A vaga livre permite que put() continue.'));

                let mine = [c, b];
                for (const i of [1, 0, 1]) {
                    api.remove(mine[i]);
                    mine[i] = await take(i);
                    await api.sleep(700);
                }
                await api.sleep(500);
                mine.forEach((t) => api.remove(t));
                consumers.forEach((x) => api.state(x, 'done', L('received None: stops', 'recebeu None: para')));
                await api.say(L('At the end the producer sends one None per consumer, and each one stops.', 'No fim, o produtor envia um None por consumidor, e cada um para.'));
            },
        },

        semaphores: {
            height: 300,
            async run(api) {
                const free = api.label('', 500, 60, { size: 15, bold: true, color: 'brass' });
                const show = (n) => { free.text = L('free places: ', 'vagas livres: ') + n; };
                show(2);
                api.label('Semaphore(2)', 500, 36, { size: 12 });
                const service = api.box(L('service', 'serviço'), 430, 130, 140);
                api.state(service, 'idle', L('no calls', 'nenhuma chamada'));
                const tasks = [0, 1, 2, 3, 4].map((i) => api.box(L('task ', 'tarefa ') + (i + 1), 40, 14 + i * 56, 170));
                tasks.forEach((t) => api.state(t, 'idle', L('ready', 'pronta')));
                await api.say(L('Five tasks want to call a service that accepts two calls at a time.', 'Cinco tarefas querem chamar um serviço que aceita duas chamadas por vez.'));

                let busy = 0;
                const update = () => {
                    show(2 - busy);
                    api.state(service, busy ? 'running' : 'idle', busy === 0 ? L('no calls', 'nenhuma chamada') : busy === 1 ? L('1 call', '1 chamada') : L('2 calls', '2 chamadas'));
                };
                const enter = async (i, seat) => {
                    busy++;
                    api.state(tasks[i], 'running', L('has a place', 'tem uma vaga'));
                    update();
                    const t = api.token(i + 1, 228, 37 + i * 56);
                    await api.move(t, 412, 142 + seat * 27, 450);
                    return t;
                };
                const leave = (i, t) => {
                    busy--;
                    api.remove(t);
                    api.state(tasks[i], 'done', L('finished', 'terminou'));
                    update();
                };
                const first = await api.all([enter(0, 0), enter(1, 1)]);
                [2, 3, 4].forEach((i) => api.state(tasks[i], 'blocked', L('waiting for a place', 'esperando vaga')));
                await api.say(L('Tasks 1 and 2 take the two places. The others wait their turn.', 'As tarefas 1 e 2 ocupam as duas vagas. As outras esperam a vez.'));

                leave(1, first[1]);
                const third = await enter(2, 1);
                await api.say(L('When task 2 finishes it gives its place back, and task 3 takes it.', 'Quando a tarefa 2 termina, devolve a vaga, e a tarefa 3 a ocupa.'));
                leave(0, first[0]);
                const fourth = await enter(3, 0);
                await api.sleep(600);
                leave(2, third);
                const fifth = await enter(4, 1);
                await api.sleep(600);
                leave(3, fourth);
                await api.sleep(600);
                leave(4, fifth);
                await api.say(L('All five finished, and the service never had more than two calls at once.', 'As cinco terminaram, e o serviço nunca teve mais de duas chamadas ao mesmo tempo.'));
            },
        },

        locks: {
            height: 235,
            async run(api) {
                const counter = api.label('counter = 0', 360, 32, { size: 16, bold: true, color: 'text' });
                const lock = api.label(L('no lock', 'sem lock'), 360, 58, { size: 12 });
                const a = api.box('thread A', 50, 105, 190);
                const b = api.box('thread B', 480, 105, 190);
                const ready = L('ready', 'pronta');
                api.state(a, 'idle', ready);
                api.state(b, 'idle', ready);
                await api.say(L('Two threads each run counter += 1 once. The result should be 2.', 'Duas threads executam counter += 1 uma vez cada. O resultado deveria ser 2.'));
                api.state(a, 'running', L('read 0', 'leu 0'));
                await api.sleep(700);
                api.state(b, 'running', L('read 0', 'leu 0'));
                await api.say(L('A reads 0. Before it writes, the threads switch, and B reads 0 as well.', 'A lê 0. Antes de gravar, as threads trocam, e B também lê 0.'));
                api.state(a, 'done', L('wrote 1', 'gravou 1'));
                counter.text = 'counter = 1';
                await api.sleep(900);
                api.state(b, 'done', L('wrote 1', 'gravou 1'));
                counter.color = 'brass';
                await api.say(L('Both write 1. One of the updates is lost.', 'As duas gravam 1. Uma das atualizações se perdeu.'));

                counter.text = 'counter = 0';
                counter.color = 'text';
                lock.text = L('lock: free', 'lock: livre');
                api.state(a, 'idle', ready);
                api.state(b, 'idle', ready);
                await api.say(L('The same again, now with a lock around the change.', 'De novo, agora com um lock em volta da alteração.'));
                lock.text = L('lock: held by A', 'lock: com A');
                api.state(a, 'running', L('read 0', 'leu 0'));
                api.state(b, 'blocked', L('waiting for the lock', 'esperando o lock'));
                await api.say(L('A holds the lock while it reads and writes. B has to wait.', 'A segura o lock enquanto lê e grava. B precisa esperar.'));
                counter.text = 'counter = 1';
                api.state(a, 'running', L('wrote 1', 'gravou 1'));
                await api.sleep(800);
                api.state(a, 'done', L('released the lock', 'liberou o lock'));
                lock.text = L('lock: held by B', 'lock: com B');
                api.state(b, 'running', L('read 1', 'leu 1'));
                await api.sleep(1100);
                counter.text = 'counter = 2';
                api.state(b, 'done', L('wrote 2', 'gravou 2'));
                lock.text = L('lock: free', 'lock: livre');
                await api.say(L('B reads the updated value, and the result is 2.', 'B lê o valor atualizado, e o resultado é 2.'));
            },
        },

        'blocking-the-loop': {
            height: 255,
            async run(api) {
                const loop = api.box('event loop', 30, 100, 150);
                const tasks = ['A', 'B', 'C'].map((n, i) => api.box(L('request ', 'requisição ') + n, 280, rowY(i), 170));
                api.state(loop, 'running', L('running', 'executando'));
                tasks.forEach((t) => api.state(t, 'idle', L('ready', 'pronta')));
                await api.say(L('Three requests share one event loop.', 'Três requisições dividem um event loop.'));

                const turn = api.token('▶', 198, 123);
                await api.move(turn, 262, 43, 400);
                api.state(tasks[0], 'running', 'time.sleep(5)');
                api.state(loop, 'blocked', L('stuck in A', 'preso em A'));
                tasks.slice(1).forEach((t) => api.state(t, 'blocked', L('ready, but frozen', 'pronta, mas parada')));
                await api.say(L('A calls time.sleep, which does not give the turn back. B and C could run, but nobody can start them.', 'A chama time.sleep, que não devolve a vez. B e C poderiam executar, mas ninguém pode iniciá-las.'));

                await api.move(turn, 198, 123, 400);
                api.state(loop, 'running', L('running', 'executando'));
                tasks.forEach((t) => api.state(t, 'idle', L('ready', 'pronta')));
                const thread = api.box('thread', 550, 20, 140);
                api.state(thread, 'idle', L('from the pool', 'do pool'));
                await api.say(L('Now A uses await asyncio.to_thread(time.sleep, 5).', 'Agora A usa await asyncio.to_thread(time.sleep, 5).'));
                await api.move(turn, 262, 43, 400);
                const call = api.token('fn', 468, 43);
                await api.move(call, 532, 43, 400);
                api.state(thread, 'running', 'time.sleep(5)');
                api.state(tasks[0], 'blocked', L('await: waiting', 'await: esperando'));
                await api.move(turn, 198, 123, 400);

                const others = (async () => {
                    for (const i of [1, 2]) {
                        await api.move(turn, 262, rowY(i) + 23, 400);
                        api.state(tasks[i], 'running', L('running', 'executando'));
                        await api.sleep(900);
                        api.state(tasks[i], 'done', L('answered', 'respondida'));
                        await api.move(turn, 198, 123, 400);
                    }
                })();
                await api.all([others, api.say(L('The wait happens in a thread, and A gives the turn back. B and C are answered in the meantime.', 'A espera acontece em uma thread, e A devolve a vez. B e C são respondidas enquanto isso.'))]);
                api.state(thread, 'done', L('finished', 'terminou'));
                await api.move(call, 468, 43, 400);
                api.remove(call);
                await api.move(turn, 262, 43, 400);
                api.state(tasks[0], 'done', L('answered', 'respondida'));
                await api.say(L('When the thread finishes, A continues. The loop was never blocked.', 'Quando a thread termina, A continua. O loop nunca ficou bloqueado.'));
            },
        },
    };

    window.TOPIC_ANIMATIONS = TOPIC_ANIMATIONS;
})();
