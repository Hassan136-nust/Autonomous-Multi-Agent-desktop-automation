# Deploy Orbii on Vercel and Render

Use one stable Vercel production address throughout. The example addresses below are placeholders. GitHub calls back to the frontend address so the HttpOnly login and OAuth flow cookies accompany the request. Next.js forwards API requests to the Render service. Socket.IO uses same-origin HTTP polling in this deployment.

1. In Vercel, import the GitHub repository and select the `main` branch, the `web` root directory and the Next.js preset. Choose your project name. Use the actual production alias shown in Settings → Domains, for example `https://orbii-example.vercel.app`. If the first build runs before the backend environment variable exists, finish step 5 and redeploy.
2. Create a Render PostgreSQL database. Copy its internal connection URL and choose the same region for the web service. Existing Supabase users can supply an asyncpg-compatible PostgreSQL URL instead.
3. Create a production GitHub OAuth App. Set Homepage URL to the Vercel production address. Set Authorization callback URL to that same address plus `/api/v1/github/callback`. Generate a fresh client secret. To keep local login available, use a separate development OAuth app.
4. In Render select New → Blueprint, connect this repository and select `main`. Apply the root `render.yaml`. If the service name is taken, use a unique name. Supply these values in Render:

   | Variable | Value |
   | --- | --- |
   | DATABASE_URL | PostgreSQL connection URL |
   | GITHUB_WEB_URL | https://orbii-example.vercel.app/github |
   | GITHUB_CALLBACK_URL | https://orbii-example.vercel.app/api/v1/github/callback |
   | GITHUB_CLIENT_ID | Production OAuth client ID |
   | GITHUB_CLIENT_SECRET | Fresh production OAuth secret |
   | GITHUB_TOKEN_KEY | A Fernet key generated once with the command below |

   Generate the key locally with the backend Python environment and paste it directly into Render. Preserve it across redeploys so saved connections remain readable. Render generates SECRET_KEY through the blueprint. Add GROQ_API_KEY in Render for Groq-backed agent features.

   ```sh
   python -c "from cryptography.fernet import Fernet; print(Fernet.generate_key().decode())"
   ```

5. Copy the deployed service's HTTPS origin, for example `https://orbii-api-example.onrender.com`. In Vercel Settings → Environment Variables, set **ORBII_BACKEND_ORIGIN** to this value for Production. Redeploy the latest commit. The frontend build command is `npm run build`. OAuth, database and model credentials belong in Render.
6. Open the Vercel production URL followed by `/api/v1/health`. Expect JSON containing `healthy`. Register or log in, refresh the dashboard, then open GitHub → Connect GitHub. After consent, check that Orbii returns to `/github` with the connected username. Log out and verify that the protected dashboard asks for sign-in.

## Demo considerations

Use the production alias for the demo. Each preview deployment has a different origin. Production uses one backend worker because current email runs, scheduler state and active workflows use process memory. A backend restart clears that state. Free services can sleep, which interrupts scheduled work. Account and session records and encrypted GitHub credentials use the database. Local mail profile files and sandbox outbox receipts require a persistent disk for retention on Render. The desktop companion runs on the demonstration PC for local desktop actions.
