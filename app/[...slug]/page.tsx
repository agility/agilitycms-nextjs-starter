import { getPageTemplate } from "components/agility-pages"
import { PageProps, getAgilityPage } from "lib/cms/getAgilityPage"
import { getAgilityContext } from "lib/cms/getAgilityContext"

import { Metadata, ResolvingMetadata } from "next"

import { resolveAgilityMetaData } from "lib/cms-content/resolveAgilityMetaData"
import NotFound from "./not-found"
import InlineError from "components/common/InlineError"
import { notFound } from "next/navigation"
import { getPageScripts } from "lib/cms-content/getPageScripts"
import { JsonLdScripts, PageScripts } from "components/common/PageScripts"
import { AgilityJsonLd } from "@agility/nextjs/geo"
import { getBreadcrumbSitemap, getSitemapIndex } from "lib/cms/getSitemapIndex"
import { getPageUrl } from "lib/cms-content/getSiteUrl"

export const revalidate = 60
export const runtime = "nodejs"
export const dynamic = "force-static"

/**
 * Generate the list of pages that we want to generate a build time.
 */
export async function generateStaticParams() {
	const isDevelopmentMode = process.env.NODE_ENV === "development";
	const isPreview = isDevelopmentMode;
	const languageCode = process.env.AGILITY_LOCALES || "en-us";

	// Every page in the sitemap except the first (served at "/"), folders and redirects.
	// Read from the sitemap index (lib/cms/getSitemapIndex.ts), the same copy renders use.
	const index = await getSitemapIndex({ locale: languageCode, preview: isPreview });

	const paths = index.toArray()
		.filter((node, i) => {
			if (node.redirect !== null || node.isFolder === true || i === 0) return false;
			return true;
		})
		.map((node) => {
			return {
				slug: node.path.split("/").slice(1),
			};
		});

	console.log("Pre-rendering", paths.length, "static paths.");
	return paths;
}

/**
 * Generate metadata for this page
 */
export async function generateMetadata(
	props: PageProps,
	parent: ResolvingMetadata
): Promise<Metadata> {
	const { params } = props;  // Remove the 'await' here

	const { locale, sitemap, isDevelopmentMode, isPreview } = await getAgilityContext();
	const agilityData = await getAgilityPage({ params });
	if (!agilityData.page) return {};
	return await resolveAgilityMetaData({
		agilityData,
		path: getPagePath((await params).slug),
		locale,
		sitemap,
		isDevelopmentMode,
		isPreview,
		parent,
	});
}
export default async function Page({ params }: PageProps) {

	const agilityData = await getAgilityPage({ params });
	if (!agilityData.page) notFound();

	const AgilityPageTemplate = getPageTemplate(agilityData.pageTemplateName || "");

	// JSON-LD and scripts from Additional Header Markup (the page's, then a dynamic item's own)
	// and the page's Scripts fields
	// (generateMetadata can't output <script> tags, so they are rendered with the page)
	const { jsonLd, headScripts, bodyScripts } = getPageScripts(agilityData.page, agilityData.dynamicPageItem);

	// The page's schema.org structured data, built from its SEO and GEO fields: the WebPage (typed by
	// the page's schema type), a BreadcrumbList from the sitemap, and the editor's structured data.
	// On a dynamic page the item's own GEO fields are used too (its schema type and AI settings,
	// else the dynamic page's; its own summary and structured data only).
	// Only the entries the breadcrumb reads (the page and its ancestors), not the whole sitemap.
	const { locale, isPreview } = await getAgilityContext();
	const pagePath = getPagePath((await params).slug);
	const sitemapIndex = await getSitemapIndex({ locale: agilityData.languageCode || locale, preview: isPreview });
	const sitemapFlat = getBreadcrumbSitemap(sitemapIndex, agilityData.sitemapNode?.path || pagePath);

	return (
		<>
			<AgilityJsonLd
				page={agilityData.page}
				item={agilityData.dynamicPageItem}
				url={getPageUrl(pagePath)}
				path={agilityData.sitemapNode?.path}
				locale={agilityData.languageCode || locale}
				sitemap={sitemapFlat}
			/>
			<JsonLdScripts jsonLd={jsonLd} />
			<PageScripts scripts={headScripts} />
			<div data-agility-page={agilityData.page?.pageID} data-agility-dynamic-content={agilityData.sitemapNode.contentID}>
				{AgilityPageTemplate ? (
					<AgilityPageTemplate {...agilityData} />
				) : (
					<InlineError message={`No template found for page template name: ${agilityData.pageTemplateName}`} />
				)}
			</div>
			<PageScripts scripts={bodyScripts} />
		</>
	);
}

/** The path a page is served at, from the catch-all route's slug (`/` for the home page). */
const getPagePath = (slug: string[] | undefined): string => {
	const segments = (slug || []).filter(Boolean)
	return segments.length > 0 ? `/${segments.join("/")}` : "/"
}
