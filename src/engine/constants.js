export const RATIOS = Object.freeze( {
	'1:1': { width: 1080, height: 1080, slug: '1x1', label: '1:1' },
	'4:5': { width: 1080, height: 1350, slug: '4x5', label: '4:5' },
	'9:16': { width: 1080, height: 1920, slug: '9x16', label: '9:16' },
	'1.91:1': { width: 1200, height: 628, slug: '1.91x1', label: '1.91:1' },
} );

export const VALID_RATIOS = Object.freeze( Object.keys( RATIOS ) );

export const VALID_LAYER_TYPES = Object.freeze( [
	'image',
	'text',
	'shape',
	'badge',
	'gradient',
	'group',
] );

export const VALID_ANCHORS = Object.freeze( [
	'center',
	'top-left',
	'top-right',
	'bottom-left',
	'bottom-right',
	'top',
	'bottom',
	'left',
	'right',
] );

export const FONT_REGISTRY = Object.freeze( {
	'cairo-500': { family: 'Cairo', weight: '500', script: 'ar' },
	'cairo-800': { family: 'Cairo', weight: '800', script: 'ar' },
	'tajawal-500': { family: 'Tajawal', weight: '500', script: 'ar' },
	'tajawal-800': { family: 'Tajawal', weight: '800', script: 'ar' },
	'ibm-plex-sans-arabic-500': {
		family: 'IBM Plex Sans Arabic',
		weight: '500',
		script: 'ar',
	},
	'ibm-plex-sans-arabic-700': {
		family: 'IBM Plex Sans Arabic',
		weight: '700',
		script: 'ar',
	},
	'noto-kufi-arabic-500': {
		family: 'Noto Kufi Arabic',
		weight: '500',
		script: 'ar',
	},
	'noto-kufi-arabic-800': {
		family: 'Noto Kufi Arabic',
		weight: '800',
		script: 'ar',
	},
	'inter-500': { family: 'Inter', weight: '500', script: 'en' },
	'inter-800': { family: 'Inter', weight: '800', script: 'en' },
	'playfair-display-700': {
		family: 'Playfair Display',
		weight: '700',
		script: 'en',
	},
} );

export const DEFAULT_BRAND_KIT = Object.freeze( {
	version: 1,
	logo_id: 0,
	logo_dark_id: 0,
	colors: {
		primary: '#E4572E',
		secondary: '#17BEBB',
		accent: '#FFC914',
		surface: '#FFFFFF',
		text: '#1B1B1B',
		text_on_primary: '#FFFFFF',
	},
	fonts: {
		ar_display: 'cairo-800',
		ar_body: 'cairo-500',
		en_display: 'inter-800',
		en_body: 'inter-500',
	},
	numerals: 'latin',
	cta: {
		ar: 'اطلب الآن',
		en: 'Shop now',
	},
	badges: {
		cod: true,
		free_shipping: false,
		returns: false,
		warranty: false,
	},
} );
