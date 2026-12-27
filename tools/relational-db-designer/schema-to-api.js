/* Turns the designer's tables into starter resources for the RESTful API
   Designer, in the format of that tool's Save button.

   Each table gets list, create, read, update and delete endpoints. A join
   table (a primary key made only of two foreign keys) becomes a nested
   collection instead, e.g. /posts/{postId}/tags. */

(function (global) {
    'use strict';

    const TEXT = {
        en: {
            list: (n) => `List ${n}`, create: (n) => `Create ${n}`, get: (n) => `Get ${n}`, update: (n) => `Update ${n}`, remove: (n) => `Delete ${n}`,
            listOf: (c, p) => `List ${c} of ${p}`, link: (c, p) => `Add ${c} to ${p}`, unlink: (c, p) => `Remove ${c} from ${p}`,
            ok: 'OK', created: 'Created', noContent: 'Done, no content', invalid: 'Invalid data', missing: 'Not found', conflict: 'Already exists',
            limit: 'Maximum number of items', offset: 'Number of items to skip', filter: (c) => `Only items with this ${c}`, id: (n) => `The ${n}'s key`,
        },
        pt: {
            list: (n) => `Listar ${n}`, create: (n) => `Criar ${n}`, get: (n) => `Buscar ${n}`, update: (n) => `Atualizar ${n}`, remove: (n) => `Excluir ${n}`,
            listOf: (c, p) => `Listar ${c} de ${p}`, link: (c, p) => `Associar ${c} a ${p}`, unlink: (c, p) => `Desassociar ${c} de ${p}`,
            ok: 'OK', created: 'Criado', noContent: 'Concluído, sem conteúdo', invalid: 'Dados inválidos', missing: 'Não encontrado', conflict: 'Já existe',
            limit: 'Número máximo de itens', offset: 'Quantos itens pular', filter: (c) => `Somente itens com este ${c}`, id: (n) => `Chave de ${n}`,
        },
    };

    const words = (s) => String(s).normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/([a-z0-9])([A-Z])/g, '$1 $2').toLowerCase().match(/[a-z0-9]+/g) || ['table'];
    const kebab = (s) => words(s).join('-');
    const camel = (s) => words(s).map((w, i) => (i ? w[0].toUpperCase() + w.slice(1) : w)).join('');

    /* Good enough for English table names; the result is only a label. */
    function singular(name) {
        const w = words(name);
        const last = w.pop();
        let one = last;
        if (/^(series|species|news)$/.test(last)) one = last;
        else if (/ies$/.test(last) && last.length > 4) one = last.slice(0, -3) + 'y';
        else if (/(ss|x|ch|sh|us)es$/.test(last)) one = last.slice(0, -2);
        else if (/s$/.test(last) && !/(ss|us|is)$/.test(last)) one = last.slice(0, -1);
        return [...w, one].join(' ');
    }

    function jsonType(sql) {
        if (/^(INT|BIGINT|SMALLINT|TINYINT)/.test(sql)) return 'integer';
        if (/^(FLOAT|DOUBLE|DECIMAL)/.test(sql)) return 'number';
        if (/^BOOLEAN/.test(sql)) return 'boolean';
        return 'string';
    }

    function sample(col) {
        const t = col.type;
        if (/^JSON/.test(t)) return {};
        if (/^DATETIME|^TIMESTAMP/.test(t)) return '2025-01-15T10:30:00Z';
        if (/^DATE/.test(t)) return '2025-01-15';
        if (/^UUID/.test(t)) return '3f2b8c1e-5d47-4a9b-8e60-1c2d3e4f5a6b';
        if (/^CHAR\(1\)/.test(t)) return 'A';
        return { integer: 1, number: 9.99, boolean: true }[jsonType(t)] || (/email/i.test(col.name) ? 'user@example.com' : 'string');
    }

    function schemaToApi(tables, lang) {
        const T = TEXT[lang === 'pt' ? 'pt' : 'en'];
        let n = 1;
        const uid = () => 'i' + n++;
        const json = (o) => JSON.stringify(o, null, 2);
        const resources = [];
        const taken = new Set();

        const table = (id) => tables.find((t) => t.id === id);
        const target = (c) => (c.fk && c.fk.tableId ? table(c.fk.tableId) : null);
        const keys = (t) => t.columns.filter((c) => c.isPk);
        const isJoin = (t) => {
            const pk = keys(t);
            return t.columns.length === 2 && pk.length === 2 && pk.every(target) && target(pk[0]) !== target(pk[1]);
        };
        const row = (t, cols) => Object.fromEntries((cols || t.columns).map((c) => [c.name, sample(c)]));

        // A lone key called "id" becomes userId; other keys keep their own name.
        const param = (t, c) => (keys(t).length === 1 && /^id$/i.test(c.name) ? camel(singular(t.name)) + 'Id' : camel(c.name));

        const res = (code, description, example) => ({ id: uid(), statusCode: code, description, example: example === undefined ? '' : json(example) });
        const query = (name, type, description) => ({ id: uid(), name, type, required: false, description });
        const endpoint = (method, summary, { queryParams = [], body, responses, meta = {} }) => ({
            id: uid(), method, summary, description: '', queryParams,
            requestBody: { required: body !== undefined, contentType: 'application/json', description: '', example: body === undefined ? '' : json(body) },
            responses, pathParamMeta: meta,
        });
        const add = (path, endpoints) => resources.push({ id: uid(), path, endpoints });
        // Two tables can have the same name, so later ones get a number.
        const base = new Map(tables.map((t) => {
            let path = '/' + kebab(t.name);
            for (let i = 2; taken.has(path); i++) path = `/${kebab(t.name)}-${i}`;
            taken.add(path);
            return [t, path];
        }));
        const paging = () => [query('limit', 'integer', T.limit), query('offset', 'integer', T.offset)];
        const metaOf = (t, c) => ({ type: jsonType(c.type), description: T.id(singular(t.name)) });

        tables.filter((t) => !isJoin(t)).forEach((t) => {
            const path = base.get(t);
            const one = singular(t.name);
            const pk = keys(t);
            // The database fills these in: a lone key named id, and created/updated times.
            const auto = (c) => (pk.length === 1 && c.isPk && /^id$/i.test(c.name)) || /^(created|updated)_?at$/i.test(c.name);
            const writable = t.columns.filter((c) => !auto(c));
            add(path, [
                endpoint('GET', T.list(words(t.name).join(' ')), {
                    queryParams: [...paging(), ...t.columns.filter(target).map((c) => query(c.name, jsonType(c.type), T.filter(c.name)))],
                    responses: [res('200', T.ok, [row(t)])],
                }),
                endpoint('POST', T.create(one), { body: row(t, writable), responses: [res('201', T.created, row(t)), res('400', T.invalid)] }),
            ]);
            if (!pk.length) return; // nothing identifies a single row
            const meta = Object.fromEntries(pk.map((c) => [param(t, c), metaOf(t, c)]));
            add(path + pk.map((c) => `/{${param(t, c)}}`).join(''), [
                endpoint('GET', T.get(one), { meta, responses: [res('200', T.ok, row(t)), res('404', T.missing)] }),
                endpoint('PATCH', T.update(one), { meta, body: row(t, writable.filter((c) => !c.isPk)), responses: [res('200', T.ok, row(t)), res('400', T.invalid), res('404', T.missing)] }),
                endpoint('DELETE', T.remove(one), { meta, responses: [res('204', T.noContent), res('404', T.missing)] }),
            ]);
        });

        tables.filter(isJoin).forEach((t) => {
            const [a, b] = keys(t);
            const parent = target(a);
            const child = target(b);
            const pId = camel(singular(parent.name)) + 'Id';
            const cId = camel(singular(child.name)) + 'Id';
            const path = `${base.get(parent)}/{${pId}}${base.get(child)}`;
            const pMeta = { [pId]: metaOf(parent, a) };
            const both = { ...pMeta, [cId]: metaOf(child, b) };
            const [p1, c1] = [singular(parent.name), singular(child.name)];
            add(path, [endpoint('GET', T.listOf(words(child.name).join(' '), p1), { meta: pMeta, queryParams: paging(), responses: [res('200', T.ok, [row(child)]), res('404', T.missing)] })]);
            add(`${path}/{${cId}}`, [
                endpoint('PUT', T.link(c1, p1), { meta: both, responses: [res('204', T.noContent), res('404', T.missing)] }),
                endpoint('DELETE', T.unlink(c1, p1), { meta: both, responses: [res('204', T.noContent), res('404', T.missing)] }),
            ]);
        });

        return { info: { title: 'My API', version: '1.0.0', description: '', baseUrl: '' }, resources, _id: n };
    }

    if (typeof module !== 'undefined') module.exports = { schemaToApi, singular }; else global.schemaToApi = schemaToApi;
})(this);
