package com.smartdine.orders;

import java.math.BigDecimal;
import java.time.OffsetDateTime;
import java.util.List;
import java.util.UUID;

public record OrderResponse(
    UUID id,
    Long orderNumber,
    UUID tableId,
    String tableLabel,
    String status,
    BigDecimal subtotal,
    BigDecimal taxRate,
    BigDecimal taxAmount,
    BigDecimal totalAmount,
    String customerNote,
    String customerName,
    String customerPhone,
    String paymentMethod,
    String paymentStatus,
    OffsetDateTime createdAt,
    List<OrderItemResponse> items
) {
    public record OrderItemResponse(
        UUID menuItemId,
        String itemName,
        BigDecimal unitPrice,
        int quantity,
        BigDecimal lineTotal
    ) {}
}