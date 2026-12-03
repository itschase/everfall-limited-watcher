import app from "./index";
import webpModule from "@jsquash/webp/codec/dec/webp_dec.wasm";
import webpEncoderModule from "@jsquash/webp/codec/enc/webp_enc.wasm";
import { initWebp } from "./eventImage";
import { initListingCoverEncoder } from "./listingCover";

// Workers require a bundled, precompiled Wasm module; the Node runtime initializes
// the same decoder from disk in server.ts.
await Promise.all([initWebp(webpModule), initListingCoverEncoder(webpEncoderModule)]);
export default app;
export { RichPresenceGateway } from "./richPresenceGateway";
export { ReleaseQueue } from "./releaseQueue";
export { NotificationRoles } from "./notificationRoles";
