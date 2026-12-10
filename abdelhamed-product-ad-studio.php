<?php
/**
 * Plugin Name:       Abdelhamed Product Ad Studio for WooCommerce
 * Plugin URI:        https://ahmed-abdelhamed.com/abdelhamed-product-ad-studio
 * Description:       Generate local social and Meta catalog ad creatives from WooCommerce product data directly in your browser.
 * Version:           1.0.0
 * Requires at least: 6.5
 * Requires PHP:      7.4
 * Requires Plugins:  woocommerce
 * WC requires at least: 8.0
 * Author:            Ahmed Abdelhamed
 * Author URI:        https://ahmed-abdelhamed.com/
 * License:           GPL-2.0-or-later
 * License URI:       https://www.gnu.org/licenses/gpl-2.0.html
 * Text Domain:       abdelhamed-product-ad-studio
 *
 * @package AbdelhamedAdStudio
 */

if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

define( 'APAS_VERSION', '1.0.0' );
define( 'APAS_SLUG', 'abdelhamed-product-ad-studio' );
define( 'APAS_TEXT_DOMAIN', 'abdelhamed-product-ad-studio' );
define( 'APAS_PLUGIN_FILE', __FILE__ );
define( 'APAS_PLUGIN_DIR', plugin_dir_path( __FILE__ ) );
define( 'APAS_PLUGIN_URL', plugin_dir_url( __FILE__ ) );
define( 'APAS_PLUGIN_BASENAME', plugin_basename( __FILE__ ) );
define( 'APAS_REST_NAMESPACE', 'apas/v1' );
define( 'APAS_OPTION_BRAND_KIT', 'apas_brand_kit' );
define( 'APAS_OPTION_SETTINGS', 'apas_settings' );
define( 'APAS_MIN_WP', '6.5' );
define( 'APAS_MIN_PHP', '7.4' );
define( 'APAS_MIN_WC', '8.0' );

require_once APAS_PLUGIN_DIR . 'includes/Autoloader.php';
\AbdelhamedAdStudio\Autoloader::register();

/**
 * Declare compatibility with WooCommerce High-Performance Order Storage (HPOS).
 *
 * @since 1.0.0
 * @return void
 */
function apas_declare_woocommerce_compatibility() {
	if ( class_exists( \Automattic\WooCommerce\Utilities\FeaturesUtil::class ) ) {
		\Automattic\WooCommerce\Utilities\FeaturesUtil::declare_compatibility(
			'custom_order_tables',
			APAS_PLUGIN_FILE,
			true
		);
	}
}
add_action( 'before_woocommerce_init', 'apas_declare_woocommerce_compatibility' );

/**
 * Check whether WooCommerce is active and meets the minimum required version.
 *
 * @since 1.0.0
 * @return bool
 */
function apas_is_woocommerce_ready() {
	return class_exists( 'WooCommerce' )
		&& defined( 'WC_VERSION' )
		&& version_compare( WC_VERSION, APAS_MIN_WC, '>=' );
}

/**
 * Render an admin notice when WooCommerce is missing or outdated.
 *
 * @since 1.0.0
 * @return void
 */
function apas_render_woocommerce_missing_notice() {
	if ( ! current_user_can( 'activate_plugins' ) ) {
		return;
	}

	$message = sprintf(
		/* translators: %s: Minimum required WooCommerce version number. */
		__( 'Abdelhamed Product Ad Studio requires WooCommerce %s or later to be installed and active.', 'abdelhamed-product-ad-studio' ),
		APAS_MIN_WC
	);

	printf(
		'<div class="notice notice-warning"><p>%s</p></div>',
		esc_html( $message )
	);
}

/**
 * Run activation tasks.
 *
 * @since 1.0.0
 * @return void
 */
function apas_activate() {
	\AbdelhamedAdStudio\Plugin::activate();
}
register_activation_hook( APAS_PLUGIN_FILE, 'apas_activate' );

/**
 * Run deactivation tasks.
 *
 * @since 1.0.0
 * @return void
 */
function apas_deactivate() {
	\AbdelhamedAdStudio\Plugin::deactivate();
}
register_deactivation_hook( APAS_PLUGIN_FILE, 'apas_deactivate' );

/**
 * Bootstrap the plugin once all plugins are loaded.
 *
 * @since 1.0.0
 * @return void
 */
function apas_bootstrap() {
	if ( ! apas_is_woocommerce_ready() ) {
		add_action( 'admin_notices', 'apas_render_woocommerce_missing_notice' );
		return;
	}

	\AbdelhamedAdStudio\Plugin::instance()->init();
}
add_action( 'plugins_loaded', 'apas_bootstrap' );
