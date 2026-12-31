# Factoroid Sign in with The Daily Score

Factoroid is a public PKCE client. There is no client secret. Keep tokens in Factoroid memory or `sessionStorage`. Never put a token on a URL.

## Hosts

- Production: `https://thedailyscore.site`
- QA: `https://qa.thedailyscore.site`
- Local: the Vite origin, usually `http://localhost:3000`

## Client

- `client_id`: `factoroid`
- Redirect URI: `https://factoroid.io/oauth/callback`
- Local development may also use `http://localhost:<port>/oauth/callback`
- Origin: `https://factoroid.io`
- Scopes: `profile:read scores:write`

## Flow

1. After a round, show **Sign in with The Daily Score**.
2. Create a PKCE verifier and S256 challenge, plus a random `state` of 8–256 characters. Store both.
3. Open  
   `https://thedailyscore.site/oauth/authorize?response_type=code&client_id=factoroid&redirect_uri=https%3A%2F%2Ffactoroid.io%2Foauth%2Fcallback&scope=profile%3Aread%20scores%3Awrite&state=...&code_challenge=...&code_challenge_method=S256`
4. On redirect, require the matching `state`. Drop a mismatched `state`. On `error=access_denied`, stay signed out.
5. `POST /api/oauth/token` as `application/x-www-form-urlencoded` with `grant_type=authorization_code`, `code`, `redirect_uri`, `client_id`, and `code_verifier`.
6. Keep `access_token` and `refresh_token` in memory or `sessionStorage`.
7. `GET /api/oauth/profile` with `Authorization: Bearer <access_token>` returns `{ handle, display_name, portrait_url }`.
8. Show **Post to The Daily Score**. Send `{ "paste": "<exact Share results text>" }` to `POST /api/oauth/scores`. For v1, send the English share.
9. Success: show filed. `409`: already filed. `401`: connect again. `400`: paste rejected.
10. Disconnect on Factoroid: `POST /api/oauth/revoke` with `token` and `client_id`, then drop local tokens. Daily Score Settings Disconnect also kills the token; Factoroid discovers that on the next 401.
11. Refresh with `grant_type=refresh_token`, `refresh_token`, and `client_id` before the access token expires. A reused refresh token revokes the grant.

`/oauth/authorize` stays in the browser, including when Play opened Factoroid in SFSafariViewController. Do not rely on a Daily Score iOS app session.

## Four surfaces

1. Daily Score in a browser and Factoroid in that same browser: consent can use the existing site cookie. The code returns to Factoroid in that browser.
2. Daily Score in Safari and Factoroid in Safari on iPhone: same as (1) when Safari already has the site cookie.
3. Daily Score iOS app and Factoroid on a computer browser: the computer has no app session. The reader signs in on the computer Daily Score page.
4. Daily Score iOS app and Factoroid on iPhone, including Play: Sign in stays in Safari or SFSafariViewController. The code returns to Factoroid in that same surface.
