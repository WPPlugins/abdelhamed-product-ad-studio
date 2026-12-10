<?php
/**
 * Public stable custom fields contract for third-party feed plugins (SPEC.md §4.4, §9.3 B).
 *
 * @package AbdelhamedAdStudio\Compat
 */

namespace AbdelhamedAdStudio\Compat;

if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

/**
 * Exposes the plugin's public catalog image URL meta keys.
 * Never rename these meta keys after v1.0 release.
 *
 * @since 1.0.0
 */
final class CustomFields {

	/**
	 * Public 1:1 catalog image absolute URL meta key.
	 *
	 * @var string
	 */
	const META_1X1 = '_apas_catalog_image_1x1';

	/**
	 * Public 4:5 catalog image absolute URL meta key.
	 *
	 * @var string
	 */
	const META_4X5 = '_apas_catalog_image_4x5';

	/**
	 * Public 9:16 catalog image absolute URL meta key.
	 *
	 * @var string
	 */
	const META_9X16 = '_apas_catalog_image_9x16';

	/**
	 * Map of aspect ratio string => public meta key.
	 *
	 * @var array<string, string>
	 */
	const RATIO_META_MAP = array(
		'1:1'  => self::META_1X1,
		'4:5'  => self::META_4X5,
		'9:16' => self::META_9X16,
	);

	/**
	 * Keep mirror URL meta fields synchronized on a product or variation.
	 *
	 * @since 1.0.0
	 * @param int                $post_id Product or variation ID.
	 * @param array<string, int> $images  Map of ratio ('1:1'|'4:5'|'9:16') => attachment ID.
	 * @return array<string, string> Map of ratio => absolute URL.
	 */
	public static function sync_mirror_urls( $post_id, array $images ) {
		$urls = array();

		foreach ( self::RATIO_META_MAP as $ratio => $meta_key ) {
			$attachment_id = isset( $images[ $ratio ] ) ? absint( $images[ $ratio ] ) : 0;
			$url           = $attachment_id > 0 ? (string) wp_get_attachment_url( $attachment_id ) : '';

			if ( '' !== $url ) {
				update_post_meta( absint( $post_id ), $meta_key, esc_url_raw( $url ) );
				$urls[ $ratio ] = $url;
			} else {
				delete_post_meta( absint( $post_id ), $meta_key );
			}
		}

		return $urls;
	}
}
