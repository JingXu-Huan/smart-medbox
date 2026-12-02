package io.github.jingxuhuan.medbox.agent.external;

import java.time.LocalDate;

/** Caller-supplied text; no patient identity or authorization assertion is accepted. */
public record ExtractionRequest(String sourceText, String timezone, LocalDate referenceDate) {}
