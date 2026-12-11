"use server";
import { getDynamicPageURL } from 'lib/cms/getDynamicPageURL';
import { draftMode } from 'next/headers'
import { NextRequest, NextResponse } from "next/server";
import { applyPreviewHeaders } from "@agility/nextjs/node";
import { sameOriginPath } from "lib/preview/sameOriginPath";

export async function GET(request: NextRequest) {

	const searchParams = request.nextUrl.searchParams

	const slug = searchParams.get('slug');
	const ContentID = searchParams.get('ContentID');

	//disable draft/preview mode
	(await draftMode()).disable()

	let path = slug || '/';

	if (ContentID) {
		const dynamicPath = await getDynamicPageURL({ contentID: Number(ContentID), preview: false, slug: slug || undefined });
		if (dynamicPath) {
			path = dynamicPath;
		}
	}

	// Always back onto this site, without the preview flag
	const url = new URL(sameOriginPath(path), request.nextUrl.origin);

	// Redirect to the url
	return applyPreviewHeaders(NextResponse.redirect(url, 307))

}