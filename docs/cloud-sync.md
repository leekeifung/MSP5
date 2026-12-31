# Turning on cross-device sync

Until these steps are done, records stay in each browser. They upload on the first sign-in.

1. In https://console.firebase.google.com create a project (the free Spark plan is enough).
2. Build > Authentication > Sign-in method: enable **Email/Password**.
3. Authentication > Users > Add user: create one family account. Copy its **User UID**.
4. Build > Firestore Database > Create database (region `asia-east2`, production mode).
5. Firestore > Rules: paste `firestore.rules` from this repo, put the UID in (both places), and Publish.
6. Project settings > Your apps > Web: copy `apiKey`, `authDomain`, `projectId`, `appId`
   into `js/config.js`.
7. Commit, push, then open `app/dashboard.html` on each device and sign in once.

Never put the account password in the repository.

## Where records come from

| Page | How |
| --- | --- |
| 紫煙斗, 文房四寶, 參觀白金漢宮, 北京故宮, 人文, J.5 Dictation (old page and `app/dictation.html`) | `js/bridge.js` reads the page's saved records, including older ones |
| View of Hong Kong, Housework Heroes, Farmer Lam, 金句, Speed | `window.MSP5` calls when an answer is checked |
| Chinese units (`app/chinese-dictation.html`) | `window.MSP5` calls from the shared engine |
| All of the above | the 🤔 不認識 side tab |

Pages linked from the MSP4 site are not tracked.

## Tests

    node --test tests/*.test.mjs
