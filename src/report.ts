// The usage report: queries the Analytics Engine dataset written by src/usage.ts and shapes the results for the
// /usage page (src/dashboard.ts) and scripts/usage-report.mjs. No imports, so Node can load it directly.
// Counts are sampling-aware: SUM(_sample_interval * double1).

export type Row = Record<string, string | number>;
/** Runs one Analytics Engine SQL query (without FORMAT) and returns its rows. */
export type Query = (sql: string) => Promise<Row[]>;

export interface Series {
	name: string;
	values: number[];
	/** Its color (1 to 6) in public/css/usage.css, when it isn't its position: the same provider keeps its color in every chart. */
	slot?: number;
}

export interface DailyChart {
	title: string;
	description: string;
	form: 'stacked' | 'line';
	series: Series[];
}

export interface Table {
	title: string;
	description?: string;
	columns: string[];
	rows: (string | number)[][];
}

export interface Tile {
	label: string;
	value: string;
	detail: string;
}

export interface Report {
	days: string[];
	/** The day the tables are for, or null for the whole period. */
	day: string | null;
	tiles: Tile[];
	charts: DailyChart[];
	tables: Table[];
}

/** Drive API requests on one UTC day, from one Google project's app ('old' or 'new'), by method and response code. */
export interface DriveCount {
	app: string;
	day: string;
	method: string;
	code: string;
	n: number;
}

/** Reads Drive API request counts for the UTC days from `start` to `end`, inclusive (src/google.ts). */
export type DriveMetrics = (start: string, end: string) => Promise<DriveCount[]>;

export const PERIODS = [7, 30, 90];

const COUNT = 'SUM(_sample_interval * double1)';
const DAY = "formatDateTime(timestamp, '%Y-%m-%d')";

/** The last `period` UTC days, oldest first, ending today. */
export function dayList(period: number, now = new Date()): string[] {
	const days: string[] = [];
	for (let i = period - 1; i >= 0; i--) {
		days.push(new Date(now.getTime() - i * 86_400_000).toISOString().slice(0, 10));
	}
	return days;
}

/**
 * The charts and tiles cover the whole period; the tables cover `day` when it is one of the period's days (only those
 * reach the SQL), or else the whole period. With `drive`, Google's Drive API counts are added as a chart and a table;
 * if Google doesn't answer, those two say so and the rest of the report is unaffected.
 */
export async function loadReport(query: Query, period: number, now = new Date(), day: string | null = null, drive?: DriveMetrics): Promise<Report> {
	const days = dayList(period, now);
	const since = `timestamp >= toDateTime('${days[0]} 00:00:00')`;
	const selected = day && days.includes(day) ? day : null;
	const range = selected ? `timestamp >= toDateTime('${selected} 00:00:00') AND timestamp < toDateTime('${nextDay(selected)} 00:00:00')` : since;
	const index = new Map(days.map((d, i) => [d, i]));
	const daily = (names: string[], rows: Row[], seriesOf: (row: Row) => string | null): Series[] => {
		const series = names.map((name) => ({ name, values: days.map(() => 0) }));
		for (const row of rows) {
			const s = series.find((x) => x.name === seriesOf(row));
			const i = index.get(String(row.day));
			if (s && i !== undefined) {
				s.values[i] = (s.values[i] ?? 0) + Number(row.n);
			}
		}
		return series;
	};
	const driveCounts = drive?.(days[0] ?? '', days.at(-1) ?? '').then(
		(counts) => ({ counts, error: '' }),
		(e: unknown) => ({ counts: [] as DriveCount[], error: e instanceof Error ? e.message : String(e) }),
	);
	const [active, funnel, refreshes, byProvider, failures, signinProblems, versions, countries, limits] = await Promise.all([
		query(
			`SELECT ${DAY} AS day, blob6 AS source, blob2 AS provider, blob3 AS app, ${COUNT} AS n FROM signin_usage
			 WHERE ${since} AND blob1 = 'active_account' GROUP BY day, source, provider, app`,
		),
		query(
			`SELECT ${DAY} AS day, blob1 AS event, blob4 AS outcome, blob2 AS provider, blob3 AS app, ${COUNT} AS n FROM signin_usage
			 WHERE ${since} AND blob1 IN ('pin', 'signin', 'collect') GROUP BY day, event, outcome, provider, app`,
		),
		query(
			`SELECT ${DAY} AS day, blob4 AS outcome, ${COUNT} AS n FROM signin_usage
			 WHERE ${since} AND blob1 = 'refresh' GROUP BY day, outcome`,
		),
		query(
			`SELECT blob2 AS provider, blob3 AS app, blob1 AS event, blob4 AS outcome, ${COUNT} AS n FROM signin_usage
			 WHERE ${range} AND blob1 IN ('pin', 'signin', 'collect') AND blob2 != '' GROUP BY provider, app, event, outcome ORDER BY provider, app, event, n DESC`,
		),
		query(
			`SELECT blob6 AS source, blob2 AS provider, blob3 AS app, blob5 AS error, ${COUNT} AS n FROM signin_usage
			 WHERE ${range} AND blob1 = 'refresh' AND blob4 = 'failed' GROUP BY source, provider, app, error ORDER BY n DESC LIMIT 200`,
		),
		query(
			`SELECT blob1 AS event, blob4 AS outcome, blob5 AS error, ${COUNT} AS n FROM signin_usage
			 WHERE ${range} AND blob1 IN ('signin', 'signin_start', 'collect') AND blob4 NOT IN ('completed', 'redirected', 'delivered')
			 GROUP BY event, outcome, error ORDER BY n DESC LIMIT 200`,
		),
		query(
			`SELECT blob6 AS source, blob9 AS addon, blob10 AS version, blob11 AS common, blob12 AS kodi, ${COUNT} AS n FROM signin_usage
			 WHERE ${range} AND blob8 = 'kodi' AND blob1 IN ('refresh', 'pin') GROUP BY source, addon, version, common, kodi ORDER BY n DESC LIMIT 200`,
		),
		query(
			`SELECT blob7 AS country, ${COUNT} AS n FROM signin_usage
			 WHERE ${range} AND blob8 = 'kodi' AND blob7 != '' GROUP BY country ORDER BY n DESC LIMIT 300`,
		),
		query(`SELECT blob5 AS name, ${COUNT} AS n FROM signin_usage WHERE ${range} AND blob1 = 'rate_limited' GROUP BY name ORDER BY n DESC`),
	]);

	// Fixed order: it is the order of the chart colors.
	const ACTIVE = ['Google Drive, old app', 'Google Drive, new app', 'OneDrive', 'Dropbox', 'Old server (Heroku)'];
	const activeSeries = daily(ACTIVE, active, (r) => {
		if (r.source === 'heroku') {
			return ACTIVE[4] ?? null;
		}
		if (r.provider === 'googledrive') {
			return r.app === 'legacy' ? (ACTIVE[0] ?? null) : (ACTIVE[1] ?? null);
		}
		return r.provider === 'onedrive' ? (ACTIVE[2] ?? null) : r.provider === 'dropbox' ? (ACTIVE[3] ?? null) : null;
	});
	const SIGNIN = ['Codes created', 'Sign-ins completed'];
	const signinSeries = daily(SIGNIN, funnel, (r) =>
		r.event === 'pin' && r.outcome === 'created' ? (SIGNIN[0] ?? null) : r.event === 'signin' && r.outcome === 'completed' ? (SIGNIN[1] ?? null) : null,
	);
	// Sign-ins with the user's own Google app (also counted in signinSeries). Their refreshes go to Google directly, so
	// these accounts never count as active here: sign-ins are all this server sees of them.
	const OWN_APP = ['Own Google app'];
	const ownAppSeries = daily(OWN_APP, funnel, (r) => (r.event === 'signin' && r.outcome === 'completed' && r.app === 'own' ? (OWN_APP[0] ?? null) : null));
	// Colors as in the active accounts chart; pCloud, which can't be there, has its own.
	const PROVIDERS: Record<string, { name: string; slot: number }> = {
		googledrive: { name: 'Google Drive', slot: 1 },
		onedrive: { name: 'OneDrive', slot: 3 },
		dropbox: { name: 'Dropbox', slot: 4 },
		pcloud: { name: 'pCloud', slot: 6 },
	};
	const providerSeries = daily(
		Object.values(PROVIDERS).map((p) => p.name),
		funnel,
		(r) => (r.event === 'signin' && r.outcome === 'completed' ? (PROVIDERS[String(r.provider)]?.name ?? null) : null),
	).map((s, i) => ({ ...s, slot: Object.values(PROVIDERS)[i]?.slot }));
	const REFRESH = ['Succeeded', 'Failed'];
	const refreshSeries = daily(REFRESH, refreshes, (r) => (r.outcome === 'ok' ? (REFRESH[0] ?? null) : r.outcome === 'failed' ? (REFRESH[1] ?? null) : null));

	const sum = (values: number[]) => values.reduce((a, b) => a + b, 0);
	const total = (series: Series[], i: number) => sum(series.map((s) => s.values[i] ?? 0));
	const last = days.length - 1;
	const codes = sum(signinSeries[0]?.values ?? []);
	const completed = sum(signinSeries[1]?.values ?? []);
	const ownApp = sum(ownAppSeries[0]?.values ?? []);
	const pcloud = sum(providerSeries.find((s) => s.name === 'pCloud')?.values ?? []);
	const pcloudCodes = sum(funnel.filter((r) => r.provider === 'pcloud' && r.event === 'pin' && r.outcome === 'created' && index.has(String(r.day))).map((r) => Number(r.n)));
	const refreshOk = sum(refreshSeries[0]?.values ?? []);
	const refreshFailed = sum(refreshSeries[1]?.values ?? []);
	const lastDays = `last ${days.length} days`;
	const tiles: Tile[] = [
		{ label: 'Active accounts', value: format(total(activeSeries, last)), detail: `today so far (UTC), both servers` },
		{ label: 'Sign-ins completed', value: format(completed), detail: `${lastDays}, of ${format(codes)} codes created` },
		{ label: 'Sign-in completion', value: percent(completed, codes), detail: `completed ÷ codes created, ${lastDays}` },
		{ label: 'Refresh failures', value: percent(refreshFailed, refreshOk + refreshFailed), detail: `${format(refreshFailed)} of ${format(refreshOk + refreshFailed)}, ${lastDays}` },
		{ label: 'Own Google app sign-ins', value: format(ownApp), detail: `${lastDays}; they renew with Google directly, so they aren't counted as active` },
		{ label: 'pCloud sign-ins', value: format(pcloud), detail: `${lastDays}, of ${format(pcloudCodes)} codes created; they never need renewing, so they aren't counted as active` },
	];

	const n = (row: Row) => Math.round(Number(row.n));
	const text = (value: unknown) => (value === '' || value === undefined ? '–' : String(value));
	const google = driveCounts ? driveReport(await driveCounts, days, selected) : null;
	const tables: Table[] = [
		{
			title: 'Sign-ins by provider',
			description: "App: own, the user's own Google app; – the service's.",
			columns: ['Provider', 'App', 'Step', 'Outcome', 'Count'],
			rows: byProvider.map((r) => [text(r.provider), text(r.app), text(r.event), text(r.outcome), n(r)]),
		},
		{
			title: 'Sign-in problems',
			description: 'Codes that were wrong or expired, sign-ins denied or failed at the provider, and codes Kodi gave up on.',
			columns: ['Step', 'Outcome', 'Error', 'Count'],
			rows: signinProblems.map((r) => [text(r.event), text(r.outcome), text(r.error), n(r)]),
		},
		{
			title: 'Refresh failures',
			description: 'invalid_grant: access revoked or token expired; the user has to sign in again.',
			columns: ['Server', 'Provider', 'App', 'Error', 'Count'],
			rows: failures.map((r) => [text(r.source), text(r.provider), text(r.app), text(r.error), n(r)]),
		},
		...(google ? [google.table] : []),
		{
			title: 'Add-on versions',
			description: 'Refreshes and codes created, by the versions Kodi reports. Kodi versions are sent from clouddrive.common 1.5.5.',
			columns: ['Server', 'Add-on', 'Version', 'Common', 'Kodi', 'Requests'],
			rows: versions.map((r) => [text(r.source), text(r.addon), text(r.version), text(r.common), text(r.kodi), n(r)]),
		},
		{
			title: 'Countries',
			description: 'Requests from Kodi, by the country Cloudflare reports. The old server sends no countries.',
			columns: ['Country', 'Requests'],
			rows: countries.map((r) => [countryName(String(r.country)), n(r)]),
		},
		{
			title: 'Rate limits hit',
			columns: ['Limit', 'Requests'],
			rows: limits.map((r) => [text(r.name), n(r)]),
		},
	];

	return {
		days,
		day: selected,
		tiles,
		charts: [
			{
				title: 'Active accounts per day',
				description:
					"Accounts that refreshed a token at least once that day. Days with a deploy or restart count some accounts twice. pCloud accounts and those with the user's own Google app never refresh here, so they aren't included.",
				form: 'stacked',
				series: activeSeries,
			},
			{
				title: 'Sign-ins per day',
				description: 'Codes created in Kodi, and sign-ins completed in the browser. Both servers.',
				form: 'line',
				series: signinSeries,
			},
			{
				title: 'Sign-ins completed per day, by provider',
				description: 'Google Drive includes sign-ins with the user\'s own Google app. For pCloud, sign-ins are all this server sees: its tokens don\'t expire.',
				form: 'stacked',
				series: providerSeries,
			},
			{
				title: "Sign-ins with the user's own Google app per day",
				description: 'Google Drive sign-ins completed with an OAuth client of the user\'s own Google Cloud project (also in the chart above). Their tokens are refreshed with Google directly, never here.',
				form: 'line',
				series: ownAppSeries,
			},
			{
				title: 'Token refreshes per day',
				description: 'Both servers.',
				form: 'stacked',
				series: refreshSeries,
			},
			...(google ? [google.chart] : []),
		],
		tables,
	};
}

const GOOGLE_APPS: Record<string, string> = { old: 'Old Google app', new: 'New Google app' };
const RESULTS: Record<string, string> = {
	'200': 'OK',
	'204': 'OK',
	'302': 'redirected',
	'304': 'not modified',
	'400': 'bad request',
	'401': 'not signed in',
	'403': 'refused',
	'404': 'not found',
	'429': 'rate limited',
	'500': 'Google error',
	'503': 'Google unavailable',
};

/** The Drive API chart (per day, by app) and table (calls by app, method and result, for `day` or the period). */
function driveReport(result: { counts: DriveCount[]; error: string }, days: string[], day: string | null): { chart: DailyChart; table: Table } {
	const index = new Map(days.map((d, i) => [d, i]));
	const series = Object.entries(GOOGLE_APPS).map(([app, name]) => {
		const values = days.map(() => 0);
		for (const c of result.counts) {
			const i = index.get(c.day);
			if (c.app === app && i !== undefined) {
				values[i] = (values[i] ?? 0) + c.n;
			}
		}
		return { name, values };
	});
	const failed = result.error ? `Google's monitoring data could not be loaded: ${result.error}` : '';
	const totals = new Map<string, { app: string; call: string; code: string; n: number }>();
	for (const c of result.counts) {
		if (day ? c.day !== day : !index.has(c.day)) {
			continue;
		}
		const call = driveCall(c.method);
		const key = `${c.app}|${call}|${c.code}`;
		const total = totals.get(key) ?? { app: c.app, call, code: c.code, n: 0 };
		total.n += c.n;
		totals.set(key, total);
	}
	return {
		chart: {
			title: 'Google Drive API requests per day',
			description:
				failed ||
				"Requests from Kodi devices to Google's Drive API, by the Google app that issued the user's sign-in: the old app (the old server, and sign-ins before the new app) or the new one. From Google Cloud Monitoring.",
			form: 'stacked',
			series,
		},
		table: {
			title: 'Google Drive API calls',
			description:
				failed ||
				'changes.list: exports that watch for changes check every minute. 302: downloads sent on to Google\'s file servers. 403 on files.get: usually a file over its download quota.',
			columns: ['App', 'Call', 'Result', 'Requests'],
			rows: [...totals.values()]
				.sort((a, b) => b.n - a.n)
				.slice(0, 50)
				.map((t) => [GOOGLE_APPS[t.app] ?? t.app, t.call, RESULTS[t.code] ? `${t.code} ${RESULTS[t.code]}` : t.code || '–', t.n]),
		},
	};
}

/** google.apps.drive.v3.DriveChanges.List as changes.list, the name in Google's API reference. */
function driveCall(method: string): string {
	const match = /Drive(\w+)\.(\w+)$/.exec(method);
	const lower = (word: string) => word.charAt(0).toLowerCase() + word.slice(1);
	return match ? `${lower(match[1] ?? '')}.${lower(match[2] ?? '')}` : method || '–';
}

// Cloudflare's own codes, besides ISO 3166 countries.
const SPECIAL_COUNTRIES: Record<string, string> = { T1: 'Tor network', XX: 'Unknown' };
const regionNames = new Intl.DisplayNames(['en'], { type: 'region' });

/** The English name of a country code from Cloudflare, or the code itself when it has none. */
export function countryName(code: string): string {
	if (SPECIAL_COUNTRIES[code]) {
		return SPECIAL_COUNTRIES[code];
	}
	try {
		const name = regionNames.of(code);
		return name && name !== code ? name : code;
	} catch {
		return code;
	}
}

function nextDay(day: string): string {
	return new Date(Date.parse(`${day}T00:00:00Z`) + 86_400_000).toISOString().slice(0, 10);
}

export function format(value: number): string {
	return Math.round(value).toLocaleString('en-US');
}

function percent(part: number, whole: number): string {
	return whole > 0 ? `${Math.round((part / whole) * 100)}%` : '–';
}

/** Runs queries against the Analytics Engine SQL API. */
export function sqlApi(accountId: string, token: string): Query {
	return async (sql) => {
		const response = await fetch(`https://api.cloudflare.com/client/v4/accounts/${accountId}/analytics_engine/sql`, {
			method: 'POST',
			headers: { Authorization: `Bearer ${token}` },
			body: `${sql} FORMAT JSON`,
		});
		const text = await response.text();
		if (!response.ok) {
			throw new Error(`Analytics Engine query failed: ${response.status} ${text.slice(0, 300)}`);
		}
		return ((JSON.parse(text) as { data?: Row[] }).data ?? []) as Row[];
	};
}
