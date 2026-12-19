package com.smartdine.orders;

import com.smartdine.menu.MenuCategoryRepository;
import com.smartdine.menu.MenuItemRepository;
import com.smartdine.restaurants.RestaurantRepository;
import com.smartdine.tables.DiningTable;
import com.smartdine.tables.DiningTableRepository;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;
import org.springframework.web.server.ResponseStatusException;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.*;

class OrderLifecycleTest {

    private static final UUID ORDER_ID = UUID.randomUUID();
    private static final UUID RESTAURANT_ID = UUID.randomUUID();
    private static final UUID TABLE_ID = UUID.randomUUID();

    private OrderRepository orderRepository;
    private OrderItemRepository orderItemRepository;
    private DiningTableRepository tableRepository;
    private OrderService orderService;

    @BeforeEach
    void setUp() {
        orderRepository = mock(OrderRepository.class);
        orderItemRepository = mock(OrderItemRepository.class);
        tableRepository = mock(DiningTableRepository.class);

        orderService = new OrderService(
                orderRepository,
                orderItemRepository,
                tableRepository,
                mock(RestaurantRepository.class),
                mock(MenuItemRepository.class),
                mock(MenuCategoryRepository.class)
        );

        when(orderRepository.save(any(Order.class)))
                .thenAnswer(invocation -> invocation.getArgument(0));
        when(orderItemRepository.findByOrderId(ORDER_ID)).thenReturn(List.of());
        when(tableRepository.findByIdAndRestaurantId(TABLE_ID, RESTAURANT_ID))
                .thenReturn(Optional.empty());
    }

    private Order prepareOrder(String status, String paymentStatus) {
        Order order = new Order();
        order.setId(ORDER_ID);
        order.setRestaurantId(RESTAURANT_ID);
        order.setTableId(TABLE_ID);
        order.setStatus(status);
        order.setPaymentStatus(paymentStatus);
        order.setPaymentMethod("CASH");
        when(orderRepository.findByIdAndRestaurantId(ORDER_ID, RESTAURANT_ID))
                .thenReturn(Optional.of(order));
        return order;
    }

    @ParameterizedTest
    @CsvSource({
            "PLACED, ACCEPTED",
            "ACCEPTED, PREPARING",
            "PREPARING, READY",
            "READY, SERVED"
    })
    void allowsOnlyNextForwardOrderTransition(String current, String next) {
        prepareOrder(current, "UNPAID");

        OrderResponse response = orderService.updateOrderStatus(
                ORDER_ID, RESTAURANT_ID, next);

        assertEquals(next, response.status());
        verify(orderRepository).save(any(Order.class));
    }

    @ParameterizedTest
    @CsvSource({
            "PLACED, PREPARING",
            "ACCEPTED, READY",
            "PREPARING, SERVED",
            "READY, ACCEPTED",
            "SERVED, CANCELLED",
            "CANCELLED, ACCEPTED"
    })
    void rejectsInvalidOrderStatusTransitions(String current, String next) {
        prepareOrder(current, "UNPAID");

        ResponseStatusException exception = assertThrows(
                ResponseStatusException.class,
                () -> orderService.updateOrderStatus(ORDER_ID, RESTAURANT_ID, next)
        );

        assertEquals(400, exception.getStatusCode().value());
        verify(orderRepository, never()).save(any(Order.class));
    }

    @Test
    void allowsCancellationOfUnpaidPlacedOrder() {
        prepareOrder("PLACED", "UNPAID");

        OrderResponse response = orderService.updateOrderStatus(
                ORDER_ID, RESTAURANT_ID, "CANCELLED");

        assertEquals("CANCELLED", response.status());
    }

    @Test
    void preventsCancellationOfPaidPlacedOrder() {
        prepareOrder("PLACED", "PAID");

        ResponseStatusException exception = assertThrows(
                ResponseStatusException.class,
                () -> orderService.updateOrderStatus(
                        ORDER_ID, RESTAURANT_ID, "CANCELLED")
        );

        assertEquals(400, exception.getStatusCode().value());
        verify(orderRepository, never()).save(any(Order.class));
    }

    @Test
    void confirmsPaymentForNonCancelledOrder() {
        prepareOrder("SERVED", "UNPAID");

        OrderResponse response = orderService.updatePaymentStatus(
                ORDER_ID, RESTAURANT_ID, "PAID");

        assertEquals("PAID", response.paymentStatus());
        assertEquals("SERVED", response.status());
    }

    @Test
    void repeatedPaymentConfirmationIsSafeAndRemainsPaid() {
        prepareOrder("SERVED", "PAID");

        OrderResponse response = orderService.updatePaymentStatus(
                ORDER_ID, RESTAURANT_ID, "PAID");

        assertEquals("PAID", response.paymentStatus());
        verify(orderRepository).save(any(Order.class));
    }

    @Test
    void preventsPaymentConfirmationForCancelledOrder() {
        prepareOrder("CANCELLED", "UNPAID");

        ResponseStatusException exception = assertThrows(
                ResponseStatusException.class,
                () -> orderService.updatePaymentStatus(
                        ORDER_ID, RESTAURANT_ID, "PAID")
        );

        assertEquals(400, exception.getStatusCode().value());
        verify(orderRepository, never()).save(any(Order.class));
    }


    @Test
    void ownerCannotReadOrderFromAnotherRestaurant() {
        UUID otherRestaurantId = UUID.randomUUID();

        ResponseStatusException exception = assertThrows(
                ResponseStatusException.class,
                () -> orderService.getOwnerOrder(ORDER_ID, otherRestaurantId)
        );

        assertEquals(404, exception.getStatusCode().value());
        verify(orderRepository).findByIdAndRestaurantId(ORDER_ID, otherRestaurantId);
        verify(orderRepository, never()).findById(ORDER_ID);
    }

    @Test
    void ownerCannotChangeStatusOfAnotherRestaurantsOrder() {
        UUID otherRestaurantId = UUID.randomUUID();

        ResponseStatusException exception = assertThrows(
                ResponseStatusException.class,
                () -> orderService.updateOrderStatus(
                        ORDER_ID, otherRestaurantId, "ACCEPTED")
        );

        assertEquals(404, exception.getStatusCode().value());
        verify(orderRepository).findByIdAndRestaurantId(ORDER_ID, otherRestaurantId);
        verify(orderRepository, never()).save(any(Order.class));
    }

    @Test
    void ownerCannotChangeTaxOfAnotherRestaurantsOrder() {
        UUID otherRestaurantId = UUID.randomUUID();

        ResponseStatusException exception = assertThrows(
                ResponseStatusException.class,
                () -> orderService.updateOrderTax(
                        ORDER_ID, otherRestaurantId, new java.math.BigDecimal("5.00"))
        );

        assertEquals(404, exception.getStatusCode().value());
        verify(orderRepository).findByIdAndRestaurantId(ORDER_ID, otherRestaurantId);
        verify(orderRepository, never()).save(any(Order.class));
    }

    @Test
    void ownerCannotConfirmPaymentForAnotherRestaurantsOrder() {
        UUID otherRestaurantId = UUID.randomUUID();

        ResponseStatusException exception = assertThrows(
                ResponseStatusException.class,
                () -> orderService.updatePaymentStatus(
                        ORDER_ID, otherRestaurantId, "PAID")
        );

        assertEquals(404, exception.getStatusCode().value());
        verify(orderRepository).findByIdAndRestaurantId(ORDER_ID, otherRestaurantId);
        verify(orderRepository, never()).save(any(Order.class));
    }


    @Test
    void publicTrackingOnlyReturnsOrderForScannedTable() {
        String qrToken = "valid-table-token";
        DiningTable scannedTable = new DiningTable();
        scannedTable.setId(TABLE_ID);
        scannedTable.setRestaurantId(RESTAURANT_ID);
        scannedTable.setLabel("Table 1");
        when(tableRepository.findByQrToken(qrToken)).thenReturn(Optional.of(scannedTable));

        Order order = new Order();
        order.setId(ORDER_ID);
        order.setTableId(TABLE_ID);
        order.setOrderNumber(1001L);
        order.setStatus("PREPARING");
        when(orderRepository.findById(ORDER_ID)).thenReturn(Optional.of(order));

        PublicOrderTrackingResponse response =
                orderService.getPublicOrderTracking(ORDER_ID, qrToken);

        assertEquals(ORDER_ID, response.id());
        assertEquals("Table 1", response.tableLabel());
        assertEquals("PREPARING", response.status());
    }

    @Test
    void publicTrackingDoesNotExposeOrderFromAnotherTable() {
        String qrToken = "valid-table-token";
        DiningTable scannedTable = new DiningTable();
        scannedTable.setId(TABLE_ID);
        when(tableRepository.findByQrToken(qrToken)).thenReturn(Optional.of(scannedTable));

        Order order = new Order();
        order.setId(ORDER_ID);
        order.setTableId(UUID.randomUUID());
        when(orderRepository.findById(ORDER_ID)).thenReturn(Optional.of(order));

        ResponseStatusException exception = assertThrows(
                ResponseStatusException.class,
                () -> orderService.getPublicOrderTracking(ORDER_ID, qrToken)
        );

        assertEquals(404, exception.getStatusCode().value());
    }

}
