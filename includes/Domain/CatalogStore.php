<?php
/**
 * Per-product and per-variation Catalog Studio image storage and stale tracking.
 *
 * @package AbdelhamedAdStudio\Domain
 */

namespace AbdelhamedAdStudio\Domain;

use AbdelhamedAdStudio\Compat\CustomFields;
use AbdelhamedAdStudio\Compat\MetaForWooCommerce;

if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

/**
 * Manages _apas_catalog metadata, replacement of previous catalog attachments,
 * stale detection, and debounced feed rebuild scheduling.
 *
 * @since 1.0.0
 */
final class CatalogStore {

	/**
	 * Product/variation catalog metadata key (SPEC.md §4.4).
	 *
	 * @var string
	 */
	const META_KEY = '_apas_catalog';

	/**
	 * Transient key caching stale catalog item count for 15 minutes.
	 *
	 * @var string
	 */
	const STALE_TRANSIENT = 'apas_stale_catalog_count';

	/**
	 * Save/replace up to 3 catalog images (1:1, 4:5, 9:16) for a product or variation.
	 *
	 * @since 1.0.0
	 * @param int                  $item_id   Product or variation ID.
	 * @param array<string, array> $files     Map of ratio ('1:1'|'4:5'|'9:16') => $_FILES item.
	 * @param array<string, mixed> $meta      Metadata (template_id, template_version, style, price_mode).
	 * @return array<string, mixed>|\WP_Error
	 */
	public static function save_item( $item_id, array $files, array $meta ) {
		$product = wc_get_product( absint( $item_id ) );
		if ( ! $product instanceof \WC_Product ) {
			return new \WP_Error(
				'apas_item_not_found',
				__( 'Product or variation not found.', 'abdelhamed-product-ad-studio' ),
				array( 'status' => 404 )
			);
		}

		$parent_id   = $product->is_type( 'variation' ) ? (int) $product->get_parent_id() : (int) $product->get_id();
		$template_id = isset( $meta['template_id'] ) ? sanitize_key( (string) $meta['template_id'] ) : 'brand-frame';
		$style       = isset( $meta['style'] ) ? sanitize_key( (string) $meta['style'] ) : 'bold-sale';
		$price_mode  = isset( $meta['price_mode'] ) && in_array( $meta['price_mode'], array( 'baked', 'meta_overlay', 'none' ), true )
			? (string) $meta['price_mode']
			: 'meta_overlay';

		$template         = TemplateRepository::find( $template_id );
		$template_version = is_array( $template ) && isset( $template['version'] ) ? (int) $template['version'] : 1;
		$source_hash      = SourceHash::for_product( $product, $template_id, $price_mode, $template );

		$previous        = get_post_meta( (int) $product->get_id(), self::META_KEY, true );
		$previous_images = is_array( $previous ) && isset( $previous['images'] ) ? (array) $previous['images'] : array();
		$new_images      = array();
		$allowed_ratios  = array( '1:1', '4:5', '9:16' );

		foreach ( $allowed_ratios as $ratio ) {
			if ( empty( $files[ $ratio ] ) || ! is_array( $files[ $ratio ] ) ) {
				continue;
			}

			$uploaded = CreativeStore::save_upload(
				$files[ $ratio ],
				array(
					'product_id'       => $parent_id,
					'variation_id'     => $product->is_type( 'variation' ) ? (int) $product->get_id() : 0,
					'template_id'      => $template_id,
					'template_version' => $template_version,
					'style'            => $style,
					'ratio'            => $ratio,
					'kind'             => 'catalog',
					'price_mode'       => $price_mode,
					'source_hash'      => $source_hash,
				)
			);

			if ( is_wp_error( $uploaded ) ) {
				// Roll back newly uploaded attachments from this batch on error.
				foreach ( $new_images as $created_id ) {
					wp_delete_attachment( (int) $created_id, true );
				}
				return $uploaded;
			}

			$new_images[ $ratio ] = (int) $uploaded['id'];
		}

		if ( empty( $new_images ) ) {
			return new \WP_Error(
				'apas_no_catalog_images',
				__( 'At least one catalog image (1:1, 4:5, or 9:16) must be uploaded.', 'abdelhamed-product-ad-studio' ),
				array( 'status' => 400 )
			);
		}

		// Delete replaced catalog attachments cleanly.
		foreach ( $previous_images as $old_id ) {
			$old_id = absint( $old_id );
			if ( $old_id > 0 && ! in_array( $old_id, $new_images, true ) && get_post_meta( $old_id, CreativeStore::META_KEY, true ) ) {
				wp_delete_attachment( $old_id, true );
			}
		}

		$record = array(
			'template_id'      => $template_id,
			'template_version' => $template_version,
			'style'            => $style,
			'price_mode'       => $price_mode,
			'images'           => $new_images,
			'source_hash'      => $source_hash,
			'generated_at'     => gmdate( 'c' ),
		);

		update_post_meta( (int) $product->get_id(), self::META_KEY, $record );
		$mirror_urls = CustomFields::sync_mirror_urls( (int) $product->get_id(), $new_images );

		if ( ! empty( $mirror_urls['1:1'] ) ) {
			MetaForWooCommerce::sync_item( (int) $product->get_id(), $mirror_urls['1:1'] );
		}

		self::invalidate_stale_cache();
		self::schedule_debounced_feed_rebuild();

		return array(
			'item_id' => (int) $product->get_id(),
			'catalog' => $record,
			'urls'    => $mirror_urls,
			'status'  => 'fresh',
		);
	}

	/**
	 * Evaluate catalog status ('missing', 'stale', or 'fresh') for a product/variation.
	 *
	 * @since 1.0.0
	 * @param \WC_Product $product Product or variation.
	 * @return array<string, mixed>
	 */
	public static function get_item_status( \WC_Product $product ) {
		$stored = get_post_meta( (int) $product->get_id(), self::META_KEY, true );
		if ( ! is_array( $stored ) || empty( $stored['images'] ) ) {
			return array(
				'status' => 'missing',
				'record' => null,
				'urls'   => array(),
			);
		}

		$template_id  = isset( $stored['template_id'] ) ? (string) $stored['template_id'] : '';
		$price_mode   = isset( $stored['price_mode'] ) ? (string) $stored['price_mode'] : 'meta_overlay';
		$current_hash = SourceHash::for_product( $product, $template_id, $price_mode );
		$is_fresh     = isset( $stored['source_hash'] ) && hash_equals( (string) $stored['source_hash'], $current_hash );

		// Confirm attachments still exist.
		$urls = array();
		foreach ( (array) $stored['images'] as $ratio => $att_id ) {
			$url = wp_get_attachment_url( absint( $att_id ) );
			if ( $url ) {
				$urls[ $ratio ] = (string) $url;
			}
		}

		if ( empty( $urls ) ) {
			return array(
				'status' => 'missing',
				'record' => null,
				'urls'   => array(),
			);
		}

		return array(
			'status' => $is_fresh ? 'fresh' : 'stale',
			'record' => $stored,
			'urls'   => $urls,
		);
	}

	/**
	 * Count stale catalog items across the store (cached 15 minutes).
	 *
	 * @since 1.0.0
	 * @return int
	 */
	public static function count_stale() {
		$cached = get_transient( self::STALE_TRANSIENT );
		if ( false !== $cached ) {
			return (int) $cached;
		}

		$stale = 0;
		$paged = 1;

		do {
			$ids = get_posts(
				array(
					'post_type'      => array( 'product', 'product_variation' ),
					'post_status'    => 'publish',
					'posts_per_page' => 100,
					'paged'          => $paged,
					'fields'         => 'ids',
					'no_found_rows'  => true,
					// phpcs:ignore WordPress.DB.SlowDBQuery.slow_db_query_meta_key -- Paginated scan capped at 500 items and cached 15 minutes in a transient.
					'meta_key'       => self::META_KEY,
				)
			);

			foreach ( $ids as $id ) {
				$product = wc_get_product( (int) $id );
				if ( ! $product instanceof \WC_Product ) {
					continue;
				}
				$status = self::get_item_status( $product );
				if ( 'stale' === $status['status'] ) {
					++$stale;
				}
			}

			$batch_count = count( $ids );
			++$paged;
		} while ( 100 === $batch_count && $paged <= 5 );

		set_transient( self::STALE_TRANSIENT, $stale, 15 * MINUTE_IN_SECONDS );
		return $stale;
	}

	/**
	 * Invalidate cached stale count when products or brand kit change.
	 *
	 * @since 1.0.0
	 * @return void
	 */
	public static function invalidate_stale_cache() {
		delete_transient( self::STALE_TRANSIENT );
	}

	/**
	 * Schedule a debounced (10-minute) Meta catalog feed rebuild when feed is enabled.
	 *
	 * @since 1.0.0
	 * @return void
	 */
	public static function schedule_debounced_feed_rebuild() {
		$settings = get_option( APAS_OPTION_SETTINGS, array() );
		if ( ! is_array( $settings ) || empty( $settings['feed_enabled'] ) ) {
			return;
		}

		if ( ! wp_next_scheduled( 'apas_rebuild_meta_feed' ) ) {
			wp_schedule_single_event( time() + ( 10 * MINUTE_IN_SECONDS ), 'apas_rebuild_meta_feed' );
		}
	}
}
