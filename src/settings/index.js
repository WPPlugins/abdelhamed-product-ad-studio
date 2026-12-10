import {
	Button,
	Notice,
	RangeControl,
	SelectControl,
	Spinner,
	ToggleControl,
} from '@wordpress/components';
import { useEffect, useState } from '@wordpress/element';
import { __ } from '@wordpress/i18n';
import { fetchSettings, saveSettings } from '../shared/api';
import { mountScreen } from '../shared/mountScreen';
import '../shared/admin.css';

function SettingsApp() {
	const [ settings, setSettings ] = useState( null );
	const [ saving, setSaving ] = useState( false );
	const [ notice, setNotice ] = useState( null );

	useEffect( () => {
		fetchSettings()
			.then( setSettings )
			.catch( ( err ) => {
				setNotice( {
					status: 'error',
					text:
						err.message ||
						__(
							'Could not load settings. Refresh and try again.',
							'abdelhamed-product-ad-studio'
						),
				} );
			} );
	}, [] );

	const handleSave = async ( extraPayload = {} ) => {
		if ( ! settings ) {
			return;
		}
		setSaving( true );
		setNotice( null );
		try {
			const updated = await saveSettings( {
				...settings,
				...extraPayload,
			} );
			setSettings( updated );
			setNotice( {
				status: 'success',
				text: extraPayload.rebuild_feed_now
					? __(
							'Settings saved and Meta catalog feed rebuilt.',
							'abdelhamed-product-ad-studio'
					  )
					: __( 'Settings saved.', 'abdelhamed-product-ad-studio' ),
			} );
		} catch ( err ) {
			setNotice( {
				status: 'error',
				text:
					err.message ||
					__(
						'Failed to save settings.',
						'abdelhamed-product-ad-studio'
					),
			} );
		} finally {
			setSaving( false );
		}
	};

	const copyValue = async ( text ) => {
		try {
			await navigator.clipboard.writeText( text );
			setNotice( {
				status: 'info',
				text: __(
					'Copied URL to clipboard.',
					'abdelhamed-product-ad-studio'
				),
			} );
		} catch ( _err ) {
			// Clipboard API fallback not needed when input is selectable.
		}
	};

	if ( ! settings ) {
		return (
			<div className="apas-shell">
				<Spinner />
			</div>
		);
	}

	return (
		<div className="apas-shell">
			<div className="apas-topbar">
				<div>
					<h1 className="apas-topbar__title">
						{ __(
							'Ad Studio Settings',
							'abdelhamed-product-ad-studio'
						) }
					</h1>
					<p className="apas-topbar__subtitle">
						{ __(
							'Configure catalog rendering defaults, Meta catalog feed delivery, and uninstall behavior.',
							'abdelhamed-product-ad-studio'
						) }
					</p>
				</div>
				<Button
					variant="primary"
					isBusy={ saving }
					disabled={ saving }
					onClick={ () => handleSave() }
				>
					{ __( 'Save Settings', 'abdelhamed-product-ad-studio' ) }
				</Button>
			</div>

			{ notice && (
				<Notice
					status={ notice.status }
					onRemove={ () => setNotice( null ) }
				>
					{ notice.text }
				</Notice>
			) }

			<div className="apas-grid-2">
				<div className="apas-panel">
					<h2 className="apas-panel__title">
						{ __(
							'Rendering & Storage',
							'abdelhamed-product-ad-studio'
						) }
					</h2>

					<SelectControl
						label={ __(
							'Default Catalog Price Mode',
							'abdelhamed-product-ad-studio'
						) }
						help={ __(
							'Meta Dynamic Overlay keeps price changes live in Meta without making catalog images stale.',
							'abdelhamed-product-ad-studio'
						) }
						value={ settings.catalog_price_mode }
						options={ [
							{
								label: __(
									'Meta Dynamic Price Overlay (Recommended)',
									'abdelhamed-product-ad-studio'
								),
								value: 'meta_overlay',
							},
							{
								label: __(
									'Baked into image (for sale-burst templates)',
									'abdelhamed-product-ad-studio'
								),
								value: 'baked',
							},
							{
								label: __(
									'No price',
									'abdelhamed-product-ad-studio'
								),
								value: 'none',
							},
						] }
						onChange={ ( v ) =>
							setSettings( ( p ) => ( {
								...p,
								catalog_price_mode: v,
							} ) )
						}
					/>

					<RangeControl
						label={ __(
							'JPEG Export Quality',
							'abdelhamed-product-ad-studio'
						) }
						value={ Math.round(
							( settings.jpeg_quality || 0.9 ) * 100
						) }
						min={ 60 }
						max={ 100 }
						onChange={ ( pct ) =>
							setSettings( ( p ) => ( {
								...p,
								jpeg_quality: Number(
									( pct / 100 ).toFixed( 2 )
								),
							} ) )
						}
					/>

					<ToggleControl
						label={ __(
							'Keep generated images in Media Library when uninstalling',
							'abdelhamed-product-ad-studio'
						) }
						checked={ Boolean( settings.keep_files_on_uninstall ) }
						onChange={ ( v ) =>
							setSettings( ( p ) => ( {
								...p,
								keep_files_on_uninstall: v,
							} ) )
						}
					/>

					<hr />

					<h2 className="apas-panel__title">
						{ __(
							'Meta for WooCommerce Integration',
							'abdelhamed-product-ad-studio'
						) }
					</h2>
					<ToggleControl
						label={ __(
							'Use Abdelhamed Product Ad Studio 1:1 catalog images in Meta for WooCommerce',
							'abdelhamed-product-ad-studio'
						) }
						help={
							settings.meta_for_wc_available
								? __(
										'Detected official Meta for WooCommerce plugin. Updates only Facebook custom image meta without touching WooCommerce product images.',
										'abdelhamed-product-ad-studio'
								  )
								: __(
										'Install and activate the official Meta for WooCommerce plugin to enable this option.',
										'abdelhamed-product-ad-studio'
								  )
						}
						disabled={ ! settings.meta_for_wc_available }
						checked={ Boolean( settings.meta_for_wc_sync ) }
						onChange={ ( v ) =>
							setSettings( ( p ) => ( {
								...p,
								meta_for_wc_sync: v,
							} ) )
						}
					/>
				</div>

				<div className="apas-panel">
					<h2 className="apas-panel__title">
						{ __(
							'Meta Catalog Feed Delivery',
							'abdelhamed-product-ad-studio'
						) }
					</h2>

					<ToggleControl
						label={ __(
							'Enable secret-key protected Meta Catalog Feed (CSV & XML)',
							'abdelhamed-product-ad-studio'
						) }
						checked={ Boolean( settings.feed_enabled ) }
						onChange={ ( v ) =>
							setSettings( ( p ) => ( {
								...p,
								feed_enabled: v,
							} ) )
						}
					/>

					<SelectControl
						label={ __(
							'Feed Product ID Format',
							'abdelhamed-product-ad-studio'
						) }
						help={ __(
							'Match the ID format your existing Meta catalog uses to prevent duplicate items.',
							'abdelhamed-product-ad-studio'
						) }
						value={ settings.feed_id_format || 'sku_or_wc_post' }
						options={ [
							{
								label: __(
									'SKU when set, else wc_post_{ID} (Default)',
									'abdelhamed-product-ad-studio'
								),
								value: 'sku_or_wc_post',
							},
							{
								label: __(
									'Always wc_post_{ID}',
									'abdelhamed-product-ad-studio'
								),
								value: 'wc_post_id',
							},
							{
								label: __(
									'Numeric WooCommerce ID',
									'abdelhamed-product-ad-studio'
								),
								value: 'numeric_id',
							},
						] }
						onChange={ ( v ) =>
							setSettings( ( p ) => ( {
								...p,
								feed_id_format: v,
							} ) )
						}
					/>

					<ToggleControl
						label={ __(
							'Include multi-ratio preferred image tags (4:5 & 9:16 Reels/Stories)',
							'abdelhamed-product-ad-studio'
						) }
						checked={ Boolean( settings.feed_multi_ratio_tags ) }
						onChange={ ( v ) =>
							setSettings( ( p ) => ( {
								...p,
								feed_multi_ratio_tags: v,
							} ) )
						}
					/>

					{ settings.feed_enabled && (
						<>
							<div className="apas-code-field">
								<input
									type="text"
									readOnly
									value={ settings.feed_csv_url || '' }
								/>
								<Button
									variant="secondary"
									onClick={ () =>
										copyValue( settings.feed_csv_url )
									}
								>
									{ __(
										'Copy CSV',
										'abdelhamed-product-ad-studio'
									) }
								</Button>
							</div>
							<div className="apas-code-field">
								<input
									type="text"
									readOnly
									value={ settings.feed_xml_url || '' }
								/>
								<Button
									variant="secondary"
									onClick={ () =>
										copyValue( settings.feed_xml_url )
									}
								>
									{ __(
										'Copy XML',
										'abdelhamed-product-ad-studio'
									) }
								</Button>
							</div>

							<div
								className="apas-topbar__actions"
								style={ { marginBlock: '10px' } }
							>
								<Button
									variant="secondary"
									disabled={ saving }
									onClick={ () =>
										handleSave( { rebuild_feed_now: true } )
									}
								>
									{ __(
										'Rebuild Feed Now',
										'abdelhamed-product-ad-studio'
									) }
								</Button>
								<Button
									variant="tertiary"
									isDestructive
									disabled={ saving }
									onClick={ () =>
										handleSave( {
											regenerate_feed_key: true,
										} )
									}
								>
									{ __(
										'Regenerate Secret Key',
										'abdelhamed-product-ad-studio'
									) }
								</Button>
							</div>

							{ settings.feed_status &&
								settings.feed_status.built_at && (
									<p className="apas-topbar__subtitle">
										{ `${ __(
											'Last built:',
											'abdelhamed-product-ad-studio'
										) } ${
											settings.feed_status.built_at
										} (${
											settings.feed_status.item_count
										} items)` }
									</p>
								) }
						</>
					) }

					<div className="apas-guardrail-box">
						<strong>
							{ __(
								'Ad Policy & Feed Mapping Notes',
								'abdelhamed-product-ad-studio'
							) }
						</strong>
						<p style={ { margin: '6px 0' } }>
							{ __(
								"Catalog images are for ads. Don't use them as the main image in Google Merchant Center — Google requires the main image to show the product itself. Abdelhamed Product Ad Studio never modifies your product's own images.",
								'abdelhamed-product-ad-studio'
							) }
						</p>
						<p style={ { margin: '6px 0 0' } }>
							{ __(
								'Third-party feed plugin custom fields:',
								'abdelhamed-product-ad-studio'
							) }{ ' ' }
							<code>_apas_catalog_image_1x1</code>,{ ' ' }
							<code>_apas_catalog_image_4x5</code>,{ ' ' }
							<code>_apas_catalog_image_9x16</code>
						</p>
					</div>
				</div>
			</div>
		</div>
	);
}

mountScreen( <SettingsApp /> );
