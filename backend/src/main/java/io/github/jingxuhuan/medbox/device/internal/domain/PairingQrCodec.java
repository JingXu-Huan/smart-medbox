package io.github.jingxuhuan.medbox.device.internal.domain;

import java.net.URI;
import java.net.URLDecoder;
import java.net.URLEncoder;
import java.nio.charset.StandardCharsets;
import java.util.HashMap;
import java.util.Locale;
import java.util.Map;
import java.util.regex.Pattern;

/** Builds and strictly validates v1 medbox://bind QR payloads and manual short pairing codes. */
public final class PairingQrCodec {
  public static final Pattern DEVICE_ID_PATTERN = Pattern.compile("^[A-Za-z0-9_-]{1,64}$");
  public static final Pattern FINGERPRINT_PATTERN = Pattern.compile("^[0-9A-F]{8}$");
  public static final Pattern PAIRING_TOKEN_PATTERN = Pattern.compile("^[A-Za-z0-9_-]{16,128}$");
  public static final Pattern SHORT_CODE_PATTERN =
      Pattern.compile("^MB6-[0-9A-F]{4}-[23456789ABCDEFGHJKLMNPQRSTUVWXYZ]{4,8}$");

  private PairingQrCodec() {}

  public sealed interface ParsedPairingInput permits ParsedQrUri, ParsedShortCode {}

  public record ParsedQrUri(
      String deviceId,
      DeviceKind deviceKind,
      String deviceModel,
      int slotCount,
      String fingerprint,
      String pairingToken)
      implements ParsedPairingInput {}

  public record ParsedShortCode(String normalizedShortCode) implements ParsedPairingInput {}

  public static String buildQrPayload(
      String deviceId,
      DeviceKind deviceKind,
      String deviceModel,
      int slotCount,
      String fingerprint,
      String pairingToken) {
    if (!isValidDeviceId(deviceId)
        || deviceKind == null
        || deviceModel == null
        || deviceModel.isBlank()
        || deviceModel.length() > 32
        || slotCount != 6
        || fingerprint == null
        || !FINGERPRINT_PATTERN.matcher(fingerprint).matches()
        || pairingToken == null
        || !PAIRING_TOKEN_PATTERN.matcher(pairingToken).matches()) {
      throw new DevicePairingException(DevicePairingException.Code.INVALID_INPUT);
    }
    return "medbox://bind?v=1"
        + "&did=" + encode(deviceId)
        + "&k=" + deviceKind.qrCode()
        + "&m=" + encode(deviceModel)
        + "&s=" + slotCount
        + "&fp=" + fingerprint
        + "&pt=" + encode(pairingToken);
  }

  public static ParsedPairingInput parsePairingInput(String rawInput) {
    if (rawInput == null) {
      throw new DevicePairingException(DevicePairingException.Code.INVALID_INPUT);
    }
    String trimmed = rawInput.trim();
    if (trimmed.isEmpty() || trimmed.length() > 512) {
      throw new DevicePairingException(DevicePairingException.Code.INVALID_INPUT);
    }
    if (trimmed.startsWith("medbox://")) {
      return parseQrUri(trimmed);
    }
    String normalized = trimmed.toUpperCase(Locale.ROOT).replaceAll("\\s+", "");
    if (!SHORT_CODE_PATTERN.matcher(normalized).matches()) {
      throw new DevicePairingException(DevicePairingException.Code.INVALID_INPUT);
    }
    return new ParsedShortCode(normalized);
  }

  public static boolean isValidDeviceId(String deviceId) {
    return deviceId != null && DEVICE_ID_PATTERN.matcher(deviceId).matches();
  }

  private static ParsedQrUri parseQrUri(String raw) {
    URI uri;
    try {
      uri = URI.create(raw);
    } catch (IllegalArgumentException invalid) {
      throw new DevicePairingException(DevicePairingException.Code.INVALID_INPUT);
    }
    if (!"medbox".equals(uri.getScheme())
        || !"bind".equals(uri.getHost())
        || uri.getRawQuery() == null) {
      throw new DevicePairingException(DevicePairingException.Code.INVALID_INPUT);
    }
    Map<String, String> params = parseQuery(uri.getRawQuery());
    String v = params.get("v");
    String did = params.get("did");
    DeviceKind kind = DeviceKind.fromQrCode(params.get("k"));
    String model = params.get("m");
    String s = params.get("s");
    String fp = params.get("fp") == null ? null : params.get("fp").toUpperCase(Locale.ROOT);
    String pt = params.get("pt");

    if (!"1".equals(v)
        || !isValidDeviceId(did)
        || kind == null
        || model == null
        || model.isBlank()
        || model.length() > 32
        || !"6".equals(s)
        || fp == null
        || !FINGERPRINT_PATTERN.matcher(fp).matches()
        || pt == null
        || !PAIRING_TOKEN_PATTERN.matcher(pt).matches()) {
      throw new DevicePairingException(DevicePairingException.Code.INVALID_INPUT);
    }
    return new ParsedQrUri(did, kind, model, 6, fp, pt);
  }

  private static Map<String, String> parseQuery(String rawQuery) {
    Map<String, String> result = new HashMap<>();
    for (String pair : rawQuery.split("&")) {
      if (pair.isEmpty()) continue;
      int idx = pair.indexOf('=');
      if (idx <= 0) {
        throw new DevicePairingException(DevicePairingException.Code.INVALID_INPUT);
      }
      String key = URLDecoder.decode(pair.substring(0, idx), StandardCharsets.UTF_8);
      String value = URLDecoder.decode(pair.substring(idx + 1), StandardCharsets.UTF_8);
      if (result.putIfAbsent(key, value) != null) {
        throw new DevicePairingException(DevicePairingException.Code.INVALID_INPUT);
      }
    }
    return result;
  }

  private static String encode(String value) {
    return URLEncoder.encode(value, StandardCharsets.UTF_8);
  }
}
