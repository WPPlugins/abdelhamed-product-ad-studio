<?php
/**
 * Batch Meta Catalog CSV & XML feed builder (SPEC.md §9.3 A).
 *
 * Uses WP_Filesystem (zero fopen/fwrite/fclose calls) and supports Meta's verified
 * multi-aspect-ratio image tag syntax (ASPECT_RATIO_4_5_PREFERRED,
 * ASPECT_RATIO_9_16_PREFERRED, STORY_PREFERRED, REELS_PREFERRED).
 *
 * @package AbdelhamedAdStudio\Feed
 */

namespace AbdelhamedAdStudio\Feed;

use AbdelhamedAdStudio\Compat\CustomFields;
use AbdelhamedAdStudio\Plugin;

if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

/**
 * Generates cached CSV and XML Meta catalog feed files in uploads/apas/.
 *
 * @since 1.0.0
 */
final class FeedBuilder {

	/**
	 * Batch size per WP-Cron page.
	 *
	 * @var int
	 */
	const BATCH_SIZE = 200;

	/**
	 * Option key tracking last build status.
	 *
	 * @var string
	 */
	const STATUS_OPTION = 'apas_feed_build_status';

	/**
	 * Return paths for the cached CSV and XML feed files.
	 *
	 * @since 1.0.0
	 * @return array<string, string>
	 */
	public static function get_feed_paths() {
		$upload   = wp_upload_dir();
		$dir      = trailingslashit( $upload['basedir'] ) . 'apas';
		$settings = wp_parse_args( (array) get_option( APAS_OPTION_SETTINGS, array() ), Plugin::default_settings() );
		$hash     = substr( hash( 'sha256', (string) $settings['feed_key'] . wp_salt() ), 0, 12 );

		return array(
			'dir' => $dir,
			'csv' => trailingslashit( $dir ) . 'feed-' . $hash . '.csv',
			'xml' => trailingslashit( $dir ) . 'feed-' . $hash . '.xml',
		);
	}

	/**
	 * Return last feed build metadata.
	 *
	 * @since 1.0.0
	 * @return array<string, mixed>
	 */
	public static function get_status() {
		$paths  = self::get_feed_paths();
		$status = get_option( self::STATUS_OPTION, array() );
		$status = is_array( $status ) ? $status : array();

		return array(
			'csv_exists' => is_readable( $paths['csv'] ),
			'xml_exists' => is_readable( $paths['xml'] ),
			'item_count' => isset( $status['item_count'] ) ? (int) $status['item_count'] : 0,
			'built_at'   => isset( $status['built_at'] ) ? (string) $status['built_at'] : '',
		);
	}

	/**
	 * Build both CSV and XML catalog feeds across all published products in batches of 200.
	 *
	 * @since 1.0.0
	 * @return array<string, mixed>
	 */
	public static function rebuild_all() {
		$settings         = wp_parse_args( (array) get_option( APAS_OPTION_SETTINGS, array() ), Plugin::default_settings() );
		$id_format        = isset( $settings['feed_id_format'] ) ? (string) $settings['feed_id_format'] : 'sku_or_wc_post';
		$multi_ratio_tags = ! isset( $settings['feed_multi_ratio_tags'] ) || (bool) $settings['feed_multi_ratio_tags'];
		$currency         = (string) get_woocommerce_currency();
		$brand            = html_entity_decode( (string) get_bloginfo( 'name' ), ENT_QUOTES, 'UTF-8' );
		$paths            = self::get_feed_paths();

		if ( ! is_dir( $paths['dir'] ) ) {
			wp_mkdir_p( $paths['dir'] );
		}

		global $wp_filesystem;
		if ( ! $wp_filesystem ) {
			require_once ABSPATH . 'wp-admin/includes/file.php';
			WP_Filesystem();
		}

		if ( $wp_filesystem && ! $wp_filesystem->exists( trailingslashit( $paths['dir'] ) . 'index.php' ) ) {
			$wp_filesystem->put_contents( trailingslashit( $paths['dir'] ) . 'index.php', "<?php\n// Silence is golden.\n", FS_CHMOD_FILE );
		}

		$headers = array(
			'id',
			'title',
			'description',
			'availability',
			'condition',
			'price',
			'sale_price',
			'sale_price_effective_date',
			'link',
			'image_link',
			'additional_image_link',
			'brand',
			'item_group_id',
		);

		if ( $multi_ratio_tags ) {
			$headers = array_merge(
				$headers,
				array(
					'image[0].url',
					'image[0].tag[0]',
					'image[1].url',
					'image[1].tag[0]',
					'image[1].tag[1]',
					'image[1].tag[2]',
				)
			);
		}

		$csv_lines = array( self::encode_csv_row( $headers ) );
		$xml_items = array();
		$page      = 1;
		$count     = 0;

		do {
			$batch = wc_get_products(
				array(
					'status'  => 'publish',
					'limit'   => self::BATCH_SIZE,
					'page'    => $page,
					'orderby' => 'ID',
					'order'   => 'ASC',
				)
			);

			if ( empty( $batch ) ) {
				break;
			}

			foreach ( $batch as $product ) {
				if ( ! $product instanceof \WC_Product ) {
					continue;
				}

				if ( $product->is_type( 'variable' ) ) {
					$group_id = self::format_item_id( $product, $id_format );
					foreach ( (array) $product->get_children() as $vid ) {
						$variation = wc_get_product( absint( $vid ) );
						if ( ! $variation instanceof \WC_Product_Variation || 'publish' !== $variation->get_status() ) {
							continue;
						}
						$row = self::build_item_row( $variation, $product, $group_id, $id_format, $currency, $brand );
						if ( null === $row ) {
							continue;
						}
						$csv_lines[] = self::encode_csv_row( self::row_to_csv_cells( $row, $multi_ratio_tags ) );
						$xml_items[] = self::row_to_xml_item( $row, $multi_ratio_tags );
						++$count;
					}
				} else {
					$row = self::build_item_row( $product, $product, '', $id_format, $currency, $brand );
					if ( null === $row ) {
						continue;
					}
					$csv_lines[] = self::encode_csv_row( self::row_to_csv_cells( $row, $multi_ratio_tags ) );
					$xml_items[] = self::row_to_xml_item( $row, $multi_ratio_tags );
					++$count;
				}
			}

			$batch_count = count( $batch );
			++$page;
		} while ( self::BATCH_SIZE === $batch_count );

		$csv_body = "\xEF\xBB\xBF" . implode( "\r\n", $csv_lines ) . "\r\n";
		$xml_body = "<?xml version=\"1.0\" encoding=\"UTF-8\"?>\n"
			. "<rss version=\"2.0\" xmlns:g=\"http://base.google.com/ns/1.0\">\n"
			. "<channel>\n"
			. '<title>' . self::xml_escape( $brand . ' — Meta Catalog Feed' ) . "</title>\n"
			. '<link>' . self::xml_escape( home_url( '/' ) ) . "</link>\n"
			. '<description>' . self::xml_escape( 'Generated locally by Abdelhamed Product Ad Studio for WooCommerce.' ) . "</description>\n"
			. implode( "\n", $xml_items ) . "\n"
			. "</channel>\n</rss>\n";

		if ( $wp_filesystem ) {
			$wp_filesystem->put_contents( $paths['csv'], $csv_body, FS_CHMOD_FILE );
			$wp_filesystem->put_contents( $paths['xml'], $xml_body, FS_CHMOD_FILE );
		}

		$status = array(
			'item_count' => $count,
			'built_at'   => gmdate( 'c' ),
		);
		update_option( self::STATUS_OPTION, $status, false );

		return self::get_status();
	}

	/**
	 * Format a product or variation ID according to store feed ID settings (SPEC.md §9.3 A).
	 *
	 * @since 1.0.0
	 * @param \WC_Product $product   Product or variation.
	 * @param string      $id_format 'sku_or_wc_post' | 'wc_post_id' | 'numeric_id'.
	 * @return string
	 */
	public static function format_item_id( \WC_Product $product, $id_format = 'sku_or_wc_post' ) {
		if ( 'numeric_id' === $id_format ) {
			return (string) $product->get_id();
		}
		if ( 'wc_post_id' === $id_format ) {
			return 'wc_post_' . $product->get_id();
		}
		$sku = trim( (string) $product->get_sku() );
		return '' !== $sku ? $sku : 'wc_post_' . $product->get_id();
	}

	/**
	 * Build normalized Meta catalog fields for a single item.
	 *
	 * @since 1.0.0
	 * @param \WC_Product $item           Product or variation.
	 * @param \WC_Product $parent_product Parent product.
	 * @param string      $group_id       Parent item_group_id (empty for simple products).
	 * @param string      $id_format      Feed ID format.
	 * @param string      $currency       ISO 4217 currency code.
	 * @param string      $brand          Store brand name.
	 * @return array<string, string>|null
	 */
	private static function build_item_row( \WC_Product $item, \WC_Product $parent_product, $group_id, $id_format, $currency, $brand ) {
		$orig_img_id = (int) $item->get_image_id();
		if ( 0 === $orig_img_id ) {
			$orig_img_id = (int) $parent_product->get_image_id();
		}
		$orig_img_url = $orig_img_id > 0 ? (string) wp_get_attachment_url( $orig_img_id ) : '';

		// Read catalog images from item first, falling back to parent catalog images if variation shares parent image.
		$cat_1x1  = (string) get_post_meta( (int) $item->get_id(), CustomFields::META_1X1, true );
		$cat_4x5  = (string) get_post_meta( (int) $item->get_id(), CustomFields::META_4X5, true );
		$cat_9x16 = (string) get_post_meta( (int) $item->get_id(), CustomFields::META_9X16, true );

		if ( '' === $cat_1x1 && $item->is_type( 'variation' ) && (int) $item->get_image_id() === (int) $parent_product->get_image_id() ) {
			$cat_1x1  = (string) get_post_meta( (int) $parent_product->get_id(), CustomFields::META_1X1, true );
			$cat_4x5  = (string) get_post_meta( (int) $parent_product->get_id(), CustomFields::META_4X5, true );
			$cat_9x16 = (string) get_post_meta( (int) $parent_product->get_id(), CustomFields::META_9X16, true );
		}

		$primary_image = '' !== $cat_1x1 ? $cat_1x1 : $orig_img_url;
		if ( '' === $primary_image ) {
			return null;
		}

		$additional_urls = array();
		if ( '' !== $cat_1x1 && '' !== $orig_img_url && $orig_img_url !== $cat_1x1 ) {
			$additional_urls[] = $orig_img_url;
		}
		foreach ( array_slice( (array) $parent_product->get_gallery_image_ids(), 0, 4 ) as $gid ) {
			$g_url = (string) wp_get_attachment_url( absint( $gid ) );
			if ( '' !== $g_url && $g_url !== $primary_image && ! in_array( $g_url, $additional_urls, true ) ) {
				$additional_urls[] = $g_url;
			}
		}

		$regular = (float) $item->get_regular_price();
		$price   = (float) $item->get_price();
		if ( $regular <= 0 ) {
			$regular = $price;
		}

		$on_sale       = $item->is_on_sale() && $regular > $price && $price > 0;
		$sale_price    = $on_sale ? number_format( $price, 2, '.', '' ) . ' ' . $currency : '';
		$regular_price = number_format( $regular, 2, '.', '' ) . ' ' . $currency;

		$sale_effective = '';
		$from           = $item->get_date_on_sale_from();
		$to             = $item->get_date_on_sale_to();
		if ( $on_sale && $from && $to ) {
			$sale_effective = $from->format( 'c' ) . '/' . $to->format( 'c' );
		}

		$raw_desc = (string) $item->get_description();
		if ( '' === trim( $raw_desc ) ) {
			$raw_desc = (string) $parent_product->get_short_description();
		}
		if ( '' === trim( $raw_desc ) ) {
			$raw_desc = (string) $parent_product->get_description();
		}
		$clean_desc = trim( preg_replace( '/\s+/u', ' ', wp_strip_all_tags( $raw_desc ) ) );
		if ( '' === $clean_desc ) {
			$clean_desc = html_entity_decode( wp_strip_all_tags( (string) $item->get_name() ), ENT_QUOTES, 'UTF-8' );
		}

		return array(
			'id'                        => self::format_item_id( $item, $id_format ),
			'title'                     => html_entity_decode( wp_strip_all_tags( (string) $item->get_name() ), ENT_QUOTES, 'UTF-8' ),
			'description'               => $clean_desc,
			'availability'              => $item->is_in_stock() ? 'in stock' : 'out of stock',
			'condition'                 => 'new',
			'price'                     => $regular_price,
			'sale_price'                => $sale_price,
			'sale_price_effective_date' => $sale_effective,
			'link'                      => (string) $item->get_permalink(),
			'image_link'                => $primary_image,
			'additional_image_link'     => implode( ',', $additional_urls ),
			'brand'                     => $brand,
			'item_group_id'             => $group_id,
			'img_4x5'                   => $cat_4x5,
			'img_9x16'                  => $cat_9x16,
		);
	}

	/**
	 * Convert a normalized item row into ordered CSV cells.
	 *
	 * @since 1.0.0
	 * @param array<string, string> $row              Normalized row.
	 * @param bool                  $multi_ratio_tags Include multi-ratio image tag columns.
	 * @return array<int, string>
	 */
	private static function row_to_csv_cells( array $row, $multi_ratio_tags ) {
		$cells = array(
			$row['id'],
			$row['title'],
			$row['description'],
			$row['availability'],
			$row['condition'],
			$row['price'],
			$row['sale_price'],
			$row['sale_price_effective_date'],
			$row['link'],
			$row['image_link'],
			$row['additional_image_link'],
			$row['brand'],
			$row['item_group_id'],
		);

		if ( $multi_ratio_tags ) {
			$cells[] = $row['img_4x5'];
			$cells[] = '' !== $row['img_4x5'] ? 'ASPECT_RATIO_4_5_PREFERRED' : '';
			$cells[] = $row['img_9x16'];
			$cells[] = '' !== $row['img_9x16'] ? 'ASPECT_RATIO_9_16_PREFERRED' : '';
			$cells[] = '' !== $row['img_9x16'] ? 'STORY_PREFERRED' : '';
			$cells[] = '' !== $row['img_9x16'] ? 'REELS_PREFERRED' : '';
		}

		return $cells;
	}

	/**
	 * Convert a normalized item row into an RSS XML <item> block.
	 *
	 * @since 1.0.0
	 * @param array<string, string> $row              Normalized row.
	 * @param bool                  $multi_ratio_tags Include multi-ratio <image> nodes.
	 * @return string
	 */
	private static function row_to_xml_item( array $row, $multi_ratio_tags ) {
		$out  = "<item>\n";
		$tags = array(
			'g:id'                        => $row['id'],
			'g:title'                     => $row['title'],
			'g:description'               => $row['description'],
			'g:availability'              => $row['availability'],
			'g:condition'                 => $row['condition'],
			'g:price'                     => $row['price'],
			'g:sale_price'                => $row['sale_price'],
			'g:sale_price_effective_date' => $row['sale_price_effective_date'],
			'g:link'                      => $row['link'],
			'g:image_link'                => $row['image_link'],
			'g:brand'                     => $row['brand'],
			'g:item_group_id'             => $row['item_group_id'],
		);

		foreach ( $tags as $tag => $value ) {
			if ( '' !== $value ) {
				$out .= '  <' . $tag . '>' . self::xml_escape( $value ) . '</' . $tag . ">\n";
			}
		}

		if ( '' !== $row['additional_image_link'] ) {
			foreach ( explode( ',', $row['additional_image_link'] ) as $add_url ) {
				$out .= '  <g:additional_image_link>' . self::xml_escape( trim( $add_url ) ) . "</g:additional_image_link>\n";
			}
		}

		if ( $multi_ratio_tags ) {
			if ( '' !== $row['img_4x5'] ) {
				$out .= "  <image>\n"
					. '    <url>' . self::xml_escape( $row['img_4x5'] ) . "</url>\n"
					. "    <tag>ASPECT_RATIO_4_5_PREFERRED</tag>\n"
					. "  </image>\n";
			}
			if ( '' !== $row['img_9x16'] ) {
				$out .= "  <image>\n"
					. '    <url>' . self::xml_escape( $row['img_9x16'] ) . "</url>\n"
					. "    <tag>ASPECT_RATIO_9_16_PREFERRED</tag>\n"
					. "    <tag>STORY_PREFERRED</tag>\n"
					. "    <tag>REELS_PREFERRED</tag>\n"
					. "  </image>\n";
			}
		}

		$out .= '</item>';
		return $out;
	}

	/**
	 * Encode an RFC-4180 CSV line without fopen/fputcsv (WP.org PCP compliant).
	 *
	 * @since 1.0.0
	 * @param array<int, string> $cells Ordered cell strings.
	 * @return string
	 */
	private static function encode_csv_row( array $cells ) {
		$escaped = array();
		foreach ( $cells as $cell ) {
			$str = (string) $cell;
			// Guard spreadsheet formula injection on leading = + - @.
			if ( '' !== $str && in_array( $str[0], array( '=', '+', '-', '@' ), true ) ) {
				$str = "'" . $str;
			}
			$escaped[] = '"' . str_replace( '"', '""', $str ) . '"';
		}
		return implode( ',', $escaped );
	}

	/**
	 * Escape text safely for XML nodes.
	 *
	 * @since 1.0.0
	 * @param string $value Raw string.
	 * @return string
	 */
	private static function xml_escape( $value ) {
		return htmlspecialchars( (string) $value, ENT_XML1 | ENT_QUOTES, 'UTF-8' );
	}
}
