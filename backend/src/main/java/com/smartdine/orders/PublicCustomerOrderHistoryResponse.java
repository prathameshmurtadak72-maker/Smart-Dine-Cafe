package com.smartdine.orders;

import java.math.BigDecimal;
import java.time.OffsetDateTime;
import java.util.List;
import java.util.UUID;

/**
 * Limited public response for customer order history.
 * Deliberately excludes customer name, phone, and internal customer key.
 */
public record PublicCustomerOrderHistoryResponse(
        UUID id,
        Long orderNumber,
        UUID tableId,
        String tableLabel,
        String status,
        BigDecimal subtotal,
        BigDecimal totalAmount,
        OffsetDateTime createdAt,
        List<OrderResponse.OrderItemResponse> items
) {}
