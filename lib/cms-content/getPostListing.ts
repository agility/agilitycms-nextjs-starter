import { DateTime } from "luxon"
import getAgilitySDK from "../cms/getAgilitySDK"
import { ContentList } from "@agility/content-fetch"
import { ImageField } from "@agility/nextjs"
import { getContentList } from "lib/cms/getContentList"
import { getSitemapIndex } from "lib/cms/getSitemapIndex"
import { getAgilityContext } from "lib/cms/getAgilityContext"

export interface IPostMin {

	contentID: number
	title: string
	date: string
	url: string
	category: string
	image: ImageField
}

interface LoadPostsProp {
	sitemap: string
	locale: string
	skip: number
	take: number
}

/**
 * Get a list of posts and resolve the URLs for each post from the sitemap.
 * @param param0
 * @returns
 */
export const getPostListing = async ({ sitemap, locale, skip, take }: LoadPostsProp) => {


	try {
		// the sitemap index (lib/cms/getSitemapIndex.ts) resolves each post's URL without reading the whole sitemap
		const { isPreview } = await getAgilityContext()
		const sitemapIndex = await getSitemapIndex({ locale, preview: isPreview, channelName: sitemap })

		// get posts...
		// `fields`: only the fields the listing shows come back, not each post's full content
		// (about a tenth of the response on the starter's posts). Add a field here before reading it below.
		let rawPosts: ContentList = await getContentList({
			referenceName: "posts",
			languageCode: locale,
			contentLinkDepth: 2,
			take,
			skip,
			locale,
			fields: "fields.title,fields.date,fields.category,fields.image",
		})

		// resolve dynamic urls

		const posts: IPostMin[] = rawPosts.items.map((post: any) => {
			//category
			const category = post.fields.category?.fields.title || "Uncategorized"

			// date
			const date = DateTime.fromJSDate(new Date(post.fields.date)).toFormat("LLL. dd, yyyy")

			// url
			// the LAST sitemap node for this post, as the old full-sitemap scan picked
			const url = sitemapIndex.pathForContent(post.contentID, "last") || "#"

			// post image src
			let imageSrc = post.fields.image.url

			// post image alt
			let imageAlt = post.fields.image?.label || null

			return {
				contentID: post.contentID,
				title: post.fields.title,
				date,
				url,
				category,
				image: post.fields.image
			}
		})

		return {
			posts,
		}
	} catch (error) {
		throw new Error(`Error loading data for PostListing: ${error}`)
	}
}
