const tabs = document.getElementById("tabs");
const main = document.getElementById("main");

function showEmpty(text) {
  main.innerHTML = "";
  const p = document.createElement("p");
  p.className = "empty";
  p.textContent = text;
  main.appendChild(p);
}

function renderItems(data) {
  const items = Array.isArray(data.items) ? data.items : [];
  if (!items.length) {
    showEmpty("这一栏还没有内容。");
    return;
  }
  main.innerHTML = "";
  for (const item of items) {
    const article = document.createElement("article");
    article.className = "item";
    if (item.title) {
      const h = document.createElement("h2");
      h.textContent = item.title;
      article.appendChild(h);
    }
    const p = document.createElement("p");
    p.textContent = item.body || "";
    article.appendChild(p);
    main.appendChild(article);
  }
}

async function loadSection(section) {
  for (const button of tabs.querySelectorAll("button")) {
    button.setAttribute("aria-current", button.dataset.id === section.id ? "true" : "false");
  }
  try {
    const res = await fetch(section.file, { cache: "no-store" });
    if (!res.ok) throw new Error("missing");
    renderItems(await res.json());
  } catch (err) {
    showEmpty("这一栏的内容文件还读不到。");
  }
}

async function boot() {
  const res = await fetch("content/site.json", { cache: "no-store" });
  const site = await res.json();
  document.getElementById("title").textContent = site.title || "ICCI 复习";
  document.getElementById("subtitle").textContent = site.subtitle || "";
  document.title = site.title || "ICCI 复习";
  const sections = site.sections || [];
  tabs.innerHTML = "";
  for (const section of sections) {
    const button = document.createElement("button");
    button.type = "button";
    button.dataset.id = section.id;
    button.textContent = section.name;
    button.addEventListener("click", () => {
      history.replaceState(null, "", "#" + section.id);
      loadSection(section);
    });
    tabs.appendChild(button);
  }
  const wanted = location.hash.replace("#", "");
  const first = sections.find((s) => s.id === wanted) || sections[0];
  if (first) loadSection(first);
  else showEmpty("还没有栏目。");
}

boot().catch(() => showEmpty("站点目录还读不到。"));
