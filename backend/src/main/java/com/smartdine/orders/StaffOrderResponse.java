package com.smartdine.orders;

import java.math.BigDecimal;
import java.time.OffsetDateTime;
import java.util.List;
import java.util.UUID;

public record StaffOrderResponse(
        UUID id,
        Long orderNumber,
        String tableLabel,
        String status,
        BigDecimal subtotal,
        BigDecimal taxAmount,
        BigDecimal totalAmount,
        String paymentStatus,
        OffsetDateTime createdAt,
        List<StaffItem> items
) {
    public record StaffItem(String itemName, int quantity) {}

    public static StaffOrderResponse from(OrderResponse order) {
        return new StaffOrderResponse(order.id(), order.orderNumber(), order.tableLabel(),
                order.status(), order.subtotal(), order.taxAmount(), order.totalAmount(),
                order.paymentStatus(), order.createdAt(),
                order.items().stream()
                        .map(item -> new StaffItem(item.itemName(), item.quantity()))
                        .toList());
    }
}
