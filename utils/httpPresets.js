import got from 'got'
import { combineRgb } from '@companion-module/base'
import { HTTP_DEVICES } from '../utils/constant.js'

export const getPresetFormatData = (list, instance) => {
	instance.log('debug', 'Get and parse Preset data')

	const modelId = instance.config.modelId

	const playPresets = {}

	// Category 1: Load to Preview (PVW)
	playPresets['label-1'] = {
		category: `Presets - Preview`,
		name: 'Load to Preview',
		type: 'text',
		text: 'Load presets to Preview (PVW)',
	}

	for (let i = 1; i <= list.length; i++) {
		const item = list[i - 1]

		// Handle both old and new API formats
		const presetId = item.guid || item.presetId  // New API uses GUID, old uses numeric ID
		const presetName = item.name || item.general?.name || `Preset ${i}`
		const serial = item.serial || i

		const preset = {
			type: 'button',
			category: 'Presets - Preview',
			name: presetName,
			presetId: presetId,
			sceneType: 4, // PVW
			i: serial,
			style: {
				text: presetName,
				size: 'auto',
				color: combineRgb(255, 255, 255),
				bgcolor: combineRgb(0, 0, 255),
			},
			steps: [
				{
					down: [
						{
							actionId: 'preset_pvw',
							options: {
								presetId: presetId,
								i: serial,
							},
						},
					],
				},
			],
			feedbacks: [],
		}
		playPresets['preset-play' + presetId] = preset
	}

	// Category 2: Load to Program (PGM)
	playPresets['label-2'] = {
		category: `Presets - Program`,
		name: 'Load to Program',
		type: 'text',
		text: 'Load presets to Program (PGM)',
	}

	for (let i = 1; i <= list.length; i++) {
		const item = list[i - 1]

		const presetId = item.guid || item.presetId
		const presetName = item.name || item.general?.name || `Preset ${i}`
		const serial = item.serial || i

		const pgmPreset = {
			type: 'button',
			category: 'Presets - Program',
			name: presetName,
			presetId: presetId,
			sceneType: 2, // PGM
			i: serial,
			style: {
				text: presetName,
				size: 'auto',
				color: combineRgb(255, 255, 255),
				bgcolor: combineRgb(255, 0, 0),
			},
			steps: [
				{
					down: [
						{
							actionId: 'preset_pgm',
							options: {
								presetId: presetId,
								i: serial,
							},
						},
					],
				},
			],
			feedbacks: [
				{
					feedbackId: 'presetState',
					style: {
						bgcolor: combineRgb(0, 255, 0),
						color: combineRgb(0, 0, 0),
					},
					options: {
						state: 'preview',
						presetId: presetId,
					},
				},
				{
					feedbackId: 'presetState',
					style: {
						bgcolor: combineRgb(255, 0, 0),
						color: combineRgb(0, 0, 0),
					},
					options: {
						state: 'program',
						presetId: presetId,
					},
				},
			],
		}
		playPresets['preset-play-in-pgm' + presetId] = pgmPreset
	}

	// Category 3: Load to Program with Auto-Take
	playPresets['label-3'] = {
		category: `Presets - Auto-Take`,
		name: 'Load to Program (Auto-Take)',
		type: 'text',
		text: 'Load presets to Program with Auto-Take (PixelHue handles internally)',
	}

	for (let i = 1; i <= list.length; i++) {
		const item = list[i - 1]

		const presetId = item.guid || item.presetId
		const presetName = item.name || item.general?.name || `Preset ${i}`
		const serial = item.serial || i

		const presetAutoTakePreset = {
			type: 'button',
			category: 'Presets - Auto-Take',
			name: presetName + ' (Auto)',
			presetId: presetId,
			sceneType: 2, // PGM with auto-take
			i: serial,
			style: {
				text: presetName + '\n(Auto)',
				size: 'auto',
				color: combineRgb(255, 255, 255),
				bgcolor: combineRgb(128, 0, 128),
			},
			steps: [
				{
					down: [
						{
							actionId: 'preset_pgm_auto',
							options: {
								presetId: presetId,
								i: serial,
							},
						},
					],
				},
			],
			feedbacks: [
				{
					feedbackId: 'presetState',
					style: {
						bgcolor: combineRgb(0, 255, 0),
						color: combineRgb(0, 0, 0),
					},
					options: {
						state: 'preview',
						presetId: presetId,
					},
				},
				{
					feedbackId: 'presetState',
					style: {
						bgcolor: combineRgb(255, 0, 0),
						color: combineRgb(0, 0, 0),
					},
					options: {
						state: 'program',
						presetId: presetId,
					},
				},
			],
		}
		playPresets['preset-to-pgm' + presetId] = presetAutoTakePreset
	}

	return playPresets
}

export const getDevicePresets = async (url, token, event) => {
	// Try new endpoint first: GET preset (without /list-detail)
	try {
		// New API uses simplified endpoint: GET /v1/preset
		const res = await got
			.get(`${url}/v1/preset`, {
				headers: {
					Authorization: token,
					ip: event.config?.UCenterFlag?.ip,
					port: event.config?.UCenterFlag?.port,
					protocol: event.config?.UCenterFlag?.protocol,
				},
				https: {
					rejectUnauthorized: false,
				},
				timeout: {
					request: 10000,
				},
			})
			.json()

		return res
	} catch (error) {
		// Fallback: try old endpoint
		try {
			const fallbackRes = await got
				.get(`${url}/v1/preset/list-detail`, {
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
			return fallbackRes
		} catch (fallbackError) {
			event.log('error', `Failed to get presets: ${fallbackError.message}`)
			throw error
		}
	}
}
