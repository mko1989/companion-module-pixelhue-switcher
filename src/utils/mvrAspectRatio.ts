import type { ModuleInstance } from '../main.js'
import type { Interface } from '../interfaces/Interface.js'
import type { Layer, LayerBounds } from '../interfaces/Layer.js'
import type { Screen } from '../interfaces/Screen.js'
import { SCREEN_TYPE } from '../interfaces/Screen.js'

/** Multiviewer source-window default/max box size; fitted windows never exceed this. */
export const MVR_SOURCE_MAX_WIDTH = 317
export const MVR_SOURCE_MAX_HEIGHT = 214

/** `layer.source.general.sourceType` values reported by the device */
export const LAYER_SOURCE_TYPE = {
	/** Direct interface/input source */
	INTERFACE: 2,
	/** Screen PGM monitor tile */
	SCREEN_PGM: 3,
	/** Screen PVW monitor tile */
	SCREEN_PVW: 4,
	/** Crop source */
	CROP: 8,
} as const

export interface Resolution {
	width: number
	height: number
}

/** Live signal resolution if present, otherwise the configured/preset resolution; null if neither is known. */
export function getInterfaceResolution(interfaceO: Interface): Resolution | null {
	const actual = interfaceO.actualThumbTiming
	if (actual && actual.width > 0 && actual.height > 0) {
		return { width: actual.width, height: actual.height }
	}

	const preset = interfaceO.presetThumbTiming
	if (preset && preset.width > 0 && preset.height > 0) {
		return { width: preset.width, height: preset.height }
	}

	return null
}

/** A screen's own output canvas resolution (works for regular Screens and AUX screens alike); null if unknown. */
export function getScreenResolution(screen: Screen): Resolution | null {
	const window = screen.mosaic?.window
	if (window && window.width > 0 && window.height > 0) {
		return { width: window.width, height: window.height }
	}

	return null
}

/** Resolves the resolution for an MVR layer (from input, screen, UMD parsing, or default fallback). */
export function getLayerResolution(self: ModuleInstance, layer: Layer): Resolution | null {
	const sourceType = layer.source.general.sourceType

	if (sourceType === LAYER_SOURCE_TYPE.INTERFACE) {
		const input = self.interfaces.find((interfaceO) => interfaceO.interfaceId === layer.source.general.sourceId)
		if (input) {
			const res = getInterfaceResolution(input)
			if (res) return res
		}
	} else if (sourceType === LAYER_SOURCE_TYPE.SCREEN_PGM || sourceType === LAYER_SOURCE_TYPE.SCREEN_PVW) {
		const refScreen = self.screens.find((screen) => screen.screenId === layer.source.general.sourceId)
		if (refScreen) {
			const res = getScreenResolution(refScreen)
			if (res) return res
		}
	}

	// Fallback 1: Parse resolution string from layer.UMD (e.g. "Size: 2560x896" or "1920x1080@50Hz")
	if (layer.UMD && Array.isArray(layer.UMD)) {
		for (const umd of layer.UMD) {
			if (!umd.name) continue
			const match = umd.name.match(/(\d{3,5})\s*x\s*(\d{3,5})/i)
			if (match) {
				const width = parseInt(match[1], 10)
				const height = parseInt(match[2], 10)
				if (width > 0 && height > 0) {
					return { width, height }
				}
			}
		}
	}

	// Fallback 2: Standard 16:9 HD resolution if source is valid but timing info is absent
	if (
		sourceType === LAYER_SOURCE_TYPE.INTERFACE ||
		sourceType === LAYER_SOURCE_TYPE.SCREEN_PGM ||
		sourceType === LAYER_SOURCE_TYPE.SCREEN_PVW
	) {
		return { width: 1920, height: 1080 }
	}

	return null
}

/** Largest width/height that preserves the source aspect ratio while fitting within maxWidth x maxHeight. */
export function fitAspectRatioWithinMax(
	sourceWidth: number,
	sourceHeight: number,
	maxWidth: number,
	maxHeight: number,
): Resolution {
	const scale = Math.min(maxWidth / sourceWidth, maxHeight / sourceHeight)
	return {
		width: Math.max(1, Math.round(sourceWidth * scale)),
		height: Math.max(1, Math.round(sourceHeight * scale)),
	}
}

export interface MvrAspectFixEntry {
	layerId: number
	window: LayerBounds
}

export interface MvrAspectFixSkip {
	layerId: number
	reason: string
}

export interface MvrAspectFixPlan {
	entries: MvrAspectFixEntry[]
	skipped: MvrAspectFixSkip[]
}

export interface SingleLayerAspectFixResult {
	entry?: MvrAspectFixEntry
	skipReason?: string
}

/**
 * Evaluates and plans aspect ratio fix for a single layer/window.
 * Calculates correct proportional height for the layer's allocated width while strictly preserving (x, y) position and slot width.
 */
export function planSingleLayerAspectFix(self: ModuleInstance, layer: Layer): SingleLayerAspectFixResult {
	const mvrScreens = new Map<number, Screen>()
	for (const screen of self.screens) {
		if (screen.screenIdObj.type === SCREEN_TYPE.MVR || screen.general?.name?.toUpperCase().includes('MVR')) {
			mvrScreens.set(screen.screenId, screen)
		}
	}

	const isMvrScreen = (screenId: number): boolean => {
		if (mvrScreens.size === 0) return true
		return mvrScreens.has(screenId)
	}

	if (!isMvrScreen(layer.layerIdObj.attachScreenId)) {
		return {}
	}

	const sourceType = layer.source.general.sourceType
	const resolution = getLayerResolution(self, layer)

	if (!resolution) {
		return {
			skipReason: `unsupported source (sourceType ${sourceType}, "${layer.source.general.sourceName}")`,
		}
	}

	if (layer.window.width <= 0 || layer.window.height <= 0) {
		return {
			skipReason: `invalid window bounds (${layer.window.width}x${layer.window.height})`,
		}
	}

	const sourceAspect = resolution.width / resolution.height
	if (!isFinite(sourceAspect) || sourceAspect <= 0) {
		return {
			skipReason: `invalid source aspect ratio (${resolution.width}x${resolution.height})`,
		}
	}

	// Calculate target height for the allocated window width based on source aspect ratio
	const targetWidth = layer.window.width
	const targetHeight = Math.max(1, Math.round(targetWidth / sourceAspect))

	// If window is already at target dimensions (within 1px rounding tolerance), skip it
	if (Math.abs(targetWidth - layer.window.width) <= 1 && Math.abs(targetHeight - layer.window.height) <= 1) {
		return {
			skipReason: `already at target aspect ratio (${layer.window.width}x${layer.window.height})`,
		}
	}

	return {
		entry: {
			layerId: layer.layerId,
			// Position (x, y) and slot width are strictly preserved from existing window
			window: { x: layer.window.x, y: layer.window.y, width: targetWidth, height: targetHeight },
		},
	}
}

/**
 * Build the resize plan for every window on an MVR screen.
 *
 * Resizes each MVR window to match its source's aspect ratio while fitting strictly
 * within the window's allocated layout slot bounds.
 *
 * Position (x, y) is always preserved, making this action position- and layout-agnostic
 * (works for bottom layouts, side layouts, top layouts, grids, etc. across all screens).
 *
 * - Direct input sources (sourceType === INTERFACE): fitted to input's aspect ratio.
 * - Screen PGM/PVW monitor tiles (sourceType === SCREEN_PGM / SCREEN_PVW): fitted to referenced screen's output aspect ratio.
 * - Crop sources and anything unresolvable are skipped untouched.
 */
export function planMvrSourceAspectFix(self: ModuleInstance): MvrAspectFixPlan {
	const entries: MvrAspectFixEntry[] = []
	const skipped: MvrAspectFixSkip[] = []

	for (const layer of self.layers) {
		const result = planSingleLayerAspectFix(self, layer)
		if (result.skipReason) {
			skipped.push({ layerId: layer.layerId, reason: result.skipReason })
		} else if (result.entry) {
			entries.push(result.entry)
		}
	}

	return { entries, skipped }
}
