<?php
/**
 * Source hash calculation for stale catalog image detection (SPEC.md §4.5).
 *
 * @package AbdelhamedAdStudio\Domain
 */

namespace AbdelhamedAdStudio\Domain;

if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

/**
 * Computes deterministic SHA-1 hashes for a product/variation + template + price mode.
 *
 * @since 1.0.0
 */
final class SourceHash {

	/**
	 * Compute the current source hash for a WooCommerce product or variation.
	 *
	 * @since 1.0.0
	 * @param \WC_Product               $product     Product or variation object.
	 * @param string                    $template_id Template slug ID.
	 * @param string                    $price_mode  'baked' | 'meta_overlay' | 'none'.
	 * @param array<string, mixed>|null $template    Optional preloaded template array.
	 * @return string SHA-1 hex digest.
	 */
	public static function for_product( \WC_Product $product, $template_id, $price_mode, $template = null ) {
		if ( null === $template ) {
			$template = TemplateRepository::find( $template_id );
		}

		$template_json    = is_array( $template ) ? (string) wp_json_encode( $template ) : '';
		$template_version = is_array( $template ) && isset( $template['version'] ) ? (int) $template['version'] : 1;
		$uses_stock       = false !== strpos( $template_json, '{{product.stock}}' ) || false !== strpos( $template_json, '{{copy.last_items}}' );
		$uses_reviews     = false !== strpos( $template_json, '{{product.rating}}' ) || false !== strpos( $template_json, '{{product.review' );

		$image_id = (int) $product->get_image_id();
		if ( 0 === $image_id && $product->is_type( 'variation' ) ) {
			$parent = wc_get_product( $product->get_parent_id() );
			if ( $parent instanceof \WC_Product ) {
				$image_id = (int) $parent->get_image_id();
			}
		}

		$brand_kit = BrandKit::get();
		$payload   = array(
			'id'                => (int) $product->get_id(),
			'title'             => (string) $product->get_name(),
			'image_id'          => $image_id,
			'brand_kit_version' => (int) $brand_kit['version'],
			'template_id'       => (string) $template_id,
			'template_version'  => $template_version,
			'price_mode'        => (string) $price_mode,
		);

		// Price fields are excluded when Meta renders live price overlays (SPEC.md §4.5).
		if ( 'meta_overlay' !== $price_mode ) {
			$from = $product->get_date_on_sale_from();
			$to   = $product->get_date_on_sale_to();

			$payload['regular_price'] = (string) $product->get_regular_price();
			$payload['sale_price']    = (string) $product->get_sale_price();
			$payload['sale_from']     = $from ? $from->getTimestamp() : 0;
			$payload['sale_to']       = $to ? $to->getTimestamp() : 0;
			$payload['currency']      = (string) get_woocommerce_currency();
			$payload['price_format']  = array(
				'decimals'     => (int) wc_get_price_decimals(),
				'decimal_sep'  => (string) wc_get_price_decimal_separator(),
				'thousand_sep' => (string) wc_get_price_thousand_separator(),
				'currency_pos' => (string) get_option( 'woocommerce_currency_pos', 'left' ),
			);
		}

		if ( $uses_stock ) {
			$payload['stock'] = $product->managing_stock() ? (int) $product->get_stock_quantity() : null;
		}

		if ( $uses_reviews ) {
			$review_product = $product;
			if ( $product->is_type( 'variation' ) ) {
				$parent = wc_get_product( $product->get_parent_id() );
				if ( $parent instanceof \WC_Product ) {
					$review_product = $parent;
				}
			}
			$payload['rating']       = (float) $review_product->get_average_rating();
			$payload['review_count'] = (int) $review_product->get_review_count();
		}

		return sha1( (string) wp_json_encode( $payload ) );
	}
}
