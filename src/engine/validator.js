/**
 * Template v1 schema validator (used in unit tests, editor, and QA checks).
 */

import { VALID_ANCHORS, VALID_LAYER_TYPES, VALID_RATIOS } from './constants';

const ID_PATTERN = /^[a-z0-9][a-z0-9-]{1,62}$/;
const PRICE_VAR_PATTERN =
	/\{\{\s*(product\.(price_formatted|regular_price_formatted|discount_percent|discount_amount_formatted)|copy\.save)\s*\}\}/i;

/**
 * Validate a single layer object recursively.
 *
 * @param {Object}   layer       Layer object.
 * @param {string}   path        Error path prefix.
 * @param {string[]} errors      Error accumulator.
 * @param {boolean}  forbidPrice True for meta_overlay catalog templates.
 */
function validateLayer( layer, path, errors, forbidPrice ) {
	if ( ! layer || typeof layer !== 'object' ) {
		errors.push( `${ path }: layer must be an object` );
		return;
	}

	if ( typeof layer.id !== 'string' || ! layer.id.trim() ) {
		errors.push( `${ path }: missing non-empty id` );
	}

	if ( ! VALID_LAYER_TYPES.includes( layer.type ) ) {
		errors.push( `${ path }: invalid layer type "${ layer.type }"` );
	}

	if ( ! layer.frame || typeof layer.frame !== 'object' ) {
		errors.push( `${ path }: missing frame` );
	} else {
		const { x, y, w, h, anchor } = layer.frame;
		if (
			typeof x !== 'number' ||
			typeof y !== 'number' ||
			typeof w !== 'number' ||
			typeof h !== 'number'
		) {
			errors.push( `${ path }.frame: x, y, w, h must be numbers` );
		} else {
			if ( x < 0 || x > 1 || y < 0 || y > 1 ) {
				errors.push( `${ path }.frame: x and y must be within 0..1` );
			}
			if ( w <= 0 || w > 1.2 || h <= 0 || h > 1.2 ) {
				errors.push(
					`${ path }.frame: w and h must be within (0, 1.2]`
				);
			}
		}

		if ( anchor && ! VALID_ANCHORS.includes( anchor ) ) {
			errors.push( `${ path }.frame: invalid anchor "${ anchor }"` );
		}
	}

	if ( forbidPrice ) {
		const textToCheck = [ layer.text, layer.subtext ]
			.filter( ( s ) => typeof s === 'string' )
			.join( ' ' );
		if ( PRICE_VAR_PATTERN.test( textToCheck ) ) {
			errors.push(
				`${ path }: meta_overlay catalog templates must not bind price variables`
			);
		}
	}

	if ( Array.isArray( layer.children ) ) {
		layer.children.forEach( ( child, idx ) =>
			validateLayer(
				child,
				`${ path }.children[${ idx }]`,
				errors,
				forbidPrice
			)
		);
	}
}

/**
 * Validate a Abdelhamed Product Ad Studio template JSON object against SPEC.md §6.
 *
 * @param {Object} template Template object.
 * @return {{valid: boolean, errors: string[]}} Validation result.
 */
export function validateTemplate( template ) {
	const errors = [];

	if ( ! template || typeof template !== 'object' ) {
		return { valid: false, errors: [ 'Template must be an object' ] };
	}

	if ( template.schema !== 1 ) {
		errors.push( 'schema must equal 1' );
	}

	if ( typeof template.id !== 'string' || ! ID_PATTERN.test( template.id ) ) {
		errors.push( 'id must match ^[a-z0-9][a-z0-9-]{1,62}$' );
	}

	if ( ! Number.isInteger( template.version ) || template.version < 1 ) {
		errors.push( 'version must be a positive integer' );
	}

	if ( template.kind !== 'social' && template.kind !== 'catalog' ) {
		errors.push( 'kind must be "social" or "catalog"' );
	}

	if (
		! template.name ||
		typeof template.name.ar !== 'string' ||
		! template.name.ar.trim() ||
		typeof template.name.en !== 'string' ||
		! template.name.en.trim()
	) {
		errors.push( 'name must contain non-empty ar and en strings' );
	}

	if ( ! Array.isArray( template.ratios ) || template.ratios.length === 0 ) {
		errors.push( 'ratios must be a non-empty array' );
	} else {
		for ( const ratio of template.ratios ) {
			if ( ! VALID_RATIOS.includes( ratio ) ) {
				errors.push( `invalid ratio "${ ratio }"` );
			}
		}
	}

	if (
		! [ 'baked', 'meta_overlay', 'none' ].includes( template.price_mode )
	) {
		errors.push( 'price_mode must be baked, meta_overlay, or none' );
	}

	if (
		! template.background ||
		typeof template.background.type !== 'string'
	) {
		errors.push( 'background must be an object with a type' );
	}

	const isMetaOverlayCatalog =
		template.kind === 'catalog' && template.price_mode === 'meta_overlay';

	if ( isMetaOverlayCatalog ) {
		const area = template.meta_overlay_area;
		if (
			! area ||
			typeof area.x !== 'number' ||
			typeof area.y !== 'number' ||
			typeof area.w !== 'number' ||
			typeof area.h !== 'number' ||
			area.w <= 0 ||
			area.h <= 0
		) {
			errors.push(
				'catalog templates with price_mode=meta_overlay must define meta_overlay_area'
			);
		}
	}

	if ( ! Array.isArray( template.layers ) || template.layers.length === 0 ) {
		errors.push( 'layers must be a non-empty array' );
	} else {
		const seenIds = new Set();
		template.layers.forEach( ( layer, idx ) => {
			if ( layer && layer.id ) {
				if ( seenIds.has( layer.id ) ) {
					errors.push( `duplicate layer id "${ layer.id }"` );
				}
				seenIds.add( layer.id );
			}
			validateLayer(
				layer,
				`layers[${ idx }]`,
				errors,
				isMetaOverlayCatalog
			);
		} );
	}

	return {
		valid: errors.length === 0,
		errors,
	};
}
