import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const config = JSON.parse(await (await import('node:fs/promises')).readFile(path.join(ROOT, 'profile/config.json'), 'utf8'));
const token = process.env.GITHUB_TOKEN || process.env.GH_TOKEN;

if (!token) {
  console.log('GITHUB_TOKEN is not set. Skipping live GitHub sync; the renderer will show a sync-pending state.');
  process.exit(0);
}

const to = new Date();
const from = new Date(to);
from.setUTCDate(from.getUTCDate() - 364);

const query = `
query ProfileSnapshot($login: String!, $from: DateTime!, $to: DateTime!) {
  user(login: $login) {
    login
    name
    avatarUrl
    url
    location
    followers(first: 1) { totalCount }
    repositories(
      first: 100,
      ownerAffiliations: OWNER,
      privacy: PUBLIC,
      orderBy: { field: UPDATED_AT, direction: DESC }
    ) {
      totalCount
      nodes {
        name
        description
        url
        stargazerCount
        forkCount
        isFork
        isArchived
        primaryLanguage { name color }
        languages(first: 10, orderBy: { field: SIZE, direction: DESC }) {
          edges { size node { name color } }
        }
      }
    }
    contributionsCollection(from: $from, to: $to) {
      contributionCalendar {
        totalContributions
        weeks {
          contributionDays { date contributionCount weekday }
        }
      }
      totalCommitContributions
      totalIssueContributions
      totalPullRequestContributions
      totalRepositoriesWithContributedCommits
    }
  }
}
`;

const response = await fetch('https://api.github.com/graphql', {
  method: 'POST',
  headers: {
    'Authorization': `Bearer ${token}`,
    'Content-Type': 'application/json',
    'User-Agent': 'haroon-pixel-profile-generator'
  },
  body: JSON.stringify({
    query,
    variables: { login: config.username, from: from.toISOString(), to: to.toISOString() }
  })
});

if (!response.ok) {
  const body = await response.text();
  throw new Error(`GitHub GraphQL request failed (${response.status}): ${body.slice(0, 500)}`);
}

const payload = await response.json();
if (payload.errors?.length) {
  throw new Error(`GitHub GraphQL returned errors: ${payload.errors.map((e) => e.message).join('; ')}`);
}

const user = payload.data?.user;
if (!user) throw new Error(`GitHub user not found: ${config.username}`);

const repoNodes = user.repositories?.nodes ?? [];
const originalRepos = repoNodes.filter((repo) => !repo.isFork);
const languageTotals = new Map();
for (const repo of originalRepos) {
  for (const edge of repo.languages?.edges ?? []) {
    const existing = languageTotals.get(edge.node.name) ?? { name: edge.node.name, color: edge.node.color ?? '#6B8FB8', size: 0 };
    existing.size += edge.size;
    languageTotals.set(edge.node.name, existing);
  }
}

const languages = [...languageTotals.values()].sort((a, b) => b.size - a.size);
const totalLanguageBytes = languages.reduce((sum, language) => sum + language.size, 0);
for (const language of languages) {
  language.percent = totalLanguageBytes ? Math.round((language.size / totalLanguageBytes) * 1000) / 10 : 0;
}

const calendar = user.contributionsCollection?.contributionCalendar;
const days = (calendar?.weeks ?? []).flatMap((week) => week.contributionDays ?? []);
const stars = repoNodes.reduce((sum, repo) => sum + (repo.stargazerCount ?? 0), 0);
const forks = repoNodes.reduce((sum, repo) => sum + (repo.forkCount ?? 0), 0);

const result = {
  fetchedAt: new Date().toISOString(),
  period: { from: from.toISOString().slice(0, 10), to: to.toISOString().slice(0, 10) },
  user: {
    login: user.login,
    name: user.name,
    avatarUrl: user.avatarUrl,
    url: user.url,
    location: user.location,
    followers: user.followers?.totalCount ?? 0
  },
  stats: {
    commits: user.contributionsCollection?.totalCommitContributions ?? 0,
    pullRequests: user.contributionsCollection?.totalPullRequestContributions ?? 0,
    issues: user.contributionsCollection?.totalIssueContributions ?? 0,
    repositoriesContributedTo: user.contributionsCollection?.totalRepositoriesWithContributedCommits ?? 0,
    publicRepositories: user.repositories?.totalCount ?? repoNodes.length,
    stars,
    forks,
    contributions: calendar?.totalContributions ?? 0
  },
  languages,
  repositories: repoNodes.map((repo) => ({
    name: repo.name,
    description: repo.description,
    url: repo.url,
    stars: repo.stargazerCount,
    primaryLanguage: repo.primaryLanguage?.name ?? null,
    isArchived: repo.isArchived
  })),
  calendar: days
};

const output = path.join(ROOT, 'profile/data/github.json');
await mkdir(path.dirname(output), { recursive: true });
await writeFile(output, `${JSON.stringify(result, null, 2)}\n`, 'utf8');
console.log(`Synced ${result.stats.contributions} contributions, ${result.stats.publicRepositories} public repositories and ${languages.length} languages.`);
