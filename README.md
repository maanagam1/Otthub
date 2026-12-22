# OTT HUB — Your Entertainment. Your Universe.

A cinematic OTT streaming platform powered by React, TypeScript, Tailwind CSS, TanStack Query, Firebase Authentication, Cloud Firestore, and Firebase Storage.

## Features
- **Cinematic Storefront**: Auto-rotating featured hero banner and 18 dynamic Firestore content rows (`Continue Watching`, `Trending Movies`, `Latest Releases`, `Popular Movies`, `Recommended Movies`, `Web Series`, `Bollywood`, `Hollywood`, `South Indian`, `Hindi Dubbed`, `Action`, `Thriller`, `Science Fiction`, `Horror`, `Romantic`, `Comedy`, `Recently Added`, `Most Watched`).
- **Authentication**: Real Google Sign-In (`signInWithPopup`) plus Email/Password login, registration, password reset, and email verification.
- **Authorized Video Streaming**: Secure 16:9 player supporting validated HTTPS HTML5 direct streams and approved iframe embeds against an admin-configurable domain allowlist (`platformSettings/main.approvedEmbedDomains`).
- **Download Manager**: Authorized direct-media downloads with progress percentage, live speed, ETA, concurrency limits, Wi-Fi-only preference, pause/cancel/retry/delete controls, and Firestore history sync.
- **Web Series & Episodes**: Season tabs, episode lists, Prev/Next episode navigation, and watch progress resume.
- **Search & Discovery**: Search across titles, actors, directors, genres, and languages with recent searches and multi-filter controls.
- **User Dashboard**: Private profile editing, email verification banner, My List, Watch History, Continue Watching, and Notifications.
- **Protected Admin Studio (`/admin`)**: Real Firestore CRUD for movies, series, seasons, episodes, categories, banners, user moderation, announcements, approved embed domains, live view analytics, immutable audit logs, and one-click starter catalog seeding.

## Firebase Setup Notes
1. **Provisioned Project**: Configured in `firebase-applet-config.json` with explicit `firestoreDatabaseId`.
2. **Email/Password Sign-In**: Google Sign-In is enabled automatically. To enable Email/Password registration and login, open the Firebase Console → **Authentication → Sign-in method → Email/Password → Enable**.
3. **Admin Access**: Verified email `rkmaan121@gmail.com` is bootstrapped as an initial administrator in `firestore.rules`. Additional admins can be added by creating a document at `admins/{uid}` in the Firestore Console (client SDKs cannot write to `admins/`).
4. **Security Rules**: Review and harden `firestore.rules` and `storage.rules` before broad public launch.
5. **Android App Parity**: The same Firestore collections (`users`, `movies`, `series`, `seasons`, `episodes`, `categories`, `banners`, `watchHistory`, `watchProgress`, `myList`, `notifications`, `downloadLogs`, `platformSettings`) can be consumed directly by a native Kotlin Android application using Firebase Android SDK and WorkManager for native background downloads.

## Creator
made by ❤️ Maan Agam
