/* A/B test simulator — statistics, with no DOM access.
   Two-sided z-test for two proportions, and simulated experiments. */

(function (global) {
    'use strict';

    /* Standard normal CDF, through erfc (Numerical Recipes, error < 1.2e-7). */
    function normCdf(x) {
        const z = Math.abs(x) / Math.SQRT2;
        const t = 1 / (1 + 0.5 * z);
        const erfc = t * Math.exp(-z * z - 1.26551223 + t * (1.00002368 + t * (0.37409196 + t * (0.09678418 + t * (-0.18628806 +
            t * (0.27886807 + t * (-1.13520398 + t * (1.48851587 + t * (-0.82215223 + t * 0.17087277)))))))));
        return x >= 0 ? 1 - erfc / 2 : erfc / 2;
    }

    /* Inverse normal CDF by bisection: plenty fast for a handful of calls. */
    function normInv(p) {
        let lo = -10;
        let hi = 10;
        for (let i = 0; i < 80; i++) {
            const mid = (lo + hi) / 2;
            if (normCdf(mid) < p) lo = mid; else hi = mid;
        }
        return (lo + hi) / 2;
    }

    /* Visitors needed in each variant to detect p1 → p2. */
    function sampleSize(p1, p2, alpha, power) {
        if (p1 === p2) return Infinity;
        const mean = (p1 + p2) / 2;
        const za = normInv(1 - alpha / 2);
        const zb = normInv(power);
        const top = za * Math.sqrt(2 * mean * (1 - mean)) + zb * Math.sqrt(p1 * (1 - p1) + p2 * (1 - p2));
        return Math.ceil((top / (p2 - p1)) ** 2);
    }

    function pValue(xa, xb, n) {
        const pool = (xa + xb) / (2 * n);
        const se = Math.sqrt((2 * pool * (1 - pool)) / n);
        if (se === 0) return 1;
        return 2 * (1 - normCdf(Math.abs(xb - xa) / n / se));
    }

    function normal(rng) {
        return Math.sqrt(-2 * Math.log(1 - rng())) * Math.cos(2 * Math.PI * rng());
    }

    /* Binomial draw: exact for small counts, normal approximation for large. */
    function binomial(rng, n, p) {
        if (n * p * (1 - p) > 30) {
            return Math.max(0, Math.min(n, Math.round(n * p + Math.sqrt(n * p * (1 - p)) * normal(rng))));
        }
        const q = 1 - p;
        let prob = q ** n;
        if (prob === 0) { let k = 0; for (let i = 0; i < n; i++) if (rng() < p) k++; return k; }
        let u = rng();
        let k = 0;
        while (u > prob && k < n) {
            u -= prob;
            k++;
            prob *= ((n - k + 1) / k) * (p / q);
        }
        return k;
    }

    /* One experiment, looked at every day. Rates are cumulative. */
    function runExperiment(rng, pa, pb, perDay, days, alpha) {
        const z = normInv(1 - alpha / 2);
        const out = { a: [], b: [], diff: [], lo: [], hi: [], p: [], firstHit: -1 };
        let xa = 0;
        let xb = 0;
        for (let d = 0; d < days; d++) {
            xa += binomial(rng, perDay, pa);
            xb += binomial(rng, perDay, pb);
            const n = perDay * (d + 1);
            const ra = xa / n;
            const rb = xb / n;
            const se = Math.sqrt((ra * (1 - ra) + rb * (1 - rb)) / n);
            const p = pValue(xa, xb, n);
            out.a.push(ra);
            out.b.push(rb);
            out.diff.push(rb - ra);
            out.lo.push(rb - ra - z * se);
            out.hi.push(rb - ra + z * se);
            out.p.push(p);
            if (p < alpha && out.firstHit < 0) out.firstHit = d;
        }
        return out;
    }

    /* Over many experiments: share significant when read on day d only, and
       share significant on at least one day up to d (stopping at the first hit). */
    function significanceByDay(rng, pa, pb, perDay, days, alpha, runs) {
        const once = new Array(days).fill(0);
        const peek = new Array(days).fill(0);
        for (let r = 0; r < runs; r++) {
            let xa = 0;
            let xb = 0;
            let hit = false;
            for (let d = 0; d < days; d++) {
                xa += binomial(rng, perDay, pa);
                xb += binomial(rng, perDay, pb);
                const sig = pValue(xa, xb, perDay * (d + 1)) < alpha;
                if (sig) { once[d]++; hit = true; }
                if (hit) peek[d]++;
            }
        }
        return { once: once.map((c) => c / runs), peek: peek.map((c) => c / runs) };
    }

    const api = { normCdf, normInv, sampleSize, pValue, binomial, runExperiment, significanceByDay };
    if (typeof module !== 'undefined') module.exports = api; else global.ABModel = api;
})(this);
