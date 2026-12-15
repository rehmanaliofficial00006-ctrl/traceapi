# TracePic — Railway reverse image search

Single-page frontend with an Express backend. Integrates Google Cloud Vision Web Detection and SerpApi Google Lens.

## Files
- `server.js` — Express API and provider integrations
- `public/index.html` — single-file frontend
- `package.json` — dependencies and start command
- `.env.example` — names of required environment variables (no real secrets)

## Run locally
1. Install Node.js 18 or newer.
2. Run `npm install`.
3. Set `GOOGLE_VISION_API_KEY` and `SERPAPI_API_KEY` in your local environment (or in a private `.env` file; do not commit it).
4. Run `npm start` and open `http://localhost:3000`.

## Deploy to Railway
1. Upload the project contents to the root of a GitHub repository. The `package.json` and `server.js` must be at repository root.
2. In Railway, create a project from that GitHub repository.
3. In the service Variables tab, set `GOOGLE_VISION_API_KEY` and `SERPAPI_API_KEY` to your newly rotated keys.
4. Deploy and generate a public domain.
5. Test `https://YOUR-DOMAIN/api/health`.

## Security
Never commit `.env` or API keys. Rotate keys that have been exposed. The health endpoint reports only whether keys are configured, never their values. Uploaded images are processed in memory and are not saved by this app.

## Limitations
This app searches publicly indexed image matches. It cannot identify a person with certainty, guarantee discovery of an Instagram account, access private profiles, or bypass platform privacy controls. Google Vision Web Detection and SerpApi results depend on provider availability, quotas, and billing.
