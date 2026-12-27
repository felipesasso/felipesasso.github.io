/* RAG simulator — splits the text, ranks the chunks and shows the prompt. */
(function () {
    'use strict';
    const { $, L, esc, num } = Tool;

    const SAMPLE = {
        en: `Returns policy. You can return most items within 30 days of delivery. The item must be unused and in its original packaging. Sale items can be exchanged but not returned.

Refunds. We send the refund to the original payment method once the warehouse has checked the item. This takes up to 5 business days. Gift cards are refunded as store credit.

Damaged items. If an item arrives damaged, send us a photo within 48 hours. We pay for the return shipping and send a replacement. In all other cases, the customer pays for return shipping.

Shipping. Standard shipping takes 3 to 7 business days. Express shipping takes 1 to 2 business days and costs 12 dollars. Orders over 80 dollars get free standard shipping.

Warranty. Electronics have a 12-month warranty that covers manufacturing defects. The warranty does not cover drops, water damage or repairs made by other companies.

Account. To change your email address, open Settings and choose Profile. Deleting your account removes your order history, and we cannot restore it.`,
        pt: `Política de devolução. Você pode devolver a maioria dos itens em até 30 dias após a entrega. O item deve estar sem uso e na embalagem original. Itens em promoção podem ser trocados, mas não devolvidos.

Reembolso. Enviamos o reembolso para a forma de pagamento original depois que o depósito confere o item. Isso leva até 5 dias úteis. Vales-presente são reembolsados como crédito na loja.

Itens danificados. Se um item chegar danificado, envie uma foto em até 48 horas. Nós pagamos o frete da devolução e enviamos outro item. Nos demais casos, o cliente paga o frete da devolução.

Entrega. A entrega padrão leva de 3 a 7 dias úteis. A entrega expressa leva de 1 a 2 dias úteis e custa 40 reais. Pedidos acima de 250 reais têm entrega padrão grátis.

Garantia. Eletrônicos têm garantia de 12 meses que cobre defeitos de fabricação. A garantia não cobre quedas, danos por água nem consertos feitos por outras empresas.

Conta. Para mudar seu endereço de email, abra Configurações e escolha Perfil. Excluir a conta apaga seu histórico de pedidos, e não conseguimos recuperá-lo.`,
    };
    const QUESTIONS = {
        en: ['Who pays for return shipping on a damaged item?', 'How long does express shipping take?', 'Can I get my money back?'],
        pt: ['Quem paga o frete da devolução de um item danificado?', 'Quanto tempo leva a entrega expressa?', 'Consigo meu dinheiro de volta?'],
    };
    let shownLang = null;

    // The samples follow the language until the reader edits them.
    function swapSamples() {
        if (shownLang === Tool.lang) return;
        const from = shownLang || 'en';
        if (!shownLang || $('source').value === SAMPLE[from]) $('source').value = SAMPLE[Tool.lang];
        const q = QUESTIONS[from].indexOf($('question').value);
        if (!shownLang) $('question').value = QUESTIONS[Tool.lang][0];
        else if (q >= 0) $('question').value = QUESTIONS[Tool.lang][q];
        shownLang = Tool.lang;
        $('examples').innerHTML = QUESTIONS[Tool.lang].map((t) => `<button type="button" class="t-btn">${esc(t)}</button>`).join('');
    }

    function highlight(text, terms) {
        let out = '';
        let at = 0;
        RagModel.tokenize(text).filter((t) => terms.has(t.term)).forEach((t) => {
            out += `${esc(text.slice(at, t.start))}<mark>${esc(text.slice(t.start, t.end))}</mark>`;
            at = t.end;
        });
        return out + esc(text.slice(at));
    }

    function render() {
        swapSamples();
        const size = Number($('size').value);
        $('overlap').max = Math.floor(size / 2);
        const overlap = Number($('overlap').value);
        const top = Number($('top').value);
        const text = $('source').value;
        const question = $('question').value;
        const wordsLabel = (n) => (n === 1 ? L('1 word', '1 palavra') : L(`${num(n)} words`, `${num(n)} palavras`));
        $('size-out').textContent = wordsLabel(size);
        $('overlap-out').textContent = wordsLabel(overlap);
        $('top-out').textContent = num(top);
        [...$('examples').children].forEach((b) => b.setAttribute('aria-pressed', String(b.textContent === question)));

        const chunks = RagModel.chunk(text, { size, overlap, sentences: $('sentences').checked });
        const { terms, scores, order } = RagModel.rank(chunks, question);
        const picked = order.slice(0, top);
        const best = Math.max(...scores, 1e-9);
        const found = new Set(terms.filter((t) => t.df).map((t) => t.term));

        const prompt = `${L('Answer using only the context below. If the answer is not there, say so.', 'Responda usando apenas o contexto abaixo. Se a resposta não estiver nele, diga isso.')}\n\n${picked
            .map((i, n) => `[${n + 1}] ${chunks[i].text.replace(/\s+/g, ' ')}`).join('\n\n') || L('(no context found)', '(nenhum contexto encontrado)')}\n\n${L('Question', 'Pergunta')}: ${question}`;
        const tokens = (s) => Math.ceil(s.length / 4);
        Tool.stats($('stats'), [
            { label: L('Chunks', 'Trechos'), value: num(chunks.length), note: L(`${num(picked.length)} sent to the model`, `${num(picked.length)} enviados ao modelo`) },
            { label: L('Prompt size', 'Tamanho do prompt'), value: `≈ ${num(tokens(prompt))} tokens`, note: L('estimated at 4 characters per token', 'estimado em 4 caracteres por token') },
            { label: L('The whole text would be', 'O texto inteiro teria'), value: `≈ ${num(tokens(text))} tokens`, note: '' },
        ]);

        const msg = $('match');
        const typed = {};
        RagModel.tokenize(question).forEach((t) => { typed[t.term] = typed[t.term] || question.slice(t.start, t.end).toLowerCase(); });
        const missing = terms.filter((t) => !t.df).map((t) => typed[t.term]);
        const matched = [...found].map((t) => typed[t]).join(', ');
        if (!terms.length) { msg.className = 't-msg'; msg.textContent = L('Write a question to rank the chunks.', 'Escreva uma pergunta para ordenar os trechos.'); }
        else if (!found.size) {
            msg.className = 't-msg bad';
            msg.textContent = L('No chunk shares a word with this question, so nothing is retrieved, even if the text answers it in other words. Embedding search compares meaning and could find it.',
                'Nenhum trecho tem uma palavra em comum com a pergunta, então nada é recuperado, mesmo que o texto responda com outras palavras. A busca por embeddings compara significado e poderia encontrar.');
        } else {
            msg.className = `t-msg ${missing.length ? 'warn' : 'good'}`;
            msg.textContent = L(`Words matched: ${matched}.`, `Palavras encontradas: ${matched}.`) +
                (missing.length ? ' ' + L(`Not in the text: ${missing.join(', ')}.`, `Não estão no texto: ${missing.join(', ')}.`) : '');
        }

        $('chunks').innerHTML = chunks.map((c, i) => {
            const place = picked.indexOf(i);
            return `<li class="rag-chunk${place >= 0 ? ' picked' : ''}">
                <div class="t-row"><span class="t-tag${place >= 0 ? ' accent' : ''}">${place >= 0 ? L(`Sent, rank ${place + 1}`, `Enviado, posição ${place + 1}`) : L('Not sent', 'Não enviado')}</span>
                <span class="t-note">${esc(wordsLabel(c.words))} · ${L('score', 'pontuação')} ${num(scores[i], 2)}</span></div>
                <div class="rag-score"><div style="width:${(scores[i] / best) * 100}%"></div></div>
                <p>${highlight(c.text, found)}</p></li>`;
        }).join('');
        $('prompt').textContent = prompt;
    }

    $('examples').addEventListener('click', (e) => {
        if (e.target.tagName !== 'BUTTON') return;
        $('question').value = e.target.textContent;
        render();
    });
    Tool.watch(['source', 'question', 'size', 'overlap', 'top', 'sentences'], render);
    Tool.copy($('copy'), () => $('prompt').textContent);
    Tool.start(render);
})();
