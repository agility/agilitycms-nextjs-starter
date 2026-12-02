import { getDynamicPageURL } from "lib/cms/getDynamicPageURL";
import { NextRequest, NextResponse } from "next/server";
import { draftMode } from "next/headers"

export async function GET(req: NextRequest) {

	const searchParams = req.nextUrl.searchParams
	const contentIDStr = searchParams.get("ContentID") as string
	const contentID = parseInt(contentIDStr)
	const { isEnabled: preview } = await draftMode()
	
	if (!isNaN(contentID) && contentID > 0) {
		//*** this is a dynamic page request ***
		//get the slug for this page based on the sitemap and redirect there
		const dynamicPath = await getDynamicPageURL({ contentID, preview, slug: "" })
		if (dynamicPath) {
			//getDynamicPageURL returns a path ("/blog/my-post"); NextResponse.redirect needs an absolute URL
			const redirectUrl = new URL(dynamicPath, req.nextUrl.origin)
			return NextResponse.redirect(redirectUrl, 307)
		}
	}

	//if we get here, it's a 404
	return NextResponse.json({ message: "Not Found" }, { status: 404 })

}