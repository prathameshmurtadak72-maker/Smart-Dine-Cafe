package com.smartdine.orders;

import jakarta.validation.Valid;
import org.springframework.http.CacheControl;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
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
    public ResponseEntity<OrderResponse> createOrder(@Valid @RequestBody CreateOrderRequest request) {
        return ResponseEntity.status(HttpStatus.CREATED)
                .cacheControl(CacheControl.noStore())
                .body(orderService.createOrder(request));
    }

    @GetMapping("/{id}/tracking")
    public ResponseEntity<PublicOrderTrackingResponse> trackOrder(
            @PathVariable UUID id, @RequestParam String qrToken) {
        return ResponseEntity.ok()
                .cacheControl(CacheControl.noStore())
                .body(orderService.getPublicOrderTracking(id, qrToken));
    }

    @GetMapping("/history")
    public ResponseEntity<List<PublicCustomerOrderHistoryResponse>> customerHistory(
            @RequestParam String qrToken, @RequestParam UUID customerKey) {
        return ResponseEntity.ok()
                .cacheControl(CacheControl.noStore())
                .body(orderService.getCustomerHistory(qrToken, customerKey));
    }
}
