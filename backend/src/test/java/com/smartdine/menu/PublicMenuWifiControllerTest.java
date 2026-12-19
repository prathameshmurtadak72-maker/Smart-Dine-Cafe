package com.smartdine.menu;

import com.smartdine.restaurants.Restaurant;
import com.smartdine.restaurants.RestaurantRepository;
import com.smartdine.tables.DiningTable;
import com.smartdine.tables.DiningTableRepository;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.web.server.ResponseStatusException;

import java.util.Optional;
import java.util.UUID;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;

class PublicMenuWifiControllerTest {
    private DiningTableRepository tableRepository;
    private RestaurantRepository restaurantRepository;
    private PublicMenuController controller;
    private DiningTable table;
    private Restaurant restaurant;

    @BeforeEach
    void setUp() {
        tableRepository = mock(DiningTableRepository.class);
        restaurantRepository = mock(RestaurantRepository.class);
        controller = new PublicMenuController(
                tableRepository,
                restaurantRepository,
                mock(MenuCategoryRepository.class),
                mock(MenuItemRepository.class));

        table = new DiningTable();
        table.setRestaurantId(UUID.randomUUID());
        table.setQrToken("valid-table-qr");

        restaurant = new Restaurant();
        restaurant.setActive(true);
        restaurant.setWifiEnabled(true);
        restaurant.setWifiSsid("Cafe Guest");
        restaurant.setWifiPassword("guest-secret");

        when(tableRepository.findByQrToken("valid-table-qr")).thenReturn(Optional.of(table));
        when(restaurantRepository.findById(table.getRestaurantId())).thenReturn(Optional.of(restaurant));
    }

    @Test
    void revealsPasswordOnlyAfterExplicitWifiEndpointRequest() {
        var response = controller.getWifiPassword("valid-table-qr");

        assertEquals("Cafe Guest", response.getBody().ssid());
        assertEquals("guest-secret", response.getBody().password());
        assertTrue(response.getHeaders().getCacheControl().contains("no-store"));
    }

    @Test
    void rejectsPasswordWhenOwnerHasDisabledWifi() {
        restaurant.setWifiEnabled(false);

        ResponseStatusException exception = assertThrows(
                ResponseStatusException.class,
                () -> controller.getWifiPassword("valid-table-qr"));

        assertEquals(404, exception.getStatusCode().value());
    }

    @Test
    void rejectsPasswordWhenOwnerHasNotConfiguredIt() {
        restaurant.setWifiPassword(" ");

        ResponseStatusException exception = assertThrows(
                ResponseStatusException.class,
                () -> controller.getWifiPassword("valid-table-qr"));

        assertEquals(404, exception.getStatusCode().value());
    }

    @Test
    void rejectsInvalidTableQrToken() {
        when(tableRepository.findByQrToken("invalid")).thenReturn(Optional.empty());

        ResponseStatusException exception = assertThrows(
                ResponseStatusException.class,
                () -> controller.getWifiPassword("invalid"));

        assertEquals(404, exception.getStatusCode().value());
    }
}
