package com.smartdine.orders;

import com.smartdine.menu.MenuCategory;
import com.smartdine.menu.MenuCategoryRepository;
import com.smartdine.menu.MenuItem;
import com.smartdine.menu.MenuItemRepository;
import com.smartdine.restaurants.Restaurant;
import com.smartdine.restaurants.RestaurantRepository;
import com.smartdine.tables.DiningTable;
import com.smartdine.tables.DiningTableRepository;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.condition.EnabledIfEnvironmentVariable;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.springframework.web.server.ResponseStatusException;

import java.math.BigDecimal;
import java.util.List;
import java.util.UUID;

import static org.junit.jupiter.api.Assertions.*;

@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.MOCK)
@EnabledIfEnvironmentVariable(named = "RUN_DB_MIGRATION_TESTS", matches = "true")
class OrderServicePostgresIntegrationTest {
    @DynamicPropertySource
    static void databaseProperties(DynamicPropertyRegistry registry) {
        registry.add("spring.datasource.url", () -> System.getenv("APP_TEST_DB_URL"));
        registry.add("spring.datasource.username", () -> System.getenv("TEST_DB_USERNAME"));
        registry.add("spring.datasource.password", () -> System.getenv("TEST_DB_PASSWORD"));
        registry.add("app.jwt-secret", () -> "integration-test-secret-key-with-more-than-32-bytes");
        registry.add("app.frontend-url", () -> "http://localhost:5177");
    }

    @Autowired private OrderService orderService;
    @Autowired private RestaurantRepository restaurants;
    @Autowired private MenuCategoryRepository categories;
    @Autowired private MenuItemRepository menuItems;
    @Autowired private DiningTableRepository tables;
    @Autowired private OrderRepository orders;

    @Test
    void persistsCustomerOrderCalculatesTaxAndEnforcesRestaurantIsolation() {
        UUID suffix = UUID.randomUUID();
        Restaurant restaurant = new Restaurant();
        restaurant.setName("Postgres Integration Cafe");
        restaurant.setSlug("postgres-integration-" + suffix.toString().substring(0, 8));
        restaurant.setActive(true);
        // Verify that new orders receive the fixed 5% GST even if legacy settings were disabled.
        restaurant.setTaxEnabled(false);
        restaurant.setTaxRate(BigDecimal.ZERO);
        restaurants.saveAndFlush(restaurant);

        MenuCategory category = new MenuCategory();
        category.setRestaurantId(restaurant.getId());
        category.setName("Integration Food");
        category.setActive(true);
        categories.saveAndFlush(category);

        MenuItem menuItem = new MenuItem();
        menuItem.setRestaurantId(restaurant.getId());
        menuItem.setCategoryId(category.getId());
        menuItem.setName("Test Sandwich");
        menuItem.setPrice(new BigDecimal("100.00"));
        menuItem.setAvailable(true);
        menuItems.saveAndFlush(menuItem);

        DiningTable table = new DiningTable();
        table.setRestaurantId(restaurant.getId());
        table.setLabel("TEST-1");
        table.setSeats(4);
        tables.saveAndFlush(table);

        CreateOrderRequest request = new CreateOrderRequest(
                table.getQrToken(),
                List.of(new CreateOrderRequest.OrderLineRequest(menuItem.getId(), 2)),
                "No onions",
                "Integration Customer",
                "9876543210",
                UUID.randomUUID(),
                "CASH"
        );

        OrderResponse created = orderService.createOrder(request);

        assertNotNull(created.id());
        assertEquals("PLACED", created.status());
        assertEquals(new BigDecimal("200.00"), created.subtotal());
        assertEquals(new BigDecimal("10.00"), created.taxAmount());
        assertEquals(new BigDecimal("210.00"), created.totalAmount());
        assertEquals(1, created.items().size());
        assertEquals("Test Sandwich", created.items().get(0).itemName());

        OrderResponse accepted = orderService.updateOrderStatus(
                created.id(), restaurant.getId(), "ACCEPTED");
        assertEquals("ACCEPTED", accepted.status());

        OrderResponse paid = orderService.updatePaymentStatus(
                created.id(), restaurant.getId(), "PAID");
        assertEquals("PAID", paid.paymentStatus());

        Order persisted = orders.findByIdAndRestaurantId(created.id(), restaurant.getId()).orElseThrow();
        assertEquals("PAID", persisted.getPaymentStatus());
        assertEquals("ACCEPTED", persisted.getStatus());
        assertEquals(restaurant.getId(), persisted.getRestaurantId());

        ResponseStatusException crossTenant = assertThrows(ResponseStatusException.class,
                () -> orderService.getOwnerOrder(created.id(), UUID.randomUUID()));
        assertEquals(404, crossTenant.getStatusCode().value());
    }
}
