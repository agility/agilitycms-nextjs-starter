import "server-only";

import { cache } from "react"
import agility from "@agility/content-fetch"
import { agilityConfig } from "@agility/nextjs"
import { SitemapIndex } from "./sitemapIndex"
import type { SitemapNode } from "lib/types/SitemapNode"

/**
 * The flat sitemap as a compact in-process index (see ./sitemapIndex.ts for why).
 *
 * Published: one index per process per locale, refreshed every AGILITY_FETCH_CACHE_DURATION seconds
 * (default 60, the same window the starter's pages and fetches already use). A stale index is served
 * while one refresh runs. The /api/revalidate webhook drops the index on a page publish, so the
 * instance that receives the webhook refreshes at once; other instances catch up within the TTL.
 *
 * The download still goes through Next's fetch cache with the `agility-sitemap-flat-{locale}` tag, so
 * small sitemaps stay shared and tag-invalidated across instances. (The fetch cache refuses entries
 * over 2 MB, which is why large sitemaps were re-downloaded on every call before this index.)
 *
 * Preview (draft mode or `next dev`), or a cache duration of 0: no process cache, one download per
 * request (deduplicated with React `cache()`), so editors always see the latest sitemap.
 */

const cacheDuration = agilityConfig.defaultCacheDuration

interface Entry {
	index: SitemapIndex
	expires: number
}

// On globalThis so every bundle in the process (pages, route handlers) shares one copy.
const store = ((globalThis as any).__agilitySitemapIndex ??= {
	entries: new Map<string, Entry>(),
	refreshing: new Map<string, Promise<SitemapIndex>>(),
}) as { entries: Map<string, Entry>; refreshing: Map<string, Promise<SitemapIndex>> }

const download = async (locale: string, preview: boolean, channelName: string): Promise<SitemapIndex> => {
	//throwOnError: a failed download throws, so a stale index is kept rather than replaced by an empty one
	const client = agility.getApi({
		guid: agilityConfig.guid,
		apiKey: preview ? agilityConfig.previewAPIKey : agilityConfig.fetchAPIKey,
		isPreview: preview,
		debug: agilityConfig.debug,
		throwOnError: true,
	})
	client.config.fetchConfig =
		cacheDuration > 0
			? { next: { tags: [`agility-sitemap-flat-${locale}`], revalidate: cacheDuration } }
			: { cache: "no-store" }
	const raw = (await client.getSitemapFlat({ channelName, languageCode: locale })) as Record<string, SitemapNode> | null | undefined
	return new SitemapIndex(raw)
}

const perRequest = cache((locale: string, preview: boolean, channelName: string) => download(locale, preview, channelName))

const refresh = (key: string, locale: string, channelName: string): Promise<SitemapIndex> => {
	let p = store.refreshing.get(key)
	if (!p) {
		p = download(locale, false, channelName)
			.then((index) => {
				store.entries.set(key, { index, expires: Date.now() + cacheDuration * 1000 })
				return index
			})
			.finally(() => store.refreshing.delete(key))
		store.refreshing.set(key, p)
	}
	return p
}

/**
 * The sitemap index for a locale. Throws when Agility can't be reached and there is no index yet.
 * `index.missing` is true when the Fetch API returned no sitemap at all.
 */
export const getSitemapIndex = async ({ locale, preview, channelName = agilityConfig.channelName }: { locale: string; preview: boolean; channelName?: string }): Promise<SitemapIndex> => {
	if (preview || !(cacheDuration > 0)) return perRequest(locale, preview, channelName)
	const key = `${channelName}:${locale}`
	const entry = store.entries.get(key)
	if (!entry) return refresh(key, locale, channelName)
	if (entry.expires < Date.now()) {
		refresh(key, locale, channelName).catch((error) => console.error("AgilityCMS => Sitemap refresh failed; serving the previous index.", error))
	}
	return entry.index
}

/** Forget the published index for a locale (all channels), so the next read downloads it again. */
export const dropSitemapIndex = (locale: string) => {
	const suffix = `:${locale}`
	store.entries.forEach((_, key) => {
		if (key.endsWith(suffix)) store.entries.delete(key)
	})
}

/**
 * The few sitemap entries the page's JSON-LD breadcrumb needs (@agility/geo reads only the node at
 * the page path and at each of its ancestors, matched case-insensitively), instead of the whole
 * sitemap.
 */
// Passed straight to AgilityJsonLd, whose node type differs from lib/types/SitemapNode (menuText)
export const getBreadcrumbSitemap = (index: SitemapIndex, path: string | undefined): Record<string, any> => {
	const out: Record<string, any> = {}
	const normalized = (path || "/").trim().replace(/\/+$/, "")
	let current = ""
	for (const segment of normalized.split("/").filter(Boolean)) {
		current += "/" + segment
		const node = index.getIgnoreCase(current)
		if (node) out[node.path || current] = node
	}
	return out
}
