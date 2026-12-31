export interface RepoId {
  owner: string;
  name: string;
}

const OWNER = /^[a-z\d](?:[a-z\d]|-(?=[a-z\d])){0,38}$/i;
const NAME = /^[\w.-]{1,100}$/;

/** Accepts `owner/repo`, any github.com URL, or an SSH remote. */
export function parseRepo(input: string): RepoId | null {
  const path = input
    .trim()
    .replace(/^git@github\.com:/i, '')
    .replace(/^(?:https?:\/\/)?(?:www\.)?github\.com\//i, '')
    .replace(/[?#].*$/, '')
    .replace(/^\/+/, '');
  const [owner = '', rawName = ''] = path.split('/');
  const name = rawName.replace(/\.git$/i, '');
  if (!OWNER.test(owner) || !NAME.test(name) || name === '.' || name === '..') return null;
  return { owner, name };
}

export const repoPath = (id: RepoId) => `${id.owner}/${id.name}`;
