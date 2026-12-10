<?php
/**
 * Uninstall routine for Abdelhamed Product Ad Studio.
 *
 * Removes plugin options, custom template posts, transients, cron hooks,
 * and catalog meta keys. Keeps generated creative attachments by default
 * unless the user explicitly disabled `keep_files_on_uninstall`.
 *
 * @package AbdelhamedAdStudio
 */

if ( ! defined( 'WP_UNINSTALL_PLUGIN' ) ) {
	exit;
}

( static function () {
	$settings   = get_option( 'apas_settings', array() );
	$keep_files = true;

	if ( is_array( $settings ) && array_key_exists( 'keep_files_on_uninstall', $settings ) ) {
		$keep_files = (bool) $settings['keep_files_on_uninstall'];
	}

	delete_option( 'apas_brand_kit' );
	delete_option( 'apas_settings' );
	delete_transient( 'apas_stale_catalog_count' );
	wp_clear_scheduled_hook( 'apas_rebuild_meta_feed' );

	// Remove user-saved custom template posts.
	$template_ids = get_posts(
		array(
			'post_type'      => 'apas_template',
			'post_status'    => 'any',
			'posts_per_page' => -1,
			'fields'         => 'ids',
			'no_found_rows'  => true,
		)
	);

	foreach ( $template_ids as $template_id ) {
		wp_delete_post( (int) $template_id, true );
	}

	// Remove catalog meta pointers from products and variations (never touch WC data).
	$catalog_meta_keys = array(
		'_apas_catalog',
		'_apas_catalog_image_1x1',
		'_apas_catalog_image_4x5',
		'_apas_catalog_image_9x16',
	);

	foreach ( $catalog_meta_keys as $meta_key ) {
		delete_post_meta_by_key( $meta_key );
	}

	// Optionally remove generated creative attachments when configured to do so.
	if ( false === $keep_files ) {
		do {
			$attachment_ids = get_posts(
				array(
					'post_type'      => 'attachment',
					'post_status'    => 'any',
					'posts_per_page' => 100,
					'fields'         => 'ids',
					'no_found_rows'  => true,
					// phpcs:ignore WordPress.DB.SlowDBQuery.slow_db_query_meta_key -- Uninstall-only batched cleanup of plugin-owned attachments.
					'meta_key'       => '_apas_creative',
				)
			);

			foreach ( $attachment_ids as $attachment_id ) {
				wp_delete_attachment( (int) $attachment_id, true );
			}
		} while ( ! empty( $attachment_ids ) );
	}
} )();
