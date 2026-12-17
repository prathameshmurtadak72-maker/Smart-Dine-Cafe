package com.smartdine.menu;

import org.springframework.data.jpa.repository.JpaRepository;
import java.util.*;

public interface MenuItemRepository extends JpaRepository<MenuItem, UUID> {

    List<MenuItem> findByRestaurantIdOrderByDisplayOrderAscNameAsc(UUID restaurantId);

    Optional<MenuItem> findByIdAndRestaurantId(UUID id, UUID restaurantId);

    List<MenuItem> findByRestaurantIdAndCategoryIdOrderByDisplayOrderAscNameAsc(
            UUID restaurantId, UUID categoryId);

    List<MenuItem> findByRestaurantIdAndCategoryIdAndAvailableTrueOrderByDisplayOrderAscNameAsc(
            UUID restaurantId, UUID categoryId);
}
