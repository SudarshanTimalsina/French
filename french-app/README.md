# French Practice

This folder is the static study app. The original website and deployment are separate. Open it locally from the repository root with `python3 -m http.server 8000`, then visit `http://localhost:8000/french-app/`. Use this folder as the document root for a standalone guest deployment.

## Learner experience

- **Dashboard:** resume the course, open any TCF skill, and see progress only for activities you’ve started.
- **Learn French:** 210 guided days. Open or mark each task, pick any level and day, or resume. Opening a link does not verify that a video or external quiz was completed. External links and video availability can change.
- **Practice for TCF:** a 90-day plan with alternating reading and listening on applicable days, plus writing, speaking, and review.
- **Reading and Listening:** full tests, practice by level, question banks and timed tests. Practice scores and NCLC estimates are not official. Numbered Listening plays recordings automatically from `Lis_Audio/` next to `TCF_Listening.html` (for example, `Lis_Audio/listening_test1_q01.mp3`). Preserve filenames and extensions; the source branch does not bundle the recordings. Some pictures are unavailable.
- **Writing and Speaking:** original prompts and worked samples by task. Speaking can record and play back on browsers with microphone access; recordings remain local.
- **French Tenses:** reference material, conjugation, choose-the-tense practice, speaking prompts and quick drills.
- **TCF Exam Lab:** timed original writing and speaking mocks and one-play listening drills. The original listening audio in this lab works without an imported archive.

## Progress and deployment

The guest app stores progress in the current browser. Account and backup controls are not part of the practice screens. See [Firebase setup](../french-auth/FIREBASE_SETUP.md) for building a separate Google sign-in and cloud-progress version. This static source does not include Firebase project configuration.

Before inviting learners, verify sign-in and private progress with two accounts and test on the final hostname and on a phone. If moving users from another host, offer a one-time progress export before switching. Keep hosted content limited to material with clear redistribution rights. Do not commit imported listening archives, personal backups, user recordings, or private keys.
