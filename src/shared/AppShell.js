import { Card, CardBody, CardHeader } from '@wordpress/components';
import { __ } from '@wordpress/i18n';
import './admin.css';

/**
 * Shared RTL-safe admin screen shell for Abdelhamed Product Ad Studio screens.
 *
 * @param {Object} props             Component props.
 * @param {string} props.title       Localized screen title.
 * @param {string} props.description Localized screen description.
 * @return {JSX.Element} Rendered shell.
 */
export default function AppShell( { title, description } ) {
	return (
		<div className="apas-shell">
			<Card>
				<CardHeader className="apas-shell__header">
					<h1 className="apas-shell__title">{ title }</h1>
					<span className="apas-shell__badge">
						{ __(
							'Local rendering only',
							'abdelhamed-product-ad-studio'
						) }
					</span>
				</CardHeader>
				<CardBody>
					<p className="apas-shell__description">{ description }</p>
				</CardBody>
			</Card>
		</div>
	);
}
