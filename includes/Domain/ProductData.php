<?php
/**
 * Builds normalized WooCommerce product rendering payloads (SPEC.md §6.1, §8).
 *
 * @package AbdelhamedAdStudio\Domain
 */

namespace AbdelhamedAdStudio\Domain;

if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

/**
 * Reads WooCommerce product/variation data without ever modifying it.
 *
 * @since 1.0.0
 */
final class ProductData {

	/**
	 * Build the full rendering payload for a product or variation ID.
	 *
	 * @since 1.0.0
	 * @param int $product_id   Product or variation ID.
	 * @param int $variation_id Optional variation ID override.
	 * @return array<string, mixed>|\WP_Error
	 */
	public static function build( $product_id, $variation_id = 0 ) {
		$product = wc_get_product( absint( $product_id ) );
		if ( ! $product instanceof \WC_Product ) {
			return new \WP_Error(
				'apas_product_not_found',
				__( 'Product not found.', 'abdelhamed-product-ad-studio' ),
				array( 'status' => 404 )
			);
		}

		$parent = $product;
		$active = $product;

		if ( $product->is_type( 'variation' ) ) {
			$maybe_parent = wc_get_product( $product->get_parent_id() );
			if ( $maybe_parent instanceof \WC_Product ) {
				$parent = $maybe_parent;
			}
		} elseif ( $variation_id > 0 && $product->is_type( 'variable' ) ) {
			$maybe_variation = wc_get_product( absint( $variation_id ) );
			if ( $maybe_variation instanceof \WC_Product_Variation && (int) $maybe_variation->get_parent_id() === (int) $product->get_id() ) {
				$active = $maybe_variation;
			}
		}

		$image_id = (int) $active->get_image_id();
		if ( 0 === $image_id ) {
			$image_id = (int) $parent->get_image_id();
		}

		$gallery_ids = array_slice( array_values( array_filter( array_map( 'absint', (array) $parent->get_gallery_image_ids() ) ) ), 0, 4 );
		$gallery     = array();
		foreach ( $gallery_ids as $gid ) {
			$gallery[] = array(
				'id'  => $gid,
				'url' => BrandKit::proxy_url_for_attachment( $gid ),
			);
		}

		$price_data = self::extract_prices( $active );
		$title      = html_entity_decode( wp_strip_all_tags( (string) $active->get_name() ), ENT_QUOTES, 'UTF-8' );
		$short      = self::extract_short_title( $title );

		$sale_to_date = $active->get_date_on_sale_to();
		$sale_ends    = $sale_to_date ? date_i18n( get_option( 'date_format' ), $sale_to_date->getTimestamp() ) : '';

		$stock = $active->managing_stock() ? (int) $active->get_stock_quantity() : null;
		if ( null === $stock && $parent->managing_stock() ) {
			$stock = (int) $parent->get_stock_quantity();
		}

		$variations_bundle = self::extract_variations( $parent );

		return array(
			'id'               => (int) $active->get_id(),
			'parent_id'        => (int) $parent->get_id(),
			'is_variation'     => $active->is_type( 'variation' ),
			'type'             => (string) $parent->get_type(),
			'slug'             => (string) $parent->get_slug(),
			'sku'              => (string) $active->get_sku(),
			'title'            => $title,
			'short_title'      => $short,
			'permalink'        => (string) $active->get_permalink(),
			'image'            => $image_id,
			'image_url'        => $image_id > 0 ? BrandKit::proxy_url_for_attachment( $image_id ) : '',
			'gallery'          => array_map(
				static function ( $item ) {
					return $item['url'];
				},
				$gallery
			),
			'gallery_items'    => $gallery,
			'price'            => $price_data['price'],
			'regular_price'    => $price_data['regular_price'],
			'on_sale'          => $price_data['on_sale'],
			'discount_percent' => $price_data['discount_percent'],
			'discount_amount'  => $price_data['discount_amount'],
			'sale_ends'        => $sale_ends,
			'stock'            => $stock,
			'stock_status'     => (string) $active->get_stock_status(),
			'rating'           => (float) $parent->get_average_rating(),
			'review_count'     => (int) $parent->get_review_count(),
			'review'           => self::extract_best_review( (int) $parent->get_id() ),
			'variants'         => $variations_bundle['swatches'],
			'variations'       => $variations_bundle['all'],
			'price_format'     => self::store_price_format(),
			'active_coupons'   => self::active_coupons(),
		);
	}

	/**
	 * Return WooCommerce store price formatting settings.
	 *
	 * @since 1.0.0
	 * @return array<string, mixed>
	 */
	public static function store_price_format() {
		return array(
			'currency'        => (string) get_woocommerce_currency(),
			'currency_symbol' => html_entity_decode( (string) get_woocommerce_currency_symbol(), ENT_QUOTES, 'UTF-8' ),
			'currency_pos'    => (string) get_option( 'woocommerce_currency_pos', 'left' ),
			'decimals'        => (int) wc_get_price_decimals(),
			'decimal_sep'     => (string) wc_get_price_decimal_separator(),
			'thousand_sep'    => (string) wc_get_price_thousand_separator(),
		);
	}

	/**
	 * Extract numeric pricing and discount math for simple, variable, or variation products.
	 *
	 * @since 1.0.0
	 * @param \WC_Product $product Product object.
	 * @return array<string, mixed>
	 */
	private static function extract_prices( \WC_Product $product ) {
		if ( $product->is_type( 'variable' ) ) {
			$price   = (float) $product->get_variation_price( 'min', true );
			$regular = (float) $product->get_variation_regular_price( 'min', true );
			$on_sale = $product->is_on_sale() && $regular > $price && $price > 0;
		} else {
			$price   = (float) wc_get_price_to_display( $product );
			$regular = (float) wc_get_price_to_display( $product, array( 'price' => $product->get_regular_price() ) );
			$on_sale = $product->is_on_sale() && $regular > $price && $price > 0;
		}

		if ( $regular <= 0 ) {
			$regular = $price;
		}

		$discount_amount  = $on_sale ? round( $regular - $price, wc_get_price_decimals() ) : 0.0;
		$discount_percent = ( $on_sale && $regular > 0 ) ? (int) round( ( ( $regular - $price ) / $regular ) * 100 ) : 0;

		return array(
			'price'            => $price,
			'regular_price'    => $regular,
			'on_sale'          => $on_sale,
			'discount_amount'  => $discount_amount,
			'discount_percent' => $discount_percent,
		);
	}

	/**
	 * Trim product title at first separator (-, |, ,) per SPEC.md §6.1.
	 *
	 * @since 1.0.0
	 * @param string $title Full title.
	 * @return string
	 */
	private static function extract_short_title( $title ) {
		$parts = preg_split( '/\s*(?:\||,|–|—|\s-\s)\s*/u', $title, 2 );
		$short = isset( $parts[0] ) ? trim( (string) $parts[0] ) : $title;
		return '' !== $short ? $short : $title;
	}

	/**
	 * Return the best recent approved review (<= 140 chars, first name only).
	 *
	 * @since 1.0.0
	 * @param int $product_id Parent product ID.
	 * @return array<string, mixed>|null
	 */
	private static function extract_best_review( $product_id ) {
		$comments = get_comments(
			array(
				'post_id' => $product_id,
				'status'  => 'approve',
				'type'    => 'review',
				'number'  => 10,
				'orderby' => 'comment_date_gmt',
				'order'   => 'DESC',
			)
		);

		if ( empty( $comments ) ) {
			return null;
		}

		$best        = null;
		$best_rating = 0;

		foreach ( $comments as $comment ) {
			$text = trim( wp_strip_all_tags( (string) $comment->comment_content ) );
			if ( '' === $text ) {
				continue;
			}
			$rating = (int) get_comment_meta( (int) $comment->comment_ID, 'rating', true );
			if ( null === $best || $rating > $best_rating ) {
				$best        = $comment;
				$best_rating = $rating;
			}
		}

		if ( ! $best ) {
			return null;
		}

		$clean_text = preg_replace( '/\s+/u', ' ', trim( wp_strip_all_tags( (string) $best->comment_content ) ) );
		if ( function_exists( 'mb_strlen' ) && mb_strlen( $clean_text, 'UTF-8' ) > 140 ) {
			$clean_text = rtrim( mb_substr( $clean_text, 0, 137, 'UTF-8' ) ) . '…';
		} elseif ( strlen( $clean_text ) > 140 ) {
			$clean_text = rtrim( substr( $clean_text, 0, 137 ) ) . '…';
		}

		$author_parts = preg_split( '/\s+/u', trim( (string) $best->comment_author ) );
		$first_name   = ! empty( $author_parts[0] ) ? $author_parts[0] : __( 'Customer', 'abdelhamed-product-ad-studio' );

		return array(
			'text'       => $clean_text,
			'first_name' => $first_name,
			'rating'     => $best_rating > 0 ? $best_rating : 5,
		);
	}

	/**
	 * Extract variation summaries and up to 6 unique-image swatches for variable products.
	 *
	 * @since 1.0.0
	 * @param \WC_Product $parent_product Parent product.
	 * @return array<string, array<int, array<string, mixed>>>
	 */
	private static function extract_variations( \WC_Product $parent_product ) {
		if ( ! $parent_product->is_type( 'variable' ) ) {
			return array(
				'swatches' => array(),
				'all'      => array(),
			);
		}

		$parent_img_id = (int) $parent_product->get_image_id();
		$child_ids     = (array) $parent_product->get_children();
		$all           = array();
		$swatches      = array();
		$seen_images   = array();

		foreach ( array_slice( $child_ids, 0, 40 ) as $vid ) {
			$variation = wc_get_product( absint( $vid ) );
			if ( ! $variation instanceof \WC_Product_Variation || 'publish' !== $variation->get_status() ) {
				continue;
			}

			$v_img_id  = (int) $variation->get_image_id();
			$own_image = $v_img_id > 0 && $v_img_id !== $parent_img_id;
			$attrs     = array_filter( array_values( (array) $variation->get_variation_attributes() ) );
			$label     = ! empty( $attrs ) ? implode( ' / ', array_map( 'wc_clean', $attrs ) ) : '#' . $variation->get_id();

			$entry = array(
				'id'            => (int) $variation->get_id(),
				'label'         => $label,
				'image'         => $v_img_id > 0 ? $v_img_id : $parent_img_id,
				'image_url'     => BrandKit::proxy_url_for_attachment( $v_img_id > 0 ? $v_img_id : $parent_img_id ),
				'has_own_image' => $own_image,
				'price'         => (float) wc_get_price_to_display( $variation ),
			);
			$all[] = $entry;

			if ( $own_image && ! isset( $seen_images[ $v_img_id ] ) && count( $swatches ) < 6 ) {
				$seen_images[ $v_img_id ] = true;
				$swatches[]               = $entry;
			}
		}

		return array(
			'swatches' => $swatches,
			'all'      => $all,
		);
	}

	/**
	 * Read up to 10 active WooCommerce coupon codes for the optional Promo Code badge picker.
	 *
	 * @since 1.0.0
	 * @return array<int, array<string, string>>
	 */
	private static function active_coupons() {
		if ( ! post_type_exists( 'shop_coupon' ) ) {
			return array();
		}

		$posts = get_posts(
			array(
				'post_type'      => 'shop_coupon',
				'post_status'    => 'publish',
				'posts_per_page' => 10,
				'orderby'        => 'date',
				'order'          => 'DESC',
				'no_found_rows'  => true,
			)
		);

		$coupons = array();
		$now     = time();
		foreach ( $posts as $post ) {
			$coupon = new \WC_Coupon( (int) $post->ID );
			$expiry = $coupon->get_date_expires();
			if ( $expiry && $expiry->getTimestamp() < $now ) {
				continue;
			}
			$coupons[] = array(
				'code'        => strtoupper( (string) $coupon->get_code() ),
				'description' => sanitize_text_field( (string) $coupon->get_description() ),
				'amount'      => (string) $coupon->get_amount(),
				'type'        => (string) $coupon->get_discount_type(),
			);
		}

		return $coupons;
	}
}
