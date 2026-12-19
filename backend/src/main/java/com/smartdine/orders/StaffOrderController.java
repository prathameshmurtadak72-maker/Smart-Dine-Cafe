package com.smartdine.orders;

import com.smartdine.security.AuthUser;
import com.smartdine.users.Role;
import jakarta.validation.Valid;
import org.springframework.http.HttpStatus;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.server.ResponseStatusException;
import java.util.List;
import java.util.UUID;

@RestController
@RequestMapping("/api/v1/staff/orders")
@PreAuthorize("hasAnyRole('MANAGER', 'WAITER', 'CASHIER')")
public class StaffOrderController {
    private final OrderService orders;

    public StaffOrderController(OrderService orders) {
        this.orders = orders;
    }

    @GetMapping
    public List<StaffOrderResponse> list(@AuthenticationPrincipal AuthUser user) {
        return orders.getOwnerOrders(user.restaurantId()).stream()
                .map(StaffOrderResponse::from)
                .toList();
    }

    @PutMapping("/{id}/status")
    @PreAuthorize("hasAnyRole('MANAGER', 'WAITER')")
    public StaffOrderResponse updateStatus(@PathVariable UUID id,
                                           @AuthenticationPrincipal AuthUser user,
                                           @Valid @RequestBody UpdateOrderStatusRequest request) {
        String role = SecurityContextHolder.getContext().getAuthentication()
                .getAuthorities().stream().findFirst().orElseThrow().getAuthority();
        boolean allowed = "ROLE_MANAGER".equals(role)
                ? List.of("ACCEPTED", "PREPARING", "READY", "SERVED", "CANCELLED").contains(request.status())
                : "ROLE_WAITER".equals(role) && "SERVED".equals(request.status());
        if (!allowed) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN,
                    "This staff role cannot perform the requested order transition");
        }
        return StaffOrderResponse.from(
                orders.updateOrderStatus(id, user.restaurantId(), request.status()));
    }

    @PutMapping("/{id}/payment-status")
    @PreAuthorize("hasRole('CASHIER')")
    public StaffOrderResponse confirmPayment(@PathVariable UUID id,
                                             @AuthenticationPrincipal AuthUser user,
                                             @Valid @RequestBody UpdatePaymentStatusRequest request) {
        if (!"PAID".equals(request.status())) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST,
                    "Only payment confirmation is supported");
        }
        return StaffOrderResponse.from(
                orders.updatePaymentStatus(id, user.restaurantId(), request.status()));
    }
}
