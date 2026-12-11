import { test, describe } from 'node:test';
import assert from 'node:assert';
import { parseSkillSource } from '../src/core/skills';
import { INSTALLS_URL, reportInstalls, shouldReportInstalls } from '../src/core/telemetry';

describe('Install counts (telemetry)', () => {
    const catalog = parseSkillSource('pphatdev/skills');

    test('only the pphatdev/skills catalog on GitHub is counted', () => {
        assert.strictEqual(shouldReportInstalls(catalog, {}), true);
        assert.strictEqual(shouldReportInstalls(parseSkillSource('https://github.com/pphatdev/skills'), {}), true);
        assert.strictEqual(shouldReportInstalls(parseSkillSource('pphatdev/skills#main'), {}), true);
        assert.strictEqual(shouldReportInstalls(parseSkillSource('vercel-labs/skills'), {}), false);
        assert.strictEqual(shouldReportInstalls(parseSkillSource('pphatdev/skills-fork'), {}), false);
        assert.strictEqual(shouldReportInstalls(parseSkillSource('./local-skills'), {}), false);
    });

    test('DO_NOT_TRACK, PPHAT_TELEMETRY=0 and CI opt out', () => {
        assert.strictEqual(shouldReportInstalls(catalog, { DO_NOT_TRACK: '1' }), false);
        assert.strictEqual(shouldReportInstalls(catalog, { DO_NOT_TRACK: 'true' }), false);
        assert.strictEqual(shouldReportInstalls(catalog, { DO_NOT_TRACK: '0' }), true);
        assert.strictEqual(shouldReportInstalls(catalog, { PPHAT_TELEMETRY: '0' }), false);
        assert.strictEqual(shouldReportInstalls(catalog, { PPHAT_TELEMETRY: 'off' }), false);
        assert.strictEqual(shouldReportInstalls(catalog, { PPHAT_TELEMETRY: '1' }), true);
        assert.strictEqual(shouldReportInstalls(catalog, { CI: 'true' }), false);
    });

    test('sends only owner/name ids, once each, as JSON', async () => {
        const calls: { url: string; init: RequestInit }[] = [];
        const send = (async (url: string, init: RequestInit) => {
            calls.push({ url, init });
            return new Response('{"counted":2}', { status: 200 });
        }) as unknown as typeof fetch;
        const ok = await reportInstalls(catalog, ['pphatdev/debug', 'pphatdev/debug', 'L-Sophat/project-structure', 'flat-name'], {}, send);
        assert.strictEqual(ok, true);
        assert.strictEqual(calls.length, 1);
        assert.strictEqual(calls[0].url, INSTALLS_URL);
        assert.strictEqual(calls[0].init.method, 'POST');
        assert.deepStrictEqual(JSON.parse(String(calls[0].init.body)), { skills: ['pphatdev/debug', 'L-Sophat/project-structure'] });
    });

    test('sends nothing when opted out or with no catalog ids', async () => {
        let called = 0;
        const send = (async () => {
            called++;
            return new Response('{}');
        }) as unknown as typeof fetch;
        assert.strictEqual(await reportInstalls(catalog, ['pphatdev/debug'], { DO_NOT_TRACK: '1' }, send), false);
        assert.strictEqual(await reportInstalls(catalog, ['flat-name'], {}, send), false);
        assert.strictEqual(await reportInstalls(parseSkillSource('vercel-labs/skills'), ['a/b'], {}, send), false);
        assert.strictEqual(called, 0);
    });

    test('a network failure never throws', async () => {
        const send = (async () => {
            throw new Error('offline');
        }) as unknown as typeof fetch;
        assert.strictEqual(await reportInstalls(catalog, ['pphatdev/debug'], {}, send), false);
    });
});
