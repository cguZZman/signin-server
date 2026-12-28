import type { Messages } from '../i18n';

export const en: Messages = {
	tag: 'en',
	locale: 'en-US',
	steps: { label: 'Sign-in progress', code: 'Enter code', signin: 'Sign in', done: 'Back to Kodi' },
	index: {
		title: 'Enter your code',
		heading: 'Connect Kodi to your cloud drive',
		lead: "Enter the code shown on your TV. You'll then sign in with Google, Microsoft, Dropbox or pCloud.",
		notice: 'Only enter a code shown by your own Kodi device, never one someone sent you.',
		codeLabel: 'Code from your TV',
		continue: 'Continue',
		aboutSummary: 'What is this?',
		about: (source) => `This page connects the <strong>Google Drive</strong>, <strong>OneDrive</strong>, <strong>Dropbox</strong> and <strong>pCloud</strong> add-ons for
			<a href="https://kodi.tv/">Kodi</a>, the open-source media center, to your account, so you can play your files on your TV.
			You sign in on Google's, Microsoft's, Dropbox's or pCloud's own page; this site never asks for or sees your password, and the add-ons can only read your files.
			It is an open-source project: <a href="${source}">source code</a>, <a href="/privacypolicy">privacy policy</a>.`,
	},
	ownApp: {
		summary: 'Google Drive: sign in with your own Google app',
		intro: (guide) => `Create a Google Cloud project for yourself, as <a href="${guide}">this guide</a> explains, and enter its OAuth client here. Kodi will sign in with your app instead of this service's.`,
		clientId: 'Client ID',
		clientSecret: 'Client secret',
		note: "Your client secret is only kept in memory until Kodi collects it, and is never stored. Kodi then renews your sign-in with Google directly.",
	},
	ownAppPage: {
		title: 'Use your own Google app',
		heading: 'Google Drive needs your own Google app',
		lead: "This service's Google app doesn't take new sign-ins: Google would block you. Sign in with a Google app of your own instead. It's free and takes about 10 minutes to create, only once.",
		create: (guide) => `Create your Google app as <a href="${guide}" target="_blank" rel="noopener noreferrer">this guide</a> explains, and copy its client ID and secret.`,
		expires: 'Your code from Kodi lasts 3 minutes. If it expires while you create the app, start again from Kodi to get a new one.',
		enter: 'Enter the client ID and secret here:',
		update: "Your version of the Google Drive add-on can't use your own Google app. Update it to version 1.6.13 or later, and start again from Kodi.",
		sharedSummary: "Signed in with this service's app before?",
		sharedText: 'If your Google account already uses this service\'s app, you can sign in with it again. If Google shows "This app is blocked", use your own app.',
		sharedButton: "Try this service's app",
	},
	help: {
		summary: 'Having trouble?',
		network: 'Use a phone or computer on the same network (Wi-Fi) as your Kodi device.',
		expired: 'Codes expire after a few minutes. If yours expired, start the sign-in again in Kodi.',
		sourceId: (id) => `Your source id is <strong>${id}</strong>. It should match one of the source ids shown in Kodi.`,
		forum: 'Still stuck? Ask in the support forum:',
	},
	success: {
		title: 'Signed in',
		heading: "You're signed in",
		lead: 'Kodi will finish adding your account in a few seconds. You can close this page.',
		another: 'Enter another code',
	},
	funding: {
		title: 'Help keep this sign-in working',
		text: 'This free sign-in service is run by one developer, for everyone using the Google Drive, OneDrive, Dropbox and pCloud add-ons. Keeping it online, and keeping the add-ons working as the services change, takes time and money. If the add-ons are useful to you, please consider chipping in.',
		goal: "This year's goal: domains, hosting, payment fees and taxes.",
		progress: (raised, goal) => `${raised} of ${goal} raised this year`,
		button: 'Support the project',
	},
	failure: {
		title: 'Sign-in failed',
		heading: "Sign-in didn't complete",
		lead: 'Start the sign-in again from Kodi to get a new code.',
		retry: 'Enter a new code',
	},
	errors: {
		'error.pin.invalid': "That code didn't work. Check it matches the one on your TV, and that this device is on the same network as Kodi.",
		'error.ownclient.invalid': "That client ID or secret doesn't look right. Copy them again from your OAuth client in Google Cloud Console.",
		'error.ownclient.unsupported': 'Your own app can only be used with the Google Drive add-on, version 1.6.13 or later. Update the add-on, or leave these fields empty.',
		'error.ownclient.rejected': 'Google rejected your client ID or secret. Copy them again from your OAuth client in Google Cloud Console, and start again from Kodi.',
		'failure.denied': 'Access was not granted. Kodi needs your permission to read your files.',
		'failure.code.1': 'Your code is no longer valid.',
		'failure.code.2': "Couldn't get authorization from the provider. Your account may not have a drive.",
		'failure.code.3': 'The sign-in request was invalid.',
		'failure.code.4': 'This sign-in was finished in a different browser from the one that started it. Start again from Kodi and finish in the same browser.',
	},
	continuing: {
		title: 'Continuing to sign-in',
		text: (provider) => `Taking you to sign in with ${provider}…`,
		link: (provider) => `Continue with ${provider}`,
	},
	closed: {
		title: "Old sign-in server closed",
		heading: "This sign-in server has closed",
		lead: "drive-login.herokuapp.com stopped working on October 30, 2026. The Google Drive and OneDrive add-ons now sign in at <strong>drive.signinserver.com</strong>.",
		kodi19: "<strong>Kodi 19 or later:</strong> update the add-on (Add-ons › My add-ons › Video add-ons › Google Drive or OneDrive › Update). Your accounts keep working; you won't need to sign in again.",
		kodi17: "<strong>Kodi 17 or 18:</strong> these versions are no longer supported. Please update Kodi to version 19 or later.",
		button: "Go to the new sign-in page",
		support: "The add-ons and the sign-in service are free and run by one person. If they are useful to you, you can support them on",
	},
	tooMany: { title: 'Too many attempts', text: 'Please wait a minute and try again.' },
	notFound: { title: 'Page not found', text: "There's nothing at this address." },
	footer: {
		privacy: 'Privacy policy',
		source: 'Source code',
		support: 'Support the project',
		disclaimer: 'Not affiliated with or endorsed by Team Kodi, Google, Microsoft, Dropbox or pCloud.',
	},
	privacy: {
		title: 'Privacy policy',
		body: (source) => `
	<h1>Privacy policy</h1>
	<p class="meta">Last updated: November 23, 2026</p>

	<p>
		This policy covers the <strong>Google Drive</strong>, <strong>OneDrive</strong>, <strong>Dropbox</strong> and <strong>pCloud</strong> add-ons for Kodi and this sign-in service.
		They are open-source projects developed and run by Carlos Guzman (cguZZman). They are not affiliated with or
		endorsed by Team Kodi, Google, Microsoft, Dropbox or pCloud.
	</p>

	<h2>In short</h2>
	<ul>
		<li>The add-ons only <strong>read</strong> your files so you can browse and play them in Kodi. They never change or delete anything.</li>
		<li>Your files go directly between your Kodi device and Google, Microsoft, Dropbox or pCloud. They never pass through this server.</li>
		<li>This server only helps your Kodi device sign in. It keeps sign-in data in memory for at most 3 minutes and never stores it.</li>
		<li>Nothing is sold, shared with third parties, or used for advertising.</li>
	</ul>

	<h2>What the add-ons access, and why</h2>
	<h3>Google Drive</h3>
	<dl class="scopes">
		<dt><code>drive.readonly</code> See and download your Google Drive files</dt>
		<dd>List your folders, shared drives and files, and stream or show them in Kodi. The add-on also reads your Drive account name through this permission, to show it in the Kodi menu. Read-only access.</dd>
	</dl>
	<h3>OneDrive</h3>
	<dl class="scopes">
		<dt><code>Files.Read.All</code></dt>
		<dd>List and play your OneDrive files, including files shared with you. Read-only access.</dd>
		<dt><code>Sites.Read.All</code></dt>
		<dd>List and play files in SharePoint document libraries (work or school accounts). Read-only access.</dd>
		<dt><code>User.Read</code></dt>
		<dd>Show your account name in the Kodi menu.</dd>
		<dt><code>offline_access</code></dt>
		<dd>Stay signed in without asking you to sign in again every hour.</dd>
	</dl>
	<h3>Dropbox</h3>
	<dl class="scopes">
		<dt><code>account_info.read</code></dt>
		<dd>Show your account name in the Kodi menu.</dd>
		<dt><code>files.metadata.read</code></dt>
		<dd>List and search your folders and files. Read-only access.</dd>
		<dt><code>files.content.read</code></dt>
		<dd>Play and show your files (videos, music, pictures and subtitles). Read-only access.</dd>
		<dt><code>sharing.read</code></dt>
		<dd>List the folders and files others share with you, under "Shared with me", and play them. Read-only access.</dd>
	</dl>
	<h3>pCloud</h3>
	<dl class="scopes">
		<dt>Read only, all folders</dt>
		<dd>List, search and play your folders and files (videos, music, pictures and subtitles), and show your account's email address in the Kodi menu. pCloud apps get one permission for the whole account, and this app's is read-only.</dd>
	</dl>

	<h2>How your data flows</h2>
	<h3>Your files</h3>
	<p>
		File names, folders, thumbnails and file contents are requested by your Kodi device directly from Google, Microsoft, Dropbox or pCloud and are
		only used to display and play them in Kodi. They never pass through this server.
	</p>
	<h3>Signing in</h3>
	<p>
		When you enter the code from your TV, this server sends you to Google, Microsoft, Dropbox or pCloud to sign in. After you approve, the provider
		sends this server a one-time authorization code. The server exchanges it for access and refresh tokens and holds them
		<strong>in memory</strong> until your Kodi device collects them, at most 3 minutes later. They are then deleted. Tokens
		are never written to disk or to logs.
	</p>
	<p>
		While you sign in, the server sets one temporary cookie in your browser. It makes sure the sign-in is finished in the same
		browser that started it, so nobody can trick you into approving a sign-in for their device. It is removed when the sign-in
		completes and expires after 5 minutes at most. It is not used for anything else.
	</p>
	<p>
		To make sure the code is entered from the same network as your Kodi device, the server keeps your public IP address in
		memory together with the code, also for at most 3 minutes.
	</p>
	<h3>Staying signed in</h3>
	<p>
		About once an hour, your Kodi device sends its refresh token to this server. The server adds the application's credentials,
		forwards the request to Google, Microsoft or Dropbox, and returns the new access token to your device. It does not keep or log the
		tokens.
	</p>
	<p>
		pCloud's access tokens don't expire, so there is no refresh token and nothing to renew: after signing in, your Kodi device
		only talks to pCloud.
	</p>
	<h3>Your own Google app</h3>
	<p>
		If you choose to sign in to Google Drive with your own Google Cloud app, you enter its client ID and client secret on the code page.
		The server uses them for that sign-in only, and hands them to your Kodi device with the tokens. Like the tokens, they are held
		<strong>in memory</strong> for at most 3 minutes and are never written to disk or to logs. Your Kodi device then renews your sign-in
		with Google directly, without this server. To count how many people sign in with their own app, the server keeps a one-way hash of
		the client ID, made with a secret key, and the days of the first and last sign-in with it; the client ID itself is never kept.
	</p>
	<h3>Abuse protection</h3>
	<p>
		To protect the service, the server counts requests per IP address, and token refreshes per one-way hash of the refresh
		token. These counters are kept in memory for one minute and are never stored.
	</p>
	<h3>Hosting</h3>
	<p>
		This server runs on Cloudflare Workers. Cloudflare receives every request, including your IP address, in order to deliver
		it, under the <a href="https://www.cloudflare.com/privacypolicy/">Cloudflare privacy policy</a>. Request logs are turned
		off for this service: the only log it keeps is its own error messages (for example, that a token request failed and the
		provider's error code), which never contain tokens or IP addresses and are deleted by Cloudflare after a few days.
	</p>

	<h3>Usage statistics</h3>
	<p>
		To know how the service is used, the server records anonymous counts in Cloudflare Workers Analytics Engine. For example: that
		a sign-in with Google Drive was completed, that a token refresh succeeded or failed (with the provider's error code), the
		country of the request as determined by Cloudflare, and the add-on, Kodi and Python versions your Kodi device reports. To
		count how many accounts are active each day, the server remembers in memory, for that day only, a one-way hash of each
		refresh token it has already seen; only the number of accounts is recorded. These records never contain IP addresses,
		tokens, account names, file information or anything else that identifies you or your account, and are deleted after three
		months. Daily totals of these counts are kept in the service's own storage without a time limit, to compare usage over the
		years.
	</p>

	<h2>What is stored on your Kodi device</h2>
	<p>
		For each account, the add-ons store your account ID, account name, the list of your drives, and the access and refresh tokens.
		These are kept in the add-on's data folder on your Kodi device, together with a temporary cache of folder listings that
		expires after a few minutes (5 by default, configurable in the add-on settings).
	</p>

	<h2>How your data is protected</h2>
	<p>Google user data and sign-in tokens are sensitive, and are protected as follows:</p>
	<ul>
		<li><strong>Encryption in transit:</strong> all traffic between your browser, your Kodi device, this server, Google, Microsoft, Dropbox and pCloud uses HTTPS (TLS). This server only accepts HTTPS and tells browsers to never use plain HTTP (HSTS).</li>
		<li><strong>Data minimization:</strong> only read-only access is requested. This server never requests your files or their details, and keeps no database of users, accounts or Google user data.</li>
		<li><strong>Token handling:</strong> on this server, tokens exist only in memory, for at most 3 minutes during sign-in or for the duration of a refresh request. They are never written to disk, to a database or to logs. On your Kodi device, the add-ons remove tokens from everything they write to the Kodi log.</li>
		<li><strong>Access control:</strong> a sign-in code can only be used from the same network as the Kodi device that requested it, must be finished in the same browser that started it (a one-time cookie and PKCE), and the resulting tokens can only be collected with a random secret known only to that Kodi device. Codes expire after 3 minutes and work once. Requests are rate-limited to prevent abuse.</li>
		<li><strong>Application credentials:</strong> the client secrets are kept in the hosting provider's encrypted secret storage, not in the source code.</li>
		<li><strong>No human access:</strong> nobody, including the developer, can see your files or tokens through this service.</li>
		<li><strong>Open source:</strong> the add-ons and this server are open source, so how they handle data can be reviewed by anyone.</li>
	</ul>

	<h2>Retention and deletion of Google user data</h2>
	<ul>
		<li><strong>On this server:</strong> no Google user data is retained. Sign-in tokens are deleted as soon as your Kodi device collects them, and at most 3 minutes after the sign-in started. Refresh requests are passed to Google and answered without keeping anything.</li>
		<li><strong>On your Kodi device:</strong> your account ID, name, drive list and tokens stay on your device until you remove the account in the add-on. Cached folder listings expire after a few minutes.</li>
		<li><strong>Deleting your data:</strong> remove the account in Kodi (open the add-on, bring up the context menu on the account, and choose to remove it). This deletes its tokens and account data from your device. Uninstalling the add-on and deleting its data folder removes everything it stored.</li>
		<li>
			<strong>Revoking access:</strong> you can revoke the add-on's access at any time in your
			<a href="https://myaccount.google.com/permissions">Google account permissions</a>,
			<a href="https://account.live.com/consent/Manage">Microsoft personal account</a>,
			<a href="https://myapplications.microsoft.com/">Microsoft work or school account</a>,
			<a href="https://www.dropbox.com/account/connected_apps">Dropbox connected apps</a> or your pCloud account settings. The tokens stop working immediately.
		</li>
		<li>Because this server keeps no data about you, there is nothing to delete on the server. If you have questions about your data, use the contact below.</li>
	</ul>

	<h2>Error reports</h2>
	<p>
		The add-ons do not send error reports. Errors are only written to the Kodi log on your device, with tokens removed.
		Older add-on versions had an optional <em>Report errors</em> setting; this service does not accept or store those reports.
	</p>

	<h2>Google API Services</h2>
	<p>
		The use and transfer of information received from Google APIs adheres to the
		<a href="https://developers.google.com/terms/api-services-user-data-policy">Google API Services User Data Policy</a>,
		including the Limited Use requirements. Google user data is never sold, used for advertising, transferred to third parties,
		or used to train AI models.
	</p>

	<h2>Donations</h2>
	<p>
		If you choose to support the project, the donation is handled by the donation platform under its own privacy policy. Donations
		are not linked to your Kodi accounts.
	</p>

	<h2>Contact</h2>
	<p>
		Questions about this policy: open an issue at
		<a href="${source}/issues">${source.replace('https://', '')}</a>.
	</p>
`,
	},
};
