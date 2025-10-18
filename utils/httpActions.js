import got from 'got'
import { HTTP_PRESET_TYPE } from './constant.js'
import { handleReqWithToken, deal8273 } from './index.js'

async function getTakeReq(token) {
	// Device doesn't support screen/selected/take (error 8213)
	// Must use /v1/screen/take with array of all screens
	// PixelHue handles which screens actually take based on its internal state
	const takeData = {
		direction: 0,
		effectSelect: 0,
		switchEffect: {
			time: 500,
			type: 1,
		},
	}

	const headers = {
		Authorization: token,
		ip: this.config?.UCenterFlag?.ip,
		port: this.config?.UCenterFlag?.port,
		protocol: this.config?.UCenterFlag?.protocol,
	}

	try {
		this.log('info', 'Executing take operation')
		
		// Build array of all available screens
		const screenArray = (this.screenList || []).map(screen => ({
			screenId: screen.screenId,
			guid: screen.guid,
			...takeData
		}))
		
		if (screenArray.length === 0) {
			this.log('error', 'No screens available for take')
			return { code: -1, message: 'No screens available' }
		}
		
		this.log('debug', `Sending take to ${screenArray.length} screens`)
		
		const res = await got.put(`${this.config.baseURL}/v1/screen/take`, {
			headers: headers,
			https: {
				rejectUnauthorized: false,
			},
			json: screenArray,
			timeout: {
				request: 30000,
			},
			retry: {
				limit: 0,
			},
		})
		
		// Parse response
		let responseData
		try {
			responseData = JSON.parse(res.body)
		} catch {
			responseData = res.body
		}
		
		this.log('info', `Take response: ${JSON.stringify(responseData)}`)
		
		if (responseData?.code === 0) {
			this.log('info', 'Take executed successfully')
		} else {
			this.log('error', `Take returned code ${responseData?.code}: ${responseData?.message}`)
		}
		
		return responseData
	} catch (error) {
		this.log('error', `Take failed: ${error.message}`)
		return { code: -1, message: error.message, error: true }
	}
}

async function getCutReq(token, event, direction) {
	const obj = {
		direction: +direction || 0,
	}
	const res = await got.put(`${this.config.baseURL}/v1/screen/selected/cut`, {
		headers: {
			Authorization: token,
			ip: this.config?.UCenterFlag?.ip,
			port: this.config?.UCenterFlag?.port,
			protocol: this.config?.UCenterFlag?.protocol,
		},
		https: {
			rejectUnauthorized: false,
		},
		json: obj,
	})
	return res
}

async function getFTBReq(token, event) {
	this.config.ftb = event.options.ftb
	this.checkFeedbacks('ftb')
	const obj = {
		ftb: {
			enable: Number(event.options.ftb),
			time: 700,
		},
	}
	const res = await got.put(`${this.config.baseURL}/v1/screen/selected/ftb`, {
		headers: {
			Authorization: token,
			ip: this.config?.UCenterFlag?.ip,
			port: this.config?.UCenterFlag?.port,
			protocol: this.config?.UCenterFlag?.protocol,
		},
		https: {
			rejectUnauthorized: false,
		},
		json: obj,
	})
	return res
}

async function getFreezeReq(token, event) {
	this.config.freeze = event.options.freeze
	this.checkFeedbacks('freeze')
	const obj = {
		freeze: Number(event.options.freeze),
	}
	const res = await got.put(`${this.config.baseURL}/v1/screen/selected/freeze`, {
		headers: {
			Authorization: token,
			ip: this.config?.UCenterFlag?.ip,
			port: this.config?.UCenterFlag?.port,
			protocol: this.config?.UCenterFlag?.protocol,
		},
		https: {
			rejectUnauthorized: false,
		},
		json: obj,
	})
	return res
}

async function getPresetReq(token, event) {
	// New UCenter API format for preset loading
	// targetRegion: 2 = PGM, 4 = PVW, 0 = Auto
	const obj = [{
		sn: this.config.sn,
		data: {
			presetId: String(event.options.presetId),
			serial: event.options.i || 1,
			targetRegion: event.options.sceneType || 4, // 4 = PVW, 2 = PGM
			auxiliary: {
				keyFrame: {
					enable: 0 // 0 = execute keyframe, 1 = don't execute
				},
				switchEffect: {
					type: 1,
					time: 500
				},
				effect: {
					enable: 0 // 0 = execute effect, 1 = don't execute
				}
			}
		}
	}]
	
	this.log('info', `getPresetReq (UCenter) - obj: ${JSON.stringify(obj)}`)
	
	try {
		// Try new UCenter API first
		const res = await got
			.post(`${this.config.baseURL}/v1/ucenter/preset/apply`, {
				headers: {
					Authorization: token,
					ip: this.config?.UCenterFlag?.ip,
					port: this.config?.UCenterFlag?.port,
					protocol: this.config?.UCenterFlag?.protocol,
				},
				https: {
					rejectUnauthorized: false,
				},
				json: obj,
				timeout: {
					request: 28000, // Match PixelFlow timeout
				},
			})
			.json()
		this.log('info', `Preset loaded successfully (UCenter): ${JSON.stringify(res)}`)
		return res
	} catch (error) {
		this.log('error', `UCenter preset/apply failed: ${error.message}`)
		
		// Fallback to old API
		this.log('info', 'Trying fallback: old preset/play API')
		const oldObj = {
			sceneType: event.options.sceneType,
			presetId: event.options.presetId,
		}
		const fallbackRes = await got
			.put(`${this.config.baseURL}/v1/preset/play`, {
				headers: {
					Authorization: token,
					ip: this.config?.UCenterFlag?.ip,
					port: this.config?.UCenterFlag?.port,
					protocol: this.config?.UCenterFlag?.protocol,
				},
				https: {
					rejectUnauthorized: false,
				},
				json: oldObj,
			})
			.json()
		this.log('info', `Preset loaded successfully (fallback): ${JSON.stringify(fallbackRes)}`)
		return fallbackRes
	}
}

async function getPresetToPgmReq(token, event) {
	// PixelHue now handles auto-take internally, so just load directly to Program
	const obj = [{
		sn: this.config.sn,
		data: {
			presetId: String(event.options.presetId),
			serial: event.options.i || 1,
			targetRegion: 2, // 2 = PGM (Program) - PixelHue handles auto-take internally now
			auxiliary: {
				keyFrame: {
					enable: 0
				},
				switchEffect: {
					type: 1,
					time: 500
				},
				effect: {
					enable: 0
				}
			}
		}
	}]
	
	this.log('info', `getPresetToPgmReq - Loading directly to Program: ${JSON.stringify(obj)}`)
	
	try {
		// Load preset directly to Program - PixelHue handles auto-take internally
		const res = await got
			.post(`${this.config.baseURL}/v1/ucenter/preset/apply`, {
				headers: {
					Authorization: token,
					ip: this.config?.UCenterFlag?.ip,
					port: this.config?.UCenterFlag?.port,
					protocol: this.config?.UCenterFlag?.protocol,
				},
				https: {
					rejectUnauthorized: false,
				},
				json: obj,
				timeout: {
					request: 28000,
				},
			})
			.json()
		
		this.log('info', `Preset loaded directly to Program: ${JSON.stringify(res)}`)
		return res
		
	} catch (error) {
		this.log('error', `Preset to PGM failed: ${error.message}`)
		throw error
	}
}

// COMMENTED OUT - Screen selection is handled by PixelHue internally via UCenter API
// async function getScreenReq(token, event) {
// 	const screenId = Number(event.options.screenId)
// 	const select = Number(event.options.select)
// 	const screenName = event.options.screenName || `Screen ${screenId}`
// 	
// 	this.log('info', `Screen ${screenId} (${screenName}): ${select === 1 ? 'SELECT' : 'DESELECT'}`)
//
// 	const obj = [
// 		{
// 			screenId: screenId,
// 			select: select,
// 			screenName: screenName,
// 		},
// 	]
// 	
// 	const res = await got
// 		.put(`${this.config.baseURL}/v1/screen/select`, {
// 			headers: {
// 				Authorization: token,
// 				ip: this.config?.UCenterFlag?.ip,
// 				port: this.config?.UCenterFlag?.port,
// 				protocol: this.config?.UCenterFlag?.protocol,
// 			},
// 			https: {
// 				rejectUnauthorized: false,
// 			},
// 			json: obj,
// 		})
// 		.json()
//
// 	this.log('info', `Screen select response: ${JSON.stringify(res)}`)
//
// 	if (res.code === 0) {
// 		// Update local screen selection tracking
// 		this.screenSelect[event.options.screenId] = select
// 		this.checkFeedbacks('screen')
// 		
// 		// Refresh screen data to get updated selection state
// 		await this.updateScreens()
// 		this.log('info', `Screen selection updated successfully`)
// 	}
//
// 	return res
// }

// Select layer
async function getLayerReq(token, event) {
	// for (let key in this.layerSelect) {
	// 	this.layerSelect[key] = false
	// }
	// this.layerSelect[event.options.layerId] = this.layerSelect[event.options.layerId] === 1 ? 0 : 1
	// this.checkFeedbacks('layer')
	// const obj = [
	// 	{
	// 		layerId: event.options.layerId,
	// 		selected: this.layerSelect[event.options.layerId] === 1 ? 0 : 1,
	// 	},
	// ]
	// const res = await got
	// 	.put(`${this.config.baseURL}/v1/layers/select`, {
	// 		headers: {
	// 			Authorization: token,
	// 			ip: this.config?.UCenterFlag?.ip,
	// 			port: this.config?.UCenterFlag?.port,
	// 			protocol: this.config?.UCenterFlag?.protocol,
	// 		},
	// 		https: {
	// 			rejectUnauthorized: false,
	// 		},
	// 		json: obj,
	// 	})
	// 	.json()
	// this.layerSelect[event.options.layerId] = this.layerSelect[event.options.layerId] === 1 ? 0 : 1
	// this.checkFeedbacks('layer')
	// return res
}

async function getLayersSourceReq(token, event) {
	let layerId = -1
	for (let key in this.layerSelect) {
		if (this.layerSelect[key] === 1) {
			layerId = key
		}
	}

	this.log('info', layerId)
	if (layerId === -1) return

	const obj = [
		{
			layerId: Number(layerId),
			source: {
				general: {
					sourceId: event.options.sourceId,
					sourceType: event.options.sourceType,
					relationId: 0,
				},
			},
		},
	]

	this.log('info', JSON.stringify(obj))
	const res = await got
		.put(`${this.config.baseURL}/v1/layers/source`, {
			headers: {
				Authorization: token,
				ip: this.config?.UCenterFlag?.ip,
				port: this.config?.UCenterFlag?.port,
				protocol: this.config?.UCenterFlag?.protocol,
			},
			https: {
				rejectUnauthorized: false,
			},
			json: obj,
		})
		.json()

	this.log('info', `The source was successfully cut ${JSON.stringify(res)}`)

	return res
}

async function setBringTo(token, event) {
	let layerId = -1
	for (let key in this.layerSelect) {
		if (this.layerSelect[key] === 1) {
			layerId = key
		}
	}

	this.log('info', layerId)

	if (layerId === -1) return

	const obj = [
		{
			layerId: Number(layerId),
			zorder: {
				type: 1,
				para: Number(event.options.bringId),
			},
		},
	]

	this.log('info', JSON.stringify(obj))
	const res = await got
		.put(`${this.config.baseURL}/v1/layers/zorder`, {
			headers: {
				Authorization: token,
				ip: this.config?.UCenterFlag?.ip,
				port: this.config?.UCenterFlag?.port,
				protocol: this.config?.UCenterFlag?.protocol,
			},
			https: {
				rejectUnauthorized: false,
			},
			json: obj,
		})
		.json()

	this.log('info', `putBringFarward: ${JSON.stringify(res)}`)

	return res
}

async function setSwapCopyReq(token, event) {
	this.config.swapCopy = event.options.swapCopy
	this.checkFeedbacks('swapCopy')
	const obj = {
		enable: +event.options.swapCopy,
	}
	this.log('info', `setSwapCopyReq: ${JSON.stringify(obj)}}`)
	const res = await got.put(`${this.config.baseURL}/v1/screen/global/swap`, {
		headers: {
			Authorization: token,
			ip: this.config?.UCenterFlag?.ip,
			port: this.config?.UCenterFlag?.port,
			protocol: this.config?.UCenterFlag?.protocol,
		},
		https: {
			rejectUnauthorized: false,
		},
		json: obj,
	})
	this.log('info', `${res.body}`)
	return res
}

let takeTimeTimer = null
async function takeTimeReq(token, event) {
	this.log('info', `takeTime_direction: ${event.options.direction}`)
	const direction = event.options.direction
	if (this.config.globalSwitchEffect?.time) {
		if (direction === 'left') {
			const time = +this.config.globalSwitchEffect.time - 100
			this.config.globalSwitchEffect.time = time >= 100 ? time : 100
		} else if (direction === 'right') {
			const time = +this.config.globalSwitchEffect.time + 100
			this.config.globalSwitchEffect.time = time <= 10000 ? time : 10000
		}
		const obj = {
			switchEffect: {
				time: this.config.globalSwitchEffect.time,
				type: 1,
			},
		}
		clearTimeout(takeTimeTimer)
		takeTimeTimer = setTimeout(async () => {
			this.log('info', `takeTimeReq: ${JSON.stringify(obj)}}`)
			const res = await got.put(`${this.config.baseURL}/v1/screen/global/switch-effect`, {
				headers: {
					Authorization: token,
					ip: this.config?.UCenterFlag?.ip,
					port: this.config?.UCenterFlag?.port,
					protocol: this.config?.UCenterFlag?.protocol,
				},
				https: {
					rejectUnauthorized: false,
				},
				json: obj,
			})
			this.log('info', `${res.body}`)
			deal8273.bind(this)(res, takeTimeReq, [event])
		}, 300)
	}
}

async function setMappingReq(token, event) {
	this.config.mapping = event.options.mapping
	this.checkFeedbacks('mapping')
	const obj = {
		nodeId: 1,
		enable: +event.options.mapping,
	}
	this.log('info', `setMappingReq: ${JSON.stringify(obj)}}`)
	const res = await got.put(`${this.config.baseURL}/v1/node/interface-location`, {
		headers: {
			Authorization: token,
			ip: this.config?.UCenterFlag?.ip,
			port: this.config?.UCenterFlag?.port,
			protocol: this.config?.UCenterFlag?.protocol,
		},
		https: {
			rejectUnauthorized: false,
		},
		json: obj,
	})
	this.log('info', `${res.body}`)
	return res
}

function handleHttpPresetType(event) {
	this.config.presetType = event.options.presetType
	this.checkFeedbacks('pgm')
}

function handleHttpTake(event) {
	handleReqWithToken.bind(this)(getTakeReq, event)
}

function handleHttpCut(event, direction) {
	handleReqWithToken.bind(this)(getCutReq, event, direction)
}

function handleHttpFTB(event) {
	handleReqWithToken.bind(this)(getFTBReq, event)
}

function handleHttpFreeze(event) {
	handleReqWithToken.bind(this)(getFreezeReq, event)
}

function handleHttpPreset(event) {
	handleReqWithToken.bind(this)(getPresetReq, event)
}

function handleHttpPresetToPgm(event) {
	handleReqWithToken.bind(this)(getPresetToPgmReq, event)
}

// COMMENTED OUT - Screen selection is handled by PixelHue internally
// function handleHttpScreen(event) {
// 	handleReqWithToken.bind(this)(getScreenReq, event)
// }

function handleHttpLayer(event) {
	for (let key in this.layerSelect) {
		if (key != event.options.layerId) {
			this.layerSelect[key] = 0
		}
	}

	this.layerSelect[event.options.layerId] = Number(event.options.selected)

	this.log('info', JSON.stringify(this.layerSelect))
	this.checkFeedbacks('layer')
}

function handleHttpSource(event) {
	handleReqWithToken.bind(this)(getLayersSourceReq, event)
}

function handleHttpSwapCopy(event) {
	handleReqWithToken.bind(this)(setSwapCopyReq, event)
}

function handleHttpTakeTime(event) {
	handleReqWithToken.bind(this)(takeTimeReq, event)
}
function handleHttpMapping(event) {
	handleReqWithToken.bind(this)(setMappingReq, event)
}
function handleHttpBringTo(event) {
	handleReqWithToken.bind(this)(setBringTo, event)
}

export const httpActions = {
	take: handleHttpTake,
	cut: handleHttpCut,
	ftb: handleHttpFTB,
	freeze: handleHttpFreeze,
	presetType: handleHttpPresetType,
	preset: handleHttpPreset,
	preset_load_in: handleHttpPreset,
	preset_to_pgm: handleHttpPresetToPgm,
	// screen: handleHttpScreen, // COMMENTED OUT - Screen selection handled by PixelHue
	layer: handleHttpLayer,
	source: handleHttpSource,
	swapCopy: handleHttpSwapCopy,
	matchPgm: handleHttpCut,
	takeTime: handleHttpTakeTime,
	mapping: handleHttpMapping,
	bring_to: handleHttpBringTo,
}
