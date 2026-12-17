package com.smartdine.restaurants;

import com.smartdine.security.AuthUser;
import jakarta.validation.Valid;
import jakarta.validation.constraints.DecimalMax;
import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.server.ResponseStatusException;

import java.math.BigDecimal;
import java.util.UUID;

@RestController
@RequestMapping("/api/v1/owner/settings/billing")
public class RestaurantBillingSettingsController {
    private final RestaurantRepository restaurants;

    public RestaurantBillingSettingsController(RestaurantRepository restaurants) {
        this.restaurants = restaurants;
    }

    @GetMapping
    public BillingSettingsResponse getSettings(@AuthenticationPrincipal AuthUser user) {
        return toResponse(findRestaurant(user.restaurantId()));
    }

    @PutMapping
    public BillingSettingsResponse updateSettings(
            @AuthenticationPrincipal AuthUser user,
            @Valid @RequestBody BillingSettingsRequest request) {
        Restaurant restaurant = findRestaurant(user.restaurantId());
        BigDecimal rate = request.taxRate() == null ? BigDecimal.ZERO : request.taxRate();
        if (request.taxEnabled() && rate.compareTo(BigDecimal.ZERO) <= 0) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST,
                    "Enter the tax percentage provided by your accountant.");
        }
        String upiId = request.upiId() == null ? "" : request.upiId().trim();
        String payee = request.upiPayeeName() == null ? "" : request.upiPayeeName().trim();
        if (!upiId.isBlank() && !upiId.matches("^[A-Za-z0-9._-]{2,}@[A-Za-z0-9.-]{2,}$")) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Enter a valid UPI ID.");
        }
        if (!upiId.isBlank() && payee.isBlank()) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "UPI payee name is required.");
        }
        restaurant.setTaxEnabled(request.taxEnabled());
        restaurant.setTaxRate(request.taxEnabled() ? rate : BigDecimal.ZERO);
        restaurant.setUpiId(upiId.isBlank() ? null : upiId);
        restaurant.setUpiPayeeName(payee.isBlank() ? null : payee);
        return toResponse(restaurants.save(restaurant));
    }

    private Restaurant findRestaurant(UUID id) {
        if (id == null) throw new ResponseStatusException(HttpStatus.UNAUTHORIZED, "Owner restaurant is unavailable.");
        return restaurants.findById(id).orElseThrow(() ->
                new ResponseStatusException(HttpStatus.NOT_FOUND, "Restaurant not found."));
    }

    private BillingSettingsResponse toResponse(Restaurant r) {
        return new BillingSettingsResponse(r.isTaxEnabled(), r.getTaxRate(),
                r.getUpiId(), r.getUpiPayeeName());
    }

    public record BillingSettingsRequest(
            boolean taxEnabled,
            @DecimalMin("0.00") @DecimalMax("100.00") BigDecimal taxRate,
            @Size(max = 120) String upiId,
            @Size(max = 100) String upiPayeeName) {}

    public record BillingSettingsResponse(
            boolean taxEnabled, BigDecimal taxRate, String upiId, String upiPayeeName) {}
}
