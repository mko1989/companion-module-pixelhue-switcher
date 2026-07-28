import type { ModuleInstance } from '../main.js'
import type { Preset } from '../interfaces/Preset.js'
import { LoadIn } from '../interfaces/Preset.js'
import { applyPresetScreenSelection } from '../utils/screenSelection.js'

/** Load `preset` to Preview, then TAKE on the screens tied to it to bring it into Program. */
export async function executePresetProgramAutoTake(self: ModuleInstance, preset: Preset): Promise<void> {
	applyPresetScreenSelection(self, preset)

	await self.apiClient?.loadPreset(preset, LoadIn.preview)
	await self.apiClient?.selectScreens(self.screens)
	self.checkFeedbacks('screenState')

	const screensToTake = self.screens.filter((screen) => screen.select === 1)
	if (screensToTake.length === 0) {
		self.log('warn', `executePresetProgramAutoTake: preset ${preset.serial} matched no screens, skipping TAKE`)
		return
	}

	await self.apiClient?.take(screensToTake, self.swapEnabled, false, self.effectTime)
}
