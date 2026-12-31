// Live documentation components for the texgen book.
//
// Everything is rendered by the real TypeScript engine in the browser:
//  - .texgen-playground  editable JSON5 + side-by-side preview
//  - .texgen-gallery     built-in galleries (shapes, fills, borders, ...)
//  - .texgen-examples    2070-idea vault browser
//
// Bundled to docs/src/playground.js by web/tools/build_docs_playground.mjs.

import { make } from "./dom";
import { highlightCodeBlocks } from "./highlight";
import { mountPlayground } from "./playground-ui";
import { mountGallery } from "./galleries";
import { mountExamples } from "./examples";

function boot() {
  highlightCodeBlocks();
  for (const node of document.querySelectorAll<HTMLElement>(".texgen-playground")) {
    if (node.dataset.mounted) continue;
    node.dataset.mounted = "1";
    try {
      mountPlayground(node);
    } catch (error) {
      node.append(make("pre", "tg-error", `playground failed: ${(error as Error).message}`));
    }
  }
  for (const node of document.querySelectorAll<HTMLElement>(".texgen-examples")) {
    if (node.dataset.mounted) continue;
    node.dataset.mounted = "1";
    try {
      mountExamples(node);
    } catch (error) {
      node.append(make("pre", "tg-error", `examples failed: ${(error as Error).message}`));
    }
  }
  for (const node of document.querySelectorAll<HTMLElement>(".texgen-gallery")) {
    if (node.dataset.mounted) continue;
    node.dataset.mounted = "1";
    try {
      mountGallery(node);
    } catch (error) {
      node.append(make("pre", "tg-error", `gallery failed: ${(error as Error).message}`));
    }
  }
}

if (document.readyState === "loading") {
  document.addEventListener("DOMContentLoaded", boot);
} else {
  boot();
}
window.addEventListener("load", highlightCodeBlocks);
setTimeout(highlightCodeBlocks, 50);