package com.smartdine.security;

import com.smartdine.orders.KitchenController;
import com.smartdine.orders.OwnerOrderController;
import com.smartdine.orders.OrderService;
import com.smartdine.orders.OrderResponse;
import com.smartdine.orders.StaffOrderController;
import com.smartdine.users.Role;
import com.smartdine.users.StaffController;
import org.springframework.security.crypto.password.PasswordEncoder;
import com.smartdine.users.UserRepository;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.WebMvcTest;
import org.springframework.boot.test.mock.mockito.MockBean;
import org.springframework.context.annotation.Import;
import org.springframework.http.MediaType;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.request.RequestPostProcessor;

import java.util.List;
import java.math.BigDecimal;
import java.time.OffsetDateTime;
import java.util.UUID;

import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.when;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.authentication;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;
import static org.mockito.ArgumentMatchers.eq;

@WebMvcTest(controllers = {StaffOrderController.class, KitchenController.class, OwnerOrderController.class, StaffController.class})
@Import(SecurityConfig.class)
class StaffRoleAuthorizationTest {
    @Autowired
    private MockMvc mvc;

    @MockBean
    private OrderService orders;

    @MockBean
    private JwtService jwt;

    @MockBean
    private UserRepository users;

    @MockBean
    private PasswordEncoder passwords;

    private UUID restaurantId;

    @BeforeEach
    void setUp() {
        restaurantId = UUID.randomUUID();
        when(orders.getOwnerOrders(any(UUID.class))).thenReturn(List.of());
    }

    private OrderResponse orderResponse(UUID orderId, String status, String paymentStatus) {
        return new OrderResponse(orderId, 1L, UUID.randomUUID(), "T1", status,
                new BigDecimal("100.00"), BigDecimal.ZERO, BigDecimal.ZERO, new BigDecimal("100.00"),
                null, null, null, "CASH", paymentStatus, OffsetDateTime.now(), List.of());
    }

    private RequestPostProcessor asRole(Role role) {
        var principal = new AuthUser(UUID.randomUUID(), restaurantId);
        var authentication = new UsernamePasswordAuthenticationToken(
                principal, null, List.of(new SimpleGrantedAuthority("ROLE_" + role.name())));
        return authentication(authentication);
    }


    @Test
    void restaurantOwnerCanAccessStaffAdministration() throws Exception {
        mvc.perform(get("/api/v1/owner/staff").with(asRole(Role.RESTAURANT_OWNER)))
                .andExpect(status().isOk())
                .andExpect(content().json("[]"));
    }

    @Test
    void kitchenStaffCannotAccessOwnerStaffAdministration() throws Exception {
        mvc.perform(get("/api/v1/owner/staff").with(asRole(Role.KITCHEN)))
                .andExpect(status().isForbidden());
    }

    @Test
    void ownerCanAccessOwnerOrderApi() throws Exception {
        mvc.perform(get("/api/v1/owner/orders").with(asRole(Role.RESTAURANT_OWNER)))
                .andExpect(status().isOk())
                .andExpect(content().json("[]"));
    }

    @Test
    void managerCannotAccessOwnerOrderApi() throws Exception {
        mvc.perform(get("/api/v1/owner/orders").with(asRole(Role.MANAGER)))
                .andExpect(status().isForbidden());
    }

    @Test
    void managerCanReadTenantScopedStaffOrders() throws Exception {
        mvc.perform(get("/api/v1/staff/orders").with(asRole(Role.MANAGER)))
                .andExpect(status().isOk())
                .andExpect(content().json("[]"));
    }

    @Test
    void kitchenRoleCannotAccessManagerWaiterCashierApi() throws Exception {
        mvc.perform(get("/api/v1/staff/orders").with(asRole(Role.KITCHEN)))
                .andExpect(status().isForbidden());
    }

    @Test
    void kitchenRoleCanAccessKitchenApi() throws Exception {
        mvc.perform(get("/api/v1/kitchen/orders").with(asRole(Role.KITCHEN)))
                .andExpect(status().isOk())
                .andExpect(content().json("[]"));
    }

    @Test
    void waiterCannotAccessKitchenApi() throws Exception {
        mvc.perform(get("/api/v1/kitchen/orders").with(asRole(Role.WAITER)))
                .andExpect(status().isForbidden());
    }

    @Test
    void managerCanAcceptAnOrder() throws Exception {
        UUID orderId = UUID.randomUUID();
        when(orders.updateOrderStatus(eq(orderId), eq(restaurantId), eq("ACCEPTED")))
                .thenReturn(orderResponse(orderId, "ACCEPTED", "UNPAID"));

        mvc.perform(put("/api/v1/staff/orders/{id}/status", orderId)
                        .with(asRole(Role.MANAGER))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"status\":\"ACCEPTED\"}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("ACCEPTED"));
    }

    @Test
    void kitchenCanMarkAnOrderReady() throws Exception {
        UUID orderId = UUID.randomUUID();
        when(orders.updateOrderStatus(eq(orderId), eq(restaurantId), eq("READY")))
                .thenReturn(orderResponse(orderId, "READY", "UNPAID"));

        mvc.perform(put("/api/v1/kitchen/orders/{id}/status", orderId)
                        .with(asRole(Role.KITCHEN))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"status\":\"READY\"}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("READY"));
    }

    @Test
    void waiterCanMarkReadyOrderServed() throws Exception {
        UUID orderId = UUID.randomUUID();
        when(orders.updateOrderStatus(eq(orderId), eq(restaurantId), eq("SERVED")))
                .thenReturn(orderResponse(orderId, "SERVED", "UNPAID"));

        mvc.perform(put("/api/v1/staff/orders/{id}/status", orderId)
                        .with(asRole(Role.WAITER))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"status\":\"SERVED\"}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("SERVED"));
    }

    @Test
    void managerCannotConfirmPayments() throws Exception {
        mvc.perform(put("/api/v1/staff/orders/{id}/payment-status", UUID.randomUUID())
                        .with(asRole(Role.MANAGER))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"status\":\"PAID\"}"))
                .andExpect(status().isForbidden());
    }

    @Test
    void cashierCanConfirmPaymentForStaffOrder() throws Exception {
        UUID orderId = UUID.randomUUID();
        OrderResponse paid = new OrderResponse(orderId, 1L, UUID.randomUUID(), "T1", "READY",
                new BigDecimal("100.00"), BigDecimal.ZERO, BigDecimal.ZERO, new BigDecimal("100.00"),
                null, null, null, "CASH", "PAID", OffsetDateTime.now(), List.of());
        when(orders.updatePaymentStatus(eq(orderId), eq(restaurantId), eq("PAID"))).thenReturn(paid);

        mvc.perform(put("/api/v1/staff/orders/{id}/payment-status", orderId)
                        .with(asRole(Role.CASHIER))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"status\":\"PAID\"}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.paymentStatus").value("PAID"));
    }

    @Test
    void cashierCannotChangeOrderPreparationStatus() throws Exception {
        mvc.perform(put("/api/v1/staff/orders/{id}/status", UUID.randomUUID())
                        .with(asRole(Role.CASHIER))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"status\":\"SERVED\"}"))
                .andExpect(status().isForbidden());
    }

    @Test
    void waiterCannotAdvanceAnOrderToAccepted() throws Exception {
        mvc.perform(put("/api/v1/staff/orders/{id}/status", UUID.randomUUID())
                        .with(asRole(Role.WAITER))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"status\":\"ACCEPTED\"}"))
                .andExpect(status().isForbidden());
    }
}
