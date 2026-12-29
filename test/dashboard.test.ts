import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { clearAccessKeys } from '../src/access';
import { scale } from '../src/dashboard';
import { countryName, dayList, loadReport, type Row } from '../src/report';
import { Server, testEnv } from './helpers';

const TEAM = 'team.cloudflareaccess.com';
const AUD = 'audience-tag';
const NOW = new Date('2026-10-14T12:00:00Z');

let keys: CryptoKeyPair;
let queries: string[];

/** Canned Analytics Engine answers, picked by what the query asks for. */
function answer(sql: string): Row[] {
	if (sql.includes("blob1 = 'active_account'")) {
		return [
			{ day: '2026-10-14', source: 'worker', provider: 'googledrive', app: 'legacy', n: 40 },
			{ day: '2026-10-14', source: 'worker', provider: 'googledrive', app: 'current', n: 3 },
			{ day: '2026-10-13', source: 'worker', provider: 'onedrive', app: 'current', n: 20 },
			{ day: '2026-10-14', source: 'heroku', provider: 'googledrive', app: 'current', n: 14 },
			{ day: '2026-09-01', source: 'worker', provider: 'dropbox', app: 'current', n: 99 },
		];
	}
	if (sql.includes("blob1 IN ('pin', 'signin', 'collect') GROUP BY day")) {
		return [
			{ day: '2026-10-14', event: 'pin', outcome: 'created', provider: 'googledrive', app: '', n: 7 },
			{ day: '2026-10-14', event: 'pin', outcome: 'created', provider: 'pcloud', app: '', n: 3 },
			{ day: '2026-10-14', event: 'signin', outcome: 'completed', provider: 'pcloud', app: '', n: 1 },
			{ day: '2026-10-14', event: 'signin', outcome: 'completed', provider: 'onedrive', app: '', n: 1 },
			{ day: '2026-10-14', event: 'signin', outcome: 'completed', provider: 'googledrive', app: 'own', n: 2 },
			{ day: '2026-10-13', event: 'signin', outcome: 'expired', provider: 'googledrive', app: 'own', n: 1 },
			{ day: '2026-09-01', event: 'pin', outcome: 'created', provider: 'pcloud', app: '', n: 50 },
		];
	}
	if (sql.includes("blob1 = 'refresh' GROUP BY day")) {
		return [
			{ day: '2026-10-14', outcome: 'ok', n: 75 },
			{ day: '2026-10-14', outcome: 'failed', n: 25 },
		];
	}
	if (sql.includes('blob7 AS country')) {
		return [
			{ country: 'IL', n: 9 },
			{ country: '<script>', n: 3 },
		];
	}
	return [];
}

async function jwt(payload: Record<string, unknown>, kid = 'key-1'): Promise<string> {
	const encode = (value: unknown) => btoa(JSON.stringify(value)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
	const signed = `${encode({ alg: 'RS256', kid })}.${encode(payload)}`;
	const signature = new Uint8Array(await crypto.subtle.sign('RSASSA-PKCS1-v1_5', keys.privateKey, new TextEncoder().encode(signed)));
	return `${signed}.${btoa(String.fromCharCode(...signature)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')}`;
}

function validClaims(overrides: Record<string, unknown> = {}) {
	return { aud: [AUD], iss: `https://${TEAM}`, exp: Math.floor(Date.now() / 1000) + 600, email: 'owner@example.com', ...overrides };
}

let server: Server;

beforeEach(async () => {
	clearAccessKeys();
	queries = [];
	keys = (await crypto.subtle.generateKey(
		{ name: 'RSASSA-PKCS1-v1_5', modulusLength: 2048, publicExponent: new Uint8Array([1, 0, 1]), hash: 'SHA-256' },
		true,
		['sign', 'verify'],
	)) as CryptoKeyPair;
	const jwk = { ...(await crypto.subtle.exportKey('jwk', keys.publicKey)), kid: 'key-1' };
	vi.stubGlobal('fetch', async (url: string | URL, init?: RequestInit) => {
		if (String(url) === `https://${TEAM}/cdn-cgi/access/certs`) {
			return Response.json({ keys: [jwk] });
		}
		if (String(url).endsWith('/accounts/account-id/analytics_engine/sql')) {
			expect(new Headers(init?.headers).get('Authorization')).toBe('Bearer api-token');
			const sql = String(init?.body);
			queries.push(sql);
			return Response.json({ data: answer(sql) });
		}
		throw new Error(`Unexpected request to ${String(url)}`);
	});
	server = new Server(testEnv({ ACCESS_TEAM_DOMAIN: TEAM, ACCESS_AUD: AUD, ANALYTICS_ACCOUNT_ID: 'account-id', USAGE_API_TOKEN: 'api-token' }));
});

afterEach(() => {
	vi.unstubAllGlobals();
	vi.restoreAllMocks();
});

const asUser = async (claims = validClaims(), kid?: string) => ({ headers: { 'Cf-Access-Jwt-Assertion': await jwt(claims, kid) } });

describe('/usage', () => {
	it('is not there until Access and the API token are configured', async () => {
		server = new Server(testEnv());
		expect((await server.get('/usage', await asUser())).status).toBe(404);
		server = new Server(testEnv({ ACCESS_TEAM_DOMAIN: TEAM, ACCESS_AUD: AUD, ANALYTICS_ACCOUNT_ID: 'account-id' }));
		expect((await server.get('/usage', await asUser())).status).toBe(404);
	});

	it('needs a valid Access login', async () => {
		expect((await server.get('/usage')).status).toBe(403);
		expect((await server.get('/usage', { headers: { 'Cf-Access-Jwt-Assertion': 'not.a.token' } })).status).toBe(403);
		expect((await server.get('/usage', await asUser(validClaims({ aud: ['another-app'] })))).status).toBe(403);
		expect((await server.get('/usage', await asUser(validClaims({ iss: 'https://other.cloudflareaccess.com' })))).status).toBe(403);
		expect((await server.get('/usage', await asUser(validClaims({ exp: Math.floor(Date.now() / 1000) - 1 })))).status).toBe(403);
		expect((await server.get('/usage', await asUser(validClaims(), 'unknown-key'))).status).toBe(403);
		const forged = (await jwt(validClaims())).split('.');
		forged[1] = btoa(JSON.stringify(validClaims({ email: 'attacker@example.com' }))).replace(/=+$/, '');
		expect((await server.get('/usage', { headers: { 'Cf-Access-Jwt-Assertion': forged.join('.') } })).status).toBe(403);
		expect(queries).toEqual([]);
	});

	it('shows the report to the signed-in user', async () => {
		// The canned rows are for the days around NOW.
		vi.useFakeTimers({ now: NOW, toFake: ['Date'] });
		const response = await server.get('/usage?days=30', await asUser());
		vi.useRealTimers();
		expect(response.status).toBe(200);
		expect(response.headers.get('Cache-Control')).toBe('no-store');
		expect(response.headers.get('X-Robots-Tag')).toBe('noindex');
		expect(response.headers.get('Content-Security-Policy')).toContain("script-src 'self'");
		const page = await response.text();
		expect(page).toContain('Signed in as owner@example.com');
		expect(page).toContain('<a href="/usage?days=30" aria-current="page">30 days</a>');
		expect(page).toContain('Active accounts per day');
		expect(page).toContain('Google Drive, old app');
		expect(page, 'completion tile').toContain('40%');
		expect(page, 'refresh failure tile').toContain('25%');
		expect(page, 'country names are escaped').toContain('&lt;script&gt;');
		expect(page).not.toContain('<script>"');
		expect(page.match(/class="hit"/g)?.length, 'one hover target per day and chart').toBe(30 * 5);
		expect(page, 'pCloud has its own color').toMatch(/class="mark s6"[^>]*\/><\/svg>pCloud/);
		expect(page, 'own app users tile').toContain('Own Google app users');
		expect(page, 'history').toContain('History by month');
		expect(queries.every((q) => q.includes("timestamp >= toDateTime('") && q.endsWith('FORMAT JSON'))).toBe(true);
	});

	it('shows the archived months and own app users', async () => {
		vi.useFakeTimers({ now: NOW, toFake: ['Date'] });
		await server.archive.countOwnApp('googledrive', 'client-1', '2026-10-13');
		server.archive.saveDay('2026-09-30', { events: [{ event: 'active_account', provider: 'googledrive', app: 'current', outcome: 'ok', error: '', source: 'worker', n: 1234 }], versions: [], countries: [] }, 0);
		const page = await (await server.get('/usage', await asUser())).text();
		vi.useRealTimers();
		const tile = /Own Google app users<\/div>\s*<div class="tile-value">([^<]*)<\/div>\s*<div class="tile-detail">([^<]*)/.exec(page);
		expect([tile?.[1], tile?.[2]]).toEqual(['1', 'different apps since Tue, Oct 13, 1 new in the last 7 days']);
		expect(page).toContain('<td>Sep 2026</td><td class="num">1,234</td>');
	});

	it('shows the report when the archive fails', async () => {
		vi.spyOn(console, 'error').mockImplementation(() => {});
		vi.spyOn(server.archive, 'history').mockImplementation(() => {
			throw new Error('storage unavailable');
		});
		const page = await (await server.get('/usage', await asUser())).text();
		expect(page).toContain('Active accounts per day');
		expect(page).toContain('The archive could not be read: storage unavailable');
	});

	it('falls back to 7 days for other periods', async () => {
		const page = await (await server.get('/usage?days=365', await asUser())).text();
		expect(page).toContain('<a href="/usage?days=7" aria-current="page">7 days</a>');
	});

	it('says when Analytics Engine fails', async () => {
		vi.spyOn(console, 'error').mockImplementation(() => {});
		vi.stubGlobal('fetch', async (url: string | URL) =>
			String(url).includes('/certs')
				? Response.json({ keys: [{ ...(await crypto.subtle.exportKey('jwk', keys.publicKey)), kid: 'key-1' }] })
				: new Response('busy', { status: 503 }),
		);
		const response = await server.get('/usage', await asUser());
		expect(response.status).toBe(200);
		expect(await response.text()).toContain('could not be loaded');
	});
});

describe('report', () => {
	it('fills every day of the period and groups the active accounts', async () => {
		const report = await loadReport(async (sql) => answer(sql), 7, NOW);
		expect(report.days).toEqual(dayList(7, NOW));
		expect(report.days.at(-1)).toBe('2026-10-14');
		const active = report.charts[0];
		expect(active?.series.map((s) => [s.name, s.values.at(-2), s.values.at(-1)])).toEqual([
			['Google Drive, old app', 0, 40],
			['Google Drive, new app', 0, 3],
			['OneDrive', 20, 0],
			['Dropbox', 0, 0],
			['Old server (Heroku)', 0, 14],
		]);
		expect(report.tiles[0]).toMatchObject({ label: 'Active accounts', value: '57' });
	});

	it("counts the sign-ins with the user's own Google app", async () => {
		const report = await loadReport(async (sql) => answer(sql), 7, NOW);
		const own = report.charts.find((c) => c.title.includes('own Google app'));
		expect(own?.series.map((s) => [s.name, s.values.at(-2), s.values.at(-1)])).toEqual([['Own Google app', 0, 2]]);
		expect(report.charts[1]?.series[1]?.values.at(-1), 'also among all sign-ins').toBe(4);
		expect(report.tiles.find((t) => t.label === 'Own Google app sign-ins')).toMatchObject({ value: '2' });
	});
});

describe('sign-ins by provider', () => {
	it('show pCloud, whose accounts never count as active', async () => {
		const report = await loadReport(async (sql) => answer(sql), 7, NOW);
		const chart = report.charts.find((c) => c.title.includes('by provider'));
		expect(chart?.series.map((s) => [s.name, s.slot, s.values.at(-1)])).toEqual([
			['Google Drive', 1, 2],
			['OneDrive', 3, 1],
			['Dropbox', 4, 0],
			['pCloud', 6, 1],
		]);
		expect(report.tiles.find((t) => t.label === 'pCloud sign-ins')).toMatchObject({ value: '1', detail: expect.stringContaining('of 3 codes created') });
	});
});

describe('countries', () => {
	it('show their English names', () => {
		expect(countryName('IL')).toBe('Israel');
		expect(countryName('US')).toBe('United States');
		expect(countryName('T1')).toBe('Tor network');
		expect(countryName('XX')).toBe('Unknown');
		expect(countryName('<script>')).toBe('<script>');
	});

	it('are listed by name', async () => {
		const report = await loadReport(async (sql) => answer(sql), 7, NOW);
		const countries = report.tables.find((t) => t.title === 'Countries');
		expect(countries?.columns).toEqual(['Country', 'Requests']);
		expect(countries?.rows).toEqual([['Israel', 9], ['<script>', 3]]);
	});
});

describe('day filter', () => {
	const tableQueries = (sqls: string[]) => sqls.filter((q) => !q.includes("'active_account'") && !q.includes('GROUP BY day, event, outcome') && !q.includes('GROUP BY day, outcome'));

	it('shows the whole period by default', async () => {
		const sqls: string[] = [];
		const report = await loadReport(async (sql) => (sqls.push(sql), []), 7, NOW);
		expect(report.day).toBeNull();
		expect(sqls.every((q) => q.includes("timestamp >= toDateTime('2026-10-08 00:00:00')") && !q.includes('timestamp <'))).toBe(true);
	});

	it('narrows the tables, not the charts, to one day', async () => {
		const sqls: string[] = [];
		const report = await loadReport(async (sql) => (sqls.push(sql), []), 7, NOW, '2026-10-12');
		expect(report.day).toBe('2026-10-12');
		const tables = tableQueries(sqls);
		expect(tables).toHaveLength(6);
		expect(tables.every((q) => q.includes("timestamp >= toDateTime('2026-10-12 00:00:00') AND timestamp < toDateTime('2026-10-13 00:00:00')"))).toBe(true);
		expect(sqls.filter((q) => q.includes("toDateTime('2026-10-08 00:00:00')"))).toHaveLength(3);
	});

	it('ignores days outside the period and anything that is not a day', async () => {
		for (const day of ['2026-10-01', '2026-10-15', "2026-10-12') OR (1=1", '']) {
			const sqls: string[] = [];
			const report = await loadReport(async (sql) => (sqls.push(sql), []), 7, NOW, day);
			expect(report.day, day).toBeNull();
			expect(sqls.some((q) => q.includes('timestamp <') || q.includes('1=1'))).toBe(false);
		}
	});

	it('is a picker on the page', async () => {
		vi.useFakeTimers({ now: NOW, toFake: ['Date'] });
		const page = await (await server.get('/usage?days=7&day=2026-10-13', await asUser())).text();
		vi.useRealTimers();
		expect(page).toContain('<option value="">All 7 days</option><option value="2026-10-14">Wed, Oct 14</option>');
		expect(page).toContain('<option value="2026-10-13" selected>Tue, Oct 13</option>');
		expect(page).toContain('<input type="hidden" name="days" value="7"/>');
		expect(queries.some((q) => q.includes("timestamp < toDateTime('2026-10-14 00:00:00')"))).toBe(true);
	});
});

describe('queries', () => {
	it('select every column they group by', async () => {
		const sqls: string[] = [];
		await loadReport(async (sql) => {
			sqls.push(sql);
			return [];
		}, 7, NOW);
		for (const sql of sqls) {
			const grouped = (sql.match(/GROUP BY ([\w, ]+?)(?: ORDER BY| LIMIT|$)/)?.[1] ?? '').split(',').map((c) => c.trim()).filter(Boolean);
			for (const column of grouped) {
				expect(sql, `${column} in: ${sql.replace(/\s+/g, ' ').slice(0, 80)}`).toMatch(new RegExp(`AS ${column}\\b`));
			}
		}
	});
});

describe('scale', () => {
	it('uses clean ticks', () => {
		expect(scale(0)).toEqual({ max: 1, ticks: [0, 1] });
		expect(scale(57)).toEqual({ max: 60, ticks: [0, 20, 40, 60] });
		expect(scale(100)).toEqual({ max: 100, ticks: [0, 50, 100] });
		expect(scale(2433).ticks.at(-1)).toBeGreaterThanOrEqual(2433);
	});
});
