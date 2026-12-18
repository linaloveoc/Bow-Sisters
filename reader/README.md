# BowSistersArchive

Public reading site for the Bow Sisters Archive. It lives in this folder so the rest of the repo is untouched.

## Connected to the original site
Every deploy runs `build.mjs`, which reads the original page in the folder above (`../index.html`) and every image next to it, then builds the new site's sections and art from them. So anything added to the original page or its images shows up here automatically on the next push:

- Sections, text, chips, family trees and galleries come straight from `../index.html`.
- Every image file in the repo (top level, `assets/`, `assets/images/` or `images/`) gets a web-sized copy. Images the page doesn't show yet appear under **More art**, grouped by file name (`lina-…`, `sumire-…`, `katsulina-…`).

## Other parts
- `public/index.html`: the site (story list, chapters, comics, reactions and comments)
- `public/content/archive.json` and `public/content/oc/`: anime, OC profiles and art, and the timeline, copied from the Claude archive
- `public/content/stories.json`: stories shared from the archive
- `api/talk.js`: comments and reactions, saved in Vercel Blob

Readers don't need an account. The author signs in at `#author` with the `ADMIN_KEY` environment variable to delete comments.
