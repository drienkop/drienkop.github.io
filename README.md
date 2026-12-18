# drienkop.github.io

One-page profile: intro, skills, experience and education, with a GitHub side panel
(contribution graph, ranked open-source contributions, public repositories).

- `index.html`, `assets/` - the page. Content is copied from `~/code/cv`, so update both.
- `blog/index.html` - the blog. Add a post by copying an `<li>` at the top of the list.
  The GitHub side panel is drawn by `assets/app.js` on both pages.
- `scripts/fetch_github.py` - writes `data/github.json` from the GitHub API. Public data only.
  Open-source contributions are sorted by most recent contribution first.
- `.github/workflows/deploy.yml` - fetches the data and deploys to GitHub Pages on every
  push to `main` and every 6 hours.

## Preview locally

```bash
GITHUB_TOKEN=$(gh auth token) python3 scripts/fetch_github.py
python3 -m http.server 8000   # open http://localhost:8000
```

## Publish

1. Create a public repo named `drienkop.github.io` and push this folder to `main`.
2. In the repo, set Settings > Pages > Source to "GitHub Actions".
3. The site is served at https://drienkop.github.io/.
