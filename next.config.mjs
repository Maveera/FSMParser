// Static export for GitHub Pages. The whole app runs in the browser (see lib/api.js).
// NEXT_PUBLIC_BASE_PATH is the repository sub-path on GitHub Pages (for example /FSMParser);
// the deploy workflow sets it. Leave it empty for local development.
const basePath = process.env.NEXT_PUBLIC_BASE_PATH || '';

/** @type {import('next').NextConfig} */
export default {
  output: 'export',
  basePath,
  trailingSlash: true,
  images: { unoptimized: true },
  reactStrictMode: true,
};
