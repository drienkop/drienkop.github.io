"""Fetch public GitHub data for the side panel into data/github.json.

Runs at deploy time in GitHub Actions. Needs a token in GITHUB_TOKEN because the
contribution calendar is only available through the GraphQL API. Anything from a
private repository is dropped, so a personal token can be used locally too.
"""

from __future__ import annotations

import json
import os
import sys
import urllib.request
from datetime import datetime, timezone
from pathlib import Path

API = "https://api.github.com"
OUTPUT = Path(__file__).resolve().parent.parent / "data" / "github.json"

QUERY = """
query($login: String!) {
  user(login: $login) {
    login
    name
    avatarUrl
    url
    followers { totalCount }
    publicRepos: repositories(privacy: PUBLIC, ownerAffiliations: OWNER) { totalCount }
    recentRepos: repositories(
      first: 5, privacy: PUBLIC, ownerAffiliations: OWNER, isFork: false,
      orderBy: {field: PUSHED_AT, direction: DESC}
    ) {
      nodes {
        name description url stargazerCount forkCount pushedAt
        primaryLanguage { name color }
      }
    }
    pullRequests(first: 100, orderBy: {field: CREATED_AT, direction: DESC}) {
      nodes { title url createdAt mergedAt repository { ...repoFields } }
    }
    issues(first: 100, orderBy: {field: CREATED_AT, direction: DESC}) {
      nodes { title url createdAt repository { ...repoFields } }
    }
    contributionsCollection {
      contributionCalendar {
        totalContributions
        weeks { contributionDays { date contributionCount } }
      }
    }
  }
}

fragment repoFields on Repository {
  nameWithOwner url isPrivate stargazerCount
  owner { login }
  primaryLanguage { name color }
}
"""

class GitHubFetchError(RuntimeError):
    pass


def _request(url: str, token: str, body: dict | None = None) -> object:
    data = json.dumps(body).encode() if body is not None else None
    req = urllib.request.Request(
        url,
        data=data,
        headers={
            "Authorization": f"Bearer {token}",
            "Accept": "application/vnd.github+json",
            "User-Agent": "profile-page-builder",
        },
    )
    try:
        with urllib.request.urlopen(req, timeout=30) as resp:
            return json.load(resp)
    except OSError as exc:
        raise GitHubFetchError(f"GitHub request to {url} failed: {exc}") from exc


def _fetch_user(login: str, token: str) -> dict:
    result = _request(f"{API}/graphql", token, {"query": QUERY, "variables": {"login": login}})
    if result.get("errors"):
        raise GitHubFetchError(f"GraphQL errors: {result['errors']}")
    return result["data"]["user"]


def _external_public_repos(user: dict) -> dict[str, dict]:
    repos: dict[str, dict] = {}
    for kind in ("pullRequests", "issues"):
        for item in user[kind]["nodes"]:
            repo = item["repository"]
            if repo["isPrivate"] or repo["owner"]["login"] == user["login"]:
                continue
            entry = repos.setdefault(
                repo["nameWithOwner"],
                {
                    "repo": repo["nameWithOwner"],
                    "url": repo["url"],
                    "stars": repo["stargazerCount"],
                    "language": repo["primaryLanguage"],
                    "mergedPullRequests": [],
                    "issues": 0,
                    "lastContributionAt": item["createdAt"],
                },
            )
            entry["lastContributionAt"] = max(entry["lastContributionAt"], item["createdAt"])
            if kind == "issues":
                entry["issues"] += 1
            elif item["mergedAt"]:
                entry["mergedPullRequests"].append(
                    {"title": item["title"], "url": item["url"], "mergedAt": item["mergedAt"]}
                )
    return repos


def rank_contributions(user: dict, limit: int = 5) -> list[dict]:
    repos = list(_external_public_repos(user).values())
    repos.sort(key=lambda r: r["lastContributionAt"], reverse=True)
    return repos[:limit]


def build_payload(user: dict) -> dict:
    calendar = user["contributionsCollection"]["contributionCalendar"]
    return {
        "generatedAt": datetime.now(timezone.utc).isoformat(timespec="seconds"),
        "profile": {
            "login": user["login"],
            "name": user["name"],
            "avatarUrl": user["avatarUrl"],
            "url": user["url"],
            "followers": user["followers"]["totalCount"],
            "publicRepos": user["publicRepos"]["totalCount"],
        },
        "calendar": {
            "total": calendar["totalContributions"],
            "days": [
                {"date": d["date"], "count": d["contributionCount"]}
                for week in calendar["weeks"]
                for d in week["contributionDays"]
            ],
        },
        "contributions": rank_contributions(user),
        "repos": [
            {
                "name": r["name"],
                "description": r["description"],
                "url": r["url"],
                "stars": r["stargazerCount"],
                "forks": r["forkCount"],
                "pushedAt": r["pushedAt"],
                "language": r["primaryLanguage"],
            }
            for r in user["recentRepos"]["nodes"]
        ],
    }


def main() -> int:
    token = os.environ.get("GITHUB_TOKEN")
    login = os.environ.get("GITHUB_LOGIN", "drienkop")
    if not token:
        print("GITHUB_TOKEN is not set", file=sys.stderr)
        return 1
    try:
        payload = build_payload(_fetch_user(login, token))
    except GitHubFetchError as exc:
        print(exc, file=sys.stderr)
        return 1
    OUTPUT.parent.mkdir(exist_ok=True)
    OUTPUT.write_text(json.dumps(payload, indent=2) + "\n")
    print(f"Wrote {OUTPUT} ({payload['calendar']['total']} contributions)")
    return 0


if __name__ == "__main__":
    sys.exit(main())
