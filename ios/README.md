# Ishara for iPhone

Ishara has a native English and Arabic booking experience, with appointment review, status updates and request history. Its privacy, interpreter and coordinator pages use the existing Ishara web service. The iPhone build keeps private request links in the device Keychain.

## Simulator

1. Start the services using the [repository setup](../README.md). The web proxy stays on port 3001 and the API on 8001.
2. Open `Ishara.xcodeproj` in Xcode. Choose the Ishara scheme and an iPhone simulator, then Run.
3. Open that simulator in Device Hub. Debug builds use `http://127.0.0.1:3001` when no server is configured.

## Private tester build

1. Create a separate demo backend on Railway with one running container, a volume at `/data`, `ISHARA_DB=/data/ishara.db`, `DEMO_MODE=1`, and `LLM_PROVIDER=none`. Set a unique `ISHARA_OPERATOR_KEY` and keep `OPERATOR_COOKIE_SECURE=1`. Keep Telegram credentials unset and use fictional appointments.
2. Deploy the `web` project to Vercel. Set `ISHARA_API_URL` to the Railway HTTPS origin before building so that the website proxies `/api` to the demo backend. Verify that the Vercel site's `/api/health` returns HTTP 200.
3. In Xcode set the Ishara target's Release build setting `ISHARA_SERVICE_URL` to the **Vercel HTTPS origin**. Use your Apple Developer team and a bundle identifier registered to that team.
4. Archive for a physical iPhone and upload to App Store Connect. In TestFlight create an external group, submit the first build for beta review, and invite the tester by email after approval.

A Release build expects an HTTPS origin and shows a setup state if the setting is missing.

[Railway Volumes](https://docs.railway.com/volumes) · [Vercel build settings](https://vercel.com/docs/builds/configure-a-build) · [Apple’s external TestFlight guide](https://developer.apple.com/help/app-store-connect/test-a-beta-version/invite-external-testers)
