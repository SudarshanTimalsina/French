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
