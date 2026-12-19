package com.smartdine.restaurants;

import com.smartdine.security.AuthUser;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.web.server.ResponseStatusException;

import java.util.Optional;
import java.util.UUID;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;

class RestaurantWifiSettingsControllerTest {
    private static final UUID RESTAURANT_ID = UUID.randomUUID();
    private RestaurantRepository repository;
    private RestaurantWifiSettingsController controller;
    private AuthUser owner;

    @BeforeEach
    void setUp() {
        repository = mock(RestaurantRepository.class);
        controller = new RestaurantWifiSettingsController(repository);
        owner = new AuthUser(UUID.randomUUID(), RESTAURANT_ID);
    }

    @Test
    void readsWifiSettingsOnlyForAuthenticatedOwnersRestaurant() {
        Restaurant restaurant = new Restaurant();
        restaurant.setWifiEnabled(true);
        restaurant.setWifiSsid("Cafe WiFi");
        restaurant.setWifiPassword("secret-pass");
        when(repository.findById(RESTAURANT_ID)).thenReturn(Optional.of(restaurant));

        var response = controller.getSettings(owner);

        assertTrue(response.getBody().enabled());
        assertEquals("Cafe WiFi", response.getBody().ssid());
        assertTrue(response.getBody().passwordConfigured());
        assertTrue(response.getHeaders().getCacheControl().contains("no-store"));
        verify(repository).findById(RESTAURANT_ID);
    }

    @Test
    void updatesAndTrimsWifiSettingsForOwnersRestaurant() {
        Restaurant restaurant = new Restaurant();
        when(repository.findById(RESTAURANT_ID)).thenReturn(Optional.of(restaurant));
        when(repository.save(restaurant)).thenReturn(restaurant);

        var response = controller.updateSettings(owner,
                new RestaurantWifiSettingsController.WifiSettingsRequest(
                        " Cafe WiFi ", " cafe-password ", true, false));

        assertTrue(response.getBody().enabled());
        assertEquals("Cafe WiFi", restaurant.getWifiSsid());
        assertEquals("cafe-password", restaurant.getWifiPassword());
        assertTrue(response.getBody().passwordConfigured());
        verify(repository).save(restaurant);
    }

    @Test
    void rejectsEnabledWifiWithoutNetworkName() {
        when(repository.findById(RESTAURANT_ID)).thenReturn(Optional.of(new Restaurant()));

        ResponseStatusException exception = assertThrows(ResponseStatusException.class,
                () -> controller.updateSettings(owner,
                        new RestaurantWifiSettingsController.WifiSettingsRequest(" ", "password", true, false)));

        assertEquals(400, exception.getStatusCode().value());
        verify(repository, never()).save(any());
    }

    @Test
    void allowsDisablingWifiAndPreservesSavedPasswordWhenFieldIsBlank() {
        Restaurant restaurant = new Restaurant();
        restaurant.setWifiEnabled(true);
        restaurant.setWifiSsid("Old WiFi");
        restaurant.setWifiPassword("old-password");
        when(repository.findById(RESTAURANT_ID)).thenReturn(Optional.of(restaurant));
        when(repository.save(restaurant)).thenReturn(restaurant);

        var response = controller.updateSettings(owner,
                new RestaurantWifiSettingsController.WifiSettingsRequest(" ", " ", false, false));

        assertFalse(response.getBody().enabled());
        assertNull(restaurant.getWifiSsid());
        assertEquals("old-password", restaurant.getWifiPassword());
        verify(repository).save(restaurant);
    }



    @Test
    void blankPasswordKeepsExistingCredentialWhenUpdatingEnabledWifi() {
        Restaurant restaurant = new Restaurant();
        restaurant.setWifiEnabled(true);
        restaurant.setWifiSsid("Old WiFi");
        restaurant.setWifiPassword("existing-secret");
        when(repository.findById(RESTAURANT_ID)).thenReturn(Optional.of(restaurant));
        when(repository.save(restaurant)).thenReturn(restaurant);

        var response = controller.updateSettings(owner,
                new RestaurantWifiSettingsController.WifiSettingsRequest(
                        "New Cafe WiFi", " ", true, false));

        assertEquals("New Cafe WiFi", restaurant.getWifiSsid());
        assertEquals("existing-secret", restaurant.getWifiPassword());
        assertTrue(response.getBody().passwordConfigured());
    }

    @Test
    void explicitlyClearsSavedWifiPasswordOnlyWhenRequested() {
        Restaurant restaurant = new Restaurant();
        restaurant.setWifiSsid("Cafe WiFi");
        restaurant.setWifiPassword("old-password");
        when(repository.findById(RESTAURANT_ID)).thenReturn(Optional.of(restaurant));
        when(repository.save(restaurant)).thenReturn(restaurant);

        var response = controller.updateSettings(owner,
                new RestaurantWifiSettingsController.WifiSettingsRequest(
                        "Cafe WiFi", null, true, true));

        assertNull(restaurant.getWifiPassword());
        assertFalse(response.getBody().passwordConfigured());
        assertTrue(response.getHeaders().getCacheControl().contains("no-store"));
    }

    @Test
    void returnsNotFoundWhenOwnersRestaurantDoesNotExist() {
        when(repository.findById(RESTAURANT_ID)).thenReturn(Optional.empty());

        ResponseStatusException exception = assertThrows(ResponseStatusException.class,
                () -> controller.getSettings(owner));

        assertEquals(404, exception.getStatusCode().value());
    }
}
