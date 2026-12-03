package io.github.jingxuhuan.medbox.identity.external;

import java.util.UUID;

/** A server-verified identity; it grants no patient/object permissions by itself. */
public record AuthenticatedActor(UUID actorId, UUID sessionId, String displayName) {}
