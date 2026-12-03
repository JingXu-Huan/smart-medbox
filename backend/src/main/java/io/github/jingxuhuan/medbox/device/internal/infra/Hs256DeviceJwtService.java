package io.github.jingxuhuan.medbox.device.internal.infra;

import io.github.jingxuhuan.medbox.device.internal.application.DeviceJwtService;
import io.github.jingxuhuan.medbox.device.internal.domain.DeviceJwtClaims;
import io.github.jingxuhuan.medbox.device.internal.domain.DevicePairingException;
import io.github.jingxuhuan.medbox.device.internal.domain.DevicePairingException.Code;
import io.github.jingxuhuan.medbox.device.internal.domain.PairingQrCodec;
import java.nio.charset.StandardCharsets;
import java.security.GeneralSecurityException;
import java.security.MessageDigest;
import java.time.Duration;
import java.time.Instant;
import java.util.Base64;
import java.util.LinkedHashMap;
import java.util.Map;
import java.util.UUID;
import javax.crypto.Mac;
import javax.crypto.spec.SecretKeySpec;
import tools.jackson.core.type.TypeReference;
import tools.jackson.databind.ObjectMapper;

/**
 * Pure JDK HS256 JWT signer/verifier following RFC 8725:
 * fixed alg=HS256, typ=device+jwt, strict kid/iss/aud/sub/exp/iat checks, no default secret.
 */
public class Hs256DeviceJwtService implements DeviceJwtService {
  private static final String ALGORITHM = "HS256";
  private static final String HMAC_ALG = "HmacSHA256";
  private static final String TOKEN_TYPE = "device+jwt";
  private static final Duration TOKEN_TTL = Duration.ofHours(72);
  private static final Duration CLOCK_SKEW = Duration.ofSeconds(30);
  private static final int MIN_SECRET_BYTES = 32;
  private static final Base64.Encoder B64_ENC = Base64.getUrlEncoder().withoutPadding();
  private static final Base64.Decoder B64_DEC = Base64.getUrlDecoder();
  private static final TypeReference<Map<String, Object>> MAP_TYPE = new TypeReference<>() {};

  private final DeviceJwtProperties properties;
  private final ObjectMapper objectMapper;

  public Hs256DeviceJwtService(DeviceJwtProperties properties, ObjectMapper objectMapper) {
    this.properties = properties;
    this.objectMapper = objectMapper;
  }

  @Override
  public SignedDeviceJwt issue(String deviceId, long bindingEpoch, UUID sessionId, Instant now) {
    byte[] secretKey = requireSecretKey();
    if (!PairingQrCodec.isValidDeviceId(deviceId) || bindingEpoch <= 0 || sessionId == null) {
      throw new DevicePairingException(Code.INVALID_INPUT);
    }
    Instant issuedAt = Instant.ofEpochSecond(now.getEpochSecond());
    Instant expiresAt = issuedAt.plus(TOKEN_TTL);
    UUID jti = UUID.randomUUID();

    Map<String, Object> header = new LinkedHashMap<>();
    header.put("alg", ALGORITHM);
    header.put("typ", TOKEN_TYPE);
    header.put("kid", properties.keyId());

    Map<String, Object> payload = new LinkedHashMap<>();
    payload.put("iss", properties.issuer());
    payload.put("aud", properties.audience());
    payload.put("sub", deviceId);
    payload.put("bindingEpoch", bindingEpoch);
    payload.put("sid", sessionId.toString());
    payload.put("jti", jti.toString());
    payload.put("iat", issuedAt.getEpochSecond());
    payload.put("exp", expiresAt.getEpochSecond());

    String encodedHeader = encodeJson(header);
    String encodedPayload = encodeJson(payload);
    String signingInput = encodedHeader + "." + encodedPayload;
    String signature = B64_ENC.encodeToString(hmacSha256(signingInput, secretKey));
    return new SignedDeviceJwt(signingInput + "." + signature, jti, issuedAt, expiresAt);
  }

  @Override
  public DeviceJwtClaims verify(String rawToken, Instant now) {
    byte[] secretKey = requireSecretKey();
    if (rawToken == null || rawToken.isBlank() || rawToken.length() > 4096) {
      throw new DevicePairingException(Code.INVALID_DEVICE_TOKEN);
    }
    String[] parts = rawToken.split("\\.", -1);
    if (parts.length != 3 || parts[0].isEmpty() || parts[1].isEmpty() || parts[2].isEmpty()) {
      throw new DevicePairingException(Code.INVALID_DEVICE_TOKEN);
    }

    byte[] providedSig;
    try {
      providedSig = B64_DEC.decode(parts[2]);
    } catch (IllegalArgumentException badBase64) {
      throw new DevicePairingException(Code.INVALID_DEVICE_TOKEN);
    }
    byte[] expectedSig = hmacSha256(parts[0] + "." + parts[1], secretKey);
    if (!MessageDigest.isEqual(providedSig, expectedSig)) {
      throw new DevicePairingException(Code.INVALID_DEVICE_TOKEN);
    }

    Map<String, Object> header = decodeJson(parts[0]);
    if (!ALGORITHM.equals(header.get("alg"))
        || !TOKEN_TYPE.equals(header.get("typ"))
        || !properties.keyId().equals(header.get("kid"))) {
      throw new DevicePairingException(Code.INVALID_DEVICE_TOKEN);
    }

    Map<String, Object> payload = decodeJson(parts[1]);
    if (!properties.issuer().equals(payload.get("iss"))
        || !properties.audience().equals(payload.get("aud"))) {
      throw new DevicePairingException(Code.INVALID_DEVICE_TOKEN);
    }

    String deviceId = stringClaim(payload, "sub");
    if (!PairingQrCodec.isValidDeviceId(deviceId)) {
      throw new DevicePairingException(Code.INVALID_DEVICE_TOKEN);
    }
    long bindingEpoch = longClaim(payload, "bindingEpoch");
    UUID sessionId = uuidClaim(payload, "sid");
    UUID jti = uuidClaim(payload, "jti");
    long iatSec = longClaim(payload, "iat");
    long expSec = longClaim(payload, "exp");
    if (bindingEpoch <= 0 || expSec <= iatSec) {
      throw new DevicePairingException(Code.INVALID_DEVICE_TOKEN);
    }

    Instant issuedAt = Instant.ofEpochSecond(iatSec);
    Instant expiresAt = Instant.ofEpochSecond(expSec);
    if (issuedAt.isAfter(now.plus(CLOCK_SKEW)) || !now.isBefore(expiresAt)) {
      throw new DevicePairingException(Code.INVALID_DEVICE_TOKEN);
    }

    return new DeviceJwtClaims(deviceId, bindingEpoch, sessionId, jti, issuedAt, expiresAt);
  }

  private byte[] requireSecretKey() {
    byte[] bytes = properties.secret().getBytes(StandardCharsets.UTF_8);
    if (bytes.length < MIN_SECRET_BYTES) {
      throw new IllegalStateException(
          "medbox.device.jwt.secret must be configured with at least 32 bytes (256 bits)");
    }
    return bytes;
  }

  private String encodeJson(Map<String, Object> map) {
    try {
      return B64_ENC.encodeToString(objectMapper.writeValueAsBytes(map));
    } catch (RuntimeException error) {
      throw new IllegalStateException("Failed to serialize JWT segment", error);
    }
  }

  private Map<String, Object> decodeJson(String encoded) {
    try {
      byte[] bytes = B64_DEC.decode(encoded);
      return objectMapper.readValue(bytes, MAP_TYPE);
    } catch (RuntimeException badJson) {
      throw new DevicePairingException(Code.INVALID_DEVICE_TOKEN);
    }
  }

  private static byte[] hmacSha256(String input, byte[] key) {
    try {
      Mac mac = Mac.getInstance(HMAC_ALG);
      mac.init(new SecretKeySpec(key, HMAC_ALG));
      return mac.doFinal(input.getBytes(StandardCharsets.US_ASCII));
    } catch (GeneralSecurityException error) {
      throw new IllegalStateException("HMAC-SHA256 unavailable", error);
    }
  }

  private static String stringClaim(Map<String, Object> payload, String key) {
    Object value = payload.get(key);
    if (!(value instanceof String str) || str.isBlank()) {
      throw new DevicePairingException(Code.INVALID_DEVICE_TOKEN);
    }
    return str;
  }

  private static long longClaim(Map<String, Object> payload, String key) {
    Object value = payload.get(key);
    if (!(value instanceof Number num)) {
      throw new DevicePairingException(Code.INVALID_DEVICE_TOKEN);
    }
    return num.longValue();
  }

  private static UUID uuidClaim(Map<String, Object> payload, String key) {
    try {
      return UUID.fromString(stringClaim(payload, key));
    } catch (IllegalArgumentException badUuid) {
      throw new DevicePairingException(Code.INVALID_DEVICE_TOKEN);
    }
  }
}
