# Sharing, running remotely, and embedding

## The three codes
| Code | Who gets it | Unlocks |
|---|---|---|
| Screen code (or friendly name) | Audience | `/play/<code>` — read-only board |
| Host code | Whoever runs the game | `/host/<code>` — controls, from any computer |
| Edit code | The creator | `/edit/<code>` — questions, settings, images; can also host |

Codes are 12 characters (shown as `ABCD-EFGH-JKMN`). Host and edit codes are shown once at creation, are
remembered in that browser, and are stored only as hashes. An editor can make a replacement host code.
A friendly name (e.g. `siena-trivia`) works in every address: `/play/`, `/screen/`, `/embed/`, `/host/` and
`/edit/`. **It therefore gives full control of the game to anyone who knows it** (a deliberate choice for small,
private use). Only deleting the game and replacing the host code still require the real edit code.
Don't share a friendly name with people you wouldn't trust to run the game.

## Deploy
1. Create a Vercel project from this repo and set `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`,
   `SUPABASE_SERVICE_ROLE_KEY`, and `NEXT_PUBLIC_SITE_URL` (the production URL).
2. Database: follow `supabase/siena/README.md` (already applied to the shared project).
3. Embedding needs HTTPS, which Vercel provides.

## Embedding in slides
Use the **embed link**: `https://<your-site>/embed/<screen code or friendly name>`.
It is a full-bleed 16:9 screen that updates live. It is built for a 16:9 frame.

* **PowerPoint:** use a web-viewer add-in (Insert → Get Add-ins → search “Web Viewer” or “LiveWeb”) and paste the embed link.
* **Google Slides:** Slides has no built-in live web embed. Options: an embed add-on from Google Workspace Marketplace, or put the
  link (and a QR code) on a slide and open it in a second window/tab on the presenter's screen.
* The host runs the game from `/host/<host code>` on any computer; the embedded screen follows.

> Not yet verified in real Slides/PowerPoint: those are third-party add-ins that differ by version. Test with your own
> deck before an event, and keep the plain link as a fallback.
