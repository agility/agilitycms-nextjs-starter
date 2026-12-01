import type { SitemapNode } from "lib/types/SitemapNode"

/**
 * A compact, lossless index of an Agility flat sitemap.
 *
 * WHY: the flat sitemap lists every page AND every dynamic page item. A dynamic list page
 * (e.g. /blog/{post}) adds one node per item, and if the same list backs several dynamic pages
 * (/blog, /news, /sports …) every item appears once per section. A site with ~2,000 articles under
 * 15 sections has 30,000+ nodes and a 13+ MB sitemap. Reading the whole object on every render is
 * what makes large sites slow and run out of memory:
 *   - Next's fetch data cache refuses entries over 2 MB, so a large sitemap is downloaded and
 *     parsed again on EVERY call, and a page made several calls (metadata, page, JSON-LD, listings).
 *   - With Cache Components ("use cache") every cache hit decodes a new copy.
 *
 * This index keeps each dynamic item's text once per content item, plus per-section exceptions, so
 * a 13.5 MB sitemap becomes ~2 MB of heap. It is held once per server process (./getSitemapIndex.ts)
 * and callers read single nodes or short lists.
 *
 * Lossless: a dynamic node that doesn't fit its section's shape (a different pageID, visibility,
 * path, name or extra properties) is kept whole as an ordinary node, so `toArray()` always rebuilds
 * the original sitemap exactly, in its original order.
 */

type ItemText = { title: string; name: string; menuText: string }

interface Section {
	pageID: number
	visible: SitemapNode["visible"]
	/** lower-cased item name -> contentID */
	members: Map<string, number>
	/** contentIDs already in this section (a second node for one is stored whole) */
	contentIDs: Set<number>
	/** per-section exceptions to the shared item text */
	overrides: Map<number, Partial<ItemText>>
}

/** Original order: an ordinary node's path, or [section parent path, contentID] for a dynamic item. */
type OrderEntry = string | [string, number]

const parentOf = (path: string) => {
	const i = path.lastIndexOf("/")
	return i > 0 ? path.slice(0, i) : ""
}

export class SitemapIndex {
	/** Ordinary nodes (pages, folders, redirects, and dynamic nodes that don't fit their section), by stored path */
	private pages = new Map<string, SitemapNode>()
	/** lower-cased path -> stored path (the LAST one in sitemap order, as a case-insensitive object lookup would keep) */
	private pagesLower = new Map<string, string>()
	/** Dynamic list sections by stored parent path */
	private sections = new Map<string, Section>()
	/** lower-cased parent path -> stored parent path */
	private sectionsLower = new Map<string, string>()
	/** Shared item text per contentID (first section seen) */
	private items = new Map<number, ItemText>()
	/** contentID -> path of the first / last node with that contentID, in sitemap order */
	private firstByContent = new Map<number, string>()
	private lastByContent = new Map<number, string>()
	private order: OrderEntry[] = []

	/** The sitemap's first key (getAgilityPageProps serves it at "/") */
	readonly firstPath: string | undefined
	readonly size: number
	/** True when the Fetch API returned no sitemap at all (null / undefined) */
	readonly missing: boolean

	constructor(raw: Record<string, SitemapNode> | null | undefined) {
		this.missing = !raw
		const keys = Object.keys(raw ?? {})
		this.firstPath = keys[0]
		this.size = keys.length
		for (const key of keys) {
			const node = raw![key]
			const entry = this.addDynamic(key, node)
			if (entry) {
				this.order.push(entry)
			} else {
				this.pages.set(key, node)
				this.pagesLower.set(key.toLowerCase(), key)
				this.order.push(key)
			}
			const contentID = node?.contentID
			if (typeof contentID === "number" && contentID > 0) {
				if (!this.firstByContent.has(contentID)) this.firstByContent.set(contentID, key)
				this.lastByContent.set(contentID, key)
			}
		}
	}

	/** Store a dynamic item node in its section. Null when it doesn't fit (it is then stored whole). */
	private addDynamic(key: string, node: SitemapNode): [string, number] | null {
		const contentID = node?.contentID
		if (!(typeof contentID === "number" && contentID > 0) || node.isFolder || node.redirect !== null) return null
		const parent = parentOf(key)
		if (!parent || key !== node.path || key !== `${parent}/${node.name}`) return null

		let section = this.sections.get(parent)
		if (!section) {
			section = { pageID: node.pageID, visible: { menu: node.visible?.menu, sitemap: node.visible?.sitemap }, members: new Map(), contentIDs: new Set(), overrides: new Map() }
			this.sections.set(parent, section)
			this.sectionsLower.set(parent.toLowerCase(), parent)
		}
		const lowerName = node.name.toLowerCase()
		if (
			node.pageID !== section.pageID ||
			node.visible?.menu !== section.visible.menu ||
			node.visible?.sitemap !== section.visible.sitemap ||
			Object.keys(node).length !== 9 ||
			Object.keys(node.visible ?? {}).length !== 2 ||
			typeof node.title !== "string" ||
			typeof node.menuText !== "string" ||
			section.members.has(lowerName) ||
			section.contentIDs.has(contentID)
		)
			return null

		const shared = this.items.get(contentID)
		if (!shared) {
			this.items.set(contentID, { title: node.title, name: node.name, menuText: node.menuText as unknown as string })
		} else {
			const diff: Partial<ItemText> = {}
			if (shared.title !== node.title) diff.title = node.title
			if (shared.name !== node.name) diff.name = node.name
			if (shared.menuText !== (node.menuText as unknown as string)) diff.menuText = node.menuText as unknown as string
			if (Object.keys(diff).length) section.overrides.set(contentID, diff)
		}
		section.members.set(lowerName, contentID)
		section.contentIDs.add(contentID)
		return [parent, contentID]
	}

	private build(parent: string, section: Section, contentID: number): SitemapNode {
		const text = { ...this.items.get(contentID)!, ...section.overrides.get(contentID) }
		// same key order as the Fetch API, so a rebuilt node serialises identically
		return {
			title: text.title,
			name: text.name,
			pageID: section.pageID,
			menuText: text.menuText as unknown as number,
			visible: { menu: section.visible.menu, sitemap: section.visible.sitemap },
			path: `${parent}/${text.name}`,
			redirect: null,
			isFolder: false,
			contentID,
		}
	}

	/** The node stored at exactly this path (case-sensitive, like a lookup on the sitemap object). */
	get(path: string): SitemapNode | undefined {
		const page = this.pages.get(path)
		if (page) return page
		const parent = parentOf(path)
		const section = this.sections.get(parent)
		if (!section) return undefined
		const contentID = section.members.get(path.slice(parent.length + 1).toLowerCase())
		if (contentID === undefined) return undefined
		const node = this.build(parent, section, contentID)
		return node.path === path ? node : undefined
	}

	/** The node at this path, matched case-insensitively (ordinary nodes first, then dynamic items). */
	getIgnoreCase(path: string): SitemapNode | undefined {
		const lower = path.toLowerCase()
		const stored = this.pagesLower.get(lower)
		if (stored) return this.pages.get(stored)
		const parent = this.sectionsLower.get(parentOf(lower))
		if (parent === undefined) return undefined
		const section = this.sections.get(parent)!
		const contentID = section.members.get(lower.slice(lower.lastIndexOf("/") + 1))
		return contentID === undefined ? undefined : this.build(parent, section, contentID)
	}

	/** Path of the first (or last) node, in sitemap order, for a content item. */
	pathForContent(contentID: number, which: "first" | "last" = "first"): string | undefined {
		return (which === "first" ? this.firstByContent : this.lastByContent).get(contentID)
	}

	/** Every node in the original order. Builds them all: use only where the whole list is really needed (build time). */
	toArray(): SitemapNode[] {
		return this.order.map((e) => (typeof e === "string" ? this.pages.get(e)! : this.build(e[0], this.sections.get(e[0])!, e[1])))
	}
}
