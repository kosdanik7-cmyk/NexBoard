# Google Calendar production setup

NexBoard uses a separate OAuth client for Calendar. This keeps Calendar consent independent from Google sign-in and Google Drive.

## Google Cloud

1. Open Google Cloud Console and select the production NexBoard project.
2. Enable **Google Calendar API**.
3. In Google Auth Platform, set the application name to **NexBoard**, add the NexBoard logo, owner contact, homepage `https://www.nexboard.ca`, privacy policy `https://www.nexboard.ca/privacy`, terms `https://www.nexboard.ca/terms`, and authorized domain `nexboard.ca`.
4. Set the audience to **External**. While testing, add the real test accounts. Publish the app before general availability.
5. Add only these Calendar data-access scopes:
   - `openid`, `email`, and `profile` identify the connected Google account.
   - `https://www.googleapis.com/auth/calendar.calendarlist.readonly` lists calendars the user can select. It cannot edit calendars.
   - `https://www.googleapis.com/auth/calendar.events` reads and edits events on calendars the user selects. It does not grant Gmail, Contacts, or Drive access.
6. Create a **Web application** OAuth client named `NexBoard Calendar Production`.
7. Add authorized JavaScript origin `https://www.nexboard.ca`.
8. Add the exact redirect URI `https://www.nexboard.ca/api/v1/integrations/google_calendar/callback`. Scheme, host, path, and trailing slash must match exactly.

## Vercel configuration

Add these values to the Vercel `nexboard` Production environment. Do not prefix any secret with `VITE_`.

- `GOOGLE_CALENDAR_CLIENT_ID`
- `GOOGLE_CALENDAR_CLIENT_SECRET`
- `GOOGLE_CALENDAR_OAUTH_REDIRECT_URL=https://www.nexboard.ca/api/v1/integrations/google_calendar/callback`
- `INTEGRATION_TOKEN_ENCRYPTION_KEY` (the existing independent 32-byte-or-longer server secret)

The worker also needs `GOOGLE_CALENDAR_CLIENT_ID`, `GOOGLE_CALENDAR_CLIENT_SECRET`, and `INTEGRATION_TOKEN_ENCRYPTION_KEY` because it performs controlled incremental sync.

Redeploy Vercel and restart the worker after setting variables. The public capability endpoint will then report Google Calendar as available without revealing any value.

## Verification

1. Connect Calendar from Profile → Integrations and verify consent says NexBoard.
2. Confirm only Calendar list and Calendar event permissions are requested.
3. Select a writable calendar for a test project.
4. Run the initial sync and confirm `full_sync_completed_at` and a non-empty incremental `sync_token` are stored.
5. Create, move, resize, and delete an all-day and timed Planner event and verify Google receives one matching event.
6. Edit that event in Google, run Refresh, and verify NexBoard updates it without a duplicate.
7. Change both sides before a refresh and verify NexBoard preserves both versions in the conflict resolver.
8. Disconnect and verify encrypted tokens are deleted and background sync stops.

Never put OAuth client secrets in source code, ZIP files, browser variables, support messages, or chat.
