# moots

See who doesn't follow you back on Instagram: https://moots.labs.lincolnmaxwell.com

![The home page, a step of the guide and the example list](screenshot.png)

You download your followers and following from Instagram (the site walks you through it), drop the zip on the page, and it compares the two lists. You don't log in, and it can't unfollow anyone for you.

It started out as a browser extension that scanned your followers on Instagram itself. That was slow, and Instagram doesn't allow it, so now it just reads the export.

The zip gets opened in your browser and never uploaded. Nothing is saved either, so if you reload the page you have to add it again. The site does use Cloudflare Web Analytics to count visits and see which step people give up on.

## Running it

You need [Bun](https://bun.sh).

```
bun install
bun run dev
```

`bun run build` puts the site in `dist/`. `bun run test` is quick. `bun run e2e` clicks through the whole site in Chromium and Firefox, and takes about a minute. Both need `bsdtar` to make sample zips. If your browsers aren't in `/usr/bin`, set `CHROME` and `FIREFOX`.

If you host your own copy, change `url` and `analytics` in `src/site.ts` first, or your visits end up in my stats.

## When Instagram changes something

It will. They already moved the usernames in `following.json` once in 2026.

If your zip doesn't work, open an issue with the error you got and the names of the files inside. Please don't attach the zip, it has other people's usernames in it.

The parsing is in `src/lists.ts`. The guide is in `src/App.tsx` (the text), `src/beats.ts` (what the animation does) and `src/Film.tsx` (the fake Instagram screens).

## License

MIT. Not affiliated with Instagram or Meta.
