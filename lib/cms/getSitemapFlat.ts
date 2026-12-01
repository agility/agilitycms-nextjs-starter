import getAgilitySDK from "lib/cms/getAgilitySDK"

import { SitemapFlatRequestParams } from "@agility/content-fetch/dist/methods/getSitemapFlat"

/**
 * Get the flat sitemap for the given language code, with caching information added.
 *
 * NOTE: don't call this while rendering a page. The flat sitemap has one node per page AND per
 * dynamic page item, so on a large site it's many MB, and Next's fetch cache refuses entries over
 * 2 MB, so every call downloads and parses it again. For a node, a dynamic item's URL or the
 * breadcrumb entries, use the sitemap index in ./getSitemapIndex.ts. This is for whole-sitemap jobs
 * such as building sitemap.xml.
 * @param params
 * @returns
 */
export const getSitemapFlat = async (params: SitemapFlatRequestParams) => {


	const agilitySDK = await getAgilitySDK()

	agilitySDK.config.fetchConfig = {
		next: {
			tags: [`agility-sitemap-flat-${params.languageCode || params.locale}`],
			revalidate: 60,
		},
	}

	return await agilitySDK.getSitemapFlat(params)

}