# THE SOCIETY

THE SOCIETY is a static HTML application that keeps its existing editorial layout and visual themes. Supabase supplies authentication and the first cloud-backed account features.

## Activate Supabase

1. Create a Supabase project and apply `supabase/migrations/20270101000000_society_core.sql` in the SQL Editor (or with the Supabase CLI).
2. Edit `supabase/config.js`, setting `supabaseUrl` to the project URL and `supabaseAnonKey` to the project's publishable/anon key. This public browser key is expected; never put the service-role key in this file.
3. Configure Supabase Auth email/redirect URLs for the deployed app. Set the SMTP provider in Supabase Auth for production verification and recovery email delivery.
4. Deploy the server functions:

   ```sh
   supabase functions deploy ai-generate
   supabase functions deploy delete-account
   supabase secrets set OPENAI_API_KEY=... SUPABASE_SERVICE_ROLE_KEY=...
   ```

   Supabase provides `SUPABASE_URL` and `SUPABASE_ANON_KEY` to Edge Functions. `OPENAI_API_KEY` is required for AI Studio; `SUPABASE_SERVICE_ROLE_KEY` is required for account deletion. Both are server-side secrets.
5. To publish on GitHub Pages, merge the setup pull request, then open the repository's **Settings → Pages**. Under **Build and deployment**, choose **Deploy from a branch**, select `main` and `/(root)`, and save. The site URL is `https://banberrydev.github.io/thesociety/`. The root `index.html` forwards to the existing app page. Opening the HTML directly as a `file://` URL is not supported.

The configured Supabase project is not included in this repository. Replace the placeholder values in `supabase/config.js` before deployment. Until steps 1–3 are complete, the app displays a setup-required sign-in screen and does not store user data in browser local storage.

## Implemented backend-backed functionality

- Email/password signup, sign-in, email verification, password recovery, and password change through Supabase Auth.
- Per-user profile name and email change verification, avatar upload to private Supabase Storage, theme preference, notification preference, JSON data export, and account deletion.
- Private RLS-protected workspace data for the existing brand foundation, project, and weekly-goal controls; theme and preferences sync across signed-in sessions.
- Five written starter pathways with lesson completion and cross-device progress tracking.
- Authenticated AI generation through a Supabase Edge Function and OpenAI, with optional saved-brand context and per-user generation history.

## Not yet implemented

This is a first backend integration stage, not the complete platform described in the product brief. The five starter pathways are not a full LMS: video, worksheets, quizzes, assignments, authoring, announcements, and pathway administration are not implemented. Growth Partners still shows fictional sample profiles, not a live community. Admin dashboard and role management, onboarding, notification delivery, subscription/billing, and broader resource search are not implemented. Payment processing is intentionally not enabled.
