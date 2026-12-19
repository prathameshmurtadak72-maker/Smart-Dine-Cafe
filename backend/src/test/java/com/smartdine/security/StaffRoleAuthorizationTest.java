package com.smartdine.security;

import com.smartdine.orders.KitchenController;
import com.smartdine.orders.OwnerOrderController;
import com.smartdine.orders.OrderService;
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
import java.util.UUID;

import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.when;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.authentication;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

@WebMvcTest(controllers = {StaffOrderController.class, KitchenController.class, StaffController.class})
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
    void managerCannotConfirmPayments() throws Exception {
        mvc.perform(put("/api/v1/staff/orders/{id}/payment-status", UUID.randomUUID())
                        .with(asRole(Role.MANAGER))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"status\":\"PAID\"}"))
                .andExpect(status().isForbidden());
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
