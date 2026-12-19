package com.smartdine.menu;

import com.smartdine.security.AuthUser;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.web.server.ResponseStatusException;

import java.math.BigDecimal;
import java.util.Optional;
import java.util.UUID;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.*;

class MenuControllerTenantIsolationTest {

    private static final UUID RESTAURANT_ID = UUID.randomUUID();
    private static final UUID OTHER_RESTAURANT_ID = UUID.randomUUID();
    private static final UUID CATEGORY_ID = UUID.randomUUID();
    private static final UUID ITEM_ID = UUID.randomUUID();

    private MenuCategoryRepository categories;
    private MenuItemRepository items;
    private MenuController controller;
    private final AuthUser owner = new AuthUser(UUID.randomUUID(), RESTAURANT_ID);

    @BeforeEach
    void setUp() {
        categories = mock(MenuCategoryRepository.class);
        items = mock(MenuItemRepository.class);
        controller = new MenuController(categories, items);
    }

    @Test
    void createsCategoryInsideAuthenticatedOwnersRestaurant() {
        when(categories.save(any(MenuCategory.class)))
                .thenAnswer(invocation -> invocation.getArgument(0));

        MenuCategory result = controller.createCategory(
                owner, new CategoryRequest("  Drinks  ", "Cold and hot drinks", null, 2, true));

        assertEquals(RESTAURANT_ID, result.getRestaurantId());
        assertEquals("Drinks", result.getName());
        verify(categories).save(any(MenuCategory.class));
    }

    @Test
    void cannotUpdateCategoryOwnedByAnotherRestaurant() {
        when(categories.findByIdAndRestaurantId(CATEGORY_ID, RESTAURANT_ID))
                .thenReturn(Optional.empty());

        ResponseStatusException exception = assertThrows(
                ResponseStatusException.class,
                () -> controller.updateCategory(CATEGORY_ID, owner,
                        new CategoryRequest("Changed", null, null, 0, true)));

        assertEquals(404, exception.getStatusCode().value());
        verify(categories, never()).save(any(MenuCategory.class));
    }

    @Test
    void cannotDeleteCategoryOwnedByAnotherRestaurant() {
        when(categories.findByIdAndRestaurantId(CATEGORY_ID, RESTAURANT_ID))
                .thenReturn(Optional.empty());

        ResponseStatusException exception = assertThrows(
                ResponseStatusException.class,
                () -> controller.deleteCategory(CATEGORY_ID, owner));

        assertEquals(404, exception.getStatusCode().value());
        verify(categories, never()).delete(any(MenuCategory.class));
    }

    @Test
    void cannotUpdateMenuItemOwnedByAnotherRestaurant() {
        when(items.findByIdAndRestaurantId(ITEM_ID, RESTAURANT_ID))
                .thenReturn(Optional.empty());

        MenuItemRequest request = new MenuItemRequest(
                CATEGORY_ID, "Coffee", "Hot coffee", new BigDecimal("80.00"),
                null, true, true, 0);

        ResponseStatusException exception = assertThrows(
                ResponseStatusException.class,
                () -> controller.updateItem(ITEM_ID, owner, request));

        assertEquals(404, exception.getStatusCode().value());
        verify(items, never()).save(any(MenuItem.class));
    }

    @Test
    void cannotDeleteMenuItemOwnedByAnotherRestaurant() {
        when(items.findByIdAndRestaurantId(ITEM_ID, RESTAURANT_ID))
                .thenReturn(Optional.empty());

        ResponseStatusException exception = assertThrows(
                ResponseStatusException.class,
                () -> controller.deleteItem(ITEM_ID, owner));

        assertEquals(404, exception.getStatusCode().value());
        verify(items, never()).delete(any(MenuItem.class));
    }

    @Test
    void cannotCreateMenuItemUsingAnotherRestaurantsCategory() {
        when(categories.findByIdAndRestaurantId(CATEGORY_ID, RESTAURANT_ID))
                .thenReturn(Optional.empty());

        MenuItemRequest request = new MenuItemRequest(
                CATEGORY_ID, "Coffee", null, new BigDecimal("80.00"),
                null, true, true, 0);

        ResponseStatusException exception = assertThrows(
                ResponseStatusException.class,
                () -> controller.createItem(owner, request));

        assertEquals(400, exception.getStatusCode().value());
        verify(items, never()).save(any(MenuItem.class));
    }
}
