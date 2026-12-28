package com.smartdine.restaurants;

import com.smartdine.security.AuthUser;
import org.springframework.http.CacheControl;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.server.ResponseStatusException;
import org.springframework.http.HttpStatus;

@RestController
@RequestMapping("/api/v1/restaurant/branding")
public class RestaurantBrandingController {
    private final RestaurantRepository restaurants;

    public RestaurantBrandingController(RestaurantRepository restaurants) {
        this.restaurants = restaurants;
    }

    @GetMapping
    public ResponseEntity<BrandingResponse> getBranding(@AuthenticationPrincipal AuthUser user) {
        if (user == null || user.restaurantId() == null) {
            throw new ResponseStatusException(HttpStatus.UNAUTHORIZED, "Restaurant session is unavailable.");
        }
        Restaurant restaurant = restaurants.findById(user.restaurantId())
                .filter(Restaurant::isActive)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Restaurant not found."));
        return ResponseEntity.ok()
                .cacheControl(CacheControl.noStore())
                .body(new BrandingResponse(restaurant.getName()));
    }

    public record BrandingResponse(String restaurantName) {}
}
