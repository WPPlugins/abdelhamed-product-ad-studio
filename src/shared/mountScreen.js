import { createRoot } from '@wordpress/element';

/**
 * Mount a React element inside the #apas-app admin container.
 *
 * @param {JSX.Element} element Root React element to render.
 * @return {void}
 */
export function mountScreen( element ) {
	const container = document.getElementById( 'apas-app' );
	if ( ! container ) {
		return;
	}

	const root = createRoot( container );
	root.render( element );
}
