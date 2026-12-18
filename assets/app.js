(function () {
  "use strict";

  var ICONS = {
    pr: '<path d="M1.5 3.25a2.25 2.25 0 1 1 3 2.12v5.26a2.25 2.25 0 1 1-1.5 0V5.37a2.25 2.25 0 0 1-1.5-2.12zm8.5-1h1.25A2.75 2.75 0 0 1 14 5v5.63a2.25 2.25 0 1 1-1.5 0V5c0-.69-.56-1.25-1.25-1.25H10v1.44a.25.25 0 0 1-.43.18L7.2 2.99a.25.25 0 0 1 0-.36l2.37-2.38a.25.25 0 0 1 .43.18zM3.75 12a.75.75 0 1 0 0 1.5.75.75 0 0 0 0-1.5zm9.5 0a.75.75 0 1 0 0 1.5.75.75 0 0 0 0-1.5zM3.75 2.5a.75.75 0 1 0 0 1.5.75.75 0 0 0 0-1.5z"/>',
    star: '<path d="M8 .25a.75.75 0 0 1 .67.42l1.88 3.8 4.19.62a.75.75 0 0 1 .42 1.27l-3.04 2.97.72 4.18a.75.75 0 0 1-1.09.79L8 12.33l-3.75 1.97a.75.75 0 0 1-1.09-.79l.72-4.18L.84 6.36a.75.75 0 0 1 .41-1.27l4.2-.62L7.33.67A.75.75 0 0 1 8 .25z"/>',
    fork: '<path d="M5 5.37v.88c0 .41.34.75.75.75h4.5a.75.75 0 0 0 .75-.75v-.88a2.25 2.25 0 1 1 1.5 0v.88A2.25 2.25 0 0 1 10.25 8.5h-1.5v2.13a2.25 2.25 0 1 1-1.5 0V8.5h-1.5A2.25 2.25 0 0 1 3.5 6.25v-.88a2.25 2.25 0 1 1 1.5 0zM5 3.25a.75.75 0 1 0-1.5 0 .75.75 0 0 0 1.5 0zm6.75.75a.75.75 0 1 0 0-1.5.75.75 0 0 0 0 1.5zm-3 8.75a.75.75 0 1 0-1.5 0 .75.75 0 0 0 1.5 0z"/>'
  };

  var PANEL = `
<div class="panel" id="github-panel">
  <div class="panel-head">
    <img class="avatar" id="gh-avatar" src="https://github.com/drienkop.png?size=96" alt="" width="48" height="48">
    <div>
      <a class="panel-title" href="https://github.com/drienkop" rel="noopener">@drienkop</a>
      <p class="panel-sub">GitHub activity</p>
    </div>
  </div>

  <div class="heatmap-wrap">
    <div class="heatmap" id="gh-heatmap" role="img" aria-label="Contribution calendar for the last 12 months"></div>
    <div class="legend"><span>Less</span><i class="l0"></i><i class="l1"></i><i class="l2"></i><i class="l3"></i><i class="l4"></i><span>More</span></div>
  </div>

  <div class="panel-section" id="gh-contrib-section" hidden>
    <h4>Open source contributions</h4>
    <ul class="contribs" id="gh-contrib"></ul>
  </div>

  <div class="panel-section">
    <h4>My public repositories</h4>
    <ul class="repos" id="gh-repos-list"><li class="muted">Loading…</li></ul>
  </div>

  <p class="updated" id="gh-updated"></p>
</div>
`;

  function el(id) { return document.getElementById(id); }

  function renderPanel() {
    var side = el("side");
    if (!side) return false;
    side.innerHTML = PANEL;
    return true;
  }

  function escapeHtml(text) {
    return String(text == null ? "" : text).replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
    });
  }

  function safeUrl(url) {
    return /^https:\/\//.test(String(url)) ? escapeHtml(url) : "#";
  }

  function svg(name, cls) {
    return '<svg class="' + (cls || "") + '" viewBox="0 0 16 16" aria-hidden="true">' + ICONS[name] + "</svg>";
  }

  function relativeTime(iso) {
    var days = Math.floor((Date.now() - new Date(iso).getTime()) / 86400000);
    if (days < 1) return "today";
    if (days === 1) return "yesterday";
    if (days < 30) return days + " days ago";
    var months = Math.floor(days / 30);
    if (months < 12) return months + (months === 1 ? " month ago" : " months ago");
    var years = Math.floor(months / 12);
    return years + (years === 1 ? " year ago" : " years ago");
  }

  function initThemeToggle() {
    document.querySelector(".theme-toggle").addEventListener("click", function () {
      var next = document.documentElement.dataset.theme === "dark" ? "light" : "dark";
      document.documentElement.dataset.theme = next;
      localStorage.setItem("theme", next);
    });
  }

  function levelThresholds(days) {
    var counts = days.map(function (d) { return d.count; }).filter(function (c) { return c > 0; }).sort(function (a, b) { return a - b; });
    if (!counts.length) return [1, 1, 1];
    function q(p) { return counts[Math.min(counts.length - 1, Math.floor(p * counts.length))]; }
    return [q(0.25), q(0.5), q(0.75)];
  }

  function level(count, t) {
    if (count === 0) return 0;
    if (count <= t[0]) return 1;
    if (count <= t[1]) return 2;
    if (count <= t[2]) return 3;
    return 4;
  }

  function renderHeatmap(calendar) {
    var days = calendar.days;
    var t = levelThresholds(days);
    var firstWeekday = new Date(days[0].date + "T00:00:00Z").getUTCDay();
    var cells = [];
    for (var i = 0; i < firstWeekday; i++) cells.push('<i style="visibility:hidden"></i>');
    days.forEach(function (d) {
      var label = d.count + (d.count === 1 ? " contribution on " : " contributions on ") + d.date;
      cells.push('<i class="l' + level(d.count, t) + '" title="' + escapeHtml(label) + '"></i>');
    });
    el("gh-heatmap").innerHTML = cells.join("");
  }

  function renderContributions(items) {
    if (!items.length) return;
    el("gh-contrib").innerHTML = items.map(function (c) {
      var prs = c.mergedPullRequests.slice(0, 2).map(function (pr) {
        return '<li>' + svg("pr", "merged") + '<a href="' + safeUrl(pr.url) + '" rel="noopener">' + escapeHtml(pr.title) + "</a></li>";
      }).join("");
      var extra = [];
      if (c.mergedPullRequests.length) extra.push(c.mergedPullRequests.length + (c.mergedPullRequests.length === 1 ? " merged PR" : " merged PRs"));
      if (c.issues) extra.push(c.issues + (c.issues === 1 ? " issue" : " issues"));
      var lang = c.language
        ? '<span><span class="lang-dot" style="background:' + escapeHtml(c.language.color || "#8b949e") + '"></span>' + escapeHtml(c.language.name) + "</span>"
        : "";
      return '<li class="contrib"><div class="contrib-head"><a href="' + safeUrl(c.url) + '" rel="noopener">' + escapeHtml(c.repo) + "</a>" +
        '<span class="stars">' + svg("star") + " " + c.stars.toLocaleString("en") + "</span></div>" +
        (prs ? '<ul class="contrib-prs">' + prs + "</ul>" : "") +
        '<div class="repo-meta">' + lang + "<span>" + extra.join(" · ") + "</span><span>" + relativeTime(c.lastContributionAt) + "</span></div></li>";
    }).join("");
    el("gh-contrib-section").hidden = false;
  }

  function renderRepos(repos) {
    if (!repos.length) {
      el("gh-repos-list").innerHTML = '<li class="muted">No public repositories yet.</li>';
      return;
    }
    el("gh-repos-list").innerHTML = repos.map(function (r) {
      var lang = r.language
        ? '<span><span class="lang-dot" style="background:' + escapeHtml(r.language.color || "#8b949e") + '"></span>' + escapeHtml(r.language.name) + "</span>"
        : "";
      var stars = r.stars ? "<span>" + svg("star") + " " + r.stars + "</span>" : "";
      var forks = r.forks ? "<span>" + svg("fork") + " " + r.forks + "</span>" : "";
      return '<li><a href="' + safeUrl(r.url) + '" rel="noopener">' + escapeHtml(r.name) + "</a>" +
        (r.description ? "<p>" + escapeHtml(r.description) + "</p>" : "") +
        '<div class="repo-meta">' + lang + stars + forks + "<span>Updated " + relativeTime(r.pushedAt) + "</span></div></li>";
    }).join("");
  }

  function renderUnavailable() {
    el("gh-heatmap").innerHTML = "";
    el("gh-repos-list").innerHTML =
      '<li class="muted">GitHub data is not available right now. See <a href="https://github.com/drienkop" rel="noopener">github.com/drienkop</a>.</li>';
  }

  function loadGitHub() {
    fetch("/data/github.json", { cache: "no-cache" })
      .then(function (res) {
        if (!res.ok) throw new Error("HTTP " + res.status);
        return res.json();
      })
      .then(function (data) {
        if (/^https:\/\//.test(data.profile.avatarUrl)) el("gh-avatar").src = data.profile.avatarUrl;
        renderHeatmap(data.calendar);
        renderContributions(data.contributions || []);
        renderRepos(data.repos || []);
        el("gh-updated").textContent = "Updated " + relativeTime(data.generatedAt) + " from the GitHub API.";
      })
      .catch(renderUnavailable);
  }

  initThemeToggle();
  if (renderPanel()) loadGitHub();
})();
