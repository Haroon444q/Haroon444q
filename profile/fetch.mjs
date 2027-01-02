import { readFile, writeFile, mkdir } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = dirname(fileURLToPath(import.meta.url));
const configPath = resolve(__dirname, "config.json");
const outPath = resolve(__dirname, "data/github.json");

const token = process.env.GITHUB_TOKEN || process.env.GH_TOKEN;
if (!token) {
  console.log("[fetch] GITHUB_TOKEN is not set. Skipping live GitHub fetch; render.mjs will use labeled sample data.");
  process.exit(0);
}

const config = JSON.parse(await readFile(configPath, "utf8"));
const login = config?.user?.username;
if (!login) {
  console.error("[fetch] Missing user.username in profile/config.json");
  process.exit(1);
}

const query = `
  query ProfileData($login: String!) {
    user(login: $login) {
      login
      name
      followers { totalCount }
      repositories(first: 100, ownerAffiliations: OWNER, isFork: false, privacy: PUBLIC, orderBy: { field: UPDATED_AT, direction: DESC }) {
        totalCount
        nodes {
          name
          stargazerCount
          languages(first: 6, orderBy: { field: SIZE, direction: DESC }) {
            edges {
              size
              node { name }
            }
          }
        }
      }
      contributionsCollection {
        totalCommitContributions
        totalPullRequestContributions
        totalIssueContributions
        contributionCalendar {
          totalContributions
          weeks {
            contributionDays {
              date
              contributionCount
              contributionLevel
            }
          }
        }
      }
    }
  }
`;

const res = await fetch("https://api.github.com/graphql", {
  method: "POST",
  headers: {
    "Content-Type": "application/json",
    Authorization: `Bearer ${token}`,
    "User-Agent": "github-profile-studio/1.0"
  },
  body: JSON.stringify({ query, variables: { login } })
});

if (!res.ok) {
  console.error(`[fetch] GitHub GraphQL HTTP ${res.status}: ${await res.text()}`);
  process.exit(1);
}

const json = await res.json();
if (json.errors?.length) {
  console.error("[fetch] GitHub GraphQL errors:", JSON.stringify(json.errors, null, 2));
  process.exit(1);
}

const user = json.data?.user;
if (!user) {
  console.error(`[fetch] GitHub user '${login}' not found.`);
  process.exit(1);
}

const repos = user.repositories.nodes || [];
const stars = repos.reduce((sum, r) => sum + (r.stargazerCount || 0), 0);

const langBytes = new Map();
for (const repo of repos) {
  for (const edge of repo.languages?.edges || []) {
    const name = edge.node?.name;
    if (!name) continue;
    langBytes.set(name, (langBytes.get(name) || 0) + (edge.size || 0));
  }
}

const totalBytes = [...langBytes.values()].reduce((a, b) => a + b, 0) || 1;
const languages = [...langBytes.entries()]
  .sort((a, b) => b[1] - a[1])
  .slice(0, 6)
  .map(([name, bytes]) => ({
    name,
    bytes,
    percent: Math.round((bytes / totalBytes) * 1000) / 10
  }));

const levelMap = {
  NONE: 0,
  FIRST_QUARTILE: 1,
  SECOND_QUARTILE: 2,
  THIRD_QUARTILE: 3,
  FOURTH_QUARTILE: 4
};

const calendar = (user.contributionsCollection.contributionCalendar.weeks || [])
  .flatMap((w) => w.contributionDays || [])
  .map((d) => ({
    date: d.date,
    count: d.contributionCount,
    level: levelMap[d.contributionLevel] ?? 0
  }));

let longest = 0;
let longestStart = -1;
let longestEnd = -1;
let run = 0;
let runStart = 0;
let activeDays = 0;

for (let i = 0; i < calendar.length; i += 1) {
  if (calendar[i].count > 0) {
    activeDays += 1;
    if (run === 0) runStart = i;
    run += 1;
    if (run > longest) {
      longest = run;
      longestStart = runStart;
      longestEnd = i;
    }
  } else {
    run = 0;
  }
}

let current = 0;
for (let i = calendar.length - 1; i >= 0; i -= 1) {
  if (calendar[i].count > 0) current += 1;
  else if (i < calendar.length - 1) break;
}

const payload = {
  fetchedAt: new Date().toISOString(),
  isSample: false,
  user: {
    login: user.login,
    name: user.name || user.login,
    followers: user.followers.totalCount,
    repos: user.repositories.totalCount
  },
  stats: {
    contributions: user.contributionsCollection.contributionCalendar.totalContributions,
    commits: user.contributionsCollection.totalCommitContributions,
    prs: user.contributionsCollection.totalPullRequestContributions,
    issues: user.contributionsCollection.totalIssueContributions,
    stars,
    repos: user.repositories.totalCount,
    followers: user.followers.totalCount
  },
  languages,
  streak: {
    total: user.contributionsCollection.contributionCalendar.totalContributions,
    current,
    longest,
    longestStart,
    longestEnd,
    activeDays
  },
  calendar
};

await mkdir(dirname(outPath), { recursive: true });
await writeFile(outPath, JSON.stringify(payload, null, 2), "utf8");
console.log(`[fetch] Wrote live GitHub data for @${login} -> ${outPath}`);
