// The "2130 ideas" vault browser rendered on the examples chapter.

import { parseManifest } from "../engine/index";
import {
  make, hasSeeds, randomizeSeeds, makeRandomButton, paintIdeaCard,
} from "./dom";
import { IDEAS, IDEA_BY_ID, ALL_THEMES } from "./ideas/vault";
import { mountPlayground } from "./playground-ui";

export function mountExamples(root: HTMLElement) {
  root.classList.add("tg-examples");
  root.innerHTML = "";

  const header = make("div", "tg-exhead");
  const count = make("b", "", `${IDEAS.length} ideas`);
  const search = make<HTMLInputElement>("input", "tg-search");
  search.placeholder = `search ${IDEAS.length} ideas…`;
  search.spellcheck = false;
  const themeSelect = make<HTMLSelectElement>("select", "tg-select");
  themeSelect.append(make("option", "", "all themes"));
  const d1Group = document.createElement("optgroup");
  d1Group.label = "Rock";
  const d2Group = document.createElement("optgroup");
  d2Group.label = "Metal";
  const otherGroup = document.createElement("optgroup");
  otherGroup.label = "Other themes";
  const lqGroup = document.createElement("optgroup");
  lqGroup.label = "LQ";
  const jungleGroup = document.createElement("optgroup");
  jungleGroup.label = "Jungle Rock";
  for (const theme of ALL_THEMES) {
    const option = make<HTMLOptionElement>("option", "", theme.name);
    option.value = theme.name;
    (theme.name.startsWith("rock ") ? d1Group
      : theme.name.startsWith("metal ") ? d2Group
      : theme.name === "Jungle Rock" ? jungleGroup
      : otherGroup).append(option);
  }
  // Example themes come from manifest-based builders, not ALL_THEMES
  for (const name of [...new Set(IDEAS.filter(i => i.theme.startsWith("Example ")).map(i => i.theme))]) {
    const option = make<HTMLOptionElement>("option", "", name);
    option.value = name;
    lqGroup.append(option);
  }
  themeSelect.append(d1Group, d2Group, lqGroup, jungleGroup, otherGroup);
  header.append(count, search, themeSelect);

  const grid = make("div", "tg-ideas");
  root.append(header, grid);

  let query = "";
  let theme = "";
  const observer = new IntersectionObserver(entries => {
    for (const entry of entries) {
      if (!entry.isIntersecting) continue;
      const card = entry.target as HTMLElement;
      observer.unobserve(card);
      const idea = IDEA_BY_ID.get(Number(card.dataset.idea));
      const canvas = card.querySelector("canvas") as HTMLCanvasElement;
      if (!idea || !canvas) continue;
      try {
        paintIdeaCard(idea, card, canvas);
      } catch (error) {
        card.classList.add("tg-idea-bad");
      }
    }
  }, { rootMargin: "300px" });

  function refresh() {
    const shown = IDEAS.filter(idea =>
      (!theme || idea.theme === theme)
      && (!query || `${idea.name} ${idea.theme} ${idea.description}`
        .toLowerCase().includes(query)));
    count.textContent = `${shown.length} ideas`;
    for (const old of [...grid.querySelectorAll<HTMLElement>(".tg-idea")]) {
      (old as any).__tgStopHover?.();
    }
    grid.innerHTML = "";
    for (const idea of shown) {
      const card = make<HTMLButtonElement>("button", "tg-idea");
      card.dataset.idea = String(idea.id);
      const canvas = make<HTMLCanvasElement>("canvas", "tg-idea-canvas");
      const meta = make("span", "tg-idea-meta");
      meta.append(make("b", "", idea.name), make("small", "", idea.theme),
                  make("em", "", idea.description));
      if (hasSeeds(idea.manifest)) {
        meta.append(makeRandomButton(() => {
          try {
            const manifest = parseManifest(idea.source);
            idea.manifest = randomizeSeeds(manifest);
            idea.source = JSON.stringify(idea.manifest, null, 2);
            paintIdeaCard(idea, card, canvas);
          } catch { /* keep the old card */ }
        }));
      }
      card.append(canvas, meta);
      card.addEventListener("click", () => {
        (card as any).__tgStopHover?.();
        openIdea(idea);
      });
      grid.append(card);
      observer.observe(card);
    }
  }

  search.addEventListener("input", () => {
    query = search.value.trim().toLowerCase();
    refresh();
    root.scrollIntoView({ block: "start" });
  });
  themeSelect.addEventListener("change", () => {
    theme = themeSelect.value === "all themes" ? "" : themeSelect.value;
    refresh();
    root.scrollIntoView({ block: "start" });
  });

  refresh();

  function openIdea(idea: any) {
    const modal = make("div", "tg-modal");
    const panel = make("div", "tg-modal-panel");
    const backdrop = make("div", "tg-modal-backdrop");
    const bar = make("div", "tg-modal-bar");
    bar.append(make("b", "", idea.name),
               make("span", "", idea.theme + " · " + idea.description));
    const close = make("button", "tg-btn", "✕ close");
    bar.append(make("span", "tg-modal-hint", "esc to close"), close);
    const holder = make("div", "texgen-playground tg-modal-playground");
    const source = make<HTMLScriptElement>("script");
    source.type = "text/plain";
    source.className = "texgen-source";
    source.textContent = idea.source;
    holder.append(source);
    panel.append(bar, holder);
    modal.append(backdrop, panel);
    document.body.append(modal);
    document.body.classList.add("tg-modal-open");
    mountPlayground(holder);

    const dismiss = () => {
      modal.remove();
      document.body.classList.remove("tg-modal-open");
      document.removeEventListener("keydown", onKey);
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape" && !document.querySelector(".texgen-playground.tg-max")) dismiss();
    };
    close.addEventListener("click", dismiss);
    document.addEventListener("keydown", onKey);
  }
}
