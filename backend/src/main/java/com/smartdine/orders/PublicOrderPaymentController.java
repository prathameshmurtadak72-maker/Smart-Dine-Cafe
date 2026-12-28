package com.smartdine.orders;

import com.smartdine.qr.QrCodeService;
import com.smartdine.restaurants.Restaurant;
import com.smartdine.restaurants.RestaurantRepository;
import com.smartdine.tables.DiningTable;
import com.smartdine.tables.DiningTableRepository;
import org.springframework.http.CacheControl;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.server.ResponseStatusException;
import org.springframework.http.HttpStatus;

import java.math.RoundingMode;
import java.net.URLEncoder;
import java.nio.charset.StandardCharsets;
import java.util.UUID;
import java.math.BigDecimal;

@RestController
@RequestMapping("/api/v1/public/orders")
public class PublicOrderPaymentController {
    private final OrderRepository orders;
    private final DiningTableRepository tables;
    private final RestaurantRepository restaurants;
    private final QrCodeService qrCodeService;

    public PublicOrderPaymentController(OrderRepository orders, DiningTableRepository tables,
            RestaurantRepository restaurants, QrCodeService qrCodeService) {
        this.orders = orders;
        this.tables = tables;
        this.restaurants = restaurants;
        this.qrCodeService = qrCodeService;
    }

    @GetMapping(value = "/{id}/payment-qr", produces = MediaType.IMAGE_PNG_VALUE)
    public ResponseEntity<byte[]> paymentQr(@PathVariable UUID id, @RequestParam String qrToken) {
        DiningTable table = tables.findByQrToken(qrToken).orElseThrow(() ->
                new ResponseStatusException(HttpStatus.NOT_FOUND, "Payment QR not found."));
        Order order = orders.findById(id).orElseThrow(() ->
                new ResponseStatusException(HttpStatus.NOT_FOUND, "Payment QR not found."));
        if (!order.getTableId().equals(table.getId()) || !"ONLINE".equals(order.getPaymentMethod())
                || "CANCELLED".equals(order.getStatus()) || "PAID".equals(order.getPaymentStatus())) {
            throw new ResponseStatusException(HttpStatus.NOT_FOUND, "Online payment is unavailable for this order.");
        }
        Restaurant restaurant = restaurants.findById(order.getRestaurantId()).orElseThrow(() ->
                new ResponseStatusException(HttpStatus.NOT_FOUND, "Restaurant not found."));
        if (!restaurant.isActive()) {
            throw new ResponseStatusException(HttpStatus.NOT_FOUND, "Payment QR not found.");
        }
        if (restaurant.getUpiId() == null || restaurant.getUpiId().isBlank()) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, "Restaurant has not configured UPI payments.");
        }
        String amount = order.getTotalAmount().setScale(2, RoundingMode.HALF_UP).toPlainString();
        String payee = URLEncoder.encode(restaurant.getUpiPayeeName(), StandardCharsets.UTF_8);
        String note = URLEncoder.encode(restaurant.getName() + " Order " + order.getOrderNumber(), StandardCharsets.UTF_8);
        String uri = "upi://pay?pa=" + URLEncoder.encode(restaurant.getUpiId(), StandardCharsets.UTF_8)
                + "&pn=" + payee + "&am=" + amount + "&cu=INR&tn=" + note;
        return ResponseEntity.ok().contentType(MediaType.IMAGE_PNG)
                .cacheControl(CacheControl.noStore())
                .body(qrCodeService.generateQrCode(uri));
    }
}
