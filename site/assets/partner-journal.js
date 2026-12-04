"use strict";

const likesEndpoint = "/api/partners/likes";
const likesFormat = new Intl.NumberFormat(document.documentElement.lang || "en-ZA");

async function requestLikes(url, options) {
  const response = await fetch(url, { cache: "no-store", ...options });
  if (!response.ok) throw new Error(String(response.status));
  return response.json();
}

function showLikeCount(element, count) {
  element.textContent = `${likesFormat.format(count)} ${count === 1 ? "like" : "likes"}`;
  element.hidden = false;
}

function setupPartnerRanking(grid) {
  const cards = Array.from(grid.querySelectorAll("[data-partner-card]"));
  let pending = false;

  async function refreshRanking() {
    if (pending) return;
    pending = true;
    try {
      const { partners } = await requestLikes(likesEndpoint);
      const counts = new Map(partners.map(({ slug, likes }) => [slug, likes]));
      const ranked = cards.map((card, index) => ({
        card, index, likes: counts.get(card.dataset.partnerCard),
      }));
      ranked.sort((a, b) => (b.likes ?? 0) - (a.likes ?? 0) || a.index - b.index);
      for (const { card, likes } of ranked) {
        if (typeof likes === "number") showLikeCount(card.querySelector("[data-journal-like-count]"), likes);
      }
      if (ranked.some(({ card }, index) => grid.children[index] !== card)) {
        const focused = document.activeElement;
        ranked.forEach(({ card }) => grid.append(card));
        if (grid.contains(focused) && document.activeElement !== focused) focused.focus({ preventScroll: true });
      }
    } catch {
      // Keep the published order on a static preview or the last successful ranking.
    } finally {
      pending = false;
    }
  }

  refreshRanking();
  window.addEventListener("focus", refreshRanking);
  window.addEventListener("pageshow", (event) => {
    if (event.persisted) refreshRanking();
  });
}

function setupArticleLikes(article) {
  const like = article.querySelector("[data-journal-like]");
  const total = article.querySelector("[data-journal-like-count]");
  const status = article.querySelector("[data-journal-like-status]");
  const url = `${likesEndpoint}/${encodeURIComponent(article.dataset.partner)}`;
  let pending = false;
  let ready = false;

  function display({ liked, likes }) {
    like.setAttribute("aria-pressed", String(liked));
    like.querySelector("span").textContent = liked ? "Liked" : "Like";
    like.hidden = false;
    showLikeCount(total, likes);
  }

  async function refresh() {
    if (pending) return;
    pending = true;
    try {
      const result = await requestLikes(url);
      ready = result.ready;
      display(result);
      status.textContent = "";
    } catch {
      status.textContent = "Likes are temporarily unavailable.";
    } finally {
      pending = false;
    }
  }

  like.addEventListener("click", async () => {
    if (pending) return;
    pending = true;
    like.setAttribute("aria-disabled", "true");
    status.textContent = "";
    try {
      if (!ready) {
        await requestLikes(url + "?prepare=1");
        ready = true;
      }
      display(await requestLikes(url, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ liked: like.getAttribute("aria-pressed") !== "true" }),
      }));
    } catch (error) {
      if (error.message === "409") ready = false;
      const message = error.message === "429" ? "Try again in a minute." :
        error.message === "409" ? "Enable cookies to like this article." : "Couldn’t update your like. Try again.";
      status.textContent = message;
    } finally {
      pending = false;
      like.removeAttribute("aria-disabled");
    }
  });

  refresh();
  window.addEventListener("focus", refresh);
  window.addEventListener("pageshow", (event) => {
    if (event.persisted) refresh();
  });
}

const ranking = document.querySelector("[data-partner-ranking]");
if (ranking) setupPartnerRanking(ranking);

const article = document.querySelector("[data-partner]");

if (article) {
  setupArticleLikes(article);

  const panel = article.querySelector(".journal-share");
  const summary = panel.querySelector("summary");
  const url = panel.querySelector("[data-journal-url]");
  const status = panel.querySelector("[data-journal-status]");
  const work = { title: article.querySelector("h1").textContent, url: url.value };
  const native = panel.querySelector("[data-journal-native]");
  const copy = panel.querySelector("[data-journal-copy]");

  native.hidden = !navigator.share;
  native.addEventListener("click", async () => {
    try {
      await navigator.share(work);
    } catch (error) {
      if (error.name !== "AbortError") status.textContent = "Choose a service or copy the link below.";
    }
  });
  copy.hidden = false;
  copy.addEventListener("click", async () => {
    try {
      await navigator.clipboard.writeText(url.value);
      status.textContent = "Link copied.";
    } catch {
      url.focus();
      url.select();
      status.textContent = "The link is selected. Copy it using your device.";
    }
  });
  panel.addEventListener("keydown", (event) => {
    if (event.key === "Escape" && panel.open) {
      panel.open = false;
      summary.focus();
    }
  });
  document.addEventListener("pointerdown", (event) => {
    if (panel.open && !panel.contains(event.target)) panel.open = false;
  });
}
