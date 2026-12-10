<?php
/**
 * Validated local upload and Media Library storage for generated ad creatives.
 *
 * @package AbdelhamedAdStudio\Domain
 */

namespace AbdelhamedAdStudio\Domain;

if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

/**
 * Handles saving, listing, and deleting plugin-owned Media Library attachments.
 *
 * @since 1.0.0
 */
final class CreativeStore {

	/**
	 * Attachment meta key tagging Ad Studio generated creatives.
	 *
	 * @var string
	 */
	const META_KEY = '_apas_creative';

	/**
	 * Maximum upload size in bytes (8 MB per SPEC.md §8).
	 *
	 * @var int
	 */
	const MAX_BYTES = 8388608;

	/**
	 * Expected pixel dimensions per ratio (SPEC.md §5.1, §8).
	 *
	 * @var array<string, array{width: int, height: int}>
	 */
	const RATIO_DIMENSIONS = array(
		'1:1'    => array(
			'width'  => 1080,
			'height' => 1080,
		),
		'4:5'    => array(
			'width'  => 1080,
			'height' => 1350,
		),
		'9:16'   => array(
			'width'  => 1080,
			'height' => 1920,
		),
		'1.91:1' => array(
			'width'  => 1200,
			'height' => 628,
		),
	);

	/**
	 * Validate an uploaded file and sideload it into the Media Library.
	 *
	 * @since 1.0.0
	 * @param array<string, mixed> $file Uploaded file entry from $_FILES.
	 * @param array<string, mixed> $meta Creative metadata.
	 * @return array<string, mixed>|\WP_Error
	 */
	public static function save_upload( array $file, array $meta ) {
		$ratio = isset( $meta['ratio'] ) ? (string) $meta['ratio'] : '';
		if ( ! isset( self::RATIO_DIMENSIONS[ $ratio ] ) ) {
			return new \WP_Error(
				'apas_invalid_ratio',
				__( 'Unsupported aspect ratio.', 'abdelhamed-product-ad-studio' ),
				array( 'status' => 400 )
			);
		}

		if ( empty( $file['tmp_name'] ) || ! is_readable( (string) $file['tmp_name'] ) ) {
			return new \WP_Error(
				'apas_missing_file',
				__( 'Uploaded image file is missing.', 'abdelhamed-product-ad-studio' ),
				array( 'status' => 400 )
			);
		}

		$size = isset( $file['size'] ) ? (int) $file['size'] : 0;
		if ( $size <= 0 || $size > self::MAX_BYTES ) {
			return new \WP_Error(
				'apas_file_too_large',
				__( 'Image file size must be between 1 byte and 8 MB.', 'abdelhamed-product-ad-studio' ),
				array( 'status' => 400 )
			);
		}

		$image_info = wp_getimagesize( (string) $file['tmp_name'] );
		if ( ! is_array( $image_info ) || empty( $image_info['mime'] ) ) {
			return new \WP_Error(
				'apas_invalid_image',
				__( 'Uploaded file is not a valid image.', 'abdelhamed-product-ad-studio' ),
				array( 'status' => 400 )
			);
		}

		$allowed_mimes = array( 'image/jpeg', 'image/png' );
		if ( ! in_array( $image_info['mime'], $allowed_mimes, true ) ) {
			return new \WP_Error(
				'apas_invalid_mime',
				__( 'Only JPEG and PNG images are accepted.', 'abdelhamed-product-ad-studio' ),
				array( 'status' => 400 )
			);
		}

		$expected = self::RATIO_DIMENSIONS[ $ratio ];
		if ( (int) $image_info[0] !== $expected['width'] || (int) $image_info[1] !== $expected['height'] ) {
			return new \WP_Error(
				'apas_invalid_dimensions',
				sprintf(
					/* translators: 1: expected width, 2: expected height. */
					__( 'Image dimensions must match %1$dx%2$d px for the declared ratio.', 'abdelhamed-product-ad-studio' ),
					$expected['width'],
					$expected['height']
				),
				array( 'status' => 400 )
			);
		}

		$product_id   = isset( $meta['product_id'] ) ? absint( $meta['product_id'] ) : 0;
		$variation_id = isset( $meta['variation_id'] ) ? absint( $meta['variation_id'] ) : 0;

		if ( $product_id <= 0 || 'product' !== get_post_type( $product_id ) ) {
			return new \WP_Error(
				'apas_invalid_product_parent',
				__( 'A valid WooCommerce product ID is required.', 'abdelhamed-product-ad-studio' ),
				array( 'status' => 400 )
			);
		}
		$template_id = isset( $meta['template_id'] ) ? sanitize_key( (string) $meta['template_id'] ) : 'creative';
		$style       = isset( $meta['style'] ) ? sanitize_key( (string) $meta['style'] ) : 'bold-sale';
		$kind        = isset( $meta['kind'] ) && 'catalog' === $meta['kind'] ? 'catalog' : 'social';
		$price_mode  = isset( $meta['price_mode'] ) && in_array( $meta['price_mode'], array( 'baked', 'meta_overlay', 'none' ), true )
			? (string) $meta['price_mode']
			: 'baked';

		$ext      = 'image/png' === $image_info['mime'] ? 'png' : 'jpg';
		$product  = $product_id > 0 ? wc_get_product( $product_id ) : null;
		$slug     = $product instanceof \WC_Product ? (string) $product->get_slug() : 'product-' . $product_id;
		$ratio_fn = str_replace( ':', 'x', $ratio );
		$filename = sanitize_file_name(
			sprintf(
				'%s_%s_%s_%s_%s.%s',
				$slug,
				$template_id,
				$style,
				$ratio_fn,
				gmdate( 'Y-m-d' ),
				$ext
			)
		);

		require_once ABSPATH . 'wp-admin/includes/file.php';
		require_once ABSPATH . 'wp-admin/includes/media.php';
		require_once ABSPATH . 'wp-admin/includes/image.php';

		$sideload_array = array(
			'name'     => $filename,
			'type'     => $image_info['mime'],
			'tmp_name' => $file['tmp_name'],
			'error'    => 0,
			'size'     => $size,
		);

		$attachment_id = media_handle_sideload(
			$sideload_array,
			$product_id,
			sprintf(
				/* translators: 1: template ID, 2: ratio. */
				__( 'Abdelhamed Product Ad Studio creative (%1$s, %2$s)', 'abdelhamed-product-ad-studio' ),
				$template_id,
				$ratio
			)
		);

		if ( is_wp_error( $attachment_id ) ) {
			return $attachment_id;
		}

		$stored_meta = array(
			'product_id'       => $product_id,
			'variation_id'     => $variation_id,
			'template_id'      => $template_id,
			'template_version' => isset( $meta['template_version'] ) ? max( 1, absint( $meta['template_version'] ) ) : 1,
			'style'            => $style,
			'ratio'            => $ratio,
			'kind'             => $kind,
			'price_mode'       => $price_mode,
			'source_hash'      => isset( $meta['source_hash'] ) ? sanitize_text_field( (string) $meta['source_hash'] ) : '',
			'created_at'       => gmdate( 'c' ),
		);

		update_post_meta( (int) $attachment_id, self::META_KEY, $stored_meta );

		return array(
			'id'        => (int) $attachment_id,
			'url'       => (string) wp_get_attachment_url( (int) $attachment_id ),
			'thumb_url' => (string) wp_get_attachment_image_url( (int) $attachment_id, 'medium' ),
			'meta'      => $stored_meta,
		);
	}

	/**
	 * List generated creatives belonging to a WooCommerce product.
	 *
	 * @since 1.0.0
	 * @param int $product_id Product ID.
	 * @param int $limit      Max results.
	 * @return array<int, array<string, mixed>>
	 */
	public static function list_for_product( $product_id, $limit = 30 ) {
		$attachments = get_posts(
			array(
				'post_type'      => 'attachment',
				'post_status'    => 'inherit',
				'post_parent'    => absint( $product_id ),
				'posts_per_page' => max( 1, min( 100, absint( $limit ) ) ),
				'orderby'        => 'date',
				'order'          => 'DESC',
				'no_found_rows'  => true,
				// phpcs:ignore WordPress.DB.SlowDBQuery.slow_db_query_meta_key -- Scoped by post_parent (indexed) to list creatives of a single product.
				'meta_key'       => self::META_KEY,
			)
		);

		$items = array();
		foreach ( $attachments as $attachment ) {
			$meta = get_post_meta( (int) $attachment->ID, self::META_KEY, true );
			if ( ! is_array( $meta ) ) {
				continue;
			}
			$items[] = array(
				'id'        => (int) $attachment->ID,
				'url'       => (string) wp_get_attachment_url( (int) $attachment->ID ),
				'thumb_url' => (string) wp_get_attachment_image_url( (int) $attachment->ID, 'medium' ),
				'meta'      => $meta,
			);
		}

		return $items;
	}

	/**
	 * Delete a Ad Studio generated attachment only if it carries _apas_creative meta.
	 *
	 * @since 1.0.0
	 * @param int $attachment_id Attachment ID.
	 * @return true|\WP_Error
	 */
	public static function delete( $attachment_id ) {
		$id   = absint( $attachment_id );
		$meta = get_post_meta( $id, self::META_KEY, true );
		if ( empty( $meta ) || 'attachment' !== get_post_type( $id ) ) {
			return new \WP_Error(
				'apas_not_a_creative',
				__( 'Attachment is not a Ad Studio generated creative.', 'abdelhamed-product-ad-studio' ),
				array( 'status' => 404 )
			);
		}

		$deleted = wp_delete_attachment( $id, true );
		if ( false === $deleted ) {
			return new \WP_Error(
				'apas_delete_failed',
				__( 'Could not delete creative attachment.', 'abdelhamed-product-ad-studio' ),
				array( 'status' => 500 )
			);
		}

		return true;
	}
}
