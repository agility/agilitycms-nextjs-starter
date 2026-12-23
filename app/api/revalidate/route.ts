import { revalidatePath, revalidateTag } from "next/cache";
import { NextRequest, NextResponse } from "next/server";
import { dropSitemapIndex } from "lib/cms/getSitemapIndex";
import { readAgilityWebhook } from "lib/webhooks/readAgilityWebhook";

interface IRevalidateRequest {
	state: string,
	instanceGuid: string
	languageCode: string
	referenceName?: string
	contentID?: number
	contentVersionID?: number
	pageID?: number
	pageVersionID?: number
	changeDateUTC: string
}

/**
 * Agility CMS publish webhook (Settings > Webhooks in Agility CMS).
 *
 * Turn on secure delivery for the webhook in Agility CMS and put its secret (whsec_...) in
 * AGILITY_WEBHOOK_SECRET: every request must then carry a valid signature. Without the variable,
 * unsigned requests are accepted, so anyone who knows this URL can make the site refetch content.
 */
export async function POST(req: NextRequest) {

	//read the body, checking the signature when AGILITY_WEBHOOK_SECRET is set
	const webhook = await readAgilityWebhook<IRevalidateRequest>(req, "AGILITY_WEBHOOK_SECRET")
	if (!webhook.ok) return webhook.response
	const data = webhook.body


	//only process publish events
	if (data.state === "Published") {

		//revalidate the correct tags based on what changed
		if (data.referenceName) {
			//content item change
			const itemTag = `agility-content-${data.referenceName}-${data.languageCode}`
			const listTag = `agility-content-${data.contentID}-${data.languageCode}`
			revalidateTag(itemTag, "max")
			revalidateTag(listTag, "max")
			console.log("Revalidating content tags:", itemTag, listTag)
		} else if (data.pageID !== undefined && data.pageID > 0) {
			//page change
			const pageTag = `agility-page-${data.pageID}-${data.languageCode}`
			revalidateTag(pageTag, "max")


			//also revalidate the sitemaps
			const sitemapTagFlat = `agility-sitemap-flat-${data.languageCode}`
			const sitemapTagNested = `agility-sitemap-nested-${data.languageCode}`
			revalidateTag(sitemapTagFlat, "max")
			revalidateTag(sitemapTagNested, "max")

			//the in-process sitemap index (lib/cms/getSitemapIndex.ts) isn't a fetch, so a tag can't clear it:
			//drop it here. Only this server instance hears the webhook; other instances refresh within
			//AGILITY_FETCH_CACHE_DURATION seconds (default 60), the same window the pages already use.
			dropSitemapIndex(data.languageCode)

			console.log("Revalidating page and sitemap tags:", pageTag, sitemapTagFlat, sitemapTagNested)
		}
	}

	return NextResponse.json({ message: "OK" }, { status: 200 });


}