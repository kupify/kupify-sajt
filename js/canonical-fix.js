(function () {
  function syncSeoMeta() {
    const url = new URL(location.href);

    const page = url.searchParams.get("page");
    const pageNumber = Number(page);
    const isPaged = Number.isInteger(pageNumber) && pageNumber > 1;

    const group = url.searchParams.get("group");
    const hasGroup = group && group !== "all";

    // ========================================================
    // 1) CANONICAL
    // ========================================================
    let canonical = url.origin + url.pathname.replace(/\/?$/, "/");

    // paginacija ide u canonical SAMO ako nema group filtera
    if (!hasGroup && isPaged) {
      canonical += `?page=${pageNumber}`;
    }

    let canonicalLink = document.querySelector('link[rel="canonical"]');

    if (!canonicalLink) {
      canonicalLink = document.createElement("link");
      canonicalLink.rel = "canonical";
      document.head.appendChild(canonicalLink);
    }

    canonicalLink.href = canonical;

    // ========================================================
    // 2) ROBOTS
    // ========================================================
    let robotsMeta = document.querySelector('meta[name="robots"]');

    if (!robotsMeta) {
      robotsMeta = document.createElement("meta");
      robotsMeta.name = "robots";
      document.head.appendChild(robotsMeta);
    }

    let robotsContent = "index, follow";

    // group filteri ostaju noindex
    // obična paginacija ostaje index
    if (hasGroup) {
      robotsContent = "noindex, follow";
    }

    robotsMeta.setAttribute("content", robotsContent);

    // ========================================================
    // 3) TITLE ZA PAGINACIJU
    // ========================================================
    const cleanTitle = document.title
      .replace(/\s*-\s*stranica\s+\d+(?=\s*(\||$))/i, "")
      .trim();

    if (isPaged && !hasGroup) {
      if (cleanTitle.includes("|")) {
        document.title = cleanTitle.replace(
          /\s*\|\s*/,
          ` - stranica ${pageNumber} | `
        );
      } else {
        document.title = `${cleanTitle} - stranica ${pageNumber}`;
      }
    } else {
      document.title = cleanTitle;
    }
  }

  // prvi load
  syncSeoMeta();

  // back / forward
  window.addEventListener("popstate", syncSeoMeta);

  // hook pushState
  const originalPushState = history.pushState;
  history.pushState = function () {
    const result = originalPushState.apply(this, arguments);
    syncSeoMeta();
    return result;
  };

  // hook replaceState
  const originalReplaceState = history.replaceState;
  history.replaceState = function () {
    const result = originalReplaceState.apply(this, arguments);
    syncSeoMeta();
    return result;
  };
})();