/** Change the name here and it changes everywhere. Forks: `url` is the live address, `analytics` a Cloudflare Web Analytics token. Use your own or leave them empty. */
export const SITE = {
  name: "moots",
  url: "https://moots.labs.lincolnmaxwell.com",
  analytics: "d0aa1a94c8d84f0daf38c6d5f0bebb12",
  repo: "https://github.com/lllincoln/moots",
  title: "Who's not following you back?",
};

export type Page = "home" | "how" | "upload" | "list" | "example";
export interface Route { page: Page; /** Which step of the guide, from 0. */ step: number }
/** Each page is a real address with its own title. `index` decides whether search engines should list it.
 *  The visit counter only sees addresses, so every step has one, and `list` is only reached by reading a real file. */
export const PAGES: Record<Page, { path: string; title: string; description: string; index: boolean }> = {
  home: { path: "", index: true, title: `See who doesn't follow you back on Instagram, no login | ${SITE.name}`,
    description: "Find out who doesn't follow you back on Instagram. Free, no login, no app. It reads the file Instagram gives you, and that file never leaves your device." },
  how: { path: "download-instagram-followers", index: true, title: `How to download your Instagram followers list | ${SITE.name}`,
    description: "Get your followers and following lists from Instagram in seven steps, with an animation for each one. Then see who doesn't follow you back." },
  upload: { path: "upload", index: false, title: `Add your Instagram file | ${SITE.name}`, description: "Drop in the ZIP Instagram gave you to see who doesn't follow you back. It never leaves your device." },
  list: { path: "list", index: false, title: `Your list | ${SITE.name}`, description: "The people who don't follow you back." },
  example: { path: "example", index: false, title: `Example list | ${SITE.name}`, description: "What your list will look like, with a made-up account." },
};
/** "", "upload/", and for the guide "download-instagram-followers/", ".../2/", ".../3/" */
export const folder = ({ page, step }: Route) => (page === "home" ? "" : `${PAGES[page].path}/`) + (page === "how" && step ? `${step + 1}/` : "");
/** The way back to the top. Relative, so the site also works from a subfolder. */
export const up = (from: Route) => "../".repeat(folder(from).split("/").length - 1) || "./";
export const between = (from: Route, to: Route) => up(from) + folder(to);

/** Opens Instagram's own export page. Signed-out people are sent to sign in first, then land there. */
export const EXPORT_URL = "https://accountscenter.instagram.com/info_and_permissions/dyi/";
