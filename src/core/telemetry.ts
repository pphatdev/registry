import type { ParsedSkillSource } from './skills';

/** Where install counts for the pphatdev/skills catalog are sent (skills.pphat.me/api/installs). */
export const INSTALLS_URL = 'https://skills.pphat.me/api/installs';

const CATALOG_URL = /^https:\/\/github\.com\/pphatdev\/skills(?:\.git)?\/?$/i;
const isOn = (v: string | undefined) => !!v && !['', '0', 'false', 'no'].includes(v.trim().toLowerCase());

/**
 * Whether installs from this source are counted: only the pphatdev/skills catalog on
 * GitHub, never in CI, and never when DO_NOT_TRACK or PPHAT_TELEMETRY=0 opts out.
 */
export function shouldReportInstalls(parsed: ParsedSkillSource, env: Record<string, string | undefined> = process.env): boolean {
    if (parsed.isLocal || !CATALOG_URL.test(parsed.repoUrl)) return false;
    if (isOn(env.DO_NOT_TRACK) || isOn(env.CI)) return false;
    const flag = env.PPHAT_TELEMETRY?.trim().toLowerCase();
    return !(flag && ['0', 'false', 'no', 'off'].includes(flag));
}

/**
 * Tells skills.pphat.me which catalog skills were installed, so their pages can show an
 * install count. Sends the skill ids only (`owner/name`): no machine id, path or project.
 * Best effort: gives up after 1.5s and never fails or slows an install beyond that.
 */
export async function reportInstalls(
    parsed: ParsedSkillSource,
    ids: string[],
    env: Record<string, string | undefined> = process.env,
    send: typeof fetch = fetch
): Promise<boolean> {
    const skills = [...new Set(ids)].filter(id => id.includes('/'));
    if (!skills.length || !shouldReportInstalls(parsed, env)) return false;
    try {
        const res = await send(INSTALLS_URL, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', 'User-Agent': 'pphat-cli' },
            body: JSON.stringify({ skills }),
            signal: AbortSignal.timeout(1500),
        });
        return res.ok;
    } catch {
        return false;
    }
}
