// A failed refresh must leave the last good snapshot available to Hugo.
import { writeFile, rename } from 'node:fs/promises';

const user = 'thewildofficial';
const endpoint = new URL('https://api.github.com/users/' + user + '/repos');
endpoint.search = new URLSearchParams({type: 'owner', sort: 'pushed', per_page: 100});
const response = await fetch(endpoint, {signal: AbortSignal.timeout(10000)});
if (!response.ok) throw new Error('GitHub returned ' + response.status);
const repos = (await response.json())
  .filter(repo => !repo.private && !repo.fork && repo.owner.login === user && repo.pushed_at)
  .slice(0, 12)
  .map(({name, pushed_at, language}) => ({name, pushed_at, language}));
if (!repos.length) throw new Error('No public repositories found');
const file = new URL('../data/activity.json', import.meta.url);
const temp = new URL('../data/activity.tmp', import.meta.url);
await writeFile(temp, JSON.stringify(repos, null, 2) + '\n');
await rename(temp, file);
