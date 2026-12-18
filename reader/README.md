# BowSistersArchive

Public reading site for stories shared from the Bow Sisters Archive. It lives in this folder so the rest of the repo is untouched.

- `public/index.html`: the site (story list, chapters, comics, gallery, reactions and comments)
- `public/content/stories.json`: the shared stories, copied over from the archive
- `public/content/img/`: comic pages and images
- `api/talk.js`: comments and reactions, saved in Vercel Blob

Readers don't need an account. The author signs in at `#author` with the `ADMIN_KEY` environment variable to delete comments.
