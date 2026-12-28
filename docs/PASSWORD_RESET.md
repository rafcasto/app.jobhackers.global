# Password reset: setup

"Forgot password?" → `POST /api/password-reset` → Firebase makes the one-time code, Resend sends our email → `/reset-password` → signed in.

Firebase still owns the passwords and the codes. It no longer sends the email, except as a fallback when `RESEND_API_KEY` or `RESEND_FROM` is missing.

## 1. Vercel (required)

Project → Settings → Environment Variables, Production:

| Variable | Value |
|---|---|
| `RESEND_API_KEY`, `RESEND_FROM` | The same as for the invitation emails |
| `FIREBASE_SERVICE_ACCOUNT_BASE64` | Already there for the server routes |
| `APP_URL` | `https://app.jobhackers.global`, so the link always opens the live site. If it is already set, leave it: the mailbox connections use it too |

Redeploy after changing any of them.

## 2. Firebase console (project `app-jobhackers-global`)

Do this after the deploy: the first step points Firebase at a page that must exist.

1. **Authentication → Templates → Password reset → edit (pencil) → Customize action URL**: `https://app.jobhackers.global/reset-password`, then Save.
   Needed only for the fallback email and for resets sent from the Firebase console; without it those open Firebase's own page.
   This URL is shared by all of Firebase's email templates. The app sends no others today; if it starts using email verification or email change, `/reset-password` must handle those `mode`s first.
2. **Same template**: sender name `JobHackers`, subject `Reset your JobHackers password`. Again, only the fallback uses it.
3. **Authentication → Settings → Password policy**: minimum length **8**, enforcement **Require**. Our form asks for 8, but Firebase itself accepts 6 until this is set. Leave "Force upgrade on sign-in" off, or members with shorter passwords are stopped at sign-in.
4. **Authentication → Settings → User actions**: keep **Email enumeration protection** on, so Firebase doesn't reveal who has an account.
5. **Authentication → Sign-in method**: Email/Password must be enabled (it already is if members sign in with a password).

Nothing to change in Firestore rules, or in Firebase's SMTP settings.

## 3. Resend

Keep click tracking **off** for the sending domain: it rewrites links, and a reset link should go straight to the app.

## 4. Check it

1. On the live site, sign-in page → Forgot password? → your address.
2. The email comes from JobHackers, and its button opens `app.jobhackers.global/reset-password`.
3. Choose a password: you land in the app. Open the same link again: "This link can't be used".

No email? Look in Vercel → Logs for `password.reset`: `no-member` (no active member has that address), `too-many` (one a minute, five an hour), or the error from Firebase or Resend.

To change the wording: `renderResetEmail` in `lib/access/passwordReset.ts`.
