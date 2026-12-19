package com.smartdine.restaurants;

import com.smartdine.security.AuthUser;
import jakarta.validation.Valid;
import jakarta.validation.constraints.Size;
import org.springframework.http.HttpStatus;
import org.springframework.http.CacheControl;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.server.ResponseStatusException;

import java.util.UUID;

@RestController
@RequestMapping("/api/v1/owner/settings/wifi")
public class RestaurantWifiSettingsController {

    private final RestaurantRepository restaurants;

    public RestaurantWifiSettingsController(RestaurantRepository restaurants) {
        this.restaurants = restaurants;
    }

    @GetMapping
    public ResponseEntity<WifiSettingsResponse> getSettings(@AuthenticationPrincipal AuthUser user) {
        Restaurant restaurant = findRestaurant(user.restaurantId());
        return ResponseEntity.ok().cacheControl(CacheControl.noStore()).body(toResponse(restaurant));
    }

    @PutMapping
    public ResponseEntity<WifiSettingsResponse> updateSettings(
            @AuthenticationPrincipal AuthUser user,
            @Valid @RequestBody WifiSettingsRequest request) {
        Restaurant restaurant = findRestaurant(user.restaurantId());

        String ssid = request.ssid() == null ? "" : request.ssid().trim();
        String password = request.password() == null ? "" : request.password().trim();

        if (request.enabled() && ssid.isBlank()) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST,
                    "Wi-Fi network name (SSID) is required when Wi-Fi is enabled.");
        }

        restaurant.setWifiEnabled(request.enabled());
        restaurant.setWifiSsid(ssid.isBlank() ? null : ssid);
        if (request.clearPassword()) {
            restaurant.setWifiPassword(null);
        } else if (!password.isBlank()) {
            restaurant.setWifiPassword(password);
        }

        return ResponseEntity.ok().cacheControl(CacheControl.noStore()).body(toResponse(restaurants.save(restaurant)));
    }

    private Restaurant findRestaurant(UUID restaurantId) {
        if (restaurantId == null) {
            throw new ResponseStatusException(HttpStatus.UNAUTHORIZED, "Owner restaurant is unavailable.");
        }
        return restaurants.findById(restaurantId)
                .orElseThrow(() -> new ResponseStatusException(
                        HttpStatus.NOT_FOUND, "Restaurant not found."));
    }

    private WifiSettingsResponse toResponse(Restaurant restaurant) {
        return new WifiSettingsResponse(
                restaurant.isWifiEnabled(),
                restaurant.getWifiSsid(),
                restaurant.getWifiPassword() != null && !restaurant.getWifiPassword().isBlank()
        );
    }

    public record WifiSettingsRequest(
            @Size(max = 80) String ssid,
            @Size(max = 128) String password,
            boolean enabled,
            boolean clearPassword
    ) {}

    public record WifiSettingsResponse(
            boolean enabled,
            String ssid,
            boolean passwordConfigured
    ) {}
}
