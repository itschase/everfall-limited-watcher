import assert from "node:assert/strict";
import { test } from "node:test";
import { extractVehicleMetadata, resolveListingPresentation, sortAndFilterFeatures } from "../features";

const description = [
  "This vehicle is limited in quantity.",
  "Custom engine sound profile and 12 cosmetic customizations.",
  "",
  "Features:",
  "- Working retractable spoiler",
  "- Functional dash display",
  "- Custom engine sound profile",
  "- Working retractable spoiler",
  "- Exclusive upgrade coming soon",
  "Store policies apply.",
  "- Custom roof lighting",
].join("\n");

test("derives verified known badges and concrete new listed capabilities across delivery surfaces", () => {
  const data = extractVehicleMetadata("Fixture", description);
  const expected = ["Quantity Limited", "Custom Sound", "12 Custom Options", "Working retractable spoiler", "Functional dash display"];
  for (const surface of ["card", "in_stock_embed", "sold_out_embed", "widget"] as const) {
    assert.deepEqual(sortAndFilterFeatures(data.features, surface).map(badge => badge.label), expected);
  }
  const stock = extractVehicleMetadata("Fixture", "Uses the stock engine sound. No custom sound. Bodywork based on a classic.");
  assert.equal(stock.features.length, 0);
});

test("effective full descriptions are re-parsed without changing source, while manual badges remain authoritative", () => {
  const source = { id: "800001", name: "Fixture", description: "A new limited edition vehicle is now available on the Everfall store!" };
  const override = { listingId: source.id, fullDescription: description, shortDescription: "Manual headline", updatedAt: 10 };
  const automatic = resolveListingPresentation(source, { ...override, hiddenFeatureKeys: ["custom_sound"] });
  assert.equal(automatic.source.extracted.features.length, 0);
  assert.equal(automatic.effective.fullDescription, description);
  assert.equal(automatic.effective.shortDescription, "Manual headline");
  assert.deepEqual(automatic.effective.features.map(f => f.key), ["quantity_limited", "custom_options", "listed_working_retractable_spoiler", "listed_functional_dash_display"]);
  const locked = resolveListingPresentation(source, { ...override, featuresOverride: [] });
  assert.deepEqual(locked.effective.features, []);
});

