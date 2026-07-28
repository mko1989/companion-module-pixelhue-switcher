export interface InterfacesListDetailData {
	totalCount: number
	list: Interface[]
}

export interface Interface {
	auxiliaryInfo: InterfaceAuxiliaryInfo
	general: InterfaceGeneral
	interfaceId: number
	state: number
	linkInfo: LinkInfo
	/** Live detected signal resolution; width/height are 0 when there is no signal */
	actualThumbTiming?: InterfaceThumbTiming
	/** Configured/expected resolution, used as a fallback when there is no live signal */
	presetThumbTiming?: InterfaceThumbTiming
}

export interface InterfaceThumbTiming {
	width: number
	height: number
}

export interface InterfaceGeneral {
	name: string
}

export interface InterfaceAuxiliaryInfo {
	connectorInfo: InterfaceAuxiliaryInfoConnectorInfo
}

export interface InterfaceAuxiliaryInfoConnectorInfo {
	interfaceType: number
	type: number
	workMode: number
}

export interface LinkInfo {
	isLink: 0 | 1
	shared?: number
	sourceInfo?: SourceInfo
}

export interface SourceInfo {
	identify: string
	sourceId: number
	sourceType: number
}
