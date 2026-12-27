# Yey audit upgrades

Apply `001`–`005` in order to the authenticated Yey schema. They are already
applied to the production Yey project. Deploy the two Edge Functions in
`supabase/functions/` with gateway JWT verification off: each function checks
its own authenticated identity, and dispatch accepts only the database worker
credential. The credential and VAPID private key live in server-side Vault.

New accounts are provisioned only after a trusted admin adds an unlinked
`yey_members` row with the approved email, then creates the Auth user using
trusted app metadata `{ "yey_provisioned": true }` and links its Auth UUID.
No external email is required. Existing accounts can update their own password;
an administrator can reset a non-admin account through Yey settings.

Browser notifications are opt-in per device, generic on the lock screen, and
supported only on compatible browsers/PWAs. The original Android WebView APK
does not support native background notifications. Web Push runs only for queued
opted-in accounts, and location cleanup runs once a minute (expired rows are
immediately hidden by RLS).
