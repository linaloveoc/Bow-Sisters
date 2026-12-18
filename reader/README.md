# BowSistersArchive

Public reading site for the Bow Sisters Archive. It lives in this folder so the rest of the repo is untouched.

## Where the content comes from
- **The Claude archive** (main place to edit): anime, OCs, timeline and every canon story and AU, with chapters, comic pages and galleries. Every save there sends the archive to GitHub through the author's GitHub connector, as attached files that GitHub stores as base64 text: `archive-in/archive.txt` (the whole archive, turned into `public/content/archive.json` by `build.mjs`) and, when there are new pictures, `media-in/<seed>.txt` (turned into `public/content/media/<id>.jpg` and thumbnails). Vercel then redeploys. Each push gets a new `seed` value, and once it deploys it replaces edits made on the website since then. Commits that only add pictures skip the build; the archive commit right after builds (`ignoreCommand` in `vercel.json`).
- **Story order and the NSFW section** come from the Claude archive on each sync; for stories never ordered there, the order set on the website is kept.
- **NSFW stories** need readers to confirm they are 18+ (a date-of-birth check kept in their browser). Share links (`#share-<id>`) keep readers on that one story.
- **The website's author mode**: signing in at `#author` with the `ADMIN_KEY` environment variable shows edit buttons on every page. Edits are saved to Vercel Blob (`api/archive.js`, images through `api/img.js`).
- **Character guide**: edited in the Claude archive and copied in each sync (`guide` in `archive.json`). Until the first sync with a guide, `build.mjs` builds it from the original Bow-Sisters page (`../index.html`) instead.

## Other parts
- `api/talk.js`: comments and reactions, saved in Vercel Blob.
