package io.github.jingxuhuan.medbox.identity.internal.infra.persistence;

import com.baomidou.mybatisplus.annotation.IdType;
import com.baomidou.mybatisplus.annotation.TableId;
import com.baomidou.mybatisplus.annotation.TableName;
import java.time.Instant;
import java.util.UUID;

@TableName("auth_session")
public class AuthSessionPo {
  @TableId(type = IdType.INPUT)
  private UUID id;

  private UUID userId;
  private String tokenDigest;
  private Long authVersion;
  private Instant createdAt;
  private Instant lastSeenAt;
  private Instant expiresAt;
  private Instant revokedAt;
  private String revocationReason;

  public UUID getId() {
    return id;
  }

  public void setId(UUID id) {
    this.id = id;
  }

  public UUID getUserId() {
    return userId;
  }

  public void setUserId(UUID userId) {
    this.userId = userId;
  }

  public String getTokenDigest() {
    return tokenDigest;
  }

  public void setTokenDigest(String tokenDigest) {
    this.tokenDigest = tokenDigest;
  }

  public Long getAuthVersion() {
    return authVersion;
  }

  public void setAuthVersion(Long authVersion) {
    this.authVersion = authVersion;
  }

  public Instant getCreatedAt() {
    return createdAt;
  }

  public void setCreatedAt(Instant createdAt) {
    this.createdAt = createdAt;
  }

  public Instant getLastSeenAt() {
    return lastSeenAt;
  }

  public void setLastSeenAt(Instant lastSeenAt) {
    this.lastSeenAt = lastSeenAt;
  }

  public Instant getExpiresAt() {
    return expiresAt;
  }

  public void setExpiresAt(Instant expiresAt) {
    this.expiresAt = expiresAt;
  }

  public Instant getRevokedAt() {
    return revokedAt;
  }

  public void setRevokedAt(Instant revokedAt) {
    this.revokedAt = revokedAt;
  }

  public String getRevocationReason() {
    return revocationReason;
  }

  public void setRevocationReason(String revocationReason) {
    this.revocationReason = revocationReason;
  }
}
