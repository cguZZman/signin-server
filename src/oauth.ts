import type { Env } from './env';
import { type OwnClient, toBase64url, type Tokens } from './state';

interface ProviderConfig {
	// Extra parameters of the authorization request.
	authorize: Record<string, string>;
	// Users can sign in with their own OAuth app (e.g. a Google Cloud project of their own) instead of the service's:
	// the format its client ID must have.
	ownClientId?: RegExp;
	// The provider keeps each account in one of several regions, each with its own API host: the callback names the
	// account's host in this parameter, the code is exchanged at that host, and Kodi gets the host with the tokens.
	// Only these hosts are used, so the client secret never goes anywhere else.
	regions?: { param: string; hosts: string[]; tokenPath: string };
	// Access tokens that don't expire: there is no refresh token and nothing to refresh.
	noRefresh?: boolean;
	// Errors come with HTTP 200 and a nonzero `result`, described in `error` (pCloud).
	resultErrors?: boolean;
}


const PROVIDERS: Record<string, ProviderConfig> = {
	googledrive: {
		authorize: {
			scope: 'https://www.googleapis.com/auth/drive.readonly',
			access_type: 'offline',
			prompt: 'consent',
		},
		ownClientId: /^[0-9]{6,20}-[0-9a-z]{20,40}\.apps\.googleusercontent\.com$/,
	},
	onedrive: {
		authorize: {
			scope: 'offline_access sites.read.all files.read.all user.read',
			// Microsoft returns with a form POST, which keeps the code out of the browser history.
			response_mode: 'form_post',
		},
	},
	dropbox: {
		authorize: {
			scope: 'account_info.read files.metadata.read files.content.read sharing.read',
			// Issues a refresh token. Dropbox's refresh answers don't include a new one: the add-on keeps the first.
			token_access_type: 'offline',
		},
	},
	pcloud: {
		// No scopes: the app's permissions (read only, all folders) are set when it is registered with pCloud.
		authorize: {},
		// US (api.pcloud.com) or Europe (eapi.pcloud.com): https://docs.pcloud.com/methods/oauth_2.0/authorize.html
		regions: { param: 'hostname', hosts: ['api.pcloud.com', 'eapi.pcloud.com'], tokenPath: '/oauth2_token' },
		noRefresh: true,
		resultErrors: true,
	},
};

export function isProvider(name: string | null): name is string {
	return name !== null && Object.hasOwn(PROVIDERS, name);
}

// The app used before the current one: refresh tokens it issued only refresh with its own credentials.
type App = '' | 'LEGACY_';

/** Whether the provider's users can sign in with their own OAuth app. */
export function ownClientSupported(provider: string): boolean {
	return Boolean(PROVIDERS[provider]?.ownClientId);
}

/** Whether the provider's tokens are refreshed (see /refresh). */
export function refreshes(provider: string): boolean {
	return !PROVIDERS[provider]?.noRefresh;
}

/** The name of the callback parameter that tells the account's region, if the provider has regions. */
export function regionParam(provider: string): string | undefined {
	return PROVIDERS[provider]?.regions?.param;
}

/**
 * Whether the service's own app doesn't take new sign-ins (PROVIDER_<NAME>_SHARED_APP_CLOSED=1), for example because the
 * provider blocks it: users are then asked for their own OAuth app instead of being sent to a page that refuses them.
 */
export function sharedAppClosed(env: Env, provider: string): boolean {
	return ownClientSupported(provider) && setting(env, provider, 'SHARED_APP_CLOSED') === '1';
}

/** Whether the client ID and secret the user entered look like the provider's. */
export function validOwnClient(provider: string, ownClient: OwnClient): boolean {
	const format = PROVIDERS[provider]?.ownClientId;
	return Boolean(format?.test(ownClient.id) && /^[A-Za-z0-9_-]{8,128}$/.test(ownClient.secret));
}

function setting(env: Env, provider: string, name: string): string | undefined {
	const value = env[`PROVIDER_${provider.toUpperCase()}_${name}`];
	return value ? value : undefined;
}

export function callbackUrl(env: Env): string {
	return new URL('/callback', env.SITE_URL).toString();
}

export async function pkceChallenge(verifier: string): Promise<string> {
	const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(verifier));
	return toBase64url(new Uint8Array(digest));
}

export async function authorizeUrl(env: Env, provider: string, pin: string, codeVerifier: string, ownClient?: OwnClient): Promise<string> {
	const url = new URL(setting(env, provider, 'URL_AUTHORIZE') ?? '');
	const params = {
		client_id: ownClient?.id ?? setting(env, provider, 'CLIENT_ID') ?? '',
		redirect_uri: callbackUrl(env),
		state: pin,
		response_type: 'code',
		code_challenge: await pkceChallenge(codeVerifier),
		code_challenge_method: 'S256',
		...PROVIDERS[provider]?.authorize,
	};
	for (const [name, value] of Object.entries(params)) {
		url.searchParams.set(name, value);
	}
	return url.toString();
}

/** An error answer from the provider's token endpoint. */
export class TokenError extends Error {
	constructor(
		readonly status: number,
		readonly error: string | undefined,
		readonly description: string | undefined,
		// The OAuth app whose token endpoint answered.
		readonly app: 'current' | 'legacy' | 'own' = 'current',
	) {
		super(`${error ?? status}: ${description ?? ''}`);
	}
}

/**
 * The tokens for the code. With the user's own app, they also carry its client_id and client_secret for Kodi. For a
 * provider with regions, `region` is the host the callback named; the tokens carry it as `hostname`.
 */
export async function exchangeCode(
	env: Env,
	provider: string,
	code: string,
	codeVerifier: string,
	ownClient?: OwnClient,
	region?: string | null,
): Promise<Tokens> {
	const params = { grant_type: 'authorization_code', code, code_verifier: codeVerifier, redirect_uri: callbackUrl(env) };
	const regions = PROVIDERS[provider]?.regions;
	const host = regions ? (regions.hosts.find((h) => h === region?.toLowerCase()) ?? regions.hosts[0]) : undefined;
	if (regions && host !== region?.toLowerCase()) {
		console.warn(`Sign-in callback without a known region: provider=${provider}; using ${host}`);
	}
	const url = regions && host ? `https://${host}${regions.tokenPath}` : undefined;
	const tokens = await tokenRequest(env, provider, '', params, ownClient, url);
	const withHost = host ? { ...tokens, hostname: host } : tokens;
	return ownClient ? { ...withHost, client_id: ownClient.id, client_secret: ownClient.secret } : withHost;
}

/** Refreshes with the current app, and with the legacy app when the current one rejects the token. */
export async function refresh(env: Env, provider: string, refreshToken: string): Promise<{ tokens: Tokens; app: 'current' | 'legacy' }> {
	const params = { grant_type: 'refresh_token', refresh_token: refreshToken };
	try {
		return { tokens: await tokenRequest(env, provider, '', params), app: 'current' };
	} catch (e) {
		if (!(e instanceof TokenError) || e.status < 400 || e.status >= 500 || !setting(env, provider, 'LEGACY_CLIENT_ID')) {
			throw e;
		}
		try {
			const tokens = await tokenRequest(env, provider, 'LEGACY_', params);
			console.log(`Token request succeeded with the legacy app: provider=${provider} grant_type=refresh_token`);
			return { tokens, app: 'legacy' };
		} catch (legacyError) {
			// When the current app says the token was issued to another app (Google: unauthorized_client), it's a
			// legacy token and the legacy app's answer says what's wrong (e.g. invalid_grant: revoked). Otherwise it's
			// most likely a token of the current app that is no longer valid: report the current app's error.
			throw e.error === 'unauthorized_client' && legacyError instanceof TokenError ? legacyError : e;
		}
	}
}

async function tokenRequest(
	env: Env,
	provider: string,
	app: App,
	params: Record<string, string>,
	ownClient?: OwnClient,
	url?: string,
): Promise<Tokens> {
	const body = new URLSearchParams({ client_id: ownClient?.id ?? setting(env, provider, `${app}CLIENT_ID`) ?? '' });
	const secret = ownClient?.secret ?? setting(env, provider, `${app}CLIENT_SECRET`);
	if (secret) {
		body.set('client_secret', secret);
	}
	for (const [name, value] of Object.entries(params)) {
		body.set(name, value);
	}
	const response = await fetch(url ?? setting(env, provider, 'URL_TOKEN') ?? '', {
		method: 'POST',
		headers: { 'Content-Type': 'application/x-www-form-urlencoded', Accept: 'application/json' },
		body,
	});
	const resultErrors = PROVIDERS[provider]?.resultErrors;
	let answer: Tokens | null = null;
	if (response.ok) {
		answer = (await response.json()) as Tokens;
		if (!resultErrors || answer.result === 0 || answer.result === undefined) {
			return answer;
		}
	}
	// Only the provider's error code and description: never the token or the raw response body.
	let error: { error?: unknown; error_description?: unknown; result?: unknown } = answer ?? {};
	if (!answer) {
		try {
			error = (await response.json()) as typeof error;
		} catch {
			// Not JSON.
		}
	}
	// pCloud: the code is the number in `result`, and `error` describes it.
	const resultCode = resultErrors && typeof error.result === 'number' ? String(error.result) : undefined;
	const code = resultCode ?? (typeof error.error === 'string' ? error.error : undefined);
	const text = resultCode ? error.error : error.error_description;
	const description = typeof text === 'string' ? truncate(text) : undefined;
	// A refusal that came with HTTP 200 is reported as 400, so it is handled as the provider's refusal.
	const status = response.ok ? 400 : response.status;
	console.warn(
		`Token request failed: provider=${provider} app=${ownClient ? 'own' : app ? 'legacy' : 'current'} grant_type=${params.grant_type} ` +
			`status=${status} error=${code} description=${description}`,
	);
	throw new TokenError(status, code, description, ownClient ? 'own' : app ? 'legacy' : 'current');
}

function truncate(text: string): string {
	return text.length > 200 ? `${text.slice(0, 200)}...` : text;
}
