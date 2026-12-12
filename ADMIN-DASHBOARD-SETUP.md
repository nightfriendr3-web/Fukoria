# Fukoria Assistant Cloud Archive & Admin Dashboard

## Security model
- Each verified Firebase user accesses only users/{uid}/assistantChats/{chatId}.
- Chat removal is a soft-delete flag; chat document and messages remain.
- Admin dashboard is a separate static Cloudflare Pages project. Its Firebase web config is public by design.
- Access to user records and deleted chats requires a Firebase Authentication custom claim: admin=true. Firestore rules enforce that claim; hiding the URL is not security.
- No service-account private key or privileged server credential is included in browser code.

## Required trusted setup
1. Deploy firestore.rules using Firebase CLI after reviewing the diff. This package does not deploy rules.
2. In a trusted environment with Firebase Admin SDK and a service account, assign the custom claim only to the administrator UID:
   `await getAuth().setCustomUserClaims(ADMIN_UID, { admin: true });`
   Never expose service account JSON, private keys, or an admin-claim endpoint to public clients.
3. Sign out/in or force-refresh the admin's ID token.
4. Deploy the contents of admin-dashboard as a separate Cloudflare Pages project. Its independent *.pages.dev URL is assigned by Cloudflare.
5. Enable MFA for the administrator. Restrict who can obtain admin credentials.

## Deploy notes
- Admin Dashboard source lives in admin-dashboard/ and does not link from Fukoria public navigation.
- Set the Cloudflare Pages project root to admin-dashboard.
- The Firebase web config is public and copied to firebase-config.js.
- Existing profile records expose displayName, not a verified legal full name; dashboard displays displayName and email.
- Firestore query indexes may be requested by Firebase Console for userDeleted + updatedAt; follow the generated index link if prompted.

## Limitations
This branch does not provision the custom claim, deploy Firestore rules, create the Cloudflare Pages project, or publish the dashboard URL. Those steps require the owner's trusted Firebase/Cloudflare access. The Admin Dashboard can only show records after claim and rules are deployed.
