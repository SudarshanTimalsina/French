# Firebase setup for French Practice

Use an owner-controlled Firebase project on **Spark**. Leave billing off. These steps configure sign-in and text progress; the site remains on Cloudflare. Speaking recordings and imported listening files stay on the device.

## In Firebase Console

1. At [Firebase Console](https://console.firebase.google.com/), select the **French Practice** project you created. In **Project settings → General → Your apps**, choose **Web** (`</>`) and register **French Practice Web**. Leave Firebase Hosting unchecked. Copy the web app’s `firebaseConfig` (the public website configuration), not a service account, OAuth client secret, password, or recovery code.
2. Go to **Build → Authentication → Get started → Sign-in method → Google**. Enable Google and choose a project support email, then save. Under **Authentication → Settings → Authorized domains**, add each exact hostname where the login page will actually run, e.g. `french.sudarshantimalsina.com.np` after that hostname is deployed. Do not put `https://` or a path in this field. Add `localhost` only if you are intentionally testing locally.
3. Go to **Build → Firestore Database → Create database**. Choose **Standard edition**, the default database, the location you want to keep, and **Production mode**. Do not use test mode. Then open **Rules**, replace the default rules with the contents of `firestore.rules`, and publish. Do not enable the sign-in release until the rules are active.

If using the CLI, run `firebase deploy --only firestore --project YOUR_PROJECT_ID` from the directory containing `firebase.json`. This also applies the optional index exemptions for the progress fields, which the app does not query. Check the project ID before deploying. This package does not deploy Firebase Hosting or change DNS.

## Before launch

- Verify Google sign-in on the actual hostname, including on a phone. A popup may be blocked by the browser; the user should open it through the sign-in button.
- Using two distinct test accounts, confirm that account A's progress syncs across devices and that account B cannot see it. Signed-out clients must not read or write Firestore progress.
- The rules scope data by authenticated user ID and accept verified Google accounts only. They do **not** limit site access to five specified people. If you want invitation-only access, treat it as a separate decision and enforce it on the backend as well as in the login UI.
- Page assets on Cloudflare are still static and public unless an access layer is separately configured. Login protects the dashboard experience and Firestore progress, not static practice files.
- Each progress document has exactly `value` (JSON text, 1–200,000 characters), `updatedAt` (server timestamp) and `v` (integer `1`). Firestore rules cannot parse the JSON string; the client must validate its structure and enforce the list of synced sections. Other document paths and deletions are denied.

References: [Register a web app](https://firebase.google.com/docs/web/setup), [Google sign-in](https://firebase.google.com/docs/auth/web/google-signin), [Firestore database setup](https://firebase.google.com/docs/firestore/quickstart), [Firestore rules](https://firebase.google.com/docs/firestore/security/get-started), [Spark and Blaze plans](https://firebase.google.com/docs/projects/billing/firebase-pricing-plans).

## Build and migrate

- From the repository root, run `node french-auth/build.mjs <new-output-folder> <firebase-public-config.json>` using Node 20 or newer. The build copies the app into a separate output directory and guards it, leaving the existing source site unchanged. Keep generated output and the project config outside Git. The build exports only four public Firebase web fields.
- Both the account dashboard and the separate migration exporter can download a JSON progress backup. Same-origin legacy import works from the signed-in dashboard; for a move from the private preview to a new hostname, first deploy the exporter and its dependencies (`progress-export.html`, `progress-export.mjs`, `progress-store.mjs`, `progress-merge.mjs`, `auth.css`) to the **old** origin and let each person download a backup there. Then import it once from **Your account** on the new site.
- Local recordings are excluded from migration and cloud sync. Existing recordings stay where they were saved. New signed-in recordings are kept in a separate browser-local store for that account.
- Inactive accounts and signed-out clients are not granted access to progress. A static login page is not a substitute for protecting cloud data or making public static lesson/asset URLs invite-only.
- Run `node --test progress-merge.test.mjs progress-store.test.mjs` in this directory for merge, separation, retry, and migration checks. Cloud Functions, paid disaster-recovery features, and Firebase Hosting are not needed.
