import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { MockTokenEndpoint, Server, testEnv } from './helpers';

// PROVIDER_GOOGLEDRIVE_SHARED_APP_CLOSED: Google blocks new sign-ins to the service's app, so a Google Drive code leads
// to a page that asks for the user's own app instead of to Google.
const ID = '123456789012-abcdefghijklmnopqrstuvwxyz012345.apps.googleusercontent.com';
let server: Server;

beforeEach(() => {
	new MockTokenEndpoint().install();
	server = new Server(testEnv({ PROVIDER_GOOGLEDRIVE_SHARED_APP_CLOSED: '1' }));
});

afterEach(() => vi.unstubAllGlobals());

async function pin(provider = 'googledrive', ownClient = true): Promise<string> {
	const form: Record<string, string> = ownClient ? { provider, own_client: '1' } : { provider };
	return ((await (await server.post('/pin', form)).json()) as { pin: string }).pin;
}

describe('the own Google app page', () => {
	it.each(['form', 'link'])('answers a Google Drive code from the %s, without going to Google', async (from) => {
		const code = await pin();
		const response = from === 'form' ? await server.post('/authorize', { pin: code }) : await server.get(`/signin/${code}`);
		expect(response.status).toBe(200);
		expect(response.headers.get('Set-Cookie')).toBeNull();
		const page = await response.text();
		expect(page).toContain('Google Drive needs your own Google app');
		expect(page).toContain(`name="pin" value="${code}"`);
		expect(page).toContain('name="client_secret"');
		expect(page).not.toContain('login.example.com');
	});

	it('goes on to Google with the user\'s app', async () => {
		const page = await (await server.post('/authorize', { pin: await pin(), client_id: ID, client_secret: 'GOCSPX-secret_value' })).text();
		expect(page).toContain('login.example.com/googledrive/authorize');
		expect(page).toContain(ID);
	});

	it('asks again for a wrong client ID, never repeating the secret', async () => {
		const page = await (await server.post('/authorize', { pin: await pin(), client_id: 'nope', client_secret: 'GOCSPX-secret_value' })).text();
		expect(page).toContain('Google Drive needs your own Google app');
		expect(page).toContain('look right');
		expect(page).toContain('value="nope"');
		expect(page).not.toContain('GOCSPX-secret_value');
	});

	it('still lets the user choose the service\'s app', async () => {
		const page = await (await server.post('/authorize', { pin: await pin(), shared: '1' })).text();
		expect(page).toContain('login.example.com/googledrive/authorize');
		expect(page).toContain('googledrive-client');
	});

	it('asks to update add-ons that can\'t use an own app', async () => {
		const page = await (await server.post('/authorize', { pin: await pin('googledrive', false) })).text();
		expect(page).toContain('Update it to version 1.6.13');
		expect(page).not.toContain('name="client_secret"');
	});

	it('is in the user\'s language', async () => {
		const headers = { 'Accept-Language': 'es' };
		expect(await (await server.get(`/signin/${await pin()}`, { headers })).text()).toContain('Google Drive necesita tu propia app de Google');
	});

	it('leaves the other providers, and servers without the setting, as they are', async () => {
		expect((await server.get(`/signin/${await pin('onedrive')}`)).status).toBe(302);
		server = new Server(testEnv());
		expect((await server.get(`/signin/${await pin()}`)).status).toBe(302);
	});
});
