package com.smartdine.orders;

import com.smartdine.security.AuthUser;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.http.HttpStatus;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.web.server.ResponseStatusException;

import java.math.BigDecimal;
import java.time.OffsetDateTime;
import java.util.List;
import java.util.UUID;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;

class StaffOrderControllerTest {
    private OrderService orders;
    private StaffOrderController controller;
    private UUID restaurantId;
    private UUID orderId;
    private AuthUser staff;

    @BeforeEach
    void setUp() {
        orders = mock(OrderService.class);
        controller = new StaffOrderController(orders);
        restaurantId = UUID.randomUUID();
        orderId = UUID.randomUUID();
        staff = new AuthUser(UUID.randomUUID(), restaurantId);
    }

    @AfterEach
    void clearSecurityContext() {
        SecurityContextHolder.clearContext();
    }

    private void authenticate(String role) {
        SecurityContextHolder.getContext().setAuthentication(
                new UsernamePasswordAuthenticationToken(staff, null,
                        List.of(new SimpleGrantedAuthority("ROLE_" + role))));
    }

    private OrderResponse orderResponse() {
        return orderResponse("READY", "UNPAID");
    }

    private OrderResponse orderResponse(String status, String paymentStatus) {
        return new OrderResponse(orderId, 42L, UUID.randomUUID(), "T1", status,
                new BigDecimal("100.00"), new BigDecimal("5.00"),
                new BigDecimal("5.00"), new BigDecimal("105.00"),
                "customer note", "Private Customer", "9999999999", "UPI", paymentStatus,
                OffsetDateTime.now(),
                List.of(new OrderResponse.OrderItemResponse(UUID.randomUUID(), "Tea",
                        new BigDecimal("100.00"), 1, new BigDecimal("100.00"))));
    }

    @Test
    void managerCanProgressOrderWithinOwnRestaurant() {
        authenticate("MANAGER");
        when(orders.updateOrderStatus(orderId, restaurantId, "ACCEPTED")).thenReturn(orderResponse("ACCEPTED", "UNPAID"));

        StaffOrderResponse response = controller.updateStatus(orderId, staff,
                new UpdateOrderStatusRequest("ACCEPTED"));

        assertEquals("ACCEPTED", response.status());
        verify(orders).updateOrderStatus(orderId, restaurantId, "ACCEPTED");
    }

    @Test
    void waiterCannotAcceptOrPrepareOrders() {
        authenticate("WAITER");

        ResponseStatusException error = assertThrows(ResponseStatusException.class,
                () -> controller.updateStatus(orderId, staff, new UpdateOrderStatusRequest("ACCEPTED")));

        assertEquals(HttpStatus.FORBIDDEN, error.getStatusCode());
        verifyNoInteractions(orders);
    }

    @Test
    void waiterCanMarkOrderServed() {
        authenticate("WAITER");
        when(orders.updateOrderStatus(orderId, restaurantId, "SERVED")).thenReturn(orderResponse("SERVED", "UNPAID"));

        StaffOrderResponse response = controller.updateStatus(orderId, staff,
                new UpdateOrderStatusRequest("SERVED"));

        assertEquals("SERVED", response.status());
        verify(orders).updateOrderStatus(orderId, restaurantId, "SERVED");
    }

    @Test
    void cashierCanConfirmPaymentOnlyThroughPaymentAction() {
        authenticate("CASHIER");
        when(orders.updatePaymentStatus(orderId, restaurantId, "PAID")).thenReturn(orderResponse("READY", "PAID"));

        StaffOrderResponse response = controller.confirmPayment(orderId, staff,
                new UpdatePaymentStatusRequest("PAID"));

        assertEquals("PAID", response.paymentStatus());
        verify(orders).updatePaymentStatus(orderId, restaurantId, "PAID");
    }

    @Test
    void staffResponseDoesNotContainCustomerPersonalInformation() {
        authenticate("MANAGER");
        when(orders.getOwnerOrders(restaurantId)).thenReturn(List.of(orderResponse()));

        List<StaffOrderResponse> response = controller.list(staff);

        assertEquals(1, response.size());
        assertEquals("T1", response.get(0).tableLabel());
        assertEquals("Tea", response.get(0).items().get(0).itemName());
        assertFalse(java.util.Arrays.stream(StaffOrderResponse.class.getRecordComponents())
                .anyMatch(component -> component.getName().toLowerCase().contains("customer")
                        || component.getName().toLowerCase().contains("phone")));
    }
}
