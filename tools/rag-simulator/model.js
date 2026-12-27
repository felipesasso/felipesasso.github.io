/* RAG simulator — chunking and BM25 ranking, with no DOM access. */

(function (global) {
    'use strict';

    const STOP = new Set((
        'a an and are as at be by can do does for from has have how i if in is it its my of on or that the their there they this to was we what when where which who will with you your ' +
        'o os as um uma uns umas e ou de do da dos das em no na nos nas por para com sem que quem qual quais quando onde como se ao aos eu voce meu minha seu sua seus suas ser sao foi tem ter pode posso nao mais'
    ).split(' '));

    /* Words as { term, start, end }: lower case, no accents, no very common words. */
    function tokenize(text) {
        const out = [];
        for (const m of text.matchAll(/[\p{L}\p{N}]+/gu)) {
            const term = m[0].toLowerCase().normalize('NFD').replace(/\p{M}/gu, '');
            if (!STOP.has(term)) out.push({ term, start: m.index, end: m.index + m[0].length });
        }
        return out;
    }

    function spans(text, pattern) {
        return [...text.matchAll(pattern)].map((m) => ({ start: m.index + m[0].length - m[0].trimStart().length, end: m.index + m[0].trimEnd().length, words: (m[0].match(/\S+/g) || []).length }))
            .filter((s) => s.words);
    }

    /* Groups units (words, or whole sentences) into chunks of up to `size` words.
       Each chunk repeats up to `overlap` words from the end of the one before. */
    function chunk(text, { size, overlap, sentences }) {
        const units = spans(text, sentences ? /[^.!?\n]+(?:[.!?]+|\n|$)/g : /\S+/g);
        const out = [];
        let i = 0;
        let covered = 0; // units already in an earlier chunk
        while (i < units.length) {
            let j = i;
            let words = 0;
            while (j < units.length && (j === i || words + units[j].words <= size)) words += units[j++].words;
            if (j <= covered) { i = covered; continue; } // only overlap fitted: skip it
            covered = j;
            out.push({ start: units[i].start, end: units[j - 1].end, text: text.slice(units[i].start, units[j - 1].end), words });
            if (j >= units.length) break;
            let next = j;
            let shared = 0;
            while (next - 1 > i && shared + units[next - 1].words <= overlap) shared += units[--next].words;
            i = next;
        }
        return out;
    }

    /* Okapi BM25 with the usual k1 = 1.5 and b = 0.75. */
    function rank(chunks, question) {
        const k1 = 1.5;
        const b = 0.75;
        const docs = chunks.map((c) => tokenize(c.text).map((t) => t.term));
        const mean = docs.reduce((s, d) => s + d.length, 0) / (docs.length || 1) || 1;
        const terms = [...new Set(tokenize(question).map((t) => t.term))];
        const stats = terms.map((term) => {
            const df = docs.filter((d) => d.includes(term)).length;
            return { term, df, idf: Math.log(1 + (docs.length - df + 0.5) / (df + 0.5)) };
        });
        const scores = docs.map((d) => stats.reduce((sum, { term, idf }) => {
            const tf = d.filter((w) => w === term).length;
            return sum + (idf * tf * (k1 + 1)) / (tf + k1 * (1 - b + (b * d.length) / mean));
        }, 0));
        const order = scores.map((_, i) => i).filter((i) => scores[i] > 0).sort((x, y) => scores[y] - scores[x] || x - y);
        return { terms: stats, scores, order };
    }

    const api = { tokenize, chunk, rank };
    if (typeof module !== 'undefined') module.exports = api; else global.RagModel = api;
})(this);
