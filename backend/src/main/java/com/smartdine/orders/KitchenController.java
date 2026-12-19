package com.smartdine.orders;

import com.smartdine.security.AuthUser;
import jakarta.validation.Valid;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;
import java.util.List;
import java.util.UUID;

@RestController
@RequestMapping("/api/v1/kitchen/orders")
@PreAuthorize("hasAnyRole('RESTAURANT_OWNER', 'KITCHEN')")
public class KitchenController {
    private final OrderService orders;

    public KitchenController(OrderService orders) {
        this.orders = orders;
    }

    @GetMapping
    public List<KitchenOrderResponse> list(@AuthenticationPrincipal AuthUser user) {
        return orders.getOwnerOrders(user.restaurantId()).stream()
                .map(KitchenOrderResponse::from)
                .toList();
    }

    @PutMapping("/{id}/status")
    public KitchenOrderResponse updateStatus(@PathVariable UUID id,
                                             @AuthenticationPrincipal AuthUser user,
                                             @Valid @RequestBody UpdateOrderStatusRequest request) {
        if (!List.of("ACCEPTED", "PREPARING", "READY").contains(request.status())) {
            throw new org.springframework.web.server.ResponseStatusException(
                    org.springframework.http.HttpStatus.BAD_REQUEST,
                    "Kitchen can only accept, prepare or mark orders ready");
        }
        return KitchenOrderResponse.from(
                orders.updateOrderStatus(id, user.restaurantId(), request.status()));
    }
}
