package com.smartdine.orders;

import com.smartdine.security.AuthUser;
import jakarta.validation.Valid;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;
import java.util.List;
import java.util.UUID;

@RestController
@RequestMapping("/api/v1/owner/orders")
public class OwnerOrderController {

    private final OrderService orderService;

    public OwnerOrderController(OrderService orderService) {
        this.orderService = orderService;
    }

    @GetMapping
    public List<OrderResponse> getOrders(
            @AuthenticationPrincipal AuthUser user) {
        return orderService.getOwnerOrders(user.restaurantId());
    }

    @GetMapping("/{id}")
    public OrderResponse getOrder(
            @PathVariable UUID id,
            @AuthenticationPrincipal AuthUser user) {
        return orderService.getOwnerOrder(id, user.restaurantId());
    }

    @PutMapping("/{id}/status")
    public OrderResponse updateStatus(
            @PathVariable UUID id,
            @AuthenticationPrincipal AuthUser user,
            @Valid @RequestBody UpdateOrderStatusRequest request) {
        return orderService.updateOrderStatus(
                id, user.restaurantId(), request.status());
    }

    @PutMapping("/{id}/tax")
    public OrderResponse updateTax(
            @PathVariable UUID id,
            @AuthenticationPrincipal AuthUser user,
            @Valid @RequestBody UpdateOrderTaxRequest request) {
        return orderService.updateOrderTax(id, user.restaurantId(), request.taxRate());
    }

    @PutMapping("/{id}/payment-status")
    public OrderResponse updatePaymentStatus(
            @PathVariable UUID id,
            @AuthenticationPrincipal AuthUser user,
            @Valid @RequestBody UpdatePaymentStatusRequest request) {
        return orderService.updatePaymentStatus(id, user.restaurantId(), request.status());
    }

    @GetMapping("/customers")
    public List<OrderResponse> searchCustomers(
            @AuthenticationPrincipal AuthUser user,
            @RequestParam String search) {
        return orderService.searchOwnerCustomers(user.restaurantId(), search);
    }
}