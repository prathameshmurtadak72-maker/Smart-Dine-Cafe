package com.smartdine.orders;

import java.time.OffsetDateTime;
import java.util.List;
import java.util.UUID;

public record KitchenOrderResponse(
        UUID id,
        Long orderNumber,
        String tableLabel,
        String status,
        String customerNote,
        OffsetDateTime createdAt,
        List<KitchenItem> items
) {
    public record KitchenItem(UUID menuItemId, String itemName, int quantity) {}

    public static KitchenOrderResponse from(OrderResponse order) {
        return new KitchenOrderResponse(
                order.id(), order.orderNumber(), order.tableLabel(), order.status(),
                order.customerNote(), order.createdAt(),
                order.items().stream()
                        .map(item -> new KitchenItem(item.menuItemId(), item.itemName(), item.quantity()))
                        .toList()
        );
    }
}
