=== Abdelhamed Product Ad Studio for WooCommerce ===
Contributors: elalmy111
Donate link: https://ahmed-abdelhamed.com/abdelhamed-product-ad-studio
Tags: woocommerce, ads, catalog, creatives, arabic
Requires at least: 6.5
Tested up to: 7.2
Requires PHP: 7.4
Stable tag: 1.0.0
License: GPLv2 or later
License URI: https://www.gnu.org/licenses/gpl-2.0.html

Generate local social and multi-ratio catalog ad creatives from WooCommerce products directly in your browser — Arabic-first, RTL, zero external APIs.

== Description ==

**Turn every WooCommerce product into ready-to-launch social media ads and multi-ratio product catalog images in one click — 100% locally inside your browser.**

**Abdelhamed Product Ad Studio for WooCommerce** adds a **"Create creatives"** button directly to every WooCommerce product. Using your product's own data (image, title, price, discount, stock, variations, and customer reviews), your **Brand Kit**, and 14 professionally designed JSON templates across 4 visual styles, the plugin renders crisp ad creatives locally via HTML5 Canvas2D — with **zero external APIs, zero third-party CDNs, zero subscriptions, and zero telemetry**.

Built from the ground up to be **Arabic-first (RTL)** with proper Arabic text shaping, mixed Arabic/Latin BiDi isolation, bundled Arabic & English OFL fonts, and optional Arabic-Indic numerals (`١٢٣`), while working seamlessly in **English (LTR)**.

*Disclaimer: Abdelhamed Product Ad Studio for WooCommerce is an independent open-source plugin and is not affiliated with, endorsed by, or sponsored by WooCommerce or Meta.*

= Key Features =

* **100% Local Browser Rendering (Canvas2D):** Deterministic local rendering engine with zero external requests, zero CDNs, and zero external API keys required.
* **Non-Destructive by Design:** Never modifies your WooCommerce product image, gallery, price, or title. All generated creatives are saved as new Media Library attachments.
* **Brand Kit + 3-Step Setup Helper:** Auto-prefills your Site Logo and block theme `theme.json` colors, includes live 2-template preview, bundled OFL fonts, trust badges, and JSON Export/Import.
* **Interactive Social Ad Editor:** 8 social layouts × 4 visual styles (`bold-sale`, `minimal-luxury`, `soft-beauty`, `tech-dark`) × 4 ratios (`1:1`, `4:5`, `9:16`, `1.91:1`), direct drag/resize/arrow-nudge manipulation, center snapping, undo/redo, 9:16 safe-zone guides, custom template saving, Media Library saving, ZIP export, and 1-Click A/B Test Pack export.
* **Smart Local Image Processing:** Automatic bounding-box trimming, optional white-background flood-fill removal, dominant color extraction with WCAG auto-contrast, soft contact shadows, and automatic rounded framing for lifestyle photos.
* **Bulk Catalog Studio & Stale Detection:** Concurrency-2 browser queue with pause/resume/cancel, `localStorage` recovery, per-item retry, variation support (for variations with their own image), SHA-1 source hash stale tracking, and Smart Sale template routing.
* **Catalog Delivery (3 Ways):**
  1. Built-in secret-key protected **CSV & XML Product Feeds** rebuilt via WP-Cron with multi-ratio aspect placement tags (`ASPECT_RATIO_4_5_PREFERRED`, `ASPECT_RATIO_9_16_PREFERRED`, `STORY_PREFERRED`, `REELS_PREFERRED`).
  2. Stable public custom fields (`_apas_catalog_image_1x1`, `_apas_catalog_image_4x5`, `_apas_catalog_image_9x16`) for third-party feed plugins.
  3. Optional custom product image sync for stores using the official Meta for WooCommerce plugin.

= المميزات الرئيسية (بالعربية) =

* **رندر محلي 100% داخل المتصفح (بدون أي سيرفر خارجي أو اشتراك):** جميع الخطوط والعناصر والقوالب مدمجة داخل الإضافة؛ لا يتم إرسال أي بيانات أو صور لخارج موقعك.
* **لا يمسّ صور أو بيانات منتجاتك أبداً:** الإضافة تقرأ بيانات المنتج فقط وتحفظ التصاميم كمرفقات جديدة منفصلة في مكتبة الوسائط.
* **محرر إعلانات تفاعلي:** 8 قوالب سوشيال × 4 ستايلات بصرية × 4 مقاسات (`1:1`، `4:5`، `9:16`، `1.91:1`) مع سحب وتحجيم الطبقات، خطوط المحاذاة، مناطق أمان 9:16، التراجع والإعادة، وربط أكواد الخصم (Coupons).
* **تصدير حزمة اختبار A/B بضغطة واحدة:** نزّل ملف ZIP منظم يحتوي على 3 زوايا بيعية لكل المقاسات + ملف `ad-copy.txt` بنصوص إعلانية جاهزة للنسخ.
* **استوديو الكتالوج الجماعي:** ولّد صور الكتالوج بـ 3 مقاسات (`1:1`، `4:5`، `9:16`) لمئات المنتجات والمتغيرات تلقائياً مع معاينة 6 عينات، إيقاف واستئناف آمن، واكتشاف تلقائي للصور القديمة.
* **دعم عربي أصيل 100%:** خطوط عربية مدمجة (`Cairo`، `Tajawal`، `IBM Plex Sans Arabic`، `Noto Kufi Arabic`) مع ضبط تلقائي لتداخل العربي والإنجليزي والأرقام.

= Documentation, Support & Author =

Developed and maintained by **[Ahmed Abdelhamed](https://ahmed-abdelhamed.com/)** (**أحمد عبدالحميد**), specializing in WordPress engineering, WooCommerce performance tools, and Arabic e-commerce automation.

* Official Plugin Page & Documentation: [Abdelhamed Product Ad Studio for WooCommerce](https://ahmed-abdelhamed.com/abdelhamed-product-ad-studio)
* Developer Website: [ahmed-abdelhamed.com](https://ahmed-abdelhamed.com/)

== Source Code & Build Instructions ==

In full compliance with GPLv2+ and WordPress.org Guideline #4, the complete human-readable, uncompiled source code for all compiled assets in `build/` is included directly inside this plugin package:

* **JavaScript & CSS Sources:** `src/engine/`, `src/editor/`, `src/catalog/`, `src/brand-kit/`, `src/settings/`, and `src/shared/`.
* **Build Configuration:** `package.json`, `webpack.config.js`, and `babel.config.js`.
* **Build Tooling:** Built with `@wordpress/scripts` v30.27.0 (`GPL-2.0-or-later`).
* **How to Rebuild Locally:**
  1. Ensure Node.js 18+ and npm 9+ are installed.
  2. From the plugin root directory, run `npm install`.
  3. Run `npm run build` to regenerate all files in `build/` (`brand-kit`, `catalog`, `editor`, `settings` JS, CSS, `-rtl.css`, and `.asset.php` manifests).

== Privacy & External Services ==

This plugin makes **zero external network requests**. All rendering happens strictly inside the store administrator's browser using bundled local scripts, SVG elements, templates, and subsetted OFL `.woff2` fonts. No store data, product images, or analytics are ever transmitted to any external server.

== Third-Party Libraries & Font Licenses ==

All bundled dependencies are GPLv2-or-later compatible and included locally inside the plugin:

* **JSZip** v3.10.2 — Dual-licensed under MIT or GPL-3.0-or-later — Repository: https://github.com/Stuk/jszip (used for local browser ZIP downloads in `build/editor.js`).
* **Cairo** (500, 800) — SIL Open Font License 1.1 (`assets/fonts/cairo-OFL.txt`).
* **Tajawal** (500, 800) — SIL Open Font License 1.1 (`assets/fonts/tajawal-OFL.txt`).
* **IBM Plex Sans Arabic** (500, 700) — SIL Open Font License 1.1 (`assets/fonts/ibm-plex-sans-arabic-OFL.txt`).
* **Noto Kufi Arabic** (500, 800) — SIL Open Font License 1.1 (`assets/fonts/noto-kufi-arabic-OFL.txt`).
* **Inter** (500, 800) — SIL Open Font License 1.1 (`assets/fonts/inter-OFL.txt`).
* **Playfair Display** (700) — SIL Open Font License 1.1 (`assets/fonts/playfair-display-OFL.txt`).

== Installation ==

1. Ensure **WordPress 6.5+** and **WooCommerce 8.0+** are installed and active.
2. Upload the `abdelhamed-product-ad-studio` folder to `/wp-content/plugins/` or install via **Plugins -> Add New -> Upload Plugin**.
3. Activate **Abdelhamed Product Ad Studio for WooCommerce**.
4. Open **Ad Studio -> Brand Kit** to configure your logo and brand colors, then open any WooCommerce product and click **Create creatives**.

== Frequently Asked Questions ==

= Does this plugin make any external API or CDN requests? =

No. It makes zero external network requests. All fonts, SVG elements, templates, and rendering logic run 100% locally in your browser.

= Does it modify my WooCommerce product images or prices? =

Never. It only reads WooCommerce data and saves generated ad images as separate Media Library attachments tagged with `_apas_creative`. Your storefront product photos remain completely untouched.

= Can I use catalog overlay images in Google Merchant Center? =

No — catalog overlay images are designed specifically for social catalog ads. Google Merchant Center requires the primary product image to show the clean product itself without promotional badges or frames. Because this plugin never modifies your main product image, your Google Merchant feed stays completely safe.

= Which custom field names can I map in third-party feed plugins? =

The plugin keeps three stable public product/variation meta fields synchronized automatically:
* `_apas_catalog_image_1x1` (1080×1080 square catalog image URL)
* `_apas_catalog_image_4x5` (1080×1350 vertical feed catalog image URL)
* `_apas_catalog_image_9x16` (1080×1920 vertical story/reel catalog image URL)

= Is it compatible with WooCommerce HPOS? =

Yes. It declares full compatibility with WooCommerce High-Performance Order Storage (`custom_order_tables`).

== Screenshots ==

1. Interactive Social Creative Editor — 8 templates across 4 styles and 4 ratios, direct drag/resize manipulation, coupon picker, and 1-click A/B Test Pack export.
2. Arabic RTL Creative Editor — native Arabic shaping, mixed Arabic/Latin BiDi support, Arabic-Indic numerals, and bundled OFL fonts.
3. Brand Kit & Live Preview — auto-prefilled Site Logo and theme.json colors with instant 2-template Canvas2D preview and JSON export/import.
4. Catalog Studio — bulk-generate 1:1, 4:5, and 9:16 catalog images with 6-sample preview, Smart Sale template rules, and resumable concurrency-2 queue.
5. Catalog Feed & Settings — secret-key protected CSV & XML feeds with multi-ratio image tags, public custom fields, and optional catalog sync.
6. WooCommerce Product Metabox & Template Gallery — 1-click Create Creatives button, saved history, stale status tracking, and 4 curated visual styles.

== Changelog ==

= 1.0.0 =
* Initial public release: local Canvas2D engine, 4 styles, 8 social templates, 6 catalog templates, Brand Kit, Interactive Social Editor, Bulk Catalog Studio with stale tracking, CSV/XML Catalog Feed with multi-ratio tags, public custom fields, per-object REST authorization, and full Arabic (RTL) + English (LTR) internationalization.
