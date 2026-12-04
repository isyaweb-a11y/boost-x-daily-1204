// Boost X entry carrier (Node 22, standard library only).
//
// The real entry is the set of quote posts listed in POSTS.json; this
// program only guards that list and copies it to the output directory.
// It refuses the starter placeholder, anything outside 1-4 posts, links
// that are not X/Twitter status addresses, a repeated post id, mixed
// handles, and posts from make.fun's own account. A clean list is copied
// byte for byte so both grader runs produce identical output.

import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const botDir = process.env.MAKEFUN_BOT_DIR ?? '/bot';
const outputDir = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';
const sourcePath = join(botDir, 'POSTS.json');

function fail(message: string): never {
  console.error(`POSTS.json rejected: ${message}`);
  process.exit(1);
}

let raw: Buffer;
try {
  raw = readFileSync(sourcePath);
} catch (err) {
  fail(`cannot read ${sourcePath}: ${(err as Error).message}`);
}

let parsed: unknown;
try {
  parsed = JSON.parse(raw.toString('utf8'));
} catch {
  fail('not valid JSON');
}

if (parsed === null || typeof parsed !== 'object' || Array.isArray(parsed)) {
  fail('top level must be an object like {"posts": [...]}');
}
const posts = (parsed as { posts?: unknown }).posts;
if (!Array.isArray(posts)) {
  fail('missing "posts" list');
}
if (posts.length < 1 || posts.length > 4) {
  fail(`expected 1 to 4 posts, got ${posts.length}`);
}

// https://x.com/<handle>/status/<id> and the twitter.com spellings the
// bounty accepts, with an optional query or fragment after the id.
const statusPattern =
  /^https:\/\/(?:www\.|mobile\.)?(?:x\.com|twitter\.com)\/([A-Za-z0-9_]{1,15})\/status\/([0-9]+)(?:[?#].*)?$/;
const webPattern =
  /^https:\/\/(?:www\.|mobile\.)?(?:x\.com|twitter\.com)\/i\/web\/status\/([0-9]+)(?:[?#].*)?$/;

const seenIds = new Set<string>();
let handle: string | null = null;

for (const item of posts) {
  if (typeof item !== 'string') {
    fail('every post must be a string address');
  }
  if (item.includes('<') || item.includes('>')) {
    fail('placeholder address still present; replace it with the real posts');
  }
  const match = statusPattern.exec(item);
  const webMatch = match === null ? webPattern.exec(item) : null;
  if (match === null && webMatch === null) {
    fail(`not an X status address: ${item}`);
  }
  const id = match !== null ? match[2] : (webMatch as RegExpExecArray)[1];
  // Real status ids are long snowflakes; a short or zero-led id is a typo
  // or a leftover example, and the house would refuse it anyway.
  if (id.length < 10 || id.startsWith('0')) {
    fail(`status id ${id} does not look like a real post id`);
  }
  if (seenIds.has(id)) {
    fail(`post id ${id} is listed twice`);
  }
  seenIds.add(id);
  if (match !== null) {
    const thisHandle = match[1].toLowerCase();
    if (thisHandle === 'makefunai') {
      fail('posts must not come from @makefunai itself');
    }
    if (handle === null) {
      handle = thisHandle;
    } else if (handle !== thisHandle) {
      fail(`posts come from more than one account (@${handle} and @${thisHandle})`);
    }
  }
}

mkdirSync(outputDir, { recursive: true });
writeFileSync(join(outputDir, 'POSTS.json'), raw);
