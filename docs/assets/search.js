const form = document.querySelector("#article-search-form");
const input = document.querySelector("#search-query");
const status = document.querySelector("#search-status");
const posts = Array.from(document.querySelectorAll(".home .post-list > li"), (row) => {
  const link = row.querySelector(".post-link");
  return { row, url: link.getAttribute("href"), title: link.textContent.trim() };
});

input.value = new URLSearchParams(window.location.search).get("q") ?? "";

let searchIndex;

function normalize(text) {
  return text.normalize("NFKC").toLowerCase();
}

async function loadIndex() {
  const response = await fetch(form.dataset.indexUrl);
  if (!response.ok) throw new Error("Could not load the search index");

  const categories = await response.json();
  return posts.map(({ row, url, title }) => ({
    row,
    text: normalize([title, ...(categories[url] ?? [])].join(" ")),
  }));
}

async function renderResults() {
  const query = input.value.trim();
  if (!query) {
    for (const { row } of posts) row.hidden = false;
    status.textContent = "";
    return;
  }

  try {
    if (!searchIndex) {
      status.textContent = "正在加载文章索引…";
      searchIndex = loadIndex();
    }

    const index = await searchIndex;
    if (query !== input.value.trim()) return;

    const terms = normalize(query).split(/\s+/u);
    let count = 0;
    for (const { row, text } of index) {
      const matches = terms.every((term) => text.includes(term));
      row.hidden = !matches;
      if (matches) count += 1;
    }

    status.textContent = count > 0
      ? `找到 ${count} 篇文章`
      : "没有找到匹配的文章。";
  } catch {
    searchIndex = undefined;
    if (query === input.value.trim()) {
      status.textContent = "暂时无法加载文章索引，请再次搜索。";
    }
  }
}

form.addEventListener("submit", (event) => {
  event.preventDefault();
  const url = new URL(window.location.href);
  const query = input.value.trim();

  if (query) {
    url.searchParams.set("q", query);
  } else {
    url.searchParams.delete("q");
  }

  window.history.replaceState(null, "", url);
  renderResults();
});

input.addEventListener("input", (event) => {
  if (!event.isComposing) renderResults();
});
input.addEventListener("compositionend", renderResults);

form.hidden = posts.length === 0;
renderResults();
