"""Read plain listing details from Tebex package markup, without browser/network work."""

import re
from html.parser import HTMLParser

from listing_price import extract_listing_price, normalize_listing_price


VOID = frozenset("area base br col embed hr img input link meta param source track wbr".split())
BLOCK = frozenset("p div section article ul ol li h2 h3 h4 blockquote".split())
HIDE = frozenset("script style template noscript del s strike nav footer button".split())
DESCRIPTIONS = frozenset(("package-description", "package__description", "product-description", "product__description"))
PRICES = frozenset(("package-price", "package__price", "product-price", "product__price"))
PACKAGE = frozenset(("package", "store-package", "store-product", "store-product-detail", "package-details", "package-layout", "store-package-popup", "store-package-full"))
PRICE_TEXT = re.compile(r"(?:(?P<before>[A-Z]{3})\s*|(?P<us>US\$)\s*|(?P<symbol>[$€£])\s*)?(?P<amount>\d+(?:\.\d{1,2})?)(?:\s*(?P<after>[A-Z]{3}))?")


class _PackageParser(HTMLParser):
    def __init__(self):
        super().__init__()
        self.stack = []
        self.active = []
        self.fields = {"description": [], "price": []}
        self.meta = {}

    def handle_starttag(self, tag, attrs):
        a = dict(attrs)
        classes = set((a.get("class") or "").lower().split())
        markers = classes | {(a.get("id") or "").lower()}
        props = set((a.get("itemprop") or "").lower().split())
        in_package = bool(classes & PACKAGE) or any(entry[2] for entry in self.stack)
        hidden = (tag in HIDE or "hidden" in a or (a.get("aria-hidden") or "").lower() == "true"
                  or bool(classes & {"sr-only", "visually-hidden", "hidden", "original-price", "old-price"}))
        if tag == "meta":
            meta_key = (a.get("property") or a.get("name") or "").lower()
            if meta_key in {"og:description", "description"} and a.get("content"):
                self.meta.setdefault(meta_key, a["content"])
        if tag in BLOCK or tag in {"br", "hr"}:
            self.handle_data("\n")
        if tag in VOID:
            return
        kind = None
        if tag not in HIDE and not hidden and not any(entry[1] for entry in self.stack):
            if markers & DESCRIPTIONS or "description" in props or "data-package-description" in a or (in_package and "descr" in classes):
                kind = "description"
            elif markers & PRICES or "data-package-price" in a or (in_package and "price" in classes):
                kind = "price"
        self.stack.append((tag, hidden, in_package))
        if kind and not self.active:
            self.active.append((len(self.stack), kind, []))
        if tag == "li":
            self.handle_data("- ")

    def handle_startendtag(self, tag, attrs):
        self.handle_starttag(tag, attrs)
        if tag not in VOID:
            self.handle_endtag(tag)

    def handle_data(self, data):
        if self.active and not any(entry[1] for entry in self.stack):
            self.active[0][2].append(data)

    def handle_endtag(self, tag):
        for i in range(len(self.stack) - 1, -1, -1):
            if self.stack[i][0] == tag:
                if tag in BLOCK:
                    self.handle_data("\n")
                if self.active and self.active[0][0] > i:
                    _, kind, parts = self.active.pop()
                    value = "\n".join(re.sub(r"\s+", " ", line).strip() for line in "".join(parts).splitlines())
                    value = re.sub(r"\n{3,}", "\n\n", value).strip()
                    if value:
                        self.fields[kind].append(value)
                del self.stack[i:]
                break


def _visible_price(values):
    prices = set()
    for value in values:
        match = PRICE_TEXT.fullmatch(" ".join(value.split()))
        if not match:
            continue
        before, after = match["before"], match["after"]
        if before and after and before != after:
            return None
        currency = before or after or ("USD" if match["us"] else None)
        symbol = match["symbol"]
        if (match["us"] and currency != "USD") or (symbol == "€" and currency != "EUR") or (symbol == "£" and currency != "GBP"):
            return None
        price = normalize_listing_price(match["amount"], currency)
        if price:
            prices.add((price["amount"], price["currency"]))
    if len(prices) == 1:
        amount, currency = prices.pop()
        return {"amount": amount, "currency": currency}
    return None


def extract_package_content(page_html):
    parsed = _PackageParser()
    parsed.feed(page_html)
    parsed.close()
    descriptions = [v for v in parsed.fields["description"] if len(v) >= 12]
    description = max(descriptions, key=len, default="") or parsed.meta.get("og:description") or parsed.meta.get("description")
    return description, extract_listing_price(page_html) or _visible_price(parsed.fields["price"])

