/* JWT inspector — shows the decoded token, the signature check and warnings. */
(function () {
    'use strict';
    const { $, L, esc, num } = Tool;
    const SECRET = 'demo-secret-with-at-least-32-bytes!!';
    let turn = 0; // drops the result of a check that a newer edit replaced

    const claimNames = () => ({
        iss: L('Who issued it', 'Quem emitiu'), sub: L('Who it is about', 'Sobre quem é'), aud: L('Who should accept it', 'Quem deve aceitar'),
        exp: L('Expires', 'Expira'), nbf: L('Not valid before', 'Não vale antes de'), iat: L('Issued at', 'Emitido em'), jti: L('Token ID', 'ID do token'),
    });

    function warningText(w) {
        const d = w.detail;
        return ({
            algMissing: () => L('The header has no alg, so the token does not say how it was signed.', 'O cabeçalho não tem alg, então o token não diz como foi assinado.'),
            algNone: () => L('alg is “none”: the token is not signed, and anyone can change it. Servers must reject it.', 'alg é “none”: o token não é assinado e qualquer um pode alterá-lo. Servidores devem recusá-lo.'),
            noSignature: () => L('The signature is empty.', 'A assinatura está vazia.'),
            keyInHeader: () => L(`The header carries ${d}. A server that trusts a key or address from the token itself can be tricked with an attacker’s key.`, `O cabeçalho traz ${d}. Um servidor que confia em chave ou endereço vindo do próprio token pode ser enganado com a chave de um atacante.`),
            oddKid: () => L('kid has unusual characters. If the server uses it in a file path or a database query, it can be an injection route.', 'kid tem caracteres incomuns. Se o servidor o usa em caminho de arquivo ou consulta ao banco, pode ser uma via de injeção.'),
            expMissing: () => L('There is no exp: if this token leaks, it works until the key changes.', 'Não há exp: se este token vazar, ele funciona até a chave mudar.'),
            badTime: () => L(`${d} should be a number of seconds since 1970.`, `${d} deveria ser um número de segundos desde 1970.`),
            milliseconds: () => L('exp looks like milliseconds. The standard uses seconds, so this date is thousands of years away.', 'exp parece estar em milissegundos. O padrão usa segundos, então esta data fica a milhares de anos.'),
            expired: () => L('The token has expired.', 'O token expirou.'),
            longLived: () => L(`It lasts ${num(d, d < 10 ? 1 : 0)} days. A shorter life limits the damage if an access token leaks.`, `Ele dura ${num(d, d < 10 ? 1 : 0)} dias. Um prazo menor limita o dano se um token de acesso vazar.`),
            notYet: () => L('The token is not valid yet (nbf is in the future).', 'O token ainda não é válido (nbf está no futuro).'),
            iatFuture: () => L('iat is in the future; check the clocks of the servers.', 'iat está no futuro; confira os relógios dos servidores.'),
            issMissing: () => L('There is no iss, so the server cannot check who issued it.', 'Não há iss, então o servidor não consegue conferir quem emitiu.'),
            audMissing: () => L('There is no aud. A token made for one service could be accepted by another that trusts the same key.', 'Não há aud. Um token feito para um serviço poderia ser aceito por outro que confia na mesma chave.'),
            sensitive: () => L(`The payload has a field called “${d}”. The payload is only encoded, so anyone with the token can read it.`, `O conteúdo tem um campo chamado “${d}”. O conteúdo é apenas codificado, então qualquer um com o token pode lê-lo.`),
            large: () => L(`The token has ${num(d)} characters. Browsers limit a cookie to about 4 KB.`, `O token tem ${num(d)} caracteres. Navegadores limitam um cookie a cerca de 4 KB.`),
            shortSecret: () => L(`The secret has ${d.bytes} bytes. This algorithm needs at least ${d.need}; short secrets can be guessed offline.`, `O segredo tem ${d.bytes} bytes. Este algoritmo exige pelo menos ${d.need}; segredos curtos podem ser descobertos por tentativa.`),
        })[w.code]();
    }

    function when(v, now) {
        if (typeof v !== 'number' || Math.abs(v) > 8.64e12) return '';
        const date = new Date(v * 1000).toLocaleString(Tool.lang === 'pt' ? 'pt-BR' : 'en-US', { dateStyle: 'medium', timeStyle: 'short' });
        const diff = v - now;
        const [size, unit] = [[86400, 'day'], [3600, 'hour'], [60, 'minute'], [1, 'second']].find(([s]) => Math.abs(diff) >= s) || [1, 'second'];
        return `${date} (${new Intl.RelativeTimeFormat(Tool.lang === 'pt' ? 'pt-BR' : 'en', { numeric: 'auto' }).format(Math.round(diff / size), unit)})`;
    }

    async function render() {
        const mine = ++turn;
        const token = $('token').value;
        const keyText = $('key').value;
        const now = Date.now() / 1000;
        const status = $('status');
        const say = (el, kind, text) => { el.className = `t-msg ${kind}`; el.textContent = text; };
        $('output').hidden = true;
        if (!token.trim()) { say(status, '', L('Paste a token or choose an example.', 'Cole um token ou escolha um exemplo.')); return; }

        const jwt = JwtModel.decode(token);
        if (jwt.error) {
            say(status, 'bad', {
                parts: L('This is not a JWT: it should have three parts separated by dots.', 'Isto não é um JWT: deveria ter três partes separadas por pontos.'),
                encrypted: L('This is an encrypted token (JWE). Its content cannot be read without the key.', 'Este é um token criptografado (JWE). O conteúdo não pode ser lido sem a chave.'),
                header: L('The first part (header) is not valid base64url JSON.', 'A primeira parte (cabeçalho) não é um JSON válido em base64url.'),
                payload: L('The second part (payload) is not valid base64url JSON.', 'A segunda parte (conteúdo) não é um JSON válido em base64url.'),
                signature: L('The third part (signature) is not valid base64url.', 'A terceira parte (assinatura) não é base64url válido.'),
            }[jwt.error]);
            return;
        }

        const a = JwtModel.algorithm(jwt.header.alg);
        const isPem = a && a.key === 'pem';
        $('key-label').textContent = isPem ? L('Public key (PEM)', 'Chave pública (PEM)') : L('Secret', 'Segredo');
        const result = keyText && a ? await JwtModel.verify(jwt, keyText) : a ? 'noKey' : 'unsupported';
        if (mine !== turn) return;
        const unsigned = String(jwt.header.alg).toLowerCase() === 'none';
        const [kind, text] = unsigned ? ['bad', L('This token has no signature to check.', 'Este token não tem assinatura para conferir.')] : {
            valid: ['good', L('The signature matches this key.', 'A assinatura confere com esta chave.')],
            invalid: ['bad', L('The signature does not match: the key is wrong or the token was changed.', 'A assinatura não confere: a chave está errada ou o token foi alterado.')],
            badKey: ['warn', isPem ? L('This algorithm needs a public key that starts with -----BEGIN PUBLIC KEY-----.', 'Este algoritmo precisa de uma chave pública que comece com -----BEGIN PUBLIC KEY-----.') : L('This key could not be read.', 'Não foi possível ler esta chave.')],
            noKey: ['', L('Decoded, but not verified. Enter the key to check the signature.', 'Decodificado, mas não verificado. Informe a chave para conferir a assinatura.')],
            unsupported: ['warn', L('Decoded, but this algorithm cannot be verified here.', 'Decodificado, mas este algoritmo não pode ser verificado aqui.')],
        }[result];
        say(status, kind, text);

        const list = JwtModel.audit(jwt, now, a && a.key === 'secret' ? keyText : '');
        $('warnings').innerHTML = list.length
            ? list.map((w) => `<li class="t-msg ${w.level}">${esc(warningText(w))}</li>`).join('')
            : `<li class="t-msg good">${L('No problems found by these checks.', 'Nenhum problema encontrado nestas verificações.')}</li>`;
        const names = claimNames();
        $('claims').innerHTML = Object.entries(jwt.payload).map(([k, v]) => {
            const value = ['exp', 'nbf', 'iat'].includes(k) && when(v, now);
            return `<tr><td class="t-mono">${esc(k)}</td><td>${esc(names[k] || '')}</td><td style="overflow-wrap:anywhere">${esc(value || (typeof v === 'string' ? v : JSON.stringify(v)))}</td></tr>`;
        }).join('');
        $('header').textContent = JSON.stringify(jwt.header, null, 2);
        $('payload').textContent = JSON.stringify(jwt.payload, null, 2);
        $('output').hidden = false;
    }

    const examples = {
        async good(now) {
            return [await JwtModel.signHmac({ alg: 'HS256', typ: 'JWT' }, { iss: 'https://auth.example.com', aud: 'https://api.example.com', sub: 'user-42', iat: now, exp: now + 900, scope: 'orders:read' }, SECRET), SECRET];
        },
        async none(now) {
            return [JwtModel.unsigned({ alg: 'none', typ: 'JWT' }, { iss: 'https://auth.example.com', aud: 'https://api.example.com', sub: 'admin', iat: now, exp: now + 900 }), ''];
        },
        async risky(now) {
            return [await JwtModel.signHmac({ alg: 'HS256', typ: 'JWT', jku: 'https://keys.example.net/jwks.json' }, { sub: 'user-42', iat: now - 86400, exp: now + 364 * 86400, user: { email: 'user@example.com', password: 'hunter2' } }, 'secret'), 'secret'];
        },
    };
    $('examples').addEventListener('click', async (e) => {
        const make = examples[e.target.dataset.example];
        if (!make) return;
        [$('token').value, $('key').value] = await make(Math.floor(Date.now() / 1000));
        render();
    });
    Tool.watch(['token', 'key'], render);
    Tool.start(render);
})();
