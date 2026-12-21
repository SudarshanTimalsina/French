# French Practice
Standalone static copy of the main study pages. The original site and deployment workflow are unchanged.

To check it locally from the repository root, run `python3 -m http.server 8000` and open `http://localhost:8000/french-app/`. For a future separate static deployment, use this directory as the document root.

## What is included
- The dashboard, TCF reading and listening, the three conjugation activities, TCF cycles, vocabulary and speaking, shadowing, and study links.
- The reading dashboard's light palette, shared site navigation, and matching typography.
- Existing quiz behaviour, browser-local progress, and backup import/export. The database integration, Google sign-in, and remote backups are not part of this pass. There is no client-side password gate in this copy.
- The original question data and local JavaScript used by the included pages.

## Dependencies
- The listening player expects the recordings named in `lisdata.json` under `Lis_Audio/`. That directory isn't in the source repository, and no recordings were added in this pass.
- Vocabulary and speaking retain the original SheetDB feeds. Check live availability and sharing before launch.
- Archived academy exports and personal tracker links remain in the original project and weren't republished in this copy. Existing progress on a different domain can be brought over with the import function.

## Student dashboard and guided study
The dashboard reads reading/listening practice and course progress from this browser. Guided study has 210 days with three student-only tasks per day, in the sequence of the seven numbered academy modules. It keeps usable public lesson links and adds independent practice tasks where a day needs one. A day unlocks after its three tasks are opened or marked done; this measures opening, not verified completion of videos or external quizzes. YouTube is loaded only after choosing to watch and has a new-tab fallback. Other external study links open in a new tab. Teacher submissions, class links, private documents, and messaging links are not part of the study plan. Individual linked videos and exercises may change availability.

The standalone writing page is a placeholder. Grammar links to the site's existing exercises until the dedicated grammar material is ready.

Practice for TCF is a separate 90-day study plan built from the three original TCF cycles. It keeps public lesson links, routes gated quizzes to the built-in Reading and Listening activities, supplies student-only speaking and writing practice, and keeps separate browser progress. Optional study links do not gate advancing. The original exported TCF source data is not part of the student build.
