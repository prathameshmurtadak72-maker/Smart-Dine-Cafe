package com.smartdine.security;

import com.smartdine.menu.MenuCategoryRepository;
import com.smartdine.menu.MenuController;
import com.smartdine.menu.MenuItemRepository;
import com.smartdine.qr.QrCodeService;
import com.smartdine.restaurants.Restaurant;
import com.smartdine.restaurants.RestaurantBillingSettingsController;
import com.smartdine.restaurants.RestaurantRepository;
import com.smartdine.restaurants.RestaurantWifiSettingsController;
import com.smartdine.tables.DiningTableRepository;
import com.smartdine.tables.TableController;
import com.smartdine.users.Role;
import com.smartdine.users.UserRepository;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.WebMvcTest;
import org.springframework.boot.test.mock.mockito.MockBean;
import org.springframework.context.annotation.Import;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.request.RequestPostProcessor;

import java.util.List;
import java.util.UUID;
import java.util.Optional;

import static org.mockito.Mockito.when;

import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.authentication;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@WebMvcTest(controllers = {
        MenuController.class,
        TableController.class,
        RestaurantBillingSettingsController.class,
        RestaurantWifiSettingsController.class
})
@Import(SecurityConfig.class)
class OwnerRouteAuthorizationTest {
    private static final UUID RESTAURANT_ID = UUID.randomUUID();
    @Autowired
    private MockMvc mvc;

    @MockBean private MenuCategoryRepository categories;
    @MockBean private MenuItemRepository items;
    @MockBean private DiningTableRepository tables;
    @MockBean private QrCodeService qrCodes;
    @MockBean private RestaurantRepository restaurants;
    @MockBean private JwtService jwt;
    @MockBean private UserRepository users;
    @MockBean private PasswordEncoder passwords;

    @BeforeEach
    void setUp() {
        when(restaurants.findById(RESTAURANT_ID)).thenReturn(Optional.of(new Restaurant()));
    }

    private RequestPostProcessor asRole(Role role) {
        var principal = new AuthUser(UUID.randomUUID(), RESTAURANT_ID);
        var auth = new UsernamePasswordAuthenticationToken(
                principal, null,
                List.of(new SimpleGrantedAuthority("ROLE_" + role.name())));
        return authentication(auth);
    }

    private List<String> ownerRoutes() {
        return List.of(
                "/api/v1/owner/menu/categories",
                "/api/v1/owner/menu/items",
                "/api/v1/owner/tables",
                "/api/v1/owner/settings/billing",
                "/api/v1/owner/settings/wifi"
        );
    }

    @Test
    void restaurantOwnerCanAccessOwnerMenuTableAndSettingsRoutes() throws Exception {
        for (String route : ownerRoutes()) {
            mvc.perform(get(route).with(asRole(Role.RESTAURANT_OWNER)))
                    .andExpect(status().isOk());
        }
    }

    @Test
    void nonOwnerStaffRolesCannotAccessAnyOwnerMenuTableOrSettingsRoute() throws Exception {
        for (Role role : List.of(Role.MANAGER, Role.KITCHEN, Role.WAITER, Role.CASHIER)) {
            for (String route : ownerRoutes()) {
                mvc.perform(get(route).with(asRole(role)))
                        .andExpect(status().isForbidden());
            }
        }
    }

    @Test
    void superAdminDoesNotBypassRestaurantOwnerRouteBoundary() throws Exception {
        for (String route : ownerRoutes()) {
            mvc.perform(get(route).with(asRole(Role.SUPER_ADMIN)))
                    .andExpect(status().isForbidden());
        }
    }
}
