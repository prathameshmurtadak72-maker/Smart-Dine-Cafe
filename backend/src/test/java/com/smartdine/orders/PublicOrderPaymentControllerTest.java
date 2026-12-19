package com.smartdine.orders;

import com.smartdine.qr.QrCodeService;
import com.smartdine.restaurants.Restaurant;
import com.smartdine.restaurants.RestaurantRepository;
import com.smartdine.tables.DiningTable;
import com.smartdine.tables.DiningTableRepository;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.http.HttpHeaders;
import org.springframework.web.server.ResponseStatusException;

import java.math.BigDecimal;
import java.util.Optional;
import java.util.UUID;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;

class PublicOrderPaymentControllerTest {
    private final UUID orderId = UUID.randomUUID();
    private final UUID restaurantId = UUID.randomUUID();
    private final UUID tableId = UUID.randomUUID();
    private final String token = "valid-qr-token";
    private OrderRepository orders;
    private DiningTableRepository tables;
    private RestaurantRepository restaurants;
    private QrCodeService qr;
    private PublicOrderPaymentController controller;
    private DiningTable table;
    private Order order;
    private Restaurant restaurant;

    @BeforeEach
    void setUp() {
        orders = mock(OrderRepository.class);
        tables = mock(DiningTableRepository.class);
        restaurants = mock(RestaurantRepository.class);
        qr = mock(QrCodeService.class);
        controller = new PublicOrderPaymentController(orders, tables, restaurants, qr);

        table = new DiningTable();
        table.setId(tableId);
        table.setRestaurantId(restaurantId);
        when(tables.findByQrToken(token)).thenReturn(Optional.of(table));

        order = new Order();
        order.setId(orderId);
        order.setRestaurantId(restaurantId);
        order.setTableId(tableId);
        order.setPaymentMethod("ONLINE");
        order.setPaymentStatus("UNPAID");
        order.setStatus("PLACED");
        order.setTotalAmount(new BigDecimal("125.50"));
        when(orders.findById(orderId)).thenReturn(Optional.of(order));

        restaurant = new Restaurant();
        restaurant.setUpiId("cafe@upi");
        restaurant.setUpiPayeeName("Smart Dine Cafe");
        when(restaurants.findById(restaurantId)).thenReturn(Optional.of(restaurant));
        when(qr.generateQrCode(anyString())).thenReturn(new byte[]{1, 2, 3});
    }

    @Test
    void generatesExactAmountUpiQrWithoutCaching() {
        var response = controller.paymentQr(orderId, token);

        assertArrayEquals(new byte[]{1, 2, 3}, response.getBody());
        assertEquals("image/png", response.getHeaders().getContentType().toString());
        assertTrue(response.getHeaders().getCacheControl().contains("no-store"));
        verify(qr).generateQrCode(contains("&am=125.50&cu=INR"));
        verify(restaurants).findById(restaurantId);
    }

    @Test
    void rejectsUnknownQrToken() {
        when(tables.findByQrToken("unknown")).thenReturn(Optional.empty());

        ResponseStatusException exception = assertThrows(ResponseStatusException.class,
                () -> controller.paymentQr(orderId, "unknown"));

        assertEquals(404, exception.getStatusCode().value());
        verify(orders, never()).findById(any());
        verify(qr, never()).generateQrCode(anyString());
    }

    @Test
    void rejectsOrderNotBelongingToScannedTable() {
        order.setTableId(UUID.randomUUID());

        ResponseStatusException exception = assertThrows(ResponseStatusException.class,
                () -> controller.paymentQr(orderId, token));

        assertEquals(404, exception.getStatusCode().value());
        verify(restaurants, never()).findById(any());
        verify(qr, never()).generateQrCode(anyString());
    }

    @Test
    void rejectsCashCancelledAndAlreadyPaidOrders() {
        order.setPaymentMethod("CASH");
        assertUnavailable();

        order.setPaymentMethod("ONLINE");
        order.setStatus("CANCELLED");
        assertUnavailable();

        order.setStatus("SERVED");
        order.setPaymentStatus("PAID");
        assertUnavailable();

        verify(qr, never()).generateQrCode(anyString());
    }

    @Test
    void rejectsPaymentForInactiveRestaurant() {
        restaurant.setActive(false);

        ResponseStatusException exception = assertThrows(ResponseStatusException.class,
                () -> controller.paymentQr(orderId, token));

        assertEquals(404, exception.getStatusCode().value());
        verify(qr, never()).generateQrCode(anyString());
    }

    @Test
    void rejectsRestaurantWithoutConfiguredUpiId() {
        restaurant.setUpiId(" ");

        ResponseStatusException exception = assertThrows(ResponseStatusException.class,
                () -> controller.paymentQr(orderId, token));

        assertEquals(409, exception.getStatusCode().value());
        verify(qr, never()).generateQrCode(anyString());
    }

    @Test
    void rejectsMissingOrder() {
        when(orders.findById(orderId)).thenReturn(Optional.empty());

        ResponseStatusException exception = assertThrows(ResponseStatusException.class,
                () -> controller.paymentQr(orderId, token));

        assertEquals(404, exception.getStatusCode().value());
        verify(qr, never()).generateQrCode(anyString());
    }

    private void assertUnavailable() {
        ResponseStatusException exception = assertThrows(ResponseStatusException.class,
                () -> controller.paymentQr(orderId, token));
        assertEquals(404, exception.getStatusCode().value());
    }
}
