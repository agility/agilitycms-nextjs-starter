import "server-only";

import agility, { ApiClientInstance } from '@agility/content-fetch'
import { draftMode } from 'next/headers';
import { strictClient } from './strictClient';



const getAgilitySDK = async () => {

	//get the preview data
	const isDevelopmentMode = process.env.NODE_ENV === "development"
	const { isEnabled:isDraftMode} = await draftMode()
	const isPreview = isDevelopmentMode || isDraftMode

	const apiKey = isPreview ? process.env.AGILITY_API_PREVIEW_KEY : process.env.AGILITY_API_FETCH_KEY

	//strict: a failed request (5xx, timeout, network) throws instead of looking like a 404 (see strictClient.ts)
	return strictClient(agility.getApi({
		guid: process.env.AGILITY_GUID,
		apiKey,
		isPreview
	}));



}

export default getAgilitySDK