import type {NextConfig} from 'next';
import path from 'path';
import pkg from './package.json';

// Polyfill Promise.withResolvers for Node.js < 22 (used by react-pdf/pdfjs-dist)
if (!('withResolvers' in Promise)) {
  // @ts-expect-error polyfill
  Promise.withResolvers = function <T>() {
    let resolve: (value: T | PromiseLike<T>) => void;
    let reject: (reason?: unknown) => void;
    const promise = new Promise<T>((res, rej) => {
      resolve = res;
      reject = rej;
    });
    return { promise, resolve: resolve!, reject: reject! };
  };
}

const isProd = process.env.NODE_ENV === 'production';
// Deploy target controls the asset basePath.
// 'ghpages' (default): served under /semperscribe on GitHub Pages. The
// prefix must match the repository name's exact case — Pages serves the
// project site at the lowercase canonical URL, and asset requests to a
// differently-cased prefix 404 (page loads unstyled).
// 'cloudgov': served at the route root on cloud.gov, so no basePath.
const deployTarget = process.env.DEPLOY_TARGET ?? 'ghpages';
const basePath = isProd && deployTarget !== 'cloudgov' ? '/semperscribe' : '';

// GENAI_ENABLED (POA&M 05). GunnyBot, the GenAI.mil assistant, is built in
// only when this is the literal string 'true'. Unset, or any other value,
// is the default build: `@/genai` resolves to src/genai/disabled.tsx, a
// stub that shows a notice in Settings and renders nothing else, so no
// module under src/lib/gunnybot or src/components/gunnybot (proxy calls,
// key handling, the GenAI.mil and loopback addresses) enters the bundle.
// Build time only: there is no runtime, URL or storage switch. Every
// deployed build leaves it unset; scripts/check-genai-strings.mjs fails
// CI and both deploy workflows if GenAI strings reach out/.
const genaiEnabled = process.env.GENAI_ENABLED === 'true';
const GENAI_STUB = './src/genai/disabled.tsx';
const genaiAlias: Record<string, string> = genaiEnabled ? {} : { '@/genai': GENAI_STUB };

console.log(`[NextConfig] Environment: ${process.env.NODE_ENV}`);
console.log(`[NextConfig] DeployTarget: '${deployTarget}'`);
console.log(`[NextConfig] BasePath: '${basePath}'`);
console.log(`[NextConfig] GENAI_ENABLED: ${genaiEnabled}`);

const nextConfig: NextConfig = {
  // The running version, surfaced in the Privacy and Security Notice so
  // a bug report carries a build identifier. Single source: package.json.
  env: {
    NEXT_PUBLIC_APP_VERSION: pkg.version,
    // The computed base path, inlined at build time so server-rendered
    // HTML and the client agree on asset URLs from the first paint. The
    // .env.production value is superseded by this so the two can never
    // drift when DEPLOY_TARGET changes.
    NEXT_PUBLIC_BASE_PATH: basePath,
  },
  // Turbopack (the default for `next build` and `next dev`).
  turbopack: {
    resolveAlias: genaiAlias,
  },
  // Webpack, for `next build --webpack`. Same alias, exact match only.
  webpack: (config) => {
    if (!genaiEnabled) {
      config.resolve = config.resolve ?? {};
      config.resolve.alias = {
        ...(config.resolve.alias as Record<string, string> | undefined),
        '@/genai$': path.resolve(__dirname, GENAI_STUB),
      };
    }
    return config;
  },
  basePath,
  assetPrefix: basePath ? `${basePath}/` : undefined,
  output: isProd ? 'export' : undefined,
  trailingSlash: true,
  typescript: {
    ignoreBuildErrors: false,
  },
  compiler: {
    removeConsole: isProd ? { exclude: ['error'] } : false,
  },
  images: {
    unoptimized: true,
  },
};

export default nextConfig;
