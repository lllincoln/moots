import { hydrate, render } from "preact";
import "./styles.css";
import { App, inApp, route } from "./App.tsx";
import { stillness } from "./bits.tsx";
import { between } from "./site.ts";

// Browsers look the tab icon up again when the address changes, so it needs its full address.
for (const icon of document.querySelectorAll<HTMLLinkElement>('link[rel~="icon"]')) icon.href = icon.href;

const root = document.getElementById("app")!, start = route();
// Lists aren't saved, so after a reload there is none. This runs before the visit counter, which would count it as a list.
if (start.page === "list") history.replaceState(null, "", between(start, { page: "upload", step: 0 }));
// The page arrives already drawn. Take it over as is, unless this visitor should see something else than what was drawn.
if (root.firstChild && !stillness() && !inApp()) hydrate(<App start={start} />, root);
else { root.replaceChildren(); render(<App start={start} />, root); }
