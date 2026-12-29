// KUPIFY — prikaz proizvoda u kategorijama i SEO grupama
//
// ŠTA OVAJ FAJL RADI
// - Učitava kartice matične kategorije, primenjuje filter grupe, sortiranje i paginaciju.
// - Koristi URL kartice iz JSON-a, uz postojeću putanju za starije zapise.
// - Zavisnosti: elementi listing stranice, kategorijski JSON kartica i Fetch API.
//
// CHANGELOG
// 2026-12-28
// - Flat listing čita matičnu kategoriju i URL kartica iz HTML-a, uz postojeću legacy rezervu.
// - Escaping putanje slike čuva granice atributa kartice.
// - Dokumentovane su granice čitanja kategorije, paginacije i sinhronizacije stanja.
//
// 2026-12-27
// - Lokalni pregled prihvata ravni URL pod /proizvod/.
// - Link kartice koristi url iz zapisa u kategoriji i SEO grupi.
//
(function () {
  "use strict";

  const DEFAULT_SORT = "date-desc";
  const SORT_KEYS = new Set([DEFAULT_SORT, "date-asc", "name-asc", "name-desc", "price-asc", "price-desc"]);

  // —— helpers ——
  const qs = (s, r = document) => r.querySelector(s);
  const esc = (s) => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const param = (k, d = null) => {
    const u = new URL(location.href);
    const v = u.searchParams.get(k);
    return v ?? d;
  };
  const setParams = (obj, sort) => {
    const u = new URL(location.href);
    u.searchParams.delete("sort");
    Object.entries(obj).forEach(([k, v]) => {
      if (v == null || v === "" || v === 1) u.searchParams.delete(k);
      else u.searchParams.set(k, String(v));
    });
    if (sort !== undefined) {
      const hash = new URLSearchParams(u.hash.slice(1));
      hash.set("sort", sort);
      u.hash = hash.toString();
    }
    history.pushState(Object.fromEntries(u.searchParams), "", u);
  };
  const hparam = (k, d = null) => {
    const h = (location.hash || "").replace(/^#/, "");
    const sp = new URLSearchParams(h);
    const v = sp.get(k);
    return v ?? d;
  };

  function getSortFromURL() {
    const sort = hparam("sort");
    return SORT_KEYS.has(sort) ? sort : DEFAULT_SORT;
  }

  // ADD: aria-busy helper za postojeći .products-grid (bez menjanja markupa)
  const getGrid = () => document.querySelector(".products-grid");
  const setBusy = (on) => {
    const grid = getGrid();
    if (!grid) return;
    grid.setAttribute("aria-busy", on ? "true" : "false");
  };

  // Iz putanje listing stranice čita matičnu kategoriju za izbor JSON kartica.
  function getCategoryFromPath() {
    const parts = location.pathname.split("/").filter(Boolean);
    const i = parts.indexOf("products");
    return (i !== -1 && parts[i + 1]) ? decodeURIComponent(parts[i + 1]) : null;
  }

  function formatPriceRSD(val) {
    if (val === null || val === undefined || val === "" || isNaN(val)) return "Na upit";
    const n = Math.round(Number(val));
    return n.toString().replace(/\B(?=(\d{3})+(?!\d))/g, ".") + " RSD";
  }

  // —— sorting ——
  function cmpName(a, b, dir = 1) {
    return dir * ((a.name || "").localeCompare(b.name || "", "sr", { sensitivity: "base" }));
  }
  function dateAddedKey(product) {
    const value = product.date_added_sort;
    if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return "";
    const date = new Date(value);
    return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value ? value : "";
  }
  function cmpDateAdded(a, b, dir) {
    const av = dateAddedKey(a);
    const bv = dateAddedKey(b);
    if (av === bv) return cmpName(a, b);
    if (!av) return 1;
    if (!bv) return -1;
    return dir * av.localeCompare(bv);
  }
  function priceVal(p) {
    const v = Number(p.price_rsd);
    return Number.isFinite(v) ? v : null;
  }
  function cmpPriceAsc(a, b) {
    const av = priceVal(a), bv = priceVal(b);
    if (av === null && bv === null) return 0;
    if (av === null) return 1;   // bez cene ide NA KRAJ
    if (bv === null) return -1;
    return av - bv;
  }
  function cmpPriceDesc(a, b) {
    const av = priceVal(a), bv = priceVal(b);
    if (av === null && bv === null) return 0;
    if (av === null) return 1;   // bez cene ide NA KRAJ
    if (bv === null) return -1;
    return bv - av;
  }
  function applySort(arr, sortKey) {
    const list = arr.slice();
    switch (sortKey) {
      case DEFAULT_SORT: list.sort((a, b) => cmpDateAdded(a, b, -1)); break;
      case "date-asc": list.sort((a, b) => cmpDateAdded(a, b, +1)); break;
      case "name-asc": list.sort((a, b) => cmpName(a, b, +1)); break;
      case "name-desc": list.sort((a, b) => cmpName(a, b, -1)); break;
      case "price-asc": list.sort(cmpPriceAsc); break;
      case "price-desc": list.sort(cmpPriceDesc); break;
      default: /* zadrži ulazni poredak (npr. već abecedno iz build-a) */ break;
    }
    return list;
  }

  // HTML kartice koristi lokalnu putanju iz zapisa, uz rezervu za stariji JSON.
  function buildCardHTML(p, category) {
    const name = p.name || "";
    const href = typeof p.url === "string" && /^\/(?:pages\/(?:[a-z0-9-]+\/)+|proizvod\/[a-z0-9-]+\/)$/.test(p.url)
      ? p.url
      : `/pages/products/${encodeURIComponent(category)}/${encodeURIComponent(p.slug)}/`;
    const price = formatPriceRSD(p.price_rsd);
    const img = p.img_thumb || "";
    const imgTag = img
      ? `<img class="product-img" src="${esc(img)}" alt="${esc(name)}" loading="lazy" decoding="async" width="150" height="150" onerror="this.style.display='none';">`
      : "";
    return `
      <article class="product-card">
        <a href="${href}" class="product-link">
          ${imgTag}
          <h3 class="product-title">${esc(name)}</h3>
          <p class="product-price">${price}</p>
          <span class="btn-ghost">Detaljnije</span>
        </a>
      </article>`;
  }

  function renderGrid(products, category, currentPage, pageSize) {
    const grid = qs(".products-grid");
    if (!grid) return;
    const start = (currentPage - 1) * pageSize;
    const end = start + pageSize;
    const chunk = products.slice(start, end);
    grid.innerHTML = chunk.length
      ? chunk.map(p => buildCardHTML(p, category)).join("\n")
      : `<p style="padding:1rem;">Trenutno nema proizvoda za prikaz.</p>`;
  }

  // Iscrtava linkove ka stranicama i zadržava izbor sortiranja u URL fragmentu.
  function renderPaginator(totalItems, currentPage, pageSize) {
    const nav = qs("#paginator");
    if (!nav) return;
    const totalPages = Math.max(1, Math.ceil(totalItems / pageSize));
    const prevBtn = nav.querySelector('.pag-btn[data-action="prev"]');
    const nextBtn = nav.querySelector('.pag-btn[data-action="next"]');
    const pagesUl = nav.querySelector(".pag-pages");

    if (prevBtn) prevBtn.disabled = currentPage <= 1;
    if (nextBtn) nextBtn.disabled = currentPage >= totalPages;

    if (pagesUl) {
      pagesUl.innerHTML = "";

      for (let i = 1; i <= totalPages; i++) {
        const li = document.createElement("li");
        const a = document.createElement("a");

        a.textContent = String(i);
        const sp = new URLSearchParams();
        const sort = hparam("sort");
        if (sort) sp.set("sort", sort);
        a.href = `?page=${i}${sp.toString() ? "#" + sp.toString() : ""}`;
        a.setAttribute("aria-label", `Stranica ${i}`);

        if (i === currentPage) {
          a.setAttribute("aria-current", "page");
        }

        li.appendChild(a);
        pagesUl.appendChild(li);
      }
    }
    return totalPages;
  }

  function ensureSortUI(state) {
    let select = document.getElementById("sort-select");
    if (!select) {
      // ubaci malu kontrolu odmah ispod H2 naslova (ako fali)
      const h2 = qs(".section-title") || qs(".products-grid");
      if (h2) {
        const wrap = document.createElement("div");
        wrap.className = "listing-controls";
        wrap.style.display = "flex";
        wrap.style.gap = ".5rem";
        wrap.style.alignItems = "center";
        wrap.style.margin = "0 0 1rem 0";
        wrap.innerHTML = `
          <label for="sort-select">Sortiraj:</label>
          <select id="sort-select">
            <option value="name-asc">Naziv A–Š</option>
            <option value="name-desc">Naziv Š–A</option>
            <option value="price-asc">Cena rastuće</option>
            <option value="price-desc">Cena opadajuće</option>
          </select>`;
        h2.insertAdjacentElement("afterend", wrap);
        select = wrap.querySelector("#sort-select");
      }
    }
    if (select) {
      // Dopuni starije menije dok se opcije po datumu prenose u HTML.
      let newestIndex = Array.from(select.options).findIndex(option => option.value === DEFAULT_SORT);
      if (newestIndex === -1) {
        select.add(new Option("Od najnovijeg", DEFAULT_SORT), 0);
        newestIndex = 0;
      }
      if (!Array.from(select.options).some(option => option.value === "date-asc")) {
        select.add(new Option("Od najstarijeg", "date-asc"), newestIndex + 1);
      }
      select.value = state.sort;
      select.addEventListener("change", () => {
        state.sort = select.value;
        state.currentPage = 1; // reset paginacije na promenu sorta
        setParams({ page: 1 }, state.sort);
        update(state);
      });
    }
  }

  // Povezuje paginaciju sa URL-om i vraća stranicu i sortiranje iz istorije pregledača.
  function attachHandlers(state) {
    const nav = qs("#paginator");
    if (!nav) return;

    const prevBtn = nav.querySelector('.pag-btn[data-action="prev"]');
    const nextBtn = nav.querySelector('.pag-btn[data-action="next"]');
    const pagesUl = nav.querySelector(".pag-pages");
    const sortSelect = document.getElementById("sort-select");

    const goto = (n) => {
      if (n < 1 || n > state.totalPages) return;
      state.currentPage = n;
      setParams({ page: n });
      update(state);
    };

    if (prevBtn) {
      prevBtn.addEventListener("click", () => goto(state.currentPage - 1));
      prevBtn.addEventListener("keydown", e => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); prevBtn.click(); } });
    }
    if (nextBtn) {
      nextBtn.addEventListener("click", () => goto(state.currentPage + 1));
      nextBtn.addEventListener("keydown", e => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); nextBtn.click(); } });
    }
    if (pagesUl) {
      pagesUl.addEventListener("click", (e) => {
        const link = e.target.closest("a");
        if (!link) return;

        e.preventDefault();

        const url = new URL(link.href);
        const n = Number(url.searchParams.get("page"));
        if (Number.isFinite(n)) goto(n);
      });

      pagesUl.addEventListener("keydown", (e) => {
        const link = e.target.closest("a");
        if (link && (e.key === "Enter" || e.key === " ")) {
          e.preventDefault();
          link.click();
        }
      });
    }

    // back/forward + sort u URL-u
    window.addEventListener("popstate", () => {
      const p = Number(param("page", "1")) || 1;
      const s = getSortFromURL();
      let needs = false;
      if (p !== state.currentPage) { state.currentPage = p; needs = true; }
      if (s !== state.sort) {
        state.sort = s;
        if (sortSelect) sortSelect.value = s;
        needs = true;
      }
      if (needs) update(state, { scroll: false });
    });
  }

  // Group filter dugmad postoje samo na običnim kategorijama.
  // SEO grupe su pravi <a> linkovi i nemaju data-group.
  // Zato event listener hvata samo .group-tab[data-group].
  function attachGroupHandlers(state) {
    const wrap = qs(".category-groups");
    if (!wrap) return;

    wrap.addEventListener("click", (e) => {
      // Hvata samo filter dugmad sa data-group.
      // Linkovi ka SEO grupama nemaju data-group i JS ih ne presreće.
      const btn = e.target.closest(".group-tab[data-group]");
      if (!btn) return;

      const nextGroup = btn.dataset.group || "all";

      if (nextGroup === state.activeGroup) return;

      state.activeGroup = nextGroup;
      state.currentPage = 1;

      setParams({
        page: 1,
        group: state.activeGroup === "all" ? null : state.activeGroup
      });

      updateGroupTabsUI(state);
      update(state);
    });
  }

  function applyGroupFilter(products, activeGroup) {
    if (!activeGroup || activeGroup === "all") {
      return products.slice();
    }

    return products.filter(p =>
      String(p.group || p.GROUP || "").trim() === activeGroup
    );
  }

  function updateGroupTabsUI(state) {
    const tabs = document.querySelectorAll(".group-tab");

    // 1) Očisti aktivno stanje sa svih tabova
    tabs.forEach(tab => {
      tab.classList.remove("is-active");
      tab.removeAttribute("aria-current");
      tab.removeAttribute("aria-pressed");
    });

    // 2) Ako je aktivno "Sve", aktiviraj link koji vodi na trenutnu kategoriju
    if (!state.activeGroup || state.activeGroup === "all") {
      const currentPath = location.pathname.replace(/\/?$/, "/");

      tabs.forEach(tab => {
        const href = tab.getAttribute("href");
        if (!href) return;

        const tabPath = new URL(href, location.origin).pathname.replace(/\/?$/, "/");

        if (tabPath === currentPath) {
          tab.classList.add("is-active");
          tab.setAttribute("aria-current", "page");
        }
      });

      return;
    }

    // 3) Ako je aktivan JS filter, aktiviraj samo dugme sa tim data-group
    document.querySelectorAll(".group-tab[data-group]").forEach(btn => {
      const isActive = btn.dataset.group === state.activeGroup;

      btn.classList.toggle("is-active", isActive);

      if (btn.tagName.toLowerCase() === "button") {
        btn.setAttribute("aria-pressed", isActive ? "true" : "false");
      }
    });
  }

  // Osvežava listing i vraća se na prvu stranicu kada filter smanji broj stranica.
  function update(state, opts = { scroll: true }) {
    setBusy(true); // ADD

    // primeni sortiranje
    const filtered = applyGroupFilter(state.products, state.activeGroup);
    const sorted = applySort(filtered, state.sort);
    state.totalPages = Math.max(1, Math.ceil(sorted.length / state.pageSize));
    if (state.currentPage > state.totalPages) {
      state.currentPage = 1;
    }

    // render
    renderGrid(sorted, state.category, state.currentPage, state.pageSize);
    renderPaginator(sorted.length, state.currentPage, state.pageSize);

    // skini .js-hidden sa <body> ako postoji
    document.body?.classList?.remove("js-hidden");

    if (opts.scroll !== false) {
      const anchor = qs(".breadcrumb") || qs("main");
      if (anchor) window.scrollTo({ top: anchor.offsetTop || 0, behavior: "smooth" });
    }

    // skini busy tek posle reflow-a
    requestAnimationFrame(() => setBusy(false)); // ADD
  }

  document.addEventListener("DOMContentLoaded", async () => {
    const grid = qs(".products-grid");
    // Flat URL grupe ne sadrži matičnu kategoriju. Nju i adresu kartica ispisuje SEO generator.
    const category = grid?.dataset.category || getCategoryFromPath();
    const nav = qs("#paginator");
    if (!category || !grid || !nav) return;

    // SEO group marker:
    // ako .products-grid ima data-group, stranica je zaključana na tu grupu
    const lockedGroup = grid.dataset.group || null;

    const initialSort = getSortFromURL();
    const initialPage = Number(param("page", "1")) || 1;

    try {
      setBusy(true); // ADD

      const cardsUrl = grid.dataset.cardsUrl || `/pages/products/${encodeURIComponent(category)}/cards/data.json`;
      if (new URL(cardsUrl, location.origin).origin !== location.origin) throw new Error("Kartice moraju biti sa istog sajta.");
      const res = await fetch(cardsUrl, { cache: "no-store" });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = await res.json();

      const products = Array.isArray(data.products) ? data.products : [];

      const pageSize = Number.isFinite(Number(data.page_size)) && Number(data.page_size) > 0
        ? Number(data.page_size)
        : 18;

      const state = {
        category,
        products,
        pageSize,
        currentPage: initialPage,
        sort: initialSort,
        totalPages: Math.max(1, Math.ceil(products.length / pageSize)),
        activeGroup: lockedGroup || param("group", "all"), // SEO grupa ili običan URL filter
        lockedGroup, // postoji samo na SEO group landing stranicama
      };

      ensureSortUI(state);

      if (!state.lockedGroup) {
        updateGroupTabsUI(state);
        attachGroupHandlers(state);
      }

      update(state, { scroll: false });
      attachHandlers(state);
    } catch (err) {
      console.error("Neuspešno učitavanje data.json:", err);

      const grid = document.querySelector(".products-grid");
      const section = grid?.closest(".product-section") || document;
      const title = section.querySelector("h2.section-title");

      // 1) očisti grid
      if (grid) grid.innerHTML = "";

      // 2) ukloni stari alert (ako postoji)
      const oldAlert = section.querySelector('p[role="alert"]');
      if (oldAlert) oldAlert.remove();

      // 3) napravi i ubaci alert odmah ispod H2
      const alert = document.createElement("p");
      alert.setAttribute("role", "alert");
      alert.className = "section-alert"; // stilizuj klasom umesto inline style-a
      alert.textContent = "Trenutno ne možemo da učitamo proizvode. Pokušajte kasnije.";

      if (title) {
        title.insertAdjacentElement("afterend", alert);
      } else if (grid) {
        grid.insertAdjacentElement("beforebegin", alert); // fallback
      } else {
        document.body.prepend(alert); // poslednji fallback
      }

      document.body.classList.remove("js-hidden");
      setBusy(false);
    }
  });
})();
