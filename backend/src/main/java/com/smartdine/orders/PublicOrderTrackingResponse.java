package com.smartdine.orders;

import java.time.OffsetDateTime;
import java.util.UUID;

public record PublicOrderTrackingResponse(
        UUID id,
        Long orderNumber,
        String tableLabel,
        String status,
        OffsetDateTime createdAt,
        OffsetDateTime updatedAt
) {}