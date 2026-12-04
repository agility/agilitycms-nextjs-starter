import "server-only";
import { cache } from "react"
import agility from "@agility/content-fetch"
import { agilityConfig } from "@agility/nextjs"
import type { AgilityPageProps, AgilitySitemapNode } from "@agility/nextjs"
import { getAgilityContext } from "./getAgilityContext";
import { getSitemapIndex } from "./getSitemapIndex"

export interface PageProps {
	params: Promise<{ slug: string[] }>
	searchParams?: Promise<{ [key: string]: string | string[] | undefined }>
}

const isDevelopmentMode = process.env.NODE_ENV === "development"
const cacheDuration = agilityConfig.defaultCacheDuration

/**
 * Resolve the Agility page for a path: the same steps and result as `getAgilityPageProps` from
 * @agility/nextjs/node (sitemap node -> page -> dynamic item), but the node comes from the
 * in-process sitemap index (./getSitemapIndex.ts) instead of a full flat-sitemap download and parse
 * on every call. Deduplicated per request, so generateMetadata and the page share one result.
 */
const resolvePage = cache(async (path: string, preview: boolean, locale: string): Promise<AgilityPageProps> => {
	const languageCode = (locale || agilityConfig.locales[0]).toLowerCase()
	const channelName = agilityConfig.channelName
	const isPreview = preview || isDevelopmentMode

	if (agilityConfig.debug || isDevelopmentMode) {
		console.log(`AgilityCMS => getAgilityPage [${languageCode}] [${path}]`)
	}

	const index = await getSitemapIndex({ locale: languageCode, preview: isPreview, channelName })

	let notFound = false
	if (index.missing) {
		console.warn(`AgilityCMS => WARNING: No sitemap found for '${channelName}.'`)
		notFound = true
	}

	//the home page ("/") is the sitemap's first node; every other path is an exact match
	let pageInSitemap: AgilitySitemapNode | null = null
	if (!index.missing) {
		const node = path === "/" ? (index.firstPath !== undefined ? index.get(index.firstPath) : undefined) : index.get(path)
		pageInSitemap = (node ?? null) as unknown as AgilitySitemapNode | null
	}

	//throwOnError: a 404 is "not found", any other failure throws (see getAgilitySDK.ts)
	const client = agility.getApi({
		guid: agilityConfig.guid,
		apiKey: isPreview ? agilityConfig.previewAPIKey : agilityConfig.fetchAPIKey,
		isPreview,
		debug: agilityConfig.debug,
		throwOnError: true,
	})

	let page: AgilityPageProps["page"] = undefined
	let dynamicPageItem: any = null
	if (pageInSitemap) {
		client.config.fetchConfig = cacheDuration > 0
			? { next: { tags: [`agility-page-${pageInSitemap.pageID}-${languageCode}`], revalidate: cacheDuration } }
			: { cache: "no-store" }
		page = await client.getPage({ pageID: pageInSitemap.pageID, languageCode, contentLinkDepth: 0, expandAllContentLinks: true })
	} else {
		console.warn(`AgilityCMS => Page [${path}] not found in sitemap channel '${channelName}.' .`)
		notFound = true
	}

	if (!page && pageInSitemap) {
		console.warn(`AgilityCMS => page [${path}] with id [${pageInSitemap.pageID}] was not able to be accessed.`)
		notFound = true
	}

	let pageTemplateName: string | null = null
	if (!notFound && pageInSitemap && page) {
		const contentID = pageInSitemap.contentID
		if (contentID !== undefined && contentID > 0) {
			dynamicPageItem = await client.getContentItem({ contentID, languageCode })
		}
		pageTemplateName = page.templateName.replace(/[^0-9a-zA-Z]/g, "")
	}

	return {
		sitemapNode: pageInSitemap as AgilitySitemapNode,
		page,
		dynamicPageItem,
		pageTemplateName,
		globalData: {},
		languageCode,
		channelName,
		isPreview,
		isDevelopmentMode,
		notFound,
	}
})

/**
 * Get a page with caching information added.
 * @param param0
 * @returns
 */
export const getAgilityPage = async ({ params }: PageProps) => {

	const awaitedParams = await params
	const { isPreview: preview, locale } = await getAgilityContext()

	const slug = awaitedParams.slug ? awaitedParams.slug : [""]

	//the path, built as getAgilityPageProps builds it
	const path = slug.map((s) => "/" + s).join("")

	return resolvePage(path, preview, locale)

}
