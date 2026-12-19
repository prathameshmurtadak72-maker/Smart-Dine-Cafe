package com.smartdine.menu;

import com.smartdine.security.AuthUser;
import jakarta.validation.Valid;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.server.ResponseStatusException;

import java.util.List;
import java.util.UUID;

@RestController
@RequestMapping("/api/v1/owner/menu")
public class MenuController {

    private final MenuCategoryRepository categoryRepo;
    private final MenuItemRepository itemRepo;

    public MenuController(
            MenuCategoryRepository categoryRepo,
            MenuItemRepository itemRepo) {
        this.categoryRepo = categoryRepo;
        this.itemRepo = itemRepo;
    }

    // CATEGORY APIs

    @GetMapping("/categories")
    public List<MenuCategory> getCategories(
            @AuthenticationPrincipal AuthUser user) {
        return categoryRepo
                .findByRestaurantIdOrderByDisplayOrderAscNameAsc(
                        user.restaurantId());
    }

    @PostMapping("/categories")
    @ResponseStatus(HttpStatus.CREATED)
    public MenuCategory createCategory(
            @AuthenticationPrincipal AuthUser user,
            @Valid @RequestBody CategoryRequest request) {

        MenuCategory category = new MenuCategory();
        category.setRestaurantId(user.restaurantId());
        category.setName(request.name().trim());
        category.setDescription(request.description());
        category.setImageUrl(request.imageUrl());
        category.setDisplayOrder(request.displayOrder());

        if (request.active() != null) {
            category.setActive(request.active());
        }

        return categoryRepo.save(category);
    }

    @PutMapping("/categories/{id}")
    public MenuCategory updateCategory(
            @PathVariable UUID id,
            @AuthenticationPrincipal AuthUser user,
            @Valid @RequestBody CategoryRequest request) {

        MenuCategory category = categoryRepo
                .findByIdAndRestaurantId(id, user.restaurantId())
                .orElseThrow(() -> new ResponseStatusException(
                        HttpStatus.NOT_FOUND, "Category not found"));

        category.setName(request.name().trim());
        category.setDescription(request.description());
        category.setImageUrl(request.imageUrl());
        category.setDisplayOrder(request.displayOrder());

        if (request.active() != null) {
            category.setActive(request.active());
        }

        return categoryRepo.save(category);
    }

    @DeleteMapping("/categories/{id}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void deleteCategory(
            @PathVariable UUID id,
            @AuthenticationPrincipal AuthUser user) {

        MenuCategory category = categoryRepo
                .findByIdAndRestaurantId(id, user.restaurantId())
                .orElseThrow(() -> new ResponseStatusException(
                        HttpStatus.NOT_FOUND, "Category not found"));

        categoryRepo.delete(category);
    }

    // MENU ITEM APIs

    @GetMapping("/items")
    public List<MenuItem> getItems(
            @AuthenticationPrincipal AuthUser user) {
        return itemRepo.findByRestaurantIdOrderByDisplayOrderAscNameAsc(
                user.restaurantId());
    }

    @PostMapping("/items")
    @ResponseStatus(HttpStatus.CREATED)
    public MenuItem createItem(
            @AuthenticationPrincipal AuthUser user,
            @Valid @RequestBody MenuItemRequest request) {

        validateCategory(request.categoryId(), user.restaurantId());

        MenuItem item = new MenuItem();
        item.setRestaurantId(user.restaurantId());
        applyItemRequest(item, request);

        return itemRepo.save(item);
    }

    @PutMapping("/items/{id}")
    public MenuItem updateItem(
            @PathVariable UUID id,
            @AuthenticationPrincipal AuthUser user,
            @Valid @RequestBody MenuItemRequest request) {

        MenuItem item = itemRepo
                .findByIdAndRestaurantId(id, user.restaurantId())
                .orElseThrow(() -> new ResponseStatusException(
                        HttpStatus.NOT_FOUND, "Menu item not found"));

        validateCategory(request.categoryId(), user.restaurantId());
        applyItemRequest(item, request);

        return itemRepo.save(item);
    }

    @DeleteMapping("/items/{id}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void deleteItem(
            @PathVariable UUID id,
            @AuthenticationPrincipal AuthUser user) {

        MenuItem item = itemRepo
                .findByIdAndRestaurantId(id, user.restaurantId())
                .orElseThrow(() -> new ResponseStatusException(
                        HttpStatus.NOT_FOUND, "Menu item not found"));

        itemRepo.delete(item);
    }

    private void validateCategory(UUID categoryId, UUID restaurantId) {
        categoryRepo.findByIdAndRestaurantId(categoryId, restaurantId)
                .orElseThrow(() -> new ResponseStatusException(
                        HttpStatus.BAD_REQUEST,
                        "Invalid category for this restaurant"));
    }

    private void applyItemRequest(
            MenuItem item,
            MenuItemRequest request) {

        item.setCategoryId(request.categoryId());
        item.setName(request.name().trim());
        item.setDescription(request.description());
        item.setPrice(request.price());
        item.setImageUrl(request.imageUrl());
        item.setDisplayOrder(request.displayOrder());

        if (request.veg() != null) {
            item.setVeg(request.veg());
        }

        if (request.available() != null) {
            item.setAvailable(request.available());
        }
    }
}
