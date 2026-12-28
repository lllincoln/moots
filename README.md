# moots

See who doesn't follow you back on Instagram: https://moots.labs.lincolnmaxwell.com

![The home page, a step of the guide and the example list](screenshot.png)

Download your followers and following from Instagram, drop the zip on the page, get the list. No login, and the zip never leaves your browser.

## Running it

Needs [Bun](https://bun.sh).

```
bun install
bun run dev
```

`bun run build` outputs to `dist/`. Tests are `bun run test` and `bun run e2e` (Chromium and Firefox), and need `bsdtar`.

Hosting your own copy? Change `url` and `analytics` in `src/site.ts`.

## Zip not working?

Open an issue with the error and the file names inside. Don't attach the zip, it has other people's usernames in it.

## License

MIT. Not affiliated with Instagram or Meta.
