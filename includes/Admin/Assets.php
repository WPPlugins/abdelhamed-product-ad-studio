<?php
/**
 * Conditional admin asset loading for Abdelhamed Product Ad Studio.
 *
 * @package AbdelhamedAdStudio\Admin
 */

namespace AbdelhamedAdStudio\Admin;

if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

/**
 * Enqueues compiled scripts and styles strictly on the plugin's own admin screens.
 *
 * @since 1.0.0
 */
final class Assets {

	/**
	 * Admin menu instance holding registered screen hook suffixes.
	 *
	 * @var Menu
	 */
	private $menu;

	/**
	 * Constructor.
	 *
	 * @since 1.0.0
	 * @param Menu $menu Admin menu registry.
	 */
	public function __construct( Menu $menu ) {
		$this->menu = $menu;
	}

	/**
	 * Attach hooks.
	 *
	 * @since 1.0.0
	 * @return void
	 */
	public function register() {
		add_action( 'admin_enqueue_scripts', array( $this, 'enqueue_for_screen' ) );
	}

	/**
	 * Enqueue the compiled script and styles for the active Abdelhamed Product Ad Studio admin screen.
	 *
	 * @since 1.0.0
	 * @param string $hook_suffix Current WordPress admin screen hook suffix.
	 * @return void
	 */
	public function enqueue_for_screen( $hook_suffix ) {
		$entry = $this->menu->get_entry_for_hook( (string) $hook_suffix );

		if ( null === $entry ) {
			return;
		}

		// Brand Kit screen uses WordPress's native media picker for store logos.
		if ( 'brand-kit' === $entry ) {
			wp_enqueue_media();
		}

		$asset_path = APAS_PLUGIN_DIR . 'build/' . $entry . '.asset.php';
		$script_rel = 'build/' . $entry . '.js';
		$style_rel  = 'build/' . $entry . '.css';

		if ( ! is_readable( APAS_PLUGIN_DIR . $script_rel ) ) {
			return;
		}

		$asset = array(
			'dependencies' => array(),
			'version'      => APAS_VERSION,
		);

		if ( is_readable( $asset_path ) ) {
			$loaded_asset = require $asset_path;
			if ( is_array( $loaded_asset ) ) {
				$asset = wp_parse_args( $loaded_asset, $asset );
			}
		}

		$handle = 'apas-' . $entry;

		wp_enqueue_style( 'wp-components' );

		if ( is_readable( APAS_PLUGIN_DIR . $style_rel ) ) {
			wp_enqueue_style(
				$handle,
				APAS_PLUGIN_URL . $style_rel,
				array( 'wp-components' ),
				(string) $asset['version']
			);
			wp_style_add_data( $handle, 'rtl', 'replace' );
		}

		wp_enqueue_script(
			$handle,
			APAS_PLUGIN_URL . $script_rel,
			(array) $asset['dependencies'],
			(string) $asset['version'],
			true
		);

		wp_set_script_translations(
			$handle,
			APAS_TEXT_DOMAIN
		);
	}
}
