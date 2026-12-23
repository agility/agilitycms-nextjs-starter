import { applyPreviewHeaders, validatePreview } from "@agility/nextjs/node";
import { getDynamicPageURL } from "lib/cms/getDynamicPageURL";
import { draftMode } from 'next/headers'
import { NextRequest, NextResponse } from "next/server";
import { sameOriginPath } from "lib/preview/sameOriginPath";


/**
 * This endpoint is used as a rewrite for preview requests from middleware.
 * Therefore, the URL will be the original preview request url...
 * @param request
 * @param res
 * @returns
 */
export async function GET(request: NextRequest) {

	const searchParams = request.nextUrl.searchParams

	const agilityPreviewKey = searchParams.get("agilitypreviewkey") || ""

	//locale is also passed in the querystring on preview requests
	const locale = searchParams.get("lang")
	const slug = searchParams.get("slug") || "/"

	const ContentID = searchParams.get('ContentID')

	//without a security key the expected preview key is built from an empty value, so refuse preview
	if (!process.env.AGILITY_SECURITY_KEY) {
		console.error("Preview is turned off: AGILITY_SECURITY_KEY is not set.")
		return applyPreviewHeaders(NextResponse.json({ message: "Preview is not configured on this site." }, { status: 401 }));
	}

	//validate our preview key, also validate the requested page to preview exists
	const validationResp = await validatePreview({
		agilityPreviewKey,
		slug
	});

	console.log("validationResp", validationResp)

	if (validationResp.error) {
		return applyPreviewHeaders(NextResponse.json({ message: validationResp.message }, { status: 401 }));
	}

	let previewUrl = slug;

	//if we have a content id, get the dynamic page url for it
	if (ContentID) {
		const dynamicPath = await getDynamicPageURL({ contentID: Number(ContentID), preview: true, slug: slug || undefined });
		if (dynamicPath) {
			previewUrl = dynamicPath;
		}

	}

	//enable draft/preview mode
	(await draftMode()).enable()

	// Redirect to the page being previewed, always on this site
	const url = new URL(sameOriginPath(previewUrl, "1"), request.nextUrl.origin);

	// The redirect goes to the page's clean URL, without the preview key in it
	return applyPreviewHeaders(NextResponse.redirect(url, 307), { entryRedirect: true });
}