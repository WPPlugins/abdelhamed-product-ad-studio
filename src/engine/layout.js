/**
 * Normalized frame math, RTL mirroring, per-ratio merging, and font role mapping.
 */

import { FONT_REGISTRY } from './constants';

const MIRROR_ANCHORS = {
	'top-left': 'top-right',
	'top-right': 'top-left',
	'bottom-left': 'bottom-right',
	'bottom-right': 'bottom-left',
	left: 'right',
	right: 'left',
};

/**
 * Merge a base layer with its per-ratio override and optional session override.
 *
 * @param {Object} layer    Base layer definition.
 * @param {string} ratio    Target ratio key.
 * @param {Object} override Optional per-layer user override.
 * @return {Object} Merged layer object.
 */
export function mergeLayer( layer, ratio, override ) {
	const ratioOverride =
		layer.ratios && layer.ratios[ ratio ] ? layer.ratios[ ratio ] : {};

	const merged = {
		...layer,
		...ratioOverride,
		frame: {
			...layer.frame,
			...( ratioOverride.frame || {} ),
		},
	};

	if ( override && typeof override === 'object' ) {
		return {
			...merged,
			...override,
			frame: {
				...merged.frame,
				...( override.frame || {} ),
			},
		};
	}

	return merged;
}

/**
 * Compute pixel bounding box from a normalized (0..1) frame definition.
 *
 * @param {Object}  frame  Normalized frame {x, y, w, h, anchor}.
 * @param {number}  width  Canvas pixel width.
 * @param {number}  height Canvas pixel height.
 * @param {boolean} isRtl  Whether store/canvas is RTL.
 * @param {boolean} mirror Whether to mirror left/right in RTL (default true).
 * @return {{x: number, y: number, w: number, h: number, cx: number, cy: number}} Pixel box.
 */
export function computeFrameBox(
	frame,
	width,
	height,
	isRtl = false,
	mirror = true
) {
	const shouldMirror = Boolean( isRtl && mirror !== false );
	const normX = shouldMirror ? 1 - frame.x : frame.x;
	const normY = frame.y;
	const boxW = frame.w * width;
	const boxH = frame.h * height;

	let anchor = frame.anchor || 'center';
	if ( shouldMirror && MIRROR_ANCHORS[ anchor ] ) {
		anchor = MIRROR_ANCHORS[ anchor ];
	}

	const px = normX * width;
	const py = normY * height;

	let x = px - boxW / 2;
	let y = py - boxH / 2;

	switch ( anchor ) {
		case 'top-left':
			x = px;
			y = py;
			break;
		case 'top-right':
			x = px - boxW;
			y = py;
			break;
		case 'bottom-left':
			x = px;
			y = py - boxH;
			break;
		case 'bottom-right':
			x = px - boxW;
			y = py - boxH;
			break;
		case 'top':
			x = px - boxW / 2;
			y = py;
			break;
		case 'bottom':
			x = px - boxW / 2;
			y = py - boxH;
			break;
		case 'left':
			x = px;
			y = py - boxH / 2;
			break;
		case 'right':
			x = px - boxW;
			y = py - boxH / 2;
			break;
		case 'center':
		default:
			x = px - boxW / 2;
			y = py - boxH / 2;
			break;
	}

	return {
		x,
		y,
		w: boxW,
		h: boxH,
		cx: x + boxW / 2,
		cy: y + boxH / 2,
	};
}

/**
 * Resolve horizontal text alignment with optional RTL mirroring.
 *
 * @param {string}  align  'left' | 'right' | 'center' | 'start' | 'end'.
 * @param {boolean} isRtl  Whether canvas is RTL.
 * @param {boolean} mirror Whether mirroring is enabled.
 * @return {'left'|'right'|'center'} Concrete horizontal align.
 */
export function resolveTextAlign(
	align = 'center',
	isRtl = false,
	mirror = true
) {
	if ( align === 'center' ) {
		return 'center';
	}
	if ( align === 'start' ) {
		return isRtl ? 'right' : 'left';
	}
	if ( align === 'end' ) {
		return isRtl ? 'left' : 'right';
	}
	if ( isRtl && mirror !== false ) {
		if ( align === 'left' ) {
			return 'right';
		}
		if ( align === 'right' ) {
			return 'left';
		}
	}
	return align === 'right' ? 'right' : 'left';
}

/**
 * Resolve font family & weight for a layer font role and writing direction.
 *
 * @param {string} role     'display' or 'body'.
 * @param {string} dir      'rtl' or 'ltr'.
 * @param {Object} brandKit Brand kit config.
 * @param {Object} style    Style preset config.
 * @return {{family: string, weight: string, key: string}} Resolved font spec.
 */
export function resolveFontSpec(
	role = 'body',
	dir = 'ltr',
	brandKit = {},
	style = {}
) {
	const brandFonts = ( brandKit && brandKit.fonts ) || {};
	const styleFonts = ( style && style.fonts ) || {};
	const isArabic = dir === 'rtl';
	const fontSlot = `${ isArabic ? 'ar' : 'en' }_${
		role === 'display' ? 'display' : 'body'
	}`;

	let defaultKey = 'inter-500';
	if ( isArabic ) {
		defaultKey = role === 'display' ? 'cairo-800' : 'cairo-500';
	} else if ( role === 'display' ) {
		defaultKey = 'inter-800';
	}

	const fontKey =
		styleFonts[ fontSlot ] || brandFonts[ fontSlot ] || defaultKey;

	const entry = FONT_REGISTRY[ fontKey ] || {
		family: isArabic ? 'Cairo' : 'Inter',
		weight: role === 'display' ? '800' : '500',
	};

	return {
		key: fontKey,
		family: entry.family,
		weight: entry.weight,
	};
}

/**
 * Test if two pixel rectangles overlap (strict positive area).
 *
 * @param {Object} a Box {x, y, w, h}.
 * @param {Object} b Box {x, y, w, h}.
 * @return {boolean} True when boxes overlap.
 */
export function boxesOverlap( a, b ) {
	return (
		a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y
	);
}

/**
 * Test whether a box stays inside canvas bounds (with small rounding epsilon).
 *
 * @param {Object} box     Pixel box {x, y, w, h}.
 * @param {number} width   Canvas width.
 * @param {number} height  Canvas height.
 * @param {number} epsilon Allowed tolerance in px.
 * @return {boolean} True when fully inside canvas.
 */
export function isBoxInsideCanvas( box, width, height, epsilon = 2 ) {
	return (
		box.x >= -epsilon &&
		box.y >= -epsilon &&
		box.x + box.w <= width + epsilon &&
		box.y + box.h <= height + epsilon
	);
}
