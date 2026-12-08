import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Type checking is enabled during `next build`. The five files deferred by T-42
  // carry a `// @ts-nocheck` header until their phases resume; see
  // docs/oracle/reports/2026-10-11-developer-t42-t43-checks-gate.md.
  env: {
    NEXT_PUBLIC_APP_VERSION: process.env.npm_package_version ?? '0.1.0',
    // Lets the running app notice a newer deployment (useReloadOnNewDeploy, /api/app-version).
    NEXT_PUBLIC_BUILD_ID: process.env.VERCEL_GIT_COMMIT_SHA ?? '',
  },
  images: {
    remotePatterns: [
      {
        protocol: 'https',
        hostname: 'cards.scryfall.io',
      },
      {
        protocol: 'https',
        hostname: 'api.scryfall.com',
      },
      {
        protocol: 'https',
        hostname: 'svgs.scryfall.io',
      },
    ],
  },
  headers: async () => [
    {
      // The icon font never changes under the same name: let browsers keep it for a year.
      source: '/fonts/(.*)',
      headers: [{ key: 'Cache-Control', value: 'public, max-age=31536000, immutable' }],
    },
    {
      source: '/(.*)',
      headers: [
        { key: 'X-Frame-Options', value: 'DENY' },
        { key: 'X-Content-Type-Options', value: 'nosniff' },
        { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
        { key: 'Permissions-Policy', value: 'camera=(), microphone=(), geolocation=()' },
      ],
    },
  ],
  redirects: async () => [
    // Reconcile moved into the Wishlist (Short in decks).
    {
      source: '/reconcile',
      destination: '/wishlist?mode=short',
      permanent: true,
    },
    // Card Management was retired; Collection's Roll up view replaces it.
    {
      source: '/shared-cards',
      destination: '/collection?rollup=1',
      permanent: true,
    },
    {
      source: '/allocation',
      destination: '/collection?rollup=1',
      permanent: true,
    },
  ],
};

export default nextConfig;
