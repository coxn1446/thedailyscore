#!/usr/bin/env node
const { execFileSync } = require('child_process');

const origin = (process.env.PRODUCT_UPDATE_ORIGIN || 'https://thedailyscore.site').replace(/\/$/, '');
const secret = typeof process.env.CRON_SECRET === 'string' ? process.env.CRON_SECRET.trim() : '';

const git = (args) => execFileSync('git', args, { encoding: 'utf8' }).trim();

const request = async (path, options = {}) => {
  const response = await fetch(`${origin}${path}`, {
    ...options,
    headers: {
      'content-type': 'application/json',
      'x-cron-secret': secret,
      ...(options.headers || {}),
    },
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new Error(data.error || `Request failed (${response.status})`);
  }
  return data;
};

const headlineFor = (subjects) => {
  if (subjects.length === 1) return subjects[0].slice(0, 280);
  const joined = subjects.join('; ');
  return joined.length <= 280 ? joined : `${subjects[0].slice(0, 240)} and more`;
};

const main = async () => {
  if (!secret && process.env.NODE_ENV !== 'development') {
    throw new Error('CRON_SECRET is required to file a product update');
  }
  const head = git(['rev-parse', 'HEAD']);
  const previous = await request('/api/internal/product-update');
  const from = previous.git_to || '';
  const range = from ? `${from}..HEAD` : '-20';
  const log = git(['log', '--no-merges', '--pretty=%s', range]);
  const subjects = log.split('\n').map((line) => line.trim()).filter(Boolean);
  if (!subjects.length) {
    console.log('No new commits to file.');
    return;
  }
  const story = await request('/api/internal/product-update', {
    method: 'POST',
    body: JSON.stringify({
      headline: headlineFor(subjects),
      body: subjects.join('\n'),
      git_from: from || null,
      git_to: head,
    }),
  });
  console.log(`Filed ${story.story?.id || 'product update'}`);
};

main().catch((err) => {
  console.error(err.message || err);
  process.exit(1);
});
