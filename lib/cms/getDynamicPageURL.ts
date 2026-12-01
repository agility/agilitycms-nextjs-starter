import "server-only";
import { agilityConfig } from "@agility/nextjs"
import { getSitemapIndex } from "./getSitemapIndex"

/**
 * The path of the first sitemap node for a content item (a dynamic page), or null.
 *
 * Same arguments and result as `getDynamicPageURL` from @agility/nextjs/node, but read from the
 * in-process sitemap index (./getSitemapIndex.ts) instead of downloading the full flat sitemap.
 * `slug` is accepted for compatibility and, as in the package, not used.
 */
export const getDynamicPageURL = async ({ contentID, preview, locale }: { contentID: number; preview: boolean; slug?: string; locale?: string }): Promise<string | null> => {
	const isPreview = preview || process.env.NODE_ENV === "development"
	const defaultLocale = agilityConfig.locales[0]
	let languageCode = !locale ? defaultLocale : agilityConfig.locales.find((l) => l.toLowerCase() === locale.toLowerCase())
	if (!languageCode) {
		console.warn(`AgilityCMS => Locale ${locale} not found in locales array.`)
		languageCode = defaultLocale
	}
	const index = await getSitemapIndex({ locale: languageCode, preview: isPreview })
	return index.pathForContent(Number(contentID), "first") ?? null
}
