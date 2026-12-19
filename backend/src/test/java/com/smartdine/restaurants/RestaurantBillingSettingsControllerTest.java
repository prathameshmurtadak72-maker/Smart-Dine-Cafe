package com.smartdine.restaurants;

import com.smartdine.security.AuthUser;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.web.server.ResponseStatusException;

import java.math.BigDecimal;
import java.util.Optional;
import java.util.UUID;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;

class RestaurantBillingSettingsControllerTest {
    private static final UUID RESTAURANT_ID = UUID.randomUUID();
    private RestaurantRepository repository;
    private RestaurantBillingSettingsController controller;
    private AuthUser owner;

    @BeforeEach
    void setUp() {
        repository = mock(RestaurantRepository.class);
        controller = new RestaurantBillingSettingsController(repository);
        owner = new AuthUser(UUID.randomUUID(), RESTAURANT_ID);
    }

    @Test
    void readsBillingSettingsOnlyForAuthenticatedOwnersRestaurant() {
        Restaurant restaurant = new Restaurant();
        restaurant.setTaxEnabled(true);
        restaurant.setTaxRate(new BigDecimal("5.00"));
        restaurant.setUpiId("cafe@upi");
        restaurant.setUpiPayeeName("My Cafe");
        when(repository.findById(RESTAURANT_ID)).thenReturn(Optional.of(restaurant));

        var response = controller.getSettings(owner);

        assertTrue(response.taxEnabled());
        assertEquals(new BigDecimal("5.00"), response.taxRate());
        assertEquals("cafe@upi", response.upiId());
        verify(repository).findById(RESTAURANT_ID);
    }

    @Test
    void updatesAndNormalizesBillingSettingsForOwnersRestaurant() {
        Restaurant restaurant = new Restaurant();
        when(repository.findById(RESTAURANT_ID)).thenReturn(Optional.of(restaurant));
        when(repository.save(restaurant)).thenReturn(restaurant);

        var response = controller.updateSettings(owner,
                new RestaurantBillingSettingsController.BillingSettingsRequest(
                        true, new BigDecimal("5.00"), " cafe@upi ", " My Cafe "));

        assertTrue(response.taxEnabled());
        assertEquals(new BigDecimal("5.00"), response.taxRate());
        assertEquals("cafe@upi", restaurant.getUpiId());
        assertEquals("My Cafe", restaurant.getUpiPayeeName());
        verify(repository).save(restaurant);
    }

    @Test
    void rejectsEnabledTaxWithZeroRateWithoutSaving() {
        Restaurant restaurant = new Restaurant();
        when(repository.findById(RESTAURANT_ID)).thenReturn(Optional.of(restaurant));

        ResponseStatusException exception = assertThrows(ResponseStatusException.class,
                () -> controller.updateSettings(owner,
                        new RestaurantBillingSettingsController.BillingSettingsRequest(
                                true, BigDecimal.ZERO, null, null)));

        assertEquals(400, exception.getStatusCode().value());
        verify(repository, never()).save(any());
    }

    @Test
    void rejectsInvalidUpiIdWithoutSaving() {
        when(repository.findById(RESTAURANT_ID)).thenReturn(Optional.of(new Restaurant()));

        ResponseStatusException exception = assertThrows(ResponseStatusException.class,
                () -> controller.updateSettings(owner,
                        new RestaurantBillingSettingsController.BillingSettingsRequest(
                                false, BigDecimal.ZERO, "not-a-upi-id", "Cafe")));

        assertEquals(400, exception.getStatusCode().value());
        verify(repository, never()).save(any());
    }

    @Test
    void requiresPayeeNameWhenUpiIdIsConfigured() {
        when(repository.findById(RESTAURANT_ID)).thenReturn(Optional.of(new Restaurant()));

        ResponseStatusException exception = assertThrows(ResponseStatusException.class,
                () -> controller.updateSettings(owner,
                        new RestaurantBillingSettingsController.BillingSettingsRequest(
                                false, BigDecimal.ZERO, "cafe@upi", " ")));

        assertEquals(400, exception.getStatusCode().value());
        verify(repository, never()).save(any());
    }

    @Test
    void returnsNotFoundWhenOwnersRestaurantDoesNotExist() {
        when(repository.findById(RESTAURANT_ID)).thenReturn(Optional.empty());

        ResponseStatusException exception = assertThrows(ResponseStatusException.class,
                () -> controller.getSettings(owner));

        assertEquals(404, exception.getStatusCode().value());
    }
}
