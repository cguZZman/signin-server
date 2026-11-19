import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { SIGNIN_COOKIE } from '../src/app';
import { basic, CALLBACK, cookieValue, Server } from './helpers';

// pCloud: accounts live in the US (api.pcloud.com) or Europe (eapi.pcloud.com). The callback names the host, the code
// is exchanged there, and Kodi gets the host with the token. Tokens don't expire, so there is nothing to refresh.
// pCloud reports errors with HTTP 200 and a nonzero `result`.
let requests: { url: string; form: Record<string, string> }[];
let answer: Record<string, unknown>;
let server: Server;

beforeEach(() => {
	requests = [];
	answer = { result: 0, access_token: 'PCLOUD-AT', token_type: 'bearer', uid: 12345 };
	vi.stubGlobal('fetch', async (url: string | URL, init?: RequestInit) => {
		requests.push({ url: String(url), form: Object.fromEntries(new URLSearchParams(String(init?.body))) });
		return Response.json(answer);
	});
	server = new Server();
});

afterEach(() => {
	vi.unstubAllGlobals();
	vi.restoreAllMocks();
});

async function signIn(callbackQuery: string): Promise<{ callback: Response; pin: string; password: string }> {
	const { pin, password } = (await (await server.post('/pin', { provider: 'pcloud' })).json()) as { pin: string; password: string };
	const signin = await server.get(`/signin/${pin}`);
	const authorize = new URL(signin.headers.get('Location') ?? '');
	expect(authorize.host + authorize.pathname).toBe('login.example.com/pcloud/authorize');
	expect(Object.fromEntries(authorize.searchParams)).toMatchObject({ client_id: 'pcloud-client', redirect_uri: CALLBACK, response_type: 'code', state: pin });
	expect(authorize.searchParams.has('scope')).toBe(false);
	const browser = cookieValue(signin.headers.get('Set-Cookie') ?? '');
	const callback = await server.get(`/callback?code=the-code&state=${pin}&${callbackQuery}`, { headers: { Cookie: `${SIGNIN_COOKIE}=${browser}` } });
	return { callback, pin, password };
}

describe('sign-in with pcloud', () => {
	it.each([
		['1', 'api.pcloud.com'],
		['2', 'eapi.pcloud.com'],
	])('exchanges the code at the account’s host (location %s) and hands Kodi the host', async (locationid, hostname) => {
		const { callback, pin, password } = await signIn(`locationid=${locationid}&hostname=${hostname}`);
		expect(callback.headers.get('Location')).toBe('/auth-success');
		expect(requests).toHaveLength(1);
		expect(requests[0]?.url).toBe(`https://${hostname}/oauth2_token`);
		expect(requests[0]?.form).toMatchObject({ client_id: 'pcloud-client', client_secret: 'pcloud-secret', code: 'the-code' });

		const collected = await server.get(`/pin/${pin}`, { headers: basic(password) });
		expect(await collected.json()).toMatchObject({ access_token: 'PCLOUD-AT', uid: 12345, hostname });
	});

	it('never sends the client secret to a host that is not pCloud’s', async () => {
		const { callback, pin, password } = await signIn('hostname=evil.example.com');
		expect(callback.headers.get('Location')).toBe('/auth-success');
		expect(requests.map((r) => r.url)).toEqual(['https://api.pcloud.com/oauth2_token']);
		expect(await (await server.get(`/pin/${pin}`, { headers: basic(password) })).json()).toMatchObject({ hostname: 'api.pcloud.com' });
	});

	it('uses the US host when the callback names none', async () => {
		await signIn('');
		expect(requests.map((r) => r.url)).toEqual(['https://api.pcloud.com/oauth2_token']);
	});

	it('reports an error that came with HTTP 200 and a nonzero result', async () => {
		answer = { result: 2012, error: 'Invalid code.' };
		const { callback, pin, password } = await signIn('hostname=api.pcloud.com');
		expect(callback.status).toBe(200);
		expect(await callback.text()).toContain('(2012)');
		expect((await server.get(`/pin/${pin}`, { headers: basic(password) })).status).toBe(202);
	});

	it('refuses refreshes without asking pCloud: its tokens don’t expire', async () => {
		const refreshed = await server.post('/refresh', { provider: 'pcloud', refresh_token: 'anything' });
		expect(refreshed.status).toBe(400);
		expect(requests).toHaveLength(0);
	});
});
