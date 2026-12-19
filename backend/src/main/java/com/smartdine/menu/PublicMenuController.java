package com.smartdine.menu;

import com.smartdine.restaurants.Restaurant;
import com.smartdine.restaurants.RestaurantRepository;
import com.smartdine.tables.DiningTable;
import com.smartdine.tables.DiningTableRepository;

import org.springframework.http.HttpStatus;
import org.springframework.http.CacheControl;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.server.ResponseStatusException;

import java.math.BigDecimal;
import java.util.List;
import java.util.UUID;

@RestController
@RequestMapping("/api/v1/public/menu")
public class PublicMenuController {

    private final DiningTableRepository tableRepo;
    private final RestaurantRepository restaurantRepo;
    private final MenuCategoryRepository categoryRepo;
    private final MenuItemRepository itemRepo;

    public PublicMenuController(
            DiningTableRepository tableRepo,
            RestaurantRepository restaurantRepo,
            MenuCategoryRepository categoryRepo,
            MenuItemRepository itemRepo) {
        this.tableRepo = tableRepo;
        this.restaurantRepo = restaurantRepo;
        this.categoryRepo = categoryRepo;
        this.itemRepo = itemRepo;
    }

    @GetMapping("/{qrToken}")
    public PublicMenuResponse getMenu(@PathVariable String qrToken) {

        DiningTable table = tableRepo.findByQrToken(qrToken)
                .orElseThrow(() -> new ResponseStatusException(
                        HttpStatus.NOT_FOUND, "Invalid table QR code"));

        Restaurant restaurant = restaurantRepo.findById(table.getRestaurantId())
                .filter(Restaurant::isActive)
                .orElseThrow(() -> new ResponseStatusException(
                        HttpStatus.NOT_FOUND, "Restaurant is unavailable"));

        List<PublicCategory> categories = categoryRepo
                .findByRestaurantIdAndActiveTrueOrderByDisplayOrderAscNameAsc(
                        restaurant.getId())
                .stream()
                .map(category -> {

                    List<PublicMenuItem> items = itemRepo
                            .findByRestaurantIdAndCategoryIdAndAvailableTrueOrderByDisplayOrderAscNameAsc(
                                    restaurant.getId(), category.getId())
                            .stream()
                            .map(item -> new PublicMenuItem(
                                    item.getId(),
                                    item.getName(),
                                    item.getDescription(),
                                    item.getPrice(),
                                    item.getImageUrl(),
                                    item.isVeg()
                            ))
                            .toList();

                    return new PublicCategory(
                            category.getId(),
                            category.getName(),
                            category.getDescription(),
                            category.getImageUrl(),
                            items
                    );
                })
                .toList();

        return new PublicMenuResponse(
                restaurant.getId(),
                restaurant.getName(),
                table.getId(),
                table.getLabel(),
                table.getSeats(),
                restaurant.isWifiEnabled(),
                restaurant.isWifiEnabled() ? restaurant.getWifiSsid() : null,
                restaurant.isTaxEnabled(),
                restaurant.getTaxRate(),
                restaurant.getUpiId(),
                restaurant.getUpiPayeeName(),
                categories
        );
    }

    @GetMapping("/{qrToken}/wifi")
    public ResponseEntity<WifiPasswordResponse> getWifiPassword(@PathVariable String qrToken) {
        DiningTable table = tableRepo.findByQrToken(qrToken)
                .orElseThrow(() -> new ResponseStatusException(
                        HttpStatus.NOT_FOUND, "Invalid table QR code"));

        Restaurant restaurant = restaurantRepo.findById(table.getRestaurantId())
                .filter(Restaurant::isActive)
                .orElseThrow(() -> new ResponseStatusException(
                        HttpStatus.NOT_FOUND, "Restaurant is unavailable"));

        if (!restaurant.isWifiEnabled()
                || restaurant.getWifiSsid() == null
                || restaurant.getWifiSsid().isBlank()
                || restaurant.getWifiPassword() == null
                || restaurant.getWifiPassword().isBlank()) {
            throw new ResponseStatusException(
                    HttpStatus.NOT_FOUND, "Guest Wi-Fi details are not available.");
        }

        return ResponseEntity.ok()
                .cacheControl(CacheControl.noStore())
                .body(new WifiPasswordResponse(restaurant.getWifiSsid(), restaurant.getWifiPassword()));
    }

    public record WifiPasswordResponse(String ssid, String password) {}

    public record PublicMenuResponse(
            UUID restaurantId,
            String restaurantName,
            UUID tableId,
            String tableLabel,
            int seats,
            boolean wifiEnabled,
            String wifiSsid,
            boolean taxEnabled,
            BigDecimal taxRate,
            String upiId,
            String upiPayeeName,
            List<PublicCategory> categories
    ) {}

    public record PublicCategory(
            UUID id,
            String name,
            String description,
            String imageUrl,
            List<PublicMenuItem> items
    ) {}

    public record PublicMenuItem(
            UUID id,
            String name,
            String description,
            BigDecimal price,
            String imageUrl,
            boolean veg
    ) {}
}
