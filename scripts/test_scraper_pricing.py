"""Offline regressions; no browser installation, store calls or cron writes."""
import sys
import types
import unittest
from unittest.mock import patch

from listing_price import extract_listing_price

# The scraper's browser transport is replaced before import for offline tests.
fetchers = types.ModuleType("scrapling.fetchers")
fetchers.StealthyFetcher = object
with patch.dict(sys.modules, {"scrapling": types.ModuleType("scrapling"), "scrapling.fetchers": fetchers}):
    import scrapling_monitor as monitor


class ScraperPricingTests(unittest.TestCase):
    def test_explicit_metadata_and_offers(self):
        samples = [
            ('<meta content="35.50" itemprop="price"><meta content="usd" itemprop="priceCurrency">', {"amount": 35.5, "currency": "USD"}),
            ('<meta property="product:price:amount" content="0"><meta property="product:price:currency" content="GBP">', {"amount": 0, "currency": "GBP"}),
            ('<script type="application/ld+json">{"@graph":[{"@type":"Product","offers":[{"@type":"Offer","price":"42.25","priceCurrency":"EUR"}]}]}</script>', {"amount": 42.25, "currency": "EUR"}),
            ('<meta itemprop="price" content="35">', None),
            ('<meta itemprop="price" content="-1"><meta itemprop="priceCurrency" content="USD">', None),
            ('<script type="application/ld+json">broken</script>', None),
            ('<p>Balance: $100.00. Stock: 35 remaining.</p>', None),
        ]
        for html, expected in samples:
            with self.subTest(html=html):
                self.assertEqual(extract_listing_price(html), expected)

    def test_known_and_new_packages_keep_details_and_prices(self):
        html = '<h1>Store vehicle</h1><meta itemprop="price" content="65.50"><meta itemprop="priceCurrency" content="USD">'
        with patch.object(monitor, "fetch_page", return_value=(200, html, "https://store.everfallcommunity.com")):
            for listing_id in ("7815813", "9999999"):
                listing = monitor.parse_package_details(listing_id)
                self.assertEqual(listing["name"], "Store vehicle")
                self.assertEqual(listing["price"], {"amount": 65.5, "currency": "USD"})

    def test_full_description_and_visible_package_price_take_useful_paths(self):
        html = """
        <meta content="A short share preview" property="og:description">
        <h1>Fixture vehicle</h1>
        <section class="package-description">
          <p>Limited in quantity &amp; available for collectors.</p>
          <p>Custom engine sound profile and 12 cosmetic customizations.</p>
          <h3>Features:</h3><ul><li>Working retractable spoiler</li><li>Functional dash display</li></ul>
          <script>Should never become listing prose.</script>
        </section>
        <div class="package-price"><del>USD 59.99</del><strong>$44.99</strong> USD</div>
        <footer>Basket total: USD 88.00</footer>
        """
        with patch.object(monitor, "fetch_page", return_value=(200, html, "https://store.everfallcommunity.com")):
            listing = monitor.parse_package_details("800001")
        self.assertIn("Limited in quantity & available for collectors.", listing["description"])
        self.assertIn("Custom engine sound profile and 12 cosmetic customizations.", listing["description"])
        self.assertIn("- Functional dash display", listing["description"])
        self.assertNotIn("share preview", listing["description"])
        self.assertNotIn("Should never", listing["description"])
        self.assertNotIn("Basket total", listing["description"])
        self.assertEqual(listing["price"], {"amount": 44.99, "currency": "USD"})

    def test_live_everfall_theme_uses_exact_package_not_featured_sidebar(self):
        for package_id, name, livery in [("7872442", "Monalisa", 6), ("7872444", "LSR", 5)]:
            html = f"""
            <meta property="og:description" content="Share preview">
            <main class="py-3 bg-dark-main"><section class="container"><div class="row">
             <div class="col-12 col-lg-8 mb-3 mb-lg-0 pr-lg-5">
              <div class="row align-items-start"><div class="col-12 col-md-6"><h1 class="mb-0">{name}</h1></div>
               <div class="col-12 col-md-6 text-md-right"><h2 class="h2 mb-0 display-6 font-weight-normal">44.99 USD</h2></div>
              </div>
              <a href="/checkout/packages/add/{package_id}/single">Add to basket</a>
              <div class="mt-5"><h4>Description</h4>
               <p>Quantity-limited vehicle with a custom sound; limited-only trading.</p>
               <p>Features 45 cosmetic customizations and {livery} livery options.</p>
               <p>Automatically delivered to your garage.</p>
               <p><img src="https://dunb17ur4ymx4.cloudfront.net/wysiwyg/example.jpg"></p>
              </div>
             </div><div class="col-12 col-lg-4 sidebar">
              <h2>99.99 USD</h2><div class="mt-5"><h4>Description</h4><p>Unrelated content</p></div>
             </div></div></section></main>
            """
            with self.subTest(package_id=package_id), patch.object(monitor, "fetch_page", return_value=(200, html, "fixture")):
                listing = monitor.parse_package_details(package_id)
                self.assertEqual(listing["name"], name)
                self.assertEqual(listing["price"], {"amount": 44.99, "currency": "USD"})
                self.assertIn(f"45 cosmetic customizations and {livery} livery options", listing["description"])
                self.assertIn("Automatically delivered", listing["description"])
                self.assertNotIn("Description", listing["description"])
                self.assertNotIn("Unrelated content", listing["description"])
                wrong = monitor.parse_package_details("123456")
                self.assertNotIn("price", wrong)
                self.assertEqual(wrong["description"], "Share preview")

    def test_visible_amount_without_currency_or_conflicting_amounts_stays_unknown(self):
        for html in [
            '<div class="package-price">$44.99</div>',
            '<div class="package-price">USD 44.99</div><div class="package-price">USD 50</div>',
            '<div class="package-price">USD 44.99 CAD</div>',
            '<aside><span class="price">USD 44.99</span></aside>',
        ]:
            with self.subTest(html=html), patch.object(monitor, "fetch_page", return_value=(200, html, "fixture")):
                self.assertNotIn("price", monitor.parse_package_details("800001"))

    def test_missing_and_blocked_prices_are_omitted(self):
        for status, html in [(200, "<h1>No price</h1>"), (403, "Just a moment...")]:
            with patch.object(monitor, "fetch_page", return_value=(status, html, "https://store.everfallcommunity.com")):
                self.assertNotIn("price", monitor.parse_package_details("7815813"))

    def test_scan_submits_prices_for_known_and_new_listings(self):
        category = '<h1>Limited Cars</h1>' + ' ' * 210 + '<a href="/package/7815813">Known</a><a href="/package/9999999">New</a>'
        package = '<h1>Vehicle</h1><meta itemprop="price" content="65.50"><meta itemprop="priceCurrency" content="USD">'

        def fetch(url):
            return (200, category if "/category/" in url else package, url)

        with (
            patch.object(monitor, "CRON_SECRET", "offline-test"),
            patch.object(monitor, "fetch_page", side_effect=fetch),
            patch.object(monitor, "get_currently_available_ids", return_value=[]),
            patch.object(monitor, "post_sync_to_worker", return_value=(200, "ok")) as submit,
        ):
            self.assertEqual(monitor.main(), 0)
            payload = submit.call_args.args[0]
            self.assertTrue(payload["authoritative"])
            self.assertEqual([item["id"] for item in payload["listings"]], ["7815813", "9999999"])
            for item in payload["listings"]:
                self.assertEqual(item["price"], {"amount": 65.5, "currency": "USD"})


if __name__ == "__main__":
    unittest.main()
