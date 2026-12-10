<?php
/**
 * REST controller for WooCommerce product payloads and Catalog Studio listings.
 *
 * @package AbdelhamedAdStudio\Rest
 */

namespace AbdelhamedAdStudio\Rest;

use AbdelhamedAdStudio\Domain\CatalogStore;
use AbdelhamedAdStudio\Domain\ProductData;

if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

/**
 * Exposes GET /apas/v1/products and GET /apas/v1/products/{id}.
 *
 * @since 1.0.0
 */
final class ProductsController {

	/**
	 * Register routes.
	 *
	 * @since 1.0.0
	 * @return void
	 */
	public function register_routes() {
		register_rest_route(
			APAS_REST_NAMESPACE,
			'/products/(?P<id>\d+)',
			array(
				'methods'             => \WP_REST_Server::READABLE,
				'callback'            => array( $this, 'get_item' ),
				'permission_callback' => array( $this, 'can_view_product' ),
				'args'                => array(
					'id'           => array(
						'required'          => true,
						'sanitize_callback' => 'absint',
					),
					'variation_id' => array(
						'required'          => false,
						'default'           => 0,
						'sanitize_callback' => 'absint',
					),
				),
			)
		);

		register_rest_route(
			APAS_REST_NAMESPACE,
			'/products',
			array(
				'methods'             => \WP_REST_Server::READABLE,
				'callback'            => array( $this, 'get_items' ),
				'permission_callback' => array( $this, 'can_manage_woocommerce' ),
				'args'                => array(
					'category'      => array(
						'required'          => false,
						'default'           => '',
						'sanitize_callback' => 'sanitize_text_field',
					),
					'tag'           => array(
						'required'          => false,
						'default'           => '',
						'sanitize_callback' => 'sanitize_text_field',
					),
					'status'        => array(
						'required'          => false,
						'default'           => 'all',
						'sanitize_callback' => 'sanitize_key',
					),
					'ids'           => array(
						'required'          => false,
						'default'           => '',
						'sanitize_callback' => 'sanitize_text_field',
					),
					'search'        => array(
						'required'          => false,
						'default'           => '',
						'sanitize_callback' => 'sanitize_text_field',
					),
					'page'          => array(
						'required'          => false,
						'default'           => 1,
						'sanitize_callback' => 'absint',
					),
					'per_page'      => array(
						'required'          => false,
						'default'           => 20,
						'sanitize_callback' => 'absint',
					),
					'include_terms' => array(
						'required'          => false,
						'default'           => 0,
						'sanitize_callback' => 'absint',
					),
				),
			)
		);
	}

	/**
	 * Verify per-product edit permission before exposing product rendering payload.
	 *
	 * @since 1.0.0
	 * @param \WP_REST_Request $request REST request.
	 * @return bool|\WP_Error
	 */
	public function can_view_product( \WP_REST_Request $request ) {
		$product_id = absint( $request->get_param( 'id' ) );
		$post_type  = get_post_type( $product_id );

		if ( 'product' === $post_type ) {
			return current_user_can( 'edit_post', $product_id );
		}

		if ( 'product_variation' === $post_type ) {
			$parent_id = (int) wp_get_post_parent_id( $product_id );
			return $parent_id > 0 && current_user_can( 'edit_post', $parent_id );
		}

		return new \WP_Error(
			'apas_product_not_found',
			__( 'Product not found.', 'abdelhamed-product-ad-studio' ),
			array( 'status' => 404 )
		);
	}

	/**
	 * Permission callback for bulk Catalog Studio listing.
	 *
	 * @since 1.0.0
	 * @return bool
	 */
	public function can_manage_woocommerce() {
		return current_user_can( 'manage_woocommerce' );
	}

	/**
	 * Return full product payload for rendering.
	 *
	 * @since 1.0.0
	 * @param \WP_REST_Request $request REST request.
	 * @return \WP_REST_Response|\WP_Error
	 */
	public function get_item( \WP_REST_Request $request ) {
		$product_id   = (int) $request->get_param( 'id' );
		$variation_id = (int) $request->get_param( 'variation_id' );

		$payload = ProductData::build( $product_id, $variation_id );
		if ( is_wp_error( $payload ) ) {
			return $payload;
		}

		$product = wc_get_product( $variation_id > 0 ? $variation_id : $product_id );
		if ( $product instanceof \WC_Product ) {
			$payload['catalog'] = CatalogStore::get_item_status( $product );
		}

		return rest_ensure_response( $payload );
	}

	/**
	 * Return paginated product list (including variations with own images) for Catalog Studio.
	 *
	 * @since 1.0.0
	 * @param \WP_REST_Request $request REST request.
	 * @return \WP_REST_Response
	 */
	public function get_items( \WP_REST_Request $request ) {
		$page     = max( 1, (int) $request->get_param( 'page' ) );
		$per_page = max( 1, min( 50, (int) $request->get_param( 'per_page' ) ) );
		$status   = (string) $request->get_param( 'status' );
		$category = (string) $request->get_param( 'category' );
		$tag      = (string) $request->get_param( 'tag' );
		$search   = (string) $request->get_param( 'search' );
		$raw_ids  = (string) $request->get_param( 'ids' );

		$query_args = array(
			'status'   => 'publish',
			'limit'    => 'all' === $status ? $per_page : 250,
			'page'     => 'all' === $status ? $page : 1,
			'paginate' => true,
			'orderby'  => 'date',
			'order'    => 'DESC',
		);

		if ( '' !== $category ) {
			$query_args['category'] = array( $category );
		}
		if ( '' !== $tag ) {
			$query_args['tag'] = array( $tag );
		}
		if ( '' !== $search ) {
			$query_args['s'] = $search;
		}
		if ( '' !== $raw_ids ) {
			$ids = array_values( array_filter( array_map( 'absint', explode( ',', $raw_ids ) ) ) );
			if ( ! empty( $ids ) ) {
				$query_args['include'] = $ids;
			}
		}

		$results  = wc_get_products( $query_args );
		$products = is_object( $results ) && isset( $results->products ) ? (array) $results->products : array();
		$items    = array();

		foreach ( $products as $product ) {
			if ( ! $product instanceof \WC_Product ) {
				continue;
			}

			$catalog_info = CatalogStore::get_item_status( $product );
			$item_status  = (string) $catalog_info['status'];

			$cat_slugs = wp_get_post_terms( (int) $product->get_id(), 'product_cat', array( 'fields' => 'slugs' ) );
			$cat_slugs = is_wp_error( $cat_slugs ) ? array() : (array) $cat_slugs;

			if ( 'all' === $status || $status === $item_status ) {
				$items[] = $this->format_list_row( $product, $catalog_info, $cat_slugs );
			}

			// Append variations that have their own distinct image (SPEC.md §9.1 #4).
			if ( $product->is_type( 'variable' ) ) {
				$parent_img = (int) $product->get_image_id();
				foreach ( (array) $product->get_children() as $vid ) {
					$variation = wc_get_product( absint( $vid ) );
					if ( ! $variation instanceof \WC_Product_Variation || 'publish' !== $variation->get_status() ) {
						continue;
					}
					$v_img = (int) $variation->get_image_id();
					if ( $v_img <= 0 || $v_img === $parent_img ) {
						continue;
					}
					$v_catalog = CatalogStore::get_item_status( $variation );
					if ( 'all' === $status || $status === $v_catalog['status'] ) {
						$items[] = $this->format_list_row( $variation, $v_catalog, $cat_slugs );
					}
				}
			}
		}

		if ( 'all' !== $status ) {
			$total       = count( $items );
			$total_pages = max( 1, (int) ceil( $total / $per_page ) );
			$items       = array_slice( $items, ( $page - 1 ) * $per_page, $per_page );
		} else {
			$total       = is_object( $results ) && isset( $results->total ) ? (int) $results->total : count( $items );
			$total_pages = is_object( $results ) && isset( $results->max_num_pages ) ? max( 1, (int) $results->max_num_pages ) : 1;
		}

		$response = array(
			'items'       => array_values( $items ),
			'total'       => $total,
			'total_pages' => $total_pages,
			'page'        => $page,
		);

		if ( (int) $request->get_param( 'include_terms' ) === 1 ) {
			$cats                   = get_terms(
				array(
					'taxonomy'   => 'product_cat',
					'hide_empty' => true,
				)
			);
			$tags                   = get_terms(
				array(
					'taxonomy'   => 'product_tag',
					'hide_empty' => true,
				)
			);
			$response['categories'] = is_wp_error( $cats ) ? array() : array_values(
				array_map(
					static function ( $term ) {
						return array(
							'slug'  => $term->slug,
							'name'  => $term->name,
							'count' => (int) $term->count,
						);
					},
					$cats
				)
			);
			$response['tags']       = is_wp_error( $tags ) ? array() : array_values(
				array_map(
					static function ( $term ) {
						return array(
							'slug'  => $term->slug,
							'name'  => $term->name,
							'count' => (int) $term->count,
						);
					},
					$tags
				)
			);
		}

		return rest_ensure_response( $response );
	}

	/**
	 * Format a compact row for Catalog Studio tables and queues.
	 *
	 * @since 1.0.0
	 * @param \WC_Product          $product      Product or variation.
	 * @param array<string, mixed> $catalog_info Status info from CatalogStore.
	 * @param array<int, string>   $categories   Category slugs.
	 * @return array<string, mixed>
	 */
	private function format_list_row( \WC_Product $product, array $catalog_info, array $categories ) {
		$image_id = (int) $product->get_image_id();
		return array(
			'id'           => (int) $product->get_id(),
			'parent_id'    => $product->is_type( 'variation' ) ? (int) $product->get_parent_id() : (int) $product->get_id(),
			'is_variation' => $product->is_type( 'variation' ),
			'title'        => html_entity_decode( wp_strip_all_tags( (string) $product->get_name() ), ENT_QUOTES, 'UTF-8' ),
			'sku'          => (string) $product->get_sku(),
			'on_sale'      => (bool) $product->is_on_sale(),
			'categories'   => $categories,
			'image_id'     => $image_id,
			'thumb_url'    => $image_id > 0 ? (string) wp_get_attachment_image_url( $image_id, 'thumbnail' ) : '',
			'status'       => $catalog_info['status'],
			'catalog_urls' => $catalog_info['urls'],
			'generated_at' => is_array( $catalog_info['record'] ) && isset( $catalog_info['record']['generated_at'] )
				? (string) $catalog_info['record']['generated_at']
				: '',
		);
	}
}
