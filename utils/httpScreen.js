import got from 'got'
import { combineRgb } from '@companion-module/base'

export const getScreenFormatData = (list, instance) => {
	const playPresets = {}
	instance.log('debug', 'Get and parse Screen data')
	instance.log('info', 'La La La 11')
	instance.log('info', 'screenSelect: ' + JSON.stringify(instance.screenSelect))
	for (let i = 1; i <= list.length; i++) {
		const item = list[i - 1]
		const screen = {
			type: 'button',
			category: 'Screens',
			name: item.general.name,
			screenId: item.screenId,
			style: {
				text: item.general.name,
				size: 'auto',
				color: combineRgb(0, 0, 0),
				bgcolor: combineRgb(0, 255, 0),
			},
			steps: [
				{
					down: [
						{
							actionId: 'toggleScreen',
							options: {
								screenId: item.screenId,
							},
						},
					],
				},
			],
			feedbacks: [
				{
					feedbackId: 'screenSelected',
					style: {
						bgcolor: combineRgb(255, 0, 0),
					},
					options: {
						screenId: item.screenId,
						type: item.screenIdObj.type,
						name: item.general.name,
					},
				},
			],
		}

		playPresets['screen-play' + item.screenId] = screen

		instance.screenSelect[item.screenId] = item.select
	}

	return playPresets
}

// COMMENTED OUT - Screen selection is handled by PixelHue internally via UCenter API
// Get the T-bar status which shows which screens are actually selected for take
// export const getScreenTbarStatus = async (url, token, event) => {
// 	try {
// 		event.log('info', 'Getting screen T-bar (selection) status from API')
// 		const res = await got
// 			.get(`${url}/v1/screen/selected/tbar`, {
// 				headers: {
// 					Authorization: token,
// 					ip: event.config?.UCenterFlag?.ip,
// 					port: event.config?.UCenterFlag?.port,
// 					protocol: event.config?.UCenterFlag?.protocol,
// 				},
// 				https: {
// 					rejectUnauthorized: false,
// 				},
// 			})
// 			.json()
// 		
// 		event.log('info', `T-bar status response: ${JSON.stringify(res)}`)
// 		return res
// 	} catch (error) {
// 		event.log('warn', `getScreenTbarStatus failed: ${error.message}`)
// 		return null
// 	}
// }

export const getScreenPresets = async (url, token, event) => {
	// Try /v1/screen endpoint first (might have better selection data)
	try {
		const res = await got
			.get(`${url}/v1/screen`, {
				headers: {
					Authorization: token,
					ip: event.config?.UCenterFlag?.ip,
					port: event.config?.UCenterFlag?.port,
					protocol: event.config?.UCenterFlag?.protocol,
				},
				https: {
					rejectUnauthorized: false,
				},
			})
			.json()
		
		return res
	} catch (error) {
		// Fallback to list-detail
		const res = await got
			.get(`${url}/v1/screen/list-detail`, {
				headers: {
					Authorization: token,
					ip: event.config?.UCenterFlag?.ip,
					port: event.config?.UCenterFlag?.port,
					protocol: event.config?.UCenterFlag?.protocol,
				},
				https: {
					rejectUnauthorized: false,
				},
			})
			.json()
		
		return res
	}
}
