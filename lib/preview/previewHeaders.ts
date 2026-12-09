import type { NextRequest, NextResponse } from "next/server"

/**
 * Headers for preview (draft mode) responses: keep preview pages out of search engines,
 * and don't send the page's URL to other sites in the Referer header.
 *
 * The same helpers are being added to @agility/nextjs (applyPreviewHeaders, isDraftModeRequest
 * in "@agility/nextjs/node"). Once the starter is on that version, import them from there
 * and delete this file.
 */
export const previewResponseHeaders: Readonly<Record<string, string>> = Object.freeze({
	"X-Robots-Tag": "noindex, nofollow",
	"Referrer-Policy": "no-referrer",
})

/** The cookie Next.js sets while draft mode is on. */
export const draftModeCookieName = "__prerender_bypass"

/** Sets the preview headers on a response and returns it. */
export function applyPreviewHeaders<T extends Response | NextResponse>(response: T): T {
	for (const [name, value] of Object.entries(previewResponseHeaders)) {
		response.headers.set(name, value)
	}
	return response
}

/**
 * Whether the request carries the draft mode cookie. draftMode() isn't available in middleware.
 * The cookie isn't validated here, so only use this for things that are safe to apply to anyone.
 */
export function isDraftModeRequest(request: NextRequest): boolean {
	return request.cookies.has(draftModeCookieName)
}
