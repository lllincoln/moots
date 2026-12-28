/** `bun run build` makes dist/, a folder of static files any host can serve. `bun run dev` rebuilds on every page load. */
import { cp, rm } from "node:fs/promises";
import { h } from "preact";
import { renderToString } from "preact-render-to-string";
import { App, pageTitle, STEPS } from "./src/App.tsx";
import { Pair } from "./src/bits.tsx";
import { folder, PAGES, SITE, up, type Page } from "./src/site.ts";

const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;");
/** The browser refuses every connection except the visit counter's. The pre-drawn pages need style attributes. */
const csp = (counted: boolean) => `default-src 'none'; script-src 'self'${counted ? " https://static.cloudflareinsights.com" : ""}; style-src 'self'; style-src-attr 'unsafe-inline'; font-src 'self'; img-src 'self'; connect-src ${counted ? "https://cloudflareinsights.com" : "'none'"}; form-action 'none'; base-uri 'none'`;

/** Every page is drawn ahead of time, so it shows up at once and search engines can read it without running anything. */
export async function build(out = "dist", { url = SITE.url, analytics = SITE.analytics } = {}) {
  await rm(out, { recursive: true, force: true });
  const res = await Bun.build({
    entrypoints: ["src/main.tsx"], outdir: out, target: "browser", minify: true, naming: "[name]-[hash].[ext]",
    external: ["*.woff2"], define: { "process.env.NODE_ENV": '"production"' },
  });
  if (!res.success) throw new AggregateError(res.logs, "build failed");
  const file = (ext: string) => res.outputs.find((o) => o.path.endsWith(ext))!.path.split("/").pop()!;
  const abs = url.replace(/\/+$/, ""), address = (p: Page) => `${abs}/${PAGES[p].path && PAGES[p].path + "/"}`;
  if (abs && !/^https?:\/\/[^/]+/.test(abs)) throw new Error("SITE.url in src/site.ts must start with https://");

  const html = (o: { root: string; title: string; head: string; body: string; script?: boolean }) => `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta http-equiv="Content-Security-Policy" content="${csp(!!analytics && o.script !== false)}">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<meta name="referrer" content="strict-origin">
<title>${esc(o.title)}</title>
${o.head}
<meta name="theme-color" content="#F1F4FB" media="(prefers-color-scheme: light)">
<meta name="theme-color" content="#12141F" media="(prefers-color-scheme: dark)">
<link rel="icon" href="${o.root}icon.svg" type="image/svg+xml">
<link rel="apple-touch-icon" href="${o.root}icon-128.png">
<link rel="preload" href="${o.root}gabarito.woff2" as="font" type="font/woff2" crossorigin>
<link rel="stylesheet" href="${o.root}${file(".css")}">
</head>
<body>
<div id="app">${o.body}</div>${o.script === false ? "" : `
<noscript><p>${esc(SITE.name)} reads your file right here in the browser, so it needs JavaScript.</p></noscript>
<script type="module" src="${o.root}${file(".js")}"></script>${analytics && `
<!-- Cloudflare Web Analytics --><script type="module" src="https://static.cloudflareinsights.com/beacon.min.js" data-cf-beacon='{"token": "${esc(analytics)}"}'></script><!-- End Cloudflare Web Analytics -->`}`}
</body>
</html>
`;
  const routes = (Object.keys(PAGES) as Page[]).flatMap((page) => (page === "how" ? STEPS : [0]).map((_, step) => ({ page, step })));
  for (const at of routes) {
    const p = PAGES[at.page], home = at.page === "home", head = [`<meta name="description" content="${esc(p.description)}">`];
    if (!p.index || at.step) head.push(`<meta name="robots" content="noindex">`);
    else {
      head.push(`<meta property="og:site_name" content="${esc(SITE.name)}">`, `<meta property="og:type" content="website">`,
        `<meta property="og:title" content="${esc(home ? SITE.title : p.title)}">`, `<meta property="og:description" content="${esc(p.description)}">`);
      if (abs) head.push(`<link rel="canonical" href="${esc(address(at.page))}">`, `<meta property="og:url" content="${esc(address(at.page))}">`,
        `<meta property="og:image" content="${esc(abs)}/share.png">`, `<meta property="og:image:width" content="1200">`, `<meta property="og:image:height" content="630">`,
        `<meta property="og:image:alt" content="${esc(SITE.title)}">`, `<meta name="twitter:card" content="summary_large_image">`);
      // The site's name in search results, and what it is. No rating: there are no reviews, and making them up gets sites penalized.
      if (abs && home) head.push(`<script type="application/ld+json">${JSON.stringify({ "@context": "https://schema.org", "@graph": [
        { "@type": "WebSite", name: SITE.name, url: address("home") },
        { "@type": "WebApplication", name: SITE.name, url: address("home"), description: p.description, applicationCategory: "UtilitiesApplication", operatingSystem: "Any", offers: { "@type": "Offer", price: 0, priceCurrency: "USD" } },
      ] }).replace(/</g, "\\u003c")}</script>`);
    }
    // The example is left to the browser: it shows dates in the visitor's language.
    await Bun.write(`${out}/${folder(at)}index.html`, html({ root: up(at), title: pageTitle(at), head: head.join("\n"), body: at.page === "example" ? "" : renderToString(h(App, { start: at })) }));
  }
  // Hosts show this for any address that doesn't exist, at any depth, so its links start from the top.
  const top = abs ? new URL(abs + "/").pathname : "/";
  await Bun.write(`${out}/404.html`, html({ root: top, title: `Page not found | ${SITE.name}`, head: `<meta name="robots" content="noindex">`, script: false,
    body: renderToString(h("main", { class: "empty" }, h(Pair, { mood: "sleep" }), h("h1", null, "Nothing here"), h("a", { class: "btn big", href: top }, "Go to the home page"))) }));
  await Bun.write(`${out}/robots.txt`, `User-agent: *\nAllow: /\n${abs ? `\nSitemap: ${abs}/sitemap.xml\n` : ""}`);
  if (abs) await Bun.write(`${out}/sitemap.xml`, `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${(Object.keys(PAGES) as Page[]).filter((p) => PAGES[p].index).map((p) => `  <url><loc>${esc(address(p))}</loc></url>`).join("\n")}\n</urlset>\n`);
  await cp("static", out, { recursive: true });
  await cp("node_modules/@fontsource-variable/gabarito/files/gabarito-latin-wght-normal.woff2", `${out}/gabarito.woff2`);
  await cp("node_modules/@fontsource-variable/gabarito/LICENSE", `${out}/gabarito-license.txt`);
  return res.outputs;
}

/** What a static host does: folders open their index.html, anything unknown gets the 404 page. */
export async function answer(dir: string, req: Request) {
  const { pathname } = new URL(req.url), f = Bun.file(`${dir}${pathname.endsWith("/") ? pathname + "index.html" : pathname}`);
  if (await f.exists()) return new Response(f);
  if (await Bun.file(`${dir}${pathname}/index.html`).exists()) return Response.redirect(pathname + "/", 301);
  return new Response(Bun.file(`${dir}/404.html`), { status: 404 });
}

if (import.meta.main) {
  if (process.argv.includes("--serve")) {
    const server = Bun.serve({ port: Number(process.env.PORT ?? 3000), async fetch(req) {
      // A fresh process each time, so pages are always drawn from the latest code.
      if (new URL(req.url).pathname.endsWith("/")) { const r = await Bun.$`bun run build.ts --dev`.quiet().nothrow(); if (r.exitCode) return new Response(r.stderr.toString(), { status: 500 }); }
      return answer("dist", req);
    } });
    console.log(`${server.url}`);
  } else {
    // Visits to a local copy shouldn't be counted.
    for (const o of await build("dist", process.argv.includes("--dev") ? { analytics: "" } : {})) console.log(`${o.path.split("/").pop()}  ${(o.size / 1024).toFixed(1)} KB`);
    if (!SITE.url) console.warn("\nBefore going online: set url in src/site.ts. Without it there's no sitemap, no preferred address for search engines and no picture in link previews.");
  }
}
