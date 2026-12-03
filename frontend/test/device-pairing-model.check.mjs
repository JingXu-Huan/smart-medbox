import { test } from "node:test";
import assert from "node:assert/strict";
import {
  buildPairingQrPayload,
  createUnboundDeviceState,
  demoReducer,
  feedbackCues,
  formatCountdown,
  formatFingerprint,
  getBindingState,
  getPairingRemainingSeconds,
  getPairingState,
  initialState,
  parsePairingQrPayload,
} from "../src/device/model.ts";
import { encodeQrMatrix } from "../src/device/qrMatrix.ts";
import { shouldOverwriteCredential } from "../src/services/deviceCredentialStore.ts";
import {
  deriveApiBaseUrlFromWs,
  deriveWsBaseUrlFromApi,
} from "../src/services/devicePairingApi.ts";
import { buildWsSubprotocols } from "../src/protocol/websocket.ts";

test("pairing QR payload builds and validates strictly per v1 contract", () => {
  const payload = buildPairingQrPayload({
    deviceId: "vbox-7f3a9c21",
    deviceKind: "VIRTUAL",
    deviceModel: "MB6-V1",
    slotCount: 6,
    fingerprint: "9a4f2c1e",
    pairingToken: "k9X2mP7qR4sT8vW1yZ3bN5cD6fG0hJ12",
  });
  assert.match(payload, /^medbox:\/\/bind\?/);

  const parsed = parsePairingQrPayload(payload);
  assert.ok(parsed);
  assert.equal(parsed.version, "1");
  assert.equal(parsed.deviceId, "vbox-7f3a9c21");
  assert.equal(parsed.deviceKind, "VIRTUAL");
  assert.equal(parsed.deviceModel, "MB6-V1");
  assert.equal(parsed.slotCount, 6);
  assert.equal(parsed.fingerprint, "9A4F2C1E");
  assert.equal(formatFingerprint(parsed.fingerprint), "9A4F-2C1E");

  // Reject foreign, malformed, or wrong-version QR payloads
  assert.equal(parsePairingQrPayload("https://example.com/bind"), null);
  assert.equal(
    parsePairingQrPayload(payload.replace("v=1", "v=2")),
    null,
  );
  assert.equal(
    parsePairingQrPayload(payload.replace("s=6", "s=4")),
    null,
  );
  assert.equal(
    parsePairingQrPayload(payload.replace("did=vbox-7f3a9c21", "did=bad/id")),
    null,
  );
});

test("encodeQrMatrix encodes medbox pairing URI with valid finder patterns and dimensions", () => {
  const payload = buildPairingQrPayload({
    deviceId: "vbox-7f3a9c21",
    deviceKind: "VIRTUAL",
    deviceModel: "MB6-V1",
    fingerprint: "9A4F2C1E",
    pairingToken: "k9X2mP7qR4sT8vW1yZ3bN5cD6fG0hJ12",
  });
  const qr = encodeQrMatrix(payload);
  assert.equal(qr.size, qr.version * 4 + 17);
  assert.equal(qr.modules.length, qr.size);
  assert.ok(qr.version >= 4 && qr.version <= 10);

  // Verify 7x7 finder corners and dark module
  const assertFinder = (top, left) => {
    for (let r = 0; r < 7; r++) {
      for (let c = 0; c < 7; c++) {
        const expected =
          r === 0 ||
          r === 6 ||
          c === 0 ||
          c === 6 ||
          (r >= 2 && r <= 4 && c >= 2 && c <= 4);
        assert.equal(qr.modules[top + r][left + c], expected);
      }
    }
  };
  assertFinder(0, 0);
  assertFinder(0, qr.size - 7);
  assertFinder(qr.size - 7, 0);
  assert.equal(qr.modules[qr.size - 8][8], true);
});

test("unbound device transitions through confirm, active QR, expiry, celebration, and bound states", () => {
  const unbound = createUnboundDeviceState({
    deviceId: "vbox-01",
    deviceFingerprint: "9A4F2C1E",
  });
  assert.equal(getBindingState(unbound).status, "UNBOUND");
  assert.equal(getPairingState(unbound).phase, "IDLE");

  // Pressing confirm in UNBOUND enters CONFIRM_OPEN with a single key cue (not slot reject)
  assert.deepEqual(feedbackCues(unbound, { type: "key", key: "confirm" }), [
    "key",
  ]);
  const confirming = demoReducer(unbound, { type: "key", key: "confirm" });
  assert.equal(getPairingState(confirming).phase, "CONFIRM_OPEN");
  assert.equal(getPairingState(confirming).isRebind, false);

  // Pressing back cancels CONFIRM_OPEN
  const cancelledConfirm = demoReducer(confirming, {
    type: "key",
    key: "back",
  });
  assert.equal(getPairingState(cancelledConfirm).phase, "IDLE");

  // Activate 180s pairing session
  const expiresAt = "2026-12-03T10:03:00.000Z";
  const payload = buildPairingQrPayload({
    deviceId: "vbox-01",
    deviceKind: "VIRTUAL",
    deviceModel: "MB6-V1",
    fingerprint: "9A4F2C1E",
    pairingToken: "AbCdEfGhIjKlMnOpQrStUvWxYz012345",
  });
  const active = demoReducer(confirming, {
    type: "activatePairing",
    pairingId: "pair-1",
    fingerprint: "9A4F2C1E",
    qrPayload: payload,
    shortCode: "MB6-9A4F-7K2P",
    expiresAt,
  });
  assert.equal(getPairingState(active).phase, "PAIRING_ACTIVE");
  assert.equal(
    getPairingRemainingSeconds(
      getPairingState(active),
      Date.parse("2026-12-03T10:00:35.000Z"),
    ),
    145,
  );
  assert.equal(formatCountdown(145), "02:25");

  // Pressing confirm during active pairing does not trigger slot actions
  assert.equal(demoReducer(active, { type: "key", key: "confirm" }), active);
  // Pressing back cancels active pairing
  assert.equal(
    getPairingState(demoReducer(active, { type: "key", key: "back" })).phase,
    "IDLE",
  );

  // Timeout transitions to PAIRING_EXPIRED and plays reject cue
  assert.deepEqual(feedbackCues(active, { type: "expirePairing" }), ["reject"]);
  const expired = demoReducer(active, { type: "expirePairing" });
  assert.equal(getPairingState(expired).phase, "PAIRING_EXPIRED");
  assert.equal(getPairingState(expired).qrPayload, null);

  // Completing pairing transitions to BOUND + BIND_CELEBRATING with confirm cue
  const completeAction = {
    type: "completePairing",
    deviceId: "vbox-01",
    bindingEpoch: 1,
    patientDisplayName: "张奶奶",
    celebrateUntilMs: 5000,
  };
  assert.deepEqual(feedbackCues(active, completeAction), ["confirm"]);
  const celebrating = demoReducer(active, completeAction);
  assert.equal(getBindingState(celebrating).status, "BOUND");
  assert.equal(getBindingState(celebrating).bindingEpoch, 1);
  assert.equal(getBindingState(celebrating).patientDisplayName, "张奶奶");
  assert.equal(getPairingState(celebrating).phase, "BIND_CELEBRATING");

  // Finishing celebration returns cleanly to IDLE while preserving BOUND state
  const bound = demoReducer(celebrating, { type: "finishBindCelebration" });
  assert.equal(getBindingState(bound).status, "BOUND");
  assert.equal(getPairingState(bound).phase, "IDLE");
});

test("requestPairingOpen on a bound device marks isRebind and unbindDevice resets to UNBOUND", () => {
  const rebindPrompt = demoReducer(initialState, {
    type: "requestPairingOpen",
  });
  assert.equal(getPairingState(rebindPrompt).phase, "CONFIRM_OPEN");
  assert.equal(getPairingState(rebindPrompt).isRebind, true);
  assert.match(rebindPrompt.notice, /换绑/);

  const unbound = demoReducer(initialState, { type: "unbindDevice" });
  assert.equal(getBindingState(unbound).status, "UNBOUND");
  assert.equal(getBindingState(unbound).bindingEpoch, null);
  assert.equal(unbound.activePlan, null);
});

test("ws-ticket subprotocol, URL derivation, and IndexedDB monotonic credential guards work", () => {
  assert.deepEqual(buildWsSubprotocols("tk-abc123"), [
    "medbox.v1",
    "medbox.ticket.tk-abc123",
  ]);
  assert.deepEqual(buildWsSubprotocols(""), ["medbox.v1"]);

  assert.equal(
    deriveWsBaseUrlFromApi("http://192.168.1.10:8080/"),
    "ws://192.168.1.10:8080",
  );
  assert.equal(
    deriveWsBaseUrlFromApi("https://medbox.local/"),
    "wss://medbox.local",
  );
  assert.equal(
    deriveApiBaseUrlFromWs("ws://192.168.1.10:8080/"),
    "http://192.168.1.10:8080",
  );

  const newer = {
    deviceId: "vbox-01",
    bindingEpoch: 2,
    accessToken: "new-jwt",
    expiresAt: "2026-12-06T08:00:00Z",
    deviceFingerprint: "9A4F2C1E",
  };
  const olderSameEpoch = {
    ...newer,
    accessToken: "old-jwt",
    expiresAt: "2026-12-05T08:00:00Z",
  };
  const olderEpoch = {
    ...newer,
    bindingEpoch: 1,
    expiresAt: "2026-12-07T08:00:00Z",
  };
  const newerEpoch = {
    ...newer,
    bindingEpoch: 3,
    expiresAt: "2026-12-05T08:00:00Z",
  };

  assert.equal(shouldOverwriteCredential(newer, olderSameEpoch), false);
  assert.equal(shouldOverwriteCredential(newer, olderEpoch), false);
  assert.equal(shouldOverwriteCredential(newer, newerEpoch), true);
  assert.equal(shouldOverwriteCredential(null, newer), true);
});
