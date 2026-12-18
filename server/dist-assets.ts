import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { relative, resolve, sep } from "node:path";
import { Elysia, file, redirect } from "elysia";

type DistAsset = {
  routePath: string;
  filePath: string;
  etag: string;
};

function shouldRequireDist() {
  return Bun.isStandaloneExecutable || Bun.env.NODE_ENV === "production";
}

function walkFiles(root: string): string[] {
  const entries: string[] = [];

  for (const entry of readdirSync(root).sort()) {
    const entryPath = resolve(root, entry);
    const stats = statSync(entryPath);

    if (stats.isDirectory()) {
      entries.push(...walkFiles(entryPath));
      continue;
    }

    if (stats.isFile()) {
      entries.push(entryPath);
    }
  }

  return entries;
}

function toRouteCandidates(relativePath: string): string[] {
  const routePath = `/${relativePath.split(sep).join("/")}`;
  const routes = new Set<string>([routePath]);

  if (routePath.endsWith("/index.html")) {
    const nestedIndexPath = routePath.slice(0, -"/index.html".length) || "/";
    routes.add(nestedIndexPath);

    if (nestedIndexPath !== "/") {
      routes.add(`${nestedIndexPath}/`);
    }
  } else if (routePath.endsWith(".html")) {
    routes.add(routePath.slice(0, -".html".length) || "/");
  }

  return [...routes];
}

function createEtag(filePath: string) {
  const hash = Bun.hash(readFileSync(filePath)).toString(16).padStart(16, "0");
  return `W/"${hash}"`;
}

function loadDistAssetRoutes(): DistAsset[] {
  const distRoot = resolve(import.meta.dir, "../dist");
  if (!existsSync(distRoot)) {
    if (!shouldRequireDist()) {
      return [];
    }

    throw new Error(
      `Missing dist assets at ${distRoot}. Run the client build before bundling the server (for example: "bun --bun astro build").`,
    );
  }

  const routes = new Map<string, DistAsset>();

  for (const filePath of walkFiles(distRoot)) {
    const etag = createEtag(filePath);

    for (const routePath of toRouteCandidates(relative(distRoot, filePath))) {
      const existingRoute = routes.get(routePath);
      if (existingRoute) {
        throw new Error(
          `Duplicate dist route "${routePath}" for "${filePath}". Existing route entry: ${JSON.stringify(existingRoute)}.`,
        );
      }

      routes.set(routePath, {
        routePath,
        filePath,
        etag,
      });
    }
  }

  return [...routes.values()].sort((left, right) => left.routePath.localeCompare(right.routePath));
}

function getCacheControl(asset: DistAsset) {
  if (asset.routePath.startsWith("/_astro/")) {
    return "public, max-age=31536000, immutable";
  }

  if (asset.filePath.endsWith(".html")) {
    return "no-cache";
  }

  return "public, max-age=3600";
}

// RSS feeds and the Markdown copies of posts repeat the HTML pages; keep them
// out of search results while leaving them reachable for readers and agents.
function isNoindexAsset(asset: DistAsset) {
  return asset.routePath.endsWith("/rss.xml") || asset.routePath.endsWith(".md");
}

function matchesIfNoneMatch(ifNoneMatch: string | null, etag: string) {
  if (!ifNoneMatch) return false;

  const expected = etag.replace(/^W\//, "");

  return ifNoneMatch.split(",").some((candidate) => {
    const value = candidate.trim();
    return value === "*" || value.replace(/^W\//, "") === expected;
  });
}

export function createDistAssetsSubrouter() {
  const router = new Elysia({ name: "dist-assets" });

  for (const asset of loadDistAssetRoutes()) {
    // "/blog/" duplicates "/blog"; send crawlers to the canonical form.
    if (asset.routePath.length > 1 && asset.routePath.endsWith("/")) {
      const target = asset.routePath.slice(0, -1);
      router.get(asset.routePath, ({ request }) =>
        redirect(`${target}${new URL(request.url).search}`, 301),
      );
      continue;
    }

    router.get(asset.routePath, ({ request, set }) => {
      set.headers["cache-control"] = getCacheControl(asset);
      set.headers.etag = asset.etag;
      if (isNoindexAsset(asset)) {
        set.headers["x-robots-tag"] = "noindex";
      }

      if (matchesIfNoneMatch(request.headers.get("if-none-match"), asset.etag)) {
        set.status = 304;
        return;
      }

      return file(asset.filePath);
    });
  }

  return router;
}
