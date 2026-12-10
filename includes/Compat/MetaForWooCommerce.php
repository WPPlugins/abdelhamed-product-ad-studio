<?php
/**
 * Optional integration with the official Meta for WooCommerce (facebook-for-woocommerce) plugin.
 *
 * Verified directly against woocommerce/facebook-for-woocommerce (main branch):
 * - includes/Products.php L38: PRODUCT_IMAGE_SOURCE_META_KEY = '_wc_facebook_product_image_source'
 * - includes/Products.php L47: PRODUCT_IMAGE_SOURCE_CUSTOM   = 'custom'
 * - includes/fbproduct.php L90, L389-403: FB_PRODUCT_IMAGE   = 'fb_product_image' (URL string, works on products & variations)
 *
 * @package AbdelhamedAdStudio\Compat
 */

namespace AbdelhamedAdStudio\Compat;

if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

/**
 * Syncs the plugin's 1:1 catalog image to Meta for WooCommerce's custom Facebook image field
 * only when the store owner explicitly enables the setting.
 *
 * @since 1.0.0
 */
final class MetaForWooCommerce {

	/**
	 * Meta for WooCommerce image source meta key (verified Products.php L38).
	 *
	 * @var string
	 */
	const FB_IMAGE_SOURCE_KEY = '_wc_facebook_product_image_source';

	/**
	 * Meta for WooCommerce custom image source value (verified Products.php L47).
	 *
	 * @var string
	 */
	const FB_IMAGE_SOURCE_CUSTOM = 'custom';

	/**
	 * Meta for WooCommerce custom image URL meta key (verified fbproduct.php L90).
	 *
	 * @var string
	 */
	const FB_IMAGE_URL_KEY = 'fb_product_image';

	/**
	 * Check whether the official Meta for WooCommerce plugin is installed and active.
	 *
	 * @since 1.0.0
	 * @return bool
	 */
	public static function is_plugin_active() {
		return class_exists( 'WC_Facebookcommerce' ) || class_exists( '\SkyVerge\WooCommerce\Facebook\Products' );
	}

	/**
	 * Check whether the store enabled Meta for WooCommerce catalog image sync.
	 *
	 * @since 1.0.0
	 * @return bool
	 */
	public static function is_sync_enabled() {
		$settings = get_option( APAS_OPTION_SETTINGS, array() );
		return self::is_plugin_active() && is_array( $settings ) && ! empty( $settings['meta_for_wc_sync'] );
	}

	/**
	 * Point a product or variation's custom Facebook image to the plugin's 1:1 catalog image.
	 * Never modifies WooCommerce's own product image or gallery.
	 *
	 * @since 1.0.0
	 * @param int    $item_id       Product or variation ID.
	 * @param string $image_1x1_url Absolute URL of the generated 1:1 catalog image.
	 * @return bool True if updated.
	 */
	public static function sync_item( $item_id, $image_1x1_url ) {
		if ( ! self::is_sync_enabled() || '' === $image_1x1_url ) {
			return false;
		}

		$product = wc_get_product( absint( $item_id ) );
		if ( ! $product instanceof \WC_Product ) {
			return false;
		}

		$product->update_meta_data( self::FB_IMAGE_SOURCE_KEY, self::FB_IMAGE_SOURCE_CUSTOM );
		$product->update_meta_data( self::FB_IMAGE_URL_KEY, esc_url_raw( $image_1x1_url ) );
		$product->save_meta_data();

		return true;
	}
}
