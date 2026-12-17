package com.smartdine.orders;

import jakarta.validation.Valid;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.*;
import java.util.List;
import java.util.UUID;

@RestController
@RequestMapping("/api/v1/public/orders")
public class PublicOrderController {

    private final OrderService orderService;

    public PublicOrderController(OrderService orderService) {
        this.orderService = orderService;
    }

    @PostMapping
    @ResponseStatus(HttpStatus.CREATED)
    public OrderResponse createOrder(
            @Valid @RequestBody CreateOrderRequest request) {
        return orderService.createOrder(request);
    }

    @GetMapping("/{id}/tracking")
    public PublicOrderTrackingResponse trackOrder(
            @PathVariable UUID id,
            @RequestParam String qrToken) {
        return orderService.getPublicOrderTracking(id, qrToken);
    }

    @GetMapping("/history")
    public List<PublicCustomerOrderHistoryResponse> customerHistory(
            @RequestParam String qrToken,
            @RequestParam UUID customerKey) {
        return orderService.getCustomerHistory(qrToken, customerKey);
    }
}