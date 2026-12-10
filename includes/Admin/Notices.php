<?php
/**
 * Scoped stale-catalog notice rendered exclusively on this plugin's own screens (Guideline 11 compliant).
 *
 * @package AbdelhamedAdStudio\Admin
 */

namespace AbdelhamedAdStudio\Admin;

use AbdelhamedAdStudio\Domain\CatalogStore;

if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

/**
 * Displays stale catalog count strictly on Abdelhamed Product Ad Studio admin pages.
 * Never injects notices on WordPress core or WooCommerce screens and never redirects on activation.
 *
 * @since 1.0.0
 */
final class Notices {

	/**
	 * Attach hooks.
	 *
	 * @since 1.0.0
	 * @return void
	 */
	public function register() {
		add_action( 'admin_notices', array( $this, 'render_stale_notice' ) );
	}

	/**
	 * Show an actionable notice strictly on the plugin's own screens when stale catalog items exist.
	 *
	 * @since 1.0.0
	 * @return void
	 */
	public function render_stale_notice() {
		if ( ! current_user_can( 'manage_woocommerce' ) ) {
			return;
		}

		$screen = function_exists( 'get_current_screen' ) ? get_current_screen() : null;
		if ( ! $screen ) {
			return;
		}

		$screen_id = (string) $screen->id;
		if ( false === strpos( $screen_id, 'apas-' ) ) {
			return;
		}

		$stale_count = CatalogStore::count_stale();
		if ( $stale_count <= 0 ) {
			return;
		}

		$update_url = add_query_arg(
			array(
				'page'   => Menu::SLUG_CATALOG,
				'status' => 'stale',
			),
			admin_url( 'admin.php' )
		);

		$message = sprintf(
			/* translators: %d: Number of out-of-date catalog items. */
			_n(
				'%d catalog image set is out of date.',
				'%d catalog image sets are out of date.',
				$stale_count,
				'abdelhamed-product-ad-studio'
			),
			$stale_count
		);

		printf(
			'<div class="notice notice-warning is-dismissible"><p><strong>%1$s</strong> %2$s <a href="%3$s" class="button button-small" style="margin-inline-start:8px;">%4$s</a></p></div>',
			esc_html__( 'Abdelhamed Ad Studio:', 'abdelhamed-product-ad-studio' ),
			esc_html( $message ),
			esc_url( $update_url ),
			esc_html__( 'Update now', 'abdelhamed-product-ad-studio' )
		);
	}
}
