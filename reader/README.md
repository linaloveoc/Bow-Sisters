# BowSistersArchive

Public reading site for the Bow Sisters Archive. It lives in this folder so the rest of the repo is untouched.

## Where the content comes from
- **The Claude archive** (main place to edit): anime, OCs, timeline and every canon story and AU, with chapters, comic pages and galleries. An hourly scheduled Claude task reads the archive and runs `tools/archive-sync.mjs` (writes `public/content/archive.json` when something changed, with a new `seed`) and `tools/add-images.mjs` (new pictures into `public/content/media/`), then commits; Vercel redeploys. Each new `seed` replaces edits made on the website since then. (The archive page can't push to GitHub itself: connector approvals refuse sends that large.)
- **Stories inside a universe** (`arcs` on each story; `arcId` and `kind` = text, comic or image on each chapter) are copied from the archive and shown as Chapters, Comics and Images tabs.
- **Collections**: an arc with `coll` holds several stories (arcs whose `parent` is its id), shown under a Stories tab. `links` on a story lists comics attached to it that also stay in their own place.
- **Gallery tab** on each anime: photos uploaded to the archive's Gallery tab (`photos` on each anime), character art and story images. NSFW stories are left out.
- **Story order and the NSFW section** come from the Claude archive on each sync; for stories never ordered there, the order set on the website is kept.
- **NSFW stories** need readers to confirm they are 18+ (a date-of-birth check kept in their browser). Share links (`#share-<id>`) keep readers on that one universe, or on one story inside it when the id is an arc's.
- **Locks**: a universe, story or chapter locked in the Claude archive shows a "locked" notice here. `tools/archive-sync.mjs` leaves its text and pictures out of `archive.json` and `media/`, since this repo and `public/` can be read by anyone, and writes them encrypted to `public/content/locked/`. A private link from the archive (`#share-<id>.<key>`) carries the key, and the reader's browser decrypts them. Lock and unlock only in the archive.
- **The website's author mode**: signing in at `#author` with the `ADMIN_KEY` environment variable shows edit buttons on every page. Edits are saved to Vercel Blob (`api/archive.js`, images through `api/img.js`).
- **Character guide**: edited in the Claude archive and copied in each sync (`guide` in `archive.json`). Until the first sync with a guide, `build.mjs` builds it from the original Bow-Sisters page (`../index.html`) instead.

## Other parts
- **Reading styles**: opening a chapter asks how to read it (Original, Storybook, Swipe pages or Scroll) and the same choices stay at the top of every chapter, with fonts and text size. Colours follow the anime's name (`rdTheme` in `public/index.html`): red for MHA, teal for KNY, dark for anything else. Choices and page marks stay in the reader's browser.
- `api/talk.js`: comments and reactions, saved in Vercel Blob.
