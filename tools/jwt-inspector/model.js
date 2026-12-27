/* JWT inspector — decoding, signature checks (Web Crypto) and warnings.
   Nothing here touches the DOM, the network or storage. */

(function (global) {
    'use strict';

    const HASH = { 256: 'SHA-256', 384: 'SHA-384', 512: 'SHA-512' };
    const enc = new TextEncoder();

    function b64urlToBytes(s) {
        if (!/^[A-Za-z0-9_-]*$/.test(s) || s.length % 4 === 1) throw new Error('base64url');
        const bin = atob(s.replace(/-/g, '+').replace(/_/g, '/'));
        return Uint8Array.from(bin, (c) => c.charCodeAt(0));
    }
    function bytesToB64url(bytes) {
        return btoa(String.fromCharCode(...new Uint8Array(bytes))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
    }
    const jsonPart = (o) => bytesToB64url(enc.encode(JSON.stringify(o)));

    /* Returns { header, payload, signature, input } or { error: code }. */
    function decode(token) {
        const parts = token.trim().replace(/^Bearer\s+/i, '').split('.');
        if (parts.length === 5) return { error: 'encrypted' };
        if (parts.length !== 3) return { error: 'parts' };
        const out = { input: `${parts[0]}.${parts[1]}`, length: parts.join('.').length };
        for (const [i, name] of [[0, 'header'], [1, 'payload']]) {
            try {
                out[name] = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(b64urlToBytes(parts[i])));
            } catch (e) { return { error: name }; }
            if (out[name] === null || typeof out[name] !== 'object' || Array.isArray(out[name])) return { error: name };
        }
        try { out.signature = b64urlToBytes(parts[2]); } catch (e) { return { error: 'signature' }; }
        return out;
    }

    async function signHmac(header, payload, secret) {
        const input = `${jsonPart(header)}.${jsonPart(payload)}`;
        const key = await crypto.subtle.importKey('raw', enc.encode(secret), { name: 'HMAC', hash: HASH[header.alg.slice(2)] }, false, ['sign']);
        return `${input}.${bytesToB64url(await crypto.subtle.sign('HMAC', key, enc.encode(input)))}`;
    }
    const unsigned = (header, payload) => `${jsonPart(header)}.${jsonPart(payload)}.`;

    /* Algorithms Web Crypto can check. key: how the key box is read. */
    function algorithm(alg) {
        const m = /^(HS|RS|PS|ES)(256|384|512)$/.exec(alg || '');
        if (!m) return null;
        const hash = HASH[m[2]];
        if (m[1] === 'HS') return { key: 'secret', bits: Number(m[2]), imp: { name: 'HMAC', hash }, use: 'HMAC' };
        if (m[1] === 'RS') return { key: 'pem', imp: { name: 'RSASSA-PKCS1-v1_5', hash }, use: 'RSASSA-PKCS1-v1_5' };
        if (m[1] === 'PS') return { key: 'pem', imp: { name: 'RSA-PSS', hash }, use: { name: 'RSA-PSS', saltLength: Number(m[2]) / 8 } };
        const curve = { 256: 'P-256', 384: 'P-384', 512: 'P-521' }[m[2]];
        return { key: 'pem', imp: { name: 'ECDSA', namedCurve: curve }, use: { name: 'ECDSA', hash } };
    }

    /* 'valid', 'invalid', 'badKey' or 'unsupported'. */
    async function verify(jwt, keyText) {
        const a = algorithm(jwt.header.alg);
        if (!a) return 'unsupported';
        let key;
        try {
            if (a.key === 'secret') key = await crypto.subtle.importKey('raw', enc.encode(keyText), a.imp, false, ['verify']);
            else {
                const m = /-----BEGIN PUBLIC KEY-----([\s\S]+?)-----END PUBLIC KEY-----/.exec(keyText);
                if (!m) return 'badKey';
                key = await crypto.subtle.importKey('spki', Uint8Array.from(atob(m[1].replace(/\s+/g, '')), (c) => c.charCodeAt(0)), a.imp, false, ['verify']);
            }
        } catch (e) { return 'badKey'; }
        return (await crypto.subtle.verify(a.use, key, jwt.signature, enc.encode(jwt.input))) ? 'valid' : 'invalid';
    }

    const SENSITIVE = /^(password|passwd|pwd|senha|secret|segredo|api_?key|private_?key|credit_?card|card_?number|cvv|cvc|ssn|cpf|rg|pin)$/i;

    /* Warnings as { level: 'bad' | 'warn', code, detail }. `now` in seconds. */
    function audit(jwt, now, keyText) {
        const { header: h, payload: p } = jwt;
        const out = [];
        const add = (level, code, detail) => out.push({ level, code, detail });
        const isTime = (v) => typeof v === 'number' && Number.isFinite(v);

        if (typeof h.alg !== 'string') add('bad', 'algMissing');
        else if (h.alg.toLowerCase() === 'none') add('bad', 'algNone');
        else if (!jwt.signature.length) add('bad', 'noSignature');
        ['jwk', 'jku', 'x5u', 'x5c'].filter((k) => k in h).forEach((k) => add('warn', 'keyInHeader', k));
        if ('kid' in h && !/^[\w.:=+@-]+$/.test(String(h.kid))) add('warn', 'oddKid', String(h.kid));

        if (!('exp' in p)) add('bad', 'expMissing');
        else if (!isTime(p.exp)) add('bad', 'badTime', 'exp');
        else {
            if (p.exp > 1e11) add('bad', 'milliseconds', 'exp');
            else if (p.exp <= now) add('bad', 'expired');
            else {
                const from = isTime(p.iat) ? p.iat : now;
                if (p.exp - from > 24 * 3600) add('warn', 'longLived', (p.exp - from) / 86400);
            }
        }
        if ('nbf' in p) {
            if (!isTime(p.nbf)) add('bad', 'badTime', 'nbf');
            else if (p.nbf > now + 60) add('bad', 'notYet');
        }
        if ('iat' in p) {
            if (!isTime(p.iat)) add('bad', 'badTime', 'iat');
            else if (p.iat > now + 60) add('warn', 'iatFuture');
        }
        if (!('iss' in p)) add('warn', 'issMissing');
        if (!('aud' in p)) add('warn', 'audMissing');

        (function walk(o) {
            Object.entries(o).forEach(([k, v]) => {
                if (SENSITIVE.test(k)) add('bad', 'sensitive', k);
                if (v && typeof v === 'object') walk(v);
            });
        })(p);
        if (jwt.length > 4000) add('warn', 'large', jwt.length);

        const a = algorithm(h.alg);
        if (a && a.key === 'secret' && keyText) {
            const bytes = enc.encode(keyText).length;
            if (bytes * 8 < a.bits) add('bad', 'shortSecret', { bytes, need: a.bits / 8 });
        }
        return out;
    }

    const api = { decode, verify, audit, algorithm, signHmac, unsigned };
    if (typeof module !== 'undefined') module.exports = api; else global.JwtModel = api;
})(this);
